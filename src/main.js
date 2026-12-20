'use strict';
const { app, BrowserWindow, ipcMain, session, dialog, Menu, Tray, nativeImage, shell, safeStorage, clipboard, webContents } = require('electron');
const { pathToFileURL, fileURLToPath } = require('url');
const path = require('path');
const fs = require('fs');
const os = require('os');
const core = require('./lib/core');

const VERSION = '0.3.3';
const OFFICIAL_SITE = 'https://ahyoo-gamer-v3.pages.dev/';
const ROOT = path.join(__dirname, '..');
const ICON_PNG = path.join(ROOT, 'assets', 'icon-512.png');
const TEST_MODE = process.env.AHYOO_TEST === '1';
if (TEST_MODE && process.env.AHYOO_USERDATA) app.setPath('userData', process.env.AHYOO_USERDATA);
app.setName('Ah yoo~ Browser');
// Website media must play on click like other browsers: do not let the
// default autoplay policy / audio-focus rules stall page audio.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-features', 'PreloadMediaEngagementData,MediaEngagementBypassAutoplayPolicies');
if (process.platform === 'win32') app.setAppUserModelId('com.ahyoo.browser.v3');

let win = null;
let tray = null;
let quitting = false;
let popupWin = null;
let creatingPopup = false;
// Web tabs (<webview partition="persist:ahyoo">) and extensions MUST share
// one session, otherwise extension content scripts never inject into pages.
function webSession() { return session.fromPartition('persist:ahyoo'); }

function userFile(name) { return path.join(app.getPath('userData'), name); }
function readJSON(name, fallback) {
  try { return JSON.parse(fs.readFileSync(userFile(name), 'utf8')); } catch { return fallback; }
}
function writeJSON(name, data) {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(userFile(name), JSON.stringify(data, null, 2));
}
const settings = Object.assign({
  restoreOnClose: 'ask', trayOnClose: true, autoLaunch: false, musicAutoplay: true,
  musicVolume: 0.8, waveIntensity: 1, shake: true, searchFx: true, animations: true,
  theme: 'dark', provider: 'google', onboarded: false, profileName: '訪客',
  profilePrompt: '', gameMode: false, ambient: true, darkWeb: true, updateCheck: true,
}, readJSON('settings.json', {}));
function saveSettings() { writeJSON('settings.json', settings); }

// ---------- per-site permissions (Chrome-style site settings) ----------
// site-permissions.json: { "https://example.com": { popups: 'allow'|'block'|'ask', ... } }
// Missing key = 'ask' (the default), exactly like Chrome's site settings.
const SITE_PERM_KEYS = ['popups','notifications','geolocation','camera','microphone','cookies','javascript','images','sound','autoplay'];
let sitePerms = readJSON('site-permissions.json', {}) || {};
function saveSitePerms() { writeJSON('site-permissions.json', sitePerms); }
function originOf(url) {
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.origin : null; } catch { return null; }
}
function sitePerm(origin, key) {
  const v = origin && sitePerms[origin] && sitePerms[origin][key];
  return ['allow','block','ask'].includes(v) ? v : 'ask';
}
function setSitePerm(origin, key, value) {
  if (!originOf(origin) || !SITE_PERM_KEYS.includes(key) || !['allow','block','ask'].includes(value)) return false;
  sitePerms[origin] = sitePerms[origin] || {};
  if (value === 'ask') delete sitePerms[origin][key]; else sitePerms[origin][key] = value;
  if (!Object.keys(sitePerms[origin]).length) delete sitePerms[origin];
  saveSitePerms();
  broadcast('site-permissions-changed', sitePerms);
  return true;
}

// ---------- extensions ----------
function extRoot() { const d = userFile('extensions'); fs.mkdirSync(d, { recursive: true }); return d; }
function extRegistry() { return readJSON('extensions.json', []); }
function saveExtRegistry(list) { writeJSON('extensions.json', list); }
const loadedExt = new Map(); // id -> {id, name, version, manifest, dir, enabled}
const extBridges = new Map(); // id -> hidden BrowserWindow (SW -> host bridge)

// Hidden per-extension bridge page: lets the extension service worker ask
// the host to open tabs (official guide on install) / side panels, which
// Electron's chrome.tabs.create / chrome.sidePanel cannot do.
function ensureExtBridge(info) {
  if (!info || extBridges.has(info.id)) return;
  // Popup pages tend to close themselves when unfocused; prefer stable pages.
  const page = info.sidePanelPage || info.optionsPage || (info.action && info.action.page);
  if (!page) return;
  try {
    creatingPopup = true;
    const bw = new BrowserWindow({
      width: 420, height: 640, show: false, frame: false, skipTaskbar: true,
      webPreferences: {
        session: webSession(),
        preload: path.join(__dirname, 'ext-bridge-preload.js'),
        contextIsolation: false, nodeIntegration: false, sandbox: false,
      },
    });
    creatingPopup = false;
    extBridges.set(info.id, bw);
    bw.webContents.setWindowOpenHandler(({ url }) => { broadcast('open-tab', url); return { action: 'deny' }; });
    bw.on('closed', () => extBridges.delete(info.id));
    bw.loadURL(`chrome-extension://${info.id}/${page}`).catch(() => {});
  } catch (e) { creatingPopup = false; console.error('ext bridge failed', e.message); }
}
function closeExtBridge(id) {
  const bw = extBridges.get(id);
  if (bw && !bw.isDestroyed()) bw.close();
  extBridges.delete(id);
}

function extMessages(dir, manifest) {
  // _locales resolution: app locale (zh-TW -> zh_TW) over default_locale
  const read = loc => {
    try { return JSON.parse(fs.readFileSync(path.join(dir, '_locales', loc, 'messages.json'), 'utf8')); }
    catch { return null; }
  };
  const merged = {};
  const fallback = manifest.default_locale ? read(manifest.default_locale) : null;
  if (fallback) Object.assign(merged, fallback);
  let loc = '';
  try { loc = app.getLocale().replace('-', '_'); } catch {}
  for (const cand of [loc, loc.split('_')[0], 'zh_TW', 'zh_CN']) {
    if (!cand) continue;
    const m = read(cand);
    if (m) { Object.assign(merged, m); break; }
  }
  return merged;
}

