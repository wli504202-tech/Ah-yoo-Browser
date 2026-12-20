'use strict';
// AI side panel (v0.3.3 visual rework, self-contained in this file):
// 1) Arc fan: big glowing vendor orbs arc out of the left-bottom AI button
//    on glowing curved lines, bob idly, long-press (250ms) drag with spring
//    + rope physics. A short press opens the vendor's official site in a
//    NEW TAB (no login modal any more; login happens on the official site).
// 2) Panel pick state: glowing sphere + spectrum ring/platform, vendor
//    model circles (selected one enlarged + glowing), mode pills
//    (API 建議使用 / 網頁免費，版面較簡陋), greeting with the account name,
//    suggestion chips and a capsule input. Clicking a model or the input
//    enters the chat state.
// 3) Panel chat state: flowing wave-glass left edge, translucent glass,
//    floating bubble messages, suggestion chips, capsule input. Clicking a
//    vendor chip here also opens the official site in a new tab. The expand
//    symbol at top-right returns to the pick state. API mode (user's own
//    key, incl. third-party providers) chats for real inside the panel.
// All CSS is injected from here so styles.css / index.html / app.js stay
// untouched. New tabs go through app.js's global createTab (also exposed
// as window.__ahyooTest.createTab).
(function () {
  // ---------- vendors (official sites; short press = new tab) ----------
  const VENDORS = [
    { name: 'ChatGPT',    icon: 'chatgpt',    ext: 'png', url: 'https://chatgpt.com',            color: '#2dd4bf', darkLogo: true },
    { name: 'Gemini',     icon: 'gemini',     ext: 'svg', url: 'https://gemini.google.com',      color: '#818cf8' },
    { name: 'Claude',     icon: 'claude',     ext: 'svg', url: 'https://claude.ai',              color: '#e08a63' },
    { name: 'Grok',       icon: 'grok',       ext: 'png', url: 'https://grok.com',               color: '#e5e7eb' },
    { name: 'DeepSeek',   icon: 'deepseek',   ext: 'svg', url: 'https://chat.deepseek.com',      color: '#5786fe' },
    { name: 'Perplexity', icon: 'perplexity', ext: 'svg', url: 'https://perplexity.ai',          color: '#1fb8cd' },
    { name: 'Copilot',    icon: 'copilot',    ext: 'png', url: 'https://copilot.microsoft.com',  color: '#f472b6' },
    { name: 'Qwen',       icon: 'qwen',       ext: 'svg', url: 'https://chat.qwen.ai',           color: '#a78bfa' },
  ];
  const API_PROVIDERS = {
    openai: { name: 'OpenAI', base: 'https://api.openai.com/v1', kind: 'openai' },
    anthropic: { name: 'Anthropic Claude', base: 'https://api.anthropic.com/v1', kind: 'anthropic' },
    gemini: { name: 'Google Gemini', base: 'https://generativelanguage.googleapis.com/v1beta', kind: 'gemini' },
    openrouter: { name: 'OpenRouter', base: 'https://openrouter.ai/api/v1', kind: 'openai' },
    deepseek: { name: 'DeepSeek', base: 'https://api.deepseek.com/v1', kind: 'openai' },
  };
  const customProviders = JSON.parse(localStorage.getItem('ahyoo-ai-custom-providers') || '{}');
  for (const [id, cp] of Object.entries(customProviders)) {
    API_PROVIDERS[id] = { name: cp.name, base: cp.base, kind: 'openai', custom: true };
  }
  const state = {
    mode: 'web', webProvider: 'ChatGPT', webAccount: '', webModels: [],
    apiProvider: 'openai', apiModels: [], apiModel: '', history: [],
  };
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const notify = (msg, kind) => { if (typeof toast === 'function') toast(msg, kind); };

  function vendorIcon(ai, cls) {
    const img = document.createElement('img');
    if (cls) img.className = cls;
    if (ai.darkLogo) img.classList.add('ai-logo-dark');
    img.src = `../../assets/icons/${ai.icon}.${ai.ext}`;
    img.alt = ai.name;
    img.draggable = false;
    return img;
  }
  function accountName() {
    return state.webAccount || window.__ahyooProfileName || '訪客';
  }
  function greet() {
    const el = $('#ai-greeting');
    if (el) el.textContent = `${accountName()}，我可以為您做什麼服務？`;
  }

  // Open a vendor's official site in a new tab via app.js's createTab.
  let lastOpened = null;
  function openVendor(ai) {
    state.webProvider = ai.name;
    lastOpened = { name: ai.name, url: ai.url, at: Date.now() };
    renderProviders();
    renderModelCircles();
    const nameEl = $('#ai-orb-name');
    if (nameEl) nameEl.textContent = ai.name;
    setFanOpen(false);
    const panel = $('#side-panel');
    if (panel) panel.classList.remove('open');
    const create = (window.__ahyooTest && window.__ahyooTest.createTab)
      || (typeof createTab === 'function' ? createTab : null);
    if (create) create(ai.url);
    else window.open(ai.url, '_blank');
    notify(`已在新分頁開啟 ${ai.name} 官方網站`, 'success');
    return ai.url;
  }

  // Vendor chips inside the chat state: click = official site, new tab.
  function renderProviders() {
    const wrap = $('#ai-web-providers'); if (!wrap) return;
    wrap.innerHTML = '';
    for (const ai of VENDORS) {
      const b = document.createElement('button');
      b.className = 'ai-provider' + (state.webProvider === ai.name ? ' active' : '');
      b.style.setProperty('--c', ai.color);
      b.title = `在新分頁開啟 ${ai.name} 官方網站`;
      b.append(vendorIcon(ai), document.createTextNode(ai.name));
      b.onclick = () => openVendor(ai);
      wrap.appendChild(b);
    }
    buildFan();
  }

  // ---------- AI arc fan: big glowing orbs + spring/rope physics ----------
  // Home positions trace a wavy arc up the left side (fractions of the
  // window, bottom -> top), like the concept art. Orbs bob idly; a long
  // press (250ms) grabs one and dragging stretches the rope chain so the
  // neighbours get pulled along; release springs everything back home.
  const FAN_HOME = [
    [0.095, 0.815], [0.150, 0.718], [0.105, 0.622], [0.155, 0.528],
    [0.112, 0.435], [0.165, 0.345], [0.120, 0.252], [0.170, 0.160],
  ];
  const fanPhys = { nodes: [], raf: 0, open: false, drag: null, openAt: 0, last: 0 };
  function buildFan() {
    const fan = $('#ai-fan');
    if (!fan) return;
    if (fan.dataset.built === '1' && fanPhys.nodes.length === VENDORS.length) return;
    fan.dataset.built = '1';
    document.body.appendChild(fan); // escape sidebar transform containing block
    fan.innerHTML = '<svg id="ai-fan-lines"></svg>';
    fanPhys.nodes = VENDORS.map((ai, i) => {
      const b = document.createElement('button');
      b.className = 'ai-fan-node';
      b.dataset.name = ai.name;
      b.title = `${ai.name} 官方網站（新分頁）· 長按可拖曳`;
      b.style.setProperty('--c', ai.color);
      const orb = document.createElement('span');
      orb.className = 'ai-fan-orb';
      orb.appendChild(vendorIcon(ai));
      const label = document.createElement('span');
      label.className = 'ai-fan-label';
      label.textContent = ai.name;
      b.append(orb, label);
      fan.appendChild(b);
      const node = { ai, el: b, i, x: 0, y: 0, vx: 0, vy: 0, hx: 0, hy: 0, phase: i * 1.37 };
      attachFanPointer(node);
      return node;
    });
    layoutFan(true);
  }
  function fanAnchor() {
    const fab = $('#ai-fab');
    if (!fab) return { x: 40, y: innerHeight - 60 };
    const r = fab.getBoundingClientRect();
    if (!r.width) return { x: 40, y: innerHeight - 60 };
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  function layoutFan(snap) {
    const a = fanAnchor();
    const orb = Math.max(72, Math.min(94, innerHeight * 0.1));
    document.documentElement.style.setProperty('--ai-orb-size', orb + 'px');
    fanPhys.nodes.forEach((node, i) => {
      const [fx, fy] = FAN_HOME[i] || [0.12, 0.8 - i * 0.09];
      node.hx = Math.max(64, Math.min(innerWidth * 0.32, fx * innerWidth));
      node.hy = Math.max(84, Math.min(innerHeight - 84, fy * innerHeight));
      if (snap) { node.x = a.x; node.y = a.y; node.vx = 0; node.vy = 0; }
    });
  }
  function attachFanPointer(node) {
    let pressTimer = 0, startX = 0, startY = 0, longPressed = false;
    node.el.addEventListener('pointerdown', e => {
      e.preventDefault();
      try { node.el.setPointerCapture(e.pointerId); } catch {}
      startX = e.clientX; startY = e.clientY; longPressed = false;
      pressTimer = setTimeout(() => {
        longPressed = true;
        fanPhys.drag = { node, dx: node.x - startX, dy: node.y - startY };
        node.el.classList.add('dragging');
      }, 250);
    });
    node.el.addEventListener('pointermove', e => {
      if (fanPhys.drag && fanPhys.drag.node === node) {
        node.x = e.clientX + fanPhys.drag.dx;
        node.y = e.clientY + fanPhys.drag.dy;
        node.vx = 0; node.vy = 0;
      } else if (Math.hypot(e.clientX - startX, e.clientY - startY) > 9) {
        clearTimeout(pressTimer);
      }
    });
    const finish = e => {
      clearTimeout(pressTimer);
      const wasDrag = fanPhys.drag && fanPhys.drag.node === node;
      if (wasDrag) { fanPhys.drag = null; node.el.classList.remove('dragging'); }
      else if (!longPressed && Math.hypot(e.clientX - startX, e.clientY - startY) <= 9) {
        openVendor(node.ai); // short press: official site in a new tab
      }
      longPressed = false;
    };
    node.el.addEventListener('pointerup', finish);
    node.el.addEventListener('pointercancel', finish);
  }
  function fanStep(now) {
    if (!fanPhys.open) return;
    const a = fanAnchor();
    const nodes = fanPhys.nodes;
    // Time-based substeps so the spring settles in real time even when
    // the frame rate drops (heavy home wave canvas / software rendering).
    const dt = fanPhys.last ? Math.min(100, now - fanPhys.last) : 16.7;
    fanPhys.last = now;
    const steps = Math.max(1, Math.min(6, Math.round(dt / 16.7)));
    for (let step = 0; step < steps; step++) {
    for (const node of nodes) {
      if (fanPhys.drag && fanPhys.drag.node === node) continue;
      if (now - fanPhys.openAt < node.i * 65) { node.x = a.x; node.y = a.y; continue; }
      const bobX = Math.sin(now / 900 + node.phase) * 6;
      const bobY = Math.cos(now / 760 + node.phase * 1.3) * 8;
      const k = 0.075, damp = 0.7;
      node.vx = (node.vx + (node.hx + bobX - node.x) * k) * damp;
      node.vy = (node.vy + (node.hy + bobY - node.y) * k) * damp;
      node.x += node.vx; node.y += node.vy;
    }
    // Rope constraints: neighbours keep a max spacing; pulling one far
    // drags the whole chain straight along the line.
    const maxGap = 158;
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i + 1 < nodes.length; i++) {
        const p = nodes[i], q = nodes[i + 1];
        let dx = q.x - p.x, dy = q.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d <= maxGap) continue;
        const pull = (d - maxGap) / d;
        const pFixed = fanPhys.drag && fanPhys.drag.node === p;
        const qFixed = fanPhys.drag && fanPhys.drag.node === q;
        if (pFixed && !qFixed) { q.x -= dx * pull; q.y -= dy * pull; }
        else if (qFixed && !pFixed) { p.x += dx * pull; p.y += dy * pull; }
        else if (!pFixed && !qFixed) { p.x += dx * pull / 2; p.y += dy * pull / 2; q.x -= dx * pull / 2; q.y -= dy * pull / 2; }
      }
    }
    }
    const svg = $('#ai-fan-lines');
    if (svg) {
      svg.setAttribute('viewBox', `0 0 ${innerWidth} ${innerHeight}`);
      const curve = node => {
        const mx = (a.x + node.x) / 2, my = (a.y + node.y) / 2;
        const dx = node.x - a.x, dy = node.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const bend = Math.min(64, len * 0.16);
        const cx = mx - dy / len * bend, cy = my + dx / len * bend;
        return `M ${a.x} ${a.y} Q ${cx} ${cy} ${node.x} ${node.y}`;
      };
      svg.innerHTML = nodes.map(node =>
        `<path d="${curve(node)}" class="ai-fan-glow" stroke="${node.ai.color}"/>` +
        `<path d="${curve(node)}" class="ai-fan-line" stroke="${node.ai.color}"/>` +
        `<path d="${curve(node)}" class="ai-fan-flow"/>` +
        `<circle cx="${node.x}" cy="${node.y}" r="3.4" fill="${node.ai.color}" class="ai-fan-dot"/>`).join('')
        + nodes.slice(0, -1).map((node, i) =>
          `<line x1="${node.x}" y1="${node.y}" x2="${nodes[i + 1].x}" y2="${nodes[i + 1].y}" class="ai-fan-chain"/>`).join('');
    }
    for (const node of nodes) {
      node.el.style.transform = `translate(${node.x}px, ${node.y}px) translate(-50%,-50%)`;
    }
    fanPhys.raf = requestAnimationFrame(fanStep);
  }
  function setFanOpen(open) {
    const fan = $('#ai-fan');
    if (!fan) return;
    buildFan();
    fanPhys.open = open;
    fan.classList.toggle('open', open);
    cancelAnimationFrame(fanPhys.raf);
    if (open) {
      fanPhys.openAt = performance.now(); fanPhys.last = 0;
      layoutFan(true);
      fanPhys.raf = requestAnimationFrame(fanStep);
    }
  }
  addEventListener('resize', () => layoutFan(false));
  window.__ahyooFan = {
    setOpen: setFanOpen,
    isOpen: () => fanPhys.open,
    lastOpened: () => lastOpened,
    positions: () => fanPhys.nodes.map(n => ({ name: n.ai.name, x: Math.round(n.x), y: Math.round(n.y), hx: Math.round(n.hx), hy: Math.round(n.hy) })),
  };

  // ---------- API mode (user's own key; third-party providers kept) ----------
  async function apiFetch(url, init = {}) {
    if (window.ahyoo && window.ahyoo.hostFetch) {
      const r = await window.ahyoo.hostFetch(url, {
        method: init.method || 'GET', headers: init.headers || {}, body: init.body || null,
      });
      if (!r.ok) throw new Error(r.error || 'fetch failed');
      return { ok: r.status >= 200 && r.status < 300, status: r.status,
               json: async () => JSON.parse(r.body || '{}') };
    }
    return fetch(url, init);
  }
  let cachedKey = '';
  function apiKey() { return ($('#api-key').value || '').trim() || cachedKey; }
  async function loadKeyFor(providerId) {
    cachedKey = '';
    if (window.ahyoo && window.ahyoo.secretGet) {
      cachedKey = await window.ahyoo.secretGet('ai-key-' + providerId).catch(() => '');
    }
    if (!cachedKey) cachedKey = localStorage.getItem('ahyoo-ai-key-' + providerId) || '';
    $('#api-key').value = cachedKey;
    return cachedKey;
  }
  async function saveKeyFor(providerId, key) {
    cachedKey = key;
    if (window.ahyoo && window.ahyoo.secretSet) {
      await window.ahyoo.secretSet('ai-key-' + providerId, key).catch(() => {});
      localStorage.removeItem('ahyoo-ai-key-' + providerId);
    } else localStorage.setItem('ahyoo-ai-key-' + providerId, key);
  }
  async function fetchModels() {
    const p = API_PROVIDERS[state.apiProvider];
    const key = apiKey();
    const status = $('#ai-api-status');
    if (!key) { status.textContent = '請先貼上 API Key'; return; }
    status.textContent = '正在向 ' + p.name + ' 抓取模型清單…';
    try {
      let models = [];
      if (p.kind === 'anthropic') {
        const r = await apiFetch(p.base + '/models', {
          headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error?.message || ('HTTP ' + r.status));
        models = (j.data || []).map(m => m.id);
      } else if (p.kind === 'gemini') {
        const r = await apiFetch(p.base + '/models?key=' + encodeURIComponent(key));
        const j = await r.json();
        if (!r.ok) throw new Error(j.error?.message || ('HTTP ' + r.status));
        models = (j.models || []).map(m => m.name.replace(/^models\//, ''));
      } else {
        const r = await apiFetch(p.base + '/models', { headers: { Authorization: 'Bearer ' + key } });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error?.message || ('HTTP ' + r.status));
        models = (j.data || []).map(m => m.id);
      }
      state.apiModels = models;
      const sel = $('#api-model');
      sel.innerHTML = '';
      for (const m of models) {
        const o = document.createElement('option'); o.value = m; o.textContent = m; sel.appendChild(o);
      }
      state.apiModel = models[0] || '';
      sel.value = state.apiModel;
      await saveKeyFor(state.apiProvider, key);
      status.textContent = `已連接 ${p.name}，抓到 ${models.length} 個模型`;
      notify(`已連接 ${p.name}，${models.length} 個模型可用`, 'success');
      greet();
    } catch (e) {
      status.textContent = '連接失敗：' + e.message;
      notify('API 連接失敗：' + e.message, 'error');
    }
  }

  function addMsg(role, text) {
    const box = $('#ai-chat-messages');
    const el = document.createElement('div');
    el.className = 'ai-msg ' + role;
    el.textContent = text;
    box.appendChild(el);
    box.scrollTop = box.scrollHeight;
    return el;
  }

  async function sendApiChat() {
    const input = $('#api-ask');
    const q = input.value.trim();
    if (!q) return;
    if (state.mode !== 'api') setMode('api'); // typing here = API chat
    const p = API_PROVIDERS[state.apiProvider];
    const key = apiKey();
    if (!key || !state.apiModel) { notify('請先連接 API 並選擇模型', 'error'); return; }
    input.value = '';
    addMsg('user', q);
    state.history.push({ role: 'user', content: q });
    const pending = addMsg('assistant', '思考中…');
    pending.classList.add('typing');
    const prefix = window.__ahyooProfilePrompt || '';
    try {
      let answer = '';
      if (p.kind === 'anthropic') {
        const r = await apiFetch(p.base + '/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json', 'x-api-key': key,
            'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true',
          },
          body: JSON.stringify({
            model: state.apiModel, max_tokens: 2048,
            system: prefix || undefined,
            messages: state.history.map(m => ({ role: m.role, content: m.content })),
          }),
        });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error?.message || ('HTTP ' + r.status));
        answer = (j.content || []).map(c => c.text || '').join('');
      } else if (p.kind === 'gemini') {
        const r = await apiFetch(`${p.base}/models/${state.apiModel}:generateContent?key=${encodeURIComponent(key)}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: state.history.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
          }),
        });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error?.message || ('HTTP ' + r.status));
        answer = j.candidates?.[0]?.content?.parts?.map(x => x.text || '').join('') || '';
      } else {
        const messages = [];
        if (prefix) messages.push({ role: 'system', content: prefix });
        messages.push(...state.history);
        const r = await apiFetch(p.base + '/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
          body: JSON.stringify({ model: state.apiModel, messages }),
        });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error?.message || ('HTTP ' + r.status));
        answer = j.choices?.[0]?.message?.content || '';
      }
      pending.textContent = answer || '（模型沒有回傳內容）';
      state.history.push({ role: 'assistant', content: answer });
    } catch (e) {
      pending.textContent = 'API 連線失敗：' + e.message;
    }
    pending.classList.remove('typing');
    $('#ai-chat-messages').scrollTop = $('#ai-chat-messages').scrollHeight;
  }

  // ---------- two-state panel: pick (sphere) <-> chat (wave glass) ----------
  let aiPanelState = 'pick';
  function setPanelState(next) {
    aiPanelState = next;
    const panel = $('#side-panel');
    if (panel) panel.dataset.aiState = next;
    const expand = $('#ai-expand-btn');
    if (expand) expand.title = next === 'pick' ? '展開聊天室' : '回到模型選擇';
    if (next === 'chat') {
      greet();
      const ask = $('#api-ask');
      if (ask) setTimeout(() => ask.focus(), 380);
    }
  }
  function renderModelCircles() {
    const wrap = $('#ai-model-circles');
    if (!wrap) return;
    wrap.innerHTML = '';
    for (const ai of VENDORS) {
      const b = document.createElement('button');
      const selected = state.webProvider === ai.name;
      b.className = 'ai-model-circle' + (selected ? ' selected' : '');
      b.style.setProperty('--c', ai.color);
      b.title = ai.name;
      const orb = document.createElement('span');
      orb.className = 'ai-model-orb';
      orb.appendChild(vendorIcon(ai));
      const label = document.createElement('span');
      label.className = 'ai-model-label';
      label.textContent = ai.name;
      b.append(orb, label);
      b.onclick = () => {
        state.webProvider = ai.name;
        $('#ai-orb-name').textContent = ai.name;
        renderModelCircles();
        renderProviders();
        setMode('web');
        setPanelState('chat'); // pick a model -> wave-glass chat room
      };
      wrap.appendChild(b);
    }
  }

  // Glowing sphere + spectrum ring + elliptical spectrum platform.
  let orbRaf = 0;
  function drawOrb(now) {
    orbRaf = requestAnimationFrame(drawOrb);
    const canvas = $('#ai-orb');
    const panel = $('#side-panel');
    if (!canvas || !panel || !panel.classList.contains('open') || aiPanelState !== 'pick') return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    const cx = W / 2, cy = H / 2 - 34, R = 118;
    ctx.clearRect(0, 0, W, H);

    // elliptical spectrum platform under the sphere
    for (let i = 0; i < 96; i++) {
      const ang = i / 96 * Math.PI * 2;
      const ex = cx + Math.cos(ang) * 252;
      const ey = cy + R + 34 + Math.sin(ang) * 40;
      const amp = 14 + Math.abs(Math.sin(now / 380 + i * 0.42)) * 52
        + Math.abs(Math.sin(now / 170 + i * 1.31)) * 16;
      const hue = 195 + (i / 96) * 140;
      ctx.strokeStyle = `hsla(${hue}, 96%, 66%, ${0.35 + Math.abs(Math.sin(ang)) * 0.55})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex, ey - amp);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(232,121,249,.55)';
    ctx.lineWidth = 2.5;
    ctx.shadowColor = 'rgba(217,70,239,.9)';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.ellipse(cx, cy + R + 36, 258, 42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // spectrum ring around the sphere
    for (let i = 0; i < 84; i++) {
      const ang = i / 84 * Math.PI * 2;
      const amp = 10 + Math.abs(Math.sin(now / 420 + i * 0.55)) * 34
        + Math.abs(Math.sin(now / 190 + i * 1.7)) * 10;
      const hue = 280 + Math.sin(i / 84 * Math.PI * 2) * 62;
      ctx.strokeStyle = `hsla(${hue}, 96%, 68%, .92)`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * (R + 16), cy + Math.sin(ang) * (R + 16));
      ctx.lineTo(cx + Math.cos(ang) * (R + 16 + amp), cy + Math.sin(ang) * (R + 16 + amp));
      ctx.stroke();
    }

    // glowing sphere with swirling energy
    const pulse = 1 + Math.sin(now / 600) * 0.035;
    const r = R * pulse;
    const g = ctx.createRadialGradient(cx - 42, cy - 52, 10, cx, cy, r);
    g.addColorStop(0, 'rgba(255,255,255,.98)');
    g.addColorStop(0.3, 'rgba(240,171,252,.94)');
    g.addColorStop(0.62, 'rgba(168,85,247,.9)');
    g.addColorStop(0.86, 'rgba(79,70,229,.82)');
    g.addColorStop(1, 'rgba(34,211,238,.6)');
    ctx.shadowColor = 'rgba(217,70,239,.95)';
    ctx.shadowBlur = 64;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    for (let s = 0; s < 6; s++) {
      const ph = now / 1400 + s * 1.05;
      ctx.strokeStyle = s % 2 ? 'rgba(103,232,249,.75)' : 'rgba(249,168,212,.8)';
      ctx.lineWidth = 5 - s * 0.4;
      ctx.beginPath();
      ctx.moveTo(cx - r, cy + Math.sin(ph) * r * 0.55);
      ctx.bezierCurveTo(
        cx - r * 0.35, cy - r * 0.75 + Math.cos(ph) * 26,
        cx + r * 0.4, cy + r * 0.8 + Math.sin(ph * 1.3) * 26,
        cx + r, cy - Math.cos(ph) * r * 0.5);
      ctx.stroke();
    }
    const hi = ctx.createRadialGradient(cx - 46, cy - 58, 2, cx - 46, cy - 58, 62);
    hi.addColorStop(0, 'rgba(255,255,255,.95)');
    hi.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hi;
    ctx.beginPath(); ctx.arc(cx - 46, cy - 58, 62, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    const rim = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    rim.addColorStop(0, 'rgba(103,232,249,.95)');
    rim.addColorStop(0.5, 'rgba(232,121,249,.95)');
    rim.addColorStop(1, 'rgba(251,113,133,.9)');
    ctx.strokeStyle = rim;
    ctx.lineWidth = 3.5;
    ctx.shadowColor = 'rgba(232,121,249,.9)';
    ctx.shadowBlur = 22;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
    // orbiting particles
    for (let i = 0; i < 14; i++) {
      const ang = now / 1600 + i * (Math.PI * 2 / 14);
      const px = cx + Math.cos(ang) * (r + 34 + Math.sin(now / 500 + i) * 8);
      const py = cy + Math.sin(ang) * (r + 30) * 0.92;
      ctx.fillStyle = `hsla(${200 + i * 11}, 96%, 76%, .9)`;
      ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2); ctx.fill();
    }
  }

  function setMode(mode) {
    state.mode = mode;
    $('#ai-mode-web').classList.toggle('active', mode === 'web');
    $('#ai-mode-api').classList.toggle('active', mode === 'api');
    $('#ai-web-pane').classList.toggle('hidden', mode !== 'web');
    $('#ai-api-pane').classList.toggle('hidden', mode !== 'api');
    const panel = $('#side-panel');
    // The embedded official-page webview is retired for AI (vendors open in
    // a new tab now); extension side panels still use it via ext-mode.
    if (panel && !panel.classList.contains('ext-mode')) {
      $('#side-panel-view').classList.add('hidden');
    }
    const ask = $('#api-ask');
    if (ask) ask.placeholder = mode === 'api'
      ? '輸入訊息，開始對話…'
      : '輸入訊息，開始對話…（送出切到 API 聊天）';
  }

  // ---------- injected CSS (overrides styles.css; no other file touched) ----------
  const AI_CSS = `
  .ai-logo-dark{filter:invert(1);mix-blend-mode:screen}
  /* ===== arc fan: big glowing orbs ===== */
  #ai-fan{position:fixed;inset:0;pointer-events:none;z-index:58;opacity:0;transition:opacity .3s}
  #ai-fan.open{opacity:1;pointer-events:none}
  #ai-fan-lines{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
  #ai-fan .ai-fan-glow{fill:none;stroke-width:7;opacity:.16;stroke-linecap:round}
  #ai-fan .ai-fan-line{fill:none;stroke-width:2;opacity:.8;stroke-linecap:round;filter:drop-shadow(0 0 6px rgba(232,121,249,.85))}
  #ai-fan .ai-fan-flow{fill:none;stroke:rgba(255,255,255,.5);stroke-width:2.2;stroke-linecap:round;stroke-dasharray:1 18;animation:ai-flow 1.1s linear infinite}
  @keyframes ai-flow{to{stroke-dashoffset:-17}}
  #ai-fan .ai-fan-chain{stroke:rgba(103,232,249,.35);stroke-width:1.2;stroke-dasharray:4 5}
  #ai-fan .ai-fan-dot{filter:drop-shadow(0 0 8px currentColor)}
  #ai-fan .ai-fan-node{position:absolute;left:0;top:0;pointer-events:auto;display:flex;flex-direction:column;align-items:center;gap:7px;
    width:calc(var(--ai-orb-size,90px) + 26px);padding:0;background:none;border:none;box-shadow:none;backdrop-filter:none;
    cursor:grab;touch-action:none;user-select:none;will-change:transform;font:inherit}
  #ai-fan .ai-fan-orb{position:relative;width:var(--ai-orb-size,90px);height:var(--ai-orb-size,90px);border-radius:50%;
    display:grid;place-items:center;border:2px solid var(--c);
    background:
      radial-gradient(circle at 32% 26%,rgba(255,255,255,.42),rgba(255,255,255,.07) 40%,transparent 62%),
      radial-gradient(circle at 72% 88%,color-mix(in srgb,var(--c) 58%,transparent),transparent 68%),
      radial-gradient(circle at 50% 55%,rgba(30,24,64,.88),rgba(7,7,22,.94));
    box-shadow:0 0 26px color-mix(in srgb,var(--c) 78%,transparent),0 0 68px color-mix(in srgb,var(--c) 42%,transparent),
      0 18px 44px rgba(0,0,0,.62),inset 0 0 26px color-mix(in srgb,var(--c) 34%,transparent),inset 0 2px 3px rgba(255,255,255,.5);
    transition:transform .28s cubic-bezier(.2,.9,.25,1.4),box-shadow .28s}
  #ai-fan .ai-fan-orb::before{content:"";position:absolute;inset:-9px;border-radius:50%;
    border:1.5px dashed color-mix(in srgb,var(--c) 62%,transparent);opacity:.75;animation:ai-spin 14s linear infinite}
  #ai-fan .ai-fan-orb::after{content:"";position:absolute;left:16%;top:9%;width:42%;height:26%;border-radius:50%;
    background:radial-gradient(ellipse at center,rgba(255,255,255,.75),transparent 70%);transform:rotate(-18deg);pointer-events:none}
  @keyframes ai-spin{to{transform:rotate(360deg)}}
  #ai-fan .ai-fan-node:hover .ai-fan-orb{transform:scale(1.09);
    box-shadow:0 0 38px var(--c),0 0 92px color-mix(in srgb,var(--c) 55%,transparent),0 20px 48px rgba(0,0,0,.65),
      inset 0 0 30px color-mix(in srgb,var(--c) 42%,transparent),inset 0 2px 3px rgba(255,255,255,.55)}
  #ai-fan .ai-fan-node.dragging{cursor:grabbing}
  #ai-fan .ai-fan-node.dragging .ai-fan-orb{transform:scale(1.14);border-color:#67e8f9;
    box-shadow:0 0 44px rgba(103,232,249,.95),0 0 100px rgba(103,232,249,.5),0 24px 54px rgba(0,0,0,.7)}
  #ai-fan .ai-fan-orb img{width:52%;height:52%;object-fit:contain;background:none;padding:0;border-radius:0;
    filter:drop-shadow(0 0 10px color-mix(in srgb,var(--c) 72%,transparent))}
  #ai-fan .ai-fan-orb img.ai-logo-dark{filter:invert(1);mix-blend-mode:screen}
  #ai-fan .ai-fan-label{font-size:13px;font-weight:700;color:#fff;letter-spacing:.02em;padding:2px 11px;border-radius:99px;
    background:rgba(5,5,18,.52);border:1px solid color-mix(in srgb,var(--c) 45%,transparent);backdrop-filter:blur(8px);
    text-shadow:0 0 12px color-mix(in srgb,var(--c) 80%,transparent);white-space:nowrap}

  /* ===== side panel shared ===== */
  #side-panel{width:432px;max-width:94vw;contain:none;overflow:visible;
    background:linear-gradient(175deg,rgba(34,22,72,.96),rgba(10,8,30,.98) 58%,rgba(6,18,36,.98));
    border-left:1px solid rgba(240,171,252,.34);border-radius:26px 0 0 26px;
    box-shadow:-28px 0 80px rgba(0,0,0,.62),-6px 0 34px rgba(168,85,247,.34)}
  #ai-wave-edge{position:absolute;left:-58px;top:0;width:74px;height:100%;pointer-events:none;opacity:0;transition:opacity .45s;z-index:-1}
  #ai-bubbles{position:absolute;inset:0;overflow:hidden;pointer-events:none;border-radius:inherit}
  #ai-bubbles span{position:absolute;border-radius:50%;filter:blur(16px);opacity:.32;animation:ai-float 9s ease-in-out infinite alternate}
  @keyframes ai-float{from{transform:translateY(14px)}to{transform:translateY(-22px)}}
  #side-panel-head{position:relative;z-index:2;border-bottom:none;padding:16px 18px 6px;font-size:16.5px;letter-spacing:.03em}
  #side-panel-title{text-shadow:0 0 18px rgba(232,121,249,.75)}
  #ai-expand-btn{width:34px;height:34px;border-radius:11px;background:rgba(255,255,255,.08);
    border:1px solid rgba(240,171,252,.38);display:grid;place-items:center;margin-left:auto}
  #ai-expand-btn:hover{background:rgba(168,85,247,.5);box-shadow:0 0 18px rgba(217,70,239,.6)}
  #side-panel-close{width:34px;height:34px;border-radius:11px;background:rgba(255,255,255,.08);
    border:1px solid rgba(255,255,255,.14);display:grid;place-items:center;margin-left:8px}
  #side-panel>*:not(#ai-wave-edge):not(#ai-bubbles){position:relative;z-index:1}
  #side-panel>#ai-wave-edge{position:absolute;z-index:0}
  #side-panel>#ai-bubbles{position:absolute;z-index:0}

  /* ===== pick state: sphere + model circles ===== */
  #ai-orb-wrap{display:flex;flex-direction:column;align-items:center;padding:2px 14px 0;overflow:hidden;
    transition:opacity .4s,transform .45s cubic-bezier(.2,.9,.25,1),max-height .45s;max-height:560px}
  #ai-orb{width:352px;height:238px;max-width:100%}
  #ai-orb-name{font-weight:800;font-size:19px;margin:-8px 0 2px;color:#fff;text-shadow:0 0 20px rgba(232,121,249,.9)}
  #ai-orb-sub{font-size:11.5px;color:#b9b0e8;margin-bottom:12px;letter-spacing:.06em}
  #ai-model-circles{display:flex;gap:8px 14px;flex-wrap:wrap;justify-content:center;padding:4px 2px 14px;max-width:392px}
  .ai-model-circle{display:flex;flex-direction:column;align-items:center;gap:5px;width:74px;padding:0;background:none;border:none;
    font-size:11px;color:#cfc8f5;opacity:.78;transition:opacity .3s,transform .3s}
  .ai-model-orb{position:relative;width:60px;height:60px;border-radius:50%;display:grid;place-items:center;
    border:1.8px solid color-mix(in srgb,var(--c) 66%,transparent);
    background:radial-gradient(circle at 32% 26%,rgba(255,255,255,.34),transparent 46%),
      radial-gradient(circle at 72% 88%,color-mix(in srgb,var(--c) 46%,transparent),transparent 68%),
      radial-gradient(circle at 50% 55%,rgba(28,22,60,.9),rgba(8,8,24,.95));
    box-shadow:0 0 16px color-mix(in srgb,var(--c) 42%,transparent),inset 0 0 16px color-mix(in srgb,var(--c) 26%,transparent);
    transition:transform .32s cubic-bezier(.2,.9,.25,1.45),box-shadow .32s}
  .ai-model-orb img{width:30px;height:30px;object-fit:contain;background:none;padding:0;border-radius:0}
  .ai-model-circle:hover{opacity:1}
  .ai-model-circle:hover .ai-model-orb{transform:translateY(-4px) scale(1.06)}
  .ai-model-circle.selected{opacity:1;color:#fff;font-weight:700}
  .ai-model-circle.selected .ai-model-orb{transform:scale(1.24);border-color:var(--c);
    box-shadow:0 0 30px var(--c),0 0 66px color-mix(in srgb,var(--c) 52%,transparent),
      inset 0 0 22px color-mix(in srgb,var(--c) 40%,transparent)}
  .ai-model-circle.selected .ai-model-orb::before{content:"";position:absolute;inset:-8px;border-radius:50%;
    border:1.5px dashed color-mix(in srgb,var(--c) 72%,transparent);animation:ai-spin 12s linear infinite}

  /* mode pills: API 建議 first, 網頁免費版面較簡陋 second */
  #ai-mode-tabs{display:flex;gap:9px;padding:10px 18px 4px}
  #ai-mode-api{order:-1}
  #ai-mode-tabs button{flex:1;padding:11px 6px;border-radius:99px;background:rgba(255,255,255,.06);
    border:1px solid rgba(240,171,252,.3);font-size:12.8px;font-weight:650;color:#d8d2ff;transition:.28s;white-space:nowrap}
  #ai-mode-tabs button:hover{border-color:rgba(240,171,252,.75);color:#fff}
  #ai-mode-tabs button.active{background:linear-gradient(92deg,#7c3aed,#d946ef 58%,#ec4899);color:#fff;border-color:transparent;
    box-shadow:0 6px 24px rgba(217,70,239,.55),inset 0 1px 0 rgba(255,255,255,.45)}

  #ai-greeting{padding:12px 22px 4px;font-size:16px;font-weight:700;color:#fff;line-height:1.55;
    text-shadow:0 0 16px rgba(232,121,249,.45)}
  #side-panel[data-ai-state="pick"] #ai-greeting{border-left:3px solid #e879f9;margin:10px 18px 0;padding:2px 0 2px 14px}
  #ai-chips{display:flex;gap:8px;flex-wrap:wrap;padding:12px 18px 2px}
  .ai-chip{padding:8px 14px;border-radius:99px;font-size:12.5px;color:#efeaff;
    background:linear-gradient(92deg,rgba(168,85,247,.34),rgba(34,211,238,.2));
    border:1px solid rgba(240,171,252,.45);transition:.25s}
  .ai-chip:hover{box-shadow:0 0 18px rgba(217,70,239,.6);transform:translateY(-1px)}
  #ai-pick-input{margin:auto 18px 20px;padding:16px 22px;border-radius:99px;text-align:left;color:#a79fd4;font-size:14.5px;
    background:linear-gradient(92deg,rgba(124,58,237,.2),rgba(34,211,238,.12));border:1.5px solid rgba(240,171,252,.48);
    box-shadow:inset 0 0 22px rgba(168,85,247,.18);transition:.3s}
  #ai-pick-input:hover{border-color:#f0abfc;color:#fff;box-shadow:0 0 26px rgba(217,70,239,.5)}
  #side-panel[data-ai-state="pick"] #ai-web-pane,
  #side-panel[data-ai-state="pick"] #ai-api-pane,
  #side-panel[data-ai-state="pick"] #side-panel-view,
  #side-panel[data-ai-state="pick"] #ai-ask-row{display:none !important}

  /* ===== chat state: flowing wave glass ===== */
  #side-panel[data-ai-state="chat"]{border-left:none;border-radius:0;
    background:linear-gradient(168deg,rgba(96,48,170,.52),rgba(16,18,58,.74) 52%,rgba(7,32,52,.82));
    backdrop-filter:blur(24px) saturate(1.55)}
  #side-panel[data-ai-state="chat"] #ai-wave-edge{opacity:1}
  #side-panel[data-ai-state="chat"] #ai-orb-wrap{opacity:0;transform:translateY(-26px) scale(.92);
    max-height:0;padding:0;pointer-events:none}
  #side-panel[data-ai-state="chat"] #ai-pick-input{display:none}
  #side-panel[data-ai-state="chat"] #ai-mode-tabs{padding-top:8px}
  #side-panel[data-ai-state="chat"] #side-panel-head{padding-left:36px}
  #side-panel[data-ai-state="chat"] #ai-mode-tabs,
  #side-panel[data-ai-state="chat"] #ai-web-pane,
  #side-panel[data-ai-state="chat"] #ai-api-pane,
  #side-panel[data-ai-state="chat"] #ai-chips{padding-left:36px}
  #side-panel[data-ai-state="chat"] #ai-ask-row{margin-left:36px}
  #side-panel[data-ai-state="chat"] #ai-greeting{align-self:flex-start;max-width:88%;margin:14px 18px 2px 72px;
    padding:13px 17px;border-radius:20px;border-bottom-left-radius:6px;font-size:15px;
    background:linear-gradient(150deg,rgba(255,255,255,.15),rgba(168,85,247,.2));
    border:1px solid rgba(240,171,252,.42);backdrop-filter:blur(12px);
    box-shadow:0 12px 34px rgba(0,0,0,.4),0 0 22px rgba(217,70,239,.24);animation:bubble-in .45s cubic-bezier(.2,.9,.25,1)}
  #side-panel[data-ai-state="chat"] #ai-greeting::before{content:"";position:absolute;left:-40px;bottom:2px;width:30px;height:30px;
    border-radius:50%;background:radial-gradient(circle at 34% 30%,#fff,#f0abfc 34%,#a855f7 66%,#22d3ee);
    box-shadow:0 0 18px rgba(217,70,239,.9)}
  #ai-web-pane,#ai-api-pane{padding:10px 18px 2px;display:flex;flex-direction:column;gap:10px}
  #ai-api-pane{flex:1;min-height:0}
  #ai-web-providers{display:flex;gap:8px;flex-wrap:wrap}
  .ai-provider{display:flex;align-items:center;gap:8px;padding:7px 14px 7px 8px;border-radius:99px;font-size:12.8px;color:#e9e4ff;
    background:rgba(255,255,255,.07);border:1px solid color-mix(in srgb,var(--c) 48%,transparent);transition:.25s}
  .ai-provider img{width:21px;height:21px;object-fit:contain;background:none;padding:0;border-radius:50%}
  .ai-provider:hover{transform:translateY(-2px);box-shadow:0 0 18px color-mix(in srgb,var(--c) 62%,transparent);color:#fff}
  .ai-provider.active{background:linear-gradient(92deg,color-mix(in srgb,var(--c) 52%,transparent),rgba(217,70,239,.4));
    color:#fff;border-color:var(--c);box-shadow:0 0 18px color-mix(in srgb,var(--c) 55%,transparent)}
  .ai-status{font-size:12px;color:#b9b0e8;line-height:1.65}
  #ai-web-models{display:none}
  .api-row{display:flex;gap:8px;align-items:center}
  #ai-api-pane select,#ai-api-pane input[type="password"]{background:rgba(12,10,34,.62);color:#fff;
    border:1px solid rgba(240,171,252,.36);border-radius:12px;padding:10px 11px;outline:none;min-width:0}
  #ai-api-pane select{max-width:46%}
  #api-key{flex:1}
  #api-connect{padding:10px 17px;border-radius:12px;font-weight:700;color:#fff;
    background:linear-gradient(92deg,#7c3aed,#d946ef);box-shadow:0 5px 18px rgba(217,70,239,.48)}
  #api-model{flex:1;max-width:none !important}
  #ai-chat-messages{flex:1;min-height:120px;overflow-y:auto;display:flex;flex-direction:column;gap:11px;padding:6px 2px}
  .ai-msg{max-width:88%;padding:12px 16px;border-radius:20px;font-size:13.8px;line-height:1.72;white-space:pre-wrap;
    user-select:text;backdrop-filter:blur(10px);animation:bubble-in .45s cubic-bezier(.2,.9,.25,1);position:relative}
  .ai-msg.user{align-self:flex-end;color:#fff;border-bottom-right-radius:6px;
    background:linear-gradient(135deg,#7c3aed,#d946ef 62%,#ec4899);
    box-shadow:0 12px 30px rgba(217,70,239,.38)}
  .ai-msg.assistant{align-self:flex-start;margin-left:40px;border-bottom-left-radius:6px;color:#f3efff;
    background:linear-gradient(150deg,rgba(255,255,255,.14),rgba(88,70,180,.22));
    border:1px solid rgba(240,171,252,.38);box-shadow:0 12px 32px rgba(0,0,0,.38)}
  .ai-msg.assistant::before{content:"";position:absolute;left:-38px;bottom:2px;width:28px;height:28px;border-radius:50%;
    background:radial-gradient(circle at 34% 30%,#fff,#f0abfc 34%,#a855f7 66%,#22d3ee);
    box-shadow:0 0 16px rgba(217,70,239,.9)}
  .ai-msg.typing{color:#f0abfc;letter-spacing:.14em}
  @keyframes bubble-in{from{opacity:0;transform:translateY(16px) scale(.94)}to{opacity:1;transform:none}}
  #side-panel[data-ai-state="chat"] #ai-chips{margin-top:auto;padding-top:14px}
  #side-panel[data-ai-state="chat"] #ai-chips::before{content:"建議提問";flex-basis:100%;font-size:12px;color:#b9b0e8;letter-spacing:.12em}
  #ai-ask-row{display:flex;gap:10px;align-items:center;margin:12px 18px 20px;padding:6px 6px 6px 22px;border-radius:99px;
    background:linear-gradient(92deg,rgba(20,14,52,.78),rgba(10,26,48,.78));
    border:1.5px solid rgba(240,171,252,.55);box-shadow:0 0 26px rgba(168,85,247,.36),inset 0 0 20px rgba(34,211,238,.1)}
  #ai-ask-row:focus-within{border-color:#f0abfc;box-shadow:0 0 34px rgba(217,70,239,.62)}
  #api-ask{flex:1;background:none;border:none;outline:none;color:#fff;font-size:14.5px;min-width:0;padding:9px 0}
  #api-ask::placeholder{color:#a79fd4}
  #api-send{flex:none;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;color:#fff;
    background:conic-gradient(from 210deg,#22d3ee,#7c3aed,#d946ef,#ec4899,#22d3ee);
    box-shadow:0 0 22px rgba(217,70,239,.72);transition:transform .25s}
  #api-send:hover{transform:scale(1.09) rotate(-6deg)}
  #ai-control-demo{align-self:flex-start;font-size:12px;opacity:.85}

  /* extension side panels keep their own plain layout */
  #side-panel.ext-mode #ai-orb-wrap,#side-panel.ext-mode #ai-mode-tabs,#side-panel.ext-mode #ai-greeting,
  #side-panel.ext-mode #ai-web-pane,#side-panel.ext-mode #ai-api-pane,#side-panel.ext-mode #ai-chips,
  #side-panel.ext-mode #ai-pick-input,#side-panel.ext-mode #ai-ask-row,#side-panel.ext-mode #ai-wave-edge,
  #side-panel.ext-mode #ai-bubbles,#side-panel.ext-mode #ai-expand-btn{display:none !important}
  #side-panel.ext-mode{background:linear-gradient(180deg,rgba(26,19,52,.98),rgba(12,9,28,.99));border-radius:0;backdrop-filter:none}
  #side-panel.ext-mode #side-panel-view{flex:1;width:100%}
  `;
  function injectCss() {
    if ($('#ai-033-style')) return;
    const style = document.createElement('style');
    style.id = 'ai-033-style';
    style.textContent = AI_CSS;
    document.head.appendChild(style);
  }

  // Decorative wave-glass edge + floating bubbles, built here so
  // index.html stays untouched.
  function decoratePanel() {
    const panel = $('#side-panel');
    if (!panel || $('#ai-wave-edge')) return;
    const wave = document.createElement('div');
    wave.id = 'ai-wave-edge';
    wave.innerHTML = `<svg width="100%" height="100%" viewBox="0 0 74 900" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="ai-wave-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#a855f7" stop-opacity=".62"/>
          <stop offset=".45" stop-color="#4f46e5" stop-opacity=".5"/>
          <stop offset=".78" stop-color="#0891b2" stop-opacity=".52"/>
          <stop offset="1" stop-color="#d946ef" stop-opacity=".55"/>
        </linearGradient>
        <linearGradient id="ai-wave-line" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#67e8f9"/>
          <stop offset=".38" stop-color="#e879f9"/>
          <stop offset=".72" stop-color="#818cf8"/>
          <stop offset="1" stop-color="#22d3ee"/>
        </linearGradient>
      </defs>
      <path d="M74,0 L46,0 C14,110 4,225 24,345 C42,455 6,565 12,705 C16,805 34,862 42,900 L74,900 Z"
        fill="url(#ai-wave-fill)"/>
      <path d="M46,0 C14,110 4,225 24,345 C42,455 6,565 12,705 C16,805 34,862 42,900"
        fill="none" stroke="url(#ai-wave-line)" stroke-width="3.2"
        style="filter:drop-shadow(0 0 9px rgba(232,121,249,.95))"/>
      <path d="M58,0 C30,120 20,235 38,350 C54,455 22,570 27,700 C30,795 44,855 52,900"
        fill="none" stroke="rgba(165,243,252,.5)" stroke-width="1.6"/>
    </svg>`;
    panel.prepend(wave);
    const bubbles = document.createElement('div');
    bubbles.id = 'ai-bubbles';
    const spots = [
      [8, 16, 120, 'rgba(217,70,239,.30)'], [72, 8, 84, 'rgba(34,211,238,.28)'],
      [84, 42, 140, 'rgba(124,58,237,.30)'], [4, 58, 92, 'rgba(59,130,246,.26)'],
      [66, 78, 118, 'rgba(236,72,153,.24)'], [18, 88, 70, 'rgba(34,211,238,.24)'],
    ];
    spots.forEach(([x, y, s, c], i) => {
      const b = document.createElement('span');
      b.style.cssText = `left:${x}%;top:${y}%;width:${s}px;height:${s}px;` +
        `background:radial-gradient(circle at 34% 30%,rgba(255,255,255,.5),${c} 58%,transparent 72%);` +
        `animation-delay:${i * -1.7}s;animation-duration:${8 + i}s`;
      bubbles.appendChild(b);
    });
    panel.prepend(bubbles);
  }

  function init() {
    injectCss();
    decoratePanel();
    const panel = $('#side-panel');

    // Sphere canvas at 2x for crispness; orb name + subtitle.
    const canvas = $('#ai-orb');
    if (canvas) { canvas.width = 704; canvas.height = 476; }
    const nameEl = $('#ai-orb-name');
    if (nameEl) {
      nameEl.textContent = state.webProvider;
      if (!$('#ai-orb-sub')) {
        const sub = document.createElement('div');
        sub.id = 'ai-orb-sub';
        sub.textContent = '選 擇 模 型 · 開 始 與 AI 對 話';
        nameEl.after(sub);
      }
    }
    // Mode pill labels (API recommended first via CSS order).
    $('#ai-mode-api').textContent = 'API（建議使用）';
    $('#ai-mode-web').textContent = '網頁（免費，版面較簡陋）';
    // Web pane status: vendors open in a new tab, no login modal.
    $('#ai-web-status').textContent =
      '點廠商會在新分頁開啟官方網站，登入在官網完成；想直接在這裡聊天，請切到 API 模式。';
    const loginModal = $('#ai-login-modal');
    if (loginModal) loginModal.classList.add('hidden');

    // Capsule input row lives at the panel bottom in chat state.
    const askRow = $('#api-ask').closest('.api-row');
    askRow.id = 'ai-ask-row';
    panel.appendChild(askRow);
    $('#api-send').innerHTML =
      '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
      '<path d="M4 12h14M13 5l7 7-7 7" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    $('#api-send').title = '送出';
    $('#ai-pick-input').textContent = '輸入訊息，開始對話…';

    // Suggestion chips (concept wording).
    const chipTexts = ['幫我整理今日待辦', '寫一封正式的 Email', '解釋複雜的概念', '腦力激盪點子', '翻譯成英文'];
    const chipsWrap = $('#ai-chips');
    while (chipsWrap.children.length < chipTexts.length) {
      const c = document.createElement('button');
      c.className = 'ai-chip';
      chipsWrap.appendChild(c);
    }
    $$('.ai-chip').forEach((chip, i) => {
      if (chipTexts[i]) chip.textContent = chipTexts[i];
      chip.onclick = () => {
        setPanelState('chat');
        setMode('api');
        $('#api-ask').value = chip.textContent;
        $('#api-ask').focus();
      };
    });

    // Panel title reads AI 聊天室 (app.js sets AI 助手 on open).
    const titleEl = $('#side-panel-title');
    const fixTitle = () => {
      if (titleEl.textContent === 'AI 助手' && !panel.classList.contains('ext-mode')) {
        titleEl.textContent = 'AI 聊天室';
      }
    };
    fixTitle();
    new MutationObserver(fixTitle).observe(titleEl, { childList: true, characterData: true, subtree: true });

    renderProviders();
    renderModelCircles();
    cancelAnimationFrame(orbRaf);
    orbRaf = requestAnimationFrame(drawOrb);
    setMode('web');
    setPanelState('pick');
    $('#ai-pick-input').onclick = () => { setMode('api'); setPanelState('chat'); };
    $('#ai-expand-btn').onclick = () => setPanelState(aiPanelState === 'pick' ? 'chat' : 'pick');
    $('#ai-mode-web').onclick = () => setMode('web');
    $('#ai-mode-api').onclick = () => { setMode('api'); if (aiPanelState === 'pick') setPanelState('chat'); };
    const loginClose = $('#ai-login-close');
    if (loginClose) loginClose.onclick = () => $('#ai-login-modal').classList.add('hidden');

    // API provider picker incl. third-party providers (kept from before).
    const provSel = $('#api-provider');
    const rebuildProviderOptions = () => {
      provSel.innerHTML = '';
      for (const [id, p] of Object.entries(API_PROVIDERS)) {
        const o = document.createElement('option'); o.value = id;
        o.textContent = p.name + (p.custom ? '（第三方）' : '');
        provSel.appendChild(o);
      }
      const add = document.createElement('option');
      add.value = '__add_custom__'; add.textContent = '＋ 新增第三方供應商…';
      provSel.appendChild(add);
      provSel.value = state.apiProvider;
    };
    rebuildProviderOptions();
    provSel.onchange = async () => {
      if (provSel.value === '__add_custom__') {
        provSel.value = state.apiProvider;
        $('#api-custom-modal').classList.remove('hidden');
        $('#api-custom-status').textContent = '';
        return;
      }
      state.apiProvider = provSel.value;
      await loadKeyFor(state.apiProvider);
      $('#api-model').innerHTML = '';
      state.apiModel = '';
      $('#ai-api-status').textContent = '尚未連接（按連接抓取模型）';
    };
    $('#api-custom-cancel').onclick = () => $('#api-custom-modal').classList.add('hidden');
    $('#api-custom-save').onclick = async () => {
      const name = $('#api-custom-name').value.trim();
      const base = $('#api-custom-base').value.trim().replace(/\/$/, '');
      const key = $('#api-custom-key').value.trim();
      const status = $('#api-custom-status');
      if (!name || !base || !key) { status.textContent = '名稱、連結、API Key 都要填'; return; }
      if (!/^https?:\/\//i.test(base)) { status.textContent = '連結要以 https:// 或 http:// 開頭'; return; }
      const id = 'custom-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Date.now().toString(36);
      API_PROVIDERS[id] = { name, base, kind: 'openai', custom: true };
      customProviders[id] = { name, base };
      localStorage.setItem('ahyoo-ai-custom-providers', JSON.stringify(customProviders));
      state.apiProvider = id;
      rebuildProviderOptions();
      $('#api-key').value = key;
      await saveKeyFor(id, key);
      status.textContent = '已儲存（Key 已加密），正在自動抓取模型清單…';
      await fetchModels();
      if (state.apiModels.length) {
        $('#api-custom-modal').classList.add('hidden');
        notify(`已新增第三方供應商 ${name}，抓到 ${state.apiModels.length} 個模型`, 'success');
      } else {
        status.textContent = '供應商已儲存，但模型抓取失敗，請檢查連結與 Key（' + $('#ai-api-status').textContent + '）';
      }
    };
    loadKeyFor(state.apiProvider);
    $('#api-connect').onclick = fetchModels;
    $('#api-model').onchange = e => { state.apiModel = e.target.value; };
    $('#api-send').onclick = sendApiChat;
    $('#api-ask').addEventListener('keydown', e => { if (e.key === 'Enter') sendApiChat(); });
    greet();
  }

  window.AhyooAI = {
    init, setMode, renderProviders, renderModelCircles, greet, state,
    fetchModels, sendApiChat, setPanelState, getPanelState: () => aiPanelState,
    openVendor, vendors: VENDORS, lastOpened: () => lastOpened,
    // Back-compat alias: the old login-modal flow is retired; this now
    // opens the vendor's official site in a new tab.
    startWebLogin: ai => openVendor(VENDORS.find(v => v.name === (ai && ai.name)) || ai),
  };
})();
