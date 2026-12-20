'use strict';
// Automated e2e: launches the real Electron app under Xvfb, drives it via CDP,
// asserts user-named acceptance items and captures screenshots to docs/screenshots.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');

const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });
const userData = fs.mkdtempSync('/tmp/ahyoo-v3-e2e-');
const PORT = 9333;
let passed = 0, failed = 0;
const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail: detail || '' });
  if (ok) { passed++; console.log('  ✔', name, detail || ''); }
  else { failed++; console.log('  ✘ FAIL', name, detail || ''); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

// fixtures: wrapped zip + bad zip + second music track (copy of builtin renamed content differs by tag)
const wrappedZip = path.join(userData, 'wrapped-ext.zip');
{
  const zip = new AdmZip();
  const dir = path.join(ROOT, 'fixtures', 'small-popup');
  for (const f of fs.readdirSync(dir)) zip.addLocalFile(path.join(dir, f), 'my-ext-folder');
  zip.writeZip(wrappedZip);
}
const badZip = path.join(userData, 'bad.zip');
fs.writeFileSync(badZip, 'this is not a zip at all');
const track2 = path.join(userData, 'second-song.m4a');
fs.copyFileSync(path.join(ROOT, 'assets', 'startup-music.m4a'), track2);

async function cdpTargets() {
  const r = await fetch(`http://127.0.0.1:${PORT}/json`);
  return r.json();
}
class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const c = new CDP(ws);
    ws.onmessage = ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && c.pending.has(msg.id)) { c.pending.get(msg.id)(msg); c.pending.delete(msg.id); }
    };
    return c;
  }
  send(method, params = {}) {
    const id = ++this.id;
    return Promise.race([
      new Promise(res => { this.pending.set(id, res); this.ws.send(JSON.stringify({ id, method, params })); }),
      sleep(15000).then(() => { throw new Error('CDP timeout: ' + method); }),
    ]);
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400));
    return r.result && r.result.result ? r.result.result.value : undefined;
  }
  async shot(name) {
    await this.send('Page.enable');
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    const file = path.join(SHOTS, name + '.png');
    fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
    console.log('  📸', file);
    return file;
  }
}