function extInfo(id, dir, manifest, enabled) {
  const iconRel = core.extensionIconPath(manifest);
  let iconData = null;
  if (iconRel) {
    try {
      const p = path.join(dir, iconRel);
      if (fs.existsSync(p)) iconData = 'data:image/png;base64,' + fs.readFileSync(p).toString('base64');
    } catch {}
  }
  const messages = extMessages(dir, manifest);
  const sidePanelPage = (manifest.side_panel && manifest.side_panel.default_path)
    || (fs.existsSync(path.join(dir, 'side-panel.html')) ? 'side-panel.html' : null);
  return {
    id,
    name: core.resolveLocaleMessage(manifest.name || id, messages),
    version: manifest.version || '',
    description: core.resolveLocaleMessage(manifest.description || '', messages),
    permissions: [...(manifest.permissions || []), ...(manifest.host_permissions || [])],
    manifestVersion: manifest.manifest_version, enabled, iconData,
    action: core.extensionAction(manifest), dir,
    commands: core.extensionCommands(manifest, messages),
    sidePanelPage,
    optionsPage: manifest.options_page || (manifest.options_ui && manifest.options_ui.page) || null,
  };
}

// Prepend the compatibility shim to the extracted extension's service
// worker, content scripts and extension-page scripts (idempotent). The
// user's original .crx/.zip is never touched; only our extracted copy.
const SHIM_MARKER = '/* ahyoo-compat-shim */';
function applyCompatShim(dir, manifest) {
  let shim;
  try { shim = fs.readFileSync(path.join(__dirname, 'ext-compat-shim.js'), 'utf8'); } catch { return; }
  const files = new Set();
  const bg = manifest.background || {};
  if (bg.service_worker) files.add(bg.service_worker);
  for (const s of bg.scripts || []) files.add(s);
  for (const cs of manifest.content_scripts || []) for (const js of cs.js || []) files.add(js);
  const htmlPages = [
    manifest.action && manifest.action.default_popup,
    manifest.browser_action && manifest.browser_action.default_popup,
    manifest.options_page, manifest.options_ui && manifest.options_ui.page,
    manifest.side_panel && manifest.side_panel.default_path,
    'side-panel.html',
  ].filter(Boolean);
  for (const page of htmlPages) {
    try {
      const html = fs.readFileSync(path.join(dir, page), 'utf8');
      for (const m of html.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)) {
        const src = m[1].replace(/^\.\//, '').replace(/^\//, '');
        if (!/^https?:/i.test(src)) files.add(path.posix.join(path.posix.dirname(page.replace(/\\/g, '/')), src));
      }
    } catch {}
  }
  for (const rel of files) {
    try {
      const p = path.join(dir, rel);
      if (!fs.existsSync(p) || !fs.statSync(p).isFile()) continue;
      const code = fs.readFileSync(p, 'utf8');
      if (code.startsWith(SHIM_MARKER)) continue;
      fs.writeFileSync(p, SHIM_MARKER + '\n' + shim + '\n' + code);
    } catch (e) { console.error('compat shim failed for', rel, e.message); }
  }
}

