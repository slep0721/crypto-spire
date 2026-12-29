#!/usr/bin/env node
'use strict';

/**
 * Zero-dependency ES2022 bundler & injector for Crypto Spire v1.6.0.
 *
 * Keeps `src/` as clean, modular ES2022 source files (for development,
 * headless unit testing, and code inspection) while bundling `src/index.js`
 * + `src/ui/materials/uiTheme.css` directly into the single-file
 * `crypto_spire.html` so `scripts/sync_and_verify.cjs`, `index.html`,
 * `crypto_spire_gen.cpp`, `file://`, Windows, and Android all stay 100% self-contained.
 */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const HTML_PATH = path.join(ROOT, 'crypto_spire.html');
const ENTRY_PATH = path.join(ROOT, 'src', 'index.js');
const CSS_PATH = path.join(ROOT, 'src', 'ui', 'materials', 'uiTheme.css');

const CSS_BEGIN = '/* === CS_OPT_CSS_BEGIN === */';
const CSS_END = '/* === CS_OPT_CSS_END === */';
const JS_BEGIN = '// === CS_OPT_BUNDLE_BEGIN ===';
const JS_END = '// === CS_OPT_BUNDLE_END ===';

function toModuleId(absPath) {
  return path.relative(ROOT, absPath).replace(/\\/g, '/');
}

