/*
 * 本地存储 + 多端双向自动同步引擎（电脑 PC + 安卓手机/平板）
 * - 离线优先：所有改动立刻写入本机 localStorage，电脑关机/断网也能照常学习
 * - 自动同步：连上家庭 Wi-Fi 同步服务器（/api/state）时，按 updatedAt 自动双向合并
 */
(function () {
  const KEY = 'tbxx_state_v2';
  const SYNC_URL_KEY = 'tbxx_sync_url';
  const CLOUD_KEY = 'tbxx_cloud_sync';
  const FAMILY_KEY = 'tbxx_family_code';
  const CLOUDBASE_URL = 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/cf-sync';

  // 支持通过 URL Hash (#family=123456 或 #sync=...) 一键扫码绑定
  (function initHashSync() {
    try {
      if (location.hash && location.hash.startsWith('#family=')) {
        const code = decodeURIComponent(location.hash.slice(8)).trim();
        if (/^[A-Za-z0-9]{6,16}$/.test(code)) {
          localStorage.setItem(FAMILY_KEY, code);
          history.replaceState(null, '', location.pathname + location.search);
        }
      } else if (location.hash && location.hash.startsWith('#sync=')) {
        const b64 = decodeURIComponent(location.hash.slice(6));
        const cfg = JSON.parse(atob(b64));
        if (cfg && cfg.token && cfg.gistId) {
          localStorage.setItem(CLOUD_KEY, JSON.stringify({ provider: cfg.provider || 'github', token: cfg.token, gistId: cfg.gistId }));
          history.replaceState(null, '', location.pathname + location.search);
        }
      }
    } catch (e) {}
  })();

  function todayStr(d) {
    d = d || new Date();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function defaultState() {
    return {
      version: 2,
      updatedAt: 0,
      profile: { name: '小特种兵', grade: 3, avatar: 'swat' },
      settings: {
        parentPinHash: '',
        pinFailCount: 0,
        pinLockUntil: 0,
        upStart: '2026-09-01',
        downStart: '2027-03-01',
        semester: 'auto',
        perSubject: 5,
        examSize: 20,
        examMinutes: 30,
        subjectsOn: { chinese: true, math: true, english: true, science: true },
        unitOverride: {},
        ruleValues: {},
        aiConfig: { provider: 'modelscope', baseUrl: 'https://api-inference.modelscope.cn/v1', model: 'Qwen/Qwen4-35B-A3B', apiKey: '' }
      },
      points: { balance: 0, total: 0, log: [] },
      checkins: [],
      daily: {},
      schoolPlan: {},
      exams: {},
      lastExamBySubject: {},
      mistakes: [],
      repeatStats: {},
      oral: { best: 0 },
      badges: {},
      rewards: [
        { id: 'r1', name: '💵 兑换 ¥1 零花钱', cost: 1 },
        { id: 'r2', name: '💵 兑换 ¥5 零花钱', cost: 5 },
        { id: 'r3', name: '💵 兑换 ¥10 零花钱', cost: 10 },
        { id: 'r4', name: '🎮 自由娱乐 20 分钟', cost: 0.5 },
        { id: 'r5', name: '📚 挑选一本课外书', cost: 20 }
      ],
      redeemed: []
    };
  }

  function deepMerge(base, extra) {
    if (!extra || typeof extra !== 'object') return base;
    Object.keys(extra).forEach(k => {
      if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]) && typeof extra[k] === 'object' && !Array.isArray(extra[k])) {
        base[k] = deepMerge(base[k], extra[k]);
      } else {
        base[k] = extra[k];
      }
    });
    return base;
  }

  let state;
  try {
    const raw = localStorage.getItem(KEY);
    state = deepMerge(defaultState(), raw ? JSON.parse(raw) : {});
  } catch (e) {
    console.error(e);
    state = defaultState();
  }

  let syncListeners = [];
  let syncStatus = 'offline'; // 'synced' | 'syncing' | 'offline'
  let pushTimer = null;

  function getFamilyCode() {
    const c = (localStorage.getItem(FAMILY_KEY) || '').trim();
    return /^[A-Za-z0-9]{6,16}$/.test(c) ? c : '';
  }

  function getCloud() {
    try {
      const c = JSON.parse(localStorage.getItem(CLOUD_KEY) || 'null');
      return (c && c.token && c.gistId) ? { provider: c.provider || 'github', token: c.token, gistId: c.gistId } : null;
    } catch (e) { return null; }
  }

  function apiBase() {
    const custom = (localStorage.getItem(SYNC_URL_KEY) || '').trim().replace(/\/+$/, '');
    if (custom) return custom;
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      if (/github\.io$/i.test(location.hostname)) return '';
      return location.origin;
    }
    return '';
  }

  function notifySync(st, updatedFromRemote) {
    syncStatus = st;
    syncListeners.forEach(fn => { try { fn(st, updatedFromRemote); } catch (e) {} });
  }

  let lastCloudError = '';

  /** 将 JSON 中所有非 ASCII 字符（含 4 字节 Emoji）转为纯 ASCII \uXXXX，彻底避免 Gitee 旧版 MySQL utf8 报错 */
  function toSafeJson(obj) {
    return JSON.stringify(obj).replace(/[\u0080-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  }

  async function pushToServer() {
    const fcode = getFamilyCode();
    if (fcode) {
      try {
        notifySync('syncing', false);
        const res = await fetch(CLOUDBASE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: fcode, state })
        });
        if (res.ok) { lastCloudError = ''; notifySync('cloud', false); return true; }
        lastCloudError = 'HTTP ' + res.status;
      } catch (e) { lastCloudError = String(e.message || e); }
      notifySync('offline', false);
      return false;
    }
    const cloud = getCloud();
    if (cloud) {
      try {
        notifySync('syncing', false);
        let res;
        if (cloud.provider === 'gitee') {
          res = await fetch('https://gitee.com/api/v5/gists/' + cloud.gistId, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              access_token: cloud.token,
              description: 'cf_study_state',
              files: { 'cf_study_state.json': { content: toSafeJson(state) } }
            })
          });
        } else {
          res = await fetch('https://api.github.com/gists/' + cloud.gistId, {
            method: 'PATCH',
            headers: {
              'Authorization': 'token ' + cloud.token,
              'Accept': 'application/vnd.github+json',
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ files: { 'cf_study_state.json': { content: toSafeJson(state) } } })
          });
        }
        if (res.ok) { lastCloudError = ''; notifySync('cloud', false); return true; }
        lastCloudError = 'HTTP ' + res.status + ' ' + (await res.text().catch(() => '')).slice(0, 80);
      } catch (e) { lastCloudError = String(e.message || e); }
      notifySync('offline', false);
      return false;
    }
    const base = apiBase();
    if (!base) { notifySync('offline', false); return false; }
    try {
      notifySync('syncing', false);
      const res = await fetch(base + '/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state)
      });
      if (res.ok) { notifySync('synced', false); return true; }
    } catch (e) {}
    notifySync('offline', false);
    return false;
  }

  let discovering = false;
  window.onPcDiscovered = function (url) {
    discovering = false;
    if (url) {
      Store.setSyncUrl(url);
      syncWithServer().then(ok => {
        if (ok && window.UI) UI.toast('📡 已自动找到电脑并同步：' + url);
      });
    } else if (window._manualDiscoverCb) {
      window._manualDiscoverCb(null);
      window._manualDiscoverCb = null;
      return;
    }
    if (window._manualDiscoverCb) {
      window._manualDiscoverCb(url || null);
      window._manualDiscoverCb = null;
    }
  };

  async function syncWithServer(allowAutoDiscover) {
    // 1. 优先使用腾讯云 CloudBase 6 位家庭配对码（国内直连、零配置开箱即用！）
    const fcode = getFamilyCode();
    if (fcode) {
      try {
        notifySync('syncing', false);
        const res = await fetch(CLOUDBASE_URL + '?code=' + encodeURIComponent(fcode) + '&_=' + Date.now(), { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        const remote = (data && data.ok && data.state) ? data.state : null;
        const localTs = state.updatedAt || 0;
        const remoteTs = (remote && remote.updatedAt) ? remote.updatedAt : 0;
        if (remote && remoteTs > localTs) {
          state = deepMerge(defaultState(), remote);
          localStorage.setItem(KEY, JSON.stringify(state));
          notifySync('cloud', true);
          return true;
        } else if (localTs > remoteTs || (!remote && (state.points.total > 0 || state.checkins.length > 0 || state.settings.parentPinHash))) {
          if (!state.updatedAt) { state.updatedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(state)); }
          await pushToServer();
          return true;
        } else {
          notifySync('cloud', false);
          return true;
        }
      } catch (e) {
        notifySync('offline', false);
        return false;
      }
    }

    // 2. 兼容私有云 Gist 同步（Gitee / GitHub）
    const cloud = getCloud();
    if (cloud) {
      try {
        notifySync('syncing', false);
        let res;
        if (cloud.provider === 'gitee') {
          res = await fetch('https://gitee.com/api/v5/gists/' + cloud.gistId + '?access_token=' + encodeURIComponent(cloud.token) + '&_=' + Date.now(), { cache: 'no-store' });
        } else {
          res = await fetch('https://api.github.com/gists/' + cloud.gistId + '?_=' + Date.now(), {
            headers: { 'Authorization': 'token ' + cloud.token, 'Accept': 'application/vnd.github+json' },
            cache: 'no-store'
          });
        }
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const gist = await res.json();
        const fileObj = gist.files && gist.files['cf_study_state.json'];
        const remote = (fileObj && fileObj.content) ? JSON.parse(fileObj.content) : null;
        const localTs = state.updatedAt || 0;
        const remoteTs = (remote && remote.updatedAt) ? remote.updatedAt : 0;
        if (remote && remoteTs > localTs) {
          state = deepMerge(defaultState(), remote);
          localStorage.setItem(KEY, JSON.stringify(state));
          notifySync('cloud', true);
          return true;
        } else if (localTs > remoteTs || (!remote && (state.points.total > 0 || state.checkins.length > 0 || state.settings.parentPinHash))) {
          if (!state.updatedAt) { state.updatedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(state)); }
          await pushToServer();
          return true;
        } else {
          notifySync('cloud', false);
          return true;
        }
      } catch (e) {
        notifySync('offline', false);
        return false;
      }
    }

    const base = apiBase();
    if (!base) {
      notifySync('offline', false);
      if (allowAutoDiscover !== false && window.AndroidBridge && !discovering) {
        discovering = true;
        try { window.AndroidBridge.discoverPc(); } catch (e) { discovering = false; }
      }
      return false;
    }
    try {
      notifySync('syncing', false);
      const res = await fetch(base + '/api/state', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const remote = await res.json();
      const localTs = state.updatedAt || 0;
      const remoteTs = (remote && remote.updatedAt) ? remote.updatedAt : 0;

      if (remote && remoteTs > localTs) {
        state = deepMerge(defaultState(), remote);
        localStorage.setItem(KEY, JSON.stringify(state));
        notifySync('synced', true);
        return true;
      } else if (localTs > remoteTs || (!remote && (state.points.total > 0 || state.checkins.length > 0 || state.settings.parentPinHash))) {
        if (!state.updatedAt) { state.updatedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(state)); }
        await pushToServer();
        return true;
      } else {
        notifySync('synced', false);
        return true;
      }
    } catch (e) {
      notifySync('offline', false);
      // 局域网 IP 变更（比如从公司回到家）时，安卓端自动扫描当前 Wi-Fi 找电脑
      if (allowAutoDiscover !== false && window.AndroidBridge && !discovering) {
        discovering = true;
        try { window.AndroidBridge.discoverPc(); } catch (err) { discovering = false; }
      }
      return false;
    }
  }

  const Store = {
    get state() { return state; },
    get syncStatus() { return syncStatus; },
    today: todayStr,
    apiBase,
    setSyncUrl(url) {
      url = String(url || '').trim().replace(/\/+$/, '');
      if (url) localStorage.setItem(SYNC_URL_KEY, url);
      else localStorage.removeItem(SYNC_URL_KEY);
    },
    getSyncUrl() { return localStorage.getItem(SYNC_URL_KEY) || ''; },
    getCloud,
    setCloud(token, gistId, provider) {
      if (token && gistId) localStorage.setItem(CLOUD_KEY, JSON.stringify({ provider: provider || 'gitee', token: token.trim(), gistId: gistId.trim() }));
      else localStorage.removeItem(CLOUD_KEY);
    },
    exportCloudCode() {
      const c = getCloud();
      return c ? 'CFCLOUD:' + btoa(JSON.stringify(c)) : '';
    },
    importCloudCode(code) {
      code = String(code || '').trim();
      if (code.startsWith('CFCLOUD:')) code = code.slice(8);
      const c = JSON.parse(atob(code));
      if (!c || !c.token || !c.gistId) throw new Error('无效同步口令');
      Store.setCloud(c.token, c.gistId, c.provider || 'github');
      return c;
    },
    async createPrivateGist(token, provider) {
      token = String(token || '').trim();
      provider = provider || 'gitee';
      if (!token) throw new Error('请输入私人令牌 Token');
      let res;
      if (provider === 'gitee') {
        res = await fetch('https://gitee.com/api/v5/gists', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            access_token: token,
            description: 'cf_study_state',
            public: false,
            files: { 'cf_study_state.json': { content: toSafeJson(state) } }
          })
        });
      } else {
        res = await fetch('https://api.github.com/gists', {
          method: 'POST',
          headers: {
            'Authorization': 'token ' + token,
            'Accept': 'application/vnd.github+json',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            description: '火线学习营私有同步存档（请勿公开）',
            public: false,
            files: { 'cf_study_state.json': { content: JSON.stringify(state) } }
          })
        });
      }
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error('创建失败（HTTP ' + res.status + '）：' + (errBody.slice(0, 120) || '请确认令牌勾选了 gists 权限'));
      }
      const data = await res.json();
      Store.setCloud(token, data.id, provider);
      return data.id;
    },
    get lastCloudError() { return lastCloudError; },
    getFamilyCode,
    setFamilyCode(code) {
      code = String(code || '').trim();
      if (/^[A-Za-z0-9]{6,16}$/.test(code)) localStorage.setItem(FAMILY_KEY, code);
      else localStorage.removeItem(FAMILY_KEY);
    },
    genFamilyCode() {
      const code = String(100000 + Math.floor(Math.random() * 900000));
      localStorage.setItem(FAMILY_KEY, code);
      return code;
    },
    async pullFromCloudForce() {
      const fcode = getFamilyCode();
      if (fcode) {
        try {
          const res = await fetch(CLOUDBASE_URL + '?code=' + encodeURIComponent(fcode) + '&_=' + Date.now(), { cache: 'no-store' });
          if (!res.ok) return { ok: false, msg: '拉取失败 HTTP ' + res.status };
          const data = await res.json();
          const remote = (data && data.ok && data.state) ? data.state : null;
          if (!remote || !remote.version) return { ok: false, msg: '该家庭码云端暂无存档，请先在家长端保存一次' };
          state = deepMerge(defaultState(), remote);
          localStorage.setItem(KEY, JSON.stringify(state));
          notifySync('cloud', true);
          return { ok: true, msg: '已从腾讯云拉取最新数据！' };
        } catch (e) { return { ok: false, msg: '网络错误：' + e.message }; }
      }
      const cloud = getCloud();
      if (!cloud) return { ok: false, msg: '尚未配置云同步' };
      try {
        let res;
        if (cloud.provider === 'gitee') {
          res = await fetch('https://gitee.com/api/v5/gists/' + cloud.gistId + '?access_token=' + encodeURIComponent(cloud.token) + '&_=' + Date.now(), { cache: 'no-store' });
        } else {
          res = await fetch('https://api.github.com/gists/' + cloud.gistId + '?_=' + Date.now(), { headers: { 'Authorization': 'token ' + cloud.token }, cache: 'no-store' });
        }
        if (!res.ok) return { ok: false, msg: '拉取失败 HTTP ' + res.status };
        const gist = await res.json();
        const fileObj = gist.files && gist.files['cf_study_state.json'];
        const remote = (fileObj && fileObj.content) ? JSON.parse(fileObj.content) : null;
        if (!remote || !remote.version) return { ok: false, msg: '云端存档目前还是空的，请先在电脑端点击「⬆️ 上传本机到云端」' };
        state = deepMerge(defaultState(), remote);
        localStorage.setItem(KEY, JSON.stringify(state));
        notifySync('cloud', true);
        return { ok: true, msg: '已从云端拉取最新配置与战绩！' };
      } catch (e) { return { ok: false, msg: '网络错误：' + e.message }; }
    },
    async pushToCloudForce() {
      state.updatedAt = Date.now();
      localStorage.setItem(KEY, JSON.stringify(state));
      const ok = await pushToServer();
      return ok ? { ok: true, msg: '本机数据与 AI Key 已强制上传到云端！' } : { ok: false, msg: '上传失败：' + (lastCloudError || '请检查网络和令牌') };
    },
    onSync(fn) { syncListeners.push(fn); },
    sync: syncWithServer,
    save() {
      state.updatedAt = Date.now();
      localStorage.setItem(KEY, JSON.stringify(state));
      if (pushTimer) clearTimeout(pushTimer);
      // 零延迟快速自动同步到云端/电脑，用户无需再手动点“上传”
      pushTimer = setTimeout(() => { pushToServer(); }, 80);
    },
    day(date) {
      date = date || todayStr();
      if (!state.daily[date]) state.daily[date] = { homework: {}, flags: {} };
      return state.daily[date];
    },
    plan(date) {
      date = date || todayStr();
      if (!state.schoolPlan) state.schoolPlan = {};
      if (!state.schoolPlan[date]) state.schoolPlan[date] = { school: [], extra: [], schoolAwarded: false, extraAwarded: {} };
      return state.schoolPlan[date];
    },
    exportJSON() { return JSON.stringify(state, null, 2); },
    importJSON(text) {
      const obj = JSON.parse(text);
      state = deepMerge(defaultState(), obj);
      Store.save();
    },
    reset() { state = defaultState(); Store.save(); },
    uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); },

    /** 家长密码哈希（带固定盐值，不存明文） */
    hashPin(pin) {
      const str = 'CF_STUDY_SALT_2026::' + String(pin);
      let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
      for (let i = 0; i < str.length; i++) {
        const ch = str.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
      }
      h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
      h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
      return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36) + '_' + ((h1 ^ h2) >>> 0).toString(36);
    },
    hasPin() { return !!state.settings.parentPinHash; },
    setPin(pin) {
      pin = String(pin || '').trim();
      if (pin.length < 4) return { ok: false, msg: '密码至少需要 4 位' };
      state.settings.parentPinHash = Store.hashPin(pin);
      delete state.settings.parentPin;
      state.settings.pinFailCount = 0;
      state.settings.pinLockUntil = 0;
      Store.save();
      return { ok: true };
    },
    verifyPin(pin) {
      const st = state.settings, now = Date.now();
      if (st.pinLockUntil && now < st.pinLockUntil) {
        const sec = Math.ceil((st.pinLockUntil - now) / 1000);
        return { ok: false, locked: true, msg: `连续输错次数过多，已锁定，请 ${sec} 秒后再试` };
      }
      if (!st.parentPinHash) return { ok: false, unset: true, msg: '请家长先打开【家长管理后台】设置专属密码' };
      if (Store.hashPin(String(pin || '').trim()) === st.parentPinHash) {
        st.pinFailCount = 0; st.pinLockUntil = 0; Store.save();
        return { ok: true };
      }
      st.pinFailCount = (st.pinFailCount || 0) + 1;
      if (st.pinFailCount >= 3) {
        st.pinLockUntil = now + 5 * 60 * 1000;
        st.pinFailCount = 0;
        Store.save();
        return { ok: false, locked: true, msg: '连续输错 3 次，已锁定 5 分钟！' };
      }
      Store.save();
      return { ok: false, msg: `密码错误（还剩 ${3 - st.pinFailCount} 次机会）` };
    }
  };
  window.Store = Store;

  // 页面启动、切回前台、网络恢复、以及每 30 秒后台自动静默双向同步（开箱即用，无需手动点上传/拉取）
  setTimeout(() => Store.sync(), 150);
  window.addEventListener('online', () => Store.sync());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) Store.sync(); });
  setInterval(() => { if (!document.hidden) Store.sync(false); }, 30000);
})();