async function loadOneExtension(entry) {
  const manifestPath = path.join(entry.dir, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (entry.enabled === false) {
    loadedExt.set(entry.id, extInfo(entry.id, entry.dir, manifest, false));
    return loadedExt.get(entry.id);
  }
  applyCompatShim(entry.dir, manifest);
  const ext = await webSession().loadExtension(entry.dir, { allowFileAccess: true });
  const info = extInfo(ext.id, entry.dir, manifest, true);
  loadedExt.set(ext.id, info);
  ensureExtBridge(info);
  if (entry.id !== ext.id) { entry.id = ext.id; }
  return info;
}

async function loadAllExtensions() {
  const list = extRegistry();
  let changed = false;
  for (const entry of list) {
    try { const before = entry.id; await loadOneExtension(entry); if (entry.id !== before) changed = true; }
    catch (e) { console.error('extension load failed', entry.dir, e.message); }
  }
  if (changed) saveExtRegistry(list);
  broadcast('extensions-changed', [...loadedExt.values()]);
}

async function installExtensionFromPath(srcPath) {
  const AdmZip = require('adm-zip');
  const stat = fs.statSync(srcPath);
  let dir = null;
  if (stat.isDirectory()) {
    const found = core.findManifestDir(fs.readdirSync(srcPath));
    if (found === null) throw new Error('資料夾裡找不到 manifest.json');
    dir = found ? path.join(srcPath, found) : srcPath;
    // copy into userData so it survives
    const dest = path.join(extRoot(), 'ext-' + core.hashString(dir + Date.now()));
    fs.cpSync(dir, dest, { recursive: true });
    dir = dest;
  } else {
    const buf = fs.readFileSync(srcPath);
    const offset = core.crxZipOffset(buf);
    if (offset < 0) throw new Error('不是有效的 .zip / .crx 擴充功能檔案');
    const zip = new AdmZip(offset ? buf.subarray(offset) : buf);
    const entries = zip.getEntries();
    const names = entries.map(e => e.entryName);
    const found = core.findManifestDir(names);
    if (found === null) throw new Error('壓縮檔裡找不到 manifest.json（根目錄或包一層資料夾都沒有）');
    const dest = path.join(extRoot(), 'ext-' + core.hashString(srcPath + Date.now()));
    fs.mkdirSync(dest, { recursive: true });
    for (const e of entries) {
      if (e.isDirectory) continue;
      if (!core.isSafeEntryPath(e.entryName)) throw new Error('壓縮檔含有不安全的路徑：' + e.entryName);
      let rel = e.entryName.replace(/\\/g, '/');
      if (found) { if (!rel.startsWith(found + '/')) continue; rel = rel.slice(found.length + 1); }
      const out = path.join(dest, rel);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, e.getData());
    }
    dir = dest;
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  if (!manifest.name) throw new Error('manifest.json 缺少 name');
  const entry = { id: 'pending-' + core.hashString(dir), dir, enabled: true };
  const info = await loadOneExtension(entry);
  const list = extRegistry().filter(e => e.dir !== dir);
  list.push({ id: info.id, dir, enabled: true });
  saveExtRegistry(list);
  broadcast('extensions-changed', [...loadedExt.values()]);
  return info;
}

// Native popup: NO wrapper UI, NO id/description header, NO loading screen.
// Window stays hidden while we measure the extension's own content size,
// then shows at exactly that size (Chrome clamp 800x600). Timeout shows anyway.
async function openExtensionPopup(info, anchor) {
  closePopup();
  const url = `chrome-extension://${info.id}/${info.action.page}`;
  creatingPopup = true;
  const pw = new BrowserWindow({
    width: 360, height: 480, show: false, frame: false, resizable: true, maximizable: false, minimizable: false,
    parent: win, skipTaskbar: true, backgroundColor: '#111118',
    icon: ICON_PNG,
    webPreferences: { session: webSession(), preload: path.join(__dirname, 'ext-shim-preload.js'), contextIsolation: false, nodeIntegration: false, sandbox: false },
  });
  creatingPopup = false;
  popupWin = pw;
  if (anchor && win) {
    const [wx, wy] = win.getPosition();
    pw.setPosition(Math.max(wx + 8, wx + Math.round(anchor.x) - 330), wy + Math.round(anchor.y) + 10);
  }
  let shown = false;
  const measureAndResize = async () => {
    if (pw.isDestroyed()) return;
    try {
      const size = await pw.webContents.executeJavaScript(`(() => {
        const b = document.body;
        const br = b ? b.getBoundingClientRect() : { width: 0, height: 0 };
        return { w: Math.max(br.width, b ? b.scrollWidth : 0),
                 h: Math.max(br.height, b ? b.scrollHeight : 0) };
      })()`);
      const { width, height } = core.clampPopupSize(size.w, size.h);
      if (pw.isDestroyed()) return;
      pw.setResizable(true);
      pw.setContentSize(width, height);
      pw.setResizable(false);
      // keep popup inside the parent window bounds after growing
      if (win && !win.isDestroyed()) {
        const wb = win.getBounds(); const pb = pw.getBounds();
        const x = Math.min(pb.x, wb.x + wb.width - width - 8);
        const y = Math.min(pb.y, wb.y + wb.height - height - 8);
        pw.setPosition(Math.max(wb.x + 8, x), Math.max(wb.y + 52, y));
      }
    } catch {}
  };
  const show = async () => {
    if (shown || pw.isDestroyed()) return;
    shown = true;
    await measureAndResize();
    if (!pw.isDestroyed()) { pw.show(); pw.focus(); }
    setTimeout(measureAndResize, 350);
  };
  pw.webContents.once('did-finish-load', () => setTimeout(show, 60));
  setTimeout(show, 1500); // never stuck: show even if load event is late
  pw.webContents.setWindowOpenHandler(({ url }) => { broadcast('open-tab', url); return { action: 'deny' }; });
  pw.on('blur', () => setTimeout(() => { if (!pw.isDestroyed() && !pw.isFocused()) pw.close(); }, 150));
  pw.on('closed', () => { if (popupWin === pw) popupWin = null; });
  try { await pw.loadURL(url); } catch (e) { await show(); }
  return { ok: true, kind: 'popup' };
}
function closePopup() { if (popupWin && !popupWin.isDestroyed()) popupWin.close(); popupWin = null; }

function broadcast(channel, data) { if (win && !win.isDestroyed()) win.webContents.send(channel, data); }

// Host-side fetch for the extension fetch proxy. Tries main-process global
// fetch first, then a manual HTTP(S) request honoring *_proxy env vars
// (CONNECT tunnel for https), so it works behind proxies and is not subject
// to renderer CORS.
async function hostFetch(url, req, redirects = 0) {
  const headers = { ...(req.headers || {}) };
  delete headers.host; delete headers.Host;
  if (!headers['user-agent'] && !headers['User-Agent']) {
    headers['user-agent'] = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 AhYooBrowser/0.3.3';
  }
  const method = req.method || 'GET';
  let result;
  const hasProxy = !!(process.env.https_proxy || process.env.HTTPS_PROXY || process.env.http_proxy || process.env.HTTP_PROXY);
  if (hasProxy) {
    try { result = await rawHostFetch(url, { ...req, method, headers }); }
    catch { result = null; }
  }
  if (!result) try {
    const res = await fetch(url, {
      method, headers,
      body: req.body != null && method !== 'GET' && method !== 'HEAD' ? req.body : undefined,
      redirect: 'follow',
      signal: AbortSignal.timeout(12000),
    });
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 12 * 1024 * 1024) throw new Error('response too large');
    const hdrs = [];
    res.headers.forEach((v, k) => hdrs.push([k, v]));
    result = { status: res.status, statusText: res.statusText || '', headers: hdrs, body: buf.toString('utf8'), url: res.url || url };
  } catch (e) {
    result = await rawHostFetch(url, { ...req, method, headers });
  }
  if ([301, 302, 303, 307, 308].includes(result.status) && redirects < 8) {
    const loc = (result.headers.find(([k]) => k.toLowerCase() === 'location') || [])[1];
    if (loc) {
      const next = new URL(loc, url).toString();
      return hostFetch(next, result.status === 303 ? { method: 'GET', headers: req.headers } : req, redirects + 1);
    }
  }
  return result;
}

