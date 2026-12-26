'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const html = readFileSync(require('node:path').join(__dirname, '../crypto_spire.html'), 'utf8');
const start = html.indexOf('const APP_VERSION =');
const end = html.indexOf('  syncFastModeUI();', html.indexOf('function initHomeScreen()', start));
assert(start > 0 && end > start);
const code = html.slice(start, end) + '}';
const base = 'https://github.com/slep0721/crypto-spire/releases';
const release = { tag_name: 'v1.5.2', body: '## 更新\n---\n**Full Changelog**: link\n- **修正**[連線](url)。其他',
  html_url: base + '/tag/v1.5.2', draft: false, prerelease: false };
let now = 100000000;
const storage = () => {
  const items = new Map();
  return { getItem: key => items.get(key), setItem: (key, value) => items.set(key, value) };
};
const localStorage = storage(), sessionStorage = storage();
function setup(blocked = false) {
  const els = {};
  for (const id of ['notice', 'version', 'summary', 'badge', 'link', 'dismiss']) {
    assert(html.includes('id="home-update-' + id + '"'));
    els[id] = { hidden: true, classList: { toggle(name, value) { this[name] = value; } },
      addEventListener(event, fn) { this[event] = fn; } };
  }
  const ctx = { currentScreenId: 'scr-home', navigator: { onLine: true }, URL, AbortController,
    window: { addEventListener(event, fn) { this[event] = fn; } },
    localStorage, sessionStorage, setTimeout, clearTimeout, Date: { now: () => now },
    document: { getElementById: id => els[id.slice(12)] } };
  if (blocked) for (const key of ['localStorage', 'sessionStorage']) {
    Object.defineProperty(ctx, key, { get() { throw Error('blocked'); } });
  }
  vm.runInNewContext(code, ctx);
  ctx.initHomeScreen();
  ctx.visible = expected => {
    assert.equal(els.notice.hidden, !expected);
    assert.equal(els.notice.classList['is-visible'], expected);
  };
  return Object.assign(ctx, { els });
}

async function run() {
  const c = setup();
  const { parseSemver, compareSemver, isNewerRelease, extractReleaseSummary, sanitizeReleaseUrl } = c;
  assert.equal(parseSemver('v1.5.1-beta.2').prerelease.join('.'), 'beta.2');
  for (const bad of [null, 123, '', '1.2', 'x1.2.3', '01.2.3', '1.2.3-01', '1.2.3-a..b', '1.2.3+']) {
    assert.equal(parseSemver(bad), null);
    assert(!(compareSemver(bad, '1.0.0') > 0));
  }
  const ordered = ['1.5.0-1','1.5.0-alpha','1.5.0-beta','1.5.0-beta.2','1.5.0-beta.10','1.5.0','1.9.9','1.10.0','2.0.0'];
  ordered.forEach((a, i) => ordered.forEach((b, j) => assert.equal(compareSemver(a, b), Math.sign(i - j))));
  assert.equal(compareSemver('v1.5.0+build.1', '1.5.0'), 0);
  assert(isNewerRelease(release));
  for (const r of [null, {}, {tag_name:'v1.5.1'}, {tag_name:'1.4.0'}, {tag_name:'2.0.0-beta'},
    {...release, draft:true}, {...release, prerelease:true}]) assert.equal(isNewerRelease(r), false);
  assert.equal(extractReleaseSummary(release), '修正連線。');
  assert.equal(extractReleaseSummary({name:'新章節'}), '新章節');
  assert.equal(extractReleaseSummary({name:'v1.5.1'}), extractReleaseSummary({}));
  assert.equal(extractReleaseSummary({body:'新'.repeat(80)}).length, 60);
  for (const url of ['javascript:alert(1)', base + '.evil', base + '/../issues', base.replace('github.com','github.com.evil'),
    base.replace('https:', 'http:'), 'https://github.com@evil.com/']) assert.equal(sanitizeReleaseUrl(url), base);

  let calls = 0, request;
  const reply = data => async (url, options) => {
    calls++;
    request = {url, options};
    return { ok:true, json:async () => data };
  };
  const check = fetchImpl => c.checkAppUpdate({force:true, fetchImpl});
  await check(reply({tag_name:'1.5.1'}));
  c.visible(false);
  const pending = check(reply(release));
  c.visible(false);
  await Promise.all([pending, c.checkAppUpdate({fetchImpl:reply(null)})]);
  assert.equal(request.url, 'https://api.github.com/repos/slep0721/crypto-spire/releases/latest');
  assert.equal(JSON.stringify(request.options.headers), '{"Accept":"application/vnd.github+json"}');
  c.visible(true);
  assert.equal(c.els.version.textContent, 'v1.5.2');
  assert.equal(c.els.summary.textContent, '修正連線。');
  assert.equal(c.els.link.href, release.html_url);
  setup().visible(true);
  await c.checkAppUpdate({currentVersion:'1.5.2', fetchImpl:reply(null)});
  c.visible(false);
  await c.checkAppUpdate({fetchImpl:reply(null)});
  assert.equal(calls, 2);
  c.els.dismiss.click();
  c.visible(false);
  setup().visible(false);
  await check(reply(release));
  c.visible(false);
  now += 1800000;
  c.currentScreenId = 'scr-map';
  await c.checkAppUpdate({fetchImpl:reply({...release, tag_name:'v1.5.3', html_url:'javascript:x', body:'<img onerror=x>安全'})});
  c.visible(false);
  c.currentScreenId = 'scr-home';
  await c.checkAppUpdate();
  c.visible(true);
  assert.equal(c.els.link.href, base);
  assert.equal(c.els.summary.textContent, '安全');
  c.navigator.onLine = false;
  c.window.offline();
  c.visible(false);
  await check(reply(release));
  c.visible(false);
  assert.equal(calls, 4);
  c.navigator.onLine = true;
  c.window.online();
  c.visible(true);
  let finishOld;
  const old = check(() => new Promise(resolve => { finishOld = resolve; }));
  await check(reply({tag_name:'1.5.0'}));
  finishOld({ok:true, json:async () => ({tag_name:'v3.0.0'})});
  await old;
  c.visible(false);
  for (const fetchImpl of [async () => { throw Error('network'); }, ...[403,404,500].map(status => async () => ({ok:false,status})),
    async () => ({ok:true,json:()=>JSON.parse('{')}), reply(null), reply({}), reply({tag_name:'v2.0.0',draft:true}),
    reply({tag_name:'v2.0.0',prerelease:true})]) {
    await check(fetchImpl);
    c.visible(false);
  }
  let signal;
  await c.checkAppUpdate({force:true, timeoutMs:5, fetchImpl:(_, opts) => {
    signal = opts.signal;
    return new Promise(() => {});
  }});
  assert(signal.aborted);
  c.visible(false);
  const blocked = setup(true);
  await blocked.checkAppUpdate({fetchImpl:reply(release)});
  blocked.visible(true);
  blocked.els.dismiss.click();
  await blocked.checkAppUpdate();
  blocked.visible(false);
  console.log('[PASS] GitHub update check');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