function resolveImport(fromFile, specifier) {
  if (!specifier.startsWith('.')) {
    throw new Error(`External import not allowed in zero-dep bundle: "${specifier}" in ${fromFile}`);
  }
  const resolved = path.resolve(path.dirname(fromFile), specifier);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Cannot resolve import "${specifier}" from ${fromFile}`);
  }
  return resolved;
}

/**
 * Find the end of a top-level import/export statement (handling strings & comments).
 */
function findStatementEnd(code, start) {
  let i = start;
  const n = code.length;
  let braceDepth = 0;
  while (i < n) {
    const ch = code[i];
    if (ch === '/' && code[i + 1] === '/') {
      i += 2;
      while (i < n && code[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && code[i + 1] === '*') {
      i += 2;
      while (i < n && !(code[i] === '*' && code[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (ch === '\'' || ch === '"') {
      const q = ch;
      i++;
      while (i < n && code[i] !== q) {
        if (code[i] === '\\') i++;
        i++;
      }
      i++;
      continue;
    }
    if (ch === '{') braceDepth++;
    else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    else if (ch === ';' && braceDepth === 0) return i + 1;
    else if (ch === '\n' && braceDepth === 0) {
      // Handle semicolon-less import/export lines that already ended with a string quote or '}'
      const slice = code.slice(start, i).trimEnd();
      if (/from\s*['"][^'"]+['"]$/.test(slice) || /^import\s*['"][^'"]+['"]$/.test(slice) || slice.endsWith('}')) {
        return i;
      }
    }
    i++;
  }
  return n;
}

function parseNamedSpecifiers(raw) {
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const m = part.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/);
      return m ? { imported: m[1], local: m[2] } : { imported: part, local: part };
    });
}

function transformModule(absPath, depsOut) {
  const source = fs.readFileSync(absPath, 'utf8').replace(/\r\n/g, '\n');
  const exportBindings = []; // { exported, local }
  let out = '';
  let i = 0;
  let braceDepth = 0;
  let parenDepth = 0;
  let importCounter = 0;
  let lastSig = '\n'; // Last significant non-whitespace token char or keyword hint
  const n = source.length;

  function canStartRegex() {
    if ('([{,;:?!=&|+-*%^~<>'.includes(lastSig) || lastSig === '\n') return true;
    const tail = out.slice(-16).trimEnd();
    return /\b(?:return|throw|case|in|of|typeof|void|delete|new|else|do|yield|await)$/.test(tail);
  }

  function atStatementBoundary(pos) {
    if (braceDepth !== 0 || parenDepth !== 0) return false;
    let j = pos - 1;
    while (j >= 0 && (source[j] === ' ' || source[j] === '\t')) j--;
    return j < 0 || source[j] === '\n' || source[j] === ';';
  }

  while (i < n) {
    const ch = source[i];

    // Line comment
    if (ch === '/' && source[i + 1] === '/') {
      const start = i;
      i += 2;
      while (i < n && source[i] !== '\n') i++;
      out += source.slice(start, i);
      continue;
    }

    // Block comment
    if (ch === '/' && source[i + 1] === '*') {
      const start = i;
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) i++;
      i = Math.min(n, i + 2);
      out += source.slice(start, i);
      continue;
    }

    // Regex literal
    if (ch === '/' && canStartRegex()) {
      const start = i;
      i++;
      let inClass = false;
      while (i < n) {
        const c = source[i];
        if (c === '\\') { i += 2; continue; }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) { i++; break; }
        else if (c === '\n') break;
        i++;
      }
      while (i < n && /[a-z]/i.test(source[i])) i++;
      out += source.slice(start, i);
      lastSig = 'R';
      continue;
    }

    // String literal
    if (ch === '\'' || ch === '"') {
      const start = i;
      const q = ch;
      i++;
      while (i < n && source[i] !== q) {
        if (source[i] === '\\') i++;
        i++;
      }
      i = Math.min(n, i + 1);
      out += source.slice(start, i);
      lastSig = 'S';
      continue;
    }

    // Template literal (properly tracking nested `${ ... }` expressions)
    if (ch === '`') {
      const start = i;
      i++;
      let tplDepth = 0;
      while (i < n) {
        if (source[i] === '\\') { i += 2; continue; }
        if (tplDepth === 0 && source[i] === '`') { i++; break; }
        if (source[i] === '$' && source[i + 1] === '{') { tplDepth++; i += 2; continue; }
        if (tplDepth > 0 && source[i] === '{') { tplDepth++; i++; continue; }
        if (tplDepth > 0 && source[i] === '}') { tplDepth--; i++; continue; }
        if (tplDepth > 0 && (source[i] === '\'' || source[i] === '"')) {
          const q = source[i++];
          while (i < n && source[i] !== q) {
            if (source[i] === '\\') i++;
            i++;
          }
          i++;
          continue;
        }
        i++;
      }
      out += source.slice(start, i);
      lastSig = 'S';
      continue;
    }

    // Top-level `import` statement (skip `import(` dynamic import and `import.meta`)
    if (atStatementBoundary(i) && source.startsWith('import', i) && /[\s{*'"`]/.test(source[i + 6] || '')) {
      const end = findStatementEnd(source, i);
      const stmt = source.slice(i, end).trim();
      const collapsed = stmt.replace(/\s+/g, ' ').replace(/;$/, '').trim();

      let m;
      if ((m = collapsed.match(/^import\s+['"]([^'"]+)['"]$/))) {
        const dep = resolveImport(absPath, m[1]);
        depsOut.push(dep);
        out += `__req(${JSON.stringify(toModuleId(dep))});`;
      } else if ((m = collapsed.match(/^import\s+\*\s+as\s+([A-Za-z_$][\w$]*)\s+from\s+['"]([^'"]+)['"]$/))) {
        const dep = resolveImport(absPath, m[2]);
        depsOut.push(dep);
        out += `const ${m[1]} = __req(${JSON.stringify(toModuleId(dep))});`;
      } else if ((m = collapsed.match(/^import\s+\{([^}]*)\}\s+from\s+['"]([^'"]+)['"]$/))) {
        const dep = resolveImport(absPath, m[2]);
        depsOut.push(dep);
        const specs = parseNamedSpecifiers(m[1])
          .map(({ imported, local }) => (imported === local ? local : `${imported}: ${local}`))
          .join(', ');
        out += `const { ${specs} } = __req(${JSON.stringify(toModuleId(dep))});`;
      } else if ((m = collapsed.match(/^import\s+([A-Za-z_$][\w$]*)\s*,\s*\{([^}]*)\}\s+from\s+['"]([^'"]+)['"]$/))) {
        const dep = resolveImport(absPath, m[3]);
        depsOut.push(dep);
        const tmp = `__imp${++importCounter}`;
        const specs = parseNamedSpecifiers(m[2])
          .map(({ imported, local }) => (imported === local ? local : `${imported}: ${local}`))
          .join(', ');
        out += `const ${tmp} = __req(${JSON.stringify(toModuleId(dep))}); const ${m[1]} = ${tmp}.default; const { ${specs} } = ${tmp};`;
      } else if ((m = collapsed.match(/^import\s+([A-Za-z_$][\w$]*)\s+from\s+['"]([^'"]+)['"]$/))) {
        const dep = resolveImport(absPath, m[2]);
        depsOut.push(dep);
        out += `const ${m[1]} = __req(${JSON.stringify(toModuleId(dep))}).default;`;
      } else {
        throw new Error(`Unsupported import statement in ${toModuleId(absPath)}: ${stmt}`);
      }
      i = end;
      continue;
    }

    // Top-level `export` statement
    if (atStatementBoundary(i) && source.startsWith('export', i) && /[\s{*]/.test(source[i + 6] || '')) {
      const rest = source.slice(i);
      let m;

      // export async function name / export function name / export class name
      if ((m = rest.match(/^export\s+(async\s+function\*?|function\*?|class)\s+([A-Za-z_$][\w$]*)/))) {
        exportBindings.push({ exported: m[2], local: m[2] });
        out += `${m[1]} ${m[2]}`;
        i += m[0].length;
        continue;
      }

      // export const/let/var name
      if ((m = rest.match(/^export\s+(const|let|var)\s+([A-Za-z_$][\w$]*)/))) {
        exportBindings.push({ exported: m[2], local: m[2] });
        out += `${m[1]} ${m[2]}`;
        i += m[0].length;
        continue;
      }

      // export default ...
      if ((m = rest.match(/^export\s+default\s+/))) {
        out += 'exports.default = ';
        i += m[0].length;
        continue;
      }

      // export * from '...' or export { ... } [from '...']
      const end = findStatementEnd(source, i);
      const stmt = source.slice(i, end).trim();
      const collapsed = stmt.replace(/\s+/g, ' ').replace(/;$/, '').trim();

      if ((m = collapsed.match(/^export\s+\*\s+from\s+['"]([^'"]+)['"]$/))) {
        const dep = resolveImport(absPath, m[1]);
        depsOut.push(dep);
        out += `Object.assign(exports, __req(${JSON.stringify(toModuleId(dep))}));`;
      } else if ((m = collapsed.match(/^export\s+\{([^}]*)\}\s+from\s+['"]([^'"]+)['"]$/))) {
        const dep = resolveImport(absPath, m[2]);
        depsOut.push(dep);
        const tmp = `__reexp${++importCounter}`;
        const assigns = parseNamedSpecifiers(m[1])
          .map(({ imported, local }) => `exports.${local} = ${tmp}.${imported};`)
          .join(' ');
        out += `const ${tmp} = __req(${JSON.stringify(toModuleId(dep))}); ${assigns}`;
      } else if ((m = collapsed.match(/^export\s+\{([^}]*)\}$/))) {
        for (const { imported, local } of parseNamedSpecifiers(m[1])) {
          exportBindings.push({ exported: local, local: imported });
        }
      } else {
        throw new Error(`Unsupported export statement in ${toModuleId(absPath)}: ${stmt}`);
      }
      i = end;
      continue;
    }

    if (ch === '{') braceDepth++;
    else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    else if (ch === '(') parenDepth++;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);

    if (ch !== ' ' && ch !== '\t' && ch !== '\r') lastSig = ch;
    out += ch;
    i++;
  }

  if (exportBindings.length) {
    const lines = exportBindings.map(({ exported, local }) => `exports.${exported} = ${local};`);
    out += '\n' + lines.join('\n') + '\n';
  }
  return out;
}