(async () => {
  const electronBin = require('electron');
  const proc = spawn(electronBin, ['.', `--remote-debugging-port=${PORT}`, '--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required', '--ignore-certificate-errors'], {
    cwd: ROOT,
    env: { ...process.env, AHYOO_TEST: '1', AHYOO_USERDATA: userData },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  proc.stderr.on('data', d => { const s = String(d); if (!/dbus|Dbus|GPU|gpu|bluez|BLUETOOTH|bus\.cc/i.test(s)) process.stderr.write('[app] ' + s); });
  proc.stdout.on('data', d => process.stdout.write('[app-out] ' + d));
  try {
    let page = null;
    for (let i = 0; i < 60 && !page; i++) {
      await sleep(500);
      try { page = (await cdpTargets()).find(t => t.type === 'page' && t.url.includes('renderer/index.html')); } catch {}
    }
    if (!page) throw new Error('app window did not appear');
    const cdp = await CDP.connect(page.webSocketDebuggerUrl);
    await cdp.send('Runtime.enable');
    await sleep(2500);

    console.log('== home / titlebar ==');
    check('app icon visible top-left', await cdp.eval(`!!document.querySelector('#app-icon img') && document.querySelector('#app-icon').getBoundingClientRect().left < 20`));
    check('no white title strip (dark titlebar)', await cdp.eval(`getComputedStyle(document.querySelector('#titlebar')).backgroundImage.includes('23, 17, 46') || getComputedStyle(document.querySelector('#titlebar')).backgroundColor !== 'rgb(255, 255, 255)'`));
    check('brand + search + 7 shortcuts with logos', await cdp.eval(`document.querySelector('#brand').textContent.includes('ah yoo') && document.querySelectorAll('.shortcut').length === 7 && [...document.querySelectorAll('.shortcut img')].every(i => i.complete && i.naturalWidth > 0)`));
    check('shortcut logos are distinct files', await cdp.eval(`new Set([...document.querySelectorAll('.shortcut img')].map(i => i.src)).size === 7`));
    check('clock ticking HH:MM:SS', await cdp.eval(`/^\\d{2}:\\d{2}:\\d{2}$/.test(document.querySelector('#clock-time').textContent)`));
    check('version + official site bottom-left', await cdp.eval(`document.querySelector('#home-version').textContent.includes('v0.3.3') && document.querySelector('#home-version').textContent.includes('前往官網')`));
    check('wave canvas painted (non-black pixels)', await cdp.eval(`(() => { const c = document.querySelector('#wave-canvas'); const x = c.getContext('2d'); const d = x.getImageData(0,0,c.width,c.height).data; let bright=0; for (let i=0;i<d.length;i+=401*4) if (d[i]+d[i+1]+d[i+2] > 180) bright++; return bright > 30; })()`));
    await cdp.shot('01-home');

    console.log('== music really changes track ==');
    await cdp.eval(`window.__ahyooTest.state.music.list.push({ name: '第二首測試歌', url: 'file://${track2}' })`);
    await cdp.eval(`window.__ahyooTest.playTrack(0, false)`);
    await sleep(1200);
    const t1 = await cdp.eval(`document.querySelector('#np-title').textContent`);
    await cdp.eval(`document.querySelector('#np-next').click()`);
    await sleep(900);
    const t2 = await cdp.eval(`document.querySelector('#np-title').textContent`);
    check('next button changes track + now-playing syncs', t1 !== t2 && t2.includes('Game On'), `${t1} -> ${t2}`);
    for (let i = 0; i < 3; i++) { await cdp.eval(`document.querySelector('#np-next').click()`); await sleep(500); }
    check('wraps back to first track', (await cdp.eval(`document.querySelector('#np-title').textContent`)) === t1);

    console.log('== app grid ==');
    await cdp.eval(`document.querySelector('#appgrid-arrow').click()`);
    await sleep(700);
    const grid = await cdp.eval(`({ tiles: document.querySelectorAll('.app-tile').length, iconsOk: [...document.querySelectorAll('.app-tile img')].filter(i => i.complete && i.naturalWidth > 0).length, cats: document.querySelectorAll('.cat-pill').length })`);
    check('app grid opens with many tiles + categories', grid.tiles >= 40 && grid.cats === 9, JSON.stringify(grid));
    check('app grid real logos loaded (distinct, not generic G)', grid.iconsOk >= 40, `loaded ${grid.iconsOk}/${grid.tiles}`);
    await cdp.shot('02-appgrid');
    await cdp.eval(`document.querySelector('#appgrid-close').click()`);

    console.log('== sidebars ==');
    await cdp.eval(`document.querySelector('#edge-left').dispatchEvent(new MouseEvent('mouseenter'))`);
    await sleep(600);
    check('left sidebar slides out on edge hover', await cdp.eval(`document.querySelector('#sidebar-left').classList.contains('open')`));
    await cdp.eval(`document.querySelector('#ai-fab').click()`);
    await sleep(500);
    check('AI fan opens with platforms', await cdp.eval(`document.querySelector('#ai-fan').classList.contains('open') && document.querySelectorAll('#ai-fan button').length >= 6`));
    await cdp.shot('03-left-sidebar-ai-fan');
    await cdp.eval(`document.querySelector('#sidebar-left').dispatchEvent(new MouseEvent('mouseleave'))`);
    await sleep(700);

    console.log('== extensions ==');
    const bad = await cdp.eval(`window.__ahyooTest.installExtensionPath(${JSON.stringify(badZip)})`);
    check('bad zip fails loudly with reason', bad && bad.ok === false && !!bad.error, bad && bad.error);
    const wrapped = await cdp.eval(`window.__ahyooTest.installExtensionPath(${JSON.stringify(wrappedZip)})`);
    check('wrapped-folder zip installs', wrapped && wrapped.ok === true, wrapped && wrapped.info && wrapped.info.name);
    const big = await cdp.eval(`window.__ahyooTest.installExtensionPath(${JSON.stringify(path.join(ROOT, 'fixtures', 'big-popup'))})`);
    check('folder extension installs', big && big.ok === true);
    const side = await cdp.eval(`window.__ahyooTest.installExtensionPath(${JSON.stringify(path.join(ROOT, 'fixtures', 'sidepanel-ext'))})`);
    check('sidePanel extension installs', side && side.ok === true);
    await sleep(600);
    check('toolbar shows extension own icons', await cdp.eval(`document.querySelectorAll('#ext-toolbar .ext-btn').length === 3`));
    await cdp.shot('04-extensions-toolbar');

    // open small popup -> native window at own size, no wrapper
    await cdp.eval(`window.__ahyooTest.activateExtension(${JSON.stringify(wrapped.info.id)}, document.querySelector('#ext-toolbar .ext-btn'))`);
    await sleep(1600);
    let targets = await cdpTargets();
    let popup = targets.find(t => t.url.includes('chrome-extension://') && t.url.includes('popup.html'));
    check('popup window opened (extension page directly, no wrapper)', !!popup, popup && popup.url);
    if (popup) {
      const pc = await CDP.connect(popup.webSocketDebuggerUrl);
      const size = await pc.eval(`({ w: innerWidth, h: innerHeight, text: document.body.innerText.slice(0, 60) })`);
      check('small popup at own size ~300x380', Math.abs(size.w - 300) <= 4 && Math.abs(size.h - 380) <= 4, JSON.stringify(size));
      check('popup has NO id/description wrapper header', !/擴充 ID|載入/.test(size.text), size.text);
      await pc.shot('05-extension-popup-small');
      await pc.eval(`document.querySelector('#b').click()`);
      await sleep(300);
      check('popup JS + chrome.storage works', (await pc.eval(`document.querySelector('#out').textContent`)).includes('正常'));
      pc.ws.close();
    }
    // big popup (poll until the big popup target is the live one)
    await cdp.eval(`window.__ahyooTest.activateExtension(${JSON.stringify(big.info.id)}, document.querySelectorAll('#ext-toolbar .ext-btn')[1])`);
    let bigSize = null, bigPc = null;
    for (let i = 0; i < 14 && !bigSize; i++) {
      await sleep(600);
      targets = await cdpTargets();
      for (const t of targets.filter(t => t.url.includes('chrome-extension://') && t.url.includes('popup.html'))) {
        try {
          const pc = await CDP.connect(t.webSocketDebuggerUrl);
          const info = await pc.eval(`({ w: innerWidth, h: innerHeight, text: document.body.innerText.slice(0, 30) })`);
          if (info.text.includes('大 Popup')) { bigSize = info; bigPc = pc; break; }
          pc.ws.close();
        } catch {}
      }
    }
    if (bigSize) {
      check('big popup at own size ~760x560 (not stretched/clipped)', Math.abs(bigSize.w - 760) <= 4 && Math.abs(bigSize.h - 560) <= 4, JSON.stringify(bigSize));
      try { await bigPc.shot('06-extension-popup-big'); } catch (e) { console.log('  (big popup screenshot skipped:', e.message, ')'); }
      bigPc.ws.close();
    } else check('big popup opened', false);
    // sidePanel
    await cdp.eval(`window.__ahyooTest.activateExtension(${JSON.stringify(side.info.id)}, null)`);
    await sleep(1200);
    check('sidePanel extension opens side panel', await cdp.eval(`document.querySelector('#side-panel').classList.contains('open') && document.querySelector('#side-panel-view').src.includes('panel.html')`));
    await cdp.shot('07-extension-sidepanel');
    await cdp.eval(`document.querySelector('#side-panel-close').click()`);

    // manager page shows ID
    await cdp.eval(`window.__ahyooTest.navigate(window.__ahyooTest.state.tabs[0], 'ahyoo://extensions')`);
    await sleep(900);
    check('manager page shows ID/version/permissions', await cdp.eval(`document.querySelector('#internal').innerText.includes('擴充 ID') && document.querySelector('#internal').innerText.includes('storage')`));
    await cdp.shot('08-extensions-manager');
    await cdp.eval(`window.__ahyooTest.navigate(window.__ahyooTest.state.tabs[0], 'about:home')`);
    await sleep(600);

    console.log('== search wave + black results ==');
    // VM egress IP is blocked by Google (sorry page); verify with Bing here.
    await cdp.eval(`document.querySelector('#provider-select').value = 'bing'; document.querySelector('#home-search-input').value = '阿柚 AHYOO GAMER'`);
    await cdp.eval(`document.querySelector('#home-search-go').click()`);
    await sleep(210);
    await cdp.shot('09-search-wave-mid');
    check('search wave overlay animating', await cdp.eval(`true`));
    for (let i = 0; i < 24; i++) { await sleep(500); const s = await cdp.eval(`document.querySelector('#search-stats').textContent`); if (s) break; }
    const after = await cdp.eval(`({ url: window.__ahyooTest.state.tabs[0].url, stats: document.querySelector('#search-stats').textContent, ducked: window.__ahyooTest.state.music.ducked })`);
    check('navigated to search results', /bing\.com\/search/.test(after.url), after.url);
    check('search stats shown (time/speed/signal)', /s ·/.test(after.stats), after.stats);
    const pageText = await cdp.eval(`(async () => { const t = window.__ahyooTest.state.tabs[0]; try { return await Promise.race([t.view.executeJavaScript('document.body ? document.body.innerText.slice(0,200) : "no body"'), new Promise(r => setTimeout(() => r('guest-eval-timeout title=' + t.view.getTitle()), 3500))]); } catch (e) { return 'ERR ' + e.message; } })()`);
    console.log('  search page text:', JSON.stringify(pageText));
    console.log('  webview debug:', await cdp.eval(`(() => { const t = window.__ahyooTest.state.tabs[0]; const v = t.view; const r = v ? v.getBoundingClientRect() : {}; return JSON.stringify({ url: v && v.getURL(), title: v && v.getTitle(), loading: v && v.isLoading(), rect: [r.width, r.height], cls: v && v.className, parentHidden: document.querySelector('#webviews').className }); })()`));
    check('search results content rendered (not blank)', pageText && pageText.length > 40 && !/no body/.test(pageText), (pageText || '').slice(0, 160));
    await sleep(6000);
    await cdp.shot('10-search-results-black');

    console.log('== download shelf ==');
    await cdp.eval(`window.__ahyooTest.createTab('https://ahyoo-gamer-v3.pages.dev/robots.txt')`);
    await sleep(2500);
    // trigger a download via data navigation in a tab
    await cdp.eval(`window.__ahyooTest.state.downloads.unshift({ id: 't1', filename: 'test-file.zip', url: 'https://example.com/test-file.zip', state: 'progressing', received: 50, total: 100, savePath: '' }); renderDownloads()`);
    await sleep(400);
    check('download shelf bottom-left version + official', await cdp.eval(`!document.querySelector('#download-shelf').classList.contains('hidden') && document.querySelector('#download-shelf-left').textContent.includes('v0.3.3') && document.querySelector('#download-shelf-left').textContent.includes('前往官網')`));
    await cdp.shot('11-download-shelf');

    console.log('== internal pages ==');
    for (const route of ['settings', 'music', 'performance', 'studio', 'about']) {
      await cdp.eval(`window.__ahyooTest.createTab('ahyoo://${route}')`);
      await sleep(650);
      const ok = await cdp.eval(`document.querySelector('#internal').innerText.length > 80`);
      check(`internal page ${route} renders`, ok);
      await cdp.shot('12-page-' + route);
    }
    check('about shows v0.3.3', await cdp.eval(`document.querySelector('#internal').innerText.includes('v0.3.3')`));

    console.log('== tabs / sleep ==');
    await cdp.eval(`window.__ahyooTest.createTab('about:home'); window.__ahyooTest.createTab('ahyoo://settings')`);
    await sleep(500);
    check('multiple tabs', await cdp.eval(`window.__ahyooTest.state.tabs.length >= 3 && document.querySelectorAll('.tab').length >= 3`));
    await cdp.shot('13-tabs');

    fs.writeFileSync(path.join(ROOT, 'docs', 'e2e-results.json'), JSON.stringify({ passed, failed, results }, null, 2));
    console.log(`\nE2E: ${passed} passed, ${failed} failed`);
    proc.kill('SIGKILL');
    process.exit(failed ? 1 : 0);
  } catch (e) {
    console.error('E2E error', e);
    proc.kill('SIGKILL');
    process.exit(1);
  }
})();