function rawHostFetch(url, req) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(url); } catch { return reject(new Error('bad url')); }
    const isHttps = u.protocol === 'https:';
    const proxyEnv = process.env.https_proxy || process.env.HTTPS_PROXY || process.env.http_proxy || process.env.HTTP_PROXY || '';
    const noProxy = (process.env.no_proxy || process.env.NO_PROXY || '').split(',').map(s => s.trim()).filter(Boolean);
    const bypass = noProxy.some(h => u.hostname === h || u.hostname.endsWith('.' + h.replace(/^\./, '')));
    const targetPort = Number(u.port) || (isHttps ? 443 : 80);
    const sendRequest = socket => {
      const pathPart = (u.pathname || '/') + u.search;
      const lines = [`${req.method || 'GET'} ${pathPart} HTTP/1.1`, `Host: ${u.host}`, 'Accept-Encoding: gzip, deflate, br', 'Connection: close'];
      for (const [k, v] of Object.entries(req.headers || {})) {
        if (/^(host|connection|accept-encoding|content-length)$/i.test(k)) continue;
        lines.push(`${k}: ${v}`);
      }
      const body = req.body != null && req.method !== 'GET' && req.method !== 'HEAD' ? String(req.body) : '';
      if (body) lines.push(`Content-Length: ${Buffer.byteLength(body)}`);
      socket.write(lines.join('\r\n') + '\r\n\r\n' + body);
      const chunks = []; let total = 0;
      socket.on('data', c => { total += c.length; if (total > 16 * 1024 * 1024) socket.destroy(new Error('response too large')); else chunks.push(c); });
      socket.on('error', reject);
      socket.on('end', () => {
        try { resolve(parseRawHttpResponse(Buffer.concat(chunks), url)); }
        catch (e) { reject(e); }
      });
    };
    const connectPlain = () => {
      const net = require('net');
      const sock = net.connect(targetPort, u.hostname, () => {
        if (isHttps) {
          const tls = require('tls');
          const ts = tls.connect({ socket: sock, servername: u.hostname }, () => sendRequest(ts));
          ts.on('error', reject);
        } else sendRequest(sock);
      });
      sock.setTimeout(30000, () => sock.destroy(new Error('fetch timeout')));
      sock.on('error', reject);
    };
    if (!proxyEnv || bypass) return connectPlain();
    let proxy;
    try { proxy = new URL(proxyEnv); } catch { return connectPlain(); }
    const net = require('net');
    const sock = net.connect(Number(proxy.port) || 3128, proxy.hostname, () => {
      if (isHttps) {
        const auth = proxy.username ? `\r\nProxy-Authorization: Basic ${Buffer.from(decodeURIComponent(proxy.username) + ':' + decodeURIComponent(proxy.password || '')).toString('base64')}` : '';
        sock.write(`CONNECT ${u.hostname}:${targetPort} HTTP/1.1\r\nHost: ${u.hostname}:${targetPort}${auth}\r\n\r\n`);
        let buf = Buffer.alloc(0);
        const onData = c => {
          buf = Buffer.concat([buf, c]);
          const idx = buf.indexOf('\r\n\r\n');
          if (idx < 0) return;
          sock.removeListener('data', onData);
          const head = buf.slice(0, idx).toString('utf8');
          if (!/^HTTP\/1\.[01] 200/.test(head)) return reject(new Error('proxy CONNECT failed: ' + head.split('\r\n')[0]));
          const tls = require('tls');
          const ts = tls.connect({ socket: sock, servername: u.hostname }, () => sendRequest(ts));
          ts.on('error', reject);
        };
        sock.on('data', onData);
      } else {
        // plain http through proxy: absolute-form request line
        const auth = proxy.username ? `Proxy-Authorization: Basic ${Buffer.from(decodeURIComponent(proxy.username) + ':' + decodeURIComponent(proxy.password || '')).toString('base64')}\r\n` : '';
        const lines = [`${req.method || 'GET'} ${url} HTTP/1.1`, `Host: ${u.host}`, 'Accept-Encoding: gzip, deflate, br', 'Connection: close'];
        for (const [k, v] of Object.entries(req.headers || {})) {
          if (/^(host|connection|accept-encoding|content-length)$/i.test(k)) continue;
          lines.push(`${k}: ${v}`);
        }
        const body = req.body != null && req.method !== 'GET' && req.method !== 'HEAD' ? String(req.body) : '';
        if (body) lines.push(`Content-Length: ${Buffer.byteLength(body)}`);
        sock.write(lines.join('\r\n') + '\r\n' + auth + '\r\n' + body);
        const chunks = []; let total = 0;
        sock.on('data', c => { total += c.length; if (total > 16 * 1024 * 1024) sock.destroy(new Error('response too large')); else chunks.push(c); });
        sock.on('error', reject);
        sock.on('end', () => { try { resolve(parseRawHttpResponse(Buffer.concat(chunks), url)); } catch (e) { reject(e); } });
      }
    });
    sock.setTimeout(30000, () => sock.destroy(new Error('fetch timeout')));
    sock.on('error', reject);
  });
}

function parseRawHttpResponse(buf, url) {
  const idx = buf.indexOf('\r\n\r\n');
  if (idx < 0) throw new Error('bad http response');
  const head = buf.slice(0, idx).toString('utf8');
  let body = buf.slice(idx + 4);
  const lines = head.split('\r\n');
  const m = lines[0].match(/^HTTP\/1\.[01] (\d+)\s*(.*)$/);
  if (!m) throw new Error('bad http status: ' + lines[0]);
  const headers = [];
  const hmap = {};
  for (const line of lines.slice(1)) {
    const c = line.indexOf(':');
    if (c < 0) continue;
    const k = line.slice(0, c).trim().toLowerCase();
    const v = line.slice(c + 1).trim();
    headers.push([k, v]); hmap[k] = v;
  }
  if ((hmap['transfer-encoding'] || '').includes('chunked')) {
    const parts = []; let off = 0;
    while (off < body.length) {
      const eol = body.indexOf('\r\n', off);
      if (eol < 0) break;
      const size = parseInt(body.slice(off, eol).toString('utf8').trim(), 16);
      if (!size || Number.isNaN(size)) break;
      parts.push(body.slice(eol + 2, eol + 2 + size));
      off = eol + 2 + size + 2;
    }
    body = Buffer.concat(parts);
  }
  const enc = (hmap['content-encoding'] || '').toLowerCase();
  try {
    if (enc.includes('gzip')) body = require('zlib').gunzipSync(body);
    else if (enc.includes('deflate')) body = require('zlib').inflateSync(body);
    else if (enc.includes('br')) body = require('zlib').brotliDecompressSync(body);
  } catch {}
  if (body.length > 12 * 1024 * 1024) throw new Error('response too large');
  return {
    status: Number(m[1]), statusText: m[2] || '',
    headers: headers.filter(([k]) => k !== 'content-encoding' && k !== 'content-length' && k !== 'transfer-encoding'),
    body: body.toString('utf8'), url,
  };
}