function buildBundle() {
  const visited = new Map(); // moduleId -> transformed code
  const order = [];

  function visit(absPath) {
    const id = toModuleId(absPath);
    if (visited.has(id)) return;
    visited.set(id, null);
    const deps = [];
    const code = transformModule(absPath, deps);
    for (const dep of deps) visit(dep);
    visited.set(id, code);
    order.push(id);
  }

  visit(ENTRY_PATH);

  const entries = order.map((id) => {
    const body = visited.get(id).replace(/<\/script/gi, '<\\/script');
    return `${JSON.stringify(id)}(exports, __req) {\n${body}\n}`;
  });

  const bundleJs = [
    '(function () {',
    "  'use strict';",
    '  const __mods = {',
    entries.join(',\n'),
    '  };',
    '  const __cache = Object.create(null);',
    '  function __req(id) {',
    '    if (__cache[id]) return __cache[id];',
    '    const factory = __mods[id];',
    "    if (!factory) throw new Error('[CSOpt] Unknown module: ' + id);",
    '    const exports = {};',
    '    __cache[id] = exports;',
    '    factory(exports, __req);',
    '    return exports;',
    '  }',
    `  __req(${JSON.stringify(toModuleId(ENTRY_PATH))});`,
    '})();',
  ].join('\n');

  // Guard against C++ raw string delimiter collisions in crypto_spire_gen.cpp
  if (/\)CS_(?:CSS|HTML|SVGJS|JS)"/.test(bundleJs)) {
    throw new Error('Bundled JS contains a C++ raw string delimiter collision');
  }

  // Validate syntax before touching crypto_spire.html
  new vm.Script(bundleJs, { filename: 'cs-opt-bundle.js' });
  return { bundleJs, moduleCount: order.length };
}

