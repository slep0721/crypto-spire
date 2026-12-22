// Exact ZIP writer for Android APKs: writes TRUE method 0 (STORE) for uncompressed entries
// and TRUE method 8 (DEFLATE) for compressed entries. Avoids .NET ZipArchive NoCompression quirk
// that writes DEFLATE blocks (+5 bytes) and breaks Android 11+ (R+) resources.arsc requirement.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Standard IEEE 802.3 CRC-32 table
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[i] = c >>> 0;
}
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

const DOS_TIME = 0x0000;
const DOS_DATE = ((2026 - 1980) << 9) | (12 << 5) | 19; // fixed deterministic timestamp

class ZipWriter {
  constructor() {
    this.chunks = [];
    this.offset = 0;
    this.entries = [];
  }
  add(name, rawBuf, store) {
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = crc32(rawBuf);
    const dataBuf = store ? rawBuf : zlib.deflateRawSync(rawBuf, { level: 9 });
    const method = store ? 0 : 8;
    const localHeaderLen = 30 + nameBuf.length;

    // 4-byte align uncompressed entry payload via ZIP extra field padding
    let extraBuf = Buffer.alloc(0);
    if (store) {
      const rem = (this.offset + localHeaderLen) % 4;
      if (rem !== 0) {
        const pad = 4 - rem;
        extraBuf = Buffer.alloc(pad);
      }
    }

    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034B50, 0);        // local file header signature
    lh.writeUInt16LE(20, 4);                // version needed to extract
    lh.writeUInt16LE(0x0800, 6);            // UTF-8 filename flag
    lh.writeUInt16LE(method, 8);            // 0 = STORE, 8 = DEFLATE
    lh.writeUInt16LE(DOS_TIME, 10);
    lh.writeUInt16LE(DOS_DATE, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(dataBuf.length, 18);
    lh.writeUInt32LE(rawBuf.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(extraBuf.length, 28);

    const headerOffset = this.offset;
    const dataOffset = headerOffset + 30 + nameBuf.length + extraBuf.length;
    if (store && dataOffset % 4 !== 0) {
      throw new Error(`STORE entry ${name} not 4-byte aligned: offset=${dataOffset}`);
    }

    this.chunks.push(lh, nameBuf, extraBuf, dataBuf);
    this.offset += lh.length + nameBuf.length + extraBuf.length + dataBuf.length;
    this.entries.push({ name, nameBuf, method, crc, compLen: dataBuf.length, rawLen: rawBuf.length, headerOffset });
  }
  toBuffer() {
    const cdStart = this.offset;
    const cdChunks = [];
    for (const e of this.entries) {
      const ch = Buffer.alloc(46);
      ch.writeUInt32LE(0x02014B50, 0);      // central directory signature
      ch.writeUInt16LE(20, 4);              // version made by
      ch.writeUInt16LE(20, 6);              // version needed
      ch.writeUInt16LE(0x0800, 8);          // UTF-8 flag
      ch.writeUInt16LE(e.method, 10);
      ch.writeUInt16LE(DOS_TIME, 12);
      ch.writeUInt16LE(DOS_DATE, 14);
      ch.writeUInt32LE(e.crc, 16);
      ch.writeUInt32LE(e.compLen, 20);
      ch.writeUInt32LE(e.rawLen, 24);
      ch.writeUInt16LE(e.nameBuf.length, 28);
      ch.writeUInt16LE(0, 30);              // extra length
      ch.writeUInt16LE(0, 32);              // comment length
      ch.writeUInt16LE(0, 34);              // disk number
      ch.writeUInt16LE(0, 36);              // internal attrs
      ch.writeUInt32LE(0, 38);              // external attrs
      ch.writeUInt32LE(e.headerOffset, 42);
      cdChunks.push(ch, e.nameBuf);
    }
    const cdBuf = Buffer.concat(cdChunks);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054B50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(this.entries.length, 8);
    eocd.writeUInt16LE(this.entries.length, 10);
    eocd.writeUInt32LE(cdBuf.length, 12);
    eocd.writeUInt32LE(cdStart, 16);
    eocd.writeUInt16LE(0, 20);
    return Buffer.concat([...this.chunks, cdBuf, eocd]);
  }
}

function walkFiles(rootDir, baseDir = rootDir, out = []) {
  for (const item of fs.readdirSync(rootDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(rootDir, item.name);
    if (item.isDirectory()) walkFiles(full, baseDir, out);
    else out.push({ full, rel: path.relative(baseDir, full).replace(/\\/g, '/') });
  }
  return out;
}

// Usage: node build_apk_zip.cjs <resExtractedDir> <classesDex> <indexHtml> <assetsDir> <outUnsignedApk>
const [, , resDir, classesDex, indexHtml, assetsDir, outApk] = process.argv;
if (!resDir || !classesDex || !indexHtml || !assetsDir || !outApk) {
  throw new Error('Usage: node build_apk_zip.cjs <resExtractedDir> <classesDex> <indexHtml> <assetsDir> <outUnsignedApk>');
}

const zw = new ZipWriter();

// 1. AndroidManifest.xml (DEFLATE), icons (STORE), resources.arsc (STORE)
const resFiles = walkFiles(resDir);
// Put AndroidManifest.xml first, icons next, resources.arsc after icons (matching aapt2 order)
const manifest = resFiles.find(f => f.rel === 'AndroidManifest.xml');
const arsc = resFiles.find(f => f.rel === 'resources.arsc');
const otherRes = resFiles.filter(f => f.rel !== 'AndroidManifest.xml' && f.rel !== 'resources.arsc');
if (!manifest || !arsc) throw new Error('Missing AndroidManifest.xml or resources.arsc in extracted resource dir');

zw.add('AndroidManifest.xml', fs.readFileSync(manifest.full), false);
for (const f of otherRes) zw.add(f.rel, fs.readFileSync(f.full), true);
zw.add('resources.arsc', fs.readFileSync(arsc.full), true);

// 2. classes.dex (STORE)
zw.add('classes.dex', fs.readFileSync(classesDex), true);

// 3. assets/index.html (DEFLATE)
zw.add('assets/index.html', fs.readFileSync(indexHtml), false);

// 4. assets/assets/** (media files stored uncompressed for instant WebView playback & low RAM)
const STORE_EXTS = new Set(['.mp3', '.wav', '.png', '.jpg', '.jpeg', '.gif', '.m4a']);
const assetFiles = walkFiles(assetsDir);
for (const f of assetFiles) {
  const ext = path.extname(f.rel).toLowerCase();
  zw.add('assets/assets/' + f.rel, fs.readFileSync(f.full), STORE_EXTS.has(ext));
}

fs.writeFileSync(outApk, zw.toBuffer());

// Self-verify STORE entries in the central directory
const arscEntry = zw.entries.find(e => e.name === 'resources.arsc');
const dexEntry = zw.entries.find(e => e.name === 'classes.dex');
if (arscEntry.method !== 0 || arscEntry.compLen !== arscEntry.rawLen) {
  throw new Error('resources.arsc is not truly STORED (method 0)!');
}
if (dexEntry.method !== 0 || dexEntry.compLen !== dexEntry.rawLen) {
  throw new Error('classes.dex is not truly STORED (method 0)!');
}
console.log(`ZIP OK: ${zw.entries.length} entries (assets=${assetFiles.length}), resources.arsc method=${arscEntry.method} size=${arscEntry.rawLen}`);
