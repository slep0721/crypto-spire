#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const TESTS_DIR = path.join(ROOT, 'tests');
const includeBrowser = process.argv.includes('--browser');

const files = fs.readdirSync(TESTS_DIR)
  .filter(f => f.endsWith('.cjs'))
  .filter(f => includeBrowser || f !== 'test_chrome_viewports.cjs')
  .sort();

let passed = 0;
let failed = 0;

for (const file of files) {
  const full = path.join(TESTS_DIR, file);
  const res = spawnSync(process.execPath, [full], { cwd: ROOT, encoding: 'utf8' });
  if (res.status === 0) {
    passed++;
    console.log(`[PASS] ${file}`);
  } else {
    failed++;
    console.error(`[FAIL] ${file} (exit ${res.status})`);
    if (res.stdout) console.error(res.stdout.trim());
    if (res.stderr) console.error(res.stderr.trim());
  }
}

console.log(`\nSummary: ${passed}/${files.length} passed${failed ? `, ${failed} failed` : ''}`);
process.exit(failed ? 1 : 0);