// ---------- window ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 560,
    frame: false, backgroundColor: '#05050a', show: false, icon: ICON_PNG,
    title: 'Ah yoo~ Browser（第3版）',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, webviewTag: true, sandbox: false,
      autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false,
    },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.on('maximize', () => broadcast('window-state', { maximized: true }));
  win.on('unmaximize', () => broadcast('window-state', { maximized: false }));
  win.on('close', e => {
    if (quitting || TEST_MODE) return;
    if (settings.trayOnClose) { e.preventDefault(); win.hide(); return; }
  });
  win.webContents.setWindowOpenHandler(({ url }) => { broadcast('open-tab', url); return { action: 'deny' }; });
  win.webContents.on('context-menu', (ev, params) => showContextMenu(win.webContents, params));
  win.webContents.on('will-attach-webview', (ev, webPreferences, params) => {
    // Per-site JavaScript / autoplay are webPreferences: they can only be
    // decided when the guest is attached, from its initial src origin.
    // Changing them in the site panel re-attaches the tab (renderer side).
    const origin = originOf(params && params.src);
    webPreferences.javascript = sitePerm(origin, 'javascript') !== 'block';
    webPreferences.autoplayPolicy = sitePerm(origin, 'autoplay') === 'block'
      ? 'user-gesture-required' : 'no-user-gesture-required';
    webPreferences.backgroundThrottling = false;
  });

  // downloads -> shelf UI (bottom-left version + official site lives there)
  webSession().on('will-download', (e, item) => {
    const id = core.hashString(item.getURL() + Date.now());
    const send = state => broadcast('download', {
      id, filename: item.getFilename(), url: item.getURL(), state,
      received: item.getReceivedBytes(), total: item.getTotalBytes(),
      savePath: item.getSavePath ? item.getSavePath() : '',
    });
    send('started');
    item.on('updated', () => send(item.isPaused() ? 'paused' : 'progressing'));
    item.once('done', (ev, state) => send(state));
  });

  // webview guests: window.open -> new tab; context menu
  app.on('web-contents-created', (e, contents) => {
    if (contents.getType() === 'webview') {
      contents.setWindowOpenHandler(({ url, disposition }) => {
        const origin = originOf(contents.getURL());
        const perm = sitePerm(origin, 'popups');
        // Electron gives no user-gesture flag here, and window.open(url,
        // '_blank') reports the same disposition as a clicked target=_blank
        // link. So: an explicit 'block' blocks everything (that is what the
        // user asked for), while the default 'ask' lets plain tab links
        // through and only asks about script popups (new-window).
        const userLink = disposition === 'foreground-tab' || disposition === 'background-tab';
        if (perm === 'block') {
          broadcast('popup-blocked', { origin, url });
          return { action: 'deny' };
        }
        if (!userLink && perm === 'ask' && origin) {
          // Deny the script popup, ask in our own infobar; opening from
          // there is a fresh tab (window.open's return value stays null).
          broadcast('popup-ask', { origin, url });
          return { action: 'deny' };
        }
        broadcast('open-tab', url); return { action: 'deny' };
      });
      contents.on('context-menu', (ev, params) => showContextMenu(contents, params));
    }
    // Extension shortcut keys: Alt+S opens the extension side panel in our
    // UI; other Alt+key commands are forwarded by the content-script shim.
    contents.on('before-input-event', (ev, input) => {
      if (input.type !== 'keyDown' || !input.alt || input.control || input.meta) return;
      const shortcut = 'Alt+' + String(input.key || '').toUpperCase();
      for (const info of loadedExt.values()) {
        if (!info.enabled || !info.sidePanelPage) continue;
        const cmd = (info.commands || []).find(c => c.shortcut.toLowerCase() === shortcut.toLowerCase()
          && /sidepanel/i.test(c.name));
        if (cmd) {
          ev.preventDefault();
          broadcast('open-extension-sidepanel', info.id);
          return;
        }
      }
    });
  });
}

// Extensions opening pages themselves (official welcome/guide via
// chrome.tabs.create on install, options pages, etc.) must land as tabs in
// our UI, not as stray Electron windows. If an extension has no guide, it
// simply never creates one — we never fabricate a manual.
app.on('browser-window-created', (e, created) => {
  if (created === win || created === popupWin || creatingPopup) return;
  const wc = created.webContents;
  let handled = false;
  const intercept = url => {
    if (handled || !url || url === 'about:blank') return;
    if (!/^(https?:|chrome-extension:)/.test(url)) return;
    handled = true;
    broadcast('open-tab', url);
    setTimeout(() => { if (!created.isDestroyed()) created.close(); }, 60);
  };
  wc.on('will-navigate', (ev, url) => intercept(url));
  wc.on('did-start-navigation', (ev, url) => intercept(url));
  wc.once('did-finish-load', () => intercept(wc.getURL()));
});

function showContextMenu(contents, params) {
  const items = [];
  const nav = contents.navigationHistory || contents;
  const canBack = () => { try { return nav.canGoBack(); } catch { return false; } };
  const canFwd = () => { try { return nav.canGoForward(); } catch { return false; } };
  if (params.isEditable) {
    items.push(
      { label: '剪下', role: 'cut', enabled: params.editFlags.canCut },
      { label: '複製', role: 'copy', enabled: params.editFlags.canCopy },
      { label: '貼上', role: 'paste', enabled: params.editFlags.canPaste },
      { label: '全選', role: 'selectAll' }, { type: 'separator' });
  } else if (params.selectionText) {
    items.push({ label: '複製', role: 'copy' },
      { label: `搜尋「${params.selectionText.slice(0, 24)}」`, click: () => broadcast('open-tab', core.resolveInput(params.selectionText, settings.provider)) },
      { label: '呼叫 AI 問這段', click: () => broadcast('ai-ask', params.selectionText) }, { type: 'separator' });
  }
  if (params.linkURL) {
    items.push({ label: '在新分頁開啟連結', click: () => broadcast('open-tab', params.linkURL) },
      { label: '複製連結網址', click: () => clipboard.writeText(params.linkURL) }, { type: 'separator' });
  }
  if (params.mediaType === 'image' && params.srcURL) {
    items.push({ label: '在新分頁開啟圖片', click: () => broadcast('open-tab', params.srcURL) },
      { label: '複製圖片網址', click: () => clipboard.writeText(params.srcURL) },
      { label: '下載圖片', click: () => contents.downloadURL(params.srcURL) }, { type: 'separator' });
  }
  if (params.mediaType === 'video' || params.mediaType === 'audio') {
    items.push({ label: '在新分頁開啟媒體', click: () => broadcast('open-tab', params.srcURL || params.pageURL) }, { type: 'separator' });
  }
  items.push(
    { label: '上一頁', enabled: canBack(), click: () => { try { nav.goBack(); } catch { contents.goBack(); } } },
    { label: '下一頁', enabled: canFwd(), click: () => { try { nav.goForward(); } catch { contents.goForward(); } } },
    { label: '重新整理', click: () => contents.reload() }, { type: 'separator' },
    { label: '呼叫 AI 助手', click: () => broadcast('ai-ask', params.selectionText || '') });
  const exts = [...loadedExt.values()].filter(x => x.enabled);
  if (exts.length) {
    items.push({ type: 'separator' }, { label: '擴充功能', enabled: false });
    for (const x of exts) items.push({ label: x.name, click: () => broadcast('extension-activate', x.id) });
  }
  items.push({ type: 'separator' },
    { label: '檢查 (DevTools)', click: () => contents.openDevTools({ mode: 'detach' }) });
  try {
    Menu.buildFromTemplate(items).popup({ window: win, x: Math.round(params.x || 0), y: Math.round(params.y || 0) });
  } catch (e) {
    console.error('context menu failed', e);
    try { Menu.buildFromTemplate(items).popup({ window: win }); } catch {}
  }
}

