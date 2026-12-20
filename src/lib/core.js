'use strict';
// Pure logic shared by main/renderer/tests. No Electron imports here.

const PROVIDERS = {
  google:   { name: 'Google',   icon: 'google',   url: q => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
  bing:     { name: 'Bing',     icon: 'bing',     url: q => `https://www.bing.com/search?q=${encodeURIComponent(q)}` },
  duckduckgo:{ name: 'DuckDuckGo', icon: 'duckduckgo', url: q => `https://duckduckgo.com/?q=${encodeURIComponent(q)}` },
  chatgpt:  { name: 'ChatGPT',  icon: 'chatgpt',  url: q => `https://chatgpt.com/?q=${encodeURIComponent(q)}` },
  gemini:   { name: 'Gemini',   icon: 'gemini',   url: q => `https://gemini.google.com/app?q=${encodeURIComponent(q)}` },
  grok:     { name: 'Grok',     icon: 'grok',     url: q => `https://grok.com/?q=${encodeURIComponent(q)}` },
  claude:   { name: 'Claude',   icon: 'claude',   url: q => `https://claude.ai/new?q=${encodeURIComponent(q)}` },
  perplexity:{ name: 'Perplexity', icon: 'perplexity', url: q => `https://www.perplexity.ai/search?q=${encodeURIComponent(q)}` },
  youtube:  { name: 'YouTube',  icon: 'youtube',  url: q => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}` },
  bilibili: { name: 'Bilibili', icon: 'bilibili', url: q => `https://search.bilibili.com/all?keyword=${encodeURIComponent(q)}` },
};

function isProbablyUrl(text) {
  const t = String(text || '').trim();
  if (!t || /\s/.test(t)) return false;
  if (/^https?:\/\//i.test(t)) return true;
  if (/^localhost(:\d+)?(\/|$)/i.test(t)) return true;
  return /^[^\s.]+\.[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(t);
}

function resolveInput(text, providerId) {
  const t = String(text || '').trim();
  if (!t) return null;
  if (isProbablyUrl(t)) return /^https?:\/\//i.test(t) ? t : `https://${t}`;
  const p = PROVIDERS[providerId] || PROVIDERS.google;
  return p.url(t);
}

// Signal grade from measured throughput (Mbps) / latency (ms)
function signalGrade(mbps, latencyMs) {
  if (mbps == null && latencyMs == null) return '普通';
  const m = mbps == null ? 10 : mbps;
  const l = latencyMs == null ? 80 : latencyMs;
  if (m >= 50 && l <= 40) return '優';
  if (m >= 20 && l <= 90) return '好';
  if (m >= 5 && l <= 180) return '普通';
  if (m >= 1.5) return '有點爛';
  return '爛';
}

// Chrome popup sizing: content size clamped to 800x600, min 120x80
function clampPopupSize(w, h) {
  const cw = Math.round(Math.min(800, Math.max(120, Number(w) || 360)));
  const ch = Math.round(Math.min(600, Math.max(80, Number(h) || 480)));
  return { width: cw, height: ch };
}

// Find manifest.json location inside extracted entries (root or one wrapping folder)
function findManifestDir(entryNames) {
  const names = entryNames.map(n => n.replace(/\\/g, '/'));
  if (names.includes('manifest.json')) return '';
  const wrapped = names.filter(n => /^[^/]+\/manifest\.json$/.test(n));
  if (wrapped.length === 1) return wrapped[0].split('/')[0];
  if (wrapped.length > 1) {
    // shallowest / first alphabetical for determinism
    return wrapped.sort()[0].split('/')[0];
  }
  return null;
}

// Zip-slip guard
function isSafeEntryPath(name) {
  const n = String(name || '').replace(/\\/g, '/');
  if (!n || n.startsWith('/') || /^[a-zA-Z]:/.test(n)) return false;
  return !n.split('/').some(part => part === '..');
}

// CRX header strip: returns offset of zip payload, or 0 for plain zip, -1 invalid
function crxZipOffset(buf) {
  if (!buf || buf.length < 4) return -1;
  if (buf[0] === 0x50 && buf[1] === 0x4b) return 0; // PK zip
  if (buf.toString('ascii', 0, 4) !== 'Cr24') return -1;
  const version = buf.readUInt32LE(4);
  if (version === 3) {
    const headerLen = buf.readUInt32LE(8);
    return 12 + headerLen;
  }
  if (version === 2) {
    const pubLen = buf.readUInt32LE(8);
    const sigLen = buf.readUInt32LE(12);
    return 16 + pubLen + sigLen;
  }
  return -1;
}

// Playlist navigation (wrap-around), the "really changes track" logic
function nextIndex(current, length, mode) {
  if (!length) return -1;
  if (mode === 'one') return current;
  if (mode === 'shuffle' && length > 1) {
    let n = current;
    while (n === current) n = Math.floor(Math.random() * length);
    return n;
  }
  return (current + 1) % length;
}
function prevIndex(current, length) {
  if (!length) return -1;
  return (current - 1 + length) % length;
}

// Extension action resolution: popup > sidePanel > options > none
function extensionAction(manifest) {
  const m = manifest || {};
  const action = m.action || m.browser_action || m.page_action || {};
  if (action.default_popup) return { kind: 'popup', page: action.default_popup };
  if (m.side_panel && m.side_panel.default_path) return { kind: 'sidePanel', page: m.side_panel.default_path };
  if (m.options_page) return { kind: 'options', page: m.options_page };
  if (m.options_ui && m.options_ui.page) return { kind: 'options', page: m.options_ui.page };
  return { kind: 'none', page: null };
}

function extensionIconPath(manifest) {
  const m = manifest || {};
  const action = m.action || m.browser_action || {};
  const pick = obj => {
    if (!obj) return null;
    if (typeof obj === 'string') return obj;
    const sizes = Object.keys(obj).map(Number).filter(n => !isNaN(n)).sort((a, b) => b - a);
    for (const s of sizes) if (s <= 128) return obj[String(s)];
    return sizes.length ? obj[String(sizes[sizes.length - 1])] : null;
  };
  return pick(action.default_icon) || pick(m.icons) || null;
}

// Resolve __MSG_key__ manifest strings against _locales messages
function resolveLocaleMessage(value, messages) {
  if (typeof value !== 'string') return value;
  return value.replace(/__MSG_([A-Za-z0-9_@]+)__/g, (m, key) => {
    const entry = messages && messages[key];
    return entry && typeof entry.message === 'string' ? entry.message : m;
  });
}

// Extension keyboard commands with resolved descriptions + shortcuts
function extensionCommands(manifest, messages) {
  const cmds = (manifest && manifest.commands) || {};
  return Object.entries(cmds).map(([name, def]) => ({
    name,
    description: resolveLocaleMessage((def && def.description) || '', messages),
    shortcut: (def && def.suggested_key && (def.suggested_key.default || def.suggested_key.windows || def.suggested_key.mac)) || '',
  }));
}

// Simple stable hash for music analysis cache key
function hashString(s) {
  let h = 5381;
  const str = String(s);
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return h.toString(16);
}

module.exports = { PROVIDERS, isProbablyUrl, resolveInput, signalGrade, clampPopupSize, findManifestDir, isSafeEntryPath, crxZipOffset, nextIndex, prevIndex, extensionAction, extensionIconPath, hashString, resolveLocaleMessage, extensionCommands };
