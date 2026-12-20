'use strict';
// v0.3.2 acceptance e2e: store, floating windows, bookmark star, AI fab,
// music analysis, uniform black search, custom API provider modal.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });
const userData = fs.mkdtempSync('/tmp/ahyoo-v032-e2e-');
const PORT = 9334;
let passed = 0, failed = 0;
const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail: detail || '' });
  if (ok) { passed++; console.log('  ✔', name, detail || ''); }
  else { failed++; console.log('  ✘ FAIL', name, detail || ''); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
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
      sleep(20000).then(() => { throw new Error('CDP timeout: ' + method); }),
    ]);
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500));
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
  try {
    let page = null;
    for (let i = 0; i < 60 && !page; i++) {
      await sleep(500);
      try {
        const r = await fetch(`http://127.0.0.1:${PORT}/json`);
        page = (await r.json()).find(t => t.type === 'page' && t.url.includes('renderer/index.html'));
      } catch {}
    }
    if (!page) throw new Error('app window did not appear');
    const cdp = await CDP.connect(page.webSocketDebuggerUrl);
    await cdp.send('Runtime.enable');
    await sleep(3000);

    console.log('== music: Game On initial + autoplay + analysis ==');
    check('initial track is Game On 1', (await cdp.eval(`document.querySelector('#np-title').textContent`)).includes('Game On'));
    check('music actually playing (not blocked)', await cdp.eval(`!window.__ahyooTest.audio.paused && window.__ahyooTest.audio.currentTime > 0`),
      await cdp.eval(`'paused=' + window.__ahyooTest.audio.paused + ' t=' + window.__ahyooTest.audio.currentTime.toFixed(2)`));
    const analysis = await cdp.eval(`window.__ahyooTest.analyzeTrack(window.__ahyooTest.state.music.list[0]).then(r => r && {duration: Math.round(r.duration), peaks: r.peaks && r.peaks.length, rms: r.rms, db: r.loudnessDb})`);
    check('real analysis: decode + peaks + loudness', analysis && analysis.duration > 100 && analysis.peaks === 64 && analysis.rms > 0, JSON.stringify(analysis));
    const badAnalysis = await cdp.eval(`window.__ahyooTest.analyzeTrack({name:'壞檔', url:'../../assets/no-such-file.ogg'}).then(r => r === null || r.partial === true).catch(() => 'threw')`);
    check('analysis failure does not crash', badAnalysis === true, String(badAnalysis));

    console.log('== floating windows (settings/vault/extensions) ==');
    await cdp.eval(`window.__ahyooTest.openFloatWindow('settings')`);
    await sleep(700);
    check('settings opens as floating window with X', await cdp.eval(`!!document.querySelector('#float-window .float-close') && document.querySelector('#float-window').textContent.includes('設定')`));
    check('page underneath not replaced (home still there)', await cdp.eval(`!document.querySelector('#home').classList.contains('hidden')`));
    await cdp.shot('70-settings-float-window');
    await cdp.eval(`document.querySelector('#float-window .float-close').click()`);
    await sleep(500);
    check('float window closes, back to page', await cdp.eval(`!document.querySelector('#float-window')`));
    await cdp.eval(`window.__ahyooTest.openFloatWindow('vault')`);
    await sleep(900);
    check('vault window renders (not blank black)', await cdp.eval(`document.querySelector('#float-window').textContent.includes('密碼保管庫') && document.querySelector('#float-window').textContent.length > 80`));
    await cdp.shot('71-vault-float-window');
    await cdp.eval(`window.__ahyooTest.closeFloatWindow()`);
    await sleep(400);
    await cdp.eval(`window.__ahyooTest.openFloatWindow('music')`);
    await sleep(1200);
    check('music window shows analysis status', await cdp.eval(`(document.querySelector('#analysis-status')||{}).textContent?.includes('已分析')`),
      await cdp.eval(`(document.querySelector('#analysis-status')||{}).textContent`));
    await cdp.shot('72-music-analysis');
    await cdp.eval(`window.__ahyooTest.closeFloatWindow()`);
    await sleep(400);

    console.log('== AI fab button ==');
    await cdp.eval(`document.querySelector('#edge-left').dispatchEvent(new MouseEvent('mouseenter'))`);
    await sleep(500);
    await cdp.eval(`document.querySelector('#ai-fab').click()`);
    await sleep(600);
    check('AI fab opens panel + fan', await cdp.eval(`document.querySelector('#side-panel').classList.contains('open') && document.querySelector('#ai-fan').classList.contains('open')`));
    await sleep(1400);
    const fanPos = await cdp.eval(`window.__ahyooFan.positions()`);
    check('arc fan: 7 unique AI icons spread on arc', fanPos.length === 7 && new Set(fanPos.map(p => p.name)).size === 7 && Math.max(...fanPos.map(p => p.x)) - Math.min(...fanPos.map(p => p.x)) > 120, JSON.stringify(fanPos.map(p => p.name + '@' + p.x + ',' + p.y)));
    await cdp.shot('81-ai-arc-fan');
    // long-press drag physics: pull first node far right, neighbour must follow (rope), release springs back
    const dragResult = await cdp.eval(`(async () => {
      const sleep2 = ms => new Promise(r => setTimeout(r, ms));
      const before = window.__ahyooFan.positions();
      const el = document.querySelectorAll('.ai-fan-node')[0];
      const opts = (x, y) => ({ pointerId: 7, clientX: x, clientY: y, bubbles: true });
      el.dispatchEvent(new PointerEvent('pointerdown', opts(before[0].x, before[0].y)));
      await sleep2(360); // long-press threshold
      el.dispatchEvent(new PointerEvent('pointermove', opts(before[0].x + 520, before[0].y - 260)));
      await sleep2(500);
      const during = window.__ahyooFan.positions();
      el.dispatchEvent(new PointerEvent('pointerup', opts(before[0].x + 520, before[0].y - 260)));
      await sleep2(1600);
      const after = window.__ahyooFan.positions();
      return { before, during, after };
    })()`);
    check('drag pulls node far + rope drags neighbour', dragResult.during[0].x - dragResult.before[0].x > 380 && dragResult.during[1].x - dragResult.before[1].x > 60,
      JSON.stringify({ n0: dragResult.during[0].x - dragResult.before[0].x, n1: dragResult.during[1].x - dragResult.before[1].x }));
    check('release springs back near home', Math.abs(dragResult.after[0].x - dragResult.after[0].hx) < 46 && Math.abs(dragResult.after[0].y - dragResult.after[0].hy) < 46,
      JSON.stringify(dragResult.after[0]));
    await cdp.shot('82-ai-arc-fan-back');
    await cdp.eval(`document.querySelector('#ai-fab').click()`);
    await sleep(500);
    check('AI fab second click closes panel', await cdp.eval(`!document.querySelector('#side-panel').classList.contains('open')`));

    console.log('== AI panel two states ==');
    await cdp.eval(`window.__ahyooTest.openSidePanel('AI 助手')`);
    await sleep(900);
    check('pick state: orb + model circles', await cdp.eval(`document.querySelector('#side-panel').dataset.aiState === 'pick' && document.querySelectorAll('.ai-model-circle').length === 7 && !!document.querySelector('#ai-orb')`));
    await cdp.shot('83-ai-pick-orb');
    await cdp.eval(`document.querySelector('#ai-pick-input').click()`);
    await sleep(700);
    check('input click opens wave chat state + chips', await cdp.eval(`document.querySelector('#side-panel').dataset.aiState === 'chat' && [...document.querySelectorAll('.ai-chip')].some(c => c.textContent.includes('生成音樂'))`));
    await cdp.shot('84-ai-wave-chat');
    await cdp.eval(`document.querySelector('#ai-expand-btn').click()`);
    await sleep(700);
    check('expand button returns to pick + mode labels', await cdp.eval(`document.querySelector('#side-panel').dataset.aiState === 'pick' && document.querySelector('#ai-mode-api').textContent.includes('建議使用 API') && document.querySelector('#ai-mode-web').textContent.includes('免費')`));
    await cdp.eval(`document.querySelector('#side-panel').classList.remove('open')`);

    console.log('== custom API provider modal ==');
    await cdp.eval(`window.__ahyooTest.openSidePanel('AI 助手'); document.querySelector('#ai-mode-api').click();`);
    await sleep(500);
    await cdp.eval(`(() => { const s = document.querySelector('#api-provider'); s.value = '__add_custom__'; s.dispatchEvent(new Event('change')); })()`);
    await sleep(500);
    check('custom provider modal opens with url+key fields', await cdp.eval(`!document.querySelector('#api-custom-modal').classList.contains('hidden') && !!document.querySelector('#api-custom-base') && !!document.querySelector('#api-custom-key')`));
    await cdp.shot('73-api-custom-provider');
    await cdp.eval(`document.querySelector('#api-custom-cancel').click(); document.querySelector('#side-panel').classList.remove('open');`);

    console.log('== bookmark star in address bar ==');
    await cdp.eval(`window.__ahyooTest.navigate(window.__ahyooTest.state.tabs[window.__ahyooTest.state.tabs.length-1], 'https://example.com/')`);
    await sleep(2500);
    check('address bar star exists', await cdp.eval(`!!document.querySelector('#url-wrap #url-bookmark-star') && !document.querySelector('#addressbar').classList.contains('hidden')`));
    await cdp.eval(`document.querySelector('#url-bookmark-star').click()`);
    await sleep(400);
    check('star adds bookmark + marked state', await cdp.eval(`window.__ahyooTest.state.bookmarks.some(b => b.url.includes('example.com')) && document.querySelector('#url-bookmark-star').classList.contains('marked')`));
    await cdp.shot('74-bookmark-star');
    await cdp.eval(`document.querySelector('#url-bookmark-star').click()`);
    await sleep(300);
    check('star again removes bookmark', await cdp.eval(`!window.__ahyooTest.state.bookmarks.some(b => b.url.includes('example.com'))`));

    console.log('== store ==');
    await cdp.eval(`window.__ahyooTest.createTab('ahyoo://store')`);
    await sleep(2500);
    check('store renders cards + categories', await cdp.eval(`document.querySelectorAll('.store-card').length >= 10 && document.querySelectorAll('.store-tab').length === 5`),
      await cdp.eval(`document.querySelectorAll('.store-card').length + ' cards'`));
    check('launcher is first card, gold, 推薦/熱門', await cdp.eval(`(() => { const c = document.querySelector('.store-card'); return c.dataset.id === 'launcher' && c.classList.contains('gold') && c.textContent.includes('推薦'); })()`));
    await cdp.shot('75-store-home');
    await cdp.eval(`document.querySelector('.store-card[data-id="launcher"]').click()`);
    await sleep(3500);
    check('launcher detail: maker + install + latest version', await cdp.eval(`document.querySelector('.store-detail').textContent.includes('Meta Muse AI') && !!document.querySelector('.store-install') && document.querySelector('.store-versions').textContent.includes('最新版本')`),
      await cdp.eval(`document.querySelector('.store-versions h3')?.textContent || document.querySelector('.store-versions').textContent.slice(0,120)`));
    await cdp.shot('76-store-launcher-detail');
    await cdp.eval(`document.querySelector('.store-others-btn')?.click()`);
    await sleep(500);
    const versionRows = await cdp.eval(`document.querySelectorAll('.store-version-row').length`);
    check('other versions accordion expands with dates', versionRows >= 5, versionRows + ' versions');
    await cdp.eval(`document.querySelectorAll('.store-version-head')[1]?.click()`);
    await sleep(500);
    check('version accordion opens one body', await cdp.eval(`document.querySelectorAll('.store-version-body:not(.hidden)').length === 1`));
    await cdp.shot('77-store-versions-accordion');
    await cdp.eval(`document.querySelector('.store-install').click()`);
    await sleep(700);
    check('install popup shows latest + download asset', await cdp.eval(`!!document.querySelector('#store-install-popup') && document.querySelector('#store-install-popup').textContent.includes('最新版本') && document.querySelectorAll('#store-install-popup .store-asset-btn').length >= 1`));
    await cdp.shot('78-store-install-popup');
    await cdp.eval(`document.querySelector('#store-install-close').click()`);
    await cdp.eval(`document.querySelector('.store-back').click()`);
    await sleep(900);
    check('back shrinks to grid', await cdp.eval(`!document.querySelector('.store-grid').classList.contains('hidden') && document.querySelectorAll('.store-card').length >= 10`));
    // extensions category (GlassFlow) + browser unpublished honesty
    await cdp.eval(`[...document.querySelectorAll('.store-tab')].find(b => b.textContent === '擴充功能').click()`);
    await sleep(600);
    check('extensions category shows GlassFlow', await cdp.eval(`document.querySelector('.store-card')?.dataset.id === 'glassflow'`));
    await cdp.eval(`document.querySelector('.store-card[data-id="glassflow"]').click()`);
    await sleep(3000);
    check('GlassFlow detail with install asset', await cdp.eval(`document.querySelector('.store-detail').textContent.includes('GlassFlow') && document.querySelector('.store-versions').textContent.includes('v1.0.0_GlassFlow')`),
      await cdp.eval(`document.querySelector('.store-versions').textContent.slice(0,140)`));
    await cdp.shot('79-store-glassflow');
    await cdp.eval(`document.querySelector('.store-close').click()`);
    await sleep(600);
    await cdp.eval(`[...document.querySelectorAll('.store-tab')].find(b => b.textContent === '應用程式').click()`);
    await sleep(500);
    await cdp.eval(`document.querySelector('.store-card[data-id="browser"]').click()`);
    await sleep(3000);
    check('browser detail honest: 尚未發佈 (no GitHub release)', await cdp.eval(`document.querySelector('.store-versions').textContent.includes('尚未發佈')`));

    console.log('== uniform black search ==');
    await cdp.eval(`window.__ahyooTest.createTab('about:home')`);
    await sleep(800);
    await cdp.eval(`window.__ahyooTest.openSidePanel('AI 助手')`);
    await sleep(400);
    await cdp.eval(`window.__ahyooTest.doSearch('123', 'google')`);
    await sleep(6000);
    check('AI panel auto-closed on search', await cdp.eval(`!document.querySelector('#side-panel').classList.contains('open')`));
    const dark = await cdp.eval(`(async () => {
      const t = window.__ahyooTest.state.tabs.find(x => x.id === window.__ahyooTest.state.activeId);
      if (!t || !t.view) return 'no-view';
      try {
        return await t.view.executeJavaScript(\`(() => {
          const cs = getComputedStyle(document.body);
          const style = !!document.getElementById('ahyoo-dark-search');
          let whiteBlocks = 0, total = 0;
          for (const el of document.querySelectorAll('div,span,section')) {
            const r = el.getBoundingClientRect();
            if (r.width < 120 || r.height < 30) continue;
            total++;
            const bg = getComputedStyle(el).backgroundColor;
            const m = bg.match(/rgba?\\\\((\\\\d+), (\\\\d+), (\\\\d+)(?:, ([\\\\d.]+))?\\\\)/);
            if (m && +m[1] > 200 && +m[2] > 200 && +m[3] > 200 && (m[4] === undefined || +m[4] > 0.5)) whiteBlocks++;
          }
          return { url: location.href.slice(0, 60), bodyBg: cs.backgroundColor, style, whiteBlocks, total };
        })()\`);
      } catch (e) { return 'err:' + e.message; }
    })()`);
    console.log('  dark search probe:', JSON.stringify(dark));
    check('search page dark style injected at document_start', dark && dark.style === true, JSON.stringify(dark));
    check('no big white blocks on search results', dark && dark.whiteBlocks === 0, JSON.stringify(dark));
    await cdp.shot('80-search-black-uniform');

    fs.writeFileSync(path.join(ROOT, 'docs', 'e2e-v032-results.json'), JSON.stringify({ passed, failed, results }, null, 2));
    console.log(`\nv0.3.2 e2e: ${passed} passed, ${failed} failed`);
  } catch (e) {
    console.error('E2E ERROR', e);
    failed++;
  } finally {
    proc.kill('SIGKILL');
    process.exit(failed ? 1 : 0);
  }
})();