function createTray() {
  try {
    const img = nativeImage.createFromPath(ICON_PNG).resize({ width: 32, height: 32 });
    tray = new Tray(img);
    tray.setToolTip('Ah yoo~ Browser（第3版）v' + VERSION);
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: '開啟 Ah yoo~ Browser', click: () => { win.show(); win.focus(); } },
      { label: '新分頁', click: () => { win.show(); broadcast('open-tab', 'about:home'); } },
      { type: 'separator' },
      { label: '結束', click: () => { quitting = true; app.quit(); } },
    ]));
    tray.on('click', () => { if (win.isVisible()) win.hide(); else { win.show(); win.focus(); } });
  } catch (e) { console.error('tray failed', e.message); }
}

// ---------- IPC ----------
ipcMain.handle('app-info', () => ({ version: VERSION, officialSite: OFFICIAL_SITE, platform: process.platform, testMode: TEST_MODE }));
ipcMain.handle('settings-get', () => settings);
ipcMain.handle('settings-set', (e, patch) => { Object.assign(settings, patch); saveSettings(); return settings; });
ipcMain.on('window-control', (e, action) => {
  if (!win) return;
  if (action === 'minimize') win.minimize();
  if (action === 'maximize') win.isMaximized() ? win.unmaximize() : win.maximize();
  if (action === 'close') {
    if (settings.trayOnClose && !TEST_MODE) { win.hide(); }
    else { quitting = true; app.quit(); }
  }
  if (action === 'quit') { quitting = true; app.quit(); }
});
ipcMain.handle('store-get', (e, name) => readJSON(name + '.json', null));
ipcMain.handle('store-set', (e, name, data) => { writeJSON(name + '.json', data); return true; });