function replaceOrInsert(html, beginMarker, endMarker, payload, anchorTag) {
  const block = `${beginMarker}\n${payload}\n${endMarker}`;
  const bIdx = html.indexOf(beginMarker);
  const eIdx = html.indexOf(endMarker);
  if (bIdx >= 0 && eIdx > bIdx) {
    return html.slice(0, bIdx) + block + html.slice(eIdx + endMarker.length);
  }
  const aIdx = html.lastIndexOf(anchorTag);
  if (aIdx < 0) throw new Error(`Anchor tag ${anchorTag} not found in crypto_spire.html`);
  return html.slice(0, aIdx) + '\n' + block + '\n' + html.slice(aIdx);
}

function main() {
  const checkOnly = process.argv.includes('--check');
  const cssRaw = fs.readFileSync(CSS_PATH, 'utf8').replace(/\r\n/g, '\n').trim();
  if (/\)CS_(?:CSS|HTML|SVGJS|JS)"/.test(cssRaw)) {
    throw new Error('uiTheme.css contains a C++ raw string delimiter collision');
  }
  const { bundleJs, moduleCount } = buildBundle();

  const originalHtml = fs.readFileSync(HTML_PATH, 'utf8');
  const eol = originalHtml.includes('\r\n') ? '\r\n' : '\n';
  const normalizedHtml = originalHtml.replace(/\r\n/g, '\n');

  let updated = replaceOrInsert(normalizedHtml, CSS_BEGIN, CSS_END, cssRaw, '</style>');
  updated = replaceOrInsert(updated, JS_BEGIN, JS_END, bundleJs, '</script>');
  if (eol === '\r\n') updated = updated.replace(/\n/g, '\r\n');

  if (checkOnly) {
    if (updated !== originalHtml) {
      console.error('[FAIL] crypto_spire.html is out of sync with src/. Run: node scripts/sync_opt_bundle.cjs');
      process.exit(1);
    }
    console.log(`[OK] crypto_spire.html bundle matches src/ (${moduleCount} modules).`);
    return;
  }

  fs.writeFileSync(HTML_PATH, updated, 'utf8');
  console.log(`[OK] Bundled ${moduleCount} ES modules (${(bundleJs.length / 1024).toFixed(1)} KB JS + ${(cssRaw.length / 1024).toFixed(1)} KB CSS) into crypto_spire.html.`);
}

main();
