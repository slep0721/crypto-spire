#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const htmlPath = path.join(ROOT, 'crypto_spire.html');
const indexPath = path.join(ROOT, 'index.html');
const cppPath = path.join(ROOT, 'crypto_spire_gen.cpp');
const checkOnly = process.argv.includes('--check');

const html = fs.readFileSync(htmlPath, 'utf8');
let cpp = fs.readFileSync(cppPath, 'utf8');

// 1. Verify JS syntax of crypto_spire.html
const scriptMatch = html.match(/<script>\r?\n([\s\S]*?)\r?\n<\/script>/);
if (!scriptMatch) throw new Error('Could not find <script> block in crypto_spire.html');
const fullScript = scriptMatch[1];
new vm.Script(fullScript);
console.log(`[OK] crypto_spire.html JS syntax valid (${fullScript.length} chars)`);

// 2. Extract CSS, HTML body, SVGJS, EngineJS from crypto_spire.html
const styleMatch = html.match(/<style>\r?\n([\s\S]*?)\r?\n<\/style>/);
const bodyMatch = html.match(/<body>\r?\n([\s\S]*?)\r?\n<script>/);
if (!styleMatch || !bodyMatch) throw new Error('Could not extract <style> or <body>');
const cssContent = styleMatch[1];
const bodyContent = bodyMatch[1];

const svgStartMarker = 'function getStoneEmblemSVG(heroId) {';
const engineStartMarker = '// ==================== 全域狀態與 SL 存檔鍵 ====================';
const svgIdx = fullScript.indexOf(svgStartMarker);
const engIdx = fullScript.indexOf(engineStartMarker);
if (svgIdx < 0 || engIdx <= svgIdx) throw new Error('Could not locate SVGJS / EngineJS boundaries');

const svgContent = fullScript.slice(svgIdx, engIdx).replace(/\r?\n$/, '');
const engineContent = fullScript.slice(engIdx);

const blocks = [
  ['CSS', cssContent.replace(/^\r?\n/, '').replace(/\r\n/g, '\n')],
  ['HTML', bodyContent.replace(/^\r?\n/, '').replace(/\r\n/g, '\n')],
  ['SVGJS', svgContent.replace(/^\r?\n/, '').replace(/\r\n/g, '\n')],
  ['JS', engineContent.replace(/^\r?\n/, '').replace(/\r\n/g, '\n')]
];

function replaceRawBlock(src, tag, newContent) {
  const startTok = 'R"' + tag + '(\n';
  const endTok = '\n)' + tag + '";';
  const s = src.indexOf(startTok);
  if (s < 0) throw new Error('Missing start token for ' + tag);
  const e = src.indexOf(endTok, s + startTok.length);
  if (e < 0) throw new Error('Missing end token for ' + tag);
  return src.slice(0, s + startTok.length) + newContent + src.slice(e);
}

if (!checkOnly) {
  for (const [tag, expected] of blocks) {
    cpp = replaceRawBlock(cpp, tag, expected);
  }
  fs.writeFileSync(cppPath, cpp, 'utf8');
  fs.writeFileSync(indexPath, html, 'utf8');
}

// 3. Verify 100% parity
const h1 = crypto.createHash('sha256').update(fs.readFileSync(htmlPath)).digest('hex');
const h2 = crypto.createHash('sha256').update(fs.readFileSync(indexPath)).digest('hex');
if (h1 !== h2) {
  throw new Error(`index.html != crypto_spire.html (${h2.slice(0, 12)} != ${h1.slice(0, 12)}). Run: node scripts/sync_and_verify.cjs`);
}

const cppCheck = fs.readFileSync(cppPath, 'utf8');
for (const [tag, expected] of blocks) {
  const startTok = 'R"' + tag + '(\n';
  const endTok = '\n)' + tag + '";';
  const s = cppCheck.indexOf(startTok);
  const e = cppCheck.indexOf(endTok, s + startTok.length);
  if (s < 0 || e < 0) throw new Error(`Missing C++ raw block ${tag}`);
  const actual = cppCheck.slice(s + startTok.length, e).replace(/\r\n/g, '\n');
  if (actual !== expected) {
    throw new Error(`crypto_spire_gen.cpp raw block mismatch for ${tag}. Run: node scripts/sync_and_verify.cjs`);
  }
}

console.log(`[OK] ${checkOnly ? 'Verified' : 'Synced'} crypto_spire.html / index.html / crypto_spire_gen.cpp (SHA256: ${h1.slice(0, 16)})`);