ipcMain.handle('extensions-list', () => [...loadedExt.values()]);
// NOTE: on Windows, a dialog with BOTH openFile+openDirectory only lets the
// user pick folders (files are invisible/unselectable). Keep them separate.
async function installFromDialog(options) {
  const r = await dialog.showOpenDialog(win, options);
  if (r.canceled || !r.filePaths.length) return { ok: false, cancelled: true };
  try { const info = await installExtensionFromPath(r.filePaths[0]); return { ok: true, info }; }
  catch (e) { return { ok: false, error: e.message }; }
}
ipcMain.handle('extensions-install-file-dialog', () => installFromDialog({
  title: '匯入擴充功能檔案（.zip / .crx）',
  properties: ['openFile'],
  filters: [
    { name: '擴充功能檔案 (.zip, .crx)', extensions: ['zip', 'crx'] },
    { name: '全部檔案', extensions: ['*'] },
  ],
}));
ipcMain.handle('extensions-install-folder-dialog', () => installFromDialog({
  title: '匯入擴充功能資料夾（未封裝）',
  properties: ['openDirectory'],
}));
ipcMain.handle('extensions-install-dialog', () => installFromDialog({
  title: '匯入擴充功能檔案（.zip / .crx）',
  properties: ['openFile'],
  filters: [
    { name: '擴充功能檔案 (.zip, .crx)', extensions: ['zip', 'crx'] },
    { name: '全部檔案', extensions: ['*'] },
  ],
}));
ipcMain.handle('extensions-install-path', async (e, p) => {
  try { const info = await installExtensionFromPath(p); return { ok: true, info }; }
  catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('extensions-activate', async (e, id, anchor) => {
  const info = loadedExt.get(id);
  if (!info) return { ok: false, error: '找不到擴充功能' };
  if (!info.enabled) return { ok: false, error: '擴充功能已停用' };
  if (info.action.kind === 'popup') return openExtensionPopup(info, anchor);
  if (info.action.kind === 'sidePanel') return { ok: true, kind: 'sidePanel', url: `chrome-extension://${id}/${info.action.page}`, name: info.name };
  if (info.sidePanelPage) return { ok: true, kind: 'sidePanel', url: `chrome-extension://${id}/${info.sidePanelPage}`, name: info.name };
  if (info.action.kind === 'options') return { ok: true, kind: 'options', url: `chrome-extension://${id}/${info.action.page}` };
  return { ok: false, error: '這個擴充功能沒有 popup / 側邊欄 / 設定頁' };
});
ipcMain.handle('extensions-open-sidepanel', async (e, id) => {
  const info = loadedExt.get(id);
  if (!info || !info.sidePanelPage) return { ok: false, error: '這個擴充功能沒有側邊欄' };
  return { ok: true, kind: 'sidePanel', url: `chrome-extension://${id}/${info.sidePanelPage}`, name: info.name };
});
ipcMain.handle('extensions-set-enabled', async (e, id, enabled) => {
  const list = extRegistry();
  const entry = list.find(x => x.id === id);
  if (!entry) return { ok: false, error: '找不到' };
  entry.enabled = enabled; saveExtRegistry(list);
  if (!enabled) {
    try { webSession().removeExtension(id); } catch {}
    closeExtBridge(id);
    const info = loadedExt.get(id); if (info) info.enabled = false;
  } else {
    await loadOneExtension(entry);
  }
  broadcast('extensions-changed', [...loadedExt.values()]);
  return { ok: true };
});
ipcMain.handle('extensions-remove', async (e, id) => {
  try { webSession().removeExtension(id); } catch {}
  closeExtBridge(id);
  loadedExt.delete(id);
  saveExtRegistry(extRegistry().filter(x => x.id !== id));
  broadcast('extensions-changed', [...loadedExt.values()]);
  return { ok: true };
});

ipcMain.handle('music-pick', async (e, kind) => {
  const r = await dialog.showOpenDialog(win, kind === 'folder'
    ? { title: '選擇音樂資料夾', properties: ['openDirectory'] }
    : { title: '選擇音樂檔案', properties: ['openFile', 'multiSelections'], filters: [{ name: '音樂', extensions: ['mp3', 'm4a', 'ogg', 'wav', 'flac', 'aac', 'opus'] }] });
  if (r.canceled) return [];
  const exts = ['.mp3', '.m4a', '.ogg', '.wav', '.flac', '.aac', '.opus'];
  let files = [];
  for (const p of r.filePaths) {
    if (fs.statSync(p).isDirectory()) {
      const walk = d => { for (const f of fs.readdirSync(d)) { const fp = path.join(d, f); if (fs.statSync(fp).isDirectory()) walk(fp); else if (exts.includes(path.extname(fp).toLowerCase())) files.push(fp); } };
      walk(p);
    } else files.push(p);
  }
  return files.sort().map(p => ({ path: p, name: path.basename(p).replace(/\.[^.]+$/, ''), url: pathToFileURL(p).href }));
  // pathToFileURL is required: hand-building file:// + encodeURIComponent
  // turned C:\\Music\\a.mp3 into file://C%3A/Music/a.mp3 on Windows (dead URL).
});
// Read a music track's bytes for waveform analysis. fetch() from the
// renderer cannot read file:// (CORS + CSP connect-src), which is why
// imported songs used to fail analysis/metadata. Resolve: explicit path,
// builtin assets/ relative url, or a file:// url.
ipcMain.handle('music-read', async (e, track) => {
  try {
    let p = track && track.path;
    if (!p && track && typeof track.url === 'string') {
      if (track.url.startsWith('file://')) p = fileURLToPath(track.url);
      else {
        const m = track.url.match(/assets\/([\w.-]+)$/);
        if (m) p = path.join(ROOT, 'assets', m[1]);
      }
    }
    if (!p || !fs.existsSync(p)) return { ok: false, error: '找不到音訊檔' + (p ? '：' + p : '') };
    const buf = await fs.promises.readFile(p);
    return { ok: true, bytes: buf.length, data: buf };
  } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('files-pick', async () => {
  const r = await dialog.showOpenDialog(win, { title: '開啟檔案（檔案工作室）', properties: ['openFile', 'multiSelections'] });
  return r.canceled ? [] : r.filePaths;
});
ipcMain.handle('file-read', (e, p) => {
  const buf = fs.readFileSync(p);
  return { path: p, name: path.basename(p), size: buf.length, base64: buf.toString('base64') };
});
ipcMain.handle('file-write', async (e, p, text) => { fs.writeFileSync(p, text, 'utf8'); return { ok: true }; });
ipcMain.handle('net-info', async () => {
  const ifaces = Object.values(os.networkInterfaces()).flat().filter(i => i && !i.internal && i.family === 'IPv4');
  return { ip: ifaces.length ? ifaces[0].address : '未知', hostname: os.hostname(), cpus: os.cpus().length, memGB: Math.round(os.totalmem() / 1073741824) };
});
ipcMain.handle('vault-set', (e, entries) => {
  const plain = JSON.stringify(entries);
  const data = safeStorage.isEncryptionAvailable()
    ? { enc: true, data: safeStorage.encryptString(plain).toString('base64') }
    : { enc: false, data: Buffer.from(plain).toString('base64') };
  writeJSON('vault.json', data); return { ok: true, encrypted: data.enc };
});
ipcMain.handle('vault-get', () => {
  const v = readJSON('vault.json', null);
  if (!v) return [];
  try {
    const plain = v.enc ? safeStorage.decryptString(Buffer.from(v.data, 'base64')) : Buffer.from(v.data, 'base64').toString();
    return JSON.parse(plain);
  } catch { return []; }
});
ipcMain.handle('update-check', async () => {
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = false;
    const r = await autoUpdater.checkForUpdates();
    if (r && r.updateInfo && r.updateInfo.version !== VERSION)
      return { ok: true, available: true, version: r.updateInfo.version };
    return { ok: true, available: false, version: VERSION };
  } catch (e) {
    return { ok: false, available: false, version: VERSION, error: '尚未發佈到 GitHub Releases 或網路無法連線：' + e.message.slice(0, 120) };
  }
});
ipcMain.handle('ai-confirm', async (e, task) => {
  const r = await dialog.showMessageBox(win, {
    type: 'question', title: 'AI 操作電腦確認',
    message: 'AI 想要執行這個操作：', detail: String(task).slice(0, 500),
    buttons: ['允許這次任務', '允許', '不允許'], defaultId: 2, cancelId: 2,
  });
  return ['once', 'always', 'deny'][r.response];
});

// Encrypted local secrets (custom API provider keys etc.) via safeStorage.
ipcMain.handle('secret-set', (e, name, value) => {
  const all = readJSON('secrets.json', {});
  all[name] = safeStorage.isEncryptionAvailable()
    ? { enc: true, data: safeStorage.encryptString(String(value)).toString('base64') }
    : { enc: false, data: Buffer.from(String(value)).toString('base64') };
  writeJSON('secrets.json', all);
  return { ok: true, encrypted: all[name].enc };
});
ipcMain.handle('secret-get', (e, name) => {
  const all = readJSON('secrets.json', {});
  const v = all[name];
  if (!v) return '';
  try {
    return v.enc ? safeStorage.decryptString(Buffer.from(v.data, 'base64'))
      : Buffer.from(v.data, 'base64').toString();
  } catch { return ''; }
});
// Download a release asset to the user's Downloads folder (store installs).
// Returns the saved path so extensions can be imported right after.
ipcMain.handle('download-file', async (e, url, filename) => {
  if (!/^https:\/\//i.test(url || '')) return { ok: false, error: 'bad url' };
  const dir = app.getPath('downloads');
  fs.mkdirSync(dir, { recursive: true });
  const safe = String(filename || 'download').replace(/[\\/:*?"<>|]/g, '_');
  const dest = path.join(dir, safe);
  try {
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(180000) });
    if (!res.ok) return { ok: false, error: 'HTTP ' + res.status };
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(dest, buf);
    broadcast('download', { id: core.hashString(url + Date.now()), filename: safe, url, state: 'completed', received: buf.length, total: buf.length, savePath: dest });
    return { ok: true, path: dest, bytes: buf.length };
  } catch (err) { return { ok: false, error: err.message }; }
});

ipcMain.handle('site-permissions-get', () => sitePerms);
ipcMain.handle('site-permissions-set', (e, origin, key, value) => ({ ok: setSitePerm(origin, key, value), perms: sitePerms }));
ipcMain.handle('site-permissions-delete', (e, origin) => {
  if (sitePerms[origin]) { delete sitePerms[origin]; saveSitePerms(); broadcast('site-permissions-changed', sitePerms); }
  return { ok: true, perms: sitePerms };
});
ipcMain.on('ext-bridge-open-tab', (e, url) => { if (url) broadcast('open-tab', url); });
// Host fetch proxy for extension contexts: Electron does not give extension
// service workers the host-permission CORS bypass Chrome does, so every
// cross-origin fetch fails. The extension already declared host permissions;
// proxy through the main process (http/https only).
ipcMain.handle('ext-bridge-fetch', async (e, req) => {
  const url = req && req.url;
  if (!url || !/^https?:\/\//i.test(url)) return { ok: false, error: 'bad url' };
  try {
    const r = await hostFetch(url, req || {});
    return { ok: true, ...r };
  } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.on('ext-bridge-sidepanel', (e, id) => broadcast('open-extension-sidepanel', id));
ipcMain.on('open-external', (e, url) => shell.openExternal(url));
ipcMain.on('show-item', (e, p) => shell.showItemInFolder(p));
ipcMain.on('popup-close', () => closePopup());

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
app.on('second-instance', () => { if (win) { win.show(); win.focus(); } });

// Map an Electron permission name to our site-setting keys.
function permKeysFor(permission, details) {
  if (permission === 'notifications') return ['notifications'];
  if (permission === 'geolocation') return ['geolocation'];
  if (permission === 'media') {
    const types = (details && details.mediaTypes) || [];
    const keys = [];
    if (types.includes('video')) keys.push('camera');
    if (types.includes('audio')) keys.push('microphone');
    return keys.length ? keys : ['camera', 'microphone'];
  }
  return null; // fullscreen / pointerLock / clipboard etc.: not site settings
}
const PERM_LABEL = { notifications: '通知', geolocation: '位置資訊', camera: '相機', microphone: '麥克風' };
const permPromptInFlight = new Set();
function installSitePermissionHandlers() {
  const ses = webSession();
  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    const keys = permKeysFor(permission, details);
    if (!keys) return callback(['fullscreen', 'pointerLock', 'clipboard-sanitized-write', 'idle-detection'].includes(permission));
    const requesting = (details && details.requestingUrl) || (wc && wc.getURL()) || '';
    // Our own UI, extension pages and local files are not websites.
    if (!/^https?:/i.test(requesting)) return callback(true);
    const origin = originOf(requesting);
    const values = keys.map(k => sitePerm(origin, k));
    if (values.every(v => v === 'allow')) return callback(true);
    if (values.some(v => v === 'block')) return callback(false);
    // 'ask' (default): really ask, Chrome-style, and remember the answer.
    const flightKey = origin + '|' + keys.join(',');
    if (permPromptInFlight.has(flightKey)) return callback(false);
    permPromptInFlight.add(flightKey);
    const label = keys.map(k => PERM_LABEL[k] || k).join('與');
    dialog.showMessageBox(win, {
      type: 'question', title: '網站權限',
      message: `${origin} 想要使用：${label}`,
      detail: '允許後會記住這個網站的設定，之後可在網址列鎖頭或設定頁「網站權限管理」修改。',
      buttons: ['允許', '封鎖'], defaultId: 0, cancelId: 1,
    }).then(r => {
      permPromptInFlight.delete(flightKey);
      const granted = r.response === 0;
      for (const k of keys) setSitePerm(origin, k, granted ? 'allow' : 'block');
      callback(granted);
    }).catch(() => { permPromptInFlight.delete(flightKey); callback(false); });
  });
  ses.setPermissionCheckHandler((wc, permission, requestingOrigin, details) => {
    const keys = permKeysFor(permission, details);
    if (!keys) return true;
    if (!/^https?:/i.test(requestingOrigin || '')) return true;
    const origin = originOf(requestingOrigin);
    // A check cannot prompt: 'ask' reports not-granted so the site makes a
    // real request, which is where the prompt above happens.
    return keys.every(k => sitePerm(origin, k) === 'allow');
  });
  // Cookies + images are enforced at the network layer per requesting
  // origin. 'ask' for cookies/images = default behaviour (allow): there is
  // no per-request prompt for them, same as Chrome.
  const pageOriginOf = details => {
    try {
      const wc = details.webContentsId && webContents.fromId(details.webContentsId);
      const o = wc && originOf(wc.getURL());
      if (o) return o;
    } catch {}
    return originOf(details.referrer || '');
  };
  ses.webRequest.onBeforeRequest((details, callback) => {
    if (details.resourceType === 'image' && sitePerm(pageOriginOf(details), 'images') === 'block')
      return callback({ cancel: true });
    callback({});
  });
  ses.webRequest.onBeforeSendHeaders((details, callback) => {
    const headers = { ...details.requestHeaders };
    if (sitePerm(pageOriginOf(details), 'cookies') === 'block') {
      for (const k of Object.keys(headers)) if (/^cookie$/i.test(k)) delete headers[k];
    }
    callback({ requestHeaders: headers });
  });
  ses.webRequest.onHeadersReceived((details, callback) => {
    const headers = { ...(details.responseHeaders || {}) };
    if (sitePerm(pageOriginOf(details), 'cookies') === 'block') {
      for (const k of Object.keys(headers)) if (/^set-cookie$/i.test(k)) delete headers[k];
    }
    callback({ responseHeaders: headers });
  });
}

app.whenReady().then(async () => {
  installSitePermissionHandlers();
  // Present as current Chrome so search engines/AI sites serve real pages
  webSession().setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');
  createWindow();
  createTray();
  await loadAllExtensions();
  if (settings.autoLaunch && !TEST_MODE) {
    try { app.setLoginItemSettings({ openAtLogin: true, args: ['--tray'] }); } catch {}
  }
});
app.on('window-all-closed', () => { if (!settings.trayOnClose || TEST_MODE) app.quit(); });
app.on('before-quit', () => { quitting = true; });
