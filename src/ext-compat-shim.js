/* Ah yoo~ Browser extension compatibility shim.
 * Electron only supports chrome.storage.local; chrome.storage.sync/session
 * throw ("sync is not available in this instance of Chrome"), which makes
 * many real MV3 extensions render a blank popup. This shim backs sync and
 * session with local storage (namespaced keys) and stubs a few APIs
 * Electron lacks (commands dispatch, sidePanel.open, action, offscreen,
 * declarativeNetRequest) so extensions run instead of white-screening.
 * It is prepended to the extracted copy of an extension's service worker,
 * content scripts and extension-page scripts at install/load time, and
 * also loaded as a preload for popup windows. The original .crx/.zip the
 * user supplied is never modified. */
;(() => {
  try {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
    if (chrome.__ahyooCompat) return;
    try { Object.defineProperty(chrome, '__ahyooCompat', { value: true }); } catch { chrome.__ahyooCompat = true; }
    const local = chrome.storage.local;

    // ---- storage areas backed by local ----
    function makeArea(prefix) {
      const prefixed = k => prefix + k;
      async function getAll() {
        const all = await local.get(null);
        const out = {};
        for (const [k, v] of Object.entries(all || {})) if (k.startsWith(prefix)) out[k.slice(prefix.length)] = v;
        return out;
      }
      const area = {
        QUOTA_BYTES: 102400, QUOTA_BYTES_PER_ITEM: 8192, MAX_ITEMS: 512,
        MAX_WRITE_OPERATIONS_PER_HOUR: 1800, MAX_WRITE_OPERATIONS_PER_MINUTE: 120,
        get(keys, cb) {
          const p = (async () => {
            if (keys == null) return getAll();
            if (typeof keys === 'string') keys = [keys];
            if (Array.isArray(keys)) {
              const got = await local.get(keys.map(prefixed));
              const out = {};
              for (const k of keys) if (prefixed(k) in got) out[k] = got[prefixed(k)];
              return out;
            }
            const defaults = keys;
            const got = await local.get(Object.keys(defaults).map(prefixed));
            const out = {};
            for (const [k, d] of Object.entries(defaults)) out[k] = prefixed(k) in got ? got[prefixed(k)] : d;
            return out;
          })();
          if (cb) p.then(r => cb(r), () => cb({}));
          return p;
        },
        set(items, cb) {
          const mapped = {};
          for (const [k, v] of Object.entries(items || {})) mapped[prefixed(k)] = v;
          const p = local.set(mapped);
          if (cb) p.then(() => cb(), () => cb());
          return p;
        },
        remove(keys, cb) {
          if (typeof keys === 'string') keys = [keys];
          const p = local.remove((keys || []).map(prefixed));
          if (cb) p.then(() => cb(), () => cb());
          return p;
        },
        clear(cb) {
          const p = (async () => {
            const all = await local.get(null);
            const mine = Object.keys(all || {}).filter(k => k.startsWith(prefix));
            if (mine.length) await local.remove(mine);
          })();
          if (cb) p.then(() => cb(), () => cb());
          return p;
        },
        getBytesInUse(keys, cb) { if (cb) cb(0); return Promise.resolve(0); },
        setAccessLevel(opts, cb) { if (cb) cb(); return Promise.resolve(); },
      };
      return area;
    }
    // Translate onChanged: prefixed local changes surface as sync/session.
    const origOnChanged = chrome.storage.onChanged;
    if (origOnChanged && origOnChanged.addListener && !origOnChanged.__ahyooWrapped) {
      const origAdd = origOnChanged.addListener.bind(origOnChanged);
      const origRemove = origOnChanged.removeListener && origOnChanged.removeListener.bind(origOnChanged);
      const wrapped = new WeakMap();
      origOnChanged.addListener = fn => {
        const w = (changes, areaName) => {
          const sync = {}, session = {}, rest = {};
          for (const [k, v] of Object.entries(changes || {})) {
            if (k.startsWith('__ahyoo_sync__:')) sync[k.slice(15)] = v;
            else if (k.startsWith('__ahyoo_session__:')) session[k.slice(18)] = v;
            else rest[k] = v;
          }
          if (Object.keys(sync).length) fn(sync, 'sync');
          if (Object.keys(session).length) fn(session, 'session');
          if (Object.keys(rest).length) fn(rest, areaName);
        };
        wrapped.set(fn, w);
        return origAdd(w);
      };
      if (origRemove) origOnChanged.removeListener = fn => origRemove(wrapped.get(fn) || fn);
      try { origOnChanged.__ahyooWrapped = true; } catch {}
    }
    const syncArea = makeArea('__ahyoo_sync__:');
    syncArea.onChanged = chrome.storage.onChanged;
    try { chrome.storage.sync = syncArea; } catch {}
    const sessionArea = makeArea('__ahyoo_session__:');
    sessionArea.onChanged = chrome.storage.onChanged;
    try { chrome.storage.session = sessionArea; } catch {}

    // ---- commands: getAll from manifest, onCommand via runtime message ----
    const manifest = (chrome.runtime && chrome.runtime.getManifest && chrome.runtime.getManifest()) || {};
    const cmdDefs = manifest.commands || {};
    const commandListeners = [];
    const commandsApi = {
      getAll(cb) {
        const list = Object.entries(cmdDefs).map(([name, def]) => ({
          name,
          description: (def && def.description) || '',
          shortcut: (def && def.suggested_key && (def.suggested_key.default || def.suggested_key.windows || def.suggested_key.mac)) || '',
        }));
        if (cb) cb(list);
        return Promise.resolve(list);
      },
      onCommand: {
        addListener(fn) { commandListeners.push(fn); },
        removeListener(fn) { const i = commandListeners.indexOf(fn); if (i >= 0) commandListeners.splice(i, 1); },
        hasListener(fn) { return commandListeners.includes(fn); },
      },
    };
    try { chrome.commands = commandsApi; } catch {}
    if (chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
        if (msg && msg.__ahyooCommand) {
          const tab = (sender && sender.tab) || { id: sender && sender.tab && sender.tab.id, url: sender && sender.url };
          for (const fn of [...commandListeners]) { try { fn(msg.__ahyooCommand, tab); } catch (e) { console.warn('[ahyoo] command listener error', e); } }
        }
        if (msg && msg.__ahyooOpenSidePanel && typeof window !== 'undefined') {
          try { window.postMessage({ __ahyooOpenSidePanel: true, extId: msg.extId || (chrome.runtime && chrome.runtime.id) }, '*'); } catch {}
        }
        if (msg && msg.__ahyooFetch && typeof window !== 'undefined' && window.__ahyooHostFetch) {
          window.__ahyooHostFetch(msg.__ahyooFetch.url, msg.__ahyooFetch)
            .then(r => sendResponse(r))
            .catch(e => sendResponse({ ok: false, error: String(e && e.message || e) }));
          return true;
        }
        if (msg && msg.__ahyooTabsCreate && typeof window !== 'undefined') {
          try { window.postMessage({ __ahyooTabsCreate: true, url: msg.url }, '*'); } catch {}
        }
        if (msg && msg.__ahyooInsertCSS && typeof document !== 'undefined') {
          try {
            const st = document.createElement('style');
            st.dataset.ahyooExtCss = '1'; st.textContent = msg.__ahyooInsertCSS;
            (document.head || document.documentElement).appendChild(st);
          } catch {}
        }
        if (msg && msg.__ahyooRemoveCSS && typeof document !== 'undefined') {
          try {
            document.querySelectorAll('style[data-ahyoo-ext-css]').forEach(st => {
              if (st.textContent === msg.__ahyooRemoveCSS) st.remove();
            });
          } catch {}
        }
        if (msg && msg.__ahyooExecuteScript && typeof document !== 'undefined') {
          try {
            for (const f of msg.__ahyooExecuteScript.files || []) {
              const sc = document.createElement('script');
              sc.src = chrome.runtime.getURL(f);
              (document.head || document.documentElement).appendChild(sc);
            }
            if (msg.__ahyooExecuteScript.func) {
              const sc = document.createElement('script');
              sc.textContent = `(${msg.__ahyooExecuteScript.func}).apply(null, ${JSON.stringify(msg.__ahyooExecuteScript.args || [])})`;
              (document.head || document.documentElement).appendChild(sc);
              sc.remove();
            }
          } catch {}
        }
        if (msg && msg.__ahyooCloseTab && typeof window !== 'undefined') {
          try { window.postMessage({ __ahyooCloseTab: true }, '*'); } catch {}
        }
        if (msg && msg.__ahyooUpdateTab && typeof window !== 'undefined') {
          try {
            if (msg.__ahyooUpdateTab.active) window.postMessage({ __ahyooActivateTab: true }, '*');
            if (msg.__ahyooUpdateTab.url) location.href = msg.__ahyooUpdateTab.url;
          } catch {}
        }
      });
    }
    // Content-script side: forward shortcut keys to the service worker as
    // commands (Chrome would do this natively; Electron does not).
    if (typeof window !== 'undefined' && typeof document !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      const keyMap = {};
      for (const [name, def] of Object.entries(cmdDefs)) {
        const sc = def && def.suggested_key && (def.suggested_key.default || def.suggested_key.windows);
        if (sc) keyMap[sc.toLowerCase()] = name;
      }
      if (Object.keys(keyMap).length) {
        window.addEventListener('keydown', e => {
          const parts = [];
          if (e.ctrlKey) parts.push('ctrl');
          if (e.altKey) parts.push('alt');
          if (e.shiftKey) parts.push('shift');
          if (e.metaKey) parts.push('command');
          const key = (e.key || '').toLowerCase();
          if (!key || ['control', 'alt', 'shift', 'meta'].includes(key)) return;
          parts.push(key);
          const name = keyMap[parts.join('+')];
          if (name) {
            try { chrome.runtime.sendMessage({ __ahyooCommand: name }); } catch {}
          }
        }, true);
      }
    }

    // ---- sidePanel: ask the host browser to open our side panel UI ----
    if (!chrome.sidePanel || typeof chrome.sidePanel.open !== 'function') {
      try {
        chrome.sidePanel = {
          open: async () => {
            const extId = chrome.runtime && chrome.runtime.id;
            try { chrome.runtime.sendMessage({ __ahyooOpenSidePanel: true, extId }); } catch {}
            try {
              const tabs = chrome.tabs && chrome.tabs.query ? await chrome.tabs.query({ active: true, currentWindow: true }) : [];
              for (const t of tabs || []) if (t && t.id != null && chrome.tabs.sendMessage) {
                try { await chrome.tabs.sendMessage(t.id, { __ahyooOpenSidePanel: true, extId }); } catch {}
              }
            } catch {}
          },
          setOptions: async () => {}, getOptions: async () => ({}),
          setPanelBehavior: async () => {}, getPanelBehavior: async () => ({}),
        };
      } catch {}
    }

    // ---- tabs.create/remove: Electron has query/sendMessage/update but
    // no create, so official welcome/guide pages (onInstalled ->
    // tabs.create) silently die. Route creation through clients.openWindow
    // (service worker) or window.open (pages); the host browser intercepts
    // that window and turns it into a real tab in its UI.
    if (chrome.tabs) {
      if (typeof chrome.tabs.create !== 'function') {
        chrome.tabs.create = (props, cb) => {
          const url = (props && props.url) || 'about:blank';
          const p = (async () => {
            try {
              if (typeof window !== 'undefined') window.open(url, '_blank');
              else if (chrome.runtime && chrome.runtime.sendMessage) {
                // Service worker: ask the host's hidden bridge page to open
                // a real tab (clients.openWindow is a no-op in Electron).
                // Retry: on first install the bridge page may not be ready
                // yet when onInstalled fires the official guide tab.
                let sent = false;
                for (let i = 0; i < 16 && !sent; i++) {
                  try { await chrome.runtime.sendMessage({ __ahyooTabsCreate: true, url }); sent = true; }
                  catch { await new Promise(r => setTimeout(r, 500)); }
                }
                if (!sent) throw new Error('ahyoo bridge unavailable');
              }
            } catch (e) {
              try {
                if (typeof clients !== 'undefined' && clients.openWindow) await clients.openWindow(url);
              } catch {}
            }
            return { id: -1, url, active: true, windowId: 1, index: 0, pinned: false, highlighted: true, status: 'loading' };
          })();
          if (cb) p.then(cb);
          return p;
        };
      }
      if (typeof chrome.tabs.remove !== 'function') {
        chrome.tabs.remove = async id => {
          try { await chrome.tabs.sendMessage(id, { __ahyooCloseTab: true }); } catch {}
        };
      }
      if (typeof chrome.tabs.update === 'function' && !chrome.tabs.__ahyooUpdateWrapped) {
        const origUpdate = chrome.tabs.update.bind(chrome.tabs);
        chrome.tabs.update = (id, props, cb) => {
          const p = (async () => {
            if (props && (props.url || props.active)) {
              try { await chrome.tabs.sendMessage(id, { __ahyooUpdateTab: props }); } catch {}
            }
            try { return await origUpdate(id, props); } catch { return { id, ...(props || {}) }; }
          })();
          if (cb) p.then(cb);
          return p;
        };
        try { chrome.tabs.__ahyooUpdateWrapped = true; } catch {}
      }
    }

    // ---- fetch proxy: Electron extension contexts get no host-permission
    // CORS bypass, so cross-origin fetch always fails. Try native first;
    // on failure, proxy through the host (bridge page / popup preload).
    if (typeof fetch === 'function' && !globalThis.__ahyooFetchWrapped) {
      const nativeFetch = fetch.bind(globalThis);
      const serialize = async (input, init) => {
        let url, method = 'GET', headers = {}, body = null;
        if (typeof input === 'string' || input instanceof URL) url = String(input);
        else if (input && input.url) {
          url = input.url; method = input.method || 'GET';
          try { input.headers.forEach((v, k) => { headers[k] = v; }); } catch {}
          if (method !== 'GET' && method !== 'HEAD') {
            try { body = await input.clone().text(); } catch {}
          }
        }
        if (init) {
          if (init.method) method = init.method;
          if (init.headers) {
            try {
              if (typeof init.headers.forEach === 'function' && !Array.isArray(init.headers)) init.headers.forEach((v, k) => { headers[k] = v; });
              else if (Array.isArray(init.headers)) init.headers.forEach(([k, v]) => { headers[k] = v; });
              else Object.assign(headers, init.headers);
            } catch {}
          }
          if (init.body != null) {
            if (typeof init.body === 'string') body = init.body;
            else if (init.body instanceof URLSearchParams) body = init.body.toString();
            else return null; // FormData/Blob/etc: native only
          }
        }
        if (!/^https?:\/\//i.test(url || '')) return null;
        return { url, method, headers, body };
      };
      const proxied = async req => {
        let result = null;
        if (typeof window !== 'undefined' && window.__ahyooHostFetch) {
          result = await window.__ahyooHostFetch(req.url, req);
        } else if (chrome.runtime && chrome.runtime.sendMessage) {
          result = await Promise.race([
            chrome.runtime.sendMessage({ __ahyooFetch: req }),
            new Promise((_, rej) => setTimeout(() => rej(new TypeError('Failed to fetch: proxy timeout')), 20000)),
          ]);
        }
        if (!result || !result.ok) throw new TypeError('Failed to fetch' + (result && result.error ? ': ' + result.error : ''));
        const nullBody = [101, 204, 205, 304].includes(result.status);
        return new Response(nullBody ? null : result.body, {
          status: result.status, statusText: result.statusText || '', headers: result.headers || [],
        });
      };
      globalThis.fetch = async (input, init) => {
        try { return await nativeFetch(input, init); }
        catch (e) {
          const req = await serialize(input, init).catch(() => null);
          if (!req) throw e;
          return proxied(req);
        }
      };
      try { globalThis.__ahyooFetchWrapped = true; } catch {}
    }

    // ---- other commonly-missing APIs: harmless stubs ----
    // Electron often exposes these namespaces as EMPTY objects, so fill in
    // missing methods instead of only creating absent namespaces. Stubs keep
    // extensions (e.g. AdGuard) from hanging on a missing function; where a
    // feature cannot really run in Electron it degrades instead of crashing.
    const evt = () => ({ addListener() {}, removeListener() {}, hasListener() { return false; } });
    const fill = (obj, defaults) => {
      if (!obj) return;
      for (const [k, v] of Object.entries(defaults)) {
        if (obj[k] === undefined) { try { obj[k] = v; } catch {} }
      }
    };

    try {
      if (!chrome.declarativeNetRequest) chrome.declarativeNetRequest = {};
      const staticIds = ((manifest.declarative_net_request || {}).rule_resources || [])
        .filter(r => r.enabled).map(r => r.id);
      let enabledIds = staticIds.slice();
      fill(chrome.declarativeNetRequest, {
        DYNAMIC_RULESET_ID: '_dynamic', SESSION_RULESET_ID: '_session',
        getDynamicRules: async () => [], updateDynamicRules: async () => {},
        getSessionRules: async () => [], updateSessionRules: async () => {},
        getEnabledRulesets: async () => enabledIds.slice(),
        updateEnabledRulesets: async opts => {
          if (opts) {
            enabledIds = enabledIds.filter(id => !(opts.disableRulesetIds || []).includes(id));
            for (const id of opts.enableRulesetIds || []) if (!enabledIds.includes(id)) enabledIds.push(id);
          }
        },
        getAvailableStaticRuleCount: async () => 30000,
        isRegexSupported: async () => ({ isSupported: true }),
        testMatchOutcome: async () => ({ matchedRules: [] }),
        setExtensionActionOptions: async () => {},
        onRuleMatchedDebug: evt(),
      });
    } catch {}

    try {
      if (!chrome.scripting) chrome.scripting = {};
      const registered = new Map();
      fill(chrome.scripting, {
        executeScript: async injection => {
          // Best effort: ask the target tab's content shim to load files /
          // run a serialized function in the page.
          const tabId = injection && injection.target && injection.target.tabId;
          if (tabId != null && chrome.tabs && chrome.tabs.sendMessage) {
            try {
              await chrome.tabs.sendMessage(tabId, {
                __ahyooExecuteScript: {
                  files: injection.files || [],
                  func: injection.func ? String(injection.func) : null,
                  args: injection.args || [],
                },
              });
            } catch {}
          }
          return [{ frameId: 0, result: undefined }];
        },
        insertCSS: async injection => {
          const tabId = injection && injection.target && injection.target.tabId;
          if (tabId != null && chrome.tabs && chrome.tabs.sendMessage) {
            try { await chrome.tabs.sendMessage(tabId, { __ahyooInsertCSS: injection.css || '' }); } catch {}
          }
        },
        removeCSS: async injection => {
          const tabId = injection && injection.target && injection.target.tabId;
          if (tabId != null && chrome.tabs && chrome.tabs.sendMessage) {
            try { await chrome.tabs.sendMessage(tabId, { __ahyooRemoveCSS: injection.css || '' }); } catch {}
          }
        },
        registerContentScripts: async scripts => { for (const s of scripts || []) registered.set(s.id, s); },
        unregisterContentScripts: async filter => {
          if (filter && filter.ids) filter.ids.forEach(id => registered.delete(id));
          else registered.clear();
        },
        getRegisteredContentScripts: async () => [...registered.values()],
        updateContentScripts: async scripts => { for (const s of scripts || []) registered.set(s.id, s); },
      });
    } catch {}

    try {
      let userScriptsApi = null;
      try { userScriptsApi = chrome.userScripts; } catch { userScriptsApi = null; }
      if (!userScriptsApi || typeof userScriptsApi !== 'object') {
        userScriptsApi = {};
        try { Object.defineProperty(chrome, 'userScripts', { value: userScriptsApi, configurable: true, writable: true }); }
        catch { try { chrome.userScripts = userScriptsApi; } catch {} }
      }
      const userScripts = new Map();
      fill(userScriptsApi, {
        register: async scripts => { for (const s of scripts || []) userScripts.set(s.id, s); },
        unregister: async filter => {
          if (filter && filter.ids) filter.ids.forEach(id => userScripts.delete(id));
          else userScripts.clear();
        },
        getScripts: async () => [...userScripts.values()],
        update: async scripts => { for (const s of scripts || []) userScripts.set(s.id, s); },
        configureWorld: async () => {},
        ExecutionWorld: { MAIN: 'MAIN', USER_SCRIPT: 'USER_SCRIPT' },
      });
    } catch {}

    try {
      if (!chrome.cookies) chrome.cookies = {};
      fill(chrome.cookies, {
        get: async () => null, getAll: async () => [],
        set: async () => null, remove: async () => null,
        getAllCookieStores: async () => [{ id: '0', tabIds: [] }],
        onChanged: evt(),
      });
    } catch {}

    try {
      if (!chrome.webNavigation) chrome.webNavigation = {};
      fill(chrome.webNavigation, {
        getFrame: async () => null, getAllFrames: async () => [],
        onBeforeNavigate: evt(), onCommitted: evt(), onDOMContentLoaded: evt(),
        onCompleted: evt(), onErrorOccurred: evt(), onCreatedNavigationTarget: evt(),
        onReferenceFragmentUpdated: evt(), onTabReplaced: evt(), onHistoryStateUpdated: evt(),
      });
    } catch {}

    try {
      if (!chrome.alarms) chrome.alarms = {};
      fill(chrome.alarms, {
        create: () => {}, get: async () => undefined, getAll: async () => [],
        clear: async () => false, clearAll: async () => false, onAlarm: evt(),
      });
    } catch {}

    try {
      if (!chrome.notifications) chrome.notifications = {};
      fill(chrome.notifications, {
        create: async (id, opts) => id || 'ahyoo-notification',
        update: async () => false, clear: async () => false, getAll: async () => ({}),
        getPermissionLevel: async () => 'granted',
        onClicked: evt(), onClosed: evt(), onButtonClicked: evt(),
      });
    } catch {}

    try {
      if (chrome.runtime) fill(chrome.runtime, {
        getContexts: async () => [],
        setUninstallURL: async () => {},
        requestUpdateCheck: async () => ({ status: 'no_update' }),
        getBrowserInfo: async () => ({ name: 'Ah yoo~ Browser', vendor: 'AHYOO GAMER', version: '0.3.3', buildID: '' }),
      });
      if (!chrome.permissions) chrome.permissions = {};
      fill(chrome.permissions, {
        // Declared permissions: granted. Optional ones (e.g. AdGuard's
        // 'privacy'): honestly not granted, but never throw/undefined.
        contains: async req => {
          const declared = new Set([...(manifest.permissions || []), ...(manifest.host_permissions || [])]);
          const want = [...((req && req.permissions) || []), ...((req && req.origins) || [])];
          return want.every(p => declared.has(p));
        },
        request: async req => {
          const declared = new Set([...(manifest.permissions || []), ...(manifest.host_permissions || [])]);
          const want = [...((req && req.permissions) || []), ...((req && req.origins) || [])];
          return want.every(p => declared.has(p));
        },
        remove: async () => false,
        getAll: async () => ({ permissions: manifest.permissions || [], origins: manifest.host_permissions || [] }),
        onAdded: evt(), onRemoved: evt(),
      });
      if (chrome.management) fill(chrome.management, {
        getSelf: async () => ({ id: chrome.runtime.id, name: manifest.name || '', version: manifest.version || '', enabled: true, type: 'extension', installType: 'development' }),
        getAll: async () => [],
      });
    } catch {}

    try {
      if (!chrome.privacy) chrome.privacy = {};
      const chromeSetting = value => ({
        get: async () => ({ value, levelOfControl: 'controllable_by_this_extension' }),
        set: async () => {}, clear: async () => {}, onChange: evt(),
      });
      chrome.privacy.network = chrome.privacy.network || {};
      fill(chrome.privacy.network, {
        webRTCIPHandlingPolicy: chromeSetting('default'),
        networkPredictionEnabled: chromeSetting(true),
      });
      chrome.privacy.services = chrome.privacy.services || {};
      fill(chrome.privacy.services, {
        autofillEnabled: chromeSetting(true), passwordSavingEnabled: chromeSetting(true),
        searchSuggestEnabled: chromeSetting(true), spellingServiceEnabled: chromeSetting(true),
        translationServiceEnabled: chromeSetting(true), safeBrowsingEnabled: chromeSetting(true),
      });
      chrome.privacy.websites = chrome.privacy.websites || {};
      fill(chrome.privacy.websites, {
        thirdPartyCookiesAllowed: chromeSetting(true),
        doNotTrackEnabled: chromeSetting(false),
        hyperlinkAuditingEnabled: chromeSetting(true),
        referrersEnabled: chromeSetting(true),
      });
    } catch {}

    try {
      if (!chrome.windows) chrome.windows = {};
      const fakeWindow = { id: 0, focused: true, type: 'normal', state: 'maximized', incognito: false, alwaysOnTop: false };
      fill(chrome.windows, {
        getCurrent: async () => ({ ...fakeWindow }),
        getLastFocused: async () => ({ ...fakeWindow }),
        get: async () => ({ ...fakeWindow }),
        getAll: async () => [{ ...fakeWindow }],
        create: async opts => {
          if (opts && opts.url && chrome.tabs && chrome.tabs.create) {
            await chrome.tabs.create({ url: Array.isArray(opts.url) ? opts.url[0] : opts.url });
          }
          return { ...fakeWindow };
        },
        update: async () => ({ ...fakeWindow }),
        remove: async () => {},
        onCreated: evt(), onRemoved: evt(), onFocusChanged: evt(), onBoundsChanged: evt(),
        WINDOW_ID_CURRENT: -2, WINDOW_ID_NONE: -1,
      });
      if (chrome.tabs) fill(chrome.tabs, {
        getCurrent: async () => (typeof window !== 'undefined' && typeof location !== 'undefined'
          ? { id: -1, url: location.href, title: document.title || '', windowId: 0, active: true }
          : undefined),
      });
    } catch {}
    try {
      if (!chrome.action) chrome.action = {};
      // Electron rejects tabId < 0 (our synthetic tabs); strip it.
      for (const m of ['setIcon', 'setBadgeText', 'setBadgeBackgroundColor', 'setTitle', 'setPopup', 'enable', 'disable']) {
        const orig = chrome.action[m];
        if (typeof orig === 'function' && !orig.__ahyooWrapped) {
          const wrapped = (details, cb) => {
            const d = details && typeof details === 'object' ? { ...details } : details;
            if (d && typeof d.tabId === 'number' && d.tabId < 0) delete d.tabId;
            try { const r = orig.call(chrome.action, d, cb); return r && r.catch ? r.catch(() => {}) : r; }
            catch { return Promise.resolve(); }
          };
          wrapped.__ahyooWrapped = true;
          try { chrome.action[m] = wrapped; } catch {}
        }
      }
      fill(chrome.action, {
          setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {},
          setIcon: async () => {}, setTitle: async () => {}, setPopup: async () => {},
          getBadgeText: async () => '', enable: async () => {}, disable: async () => {},
          onClicked: evt(),
          getUserSettings: async () => ({ isOnToolbar: true }),
          getTitle: async () => '', getPopup: async () => '',
      });
    } catch {}
    try {
      if (!chrome.offscreen) chrome.offscreen = {};
      fill(chrome.offscreen, {
          createDocument: async () => {}, closeDocument: async () => {},
          hasDocument: async () => false,
          Reason: { DOM_PARSER: 'DOM_PARSER', IFRAME_SCRIPTING: 'IFRAME_SCRIPTING', AUDIO_PLAYBACK: 'AUDIO_PLAYBACK', CLIPBOARD: 'CLIPBOARD', BLOBS: 'BLOBS', WORKERS: 'WORKERS' },
      });
    } catch {}
    try {
      if (!chrome.contextMenus) chrome.contextMenus = {};
      fill(chrome.contextMenus, {
          create: (opts, cb) => { if (cb) cb(); return (opts && opts.id) || 'ahyoo-menu'; },
          update: async () => {}, remove: async () => {}, removeAll: async () => {},
          onClicked: evt(),
      });
    } catch {}
  } catch (e) {
    try { console.warn('[ahyoo] extension compat shim failed', e); } catch {}
  }
})();
