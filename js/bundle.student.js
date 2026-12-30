/* === js\store.js === */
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
  const CHILD_KEY = 'tbxx_child_id';
  const CHILDREN_KEY = 'tbxx_children_list';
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
        { id: 'r1', name: '🎁 兑换 1 积分小奖励', cost: 1 },
        { id: 'r2', name: '🎁 兑换 5 积分奖励', cost: 5 },
        { id: 'r3', name: '🎁 兑换 10 积分大奖', cost: 10 }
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

  function getChildId() {
    const c = (localStorage.getItem(CHILD_KEY) || 'c1').trim();
    return /^[a-z0-9_]{1,12}$/i.test(c) ? c : 'c1';
  }
  function storageKey(cid) {
    cid = cid || getChildId();
    return cid === 'c1' ? KEY : (KEY + '_' + cid);
  }
  function getChildrenList() {
    try {
      const arr = JSON.parse(localStorage.getItem(CHILDREN_KEY) || 'null');
      if (Array.isArray(arr) && arr.length) return arr;
    } catch (e) {}
    if (state && Array.isArray(state.children) && state.children.length) return state.children;
    return [{ id: 'c1', name: (state && state.profile && state.profile.name) || '大宝', grade: (state && state.profile && state.profile.grade) || 3 }];
  }
  function saveChildrenList(arr) {
    localStorage.setItem(CHILDREN_KEY, JSON.stringify(arr));
    if (getChildId() === 'c1' && state) state.children = arr;
  }

  let state;
  try {
    const raw = localStorage.getItem(storageKey());
    state = deepMerge(defaultState(), raw ? JSON.parse(raw) : {});
    if (Array.isArray(state.rewards)) {
      state.rewards = state.rewards.filter(r => !(r && ((r.id === 'r4' && /自由娱乐/.test(r.name)) || (r.id === 'r5' && /课外书/.test(r.name)))));
    }
    if (Array.isArray(state.children) && state.children.length) {
      localStorage.setItem(CHILDREN_KEY, JSON.stringify(state.children));
    }
  } catch (e) {
    console.error(e);
    state = defaultState();
  }

  let syncListeners = [];
  let syncStatus = 'offline'; // 'synced' | 'syncing' | 'offline'
  let pushTimer = null;
  let initialCloudDone = !(localStorage.getItem(FAMILY_KEY) || '').trim();

  function getFamilyCode() {
    const c = (localStorage.getItem(FAMILY_KEY) || '').trim();
    return /^[A-Za-z0-9]{6,16}$/.test(c) ? c : '';
  }
  function cloudDocCode(cid) {
    const f = getFamilyCode();
    if (!f) return '';
    cid = cid || getChildId();
    return cid === 'c1' ? f : (f + '_' + cid);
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
      const h = location.hostname || '';
      if (/^(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) return location.origin;
      return '';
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

  function utf8ByteLen(str) {
    let bytes = 0;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      if (c < 0x80) bytes += 1;
      else if (c < 0x800) bytes += 2;
      else if (c >= 0xd800 && c <= 0xdbff) { bytes += 4; i++; }
      else bytes += 3;
    }
    return bytes;
  }

  /** 自动瘦身存档：确保 JSON 永远远低于腾讯云 CloudBase 100KB POST 上限（零丢失余额/战功/卡片/近14天战报） */
  function compactStateForSync(st) {
    if (!st || typeof st !== 'object') return st;
    try {
      const now = new Date();
      const cutoffStr = function (daysAgo) {
        const d = new Date(now.getTime() - daysAgo * 86400000);
        return todayStr(d);
      };
      // 1. 积分流水保留最新 80 条（余额 balance、累计 total、学期战功 season、兑换 redeemed 100% 原样保留）
      if (st.points && Array.isArray(st.points.log) && st.points.log.length > 80) {
        st.points.log = st.points.log.slice(0, 80);
      }
      // 2. schoolPlan 只保留最近 14 天（且超过 3 天的旧 AI 长评语自动裁剪）
      if (st.schoolPlan && typeof st.schoolPlan === 'object') {
        const cut14 = cutoffStr(14);
        const cut3 = cutoffStr(3);
        Object.keys(st.schoolPlan).forEach(function (d) {
          const p = st.schoolPlan[d];
          if (!p) { delete st.schoolPlan[d]; return; }
          const hasUndone = Array.isArray(p.school) && p.school.some(function (x) { return x && !x.done; });
          if (d < cut14 && !hasUndone) {
            delete st.schoolPlan[d];
          } else if (d < cut3) {
            ['school', 'extra'].forEach(function (k) {
              if (Array.isArray(p[k])) {
                p[k].forEach(function (it) {
                  if (it && it.feedback && String(it.feedback).length > 180) {
                    it.feedback = String(it.feedback).slice(0, 180) + '…';
                  }
                });
              }
            });
          }
        });
      }
      // 3. daily 保留最近 35 天完整记录
      if (st.daily && typeof st.daily === 'object') {
        const cut35 = cutoffStr(35);
        Object.keys(st.daily).forEach(function (d) {
          if (d < cut35) delete st.daily[d];
        });
      }
      // 4. 安全阀：若 UTF-8 仍 > 82KB，进一步压缩流水到 40 条并清理旧评语
      let raw = JSON.stringify(st);
      if (utf8ByteLen(raw) > 82000) {
        if (st.points && Array.isArray(st.points.log) && st.points.log.length > 40) {
          st.points.log = st.points.log.slice(0, 40);
        }
        if (st.schoolPlan && typeof st.schoolPlan === 'object') {
          const cut2 = cutoffStr(2);
          Object.keys(st.schoolPlan).forEach(function (d) {
            if (d < cut2) {
              const p = st.schoolPlan[d];
              ['school', 'extra'].forEach(function (k) {
                if (p && Array.isArray(p[k])) p[k].forEach(function (it) { if (it && it.feedback) delete it.feedback; });
              });
            }
          });
        }
      }
    } catch (e) {}
    return st;
  }

  /** 历史字段只增不减并集合并：确保离线期间赚取的积分/余额/卡库/今日进度永不因多端同步回退丢失 */
  function mergeHistorySafe(primary, secondary) {
    if (!secondary || typeof secondary !== 'object') return primary;
    let recoveredLocal = false;
    try {
      primary.badges = Object.assign({}, secondary.badges || {}, primary.badges || {});
      const uSet = new Set([].concat(
        (secondary.profile && Array.isArray(secondary.profile.unlockedWeapons)) ? secondary.profile.unlockedWeapons : [],
        (primary.profile && Array.isArray(primary.profile.unlockedWeapons)) ? primary.profile.unlockedWeapons : []
      ));
      if (uSet.size) primary.profile.unlockedWeapons = Array.from(uSet);
      const cSet = new Set([].concat(
        Array.isArray(secondary.checkins) ? secondary.checkins : [],
        Array.isArray(primary.checkins) ? primary.checkins : []
      ));
      primary.checkins = Array.from(cSet).sort();

      // 合并 daily，并对今天的数据做字段级并集保护
      const td = todayStr();
      const secToday = secondary.daily && secondary.daily[td];
      const priToday = primary.daily && primary.daily[td];
      primary.daily = Object.assign({}, secondary.daily || {}, primary.daily || {});
      if (secToday && priToday) {
        const mHw = Object.assign({}, secToday.homework || {}, priToday.homework || {});
        const pf = priToday.flags || {}, sf = secToday.flags || {};
        const mFlags = Object.assign({}, sf, pf);
        mFlags.lesson = Object.assign({}, sf.lesson || {}, pf.lesson || {});
        mFlags.specialDone = Object.assign({}, sf.specialDone || {}, pf.specialDone || {});
        mFlags.specialShadowDone = Object.assign({}, sf.specialShadowDone || {}, pf.specialShadowDone || {});
        mFlags.mapOps = Object.assign({}, sf.mapOps || {}, pf.mapOps || {});
        primary.daily[td] = Object.assign({}, secToday, priToday, { homework: mHw, flags: mFlags });
      }

      primary.exams = Object.assign({}, secondary.exams || {}, primary.exams || {});
      if (secondary.customCurriculum || primary.customCurriculum) {
        primary.customCurriculum = Object.assign({}, secondary.customCurriculum || {}, primary.customCurriculum || {});
      }

      // 关键防回退护盾：合并 points.log，若本地有云端缺失的新增正向积分流水，自动补回余额与战功！
      if (secondary.points && primary.points) {
        const priLog = Array.isArray(primary.points.log) ? primary.points.log : [];
        const secLog = Array.isArray(secondary.points.log) ? secondary.points.log : [];
        const keyOf = function (l) { return (l.t || 0) + '|' + (l.rule || '') + '|' + (Number(l.pts) || 0); };
        const priSet = new Set(priLog.map(keyOf));
        const priMaxT = priLog.length ? (priLog[0].t || 0) : 0;
        let missedPts = 0;
        const mergedLog = priLog.slice();
        secLog.forEach(function (l) {
          if (!l) return;
          const k = keyOf(l);
          if (!priSet.has(k)) {
            priSet.add(k);
            mergedLog.push(l);
            // 仅把比云端最新流水更新、且为正向赚取的离线积分补回余额（避免重复计算已兑换扣款）
            if ((Number(l.pts) || 0) > 0 && l.rule !== 'redeem' && (l.t || 0) > priMaxT) {
              missedPts = Math.round((missedPts + Number(l.pts)) * 100) / 100;
            }
          }
        });
        mergedLog.sort(function (a, b) { return (b.t || 0) - (a.t || 0); });
        primary.points.log = mergedLog.slice(0, 80);
        if (missedPts > 0) {
          primary.points.balance = Math.round(((Number(primary.points.balance) || 0) + missedPts) * 100) / 100;
          primary.points.total = Math.round(((Number(primary.points.total) || 0) + missedPts) * 100) / 100;
          if (primary.points.season && typeof primary.points.season === 'object') {
            const sid = window.Course ? Course.semesterId() : Object.keys(primary.points.season)[0];
            if (sid) primary.points.season[sid] = Math.round(((Number(primary.points.season[sid]) || 0) + missedPts) * 100) / 100;
          }
          primary.updatedAt = Date.now();
          recoveredLocal = true;
        }
        primary.points.total = Math.max(Number(primary.points.total) || 0, Number(secondary.points.total) || 0);
      }

      // 桌宠与卡库并集保护：已抽到的卡片等级、永久军衔形态绝不回退
      if (secondary.pet && primary.pet) {
        const sp = secondary.pet, pp = primary.pet;
        // cardLevels 是 { cardId: level } 对象：取双方并集与最高等级
        const levels = Object.assign({}, sp.cardLevels || {}, pp.cardLevels || {});
        if (sp.cardLevels && pp.cardLevels) {
          Object.keys(sp.cardLevels).forEach(function (cid) {
            levels[cid] = Math.max(Number(sp.cardLevels[cid]) || 1, Number(pp.cardLevels[cid]) || 1);
          });
        }
        pp.cardLevels = levels;
        // cards 必须是字符串 ID 数组（严禁转成对象）：合并双方数组 + cardLevels 全部键，自动防丢与自愈
        const cSet = new Set();
        const addIds = function (src) {
          if (Array.isArray(src)) src.forEach(function (id) { if (typeof id === 'string' && id) cSet.add(id); });
          else if (src && typeof src === 'object') Object.keys(src).forEach(function (k) {
            const v = src[k];
            if (typeof v === 'string' && v) cSet.add(v);
            else if (k && isNaN(Number(k))) cSet.add(k);
          });
        };
        addIds(sp.cards);
        addIds(pp.cards);
        Object.keys(levels).forEach(function (cid) { if (cid && (Number(levels[cid]) || 0) >= 1) cSet.add(cid); });
        pp.cards = Array.from(cSet);
        const rSet = new Set([].concat(Array.isArray(sp.unlockedRanks) ? sp.unlockedRanks : [], Array.isArray(pp.unlockedRanks) ? pp.unlockedRanks : []));
        if (rSet.size) pp.unlockedRanks = Array.from(rSet).sort(function (a, b) { return a - b; });
        pp.intimacy = Math.max(Number(sp.intimacy) || 0, Number(pp.intimacy) || 0);
        pp.focusMins = Math.max(Number(sp.focusMins) || 0, Number(pp.focusMins) || 0);
      }
    } catch (e) {}
    primary._recoveredLocal = recoveredLocal;
    return primary;
  }

  async function pushToServer(force) {
    const fcode = cloudDocCode();
    if (fcode) {
      try {
        notifySync('syncing', false);
        compactStateForSync(state);
        delete state._recoveredLocal;
        const res = await fetch(CLOUDBASE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: fcode, state, force: !!force })
        });
        if (res.ok) { lastCloudError = ''; notifySync('cloud', false); return true; }
        if (res.status === 409) {
          const data = await res.json().catch(() => ({}));
          if (data && data.state && data.state.version) {
            state = mergeHistorySafe(deepMerge(defaultState(), data.state), state);
            const needRepush = !!state._recoveredLocal;
            delete state._recoveredLocal;
            compactStateForSync(state);
            localStorage.setItem(storageKey(), JSON.stringify(state));
            initialCloudDone = true;
            lastCloudError = '';
            notifySync('cloud', true);
            if (needRepush) setTimeout(() => { pushToServer(true); }, 300);
            return true;
          }
        }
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
    // 1. 优先使用腾讯云 CloudBase 6 位家庭配对码（支持一码多娃独立存档！）
    const rawFcode = getFamilyCode();
    const fcode = cloudDocCode();
    if (fcode) {
      try {
        notifySync('syncing', false);
        // 顺带同步家庭孩子列表（存在主码上）
        if (getChildId() !== 'c1' && rawFcode) {
          fetch(CLOUDBASE_URL + '?code=' + encodeURIComponent(rawFcode) + '&_=' + Date.now(), { cache: 'no-store' })
            .then(r => r.json()).then(d => {
              if (d && d.ok && d.state && Array.isArray(d.state.children) && d.state.children.length) {
                localStorage.setItem(CHILDREN_KEY, JSON.stringify(d.state.children));
              }
            }).catch(() => {});
        }
        const res = await fetch(CLOUDBASE_URL + '?code=' + encodeURIComponent(fcode) + '&_=' + Date.now(), { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        const remote = (data && data.ok && data.state) ? data.state : null;
        const localTs = state.updatedAt || 0;
        const remoteTs = (remote && remote.updatedAt) ? remote.updatedAt : 0;
        if (remote && remoteTs > localTs) {
          state = mergeHistorySafe(deepMerge(defaultState(), remote), state);
          const needRepush = !!state._recoveredLocal;
          delete state._recoveredLocal;
          compactStateForSync(state);
          if (getChildId() === 'c1' && Array.isArray(state.children) && state.children.length) {
            localStorage.setItem(CHILDREN_KEY, JSON.stringify(state.children));
          }
          localStorage.setItem(storageKey(), JSON.stringify(state));
          initialCloudDone = true;
          notifySync('cloud', true);
          if (needRepush) await pushToServer(true);
          return true;
        } else if (localTs > remoteTs || (!remote && (state.points.total > 0 || state.checkins.length > 0 || state.settings.parentPinHash))) {
          initialCloudDone = true;
          if (!state.updatedAt) { state.updatedAt = Date.now(); localStorage.setItem(storageKey(), JSON.stringify(state)); }
          const okPush = await pushToServer();
          return okPush;
        } else {
          initialCloudDone = true;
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
      let n = 0;
      try {
        if (window.crypto && crypto.getRandomValues) {
          const arr = new Uint32Array(1);
          crypto.getRandomValues(arr);
          n = arr[0] % 900000;
        } else {
          n = Math.floor(Math.random() * 900000);
        }
      } catch (e) { n = Math.floor(Math.random() * 900000); }
      const code = String(100000 + n);
      localStorage.setItem(FAMILY_KEY, code);
      return code;
    },
    /** 向腾讯云查重并立即占位，保证新生成的 6 位家庭码全球唯一、绝不与其他家庭撞码串数据 */
    async ensureUniqueFamilyCode() {
      const existing = getFamilyCode();
      if (existing) return existing;
      for (let attempt = 0; attempt < 10; attempt++) {
        let n = 0;
        try {
          if (window.crypto && crypto.getRandomValues) {
            const arr = new Uint32Array(1);
            crypto.getRandomValues(arr);
            n = arr[0] % 900000;
          } else {
            n = Math.floor(Math.random() * 900000);
          }
        } catch (e) { n = Math.floor(Math.random() * 900000); }
        const cand = String(100000 + n);
        try {
          const res = await fetch(CLOUDBASE_URL + '?code=' + encodeURIComponent(cand) + '&_=' + Date.now(), { cache: 'no-store' });
          if (!res.ok) continue;
          const data = await res.json();
          // 云端查重：若已有其他家庭占用（data.state 非空），立刻丢弃重抽！
          if (data && data.ok && !data.state) {
            localStorage.setItem(FAMILY_KEY, cand);
            initialCloudDone = true;
            state.updatedAt = Date.now();
            localStorage.setItem(storageKey(), JSON.stringify(state));
            // 立即写入云端占位，防止其他客户端随后抽到同一个码
            await pushToServer(true);
            return cand;
          }
        } catch (e) {
          break; // 离线时跳出循环走本地兜底
        }
      }
      return Store.genFamilyCode();
    },
    getChildId,
    hasPickedChild() { return !!localStorage.getItem(CHILD_KEY); },
    getChildren: getChildrenList,
    async switchChild(cid) {
      const prevCid = getChildId();
      const prevSettings = JSON.parse(JSON.stringify(state.settings || {}));
      const prevRewards = JSON.parse(JSON.stringify(state.rewards || []));
      if (prevCid === cid) return;
      localStorage.setItem(storageKey(prevCid), JSON.stringify(state));
      localStorage.setItem(CHILD_KEY, cid);
      const list = getChildrenList();
      const meta = list.find(x => x.id === cid) || { id: cid, name: '二宝', grade: 3 };
      const raw = localStorage.getItem(storageKey(cid));
      if (raw) {
        try { state = deepMerge(defaultState(), JSON.parse(raw)); } catch (e) { state = defaultState(); }
      } else {
        state = defaultState();
        state.settings = deepMerge(state.settings, prevSettings);
        state.rewards = prevRewards;
        state.profile.name = meta.name;
        state.profile.grade = meta.grade;
        state.profile.avatar = 'wolf';
      }
      const fcode = cloudDocCode(cid);
      if (fcode) {
        try {
          const r = await fetch(CLOUDBASE_URL + '?code=' + encodeURIComponent(fcode) + '&_=' + Date.now(), { cache: 'no-store' });
          const d = await r.json();
          if (d && d.ok && d.state && d.state.version) {
            state = deepMerge(defaultState(), d.state);
            if (cid === 'c1' && Array.isArray(state.children) && state.children.length) {
              localStorage.setItem(CHILDREN_KEY, JSON.stringify(state.children));
            }
          }
        } catch (e) {}
      }
      localStorage.setItem(storageKey(cid), JSON.stringify(state));
      notifySync(fcode ? 'cloud' : 'offline', true);
    },
    async addChild(name, grade) {
      name = String(name || '').trim() || '二宝';
      grade = Math.min(6, Math.max(1, Number(grade) || 3));
      const list = getChildrenList().slice();
      if (list.length === 1 && list[0].id === 'c1') {
        list[0].name = state.profile.name || '大宝';
        list[0].grade = state.profile.grade || 3;
      }
      let idx = list.length + 1;
      while (list.some(x => x.id === 'c' + idx)) idx++;
      const cid = 'c' + idx;
      list.push({ id: cid, name, grade });
      localStorage.setItem(CHILDREN_KEY, JSON.stringify(list));
      // 把最新的 children 列表写回 c1 主档案并同步云端
      const curCid = getChildId();
      if (curCid === 'c1') {
        state.children = list;
        state.updatedAt = Date.now();
        localStorage.setItem(storageKey('c1'), JSON.stringify(state));
        if (cloudDocCode('c1')) {
          await fetch(CLOUDBASE_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: cloudDocCode('c1'), state }) }).catch(() => {});
        }
      } else {
        const c1Raw = localStorage.getItem(storageKey('c1'));
        let c1State = c1Raw ? deepMerge(defaultState(), JSON.parse(c1Raw)) : defaultState();
        c1State.children = list;
        c1State.updatedAt = Date.now();
        localStorage.setItem(storageKey('c1'), JSON.stringify(c1State));
        if (cloudDocCode('c1')) {
          await fetch(CLOUDBASE_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: cloudDocCode('c1'), state: c1State }) }).catch(() => {});
        }
      }
      // 初始化新孩子档案并切换过去
      const newChild = defaultState();
      newChild.settings = deepMerge(newChild.settings, JSON.parse(JSON.stringify(state.settings || {})));
      newChild.rewards = JSON.parse(JSON.stringify(state.rewards || newChild.rewards));
      newChild.profile = { name, grade, avatar: 'wolf' };
      newChild.updatedAt = Date.now();
      localStorage.setItem(storageKey(cid), JSON.stringify(newChild));
      await Store.switchChild(cid);
      if (cloudDocCode(cid)) await pushToServer();
      return cid;
    },
    async broadcastHomework(school, extra) {
      const list = getChildrenList();
      const date = todayStr();
      const normKey = x => (x.subject || 'other') + '|' + String(x.text || '').replace(/[\s。，、；;：:!！?？]/g, '');
      const mergeItems = (existing, incoming, isExtra) => {
        const out = Array.isArray(existing) ? existing.slice() : [];
        const seen = new Set(out.map(normKey));
        (incoming || []).forEach(x => {
          const k = normKey(x);
          if (!x || !x.text || seen.has(k)) return;
          seen.add(k);
          out.push({
            id: Store.uid(),
            subject: x.subject || 'other',
            text: x.text,
            action: isExtra ? (x.action || '') : '',
            done: false,
            feedback: ''
          });
        });
        return out;
      };
      const curCid = getChildId();
      for (const ch of list) {
        if (ch.id === curCid) {
          if (!state.schoolPlan) state.schoolPlan = {};
          const prev = state.schoolPlan[date] || { school: [], extra: [], schoolAwarded: false, extraAwarded: {}, extraInited: true };
          const nextSchool = mergeItems(prev.school, school, false);
          const addedSchool = nextSchool.length > (prev.school || []).length;
          state.schoolPlan[date] = {
            school: nextSchool,
            extra: mergeItems(prev.extra, extra, true),
            schoolAwarded: addedSchool ? false : !!prev.schoolAwarded,
            extraAwarded: prev.extraAwarded || {},
            extraInited: true
          };
          state.updatedAt = Date.now();
          localStorage.setItem(storageKey(ch.id), JSON.stringify(state));
          if (cloudDocCode(ch.id)) {
            await fetch(CLOUDBASE_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: cloudDocCode(ch.id), state }) }).catch(() => {});
          }
        } else {
          const fc = cloudDocCode(ch.id);
          let st = null;
          if (fc) {
            try {
              const r = await fetch(CLOUDBASE_URL + '?code=' + encodeURIComponent(fc) + '&_=' + Date.now(), { cache: 'no-store' });
              const d = await r.json();
              if (d && d.ok && d.state && d.state.version) st = deepMerge(defaultState(), d.state);
            } catch (e) {}
          }
          if (!st) {
            const raw = localStorage.getItem(storageKey(ch.id));
            st = raw ? deepMerge(defaultState(), JSON.parse(raw)) : defaultState();
          }
          if (!st.schoolPlan) st.schoolPlan = {};
          const prev = st.schoolPlan[date] || { school: [], extra: [], schoolAwarded: false, extraAwarded: {}, extraInited: true };
          const nextSchool = mergeItems(prev.school, school, false);
          const addedSchool = nextSchool.length > (prev.school || []).length;
          st.schoolPlan[date] = {
            school: nextSchool,
            extra: mergeItems(prev.extra, extra, true),
            schoolAwarded: addedSchool ? false : !!prev.schoolAwarded,
            extraAwarded: prev.extraAwarded || {},
            extraInited: true
          };
          st.updatedAt = Date.now();
          localStorage.setItem(storageKey(ch.id), JSON.stringify(st));
          if (fc) {
            await fetch(CLOUDBASE_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: fc, state: st }) }).catch(() => {});
          }
        }
      }
    },
    async pullFromCloudForce() {
      const rawFcode = getFamilyCode();
      const fcode = cloudDocCode();
      if (fcode) {
        try {
          // 先拉取主码上的家庭成员列表
          if (rawFcode) {
            try {
              const r0 = await fetch(CLOUDBASE_URL + '?code=' + encodeURIComponent(rawFcode) + '&_=' + Date.now(), { cache: 'no-store' });
              const d0 = await r0.json();
              if (d0 && d0.ok && d0.state && Array.isArray(d0.state.children) && d0.state.children.length) {
                localStorage.setItem(CHILDREN_KEY, JSON.stringify(d0.state.children));
              }
            } catch (e) {}
          }
          const res = await fetch(CLOUDBASE_URL + '?code=' + encodeURIComponent(fcode) + '&_=' + Date.now(), { cache: 'no-store' });
          if (!res.ok) return { ok: false, msg: '拉取失败 HTTP ' + res.status };
          const data = await res.json();
          const remote = (data && data.ok && data.state) ? data.state : null;
          if (!remote || !remote.version) return { ok: false, msg: '该家庭码云端暂无存档，请先在家长端保存一次' };
          state = deepMerge(defaultState(), remote);
          if (getChildId() === 'c1' && Array.isArray(state.children) && state.children.length) {
            localStorage.setItem(CHILDREN_KEY, JSON.stringify(state.children));
          }
          localStorage.setItem(storageKey(), JSON.stringify(state));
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
      localStorage.setItem(storageKey(), JSON.stringify(state));
      const ok = await pushToServer();
      return ok ? { ok: true, msg: '本机数据与 AI Key 已强制上传到云端！' } : { ok: false, msg: '上传失败：' + (lastCloudError || '请检查网络和令牌') };
    },
    onSync(fn) { syncListeners.push(fn); },
    sync: syncWithServer,
    save() {
      state.updatedAt = Date.now();
      localStorage.setItem(storageKey(), JSON.stringify(state));
      if (pushTimer) clearTimeout(pushTimer);
      // 零延迟快速自动同步到云端/电脑，用户无需再手动点“上传”
      pushTimer = setTimeout(() => { pushToServer(); }, 80);
    },
    day(date) {
      date = date || todayStr();
      if (!state.daily[date]) state.daily[date] = { homework: {}, flags: {} };
      return state.daily[date];
    },
    defaultExtra(date) {
      date = date || todayStr();
      const tpl = state.settings && Array.isArray(state.settings.extraTemplate) ? state.settings.extraTemplate : null;
      if (tpl) {
        return tpl.map((x, idx) => ({
          id: 'tpl_' + idx + '_' + date,
          subject: x.subject || 'other',
          text: x.text || '',
          action: x.action || '',
          done: false,
          feedback: ''
        }));
      }
      return [
        { id: 'fix_cn_' + date, subject: 'chinese', text: '每天课本最后的生词表，1个单元，抄3遍，带拼音', action: '', done: false, feedback: '' },
        { id: 'fix_en_' + date, subject: 'english', text: '每天课本最后的生词表，1个单元，抄3遍，带拼音', action: '', done: false, feedback: '' },
        { id: 'fix_ma_' + date, subject: 'math',    text: '自主计算练习1页，应用题练习1页', action: '', done: false, feedback: '' },
        { id: 'fix_sc_' + date, subject: 'science', text: '单元内随机出题 5 道（点去练习直接作答）', action: 'science5', done: false, feedback: '' }
      ];
    },
    saveExtraTemplate(extraList) {
      if (!state.settings) state.settings = {};
      state.settings.extraTemplate = (extraList || []).map(x => ({
        subject: x.subject || 'other',
        text: x.text || '',
        action: x.action || ''
      }));
    },
    plan(date) {
      const today = todayStr();
      date = date || today;
      if (!state.schoolPlan) state.schoolPlan = {};
      if (!state.schoolPlan[date]) {
        state.schoolPlan[date] = { school: [], extra: Store.defaultExtra(date), schoolAwarded: false, extraAwarded: {}, extraInited: true };
      } else {
        const p = state.schoolPlan[date];
        if (!p.extraInited && (!p.extra || !p.extra.length)) {
          p.extra = Store.defaultExtra(date);
          p.extraInited = true;
        }
      }
      // 跨天自动顺延：仅顺延最近 3 天内（如周五→周六/日/一）未完成的学校作业，避免翻出很久以前的历史测试记录
      if (date === today) {
        const cur = state.schoolPlan[today];
        if (!Array.isArray(cur.school)) cur.school = [];
        const existingIds = new Set(cur.school.map(x => x.id));
        const carried = [];
        const cut = new Date(today + 'T00:00:00');
        cut.setDate(cut.getDate() - 3);
        const minDate = todayStr(cut);
        const pastDates = Object.keys(state.schoolPlan).filter(d => d < today && d >= minDate).sort();
        pastDates.forEach(d => {
          const old = state.schoolPlan[d];
          if (!old || !Array.isArray(old.school) || !old.school.length) return;
          const remain = [];
          old.school.forEach(item => {
            if (!item.done) {
              if (!existingIds.has(item.id)) {
                existingIds.add(item.id);
                carried.push(Object.assign({}, item, { fromDate: item.fromDate || d }));
              }
            } else {
              remain.push(item);
            }
          });
          if (remain.length !== old.school.length) old.school = remain;
        });
        if (carried.length) {
          cur.school = carried.concat(cur.school);
          cur.schoolAwarded = false;
          // 必须等首次云同步完成后才能保存推送，避免旧缓存页面一打开就把云端最新存档覆盖掉！
          if (initialCloudDone) { try { Store.save(); } catch (e) {} }
        }
      }
      return state.schoolPlan[date];
    },
    exportJSON() { return JSON.stringify(state, null, 2); },
    importJSON(text) {
      const obj = JSON.parse(text);
      state = deepMerge(defaultState(), obj);
      state.updatedAt = Date.now();
      localStorage.setItem(storageKey(), JSON.stringify(state));
      pushToServer(true);
    },
    reset() {
      state = defaultState();
      state.updatedAt = Date.now();
      localStorage.setItem(storageKey(), JSON.stringify(state));
      pushToServer(true);
    },
    async listCloudSnapshots() {
      const fcode = cloudDocCode();
      if (!fcode) return { ok: false, msg: '尚未绑定 6 位家庭配对码', list: [] };
      try {
        const res = await fetch(CLOUDBASE_URL + '?action=snapshots&code=' + encodeURIComponent(fcode) + '&_=' + Date.now(), { cache: 'no-store' });
        const d = await res.json();
        if (!res.ok || !d.ok) return { ok: false, msg: d.msg || ('HTTP ' + res.status), list: [] };
        return { ok: true, list: d.list || [] };
      } catch (e) { return { ok: false, msg: '网络错误：' + e.message, list: [] }; }
    },
    async restoreCloudSnapshot(date) {
      const fcode = cloudDocCode();
      if (!fcode) return { ok: false, msg: '尚未绑定家庭配对码' };
      try {
        const res = await fetch(CLOUDBASE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'restore_snapshot', code: fcode, date })
        });
        const d = await res.json();
        if (!res.ok || !d.ok || !d.state) return { ok: false, msg: d.msg || '恢复失败' };
        state = deepMerge(defaultState(), d.state);
        localStorage.setItem(storageKey(), JSON.stringify(state));
        initialCloudDone = true;
        notifySync('cloud', true);
        return { ok: true, msg: `已恢复到 ${date} 的云端快照！` };
      } catch (e) { return { ok: false, msg: '网络错误：' + e.message }; }
    },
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
    },
    runDailyAutoBackup(force) {
      try {
        const now = new Date();
        if (!force && now.getHours() < 8) return false;
        const today = Store.today();
        const key = 'tbxx_daily_backups_v1';
        let map = {};
        try { map = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { map = {}; }
        if (!force && map[today]) return false;
        const json = Store.exportJSON();
        map[today] = { date: today, savedAt: Date.now(), sizeKB: Math.max(1, Math.round(json.length / 1024)), json: json };
        // 仅保留最近 7 天自动备份
        const dates = Object.keys(map).sort().reverse();
        if (dates.length > 7) dates.slice(7).forEach(function (d) { delete map[d]; });
        try { localStorage.setItem(key, JSON.stringify(map)); } catch (e) {}
        if (window.AndroidBridge && AndroidBridge.saveDailyBackup) {
          try { AndroidBridge.saveDailyBackup(today, json); } catch (e) {}
        }
        return true;
      } catch (e) {
        return false;
      }
    },
    listLocalBackups() {
      const byDate = {};
      if (window.AndroidBridge && AndroidBridge.listLocalBackups) {
        try {
          const arr = JSON.parse(AndroidBridge.listLocalBackups() || '[]');
          if (Array.isArray(arr)) {
            arr.forEach(function (item) {
              if (item && item.date) byDate[item.date] = { date: item.date, name: item.name, sizeKB: item.sizeKB || 1, source: 'android' };
            });
          }
        } catch (e) {}
      }
      try {
        const map = JSON.parse(localStorage.getItem('tbxx_daily_backups_v1') || '{}') || {};
        Object.keys(map).forEach(function (d) {
          if (!byDate[d] && map[d] && map[d].json) {
            byDate[d] = { date: d, name: '三角洲特训营备份-' + d + '.json', sizeKB: map[d].sizeKB || Math.max(1, Math.round(map[d].json.length / 1024)), source: 'local' };
          }
        });
      } catch (e) {}
      return Object.keys(byDate).sort().reverse().map(function (d) { return byDate[d]; });
    },
    restoreLocalBackup(item) {
      if (!item) return { ok: false, msg: '无效的备份项' };
      let json = '';
      if (item.source === 'android' && window.AndroidBridge && AndroidBridge.readLocalBackup) {
        try { json = AndroidBridge.readLocalBackup(item.name) || ''; } catch (e) {}
      }
      if (!json) {
        try {
          const map = JSON.parse(localStorage.getItem('tbxx_daily_backups_v1') || '{}') || {};
          if (map[item.date] && map[item.date].json) json = map[item.date].json;
        } catch (e) {}
      }
      if (!json) return { ok: false, msg: '未读取到该日期的备份文件' };
      try {
        Store.importJSON(json);
        return { ok: true, msg: '✅ 已恢复至 ' + item.date + ' 的备份数据' };
      } catch (e) {
        return { ok: false, msg: '备份文件损坏或格式不正确' };
      }
    }
  };
  window.Store = Store;

  // 页面启动、切回前台、网络恢复、以及每 30 秒后台自动静默双向同步（开箱即用，无需手动点上传/拉取）
  setTimeout(() => { Store.sync(); Store.runDailyAutoBackup(false); }, 150);
  window.addEventListener('online', () => Store.sync());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { Store.sync(); Store.runDailyAutoBackup(false); } });
  setInterval(() => { if (!document.hidden) { Store.sync(false); Store.runDailyAutoBackup(false); } }, 30000);
})();

;
/* === js\curriculum.js === */
/*
 * 教材同步目录（三年级）
 * ------------------------------------------------------------
 * 语文：统编版（教育部组织编写，人民教育出版社出版）
 * 数学：人教版（2024 审定新版，2025 年秋季起三年级使用）
 * 英语：人教版 PEP（三年级起点，2024 审定新版）
 * 科学：人教鄂教版（人民教育出版社 + 湖北教育出版社）
 *
 * verified: true  = 多个来源交叉核对过的目录
 * verified: false = 网上资料不一致/新版细节未完全公开，请家长对照孩子手里的课本在本文件中修改
 * weeks          = 该单元计划用几周学完（用于"按教材进度"自动推算今天学哪个单元）
 */
window.CURRICULUM = {
  grade: 3,
  semesters: {
    up: {
      label: '三年级上册',
      subjects: {
        chinese: {
          name: '语文', edition: '统编版', verified: false,
          note: '目录依据 2019 年起使用的统编版三上整理；2025 年后修订版个别篇目可能调整，请对照课本。',
          units: [
            { id: 'c3a1', title: '第一单元 · 学校生活', weeks: 2, lessons: ['1 大青树下的小学', '2 花的学校', '3* 不懂就要问', '习作：猜猜他是谁', '语文园地一'],
              keypoints: ['边读边想象画面，感受学校生活的美好', '学会本单元生字：坪、戴、鲜、艳、服、装、汉、族、静、粗', '体会"不懂就要问"的道理：遇到问题要敢于提问'] },
            { id: 'c3a2', title: '第二单元 · 金秋时节', weeks: 2, lessons: ['4 古诗三首（山行 / 赠刘景文 / 夜书所见）', '5 铺满金色巴掌的水泥道', '6 秋天的雨', '7* 听听，秋的声音', '习作：写日记', '语文园地二'],
              keypoints: ['背诵古诗《山行》《赠刘景文》《夜书所见》', '积累描写秋天的优美词句，如"五彩缤纷""凉爽""丰收"', '运用比喻、拟人感受秋天的美'] },
            { id: 'c3a3', title: '第三单元 · 童话世界', weeks: 2, lessons: ['8 卖火柴的小女孩', '9 那一定会很好', '10 在牛肚子里旅行', '11* 一块奶酪', '习作：我来编童话', '语文园地三'],
              keypoints: ['感受童话丰富的想象', '了解童话中人物的特点', '尝试自己编童话故事'] },
            { id: 'c3a4', title: '第四单元 · 预测', weeks: 2, lessons: ['12 总也倒不了的老屋', '13* 胡萝卜先生的长胡子', '14* 小狗学叫', '习作：续写故事', '语文园地四'],
              keypoints: ['阅读策略：一边读一边预测', '根据题目、插图、内容里的线索进行预测', '预测之后要继续读，验证或修正自己的预测'] },
            { id: 'c3a5', title: '第五单元 · 留心观察（习作单元）', weeks: 2, lessons: ['15 搭船的鸟', '16 金色的草地', '习作例文：我家的小狗 / 我爱故乡的杨梅', '习作：我们眼中的缤纷世界'],
              keypoints: ['体会作者是怎样留心观察的', '观察时调动多种感官：看、听、闻、摸、尝', '把观察到的写清楚'] },
            { id: 'c3a6', title: '第六单元 · 祖国河山', weeks: 3, lessons: ['17 古诗三首（望天门山 / 饮湖上初晴后雨 / 望洞庭）', '18 富饶的西沙群岛', '19 海滨小城', '20 美丽的小兴安岭', '习作：这儿真美', '语文园地六'],
              keypoints: ['背诵古诗《望天门山》《饮湖上初晴后雨》《望洞庭》', '借助关键语句理解一段话的意思（总分结构）', '感受祖国山河的美丽'] },
            { id: 'c3a7', title: '第七单元 · 我与自然', weeks: 2, lessons: ['21 大自然的声音', '22 父亲、树林和鸟', '23* 带刺的朋友', '习作：我有一个想法', '语文园地七'],
              keypoints: ['感受课文生动的语言，积累喜欢的语句', '大自然有许多美妙的声音：风、水、动物', '学习留心观察大自然'] },
            { id: 'c3a8', title: '第八单元 · 美好品质', weeks: 3, lessons: ['24 司马光', '25 灰雀', '26 手术台就是阵地', '27* 一个粗瓷大碗', '习作：那次玩得真高兴', '语文园地八'],
              keypoints: ['学习第一篇文言文《司马光》，能借助注释理解意思', '体会人物的美好品质：机智、诚实、坚守、无私奉献', '学习复述故事（注：若与手头新版教材个别篇目不同，可在家长端「课本真实目录校准」拍照一键同步）'] }
          ]
        },
        math: {
          name: '数学', edition: '人教版（2024 新版）', verified: false,
          note: '新版三上单元结构依据网络公开目录整理，课时细节以课本为准。',
          units: [
            { id: 'm3a1', title: '第一单元 · 观察物体', weeks: 1, lessons: ['从不同方向观察物体', '根据看到的形状摆小正方体'],
              keypoints: ['从前面、上面、左面（侧面）观察同一个物体，看到的形状可能不同', '能根据看到的图形判断是从哪个方向看到的'] },
            { id: 'm3a2', title: '第二单元 · 混合运算', weeks: 3, lessons: ['同级运算（只有加减或只有乘除）', '两级运算（先乘除后加减）', '含有小括号的运算', '解决问题'],
              keypoints: ['只有加减法或只有乘除法：从左往右依次计算', '既有乘除又有加减：先算乘除，再算加减', '有小括号：先算小括号里面的', '用递等式（脱式）一步一步写出计算过程'] },
            { id: 'm3a3', title: '第三单元 · 毫米、分米和千米', weeks: 2, lessons: ['毫米的认识', '分米的认识', '千米的认识', '估测与解决问题'],
              keypoints: ['1 厘米 = 10 毫米，1 分米 = 10 厘米，1 米 = 10 分米', '1 米 = 100 厘米，1 千米 = 1000 米', '测量较短物体用毫米/厘米，路程用千米'] },
            { id: 'm3a4', title: '综合实践 · 曹冲称象的故事', weeks: 1, lessons: ['曹冲称象的方法', '认识质量单位：克、千克、吨'],
              keypoints: ['等量代换：大象的重量 = 石头的总重量', '1 千克 = 1000 克，1 吨 = 1000 千克'] },
            { id: 'm3a5', title: '第四单元 · 多位数乘一位数', weeks: 4, lessons: ['口算乘法', '笔算乘法（不进位、进位、连续进位）', '因数中间或末尾有 0 的乘法', '估算与解决问题'],
              keypoints: ['笔算乘法：相同数位对齐，从个位乘起', '哪一位上乘得的积满几十，就向前一位进几', '0 乘任何数都得 0', '估算时把多位数看作接近的整十、整百数'] },
            { id: 'm3a6', title: '第五单元 · 线和角', weeks: 2, lessons: ['线段、射线、直线', '角的认识', '直角、锐角、钝角'],
              keypoints: ['线段有 2 个端点，可以量长度；射线有 1 个端点；直线没有端点', '角由一个顶点和两条边组成', '比直角小的角是锐角，比直角大的角是钝角（小于平角）'] },
            { id: 'm3a7', title: '第六单元 · 分数的初步认识', weeks: 3, lessons: ['认识几分之一', '认识几分之几', '分数的大小比较', '简单的分数加减法', '分数的简单应用'],
              keypoints: ['把一个物体平均分成几份，每份是它的几分之一', '分母相同：分子大的分数大', '分子相同（都是1）：分母小的分数大', '同分母分数相加减：分母不变，分子相加减'] },
            { id: 'm3a8', title: '第七单元 · 复习与关联', weeks: 2, lessons: ['数与运算', '图形与几何', '综合复习'],
              keypoints: ['整理本学期学过的知识', '综合运用知识解决问题'] }
          ]
        },
        english: {
          name: '英语', edition: '人教版 PEP（2024 新版）', verified: true,
          note: '单元名称已核对；单词与句型按单元主题整理，个别词以课本 Words in each unit 为准。',
          units: [
            { id: 'e3a1', title: 'Unit 1 Making friends', weeks: 3, lessons: ['Part A 打招呼与自我介绍', 'Part B 怎样做好朋友', 'Part C 项目与拓展阅读', 'Letters Aa–Dd'],
              keypoints: ['问候：Hello! / Hi! / Good morning!', '介绍自己：I\'m Sarah. / My name is ...', '交朋友：Let\'s be friends! / Nice to meet you.', '字母 Aa Bb Cc Dd'] },
            { id: 'e3a2', title: 'Unit 2 Different families', weeks: 3, lessons: ['Part A 介绍家庭成员', 'Part B 不同的家庭', 'Letters Ee–Hh'],
              keypoints: ['家庭成员：father, mother, brother, sister, grandpa, grandma', '介绍：This is my father. / Who\'s that?', '字母 Ee Ff Gg Hh'] },
            { id: 'e3a3', title: 'Unit 3 Amazing animals', weeks: 3, lessons: ['Part A 认识动物', 'Part B 描述动物', 'Letters Ii–Ll'],
              keypoints: ['动物：cat, dog, bird, fish, panda, rabbit, duck, elephant', '询问：What\'s this? It\'s a panda.', '描述：It\'s big / small / cute.'] },
            { id: 'e3a4', title: 'Unit 4 Plants around us', weeks: 3, lessons: ['Part A 身边的植物', 'Part B 水果与植物', 'Letters Mm–Pp'],
              keypoints: ['植物：tree, flower, grass, leaf, seed', '水果：apple, banana, orange, pear', 'I see a tree. / I like flowers.'] },
            { id: 'e3a5', title: 'Unit 5 The colourful world', weeks: 3, lessons: ['Part A 认识颜色', 'Part B 多彩的世界', 'Letters Qq–Tt'],
              keypoints: ['颜色：red, yellow, blue, green, black, white, orange, purple, brown, pink', 'What colour is it? It\'s red.', 'I like blue.'] },
            { id: 'e3a6', title: 'Unit 6 Useful numbers', weeks: 2, lessons: ['Part A 数字 1–10', 'Part B 生活中的数字', 'Letters Uu–Zz'],
              keypoints: ['数字：one, two, three ... ten', 'How many? / How old are you? I\'m nine.', '字母 Uu Vv Ww Xx Yy Zz'] },
            { id: 'e3a7', title: 'Revision 复习单元', weeks: 1, lessons: ['综合复习'], keypoints: ['复习全册单词与句型'] }
          ]
        },
        science: {
          name: '科学', edition: '教科版（浙江统一）', verified: true,
          note: '浙江省湖州市小学科学使用教育科学出版社（教科版）教材。',
          units: [
            { id: 's3a1', title: '第一单元 · 水', weeks: 6, lessons: ['1 水到哪里去了', '2 水沸腾了', '3 水结冰了', '4 冰融化了', '5 水能溶解多少物质', '6 加快溶解', '7 混合与分离', '8 它们发生了什么变化'],
              keypoints: ['水变成水蒸气叫蒸发，水蒸气无色无味透明', '标准大气压下，水在 100℃ 沸腾，在 0℃ 结冰，水结冰后体积变大', '搅拌、加热（用热水）、研碎都能加快物质的溶解', '食盐和沙混合：先溶解、再过滤分出沙、最后蒸发分出食盐'] },
            { id: 's3a2', title: '第二单元 · 空气', weeks: 6, lessons: ['1 感受空气', '2 空气能占据空间吗', '3 压缩空气', '4 空气有质量吗', '5 一袋空气的质量是多少', '6 我们来做“热气球”', '7 风的成因', '8 空气和我们的生活'],
              keypoints: ['空气无色无味、会流动、能占据空间、容易被压缩、有质量', '空气受热体积膨胀变轻会上升（热气球原理）', '冷热空气流动形成了风'] },
            { id: 's3a3', title: '第三单元 · 天气', weeks: 6, lessons: ['1 我们关心天气', '2 认识气温计', '3 测量气温', '4 测量降水量', '5 观测风', '6 观察云', '7 整理我们的天气日历', '8 天气预报是怎样制作出来的'],
              keypoints: ['气温计要放在室外阴凉通风处测量，读数时视线与液柱顶端平齐', '降水量用雨量器测量，单位是毫米（mm）', '风向是指风吹来的方向，风向标箭头指向风吹来的方向', '云主要分为积云、层云、卷云'] }
          ]
        }
      }
    },
    down: {
      label: '三年级下册',
      subjects: {
        chinese: {
          name: '语文', edition: '统编版', verified: false,
          note: '目录依据现行统编版三下整理；修订版可能调整，请对照课本。',
          units: [
            { id: 'c3b1', title: '第一单元 · 可爱的生灵', weeks: 2, lessons: ['1 古诗三首（绝句 / 惠崇春江晚景 / 三衢道中）', '2 燕子', '3 荷花', '4* 昆虫备忘录', '习作：我的植物朋友'],
              keypoints: ['背诵古诗《绝句》《惠崇春江晚景》《三衢道中》', '感受课文优美生动的语言', '学会观察植物，写植物朋友'] },
            { id: 'c3b2', title: '第二单元 · 寓言故事', weeks: 2, lessons: ['5 守株待兔', '6 陶罐和铁罐', '7 鹿角和鹿腿', '8* 池子与河流', '习作：看图画，写一写'],
              keypoints: ['读寓言，明白其中的道理', '《守株待兔》告诉我们不能心存侥幸、不劳而获', '每个人都有长处和短处，要正确看待'] },
            { id: 'c3b3', title: '第三单元 · 传统文化', weeks: 2, lessons: ['9 古诗三首（元日 / 清明 / 九月九日忆山东兄弟）', '10 纸的发明', '11 赵州桥', '12* 一幅名扬中外的画', '综合性学习：中华传统节日'],
              keypoints: ['了解传统节日：春节、清明节、重阳节等', '了解蔡伦改进造纸术', '赵州桥设计合理、坚固美观'] },
            { id: 'c3b4', title: '第四单元 · 观察与发现', weeks: 2, lessons: ['13 花钟', '14 蜜蜂', '15* 小虾', '习作：我做了一项小实验'],
              keypoints: ['借助关键句理解一段话的意思', '学习作者连续细致的观察方法', '不同的花开放的时间不同'] },
            { id: 'c3b5', title: '第五单元 · 想象（习作单元）', weeks: 2, lessons: ['16 宇宙的另一边', '17 我变成了一棵树', '习作：奇妙的想象'],
              keypoints: ['走进想象的世界，感受想象的神奇', '尝试大胆想象，写出奇妙的故事'] },
            { id: 'c3b6', title: '第六单元 · 多彩童年', weeks: 2, lessons: ['18 童年的水墨画', '19 剃头大师', '20* 肥皂泡', '21* 我不能失信', '习作：身边那些有特点的人'],
              keypoints: ['感受童年生活的乐趣', '学习通过事例写出人物的特点', '诚实守信是美好的品质'] },
            { id: 'c3b7', title: '第七单元 · 奇妙的世界', weeks: 2, lessons: ['22 我们奇妙的世界', '23 海底世界', '24* 火烧云', '习作：国宝大熊猫'],
              keypoints: ['了解课文是怎样围绕一个意思把一段话写清楚的', '海底世界景色奇异、物产丰富', '火烧云颜色和形状变化多、变化快'] },
            { id: 'c3b8', title: '第八单元 · 有趣的故事', weeks: 2, lessons: ['25 慢性子裁缝和急性子顾客', '26* 方帽子店', '27 漏', '28* 枣核', '习作：这样想象真有趣'],
              keypoints: ['了解故事的主要内容，学习复述故事', '感受民间故事的趣味'] }
          ]
        },
        math: {
          name: '数学', edition: '人教版', verified: false,
          note: '以下为旧版三下目录（新版三下单元可能有调整，开学拿到新课本后请在此修改）。',
          units: [
            { id: 'm3b1', title: '第一单元 · 位置与方向（一）', weeks: 2, lessons: ['认识东南西北', '认识东北、西北、东南、西南', '简单的路线图'],
              keypoints: ['早晨太阳从东方升起，面向太阳：前东后西、左北右南', '地图通常按"上北下南、左西右东"绘制'] },
            { id: 'm3b2', title: '第二单元 · 除数是一位数的除法', weeks: 3, lessons: ['口算除法', '笔算除法', '商中间或末尾有 0 的除法', '解决问题'],
              keypoints: ['从被除数的高位除起，除到哪一位，商就写在那一位上面', '每次除得的余数要比除数小', '验算：商 × 除数 + 余数 = 被除数'] },
            { id: 'm3b3', title: '第三单元 · 复式统计表', weeks: 1, lessons: ['认识复式统计表', '根据统计表回答问题'],
              keypoints: ['复式统计表能把几组数据合在一张表里，便于比较'] },
            { id: 'm3b4', title: '第四单元 · 两位数乘两位数', weeks: 3, lessons: ['口算乘法', '笔算乘法', '解决问题'],
              keypoints: ['用第二个因数个位上的数去乘第一个因数，再用十位上的数去乘，最后把两次乘得的数加起来', '用十位上的数乘得的数，末位要和十位对齐'] },
            { id: 'm3b5', title: '第五单元 · 面积', weeks: 3, lessons: ['面积和面积单位', '长方形、正方形面积的计算', '面积单位间的进率'],
              keypoints: ['长方形面积 = 长 × 宽，正方形面积 = 边长 × 边长', '1 平方分米 = 100 平方厘米，1 平方米 = 100 平方分米', '周长和面积意义不同，单位也不同'] },
            { id: 'm3b6', title: '第六单元 · 年、月、日', weeks: 2, lessons: ['年、月、日', '24 时计时法', '计算经过的时间'],
              keypoints: ['大月：1、3、5、7、8、10、12 月，每月 31 天；小月：4、6、9、11 月，每月 30 天', '平年 2 月 28 天，闰年 2 月 29 天；平年 365 天，闰年 366 天', '24 时计时法：下午 3 时 = 15 时'] },
            { id: 'm3b7', title: '第七单元 · 小数的初步认识', weeks: 2, lessons: ['认识小数', '简单的小数加减法'],
              keypoints: ['1 元 = 10 角，3 角 = 0.3 元', '比较小数大小：先比整数部分，再比小数部分', '小数加减：小数点对齐'] },
            { id: 'm3b8', title: '第八单元 · 数学广角——搭配', weeks: 1, lessons: ['简单的排列', '简单的组合'],
              keypoints: ['有序思考，做到不重复、不遗漏', '3 件上衣和 2 条裤子有 3 × 2 = 6 种搭配'] }
          ]
        },
        english: {
          name: '英语', edition: '人教版 PEP（2024 新版）', verified: true,
          note: '单元名称已核对；单词与句型按单元主题整理，以课本为准。',
          units: [
            { id: 'e3b1', title: 'Unit 1 Meeting new people', weeks: 3, lessons: ['Part A 认识新朋友', 'Part B 介绍他人'],
              keypoints: ['Where are you from? I\'m from China.', 'This is Amy. She\'s from the UK.', 'he / she 的用法'] },
            { id: 'e3b2', title: 'Unit 2 Expressing yourself', weeks: 3, lessons: ['Part A 表达感受', 'Part B 身体部位'],
              keypoints: ['感受：happy, sad, angry, tired, hungry', '身体部位：head, face, eye, ear, nose, mouth, hand, arm, leg, foot', 'I\'m happy. / Touch your nose.'] },
            { id: 'e3b3', title: 'Unit 3 Learning better', weeks: 3, lessons: ['Part A 学习用品', 'Part B 好的学习习惯'],
              keypoints: ['学习用品：pen, pencil, ruler, eraser, book, bag, crayon', 'I have a ruler. / Do you have a pen?', 'Listen carefully. / Read every day.'] },
            { id: 'e3b4', title: 'Unit 4 Healthy food', weeks: 3, lessons: ['Part A 食物', 'Part B 健康饮食'],
              keypoints: ['食物：rice, noodles, bread, egg, milk, fish, chicken, vegetables, juice, water', 'I\'d like some rice. / Can I have some milk?', 'Eat healthy food.'] },
            { id: 'e3b5', title: 'Unit 5 Old toys', weeks: 3, lessons: ['Part A 玩具', 'Part B 描述玩具'],
              keypoints: ['玩具：ball, doll, car, kite, boat, plane, puzzle', 'Where is my car? It\'s in / on / under the box.', 'It\'s old / new.'] },
            { id: 'e3b6', title: 'Unit 6 Numbers in life', weeks: 2, lessons: ['Part A 数字 11–20', 'Part B 生活中的数字'],
              keypoints: ['eleven, twelve ... twenty', 'How many ... do you have? I have twelve.'] },
            { id: 'e3b7', title: 'Revision · Going to a school fair', weeks: 1, lessons: ['综合复习'], keypoints: ['复习全册单词与句型'] }
          ]
        },
        science: {
          name: '科学', edition: '教科版（浙江统一）', verified: true,
          note: '浙江省湖州市小学科学使用教育科学出版社（教科版）教材。',
          units: [
            { id: 's3b1', title: '第一单元 · 物体的运动', weeks: 6, lessons: ['1 运动和位置', '2 各种各样的运动', '3 直线运动和曲线运动', '4 物体在斜面上运动', '5 比较相同距离内运动的快慢', '6 比较相同时间内运动的快慢', '7 我们的“过山车”', '8 测试“过山车”'],
              keypoints: ['描述位置需要参照物、方向和距离', '物体在斜面上的运动有静止、滑动、滚动，斜面越陡运动越快', '相同距离比时间（用时短的快），相同时间比距离（走得远的快）'] },
            { id: 's3b2', title: '第二单元 · 动物的一生', weeks: 6, lessons: ['1 迎接蚕宝宝的到来', '2 认识其他动物的卵', '3 蚕长大了', '4 蚕变了新模样', '5 茧中钻出了蚕蛾', '6 蚕的一生', '7 动物的繁殖', '8 动物的一生'],
              keypoints: ['蚕的一生经历卵、幼虫、蛹、成虫四个阶段（完全变态）', '蚕蛾属于昆虫，身体分头、胸、腹三部分，有三对足', '动物繁殖方式主要分为卵生和胎生，胎生动物一般用哺乳喂养幼崽'] },
            { id: 's3b3', title: '第三单元 · 太阳、地球和月球', weeks: 6, lessons: ['1 仰望天空', '2 阳光下物体的影子', '3 影子的秘密', '4 月相变化的规律', '5 月球——地球的卫星', '6 地球的形状', '7 地球——水的星球', '8 太阳、月球和地球'],
              keypoints: ['太阳是恒星，地球是行星，月球是地球的天然卫星', '影子形成需要光源、遮挡物和屏；一天中影子长→短→长，正午最短', '农历上半月月相由缺变圆（亮面在右），下半月由圆变缺（亮面在左）', '地球表面海洋约占 71%，陆地约占 29%'] }
          ]
        }
      }
    }
  },
  // 官方免费电子课本入口（国家中小学智慧教育平台，需要浏览器打开）
  officialLinks: {
    platform: 'https://basic.smartedu.cn/tchMaterial',
    pep: 'https://www.pep.com.cn/'
  },
  subjectOrder: ['chinese', 'math', 'english', 'science'],
  subjectIcon: { chinese: '📖', math: '🔢', english: '🔤', science: '🔬' }
};

;
/* === js\bank\chinese.js === */
/*
 * 语文题库（与统编版三年级课文同步）
 * 题型：c=单选  j=判断  i=填空
 * 字段：q 题干，o 选项（第一个可以不是答案，出题时会打乱），a 答案，e 讲解
 * 家长/老师可以按相同格式继续添加题目。
 */
window.BANK = window.BANK || {};
BANK.chinese = {
  /* ===================== 三年级上册 ===================== */
  c3a1: [
    { t: 'c', q: '"鲜艳"的"艳"正确读音是？', o: ['yàn', 'yán', 'yǎn', 'yān'], a: 'yàn', e: '"艳"读第四声 yàn，"鲜艳"形容颜色明亮好看。' },
    { t: 'c', q: '"坪坝"的"坪"正确读音是？', o: ['píng', 'pín', 'bìng', 'pīng'], a: 'píng', e: '"坪"是后鼻音 píng，指平坦的场地，"坪坝"就是平地。' },
    { t: 'c', q: '选字填空：同学们（ ）着鲜艳的红领巾。', o: ['戴', '带', '代', '待'], a: '戴', e: '"戴"用于把东西放在头、脸、颈、胸等处，如戴红领巾、戴帽子；"带"是随身拿着，如带书包。' },
    { t: 'c', q: '《花的学校》的作者是哪国诗人泰戈尔？', o: ['印度', '中国', '丹麦', '英国'], a: '印度', e: '泰戈尔是印度著名诗人，《花的学校》选自他的诗集《新月集》。' },
    { t: 'c', q: '《不懂就要问》讲的是谁小时候的故事？', o: ['孙中山', '司马光', '列宁', '毛泽东'], a: '孙中山', e: '课文讲的是孙中山小时候在私塾读书，敢于向先生提问的故事。' },
    { t: 'j', q: '孙中山说："学问学问，不懂就要问。"', a: true, e: '对。这是课文中孙中山的话，告诉我们学习遇到不懂的地方要敢于提问。' },
    { t: 'c', q: '下面哪个词语描写的是"安静"的样子？', o: ['静悄悄', '闹哄哄', '叽叽喳喳', '热热闹闹'], a: '静悄悄', e: '"静悄悄"形容非常安静，其他几个词都是形容热闹的。' },
    { t: 'i', q: '补全词语：五颜六色、五光十（  ）', a: ['色'], e: '"五光十色"和"五颜六色"一样，形容色彩鲜艳、花样繁多。' }
  ],
  c3a2: [
    { t: 'c', q: '"远上寒山石径斜"出自哪首古诗？', o: ['《山行》', '《夜书所见》', '《赠刘景文》', '《望天门山》'], a: '《山行》', e: '《山行》是唐代杜牧写的："远上寒山石径斜，白云生处有人家。停车坐爱枫林晚，霜叶红于二月花。"' },
    { t: 'c', q: '"停车坐爱枫林晚"中的"坐"是什么意思？', o: ['因为', '坐下', '座位', '乘坐'], a: '因为', e: '这里的"坐"是古义，意思是"因为"。整句意思：停下车来，是因为喜爱这傍晚的枫林。' },
    { t: 'i', q: '补全诗句：停车坐爱枫林晚，____红于二月花。', a: ['霜叶'], e: '原句是"霜叶红于二月花"，意思是被秋霜打过的枫叶比二月的春花还要红。' },
    { t: 'c', q: '《赠刘景文》的作者是？', o: ['苏轼', '杜牧', '叶绍翁', '李白'], a: '苏轼', e: '《赠刘景文》是宋代苏轼送给好友刘景文的诗。' },
    { t: 'i', q: '补全诗句：一年好景君须记，最是____橘绿时。', a: ['橙黄'], e: '"最是橙黄橘绿时"——一年中最好的景色，就是橙子金黄、橘子青绿的初冬时节。' },
    { t: 'c', q: '《夜书所见》中"知有儿童挑促织"的"促织"指的是？', o: ['蟋蟀', '萤火虫', '蝴蝶', '蜻蜓'], a: '蟋蟀', e: '"促织"就是蟋蟀，古人看到孩子们在夜里挑灯捉蟋蟀。' },
    { t: 'c', q: '《秋天的雨》中"秋天的雨，是一把钥匙"用了什么修辞手法？', o: ['比喻', '拟人', '排比', '夸张'], a: '比喻', e: '把"秋天的雨"比作"钥匙"，是比喻。它带着清凉和温柔，打开了秋天的大门。' },
    { t: 'c', q: '《铺满金色巴掌的水泥道》中的"金色巴掌"指的是什么？', o: ['法国梧桐的落叶', '银杏的果子', '小朋友的手', '枫树的花'], a: '法国梧桐的落叶', e: '法国梧桐的叶子像手掌，秋天变黄落在水泥道上，像一个个金色的巴掌。' },
    { t: 'c', q: '秋天的雨有一盒什么样的颜料？', o: ['五彩缤纷', '黑白分明', '单调乏味', '灰蒙蒙'], a: '五彩缤纷', e: '课文写道："秋天的雨，有一盒五彩缤纷的颜料。"' }
  ],
  c3a3: [
    { t: 'c', q: '《卖火柴的小女孩》的作者安徒生是哪国人？', o: ['丹麦', '印度', '法国', '美国'], a: '丹麦', e: '安徒生是丹麦著名的童话作家，被称为"世界童话之王"。' },
    { t: 'c', q: '小女孩第一次擦燃火柴时，看到了什么？', o: ['大火炉', '烤鹅', '圣诞树', '奶奶'], a: '大火炉', e: '小女孩五次擦燃火柴，依次看到：大火炉、烤鹅、圣诞树、奶奶，最后擦燃整把火柴和奶奶飞走了。' },
    { t: 'j', q: '小女孩一共擦燃了五次火柴。', a: true, e: '对。五次幻象反映了她对温暖、食物、快乐和亲情的渴望。' },
    { t: 'c', q: '《在牛肚子里旅行》中，被牛吞进肚子里的是？', o: ['红头', '青头', '小猫', '小狗'], a: '红头', e: '红头和青头是两只蟋蟀。红头被牛卷进嘴里，在青头的帮助下逃了出来。' },
    { t: 'c', q: '《在牛肚子里旅行》告诉我们什么道理？', o: ['朋友之间要互相帮助', '要多吃草', '不能出门', '要早睡早起'], a: '朋友之间要互相帮助', e: '青头不顾危险救出红头，体现了真挚的友情。' },
    { t: 'c', q: '《那一定会很好》中，种子先变成了什么？', o: ['大树', '椅子', '手推车', '木地板'], a: '大树', e: '顺序是：种子 → 大树 → 手推车 → 椅子 → 木地板。' },
    { t: 'c', q: '《一块奶酪》中，蚂蚁队长最后把奶酪渣给了谁？', o: ['最小的蚂蚁', '自己吃了', '扔掉了', '蚂蚁王后'], a: '最小的蚂蚁', e: '蚂蚁队长严于律己，没有偷吃，把奶酪渣让给了年龄最小的"小不点儿"。' }
  ],
  c3a4: [
    { t: 'c', q: '下面哪一项不是"预测"的依据？', o: ['随便乱猜', '题目', '插图', '故事里的线索'], a: '随便乱猜', e: '预测要有依据：可以根据题目、插图、故事内容、生活经验来猜。随便乱猜不是预测。' },
    { t: 'c', q: '《总也倒不了的老屋》中，老屋最先帮助了谁？', o: ['小猫', '老母鸡', '小蜘蛛', '小狗'], a: '小猫', e: '老屋依次帮助了小猫、老母鸡和小蜘蛛，它是一座善良的老屋。' },
    { t: 'j', q: '读故事时预测错了也没关系，可以根据后面的内容修正自己的预测。', a: true, e: '对。预测之后要继续读，验证或修正，这样读书会越来越有意思。' },
    { t: 'c', q: '《胡萝卜先生的长胡子》中，胡萝卜先生的胡子是因为什么变长的？', o: ['沾了果酱', '用了生发水', '一直没剪', '被风吹的'], a: '沾了果酱', e: '胡萝卜先生刮胡子时漏了一根，又沾上了果酱的营养，于是越长越长。' },
    { t: 'c', q: '《小狗学叫》这个故事有几种不同的结局？', o: ['三种', '一种', '两种', '没有结局'], a: '三种', e: '课文给出了三种不同的结局，引导我们大胆预测。' }
  ],
  c3a5: [
    { t: 'c', q: '《搭船的鸟》中搭船的鸟是什么鸟？', o: ['翠鸟', '燕子', '麻雀', '喜鹊'], a: '翠鸟', e: '作者看到的是一只翠鸟，羽毛翠绿，长嘴红色，捕鱼本领很大。' },
    { t: 'c', q: '《金色的草地》中，草地的颜色会变化，是因为什么？', o: ['蒲公英花朵的张开和合拢', '阳光太强', '有人浇水', '草被割了'], a: '蒲公英花朵的张开和合拢', e: '早上和傍晚蒲公英花瓣合拢，草地是绿色的；中午花朵张开，草地就变成金色的。' },
    { t: 'c', q: '留心观察时，下面哪种做法最好？', o: ['调动眼、耳、鼻、手等多种感官', '只用眼睛看一眼', '听别人说就行', '不需要观察'], a: '调动眼、耳、鼻、手等多种感官', e: '观察时要看一看、听一听、闻一闻、摸一摸，连续地、细致地观察。' },
    { t: 'j', q: '《金色的草地》中，蒲公英傍晚时花瓣是张开的。', a: false, e: '错。蒲公英像我们一样，晚上要"睡觉"，傍晚花瓣会合拢。' }
  ],
  c3a6: [
    { t: 'i', q: '补全诗句：两岸青山相对出，____一片日边来。（《望天门山》）', a: ['孤帆'], e: '《望天门山》李白："天门中断楚江开，碧水东流至此回。两岸青山相对出，孤帆一片日边来。"' },
    { t: 'c', q: '"欲把西湖比西子，淡妆浓抹总相宜"出自哪首诗？', o: ['《饮湖上初晴后雨》', '《望洞庭》', '《望天门山》', '《山行》'], a: '《饮湖上初晴后雨》', e: '这是苏轼的名句，把西湖比作美女西施，不论晴天雨天都很美。' },
    { t: 'c', q: '《望洞庭》"白银盘里一青螺"中的"青螺"指的是？', o: ['君山', '一只田螺', '小船', '月亮'], a: '君山', e: '刘禹锡把洞庭湖比作白银盘，把湖中的君山比作青螺。' },
    { t: 'c', q: '西沙群岛位于我国哪里？', o: ['南海', '东海', '黄海', '渤海'], a: '南海', e: '课文第一句：西沙群岛是南海上的一群岛屿，是我国的海防前哨。' },
    { t: 'c', q: '《富饶的西沙群岛》全文围绕哪句话来写？', o: ['风景优美，物产丰富', '海水很深', '鱼很多', '岛很小'], a: '风景优美，物产丰富', e: '"那里风景优美，物产丰富，是个可爱的地方。"这是全文的中心句。' },
    { t: 'c', q: '小兴安岭被比作"美丽的大花园"和什么？', o: ['巨大的宝库', '小小的池塘', '高高的山峰', '热闹的城市'], a: '巨大的宝库', e: '课文结尾："小兴安岭一年四季景色诱人，是一座美丽的大花园，也是一座巨大的宝库。"' }
  ],
  c3a7: [
    { t: 'c', q: '《大自然的声音》中，作者说谁是"音乐家"？', o: ['风和水', '小鸟', '汽车', '老师'], a: '风和水', e: '课文写"风，是大自然的音乐家""水，也是大自然的音乐家"，动物是大自然的歌手。' },
    { t: 'c', q: '《带刺的朋友》中的"朋友"是什么动物？', o: ['刺猬', '仙人掌', '豪猪', '小猫'], a: '刺猬', e: '课文写了一只刺猬偷枣的有趣过程。' },
    { t: 'j', q: '《父亲、树林和鸟》中，父亲很了解树林和鸟。', a: true, e: '对。父亲能闻到鸟的气味，知道鸟什么时候最快活，他爱鸟、懂鸟。' },
    { t: 'c', q: '"叮叮咚咚""哗啦哗啦"这类词属于？', o: ['拟声词', '颜色词', '数量词', '动作词'], a: '拟声词', e: '模拟声音的词叫拟声词，能让文章更生动。' }
  ],
  c3a8: [
    { t: 'c', q: '《司马光》"群儿戏于庭"中的"戏"意思是？', o: ['玩耍', '看戏', '演戏', '游戏机'], a: '玩耍', e: '"群儿戏于庭"意思是：一群小孩在庭院里玩耍。' },
    { t: 'c', q: '司马光是用什么办法救出落水小孩的？', o: ['用石头砸破缸', '跳进缸里', '去叫大人', '用绳子拉'], a: '用石头砸破缸', e: '"光持石击瓮破之，水迸，儿得活。"司马光遇事沉着冷静、机智勇敢。' },
    { t: 'i', q: '补全文言文：众皆弃去，光____击瓮破之。', a: ['持石'], e: '"持石"就是拿起石头。"众皆弃去"指其他小孩都跑开了。' },
    { t: 'c', q: '《灰雀》一文中，列宁为什么不直接问男孩灰雀去哪儿了，而是自言自语地说“多好的灰雀呀，可惜再也飞不回来了”？', o: ['列宁不想理睬小男孩', '列宁尊重并爱护小男孩的自尊心，用真诚的话感化他主动改错', '列宁自己也不知道灰雀长什么样', '列宁生气了想批评公园管理员'], a: '列宁尊重并爱护小男孩的自尊心，用真诚的话感化他主动改错', e: '列宁既爱灰雀更爱护孩子的自尊心，让诚实的男孩自己主动把灰雀放回树林。' },
    { t: 'c', q: '《灰雀》中，小男孩最后怎么做了？', o: ['把灰雀放了回来', '把灰雀卖了', '说自己没看见', '把灰雀养在家里'], a: '把灰雀放了回来', e: '列宁没有批评小男孩，小男孩被感动，把灰雀放回了树林，他是个诚实的孩子。' },
    { t: 'c', q: '《手术台就是阵地》写的是哪位医生的故事？', o: ['白求恩', '华佗', '孙中山', '列宁'], a: '白求恩', e: '白求恩是加拿大医生，在抗日战争中不顾危险坚持在手术台前抢救伤员。' }
  ],

  /* ===================== 三年级下册 ===================== */
  c3b1: [
    { t: 'i', q: '补全诗句：竹外桃花三两枝，春江水暖____先知。', a: ['鸭'], e: '苏轼《惠崇春江晚景》。鸭子在水中游，最先感受到江水变暖。' },
    { t: 'c', q: '"迟日江山丽，春风花草香"出自哪首诗？', o: ['杜甫《绝句》', '曾几《三衢道中》', '苏轼《惠崇春江晚景》', '杜牧《山行》'], a: '杜甫《绝句》', e: '杜甫的《绝句》描写了春天明媚的景色。' },
    { t: 'c', q: '《燕子》中燕子的尾巴像什么？', o: ['剪刀', '扇子', '树叶', '帽子'], a: '剪刀', e: '"一身乌黑的羽毛，一对俊俏轻快的翅膀，加上剪刀似的尾巴，凑成了活泼机灵的小燕子。"' },
    { t: 'c', q: '《荷花》的作者是？', o: ['叶圣陶', '郑振铎', '冰心', '萧红'], a: '叶圣陶', e: '《荷花》是叶圣陶写的，作者看荷花看得入了迷，好像自己也变成了一朵荷花。' }
  ],
  c3b2: [
    { t: 'c', q: '《守株待兔》告诉我们什么道理？', o: ['不能心存侥幸、不劳而获', '要多种树', '兔子跑得快', '要多休息'], a: '不能心存侥幸、不劳而获', e: '农夫放下农具守着树桩等兔子，结果再也没有得到兔子，庄稼也荒了。' },
    { t: 'c', q: '"因释其耒而守株"中"释"的意思是？', o: ['放下', '解释', '释放', '拿起'], a: '放下', e: '"释"是放下，"耒"是古代的农具。意思是：于是放下手中的农具守在树桩旁边。' },
    { t: 'c', q: '《陶罐和铁罐》中，骄傲自大、看不起别人的是？', o: ['铁罐', '陶罐', '国王', '人们'], a: '铁罐', e: '铁罐自以为坚硬，常常奚落陶罐。许多年后，陶罐被挖出依然光洁，铁罐却氧化消失了。' },
    { t: 'c', q: '《鹿角和鹿腿》中，最后帮助鹿逃脱狮口的是？', o: ['鹿腿', '鹿角', '尾巴', '耳朵'], a: '鹿腿', e: '鹿原本嫌弃腿难看、夸赞角漂亮，结果腿救了它的命，角却差点送了命。物各有所长。' }
  ],
  c3b3: [
    { t: 'i', q: '补全诗句：独在异乡为异客，每逢____倍思亲。', a: ['佳节'], e: '王维《九月九日忆山东兄弟》，写的是重阳节思念亲人。' },
    { t: 'c', q: '"爆竹声中一岁除"描写的是哪个节日？', o: ['春节', '清明节', '端午节', '中秋节'], a: '春节', e: '王安石《元日》，元日就是农历正月初一，春节。' },
    { t: 'c', q: '改进造纸术的人是？', o: ['蔡伦', '李春', '张择端', '鲁班'], a: '蔡伦', e: '东汉的蔡伦总结经验，改进了造纸术，让纸成为普遍使用的书写材料。' },
    { t: 'c', q: '赵州桥是谁设计参加建造的？', o: ['李春', '蔡伦', '鲁班', '詹天佑'], a: '李春', e: '赵州桥由隋朝石匠李春设计和参加建造，已有一千四百多年历史。' },
    { t: 'c', q: '《一幅名扬中外的画》指的是？', o: ['《清明上河图》', '《富春山居图》', '《蒙娜丽莎》', '《奔马图》'], a: '《清明上河图》', e: '北宋画家张择端画的《清明上河图》，描绘了北宋都城汴梁热闹的景象。' }
  ],
  c3b4: [
    { t: 'c', q: '《花钟》中，凌晨四点开放的是什么花？', o: ['牵牛花', '午时花', '昙花', '月光花'], a: '牵牛花', e: '凌晨四点牵牛花吹起紫色小喇叭，不同的花开放时间不同。' },
    { t: 'c', q: '《蜜蜂》中做实验的是哪位科学家？', o: ['法布尔', '牛顿', '爱迪生', '达尔文'], a: '法布尔', e: '法国昆虫学家法布尔做实验，证明蜜蜂有辨认方向的能力。' },
    { t: 'j', q: '不同的花开放的时间不同，是因为它们的生活习性不同。', a: true, e: '对。花开的时间与温度、湿度、光照有关。' }
  ],
  c3b5: [
    { t: 'c', q: '《我变成了一棵树》中，"我"变成的树上长满了什么形状的房子？', o: ['鸟窝形状', '方形', '三角形', '圆形'], a: '鸟窝形状', e: '树上长满了各种形状的鸟窝，小动物们都住了进来，想象非常奇妙。' },
    { t: 'j', q: '写想象作文时，想象越大胆奇特越好，但要把故事写清楚。', a: true, e: '对。大胆想象，同时把事情写完整、写清楚。' }
  ],
  c3b6: [
    { t: 'c', q: '《我不能失信》写的是谁小时候的故事？', o: ['宋庆龄', '孙中山', '司马光', '列宁'], a: '宋庆龄', e: '宋庆龄小时候答应教小珍叠花篮，放弃了去伯伯家，做到了诚实守信。' },
    { t: 'c', q: '《肥皂泡》的作者是？', o: ['冰心', '叶圣陶', '萧红', '老舍'], a: '冰心', e: '冰心回忆了童年吹肥皂泡的乐趣。' }
  ],
  c3b7: [
    { t: 'c', q: '"海底真是个景色奇异、物产丰富的世界。"这句话在文中的作用是？', o: ['总结全文', '提出问题', '描写人物', '没有作用'], a: '总结全文', e: '这是《海底世界》的中心句，概括了全文内容。' },
    { t: 'c', q: '《火烧云》的作者是？', o: ['萧红', '冰心', '朱自清', '老舍'], a: '萧红', e: '萧红写的火烧云颜色变化多、形状变化快。' },
    { t: 'j', q: '火烧云的颜色和形状变化都很快。', a: true, e: '对。"一会儿……一会儿……"写出了火烧云变化快。' }
  ],
  c3b8: [
    { t: 'c', q: '《漏》中，老虎和贼最害怕的"漏"其实是？', o: ['房子漏雨', '一种猛兽', '一个人', '一种武器'], a: '房子漏雨', e: '老公公老婆婆说的"漏"是指房子漏雨，老虎和贼误以为是可怕的东西，闹出了笑话。' },
    { t: 'c', q: '《枣核》中，枣核的主要特点是？', o: ['个子很小但很机智', '力气很大', '长得很高', '很懒惰'], a: '个子很小但很机智', e: '枣核只有枣核那么大，却聪明勇敢，智斗县官。' }
  ]
};

/* 每个学期都可用的语文经典基础题（看拼音写词语、古诗默写、字词辨析、标点、修辞、判断），用于补足考卷题量并彻底防重复 */
BANK.chineseCommon = [
  { t: 'c', q: '下面哪个句子用了拟人的修辞手法？', o: ['小草从地下探出头来。', '月亮像一个大圆盘。', '他跑得比风还快。', '天空是蓝色的。'], a: '小草从地下探出头来。', e: '把小草当作人来写（"探出头"是人的动作），这是拟人。' },
  { t: 'c', q: '下面哪个句子用了比喻的修辞手法？', o: ['弯弯的月亮像小船。', '鸟儿在唱歌。', '花儿笑了。', '我喜欢秋天。'], a: '弯弯的月亮像小船。', e: '把月亮比作小船，有本体（月亮）、喻词（像）、喻体（小船），是比喻。' },
  { t: 'c', q: '"高兴"的近义词是？', o: ['快乐', '难过', '生气', '害怕'], a: '快乐', e: '近义词是意思相近的词。"高兴"和"快乐"意思相近。' },
  { t: 'c', q: '"美丽"的反义词是？', o: ['丑陋', '漂亮', '好看', '优美'], a: '丑陋', e: '反义词是意思相反的词。"美丽"的反义词是"丑陋"。' },
  { t: 'c', q: '"你今天去公园了吗___" 横线处应填什么标点？', o: ['？', '。', '！', '，'], a: '？', e: '这是一个问句，句末用问号。' },
  { t: 'c', q: '下面词语书写完全正确的是？', o: ['五彩缤纷', '五采缤纷', '五彩宾纷', '五采宾纷'], a: '五彩缤纷', e: '"五彩缤纷"形容颜色繁多、非常好看。注意"彩"和"缤"的写法。' },
  { t: 'c', q: '"一（ ）大树"括号里填哪个量词最合适？', o: ['棵', '颗', '个', '只'], a: '棵', e: '树、草用"棵"；"颗"用于圆形或粒状的东西，如一颗星星、一颗种子。' },
  { t: 'j', q: '【判断】"的、地、得"中，"开心地笑"的"地"用得对。', a: true, e: '对。"地"用在动词前面修饰动作，如：开心地笑、认真地写。' },
  { t: 'j', q: '【判断】"他跑得像风一样快"中的"得"用得对。', a: true, e: '对。"得"用在动词后面，补充说明动作的程度，如：跑得快、写得好。' },
  { t: 'j', q: '【判断】"我断定他可能生病了。"这句话没有语病。', a: false, e: '错！"断定"（非常肯定）和"可能"（不确定）前后矛盾，属于病句，应删去其中一个。' },
  { t: 'j', q: '【判断】"春天来了，公园里的花儿都开了，真美啊！"句末可以用感叹号。', a: true, e: '对。表达强烈赞美、惊喜等感情的句子，句末用感叹号。' },
  { t: 'i', q: '【看拼音写词语】早晨，同学们背着书包走进美丽的 xiào yuán（    ）。', a: ['校园'], e: 'xiào yuán = 校园。注意“校”是木字旁，“园”里面是“元”。' },
  { t: 'i', q: '【看拼音写词语】秋天的果园里，苹果和梨都 fēng shōu（    ）了。', a: ['丰收'], e: 'fēng shōu = 丰收，指农作物或果实收成很好。' },
  { t: 'i', q: '【成语填空】补充描写秋天的成语：秋高气（  ）。', a: ['爽'], e: '“秋高气爽”形容秋天晴空万里，天气凉爽。' },
  { t: 'i', q: '【成语填空】补充成语：一叶知（  ）。', a: ['秋'], e: '“一叶知秋”指从一片树叶的凋落，知道秋天的到来。' },
  { t: 'i', q: '【成语填空】补充带数字的成语：百发百（  ）。', a: ['中'], e: '“百发百中”形容射箭或打枪非常准确，也比喻做事有充分把握。' },
  { t: 'i', q: '【成语填空】补充带数字的成语：四面八（  ）。', a: ['方'], e: '“四面八方”指各个方面或各个地方。' },
  { t: 'i', q: '【选字填空】在“再、在”中选一个填空：小明正（  ）教室里认真写作业。', a: ['在'], e: '“在”表示位置或正在进行；“再”表示又一次，如“再见”“再试一次”。' },
  { t: 'i', q: '【选字填空】在“以、已”中选一个填空：我（  ）经把今天的作业做完了。', a: ['已'], e: '“已经”的“已”半封口；“以后”“可以”用“以”。' },
  { t: 'c', q: '下面加点字属于多音字，在“假期”中“假”的正确读音是？', o: ['jià', 'jiǎ', 'jiā', 'jì'], a: 'jià', e: '“假”表示放假、假期时读第四声 jià；表示真假时读第三声 jiǎ。' },
  { t: 'c', q: '在“背诵”中，“背”的正确读音是？', o: ['bèi', 'bēi', 'běi', 'bēn'], a: 'bèi', e: '背诵、后背读 bèi；背书包、背负读 bēi。' },
  { t: 'c', q: '下面哪个句子不是比喻句？', o: ['他长得很像他的爸爸。', '天上的云朵像棉花糖。', '平静的湖面像一面大镜子。', '弯弯的月儿像小船。'], a: '他长得很像他的爸爸。', e: '比喻必须是不同类事物之间打比方，他和爸爸都是人，只是长相相似，不是比喻句。' },
  { t: 'c', q: '把"太阳出来了"改成拟人句，下面最合适的是？', o: ['太阳公公笑眯眯地露出了脸。', '太阳出来了。', '太阳是红色的。', '太阳很大。'], a: '太阳公公笑眯眯地露出了脸。', e: '把太阳当人来写——"笑眯眯""露出脸"，句子更生动。' },
  { t: 'c', q: '“读书破万卷”的下一句是？', o: ['下笔如有神', '粒粒皆辛苦', '更上一层楼', '处处闻啼鸟'], a: '下笔如有神', e: '杜甫名句：“读书破万卷，下笔如有神”，说明多读书有助于提高写作水平。' }
];

;
/* === js\bank\math.js === */
/*
 * 数学题库：大部分题目由程序随机生成，每次都不一样，并自动生成分步讲解。
 * 每个单元是一个函数，调用一次返回一道题：
 *   { t:'i'(填空)|'c'(单选)|'j'(判断), q, a, o?, e }
 */
window.BANK = window.BANK || {};
(function () {
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const gcd = (a, b) => b ? gcd(b, a % b) : a;

  /* ---------- 通用讲解工具 ---------- */
  function mulSteps(a, d) {
    const digits = String(a).split('').reverse().map(Number);
    const names = ['个位', '十位', '百位', '千位'];
    let carry = 0; const lines = [];
    digits.forEach((x, i) => {
      const v = x * d + carry;
      const last = i === digits.length - 1;
      lines.push(`${names[i]}：${x} × ${d}${carry ? ' + 进上来的 ' + carry : ''} = ${v}，` + (last ? `直接写 ${v}` : `写 ${v % 10}${Math.floor(v / 10) ? '，向' + names[i + 1] + '进 ' + Math.floor(v / 10) : ''}`));
      carry = Math.floor(v / 10);
    });
    return lines.join('\n');
  }
  function divSteps(a, d) {
    const s = String(a); let r = 0; const lines = []; let started = false;
    const names = { 1: ['个位'], 2: ['十位', '个位'], 3: ['百位', '十位', '个位'], 4: ['千位', '百位', '十位', '个位'] }[s.length];
    for (let i = 0; i < s.length; i++) {
      const cur = r * 10 + Number(s[i]);
      const q = Math.floor(cur / d);
      if (!started && q === 0 && i < s.length - 1) { r = cur; lines.push(`${names[i]}上的 ${s[i]} 比 ${d} 小，不够商 1，要和下一位合起来除`); continue; }
      started = true;
      lines.push(`用 ${cur} 除以 ${d}，商 ${q} 写在${names[i]}上，${q} × ${d} = ${q * d}，余 ${cur - q * d}`);
      r = cur - q * d;
    }
    return lines.join('\n');
  }
  const judge = (q, ok, e) => ({ t: 'j', q, a: ok, e });

  /* ---------- 三上 ---------- */
  const m3a1 = () => pick([
    { t: 'c', q: '从不同方向观察同一个物体，看到的形状（  ）。', o: ['可能不同', '一定相同', '一定不同', '都是正方形'], a: '可能不同', e: '比如一个长方体纸盒，从前面看和从侧面看形状大小可能不一样，所以是"可能不同"。' },
    { t: 'c', q: '一个正方体，从前面、上面、左面看，看到的都是（  ）。', o: ['正方形', '长方形', '三角形', '圆形'], a: '正方形', e: '正方体的 6 个面都是完全相同的正方形，所以从哪个方向看都是正方形。' },
    { t: 'c', q: '一个圆柱（像易拉罐）竖着放，从上面看到的形状是（  ）。', o: ['圆形', '长方形', '正方形', '三角形'], a: '圆形', e: '从上往下看易拉罐，看到的是它的顶面——圆形。从前面看则是长方形。' },
    { t: 'c', q: '一个长方体纸盒，从前面看是长方形，从侧面看（  ）。', o: ['可能是长方形也可能是正方形', '一定是圆形', '一定是三角形', '什么也看不到'], a: '可能是长方形也可能是正方形', e: '长方体的侧面可能是长方形，有些长方体（两个面是正方形）侧面是正方形。' },
    judge('小明在桌子前面，小红在桌子左边，他们看到的同一个茶壶的样子可能不同。', true, '对。站的方向不同，看到的物体的面就不同。')
  ]);

  function m3a2() {
    const type = R(1, 8);
    let q, a, e;
    if (type === 1) { const x = R(20, 90), y = R(10, 50), z = R(5, Math.min(40, x + y)); q = `${x} + ${y} − ${z} = ?`; a = x + y - z; e = `只有加减法，从左往右算：\n${x} + ${y} = ${x + y}\n${x + y} − ${z} = ${a}`; }
    else if (type === 2) { const z = R(2, 9), m = R(2, 9), y = R(2, 9), x = z * m; q = `${x} ÷ ${z} × ${y} = ?`; a = m * y; e = `只有乘除法，从左往右算：\n${x} ÷ ${z} = ${m}\n${m} × ${y} = ${a}`; }
    else if (type === 3) { const x = R(10, 60), y = R(2, 9), z = R(2, 9); q = `${x} + ${y} × ${z} = ?`; a = x + y * z; e = `先算乘法，再算加法：\n${y} × ${z} = ${y * z}\n${x} + ${y * z} = ${a}`; }
    else if (type === 4) { const y = R(2, 9), z = R(2, 9), x = R(y * z, 90); q = `${x} − ${y} × ${z} = ?`; a = x - y * z; e = `先算乘法，再算减法：\n${y} × ${z} = ${y * z}\n${x} − ${y * z} = ${a}`; }
    else if (type === 5) { const y = R(2, 9), m = R(2, 9), x = y * m, z = R(5, 50); q = `${x} ÷ ${y} + ${z} = ?`; a = m + z; e = `先算除法，再算加法：\n${x} ÷ ${y} = ${m}\n${m} + ${z} = ${a}`; }
    else if (type === 6) { const x = R(2, 30), y = R(2, 20), z = R(2, 5); q = `(${x} + ${y}) × ${z} = ?`; a = (x + y) * z; e = `有小括号，先算小括号里面的：\n${x} + ${y} = ${x + y}\n${x + y} × ${z} = ${a}`; }
    else if (type === 7) { const z = R(2, 9), m = R(2, 9), s = z * m, y = R(1, 30), x = s + y; q = `(${x} − ${y}) ÷ ${z} = ?`; a = m; e = `有小括号，先算小括号里面的：\n${x} − ${y} = ${s}\n${s} ÷ ${z} = ${a}`; }
    else {
      const per = R(3, 9), boxes = R(3, 8), eaten = R(1, per * boxes - 1);
      q = `妈妈买了 ${boxes} 盒饼干，每盒 ${per} 块，吃了 ${eaten} 块，还剩多少块？`; a = boxes * per - eaten;
      e = `先求一共有多少块：${boxes} × ${per} = ${boxes * per}（块）\n再求还剩多少块：${boxes * per} − ${eaten} = ${a}（块）\n列综合算式：${boxes} × ${per} − ${eaten} = ${a}`;
    }
    return { t: 'i', q, a: String(a), e };
  }

  function m3a3() {
    const type = R(1, 7);
    if (type === 1) { const n = R(2, 9); return { t: 'i', q: `${n} 厘米 = (  ) 毫米`, a: String(n * 10), e: `1 厘米 = 10 毫米，${n} 厘米就是 ${n} 个 10 毫米，${n} × 10 = ${n * 10}（毫米）。` }; }
    if (type === 2) { const n = R(2, 9); return { t: 'i', q: `${n} 分米 = (  ) 厘米`, a: String(n * 10), e: `1 分米 = 10 厘米，${n} × 10 = ${n * 10}（厘米）。` }; }
    if (type === 3) { const n = R(2, 9); return { t: 'i', q: `${n} 千米 = (  ) 米`, a: String(n * 1000), e: `1 千米 = 1000 米，${n} × 1000 = ${n * 1000}（米）。` }; }
    if (type === 4) { const n = R(2, 9); return { t: 'i', q: `${n * 1000} 米 = (  ) 千米`, a: String(n), e: `1000 米 = 1 千米，${n * 1000} 米里有 ${n} 个 1000 米，就是 ${n} 千米。` }; }
    if (type === 5) { const c = R(1, 9), m = R(1, 9); return { t: 'i', q: `${c} 厘米 ${m} 毫米 = (  ) 毫米`, a: String(c * 10 + m), e: `${c} 厘米 = ${c * 10} 毫米，再加上 ${m} 毫米：${c * 10} + ${m} = ${c * 10 + m}（毫米）。` }; }
    if (type === 6) { const n = R(2, 9); return { t: 'i', q: `${n} 米 = (  ) 分米`, a: String(n * 10), e: `1 米 = 10 分米，${n} × 10 = ${n * 10}（分米）。` }; }
    const items = [
      ['一支铅笔长约 18 (  )', '厘米'], ['一枚 1 元硬币厚约 2 (  )', '毫米'], ['课桌高约 7 (  )', '分米'],
      ['北京到天津的距离约 120 (  )', '千米'], ['一根跳绳长约 2 (  )', '米'], ['数学书厚约 7 (  )', '毫米'], ['小明身高约 13 (  )', '分米']
    ];
    const it = pick(items);
    return { t: 'c', q: '填上合适的单位：' + it[0], o: ['毫米', '厘米', '分米', '米', '千米'].filter(x => x !== it[1]).sort(() => Math.random() - .5).slice(0, 3).concat(it[1]), a: it[1], e: `结合生活经验估一估：${it[0].replace('(  )', it[1])}。\n记住：1 厘米大约是指甲盖宽，1 毫米大约是 1 元硬币的厚度，1 分米大约是手掌宽，1 千米大约是走路 15 分钟的路程。` };
  }

  function m3a4() {
    const type = R(1, 4);
    if (type === 1) { const n = R(2, 9); return { t: 'i', q: `${n} 千克 = (  ) 克`, a: String(n * 1000), e: `1 千克 = 1000 克，${n} × 1000 = ${n * 1000}（克）。` }; }
    if (type === 2) { const n = R(2, 9); return { t: 'i', q: `${n} 吨 = (  ) 千克`, a: String(n * 1000), e: `1 吨 = 1000 千克，${n} × 1000 = ${n * 1000}（千克）。` }; }
    if (type === 3) {
      const it = pick([['一个鸡蛋约重 50 (  )', '克'], ['一头大象约重 5 (  )', '吨'], ['一袋大米重 10 (  )', '千克'], ['小明体重约 30 (  )', '千克'], ['一个苹果约重 200 (  )', '克']]);
      return { t: 'c', q: '填上合适的单位：' + it[0], o: ['克', '千克', '吨'], a: it[1], e: `较轻的物品用"克"，一般物品和人的体重用"千克"，很重的东西（大象、卡车）用"吨"。所以：${it[0].replace('(  )', it[1])}。` };
    }
    const s = R(10, 30), w = pick([100, 200, 250]);
    return { t: 'i', q: `曹冲称象：船上装了 ${s} 块石头，每块重 ${w} 千克，船下沉到和装大象时一样的位置。大象重多少千克？`, a: String(s * w), e: `石头让船下沉的位置和大象一样，说明大象的重量 = 石头的总重量（等量代换）。\n${s} × ${w} = ${s * w}（千克）。` };
  }

  function m3a5() {
    const type = R(1, 6);
    if (type === 1) { const a = R(2, 9) * pick([10, 100]), d = R(2, 9); return { t: 'i', q: `口算：${a} × ${d} = ?`, a: String(a * d), e: `先算 ${a / (a >= 100 ? 100 : 10)} × ${d} = ${a / (a >= 100 ? 100 : 10) * d}，再在后面添上 ${a >= 100 ? '2' : '1'} 个 0，得 ${a * d}。` }; }
    if (type === 2 || type === 3) { const a = type === 2 ? R(12, 99) : R(102, 999), d = R(2, 9); return { t: 'i', q: `笔算：${a} × ${d} = ?`, a: String(a * d), e: `相同数位对齐，从个位乘起：\n${mulSteps(a, d)}\n所以 ${a} × ${d} = ${a * d}。` }; }
    if (type === 4) { const a = R(1, 9) * 100 + R(0, 9), d = R(2, 9); const a0 = Math.floor(a / 100) * 100 + (a % 10); return { t: 'i', q: `笔算（中间有 0）：${a0} × ${d} = ?`, a: String(a0 * d), e: `注意：0 乘任何数都得 0，但要加上进上来的数。\n${mulSteps(a0, d)}\n所以 ${a0} × ${d} = ${a0 * d}。` }; }
    if (type === 5) {
      const a = R(3, 9) * 100 + R(-20, 20), d = R(2, 9), near = Math.round(a / 100) * 100;
      return { t: 'c', q: `估算：${a} × ${d} 大约是多少？`, o: [String(near * d), String(near * d + 100 * d), String(Math.max(100, near * d - 100 * d)), String(near * d / 10)], a: String(near * d), e: `把 ${a} 看作接近的整百数 ${near}，${near} × ${d} = ${near * d}，所以 ${a} × ${d} ≈ ${near * d}。` };
    }
    const p = R(12, 45), n = R(3, 9);
    return { t: 'i', q: `一本故事书 ${p} 元，老师买了 ${n} 本，一共要付多少元？`, a: String(p * n), e: `求 ${n} 个 ${p} 是多少，用乘法：${p} × ${n} = ${p * n}（元）。\n${mulSteps(p, n)}` };
  }

  function m3a6() {
    if (Math.random() < 0.35) {
      const n = R(3, 6);
      return { t: 'i', q: `一条线段上一共有 ${n} 个点（包括两个端点），一共有几条线段？`, a: String(n * (n - 1) / 2), e: `有序地数：从第 1 个点出发能连 ${n - 1} 条，第 2 个点再连 ${n - 2} 条……\n${Array.from({ length: n - 1 }, (_, i) => n - 1 - i).join(' + ')} = ${n * (n - 1) / 2}（条）。` };
    }
    return pick([
      { t: 'c', q: '有两个端点、可以量出长度的是（  ）。', o: ['线段', '射线', '直线', '角'], a: '线段', e: '线段有 2 个端点，长度有限，可以测量；射线只有 1 个端点，直线没有端点，都无限长。' },
      { t: 'c', q: '只有一个端点，向一端无限延伸的是（  ）。', o: ['射线', '线段', '直线', '曲线'], a: '射线', e: '射线有 1 个端点，像手电筒射出的光。' },
      { t: 'c', q: '比直角小的角叫（  ）。', o: ['锐角', '钝角', '平角', '周角'], a: '锐角', e: '比直角小的是锐角；比直角大、比平角小的是钝角。' },
      { t: 'c', q: '比直角大的角（小于平角）叫（  ）。', o: ['钝角', '锐角', '直角', '小角'], a: '钝角', e: '钝角比直角大。可以用三角尺上的直角去比一比。' },
      { t: 'c', q: '一个角有（  ）个顶点和（  ）条边。', o: ['1，2', '2，1', '2，2', '1，3'], a: '1，2', e: '角由 1 个顶点和 2 条边组成。' },
      { t: 'c', q: '一块三角尺上有（  ）个直角。', o: ['1', '2', '3', '0'], a: '1', e: '每块三角尺都有 1 个直角和 2 个锐角。' },
      { t: 'c', q: '经过一点可以画（  ）条直线。', o: ['无数', '1', '2', '3'], a: '无数', e: '经过一点可以画无数条直线；经过两点只能画一条直线。' },
      judge('角的大小与边的长短有关，边越长，角越大。', false, '错。角的大小只和两条边张开的大小有关，与边的长短无关。'),
      judge('直线比射线长。', false, '错。直线和射线都是无限长的，不能比较长短。'),
      judge('黑板面上的角是直角。', true, '对。长方形的 4 个角都是直角。')
    ]);
  }

  function m3a7() {
    const type = R(1, 6);
    if (type === 1) {
      const b = R(3, 12), x = R(1, b - 1); let y = R(1, b - 1); while (y === x) y = R(1, b - 1);
      return { t: 'c', q: `比较大小：${x}/${b} ○ ${y}/${b}`, o: ['>', '<', '='], a: x > y ? '>' : '<', e: `分母相同（都是 ${b}），表示把一个物体平均分成 ${b} 份。分子大的取的份数多，分数就大。\n${x} ${x > y ? '>' : '<'} ${y}，所以 ${x}/${b} ${x > y ? '>' : '<'} ${y}/${b}。` };
    }
    if (type === 2) {
      const x = R(2, 10); let y = R(2, 10); while (y === x) y = R(2, 10);
      return { t: 'c', q: `比较大小：1/${x} ○ 1/${y}`, o: ['>', '<', '='], a: x < y ? '>' : '<', e: `分子都是 1，分母越大，表示平均分的份数越多，每一份就越小。\n${x} ${x < y ? '<' : '>'} ${y}，所以 1/${x} ${x < y ? '>' : '<'} 1/${y}。（比如一个蛋糕分给 2 人和分给 8 人，2 人分得的每份更大。）` };
    }
    if (type === 3) {
      const b = R(4, 12), x = R(1, b - 2), y = R(1, b - x);
      const s = x + y; const ans = s === b ? ['1', `${b}/${b}`] : [`${s}/${b}`];
      return { t: 'i', q: `计算：${x}/${b} + ${y}/${b} = ?（用 a/b 的形式填写）`, a: ans, e: `同分母分数相加：分母不变，分子相加。\n${x} + ${y} = ${s}，所以结果是 ${s}/${b}${s === b ? '，也就是 1' : ''}。` };
    }
    if (type === 4) {
      const b = R(4, 12), x = R(2, b - 1), y = R(1, x - 1);
      return { t: 'i', q: `计算：${x}/${b} − ${y}/${b} = ?（用 a/b 的形式填写）`, a: [`${x - y}/${b}`], e: `同分母分数相减：分母不变，分子相减。\n${x} − ${y} = ${x - y}，所以结果是 ${x - y}/${b}。` };
    }
    if (type === 5) {
      const b = pick([4, 5, 6, 8, 10]), x = R(1, b - 1);
      return { t: 'i', q: `把一个蛋糕平均分成 ${b} 份，小明吃了 ${x} 份，他吃了这个蛋糕的几分之几？（用 a/b 的形式填写）`, a: [`${x}/${b}`], e: `平均分成 ${b} 份，分母就是 ${b}；吃了 ${x} 份，分子就是 ${x}。所以是 ${x}/${b}。` };
    }
    const b = pick([3, 4, 5, 6, 8]), x = R(1, b - 1);
    return { t: 'i', q: `一块地，种玉米用了它的 ${x}/${b}，剩下的种花生。种花生的占这块地的几分之几？`, a: [`${b - x}/${b}`], e: `把整块地看作"1"，也就是 ${b}/${b}。\n${b}/${b} − ${x}/${b} = ${b - x}/${b}。` };
  }
  const m3a8 = () => pick([m3a2, m3a3, m3a5, m3a6, m3a7])();

  /* ---------- 三下 ---------- */
  function m3b1() {
    const dirs = ['北', '东', '南', '西'];
    if (Math.random() < 0.6) {
      const f = R(0, 3), rel = pick([['右边', 1], ['后面', 2], ['左边', 3]]);
      const ans = dirs[(f + rel[1]) % 4];
      return { t: 'c', q: `小明面向${dirs[f]}站立，他的${rel[0]}是（  ）方。`, o: dirs.slice(), a: ans, e: `按顺时针方向，东南西北的顺序是：北 → 东 → 南 → 西。\n面向${dirs[f]}时，右边是${dirs[(f + 1) % 4]}，后面是${dirs[(f + 2) % 4]}，左边是${dirs[(f + 3) % 4]}。` };
    }
    return pick([
      { t: 'c', q: '早晨，太阳从（  ）方升起。', o: ['东', '西', '南', '北'], a: '东', e: '太阳东升西落。早晨面对太阳，前面是东，后面是西，左面是北，右面是南。' },
      { t: 'c', q: '地图通常是按（  ）绘制的。', o: ['上北下南，左西右东', '上南下北，左东右西', '上东下西', '随便画'], a: '上北下南，左西右东', e: '地图上的方向：上北下南，左西右东。' },
      { t: 'c', q: '与东北方向相对的是（  ）方向。', o: ['西南', '西北', '东南', '正南'], a: '西南', e: '东北与西南相对，西北与东南相对。' },
      { t: 'c', q: '傍晚，面对太阳，你的后面是（  ）。', o: ['东', '西', '南', '北'], a: '东', e: '傍晚太阳在西边，面对太阳即面向西，后面就是东。' }
    ]);
  }

  function m3b2() {
    const type = R(1, 5);
    if (type === 1) { const d = R(2, 9), q = R(1, 9) * pick([10, 100]); return { t: 'i', q: `口算：${q * d} ÷ ${d} = ?`, a: String(q), e: `想：${d} 乘几等于 ${q * d}？或者先算 ${q * d / (q >= 100 ? 100 : 10)} ÷ ${d} = ${q / (q >= 100 ? 100 : 10)}，再添上 0，得 ${q}。` }; }
    if (type === 2 || type === 3) { const d = R(2, 9), q = type === 2 ? R(11, 49) : R(102, 199), a = q * d; return { t: 'i', q: `笔算：${a} ÷ ${d} = ?`, a: String(q), e: `从被除数的高位除起：\n${divSteps(a, d)}\n商是 ${q}。验算：${q} × ${d} = ${a}。` }; }
    if (type === 4) { const d = R(3, 9), q = R(11, 99), r = R(1, d - 1), a = q * d + r; return { t: 'i', q: `${a} ÷ ${d} = ?……?  请只填【余数】`, a: String(r), e: `${divSteps(a, d)}\n${a} ÷ ${d} = ${q}……${r}。余数 ${r} 比除数 ${d} 小，正确。\n验算：${q} × ${d} + ${r} = ${a}。` }; }
    const n = R(3, 8), per = R(12, 30), tot = n * per;
    return { t: 'i', q: `${tot} 本书平均放在 ${n} 层书架上，每层放多少本？`, a: String(per), e: `把 ${tot} 平均分成 ${n} 份，用除法：${tot} ÷ ${n} = ${per}（本）。\n${divSteps(tot, n)}` };
  }

  function m3b3() {
    const b1 = R(10, 30), g1 = R(10, 30), b2 = R(10, 30), g2 = R(10, 30);
    const table = `      男生  女生\n三(1)班  ${b1}   ${g1}\n三(2)班  ${b2}   ${g2}`;
    const k = R(1, 3);
    if (k === 1) return { t: 'i', q: `看复式统计表回答：\n${table}\n三(1)班一共有多少人？`, a: String(b1 + g1), e: `三(1)班人数 = 男生 + 女生 = ${b1} + ${g1} = ${b1 + g1}（人）。` };
    if (k === 2) return { t: 'i', q: `看复式统计表回答：\n${table}\n两个班的男生一共有多少人？`, a: String(b1 + b2), e: `把男生一列的数加起来：${b1} + ${b2} = ${b1 + b2}（人）。` };
    return { t: 'i', q: `看复式统计表回答：\n${table}\n两个班一共有多少人？`, a: String(b1 + g1 + b2 + g2), e: `${b1} + ${g1} + ${b2} + ${g2} = ${b1 + g1 + b2 + g2}（人）。复式统计表把两组数据放在一起，方便比较和计算。` };
  }

  function m3b4() {
    const type = R(1, 3);
    if (type === 1) { const a = R(1, 9) * 10, b = R(1, 9) * 10; return { t: 'i', q: `口算：${a} × ${b} = ?`, a: String(a * b), e: `先算 ${a / 10} × ${b / 10} = ${a * b / 100}，两个因数末尾一共有 2 个 0，在积的末尾添上 2 个 0，得 ${a * b}。` }; }
    const a = R(12, 99), b = R(12, 99), o = b % 10, t = Math.floor(b / 10);
    const body = `用个位上的 ${o} 去乘 ${a}：${a} × ${o} = ${a * o}\n用十位上的 ${t}（表示 ${t * 10}）去乘 ${a}：${a} × ${t * 10} = ${a * t * 10}（末位和十位对齐）\n把两次乘得的数加起来：${a * o} + ${a * t * 10} = ${a * b}`;
    if (type === 2) return { t: 'i', q: `笔算：${a} × ${b} = ?`, a: String(a * b), e: body };
    return { t: 'i', q: `学校买了 ${b} 箱牛奶，每箱 ${a} 盒，一共有多少盒？`, a: String(a * b), e: `求 ${b} 个 ${a} 是多少：${a} × ${b}\n${body}\n答：一共有 ${a * b} 盒。` };
  }

  function m3b5() {
    const type = R(1, 6);
    if (type === 1) { const l = R(5, 20), w = R(2, l - 1); return { t: 'i', q: `一个长方形长 ${l} 厘米，宽 ${w} 厘米，面积是多少平方厘米？`, a: String(l * w), e: `长方形面积 = 长 × 宽 = ${l} × ${w} = ${l * w}（平方厘米）。` }; }
    if (type === 2) { const s = R(3, 15); return { t: 'i', q: `一个正方形边长 ${s} 分米，面积是多少平方分米？`, a: String(s * s), e: `正方形面积 = 边长 × 边长 = ${s} × ${s} = ${s * s}（平方分米）。` }; }
    if (type === 3) { const l = R(5, 20), w = R(2, l - 1); return { t: 'i', q: `一个长方形长 ${l} 米，宽 ${w} 米，周长是多少米？`, a: String((l + w) * 2), e: `注意：这题求的是【周长】不是面积！\n长方形周长 = (长 + 宽) × 2 = (${l} + ${w}) × 2 = ${(l + w) * 2}（米）。` }; }
    if (type === 4) { const n = R(2, 9); return { t: 'i', q: `${n} 平方分米 = (  ) 平方厘米`, a: String(n * 100), e: `1 平方分米 = 100 平方厘米（边长 1 分米 = 10 厘米，10 × 10 = 100），${n} × 100 = ${n * 100}。` }; }
    if (type === 5) { const n = R(2, 9); return { t: 'i', q: `${n} 平方米 = (  ) 平方分米`, a: String(n * 100), e: `1 平方米 = 100 平方分米，${n} × 100 = ${n * 100}。` }; }
    const it = pick([['一张邮票的面积约 6 (  )', '平方厘米'], ['教室地面的面积约 60 (  )', '平方米'], ['数学课本封面的面积约 4 (  )', '平方分米'], ['一个指甲盖的面积约 1 (  )', '平方厘米']]);
    return { t: 'c', q: '填上合适的面积单位：' + it[0], o: ['平方厘米', '平方分米', '平方米'], a: it[1], e: `1 平方厘米约是指甲盖大小，1 平方分米约是手掌大小，1 平方米约是一张方桌桌面大小。所以：${it[0].replace('(  )', it[1])}。` };
  }

  function m3b6() {
    const type = R(1, 5);
    if (type === 1) { const m = R(1, 12); const days = [31, 0, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; if (m === 2) return { t: 'c', q: '平年的 2 月有多少天？', o: ['28', '29', '30', '31'], a: '28', e: '平年 2 月有 28 天，闰年 2 月有 29 天。' }; return { t: 'i', q: `${m} 月有多少天？`, a: String(days), e: `大月：1、3、5、7、8、10、12 月，每月 31 天；小月：4、6、9、11 月，每月 30 天。\n${m} 月是${days === 31 ? '大' : '小'}月，有 ${days} 天。（也可以用拳头记忆法：凸起的是大月）` }; }
    if (type === 2) { const y = R(2001, 2099); const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; return { t: 'c', q: `${y} 年是平年还是闰年？`, o: ['平年', '闰年'], a: leap ? '闰年' : '平年', e: `公历年份是 4 的倍数的一般是闰年（整百年要是 400 的倍数）。\n${y} ÷ 4 = ${Math.floor(y / 4)}${y % 4 ? '……' + y % 4 + '，不能整除，是平年' : '，能整除，是闰年'}。` }; }
    if (type === 3) { const h = R(1, 11); return { t: 'i', q: `下午 ${h} 时，用 24 时计时法表示是（  ）时。`, a: String(h + 12), e: `下午（或晚上）的时间，用 24 时计时法表示要加 12：${h} + 12 = ${h + 12}（时）。` }; }
    if (type === 4) { const s = R(7, 11), d = R(2, 6); return { t: 'i', q: `商店早上 ${s}:00 开门，营业了 ${d} 小时后午休。几时午休？（用 24 时计时法填数字）`, a: String(s + d), e: `${s} 时 + ${d} 小时 = ${s + d} 时。` }; }
    const s = R(8, 12), e2 = R(14, 20);
    return { t: 'i', q: `一场活动从 ${s}:00 开始，到 ${e2}:00 结束，一共经过了多少小时？`, a: String(e2 - s), e: `经过时间 = 结束时刻 − 开始时刻 = ${e2} − ${s} = ${e2 - s}（小时）。` };
  }

  function m3b7() {
    const type = R(1, 5);
    if (type === 1) { const j = R(1, 9); return { t: 'i', q: `${j} 角 = (  ) 元（用小数表示）`, a: [`0.${j}`, `.${j}`], e: `1 元 = 10 角，${j} 角就是 ${j}/10 元，写成小数是 0.${j} 元。` }; }
    if (type === 2) { const y = R(1, 9), j = R(1, 9); return { t: 'i', q: `${y} 元 ${j} 角 = (  ) 元`, a: [`${y}.${j}`], e: `${y} 元写在整数部分，${j} 角是 0.${j} 元，合起来是 ${y}.${j} 元。` }; }
    if (type === 3) { let a = R(10, 99) / 10, b = R(10, 99) / 10; while (a === b) b = R(10, 99) / 10; return { t: 'c', q: `比较大小：${a.toFixed(1)} ○ ${b.toFixed(1)}`, o: ['>', '<', '='], a: a > b ? '>' : '<', e: `先比整数部分，整数部分相同再比小数部分（十分位）。\n${a.toFixed(1)} ${a > b ? '>' : '<'} ${b.toFixed(1)}。` }; }
    if (type === 4) { const a = R(11, 59), b = R(11, 39); return { t: 'i', q: `计算：${(a / 10).toFixed(1)} + ${(b / 10).toFixed(1)} = ?`, a: [((a + b) / 10).toFixed(1), String((a + b) / 10)], e: `小数加法：小数点对齐，从最低位加起。\n${(a / 10).toFixed(1)} + ${(b / 10).toFixed(1)} = ${((a + b) / 10).toFixed(1)}` }; }
    const a = R(30, 99), b = R(11, a - 1);
    return { t: 'i', q: `计算：${(a / 10).toFixed(1)} − ${(b / 10).toFixed(1)} = ?`, a: [((a - b) / 10).toFixed(1), String((a - b) / 10)], e: `小数减法：小数点对齐，从最低位减起。\n${(a / 10).toFixed(1)} − ${(b / 10).toFixed(1)} = ${((a - b) / 10).toFixed(1)}` };
  }

  function m3b8() {
    const type = R(1, 3);
    if (type === 1) { const s = R(2, 5), p = R(2, 4); return { t: 'i', q: `小红有 ${s} 件上衣和 ${p} 条裤子，一件上衣配一条裤子，一共有多少种不同的穿法？`, a: String(s * p), e: `每件上衣都可以配 ${p} 条裤子，${s} 件上衣就有 ${s} 个 ${p}：${s} × ${p} = ${s * p}（种）。\n有序思考，做到不重复、不遗漏。` }; }
    if (type === 2) { const n = R(3, 6); return { t: 'i', q: `${n} 个小朋友，每两人握一次手，一共要握几次手？`, a: String(n * (n - 1) / 2), e: `第 1 人和其他 ${n - 1} 人握手，第 2 人再和剩下的 ${n - 2} 人握……\n${Array.from({ length: n - 1 }, (_, i) => n - 1 - i).join(' + ')} = ${n * (n - 1) / 2}（次）。` }; }
    const ds = []; while (ds.length < 3) { const d = R(1, 9); if (!ds.includes(d)) ds.push(d); }
    return { t: 'i', q: `用 ${ds.join('、')} 三个数字，能组成多少个不同的两位数（十位和个位数字不同）？`, a: '6', e: `十位上有 3 种选法，个位上用剩下的 2 个数字，有 2 种选法：3 × 2 = 6（个）。\n例如：${ds[0]}${ds[1]}、${ds[0]}${ds[2]}、${ds[1]}${ds[0]}、${ds[1]}${ds[2]}、${ds[2]}${ds[0]}、${ds[2]}${ds[1]}。` };
  }

  BANK.math = { m3a1, m3a2, m3a3, m3a4, m3a5, m3a6, m3a7, m3a8, m3b1, m3b2, m3b3, m3b4, m3b5, m3b6, m3b7, m3b8 };
  BANK.mathOral = function () {   // 口算挑战题
    const k = R(1, 4);
    if (k === 1) { const a = R(10, 99), b = R(10, 99); return { q: `${a} + ${b}`, a: a + b }; }
    if (k === 2) { const a = R(20, 99), b = R(10, a); return { q: `${a} − ${b}`, a: a - b }; }
    if (k === 3) { const a = R(2, 9), b = R(2, 9); return { q: `${a} × ${b}`, a: a * b }; }
    const b = R(2, 9), c = R(2, 9); return { q: `${b * c} ÷ ${b}`, a: c };
  };
})();

;
/* === js\bank\english.js === */
/*
 * 英语题库（人教版 PEP 三年级起点 2024 新版，按单元主题整理）
 * words：单词（用于看词选义、听音选词、拼写）
 * sentences：句子（用于"英语复读"跟读打分 + 句子题）
 * dialogs：情景对话选择题
 * 请家长对照课本 "Words in each unit" 增删单词。
 */
window.BANK = window.BANK || {};
BANK.english = {
  e3a1: {
    words: [['hello', '你好'], ['hi', '嗨'], ['friend', '朋友'], ['goodbye', '再见'], ['name', '名字'], ['morning', '早上'], ['school', '学校'], ['help', '帮助'], ['share', '分享'], ['play', '玩']],
    sentences: [['Hello! I\'m Sarah.', '你好！我是萨拉。'], ['Hi! My name is Chen Jie.', '嗨！我的名字是陈杰。'], ['Nice to meet you.', '很高兴见到你。'], ['Let\'s be friends!', '让我们做朋友吧！'], ['Good morning!', '早上好！'], ['Goodbye! See you.', '再见！回头见。'], ['Can I help you?', '我能帮你吗？']],
    dialogs: [['别人对你说 "Nice to meet you." 你应该回答：', 'Nice to meet you, too.', ['Thank you.', 'Goodbye.', 'I\'m fine.']], ['早上见到老师，你应该说：', 'Good morning!', ['Good night!', 'Goodbye!', 'Thank you!']], ['想介绍自己叫 Mike，你说：', 'I\'m Mike.', ['You\'re Mike.', 'He\'s Mike.', 'Mike is you.']]]
  },
  e3a2: {
    words: [['father', '爸爸'], ['mother', '妈妈'], ['brother', '哥哥；弟弟'], ['sister', '姐姐；妹妹'], ['grandpa', '爷爷；外公'], ['grandma', '奶奶；外婆'], ['family', '家庭'], ['baby', '婴儿'], ['dad', '爸爸（口语）'], ['mum', '妈妈（口语）']],
    sentences: [['This is my father.', '这是我的爸爸。'], ['Who\'s that woman?', '那个女人是谁？'], ['She\'s my mother.', '她是我的妈妈。'], ['I love my family.', '我爱我的家庭。'], ['This is my grandpa.', '这是我的爷爷。'], ['He\'s my brother.', '他是我的哥哥。']],
    dialogs: [['想问"那个男人是谁？"，应该说：', 'Who\'s that man?', ['What\'s that man?', 'How\'s that man?', 'Where\'s that man?']], ['介绍妈妈时说：', 'This is my mother.', ['This is my father.', 'He is my mother.', 'I\'m my mother.']]]
  },
  e3a3: {
    words: [['cat', '猫'], ['dog', '狗'], ['bird', '鸟'], ['fish', '鱼'], ['panda', '熊猫'], ['rabbit', '兔子'], ['duck', '鸭子'], ['elephant', '大象'], ['tiger', '老虎'], ['monkey', '猴子'], ['big', '大的'], ['small', '小的'], ['cute', '可爱的']],
    sentences: [['What\'s this?', '这是什么？'], ['It\'s a panda.', '它是一只熊猫。'], ['The elephant is big.', '大象很大。'], ['The rabbit is cute.', '兔子很可爱。'], ['I like dogs.', '我喜欢狗。'], ['Look at the monkey!', '看那只猴子！']],
    dialogs: [['想问"这是什么？"，应该说：', 'What\'s this?', ['Who\'s this?', 'How are you?', 'Where is it?']], ['回答"它是一只猫"：', 'It\'s a cat.', ['It\'s cat.', 'He\'s a cat.', 'I\'m a cat.']]]
  },
  e3a4: {
    words: [['tree', '树'], ['flower', '花'], ['grass', '草'], ['leaf', '叶子'], ['seed', '种子'], ['apple', '苹果'], ['banana', '香蕉'], ['orange', '橙子'], ['pear', '梨'], ['plant', '植物']],
    sentences: [['I see a tree.', '我看见一棵树。'], ['I like flowers.', '我喜欢花。'], ['The grass is green.', '草是绿色的。'], ['Do you like apples?', '你喜欢苹果吗？'], ['Yes, I do.', '是的，我喜欢。'], ['Plants need water.', '植物需要水。']],
    dialogs: [['别人问 "Do you like bananas?" 你喜欢，应回答：', 'Yes, I do.', ['No, I don\'t.', 'Yes, I am.', 'It\'s a banana.']]]
  },
  e3a5: {
    words: [['red', '红色'], ['yellow', '黄色'], ['blue', '蓝色'], ['green', '绿色'], ['black', '黑色'], ['white', '白色'], ['orange', '橙色'], ['purple', '紫色'], ['brown', '棕色'], ['pink', '粉色'], ['colour', '颜色']],
    sentences: [['What colour is it?', '它是什么颜色？'], ['It\'s red.', '它是红色的。'], ['I like blue.', '我喜欢蓝色。'], ['The sky is blue.', '天空是蓝色的。'], ['Colour it green.', '把它涂成绿色。']],
    dialogs: [['想问颜色，应该说：', 'What colour is it?', ['What\'s this?', 'How many?', 'Who is it?']]]
  },
  e3a6: {
    words: [['one', '一'], ['two', '二'], ['three', '三'], ['four', '四'], ['five', '五'], ['six', '六'], ['seven', '七'], ['eight', '八'], ['nine', '九'], ['ten', '十']],
    sentences: [['How many apples?', '有多少个苹果？'], ['Three apples.', '三个苹果。'], ['How old are you?', '你几岁了？'], ['I\'m nine years old.', '我九岁了。'], ['My phone number is one two three.', '我的电话号码是一二三。']],
    dialogs: [['想问别人几岁，应该说：', 'How old are you?', ['How are you?', 'How many?', 'What\'s your name?']], ['别人问 "How old are you?" 你 9 岁：', 'I\'m nine.', ['I\'m fine.', 'Nine apples.', 'I\'m Nine.']]]
  },
  e3a7: { words: [], sentences: [], dialogs: [], reviewOf: ['e3a1', 'e3a2', 'e3a3', 'e3a4', 'e3a5', 'e3a6'] },

  e3b1: {
    words: [['China', '中国'], ['the UK', '英国'], ['Canada', '加拿大'], ['the USA', '美国'], ['he', '他'], ['she', '她'], ['new', '新的'], ['student', '学生'], ['teacher', '老师'], ['boy', '男孩'], ['girl', '女孩']],
    sentences: [['Where are you from?', '你来自哪里？'], ['I\'m from China.', '我来自中国。'], ['This is Amy.', '这是艾米。'], ['She\'s from the UK.', '她来自英国。'], ['He\'s a new student.', '他是一名新学生。'], ['Welcome!', '欢迎！']],
    dialogs: [['想问别人来自哪里：', 'Where are you from?', ['Who are you?', 'How are you?', 'What\'s this?']], ['介绍女孩 Amy 来自英国：', 'She\'s from the UK.', ['He\'s from the UK.', 'I\'m from the UK.', 'She from the UK.']]]
  },
  e3b2: {
    words: [['happy', '开心的'], ['sad', '难过的'], ['angry', '生气的'], ['tired', '累的'], ['head', '头'], ['face', '脸'], ['eye', '眼睛'], ['ear', '耳朵'], ['nose', '鼻子'], ['mouth', '嘴巴'], ['hand', '手'], ['arm', '胳膊'], ['leg', '腿'], ['foot', '脚']],
    sentences: [['I\'m happy.', '我很开心。'], ['Are you sad?', '你难过吗？'], ['Touch your nose.', '摸摸你的鼻子。'], ['Shake your arms.', '摇摇你的胳膊。'], ['How do you feel?', '你感觉怎么样？'], ['Clap your hands.', '拍拍你的手。']],
    dialogs: [['老师说 "Touch your ear."，你应该摸：', '耳朵', ['鼻子', '眼睛', '嘴巴']]]
  },
  e3b3: {
    words: [['pen', '钢笔'], ['pencil', '铅笔'], ['ruler', '尺子'], ['eraser', '橡皮'], ['book', '书'], ['bag', '书包'], ['crayon', '蜡笔'], ['pencil box', '铅笔盒'], ['read', '读'], ['listen', '听']],
    sentences: [['I have a ruler.', '我有一把尺子。'], ['Do you have a pen?', '你有钢笔吗？'], ['Open your book.', '打开你的书。'], ['Listen carefully.', '仔细听。'], ['Read every day.', '每天阅读。'], ['Put your pencil in the pencil box.', '把铅笔放进铅笔盒。']],
    dialogs: [['想借橡皮，可以问：', 'Do you have an eraser?', ['Do you have a eraser?', 'What\'s an eraser?', 'I am an eraser.']]]
  },
  e3b4: {
    words: [['rice', '米饭'], ['noodles', '面条'], ['bread', '面包'], ['egg', '鸡蛋'], ['milk', '牛奶'], ['fish', '鱼肉'], ['chicken', '鸡肉'], ['vegetables', '蔬菜'], ['juice', '果汁'], ['water', '水'], ['healthy', '健康的']],
    sentences: [['I\'d like some rice.', '我想要一些米饭。'], ['Can I have some milk?', '我可以喝点牛奶吗？'], ['Here you are.', '给你。'], ['Thank you.', '谢谢你。'], ['Eat healthy food.', '吃健康的食物。'], ['Vegetables are good for you.', '蔬菜对你有好处。']],
    dialogs: [['别人递给你东西时说 "Here you are."，你应该说：', 'Thank you.', ['Here you are.', 'You\'re welcome.', 'Goodbye.']]]
  },
  e3b5: {
    words: [['ball', '球'], ['doll', '玩偶'], ['car', '小汽车'], ['kite', '风筝'], ['boat', '小船'], ['plane', '飞机'], ['toy', '玩具'], ['box', '盒子'], ['in', '在……里面'], ['on', '在……上面'], ['under', '在……下面'], ['old', '旧的']],
    sentences: [['Where is my car?', '我的小汽车在哪里？'], ['It\'s in the box.', '它在盒子里。'], ['It\'s under the desk.', '它在桌子下面。'], ['This is my old toy.', '这是我的旧玩具。'], ['I like my kite.', '我喜欢我的风筝。']],
    dialogs: [['想问"我的球在哪里？"', 'Where is my ball?', ['What is my ball?', 'Who is my ball?', 'How is my ball?']]]
  },
  e3b6: {
    words: [['eleven', '十一'], ['twelve', '十二'], ['thirteen', '十三'], ['fourteen', '十四'], ['fifteen', '十五'], ['sixteen', '十六'], ['seventeen', '十七'], ['eighteen', '十八'], ['nineteen', '十九'], ['twenty', '二十']],
    sentences: [['How many crayons do you have?', '你有多少支蜡笔？'], ['I have twelve.', '我有十二支。'], ['Let\'s count!', '我们来数数吧！'], ['Fifteen and five is twenty.', '十五加五等于二十。']],
    dialogs: [['想问"你有多少本书？"', 'How many books do you have?', ['How old are you?', 'How much books?', 'What books do you have?']]]
  },
  e3b7: { words: [], sentences: [], dialogs: [], reviewOf: ['e3b1', 'e3b2', 'e3b3', 'e3b4', 'e3b5', 'e3b6'] }
};

;
/* === js\bank\science.js === */
/*
 * 科学题库（浙江省湖州市统一使用：教科版小学科学三年级上下册）
 * 涵盖单选(c)、判断(j)、实验与知识填空(i)、生活应用情境题，题量充足防重复
 */
window.BANK = window.BANK || {};
BANK.science = {
  /* ===================== 三年级上册（教科版） ===================== */
  s3a1: [ // 第一单元 · 水
    { t: 'i', q: '【填空】在标准大气压下，水加热到（  ）摄氏度时会沸腾。（只填数字）', a: ['100'], e: '标准大气压下，水的沸点是 100℃，水沸腾时温度保持不变，会产生大量气泡。' },
    { t: 'i', q: '【填空】在标准大气压下，水温度降到（  ）摄氏度时会开始结冰。（只填数字）', a: ['0'], e: '水在 0℃ 时开始结冰，从液态变成固态。' },
    { t: 'i', q: '【填空】湿衣服晾在太阳下会慢慢变干，这是因为水变成了看不见的（  ）跑到空气中去了。', a: ['水蒸气'], e: '液态的水变成气态的水蒸气的过程叫做蒸发。' },
    { t: 'c', q: '水结成冰以后，它的体积会（  ）。', o: ['变大', '变小', '不变', '消失'], a: '变大', e: '水结冰后体积会膨胀变大，所以冬天装满水的玻璃瓶放到室外容易冻裂。' },
    { t: 'c', q: '下面哪种方法【不能】加快食盐在水中的溶解？', o: ['把杯子放进冰箱', '用搅拌棒搅拌', '用热水溶解', '把大块盐研碎'], a: '把杯子放进冰箱', e: '加快溶解的三种常用方法：加热（热水）、搅拌、研碎。降温放冰箱会让溶解变慢。' },
    { t: 'c', q: '把食盐和沙子混在一起了，要将它们彻底分离，正确的实验步骤是（  ）。', o: ['先溶解 → 再过滤 → 最后蒸发', '先蒸发 → 再过滤 → 最后溶解', '直接用磁铁吸', '用手一颗一颗挑'], a: '先溶解 → 再过滤 → 最后蒸发', e: '食盐能溶于水，沙子不能溶于水。先加水溶解，再用滤纸过滤得到沙子，最后把盐水蒸发就能重新得到食盐结晶。' },
    { t: 'c', q: '烧开水时，壶嘴冒出的“白气”其实是（  ）。', o: ['小水滴', '水蒸气', '空气', '烟雾'], a: '小水滴', e: '水蒸气是无色透明看不见的！我们看到的“白气”是水蒸气遇冷凝结成的无数微小水滴。' },
    { t: 'c', q: '用酒精灯加热时，熄灭酒精灯的正确做法是（  ）。', o: ['用灯帽盖灭（盖两次）', '用嘴吹灭', '用水浇灭', '用手扇灭'], a: '用灯帽盖灭（盖两次）', e: '绝对不能用嘴吹灭酒精灯！正确方法是用灯帽盖灭，提起再盖一次防止灯帽粘住。' },
    { t: 'c', q: '在相同条件下（同样多、同样温度的水），食盐和小苏打谁的溶解能力更强？', o: ['食盐', '小苏打', '完全一样', '都不能溶解'], a: '食盐', e: '50 毫升常温水中大约能溶解 18 克食盐，而小苏打大约只能溶解 5 克，所以食盐溶解能力更强。' },
    { t: 'j', q: '【判断】水蒸气是白色的气体，我们用眼睛可以直接看见它。', a: false, e: '错。水蒸气无色、无味、透明，肉眼看不见。看得见的白雾是小水滴。' },
    { t: 'j', q: '【判断】把纸撕成碎片、把橡皮泥捏成小船，它们都只是形状变了，构成它们的物质本身没有变。', a: true, e: '对。纸还是纸，橡皮泥还是橡皮泥，水结冰后还是水，都没有产生新物质。' },
    { t: 'j', q: '【判断】冰在融化的过程中，需要从周围吸收热量。', a: true, e: '对。冰吸收热量温度升高到 0℃ 以上就会融化成液态水。' },
    { t: 'c', q: '【应用】为了做“水结冰”实验，我们往碎冰里加入食盐，目的是（  ）。', o: ['制造更低的温度', '让冰变咸', '让冰变热', '让水变清澈'], a: '制造更低的温度', e: '往碎冰中加食盐可以降低冰的熔点，使周围温度降到 0℃ 以下，让试管里的水更快结冰。' },
    { t: 'i', q: '【填空】使用酒精灯加热时，应该用火焰温度最高的（  ）焰加热。（填“外”或“内”）', a: ['外', '外焰'], e: '酒精灯的火焰分为外焰、内焰、焰心三层，其中外焰温度最高，加热时用外焰。' }
  ],
  s3a2: [ // 第二单元 · 空气
    { t: 'i', q: '【填空】把一团纸塞在杯子底部，将杯子竖直倒扣压入水中，纸团不会湿，这说明空气能占据（  ）。', a: ['空间'], e: '杯子里充满了空气，空气占据了杯内空间，水进不去，所以纸团不湿。' },
    { t: 'i', q: '【填空】空气受热后体积膨胀变轻，会向上升，人们利用这个原理制作了（  ）。', a: ['热气球', '孔明灯'], e: '热空气比同体积的冷空气轻，会上升，热气球和孔明灯都是利用热空气上升的原理升空的。' },
    { t: 'c', q: '用注射器分别抽进同样多的空气和水，堵住管口向下压活塞，结果是（  ）。', o: ['空气容易被压缩，水很难被压缩', '水容易被压缩，空气很难被压缩', '两者都很容易压缩', '两者都不能压缩'], a: '空气容易被压缩，水很难被压缩', e: '空气微粒之间空隙很大，很容易被压缩或扩张；水微粒间空隙小，很难被压缩。' },
    { t: 'c', q: '用简易天平称量一个充气皮球，再往皮球里打入 20 筒空气，天平会（  ）。', o: ['向皮球一端倾斜', '保持水平不动', '向另一端倾斜', '飞起来'], a: '向皮球一端倾斜', e: '往皮球里多打了空气后变重了，证明空气虽然很轻，但确实有质量。' },
    { t: 'c', q: '大自然中，风形成的主要原因是（  ）。', o: ['空气冷热不均引起空气流动', '大树摇晃扇出来的', '地球自己吹出来的', '云朵推动的'], a: '空气冷热不均引起空气流动', e: '热地方的空气上升，冷地方的空气流过来补充，空气的流动就形成了风。' },
    { t: 'c', q: '【应用】骑自行车前给轮胎打气，利用了空气（  ）的特点。', o: ['可以被压缩且有弹性', '无色无味', '热空气上升', '能助燃'], a: '可以被压缩且有弹性', e: '压缩空气具有弹性，能让车胎鼓起来并减震，篮球、充气城堡也利用了这个原理。' },
    { t: 'c', q: '下面关于空气、水和石头的比较，说法正确的是（  ）。', o: ['空气和水都会流动，石头有固定形状', '空气没有质量', '水容易被压缩', '空气有固定形状'], a: '空气和水都会流动，石头有固定形状', e: '气体（空气）和液体（水）都能流动、没有固定形状；固体（石头）有固定形状。' },
    { t: 'j', q: '【判断】空气看不见、摸不着，所以空气没有质量，也不占据空间。', a: false, e: '错。通过纸团不湿实验和天平称皮球实验，我们证明了空气既占据空间，也有质量。' },
    { t: 'j', q: '【判断】在风的模拟实验箱里点燃蜡烛后，蚊香的烟会从进风口飘进箱子里，再从上方出风口飘出。', a: true, e: '对。蜡烛加热箱内空气使热空气从上方上升，箱外冷空气从侧面进风口流进来补充，形成风。' },
    { t: 'j', q: '【判断】人和动植物的呼吸都离不开空气。', a: true, e: '对。空气中的氧气维持着人类和动植物的生命。' },
    { t: 'c', q: '冬天房间里开暖气，暖气片通常安装在墙壁的（  ）更有利于整个房间变暖。', o: ['下方', '天花板上', '室外', '屋顶上'], a: '下方', e: '热空气会上升，暖气装在下方，加热后的空气向上循环，能让整间屋子都暖和起来。' },
    { t: 'i', q: '【填空】空气的流动形成了（  ）。', a: ['风'], e: '空气从冷的地方流向热的地方，空气的流动就是风。' }
  ],
  s3a3: [ // 第三单元 · 天气
    { t: 'i', q: '【填空】测量降水量的仪器叫（  ），降水量的单位是毫米。', a: ['雨量器'], e: '气象站和课堂上都用直筒透明的雨量器测量 24 小时的降水量，单位为毫米（mm）。' },
    { t: 'i', q: '【填空】风向是指风（  ）的方向，比如北风是从北方吹向南方的风。（填“吹来”或“吹去”）', a: ['吹来'], e: '风向是风吹来的方向！西风是从西向东吹，红旗会飘向东方。' },
    { t: 'c', q: '测量室外气温时，气温计应该放在（  ）。', o: ['室外阴凉通风处', '阳光直射的操场上', '教室空调旁边', '水里'], a: '室外阴凉通风处', e: '阳光直射会让气温计读数偏高，必须放在室外阴凉、通风、离地面约 1.5 米处。' },
    { t: 'c', q: '读气温计的示数时，眼睛的视线应该（  ）。', o: ['与液柱顶端保持平齐', '从上往下俯视', '从下往上仰视', '随便看'], a: '与液柱顶端保持平齐', e: '平视液柱顶端才能读准温度，俯视会偏大，仰视会偏小。' },
    { t: 'c', q: '【应用】操场上的红旗正在向东南方向飘扬，此时刮的是（  ）风。', o: ['西北', '东南', '东北', '西南'], a: '西北', e: '红旗飘向东南，说明风是从相反方向——西北吹来的，所以是西北风。' },
    { t: 'c', q: '24 小时降水量为 15 毫米，根据降雨等级表，这属于（  ）。', o: ['中雨', '小雨', '大雨', '暴雨'], a: '中雨', e: '24小时降水量：0.1~9.9mm 小雨，10.0~24.9mm 中雨，25.0~49.9mm 大雨，50.0mm 以上暴雨。' },
    { t: 'c', q: '蒲福风力等级表把风力分为（  ）个等级（从 0 级到最高级）。', o: ['13（0~12级）', '5', '8', '20'], a: '13（0~12级）', e: '蒲福风力等级从 0 级无风到 12 级飓风，共 13 个等级。' },
    { t: 'c', q: '天空中大团、堆积的云，像棉花糖一样，这种云叫（  ）。', o: ['积云', '层云', '卷云', '雾'], a: '积云', e: '大团堆积的是积云；均匀成层、灰色似雾的是层云；纤维羽毛状高云是卷云。' },
    { t: 'j', q: '【判断】零下 5 摄氏度写作 -5℃。', a: true, e: '对。零下温度在数字前加负号“-”，读作零下 5 摄氏度。' },
    { t: 'j', q: '【判断】同一天里，通常清晨和傍晚气温较低，下午 2 点左右气温最高。', a: true, e: '对。一天中最高气温一般出现在午后 2 时左右，最低气温出现在日出前后。' },
    { t: 'j', q: '【判断】如果风向标的箭头指向东方，说明此时刮的是西风。', a: false, e: '错！风向标的箭头指向风吹来的方向，箭头指东说明风从东边来，刮的是东风。' },
    { t: 'c', q: '测量降水量时，下面哪种杯子最适合自制简易雨量器？', o: ['直筒透明平底杯', '上宽下窄的漏斗杯', '碗', '细口瓶'], a: '直筒透明平底杯', e: '只有上下粗细均匀的直筒透明杯，水柱高度才准确等于降水量（毫米）。' }
  ],

  /* ===================== 三年级下册（教科版） ===================== */
  s3b1: [ // 第一单元 · 物体的运动
    { t: 'i', q: '【填空】比较两辆小车运动的快慢：在相同距离内，所用的时间越（  ），运动得越快。（填“短”或“长”）', a: ['短'], e: '相同距离比时间，用时越短跑得越快；相同时间比距离，跑得越远越快。' },
    { t: 'i', q: '【填空】在斜面上，正方体木块一般是滑动，而小球一般是（  ）。', a: ['滚动'], e: '物体在斜面上的运动方式与形状有关：球形、圆柱形容易滚动，方形容易滑动或静止。' },
    { t: 'c', q: '描述一个物体的位置，必须说清楚（  ）。', o: ['参照物、方向和距离', '颜色和大小', '重量和形状', '温度'], a: '参照物、方向和距离', e: '例如“小明在学校正东方向 50 米处”，包含参照物（学校）、方向（正东）、距离（50米）。' },
    { t: 'c', q: '【应用】坐在行驶的公交车上，以车厢里的座椅为参照物，乘客是（  ）的；以路边的大树为参照物，乘客是（  ）的。', o: ['静止，运动', '运动，静止', '都静止', '都运动'], a: '静止，运动', e: '乘客与座椅位置没变，相对静止；与路边大树位置不断变化，相对运动。' },
    { t: 'c', q: '下面哪种运动属于曲线运动？', o: ['转弯的过山车', '苹果竖直落地', '电梯上下运行', '百米直道冲刺'], a: '转弯的过山车', e: '运动路线是直线的叫直线运动，路线是弯曲的叫曲线运动。' },
    { t: 'c', q: '增加斜面的坡度（把斜面垫得更高），同一辆小车从斜面滑下的速度会（  ）。', o: ['变快', '变慢', '不变', '停下来'], a: '变快', e: '斜面坡度越大，物体下滑速度越快。' },
    { t: 'c', q: '甲、乙两名同学跑完 100 米，甲用了 15 秒，乙用了 17 秒，谁跑得快？', o: ['甲', '乙', '一样快', '无法比较'], a: '甲', e: '相同距离（100米）比时间，甲用时 15 秒更短，所以甲跑得快。' },
    { t: 'j', q: '【判断】荡秋千时，秋千的运动方式是摆动；风车叶片的运动方式是转动。', a: true, e: '对。不同物体有不同的运动形式，一个物体上不同部位运动形式也可能不同。' },
    { t: 'j', q: '【判断】设计和搭建“过山车”时，轨道的起点应该比终点高，这样小球才能靠重力滚完全程。', a: true, e: '对。过山车起点高、坡度有变化，既有直线轨道也有曲线轨道，小球才能顺畅滚动。' },
    { t: 'j', q: '【判断】在相同时间内，运动距离越短的物体速度越快。', a: false, e: '错。相同时间内，运动距离越远说明速度越快。' },
    { t: 'c', q: '测量“过山车”曲线轨道的长度，最合适的工具是（  ）。', o: ['细绳和软尺', '只用直尺直接量', '温度计', '天平'], a: '细绳和软尺', e: '用细绳紧贴曲线轨道铺好，再拉直用直尺或软尺测量长度。' }
  ],
  s3b2: [ // 第二单元 · 动物的一生
    { t: 'i', q: '【填空】蚕的一生要经历卵、幼虫、（  ）、成虫四个阶段。', a: ['蛹'], e: '蚕的生命周期：卵 → 幼虫（蚕宝宝）→ 蛹（蚕茧里）→ 成虫（蚕蛾），属于完全变态发育。' },
    { t: 'i', q: '【填空】蚕宝宝最喜欢吃的食物是新鲜干燥的（  ）。', a: ['桑叶'], e: '蚕主要吃桑叶，喂食前要把桑叶洗净擦干水分，不能喂带水或有农药的叶子。' },
    { t: 'c', q: '蚕蛾属于昆虫，它的身体分为（  ）三部分，胸部有三对足。', o: ['头、胸、腹', '头、尾、翅', '头、身、脚', '壳、肉、足'], a: '头、胸、腹', e: '昆虫的共同特征：身体分头、胸、腹三部分，头部有一对触角，胸部有三对足。' },
    { t: 'c', q: '刚从蚕卵里孵化出来的蚁蚕，样子像（  ）。', o: ['黑褐色的小蚂蚁', '白白胖胖的毛毛虫', '白色的小飞蛾', '透明的小鱼'], a: '黑褐色的小蚂蚁', e: '刚孵化的蚕体小黑褐色、长满细毛，很像蚂蚁，因此叫“蚁蚕”。' },
    { t: 'c', q: '下面动物中，属于【胎生】哺乳动物的是（  ）。', o: ['猫', '鸡', '青蛙', '金鱼'], a: '猫', e: '猫、狗、牛、人都是胎生，直接生下幼崽并哺乳；鸡、青蛙、金鱼、蚕都是卵生（产卵）。' },
    { t: 'c', q: '鸡蛋中能发育成小鸡的结构是蛋黄上的小白点，它叫（  ）。', o: ['胚盘（胚）', '气室', '卵壳', '卵白'], a: '胚盘（胚）', e: '受精鸡蛋的胚发育成小鸡，卵黄和卵白提供营养，气室提供氧气，卵壳起保护作用。' },
    { t: 'c', q: '蚕宝宝在生长过程中，每隔几天就会不吃不动、抬起头来，这是在准备（  ）。', o: ['蜕皮', '生病了', '死亡', '产卵'], a: '蜕皮', e: '蚕宝宝的“外皮”不能随身体长大，所以幼虫期要经过 4 次蜕皮（称为“眠”），吐丝结茧前还会蜕皮。' },
    { t: 'j', q: '【判断】蚕蛾长着翅膀，能飞得很高很远，而且每天要吃很多桑叶。', a: false, e: '错。蚕蛾几乎不能飞，而且成虫期不吃不喝，主要任务是交配产卵，产卵后不久就死亡。' },
    { t: 'j', q: '【判断】蜻蜓和蝗虫的一生不经过“蛹”这个阶段，只有卵、幼虫、成虫三个阶段。', a: true, e: '对。蜻蜓、蝗虫属于不完全变态发育，没有蛹期；蚕、蝴蝶、苍蝇有蛹期。' },
    { t: 'j', q: '【判断】鸡、鸭、鹅、乌龟、鳄鱼都是卵生动物。', a: true, e: '对。鸟类、鱼类、两栖类、爬行类和昆虫绝大多数都是卵生动物。' },
    { t: 'c', q: '人的一生中，我们现在三年级正处于（  ）阶段。', o: ['儿童（青少年）', '婴儿', '青年', '老年'], a: '儿童（青少年）', e: '人的一生经历：出生 → 生长发育（婴儿、幼儿、儿童、青少年）→ 繁殖（成年）→ 衰老死亡。' }
  ],
  s3b3: [ // 第三单元 · 太阳、地球和月球
    { t: 'i', q: '【填空】地球表面大部分被海洋覆盖，海洋面积约占地球表面的（  ）%。（填整数，约七成）', a: ['71', '70'], e: '地球表面海洋约占 71%，陆地约占 29%，俗称“七分海洋，三分陆地”，是一颗水的星球。' },
    { t: 'i', q: '【填空】产生影子的三个必备条件是：光源、（  ）和屏。', a: ['遮挡物', '阻挡物'], e: '有光（光源）、不透明物体（遮挡物）和承接影子的平面（屏），才能形成影子。' },
    { t: 'c', q: '太阳、地球、月球三个天体中，本身能发光发热的恒星是（  ）。', o: ['太阳', '地球', '月球', '都是'], a: '太阳', e: '太阳是恒星，自己发光发热；地球是行星；月球是地球的天然卫星，本身不发光，靠反射太阳光发亮。' },
    { t: 'c', q: '晴朗的一天中，阳光下大树影子的长短变化规律是（  ）。', o: ['长 → 短 → 长', '短 → 长 → 短', '越来越长', '始终不变'], a: '长 → 短 → 长', e: '早晨和傍晚太阳高度低，影子长；正午太阳最高，影子最短。' },
    { t: 'c', q: '农历上半月（初一到十五），月相的变化规律是（  ）。', o: ['由缺变圆，亮面在右边', '由圆变缺，亮面在左边', '一直都是圆的', '亮面在左边'], a: '由缺变圆，亮面在右边', e: '口诀：“上上上西西”——上半月，亮面朝西（在右边），由新月→蛾眉月→上弦月→满月。' },
    { t: 'c', q: '月球表面坑坑洼洼的“环形山”，科学家认为主要是（  ）形成的。', o: ['陨石（小行星）撞击', '流水冲刷', '刮风吹的', '人类挖的'], a: '陨石（小行星）撞击', e: '月球没有大气层保护，亿万年来遭受大量陨石撞击，形成了密布的环形山。' },
    { t: 'c', q: '下面哪一项证据最能证明“地球是一个球体”？', o: ['麦哲伦环球航行和太空拍摄的地球照片', '地面看起来是平的', '天上有云', '海水是蓝色的'], a: '麦哲伦环球航行和太空拍摄的地球照片', e: '海边先看到船帆后看到船身、月食时地球投在月球上的圆形影子、麦哲伦环球航行和卫星照片都证明地球是球体。' },
    { t: 'j', q: '【判断】太阳比月球大得多，我们在地球上看到它们差不多大，是因为太阳离地球远得多。', a: true, e: '对。太阳直径约是月球的 400 倍，但太阳到地球的距离也约是月球到地球的 400 倍，所以看起来差不多大。' },
    { t: 'j', q: '【判断】月球上有丰富的空气和液态水，适合人类直接居住。', a: false, e: '错。月球上没有空气，也没有液态水，昼夜温差极大，宇航员必须穿宇航服。' },
    { t: 'j', q: '【判断】改变手电筒照射物体的角度，影子的方向和长短都会发生变化。', a: true, e: '对。光源斜射角度越小，影子越长；直射时影子最短。影子总在背光的一侧。' },
    { t: 'c', q: '【应用】模拟制作“日晷”测定时间时，正午 12 点太阳在正南方，此时晷针的影子指向（  ）方。', o: ['正北', '正南', '正东', '正西'], a: '正北', e: '影子方向总是与太阳方向相反：太阳在正南，影子指向正北。' },
    { t: 'i', q: '【填空】农历十五左右的满月，到了农历初七、初八时是（  ）弦月。（填“上”或“下”）', a: ['上'], e: '初七、初八为上弦月（右半亮）；二十二、二十三为下弦月（左半亮）。' }
  ]
};

;
/* === js\bank\grades_extra.js === */
/*
 * 小学 1、2、4、5、6 年级同步教材目录与题库扩展（浙江省湖州市统一版本）
 * 语文：统编版 | 数学：人教版 | 英语：人教版 PEP（三年级起点） | 科学：教科版
 * 自动挂载到 CURRICULUM.grades[1..6] 与 BANK.*
 */
(function () {
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const gcd = (a, b) => b ? gcd(b, a % b) : a;

  const U = (id, title, weeks, lessons, keypoints) => ({ id, title, weeks, lessons, keypoints });

  /* ===================== 1、2、4、5、6 年级教材目录 ===================== */
  const GRADES = {};

  // ---------- 一年级 ----------
  GRADES[1] = {
    grade: 1,
    semesters: {
      up: {
        label: '一年级上册',
        subjects: {
          chinese: { name: '语文', edition: '统编版', verified: true, note: '统编版一年级上册', units: [
            U('c1a1', '第一单元 · 识字（天地人/金木水火土）', 3, ['天地人', '金木水火土', '口耳目手足', '日月山川'], ['认识象形字：日、月、水、火、山、石、田、禾', '正确握笔姿势与基本笔画：横、竖、撇、捺']),
            U('c1a2', '第二单元 · 汉语拼音（单韵母与声母）', 4, ['a o e', 'i u ü y w', 'b p m f', 'd t n l', 'g k h', 'j q x', 'z c s', 'zh ch sh r'], ['掌握 6 个单韵母和 23 个声母的认读与书写', '学会两拼音节和三拼音节拼读']),
            U('c1a3', '第三单元 · 汉语拼音（复韵母与鼻韵母）', 4, ['ai ei ui', 'ao ou iu', 'ie üe er', 'an en in un ün', 'ang eng ing ong'], ['区分前鼻韵母和后鼻韵母', '记住标调规则：有 a 找 a，没 a 找 o e，i u 并列标在后']),
            U('c1a4', '第四单元 · 课文（秋天/江南/雪地里的小画家）', 7, ['秋天', '江南', '雪地里的小画家', '四季', '影子', '比尾巴', '青蛙写诗', '乌鸦喝水'], ['正确朗读课文，背诵《江南》《画》《雪地里的小画家》', '认识自然段，感受四季与小动物的可爱'])
          ]},
          math: { name: '数学', edition: '人教版', verified: true, note: '人教版一年级上册', units: [
            U('m1a1', '第一单元 · 5 以内数的认识和加减法', 4, ['1~5 的认识', '比大小', '分与合', '5 以内加减法', '0 的认识'], ['熟练口算 5 以内加减法', '任何数加 0 或减 0 都得原数']),
            U('m1a2', '第二单元 · 6~10 的认识和加减法', 5, ['6~10 的认识', '连加连减', '加减混合'], ['熟练掌握 10 的分与合（凑十基础）', '会算连加连减和加减混合']),
            U('m1a3', '第三单元 · 认识立体图形', 2, ['长方体、正方体、圆柱、球'], ['区分长方体、正方体、圆柱和球的特点', '球可以任意滚动，正方体 6 个面一样大']),
            U('m1a4', '第四单元 · 11~20 的认识与 20 以内进位加法', 7, ['11~20 的认识', '9 加几', '8、7、6 加几', '5、4、3、2 加几'], ['理解“十位”和“个位”', '熟练使用“凑十法”口算 20 以内进位加法'])
          ]},
          english: { name: '英语', edition: '启蒙拓展', verified: true, note: '一年级学校一般未开英语课，可作为趣味启蒙或在家长后台关闭', units: [
            U('e1a1', '启蒙单元 · 问候与颜色数字', 18, ['Hello / Goodbye', '颜色与数字 1-5'], ['日常打招呼：Hello! / Bye!', '基础颜色：red, blue, yellow, green'])
          ]},
          science: { name: '科学', edition: '教科版（浙江统一）', verified: true, note: '教科版一年级上册', units: [
            U('s1a1', '第一单元 · 植物', 9, ['我们知道的植物', '观察一棵植物', '观察叶', '这是谁的叶', '植物是“活”的吗'], ['植物有根、茎、叶，需要阳光和水', '植物会生长、开花、结果，是有生命的']),
            U('s1a2', '第二单元 · 比较与测量', 9, ['在观察中比较', '起点和终点', '用手来测量', '用不同的物体来测量', '做一个测量纸带'], ['比较长短要对齐起点', '用相同的标准物（如小立方体）测量更准确'])
          ]}
        }
      },
      down: {
        label: '一年级下册',
        subjects: {
          chinese: { name: '语文', edition: '统编版', verified: true, note: '统编版一年级下册', units: [
            U('c1b1', '第一~二单元 · 春天与心愿', 5, ['春夏秋冬', '姓氏歌', '小青蛙', '吃水不忘挖井人', '我多想去看看'], ['积累描写春天的词语', '认识常见偏旁部首']),
            U('c1b2', '第三~五单元 · 伙伴、家人与识字', 6, ['小公鸡和小鸭子', '树和喜鹊', '静夜思', '端午粽', '古对今', '人之初'], ['背诵《静夜思》《寻隐者不遇》《池上》', '学习用音序查字法查字典']),
            U('c1b3', '第六~八单元 · 夏天、习惯与问号', 7, ['荷叶圆圆', '要下雨了', '文具的家', '一分钟', '棉花姑娘', '咕咚'], ['学会把句子说完整，正确使用逗号、句号、问号、感叹号'])
          ]},
          math: { name: '数学', edition: '人教版', verified: true, note: '人教版一年级下册', units: [
            U('m1b1', '第一单元 · 20 以内的退位减法', 5, ['十几减 9', '十几减 8、7、6', '十几减 5、4、3、2'], ['熟练用“破十法”和“想加算减法”口算 20 以内退位减法']),
            U('m1b2', '第二单元 · 100 以内数的认识与人民币', 5, ['数数与组成', '读数写数', '认识人民币与换算'], ['1 元 = 10 角，1 角 = 10 分', '10 个十是一百']),
            U('m1b3', '第三单元 · 100 以内的加法和减法（一）', 8, ['整十数加减整十数', '两位数加一位数/整十数', '两位数减一位数/整十数', '找规律'], ['相同数位上的数才能直接相加减', '有小括号先算小括号里面的'])
          ]},
          english: { name: '英语', edition: '启蒙拓展', verified: true, note: '一年级启蒙拓展', units: [
            U('e1b1', '启蒙单元 · 动物与水果', 18, ['常见动物与水果单词'], ['cat, dog, apple, banana'])
          ]},
          science: { name: '科学', edition: '教科版（浙江统一）', verified: true, note: '教科版一年级下册', units: [
            U('s1b1', '第一单元 · 我们周围的物体', 9, ['发现物体的特征', '谁轻谁重', '认识物体的形状', '观察一瓶水', '它们去哪里了', '认识一袋空气'], ['可以从颜色、形状、轻重、粗糙程度观察物体', '食盐、红糖能溶解在水中，小石子不能']),
            U('s1b2', '第二单元 · 动物', 9, ['我们知道的动物', '校园里的动物', '观察一种动物（蜗牛）', '观察鱼', '给动物分类'], ['动物会运动、吃食物、繁殖，是有生命的', '鱼用鳃呼吸，用鳍游泳'])
          ]}
        }
      }
    }
  };

  // ---------- 二年级 ----------
  GRADES[2] = {
    grade: 2,
    semesters: {
      up: {
        label: '二年级上册',
        subjects: {
          chinese: { name: '语文', edition: '统编版', verified: true, note: '统编版二年级上册', units: [
            U('c2a1', '第一~二单元 · 大自然与识字', 5, ['小蝌蚪找妈妈', '我是什么', '植物妈妈有办法', '场景歌', '树之歌', '拍手歌'], ['了解水的变化和植物传播种子的方法', '学会用部首查字法查字典']),
            U('c2a2', '第三~五单元 · 成长、山河与思考', 7, ['曹冲称象', '登鹳雀楼', '望庐山瀑布', '黄山奇石', '坐井观天', '寒号鸟', '我要的是葫芦'], ['背诵《登鹳雀楼》《望庐山瀑布》', '理解《坐井观天》《寒号鸟》的寓意']),
            U('c2a3', '第六~八单元 · 伟人、想象与相处', 6, ['大禹治水', '朱德的扁担', '夜宿山寺', '敕勒歌', '雾在哪里', '狐假虎威', '纸船和风筝'], ['背诵《夜宿山寺》《敕勒歌》', '理解“狐假虎威”的意思'])
          ]},
          math: { name: '数学', edition: '人教版', verified: true, note: '人教版二年级上册', units: [
            U('m2a1', '第一单元 · 长度单位（厘米和米）', 3, ['认识厘米', '认识米', '认识线段'], ['1 米 = 100 厘米', '量较短物体用厘米，量较长物体用米']),
            U('m2a2', '第二单元 · 100 以内的加法和减法（二）', 4, ['不进位加与进位加', '不退位减与退位减', '连加连减和加减混合'], ['笔算加减法：相同数位对齐，从个位算起', '个位满十向十位进 1；不够减向十位退 1 当 10']),
            U('m2a3', '第三单元 · 角的初步认识与表内乘法', 8, ['角的认识与直角', '2~6 的乘法口诀', '7~9 的乘法口诀', '乘加乘减'], ['熟背九九乘法口诀表', '求几个相同加数的和用乘法计算更简便']),
            U('m2a4', '第四单元 · 认识时间与搭配', 3, ['认识分与几时几分', '简单排列组合'], ['1 时 = 60 分，分针走 1 大格是 5 分'])
          ]},
          english: { name: '英语', edition: '启蒙拓展', verified: true, note: '二年级学校一般未开英语课，可在家长后台开启或关闭', units: [
            U('e2a1', '启蒙单元 · 日常问候与家庭动物', 18, ['问候、家庭、动物启蒙'], ['Nice to meet you. / This is my mum.'])
          ]},
          science: { name: '科学', edition: '教科版（浙江统一）', verified: true, note: '教科版二年级上册', units: [
            U('s2a1', '第一单元 · 我们的地球家园', 9, ['地球家园中有什么', '土壤——动植物的乐园', '太阳的位置和方向', '观察月相', '各种各样的天气', '不同的季节'], ['早晨太阳在东方，中午在南方，傍晚在西方', '月相每月都在发生有规律的变化']),
            U('s2a2', '第二单元 · 材料', 9, ['我们生活的世界', '不同材料的餐具', '书的历史', '神奇的纸', '椅子不简单'], ['常见材料：金属、木头、塑料、陶瓷、玻璃、纸、布', '把纸折成瓦楞状可以增强承重能力'])
          ]}
        }
      },
      down: {
        label: '二年级下册',
        subjects: {
          chinese: { name: '语文', edition: '统编版', verified: true, note: '统编版二年级下册', units: [
            U('c2b1', '第一~三单元 · 春天、关爱与传统文化', 6, ['村居 / 咏柳', '找春天', '雷锋叔叔，你在哪里', '神州谣', '传统节日', '中国美食'], ['背诵《村居》《咏柳》', '了解春节、元宵、清明、端午、中秋、重阳等传统节日']),
            U('c2b2', '第四~六单元 · 童心、办法与自然', 6, ['彩色的梦', '寓言二则（亡羊补牢/揠苗助长）', '画杨桃', '小马过河', '晓出净慈寺送林子方 / 绝句', '雷雨'], ['理解《亡羊补牢》《揠苗助长》《小马过河》的道理', '背诵杨万里《晓出净慈寺送林子方》、杜甫《绝句》']),
            U('c2b3', '第七~八单元 · 改变与世界之初', 6, ['大象的耳朵', '蜘蛛开店', '青蛙卖泥塘', '祖先的摇篮', '羿射九日'], ['感受童话和神话故事的神奇想象'])
          ]},
          math: { name: '数学', edition: '人教版', verified: true, note: '人教版二年级下册', units: [
            U('m2b1', '第一单元 · 表内除法', 5, ['平均分', '用 2~9 的乘法口诀求商'], ['每份分得同样多叫平均分', '用乘法口诀快速求商']),
            U('m2b2', '第二单元 · 混合运算与有余数的除法', 6, ['同级与两级混合运算', '有余数的除法及解决问题'], ['余数一定要比除数小', '租船/装盒问题根据实际“进一法”或“去尾法”']),
            U('m2b3', '第三单元 · 万以内数的认识与克和千克', 7, ['1000 与 10000 以内数的认识', '整百整千加减法', '克和千克'], ['10 个一百是一千，10 个一千是一万', '1 千克 = 1000 克'])
          ]},
          english: { name: '英语', edition: '启蒙拓展', verified: true, note: '二年级启蒙拓展', units: [
            U('e2b1', '启蒙单元 · 食物与玩具', 18, ['食物与玩具启蒙'], ['apple, milk, ball, kite'])
          ]},
          science: { name: '科学', edition: '教科版（浙江统一）', verified: true, note: '教科版二年级下册', units: [
            U('s2b1', '第一单元 · 磁铁', 9, ['磁铁能吸引什么', '磁铁怎样吸引物体', '磁铁的两极', '磁极与方向', '做一个指南针', '磁极间的相互作用'], ['磁铁两端磁性最强（N极、S极），同极相斥、异极相吸', '磁铁能隔着纸、水、玻璃吸引铁']),
            U('s2b2', '第二单元 · 我们自己', 9, ['观察我们的身体', '通过感官来发现', '观察与比较', '测试反应快慢', '发现生长'], ['人体外形左右对称', '眼、耳、鼻、舌、皮肤是五大感觉器官'])
          ]}
        }
      }
    }
  };

  // ---------- 四年级 ----------
  GRADES[4] = {
    grade: 4,
    semesters: {
      up: {
        label: '四年级上册',
        subjects: {
          chinese: { name: '语文', edition: '统编版', verified: true, note: '统编版四年级上册', units: [
            U('c4a1', '第一~二单元 · 自然之美与提问策略', 5, ['观潮', '走月亮', '一个豆荚里的五粒豆', '夜间飞行的秘密', '呼风唤雨的世纪'], ['感受钱塘江大潮的壮观', '学会从不同角度提出问题帮助理解课文']),
            U('c4a2', '第三~四单元 · 连续观察与神话故事', 5, ['暮江吟 / 题西林壁 / 雪梅', '爬山虎的脚', '蟋蟀的住宅', '盘古开天地', '精卫填海', '普罗米修斯'], ['背诵《暮江吟》《题西林壁》《雪梅》', '能用自己的话讲神话故事的起因、经过、结果']),
            U('c4a3', '第五~八单元 · 记事、成长、家国与历史', 8, ['麻雀', '牛和鹅', '出塞 / 凉州词 / 夏日绝句', '为中华之崛起而读书', '王戎不取道旁李', '西门豹治邺'], ['背诵《出塞》《夏日绝句》《王戎不取道旁李》', '学习简要复述课文'])
          ]},
          math: { name: '数学', edition: '人教版', verified: true, note: '人教版四年级上册', units: [
            U('m4a1', '第一~二单元 · 大数的认识与公顷平方千米', 5, ['亿以内/亿以上数的读写与改写', '公顷和平方千米'], ['1 公顷 = 10000 平方米，1 平方千米 = 100 公顷', '用“四舍五入”法求近似数']),
            U('m4a2', '第三~四单元 · 角的度量与三位数乘两位数', 6, ['直线射线线段与量角', '三位数乘两位数', '单价×数量=总价，速度×时间=路程'], ['1 周角 = 2 平角 = 4 直角 = 360°', '积的变化规律与常见数量关系']),
            U('m4a3', '第五~六单元 · 平行四边形梯形与除数是两位数的除法', 7, ['平行与垂直', '平行四边形和梯形', '除数是两位数的笔算除法', '商的变化规律'], ['在同一平面内不相交的两条直线互相平行', '商不变性质：被除数和除数同时乘或除以相同的数(0除外)，商不变'])
          ]},
          english: { name: '英语', edition: '人教版 PEP', verified: true, note: '人教版 PEP 四年级上册', units: [
            U('e4a1', 'Unit 1-2 Classroom & Schoolbag', 6, ['My classroom', 'My schoolbag'], ['classroom, blackboard, light, window, schoolbag, maths book, storybook', 'What\'s in the classroom? / What\'s in your schoolbag?']),
            U('e4a2', 'Unit 3-4 Friends & Home', 6, ['My friends', 'My home'], ['strong, friendly, quiet, glasses, bedroom, living room, kitchen, study', 'He is tall and strong. / Is she in the study?']),
            U('e4a3', 'Unit 5-6 Dinner & Family Jobs', 6, ['Dinner\'s ready', 'Meet my family'], ['beef, chicken, noodles, soup, vegetables, doctor, cook, driver, farmer, nurse', 'What would you like? / What\'s your father\'s job?'])
          ]},
          science: { name: '科学', edition: '教科版（浙江统一）', verified: true, note: '教科版四年级上册', units: [
            U('s4a1', '第一单元 · 声音', 6, ['听听声音', '声音是怎样产生的', '声音是怎样传播的', '我们是怎样听到声音的', '声音的强与弱', '声音的高与低'], ['声音是由物体振动产生的', '声音可以在固体、液体、气体中传播，不能在真空中传播', '振幅越大声音越强，振动越快音高越高']),
            U('s4a2', '第二单元 · 呼吸与消化', 6, ['感受我们的呼吸', '呼吸与健康生活', '测量肺活量', '食物中的营养', '营养要均衡', '食物在口腔里的变化'], ['吸气时胸腔扩张，呼气时胸腔收缩', '口腔、食道、胃、小肠、大肠共同完成消化吸收']),
            U('s4a3', '第三单元 · 运动和力', 6, ['让小车运动起来', '用气球驱动小车', '用橡皮筋驱动小车', '弹簧测力计', '运动与摩擦力'], ['力的单位是牛顿（N）', '气球喷气产生反冲力；物体越重、接触面越粗糙，摩擦力越大'])
          ]}
        }
      },
      down: {
        label: '四年级下册',
        subjects: {
          chinese: { name: '语文', edition: '统编版', verified: true, note: '统编版四年级下册', units: [
            U('c4b1', '第一~二单元 · 乡村生活与科普探索', 5, ['古诗词三首（四时田园杂兴/宿新市徐公店/清平乐·村居）', '乡下人家', '琥珀', '飞向蓝天的恐龙', '纳米技术就在我们身边'], ['抓住关键语句体会课文表达的思想感情']),
            U('c4b2', '第三~五单元 · 现代诗、动物与游记', 6, ['短诗三首', '猫', '母鸡', '白鹅', '海上日出', '记金华的双龙洞'], ['了解按游览顺序写景物的方法']),
            U('c4b3', '第六~八单元 · 成长、品质与童话', 7, ['小英雄雨来', '芙蓉楼送辛渐 / 塞下曲 / 墨梅', '囊萤夜读 / 铁杵成针', '宝葫芦的秘密', '巨人的花园'], ['背诵《芙蓉楼送辛渐》《墨梅》《囊萤夜读》'])
          ]},
          math: { name: '数学', edition: '人教版', verified: true, note: '人教版四年级下册', units: [
            U('m4b1', '第一~三单元 · 四则运算与运算律', 6, ['四则运算与括号', '加法交换律与结合律', '乘法交换律、结合律、分配律'], ['乘法分配律：(a + b) × c = a × c + b × c', '灵活运用运算律进行简便计算']),
            U('m4b2', '第四~六单元 · 小数的意义性质、三角形与小数加减', 8, ['小数的意义和性质', '三角形的特性与内角和', '小数加减法'], ['三角形任意两边之和大于第三边；三角形内角和是 180°', '小数的末尾添上 0 或去掉 0，小数大小不变']),
            U('m4b3', '第七~九单元 · 轴对称、平均数与鸡兔同笼', 4, ['轴对称和平移', '平均数与条形统计图', '鸡兔同笼'], ['平均数 = 总数量 ÷ 总份数', '用假设法解决“鸡兔同笼”问题'])
          ]},
          english: { name: '英语', edition: '人教版 PEP', verified: true, note: '人教版 PEP 四年级下册', units: [
            U('e4b1', 'Unit 1-2 School & Time', 6, ['My school', 'What time is it?'], ['library, teachers\' office, playground, breakfast, lunch, dinner, music class', 'Where is the library? / It\'s time for English class.']),
            U('e4b2', 'Unit 3-4 Weather & Farm', 6, ['Weather', 'At the farm'], ['sunny, rainy, windy, cloudy, snowy, tomato, potato, carrot, horse, cow, sheep', 'What\'s the weather like? / Are these carrots?']),
            U('e4b3', 'Unit 5-6 Clothes & Shopping', 6, ['My clothes', 'Shopping'], ['coat, shirt, dress, skirt, pants, jacket, cheap, expensive, pretty', 'Whose coat is this? / How much is this skirt?'])
          ]},
          science: { name: '科学', edition: '教科版（浙江统一）', verified: true, note: '教科版四年级下册', units: [
            U('s4b1', '第一单元 · 植物的生长变化', 6, ['种子里孕育着新生命', '种植凤仙花', '根、茎、叶、花、果实、种子'], ['种子由种皮和胚构成，胚能发育成新植物', '叶进行光合作用和蒸腾作用']),
            U('s4b2', '第二单元 · 电路', 6, ['点亮小灯泡', '简易电路', '电路出故障了', '导体和绝缘体', '电路中的开关'], ['电流必须形成闭合回路小灯泡才亮', '绝不能用湿手触碰家用电器，安全用电']),
            U('s4b3', '第三单元 · 岩石与土壤', 6, ['岩石与土壤的故事', '认识几种常见的岩石', '岩石、沙和黏土', '比较不同的土壤'], ['花岗岩由石英、长石、云母三种矿物组成', '壤土通气保水性能最均衡，最适合大多数植物生长'])
          ]}
        }
      }
    }
  };

  // ---------- 五年级 ----------
  GRADES[5] = {
    grade: 5,
    semesters: {
      up: {
        label: '五年级上册',
        subjects: {
          chinese: { name: '语文', edition: '统编版', verified: true, note: '统编版五年级上册', units: [
            U('c5a1', '第一~三单元 · 万物有灵、速读与民间故事', 6, ['白鹭', '落花生', '搭石', '将相和', '猎人海力布', '牛郎织女'], ['借物喻人：《落花生》告诉我们要做有用的人', '提高阅读速度的方法：连词成句地读，不要回读']),
            U('c5a2', '第四~六单元 · 家国情怀、说明文与亲情', 6, ['示儿 / 题临安邸 / 己亥杂诗', '少年中国说', '圆明园的毁灭', '太阳', '松鼠', '慈母情深', '父爱之舟'], ['掌握列数字、作比较、举例子、打比方等说明方法', '背诵《示儿》《题临安邸》《少年中国说》节选']),
            U('c5a3', '第七~八单元 · 自然之趣与读书明智', 6, ['山居秋暝 / 枫桥夜泊 / 长相思', '四季之美', '鸟的天堂', '古人谈读书', '忆读书'], ['体会动态描写和静态描写', '梳理读书方法：“敏而好学，不耻下问”'])
          ]},
          math: { name: '数学', edition: '人教版', verified: true, note: '人教版五年级上册', units: [
            U('m5a1', '第一~三单元 · 小数乘法、位置与小数除法', 6, ['小数乘整数/小数', '用数对表示位置', '小数除法与循环小数'], ['数对（列，行）先写列再写行', '小数除法：把除数转化为整数，商的小数点与被除数对齐']),
            U('m5a2', '第四~五单元 · 可能性与简易方程', 6, ['可能性大小', '用字母表示数', '解简易方程与列方程解决问题'], ['等式两边同时加减或乘除同一个非零数，等式依然成立', '列方程解题：先找等量关系']),
            U('m5a3', '第六~七单元 · 多边形的面积与植树问题', 6, ['平行四边形、三角形、梯形的面积', '组合图形面积', '植树问题'], ['平行四边形面积=底×高；三角形=底×高÷2；梯形=(上底+下底)×高÷2', '两端都栽：棵数 = 间隔数 + 1'])
          ]},
          english: { name: '英语', edition: '人教版 PEP', verified: true, note: '人教版 PEP 五年级上册', units: [
            U('e5a1', 'Unit 1-2 Teachers & Weekdays', 6, ['What\'s he like?', 'My week'], ['old, young, funny, kind, strict, polite, Monday, Tuesday, Wednesday, weekend', 'Is he strict? / What do you have on Thursdays?']),
            U('e5a2', 'Unit 3-4 Food & Abilities', 6, ['What would you like?', 'What can you do?'], ['sandwich, salad, hamburger, ice cream, fresh, healthy, delicious, sing, dance, swim, cook', 'What\'s your favourite food? / What can you do for the party?']),
            U('e5a3', 'Unit 5-6 Room & Nature Park', 6, ['There is a big bed', 'In a nature park'], ['clock, plant, bottle, bike, photo, forest, river, lake, mountain, bridge', 'There is a clock on the wall. / Is there a river in the forest?'])
          ]},
          science: { name: '科学', edition: '教科版（浙江统一）', verified: true, note: '教科版五年级上册', units: [
            U('s5a1', '第一单元 · 光', 5, ['有关光的思考', '光是怎样传播的', '光的传播会遇到阻碍吗', '光的传播方向会发生改变吗', '认识棱镜', '光的反射'], ['光在同种均匀介质中沿直线传播', '潜望镜利用了两块平面镜的反射原理；三棱镜可将白光分解成七色光']),
            U('s5a2', '第二单元 · 地球表面的变化', 5, ['地球的表面', '地球的结构', '地震的成因及作用', '火山喷发的成因及作用', '风和水对地形的作用'], ['地球内部从外到内分为地壳、地幔、地核', '地球表面主要地形：平原、高原、山地、丘陵、盆地']),
            U('s5a3', '第三~四单元 · 计量时间与健康生活', 8, ['太阳钟', '用水计量时间', '摆的快慢', '我们的身体', '大脑与神经', '心脏和血液'], ['单摆摆动快慢只与摆绳长度有关（摆绳越短摆得越快），与摆锤重量无关', '大脑是人体的“总指挥部”，心脏是血液循环的动力器官'])
          ]}
        }
      },
      down: {
        label: '五年级下册',
        subjects: {
          chinese: { name: '语文', edition: '统编版', verified: true, note: '统编版五年级下册', units: [
            U('c5b1', '第一~三单元 · 童年、古典名著与汉字', 6, ['四时田园杂兴 / 稚子弄冰 / 村晚', '祖父的园子', '草船借箭', '景阳冈', '猴王出世'], ['了解中国四大古典名著：《三国演义》《水浒传》《西游记》《红楼梦》']),
            U('c5b2', '第四~六单元 · 责任、人物与思维火花', 6, ['从军行 / 秋夜将晓出篱门迎凉有感 / 闻官军收河南河北', '青山处处埋忠骨', '军神', '自相矛盾', '田忌赛马', '跳水'], ['理解《自相矛盾》《田忌赛马》中的逻辑与策略思维']),
            U('c5b3', '第七~八单元 · 异域风情与幽默风趣', 6, ['威尼斯的小艇', '牧场之国', '杨氏之子', '手指'], ['背诵《杨氏之子》，体会语言的机智巧妙'])
          ]},
          math: { name: '数学', edition: '人教版', verified: true, note: '人教版五年级下册', units: [
            U('m5b1', '第一~二单元 · 观察物体与因数和倍数', 5, ['因数和倍数', '2、3、5 的倍数特征', '质数和合数'], ['2 的倍数个位是 0/2/4/6/8；5 的倍数个位是 0/5；3 的倍数各位数之和是 3 的倍数', '最小的质数是 2，最小的合数是 4，1 既不是质数也不是合数']),
            U('m5b2', '第三单元 · 长方体和正方体', 5, ['表面积', '体积与容积', '单位换算'], ['长方体体积 = 长 × 宽 × 高；正方体体积 = 棱长³', '1 升 = 1 立方分米 = 1000 毫升']),
            U('m5b3', '第四~八单元 · 分数的意义性质、分数的加减法与找次品', 8, ['分数的基本性质', '约分与通分', '异分母分数加减法', '折线统计图与找次品'], ['异分母分数相加减：先通分，再按同分母分数加减法计算', '找次品尽量平均分成 3 份称量次数最少'])
          ]},
          english: { name: '英语', edition: '人教版 PEP', verified: true, note: '人教版 PEP 五年级下册', units: [
            U('e5b1', 'Unit 1-2 Day & Seasons', 6, ['My day', 'My favourite season'], ['spring, summer, autumn, winter, picnic, snowman, exercises', 'When do you get up? / Which season do you like best?']),
            U('e5b2', 'Unit 3-4 Calendar & Festivals', 6, ['My school calendar', 'When is the art show?'], ['January, February, March, April, May, June, first, second, third', 'When is Tree Planting Day? It\'s in March.']),
            U('e5b3', 'Unit 5-6 Whose Dog & Work Quietly', 6, ['Whose dog is it?', 'Work quietly!'], ['mine, yours, his, hers, climbing, eating, playing, jumping, drinking', 'What is the panda doing? It\'s eating bamboo.'])
          ]},
          science: { name: '科学', edition: '教科版（浙江统一）', verified: true, note: '教科版五年级下册', units: [
            U('s5b1', '第一~二单元 · 生物与环境、船的研究', 9, ['种子发芽实验', '食物链和食物网', '生态瓶', '用浮的材料造船', '增加船的载重量'], ['食物链通常从绿色植物开始，到凶猛的肉食动物终止', '船排开的水量越大，受到的浮力越大，载重量越大']),
            U('s5b2', '第三~四单元 · 环境与我们、热', 9, ['地球——宇宙的奇迹', '珍惜水资源', '垃圾分类', '热在水中的传递', '哪个传热快'], ['热总是从温度高的物体传向温度低的物体', '金属是热的良导体，木头、塑料是热的不良导体'])
          ]}
        }
      }
    }
  };

  // ---------- 六年级 ----------
  GRADES[6] = {
    grade: 6,
    semesters: {
      up: {
        label: '六年级上册',
        subjects: {
          chinese: { name: '语文', edition: '统编版', verified: true, note: '统编版六年级上册', units: [
            U('c6a1', '第一~二单元 · 触摸自然与革命岁月', 5, ['草原', '宿建德江 / 六月二十七日望湖楼醉书 / 西江月·夜行黄沙道中', '七律·长征', '狼牙山五壮士', '开国大典'], ['背诵《七律·长征》及古诗词', '学习点面结合写场面']),
            U('c6a2', '第三~五单元 · 有目的地阅读、小说与围绕中心写', 6, ['竹节人', '宇宙生命之谜', '桥', '穷人', '夏天里的成长', '盼'], ['根据阅读目的选用恰当的阅读方法', '体会环境描写对人物形象的衬托作用']),
            U('c6a3', '第六~八单元 · 保护环境、艺术之美与走近鲁迅', 7, ['浪淘沙 / 江南春 / 书湖阴先生壁', '只有一个地球', '伯牙鼓琴', '月光曲', '少年闰土', '好的故事'], ['背诵《伯牙鼓琴》和鲁迅名言'])
          ]},
          math: { name: '数学', edition: '人教版', verified: true, note: '人教版六年级上册', units: [
            U('m6a1', '第一~四单元 · 分数乘除法与比', 7, ['分数乘法', '分数除法与倒数', '比的意义与化简比', '按比分配'], ['除以一个非零数等于乘它的倒数', '比的前项和后项同时乘或除以相同的非零数，比值不变']),
            U('m6a2', '第五单元 · 圆', 6, ['圆的认识', '圆的周长 C = 2πr', '圆的面积 S = πr²', '圆环面积'], ['π ≈ 3.14；周长 C = πd = 2πr；面积 S = πr²']),
            U('m6a3', '第六~八单元 · 百分数、扇形统计图与数与形', 5, ['百分数的意义与互化', '求百分率与增减幅度', '扇形统计图'], ['出勤率、合格率等不能超过 100%', '扇形统计图能清楚反映各部分与总数的百分比关系'])
          ]},
          english: { name: '英语', edition: '人教版 PEP', verified: true, note: '人教版 PEP 六年级上册', units: [
            U('e6a1', 'Unit 1-2 Directions & Traffic', 6, ['How can I get there?', 'Ways to go to school'], ['science museum, post office, bookstore, cinema, hospital, subway, plane, traffic lights', 'Turn left at the bookstore. / Slow down and stop at a yellow light.']),
            U('e6a2', 'Unit 3-4 Weekend Plan & Hobbies', 6, ['My weekend plan', 'I have a pen pal'], ['visit, film, trip, supermarket, dictionary, studies, puzzle, hiking', 'What are you going to do tomorrow? / What are his hobbies?']),
            U('e6a3', 'Unit 5-6 Jobs & Feelings', 6, ['What does he do?', 'How do you feel?'], ['factory worker, postman, businessman, police officer, scientist, pilot, angry, afraid, worried', 'What does your mother do? / You should take a deep breath.'])
          ]},
          science: { name: '科学', edition: '教科版（浙江统一）', verified: true, note: '教科版六年级上册', units: [
            U('s6a1', '第一~二单元 · 微小世界、地球的运动', 9, ['放大镜', '观察细胞', '微生物与健康', '昼夜交替现象', '地球自转与公转', '四季变化'], ['放大镜镜片中间厚边缘薄（凸透镜），能放大物体图像', '地球自西向东自转产生昼夜交替；地轴倾斜公转产生四季变化']),
            U('s6a2', '第三~四单元 · 工具与技术、能量', 9, ['斜面', '杠杆', '轮轴', '电和磁', '电磁铁', '神奇的小电动机'], ['电磁铁通电有磁性、断电磁性消失；增加线圈匝数或电池节数可增强磁性', '能量可以相互转化，如电能转化为动能、热能、光能'])
          ]}
        }
      },
      down: {
        label: '六年级下册',
        subjects: {
          chinese: { name: '语文', edition: '统编版', verified: true, note: '统编版六年级下册', units: [
            U('c6b1', '第一~三单元 · 民风民俗、外国名著与真情', 6, ['北京的春节', '腊八粥', '寒食 / 迢迢牵牛星 / 十五夜望月', '鲁滨逊漂流记', '匆匆', '那个星期天'], ['体会详写与略写的好处', '背诵朱自清《匆匆》']),
            U('c6b2', '第四~五单元 · 理想信念与科学精神', 6, ['马诗 / 石灰吟 / 竹石', '十六年前的回忆', '为人民服务', '学弈 / 两小儿辩日', '真理诞生于一百个问号之后'], ['背诵《石灰吟》《竹石》《学弈》《两小儿辩日》']),
            U('c6b3', '第六单元 · 毕业总复习与综合性学习', 6, ['古诗词诵读', '小学毕业综合复习'], ['系统梳理小学阶段古诗、字词、修辞与阅读方法'])
          ]},
          math: { name: '数学', edition: '人教版', verified: true, note: '人教版六年级下册', units: [
            U('m6b1', '第一~二单元 · 负数与百分数（二）', 5, ['正负数认识', '折扣与成数', '税率与利率'], ['0 既不是正数也不是负数', '八折 = 80%，二成五 = 25%；利息 = 本金 × 利率 × 存期']),
            U('m6b2', '第三单元 · 圆柱与圆锥', 6, ['圆柱的表面积与体积', '圆锥的体积'], ['圆柱体积 V = Sh = πr²h；等底等高的圆锥体积是圆柱的 1/3']),
            U('m6b3', '第四~六单元 · 比例、鸽巢问题与毕业总复习', 7, ['比例的基本性质与解比例', '正比例和反比例', '比例尺', '总复习'], ['比例基本性质：两外项之积等于两内项之积', '比例尺 = 图上距离 : 实际距离'])
          ]},
          english: { name: '英语', edition: '人教版 PEP', verified: true, note: '人教版 PEP 六年级下册', units: [
            U('e6b1', 'Unit 1-2 Comparatives & Last Weekend', 6, ['How tall are you?', 'Last weekend'], ['younger, older, taller, shorter, longer, cleaned, stayed, washed, watched', 'I\'m taller than you. / What did you do last weekend?']),
            U('e6b2', 'Unit 3-4 Holidays & Then and Now', 6, ['Where did you go?', 'Then and now'], ['went, rode, hurt, ate, took, dining hall, gym, grass, ago', 'Where did you go over the winter holiday? / There was no gym in my school twenty years ago.'])
          ]},
          science: { name: '科学', edition: '教科版（浙江统一）', verified: true, note: '教科版六年级下册', units: [
            U('s6b1', '第一~二单元 · 小小工程师、生物的多样性', 9, ['了解我们的住房', '制作塔台模型', '校园生物大搜索', '遗传与变异', '化石'], ['三角形框架结构具有稳定性', '遗传使物种延续，变异使生物更加多样']),
            U('s6b2', '第三~四单元 · 宇宙、物质的变化', 9, ['太阳系大家庭', '八颗行星', '日食', '物理变化与化学变化', '铁生锈与小苏打白醋'], ['太阳系八大行星由近及远：水、金、地、火、木、土、天王、海王星', '产生新物质的变化叫化学变化（如铁生锈、小苏打加白醋产生二氧化碳）'])
          ]}
        }
      }
    }
  };

  // 挂载到 CURRICULUM.grades（包含原有的 3 年级）
  CURRICULUM.grades = CURRICULUM.grades || {};
  CURRICULUM.grades[3] = { grade: 3, semesters: CURRICULUM.semesters };
  [1, 2, 4, 5, 6].forEach(g => { CURRICULUM.grades[g] = GRADES[g]; });

  /* ===================== 1/2/4/5/6 年级动态数学题库 ===================== */
  const M = BANK.math;
  // 1年级
  M.m1a1 = () => { const a = R(1, 4), b = R(0, 5 - a); return Math.random() < 0.5 ? { t: 'i', q: `口算：${a} + ${b} = ?`, a: String(a + b), e: `${a} 添上 ${b} 是 ${a + b}。` } : { t: 'i', q: `口算：${a + b} − ${b} = ?`, a: String(a), e: `从 ${a + b} 里面去掉 ${b}，还剩 ${a}。` }; };
  M.m1a2 = () => { const a = R(2, 8), b = R(1, 10 - a); return Math.random() < 0.5 ? { t: 'i', q: `口算：${a} + ${b} = ?`, a: String(a + b), e: `${a} 和 ${b} 组成 ${a + b}。` } : { t: 'i', q: `妈妈买了 ${a + b} 个苹果，吃了 ${b} 个，还剩几个？`, a: String(a), e: `${a + b} − ${b} = ${a}（个）。` }; };
  M.m1a3 = () => pick([
    { t: 'c', q: '下面哪种图形可以向任意方向滚动？', o: ['球', '正方体', '长方体', '三角尺'], a: '球', e: '球面是光滑的曲面，可以向任意方向滚动。' },
    { t: 'c', q: '魔方、骰子一般是什么形状？', o: ['正方体', '圆柱', '球', '长方形'], a: '正方体', e: '正方体有 6 个完全相同的正方形面。' },
    { t: 'j', q: '【判断】易拉罐的形状像圆柱。', a: true, e: '对，圆柱上下两个面是同样大小的圆。' }
  ]);
  M.m1a4 = () => { const a = R(6, 9), b = R(11 - a, 9); return { t: 'i', q: `用“凑十法”算一算：${a} + ${b} = ?`, a: String(a + b), e: `把 ${b} 分成 ${10 - a} 和 ${b - (10 - a)}，先算 ${a} + ${10 - a} = 10，再算 10 + ${b - (10 - a)} = ${a + b}。` }; };
  M.m1b1 = () => { const a = R(11, 18), b = R(Math.max(2, a - 9), 9); return { t: 'i', q: `用“破十法”算一算：${a} − ${b} = ?`, a: String(a - b), e: `把 ${a} 分成 10 和 ${a - 10}，先算 10 − ${b} = ${10 - b}，再算 ${10 - b} + ${a - 10} = ${a - b}。` }; };
  M.m1b2 = () => { const y = R(1, 8), j = R(1, 9); return Math.random() < 0.5 ? { t: 'i', q: `${y} 元 ${j} 角 = (  ) 角`, a: String(y * 10 + j), e: `1 元 = 10 角，${y} 元 = ${y * 10} 角，加 ${j} 角得 ${y * 10 + j} 角。` } : { t: 'i', q: `${y} 个十和 ${j} 个一合起来是多少？`, a: String(y * 10 + j), e: `十位写 ${y}，个位写 ${j}，合起来是 ${y * 10 + j}。` }; };
  M.m1b3 = () => { const a = R(21, 79), b = pick([10, 20, R(2, 9)]); return Math.random() < 0.5 ? { t: 'i', q: `计算：${a} + ${b} = ?`, a: String(a + b), e: `相同数位相加：${a} + ${b} = ${a + b}。` } : { t: 'i', q: `计算：${a} − ${b} = ?`, a: String(a - b), e: `相同数位相减：${a} − ${b} = ${a - b}。` }; };

  // 2年级
  M.m2a1 = () => { const m = R(2, 9); return Math.random() < 0.5 ? { t: 'i', q: `${m} 米 = (  ) 厘米`, a: String(m * 100), e: `1 米 = 100 厘米，${m} × 100 = ${m * 100}（厘米）。` } : { t: 'c', q: '教室的门大约高 2（  ）。', o: ['米', '厘米', '毫米', '千米'], a: '米', e: '教室门大约高 2 米（200 厘米）。' }; };
  M.m2a2 = () => { const a = R(25, 85), b = R(15, 99 - a); return Math.random() < 0.5 ? { t: 'i', q: `笔算：${a} + ${b} = ?`, a: String(a + b), e: `相同数位对齐从个位加起，满十进 1：${a} + ${b} = ${a + b}。` } : { t: 'i', q: `笔算：${a + b} − ${b} = ?`, a: String(a), e: `相同数位对齐从个位减起，不够减向前一位借 1 当 10：${a + b} − ${b} = ${a}。` }; };
  M.m2a3 = () => { const a = R(2, 9), b = R(2, 9); return Math.random() < 0.65 ? { t: 'i', q: `用口诀计算：${a} × ${b} = ?`, a: String(a * b), e: `根据乘法口诀，${a} × ${b} = ${a * b}。` } : { t: 'i', q: `每盘有 ${a} 个橘子，${b} 盘一共有几个橘子？`, a: String(a * b), e: `求 ${b} 个 ${a} 是多少：${a} × ${b} = ${a * b}（个）。` }; };
  M.m2a4 = () => { const n = R(2, 11); return { t: 'i', q: `钟面上分针从 12 走到 ${n}，走了多少分钟？`, a: String(n * 5), e: `分针走 1 大格是 5 分钟，走 ${n} 大格是 ${n} × 5 = ${n * 5}（分钟）。` }; };
  M.m2b1 = () => { const b = R(2, 9), q = R(2, 9); return { t: 'i', q: `用口诀求商：${b * q} ÷ ${b} = ?`, a: String(q), e: `想：${b} 乘几等于 ${b * q}？因为 ${b} × ${q} = ${b * q}，所以商是 ${q}。` }; };
  M.m2b2 = () => { const d = R(3, 9), q = R(2, 9), r = R(1, d - 1); return Math.random() < 0.5 ? { t: 'i', q: `${d * q + r} ÷ ${d} = ${q}……(  )  请填余数`, a: String(r), e: `${d} × ${q} = ${d * q}，${d * q + r} − ${d * q} = ${r}，余数 ${r} 小于除数 ${d}。` } : { t: 'c', q: `在有余数的除法 □ ÷ ${d} = 5……△ 中，余数 △ 最大是（  ）。`, o: [String(d - 1), String(d), String(d + 1), '1'], a: String(d - 1), e: `余数必须比除数小，除数是 ${d}，余数最大是 ${d - 1}。` }; };
  M.m2b3 = () => { const k = R(2, 9); return { t: 'i', q: `${k} 千克 = (  ) 克`, a: String(k * 1000), e: `1 千克 = 1000 克，${k} 千克 = ${k * 1000} 克。` }; };

  // 4年级
  M.m4a1 = () => { const n = R(2, 9); return Math.random() < 0.5 ? { t: 'i', q: `${n} 公顷 = (  ) 平方米`, a: String(n * 10000), e: `1 公顷 = 10000 平方米，${n} × 10000 = ${n * 10000}。` } : { t: 'i', q: `${n} 平方千米 = (  ) 公顷`, a: String(n * 100), e: `1 平方千米 = 100 公顷，${n} × 100 = ${n * 100}。` }; };
  M.m4a2 = () => { const a = R(105, 399), b = R(12, 49); return Math.random() < 0.65 ? { t: 'i', q: `笔算：${a} × ${b} = ?`, a: String(a * b), e: `${a} × ${b % 10} = ${a * (b % 10)}，${a} × ${Math.floor(b / 10) * 10} = ${a * Math.floor(b / 10) * 10}，相加得 ${a * b}。` } : { t: 'i', q: `汽车每小时行 ${R(60, 95)} 千米，若速度是 80 千米/时，行 ${R(3, 8)} 小时能行多少千米？（按 80 千米/时算，填路程）`, a: 'ignore' }; };
  // 修正 m4a2 应用题
  M.m4a2 = () => { if (Math.random() < 0.6) { const a = R(105, 399), b = R(12, 49); return { t: 'i', q: `笔算：${a} × ${b} = ?`, a: String(a * b), e: `${a} × ${b % 10} = ${a * (b % 10)}，${a} × ${Math.floor(b / 10) * 10} = ${a * Math.floor(b / 10) * 10}，相加得 ${a * b}。` }; } const v = R(55, 95), t = R(3, 9); return { t: 'i', q: `【应用题】一辆汽车每小时行驶 ${v} 千米，行驶了 ${t} 小时，一共行驶了多少千米？`, a: String(v * t), e: `路程 = 速度 × 时间 = ${v} × ${t} = ${v * t}（千米）。` }; };
  M.m4a3 = () => { const d = R(12, 45), q = R(11, 35); return { t: 'i', q: `笔算除法：${d * q} ÷ ${d} = ?`, a: String(q), e: `把 ${d} 看作整十数试商，${d} × ${q} = ${d * q}，所以商是 ${q}。` }; };
  M.m4b1 = () => { const a = R(12, 88), b = 100 - a, c = R(3, 19); return { t: 'i', q: `用乘法分配律简便计算：${a} × ${c} + ${b} × ${c} = ?`, a: String(100 * c), e: `提取公因数 ${c}：(${a} + ${b}) × ${c} = 100 × ${c} = ${100 * c}。` }; };
  M.m4b2 = () => { if (Math.random() < 0.5) { const a = R(30, 80), b = R(30, 140 - a); return { t: 'i', q: `一个三角形的两个内角分别是 ${a}° 和 ${b}°，第三个内角是多少度？（只填数字）`, a: String(180 - a - b), e: `三角形内角和是 180°：180 − ${a} − ${b} = ${180 - a - b}°。` }; } const x = R(115, 685), y = R(105, 395); return { t: 'i', q: `小数加法：${(x / 100).toFixed(2)} + ${(y / 100).toFixed(2)} = ?`, a: [((x + y) / 100).toFixed(2), String((x + y) / 100)], e: `小数点对齐，按整数加法计算：${((x + y) / 100).toFixed(2)}。` }; };
  M.m4b3 = () => { const r = R(3, 12), c = R(4, 15), heads = r + c, legs = r * 4 + c * 2; return { t: 'i', q: `【鸡兔同笼】笼子里有鸡和兔共 ${heads} 只，数一数共有 ${legs} 条腿。笼子里有几只兔？`, a: String(r), e: `假设全是鸡，共有 ${heads} × 2 = ${heads * 2} 条腿；少了 ${legs} − ${heads * 2} = ${legs - heads * 2} 条腿；每只兔多 2 条腿，所以兔有 ${legs - heads * 2} ÷ 2 = ${r}（只）。` }; };

  // 5年级
  M.m5a1 = () => { const a = R(12, 85), b = R(2, 9); return Math.random() < 0.5 ? { t: 'i', q: `小数乘法：${(a / 10).toFixed(1)} × ${b} = ?`, a: [((a * b) / 10).toFixed(1), String((a * b) / 10)], e: `先算 ${a} × ${b} = ${a * b}，因数共 1 位小数，点上小数点得 ${(a * b) / 10}。` } : { t: 'i', q: `小数除法：${((a * b) / 10).toFixed(1)} ÷ ${b} = ?`, a: [(a / 10).toFixed(1), String(a / 10)], e: `按整数除法算，商的小数点和被除数小数点对齐，得 ${a / 10}。` }; };
  M.m5a2 = () => { const k = R(2, 8), x = R(3, 18), b = R(4, 25); return { t: 'i', q: `解方程：${k}x + ${b} = ${k * x + b}，求 x = ?`, a: String(x), e: `两边同时减 ${b}：${k}x = ${k * x}\n两边同时除以 ${k}：x = ${x}。` }; };
  M.m5a3 = () => { const b = R(6, 20), h = R(4, 14) * 2; return Math.random() < 0.5 ? { t: 'i', q: `一个三角形底是 ${b} 厘米，高是 ${h} 厘米，面积是多少平方厘米？`, a: String(b * h / 2), e: `三角形面积 = 底 × 高 ÷ 2 = ${b} × ${h} ÷ 2 = ${b * h / 2}（平方厘米）。` } : { t: 'i', q: `在一条长 ${b * 10} 米的小路一旁植树，每隔 10 米栽一棵（两端都栽），一共要栽多少棵？`, a: String(b + 1), e: `间隔数 = ${b * 10} ÷ 10 = ${b}；两端都栽，棵数 = 间隔数 + 1 = ${b + 1}（棵）。` }; };
  M.m5b1 = () => pick([
    { t: 'c', q: '下面哪个数同时是 2、3、5 的倍数？', o: ['30', '25', '18', '20'], a: '30', e: '个位是 0 满足 2 和 5 的倍数，3 + 0 = 3 是 3 的倍数，所以是 30。' },
    { t: 'c', q: '最小的质数与最小的合数的和是（  ）。', o: ['6', '5', '3', '7'], a: '6', e: '最小的质数是 2，最小的合数是 4，2 + 4 = 6。' },
    { t: 'j', q: '【判断】1 既不是质数，也不是合数。', a: true, e: '对。1 只有 1 个因数，所以既不是质数也不是合数。' }
  ]);
  M.m5b2 = () => { const l = R(4, 12), w = R(3, 8), h = R(2, 6); return { t: 'i', q: `一个长方体长 ${l} dm，宽 ${w} dm，高 ${h} dm，它的体积是多少立方分米？`, a: String(l * w * h), e: `长方体体积 = 长 × 宽 × 高 = ${l} × ${w} × ${h} = ${l * w * h}（立方分米）。` }; };
  M.m5b3 = () => { const a = R(2, 5), b = R(2, 5); if (a === b) return { t: 'i', q: '把 12/18 约分成最简分数（用 a/b 填写）', a: ['2/3'], e: '分子分母同时除以最大公因数 6：12÷6=2，18÷6=3，得 2/3。' }; const lcm = a * b / gcd(a, b); const num = lcm / a + lcm / b; const g = gcd(num, lcm); return { t: 'i', q: `异分母分数加法：1/${a} + 1/${b} = ?（写最简分数 a/b）`, a: [`${num / g}/${lcm / g}`], e: `先通分公分母为 ${lcm}：${lcm / a}/${lcm} + ${lcm / b}/${lcm} = ${num}/${lcm}${g > 1 ? ' = ' + (num / g) + '/' + (lcm / g) : ''}。` }; };

  // 6年级
  M.m6a1 = () => { const a = R(2, 6), b = R(3, 9), c = b * R(2, 5); return { t: 'i', q: `分数乘法：${c} × ${a}/${b} = ?`, a: String(c / b * a), e: `先约分：${c} ÷ ${b} = ${c / b}，再乘 ${a} 得 ${c / b * a}。` }; };
  M.m6a2 = () => { const r = R(2, 10); return Math.random() < 0.5 ? { t: 'i', q: `一个圆的半径是 ${r} 厘米，它的周长是多少厘米？（π 取 3.14）`, a: [String(Math.round(2 * 3.14 * r * 100) / 100)], e: `C = 2πr = 2 × 3.14 × ${r} = ${Math.round(2 * 3.14 * r * 100) / 100}（厘米）。` } : { t: 'i', q: `一个圆的半径是 ${r} 厘米，它的面积是多少平方厘米？（π 取 3.14）`, a: [String(Math.round(3.14 * r * r * 100) / 100)], e: `S = πr² = 3.14 × ${r} × ${r} = ${Math.round(3.14 * r * r * 100) / 100}（平方厘米）。` }; };
  M.m6a3 = () => { const price = R(2, 9) * 50, disc = pick([7, 8, 9]); return { t: 'i', q: `【百分数应用】一件外套原价 ${price} 元，现在打 ${disc} 折出售，现价是多少元？`, a: String(price * disc / 10), e: `${disc} 折就是原价的 ${disc * 10}%：${price} × ${disc * 10}% = ${price * disc / 10}（元）。` }; };
  M.m6b1 = () => { const a = R(1, 10), b = R(1, 10); return { t: 'c', q: `比较大小：-${a} ○ -${b + a}`, o: ['>', '<', '='], a: '>', e: '在数轴上，越靠右的数越大；负数比较大小，负号后面的数越小，这个负数越大。' }; };
  M.m6b2 = () => { const s = R(6, 20) * 3, h = R(3, 10); return { t: 'i', q: `一个圆锥底面积是 ${s} 平方厘米，高是 ${h} 厘米，它的体积是多少立方厘米？`, a: String(s * h / 3), e: `圆锥体积 V = 1/3 × 底面积 × 高 = 1/3 × ${s} × ${h} = ${s * h / 3}（立方厘米）。` }; };
  M.m6b3 = () => { const a = R(2, 8), b = R(2, 9), k = R(2, 6); return { t: 'i', q: `解比例：${a} : ${b} = ${a * k} : x，求 x = ?`, a: String(b * k), e: `比例基本性质（外项积 = 内项积）：${a}x = ${b} × ${a * k} = ${b * a * k}，解得 x = ${b * k}。` }; };

  // 口算挑战按年级自适应难度
  const origOral = BANK.mathOral;
  BANK.mathOral = function () {
    const g = (Store.state.profile && Store.state.profile.grade) || 3;
    if (g === 1) { const a = R(2, 12), b = R(1, 9); return Math.random() < 0.5 ? { q: `${a} + ${b}`, a: a + b } : { q: `${a + b} − ${b}`, a }; }
    if (g === 2) { const a = R(2, 9), b = R(2, 9); return Math.random() < 0.5 ? { q: `${a} × ${b}`, a: a * b } : { q: `${a * b} ÷ ${a}`, a: b }; }
    if (g >= 5) { const k = R(1, 3); if (k === 1) { const a = R(12, 49), b = R(2, 9); return { q: `${a} × ${b}`, a: a * b }; } if (k === 2) { const a = R(12, 99), b = R(12, 99); return { q: `${a} + ${b}`, a: a + b }; } const b = R(3, 12), q = R(4, 15); return { q: `${b * q} ÷ ${b}`, a: q }; }
    return origOral();
  };

  /* ===================== 1/2/4/5/6 年级语文、英语、科学题库 ===================== */
  Object.assign(BANK.chinese, {
    c1a1: [{ t: 'c', q: '“天地人，你我他”中，哪一个字表示太阳？', o: ['日', '月', '水', '火'], a: '日', e: '“日”是象形字，表示太阳。' }, { t: 'j', q: '【判断】“一二三四五，金木水火土。”出自一年级课文《金木水火土》。', a: true, e: '对！这是第一单元的经典识字儿歌。' }],
    c1a2: [{ t: 'c', q: '下面哪一个是单韵母？', o: ['a', 'b', 'p', 'm'], a: 'a', e: '6 个单韵母是 a、o、e、i、u、ü。' }, { t: 'j', q: '【判断】b、p、m、f 都是声母。', a: true, e: '对，它们是声母。' }],
    c1a3: [{ t: 'c', q: '标调口诀“有 a 找 a，没 a 找 o e，i u 并列标在（  ）”。', o: ['后', '前', '中', '不标'], a: '后', e: 'i 和 u 并列时，声调标在后面的字母上，如 liú、guī。' }],
    c1a4: [{ t: 'i', q: '【古诗填空】江南可采莲，莲叶何（  ）（  ）。（填两个字）', a: ['田田'], e: '《江南》：江南可采莲，莲叶何田田。' }, { t: 'c', q: '《雪地里的小画家》中，小鸡画的是什么？', o: ['竹叶', '梅花', '枫叶', '月牙'], a: '竹叶', e: '小鸡画竹叶，小狗画梅花，小鸭画枫叶，小马画月牙。' }],
    c1b1: [{ t: 'c', q: '《吃水不忘挖井人》中，毛主席带领战士们在沙洲坝为乡亲们挖了一口（  ）。', o: ['水井', '池塘', '水沟', '泳池'], a: '水井', e: '乡亲们在井旁立石碑：吃水不忘挖井人，时刻想念毛主席。' }],
    c1b2: [{ t: 'i', q: '【古诗填空】举头望明月，低头思（  ）（  ）。', a: ['故乡'], e: '李白《静夜思》表达了思念故乡之情。' }],
    c1b3: [{ t: 'c', q: '《要下雨了》中，燕子为什么飞得很低？', o: ['空气潮湿，虫子翅膀沾了小水珠飞不高', '燕子累了', '燕子迷路了', '燕子想睡觉'], a: '空气潮湿，虫子翅膀沾了小水珠飞不高', e: '下雨前空气湿润，小虫飞得低，燕子正忙着捉虫子呢。' }],
    c2a1: [{ t: 'c', q: '《植物妈妈有办法》中，蒲公英靠什么传播种子？', o: ['风吹', '动物皮毛', '太阳晒炸开', '水流'], a: '风吹', e: '蒲公英降落伞靠风吹；苍耳靠挂住动物皮毛；豌豆靠太阳晒炸开豆荚。' }],
    c2a2: [{ t: 'i', q: '【古诗填空】欲穷千里目，更上一（  ）（  ）。', a: ['层楼'], e: '王之涣《登鹳雀楼》：站得高才能看得远。' }, { t: 'c', q: '《坐井观天》中，青蛙以为天只有井口那么大，比喻（  ）。', o: ['眼界狭小、见识短浅', '青蛙很聪明', '天空很小', '井很深'], a: '眼界狭小、见识短浅', e: '坐井观天比喻看问题目光短浅。' }],
    c2a3: [{ t: 'c', q: '“狐假虎威”中，百兽其实是害怕谁才逃跑的？', o: ['老虎', '狐狸', '大象', '狮子'], a: '老虎', e: '狐狸借着老虎的威风吓跑百兽，“假”就是借的意思。' }],
    c2b1: [{ t: 'i', q: '【古诗填空】不知细叶谁裁出，二月春风似（  ）（  ）。', a: ['剪刀'], e: '贺知章《咏柳》把春风比作剪刀。' }],
    c2b2: [{ t: 'c', q: '《亡羊补牢》告诉我们什么道理？', o: ['出了错及时改正还不算晚', '羊丢了就别管了', '不能养羊', '要多拔苗'], a: '出了错及时改正还不算晚', e: '“亡”是丢失，“牢”是羊圈；发现问题及时修补就能避免更大损失。' }],
    c2b3: [{ t: 'c', q: '《羿射九日》中，后羿射下了几个太阳，留下了一个？', o: ['九个', '十个', '八个', '七个'], a: '九个', e: '原来天上有十个太阳，后羿射下九个，留下一个造福人类。' }],
    c4a1: [{ t: 'c', q: '《观潮》描写的是我国著名的（  ）大潮。', o: ['钱塘江', '长江', '黄河', '珠江'], a: '钱塘江', e: '浙江钱塘江大潮自古被称为“天下奇观”。' }, { t: 'c', q: '《夜间飞行的秘密》中，科学家从蝙蝠身上得到启示发明了（  ）。', o: ['雷达', '飞机', '潜艇', '望远镜'], a: '雷达', e: '蝙蝠用嘴和耳朵配合探路（超声波），人类仿照它发明了雷达。' }],
    c4a2: [{ t: 'i', q: '【古诗填空】不识庐山真面目，只缘身在此（  ）（  ）。', a: ['山中'], e: '苏轼《题西林壁》告诉我们“当局者迷，旁观者清”。' }, { t: 'c', q: '《精卫填海》中，精卫原本是炎帝的小女儿，名叫（  ）。', o: ['女娃', '嫦娥', '织女', '夸父'], a: '女娃', e: '炎帝之少女，名曰女娃。女娃游于东海，溺而不返，故为精卫。' }],
    c4a3: [{ t: 'i', q: '【古诗填空】生当作人杰，死亦为（  ）（  ）。', a: ['鬼雄'], e: '李清照《夏日绝句》歌颂了项羽的英雄气概。' }, { t: 'c', q: '《王戎不取道旁李》中，王戎判断路边李子是苦的，理由是（  ）。', o: ['树在道边而多子，此必苦李', '李子颜色不好看', '太高摘不到', '别人告诉他的'], a: '树在道边而多子，此必苦李', e: '如果李子甜，早就被路人摘光了；长在路边还结满果子，一定是苦的！' }],
    c4b1: [{ t: 'i', q: '【古诗填空】儿童急走追黄蝶，飞入（  ）（  ）无处寻。', a: ['菜花'], e: '杨万里《宿新市徐公店》。' }],
    c4b2: [{ t: 'c', q: '《猫》和《母鸡》这两篇课文的作者是著名作家（  ）。', o: ['老舍', '鲁迅', '巴金', '冰心'], a: '老舍', e: '老舍语言幽默风趣，字里行间充满对小动物的喜爱。' }],
    c4b3: [{ t: 'i', q: '【古诗填空】不要人夸好颜色，只留（  ）（  ）满乾坤。', a: ['清气'], e: '王冕《墨梅》借梅花表达不向世俗献媚的高洁品格。' }],
    c5a1: [{ t: 'c', q: '《将相和》中的“将”和“相”分别指谁？', o: ['廉颇和蔺相如', '诸葛亮和周瑜', '岳飞和秦桧', '关羽和张飞'], a: '廉颇和蔺相如', e: '课文包含完璧归赵、渑池会面、负荆请罪三个故事。' }],
    c5a2: [{ t: 'i', q: '【古诗填空】王师北定中原日，家祭无忘告（  ）（  ）。', a: ['乃翁'], e: '陆游《示儿》表达了临终仍盼望祖国统一的深切爱国情怀。' }, { t: 'c', q: '“太阳离我们约有一亿五千万千米远”用了什么说明方法？', o: ['列数字', '打比方', '作比较', '举例子'], a: '列数字', e: '用具体数字说明距离，准确有说服力，是列数字。' }],
    c5a3: [{ t: 'i', q: '【古诗填空】月落乌啼霜满天，江枫渔火对（  ）（  ）。', a: ['愁眠'], e: '张继《枫桥夜泊》。' }],
    c5b1: [{ t: 'c', q: '《草船借箭》选自我国四大古典名著中的哪一部？', o: ['《三国演义》', '《水浒传》', '《西游记》', '《红楼梦》'], a: '《三国演义》', e: '作者罗贯中，展现了诸葛亮的神机妙算。' }],
    c5b2: [{ t: 'c', q: '《田忌赛马》中，是谁帮田忌出谋划策调换马的出场顺序赢得比赛？', o: ['孙膑', '诸葛亮', '周瑜', '廉颇'], a: '孙膑', e: '孙膑让田忌用下等马对齐威王上等马，再以上、中等马赢下后两场。' }],
    c5b3: [{ t: 'c', q: '《杨氏之子》中，孔君平指着杨梅逗孩子，孩子机智回答“未闻孔雀是夫子家禽”，这里的“家禽”意思是（  ）。', o: ['自家的鸟', '鸡和鸭', '宠物狗', '水果'], a: '自家的鸟', e: '古文中“家”指自家，“禽”指鸟，与现代汉语“家禽”不同。' }],
    c6a1: [{ t: 'i', q: '【古诗填空】红军不怕远征难，万水千山只（  ）（  ）。', a: ['等闲'], e: '毛泽东《七律·长征》赞颂了红军大无畏的革命乐观主义精神。' }],
    c6a2: [{ t: 'c', q: '《穷人》的作者是俄国大文豪（  ）。', o: ['列夫·托尔斯泰', '高尔基', '安徒生', '雨果'], a: '列夫·托尔斯泰', e: '课文歌颂了桑娜和渔夫宁可自己受苦也要帮助他人的善良品质。' }],
    c6a3: [{ t: 'c', q: '成语“高山流水”用来比喻知音难觅，它出自哪篇文言文？', o: ['《伯牙鼓琴》', '《学弈》', '《两小儿辩日》', '《司马光》'], a: '《伯牙鼓琴》', e: '伯牙与锺子期互为知音，子期死后伯牙破琴绝弦。' }],
    c6b1: [{ t: 'c', q: '《北京的春节》的作者是（  ）。', o: ['老舍', '朱自清', '鲁迅', '沈从文'], a: '老舍', e: '老舍详写了腊八、腊月二十三、除夕、正月初一、元宵节的习俗。' }],
    c6b2: [{ t: 'i', q: '【古诗填空】粉骨碎身浑不怕，要留（  ）（  ）在人间。', a: ['清白'], e: '于谦《石灰吟》托物言志，表达坚守高洁情操的决心。' }],
    c6b3: [{ t: 'i', q: '【古诗填空】春风又绿江南岸，明月何时照（  ）（  ）。', a: ['我还'], e: '王安石《泊船瓜洲》，“绿”字生动写出春风吹绿江南的生机。' }]
  });

  Object.assign(BANK.english, {
    e1a1: { words: [['hello', '你好'], ['red', '红色'], ['blue', '蓝色'], ['yellow', '黄色'], ['green', '绿色'], ['one', '一'], ['two', '二'], ['three', '三']], sentences: [['Hello!', '你好！'], ['Goodbye!', '再见！'], ['It\'s red.', '它是红色的。']], dialogs: [] },
    e1b1: { words: [['cat', '猫'], ['dog', '狗'], ['apple', '苹果'], ['banana', '香蕉'], ['pear', '梨'], ['bird', '鸟']], sentences: [['I like apples.', '我喜欢苹果。'], ['It\'s a cat.', '它是一只猫。']], dialogs: [] },
    e2a1: { words: [['mum', '妈妈'], ['dad', '爸爸'], ['friend', '朋友'], ['panda', '熊猫'], ['duck', '鸭子'], ['fish', '鱼']], sentences: [['Nice to meet you.', '很高兴见到你。'], ['This is my mum.', '这是我的妈妈。']], dialogs: [] },
    e2b1: { words: [['milk', '牛奶'], ['bread', '面包'], ['ball', '球'], ['kite', '风筝'], ['car', '小汽车'], ['book', '书']], sentences: [['I\'d like some milk.', '我想喝点牛奶。'], ['I have a kite.', '我有一个风筝。']], dialogs: [] },
    e4a1: { words: [['classroom', '教室'], ['blackboard', '黑板'], ['light', '电灯'], ['window', '窗户'], ['schoolbag', '书包'], ['storybook', '故事书'], ['notebook', '笔记本']], sentences: [['What\'s in the classroom?', '教室里有什么？'], ['What\'s in your schoolbag?', '你的书包里有什么？']], dialogs: [['想问教室里有什么：', 'What\'s in the classroom?', ['Where is the classroom?', 'Who is in the classroom?', 'How is the classroom?']]] },
    e4a2: { words: [['strong', '强壮的'], ['friendly', '友好的'], ['quiet', '安静的'], ['glasses', '眼镜'], ['bedroom', '卧室'], ['kitchen', '厨房'], ['study', '书房']], sentences: [['He is tall and strong.', '他又高又壮。'], ['Is she in the study?', '她在书房里吗？']], dialogs: [] },
    e4a3: { words: [['beef', '牛肉'], ['chicken', '鸡肉'], ['noodles', '面条'], ['soup', '汤'], ['doctor', '医生'], ['cook', '厨师'], ['driver', '司机'], ['nurse', '护士']], sentences: [['What would you like for dinner?', '晚饭你想吃什么？'], ['What\'s your father\'s job?', '你爸爸是做什么工作的？']], dialogs: [] },
    e4b1: { words: [['library', '图书馆'], ['playground', '操场'], ['breakfast', '早餐'], ['lunch', '午餐'], ['dinner', '晚餐'], ['music', '音乐']], sentences: [['Where is the library?', '图书馆在哪里？'], ['It\'s time for English class.', '该上英语课了。']], dialogs: [] },
    e4b2: { words: [['sunny', '晴朗的'], ['rainy', '下雨的'], ['windy', '有风的'], ['cloudy', '多云的'], ['snowy', '下雪的'], ['tomato', '西红柿'], ['potato', '土豆'], ['horse', '马'], ['sheep', '绵羊']], sentences: [['What\'s the weather like today?', '今天天气怎么样？'], ['Are these carrots?', '这些是胡萝卜吗？']], dialogs: [] },
    e4b3: { words: [['coat', '外套'], ['shirt', '衬衫'], ['dress', '连衣裙'], ['skirt', '短裙'], ['pants', '裤子'], ['cheap', '便宜的'], ['expensive', '昂贵的']], sentences: [['Whose coat is this?', '这是谁的外套？'], ['How much is this skirt?', '这条短裙多少钱？']], dialogs: [] },
    e5a1: { words: [['young', '年轻的'], ['funny', '滑稽的'], ['kind', '体贴的'], ['strict', '严格的'], ['polite', '有礼貌的'], ['Monday', '星期一'], ['Friday', '星期五'], ['weekend', '周末']], sentences: [['What\'s your maths teacher like?', '你的数学老师怎么样？'], ['What do you have on Thursdays?', '你星期四有什么课？']], dialogs: [] },
    e5a2: { words: [['sandwich', '三明治'], ['salad', '沙拉'], ['hamburger', '汉堡包'], ['fresh', '新鲜的'], ['healthy', '健康的'], ['delicious', '美味的'], ['swim', '游泳'], ['dance', '跳舞']], sentences: [['What\'s your favourite food?', '你最喜欢的食物是什么？'], ['What can you do for the party?', '你能为派对做什么？']], dialogs: [] },
    e5a3: { words: [['clock', '时钟'], ['plant', '植物'], ['bottle', '瓶子'], ['forest', '森林'], ['river', '河流'], ['lake', '湖泊'], ['mountain', '高山'], ['bridge', '桥']], sentences: [['There is a clock on the wall.', '墙上有一个时钟。'], ['Is there a river in the forest?', '森林里有河吗？']], dialogs: [] },
    e5b1: { words: [['spring', '春天'], ['summer', '夏天'], ['autumn', '秋天'], ['winter', '冬天'], ['picnic', '野餐'], ['snowman', '雪人']], sentences: [['Which season do you like best?', '你最喜欢哪个季节？'], ['When do you get up?', '你什么时候起床？']], dialogs: [] },
    e5b2: { words: [['January', '一月'], ['March', '三月'], ['May', '五月'], ['June', '六月'], ['first', '第一'], ['second', '第二'], ['third', '第三']], sentences: [['When is Tree Planting Day?', '植树节在什么时候？'], ['It\'s in March.', '它在三月。']], dialogs: [] },
    e5b3: { words: [['mine', '我的'], ['yours', '你的'], ['climbing', '正在攀爬'], ['eating', '正在吃'], ['jumping', '正在跳'], ['drinking', '正在喝']], sentences: [['Whose dog is it?', '这是谁的狗？'], ['What is the panda doing?', '熊猫正在干什么？']], dialogs: [] },
    e6a1: { words: [['museum', '博物馆'], ['bookstore', '书店'], ['cinema', '电影院'], ['hospital', '医院'], ['subway', '地铁'], ['plane', '飞机'], ['straight', '笔直地']], sentences: [['How can I get to the bookstore?', '我怎么去书店？'], ['Turn left at the crossing.', '在十字路口左转。']], dialogs: [] },
    e6a2: { words: [['visit', '拜访'], ['film', '电影'], ['trip', '旅行'], ['supermarket', '超市'], ['dictionary', '词典'], ['hiking', '远足']], sentences: [['What are you going to do tomorrow?', '你明天打算做什么？'], ['What are his hobbies?', '他的爱好是什么？']], dialogs: [] },
    e6a3: { words: [['postman', '邮递员'], ['businessman', '商人'], ['scientist', '科学家'], ['pilot', '飞行员'], ['angry', '生气的'], ['afraid', '害怕的'], ['worried', '担心的']], sentences: [['What does your father do?', '你爸爸是做什么的？'], ['You should take a deep breath.', '你应该深呼吸。']], dialogs: [] },
    e6b1: { words: [['younger', '更年轻的'], ['older', '更年长的'], ['taller', '更高的'], ['shorter', '更矮的'], ['cleaned', '打扫了'], ['watched', '观看了']], sentences: [['How tall are you?', '你有多高？'], ['What did you do last weekend?', '你上周末做了什么？']], dialogs: [] },
    e6b2: { words: [['went', '去了'], ['rode', '骑了'], ['ate', '吃了'], ['took', '拍了/带了'], ['gym', '体育馆'], ['grass', '草坪'], ['ago', '以前']], sentences: [['Where did you go over the holiday?', '假期你去了哪里？'], ['There was no gym twenty years ago.', '二十年前这里没有体育馆。']], dialogs: [] }
  });

  Object.assign(BANK.science, {
    s1a1: [{ t: 'j', q: '【判断】植物需要阳光和水分才能健康生长。', a: true, e: '对，植物是有生命的。' }, { t: 'c', q: '下面哪样东西不是有生命的植物？', o: ['塑料花', '向日葵', '小草', '大树'], a: '塑料花', e: '塑料花不会长大、不会开花结果，不是活的植物。' }],
    s1a2: [{ t: 'j', q: '【判断】比较两支铅笔的长短时，必须把它们的一端对齐。', a: true, e: '对，对齐起点才能准确比较长短。' }],
    s1b1: [{ t: 'c', q: '把食盐放进水里搅拌，食盐会（  ）。', o: ['溶解在水中看不见了', '沉在水底不化', '浮在水面上', '变成石头'], a: '溶解在水中看不见了', e: '食盐能均匀溶解在水中。' }],
    s1b2: [{ t: 'c', q: '金鱼在水中是用什么呼吸的？', o: ['鳃', '肺', '翅膀', '尾巴'], a: '鳃', e: '鱼用鳃呼吸，用鳍游泳。' }],
    s2a1: [{ t: 'c', q: '早晨面向太阳，你的前面是（  ）方。', o: ['东', '西', '南', '北'], a: '东', e: '太阳每天从东方升起，西方落下。' }],
    s2a2: [{ t: 'c', q: '把一张普通纸折成瓦楞状，它的承重能力会（  ）。', o: ['大大增强', '变弱', '不变', '消失'], a: '大大增强', e: '改变形状（如瓦楞纸）可以显著增强材料的抗弯曲和承重能力。' }],
    s2b1: [{ t: 'c', q: '两块磁铁的 N 极和 S 极靠近时会（  ）。', o: ['互相吸引', '互相排斥', '没有反应', '发烫'], a: '互相吸引', e: '同极相斥，异极相吸。' }],
    s2b2: [{ t: 'c', q: '下面哪个器官能帮我们分辨花朵的香味？', o: ['鼻子', '耳朵', '眼睛', '手'], a: '鼻子', e: '鼻子是嗅觉器官。' }],
    s4a1: [{ t: 'i', q: '【填空】声音是由物体的（  ）产生的。', a: ['振动'], e: '一切发声的物体都在振动，振动停止，发声也停止。' }, { t: 'j', q: '【判断】声音可以在真空中传播。', a: false, e: '错！声音传播需要介质（固体、液体或气体），太空真空中不能传声。' }],
    s4a2: [{ t: 'c', q: '食物消化和吸收营养的主要器官是（  ）。', o: ['小肠', '食道', '口腔', '气管'], a: '小肠', e: '小肠很长且内壁有绒毛，是消化吸收的主要场所。' }],
    s4a3: [{ t: 'i', q: '【填空】科学上测量力的大小的工具是弹簧测力计，力的单位是（  ）。', a: ['牛顿', 'N'], e: '力的单位是牛顿，简称牛，符号 N。' }],
    s4b1: [{ t: 'c', q: '绿色植物进行光合作用制造养料的主要器官是（  ）。', o: ['叶', '根', '花', '果实'], a: '叶', e: '植物的绿叶利用阳光、水和二氧化碳制造养料并释放氧气。' }],
    s4b2: [{ t: 'c', q: '下面物体中，属于导体（容易导电）的是（  ）。', o: ['铜丝', '塑料尺', '干木头', '橡皮'], a: '铜丝', e: '金属大多是导体；塑料、橡胶、干木头、玻璃是绝缘体。' }],
    s4b3: [{ t: 'c', q: '花岗岩主要是由哪三种矿物组成的？', o: ['石英、长石、云母', '沙子、泥土、水', '铁、铜、铝', '食盐、白糖、苏打'], a: '石英、长石、云母', e: '花岗岩由石英、长石、云母组成，非常坚硬。' }],
    s5a1: [{ t: 'i', q: '【填空】光在同种均匀介质中是沿（  ）传播的。', a: ['直线'], e: '影子的形成、小孔成像都证明光沿直线传播。' }, { t: 'c', q: '潜望镜是利用了光的（  ）原理。', o: ['反射', '折射', '色散', '消失'], a: '反射', e: '潜望镜内部装有两块平行的平面镜，利用光的反射看到高处或水面上的物体。' }],
    s5a2: [{ t: 'c', q: '地球内部结构从外到内依次是（  ）。', o: ['地壳、地幔、地核', '地核、地幔、地壳', '地幔、地壳、地核', '岩石、空气、水'], a: '地壳、地幔、地核', e: '像熟鸡蛋一样：蛋壳=地壳，蛋白=地幔，蛋黄=地核。' }],
    s5a3: [{ t: 'j', q: '【判断】同一个单摆，摆绳越短，摆动得越快。', a: true, e: '对！单摆快慢与摆绳长度有关，与摆锤轻重无关。' }],
    s5b1: [{ t: 'c', q: '下面能正确表示一条食物链的是（  ）。', o: ['草 → 兔 → 鹰', '鹰 → 兔 → 草', '太阳 → 草 → 兔', '兔 → 草 → 鹰'], a: '草 → 兔 → 鹰', e: '食物链从绿色植物开始，箭头指向吃它的动物（表示能量流动方向）。' }],
    s5b2: [{ t: 'j', q: '【判断】热总是从温度较高的物体传向温度较低的物体。', a: true, e: '对，热传递方向永远是从高温到低温。' }],
    s6a1: [{ t: 'c', q: '地球上产生昼夜交替现象的主要原因是（  ）。', o: ['地球自转', '地球公转', '月球绕地球转', '太阳熄灭'], a: '地球自转', e: '地球自西向东自转一周约 24 小时，形成昼夜交替；公转+地轴倾斜形成四季。' }],
    s6a2: [{ t: 'j', q: '【判断】增加电磁铁的线圈匝数或串联更多电池，可以增强电磁铁的磁性。', a: true, e: '对！电磁铁磁性强弱与电流大小和线圈匝数有关。' }],
    s6b1: [{ t: 'c', q: '建造塔台或铁塔时，大量采用（  ）框架结构最稳固。', o: ['三角形', '长方形', '圆形', '平行四边形'], a: '三角形', e: '三角形具有稳定性，不易变形。' }],
    s6b2: [{ t: 'c', q: '小苏打和白醋混合后会产生大量气泡，这种气体是（  ），属于化学变化。', o: ['二氧化碳', '氧气', '氢气', '水蒸气'], a: '二氧化碳', e: '小苏打与白醋反应产生新物质二氧化碳，能使燃着的火柴熄灭。' }]
  });
})();

;
/* === js\bank\olympiad.js === */
/* 小学奥数启蒙动态题库（带分幕动态黑板动画脚本 + 同步语音讲解，兼容 iOS 10.3.4） */
(function () {
  const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const uniqOpts = (ans, cands) => {
    const s = new Set([String(ans)]);
    (cands || []).forEach(x => { if (Number(x) > 0) s.add(String(x)); });
    let d = 1;
    while (s.size < 4) { s.add(String(Number(ans) + d)); d++; }
    return Array.from(s).slice(0, 4);
  };
  const BANK = window.BANK = window.BANK || {};

  function genTree() {
    const mode = pick(['both', 'one', 'none']);
    const gaps = rand(4, 7);
    const dist = pick([3, 4, 5, 6]);
    const totalLen = gaps * dist;
    let ans, modeName, formula, rule;
    if (mode === 'both') {
      ans = gaps + 1; modeName = '两端都栽'; formula = `${totalLen} ÷ ${dist} + 1 = ${ans}（棵）`;
      rule = '两端都栽：棵数 = 段数 + 1';
    } else if (mode === 'one') {
      ans = gaps; modeName = '只栽一端'; formula = `${totalLen} ÷ ${dist} = ${ans}（棵）`;
      rule = '只栽一端：棵数 = 段数';
    } else {
      ans = gaps - 1; modeName = '两端都不栽'; formula = `${totalLen} ÷ ${dist} - 1 = ${ans}（棵）`;
      rule = '两端都不栽：棵数 = 段数 - 1';
    }
    const opts = uniqOpts(ans, [ans + 1, ans - 1, ans + 2, ans + 3]);
    return {
      t: 'c', subject: 'math', isOlympiad: true, tag: '🌳 奥数·植树问题',
      q: `【奥数·植树问题】一条长 ${totalLen} 米的小路一旁栽树，每隔 ${dist} 米栽 1 棵，如果${modeName}，一共需要栽多少棵树？`,
      o: opts, a: String(ans),
      e: `先算段数：${totalLen} ÷ ${dist} = ${gaps}（段）。因为${modeName}，所以 ${formula}。口诀：${rule}。`,
      anim: {
        title: '🌳 植树问题 · 画图秒懂',
        steps: [
          {
            visual: 'trees',
            data: { gaps, dist, mode, showTrees: false },
            caption: `第一步：先画一条 ${totalLen} 米的路，每 ${dist} 米分成 1 段，共有 ${totalLen} ÷ ${dist} = ${gaps} 段！`,
            say: `先画一条${totalLen}米的小路，每隔${dist}米分一段，用${totalLen}除以${dist}，正好分成${gaps}段。`
          },
          {
            visual: 'trees',
            data: { gaps, dist, mode, showTrees: true },
            caption: `第二步：按「${modeName}」把树种上去，数一数一共有 ${ans} 棵树！`,
            say: `题目要求${modeName}，我们把小树一棵一棵种到黑板上，数一数正好是${ans}棵树。`
          },
          {
            visual: 'formula',
            data: { lines: [`总段数：${totalLen} ÷ ${dist} = ${gaps}（段）`, `总棵数：${formula}`], rule: `💡 必背口诀：${rule}` },
            caption: `第三步：记住口诀「${rule}」，以后遇到植树问题 5 秒出答案！`,
            say: `列式计算，${formula}。记住口诀：${rule}，以后遇到这类题就能秒杀啦！`
          }
        ]
      }
    };
  }

  function genSumDiff() {
    const small = rand(8, 22);
    const diff = rand(4, 14);
    const big = small + diff;
    const sum = big + small;
    const askBig = Math.random() < 0.5;
    const ans = askBig ? big : small;
    const formula = askBig
      ? `(${sum} + ${diff}) ÷ 2 = ${big}`
      : `(${sum} - ${diff}) ÷ 2 = ${small}`;
    const opts = uniqOpts(ans, [askBig ? small : big, ans + 2, ans - 2, ans + 4]);
    return {
      t: 'c', subject: 'math', isOlympiad: true, tag: '📏 奥数·和差问题',
      q: `【奥数·和差问题】红狼和威龙一共有 ${sum} 枚勋章，红狼比威龙多 ${diff} 枚。请问${askBig ? '红狼' : '威龙'}有多少枚勋章？`,
      o: opts, a: String(ans),
      e: `用线段图思考：${formula}（枚）。口诀：大数 = (和 + 差) ÷ 2，小数 = (和 - 差) ÷ 2。`,
      anim: {
        title: '📏 和差问题 · 线段图大法',
        steps: [
          {
            visual: 'bars',
            data: { labelA: '红狼', labelB: '威龙', valA: big, valB: small, diff, sum, phase: 1 },
            caption: `第一步：画两条线段，红狼比威龙长出 ${diff} 枚，两条合起来一共 ${sum} 枚。`,
            say: `我们画两条线段，红狼比威龙多出来${diff}枚，两人的勋章合起来一共是${sum}枚。`
          },
          {
            visual: 'bars',
            data: { labelA: '红狼', labelB: '威龙', valA: big, valB: small, diff, sum, phase: 2, askBig },
            caption: askBig
              ? `第二步：给威龙补上 ${diff} 枚，两人就一样多！总数变成 ${sum} + ${diff} = ${sum + diff}。`
              : `第二步：把红狼多出的 ${diff} 枚先藏起来，两人就一样多！剩下 ${sum} - ${diff} = ${sum - diff}。`,
            say: askBig
              ? `给威龙补上${diff}枚，两人就一样多了，总数变成${sum + diff}枚，除以2就是红狼的数量！`
              : `把红狼多出的${diff}枚先藏起来，两人就一样多了，剩下${sum - diff}枚，除以2就是威龙的数量！`
          },
          {
            visual: 'formula',
            data: { lines: [`算式：${formula}（枚）`], rule: '💡 必背口诀：大数=(和+差)÷2，小数=(和-差)÷2' },
            caption: `答案是 ${ans} 枚！牢记和差口诀，一招通杀！`,
            say: `算出来答案是${ans}枚！记住口诀，大数等于和加差除以二，小数等于和减差除以二。`
          }
        ]
      }
    };
  }

  function genChickenRabbit() {
    const chickens = rand(2, 6);
    const rabbits = rand(2, 5);
    const heads = chickens + rabbits;
    const legs = chickens * 2 + rabbits * 4;
    const askRabbit = Math.random() < 0.5;
    const ans = askRabbit ? rabbits : chickens;
    const allChickenLegs = heads * 2;
    const extraLegs = legs - allChickenLegs;
    const opts = uniqOpts(ans, [askRabbit ? chickens : rabbits, ans + 1, ans - 1, ans + 2]);
    return {
      t: 'c', subject: 'math', isOlympiad: true, tag: '🐔 奥数·鸡兔同笼',
      q: `【奥数·鸡兔同笼】笼子里有鸡和兔共 ${heads} 只，数一数一共有 ${legs} 条腿。请问笼子里有几只${askRabbit ? '兔子' : '鸡'}？`,
      o: opts, a: String(ans),
      e: `假设全是鸡：${heads}×2=${allChickenLegs} 条腿，少了 ${legs}-${allChickenLegs}=${extraLegs} 条腿。每只兔比鸡多 2 条腿，所以兔有 ${extraLegs}÷2=${rabbits} 只，鸡有 ${heads}-${rabbits}=${chickens} 只。`,
      anim: {
        title: '🐔 鸡兔同笼 · 神奇假设法',
        steps: [
          {
            visual: 'chicken_rabbit',
            data: { heads, legs, allChickenLegs, extraLegs, rabbits, chickens, phase: 1 },
            caption: `第一步：吹声口哨，假设 ${heads} 只全都是鸡（每只 2 条腿），共有 ${heads} × 2 = ${allChickenLegs} 条腿。`,
            say: `我们用假设法！假设这${heads}只动物全都是鸡，每只两条腿，一共只有${allChickenLegs}条腿。`
          },
          {
            visual: 'chicken_rabbit',
            data: { heads, legs, allChickenLegs, extraLegs, rabbits, chickens, phase: 2 },
            caption: `第二步：实际有 ${legs} 条腿，多出 ${legs} - ${allChickenLegs} = ${extraLegs} 条腿！每把 1 只鸡换成兔就多 2 条腿。`,
            say: `可是题目说有${legs}条腿，比刚才多出了${extraLegs}条腿！因为每只兔子比鸡多2条腿。`
          },
          {
            visual: 'formula',
            data: {
              lines: [`兔子：${extraLegs} ÷ (4 - 2) = ${rabbits}（只）`, `小鸡：${heads} - ${rabbits} = ${chickens}（只）`],
              rule: '💡 假设法口诀：假设全是鸡，多腿除以二就是兔！'
            },
            caption: `所以有 ${rabbits} 只兔、${chickens} 只鸡，答案是 ${ans} 只！`,
            say: `用多出的${extraLegs}条腿除以2，立刻算出有${rabbits}只兔子，${chickens}只小鸡！记住口诀：假设全是鸡，多腿除以二就是兔！`
          }
        ]
      }
    };
  }

  function genCycle() {
    const colors = [
      { name: '红', hex: '#ef4444' },
      { name: '黄', hex: '#eab308' },
      { name: '蓝', hex: '#3b82f6' },
      { name: '绿', hex: '#22c55e' }
    ];
    const k = pick([3, 4]);
    const pattern = colors.slice(0, k);
    const pos = rand(14, 31);
    const groups = Math.floor(pos / k);
    const rem = pos % k;
    const ansObj = rem === 0 ? pattern[k - 1] : pattern[rem - 1];
    const pText = pattern.map(c => c.name).join('、');
    return {
      t: 'c', subject: 'math', isOlympiad: true, tag: '🔄 奥数·周期规律',
      q: `【奥数·周期问题】基地挂了一排彩旗，按「${pText}」的顺序循环排列，请问第 ${pos} 面彩旗是什么颜色？`,
      o: pattern.map(c => c.name + '色'), a: ansObj.name + '色',
      e: `每 ${k} 面为 1 组：${pos} ÷ ${k} = ${groups}（组）…… ${rem}（面）。${rem === 0 ? '正好整除，看每组最后 1 个，是' + ansObj.name + '色' : '余数是 ' + rem + '，看每组第 ' + rem + ' 个，是' + ansObj.name + '色'}！`,
      anim: {
        title: '🔄 周期规律 · 除法找余数',
        steps: [
          {
            visual: 'cycle',
            data: { pattern, pos, k, groups, rem, highlight: false },
            caption: `第一步：找循环周期！每 ${k} 面彩旗（${pText}）重复 1 次，所以周期 = ${k}。`,
            say: `先找出重复的规律，每${k}面彩旗为一组，依次是${pText}。`
          },
          {
            visual: 'cycle',
            data: { pattern, pos, k, groups, rem, highlight: true },
            caption: `第二步：用 ${pos} ÷ ${k} = ${groups} 组 …… 余 ${rem}。${rem === 0 ? '没有余数就看每组最后一个！' : '余数是 ' + rem + ' 就看每组第 ' + rem + ' 个！'}`,
            say: `用${pos}除以${k}，等于${groups}组余${rem}。${rem === 0 ? '正好整除没有余数，就看每组的最后一个' : '余数是' + rem + '，就看每组的第' + rem + '个'}，是${ansObj.name}色！`
          },
          {
            visual: 'formula',
            data: {
              lines: [`${pos} ÷ ${k} = ${groups}（组）…… ${rem}`, `答案：${ansObj.name}色`],
              rule: '💡 周期口诀：总数除以周期，有余看第几个，无余看最后一个！'
            },
            caption: `第 ${pos} 面彩旗是「${ansObj.name}色」！`,
            say: `记住口诀：总数除以周期，有余数看第几个，没余数看最后一个！`
          }
        ]
      }
    };
  }

  function genCleverCalc() {
    const a = pick([99, 199, 298, 98]);
    const b = rand(125, 365);
    const pad = a < 100 ? (100 - a) : (a < 200 ? (200 - a) : (300 - a));
    const roundA = a + pad;
    const ans = a + b;
    const opts = uniqOpts(ans, [ans + pad, ans - pad, ans + 10, ans - 10]);
    return {
      t: 'c', subject: 'math', isOlympiad: true, tag: '⚡ 奥数·巧算速算',
      q: `【奥数·巧算凑整】用最巧妙的方法口算：${a} + ${b} = ?`,
      o: opts, a: String(ans),
      e: `把 ${a} 看成整百数 ${roundA} - ${pad}，先算 ${roundA} + ${b} = ${roundA + b}，再减去多加的 ${pad}，得 ${ans}！`,
      anim: {
        title: '⚡ 巧算凑整 · 整百变身术',
        steps: [
          {
            visual: 'formula',
            data: { lines: [`原题：${a} + ${b}`, `发现：${a} 离整百数 ${roundA} 只差 ${pad}！`], rule: '凑整法：多加了多少，最后就要减回来' },
            caption: `第一步：观察发现 ${a} 非常接近整百数 ${roundA}（只差 ${pad}）。`,
            say: `硬算容易进位出错！你看${a}离整百数${roundA}只差${pad}。`
          },
          {
            visual: 'formula',
            data: { lines: [`先凑整：${roundA} + ${b} = ${roundA + b}`, `再还回去：${roundA + b} - ${pad} = ${ans}`], rule: `💡 答案 = ${ans}！多加必减，口算零失误！` },
            caption: `第二步：先算 ${roundA} + ${b} = ${roundA + b}，再减去多加的 ${pad}，秒出答案 ${ans}！`,
            say: `先把${a}变成${roundA}加上${b}等于${roundA + b}，再把刚才多加的${pad}减掉，答案就是${ans}！`
          }
        ]
      }
    };
  }

  function genReverse() {
    const start = rand(4, 12);
    const mul = pick([2, 3]);
    const add = rand(5, 15);
    const end = start * mul + add;
    const opts = uniqOpts(start, [start + 2, start - 2, start + 4, start + 1]);
    return {
      t: 'c', subject: 'math', isOlympiad: true, tag: '⏪ 奥数·倒推还原',
      q: `【奥数·还原问题】有一个神秘数字，先乘 ${mul}，再加上 ${add}，最后结果是 ${end}。这个神秘数字原来是多少？`,
      o: opts, a: String(start),
      e: `从结果倒着往回算：加变减、乘变除！先算 ${end} - ${add} = ${end - add}，再算 ${end - add} ÷ ${mul} = ${start}。`,
      anim: {
        title: '⏪ 还原问题 · 火车倒着开',
        steps: [
          {
            visual: 'flow',
            data: { start: '?', mul, add, mid: end - add, end, reverse: false },
            caption: `第一步：先按题目顺序画“正着开”的火车：？ → ×${mul} → +${add} → ${end}。`,
            say: `把题目画成一列小火车：神秘数字先乘${mul}，再加${add}，最后开到了${end}。`
          },
          {
            visual: 'flow',
            data: { start, mul, add, mid: end - add, end, reverse: true },
            caption: `第二步：让火车倒着开！加变减（${end} - ${add} = ${end - add}），乘变除（${end - add} ÷ ${mul} = ${start}）！`,
            say: `现在让小火车倒着开回来，加变减，乘变除！${end}减${add}等于${end - add}，再除以${mul}，答案就是${start}！`
          }
        ]
      }
    };
  }

  function genAge() {
    const kid = rand(7, 10);
    const diff = rand(24, 30);
    const dad = kid + diff;
    const years = rand(5, 12);
    const opts = uniqOpts(diff, [diff + years, diff - years, dad - years, diff + 2]);
    return {
      t: 'c', subject: 'math', isOlympiad: true, tag: '🎂 奥数·年龄问题',
      q: `【奥数·年龄问题】今年小羽 ${kid} 岁，爸爸 ${dad} 岁。请问 ${years} 年以后，爸爸比小羽大多少岁？`,
      o: opts, a: String(diff),
      e: `年龄差永远不变！今年爸爸比小羽大 ${dad} - ${kid} = ${diff} 岁，${years} 年后两人都长了 ${years} 岁，还是大 ${diff} 岁！`,
      anim: {
        title: '🎂 年龄问题 · 黄金铁律',
        steps: [
          {
            visual: 'bars',
            data: { labelA: '爸爸', labelB: '小羽', valA: dad, valB: kid, diff: '?', sum: dad + kid, phase: 1 },
            caption: `第一步：画两条线段表示今年爸爸 ${dad} 岁、小羽 ${kid} 岁，先想想两人今年相差几岁？`,
            say: `先画出线段图，今年爸爸${dad}岁，小羽${kid}岁。想一想，过了${years}年，爸爸和小羽是不是都同时长大了${years}岁？`
          },
          {
            visual: 'formula',
            data: {
              lines: [`${years} 年后：爸爸 ${dad + years} 岁，小羽 ${kid + years} 岁`, `还是相差：${dad + years} - ${kid + years} = ${diff}（岁）`],
              rule: '💡 黄金铁律：不管过多少年，两人的年龄差永远不变！'
            },
            caption: `不管过 ${years} 年还是 50 年，两人都同时长大，年龄差永远是 ${diff} 岁！`,
            say: `过了${years}年，爸爸和小羽都同时长了${years}岁，所以年龄差永远不变，还是大${diff}岁！`
          }
        ]
      }
    };
  }

  function genSegments() {
    const pts = pick([4, 5, 6]);
    const ans = pts * (pts - 1) / 2;
    const sumExpr = Array.from({ length: pts - 1 }, (_, i) => pts - 1 - i).join(' + ');
    const opts = uniqOpts(ans, [pts - 1, ans + 2, ans - 1, ans + 3]);
    return {
      t: 'c', subject: 'math', isOlympiad: true, tag: '📐 奥数·数线段',
      q: `【奥数·数图形】一条直线上依次标有 ${pts} 个点（A、B、C…），请问这条直线上最多可以数出多少条不同的线段？`,
      o: opts, a: String(ans),
      e: `打枪法数线段：从每个点往右连，共有 ${sumExpr} = ${ans}（条）！`,
      anim: {
        title: '📐 数线段 · 打枪法绝招',
        steps: [
          {
            visual: 'segments',
            data: { pts, showArcs: false },
            caption: `第一步：直线上共有 ${pts} 个点，共有 ${pts - 1} 段基本小线段。`,
            say: `直线上有${pts}个点，相邻两点之间共有${pts - 1}段基本小线段。`
          },
          {
            visual: 'segments',
            data: { pts, showArcs: true },
            caption: `第二步：用“打枪法”！从最左边的点依次往右打，连出 ${sumExpr} = ${ans} 条线段！`,
            say: `用打枪法从左往右数，第一枪打出${pts - 1}条，依次递减相加，${sumExpr}，一共是${ans}条线段！`
          },
          {
            visual: 'formula',
            data: { lines: [`算式：${sumExpr} = ${ans}（条）`], rule: '💡 绝招口诀：有 n 个点，就从 (n-1) 一直加到 1！' },
            caption: `答案是 ${ans} 条！不管是数线段、数角还是数三角形，全用这一招！`,
            say: `记住口诀：有几个点，就从比它少1的数一直加到1，答案是${ans}条！`
          }
        ]
      }
    };
  }

  const GENERATORS = [genTree, genSumDiff, genChickenRabbit, genCycle, genCleverCalc, genReverse, genAge, genSegments];

  BANK.olympiad = function (n) {
    const count = n || 6;
    const pool = GENERATORS.slice().sort(() => Math.random() - 0.5);
    const out = [];
    for (let i = 0; i < count; i++) {
      out.push(pool[i % pool.length]());
    }
    return out;
  };
})();

;
/* === js\bank\mega_chinese.js === */
/*
 * 小学 1~6 年级语文多出版社 + 黄冈小状元 / 53天天练 / 实验班提优 / 名校期末真题大题库
 * 每条格式：[pubCode, minG, maxG, q, options[], ansIdx, explain, sourceTag]
 */
(function () {
  window.MEGA_BANK_EXTRA = window.MEGA_BANK_EXTRA || { chinese: [], math: [], english: [], science: [] };
  var CH = [
    // ===== 统编版 / 人教版 (pep) =====
    ['pep',1,2,'下列词语中，加点字“瓜”的声母是哪一个？',['g','k','h','q'],0,'“西瓜”的“瓜”拼作 guā，声母是 g。','53天天练'],
    ['pep',1,2,'“问”字的笔顺规则是哪一项？',['先外后内','先里头后封口','从左到右','先中间后两边'],0,'“问”是半包围结构，先写外面的“门”，再写里面的“口”（先外后内）。','53天天练'],
    ['pep',1,2,'《静夜思》的作者是唐代哪位著名诗人？',['李白','杜甫','白居易','孟浩然'],0,'《静夜思》是唐代“诗仙”李白的名作。','同步期末卷'],
    ['pep',1,2,'“江南可采莲，莲叶何田田”描写的是什么季节的景色？',['夏天','春天','秋天','冬天'],0,'荷叶茂盛、采莲是夏季的典型画面。','黄冈小状元'],
    ['pep',1,2,'课文《雪地里的小画家》中，小鸭画的是什么？',['枫叶','竹叶','梅花','月牙'],0,'小鸡画竹叶，小狗画梅花，小鸭画枫叶，小马画月牙。','同步期末卷'],
    ['pep',1,2,'“危楼高百尺，手可摘星辰”中的“危”是什么意思？',['高','危险','害怕','古老'],0,'出自李白《夜宿山寺》，“危楼”指高楼，“危”是高的意思。','53天天练'],
    ['pep',1,2,'课文《要是你在野外迷了路》中，不属于大自然“天然指南针”的是？',['手机导航','太阳','北极星','沟渠里的积雪'],0,'太阳、北极星、大树和积雪都是天然指南针，手机导航是电子设备。','黄冈小状元'],
    ['pep',1,2,'“飞流直下三千尺，疑是银河落九天”描写的是哪座名山的瀑布？',['庐山','黄山','泰山','华山'],0,'出自李白《望庐山瀑布》，描写江西庐山瀑布的壮观。','名校期末真题'],
    ['pep',2,3,'下列加点字读音完全正确的一项是？',['假装(jiǎ) 手臂(bì) 几乎(jī)','鲜艳(xiān) 挨打(ái) 处理(chù)','处罚(chǔ) 血液(xuè) 晃眼(huàng)','稍息(shào) 中弹(zhòng) 答应(dā)'],0,'“处理”读 chǔ，“晃眼”读 huǎng，“稍息”读 shào，“答应”的“答”读 dā。B/C/A中只有第一项全对。','黄冈小状元'],
    ['pep',2,3,'下列词语书写完全正确的一项是？',['拔苗助长、绚丽多彩、百战百胜','粗粮、经力、四面八方','争奇斗艳、眼急手快、成群结队','穿戴、提心掉胆、面红耳赤'],0,'“经力”应为“经历”，“眼急手快”应为“眼疾手快”，“提心掉胆”应为“提心吊胆”。','黄冈小状元'],
    ['pep',2,3,'下列句子中，加点成语使用不恰当的一项是？',['森林里的小动物们百依百顺地在草地上玩耍。','公园里的花朵争奇斗艳，美丽极了。','上课铃响了，同学们争先恐后地跑进教室。','弟弟做事总是风风火火的。'],0,'“百依百顺”形容什么都顺从，不能用来形容小动物自由玩耍。','黄冈名卷'],
    ['pep',2,3,'“知有儿童挑促织，夜深篱落一灯明”中的“促织”指的是什么？',['蟋蟀','萤火虫','螳螂','蝴蝶'],0,'出自叶绍翁《夜书所见》，“促织”是蟋蟀的别称。','53天天练'],
    ['pep',2,3,'《总也倒不了的老屋》中，老屋最后听谁讲故事一直没有倒下？',['小蜘蛛','小猫','老母鸡','小松鼠'],0,'小蜘蛛一边织网捉虫，一边给老屋讲永远讲不完的故事。','同步单元测试'],
    ['pep',2,4,'“一年好景君须记，最是橙黄橘绿时”描写的是哪个季节？',['秋末初冬','早春','盛夏','寒冬腊月'],0,'橙子发黄、橘子青绿正是秋末初冬时节。','名校期末真题'],
    ['pep',2,4,'“萧萧梧叶送寒声，江上秋风动客情”表达了诗人怎样的情感？',['思念家乡','喜悦兴奋','骄傲自豪','愤怒不满'],0,'秋风梧叶勾起游子（客）浓浓的思乡之情。','黄冈小状元'],
    ['pep',3,4,'《司马光》一文中，“光持石击瓮破之”的“之”指的是什么？',['瓮（大水缸）','石头','落水的小孩','司马光自己'],0,'“击瓮破之”意思是用石头把大水缸砸破，“之”代指瓮。','实验班提优'],
    ['pep',3,4,'《灰雀》一课中，列宁没有直接责问小男孩，体现了他怎样的品质？',['尊重和爱护孩子，善于启发引导','不知道灰雀去哪了','忘记问男孩了','不关心灰雀'],0,'列宁通过自言自语保护了男孩的自尊心，引导他主动改错。','53天天练'],
    ['pep',3,5,'“水光潋滟晴方好，山色空蒙雨亦奇”赞美了西湖怎样的美？',['晴天和雨天各有各的美','只有晴天才好看','只有下雨才好看','冬天雪景最美'],0,'苏轼认为西湖晴天波光粼粼、雨天烟雨迷蒙，都很奇妙。','名校期末真题'],
    ['pep',3,5,'下列哪组词语中的“兴”读音相同？',['兴奋 — 兴办','高兴 — 兴旺','兴致 — 振兴','兴趣 — 兴建'],0,'“兴奋、兴办、兴旺、振兴、兴建”均读 xīng；“高兴、兴致、兴趣”读 xìng。','黄冈名卷'],
    ['pep',3,5,'“仁者爱人，有礼者敬人”出自哪部经典著作？',['《孟子》','《论语》','《墨子》','《荀子》'],0,'出自《孟子·离娄下》，意为仁爱的人爱别人，有礼貌的人尊敬别人。','同步期末卷'],
    ['pep',4,6,'《观潮》一课中，钱塘江大潮被天下人称为什么？',['天下奇观','人间仙境','山水甲天下','世外桃源'],0,'课文开篇点题：“钱塘江大潮，自古以来被称为天下奇观。”','53天天练'],
    ['pep',4,6,'“横看成岭侧成峰，远近高低各不同”蕴含了什么哲理？',['看问题角度不同，结果也不同','庐山非常高大','爬山要带地图','画画要画侧面'],0,'出自苏轼《题西林壁》，告诉我们看事情要全面，不能片面。','黄冈小状元'],
    ['pep',4,6,'“莫愁前路无知己，天下谁人不识君”的作者是？',['高适','王昌龄','岑参','王之涣'],0,'出自唐代边塞诗人高适《别董大》，是一首豪迈的送别诗。','名校期末真题'],
    ['pep',4,6,'下列神话人物与故事搭配错误的是？',['精卫 — 开天辟地','盘古 — 开天辟地','女娲 — 炼石补天','普罗米修斯 — 盗取天火'],0,'精卫对应的神话是“精卫填海”，开天辟地的是盘古。','53天天练'],
    ['pep',4,6,'“秦时明月汉时关，万里长征人未还”中的“飞将”指的是？',['李广','岳飞','霍去病','卫青'],0,'“但使龙城飞将在”中的飞将指汉代名将李广。','黄冈名卷'],
    ['pep',5,6,'下列词语中，加点字字音和字形完全正确的一项是？',['徘徊(huái) 刹(chà)那间 技高一筹','冕甸 瞭望哨 悬崖峭壁','剥(bāo)皮 怒气冲冲 迫不急待','蜷(juǎn)曲 抑扬顿挫 再接再厉'],0,'“冕甸”应为“缅甸”，“迫不急待”应为“迫不及待”，“蜷曲”读 quán。','实验班提优'],
    ['pep',5,6,'《草船借箭》选自我国哪部古典四大名著？',['《三国演义》','《水浒传》','《西游记》','《红楼梦》'],0,'《草船借箭》出自罗贯中《三国演义》，展现了诸葛亮的神机妙算。','同步期末卷'],
    ['pep',5,6,'“王师北定中原日，家祭无忘告乃翁”表达了陆游怎样的情怀？',['至死不忘收复失地的爱国情怀','对风景的喜爱','对朋友的思念','对隐居生活的向往'],0,'出自南宋陆游绝笔诗《示儿》，满怀深沉的爱国热情。','黄冈小状元'],
    ['pep',5,6,'《少年中国说》的作者是近代著名思想家？',['梁启超','鲁迅','冰心','巴金'],0,'“少年智则国智，少年强则国强”出自梁启超《少年中国说》。','名校期末真题'],
    ['pep',5,6,'“死去元知万事空”中的“元”是什么意思？',['本来、原本','第一','开始','元朝'],0,'“元”通“原”，意为本来就知道。','53天天练'],

    // ===== 北师大版 (bsd) =====
    ['bsd',1,3,'下列汉字中，部首是“木”且与树木有关的是？',['松、柏、枫','河、江、湖','烧、烤、炒','铁、铜、钢'],0,'木字旁的字大多与树木或木制品有关。','北师大同步卷'],
    ['bsd',1,3,'“床前明月光，疑是地上霜”中的“疑”是什么意思？',['好像、以为','怀疑别人','疑问','一定'],0,'“疑”在这里是“好像、以为”的意思，表现月光皎洁如霜。','北师大同步卷'],
    ['bsd',2,4,'下列词语中，全部是描写人物心情的一项是？',['开心、焦急、兴奋','奔跑、跳跃、歌唱','雪白、火红、蔚蓝','宽阔、高大、平坦'],0,'开心、焦急、兴奋都是描写心理情绪的词语。','53天天练'],
    ['bsd',2,4,'“不知细叶谁裁出，二月春风似剪刀”运用了哪种修辞手法？',['比喻和设问','排比和夸张','反问和拟人','对偶和反复'],0,'先自问自答（设问），再把春风比作剪刀（比喻）。','黄冈小状元'],
    ['bsd',2,4,'下列哪句名言是劝诫我们要“虚心学习”的？',['三人行，必有我师焉','谁言寸草心，报得三春晖','海内存知己，天涯若比邻','大漠孤烟直，长河落日圆'],0,'出自《论语》，意思是几个人同行，其中一定有值得我学习的人。','北师大期末卷'],
    ['bsd',2,5,'把“小鸟在树上叫”改写得更生动（拟人句），最恰当的是？',['小鸟在树枝上欢快地唱着歌。','小鸟在树上很大声地叫。','一只红色的小鸟在树上。','树上有三只小鸟在叫。'],0,'赋予小鸟“欢快唱歌”的人类行为，生动形象。','北师大同步卷'],
    ['bsd',3,5,'“千磨万击还坚劲，任尔东西南北风”赞美的是哪种植物？',['竹子','梅花','菊花','荷花'],0,'出自郑燮《竹石》，歌颂竹子扎根岩石、坚韧不拔的精神。','黄冈名卷'],
    ['bsd',3,5,'下列病句修改最准确的一项是：原句“昨天傍晚下了一夜的大雨。”',['昨天晚上下了一夜的大雨。','昨天傍晚下了一场夜晚的大雨。','昨天傍晚的大雨下了一夜。','傍晚昨天一直下大雨。'],0,'“傍晚”和“一夜”时间前后矛盾，应把“傍晚”改为“晚上”或删去“一夜”。','实验班提优'],
    ['bsd',3,6,'“春蚕到死丝方尽，蜡炬成灰泪始干”常用来赞美哪类人？',['无私奉献的老师','勇敢的士兵','勤劳的农民','技艺高超的画家'],0,'李商隐的这句千古名句如今常用来赞美默默奉献的人民教师。','北师大期末卷'],
    ['bsd',3,6,'“读书百遍，其义自见”中的“见”读音和意思分别是？',['xiàn，显现、明白','jiàn，看见','jiàn，见面','xiàn，现在'],0,'此处“见”通“现”，读 xiàn，意思是道理自然就会显现明白。','黄冈小状元'],
    ['bsd',4,6,'下列词语中，感情色彩与其它三个不同的是？',['足智多谋（褒义）与诡计多端（贬义）— 选贬义：诡计多端','神机妙算','呕心沥血','拾金不昧'],0,'“诡计多端”是贬义词，其余三个都是褒义词。','实验班提优'],
    ['bsd',4,6,'“落红不是无情物，化作春泥更护花”中的“落红”指的是？',['落花','夕阳','红叶','红霞'],0,'出自龚自珍《己亥杂诗》，“落红”指凋落的花瓣。','北师大期末卷'],
    ['bsd',4,6,'下列关联词使用最恰当的一句是？',['虽然天气很冷，但是同学们依然坚持晨跑。','因为天气很冷，所以同学们坚持晨跑。','如果天气很冷，就同学们坚持晨跑。','只要天气很冷，才同学们坚持晨跑。'],0,'“天气冷”和“坚持晨跑”是转折关系，应使用“虽然……但是……”。','53天天练'],
    ['bsd',5,6,'“业精于勤，荒于嬉”的作者是唐宋八大家之一的？',['韩愈','柳宗元','欧阳修','苏轼'],0,'出自韩愈《进学解》，勉励人们勤奋治学，不可贪玩荒废。','黄冈名卷'],

    // ===== 苏教版 (sjb) =====
    ['sjb',1,3,'“春眠不觉晓，处处闻啼鸟”中的“晓”指的是？',['天刚亮、早晨','知道','小路','夜晚'],0,'出自孟浩然《春晓》，“晓”指天刚亮的时候。','苏教同步卷'],
    ['sjb',1,3,'下列词语中，属于“AABB”式叠词的是？',['高高兴兴、明明白白','金黄金黄、雪白雪白','讨论讨论、商量商量','得意洋洋、白发苍苍'],0,'AABB 式指前两字相同、后两字相同。','苏教同步卷'],
    ['sjb',2,4,'“小荷才露尖尖角，早有蜻蜓立上头”描写的是什么时候的景色？',['初夏','早春','深秋','隆冬'],0,'出自杨万里《小池》，细腻捕捉了初夏荷塘的生机。','53天天练'],
    ['sjb',2,4,'下列哪个成语用来形容“说话或写文章非常流畅、有条理”？',['出口成章','张口结舌','支支吾吾','哑口无言'],0,'“出口成章”形容文思敏捷、口才出众。','苏教期末卷'],
    ['sjb',2,5,'“姑苏城外寒山寺，夜半钟声到客船”中的“姑苏”是今天哪座城市？',['苏州','杭州','南京','扬州'],0,'出自张继《枫桥夜泊》，姑苏是江苏苏州的古称。','黄冈小状元'],
    ['sjb',3,5,'“每逢佳节倍思亲”中的“佳节”在诗中具体指哪个传统节日？',['重阳节','中秋节','春节','端午节'],0,'出自王维《九月九日忆山东兄弟》，农历九月初九是重阳节。','苏教期末卷'],
    ['sjb',3,5,'下列句子中，属于“反问句”的是哪一句？',['这么简单的道理，难道你还不懂吗？','你今天写完数学作业了吗？','请问去图书馆怎么走？','今天的晚霞真美啊！'],0,'反问句用疑问的语气表达确定的意思（意思是你应该懂），不需要回答。','黄冈名卷'],
    ['sjb',3,6,'《三顾茅庐》讲的是谁三次亲自去隆中拜访诸葛亮的故事？',['刘备','曹操','孙权','周瑜'],0,'刘备诚心诚意三次拜访诸葛亮，终得良才相助。','苏教同步卷'],
    ['sjb',3,6,'“风声雨声读书声声声入耳”的下联是？',['家事国事天下事事事关心','世事洞明皆学问','一寸光阴一寸金','海阔凭鱼跃'],0,'明代顾宪成题于东林书院的名联，提倡读书人要心怀家国天下。','名校期末真题'],
    ['sjb',4,6,'“劝君更尽一杯酒，西出阳关无故人”的作者是？',['王维','李白','杜牧','白居易'],0,'出自王维《送元二使安西》，表达对远行友人的深深不舍。','苏教期末卷'],
    ['sjb',4,6,'下列标点中，破折号表示“解释说明”的一项是？',['我国的四大发明——造纸术、印刷术、指南针、火药闻名世界。','“呜——”火车开动了。','他喊道：“救命啊——”','今天天气真好——不过听说晚上要下雨。'],0,'第一句破折号后面的内容具体解释了什么是“四大发明”。','实验班提优'],
    ['sjb',5,6,'“但愿人长久，千里共婵娟”中的“婵娟”指代什么？',['月亮','太阳','星星','花朵'],0,'出自苏轼《水调歌头》，以“婵娟”指代明月，寄托中秋祝福。','黄冈小状元'],

    // ===== 冀教版 (jj) =====
    ['jj',1,3,'“谁知盘中餐，粒粒皆辛苦”告诉我们要养成什么好习惯？',['爱惜粮食、绝不浪费','多吃零食','挑食偏食','晚睡晚起'],0,'出自李绅《悯农》，提醒我们每一粒粮食都来之不易。','冀教同步卷'],
    ['jj',1,3,'下列汉字中，按音序查字法应该先查大写字母“L”的是？',['蓝(lán)','南(nán)','男(nán)','难(nán)'],0,'“蓝”声母是 l，音序为 L；其余三个声母都是 n，音序为 N。','冀教同步卷'],
    ['jj',2,4,'“儿童散学归来早，忙趁东风放纸鸢”中的“纸鸢”是什么？',['风筝','纸飞机','灯笼','折纸船'],0,'出自高鼎《村居》，“纸鸢”是古代对风筝的称呼。','53天天练'],
    ['jj',2,4,'“日出江花红胜火，春来江水绿如蓝”出自白居易的哪首词？',['《忆江南》','《赋得古原草送别》','《池上》','《暮江吟》'],0,'《忆江南》生动描绘了江南春天的绚丽色彩。','冀教期末卷'],
    ['jj',2,5,'下列词语中，不是描写“春天”景色的一项是？',['银装素裹','春暖花开','鸟语花香','万物复苏'],0,'“银装素裹”描写的是冬天白雪皑皑的景象。','黄冈小状元'],
    ['jj',3,5,'“海内存知己，天涯若比邻”表达的是哪种情感？',['真挚深厚的友情','思念家乡','赞美山水','热爱劳动'],0,'出自王勃《送杜少府之任蜀州》，只要有真知己，远隔天涯也如近邻。','冀教期末卷'],
    ['jj',3,5,'把“这幅画画得真美”改成感叹句，最恰当的是？',['这幅画画得真美啊！','这幅画画得美吗？','这幅画难道不美吗？','请看这幅画。'],0,'感叹句带有强烈赞叹语气，句末用感叹号。','冀教同步卷'],
    ['jj',3,6,'“老吾老，以及人之老；幼吾幼，以及人之幼”倡导的是什么美德？',['尊老爱幼','诚实守信','勤俭节约','勇往直前'],0,'出自《孟子》，提倡像敬爱自家老人孩子一样关爱全社会的老人与孩子。','名校期末真题'],
    ['jj',4,6,'“粉骨碎身浑不怕，要留清白在人间”咏叹的是什么事物？',['石灰','梅花','青松','莲花'],0,'出自明代于谦《石灰吟》，托物言志，表达坚守高洁情操的决心。','黄冈名卷'],
    ['jj',4,6,'下列句子没有语病的一项是？',['通过这次活动，我明白了许多道理。','通过这次活动，使我明白了许多道理。','我断定他大概明天会来。','菜园里种着西红柿、黄瓜、西瓜和蔬菜。'],0,'第二句缺主语，第三句“断定”与“大概”矛盾，第四句“蔬菜”包含前面作物不能并列。','实验班提优'],
    ['jj',5,6,'“至今思项羽，不肯过江东”的作者是宋代哪位著名女词人？',['李清照','辛弃疾','苏轼','柳永'],0,'出自李清照《夏日绝句》，气势豪迈。','冀教期末卷'],

    // ===== 全国通用 / 黄冈小状元 / 名校期末真题 (general) =====
    ['general',1,3,'汉字“休”由“亻”和“木”组成，表示人靠在树旁，它的造字法是？',['会意字','象形字','形声字','指事字'],0,'两个部件合起来表达新意思，属于会意字。','黄冈小状元'],
    ['general',1,3,'下列哪组字是“形近字”？',['晴 — 睛','大 — 小','高 — 矮','快 — 慢'],0,'“晴”和“睛”字形相近、部首不同，属于形近字。','53天天练'],
    ['general',2,4,'“一年之计在于春，一日之计在于晨”告诉我们要？',['珍惜时间，及早做好打算','春天去春游','早上多睡觉','冬天不用学习'],0,'提醒我们要抓住清晨和春季的宝贵时光努力奋进。','黄冈小状元'],
    ['general',2,4,'成语“井底之蛙”用来比喻什么样的人？',['见识短浅、自以为是的人','游泳技术很好的人','喜欢唱歌的人','住在乡村的人'],0,'青蛙坐在井底只看到井口大的天，比喻眼界狭窄。','名校期末真题'],
    ['general',2,5,'我国传统节日按时间先后顺序排列正确的一组是？',['春节 → 清明节 → 端午节 → 中秋节','春节 → 端午节 → 清明节 → 中秋节','清明节 → 春节 → 中秋节 → 端午节','端午节 → 春节 → 中秋节 → 清明节'],0,'农历正月春节、阳历4月清明、农历五月初五端午、八月十五中秋。','53天天练'],
    ['general',2,5,'“文房四宝”指的是哪四样传统书写工具？',['笔、墨、纸、砚','琴、棋、书、画','梅、兰、竹、菊','风、花、雪、月'],0,'湖笔、徽墨、宣纸、端砚合称“文房四宝”。','黄冈名卷'],
    ['general',3,5,'下列诗句中，不是描写“秋天”的一项是？',['接天莲叶无穷碧，映日荷花别样红','停车坐爱枫林晚，霜叶红于二月花','空山新雨后，天气晚来秋','湖光秋月两相和，潭面无风镜未磨'],0,'荷花盛开描写的是西湖六月的盛夏风光。','实验班提优'],
    ['general',3,5,'“岁寒三友”指的是哪三种耐寒植物？',['松、竹、梅','梅、兰、竹','松、柏、柳','菊、荷、桂'],0,'松、竹经冬不凋，梅花迎寒绽放，合称“岁寒三友”。','名校期末真题'],
    ['general',3,6,'成语“囊萤映雪”讲述的是古人什么故事？',['家境贫寒仍刻苦夜读','冬天堆雪人玩耍','捉萤火虫当宠物','在雪地里迷路'],0,'车胤囊萤、孙康映雪，都是古代勤奋苦学的典故。','黄冈小状元'],
    ['general',3,6,'我国第一部诗歌总集是？',['《诗经》','《楚辞》','《唐诗三百首》','《论语》'],0,'《诗经》收录了西周至春秋时期的诗歌 305 篇，是我国最早的诗歌总集。','实验班提优'],
    ['general',4,6,'“初唐四杰”不包括下列哪位诗人？',['李白','王勃','杨炯','骆宾王'],0,'初唐四杰是王勃、杨炯、卢照邻、骆宾王；李白是盛唐诗人。','黄冈名卷'],
    ['general',4,6,'下列人物与《西游记》故事不符的是？',['武松 — 景阳冈打虎','孙悟空 — 三打白骨精','猪八戒 — 高老庄招亲','唐僧 — 西天取经'],0,'武松打虎出自《水浒传》，不是《西游记》。','名校期末真题'],
    ['general',4,6,'“敏而好学，不耻下问”中的“不耻下问”是什么意思？',['不以向地位或学问不如自己的人请教为耻','不敢问老师问题','只问下面一页的题','随便问别人问题'],0,'出自《论语》，赞扬谦虚好学的态度。','53天天练'],
    ['general',5,6,'“先天下之忧而忧，后天下之乐而乐”出自范仲淹的哪篇名作？',['《岳阳楼记》','《醉翁亭记》','《桃花源记》','《陋室铭》'],0,'出自北宋范仲淹《岳阳楼记》，体现博大的济世情怀。','名校期末真题'],
    ['general',5,6,'下列年龄称谓按从小到大排列正确的是？',['豆蔻 → 弱冠 → 而立 → 不惑','弱冠 → 豆蔻 → 不惑 → 而立','而立 → 弱冠 → 不惑 → 豆蔻','不惑 → 而立 → 弱冠 → 豆蔻'],0,'豆蔻指女子十三四岁，弱冠20岁，而立30岁，不惑40岁。','实验班提优']
  ];
  for (var i = 0; i < CH.length; i++) window.MEGA_BANK_EXTRA.chinese.push(CH[i]);
})();

;
/* === js\bank\mega_math.js === */
/*
 * 小学 1~6 年级数学多出版社 + 黄冈小状元 / 53天天练 / 实验班提优 / 名校期末真题大题库
 * 每条格式：[pubCode, minG, maxG, q, options[], ansIdx, explain, sourceTag]
 */
(function () {
  window.MEGA_BANK_EXTRA = window.MEGA_BANK_EXTRA || { chinese: [], math: [], english: [], science: [] };
  var MA = [
    // ===== 人教版 (pep) =====
    ['pep',1,2,'与 14 - 6 得数相同的算式是哪一个？',['11 - 3','12 - 5','13 - 4','15 - 8'],0,'14 - 6 = 8，11 - 3 = 8；其余分别得 7、9、7。','53天天练'],
    ['pep',1,2,'小明有 15 本故事书，小红有 7 本，小明比小红多几本？',['8 本','7 本','9 本','22 本'],0,'求多多少用减法：15 - 7 = 8 本。','53天天练'],
    ['pep',1,2,'一个两位数，从右边起第一位是 4，第二位是 1，这个数写作？',['14','41','44','11'],0,'从右边起第一位是个位(4)，第二位是十位(1)，所以是 14。','黄冈小状元'],
    ['pep',1,2,'1 元钱可以换几张 2 角的人民币？',['5 张','2 张','4 张','10 张'],0,'1 元 = 10 角，10 ÷ 2 = 5 张。','同步期末卷'],
    ['pep',2,3,'下列运动现象中，属于“旋转”的是哪一项？',['钟表指针的走动','升国旗时国旗上升','拉开课桌抽屉','电梯垂直上升'],0,'钟表指针绕中心点做圆周运动，属于旋转；其余都是平移。','黄冈小状元'],
    ['pep',2,4,'把一个正方形剪成两个完全相同的长方形，两个长方形周长之和与原正方形周长相比？',['更长了','相等','更短了','无法确定'],0,'剪开后多出了两条切口边，所以周长之和比原来增加了 2 条边长，更长了！','黄冈小状元'],
    ['pep',2,4,'下面算式中，积的中间有 0 的是哪一个？',['203 × 3','105 × 4','350 × 4','211 × 5'],0,'203 × 3 = 609（十位是0）；105×4=420（末尾是0），350×4=1400，211×5=1055。','黄冈名卷'],
    ['pep',2,4,'某超市早上 8:30 开门，晚上 9:30 关门，一天营业多长时间？',['13 小时','12 小时','11 小时','14 小时'],0,'晚上 9:30 即 21:30，21:30 - 8:30 = 13 小时。','黄冈小状元'],
    ['pep',2,4,'用两个长 8 厘米、宽 4 厘米的长方形拼成一个正方形，这个正方形周长是多少？',['32 厘米','24 厘米','48 厘米','40 厘米'],0,'拼成的正方形边长为 8 厘米，周长 = 8 × 4 = 32 厘米。','名校期末真题'],
    ['pep',3,5,'三位数除以一位数，商可能是几位数？',['两位数或三位数','一定是三位数','一定是两位数','一位数或两位数'],0,'百位够除商三位数，百位不够除看前两位商两位数。','53天天练'],
    ['pep',3,5,'面积是 1 平方米的正方形，可以剪成多少个面积是 1 平方分米的小正方形？',['100 个','10 个','1000 个','50 个'],0,'1 平方米 = 100 平方分米。','同步期末卷'],
    ['pep',3,5,'把 1 米平均分成 10 份，其中的 3 份用小数表示是多少米？',['0.3 米','0.03 米','3 米','3.1 米'],0,'1 米的十分之三就是 0.3 米。','53天天练'],
    ['pep',4,6,'把一个 30° 的角放在 10 倍放大镜下看，看到的角是多少度？',['30°','300°','60°','无法确定'],0,'角的大小只与两边张开程度有关，放大镜不会改变角的度数！','黄冈小状元'],
    ['pep',4,6,'由 5 个千万、5 个万和 5 个百组成的数，省略万位后面的尾数约是？',['5005 万','5006 万','5050 万','5000 万'],0,'准确数是 50050500，千位是 0 四舍，约是 5005 万。','实验班提优'],
    ['pep',4,6,'计算 25 × 32 × 125 最简便的转化方法是？',['(25 × 4) × (8 × 125)','(25 × 125) × 32','25 × 8 + 125 × 4','25 × 30 + 25 × 2'],0,'把 32 拆成 4×8，利用 25×4=100、8×125=1000 口算得 100000。','实验班提优'],
    ['pep',4,6,'一个三角形中，最多有几个钝角？',['1 个','2 个','3 个','0 个'],0,'三角形内角和是 180°，而一个钝角就大于 90°，所以最多只有 1 个钝角。','黄冈名卷'],
    ['pep',5,6,'把一个圆柱削成一个最大的圆锥，削去部分的体积是原圆柱体积的几分之几？',['2/3','1/3','1/2','3/4'],0,'等底等高圆锥体积是圆柱的 1/3，削去部分占 1 - 1/3 = 2/3。','实验班提优'],
    ['pep',5,6,'一个平行四边形和一个三角形等底等高，如果三角形面积是 18 平方厘米，平行四边形面积是？',['36 平方厘米','9 平方厘米','18 平方厘米','27 平方厘米'],0,'等底等高的平行四边形面积是三角形的 2 倍，18 × 2 = 36。','名校期末真题'],
    ['pep',5,6,'下列数中，既是 2 的倍数又是 3 和 5 的倍数的是？',['30','25','45','20'],0,'同时是 2、3、5 的倍数，个位必须是 0 且各位数字之和是 3 的倍数。','53天天练'],
    ['pep',5,6,'圆的半径扩大到原来的 3 倍，它的面积扩大到原来的几倍？',['9 倍','3 倍','6 倍','12 倍'],0,'圆的面积 S = πr²，半径扩大 3 倍，面积扩大 3×3 = 9 倍。','黄冈名卷'],

    // ===== 北师大版 (bsd) =====
    ['bsd',1,3,'淘气有 20 元，买了一支 6 元的钢笔和一个 8 元的文具盒，还剩多少元？',['6 元','14 元','8 元','12 元'],0,'20 - 6 - 8 = 6 元，或 20 - (6 + 8) = 6 元。','北师大同步卷'],
    ['bsd',2,4,'学校买 4 套《百科全书》，每套 198 元，带 800 元够吗？',['够，因为 198 < 200，实际花费小于 800 元','不够，实际超过 800 元','刚好一分不剩','无法估算'],0,'把 198 估大成 200，4×200=800，实际单价更小所以一定够。','北师大易错题'],
    ['bsd',2,4,'长方形长 8 厘米、宽 4 厘米，长扩大到 2 倍、宽不变，新周长比原来增加了多少厘米？',['16 厘米','8 厘米','24 厘米','32 厘米'],0,'原周长 (8+4)×2=24，新长 16，新周长 (16+4)×2=40，增加了 40-24=16 厘米。','北师大易错题'],
    ['bsd',2,4,'下面算式中，去掉小括号后运算结果不变的是？',['(36 + 24) - 15','(36 + 24) ÷ 6','72 ÷ (8 + 1)','5 × (4 + 3)'],0,'同级加减法从左往右算，去掉括号仍先算 36+24，结果不变。','53天天练'],
    ['bsd',2,4,'250 × 4 的积的末尾一共有几个 0？',['3 个','1 个','2 个','4 个'],0,'250 × 4 = 1000，末尾有 3 个 0，极易错选成 1 个或 2 个！','北师大期末卷'],
    ['bsd',3,5,'奇思从家到学校有 3 条路，从学校到少年宫有 4 条路，他从家经学校去少年宫共有几种走法？',['12 种','7 种','9 种','6 种'],0,'乘法原理（搭配问题）：3 × 4 = 12 种走法。','北师大同步卷'],
    ['bsd',3,5,'用 0、2、5、8 四个数字组成一个最接近 5000 的四位数是？',['5028','5208','2850','5082'],0,'5028 与 5000 只相差 28，是最接近的。','黄冈小状元'],
    ['bsd',3,6,'笑笑的储蓄罐里有 1.5 元，妈妈又给了她 2.8 元，她现在一共有多少元？',['4.3 元','3.3 元','4.13 元','3.13 元'],0,'小数加法小数点对齐：1.5 + 2.8 = 4.3 元。','北师大同步卷'],
    ['bsd',4,6,'把 0.35 扩大到原来的 100 倍，再把小数点向左移动一位，结果是？',['3.5','35','0.35','350'],0,'0.35 × 100 = 35，小数点左移一位除以 10 得 3.5。','北师大期末卷'],
    ['bsd',4,6,'下面哪一组长度的小棒可以围成一个三角形？（单位：厘米）',['4、5、7','2、3、5','3、4、8','1、2、4'],0,'三角形任意两边之和必须大于第三边：4+5 > 7 成立，其余均不满足。','黄冈名卷'],
    ['bsd',5,6,'质数（素数）中，唯一的偶数是哪一个？',['2','0','4','1'],0,'2 只有 1 和它本身两个因数，且是偶数，是所有质数中唯一的偶数。','实验班提优'],
    ['bsd',5,6,'把 3 米长的绳子平均剪成 5 段，每段占全长的几分之几？',['1/5','3/5','1/3','5/3'],0,'问“占全长的几分之几”把全长看作单位 1，平均分 5 段每段占 1/5（注意区分每段长 3/5 米）。','北师大易错题'],

    // ===== 苏教版 (sjb) =====
    ['sjb',1,3,'把 12 个苹果平均分给 3 个小朋友，正确列式是？',['12 ÷ 3 = 4','12 - 3 = 9','3 × 4 = 12','12 + 3 = 15'],0,'平均分用除法，总数÷份数=每份数。','苏教同步卷'],
    ['sjb',1,3,'面向南面站立时，你的后面是什么方向？',['北面','东面','西面','南面'],0,'方向歌诀：上北下南左西右东，南与北相对。','苏教同步卷'],
    ['sjb',2,4,'下列年份中，是闰年但又不是整百年份的是？',['2024 年','1900 年','2000 年','2100 年'],0,'普通年份能被 4 整除为闰年（2024÷4=506）；1900/2100 不是 400 的倍数是平年；2000 是整百年闰年。','苏教易错题'],
    ['sjb',2,4,'下面哪个角比直角小？',['锐角','钝角','平角','周角'],0,'锐角 < 90°（直角） < 钝角 < 180°（平角）。','53天天练'],
    ['sjb',2,4,'一个鸡蛋大约重多少？',['50 克','50 千克','5 克','500 克'],0,'生活中一个普通鸡蛋大约重 50 克，10 个鸡蛋约 500 克（1 斤）。','苏教期末卷'],
    ['sjb',3,5,'两位数乘两位数，积最大是几位数？',['四位数','三位数','五位数','两位数'],0,'99 × 99 = 9801，是四位数；最小是 10×10=100（三位数）。','苏教同步卷'],
    ['sjb',3,5,'一桶水大约重 10 千克，多少桶这样的水大约重 1 吨？',['100 桶','10 桶','1000 桶','50 桶'],0,'1 吨 = 1000 千克，1000 ÷ 10 = 100 桶。','黄冈小状元'],
    ['sjb',4,6,'同一平面内，直线 a 垂直于直线 b，直线 b 垂直于直线 c，那么直线 a 和直线 c 的关系是？',['互相平行','互相垂直','相交但不垂直','重合'],0,'同一平面内垂直于同一条直线的两条直线互相平行。','苏教易错题'],
    ['sjb',4,6,'容器“升”与“毫升”的换算中，3 升 50 毫升等于多少毫升？',['3050 毫升','350 毫升','3500 毫升','3005 毫升'],0,'1 升 = 1000 毫升，3 升 50 毫升 = 3000 + 50 = 3050 毫升。','苏教期末卷'],
    ['sjb',5,6,'甲乙两地实际距离 120 千米，在比例尺 1:2000000 的地图上应画多少厘米？',['6 厘米','60 厘米','0.6 厘米','12 厘米'],0,'120 千米 = 12000000 厘米，12000000 ÷ 2000000 = 6 厘米。','实验班提优'],

    // ===== 冀教版 (jj) =====
    ['jj',1,3,'一个数从右边起，第三位是什么位？',['百位','十位','千位','个位'],0,'数位顺序从右向左依次是：个位、十位、百位、千位、万位。','冀教同步卷'],
    ['jj',2,4,'在有余数的除法 □ ÷ 6 = 8 …… △ 中，被除数 □ 最大是多少？',['53','48','54','52'],0,'余数 △ 最大是 5，所以被除数最大 = 6 × 8 + 5 = 53。','冀教期末卷'],
    ['jj',2,4,'下列图形中，对称轴条数最多的是？',['圆','正方形','长方形','等边三角形'],0,'圆有无数条对称轴，正方形 4 条，等边三角形 3 条，长方形 2 条。','53天天练'],
    ['jj',2,4,'一个数除以 8 商 12 余 3，这个数是多少？',['99','96','93','101'],0,'被除数 = 除数 × 商 + 余数 = 8 × 12 + 3 = 99。','冀教同步卷'],
    ['jj',3,5,'把 180 本书平均分给 6 个班，每个班分到多少本？',['30 本','20 本','36 本','40 本'],0,'180 ÷ 6 = 30 本。','冀教同步卷'],
    ['jj',3,5,'一个正方形花坛的周长是 36 米，它的面积是多少平方米？',['81 平方米','36 平方米','144 平方米','72 平方米'],0,'先求边长 36 ÷ 4 = 9 米，再求面积 9 × 9 = 81 平方米。','黄冈小状元'],
    ['jj',4,6,'过直线外一点，可以画几条直线与已知直线平行？',['1 条','2 条','无数条','0 条'],0,'平行公理：过直线外一点有且只有一条直线与已知直线平行。','冀教期末卷'],
    ['jj',4,6,'同时能被 2 和 5 整除的数，它的个位数字一定是？',['0','5','2','偶数'],0,'2 的倍数个位是偶数，5 的倍数个位是 0 或 5，公共部分个位必为 0。','冀教同步卷'],
    ['jj',5,6,'把 20 克盐溶解在 80 克水中，盐水的含盐率是多少？',['20%','25%','80%','15%'],0,'盐水总重 = 20 + 80 = 100 克，含盐率 = 20 ÷ 100 = 20%（极易错算成 20÷80=25%）。','实验班提优'],

    // ===== 全国通用 / 黄冈 / 奥数思维提优 (general) =====
    ['general',2,4,'一根木头要锯成 5 段，每锯一次需要 3 分钟，一共需要多少分钟？',['12 分钟','15 分钟','18 分钟','9 分钟'],0,'锯成 5 段只需要锯 5 - 1 = 4 次，4 × 3 = 12 分钟！','黄冈小状元'],
    ['general',2,4,'小朋友排队做操，从前往后数小明排第 6，从后往前数小明排第 5，这排一共有多少人？',['10 人','11 人','9 人','12 人'],0,'小明被数了两次，6 + 5 - 1 = 10 人。','53天天练'],
    ['general',2,5,'从 1 楼走到 4 楼用了 18 秒，照这样速度从 1 楼走到 7 楼需要多少秒？',['36 秒','42 秒','31.5 秒','30 秒'],0,'1楼到4楼走 3 层楼梯，每层 18÷3=6 秒；1楼到7楼走 6 层，6×6=36 秒。','黄冈名卷'],
    ['general',3,5,'鸡和兔关在同一个笼子里，共有 10 个头、28 条腿，笼子里有几只兔子？',['4 只','6 只','5 只','3 只'],0,'假设全是鸡有 20 条腿，少了 8 条腿，每只兔多 2 条腿，8 ÷ 2 = 4 只兔。','实验班提优'],
    ['general',3,5,'在一条长 40 米的小路一旁栽树，每隔 5 米栽一棵（两端都栽），一共需要几棵树？',['9 棵','8 棵','7 棵','10 棵'],0,'两端都栽：棵数 = 间隔数 + 1 = 40 ÷ 5 + 1 = 9 棵。','黄冈小状元'],
    ['general',3,6,'小红今年 8 岁，爸爸今年 34 岁，当小红 15 岁时，爸爸多少岁？',['41 岁','42 岁','49 岁','40 岁'],0,'年龄差永远不变！34 - 8 = 26 岁，15 + 26 = 41 岁。','53天天练'],
    ['general',3,6,'找规律填数：1、2、4、7、11、16、（ ）',['22','20','21','23'],0,'相邻两数差依次是 +1, +2, +3, +4, +5, 下一个 +6，16 + 6 = 22。','名校期末真题'],
    ['general',4,6,'一个小数的小数点向右移动一位后，比原数大了 27，原数是多少？',['3','2.7','30','0.3'],0,'右移一位扩大 10 倍，比原数多 9 倍，原数 = 27 ÷ 9 = 3。','实验班提优'],
    ['general',4,6,'甲数是乙数的 4 倍，甲数与乙数的和是 60，甲数是多少？',['48','12','15','45'],0,'和倍问题：乙数 = 60 ÷ (4 + 1) = 12，甲数 = 12 × 4 = 48。','黄冈名卷'],
    ['general',5,6,'一件商品先涨价 10%，再降价 10%，现价与原价相比？',['比原价低','和原价一样','比原价高','无法比较'],0,'设原价 100，涨 10% 变 110，再降 10% 变 110×0.9=99，比原价低。','实验班提优']
  ];
  for (var i = 0; i < MA.length; i++) window.MEGA_BANK_EXTRA.math.push(MA[i]);
})();

;
/* === js\bank\mega_english.js === */
/*
 * 小学 1~6 年级英语多出版社 + 黄冈小状元 / 53天天练 / 期末真题大题库
 * 覆盖：人教PEP (pep) / 外研社版 (wys) / 译林苏教版 (sjb) / 冀教版 (jj) / 全国通用 (general)
 * 每条格式：[pubCode, minG, maxG, q, options[], ansIdx, explain, sourceTag]
 */
(function () {
  window.MEGA_BANK_EXTRA = window.MEGA_BANK_EXTRA || { chinese: [], math: [], english: [], science: [] };
  var EN = [
    // ===== 人教 PEP 版 (pep) =====
    ['pep',3,4,'— Look! I have ___ elephant. — Wow, it is so big!',['an','a','the','/'],0,'elephant 以元音音素 /e/ 开头，表示“一头”要用 an。','黄冈小状元'],
    ['pep',3,4,'— ___ is your name? — My name is John.',['What','How','Where','Who'],0,'询问姓名用固定句型 What is your name?','53天天练'],
    ['pep',3,4,'— How are you? — ___, thank you.',['Fine','Nine','Five','Hello'],0,'别人问你好不好，礼貌回答 Fine, thank you. / I am fine.','同步期末卷'],
    ['pep',3,5,'— Where ___ the keys? — They are on the desk.',['are','is','am','be'],0,'主语 the keys 是复数，be 动词要用 are。','黄冈小状元'],
    ['pep',3,5,'My schoolbag ___ heavy. I have many books in it.',['is','am','are','be'],0,'主语 My schoolbag 是单数（相当于 it），be 动词用 is。','53天天练'],
    ['pep',3,5,'— How many ___ do you have? — I have six.',['crayons','crayon','a crayon','the crayon'],0,'How many 后面必须接可数名词复数形式 crayons。','黄冈名卷'],
    ['pep',3,5,'— What colour is your new bag? — It is ___.',['blue and white','big','on the desk','ten yuan'],0,'What colour 问颜色，回答 blue and white（蓝白相间）。','同步单元测试'],
    ['pep',4,6,'— ___ do you have for lunch on Mondays? — Rice and fish.',['What','Where','When','Why'],0,'答语是食物，问句问“吃什么”，用 What。','黄冈小状元'],
    ['pep',4,6,'Mr. Zhao is strict, ___ he is very kind.',['but','and','or','so'],0,'“严厉”和“和蔼”是转折关系，用连词 but（但是）。','53天天练'],
    ['pep',4,6,'There ___ a clock and two books on the desk.',['is','are','am','have'],0,'There be 句型遵循“就近原则”，紧挨着单数 a clock，故用 is。','实验班提优'],
    ['pep',4,6,'— Can you play ___ pipa? — Yes, I can.',['the','a','an','/'],0,'弹奏西洋或民族乐器前面通常要加定冠词 the（play the pipa / piano）。','名校期末真题'],
    ['pep',5,6,'— What are you doing now? — I am ___ a book.',['reading','read','reads','to read'],0,'now 提示现在进行时，结构为 be + 动词-ing（am reading）。','黄冈名卷'],
    ['pep',5,6,'We ___ a picnic in the park last Sunday.',['had','have','has','having'],0,'last Sunday（上周日）提示一般过去时，have 的过去式是 had。','实验班提优'],
    ['pep',5,6,'— Whose dictionary is this? — It is ___. She bought it yesterday.',['hers','her','she','his'],0,'空后没有名词，必须用名词性物主代词 hers（= her dictionary）。','名校期末真题'],

    // ===== 外研社版 (wys) =====
    ['wys',3,4,'— Good morning, Ms Smart. — ___, boys and girls.',['Good morning','Good night','Goodbye','Thank you'],0,'上午问候 Good morning 对应回答 Good morning。','外研社同步卷'],
    ['wys',3,4,'— How old are you? — I am ___.',['nine','fine','Sam','red'],0,'How old 询问年龄，回答数字 nine（九岁）。','53天天练'],
    ['wys',3,4,'— Is it a monster? — No, it ___. It is a kite.',['isn\'t','is','aren\'t','am not'],0,'Is it ...? 的否定回答为 No, it isn\'t.','外研社期末卷'],
    ['wys',3,5,'Look ___ the elephant! It has a very long nose.',['at','in','on','to'],0,'固定短语 look at 表示“看……”。','黄冈小状元'],
    ['wys',3,5,'— What is this? — ___ is a yellow cap.',['It','This','They','He'],0,'回答 What is this/that? 时，主语通常用人称代词 It。','外研社同步卷'],
    ['wys',4,6,'There are three ___ in the classroom.',['children','child','childs','a child'],0,'three 接可数名词复数，child 的复数是不规则变化 children。','外研社期末卷'],
    ['wys',4,6,'— Can I have ___ juice, please? — Sure, here you are.',['some','any','a','an'],0,'表示委婉请求并希望得到肯定回答的疑问句中，用 some 不用 any。','实验班提优'],
    ['wys',4,6,'Amy ___ going to visit Hainan tomorrow.',['is','am','are','be'],0,'主语 Amy 是第三人称单数，be going to 中 be 动词用 is。','53天天练'],
    ['wys',5,6,'Daming ___ to the Great Wall with his father yesterday.',['went','go','goes','going'],0,'yesterday 是一般过去时标志，go 的过去式是 went。','外研社期末卷'],
    ['wys',5,6,'Look at the dark clouds. It ___ rain soon.',['is going to','is going','go to','going to'],0,'有明显迹象预测即将发生，用 be going to + 动词原形。','黄冈名卷'],
    ['wys',5,6,'— How much ___ the apples? — Ten yuan.',['are','is','am','do'],0,'主语 the apples 是复数，问价格用 How much are ...?','53天天练'],

    // ===== 译林 / 苏教版 (sjb) =====
    ['sjb',3,4,'— Would you like a pie? — ___. I am hungry.',['Yes, please','No, thank you','Goodbye','Good afternoon'],0,'因为饿了（hungry），所以接受邀请回答 Yes, please.','译林同步卷'],
    ['sjb',3,4,'— Is this your pencil? — No, ___ isn\'t.',['it','this','that','he'],0,'Is this/that ...? 简略回答统一用 it 指代。','53天天练'],
    ['sjb',3,5,'— Where is the cat? — It is ___ the door, so I can\'t see it.',['behind','on','in','under'],0,'看不见猫，说明躲在门后面（behind the door）。','译林期末卷'],
    ['sjb',4,6,'My sister ___ reading books and drawing pictures.',['likes','like','liking','to like'],0,'一般现在时，主语 My sister 是第三人称单数，动词加 s 变为 likes。','黄冈小状元'],
    ['sjb',4,6,'— What time is it? — It is seven o\'clock. It is time ___ breakfast.',['for','to','in','at'],0,'固定搭配：It\'s time for + 名词；It\'s time to + 动词。breakfast 是名词故用 for。','译林期末卷'],
    ['sjb',4,6,'— Whose ruler is longer, yours ___ mine? — Yours.',['or','and','but','so'],0,'选择疑问句“你的还是我的”用连词 or 连接。','实验班提优'],
    ['sjb',5,6,'Tom\'s bag is heavy, but Jack\'s bag is ___ than Tom\'s.',['heavier','heavy','heaviest','more heavy'],0,'句中有 than（比），用比较级；heavy 变 y 为 i 加 er 得 heavier。','名校期末真题'],
    ['sjb',5,6,'We shouldn\'t ___ too much plastic in our daily life.',['use','uses','using','used'],0,'情态动词 should / shouldn\'t 后面永远接动词原形 use。','译林期末卷'],

    // ===== 冀教版 (jj) =====
    ['jj',3,4,'— Nice to meet you! — ___.',['Nice to meet you, too','Thank you','Goodbye','I am fine'],0,'初次见面问候标准回应 Nice to meet you, too.','冀教同步卷'],
    ['jj',3,4,'How many ___ are there in a week? Seven!',['days','day','months','years'],0,'一周有 7 天（seven days），How many 后接复数 days。','冀教同步卷'],
    ['jj',3,5,'I usually go to school ___ foot because my home is near.',['on','by','in','at'],0,'步行固定搭配是 on foot（乘交通工具用 by，如 by bus/bike）。','冀教期末卷'],
    ['jj',3,5,'— What is your favourite ___? — Autumn. It is cool.',['season','colour','food','subject'],0,'答语 Autumn（秋天）是季节，故问 favourite season。','53天天练'],
    ['jj',4,6,'Danny ___ up at 7:00 every morning.',['gets','get','getting','got'],0,'every morning 表示经常习惯（一般现在时），三单 Danny 配 gets。','冀教期末卷'],
    ['jj',4,6,'— What is the weather like today? — It is ___ and warm.',['sunny','sun','rain','snow'],0,'be 动词后面接形容词描述天气：sunny（晴朗的）。','黄冈小状元'],
    ['jj',5,6,'Canada is famous for its red ___ leaves.',['maple','apple','banana','pear'],0,'冀教版核心文化考点：加拿大以红枫叶（maple leaves）闻名。','冀教期末卷'],
    ['jj',5,6,'We ___ a spelling test yesterday morning.',['had','have','has','will have'],0,'yesterday morning 提示过去时，用 had。','名校期末真题'],

    // ===== 全国英语通用考纲 (general) =====
    ['general',3,5,'下列单词中，哪一个与其他三个不同类？',['tiger','apple','banana','orange'],0,'tiger（老虎）是动物，其余三个都是水果。','53天天练'],
    ['general',3,5,'下列单词中，划线字母 a 发音与 cake 相同的是？',['name','cat','bag','dad'],0,'cake 和 name 中的 a 发字母本身音 /eɪ/，其余发 /æ/。','黄冈小状元'],
    ['general',3,6,'一年中的第一个月（一月）用英语怎么说？',['January','February','March','December'],0,'January 一月，February 二月，March 三月，December 十二月。','名校期末真题'],
    ['general',3,6,'— Let\'s go to the zoo! — ___!',['Great','Thank you','Sorry, I am ten','You are welcome'],0,'对 Let\'s ... 的提议表示赞同，常用 Great! / Good idea!','53天天练'],
    ['general',4,6,'— Excuse me, how can I get to the library? — Turn right ___ the crossing.',['at','in','on','to'],0,'在十字路口右转固定用介词 at（at the crossing）。','黄冈名卷'],
    ['general',4,6,'Don\'t ___ in the library. Please keep quiet.',['talk','talking','talks','talked'],0,'祈使句否定形式 Don\'t 后面必须用动词原形 talk。','实验班提优'],
    ['general',5,6,'— ___ did you go last summer holiday? — I went to Beijing.',['Where','What','When','How'],0,'回答地点 Beijing，询问“去哪里”用 Where。','名校期末真题'],
    ['general',5,6,'My mother is a doctor. She works in a ___.',['hospital','school','post office','cinema'],0,'医生（doctor）在医院（hospital）工作。','53天天练']
  ];
  for (var i = 0; i < EN.length; i++) window.MEGA_BANK_EXTRA.english.push(EN[i]);
})();

;
/* === js\bank\mega_science.js === */
/*
 * 小学 1~6 年级科学多出版社 + 黄冈 / 53天天练 / 名校期末真题大题库
 * 覆盖：教科版 (es) / 苏教版 (sjb) / 人教鄂教版 (pep) / 冀教版 (jj) / 全国科学通用 (general)
 * 每条格式：[pubCode, minG, maxG, q, options[], ansIdx, explain, sourceTag]
 */
(function () {
  window.MEGA_BANK_EXTRA = window.MEGA_BANK_EXTRA || { chinese: [], math: [], english: [], science: [] };
  var SC = [
    // ===== 教科版 (es) =====
    ['es',1,2,'用来比较两个物体谁更重，最科学准确的方法是？',['用天平或秤称一称','用眼睛看一看','用手掂一掂','猜一猜'],0,'感官判断有误差，使用天平或秤量化测量最准确。','教科版期末卷'],
    ['es',1,2,'闻不明液体气味时，正确的实验室安全操作是？',['在瓶口上方用手轻轻扇动闻','把鼻子直接凑到瓶口猛吸','用舌头尝一尝','倒在手上闻'],0,'必须采用“扇闻法”，防止刺激性或有毒气体伤害呼吸道。','53天天练'],
    ['es',1,2,'下列特征中，不属于纯净空气特点的是？',['有颜色','会流动','没有固定形状','透明无味'],0,'纯净空气无色、无味、透明、会流动且没有固定形状。','教科版同步卷'],
    ['es',2,4,'下列植物中，属于水生植物的是哪一种？',['水葫芦','狗尾草','蒲公英','仙人掌'],0,'水葫芦叶柄有气囊能漂浮水面，是典型水生植物。','教科版期末卷'],
    ['es',2,4,'水结成冰后，它的体积会发生什么变化？',['变大','变小','不变','先变小后变大'],0,'水结冰时分子排列变疏松，体积会膨胀变大（所以冬天装满水的瓶子会冻裂）。','黄冈小状元'],
    ['es',2,4,'下列天气现象中，属于气象学“降水”的是？',['雨、雪、冰雹','大雾','晨露','白霜'],0,'降水指从云层降落到地面的液态或固态水；雾、露、霜是近地面凝结现象。','教科版期末卷'],
    ['es',3,5,'把食物放在白纸上用力涂抹按压，留下明显半透明油迹，说明富含？',['脂肪','淀粉','蛋白质','维生素'],0,'脂肪会在白纸上留下不易挥发的油迹；淀粉遇碘变蓝。','教科版同步卷'],
    ['es',3,5,'下列电路连接方式中，会导致电池瞬间发烫甚至烧毁（短路）的是？',['用导线直接连接电池正负极','电池正极接小灯泡再接负极','闭合开关使小灯泡发亮','电池串联后接小灯泡'],0,'导线不经过用电器直接连正负极叫短路，非常危险！','黄冈名卷'],
    ['es',4,6,'昼夜交替现象产生的主要原因是？',['地球自西向东自转','地球绕太阳公转','太阳绕地球转动','月球绕地球转动'],0,'地球不透明且自转导致昼夜交替；地球公转导致四季变化。','教科版期末卷'],
    ['es',4,6,'独木舟在水中容易侧翻，最有效的稳定性改良方法是？',['加宽船底或在两侧加装平衡支架','把船做得更尖更窄','减少船身重量','把帆做得更高'],0,'加宽底面或加装平衡支架能降低重心、增大抗倾覆力矩。','实验班提优'],
    ['es',5,6,'下列关于杠杆的说法，正确的一项是？',['用羊角锤拔钉子利用了省力杠杆','所有杠杆都能省力','天平是省力杠杆','镊子是省力杠杆'],0,'羊角锤动力臂大于阻力臂是省力杠杆；天平是等臂杠杆，镊子是费力杠杆。','教科版期末卷'],
    ['es',5,6,'下列方法中，不能改变电磁铁南北极方向的是？',['改变线圈缠绕的圈数','改变电池正负极接法','改变线圈缠绕方向','同时只反接电源'],0,'改变线圈圈数只会改变磁力大小，不会改变磁极方向。','名校期末真题'],
    ['es',5,6,'仙人掌的叶子退化成针状，主要是为了适应什么环境？',['炎热干旱的沙漠环境','寒冷多风的高原','潮湿多雨的热带雨林','水下环境'],0,'针状叶大大减少了水分蒸腾，肉质茎用来储存水分。','53天天练'],

    // ===== 苏教版 (sjb) =====
    ['sjb',1,3,'家里拔木板上的钉子时，最常使用的简单机械工具是？',['羊角锤','筷子','剪刀','塑料尺'],0,'羊角锤利用省力杠杆原理轻松拔出钉子。','苏教同步卷'],
    ['sjb',2,4,'鞋底通常设计有凹凸不平的花纹，主要科学原理是？',['增大摩擦力，防止滑倒','减小摩擦力，走得更快','减轻鞋子重量','纯粹为了好看'],0,'增大接触面粗糙程度可以增大摩擦力。','苏教期末卷'],
    ['sjb',3,5,'下列物体中，本身属于“光源”的是哪一个？',['亮着的电灯','明亮的月亮','反光的镜子','闪亮的钻石'],0,'光源必须是自己能发光且正在发光的物体；月亮和镜子只是反射光。','黄冈小状元'],
    ['sjb',3,5,'土壤按颗粒大小和成分不同，渗水性最好的是哪一种？',['沙质土','黏质土','壤土','岩石'],0,'沙质土颗粒粗、空隙大，渗水最快但保水性差。','苏教同步卷'],
    ['sjb',4,6,'声音不能在下列哪种介质中传播？',['真空（太空）','空气','水','钢铁'],0,'声音传播需要介质，月球和太空是真空，宇航员不能直接对话。','苏教期末卷'],
    ['sjb',5,6,'下列生活中的变化，属于产生新物质的“化学变化”的是？',['铁钉生锈','玻璃杯摔碎','冰块融化','把纸折成纸飞机'],0,'铁钉生锈生成了红褐色氧化铁新物质；其余只是形状或状态改变（物理变化）。','名校期末真题'],

    // ===== 人教鄂教版 (pep) =====
    ['pep',2,4,'磁铁上磁力最强的部分叫做什么？',['磁极（南极和北极）','磁铁中间','磁铁表面','任意位置都一样'],0,'条形磁铁两端的磁极磁力最强，中间最弱。','人教科学卷'],
    ['pep',3,5,'蚕的一生要经历哪四个完全变态发育阶段？',['卵 → 幼虫 → 蛹 → 成虫','卵 → 成虫 → 蛹 → 幼虫','幼虫 → 卵 → 蛹 → 成虫','卵 → 蛹 → 幼虫 → 成虫'],0,'家蚕属于完全变态昆虫：卵→幼虫(蚕宝宝)→蛹→成虫(蚕蛾)。','53天天练'],
    ['pep',3,5,'测量液体温度时，读数视线应该与温度计液柱液面保持什么关系？',['相平（平视）','俯视','仰视','都可以'],0,'仰视偏小、俯视偏大，必须平视液面读数才准确。','人教科学卷'],
    ['pep',4,6,'人体的消化器官中，吸收营养物质最主要的场所是？',['小肠','胃','口腔','食道'],0,'小肠很长且内壁有大量绒毛，是消化和吸收营养的主要场所。','黄冈名卷'],
    ['pep',5,6,'绿色植物在阳光下吸收二氧化碳、释放氧气的过程叫做？',['光合作用','呼吸作用','蒸腾作用','分解作用'],0,'光合作用制造有机物并释放氧气，维持地球碳氧平衡。','实验班提优'],

    // ===== 冀教版 (jj) =====
    ['jj',2,4,'用指南针辨别方向时，静止后红色指针（N极）通常指向？',['北方','南方','东方','西方'],0,'指南针受地磁场作用，N 极指向地理北方，S 极指向南方。','冀教同步卷'],
    ['jj',3,5,'下列材料中，容易导电（属于导体）的是？',['铜丝','干木头','塑料尺','陶瓷碗'],0,'金属（铜、铁、铝）都是优良导体；干木头、塑料、陶瓷是绝缘体。','冀教期末卷'],
    ['jj',3,5,'在自然界的水循环中，水蒸气升到高空遇冷变成小水滴形成云，这属于？',['凝结（液化）','蒸发','融化','凝固'],0,'气态水蒸气遇冷变成液态小水滴叫凝结/液化。','53天天练'],
    ['jj',4,6,'把一根筷子斜插进装满水的透明玻璃杯里，从侧面看筷子好像“折断”了，这是由于？',['光的折射','光的直线传播','光的反射','筷子真的断了'],0,'光从水斜射入空气时传播方向发生偏折，即光的折射现象。','冀教期末卷'],
    ['jj',5,6,'太阳系八大行星中，距离太阳最近的行星是？',['水星','金星','地球','火星'],0,'由近及远依次为：水星、金星、地球、火星、木星、土星、天王星、海王星。','名校期末真题'],

    // ===== 全国科学通用 (general) =====
    ['general',2,4,'下列动物中，属于“昆虫”且长有 6 条腿（三对足）的是？',['蚂蚁','蜘蛛','蜈蚣','蚯蚓'],0,'昆虫身体分头胸腹三部分、有 3 对足；蜘蛛有 8 条腿属于蛛形纲。','黄冈小状元'],
    ['general',2,5,'夏天从冰箱里拿出的冰镇饮料瓶外壁很快出现小水珠，这些水珠来自？',['空气中的水蒸气遇冷液化','瓶子里的水渗出来了','冰块融化流出来的','冰箱喷上去的'],0,'空气中看不见的水蒸气遇到冰冷瓶壁放热凝结成小水珠。','53天天练'],
    ['general',3,5,'下列哪种做法最有利于保护我们的听力？',['避免长时间高音量戴耳机','用尖锐物品掏耳朵','在鞭炮旁近距离观看','戴着耳机大声睡觉'],0,'高分贝噪音会损伤鼓膜和听觉神经，应控制音量和时长。','名校期末真题'],
    ['general',3,6,'食物链通常从绿色植物开始，到凶猛的肉食动物终止。下面写法正确的是？',['草 → 兔 → 鹰','鹰 → 兔 → 草','兔 → 草 → 鹰','阳光 → 草 → 兔'],0,'食物链箭头由被吃者指向吃者，起点必须是生产者（绿色植物）。','实验班提优'],
    ['general',4,6,'下列能源中，属于可再生清洁能源的是？',['太阳能和风能','煤炭','石油','天然气'],0,'煤、石油、天然气是不可再生的化石能源；太阳能、风能可再生且无污染。','黄冈名卷'],
    ['general',5,6,'发生日食时，太阳、地球、月球三者的位置关系是？',['月球在太阳和地球中间','地球在太阳和月球中间','太阳在地球和月球中间','三者成直角'],0,'月球挡住了太阳射向地球的光，形成日食（地球在中间时形成月食）。','实验班提优']
  ];
  for (var i = 0; i < SC.length; i++) window.MEGA_BANK_EXTRA.science.push(SC[i]);
})();

;
/* === js\bank\exam_fill_bank.js === */
/*
 * 小学 1~6 年级全科【填空题】大题库（对标黄冈小状元 / 53天天练 / 实验班提优 / 名校期末考卷）
 * 覆盖 7 大出版社标签，严格标注年级区间 minG ~ maxG
 */
(function () {
  window.MEGA_EXAM_ITEMS = window.MEGA_EXAM_ITEMS || [];
  function addFill(sub, pub, minG, maxG, q, a, e, source) {
    window.MEGA_EXAM_ITEMS.push({
      sub: sub, pub: pub, minG: minG, maxG: maxG,
      t: 'i', kind: 'fill', q: q, a: Array.isArray(a) ? a : [a], e: e, source: source || '期末填空专练'
    });
  }

  // ==================== 语文填空题（古诗默写 / 成语 / 课文 / 常识） ====================
  addFill('chinese','pep',1,1,'古诗默写：床前明月光，疑是地上（  ）。','霜','出自李白《静夜思》：床前明月光，疑是地上霜。','53天天练');
  addFill('chinese','pep',1,1,'古诗默写：白毛浮绿水，红掌拨清（  ）。','波','出自骆宾王《咏鹅》：白毛浮绿水，红掌拨清波。','同步期末卷');
  addFill('chinese','pep',1,1,'按课文填空：小鸡画竹叶，小狗画梅花，小鸭画枫叶，小马画（  ）。','月牙','出自《雪地里的小画家》。','黄冈小状元');
  addFill('chinese','pep',1,2,'写出反义词：大对小，多对少，高对（  ）。',['矮','低'],'“高”的反义词可以是“矮”或“低”。','53天天练');
  addFill('chinese','pep',1,2,'古诗默写：春眠不觉晓，处处闻啼（  ）。','鸟','出自孟浩然《春晓》。','同步期末卷');
  addFill('chinese','pep',2,2,'古诗默写：飞流直下三千尺，疑是银河落（  ）。','九天','出自李白《望庐山瀑布》。','黄冈小状元');
  addFill('chinese','pep',2,2,'古诗默写：欲穷千里目，更上一层（  ）。','楼','出自王之涣《登鹳雀楼》。','53天天练');
  addFill('chinese','pep',2,2,'古诗默写：野火烧不尽，春风吹又（  ）。','生','出自白居易《赋得古原草送别》。','名校期末真题');
  addFill('chinese','pep',2,3,'成语补全：井底之（  ）、坐井观天。','蛙','“井底之蛙”比喻见识短浅的人。','53天天练');
  addFill('chinese','pep',2,3,'成语补全：画蛇添（  ）、自相矛盾。','足','“画蛇添足”比喻做了多余的事反而不恰当。','黄冈小状元');
  addFill('chinese','pep',3,3,'古诗默写：停车坐爱枫林晚，（  ）红于二月花。','霜叶','出自杜牧《山行》。','黄冈小状元');
  addFill('chinese','pep',3,3,'古诗默写：一年好景君须记，最是（  ）橘绿时。','橙黄','出自苏轼《赠刘景文》。','53天天练');
  addFill('chinese','pep',3,3,'古诗默写：水光潋滟晴方好，山色空蒙（  ）。','雨亦奇','出自苏轼《饮湖上初晴后雨》。','名校期末真题');
  addFill('chinese','pep',3,3,'古诗默写：两岸青山相对出，孤帆一片（  ）。','日边来','出自李白《望天门山》。','同步期末卷');
  addFill('chinese','pep',3,3,'古诗默写：朝辞白帝彩云间，千里江陵（  ）。','一日还','出自李白《早发白帝城》。','黄冈名卷');
  addFill('chinese','pep',3,4,'古诗默写：知有儿童挑促织，夜深篱落（  ）。','一灯明','出自叶绍翁《夜书所见》。','53天天练');
  addFill('chinese','pep',3,4,'谚语补全：人心齐，（  ）。','泰山移','比喻团结力量大。','同步期末卷');
  addFill('chinese','pep',3,4,'谚语补全：灯不拨不亮，（  ）。','理不辩不明','道理要经过辩论才会更清楚。','黄冈小状元');
  addFill('chinese','pep',3,4,'文言文填空：群儿戏于庭，一儿登瓮，足跌（  ）水中。','没','出自《司马光》，“没”读 mò，沉没、淹没的意思。','实验班提优');
  addFill('chinese','pep',4,4,'古诗默写：不识庐山真面目，只缘身在（  ）。','此山中','出自苏轼《题西林壁》，蕴含当局者迷的哲理。','黄冈小状元');
  addFill('chinese','pep',4,4,'古诗默写：梅须逊雪三分白，雪却输梅（  ）。','一段香','出自卢钺《雪梅》，说明事物各有所长。','53天天练');
  addFill('chinese','pep',4,4,'古诗默写：可怜九月初三夜，露似真珠月似（  ）。','弓','出自白居易《暮江吟》。','名校期末真题');
  addFill('chinese','pep',4,4,'古诗默写：但使龙城飞将在，不教胡马度（  ）。','阴山','出自王昌龄《出塞》。','黄冈名卷');
  addFill('chinese','pep',4,5,'古诗默写：莫愁前路无知己，天下谁人不识（  ）。','君','出自高适《别董大》。','53天天练');
  addFill('chinese','pep',5,5,'古诗默写：明月松间照，清泉石上（  ）。','流','出自王维《山居秋暝》。','黄冈小状元');
  addFill('chinese','pep',5,5,'古诗默写：月落乌啼霜满天，江枫渔火对（  ）。','愁眠','出自张继《枫桥夜泊》。','名校期末真题');
  addFill('chinese','pep',5,5,'词句默写：风一更，雪一更，（  ）乡心梦不成。','聒碎','出自纳兰性德《长相思》。','实验班提优');
  addFill('chinese','pep',5,5,'古诗默写：王师北定中原日，家祭无忘告（  ）。','乃翁','出自陆游《示儿》。','黄冈名卷');
  addFill('chinese','pep',5,6,'名言补全：少年智则国智，少年强则（  ）。','国强','出自梁启超《少年中国说》。','53天天练');
  addFill('chinese','pep',6,6,'古诗默写：红军不怕远征难，万水千山只（  ）。','等闲','出自毛泽东《七律·长征》。','黄冈小状元');
  addFill('chinese','pep',6,6,'古诗默写：粉骨碎身浑不怕，要留（  ）在人间。','清白','出自于谦《石灰吟》。','名校期末真题');
  addFill('chinese','pep',6,6,'文言文填空：善哉乎鼓琴，汤汤乎若（  ）。','流水','出自《伯牙鼓琴》，赞美琴声像奔腾的江河一样气势磅礴。','实验班提优');
  addFill('chinese','bsd',2,3,'古诗默写：不知细叶谁裁出，二月春风似（  ）。','剪刀','出自贺知章《咏柳》。','北师大同步卷');
  addFill('chinese','bsd',3,4,'名言填空：三人行，必有（  ）焉。','我师','出自《论语》。','北师大期末卷');
  addFill('chinese','bsd',4,6,'古诗默写：千磨万击还坚劲，任尔东西（  ）风。','南北','出自郑燮《竹石》。','北师大期末卷');
  addFill('chinese','sjb',2,3,'古诗默写：小荷才露尖尖角，早有（  ）立上头。','蜻蜓','出自杨万里《小池》。','苏教同步卷');
  addFill('chinese','sjb',3,4,'古诗默写：独在异乡为异客，每逢佳节倍（  ）。','思亲','出自王维《九月九日忆山东兄弟》。','苏教期末卷');
  addFill('chinese','sjb',5,6,'词句默写：但愿人长久，千里共（  ）。','婵娟','出自苏轼《水调歌头》。','苏教期末卷');
  addFill('chinese','jj',2,3,'古诗默写：儿童散学归来早，忙趁东风放（  ）。','纸鸢','出自高鼎《村居》。','冀教同步卷');
  addFill('chinese','jj',3,5,'古诗默写：海内存知己，天涯若（  ）。','比邻','出自王勃《送杜少府之任蜀州》。','冀教期末卷');
  addFill('chinese','general',2,4,'成语补全：亡羊补（  ）、守株待兔。','牢','“亡羊补牢”比喻出了问题及时补救还不算晚。','黄冈小状元');
  addFill('chinese','general',3,5,'成语补全：掩耳盗（  ）、刻舟求剑。','铃','“掩耳盗铃”比喻自己欺骗自己。','53天天练');
  addFill('chinese','general',4,6,'名言补全：读书破万卷，下笔如（  ）。','有神','出自杜甫诗句，说明博览群书有助于写作。','名校期末真题');

  // ==================== 数学填空题（概念 / 单位 / 易错计算 / 几何） ====================
  addFill('math','pep',1,1,'在计数器上用 5 颗珠子拨出最大的两位数是（  ）。','50','5 颗珠子全放在十位上，组成最大两位数 50。','黄冈小状元');
  addFill('math','pep',1,1,'在计数器上用 5 颗珠子拨出最小的两位数是（  ）。','14','十位至少放 1 颗珠子，其余 4 颗放个位，组成 14。','黄冈小状元');
  addFill('math','pep',1,1,'17 里面有 1 个十和（  ）个一。','7','17 = 10 + 7，个位上是 7。','53天天练');
  addFill('math','pep',1,2,'一根绳子长 15 米，第一次剪去 3 米，第二次剪去 4 米，绳子比原来短了（  ）米。','7','短了的长度就是剪去的总长度：3 + 4 = 7 米。','名校期末真题');
  addFill('math','pep',2,2,'1 米 = （  ）厘米。','100','长度单位进率：1 米 = 100 厘米。','同步期末卷');
  addFill('math','pep',2,2,'把 24 个苹果平均分给 6 个小朋友，每人分到（  ）个。','4','24 ÷ 6 = 4 个。','53天天练');
  addFill('math','pep',2,3,'一个数除以 8，余数最大是（  ）。','7','余数必须严格小于除数，除数是 8，余数最大是 7。','黄冈小状元');
  addFill('math','pep',3,3,'一个长方形的周长是 28 厘米，如果长和宽都增加 2 厘米，新周长增加（  ）厘米。','8','2 条长各增 2、2 条宽各增 2，共增加 2×2 + 2×2 = 8 厘米。','黄冈名卷');
  addFill('math','pep',3,3,'3 千米 400 米 = （  ）米。','3400','3 千米 = 3000 米，3000 + 400 = 3400 米。','53天天练');
  addFill('math','pep',3,3,'5 吨 = （  ）千克。','5000','1 吨 = 1000 千克，5 吨 = 5000 千克。','同步期末卷');
  addFill('math','pep',3,4,'250 × 4 的积的末尾一共有（  ）个 0。','3','250 × 4 = 1000，末尾有 3 个 0。','黄冈小状元');
  addFill('math','pep',3,4,'把一个正方形边长扩大到原来的 3 倍，它的周长扩大到原来的（  ）倍。','3','正方形周长 = 边长 × 4，边长扩大 3 倍，周长也扩大 3 倍。','实验班提优');
  addFill('math','pep',4,4,'1 周角 = （  ）直角。','4','周角 360°，直角 90°，360 ÷ 90 = 4。','53天天练');
  addFill('math','pep',4,4,'一个等腰三角形的顶角是 80°，它的一个底角是（  ）度。','50','(180° - 80°) ÷ 2 = 50°。','黄冈小状元');
  addFill('math','pep',4,4,'把 3.05 的小数点向右移动两位，得到的数是（  ）。','305','小数点右移两位相当于乘 100，得 305。','名校期末真题');
  addFill('math','pep',5,5,'一个三角形的底是 12 厘米，高是 5 厘米，它的面积是（  ）平方厘米。','30','三角形面积 = 底 × 高 ÷ 2 = 12 × 5 ÷ 2 = 30。','53天天练');
  addFill('math','pep',5,5,'最小的质数是（  ），最小的合数是 4。','2','2 是最小的质数，也是唯一的偶质数。','黄冈名卷');
  addFill('math','pep',5,6,'一根绳子第一次用去全长的 1/3，第二次用去余下的 1/3，两次共用去全长的（  ）。','5/9','第一次 1/3，余下 2/3，第二次 2/3 × 1/3 = 2/9，共 1/3 + 2/9 = 5/9。','实验班提优');
  addFill('math','pep',6,6,'用圆规画一个直径是 10 厘米的圆，圆规两脚间的距离应是（  ）厘米。','5','圆规两脚间的距离是半径：10 ÷ 2 = 5 厘米。','黄冈小状元');
  addFill('math','pep',6,6,'3/4 化成百分数是（  ）%。','75','3 ÷ 4 = 0.75 = 75%。','名校期末真题');
  addFill('math','bsd',2,3,'计算 50 - 6 × 7 的结果是（  ）。','8','先算乘法 6 × 7 = 42，再算 50 - 42 = 8。','北师大同步卷');
  addFill('math','bsd',3,4,'平年全年有（  ）天，闰年全年有 366 天。','365','平年 2 月 28 天，全年 365 天。','北师大期末卷');
  addFill('math','bsd',4,5,'4 和 6 的最小公倍数是（  ）。','12','4 的倍数：4,8,12；6 的倍数：6,12，最小公倍数是 12。','北师大期末卷');
  addFill('math','sjb',3,4,'4 千克 = （  ）克。','4000','1 千克 = 1000 克。','苏教同步卷');
  addFill('math','sjb',4,5,'2 升 = （  ）毫升。','2000','1 升 = 1000 毫升。','苏教期末卷');
  addFill('math','jj',3,4,'一个正方形周长是 32 厘米，它的边长是（  ）厘米。','8','32 ÷ 4 = 8 厘米。','冀教同步卷');
  addFill('math','jj',5,6,'把 25 克糖放入 75 克水中，糖水的含糖率是（  ）%。','25','25 ÷ (25 + 75) = 25%。','冀教期末卷');
  addFill('math','general',3,5,'一根木头锯成 6 段，每锯一次要 4 分钟，一共要（  ）分钟。','20','锯成 6 段需锯 5 次，5 × 4 = 20 分钟。','黄冈小状元');
  addFill('math','general',4,6,'鸡兔同笼，共 12 个头、34 条腿，兔有（  ）只。','5','(34 - 12×2) ÷ 2 = 5 只兔。','实验班提优');

  // ==================== 英语填空题（语法 / 时态 / 单词拼写 / 介词） ====================
  addFill('english','pep',3,3,'用 a 或 an 填空：I have (  ) apple.','an','apple 以元音音素开头，前面用 an。','53天天练');
  addFill('english','pep',3,4,'用 am / is / are 填空：She (  ) my good friend.','is','主语 She 是第三人称单数，配 is。','黄冈小状元');
  addFill('english','pep',3,4,'用 am / is / are 填空：They (  ) in the classroom.','are','主语 They 是复数，配 are。','同步期末卷');
  addFill('english','pep',4,5,'用所给词正确形式填空：Look! The children are (  ) (play) games on the playground.','playing','Look! 提示现在进行时，be + 动词-ing：playing。','名校期末真题');
  addFill('english','pep',4,5,'用 be 动词填空：There (  ) a clock and two books on the desk.','is','There be 句型遵循就近原则，靠近单数 a clock 用 is。','黄冈小状元');
  addFill('english','pep',5,6,'用形容词最高级填空：Winter is the (  ) (cold) season of a year.','coldest','the + 形容词最高级：cold → coldest。','实验班提优');
  addFill('english','pep',5,6,'用过去式填空：We (  ) (go) to the zoo yesterday.','went','yesterday 提示一般过去时，go 的过去式是 went。','名校期末真题');
  addFill('english','wys',3,4,'写出英文数字：five + four = (  ).','nine','5 + 4 = 9 (nine)。','外研社同步卷');
  addFill('english','wys',4,5,'用所给词填空：Daming (  ) (like) playing football very much.','likes','一般现在时，主语 Daming 是三单，动词加 s：likes。','外研社期末卷');
  addFill('english','wys',5,6,'用介词填空：I usually go to school (  ) foot.','on','步行固定搭配 on foot。','外研社期末卷');
  addFill('english','sjb',3,4,'用介词填空：It is seven o\'clock. It is time (  ) breakfast.','for','It\'s time for + 名词（breakfast）。','译林同步卷');
  addFill('english','sjb',4,5,'用复数填空：There are three (  ) (child) under the tree.','children','child 的不规则复数形式是 children。','译林期末卷');
  addFill('english','sjb',5,6,'用比较级填空：My bag is (  ) (heavy) than yours.','heavier','heavy 变 y 为 i 加 er：heavier。','译林期末卷');
  addFill('english','jj',3,4,'根据中文写单词：一周有七天，星期一是 (  )。',['Monday','monday'],'星期一 Monday（首字母大写）。','冀教同步卷');
  addFill('english','jj',4,5,'用动词三单填空：Danny (  ) (get) up at 7:00 every morning.','gets','every morning 是一般现在时，三单配 gets。','冀教期末卷');
  addFill('english','general',3,5,'用介词填空：Look (  ) the blackboard, please!','at','固定搭配 look at（看……）。','53天天练');
  addFill('english','general',4,6,'用动词原形填空：Don\'t (  ) (talk) in the library.','talk','祈使句 Don\'t 后接动词原形 talk。','黄冈名卷');

  // ==================== 科学填空题（实验现象 / 核心概念） ====================
  addFill('science','es',2,3,'水在标准大气压下，加热到（  ）摄氏度时会沸腾。',['100','100℃'],'水沸腾的温度是 100℃，结冰温度是 0℃。','教科版期末卷');
  addFill('science','es',3,4,'风向是指风吹来的方向。红旗向东飘，此时刮的是（  ）风。',['西','西风'],'风从西边吹来，红旗向东飘，所以是西风。','教科版期末卷');
  addFill('science','es',3,4,'声音是由物体的（  ）产生的。','振动','一切发声体都在振动，振动停止发声停止。','黄冈小状元');
  addFill('science','es',4,5,'像电灯这样自己能发光且正在发光的物体叫做（  ）。','光源','月亮和镜子只是反射光，不是光源。','教科版同步卷');
  addFill('science','es',4,6,'昼夜交替现象主要是由于地球自西向东（  ）形成的。','自转','地球自转产生昼夜交替，公转产生四季变化。','名校期末真题');
  addFill('science','es',5,6,'铁钉生锈生成了新物质铁锈，这种变化属于（  ）变化。',['化学','化学变化'],'有新物质生成的变化是化学变化。','实验班提优');
  addFill('science','sjb',3,5,'植物叶片利用阳光、水和二氧化碳制造养料的过程叫（  ）作用。',['光合','光合作用'],'绿色植物通过光合作用制造有机物并释放氧气。','苏教期末卷');
  addFill('science','pep',3,5,'磁铁磁力最强的两端叫做（  ）。','磁极','磁铁有南极(S)和北极(N)两个磁极。','人教科学卷');
  addFill('science','jj',4,6,'太阳系八大行星中，距离太阳最近的行星是（  ）。','水星','顺序：水星、金星、地球、火星、木星、土星、天王星、海王星。','冀教期末卷');
  addFill('science','general',3,5,'昆虫的身体分为头、胸、腹三部分，胸部一般长有（  ）对足。',['3','三'],'昆虫有 3 对足（6 条腿），蜘蛛有 8 条腿不是昆虫。','53天天练');
})();

;
/* === js\bank\exam_reading_bank.js === */
/*
 * 小学 1~6 年级【阅读理解】专项大题库（语文短文阅读 + 英语短文阅读）
 * 每道题自带完整 passage 短文 + 严格年级区间 minG~maxG + 出版社标签 + 教辅来源
 */
(function () {
  window.MEGA_EXAM_ITEMS = window.MEGA_EXAM_ITEMS || [];
  function addRead(sub, pub, minG, maxG, passage, q, opts, ansIdx, e, source) {
    window.MEGA_EXAM_ITEMS.push({
      sub: sub, pub: pub, minG: minG, maxG: maxG,
      t: 'c', kind: 'reading', passage: passage, q: q, o: opts, a: opts[ansIdx], e: e, source: source || '阅读理解专练'
    });
  }

  // ==================== 语文阅读理解（1~6 年级） ====================
  var pCh1 = '春天来了，冰雪融化了，小草从泥土里探出嫩绿的小脑袋。柳树垂下长长的绿丝绦，在微风中轻轻摇摆。小燕子从南方飞回来了，叽叽喳喳地唱着欢快的歌，好像在说：“春天真美呀！”';
  addRead('chinese','pep',1,2,pCh1,'短文中“小草从泥土里探出嫩绿的小脑袋”运用了什么修辞手法？',['拟人','比喻','夸张','反问'],0,'“探出小脑袋”赋予小草人的动作，是拟人手法。','53天天练');
  addRead('chinese','pep',1,2,pCh1,'根据短文内容，是谁从南方飞回来唱歌了？',['小燕子','小黄鹂','布谷鸟','大雁'],0,'短文明确写道“小燕子从南方飞回来了”。','53天天练');

  var pCh2 = '秋天的雨，有一盒五彩缤纷的颜料。你看，它把黄色给了银杏树，黄黄的叶子像一把把小扇子，扇哪扇哪，扇走了夏天的炎热。它把红色给了枫树，红红的枫叶像一枚枚邮票，飘哇飘哇，邮来了秋天的凉爽。';
  addRead('chinese','pep',3,3,pCh2,'选段是围绕哪一句话（中心句）来写的？',['秋天的雨，有一盒五彩缤纷的颜料。','黄黄的叶子像一把把小扇子。','红红的枫叶像一枚枚邮票。','它把黄色给了银杏树。'],0,'第一句总起全段，后面用银杏叶和枫叶的颜色具体印证“五彩缤纷”。','黄冈小状元');
  addRead('chinese','pep',3,3,pCh2,'作者把银杏树的叶子和枫树的叶子分别比作什么？',['小扇子和邮票','小船和蝴蝶','棉花和星星','钥匙和灯笼'],0,'文中清晰写出：银杏叶像“小扇子”，枫叶像“邮票”。','黄冈小状元');
  addRead('chinese','pep',3,3,pCh2,'结合选段内容，“五彩缤纷”的意思最接近哪一项？',['颜色非常繁多而艳丽','只有五种颜色','颜色非常暗淡','味道很香甜'],0,'从黄色银杏、红色枫叶等可知，“五彩缤纷”形容色彩绚丽繁多。','名校期末真题');

  var pCh3 = '西沙群岛一带海水五光十色，瑰丽无比：有深蓝的，淡青的，浅绿的，杏黄的。一块块，一条条，相互交错着。因为海底高低不平，有山崖，有峡谷，海水有深有浅，从海面看，色彩就不同了。';
  addRead('chinese','pep',3,4,pCh3,'西沙群岛一带的海水为什么会呈现不同的颜色？',['因为海底高低不平，海水有深有浅','因为水里有很多彩色颜料','因为天空颜色一直在变','因为海里有很多鱼'],0,'文末用“因为……”直接交代了因果关系：海底高低不平，海水深浅不一。','53天天练');
  addRead('chinese','pep',3,4,pCh3,'选段主要写出了西沙群岛海水的什么特点？',['五光十色、瑰丽无比','风平浪静','十分冰冷','非常浑浊'],0,'开头第一句直接点明海水“五光十色，瑰丽无比”的特点。','同步期末卷');

  var pCh4 = '午后一点左右，从远处传来隆隆的响声，好像闷雷滚动。顿时人声鼎沸，有人告诉我们，潮来了！过了一会儿，响声越来越大，只见东边水天相接的地方出现了一条白线，人群又沸腾起来。那条白线很快地向我们移来，逐渐拉长，变粗，横贯江面。';
  addRead('chinese','pep',4,4,pCh4,'选段是按照什么顺序来描写钱塘江大潮的？',['由远及近的时间与空间顺序','从上到下的顺序','从里到外的顺序','总分总顺序'],0,'从“远处闷雷”→“水天相接一条白线”→“很快移来、拉长变粗”，是典型的由远及近。','黄冈小状元');
  addRead('chinese','pep',4,4,pCh4,'“顿时人声鼎沸”一句写出了观潮人群怎样的场面？',['人群喧闹沸腾、非常激动','人群鸦雀无声','人群全都散开了','人群感到害怕'],0,'“人声鼎沸”形容人声喧闹嘈杂，像锅里烧开的水一样沸腾。','名校期末真题');

  var pCh5 = '父亲说：“花生的好处很多，有一样最可贵。它的果实埋在地里，不像桃子、石榴、苹果那样，把鲜红嫩绿的果实高高地挂在枝上，使人一见就生爱慕之心。你们看它矮矮地长在地上，等到成熟了，也不能立刻分辨出来它有没有果实，必须挖起来才知道。”';
  addRead('chinese','pep',5,5,pCh5,'父亲把花生和桃子、石榴、苹果作对比，是为了突出花生的什么品质？',['朴实无华、默默奉献、不炫耀自己','味道比水果更甜','价格更便宜','长得更高大'],0,'通过对比，赞美花生把果实埋在土里、不图虚名、默默奉献的可贵品格。','实验班提优');
  addRead('chinese','pep',5,5,pCh5,'《落花生》一文运用了哪种经典的写作手法？',['借物喻人','首尾倒叙','夸张讽刺','纯景物描写'],0,'借花生的特点比喻要做“有用的人，不要做只讲体面而对别人没有好处的人”。','黄冈名卷');

  var pCh6 = '燕子去了，有再来的时候；杨柳枯了，有再青的时候；桃花谢了，有再开的时候。但是，聪明的，你告诉我，我们的日子为什么一去不复返呢？——是有人偷了他们吧：那是谁？又藏在何处呢？';
  addRead('chinese','pep',6,6,pCh6,'选段开头连用三个结构相似的句子（燕子、杨柳、桃花），运用了什么修辞手法，有何作用？',['排比与对比，反衬时间一去不复返','比喻，描写春天美景','拟人，表达对春天的喜爱','夸张，形容植物生长快'],0,'用自然界周而复始的景物，反衬人类时光一去不复返的紧迫与惋惜。','实验班提优');
  addRead('chinese','pep',6,6,pCh6,'这段文字出自现代著名散文家朱自清的哪篇名作？',['《匆匆》','《背影》','《春》','《荷塘月色》'],0,'出自朱自清散文《匆匆》，抒发对时光飞逝的感叹。','名校期末真题');

  var pCh7 = '松鼠是一种漂亮的小动物，乖巧，驯良，很讨人喜欢。它们面容清秀，眼睛闪闪发光，身体矫健，四肢轻快。玲珑的小面孔，衬上一条帽缨形的美丽尾巴，显得格外漂亮。';
  addRead('chinese','bsd',3,5,pCh7,'选段从哪几个方面描写了松鼠的外形特点？',['面容、眼睛、身体、四肢和尾巴','叫声和食物','冬眠和筑巢','奔跑速度和体重'],0,'文中依次描写了面容、眼睛、身体、四肢以及帽缨形的尾巴。','北师大期末卷');
  addRead('chinese','sjb',3,5,pCh7,'选段第一句在全文或本段中起到了什么作用？',['总起全段，概括松鼠漂亮、乖巧、驯良的特点','承上启下','总结全文','设置悬念'],0,'首句总领全段，后面的具体描写都围绕“漂亮、讨人喜欢”展开。','苏教期末卷');

  var pCh8 = '竹子虽然没有牡丹那样雍容华贵，也没有桂花那样十里飘香，但它四季常青，中空有节，宁折不弯。不管狂风暴雨怎样吹打，它始终挺直腰杆，傲然挺立。';
  addRead('chinese','jj',4,6,pCh8,'短文赞美了竹子怎样的精神品格？',['虚心有节、刚正不阿、不畏艰难','色彩艳丽、香气扑鼻','娇嫩柔弱','只怕风雨'],0,'“中空有节”象征虚心有气节，“宁折不弯”象征坚韧刚直。','冀教期末卷');
  addRead('chinese','general',3,5,pCh8,'文中提到牡丹和桂花，主要是为了运用什么手法来衬托竹子？',['对比衬托，突出竹子朴实坚韧的内在美','说明竹子不如牡丹好看','介绍三种植物的价格','说明作者不喜欢桂花'],0,'用牡丹的华贵、桂花的香气作对比，反衬竹子不慕虚华、坚贞不屈的高尚品格。','黄冈名卷');

  // ==================== 英语短文阅读理解（3~6 年级） ====================
  var pEn1 = 'Hello! My name is Lucy. I am nine years old. I have a cute cat. Its name is Mimi. Mimi is white and yellow. It has two big green eyes and a long tail. It likes fish very much. We often play together after school.';
  addRead('english','pep',3,4,pEn1,'How old is Lucy?',['Nine years old.','Eight years old.','Ten years old.','Seven years old.'],0,'文中原句：I am nine years old.','53天天练');
  addRead('english','pep',3,4,pEn1,'What colour is Mimi the cat?',['White and yellow.','Black and white.','Brown and red.','Only green.'],0,'文中原句：Mimi is white and yellow.','53天天练');
  addRead('english','wys',3,4,pEn1,'What does Mimi like to eat?',['Fish.','Apples.','Bread.','Noodles.'],0,'文中原句：It likes fish very much.','外研社期末卷');

  var pEn2 = 'Today is Sunday. It is sunny and warm. Mike and his family go to the zoo. They see many animals there. Look! The elephants are drinking water near the river. Two monkeys are climbing the tree. A cute panda is eating bamboo. Mike takes many photos. Everyone is very happy.';
  addRead('english','pep',4,5,pEn2,'What is the weather like today?',['Sunny and warm.','Rainy and cold.','Windy and cool.','Snowy.'],0,'文中原句：It is sunny and warm.','黄冈小状元');
  addRead('english','sjb',4,5,pEn2,'What are the monkeys doing?',['They are climbing the tree.','They are drinking water.','They are eating bamboo.','They are sleeping.'],0,'文中原句：Two monkeys are climbing the tree.','译林期末卷');
  addRead('english','jj',4,5,pEn2,'Where do Mike and his family go on Sunday?',['To the zoo.','To the school.','To the library.','To the cinema.'],0,'文中原句：Mike and his family go to the zoo.','冀教期末卷');

  var pEn3 = 'Tom is a 12-year-old boy. He is an English boy, but now he lives in Beijing with his parents because his father works here. Tom studies in a primary school from Monday to Friday. He likes sports very much. He can play football, basketball and ping-pong. Tomorrow is Saturday. In the morning, he is going to visit the Great Wall with his family. In the afternoon, he is going to read books in the library.';
  addRead('english','pep',5,6,pEn3,'Why does Tom live in Beijing now?',['Because his father works here.','Because he was born in Beijing.','Because he likes Beijing food only.','Because he doesn\'t like England.'],0,'文中原句：because his father works here.','名校期末真题');
  addRead('english','wys',5,6,pEn3,'What is Tom going to do on Saturday afternoon?',['Read books in the library.','Visit the Great Wall.','Go to school.','Play football at home.'],0,'文中原句：In the afternoon, he is going to read books in the library.','外研社期末卷');
  addRead('english','sjb',5,6,pEn3,'Which statement is TRUE (正确的) according to the passage?',['Tom is from England and loves sports.','Tom is an American boy.','Tom goes to school on Saturday.','Tom can\'t play ping-pong.'],0,'Tom 是英国男孩（English boy），喜欢运动，周六不上学。','实验班提优');

  var pEn4 = 'Hello, I am Sarah. I live in a new house. There is a big living room, a nice kitchen and three bedrooms. My bedroom is small, but it is clean and tidy. There is a desk, a bed and a clock in my room. On the desk, there are some storybooks and a computer. I love reading in my room.';
  addRead('english','general',4,6,pEn4,'How many bedrooms are there in Sarah\'s new house?',['Three.','Two.','One.','Four.'],0,'文中原句：three bedrooms.','黄冈名卷');
  addRead('english','general',4,6,pEn4,'What is on Sarah\'s desk?',['Some storybooks and a computer.','A bed and a clock.','A TV and a sofa.','Some apples and milk.'],0,'文中原句：On the desk, there are some storybooks and a computer.','53天天练');
})();

;
/* === js\bank\exam_listening_bank.js === */
/*
 * 小学 1~6 年级【听力理解】专项大题库（英语听力对话/独白/听选答语 + 语文古诗/字词听辨）
 * 每道题自带 listen 朗读文本 + listenLang ('en-US' / 'zh-CN')，学生端点击「🔊 听一听 / 🐢 慢速」直接播放！
 */
(function () {
  window.MEGA_EXAM_ITEMS = window.MEGA_EXAM_ITEMS || [];
  function addListen(sub, pub, minG, maxG, listenText, lang, q, opts, ansIdx, e, source) {
    window.MEGA_EXAM_ITEMS.push({
      sub: sub, pub: pub, minG: minG, maxG: maxG,
      t: 'c', kind: 'listening', listen: listenText, listenLang: lang, tts: lang === 'en-US' ? listenText : null,
      q: q, o: opts, a: opts[ansIdx], e: e, source: source || '期末听力专练'
    });
  }

  // ==================== 英语听力理解（3~6 年级，全出版社） ====================
  addListen('english','pep',3,3,'Good morning, Sarah! How are you?','en-US','🔊 听录音，选出最恰当的答语：',['Fine, thank you!','Goodbye!','My name is John.','I am nine.'],0,'录音问“早上好，你好吗？”，应回答 Fine, thank you!','53天天练');
  addListen('english','pep',3,3,'Show me your red ruler and blue pencil.','en-US','🔊 听录音，小朋友需要拿出哪两样文具？',['红色尺子和蓝色铅笔','蓝色尺子和红色橡皮','绿色书包和黄色蜡笔','红色铅笔和白色纸'],0,'录音原文：red ruler（红色尺子）and blue pencil（蓝色铅笔）。','黄冈小状元');
  addListen('english','pep',3,4,'Look at that panda! It is black and white. It is so cute.','en-US','🔊 听录音，录音中描述的是哪种动物？',['熊猫 (panda)','大象 (elephant)','老虎 (tiger)','猴子 (monkey)'],0,'录音原文提到了 panda，颜色是 black and white（黑白相间）。','同步期末卷');
  addListen('english','wys',3,4,'Hello, I am Daming. I am ten years old. I have a yellow dog.','en-US','🔊 听录音，Daming 今年几岁了？',['10 岁','8 岁','9 岁','12 岁'],0,'录音原文：I am ten years old.（我十岁了）。','外研社期末卷');
  addListen('english','wys',3,4,'Point to the door, please! Now open the window.','en-US','🔊 听录音，指令最后要求打开什么？',['窗户 (window)','门 (door)','书本 (book)','文具盒 (pencil box)'],0,'录音原文最后一句：Now open the window.（现在打开窗户）。','外研社同步卷');
  addListen('english','sjb',3,4,'Would you like a hot dog? No, thank you. I would like an ice cream.','en-US','🔊 听录音，说话人想要吃什么？',['冰淇淋 (ice cream)','热狗 (hot dog)','蛋糕 (cake)','苹果派 (pie)'],0,'录音回答：No, thank you. I would like an ice cream.','译林同步卷');
  addListen('english','jj',3,4,'My favourite colour is green. I like apples and bananas.','en-US','🔊 听录音，说话人最喜欢的颜色是什么？',['绿色 (green)','红色 (red)','黄色 (yellow)','蓝色 (blue)'],0,'录音原文：My favourite colour is green.','冀教同步卷');

  addListen('english','pep',4,5,'What day is it today, Mike? It is Wednesday. We have PE and computer class.','en-US','🔊 听对话，今天是星期几？',['星期三 (Wednesday)','星期二 (Tuesday)','星期四 (Thursday)','星期五 (Friday)'],0,'对话原文：It is Wednesday.（今天是星期三）。','黄冈名卷');
  addListen('english','pep',4,5,'What can you do, Amy? I can play the pipa. John can play basketball.','en-US','🔊 听对话，John 会做什么运动？',['打篮球 (play basketball)','弹琵琶 (play the pipa)','游泳 (swim)','踢足球 (play football)'],0,'录音原文：John can play basketball.','名校期末真题');
  addListen('english','pep',4,5,'Where are my keys? Are they on the table? No, they are near the phone.','en-US','🔊 听对话，钥匙现在在哪里？',['在电话旁边 (near the phone)','在桌子上 (on the table)','在书包里 (in the bag)','在门后面 (behind the door)'],0,'录音原文：No, they are near the phone.','53天天练');
  addListen('english','wys',4,6,'Tomorrow is Sunday. Sam is going to visit the zoo with his sister by bus.','en-US','🔊 听录音，Sam 明天打算乘什么交通工具去动物园？',['公交车 (by bus)','自行车 (by bike)','步行 (on foot)','火车 (by train)'],0,'录音原文：visit the zoo with his sister by bus.','外研社期末卷');
  addListen('english','sjb',4,6,'What time do you get up, Liu Tao? I usually get up at six thirty in the morning.','en-US','🔊 听对话，刘涛通常早上几点起床？',['6:30','6:00','7:00','7:30'],0,'录音原文：at six thirty in the morning（早上六点半）。','译林期末卷');
  addListen('english','jj',4,6,'How is the weather in Shijiazhuang today? It is windy and cool. Put on your coat.','en-US','🔊 听对话，今天石家庄的天气怎么样？',['多风且凉爽 (windy and cool)','晴朗炎热 (sunny and hot)','下雪寒冷 (snowy and cold)','下大雨 (rainy)'],0,'录音原文：It is windy and cool.','冀教期末卷');

  addListen('english','pep',5,6,'Excuse me, where is the science museum? Go straight and turn left at the bookstore.','en-US','🔊 听指路对话，去科学博物馆应该在书店怎么转弯？',['向左转 (turn left)','向右转 (turn right)','直走不转弯','往回走'],0,'录音原文：Go straight and turn left at the bookstore.','实验班提优');
  addListen('english','pep',5,6,'What did you do last weekend, Wu Binbin? I stayed at home and washed my clothes.','en-US','🔊 听对话，吴彬彬上周末做了什么？',['待在家里洗衣服','去公园放风筝','去图书馆看书','去爬山'],0,'录音原文：I stayed at home and washed my clothes.','名校期末真题');
  addListen('english','general',5,6,'My mother is a teacher. She goes to work by subway every day because her school is far.','en-US','🔊 听独白，妈妈的职业和上班方式分别是？',['老师，乘地铁上班','医生，开车上班','护士，步行上班','警察，骑车上班'],0,'录音原文：a teacher ... goes to work by subway.','黄冈名卷');

  // ==================== 语文听力 / 听辨专项（1~6 年级） ====================
  addListen('chinese','pep',1,2,'鹅，鹅，鹅，曲项向天歌。白毛浮绿水，红掌拨清波。','zh-CN','🔊 听古诗朗读，这首诗的题目是哪一首？',['《咏鹅》','《画》','《静夜思》','《春晓》'],0,'这是唐代骆宾王七岁时写下的名作《咏鹅》。','同步听力卷');
  addListen('chinese','pep',2,3,'听写词语：穿戴整齐、引人注目、一本正经。','zh-CN','🔊 听词语朗读，下面哪一组书写完全没有错别字？',['穿戴整齐、引人注目、一本正经','穿带整齐、引人注目、一本正经','穿戴整齐、引人住目、一本正经','穿戴整齐、引人注目、一本政经'],0,'“穿戴”用“戴”，“注目”是目光专注，“正经”是“正”。','黄冈小状元');
  addListen('chinese','pep',3,4,'听古诗：远上寒山石径斜，白云生处有人家。','zh-CN','🔊 听这句古诗，它的后两句是什么？',['停车坐爱枫林晚，霜叶红于二月花。','一年好景君须记，最是橙黄橘绿时。','萧萧梧叶送寒声，江上秋风动客情。','两岸青山相对出，孤帆一片日边来。'],0,'出自唐代杜牧《山行》。','53天天练');
  addListen('chinese','general',4,6,'听成语故事线索：战国时期，有个人在船上掉了宝剑，他在船舷上刻了一个记号，等船靠岸后再下水找剑。','zh-CN','🔊 听故事描述，这说的是哪个成语？',['刻舟求剑','画蛇添足','掩耳盗铃','守株待兔'],0,'“刻舟求剑”比喻拘泥成法、不知变通。','名校期末真题');
})();

;
/* === js\bank\mega_vol2_chinese.js === */
/*
 * 语文全考卷超级扩容库 Vol.2（1~6 年级 × 全出版社 × 选择/判断/填空/阅读理解/听力）
 */
(function () {
  window.MEGA_EXAM_ITEMS = window.MEGA_EXAM_ITEMS || [];
  function Q(pub, minG, maxG, q, o, ansIdx, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'chinese', pub:pub, minG:minG, maxG:maxG, t:'c', kind:'mcq', q:q, o:o, a:o[ansIdx], e:e, source:src });
  }
  function J(pub, minG, maxG, q, ansBool, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'chinese', pub:pub, minG:minG, maxG:maxG, t:'j', kind:'judge', q:q, a:ansBool, e:e, source:src });
  }
  function F(pub, minG, maxG, q, a, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'chinese', pub:pub, minG:minG, maxG:maxG, t:'i', kind:'fill', q:q, a:Array.isArray(a)?a:[a], e:e, source:src });
  }
  function R(pub, minG, maxG, passage, q, o, ansIdx, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'chinese', pub:pub, minG:minG, maxG:maxG, t:'c', kind:'reading', passage:passage, q:q, o:o, a:o[ansIdx], e:e, source:src });
  }
  function L(pub, minG, maxG, txt, q, o, ansIdx, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'chinese', pub:pub, minG:minG, maxG:maxG, t:'c', kind:'listening', listen:txt, listenLang:'zh-CN', q:q, o:o, a:o[ansIdx], e:e, source:src });
  }

  // ===== 一年级 =====
  Q('pep',1,1,'下面哪一个音节是“整体认读音节”？',['zhi','ba','ma','da'],0,'zhi、chi、shi、ri、zi、ci、si 等都是整体认读音节，不能拼读。','53天天练');
  Q('pep',1,1,'“火”字的笔顺第一笔是什么？',['点','撇','竖','捺'],0,'“火”的笔顺是：点、撇、撇、捺，共 4 画。','黄冈小状元');
  Q('pep',1,1,'一（  ）小鸟在天空中飞翔。括号里最合适的量词是？',['只','头','棵','本'],0,'形容小鸟常用量词“只”。','同步期末卷');
  Q('bsd',1,1,'“日”字加一笔可以变成下面哪个字？',['目（或白、田、电）','月','水','山'],0,'“日”加一横变成“目”，加一撇变成“白”，加一竖变成“田”。','北师大同步卷');
  Q('sjb',1,1,'下面哪个字是“上下结构”？',['花','明','林','休'],0,'“花”上面是草字头、下面是化，属于上下结构；其余都是左右结构。','苏教同步卷');
  Q('jj',1,1,'“早上起来，面向太阳。前面是东，后面是（  ）。”',['西','南','北','东'],0,'东与西相对，南与北相对。','冀教同步卷');
  J('pep',1,1,'【判断】“大小”是一对反义词，“开心”和“高兴”是一对近义词。',true,'正确！大和小意思相反，开心和高兴意思相近。','53天天练');
  J('general',1,1,'【判断】“水”字共有 4 画，第一笔是竖钩。',true,'正确！水的笔顺：竖钩、横撇、撇、捺。','黄冈小状元');
  F('pep',1,1,'古诗默写：远看山有色，近听水无（  ）。','声','出自《画》：远看山有色，近听水无声。','同步期末卷');
  F('pep',1,1,'量词填空：一（  ）大树、一（  ）黄牛（只填第一个空，形容大树）。','棵','形容树木用量词“棵”。','53天天练');
  F('sjb',1,1,'古诗默写：锄禾日当午，汗滴禾下（  ）。','土','出自李绅《悯农》。','苏教同步卷');

  // ===== 二年级 =====
  Q('pep',2,2,'“大禹治水”中，大禹采用什么方法最终治服了洪水？',['疏通河道，引水入海','一味用土堵水','搬到高山上住','向龙王求饶'],0,'大禹吸取父亲筑坝堵水失败的教训，改用疏导之法。','53天天练');
  Q('pep',2,2,'用部首查字法查“狐”字，应该先查什么部首？',['犭（反犬旁）','瓜','口','木'],0,'“狐”是左右结构，部首是反犬旁“犭”。','黄冈小状元');
  Q('pep',2,2,'下列词语中，和“刻舟求剑”一样出自寓言故事的是？',['坐井观天','春暖花开','金光闪闪','四面八方'],0,'“坐井观天”是经典寓言故事，比喻眼光狭小。','名校期末真题');
  Q('bsd',2,2,'“天苍苍，野茫茫，风吹草低见牛羊”描写的是哪里的风光？',['北方大草原','江南水乡','热带海岛','冰雪南极'],0,'出自北朝民歌《敕勒歌》，描写辽阔壮美的草原。','北师大期末卷');
  Q('sjb',2,2,'“碧玉妆成一树高，万条垂下绿丝绦”描写的是什么树？',['柳树','松树','枫树','梧桐树'],0,'出自贺知章《咏柳》，把柳枝比作绿丝绦。','苏教同步卷');
  Q('jj',2,2,'下列多音字中，“好客”的“好”读音是？',['hào','hǎo','hāo','hǎn'],0,'“好客”指喜爱接待客人，读第四声 hào。','冀教期末卷');
  J('pep',2,2,'【判断】“狐假虎威”讲的是狐狸借着老虎的威风把百兽吓跑的故事。',true,'正确！比喻依仗别人的势力欺压人。','黄冈小状元');
  J('general',2,2,'【判断】“九牛一毛”用来比喻数量非常多。',false,'错误！“九牛一毛”比喻极大数量中微不足道的一小部分。','53天天练');
  F('pep',2,2,'古诗默写：白日依山尽，黄河入（  ）流。','海','出自王之涣《登鹳雀楼》。','同步期末卷');
  F('pep',2,2,'古诗默写：日照香炉生紫烟，遥看瀑布挂前（  ）。','川','出自李白《望庐山瀑布》。','53天天练');
  F('bsd',2,2,'古诗默写：窗含西岭千秋雪，门泊东吴万里（  ）。','船','出自杜甫《绝句》。','北师大期末卷');

  // ===== 三年级 =====
  Q('pep',3,3,'下列哪组加点多音字读音完全相同？',['几乎 — 茶几','假期 — 假装','中奖 — 中间','背诵 — 背包'],0,'“几乎”和“茶几”都读 jī；假期(jià)/假装(jiǎ)；中奖(zhòng)/中间(zhōng)；背诵(bèi)/背包(bēi)。','黄冈小状元');
  Q('pep',3,3,'《海滨小城》一文中，作者按由远及近顺序依次写了大海、沙滩、庭院、公园和？',['街道','高山','沙漠','草原'],0,'课文最后写到小城干净整洁的街道。','53天天练');
  Q('pep',3,3,'《掌声》一课中，同学们两次热烈的掌声让英子发生了怎样的变化？',['从自卑忧郁变得自信开朗','变得更加害怕上台','不再和同学说话','转去了别的学校'],0,'鼓励和关爱的掌声给了英子面对生活的勇气。','同步期末卷');
  Q('pep',3,3,'“仁者爱人，有礼者敬人”与下面哪句名言意思最接近？',['爱人若爱其身','一年之计在于春','不迁怒，不贰过','读书破万卷'],0,'“爱人若爱其身”（《墨子》）同样倡导关爱他人。','黄冈名卷');
  Q('bsd',3,3,'下列句子中，没有使用拟人修辞手法的是？',['天上的云朵像一只只绵羊。','风儿轻轻地唱着摇篮曲。','花儿绽开了灿烂的笑脸。','小溪一路欢歌奔向远方。'],0,'把云朵比作绵羊是比喻句，其余三句都是拟人句。','北师大期末卷');
  Q('sjb',3,3,'“每逢佳节倍思亲”中的“山东”在古代指的是？',['华山以东','现在的山东省','泰山以东','太行山以东'],0,'王维诗中的“山东”指华山以东（作者家乡蒲州在华山以东）。','苏教期末卷');
  Q('jj',3,3,'下列词语中，全部带有“手部动作”的一组是？',['拍、打、提、拉','看、盯、瞄、瞧','跑、跳、踩、踢','喊、叫、吵、嚷'],0,'提手旁的“拍、打、提、拉”都与手部动作有关。','冀教同步卷');
  Q('general',3,3,'修改病句：“我穿上了新衣服和新帽子。”最恰当的修改方式是？',['把“和”改为“，戴上了”','把“穿上”改为“戴上”','删去“新衣服”','不用修改'],0,'衣服用“穿”，帽子必须搭配动词“戴”，不能说“穿帽子”。','实验班提优');
  J('pep',3,3,'【判断】《卖火柴的小女孩》的作者是丹麦童话作家安徒生。',true,'正确！安徒生被誉为“世界童话之王”。','同步期末卷');
  J('pep',3,3,'【判断】“天门中断楚江开”中的“楚江”指的是黄河。',false,'错误！“楚江”指的是长江中下游流经古楚国一带的江段。','黄冈小状元');
  F('pep',3,3,'古诗默写：乱入池中看不见，闻歌始觉（  ）。','有人来','出自王昌龄《采莲曲》。','53天天练');
  F('pep',3,3,'名言默写：与人善言，暖于布帛；伤人以言，深于（  ）。','矛戟','出自《荀子》，提醒我们说话要友善。','黄冈名卷');
  F('sjb',3,3,'成语填空：张牙舞（  ）、提心吊（  ）（只填第一个空）。','爪','张牙舞爪、提心吊胆。','苏教同步卷');
  F('general',3,3,'古诗默写：牧童骑黄牛，歌声振林（  ）。','樾','出自袁枚《所见》，“林樾”指道旁成荫的树。','名校期末真题');

  // ===== 四年级 =====
  Q('pep',4,4,'《爬山虎的脚》的作者是哪位著名作家和教育家？',['叶圣陶','巴金','老舍','朱自清'],0,'叶圣陶通过连续细致的观察写出了《爬山虎的脚》。','同步期末卷');
  Q('pep',4,4,'“为中华之崛起而读书”是哪位伟人少年时代立下的宏伟志向？',['周恩来','孙中山','毛泽东','朱德'],0,'12岁的周恩来在沈阳东关模范学校说出了这句震古烁今的誓言。','53天天练');
  Q('pep',4,4,'下列动物的“家”搭配错误的一项是？',['鱼 — 鱼穴','鸟 — 鸟巢','虎 — 虎穴','马 — 马厩'],0,'鱼生活在鱼塘/水中，不说“鱼穴”；鸟巢、虎穴、马厩都正确。','黄冈小状元');
  Q('pep',4,4,'“好问则裕，自用则小”告诉我们什么道理？',['虚心请教就会进步，固执自满就会落后','东西买得越多越好','问问题要花钱','不要自己动脑筋'],0,'出自《尚书》，提倡勤学好问。','实验班提优');
  Q('bsd',4,4,'下列词语中，用来形容人物“神态”的一组是？',['眉清目秀、慈眉善目','震耳欲聋、窃窃私语','人山人海、鸦雀无声','腾云驾雾、上天入地'],0,'眉清目秀、慈眉善目描写外貌神态；其余分别写声音、场面、本领。','北师大期末卷');
  Q('sjb',4,4,'“醉卧沙场君莫笑，古来征战几人回”中的“沙场”指的是？',['战场','沙漠里的操场','海滩','建筑工地'],0,'出自王翰《凉州词》，“沙场”指古战场。','苏教期末卷');
  Q('jj',4,4,'“智能之士，不学不成，不问不知”这句话是汉代哪位思想家说的？',['王充','孔子','孟子','韩愈'],0,'出自东汉王充《论衡》。','冀教期末卷');
  J('pep',4,4,'【判断】《纪昌学射》告诉我们：无论学什么技艺，都要从基本功练起。',true,'正确！飞卫先让纪昌练眼力，打牢基本功后才教射箭。','53天天练');
  J('general',4,4,'【判断】“梅须逊雪三分白，雪却输梅一段香”说明梅花不如白雪。',false,'错误！它说明梅花和雪各有长处、各有所短。','黄冈名卷');
  F('pep',4,4,'古诗默写：生当作人杰，死亦为（  ）。','鬼雄','出自李清照《夏日绝句》。','同步期末卷');
  F('pep',4,4,'古诗默写：空山不见人，但闻（  ）。','人语响','出自王维《鹿柴》。','53天天练');
  F('pep',4,4,'谚语补全：机不可失，（  ）。','时不再来','提醒人们抓住难得的时机。','黄冈小状元');
  F('bsd',4,4,'古诗默写：返景入深林，复照（  ）。','青苔上','出自王维《鹿柴》。','北师大期末卷');

  // ===== 五年级 =====
  Q('pep',5,5,'《白鹭》开篇说“白鹭是一首精巧的诗”，作者是？',['郭沫若','冰心','巴金','老舍'],0,'郭沫若用散文诗般的语言赞美白鹭色素与身段的配合。','53天天练');
  Q('pep',5,5,'“居安思危，戒奢以俭”出自唐代名臣魏征的哪篇文章？',['《谏太宗十思疏》','《师说》','《陋室铭》','《爱莲说》'],0,'提醒人们在安逸时要想到潜在危险，崇尚节俭。','黄冈小状元');
  Q('pep',5,5,'《将相和》中的“将”和“相”分别指战国时期的哪两位人物？',['廉颇和蔺相如','关羽和诸葛亮','岳飞和秦桧','李广和萧何'],0,'“将”是大将军廉颇，“相”是上卿蔺相如。','名校期末真题');
  Q('pep',5,5,'下列哪部民间故事不属于“中国古代四大民间传说”？',['《愚公移山》','《牛郎织女》','《孟姜女哭长城》','《白蛇传》'],0,'中国四大民间传说是《牛郎织女》《孟姜女》《梁山伯与祝英台》《白蛇传》。','实验班提优');
  Q('bsd',5,5,'“敏而好学，不耻下问”出自哪部儒家经典？',['《论语》','《孟子》','《道德经》','《庄子》'],0,'记录孔子及其弟子言行的语录体著作《论语》。','北师大期末卷');
  Q('sjb',5,5,'《水浒传》中，“倒拔垂杨柳”的英雄好汉是？',['鲁智深','林冲','武松','李逵'],0,'花和尚鲁智深力大无穷，曾在大相国寺倒拔垂杨柳。','苏教期末卷');
  Q('jj',5,5,'“问渠那得清如许？为有源头活水来”告诉我们读书学习要？',['不断吸收新知识，保持头脑常新','只喝山泉水','每天去河边散步','背诵一本书就够了'],0,'出自朱熹《观书有感》，以活水比喻不断学习新知。','冀教期末卷');
  J('pep',5,5,'【判断】《圆明园的毁灭》用大量篇幅写圆明园昔日的辉煌，是为了反衬它被毁灭的巨大损失，激发爱国情怀。',true,'正确！这是经典的“反衬”写法。','黄冈名卷');
  F('pep',5,5,'古诗默写：九州生气恃风雷，万马齐喑究（  ）。','可哀','出自清代龚自珍《己亥杂诗》。','名校期末真题');
  F('pep',5,5,'名言默写：莫等闲，白了少年头，（  ）！','空悲切','出自岳飞《满江红》。','53天天练');
  F('pep',5,5,'古诗默写：山外青山楼外楼，西湖歌舞（  ）？','几时休','出自林升《题临安邸》。','黄冈小状元');
  F('general',5,5,'文学常识：我国第一部纪传体通史《史记》的作者是西汉史学家（  ）。','司马迁','司马迁著《史记》，被鲁迅誉为“史家之绝唱，无韵之离骚”。','实验班提优');

  // ===== 六年级 =====
  Q('pep',6,6,'《草原》一文的作者老舍，原名是？',['舒庆春','周树人','李尧棠','沈德鸿'],0,'老舍原名舒庆春，字舍予，人民艺术家。','53天天练');
  Q('pep',6,6,'“伯牙破琴绝弦，终身不复鼓琴”是因为？',['知音锺子期去世，世上再无知音','琴弦质量不好断了','伯牙不想再学琴','伯牙要去打仗'],0,'由此产生了“高山流水遇知音”的千古佳话。','黄冈小状元');
  Q('pep',6,6,'鲁迅先生的《少年闰土》选自他的哪部短篇小说集？',['《呐喊》（《故乡》节选）','《朝花夕拾》','《野草》','《彷徨》'],0,'《故乡》收录于鲁迅第一部小说集《呐喊》。','名校期末真题');
  Q('pep',6,6,'“穷则变，变则通，通则久”出自我国哪部古老经典？',['《周易》','《礼记》','《诗经》','《左传》'],0,'意为事物发展到极点就要变革，变革就能通达长久。','实验班提优');
  Q('bsd',6,6,'“野旷天低树，江清月近人”表达了诗人孟浩然怎样的心境？',['羁旅他乡的孤独愁思','凯旋归来的喜悦','田园劳作的快乐','登高望远的豪情'],0,'出自《宿建德江》，以清冷江月衬托游子羁旅孤愁。','北师大期末卷');
  Q('sjb',6,6,'下列诗句中，与传统节日“寒食节”有关的是？',['春城无处不飞花，寒食东风御柳斜','今夜月明人尽望，不知秋思落谁家','千门万户曈曈日，总把新桃换旧符','遥知兄弟登高处，遍插茱萸少一人'],0,'出自韩翃《寒食》，描写长安寒食节风光。','苏教期末卷');
  Q('jj',6,6,'“有意栽花花不发，无心插柳柳成荫”常用来说明？',['很多事顺其自然反而意外收获','种花比种柳树难','柳树不需要浇水','花朵没有树叶好看'],0,'出自《增广贤文》。','冀教期末卷');
  J('pep',6,6,'【判断】《两小儿辩日》中，孔子面对两个孩子的争论“不能决也”，体现了他实事求是、知之为知之的治学态度。',true,'正确！孔子不强不知以为知，令人敬佩。','黄冈小状元');
  F('pep',6,6,'古诗默写：黑云翻墨未遮山，白雨跳珠（  ）。','乱入船','出自苏轼《六月二十七日望湖楼醉书》。','53天天练');
  F('pep',6,6,'古诗默写：稻花香里说丰年，听取（  ）。','蛙声一片','出自辛弃疾《西江月·夜行黄沙道中》。','名校期末真题');
  F('pep',6,6,'古诗默写：一水护田将绿绕，两山排闼（  ）。','送青来','出自王安石《书湖阴先生壁》。','实验班提优');
  F('general',6,6,'名言默写：书到用时方恨少，（  ）。','事非经过不知难','出自《增广贤文》，强调多读书、多实践。','黄冈名卷');

  // ===== 新增 8 篇高质量语文阅读理解短文（1~6 年级全覆盖） =====
  var r1 = '夏天的池塘真热闹！碧绿的荷叶像一个个大圆盘，挨挨挤挤地铺满水面。粉红的荷花从大圆盘之间冒出来，有的才展开两三片花瓣儿，有的全展开了，露出嫩黄色的小莲蓬。小青蛙蹲在荷叶上，“呱呱”地放声歌唱。';
  R('pep',1,2,r1,'短文中把碧绿的荷叶比喻成了什么？',['一个个大圆盘','一把把小雨伞','一朵朵白云','一只只小船'],0,'文中明确写道：“碧绿的荷叶像一个个大圆盘”。','53天天练');
  R('pep',1,2,r1,'是谁蹲在荷叶上放声歌唱？',['小青蛙','小蜻蜓','小金鱼','小鸭子'],0,'最后一句写“小青蛙蹲在荷叶上，‘呱呱’地放声歌唱”。','53天天练');

  var r2 = '小猴子下山来，走到一块玉米地里，看见玉米结得又大又多，非常高兴，就掰了一个扛着往前走。后来他看见满树桃子，就扔了玉米去摘桃子；看见满地西瓜，又扔了桃子去摘西瓜；最后看见一只可爱的小兔子，又扔了西瓜去追小兔子，结果小兔子跑进树林不见了，小猴子只好空着手回家去。';
  R('pep',1,2,r2,'小猴子最后为什么空着手回家了？',['因为他做事三心二意、见异思迁','因为他太累拿不动','因为玉米和西瓜都坏了','因为他送给朋友了'],0,'小猴子看一样扔一样，没有明确目标，所以一无所获。','黄冈小状元');
  R('sjb',1,2,r2,'小猴子最后一次扔掉的东西是什么？',['西瓜','玉米','桃子','香蕉'],0,'最后看见小兔子时，他“扔了西瓜去追小兔子”。','苏教同步卷');

  var r3 = '赵州桥非常雄伟。桥长五十多米，有九米多宽。这么长的桥，全部用石头砌成，下面没有桥墩，只有一个拱形的大桥洞，横跨在三十七米多宽的河面上。大桥洞顶上的左右两边，还各有两个拱形的小桥洞。这种设计，在建桥史上是一个创举，既减轻了流水对桥身的冲击力，又减轻了桥身的重量，节省了石料。';
  R('pep',3,3,r3,'赵州桥大桥洞顶上左右两边各设两个小桥洞，有什么好处？',['减轻流水冲击力、减轻桥身重量并节省石料','只是为了外观好看','方便小船从上面开过去','为了多用一些石头'],0,'文末用“既……又……”清楚说明了这项创举的两大好处。','黄冈小状元');
  R('pep',3,3,r3,'选段第一句“赵州桥非常雄伟”在段中起什么作用？',['总起句（中心句），概括整段主要意思','过渡句','总结句','反问句'],0,'先总写“非常雄伟”，再用长度、宽度和精巧结构具体说明。','名校期末真题');

  var r4 = '蚂蚁虽然身材渺小，却是自然界著名的“大力士”和“团结模范”。一只蚂蚁能举起超过自身体重几十倍的食物。当它们发现一块大面包屑时，侦察蚁会立刻释放气味信号叫来同伴，几十只蚂蚁齐心协力，迈着整齐的步伐，把战利品稳稳地搬回巢穴。';
  R('bsd',3,4,r4,'当侦察蚁发现大面包屑时，它怎样通知同伴？',['释放气味信号','大声呼喊','挥舞触角发光','在地上画箭头'],0,'文中原句：“侦察蚁会立刻释放气味信号叫来同伴”。','北师大期末卷');
  R('general',3,4,r4,'这篇短文主要赞扬了蚂蚁的什么特点？',['力气大且团结协作','跑得最快','颜色最鲜艳','喜欢单独行动'],0,'开头即点明蚂蚁是“大力士”和“团结模范”。','53天天练');

  var r5 = '蟋蟀的住宅大多选在排水优良、并且有温和阳光的朝南斜坡上。它不利用现成的洞穴，它的舒服的住宅是自己一点儿一点儿挖掘的，从大厅一直到卧室。工具那样柔弱，工程却那样伟大，难怪法国昆虫学家法布尔称它为“伟大的工程”。';
  R('pep',4,4,r5,'蟋蟀选择住宅地址的两个重要条件是什么？',['排水优良、有温和阳光','阴暗潮湿、靠近水边','越高越好、风越大越好','直接抢占别的虫子的洞'],0,'首句写明：“排水优良、并且有温和阳光的朝南斜坡”。','黄冈名卷');
  R('pep',4,4,r5,'作者为什么把蟋蟀的住宅称为“伟大的工程”？',['因为蟋蟀用极其柔弱的工具，靠自己一点点挖出了结构考究的住宅','因为洞穴比楼房还大','因为用了水泥和砖块','因为花了一百年时间'],0,'工具柔弱与住宅舒适考究形成强烈反差，赞叹蟋蟀吃苦耐劳的精神。','实验班提优');

  var r6 = '桂花摇落以后，挑去小枝小叶，晒上几天太阳，收在铁盒子里，可以加在茶叶里泡茶，过年时还可以做糕饼。全年，整个村子都浸在桂花的香气里。母亲常说：“这里的桂花再香，也比不上家乡院子里的桂花。”';
  R('pep',5,5,r6,'“全年，整个村子都浸在桂花的香气里”中，一个“浸”字妙在哪里？',['把无形的香气写得像水一样浓郁饱满，充满整个村子','说明村子被雨水淹了','说明桂花掉进水里了','说明桂花只有秋天香'],0,'“浸”字化无形为有形，极写桂花香气之浓、持续时间之长。','实验班提优');
  R('pep',5,5,r6,'母亲为什么说外地的桂花“比不上家乡院子里的桂花”？',['寄托了母亲对故乡深深的思念与眷恋','外地的桂花根本不香','家乡的桂花个头更大','母亲没闻过外地的桂花'],0,'不是桂花本身香不香，而是浓浓的思乡之情让故乡的一切无可替代。','名校期末真题');

  var r7 = '书是人类进步的阶梯。读一本好书，就像与一位高尚的人对话。当你感到迷茫时，书本会为你点亮一盏明灯；当你骄傲自满时，书本会提醒你山外有山、天外有天。坚持每天阅读半小时，你的视野会越来越开阔，内心会越来越丰盈。';
  R('jj',5,6,r7,'选段中把书本比喻成了哪些事物？',['阶梯、高尚的人、明灯','汽车、飞机、火箭','花朵、大树、森林','高山、大海、星星'],0,'文中依次把书比作“阶梯”“高尚的人”和“明灯”。','冀教期末卷');
  R('general',5,6,r7,'这篇短文最核心的中心思想是？',['鼓励人们坚持阅读好书，从中汲取智慧与力量','买书要买最贵的','读书只要在考试前读就行','只能读故事书'],0,'全段围绕读书的好处展开，号召坚持每天阅读。','黄冈小状元');

  var r8 = '两小儿笑曰：“孰为汝多知乎？”孔子不能决也。面对两个孩子关于“太阳何时离人更近”的激烈争辩，大思想家孔子既没有胡乱敷衍，也没有仗着权威强行下结论，而是坦然承认自己无法判断。';
  R('pep',6,6,r8,'“孰为汝多知乎？”中的“孰”和“汝”分别是什么意思？',['谁；你','熟；如果','什么；我','为什么；他'],0,'“孰”意为“谁”，“汝”意为“你”，整句意为“谁说你智慧多呢？”','名校期末真题');
  R('pep',6,6,r8,'这个文言故事给我们的重要启示不包括哪一项？',['遇到不懂的问题要装懂蒙混过关','宇宙奥秘无穷，学无止境','要像两小儿一样善于观察、独立思考','要像孔子一样实事求是、知之为知之'],0,'孔子恰恰反对装懂，倡导实事求是的科学态度。','实验班提优');

  // ===== 新增 8 道语文听力/听辨题 =====
  L('pep',1,2,'听儿歌：小兔子乖乖，把门儿开开。不开不开我不开，妈妈没回来，谁来也不开。','🔊 听录音，小兔子为什么不开门？',['因为妈妈还没有回来','因为门锁坏了','因为小兔子睡着了','因为家里没人'],0,'儿歌明确说“妈妈没回来，谁来也不开”。','同步听力卷');
  L('pep',2,3,'听古诗：草长莺飞二月天，拂堤杨柳醉春烟。','🔊 听这句古诗，它描写的是哪个季节的景色？',['春天','夏天','秋天','冬天'],0,'“二月天”“草长莺飞”“杨柳”都是典型的春景。','53天天练');
  L('pep',3,4,'听词语听写：争奇斗艳、芬芳迷人、欣然怒放。','🔊 听录音，这三个词语最适合用来描写什么？',['盛开的鲜花','湍急的河流','高耸的雪山','奔跑的骏马'],0,'争奇斗艳、芬芳迷人、欣然怒放都是描写花朵竞相开放的优美成语。','黄冈小状元');
  L('bsd',3,5,'听歇后语：竹篮打水——一场空；芝麻开花——节节高。','🔊 听录音，“芝麻开花”的后半句是什么？',['节节高','一场空','照旧','有苦说不出'],0,'芝麻开花——节节高，比喻生活或成绩越来越好。','北师大期末卷');
  L('sjb',4,5,'听古诗：春风又绿江南岸，明月何时照我还。','🔊 听录音，这首《泊船瓜洲》的作者是宋代哪位诗人？',['王安石','苏轼','陆游','辛弃疾'],0,'王安石反复推敲，把“到、过、入、满”最终改定为绝妙的“绿”字。','苏教期末卷');
  L('pep',5,6,'听名著片段：武松在景阳冈三碗不过冈酒家喝了十八碗酒，赤手空拳打死了一只吊睛白额大虫。','🔊 听录音，这个经典桥段出自哪部四大名著？',['《水浒传》','《三国演义》','《西游记》','《红楼梦》'],0,'武松打虎是施耐庵《水浒传》中的经典情节。','名校期末真题');
  L('general',4,6,'听名言：黑发不知勤学早，白首方悔读书迟。','🔊 听录音，这句诗劝诫我们要珍惜什么？',['珍惜少年时光，趁早勤奋读书','多染黑头发','老了以后再读书','每天睡懒觉'],0,'出自颜真卿《劝学》，告诫青少年切莫虚度光阴。','黄冈名卷');
  L('general',5,6,'听成语线索：战国时赵括只会背诵兵书却不会灵活作战，长平之战导致四十万赵军大败。','🔊 听故事，这讲的是哪个著名成语？',['纸上谈兵','卧薪尝胆','破釜沉舟','负荆请罪'],0,'赵括“纸上谈兵”，比喻空谈理论而不能解决实际问题。','实验班提优');
})();

;
/* === js\bank\mega_vol2_math.js === */
/*
 * 数学全考卷超级扩容库 Vol.2（1~6 年级 × 全出版社 × 选择/判断/填空/易错应用）
 */
(function () {
  window.MEGA_EXAM_ITEMS = window.MEGA_EXAM_ITEMS || [];
  function Q(pub, minG, maxG, q, o, ansIdx, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'math', pub:pub, minG:minG, maxG:maxG, t:'c', kind:'mcq', q:q, o:o, a:o[ansIdx], e:e, source:src });
  }
  function J(pub, minG, maxG, q, ansBool, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'math', pub:pub, minG:minG, maxG:maxG, t:'j', kind:'judge', q:q, a:ansBool, e:e, source:src });
  }
  function F(pub, minG, maxG, q, a, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'math', pub:pub, minG:minG, maxG:maxG, t:'i', kind:'fill', q:q, a:Array.isArray(a)?a:[a], e:e, source:src });
  }

  // ===== 一年级 =====
  Q('pep',1,1,'最小的两位数与最大的一位数相差多少？',['1','9','10','11'],0,'最小两位数是 10，最大一位数是 9，10 - 9 = 1。','53天天练');
  Q('pep',1,1,'钟面上分针指向 12，时针指向 7，现在是几时？',['7 时','12 时','6 时','8 时'],0,'分针指 12，时针指几就是几时。','同步期末卷');
  Q('bsd',1,1,'用两个完全相同的正方形，一定可以拼成一个什么图形？',['长方形','三角形','圆','正方体'],0,'两个相同正方形并排拼在一起，长是宽的 2 倍，是长方形。','北师大同步卷');
  Q('sjb',1,1,'18 个位上的 8 表示 8 个一，十位上的 1 表示？',['1 个十','1 个一','10 个十','8 个十'],0,'十位上的数字几就表示几个十。','苏教同步卷');
  Q('jj',1,1,'下列立体图形中，放倒后能向任意方向滚动的是？',['球','正方体','长方体','三棱柱'],0,'球体表面光滑无棱角，可以向任意方向滚动。','冀教同步卷');
  J('pep',1,1,'【判断】“33”这个数中，两个“3”表示的意思是一样的。',false,'错误！十位上的 3 表示 3 个十，个位上的 3 表示 3 个一。','黄冈小状元');
  J('general',1,1,'【判断】任何数加上 0 或减去 0，结果都还是它本身。',true,'正确！0 表示没有，加 0 减 0 都不改变原数。','53天天练');
  F('pep',1,1,'找规律填数：2、4、6、8、（  ）、12。','10','每次增加 2，8 + 2 = 10。','同步期末卷');
  F('bsd',1,1,'小红有 12 支铅笔，送给弟弟 5 支，还剩（  ）支。','7','12 - 5 = 7 支。','北师大同步卷');
  F('general',1,1,'1 张 10 元可以换（  ）张 5 元。','2','5 + 5 = 10 元。','53天天练');

  // ===== 二年级 =====
  Q('pep',2,2,'测量一棵大树的高度，通常用什么长度单位最合适？',['米','厘米','毫米','千米'],0,'大树高度一般几米到十几米，用“米”作单位。','53天天练');
  Q('pep',2,2,'求 6 个 7 相加的和，下面列式最简便的是？',['6 × 7','6 + 7','7 + 6','6 + 6 + 6'],0,'求几个相同加数的和，用乘法计算最简便：6 × 7 = 42。','同步期末卷');
  Q('bsd',2,2,'从 36 里面连续减去 4，减几次正好减完？',['9 次','8 次','7 次','6 次'],0,'36 ÷ 4 = 9 次。','北师大期末卷');
  Q('sjb',2,2,'一条红领巾上有几个锐角和几个钝角？',['2 个锐角、1 个钝角','3 个锐角','1 个直角、2 个锐角','2 个钝角、1 个锐角'],0,'红领巾是钝角三角形，有 1 个钝角和 2 个锐角。','苏教期末卷');
  Q('jj',2,2,'用乘法口诀“四九三十六”不能直接计算下面哪道算式？',['36 - 9','4 × 9','36 ÷ 4','36 ÷ 9'],0,'乘法口诀用于乘除法，不能直接算减法 36 - 9。','冀教同步卷');
  J('pep',2,2,'【判断】黑板上的直角比三角尺上的直角大。',false,'错误！所有的直角都是 90°，一样大，与边的长短无关！','黄冈小状元');
  J('bsd',2,2,'【判断】每一句乘法口诀都能写出两道不同的乘法算式。',false,'错误！像“三三得九”“五五二十五”只能写出一道乘法算式。','北师大易错题');
  F('pep',2,2,'8 × 7 = 56，读作 8 乘 7 等于 56，所用的口诀是七八（  ）。','五十六','七八五十六。','53天天练');
  F('sjb',2,2,'1 时 = （  ）分。','60','1 小时等于 60 分钟。','苏教同步卷');
  F('general',2,2,'有 30 块糖，至少拿走（  ）块，就能正好平均分给 7 个小朋友。','2','30 ÷ 7 = 4 余 2，拿走余下的 2 块正好分完。','黄冈名卷');

  // ===== 三年级 =====
  Q('pep',3,3,'1 吨铁和 1000 千克棉花相比，哪一个更重？',['一样重','1 吨铁更重','1000 千克棉花更重','无法比较'],0,'经典陷阱题！1 吨 = 1000 千克，两者质量完全相等。','黄冈小状元');
  Q('pep',3,3,'要使 □28 × 3 的积是四位数，□ 里最小应填几？',['4','3','2','5'],0,'328×3=984（三位数），428×3=1284（四位数），所以最小填 4。','黄冈名卷');
  Q('pep',3,3,'下面图形中，阴影部分不能用 1/4 表示的是（假设四等分与不等分对比）：把圆任意分成 4 份取 1 份，对吗？',['不对，必须“平均分”成 4 份','对，只要分成 4 份就行','只能分成 2 份','无法判断'],0,'分数的核心前提是“平均分”！','53天天练');
  Q('bsd',3,3,'从正面观察一个正方体，看到的形状是？',['正方形','长方形','圆形','三角形'],0,'正方体 6 个面都是完全相同的正方形。','北师大同步卷');
  Q('bsd',3,3,'2026 年的 2 月份有多少天？',['28 天','29 天','30 天','31 天'],0,'2026 ÷ 4 有余数，2026 年是平年，2 月只有 28 天。','北师大期末卷');
  Q('sjb',3,3,'一张长 10 厘米、宽 6 厘米的长方形纸，剪下一个最大的正方形，这个正方形的周长是多少？',['24 厘米','40 厘米','32 厘米','16 厘米'],0,'最大正方形的边长等于原长方形的宽（6 厘米），周长 = 6 × 4 = 24 厘米。','苏教易错题');
  Q('jj',3,3,'408 ÷ 4 的商的中间有几个 0？',['1 个','0 个','2 个','3 个'],0,'408 ÷ 4 = 102，商的十位是 0，中间有 1 个 0。','冀教期末卷');
  J('pep',3,3,'【判断】两位数乘一位数，积可能是两位数，也可能是三位数。',true,'正确！例如 12×3=36（两位数），50×3=150（三位数）。','53天天练');
  J('pep',3,3,'【判断】周长相等的两个长方形，它们的长和宽一定分别相等。',false,'错误！例如长 5 宽 1（周长 12）和长 4 宽 2（周长 12），周长相等但长宽不同。','实验班提优');
  J('general',3,3,'【判断】0 除以任何不是 0 的数都得 0。',true,'正确！注意 0 不能作除数。','黄冈小状元');
  F('pep',3,3,'3 分 = （  ）秒。','180','1 分 = 60 秒，3 × 60 = 180 秒。','同步期末卷');
  F('pep',3,3,'5/7 里面有（  ）个 1/7。','5','分数单位是 1/7，分子是 5 就有 5 个 1/7。','53天天练');
  F('bsd',3,3,'下午 3 时用 24 时计时法表示是（  ）时。','15','3 + 12 = 15 时。','北师大期末卷');
  F('sjb',3,3,'边长是 100 厘米的正方形，面积是（  ）平方米。','1','100 厘米 = 1 米，1 × 1 = 1 平方米。','苏教期末卷');
  F('general',3,3,'小明面向东方站立，向左转 90° 后，他面向（  ）方。','北','面东背西、左北右南，向左转后面向北方。','黄冈小状元');

  // ===== 四年级 =====
  Q('pep',4,4,'1 公顷等于多少平方米？',['10000 平方米','100 平方米','1000 平方米','100000 平方米'],0,'边长 100 米的正方形面积是 1 公顷 = 100×100 = 10000 平方米。','53天天练');
  Q('pep',4,4,'在 850000000 这个数中，数字“8”在什么数位上？',['亿位','千万位','百万位','十亿位'],0,'从右往左第 9 位是亿位，表示 8 个亿。','同步期末卷');
  Q('pep',4,4,'烙一张饼正反面各需 2 分钟，平底锅每次最多烙 2 张饼，烙 3 张饼最少需要几分钟？',['6 分钟','8 分钟','4 分钟','12 分钟'],0,'经典统筹优化：前2分钟(1正2正)，中2分钟(1反3正)，后2分钟(2反3反)，共 6 分钟！','黄冈小状元');
  Q('bsd',4,4,'应用乘法分配律：101 × 45 可以简便转化成？',['100 × 45 + 1 × 45','100 × 45 + 1','100 × 45 × 1','101 × 40 + 5'],0,'把 101 拆成 100 + 1，分别乘 45 再相加得 4545。','北师大期末卷');
  Q('sjb',4,4,'一个三角形中，两个内角之和是 85°，这个三角形一定是？',['钝角三角形','锐角三角形','直角三角形','等边三角形'],0,'第三个角 = 180° - 85° = 95° > 90°，所以是钝角三角形。','苏教易错题');
  Q('jj',4,4,'从条形统计图中，我们最容易直观地看出什么？',['各种数量的多少','数量随时间增减的趋势','各部分占总数的百分比','平均数的精确公式'],0,'条形统计图长于比较数量多少；折线统计图长于看增减变化趋势。','冀教期末卷');
  J('pep',4,4,'【判断】不相交的两条直线一定互相平行。',false,'错误！必须加上前提“在同一平面内”！','黄冈名卷');
  J('pep',4,4,'【判断】两个完全一样的梯形一定可以拼成一个平行四边形。',true,'正确！把其中一个梯形倒置即可拼成平行四边形。','53天天练');
  J('general',4,4,'【判断】0.5 和 0.50 大小相等，计数单位也相同。',false,'错误！大小相等，但 0.5 计数单位是 0.1，0.50 计数单位是 0.01。','实验班提优');
  F('pep',4,4,'一个平角减去一个 65° 的锐角，剩下的角是（  ）度。','115','平角 180°，180 - 65 = 115°。','53天天练');
  F('pep',4,4,'把 6.995 保留两位小数约是（  ）。','7.00','千分位是 5 向前进一，注意保留两位小数末尾的 00 不能省！','实验班提优');
  F('bsd',4,4,'数对 (4, 3) 表示第 4 列第（  ）行。','3','数对规则：先列后行。','北师大同步卷');
  F('sjb',4,4,'一个等边三角形的周长是 27 厘米，它的每条边长是（  ）厘米。','9','27 ÷ 3 = 9 厘米。','苏教同步卷');

  // ===== 五年级 =====
  Q('pep',5,5,'两个质数的积一定是？',['合数','质数','奇数','偶数'],0,'两个质数相乘，积至少有 1、这两个质数和积本身共 3 个以上因数，必为合数。','黄冈名卷');
  Q('pep',5,5,'一个正方体的棱长扩大到原来的 2 倍，它的体积扩大到原来的几倍？',['8 倍','2 倍','4 倍','6 倍'],0,'V = a³，棱长扩大 2 倍，体积扩大 2×2×2 = 8 倍。','实验班提优');
  Q('pep',5,5,'3.6 ÷ 0.09 与下面哪道算式的得数相等？',['360 ÷ 9','36 ÷ 9','3.6 ÷ 9','3600 ÷ 9'],0,'除数和被除数同时扩大 100 倍，商不变：360 ÷ 9 = 40。','53天天练');
  Q('bsd',5,5,'一个长方体最多有几条棱长度相等？',['8 条','4 条','6 条','12 条'],0,'当长方体有两个相对的面是正方形时，有 8 条棱长度相等。','北师大易错题');
  Q('sjb',5,5,'如果 x = 4 是方程 3x + a = 20 的解，那么 a 等于多少？',['8','4','12','6'],0,'代入 x=4：12 + a = 20，解得 a = 8。','苏教期末卷');
  Q('jj',5,5,'口袋里有 5 个红球和 2 个白球，任意摸 1 个球，摸到哪种球的可能性更大？',['红球','白球','一样大','不可能摸到白球'],0,'红球数量多，摸到红球的概率 5/7 更大。','冀教同步卷');
  J('pep',5,5,'【判断】所有的偶数都是合数。',false,'错误！2 是偶数，但 2 是质数不是合数。','黄冈小状元');
  J('pep',5,5,'【判断】两个面积相等的三角形一定能拼成一个平行四边形。',false,'错误！必须“完全一样（形状和大小都相同）”才能拼成。','实验班提优');
  F('pep',5,5,'一个长方体长 5 厘米、宽 4 厘米、高 3 厘米，体积是（  ）立方厘米。','60','5 × 4 × 3 = 60 立方厘米。','同步期末卷');
  F('pep',5,5,'一个梯形上底 6 厘米、下底 10 厘米、高 5 厘米，面积是（  ）平方厘米。','40','(6 + 10) × 5 ÷ 2 = 40 平方厘米。','53天天练');
  F('bsd',5,5,'18 和 24 的最大公因数是（  ）。','6','18=6×3，24=6×4，最大公因数是 6。','北师大期末卷');
  F('general',5,5,'0.25 × 3.7 × 4 的简便计算结果是（  ）。','3.7','0.25 × 4 = 1，1 × 3.7 = 3.7。','黄冈名卷');

  // ===== 六年级 =====
  Q('pep',6,6,'一个圆的周长是 12.56 厘米（π 取 3.14），它的半径是多少厘米？',['2 厘米','4 厘米','3 厘米','6.28 厘米'],0,'r = C ÷ (2π) = 12.56 ÷ 6.28 = 2 厘米。','53天天练');
  Q('pep',6,6,'甲数比乙数多 25%，那么乙数比甲数少百分之几？',['20%','25%','30%','15%'],0,'设乙为 4，甲为 5，乙比甲少 (5-4)÷5 = 20%！六年级超高频易错题。','实验班提优');
  Q('pep',6,6,'在比例 3 : 4 = 9 : 12 中，如果内项 4 加上 8，要使比例仍然成立，外项 12 应该？',['乘 3（或加上 24）','加上 8','乘 2','加上 12'],0,'4 变成 12 扩大了 3 倍，外项积也要扩大 3 倍，所以 12 应乘 3 变为 36。','黄冈名卷');
  Q('bsd',6,6,'一种商品原价 200 元，现价 160 元，这种商品打了几折？',['八折','二折','八五折','七五折'],0,'160 ÷ 200 = 0.8 = 80%，即打八折。','北师大期末卷');
  Q('sjb',6,6,'把 10 克糖放入 100 克水中，糖与糖水的质量比是？',['1 : 11','1 : 10','10 : 1','1 : 9'],0,'糖水重 10+100=110 克，糖:糖水 = 10:110 = 1:11。','苏教易错题');
  Q('jj',6,6,'如果圆柱与圆锥等底等体积，圆柱的高是 6 厘米，那么圆锥的高是？',['18 厘米','2 厘米','6 厘米','12 厘米'],0,'等底等体积时，圆锥的高是圆柱高的 3 倍：6 × 3 = 18 厘米。','冀教期末卷');
  J('pep',6,6,'【判断】发芽率、出勤率和合格率最高都可以超过 100%。',false,'错误！部分量不可能超过总量，这些百分率最高只能是 100%。','黄冈小状元');
  J('pep',6,6,'【判断】速度一定，路程和时间成正比例关系。',true,'正确！路程 ÷ 时间 = 速度（比值一定），成正比例。','53天天练');
  F('pep',6,6,'3/5 的倒数是（  ）。','5/3','互为倒数的两个数乘积为 1，分子分母颠倒即可。','同步期末卷');
  F('pep',6,6,'把 0.6 : 0.9 化成最简整数比是（  ）。','2:3','同时乘 10 得 6:9，再同除以 3 得 2:3。','53天天练');
  F('bsd',6,6,'一件衣服打七五折后卖 150 元，这件衣服原价是（  ）元。','200','150 ÷ 0.75 = 200 元。','北师大期末卷');
  F('general',6,6,'某车间甲组占总人数的 5/11，若从乙组调 4 人到甲组，两组人数相等，原来总共有（  ）人。','88','乙比甲多 6/11 - 5/11 = 1/11，调 4 人相等说明原本差 8 人，总人数 = 8 ÷ (1/11) = 88 人。','实验班提优');
})();

;
/* === js\bank\mega_vol2_english.js === */
/*
 * 英语全考卷超级扩容库 Vol.2（3~6 年级 × 全出版社 × 单选/判断/填空/阅读理解/听力理解）
 */
(function () {
  window.MEGA_EXAM_ITEMS = window.MEGA_EXAM_ITEMS || [];
  function Q(pub, minG, maxG, q, o, ansIdx, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'english', pub:pub, minG:minG, maxG:maxG, t:'c', kind:'mcq', q:q, o:o, a:o[ansIdx], e:e, source:src });
  }
  function F(pub, minG, maxG, q, a, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'english', pub:pub, minG:minG, maxG:maxG, t:'i', kind:'fill', q:q, a:Array.isArray(a)?a:[a], e:e, source:src });
  }
  function R(pub, minG, maxG, passage, q, o, ansIdx, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'english', pub:pub, minG:minG, maxG:maxG, t:'c', kind:'reading', passage:passage, q:q, o:o, a:o[ansIdx], e:e, source:src });
  }
  function L(pub, minG, maxG, txt, q, o, ansIdx, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'english', pub:pub, minG:minG, maxG:maxG, t:'c', kind:'listening', listen:txt, listenLang:'en-US', tts:txt, q:q, o:o, a:o[ansIdx], e:e, source:src });
  }

  // ===== 三年级英语 =====
  Q('pep',3,3,'— Who is that woman? — ___ is my mother.',['She','He','It','They'],0,'woman 是女性，代词用 She。','53天天练');
  Q('pep',3,3,'— Do you like pears? — Yes, I ___.',['do','am','is','can'],0,'Do you ...? 的肯定回答是 Yes, I do.','同步期末卷');
  Q('pep',3,3,'Look at the giraffe! It is so ___.',['tall','short','small','thin'],0,'长颈鹿（giraffe）的典型特征是高（tall）。','黄冈小状元');
  Q('wys',3,3,'— What\'s this? — It\'s ___ English book.',['an','a','two','are'],0,'English 以元音音素开头，用不定冠词 an。','外研社同步卷');
  Q('sjb',3,3,'— Goodbye, Miss Li. — ___, Liu Tao.',['Goodbye','Good morning','Hello','Nice to meet you'],0,'道别时互说 Goodbye。','译林同步卷');
  Q('jj',3,3,'I have two ___ and one nose.',['eyes','eye','an eye','a eye'],0,'two 后接可数名词复数 eyes。','冀教同步卷');
  F('pep',3,3,'写出英文数字：three + five = (  ).','eight','3 + 5 = 8 (eight)。','53天天练');
  F('wys',3,3,'用 is / are 填空：This (  ) my father.','is','This 是单数指示代词，配 is。','外研社同步卷');
  F('sjb',3,3,'根据中文写单词：红色的英语是 (  ).','red','红色 = red。','译林同步卷');

  // ===== 四年级英语 =====
  Q('pep',4,4,'— Let\'s clean the classroom! — ___!',['OK','Thank you','Goodbye','Excuse me'],0,'响应 Let\'s ... 的建议常用 OK! / Good idea!','同步期末卷');
  Q('pep',4,4,'— Is she in the study? — No, she ___. She is in the kitchen.',['isn\'t','is','aren\'t','doesn\'t'],0,'Is she ...? 否定回答 No, she isn\'t.','53天天练');
  Q('pep',4,4,'What would you like ___ dinner?',['for','to','in','at'],0,'一日三餐前用介词 for（for breakfast / lunch / dinner）。','黄冈小状元');
  Q('wys',4,4,'Can you jump high? Yes, I ___.',['can','do','am','is'],0,'Can you ...? 肯定回答 Yes, I can.','外研社期末卷');
  Q('sjb',4,4,'— How many ___ do you have? — I have twelve.',['mangoes','mango','a mango','milks'],0,'How many 接复数，mango 的复数是 mangoes。','译林期末卷');
  Q('jj',4,4,'Let\'s go to the ___ to buy some new clothes.',['clothes shop','hospital','zoo','park'],0,'买新衣服去服装店（clothes shop）。','冀教期末卷');
  F('pep',4,4,'用介词填空：The picture is (  ) the wall.','on','挂在墙上用介词 on（on the wall）。','53天天练');
  F('wys',4,4,'用动词-ing 填空：Lingling is (  ) (swim) in the pool.','swimming','swim 属于重读闭音节，双写 m 加 ing：swimming。','外研社期末卷');
  F('jj',4,4,'根据中文写单词：图书馆的英语是 (  ).','library','图书馆 = library。','冀教同步卷');

  // ===== 五年级英语 =====
  Q('pep',5,5,'— Which season do you like best? — ___. I can make a snowman.',['Winter','Summer','Spring','Autumn'],0,'堆雪人（make a snowman）是在冬天（Winter）。','黄冈小状元');
  Q('pep',5,5,'Tree Planting Day is in ___.',['March','January','June','October'],0,'植树节是 3 月 12 日，在三月（March）。','53天天练');
  Q('pep',5,5,'— Are these books yours? — Yes, they are ___.',['mine','my','me','I'],0,'空后无名词，用名词性物主代词 mine（= my books）。','名校期末真题');
  Q('wys',5,5,'There ___ some milk in the glass.',['is','are','am','be'],0,'milk 是不可数名词，There be 句型中用单数 is。','外研社期末卷');
  Q('sjb',5,5,'— What does your father do? — He is a ___. He drives a bus.',['driver','teacher','doctor','cook'],0,'开公交车的是司机（driver）。','译林期末卷');
  Q('jj',5,5,'Beijing is the capital city ___ China.',['of','in','on','at'],0,'……的首都：the capital city of ...','冀教期末卷');
  F('pep',5,5,'写出序数词：one → first, two → (  ).','second','第二是 second。','53天天练');
  F('sjb',5,5,'用三单填空：He often (  ) (watch) TV on Sundays.','watches','以 ch 结尾的动词三单加 es：watches。','译林期末卷');
  F('general',5,5,'用介词填空：My birthday is (  ) May 1st.','on','具体到某一天前面用介词 on（on May 1st）。','黄冈名卷');

  // ===== 六年级英语 =====
  Q('pep',6,6,'— How ___ are you? — I am 1.62 metres.',['tall','heavy','old','long'],0,'回答身高 1.62 米，提问用 How tall。','53天天练');
  Q('pep',6,6,'My brother is two years ___ than me.',['older','old','oldest','more old'],0,'句中有 than，用比较级 older。','黄冈小状元');
  Q('pep',6,6,'Did you ___ a film last night?',['see','saw','sees','seeing'],0,'助动词 Did 后面必须恢复动词原形 see！','名校期末真题');
  Q('wys',6,6,'He is playing the suona, ___ the phone rings.',['but','and','or','so'],0,'外研社核心句型：正在做某事，突然另一件事打断，用连词 but。','外研社期末卷');
  Q('sjb',6,6,'To keep safe, we must wait for the ___ light before crossing the road.',['green','red','yellow','blue'],0,'绿灯行（green light），红灯停。','译林期末卷');
  Q('jj',6,6,'Before breakfast, Li Ming always ___ his teeth.',['brushes','brush','brushed','brushing'],0,'always 提示一般现在时，三单 Li Ming 配 brushes。','冀教期末卷');
  F('pep',6,6,'用过去式填空：Yesterday I (  ) (buy) a gift for my mom.','bought','buy 的不规则过去式是 bought。','实验班提优');
  F('wys',6,6,'用名词复数填空：There are many (  ) (box) on the floor.','boxes','以 x 结尾的名词复数加 es：boxes。','外研社期末卷');
  F('general',6,6,'用动词原形填空：We are going to (  ) (visit) the museum tomorrow.','visit','be going to 后接动词原形 visit。','名校期末真题');

  // ===== 新增 6 篇英语短文阅读理解（3~6 年级） =====
  var er1 = 'Hi! I am Ben. Look at my schoolbag. It is blue and big. What is in it? There are two storybooks, a maths book, an English book and a black pencil box. In the pencil box, I have three pencils, a ruler and an eraser.';
  R('pep',3,4,er1,'What colour is Ben\'s schoolbag?',['Blue.','Black.','Red.','Green.'],0,'文中原句：It is blue and big.','53天天练');
  R('pep',3,4,er1,'How many pencils are there in Ben\'s pencil box?',['Three.','Two.','One.','Four.'],0,'文中原句：I have three pencils.','53天天练');

  var er2 = 'My name is Lily. I love animals. On my uncle\'s farm, there are many cute animals. There are ten ducks, six sheep, four cows and two horses. The ducks are swimming in the pond. The sheep are eating green grass. I often help my uncle feed the ducks.';
  R('wys',4,5,er2,'Where are the animals?',['On Lily\'s uncle\'s farm.','In a city zoo.','At Lily\'s school.','In a big park.'],0,'文中原句：On my uncle\'s farm.','外研社期末卷');
  R('sjb',4,5,er2,'What are the sheep doing?',['They are eating green grass.','They are swimming in the pond.','They are running.','They are sleeping.'],0,'文中原句：The sheep are eating green grass.','译林期末卷');

  var er3 = 'There are four seasons in a year: spring, summer, autumn and winter. Spring is warm and green. Flowers bloom everywhere. Summer is hot and sunny. We can eat ice cream and swim. Autumn is cool and golden. Farmers are busy harvesting crops. Winter is cold and snowy. Children love making snowmen.';
  R('jj',4,6,er3,'Which season is cool and golden?',['Autumn.','Spring.','Summer.','Winter.'],0,'文中原句：Autumn is cool and golden.','冀教期末卷');
  R('general',4,6,er3,'What can we do in summer according to the passage?',['Eat ice cream and swim.','Make snowmen.','Harvest crops.','Plant trees only.'],0,'文中原句：We can eat ice cream and swim.','黄冈小状元');

  var er4 = 'Last Saturday was Sarah\'s twelfth birthday. Her parents had a big party for her at home. Her friends came and brought many gifts. Sarah\'s mother made a delicious chocolate cake. They sang the birthday song, ate the cake and played interesting games. Everyone had a wonderful time.';
  R('pep',5,6,er4,'How old was Sarah last Saturday?',['12 years old.','11 years old.','10 years old.','13 years old.'],0,'twelfth birthday 表示 12 岁生日。','名校期末真题');
  R('pep',5,6,er4,'Who made the chocolate cake?',['Sarah\'s mother.','Sarah\'s father.','Sarah\'s friends.','Sarah herself.'],0,'文中原句：Sarah\'s mother made a delicious chocolate cake.','实验班提优');

  // ===== 新增 10 道英语听力理解题（3~6 年级） =====
  L('pep',3,4,'Hello! I am Chen Jie. I would like some bread and milk for breakfast.','en-US','🔊 听录音，Chen Jie 早饭想吃什么？',['面包和牛奶','鸡蛋和面条','米饭和鱼','汉堡和果汁'],0,'录音原文：bread and milk for breakfast.','53天天练');
  L('wys',3,4,'Happy birthday, Sam! Here is your present. It is a blue toy car!','en-US','🔊 听录音，Sam 收到的生日礼物是什么？',['蓝色玩具小汽车','红色风筝','黄色足球','绿色书包'],0,'录音原文：It is a blue toy car!','外研社同步卷');
  L('sjb',3,4,'Look at my new jacket. It is brown and very nice.','en-US','🔊 听录音，这件新夹克是什么颜色的？',['棕色 (brown)','黑色 (black)','白色 (white)','黄色 (yellow)'],0,'录音原文：It is brown and very nice.','译林同步卷');
  L('pep',4,5,'It is 7:30 in the morning. Hurry up, John! It is time to go to school.','en-US','🔊 听录音，现在是几点，John 该去做什么了？',['7:30，该去上学了','7:00，该吃晚饭了','8:30，该睡觉了','6:30，该起床了'],0,'录音原文：It is 7:30 ... time to go to school.','黄冈小状元');
  L('jj',4,5,'My father is a farmer. He works on a big farm and grows vegetables.','en-US','🔊 听录音，爸爸的职业是什么？',['农民 (farmer)','医生 (doctor)','厨师 (cook)','司机 (driver)'],0,'录音原文：My father is a farmer.','冀教期末卷');
  L('pep',5,6,'Usually I go to school by bike, because it is good exercise. Sometimes I walk.','en-US','🔊 听录音，说话人通常怎么去上学？',['骑自行车 (by bike)','乘地铁 (by subway)','坐小汽车 (by car)','乘公交车 (by bus)'],0,'录音原文：Usually I go to school by bike.','名校期末真题');
  L('wys',5,6,'Daming is going to study Physics and Chemistry in middle school this September.','en-US','🔊 听录音，大明今年九月升入中学后要学习哪两门新学科？',['物理和化学','美术和音乐','体育和语文','历史和地理'],0,'录音原文：Physics（物理）and Chemistry（化学）。','外研社期末卷');
  L('sjb',5,6,'Don\'t throw rubbish on the ground. We should put it in the bin to keep our city clean.','en-US','🔊 听录音，我们应该把垃圾放在哪里？',['垃圾桶里 (in the bin)','地上','书桌里','河里'],0,'录音原文：put it in the bin.','译林期末卷');
  L('general',4,6,'What is your hobby, Lily? I like collecting stamps and playing the piano.','en-US','🔊 听对话，Lily 的爱好是什么？',['集邮和弹钢琴','画画和游泳','踢足球和唱歌','看电视和跑步'],0,'录音原文：collecting stamps（集邮）and playing the piano（弹钢琴）。','黄冈名卷');
  L('general',5,6,'Excuse me, how can I get to the post office? Go straight for five minutes, and it is on your right.','en-US','🔊 听指路对话，邮局在说话人的哪一边？',['右手边 (on your right)','左手边 (on your left)','正后方','正对面'],0,'录音原文：it is on your right.','实验班提优');
})();

;
/* === js\bank\mega_vol2_science.js === */
/*
 * 科学全考卷超级扩容库 Vol.2（1~6 年级 × 全出版社 × 选择/判断/填空）
 */
(function () {
  window.MEGA_EXAM_ITEMS = window.MEGA_EXAM_ITEMS || [];
  function Q(pub, minG, maxG, q, o, ansIdx, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'science', pub:pub, minG:minG, maxG:maxG, t:'c', kind:'mcq', q:q, o:o, a:o[ansIdx], e:e, source:src });
  }
  function J(pub, minG, maxG, q, ansBool, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'science', pub:pub, minG:minG, maxG:maxG, t:'j', kind:'judge', q:q, a:ansBool, e:e, source:src });
  }
  function F(pub, minG, maxG, q, a, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'science', pub:pub, minG:minG, maxG:maxG, t:'i', kind:'fill', q:q, a:Array.isArray(a)?a:[a], e:e, source:src });
  }

  // ===== 一二年级科学 =====
  Q('es',1,2,'植物生长离不开阳光、空气和下面哪一项？',['水','糖果','石头','塑料'],0,'植物生长的基本条件是阳光、水分、空气和适宜温度。','教科版同步卷');
  Q('es',1,2,'下面哪种物体放在水里通常会浮在水面上？',['干木块','铁钉','小石子','玻璃弹珠'],0,'干木块密度比水小，会漂浮在水面上。','教科版期末卷');
  Q('sjb',1,2,'我们用什么感觉器官来分辨水果是甜的还是酸的？',['舌头（味觉）','耳朵','眼睛','皮肤'],0,'舌头上的味蕾能感受酸甜苦辣咸。','苏教同步卷');
  Q('pep',1,2,'把两块磁铁的南极（S）和北极（N）靠近，会发生什么现象？',['相互吸引','相互排斥','没有任何反应','瞬间融化'],0,'磁铁性质：同极相斥，异极相吸。','人教科学卷');
  Q('jj',1,2,'下列动物中，用“腮”在水中呼吸的是？',['金鱼','小猫','小狗','麻雀'],0,'鱼类靠鳃吸收水中的溶解氧进行呼吸。','冀教同步卷');
  J('es',1,2,'【判断】校园里的大树是有生命的，塑料花没有生命。',true,'正确！植物会生长繁殖需要营养，塑料花是人造物没有生命。','53天天练');
  J('general',1,2,'【判断】蚯蚓喜欢生活在干燥、阳光直射的沙地上。',false,'错误！蚯蚓喜欢阴暗、潮湿、疏松的土壤环境。','黄冈小状元');
  F('es',1,2,'一天中，太阳总是从（  ）方升起，西方落下。','东','太阳东升西落。','教科版同步卷');

  // ===== 三年级科学 =====
  Q('es',3,3,'加快食盐在水中溶解速度的最好方法是？',['用热水并不断搅拌','用冷水且静止不动','放进冰箱里','把盐块捏成更大块'],0,'升温、搅拌、研碎都能明显加快溶解速度。','教科版期末卷');
  Q('es',3,3,'下列哪种方法能把混在一起的铁屑和沙子快速分开？',['用磁铁吸走铁屑','用手一粒一粒挑','放进水里搅拌','用扇子吹'],0,'磁铁能吸引铁屑而不吸引沙子，一吸即分。','53天天练');
  Q('es',3,3,'测量降雨量多少的专用气象仪器叫做？',['雨量器','温度计','风向标','指南针'],0,'雨量器用来收集降水并读取毫米数。','教科版同步卷');
  Q('sjb',3,3,'下列动物中，属于“胎生”动物的是？',['小猫','小鸡','青蛙','乌龟'],0,'哺乳动物（猫、狗、牛、鲸等）是胎生；鸟类、两栖类、爬行类大多是卵生。','苏教期末卷');
  Q('pep',3,3,'物体的冷热程度叫做温度，常用单位是？',['摄氏度（℃）','米（m）','千克（kg）','秒（s）'],0,'温度常用单位是摄氏度，符号 ℃。','人教科学卷');
  Q('jj',3,3,'把一个压瘪但没破的乒乓球放进热水里，它会重新鼓起来，这是因为？',['球内空气受热膨胀','热水把球冲大了','塑料自己变大了','空气变少了'],0,'气体的热胀冷缩现象非常明显。','冀教期末卷');
  J('es',3,3,'【判断】空气虽然看不见摸不着，但它确实占有空间且有一定质量。',true,'正确！打满气的篮球比瘪篮球重，证明空气有质量。','黄冈小状元');
  J('es',3,3,'【判断】水蒸发成水蒸气后，水就永远消失不存在了。',false,'错误！水只是从液态变成了肉眼看不见的气态水蒸气。','教科版期末卷');
  F('es',3,3,'水在标准大气压下结冰的温度是（  ）摄氏度。','0','水在 0℃ 结冰，100℃ 沸腾。','53天天练');
  F('sjb',3,3,'风速等级通常分为 0 到（  ）级（常见蒲福风级标准）。','12','蒲福风级通常划分 0~12 级。','苏教期末卷');

  // ===== 四年级科学 =====
  Q('es',4,4,'人耳中，能将声波转化为振动的重要结构是？',['鼓膜','耳廓','耳垂','眉毛'],0,'声波经外耳道传到鼓膜，引起鼓膜振动。','教科版同步卷');
  Q('es',4,4,'拨动同一根橡皮筋，用力越大，发出的声音就？',['越强（越响）','越弱（越轻）','音高越高','音高越低'],0,'用力大 → 振幅大 → 声音强（响度大）。','黄冈小状元');
  Q('es',4,4,'人体的呼吸器官中，进行气体交换（吸收氧气、排出二氧化碳）的主要场所是？',['肺','气管','鼻腔','咽喉'],0,'肺泡周围有丰富毛细血管，是气体交换的中心。','教科版期末卷');
  Q('sjb',4,4,'一朵完整的油菜花由萼片、花瓣、雄蕊和什么四部分组成？',['雌蕊','树根','果皮','枝干'],0,'完全花由萼片、花瓣、雄蕊、雌蕊组成。','苏教期末卷');
  Q('pep',4,4,'给米饭滴上一滴碘酒，米饭会变成蓝紫色，说明米饭富含？',['淀粉','脂肪','维生素','矿物质'],0,'淀粉遇碘酒变蓝紫色是经典检验反应。','人教科学卷');
  Q('jj',4,4,'下面哪种岩石常被用来制作大理石雕像和建筑装饰？',['大理岩','砂岩','页岩','浮石'],0,'大理岩质地细腻、花纹美观，常用于雕刻和建筑。','冀教同步卷');
  J('es',4,4,'【判断】一个简单电路中，如果小灯泡不亮，一定是电池没电了。',false,'错误！也可能是灯丝断了、导线接触不良或开关未闭合。','教科版期末卷');
  J('general',4,4,'【判断】人体运动时心跳和呼吸都会加快，是因为身体需要更多氧气和能量。',true,'正确！运动耗能增加，心肺加速工作供应氧气。','53天天练');
  F('es',4,4,'使静止的足球滚动起来或让滚动的足球停下来，都需要对它施加（  ）。','力','力可以改变物体的运动状态。','教科版同步卷');
  F('pep',4,4,'种子萌发需要适宜的温度、充足的空气和适量的（  ）。','水分','水分、空气和适宜温度是种子萌发三要素。','人教科学卷');

  // ===== 五年级科学 =====
  Q('es',5,5,'阳光穿过三棱镜后，会分解成红、橙、黄、绿、蓝、靛、紫七种颜色，这叫？',['光的色散','光的反射','光的直射','小孔成像'],0,'白光是由七种色光混合而成的复色光。','教科版期末卷');
  Q('es',5,5,'热在金属勺子中从烫的一端传向冷的一端，这种传热方式叫做？',['热传导','热对流','热辐射','热反射'],0,'热沿着固体物体从高温部分传向低温部分叫热传导。','黄冈小状元');
  Q('es',5,5,'地球表面面积最大的是海洋还是陆地？',['海洋（约占 71%）','陆地（约占 71%）','海洋和陆地各占一半','陆地占 80%'],0,'地球表面“七分海洋、三分陆地”。','53天天练');
  Q('sjb',5,5,'潜望镜能让我们在掩体下面观察上面的情况，它内部安装了两块什么镜？',['平面镜（成 45° 角）','凸透镜','凹透镜','放大镜'],0,'潜望镜利用两块平行放置的 45° 平面镜进行两次光的反射。','苏教期末卷');
  Q('pep',5,5,'为了减缓水土流失，在山坡上采取最有效的生态措施是？',['植树造林、种草护坡','把树木全部砍光','开山采石','放火烧荒'],0,'植物根系能牢牢抓住土壤，枝叶能减缓雨水冲刷。','人教科学卷');
  Q('jj',5,5,'地震和火山喷发主要是由地球内部的什么运动引起的？',['地壳板块运动','刮大风','下暴雨','海浪拍打'],0,'地球内部巨大能量推动板块碰撞挤压或张裂，引发火山地震。','冀教期末卷');
  J('es',5,5,'【判断】摆的快慢只与摆绳的长度有关，与摆锤的重量无关。',true,'正确！摆绳越短摆得越快，摆绳越长摆得越慢。','实验班提优');
  J('general',5,5,'【判断】光在同一种均匀介质中是沿着曲线传播的。',false,'错误！光在同种均匀介质中沿直线传播。','名校期末真题');
  F('es',5,5,'古代人们利用太阳影子变化来计时的仪器叫做（  ）。','日晷','日晷通过晷针影子移动指示时间。','教科版期末卷');
  F('sjb',5,5,'容易传热的金属（如铜、铁、铝）被称为热的（  ）导体。','良','金属是热的良导体，木头、塑料是不良导体。','苏教同步卷');

  // ===== 六年级科学 =====
  Q('es',6,6,'用显微镜观察洋葱表皮细胞时，如果视野中物像偏左上方，要把物像移到中央，玻片应向哪个方向移动？',['左上方','右下方','右上方','左下方'],0,'显微镜成倒像，“偏哪往哪移”！偏左上就往左上移。','实验班提优');
  Q('es',6,6,'四季交替现象产生的主要原因是？',['地球倾斜着地轴绕太阳公转','地球自转','太阳忽大忽小','月球遮挡太阳'],0,'地球公转且地轴倾斜，导致太阳直射点在南北回归线间移动，形成四季。','教科版期末卷');
  Q('es',6,6,'下列微生物中，被广泛用来发面蒸馒头、酿酒的是？',['酵母菌','病毒','大肠杆菌','霉菌'],0,'酵母菌发酵产生二氧化碳气体，使面团松软多孔。','53天天练');
  Q('sjb',6,6,'小苏打和白醋混合后产生大量气泡，这种气体能使燃烧的火柴熄灭，它是？',['二氧化碳','氧气','氢气','氮气'],0,'小苏打+白醋发生化学变化，生成比空气重且不支持燃烧的二氧化碳。','苏教期末卷');
  Q('pep',6,6,'下列动物中，已经灭绝、我们只能通过化石研究它的是？',['恐龙','大熊猫','金丝猴','中华鲟'],0,'恐龙在约 6600 万年前灭绝，化石是研究古生物的重要证据。','人教科学卷');
  Q('jj',6,6,'在滑轮组中，既能省力又能改变用力方向的是？',['滑轮组（定滑轮+动滑轮）','单个定滑轮','单个动滑轮','齿轮'],0,'定滑轮改方向不省力，动滑轮省力不改方向，组合起来兼得两者优点。','冀教期末卷');
  J('es',6,6,'【判断】把定滑轮和动滑轮组合使用，既能省力又能省距离。',false,'错误！任何机械都不能既省力又省距离（功的原理）。','实验班提优');
  J('general',6,6,'【判断】北斗七星属于大熊星座，利用它可以方便地找到北极星。',true,'正确！将北斗七星勺口两星连线延长约 5 倍即可找到北极星。','名校期末真题');
  F('es',6,6,'生物体（除病毒外）结构和功能的基本单位是（  ）。','细胞','英国科学家罗伯特·胡克最早发现并命名细胞。','教科版期末卷');
  F('sjb',6,6,'电磁铁通电时产生（  ），断电后磁性消失。','磁性','电磁铁的磁性有无可以由电流通断控制。','苏教期末卷');
})();

;
/* === js\bank\multi_pub_bank.js === */
/*
 * 多出版社教材标签大题库（含人教/统编、北师大、苏教、外研社、教科版及全国名校通用考纲）
 * - 每道题均带明确教材出版社标识 pub / pubLabel，家长拍照校准或选择出版社后自动优先匹配对应出版社题库
 * - 同步提供参数化动态出题器，彻底杜绝大富翁跑一圈出现重复题
 * - 100% 兼容老款 iPad 4 (iOS 10.3.4)
 */
(function () {
  var PUBLISHERS = {
    pep:     { code: 'pep',     name: '人教版 / 统编版', short: '人教版' },
    bsd:     { code: 'bsd',     name: '北师大版',        short: '北师大版' },
    sjb:     { code: 'sjb',     name: '苏教版',          short: '苏教版' },
    wys:     { code: 'wys',     name: '外研社版',        short: '外研社版' },
    es:      { code: 'es',      name: '教科版',          short: '教科版' },
    jj:      { code: 'jj',      name: '冀教版',          short: '冀教版' },
    general: { code: 'general', name: '全国通用考纲',    short: '全国考纲' }
  };

  function pubShort(code) {
    return (PUBLISHERS[code] && PUBLISHERS[code].short) || '全国考纲';
  }

  // 每条格式：[pubCode, minG, maxG, q, options[], ansIdx, explain, sourceTag]
  var RAW = {
    chinese: [
      ['pep',2,3,'下列成语中，用来形容“秋天景色优美”的是哪一个？',['金桂飘香','春暖花开','烈日炎炎','冰天雪地'],0,'“金桂飘香”描写秋天的桂花香气。','同步期末卷'],
      ['pep',3,4,'“停车坐爱枫林晚”中的“坐”字是什么意思？',['因为','坐下','座位','经过'],0,'古诗中“坐”常作“因为”解。','黄冈小状元'],
      ['pep',3,4,'“两岸猿声啼不住，轻舟已过万重山”的作者是哪位诗人？',['李白','杜甫','白居易','王维'],0,'出自唐代李白《早发白帝城》。','53天天练'],
      ['pep',3,4,'下列词语中，有错别字的是哪一项？',['穿戴整齐','一本正经','引人注目','拔苗助长（无错）'],3,'前三个与“拔苗助长”均书写正确。','同步期末卷'],
      ['pep',3,4,'“意欲捕鸣蝉，忽然闭口立”描写的是哪个季节的画面？',['夏天','春天','秋天','冬天'],0,'蝉鸣是夏天的典型特征，出自袁枚《所见》。','黄冈小状元'],
      ['pep',2,4,'下列句子中，运用了“比喻”修辞手法的是哪一句？',['弯弯的月亮像一条小船挂在夜空。','小鸟在枝头快乐地唱着歌。','春风轻轻地抚摸着我的脸庞。','柳树甩着长长的绿色辫子。'],0,'把月亮比作小船是比喻，其余三句都是拟人。','53天天练'],
      ['pep',3,4,'“人心齐，泰山移”这句俗语告诉我们什么道理？',['团结力量大','爬山要小心','做事要细心','学习要谦虚'],0,'比喻只要大家齐心协力，就能克服巨大困难。','同步期末卷'],
      ['pep',3,4,'“群儿戏于庭，一儿登瓮，足跌没水中”中，“庭”指的是什么？',['庭院','客厅','法庭','花园'],0,'出自《司马光》，“庭”指庭院。','黄冈小状元'],
      ['pep',3,4,'下列哪个成语出自寓言故事，用来比喻“自己骗自己”？',['掩耳盗铃','守株待兔','亡羊补牢','画龙点睛'],0,'捂住自己的耳朵偷铃铛，比喻自欺欺人。','53天天练'],
      ['pep',3,4,'“欲把西湖比西子，淡妆浓抹总相宜”描写的是哪里的风景？',['杭州西湖','洞庭湖','鄱阳湖','太湖'],0,'出自苏轼《饮湖上初晴后雨》，赞美杭州西湖。','名校期末真题'],
      ['pep',3,4,'下列标点符号使用完全正确的一句是？',['妈妈说：“今天记得带雨伞。”','妈妈说，“今天记得带雨伞”。','“今天记得带雨伞。”妈妈说：','妈妈说：“今天记得带雨伞”。'],0,'提示语在前用冒号和双引号，句号放在引号里面。','黄冈名卷'],
      ['pep',3,4,'“灯不拨不亮”的下一句谚语是什么？',['理不辩不明','书不读不通','人不学不智','路不走不平'],0,'“灯不拨不亮，理不辩不明”。','53天天练'],
      ['pep',1,2,'下列词语中，全部表示“颜色”的一组是？',['金黄、翠绿、雪白','高兴、难过、激动','奔跑、跳跃、飞翔','高大、宽阔、笔直'],0,'金黄、翠绿、雪白都是描写颜色的词。','同步期末卷'],
      ['pep',3,4,'“荷尽已无擎雨盖，菊残犹有傲霜枝”赞美了菊花的什么精神？',['不畏严寒、坚强不屈','香气扑鼻','颜色鲜艳','生长迅速'],0,'出自苏轼《赠刘景文》，借菊花赞美傲霜斗雪的品格。','黄冈小状元'],
      ['pep',3,4,'“遥望洞庭山水翠”的下一句是什么？',['白银盘里一青螺','潭面无风镜未磨','水光潋滟晴方好','山色空蒙雨亦奇'],0,'出自刘禹锡《望洞庭》，把洞庭湖比作白银盘，君山比作青螺。','名校期末真题'],
      ['general',1,3,'下列哪组词语是一对“反义词”？',['谦虚 — 骄傲','高兴 — 开心','美丽 — 漂亮','立刻 — 马上'],0,'“谦虚”与“骄傲”意思相反，其余三组都是近义词。','53天天练'],
      ['general',2,4,'“一寸光阴一寸金”的下一句是什么？',['寸金难买寸光阴','老大徒伤悲','早起鸟儿有虫吃','少壮不努力'],0,'提醒我们要珍惜宝贵的时间。','黄冈小状元'],
      ['general',3,5,'成语“画蛇添足”比喻什么行为？',['做了多余的事反而弄巧成拙','画画技术非常高超','走路速度很快','做事非常有耐心'],0,'给蛇画上脚反而失去了比赛，比喻多此一举。','53天天练'],
      ['general',4,5,'“不识庐山真面目”的下一句是？',['只缘身在此山中','横看成岭侧成峰','远近高低各不同','飞流直下三千尺'],0,'出自苏轼《题西林壁》。','名校期末真题'],
      ['general',4,6,'下列成语中，描写“读书非常刻苦”的是哪一个？',['悬梁刺股','狐假虎威','井底之蛙','叶公好龙'],0,'“悬梁刺股”形容发愤苦读。','黄冈名卷'],
      ['general',4,6,'“春风又绿江南岸”的下一句是？',['明月何时照我还','春来江水绿如蓝','二月春风似剪刀','桃花依旧笑春风'],0,'出自王安石《泊船瓜洲》。','名校期末真题'],
      ['general',3,5,'“千里之行”的下一句名言是？',['始于足下','更上一层楼','必有我师焉','行万里路'],0,'出自《老子》，比喻再远大的目标也要从脚下第一步开始。','黄冈小状元'],
      ['sjb',1,2,'“举头望明月”的下一句是？',['低头思故乡','疑是地上霜','床前明月光','明月照大江'],0,'出自李白《静夜思》。','苏教同步卷'],
      ['sjb',3,4,'下列哪个词语是“ABAC”式结构？',['百发百中','高高兴兴','研究研究','干干净净'],0,'“百发百中”第1、3字相同，属于 ABAC 式。','苏教期末卷'],
      ['bsd',4,6,'“读书破万卷”的下一句是什么？',['下笔如有神','书中自有黄金屋','其义自见','处处留心皆学问'],0,'出自杜甫诗句，说明多读书写作才会得心应手。','北师大期末卷'],
      ['bsd',3,4,'下列句子中，属于“拟人句”的是哪一项？',['小溪唱着欢快的歌奔向大海。','小红跑得像风一样快。','天上的白云像一团团棉花。','大象的耳朵像两把大扇子。'],0,'赋予小溪“唱歌”的人类动作，是拟人句。','北师大同步卷']
    ],
    math: [
      ['pep',3,4,'1 千米等于多少米？',['1000 米','100 米','10 米','10000 米'],0,'1 千米 (km) = 1000 米 (m)。','53天天练'],
      ['pep',3,4,'1 吨等于多少千克？',['1000 千克','100 千克','500 千克','10000 千克'],0,'1 吨 (t) = 1000 千克 (kg)。','53天天练'],
      ['pep',2,3,'秒针在钟面上走 1 大格，经过了多少秒？',['5 秒','1 秒','10 秒','60 秒'],0,'钟面有 12 个大格，每大格有 5 小格，秒针走 1 大格是 5 秒。','黄冈小状元'],
      ['pep',3,4,'一个长方形的长是 8 厘米，宽是 5 厘米，它的周长是多少厘米？',['26 厘米','13 厘米','40 厘米','20 厘米'],0,'长方形周长 = (8 + 5) × 2 = 26 厘米。','同步期末卷'],
      ['pep',3,4,'一个正方形的边长是 9 厘米，它的周长是多少厘米？',['36 厘米','18 厘米','81 厘米','27 厘米'],0,'正方形周长 = 边长 × 4 = 9 × 4 = 36 厘米。','同步期末卷'],
      ['pep',2,3,'0 乘以任何数都等于多少？',['0','1','它本身','10'],0,'0 和任何数相乘都得 0。','53天天练'],
      ['pep',3,4,'把一个蛋糕平均分成 8 份，吃了其中的 3 份，吃了这个蛋糕的几分之几？',['3/8','3/5','8/3','5/8'],0,'平均分 8 份取 3 份，用分数表示为 3/8。','黄冈小状元'],
      ['pep',3,4,'比较大小：1/3 和 1/5 哪个更大？',['1/3 更大','1/5 更大','一样大','无法比较'],0,'分子都是 1 时，分母越小，分数反而越大，所以 1/3 > 1/5。','黄冈名卷'],
      ['bsd',2,3,'计算混合运算 36 + 4 × 5 时，应该先算哪一步？',['先算 4 × 5','先算 36 + 4','从左往右算','随便先算哪个'],0,'北师大版核心规则：有加减又有乘除时，先算乘除，后算加减！','北师大同步卷'],
      ['bsd',2,3,'计算 (24 + 16) ÷ 8 的结果是多少？',['5','26','4','6'],0,'先算小括号里 24 + 16 = 40，再算 40 ÷ 8 = 5。','北师大同步卷'],
      ['bsd',3,4,'站在不同位置观察同一个长方体，一次最多能看到几个面？',['3 个面','1 个面','2 个面','6 个面'],0,'观察物体时，一次最多只能同时看到长方体的 3 个面。','北师大期末卷'],
      ['bsd',3,4,'一年中有几个大月（每月 31 天）？',['7 个','6 个','5 个','8 个'],0,'一、三、五、七、八、十、腊（十二月），共 7 个大月。','北师大期末卷'],
      ['sjb',2,3,'1 枚 2 分硬币大约重 1 克，那么 1 千克大约相当于多少枚这样的硬币？',['1000 枚','100 枚','500 枚','10 枚'],0,'1 千克 = 1000 克。','苏教同步卷'],
      ['sjb',3,4,'用一根长 24 厘米的铁丝围成一个正方形，这个正方形的边长是多少厘米？',['6 厘米','8 厘米','12 厘米','4 厘米'],0,'正方形边长 = 周长 ÷ 4 = 24 ÷ 4 = 6 厘米。','苏教期末卷'],
      ['sjb',2,4,'下列运动中，属于“平移”现象的是哪一项？',['笔直上升的电梯','转动的电风扇叶片','打开教室门','旋转的摩天轮'],0,'电梯沿直线移动且方向不变，属于平移；其余都是旋转。','苏教同步卷'],
      ['general',2,3,'小明 8:15 从家出发，8:40 到达学校，路上走了多少分钟？',['25 分钟','15 分钟','35 分钟','20 分钟'],0,'40 - 15 = 25 分钟。','53天天练'],
      ['general',2,3,'有 23 个苹果，每 4 个装一盘，至少需要几个盘子才能全部装完？',['6 个','5 个','4 个','7 个'],0,'23 ÷ 4 = 5 盘余 3 个，剩下的 3 个还需要 1 个盘子，共 6 个（进一法）。','黄冈小状元'],
      ['general',2,4,'最大的三位数与最小的四位数相差多少？',['1','10','100','999'],0,'最小四位数是 1000，最大三位数是 999，1000 - 999 = 1。','53天天练'],
      ['general',2,3,'一个数除以 7，余数最大只能是几？',['6','7','8','5'],0,'在有余数的除法中，余数必须严格小于除数，所以最大是 6。','黄冈名卷'],
      ['general',3,4,'3 个 250 相加的和是多少？',['750','650','700','850'],0,'250 × 3 = 750。','名校期末真题']
    ],
    english: [
      ['pep',3,4,'想礼貌地问候“早上好”，英语应该怎么说？',['Good morning!','Good night!','Goodbye!','Thank you!'],0,'Good morning 表示早上好。','同步期末卷'],
      ['pep',3,4,'“Nice to meet you.” 的常用回答是哪一句？',['Nice to meet you, too.','I am fine.','Goodbye!','Here you are.'],0,'别人说很高兴见到你，应回答“我也很高兴见到你”。','53天天练'],
      ['pep',3,4,'下列单词中，哪一个表示“铅笔”？',['pencil','ruler','eraser','crayon'],0,'pencil 铅笔，ruler 尺子，eraser 橡皮，crayon 蜡笔。','同步期末卷'],
      ['pep',3,4,'“How many apples?” 这句话是在问什么？',['有多少个苹果？','苹果多少钱？','苹果是什么颜色？','你喜欢苹果吗？'],0,'How many 用来询问可数名词的数量。','53天天练'],
      ['pep',3,4,'下列哪一个单词表示颜色“蓝色”？',['blue','brown','black','green'],0,'blue 蓝色，brown 棕色，black 黑色，green 绿色。','同步期末卷'],
      ['pep',3,4,'“I have ___ orange.” 横线上应该填哪个冠词？',['an','a','two','are'],0,'orange 以元音音素开头，前面要用 an。','黄冈小状元'],
      ['wys',3,4,'外研社高频句型：“What is your name?” 怎么回答最准确？',['My name is Sam.','I am nine.','It is a cat.','Yes, I am.'],0,'询问名字用 My name is ... 回答。','外研社同步卷'],
      ['wys',3,4,'“Point to the window!” 是什么意思？',['指向窗户！','打开门！','坐下！','站起来！'],0,'Point to 表示“指向……”，window 是窗户。','外研社同步卷'],
      ['wys',3,4,'数字 seven + three 等于哪一个英语单词？',['ten','nine','eight','twelve'],0,'7 + 3 = 10 (ten)。','外研社期末卷'],
      ['wys',3,4,'下列单词中，哪一个属于“动物”类？',['panda','desk','chair','book'],0,'panda 是熊猫，其余都是教室物品。','外研社同步卷'],
      ['general',3,4,'当别人对你说 “Thank you!” 时，你可以礼貌回答：',['You are welcome!','Good morning!','I am ten.','Look at me!'],0,'You are welcome 表示“不客气”。','53天天练'],
      ['general',3,4,'下列哪组单词都是“水果”？',['apple, banana, pear','dog, cat, bird','red, yellow, white','pen, bag, book'],0,'apple 苹果、banana 香蕉、pear 梨都是水果。','53天天练'],
      ['general',3,4,'“Happy birthday!” 通常用于什么场合？',['祝别人过生日快乐','祝新年快乐','早上打招呼','道别再见'],0,'Happy birthday 意为“生日快乐”。','同步期末卷'],
      ['general',3,4,'“I ___ a student.” 横线上应该填哪个 be 动词？',['am','is','are','be'],0,'主语是 I 时，be 动词永远用 am。','黄冈小状元'],
      ['general',3,5,'“She ___ my sister.” 横线上应该填哪个 be 动词？',['is','am','are','do'],0,'第三人称单数 She 搭配 is。','黄冈小状元'],
      ['general',4,5,'星期一用英语怎么说？',['Monday','Sunday','Friday','Tuesday'],0,'Monday 星期一，Sunday 星期日，Friday 星期五。','53天天练']
    ],
    science: [
      ['es',3,4,'水在标准大气压下，加热到多少摄氏度会沸腾？',['100℃','0℃','50℃','80℃'],0,'水在 100℃ 时沸腾，0℃ 时结冰。','教科版期末卷'],
      ['es',3,4,'冰融化成水的过程中，它的状态发生了什么变化？',['固态变成液态','液态变成气态','气态变成固态','没有变化'],0,'冰是固态，水是液态，融化是从固态变为液态。','教科版同步卷'],
      ['es',3,4,'红旗向东边飘扬，说明此时吹的是什么风？',['西风','东风','南风','北风'],0,'风向是指风吹来的方向！风从西边吹来，红旗才向东飘，所以是西风。','黄冈小状元'],
      ['es',3,4,'测量气温时，温度计应该放在哪里测量最准确？',['室外阴凉通风处','太阳直射的阳光下','温暖的室内空调旁','密闭的书包里'],0,'气象观测规定在室外阴凉通风处测量空气温度。','教科版期末卷'],
      ['es',3,4,'下列哪种物质能溶解在水中？',['食盐','沙子','食用油','面粉'],0,'食盐能均匀分散并溶解在水中，沙子、油和面粉都不能溶解。','53天天练'],
      ['es',3,4,'使用注射器向下压里面的空气，发现活塞可以压下去，说明空气具有什么特点？',['空气容易被压缩','空气非常重','空气有固定形状','空气不能流动'],0,'空气没有固定体积，容易被压缩，压缩后有弹性。','教科版同步卷'],
      ['es',3,4,'孔明灯能够飞上天空，主要是利用了什么原理？',['热空气比冷空气轻，会上升','风把灯吹上去的','灯笼自己有翅膀','地球没有引力'],0,'空气受热膨胀变轻上升，带动孔明灯升空。','教科版期末卷'],
      ['sjb',3,5,'植物制造养料（光合作用）主要依靠哪个器官？',['叶','根','花','种子'],0,'绿色叶片利用阳光、水和二氧化碳进行光合作用。','苏教期末卷'],
      ['sjb',2,4,'把磁铁靠近下列物体，哪一个会被磁铁牢牢吸住？',['铁回形针','塑料尺子','橡皮擦','铜钥匙'],0,'磁铁只能吸引铁、钴、镍等磁性金属。','苏教同步卷'],
      ['general',3,5,'一天中，操场上旗杆的影子什么时候最短？',['正午（中午12点左右）','清晨太阳刚升起时','傍晚太阳快落山时','一直一样长'],0,'正午太阳高度角最高，物体影子最短。','53天天练'],
      ['general',4,6,'太阳从东边升起、西边落下，是由于什么原因造成的？',['地球自西向东自转','太阳绕着地球转','月亮挡住了太阳','地球不转动'],0,'地球自西向东自转，导致我们看到太阳东升西落。','名校期末真题'],
      ['general',4,5,'声音是由物体的什么产生的？',['振动','颜色','温度','重量'],0,'一切发声的物体都在振动，振动停止发声也停止。','黄冈小状元'],
      ['general',3,5,'下列哪种动物属于“哺乳动物”？',['鲸鱼','企鹅','青蛙','蝴蝶'],0,'鲸鱼胎生哺乳，属于哺乳动物；企鹅是鸟类，青蛙是两栖类，蝴蝶是昆虫。','53天天练'],
      ['general',4,6,'给家里电器换灯泡或拔插头时，绝对不能用湿手碰开关，是因为：',['自来水是导体，容易触电','湿手会弄脏开关','开关会生锈','灯泡会变暗'],0,'生活用水含有杂质会导电，湿手碰电非常危险。','名校期末真题']
    ]
  };

  function mergedRaw(sub) {
    var base = RAW[sub] || [];
    var extra = (window.MEGA_BANK_EXTRA && window.MEGA_BANK_EXTRA[sub]) || [];
    return base.concat(extra);
  }

  // 严格按孩子当前年级生成参数化动态数学应用题（1~6 年级梯度严控，绝不超纲也绝不过易）
  function genDynamicMath(pubCode, forceGrade) {
    var g = Number(forceGrade) || (window.Course ? Course.grade() : 3);
    var kind = Math.floor(Math.random() * 3);
    var q = '', ans = 0, unit = '', exp = '';
    if (g <= 1) {
      if (kind === 0) {
        var a = 6 + Math.floor(Math.random() * 8), b = 4 + Math.floor(Math.random() * 6);
        ans = a + b; unit = '个';
        q = '一年级教室里原有 ' + a + ' 个皮球，老师又拿来 ' + b + ' 个，现在一共有多少个皮球？';
        exp = a + ' + ' + b + ' = ' + ans + ' 个。';
      } else if (kind === 1) {
        var tot = 13 + Math.floor(Math.random() * 7), eat = 4 + Math.floor(Math.random() * 6);
        ans = tot - eat; unit = '颗';
        q = '盘子里有 ' + tot + ' 颗草莓，小明吃了 ' + eat + ' 颗，还剩多少颗？';
        exp = tot + ' - ' + eat + ' = ' + ans + ' 颗。';
      } else {
        var p1 = 3 + Math.floor(Math.random() * 5), p2 = 3 + Math.floor(Math.random() * 5);
        ans = p1 + p2 + 1; unit = '人';
        q = '小朋友排队，小红前面有 ' + p1 + ' 人，后面有 ' + p2 + ' 人，这排一共有多少人？';
        exp = p1 + ' + ' + p2 + ' + 1（小红自己）= ' + ans + ' 人。';
      }
    } else if (g === 2) {
      if (kind === 0) {
        var per = 4 + Math.floor(Math.random() * 6), grp = 3 + Math.floor(Math.random() * 6);
        ans = per * grp; unit = '朵';
        q = '每张桌子摆 ' + per + ' 朵小红花，摆了 ' + grp + ' 张桌子，一共需要多少朵小红花？';
        exp = per + ' × ' + grp + ' = ' + ans + ' 朵。';
      } else if (kind === 1) {
        var d1 = 35 + Math.floor(Math.random() * 35), d2 = 12 + Math.floor(Math.random() * 20);
        ans = d1 - d2; unit = '本';
        q = '图书角有 ' + d1 + ' 本绘本，借出 ' + d2 + ' 本后，还剩多少本？';
        exp = d1 + ' - ' + d2 + ' = ' + ans + ' 本。';
      } else {
        var k = 3 + Math.floor(Math.random() * 6), each = 4 + Math.floor(Math.random() * 5);
        ans = each; unit = '个';
        q = '把 ' + (k * each) + ' 个橘子平均分给 ' + k + ' 个小朋友，每人分到几个？';
        exp = (k * each) + ' ÷ ' + k + ' = ' + ans + ' 个。';
      }
    } else if (g === 3) {
      if (kind === 0) {
        var l = 6 + Math.floor(Math.random() * 14), w = 3 + Math.floor(Math.random() * (l - 3));
        ans = (l + w) * 2; unit = '厘米';
        q = '一块长方形手帕长 ' + l + ' 厘米、宽 ' + w + ' 厘米，给它四周缝上花边，花边长多少厘米？';
        exp = '周长 = (' + l + ' + ' + w + ') × 2 = ' + ans + ' 厘米。';
      } else if (kind === 1) {
        var price = 4 + Math.floor(Math.random() * 8), cnt = 3 + Math.floor(Math.random() * 6);
        var pay = Math.ceil((price * cnt + 12) / 10) * 10;
        ans = pay - price * cnt; unit = '元';
        q = '每本练习本 ' + price + ' 元，买了 ' + cnt + ' 本，付给收银员 ' + pay + ' 元，应找回多少元？';
        exp = '总价 ' + price + ' × ' + cnt + ' = ' + (price * cnt) + ' 元，找回 ' + pay + ' - ' + (price * cnt) + ' = ' + ans + ' 元。';
      } else {
        var km = 2 + Math.floor(Math.random() * 7), m = (1 + Math.floor(Math.random() * 8)) * 100;
        ans = km * 1000 + m; unit = '米';
        q = km + ' 千米 ' + m + ' 米合起来一共是多少米？';
        exp = km + ' 千米 = ' + (km * 1000) + ' 米，加上 ' + m + ' 米等于 ' + ans + ' 米。';
      }
    } else if (g === 4) {
      if (kind === 0) {
        var spd = 65 + Math.floor(Math.random() * 25), hrs = 3 + Math.floor(Math.random() * 5);
        ans = spd * hrs; unit = '千米';
        q = '一辆客车每小时行驶 ' + spd + ' 千米，连续行驶 ' + hrs + ' 小时，一共行驶了多少千米？';
        exp = '路程 = 速度 × 时间 = ' + spd + ' × ' + hrs + ' = ' + ans + ' 千米。';
      } else if (kind === 1) {
        var a1 = 40 + Math.floor(Math.random() * 35), a2 = 30 + Math.floor(Math.random() * 40);
        ans = 180 - a1 - a2; unit = '度';
        q = '一个三角形中，∠1 = ' + a1 + '°，∠2 = ' + a2 + '°，那么 ∠3 是多少度？';
        exp = '三角形内角和是 180°，∠3 = 180° - ' + a1 + '° - ' + a2 + '° = ' + ans + '°。';
      } else {
        var u = 18 + Math.floor(Math.random() * 20), n = 12 + Math.floor(Math.random() * 8);
        ans = u * n; unit = '元';
        q = '学校买 ' + n + ' 套科普书，每套 ' + u + ' 元，一共需要支付多少元？';
        exp = u + ' × ' + n + ' = ' + ans + ' 元。';
      }
    } else if (g === 5) {
      if (kind === 0) {
        var b5 = 8 + Math.floor(Math.random() * 12), h5 = 4 + Math.floor(Math.random() * 10);
        ans = (b5 * h5) / 2; unit = '平方厘米';
        if (ans !== Math.floor(ans)) { b5 *= 2; ans = (b5 * h5) / 2; }
        q = '一个三角形的底是 ' + b5 + ' 厘米，高是 ' + h5 + ' 厘米，它的面积是多少平方厘米？';
        exp = '三角形面积 = 底 × 高 ÷ 2 = ' + b5 + ' × ' + h5 + ' ÷ 2 = ' + ans + ' 平方厘米。';
      } else if (kind === 1) {
        var x = 6 + Math.floor(Math.random() * 14), mul = 3 + Math.floor(Math.random() * 4), add = 5 + Math.floor(Math.random() * 10);
        ans = x; unit = '';
        q = '解方程：' + mul + 'x + ' + add + ' = ' + (mul * x + add) + '，x 等于多少？';
        exp = mul + 'x = ' + (mul * x) + '，所以 x = ' + ans + '。';
      } else {
        var pb = 10 + Math.floor(Math.random() * 15), ph = 5 + Math.floor(Math.random() * 9);
        ans = pb * ph; unit = '平方米';
        q = '一块平行四边形菜地底长 ' + pb + ' 米、高 ' + ph + ' 米，面积是多少平方米？';
        exp = '平行四边形面积 = 底 × 高 = ' + pb + ' × ' + ph + ' = ' + ans + ' 平方米。';
      }
    } else {
      if (kind === 0) {
        var orig = (2 + Math.floor(Math.random() * 7)) * 50, disc = [7, 8, 9][Math.floor(Math.random() * 3)];
        ans = orig * disc / 10; unit = '元';
        q = '一件运动服原价 ' + orig + ' 元，商场打 ' + disc + ' 折销售，现价是多少元？';
        exp = orig + ' × ' + (disc * 10) + '% = ' + ans + ' 元。';
      } else if (kind === 1) {
        var r = 2 + Math.floor(Math.random() * 5);
        ans = Math.round(3.14 * r * r * 100) / 100; unit = '平方厘米';
        q = '一个圆的半径是 ' + r + ' 厘米（π 取 3.14），它的面积是多少平方厘米？';
        exp = 'S = πr² = 3.14 × ' + r + ' × ' + r + ' = ' + ans + ' 平方厘米。';
      } else {
        var r1 = 2 + Math.floor(Math.random() * 3), r2 = 3 + Math.floor(Math.random() * 4), unitVal = 6 + Math.floor(Math.random() * 9);
        var tot6 = (r1 + r2) * unitVal;
        ans = r1 * unitVal; unit = '本';
        q = '把 ' + tot6 + ' 本图书按 ' + r1 + ':' + r2 + ' 分给甲、乙两班，甲班分到多少本？';
        exp = '总份数 ' + (r1 + r2) + ' 份，每份 ' + unitVal + ' 本，甲班占 ' + r1 + ' 份 = ' + ans + ' 本。';
      }
    }
    var ansStr = unit ? (ans + ' ' + unit) : String(ans);
    var opts = [ansStr];
    var deltas = [2, -2, 5, -5, 10, -10, 4, -4];
    for (var i = 0; i < deltas.length && opts.length < 4; i++) {
      var cand = Math.max(1, Math.round((ans + deltas[i]) * 100) / 100);
      var v = unit ? (cand + ' ' + unit) : String(cand);
      if (opts.indexOf(v) === -1) opts.push(v);
    }
    opts.sort(function () { return Math.random() - 0.5; });
    return {
      pub: pubCode || 'general',
      pubLabel: pubShort(pubCode || 'general'),
      grade: g,
      source: g + '年级动态同步',
      t: 'c', q: q, o: opts, a: opts.indexOf(ansStr), e: exp
    };
  }

  function getPool(sub, pubCode, grade) {
    var arr = mergedRaw(sub);
    grade = Number(grade) || 3;
    var exact = [], general = [], others = [];
    var pushByPub = function (pCode, qObj) {
      if (pCode === pubCode) exact.push(qObj);
      else if (pCode === 'general') general.push(qObj);
      else others.push(qObj);
    };
    for (var i = 0; i < arr.length; i++) {
      var it = arr[i];
      if (grade < it[1] || grade > it[2]) continue;
      pushByPub(it[0], {
        pub: it[0],
        pubLabel: pubShort(it[0]),
        minG: it[1],
        maxG: it[2],
        gradeLabel: it[1] === it[2] ? (it[1] + '年级') : (it[1] + '~' + it[2] + '年级'),
        source: it[7] || '多版本教辅库',
        kind: 'mcq',
        t: 'c', q: it[3], o: it[4].slice(), a: it[4][it[5]], aIdx: it[5], e: it[6]
      });
    }
    // 合并填空题、阅读理解、听力理解等全考卷题型
    var extras = window.MEGA_EXAM_ITEMS || [];
    for (var j = 0; j < extras.length; j++) {
      var ex = extras[j];
      if (!ex || ex.sub !== sub) continue;
      if (grade < ex.minG || grade > ex.maxG) continue;
      var qObj2 = {
        pub: ex.pub,
        pubLabel: pubShort(ex.pub),
        minG: ex.minG,
        maxG: ex.maxG,
        gradeLabel: ex.minG === ex.maxG ? (ex.minG + '年级') : (ex.minG + '~' + ex.maxG + '年级'),
        source: ex.source || '期末真题',
        kind: ex.kind || (ex.t === 'i' ? 'fill' : 'mcq'),
        t: ex.t || 'c',
        q: ex.q,
        o: Array.isArray(ex.o) ? ex.o.slice() : undefined,
        a: Array.isArray(ex.a) ? ex.a.slice() : ex.a,
        e: ex.e || '',
        passage: ex.passage || '',
        listen: ex.listen || '',
        listenLang: ex.listenLang || '',
        tts: ex.tts || null
      };
      pushByPub(ex.pub, qObj2);
    }
    return { exact: exact, general: general, others: others };
  }

  function inferGradeFromUid(uid) {
    var m = String(uid || '').match(/^[a-z](\d)[ab]/i);
    return m ? Number(m[1]) : 0;
  }

  function listAll() {
    var out = [];
    var subs = ['chinese', 'math', 'english', 'science'];
    var subLabels = { chinese: '语文', math: '数学', english: '英语', science: '科学' };
    // 1. 多出版社 + 黄冈/53/实验班/名校真题大题库
    for (var s = 0; s < subs.length; s++) {
      var sk = subs[s];
      var arr = mergedRaw(sk);
      for (var i = 0; i < arr.length; i++) {
        var it = arr[i];
        out.push({
          pub: it[0],
          pubLabel: pubShort(it[0]),
          sub: sk,
          subLabel: subLabels[sk],
          minG: it[1],
          maxG: it[2],
          grade: it[1] === it[2] ? (it[1] + '年级') : (it[1] + '~' + it[2] + '年级'),
          source: it[7] || '多版本拓展库',
          unit: (it[7] || '多版本拓展库') + ' · ' + (it[1] === it[2] ? (it[1] + '年级') : (it[1] + '~' + it[2] + '年级')),
          kind: 'mcq',
          t: 'c',
          q: it[3],
          o: it[4].slice(),
          a: it[4][it[5]],
          e: it[6] || ''
        });
      }
    }
    // 1.5 全考卷专项题型（填空 / 阅读理解 / 听力理解）
    var examExtras = window.MEGA_EXAM_ITEMS || [];
    for (var ei = 0; ei < examExtras.length; ei++) {
      var ex = examExtras[ei];
      if (!ex || !ex.q) continue;
      var ansText = ex.t === 'j'
        ? (ex.a ? '正确（✓）' : '错误（✗）')
        : (Array.isArray(ex.a) ? ex.a.join(' / ') : String(ex.a !== undefined ? ex.a : ''));
      out.push({
        pub: ex.pub,
        pubLabel: pubShort(ex.pub),
        sub: ex.sub,
        subLabel: subLabels[ex.sub] || ex.sub,
        minG: ex.minG,
        maxG: ex.maxG,
        grade: ex.minG === ex.maxG ? (ex.minG + '年级') : (ex.minG + '~' + ex.maxG + '年级'),
        source: ex.source || '期末真题',
        unit: ex.source || '期末真题',
        kind: ex.kind || (ex.t === 'i' ? 'fill' : 'mcq'),
        t: ex.t || 'c',
        q: ex.q,
        o: Array.isArray(ex.o) ? ex.o.slice() : [],
        a: ansText,
        e: ex.e || '',
        passage: ex.passage || '',
        listen: ex.listen || ''
      });
    }
    // 2. 内置各学科教材同步单元题库
    if (window.BANK) {
      var defaultPub = { chinese: 'pep', math: 'pep', english: 'pep', science: 'es' };
      var unitTitleMap = {};
      if (window.CURRICULUM && CURRICULUM.grades) {
        Object.keys(CURRICULUM.grades).forEach(function (gk) {
          var gObj = CURRICULUM.grades[gk];
          ['up', 'down'].forEach(function (sem) {
            var sm = gObj && gObj.semesters && gObj.semesters[sem];
            if (!sm || !sm.subjects) return;
            subs.forEach(function (sk) {
              var sj = sm.subjects[sk];
              if (!sj || !sj.units) return;
              sj.units.forEach(function (u) {
                unitTitleMap[u.id] = { label: (sm.label || (gk + '年级')) + ' · ' + u.title, gradeNum: Number(gk) };
              });
            });
          });
        });
      }
      subs.forEach(function (sk) {
        var bk = BANK[sk];
        if (!bk || typeof bk !== 'object') return;
        var pCode = defaultPub[sk] || 'pep';
        Object.keys(bk).forEach(function (uid) {
          var entry = bk[uid];
          var list = [];
          if (Array.isArray(entry)) {
            list = entry;
          } else if (typeof entry === 'function') {
            try {
              var sample = entry(2);
              if (Array.isArray(sample)) list = sample;
            } catch (e) {}
          }
          var meta = unitTitleMap[uid];
          var gNum = (meta && meta.gradeNum) || inferGradeFromUid(uid) || 3;
          var uLabel = (meta && meta.label) || (gNum + '年级 · 同步单元 ' + uid);
          for (var j = 0; j < list.length; j++) {
            var q = list[j];
            if (!q || !q.q) continue;
            var ansTxt = '';
            if (q.t === 'j') ansTxt = q.a ? '正确（✓）' : '错误（✗）';
            else if (Array.isArray(q.a)) ansTxt = q.a.join(' / ');
            else if (typeof q.a === 'number' && Array.isArray(q.o)) ansTxt = q.o[q.a] || String(q.a);
            else ansTxt = String(q.a !== undefined ? q.a : '');
            out.push({
              pub: pCode,
              pubLabel: pubShort(pCode),
              sub: sk,
              subLabel: subLabels[sk],
              minG: gNum,
              maxG: gNum,
              grade: gNum + '年级',
              source: '课本同步单元',
              unit: uLabel,
              t: q.t || 'c',
              q: q.q,
              o: Array.isArray(q.o) ? q.o.slice() : [],
              a: ansTxt,
              e: q.e || ''
            });
          }
        });
      });
      if (Array.isArray(BANK.chineseCommon)) {
        for (var ci = 0; ci < BANK.chineseCommon.length; ci++) {
          var cq = BANK.chineseCommon[ci];
          if (!cq || !cq.q) continue;
          out.push({
            pub: 'pep',
            pubLabel: pubShort('pep'),
            sub: 'chinese',
            subLabel: '语文',
            minG: 3,
            maxG: 4,
            grade: '3~4年级',
            source: '语文高频基础库',
            unit: '语文高频基础库',
            t: cq.t || 'c',
            q: cq.q,
            o: Array.isArray(cq.o) ? cq.o.slice() : [],
            a: Array.isArray(cq.a) ? cq.a.join(' / ') : String(cq.a !== undefined ? cq.a : ''),
            e: cq.e || ''
          });
        }
      }
    }
    return out;
  }

  window.MULTI_PUB_BANK = {
    PUBLISHERS: PUBLISHERS,
    pubShort: pubShort,
    getPool: getPool,
    genDynamicMath: genDynamicMath,
    listAll: listAll
  };
})();

;
/* === js\questions.js === */
/* 出题引擎 + 教材进度计算 */
(function () {
  const C = window.CURRICULUM;
  const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  /* ---------------- 教材进度（支持小学 1~6 年级全阶段） ---------------- */
  const GRADE_NAMES = { 1: '一年级', 2: '二年级', 3: '三年级', 4: '四年级', 5: '五年级', 6: '六年级' };
  const Course = {
    grade() {
      const g = Number(Store.state.profile && Store.state.profile.grade) || 3;
      return (C.grades && C.grades[g]) ? g : 3;
    },
    gradeLabel() { return GRADE_NAMES[Course.grade()] || '三年级'; },
    gradeObj() { return (C.grades && C.grades[Course.grade()]) || { grade: 3, semesters: C.semesters }; },
    semesterKey() {
      const s = Store.state.settings;
      if (s.semester === 'up' || s.semester === 'down') return s.semester;
      return Store.today() >= s.downStart ? 'down' : 'up';
    },
    semesterId() {
      const s = Store.state.settings, k = Course.semesterKey();
      return 'g' + Course.grade() + '-' + k + '-' + (k === 'up' ? s.upStart : s.downStart);
    },
    semester() { return Course.gradeObj().semesters[Course.semesterKey()]; },
    subject(sub) {
      const base = Course.semester().subjects[sub];
      if (!base) return base;
      const cc = Store.state && Store.state.customCurriculum;
      const key = Course.unitOverrideKey(sub);
      const custom = cc && cc[key];
      if (custom && Array.isArray(custom.units) && custom.units.length) {
        const mergedUnits = custom.units.map((u, idx) => {
          const defU = base.units[Math.min(idx, base.units.length - 1)] || base.units[0];
          return {
            id: defU ? defU.id : (sub + '_c_' + idx),
            title: String(u.title || (defU && defU.title) || ('第' + (idx + 1) + '单元')),
            weeks: Number(u.weeks) || (defU && defU.weeks) || 2,
            lessons: Array.isArray(u.lessons) && u.lessons.length ? u.lessons : (defU ? defU.lessons : []),
            keypoints: Array.isArray(u.keypoints) && u.keypoints.length ? u.keypoints : (defU ? defU.keypoints : ['结合课本原文掌握本单元核心知识点'])
          };
        });
        return Object.assign({}, base, {
          edition: custom.edition || (base.edition + ' · 实拍目录已校准'),
          verified: true,
          customCalibrated: true,
          note: '✅ 已根据家长拍摄的真实课本目录页校准（' + (custom.updatedAt ? new Date(custom.updatedAt).toLocaleDateString() : '已同步') + '）',
          units: mergedUnits
        });
      }
      return base;
    },
    /** 根据作业要求中的课号（如"21课/第21课"），从当前真实课本目录反查精确课文标题，防新旧教材错位误判 */
    resolveLessonHint(sub, taskText) {
      if (!sub || !taskText) return '';
      const m = String(taskText).match(/第?\s*(\d{1,2})\s*课/);
      if (!m) return '';
      const num = m[1];
      const subj = Course.subject(sub);
      if (!subj || !Array.isArray(subj.units)) return '';
      const re = new RegExp('^' + num + '(?:\\s|\\*|\\.|、|课)');
      for (let i = 0; i < subj.units.length; i++) {
        const u = subj.units[i];
        const hit = (u.lessons || []).find(l => re.test(String(l).trim()));
        if (hit) return '【真实课本目录映射】第' + num + '课 = 《' + hit + '》（所属单元：' + u.title + '）';
      }
      return '';
    },
    enabledSubjects() { return C.subjectOrder.filter(s => Store.state.settings.subjectsOn[s] !== false); },
    weekNo() {
      const s = Store.state.settings;
      const start = new Date((Course.semesterKey() === 'up' ? s.upStart : s.downStart) + 'T00:00:00');
      const diff = Math.floor((new Date(Store.today() + 'T00:00:00') - start) / 86400000);
      return Math.max(1, Math.floor(diff / 7) + 1);
    },
    unitOverrideKey(sub) { return 'g' + Course.grade() + '-' + Course.semesterKey() + '-' + sub; },
    /** 当前单元序号：家长手动指定优先，否则按开学周数和每单元周数推算 */
    unitIndex(sub) {
      const ovMap = Store.state.settings.unitOverride || {};
      const key = Course.unitOverrideKey(sub);
      const ov = ovMap[key] !== undefined ? ovMap[key] : (Course.grade() === 3 ? ovMap[Course.semesterKey() + '-' + sub] : undefined);
      const units = Course.subject(sub).units;
      if (ov !== undefined && ov !== null && ov !== '') return Math.min(units.length - 1, Math.max(0, Number(ov)));
      let w = Course.weekNo(), acc = 0;
      for (let i = 0; i < units.length; i++) { acc += units[i].weeks || 2; if (w <= acc) return i; }
      return units.length - 1;
    },
    currentUnit(sub) { return Course.subject(sub).units[Course.unitIndex(sub)]; },
    publisherFor(sub) {
      const defMap = { chinese: 'pep', math: 'pep', english: 'pep', science: 'es' };
      const st = Store.state.settings || {};
      const key = Course.unitOverrideKey(sub);
      const custom = Store.state.customCurriculum && Store.state.customCurriculum[key];
      let code = (custom && custom.publisherCode) || (st.publishers && st.publishers[sub]) || defMap[sub] || 'pep';
      const name = (window.MULTI_PUB_BANK && MULTI_PUB_BANK.pubShort) ? MULTI_PUB_BANK.pubShort(code) : '人教版';
      return { code: code, name: name };
    },
    findUnit(unitId) {
      const allG = C.grades ? Object.values(C.grades) : [{ semesters: C.semesters }];
      for (const gObj of allG) for (const sk of Object.keys(gObj.semesters)) for (const sub of C.subjectOrder) {
        const u = gObj.semesters[sk].subjects[sub].units.find(x => x.id === unitId);
        if (u) return { unit: u, subject: sub, semester: sk };
      }
      return null;
    }
  };

  /* ---------------- 3 层铁壁去重引擎（语义指纹 + 英语单次防撞词 + 跨轮次历史记忆） ---------------- */
  const RECENT_KEY = 'cf_recent_q_v1';
  function loadRecentList() {
    try {
      const arr = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function saveRecentKeys(keys) {
    try {
      const list = loadRecentList();
      keys.forEach(k => {
        if (!k) return;
        const idx = list.indexOf(k);
        if (idx >= 0) list.splice(idx, 1);
        list.push(k);
      });
      while (list.length > 200) list.shift();
      localStorage.setItem(RECENT_KEY, JSON.stringify(list));
    } catch (e) {}
  }
  function normStemKey(r) {
    if (!r) return '';
    const base = String(r.q || '')
      .replace(/^【[^】]{1,10}】\s*/, '')
      .replace(/^(古诗默写|补全诗句|名言默写|成语补全|按课文填空|写出反义词|量词填空|文言文填空)[：:]\s*/, '')
      .replace(/[“”"'‘’`·，。？！、：；（）()\[\]\s_—\-…]/g, '')
      .toLowerCase();
    const lsn = String(r.listen || '').replace(/\s+/g, '').toLowerCase();
    return base + (lsn ? ('|' + lsn) : '');
  }
  function coreTopicKey(r, subject) {
    if (!r) return '';
    // 英语同一套卷子内，同一个单词/句子（tts 或 listen）只考 1 次，绝不反复考同一单词！
    if (subject === 'english') {
      const t = String(r.tts || r.listen || '').trim().toLowerCase();
      if (t) return 'en:' + t;
    }
    // 语文/科学：去除标点后取前 14 个核心字（防止引号/“字”差异导致同题撞车）
    const s = normStemKey(r);
    if (s.length >= 10) return subject + ':' + s.slice(0, 14);
    return '';
  }

  /* ---------------- 题目生成 ---------------- */
  function finalize(raw, subject, unitId) {
    const q = Object.assign({ subject, unitId }, raw);
    q.id = Store.uid();
    if (q.t === 'j') { q.o = ['对 ✔', '错 ✘']; q.a = raw.a === true ? '对 ✔' : '错 ✘'; q.t = 'c'; }
    if (q.t === 'c') q.o = shuffle(Array.from(new Set(q.o.concat([q.a]))));
    return q;
  }

  function englishQuestion(unitId, usedTopics) {
    const bank = BANK.english;
    let data = bank[unitId];
    if (!data) return null;
    const srcIds = data.reviewOf || [unitId];
    const words = [].concat(...srcIds.map(id => (bank[id] && bank[id].words) || []));
    const sents = [].concat(...srcIds.map(id => (bank[id] && bank[id].sentences) || []));
    const dialogs = [].concat(...srcIds.map(id => (bank[id] && bank[id].dialogs) || []));
    const pool = words.length >= 4 ? words : words.concat(...Object.values(bank).map(x => (x && x.words) || []));
    const others = (w, idx) => shuffle(pool.filter(x => x[idx] !== w[idx])).slice(0, 3).map(x => x[idx]);
    // 优先抽取本套测验还没考过的单词，彻底杜绝 6 题里反复考同一个单词！
    const freshWords = usedTopics ? words.filter(w => !usedTopics.has('en:' + String(w[0] || '').trim().toLowerCase())) : words;
    const freshSents = usedTopics ? sents.filter(s => !usedTopics.has('en:' + String(s[0] || '').trim().toLowerCase())) : sents;
    const type = pick(['cn2en', 'en2cn', 'listen', 'sent', 'dialog', 'spell', 'judge_word']);
    const w = pick(freshWords.length ? freshWords : words);
    if (!w) return null;
    if (type === 'cn2en') return { t: 'c', q: `"${w[1]}" 用英语怎么说？`, o: others(w, 0), a: w[0], e: `"${w[1]}" 的英语是 ${w[0]}。跟读三遍：${w[0]}, ${w[0]}, ${w[0]}！`, tts: w[0] };
    if (type === 'en2cn') return { t: 'c', q: `${w[0]} 是什么意思？`, o: others(w, 1), a: w[1], e: `${w[0]} 的意思是"${w[1]}"。`, tts: w[0] };
    if (type === 'listen') return { t: 'c', listen: w[0], q: '🔊 点击喇叭听一听，选出你听到的单词', o: others(w, 0), a: w[0], e: `你听到的单词是 ${w[0]}，意思是"${w[1]}"。`, tts: w[0] };
    if (type === 'judge_word') {
      const right = Math.random() < 0.5;
      const shownCn = right ? w[1] : (others(w, 1)[0] || w[1]);
      return { t: 'j', q: `【判断】英语单词 "${w[0]}" 的中文意思是"${shownCn}"。`, a: shownCn === w[1], e: `${w[0]} 的正确意思是"${w[1]}"。`, tts: w[0] };
    }
    if (type === 'sent' && (freshSents.length ? freshSents : sents).length >= 2) {
      const s = pick(freshSents.length ? freshSents : sents);
      return { t: 'c', q: `"${s[0]}" 的中文意思是？`, o: shuffle(sents.filter(x => x !== s)).slice(0, 3).map(x => x[1]), a: s[1], e: `${s[0]} —— ${s[1]}`, tts: s[0] };
    }
    if (type === 'dialog' && dialogs.length) {
      const d = pick(dialogs);
      return { t: 'c', q: d[0], o: d[2], a: d[1], e: `正确答案：${d[1]}`, tts: /[a-z]/i.test(d[1]) ? d[1] : null };
    }
    const candSpell = (freshWords.length ? freshWords : words).filter(x => /^[a-z]+$/i.test(x[0]) && x[0].length >= 3);
    const sw = shuffle(candSpell)[0] || w;
    return { t: 'i', q: `【拼写填空】根据中文写出英语单词：${sw[1]}（首字母 ${sw[0][0]}，共 ${sw[0].length} 个字母）`, a: [sw[0]], e: `${sw[1]} = ${sw[0].split('').join(' - ')}，拼写：${sw[0]}`, tts: sw[0] };
  }

  function rawQuestion(subject, unitId, usedTopics) {
    if (subject === 'math') return BANK.math[unitId] ? BANK.math[unitId]() : null;
    if (subject === 'english') return englishQuestion(unitId, usedTopics);
    if (subject === 'chinese') {
      const arr = BANK.chinese[unitId] || [];
      return (arr.length && Math.random() < 0.8) ? pick(arr) : pick(BANK.chineseCommon);
    }
    if (subject === 'science') return pick(BANK.science[unitId]);
  }

  /** 收集指定学科和单元列表的静态题池（无重复） */
  function collectStaticPool(subject, unitIds) {
    const out = [];
    const seen = new Set();
    const pushAll = (arr, uid) => {
      (arr || []).forEach(r => {
        const key = r.q + '|' + (r.listen || '');
        if (!seen.has(key)) { seen.add(key); out.push({ raw: r, uid }); }
      });
    };
    unitIds.forEach(uid => pushAll(BANK[subject][uid], uid));
    return { out, seen, pushAll };
  }

  const QB = {
    /** 生成某单元 n 道题（3 层铁壁防重：语义指纹去重 + 英语防同词 + 跨轮次历史记忆，绝不 6 题重复 3 题！） */
    make(subject, unitId, n, globalSeen) {
      const seen = globalSeen || new Set();
      const usedTopics = new Set();
      const recentList = loadRecentList();
      const recentSet = new Set(recentList);
      const pickedKeys = [];
      const out = [];
      const curGrade = Course.grade();
      const curPub = Course.publisherFor(subject);

      const tryPush = (r, uid, allowRecent) => {
        if (!r || !r.q) return false;
        const nk = normStemKey(r);
        if (!nk || seen.has(nk)) return false;
        const tk = coreTopicKey(r, subject);
        if (tk && usedTopics.has(tk)) return false;
        if (!allowRecent && recentSet.has(nk)) return false;
        seen.add(nk);
        if (tk) usedTopics.add(tk);
        pickedKeys.push(nk);
        out.push(finalize(r, subject, uid));
        return true;
      };

      // 从多出版社/黄冈/53大题库提取严格符合【当前年级】+【当前出版社/全国通用】的优质题池
      const pubExact = [];
      const pubGeneral = [];
      if (window.MULTI_PUB_BANK && MULTI_PUB_BANK.getPool) {
        const mp = MULTI_PUB_BANK.getPool(subject, curPub.code, curGrade);
        shuffle(mp.exact || []).forEach(r => pubExact.push({ raw: r, uid: unitId }));
        shuffle(mp.general || []).forEach(r => pubGeneral.push({ raw: r, uid: unitId }));
      }
      const pubPool = pubExact.concat(pubGeneral);

      // 静态题库（语文、科学）：先严格只抽“未做过的新题”，全刷完后才按最久远顺序复用！
      if (subject === 'chinese' || subject === 'science') {
        const curPool = shuffle((BANK[subject][unitId] || []).map(r => ({ raw: r, uid: unitId })));
        const units = Course.subject(subject).units;
        const curIdx = units.findIndex(u => u.id === unitId);
        const fallbackUnits = shuffle(units.filter((u, i) => u.id !== unitId && i <= Math.max(curIdx, 0)));
        const extraPool = [];
        pubPool.forEach(item => extraPool.push(item));
        fallbackUnits.forEach(u => (BANK[subject][u.id] || []).forEach(r => extraPool.push({ raw: r, uid: u.id })));
        if (subject === 'chinese' && curGrade >= 3 && curGrade <= 4) {
          (BANK.chineseCommon || []).forEach(r => extraPool.push({ raw: r, uid: unitId }));
        }
        units.forEach(u => { if (u.id !== unitId) (BANK[subject][u.id] || []).forEach(r => extraPool.push({ raw: r, uid: u.id })); });

        const unitQuota = Math.max(1, Math.ceil(n * 0.55));
        const combined = curPool.slice(0, unitQuota).concat(pubPool.slice(0, Math.max(2, n - unitQuota)), curPool.slice(unitQuota), shuffle(extraPool));
        // 第一轮：绝对优先全新未刷过的题
        for (const item of combined) {
          if (out.length >= n) break;
          tryPush(item.raw, item.uid, false);
        }
        // 第二轮（仅当全新题库全部刷空时）：放开历史记录，按最久远优先补齐，且本套卷内仍绝不重复！
        if (out.length < n) {
          const byAge = combined.slice().sort((a, b) => recentList.indexOf(normStemKey(a.raw)) - recentList.indexOf(normStemKey(b.raw)));
          for (const item of byAge) {
            if (out.length >= n) break;
            tryPush(item.raw, item.uid, true);
          }
        }
        saveRecentKeys(pickedKeys);
        return out;
      }

      // 动态题库（数学、英语）：约 40% 混入同年级同出版社的黄冈/53概念、填空、阅读、听力题，其余为动态同步题！
      const mpTarget = Math.min(pubPool.length, Math.max(1, Math.floor(n * 0.4)));
      for (let i = 0; i < pubPool.length && out.length < mpTarget; i++) {
        tryPush(pubPool[i].raw, unitId, false);
      }

      let tries = 0;
      const maxTries = Math.max(90, n * 30);
      while (out.length < n && tries < maxTries) {
        tries++;
        const r = rawQuestion(subject, unitId, usedTopics);
        if (!r) break;
        tryPush(r, unitId, tries > maxTries * 0.65);
      }
      // 数学若仍不足，用同年级定制动态应用题补足（永不重复）
      if (out.length < n && subject === 'math' && window.MULTI_PUB_BANK && MULTI_PUB_BANK.genDynamicMath) {
        for (let dt = 0; dt < 15 && out.length < n; dt++) {
          const dm = MULTI_PUB_BANK.genDynamicMath(curPub.code, curGrade);
          tryPush(dm, unitId, true);
        }
      }
      // 若仍不足 n 题，从剩余同年级多版本大题库补齐
      for (let j = 0; j < pubPool.length && out.length < n; j++) {
        tryPush(pubPool[j].raw, unitId, true);
      }
      saveRecentKeys(pickedKeys);
      return shuffle(out);
    },
    /** 每日作业：当前单元为主，约 1/5 复习之前单元，严格不重复 */
    homework(subject, n) {
      const units = Course.subject(subject).units, idx = Course.unitIndex(subject);
      const seen = new Set();
      const review = idx > 0 ? Math.floor(n / 5) : 0;
      let qs = QB.make(subject, units[idx].id, n - review, seen);
      for (let i = 0; i < review; i++) qs = qs.concat(QB.make(subject, units[Math.floor(Math.random() * idx)].id, 1, seen));
      return qs;
    },
    /** 考卷：指定单元列表，跨单元全局严格去重，一张卷子绝无重复题 */
    exam(subject, unitIds, n) {
      const seen = new Set();
      let qs = [];
      unitIds.forEach((id, i) => {
        const k = Math.floor(n / unitIds.length) + (i < n % unitIds.length ? 1 : 0);
        qs = qs.concat(QB.make(subject, id, k, seen));
      });
      // 若仍不足 n 题，从同科其余已学单元补齐唯一题目
      if (qs.length < n) {
        const allIds = Course.subject(subject).units.map(u => u.id);
        for (const uid of shuffle(allIds)) {
          if (qs.length >= n) break;
          qs = qs.concat(QB.make(subject, uid, n - qs.length, seen));
        }
      }
      return shuffle(qs);
    },
    normalize(s) {
      return String(s == null ? '' : s).trim()
        .replace(/[\uff01-\uff5e]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
        .replace(/\s+/g, '').replace(/[。．]/g, '.').toLowerCase();
    },
    check(q, ans) {
      if (ans === undefined || ans === null || ans === '') return false;
      const answers = Array.isArray(q.a) ? q.a : [q.a];
      const n = QB.normalize(ans);
      // 填空题重复单位自动容错（例如题干为“刮的是（ ）风”或“（ ）厘米”，孩子多写了“西风”/“5厘米”仍判对！）
      const stripUnit = s => String(s || '').replace(/(厘米|分米|千米|毫米|千克|小时|分钟|风|米|元|角|分|个|只|块|本|辆|克|吨|秒|天|度|倍|人|棵|条)$/, '');
      const nNoUnit = stripUnit(n);
      const qHasUnit = /[（(]\s*[）)]\s*(厘米|分米|千米|毫米|千克|小时|分钟|风|米|元|角|分|个|只|块|本|辆|克|吨|秒|天|度|倍|人|棵|条)/.test(String(q.q || ''));
      return answers.some(a => {
        const na = QB.normalize(a);
        if (n === na) return true;
        if (qHasUnit && nNoUnit && nNoUnit === stripUnit(na)) return true;
        if (/^-?\d+(\.\d+)?$/.test(n) && /^-?\d+(\.\d+)?$/.test(na)) return Math.abs(Number(n) - Number(na)) < 1e-9;
        if (qHasUnit && /^-?\d+(\.\d+)?$/.test(nNoUnit) && /^-?\d+(\.\d+)?$/.test(na)) return Math.abs(Number(nNoUnit) - Number(na)) < 1e-9;
        return false;
      });
    },
    answerText(q) { return Array.isArray(q.a) ? q.a[0] : q.a; },
    monopolyQuestion(sub, seenSet) {
      seenSet = seenSet || {};
      const pub = Course.publisherFor(sub);
      const grade = Course.grade();
      const candidates = [];
      const pushUnique = (item, pubLabelOverride) => {
        if (!item || !item.q || !Array.isArray(item.o) || item.o.length < 2) return;
        if (item.passage || item.listen) return; // 大富翁仅用轻快单选题，长篇阅读/听力用于作业与考卷
        const k = String(item.q).trim();
        if (seenSet[k]) return;
        const ansVal = typeof item.a === 'number' ? item.a : (() => {
          const ansStr = QB.answerText(item);
          let idx = item.o.indexOf(ansStr);
          if (idx < 0) {
            const na = QB.normalize(ansStr);
            for (let i = 0; i < item.o.length; i++) {
              if (QB.normalize(item.o[i]) === na) { idx = i; break; }
            }
          }
          return idx >= 0 ? idx : 0;
        })();
        candidates.push({
          q: item.q,
          o: item.o.slice(),
          a: ansVal,
          e: item.e || item.exp || '掌握本单元核心知识点即可轻松拿下！',
          pubLabel: pubLabelOverride || item.pubLabel || pub.name
        });
      };

      // 1. 优先从本出版社多版本大题库取题
      if (window.MULTI_PUB_BANK && MULTI_PUB_BANK.getPool) {
        const mp = MULTI_PUB_BANK.getPool(sub, pub.code, grade);
        shuffle(mp.exact).forEach(x => pushUnique(x, x.pubLabel));
      }

      // 2. 合并本学期从第 1 单元到当前单元的全部同步题（大幅扩大题池！）
      try {
        const subj = Course.subject(sub);
        const curU = Course.unitIndex(sub);
        const maxU = Math.min(subj.units.length - 1, Math.max(curU, 3));
        const unitIdxs = [];
        for (let u = 0; u <= maxU; u++) unitIdxs.push(u);
        shuffle(unitIdxs).forEach(u => {
          const arr = QB.make(sub, subj.units[u].id, 6) || [];
          arr.forEach(x => { if (x && x.t === 'c' && !x.listen) pushUnique(x, pub.name); });
        });
      } catch (e) {}

      // 3. 若本出版社已出完，补充全国通用考纲题库（带明确标签）
      if (candidates.length < 3 && window.MULTI_PUB_BANK && MULTI_PUB_BANK.getPool) {
        const mp2 = MULTI_PUB_BANK.getPool(sub, pub.code, grade);
        shuffle(mp2.general).forEach(x => pushUnique(x, x.pubLabel));
        if (candidates.length < 2) shuffle(mp2.others).forEach(x => pushUnique(x, x.pubLabel));
      }

      // 4. 严格按当前年级的数学动态应用题保底（永不重复）
      if (candidates.length === 0 && sub === 'math' && window.MULTI_PUB_BANK && MULTI_PUB_BANK.genDynamicMath) {
        for (let tries = 0; tries < 5; tries++) {
          const dm = MULTI_PUB_BANK.genDynamicMath(pub.code, grade);
          if (!seenSet[dm.q]) { pushUnique(dm, pub.name); break; }
        }
      }

      if (candidates.length) {
        const chosen = candidates[Math.floor(Math.random() * Math.min(6, candidates.length))];
        seenSet[String(chosen.q).trim()] = true;
        return chosen;
      }
      return null;
    },
    englishSentences(unitId) {
      return QB.englishRepeatItems(unitId, 'all').map(x => [x.text, x.cn]);
    },
    englishRepeatItems(unitId, filter) {
      const bank = BANK.english, d = bank[unitId];
      const ids = d.reviewOf || [unitId];
      const words = [].concat(...ids.map(id => bank[id].words.filter(w => /^[a-z ]+$/i.test(w[0]))))
        .map(w => ({ text: w[0], cn: w[1], kind: 'word' }));
      const sents = [].concat(...ids.map(id => bank[id].sentences))
        .map(s => ({ text: s[0], cn: s[1], kind: 'sentence' }));
      if (filter === 'word') return words;
      if (filter === 'sentence') return sents;
      return words.concat(sents); // 单词为主，单词排在前面，句子排在后面
    },

    /* ---------------- 4 大地图 × 机密/绝密 双层难度拓展副本 ---------------- */
    MAP_MISSIONS: {
      dam: {
        conf:   { name: '大坝基础巩固', count: 5, pass: 80, reward: 0.05, desc: '本单元语/数基础巩固（5题，≥80%通关）' },
        secret: { name: '大坝易错提速', count: 5, pass: 80, reward: 0.08, desc: '本单元语/数/英易错提速（5题，≥80%通关）' }
      },
      valley: {
        conf:   { name: '溪谷能力提升', count: 5, pass: 80, reward: 0.08, desc: '本单元语/数/英能力提升（5题，≥80%通关）' },
        secret: { name: '溪谷综合拉练', count: 5, pass: 80, reward: 0.12, desc: '本单元全科综合拉练（5题，≥80%通关）' }
      },
      bakkesh: {
        conf:   { name: '巴克什思维攻坚', count: 5, pass: 80, reward: 0.10, desc: '跨单元（当前+已学）混合攻坚（5题，≥80%通关）' },
        secret: { name: '尖塔数科突围', count: 5, pass: 80, reward: 0.15, desc: '数学+科学高阶应用突围（5题，≥80%通关）' }
      },
      space: {
        conf:   { name: '航天超前侦察', count: 2, pass: 100, reward: 0.15, desc: '下一单元超纲基础题 + 课本页码秘诀（2题，全对通关）' },
        secret: { name: '航天奥数试炼', count: 1, pass: 100, reward: 0.20, desc: '每日精选 1 道小学奥数思维题 + 黑板动画讲解（做对即奖 +0.20 分）' }
      }
    },

    /** 根据战区与难度（conf 机密 / secret 绝密）生成 6-8 道梯度拓展题 */
    mapMission(mapId, mode) {
      const cfg = (QB.MAP_MISSIONS[mapId] && QB.MAP_MISSIONS[mapId][mode]) || QB.MAP_MISSIONS.dam.conf;
      const subs = Course.enabledSubjects();
      const hasSub = s => subs.includes(s);
      const seen = new Set();
      let qs = [];

      const addFrom = (sub, unitIdx, n, extraMeta) => {
        if (!hasSub(sub) || n <= 0) return;
        const units = Course.subject(sub).units;
        const safeIdx = Math.min(units.length - 1, Math.max(0, unitIdx));
        const u = units[safeIdx];
        const batch = QB.make(sub, u.id, n, seen);
        if (extraMeta) batch.forEach(q => Object.assign(q, extraMeta(u, safeIdx, units.length)));
        qs = qs.concat(batch);
      };

      const estPage = (sub, idx, total) => {
        const bookPages = { chinese: 108, math: 104, english: 72, science: 64 };
        const maxP = bookPages[sub] || 88;
        const p1 = Math.max(2, Math.round((idx / Math.max(1, total)) * maxP) + 2);
        const p2 = Math.min(maxP, p1 + 10);
        return `第 ${p1}~${p2} 页`;
      };
      const subCn = s => ({ chinese: '语文', math: '数学', english: '英语', science: '科学' }[s] || s);

      if (mapId === 'dam' && mode === 'conf') {
        addFrom('chinese', Course.unitIndex('chinese'), 3);
        addFrom('math', Course.unitIndex('math'), 2);
      } else if (mapId === 'dam' && mode === 'secret') {
        addFrom('chinese', Course.unitIndex('chinese'), 2);
        addFrom('math', Course.unitIndex('math'), 2);
        addFrom('english', Course.unitIndex('english'), 1);
      } else if (mapId === 'valley' && mode === 'conf') {
        addFrom('english', Course.unitIndex('english'), 2);
        addFrom('chinese', Course.unitIndex('chinese'), 2);
        addFrom('math', Course.unitIndex('math'), 1);
      } else if (mapId === 'valley' && mode === 'secret') {
        subs.forEach(sub => addFrom(sub, Course.unitIndex(sub), 1));
        addFrom('math', Course.unitIndex('math'), 1);
      } else if (mapId === 'bakkesh' && mode === 'conf') {
        subs.forEach(sub => {
          const cur = Course.unitIndex(sub);
          const pickIdx = cur > 0 ? Math.max(0, cur - 1) : 0;
          addFrom(sub, pickIdx, 1);
        });
        addFrom('math', Course.unitIndex('math'), 1);
      } else if (mapId === 'bakkesh' && mode === 'secret') {
        addFrom('math', Course.unitIndex('math'), 3);
        addFrom('science', Course.unitIndex('science'), 2);
      } else if (mapId === 'space' && mode === 'conf') {
        // 航天基地 · 机密行动：2 道下一单元超纲基础题（带课本页码通关秘诀）
        const pickedSubs = shuffle(subs.slice()).slice(0, 2);
        pickedSubs.forEach(sub => {
          const cur = Course.unitIndex(sub);
          const units = Course.subject(sub).units;
          const nextIdx = Math.min(units.length - 1, cur + 1);
          addFrom(sub, nextIdx, 1, (u, idx, total) => ({
            isAhead: true,
            hint: `📖 通关秘诀（超前侦察）：这是一道超纲预习题！翻开《${subCn(sub)}》课本 ${estPage(sub, idx, total)}《${u.title}》就能找到答案线索！`
          }));
        });
      } else if (mapId === 'space' && mode === 'secret') {
        // 航天基地 · 绝密行动：每日 1 道精选奥数思维题（带动态黑板动画讲解，做对即奖 +0.20 分）
        if (BANK.olympiad) {
          const oly = BANK.olympiad(1).map(r => finalize(r, 'math', 'olympiad'));
          qs = qs.concat(oly);
        }
      }

      // 精确补齐或裁剪至 cfg.count（防止小单元题库耗尽死循环）
      let guard = 0;
      while (qs.length < cfg.count && guard++ < 20) {
        const sub = pick(subs);
        addFrom(sub, Course.unitIndex(sub), 1);
      }
      return { cfg, questions: shuffle(qs).slice(0, cfg.count) };
    }
  };

  window.Course = Course;
  window.QB = QB;
  window.shuffle = shuffle;
})();

;
/* === js\points.js === */
/*
 * 积分系统（1 积分 = 1 元人民币，精确到 0.01 元）
 * 设计目标：正常完成每日学习任务约赚 1.00 元/天
 * 严格门槛：
 *   1. 每日作业完成率必须 > 95% 才发放当日作业积分（<= 95% 为 0 分）
 *   2. 考卷一次得分必须 > 90 分才发放积分（<= 90 分为 0 分）；91~99 分逐分递增；100 分额外奖励
 */
(function () {
  const round2 = x => Math.round((Number(x) || 0) * 100) / 100;
  const fmt = x => round2(x).toFixed(2);

  const RULES = {
    checkin:         { name: '每日签到', value: 0.10, desc: '每天第一次打开软件签到（0.10 分）' },
    streak:          { name: '连续签到奖励', tiers: [[3, 0.20], [7, 0.50], [14, 1.00], [30, 2.00]], desc: '连续签到第 3/7/14/30 天额外奖励' },
    lessonRead:      { name: '课本预习', value: 0.05, desc: '每科每天看完“课本同步”要点并做完预习题目才算完成（4科合计 0.20 分）' },
    homeworkPass:    { name: '每日作业达标（≥95%）', value: 0.40, desc: '当天开启的科目作业完成率达到 95% 及以上即发分，低于 95% 为 0 分' },
    perfectHomework: { name: '单科作业全对', value: 0.05, desc: '作业完成率 ≥ 95% 时，每有一科全对额外 +0.05（4科全对 +0.20）' },
    earlyBird:       { name: '早鸟按时完成', value: 0.05, desc: '晚上 8 点前完成当天全部作业（完成率 ≥ 95%）' },
    weeklyFull:      { name: '全勤周奖励', value: 1.00, desc: '同一周（周一到周日）有 5 天作业完成率 ≥ 95%' },
    examStep:        { name: '考卷超90分每分奖励', value: 0.20, desc: '仅首次作答计分：91~99 分每高出 90 分 1 分奖 0.20（95分=1.00，99分=1.80）' },
    examEffort:      { name: '考卷认真作答努力奖（80~90分）', value: 0.20, desc: '首次考卷得分 80~90 分发放努力奖 +0.20 分，鼓励认真作答' },
    examPerfect:     { name: '考卷 100 分额外奖励', value: 1.00, desc: '首次考卷获得 100 分：基础 2.00 + 额外满分奖励 1.00 = 3.00 元' },
    examImprove:     { name: '考卷进步奖', value: 0.50, desc: '同科考卷首次得分 > 90 分且比上次提高 10 分及以上' },
    examRetryPass:   { name: '考卷订正达标', value: 0.20, desc: '首次未达 95 分的考卷，订正重考首次达到 95 分以上（每卷一次）' },
    repeat:          { name: '英语复读准确率', tiers: [[90, 0.05], [75, 0.03], [60, 0.01]], desc: '每句跟读准确率 90%+/75%+/60%+（每句每天按最高分计）' },
    repeatCap:       { name: '英语复读每日上限', value: 0.60, desc: '英语复读每天最多获得的积分（覆盖全部 10 句主线 + 额外多读）' },
    mistakeFix:      { name: '错题订正', value: 0.02, desc: '在错题本中重做并答对一道错题（不设封顶，排得越多拿得越多）' },
    mistakeFixCap:   { name: '错题订正每日上限', value: 99, desc: '不设封顶，错多少排多少全额给分' },
    mistakeClear:    { name: '错题排雷全部清零奖', value: 0.10, desc: '将错题排雷本中全部错题清零后额外奖励' },
    oral:            { name: '口算挑战', tiers: [[15, 0.15], [10, 0.10], [5, 0.05]], desc: '60 秒口算答对 5/10/15 题（照顾平板输入耗时，每天按最高档发一次）' },
    oralRecord:      { name: '口算新纪录', value: 0.20, desc: '打破自己的口算最高纪录' },
    recite:          { name: '背诵打卡', value: 0.20, desc: '古诗/课文背诵，家长确认后发放' },
    schoolHwItem:    { name: '学校作业逐条完成', value: 0.05, desc: '每完成 1 项学校布置的作业立即奖 +0.05 分（做得多拿得多）' },
    schoolHwAll:     { name: '学校钉钉作业全清奖', value: 0.20, desc: '当天学校布置的全部作业完成后额外发放，并解锁课外作业清单' },
    extraHwItem:     { name: '课外拓展作业', value: 0.10, desc: '学校作业全部完成后，每完成 1 项课外拓展任务实发 +0.10 分（不设封顶）' },
    extraHwCap:      { name: '课外拓展每日上限', value: 99, desc: '不设封顶，做得多拿得多' },
    extractWin:      { name: '全图主线撤离终极大奖', value: 0.30, desc: '按顺序通关 4 张地图全部主线并撤离，每日首次实发 +0.30 分' },
    maicLesson:      { name: '互动白板微课完课', value: 0.08, desc: '完整看完一节 6 幕互动微课或拍课本讲微课（每课每天 1 次）' },
    maicAsk:         { name: '课堂主动举手追问', value: 0.03, desc: '在互动白板中主动向教官举手提问（每天前 3 次）' },
    focus15:         { name: '番茄专注伴读（15分钟）', value: 0.05, desc: '桌宠 15 分钟专注学习计时完成（每天最多 3 次）' },
    focus25:         { name: '番茄专注伴读（25分钟）', value: 0.10, desc: '桌宠 25 分钟深度专注计时完成（每天最多 3 次）' },
    mapOp:           { name: '战区拓展副本', value: 0.10, desc: '4 大战区机密/绝密拓展副本（按地图难度奖 0.05 分~0.20 分，航天基地绝密为每日 1 题奥数 +0.20 分）' },
    parent:          { name: '家长奖惩', desc: '家长手动奖励或扣除' },
    redeem:          { name: '赏金兑换', desc: '在赏金商城兑换零花钱或奖励' }
  };

  /* 三角洲行动风格军衔体系（按本学期累计积分晋升，新学期自动清零重头开始；兑换零花钱不降军衔） */
  const LEVELS = [
    [0,   '🔺 零号列兵'],
    [3,   '⚔️ 突击下士'],
    [10,  '🛡️ 战术中士'],
    [20,  '🎖️ 侦察上士'],
    [35,  '⭐ 行动少尉'],
    [55,  '⭐⭐ 尖兵中尉'],
    [80,  '⭐⭐⭐ 战区上尉'],
    [110, '🏅 指挥少校'],
    [150, '👑 三角洲巅峰统帅']
  ];

  const examCount = s => Object.keys((s && s.exams) || {}).length;
  const cardIds = s => {
    const p = s && s.pet;
    if (!p) return [];
    const set = {};
    if (Array.isArray(p.cards)) p.cards.forEach(id => { if (typeof id === 'string' && id) set[id] = true; });
    if (p.cardLevels && typeof p.cardLevels === 'object') Object.keys(p.cardLevels).forEach(id => { if (id && (Number(p.cardLevels[id]) || 0) >= 1) set[id] = true; });
    return Object.keys(set);
  };
  const cardCount = s => cardIds(s).length;
  const rarityCount = (s, prefix) => cardIds(s).filter(id => id.indexOf(prefix) === 0).length;
  const focusMins = s => Number((s && s.pet && s.pet.focusMins) || 0);

  const BADGES = [
    // 原有 12 枚经典勋章
    { id: 'first_checkin', ico: '🎯', name: '首战报到', desc: '完成第 1 次每日签到报到即可点亮', test: s => s.checkins.length >= 1, progress: s => ({ cur: Math.min(1, (s.checkins || []).length), target: 1, unit: '次' }) },
    { id: 'streak7',       ico: '🔥', name: '七日连战', desc: '连续签到打卡满 7 天（中间不能断签）', test: () => Points.streak() >= 7, progress: () => ({ cur: Points.streak(), target: 7, unit: '天' }) },
    { id: 'streak30',      ico: '💎', name: '铁血老兵(30天)', desc: '连续签到打卡满 30 天（坚持一个月不断签）', test: () => Points.streak() >= 30, progress: () => ({ cur: Points.streak(), target: 30, unit: '天' }) },
    { id: 'correct100',    ico: '🔫', name: '百发百中(100题)', desc: '在课本练习、地图闯关或口算中累计答对 100 道题', test: s => s.stats.correct >= 100, progress: s => ({ cur: (s.stats && s.stats.correct) || 0, target: 100, unit: '题' }) },
    { id: 'correct500',    ico: '🏆', name: '特战神枪手(500题)', desc: '在课本练习、地图闯关或口算中累计答对 500 道题', test: s => s.stats.correct >= 500, progress: s => ({ cur: (s.stats && s.stats.correct) || 0, target: 500, unit: '题' }) },
    { id: 'exam100',       ico: '💯', name: 'ACE 满分王', desc: '在「考卷」中任意 1 张单元测试卷首次考出 100 分', test: s => s.stats.perfectExams >= 1, progress: s => ({ cur: (s.stats && s.stats.perfectExams) || 0, target: 1, unit: '张' }) },
    { id: 'exam100x5',     ico: '👑', name: '五冠枪王(5张满分)', desc: '在「考卷」中累计考出 5 张 100 分满分试卷', test: s => s.stats.perfectExams >= 5, progress: s => ({ cur: (s.stats && s.stats.perfectExams) || 0, target: 5, unit: '张' }) },
    { id: 'repeat50',      ico: '🎧', name: '无线电精英(50句)', desc: '在英语复读/跟读中累计完成 50 句跟读训练', test: s => s.stats.repeatCount >= 50, progress: s => ({ cur: (s.stats && s.stats.repeatCount) || 0, target: 50, unit: '句' }) },
    { id: 'fix20',         ico: '💣', name: '战术排雷(20错题)', desc: '在「错题排雷」中累计订正并答对 20 道错题', test: s => s.stats.fixed >= 20, progress: s => ({ cur: (s.stats && s.stats.fixed) || 0, target: 20, unit: '题' }) },
    { id: 'oral25',        ico: '⚡', name: '极速连射(15口算)', desc: '60 秒数学口算挑战单次答对 15 题及以上', test: s => s.oral.best >= 15, progress: s => ({ cur: (s.oral && s.oral.best) || 0, target: 15, unit: '题' }) },
    { id: 'pts100',        ico: '💰', name: '百元赏金猎人', desc: '累计赚取的特战总积分达到 100.00 分（兑换零花钱不影响累计）', test: s => s.points.total >= 100, progress: s => ({ cur: round2((s.points && s.points.total) || 0), target: 100, unit: '分' }) },
    { id: 'allsub',        ico: '🎖️', name: '全线胜利(四科达标)', desc: '单日语数英科 4 科每日作业全部达标（总完成率 ≥ 95%）', test: s => s.stats.allDone >= 1, progress: s => ({ cur: (s.stats && s.stats.allDone) || 0, target: 1, unit: '次' }) },

    // 新增 30 枚荣誉勋章（共 42 枚）
    // 1. 签到与坚持系列（+4）
    { id: 'streak3',       ico: '🌱', name: '三日新兵(3天)', desc: '连续签到打卡满 3 天，迈出自律第一步', test: () => Points.streak() >= 3, progress: () => ({ cur: Points.streak(), target: 3, unit: '天' }) },
    { id: 'streak14',      ico: '🛡️', name: '半月铁卫(14天)', desc: '连续签到打卡满 14 天不断签', test: () => Points.streak() >= 14, progress: () => ({ cur: Points.streak(), target: 14, unit: '天' }) },
    { id: 'checkin30',     ico: '📅', name: '月度全勤(30次)', desc: '累计签到报到满 30 天（不要求连续）', test: s => (s.checkins || []).length >= 30, progress: s => ({ cur: (s.checkins || []).length, target: 30, unit: '天' }) },
    { id: 'checkin100',    ico: '🏛️', name: '百日传奇(100次)', desc: '累计签到报到满 100 天，真正的学习老将', test: s => (s.checkins || []).length >= 100, progress: s => ({ cur: (s.checkins || []).length, target: 100, unit: '天' }) },

    // 2. 刷题神枪手系列（+4）
    { id: 'correct30',     ico: '✨', name: '初露锋芒(30题)', desc: '在课本练习、地图闯关或口算中累计答对 30 道题', test: s => (s.stats && s.stats.correct || 0) >= 30, progress: s => ({ cur: (s.stats && s.stats.correct) || 0, target: 30, unit: '题' }) },
    { id: 'correct250',    ico: '💥', name: '火力全开(250题)', desc: '累计答对 250 道题，火力持续压制', test: s => (s.stats && s.stats.correct || 0) >= 250, progress: s => ({ cur: (s.stats && s.stats.correct) || 0, target: 250, unit: '题' }) },
    { id: 'correct1000',   ico: '🌟', name: '千题战神(1000题)', desc: '累计答对 1000 道题，真正的题海王者', test: s => (s.stats && s.stats.correct || 0) >= 1000, progress: s => ({ cur: (s.stats && s.stats.correct) || 0, target: 1000, unit: '题' }) },
    { id: 'correct2000',   ico: '🌠', name: '传奇教官(2000题)', desc: '累计答对 2000 道题，封神级特战传奇', test: s => (s.stats && s.stats.correct || 0) >= 2000, progress: s => ({ cur: (s.stats && s.stats.correct) || 0, target: 2000, unit: '题' }) },

    // 3. 考卷学霸系列（+4）
    { id: 'exam_first',    ico: '📝', name: '首战告捷(1张卷)', desc: '在「考卷」中完成第 1 张单元测试卷', test: s => examCount(s) >= 1, progress: s => ({ cur: examCount(s), target: 1, unit: '张' }) },
    { id: 'exam_5',        ico: '📚', name: '身经百战(5张卷)', desc: '在「考卷」中累计完成 5 张单元测试卷', test: s => examCount(s) >= 5, progress: s => ({ cur: examCount(s), target: 5, unit: '张' }) },
    { id: 'exam_15',       ico: '🎓', name: '考场常胜(15张卷)', desc: '在「考卷」中累计完成 15 张单元测试卷', test: s => examCount(s) >= 15, progress: s => ({ cur: examCount(s), target: 15, unit: '张' }) },
    { id: 'exam100x10',    ico: '🏅', name: '十冠至尊(10满分)', desc: '在「考卷」中累计考出 10 张 100 分满分试卷', test: s => (s.stats && s.stats.perfectExams || 0) >= 10, progress: s => ({ cur: (s.stats && s.stats.perfectExams) || 0, target: 10, unit: '张' }) },

    // 4. 英语无线电系列（+3）
    { id: 'repeat10',      ico: '🎤', name: '无线电新手(10句)', desc: '在英语复读/跟读中累计完成 10 句跟读训练', test: s => (s.stats && s.stats.repeatCount || 0) >= 10, progress: s => ({ cur: (s.stats && s.stats.repeatCount) || 0, target: 10, unit: '句' }) },
    { id: 'repeat150',     ico: '📻', name: '王牌通讯兵(150句)', desc: '在英语复读/跟读中累计完成 150 句跟读训练', test: s => (s.stats && s.stats.repeatCount || 0) >= 150, progress: s => ({ cur: (s.stats && s.stats.repeatCount) || 0, target: 150, unit: '句' }) },
    { id: 'repeat300',     ico: '🌍', name: '国际特派员(300句)', desc: '在英语复读/跟读中累计完成 300 句跟读训练', test: s => (s.stats && s.stats.repeatCount || 0) >= 300, progress: s => ({ cur: (s.stats && s.stats.repeatCount) || 0, target: 300, unit: '句' }) },

    // 5. 排雷与口算系列（+4）
    { id: 'fix5',          ico: '🔧', name: '排雷新秀(5错题)', desc: '在「错题排雷」中累计订正并答对 5 道错题', test: s => (s.stats && s.stats.fixed || 0) >= 5, progress: s => ({ cur: (s.stats && s.stats.fixed) || 0, target: 5, unit: '题' }) },
    { id: 'fix50',         ico: '⚙️', name: '拆弹专家(50错题)', desc: '在「错题排雷」中累计订正并答对 50 道错题', test: s => (s.stats && s.stats.fixed || 0) >= 50, progress: s => ({ cur: (s.stats && s.stats.fixed) || 0, target: 50, unit: '题' }) },
    { id: 'fix100',        ico: '⚔️', name: '零雷战神(100错题)', desc: '在「错题排雷」中累计订正并答对 100 道错题', test: s => (s.stats && s.stats.fixed || 0) >= 100, progress: s => ({ cur: (s.stats && s.stats.fixed) || 0, target: 100, unit: '题' }) },
    { id: 'oral25_pro',    ico: '🚀', name: '超音速口算(25题)', desc: '60 秒数学口算挑战单次答对 25 题及以上', test: s => (s.oral && s.oral.best || 0) >= 25, progress: s => ({ cur: (s.oral && s.oral.best) || 0, target: 25, unit: '题' }) },

    // 6. 全线达标与专注伴读系列（+3）
    { id: 'allsub5',       ico: '🚩', name: '五日全线达标', desc: '累计 5 天四科作业全部达标（完成率 ≥ 95%）', test: s => (s.stats && s.stats.allDone || 0) >= 5, progress: s => ({ cur: (s.stats && s.stats.allDone) || 0, target: 5, unit: '天' }) },
    { id: 'allsub20',      ico: '🏰', name: '铁壁全勤(20天)', desc: '累计 20 天四科作业全部达标（完成率 ≥ 95%）', test: s => (s.stats && s.stats.allDone || 0) >= 20, progress: s => ({ cur: (s.stats && s.stats.allDone) || 0, target: 20, unit: '天' }) },
    { id: 'focus60',       ico: '🍅', name: '专注达人(60分钟)', desc: '使用右下角桌宠番茄专注伴读累计满 60 分钟', test: s => focusMins(s) >= 60, progress: s => ({ cur: focusMins(s), target: 60, unit: '分钟' }) },

    // 7. 赏金与财富里程碑系列（+3）
    { id: 'pts20',         ico: '💵', name: '初桶赏金(20分)', desc: '累计赚取的特战总积分达到 20.00 分', test: s => (s.points && s.points.total || 0) >= 20, progress: s => ({ cur: round2((s.points && s.points.total) || 0), target: 20, unit: '分' }) },
    { id: 'pts200',        ico: '🏦', name: '赏金大亨(200分)', desc: '累计赚取的特战总积分达到 200.00 分', test: s => (s.points && s.points.total || 0) >= 200, progress: s => ({ cur: round2((s.points && s.points.total) || 0), target: 200, unit: '分' }) },
    { id: 'pts500',        ico: '⭐', name: '传奇赏金王(500分)', desc: '累计赚取的特战总积分达到 500.00 分', test: s => (s.points && s.points.total || 0) >= 500, progress: s => ({ cur: round2((s.points && s.points.total) || 0), target: 500, unit: '分' }) },

    // 8. 桌宠与 132 动物图鉴系列（+5）
    { id: 'cards5',        ico: '🐾', name: '卡库新手(5张卡)', desc: '在能量球盲盒中累计收集 5 张不同的拟人动物卡', test: s => cardCount(s) >= 5, progress: s => ({ cur: cardCount(s), target: 5, unit: '张' }) },
    { id: 'cards20',       ico: '🎁', name: '动物收藏家(20张)', desc: '累计收集 20 张不同的拟人动物卡', test: s => cardCount(s) >= 20, progress: s => ({ cur: cardCount(s), target: 20, unit: '张' }) },
    { id: 'cards50',       ico: '🌈', name: '图鉴大师(50张)', desc: '累计收集 50 张不同的拟人动物卡', test: s => cardCount(s) >= 50, progress: s => ({ cur: cardCount(s), target: 50, unit: '张' }) },
    { id: 'card_sr',       ico: '🔮', name: '紫卡欧皇(SR卡)', desc: '在能量球盲盒中抽到至少 1 张 SR 稀有动物卡', test: s => rarityCount(s, 'sr_') >= 1, progress: s => ({ cur: rarityCount(s, 'sr_'), target: 1, unit: '张' }) },
    { id: 'card_ssr',      ico: '🐉', name: '生肖神兽(SSR卡)', desc: '在能量球盲盒中抽到至少 1 张 12 生肖 SSR 神卡', test: s => rarityCount(s, 'ssr_') >= 1, progress: s => ({ cur: rarityCount(s, 'ssr_'), target: 1, unit: '张' }) }
  ];

  function S() {
    const s = Store.state;
    if (!s.stats) s.stats = { correct: 0, perfectExams: 0, repeatCount: 0, fixed: 0, allDone: 0 };
    return s;
  }
  function val(id) {
    const ov = Store.state.settings.ruleValues[id];
    return (ov !== undefined && ov !== '' && !isNaN(ov)) ? Number(ov) : RULES[id].value;
  }
  function tier(id, x) {
    for (const [th, p] of RULES[id].tiers) if (x >= th) return p;
    return 0;
  }
  let listeners = [];

  const Points = {
    RULES, LEVELS, BADGES, val, tier, round2, fmt,
    onChange(fn) { listeners.push(fn); },
    seasonPoints() {
      const s = S(), sid = window.Course ? Course.semesterId() : 'default';
      if (!s.points.season) {
        s.points.season = {};
        s.points.season[sid] = round2(s.points.total || 0);
      }
      if (s.points.season[sid] === undefined) {
        // 兼容旧版未带年级前缀的学期键（如 up-2026-09-01 -> g3-up-2026-09-01）
        const legacyKey = sid.replace(/^g\d+-/, '');
        if (legacyKey !== sid && s.points.season[legacyKey] > 0) {
          s.points.season[sid] = round2(s.points.season[legacyKey]);
        } else {
          s.points.season[sid] = 0;
        }
      }
      // 兑换零花钱永不扣减本学期战功：若累计已兑换 + 当前余额高于记录值，自动兜底补齐
      const redeemedSum = Array.isArray(s.redeemed) ? s.redeemed.reduce((a, r) => a + (Number(r && r.cost) || 0), 0) : 0;
      const minEarned = round2(redeemedSum + Math.max(0, Number(s.points.balance) || 0));
      if (minEarned > s.points.season[sid] && s.points.total >= minEarned) {
        s.points.season[sid] = minEarned;
      }
      return round2(s.points.season[sid]);
    },
    award(rule, pts, note, silent) {
      pts = round2(pts);
      if (!pts) return 0;
      const s = S();
      s.points.balance = round2(s.points.balance + pts);
      if (pts > 0 && rule !== 'redeem') {
        s.points.total = round2(s.points.total + pts);
        const sid = window.Course ? Course.semesterId() : 'default';
        Points.seasonPoints(); // 确保赛季结构已初始化
        s.points.season[sid] = round2((s.points.season[sid] || 0) + pts);
      }
      if (rule === 'parent' && pts < 0) s.points.balance = Math.max(0, s.points.balance);
      s.points.log.unshift({ t: Date.now(), date: Store.today(), rule, pts, note: note || RULES[rule].name });
      if (s.points.log.length > 2000) s.points.log.length = 2000;
      Store.save();
      if (!silent && window.UI) UI.toast((pts > 0 ? '+' : '') + fmt(pts) + ' 积分（' + fmt(Math.abs(pts)) + '）　' + (note || RULES[rule].name), 'points');
      Points.checkBadges();
      if (pts > 0 && rule !== 'redeem' && window.Pet && Pet.onTaskReward) {
        try { Pet.onTaskReward(rule); } catch (e) {}
      }
      listeners.forEach(f => f());
      return pts;
    },
    todayPoints(rule) {
      const d = Store.today();
      return round2(S().points.log.filter(l => l.date === d && (!rule || l.rule === rule) && l.pts > 0).reduce((a, b) => a + b.pts, 0));
    },
    level() {
      const t = Points.seasonPoints(); let cur = LEVELS[0], next = null;
      for (let i = 0; i < LEVELS.length; i++) { if (t >= LEVELS[i][0]) { cur = LEVELS[i]; next = LEVELS[i + 1] || null; } }
      return { name: cur[1], min: cur[0], next, seasonPts: t };
    },
    streak() {
      const set = new Set(S().checkins); let n = 0; const d = new Date(Store.today() + 'T00:00:00');
      // 今天还没签到时，从昨天往前算当前连续报到天数，避免新的一天早上显示 0 天
      if (!set.has(Store.today(d))) d.setDate(d.getDate() - 1);
      while (set.has(Store.today(d))) { n++; d.setDate(d.getDate() - 1); }
      return n;
    },
    checkBadges() {
      const s = S();
      BADGES.forEach(b => {
        if (!s.badges[b.id] && b.test(s)) {
          s.badges[b.id] = Store.today(); Store.save();
          if (window.UI) UI.toast('🎖️ 解锁特战勋章：' + b.ico + ' ' + b.name);
        }
      });
    },

    /** 考卷首次得分计算：<= 90 为 0；91~99 每分 +examStep；100 分再加 examPerfect */
    calcExamPoints(score) {
      if (score <= 90) return { base: 0, bonus: 0, total: 0 };
      const step = val('examStep');
      const base = round2((score - 90) * step);
      const bonus = score === 100 ? val('examPerfect') : 0;
      return { base, bonus, total: round2(base + bonus) };
    },

    /** 4 地图线性主线闯关状态机（平日 9 步 / 周六日 10 步，严格按顺序解锁，全通撤离 = 100% 作业完成率） */
    campaignProgress(date) {
      const today = Store.today();
      const d = date || today;
      const s = S();
      const day = s.daily[d] || { homework: {}, flags: {} };
      const flags = day.flags || {};
      const subs = window.Course ? Course.enabledSubjects() : ['chinese', 'math', 'english', 'science'];
      const p = (d === today && Store.plan) ? Store.plan(today) : (s.schoolPlan && s.schoolPlan[d]) || { school: [], extra: [] };
      const sch = Array.isArray(p.school) ? p.school : [];
      const ext = Array.isArray(p.extra) ? p.extra : [];
      const schDone = sch.filter(x => x && x.done).length;
      const extDone = ext.filter(x => x && x.done).length;
      const prevDone = subs.filter(sub => flags.lesson && flags.lesson[sub]).length;
      const syncDone = subs.filter(sub => day.homework && day.homework[sub] && day.homework[sub].submitted).length;
      const rep = s.repeatStats && s.repeatStats[d];
      const repCount = rep ? (rep.count || 0) : 0;
      const oralDone = !!(flags.oralPlayed || flags.oralPts > 0);
      const examDone = !!flags.examPlayed;
      const misCount = d === today ? (Array.isArray(s.mistakes) ? s.mistakes.length : 0) : 0;
      const dow = new Date(d + 'T00:00:00').getDay();
      const isWeekend = (dow === 0 || dow === 6);

      const rawSteps = [
        { id: 'checkin', map: 'dam', num: '①', name: '战前签到', rawDone: s.checkins.includes(d), label: s.checkins.includes(d) ? '① 战前签到 ✅' : '① 战前签到' },
        { id: 'preview', map: 'dam', num: '②', name: '课本预复习', rawDone: subs.length > 0 && prevDone >= subs.length, label: `② 课本预复习 ${prevDone}/${subs.length}`, prevDone, subsLen: subs.length },
        { id: 'school',  map: 'valley', num: '③', name: '学校作业', rawDone: sch.length === 0 || schDone >= sch.length, autoPass: sch.length === 0, label: sch.length ? `③ 学校作业 ${schDone}/${sch.length}` : '③ 学校作业(免填)', schDone, schTotal: sch.length },
        { id: 'extra',   map: 'valley', num: '④', name: '拓展作业', rawDone: ext.length === 0 || extDone >= ext.length, autoPass: ext.length === 0, label: `④ 拓展作业 ${extDone}/${ext.length}`, extDone, extTotal: ext.length },
        { id: 'sync',    map: 'bakkesh', num: '⑤', name: '同步巩固', rawDone: subs.length > 0 && syncDone >= subs.length, label: `⑤ 同步巩固 ${syncDone}/${subs.length}`, syncDone, subsLen: subs.length },
        { id: 'oral',    map: 'bakkesh', num: '⑥', name: '极速口算', rawDone: oralDone, label: oralDone ? '⑥ 极速口算 ✅' : '⑥ 极速口算' },
        { id: 'repeat',  map: 'bakkesh', num: '⑦', name: '英语复读', rawDone: repCount >= 10, label: `⑦ 英语复读 ${Math.min(repCount, 10)}/10`, repCount }
      ];
      if (isWeekend) {
        rawSteps.push({ id: 'exam', map: 'space', num: '⑧', name: '考卷实战', rawDone: examDone, label: examDone ? '⑧ 考卷实战 ✅' : '⑧ 周末考卷实战' });
      }
      rawSteps.push({
        id: 'mistakes', map: 'space', num: isWeekend ? '⑨' : '⑧', name: '错题排雷',
        rawDone: d === today ? (misCount === 0 || !!flags.mistakesCleared) : !!flags.mistakesCleared,
        autoPass: d === today && misCount === 0,
        label: misCount > 0 ? `${isWeekend ? '⑨' : '⑧'} 错题排雷 ${misCount}题` : `${isWeekend ? '⑨' : '⑧'} 错题排雷(0错题)`,
        misCount
      });
      rawSteps.push({
        id: 'extract', map: 'space', num: isWeekend ? '⑩' : '⑨', name: '撤离领赏金',
        rawDone: !!flags.extracted,
        label: flags.extracted ? `${isWeekend ? '⑩' : '⑨'} 已撤离领奖 ✅` : `${isWeekend ? '⑩' : '⑨'} 撤离领赏金`
      });

      let firstUndone = null;
      const steps = rawSteps.map(st => {
        const unlocked = !firstUndone;
        // 自动放行项（如无校内作业或 0 错题）仅在解锁到本步时才自动点亮，避免一早未签到就虚高显示完成率
        const done = st.autoPass ? (unlocked && st.rawDone) : (unlocked && st.rawDone);
        const lockedBy = firstUndone;
        if (!done && !firstUndone) firstUndone = st;
        return Object.assign({}, st, { unlocked, done, lockedBy });
      });

      const doneCount = steps.filter(x => x.done).length;
      const totalCount = steps.length;
      const rate = doneCount <= 0 ? 0 : (doneCount >= totalCount ? 100 : Math.min(99, Math.round(doneCount / totalCount * 100)));
      const mapOrder = ['dam', 'valley', 'bakkesh', 'space'];
      const mapStatus = {};
      mapOrder.forEach(mid => {
        const ms = steps.filter(x => x.map === mid);
        const allDone = ms.length > 0 && ms.every(x => x.done);
        const anyUnlocked = ms.some(x => x.unlocked);
        mapStatus[mid] = {
          done: allDone,
          unlocked: anyUnlocked,
          cleared: ms.filter(x => x.done).length,
          total: ms.length
        };
      });
      const activeStep = steps.find(x => !x.done) || steps[steps.length - 1];
      const activeMapId = activeStep ? activeStep.map : 'space';
      const byId = {};
      steps.forEach(x => { byId[x.id] = x; });
      return { date: d, isWeekend, steps, byId, doneCount, totalCount, rate, mapStatus, activeStep, activeMapId };
    },

    /** 今日作业完成率（百分比 0~100）：完成 4 张地图全部主线任务并撤离才算 100% */
    homeworkPlanRate(date) {
      return Points.campaignProgress(date).rate;
    },

    /** 今日软件同步巩固题完成率（百分比 0~100）：按开启的科目实际已作答题数 / 总应做题数计算 */
    syncQuizRate(date) {
      const subs = Course.enabledSubjects();
      const day = Store.state.daily[date || Store.today()];
      if (!day || !subs.length) return 0;
      const per = Store.state.settings.perSubject || 5;
      let answered = 0, total = subs.length * per;
      subs.forEach(x => {
        const h = day.homework[x];
        if (h && h.submitted) answered += (h.answered != null ? Math.min(h.answered, h.total) : h.total);
      });
      if (answered <= 0) return 0;
      if (answered >= total) return 100;
      return Math.min(99, Math.round(answered / total * 100));
    },

    /** 对外统一「作业完成率」口径：完成 4 张地图全部主线并撤离才算 100% */
    completionRate(date) {
      return Points.homeworkPlanRate(date);
    },

    /** 今日专项作业完成率（高积分选修区：语2+数2+英2+语文拼音跟读+英语深度跟读 = 8 项，科学实验亦可计入） */
    specialProgress(date) {
      const d = date || Store.today();
      const day = Store.state.daily[d] || { flags: {} };
      const f = day.flags || {};
      const spDone = f.specialDone || {};
      const shDone = f.specialShadowDone || {};
      const probCnt = Object.keys(spDone).length;
      let cnShCnt = 0, enShCnt = 0;
      Object.keys(shDone).forEach(k => {
        if (shDone[k] && shDone[k].acc >= 80) {
          if (k.indexOf('sp_en') === 0) enShCnt++;
          else cnShCnt++;
        }
      });
      const total = 8;
      const done = Math.min(total, probCnt + (cnShCnt >= 3 ? 1 : 0) + (enShCnt >= 3 ? 1 : 0));
      const rate = done <= 0 ? 0 : (done >= total ? 100 : Math.min(99, Math.round(done / total * 100)));
      return { done, total, rate };
    },

    /* ---------- 各项学习事件 ---------- */
    checkin() {
      const s = S(), d = Store.today();
      if (s.checkins.includes(d)) return false;
      s.checkins.push(d); Store.save();
      Points.award('checkin', val('checkin'), '每日签到');
      const st = Points.streak();
      let bonus = 0;
      for (const [n, p] of RULES.streak.tiers) if (st === n) bonus = p;
      if (st > 30 && st % 30 === 0) bonus = RULES.streak.tiers[3][1];
      if (bonus) Points.award('streak', bonus, `连续签到 ${st} 天奖励`);
      return true;
    },
    lessonRead(subject) {
      const day = Store.day(); day.flags.lesson = day.flags.lesson || {};
      if (day.flags.lesson[subject]) return 0;
      day.flags.lesson[subject] = true; Store.save();
      return Points.award('lessonRead', val('lessonRead'), '课本预习：' + CURRICULUM.semesters.up.subjects[subject].name);
    },
    homeworkSubmitted(subject, correct, total, answered) {
      const s = S(), day = Store.day();
      const prev = day.homework[subject];
      const firstTime = !prev || !prev.submitted;
      const ansCount = answered != null ? answered : total;
      day.homework[subject] = {
        submitted: true,
        correct: firstTime ? correct : prev.correct,
        total,
        answered: firstTime ? ansCount : Math.max(prev.answered || 0, ansCount),
        time: Date.now()
      };
      if (firstTime) s.stats.correct += correct;
      Store.save();
      return Points.updateCompletion();
    },
    updateCompletion() {
      const day = Store.day(), rate = Points.syncQuizRate();
      let got = 0;
      // 门槛：软件同步巩固题完成率 ≥ 95% 发放同步题达标积分和单科全对奖
      if (rate >= 95) {
        if (!day.flags.hwPassAwarded) {
          day.flags.hwPassAwarded = true;
          S().stats.allDone++;
          Store.save();
          got = round2(got + Points.award('homeworkPass', val('homeworkPass'), `今日同步巩固题完成率 ${rate}%（≥95% 达标）`));
          if (new Date().getHours() < 20) {
            got = round2(got + Points.award('earlyBird', val('earlyBird'), '晚上 8 点前完成全部作业'));
          }
          got = round2(got + Points.checkWeekly());
        }
        // 发放所有全对科目的奖励（仅在完成率 ≥ 95% 后生效）
        day.flags.perfectAwarded = day.flags.perfectAwarded || {};
        Course.enabledSubjects().forEach(sub => {
          const h = day.homework[sub];
          if (h && h.submitted && h.correct === h.total && !day.flags.perfectAwarded[sub]) {
            day.flags.perfectAwarded[sub] = true;
            Store.save();
            const name = CURRICULUM.semesters.up.subjects[sub].name;
            got = round2(got + Points.award('perfectHomework', val('perfectHomework'), `${name}作业全对`));
          }
        });
      }
      return got;
    },
    checkWeekly() {
      const now = new Date(Store.today() + 'T00:00:00');
      const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
      const wk = Store.today(monday);
      let n = 0;
      for (let i = 0; i < 7; i++) {
        const d = new Date(monday); d.setDate(monday.getDate() + i);
        const x = Store.state.daily[Store.today(d)];
        if (x && x.flags && x.flags.hwPassAwarded) n++;
      }
      Store.state.weeklyAwarded = Store.state.weeklyAwarded || {};
      if (n >= 5 && !Store.state.weeklyAwarded[wk]) {
        Store.state.weeklyAwarded[wk] = true; Store.save();
        return Points.award('weeklyFull', val('weeklyFull'), '全勤周奖励（5 天作业达标）');
      }
      return 0;
    },
    examSubmitted(paperId, subject, score, title) {
      const s = S(); const rec = s.exams[paperId];
      Store.day().flags.examPlayed = true;
      let got = 0;
      if (!rec) {
        s.exams[paperId] = { first: score, best: score, attempts: 1, date: Store.today(), subject, title };
        const calc = Points.calcExamPoints(score);
        if (calc.base > 0) {
          got = round2(got + Points.award('examStep', calc.base, `考卷一次得分 ${score} 分：${title}`));
        } else if (score >= 80 && score <= 90) {
          got = round2(got + Points.award('examEffort', val('examEffort'), `考卷认真作答努力奖（${score} 分）：${title}`));
        }
        if (calc.bonus > 0) {
          s.stats.perfectExams++;
          got = round2(got + Points.award('examPerfect', calc.bonus, `🏆 ACE 满分额外奖励：${title}`));
        }
        const last = s.lastExamBySubject[subject];
        if (score > 90 && last !== undefined && score - last >= 10) {
          got = round2(got + Points.award('examImprove', val('examImprove'), `考卷进步 ${score - last} 分`));
        }
        s.lastExamBySubject[subject] = score;
      } else {
        rec.attempts++;
        if (score >= 95 && rec.best < 95 && !rec.retryAwarded) {
          rec.retryAwarded = true;
          got = round2(got + Points.award('examRetryPass', val('examRetryPass'), '订正重考达到 95 分以上'));
        }
        rec.best = Math.max(rec.best, score);
      }
      Store.save(); Points.checkBadges();
      return got;
    },
    repeatScored(sentence, acc) {
      const s = S(), d = Store.today();
      s.repeatStats[d] = s.repeatStats[d] || { count: 0, sumAcc: 0, done: {} };
      const r = s.repeatStats[d];
      r.count++; r.sumAcc += acc; s.stats.repeatCount++;
      let pts = tier('repeat', acc);
      const prevForSentence = r.done[sentence] || 0;
      pts = round2(Math.max(0, pts - prevForSentence));
      const left = round2(val('repeatCap') - Points.todayPoints('repeat'));
      pts = round2(Math.min(pts, Math.max(0, left)));
      if (pts > 0) r.done[sentence] = round2(prevForSentence + pts);
      Store.save();
      return pts ? Points.award('repeat', pts, `英语跟读准确率 ${acc}%`) : 0;
    },
    mistakeFixed() {
      const s = S(); s.stats.fixed++; Store.save();
      const cap = val('mistakeFixCap');
      if (cap < 50) {
        const left = round2(cap - Points.todayPoints('mistakeFix'));
        if (left <= 0) { Points.checkBadges(); return 0; }
        return Points.award('mistakeFix', Math.min(val('mistakeFix'), left), '错题订正成功');
      }
      return Points.award('mistakeFix', val('mistakeFix'), '错题订正成功');
    },
    checkMistakesCleared() {
      const day = Store.day();
      if (day.flags.mistakeClearAwarded) return 0;
      if (Array.isArray(S().mistakes) && S().mistakes.length === 0) {
        day.flags.mistakeClearAwarded = true;
        day.flags.mistakesCleared = true;
        Store.save();
        return Points.award('mistakeClear', val('mistakeClear'), '💣 错题排雷本全部清零奖励');
      }
      return 0;
    },
    oralDone(count) {
      const s = S(), day = Store.day(); let got = 0;
      const should = tier('oral', count), had = day.flags.oralPts || 0;
      if (should > had) {
        day.flags.oralPts = should;
        got = round2(got + Points.award('oral', round2(should - had), `口算挑战答对 ${count} 题`));
      }
      if (count > (s.oral.best || 0)) {
        const old = s.oral.best || 0; s.oral.best = count;
        if (old > 0) got = round2(got + Points.award('oralRecord', val('oralRecord'), `打破口算纪录：${count} 题`));
      }
      Store.save(); Points.checkBadges();
      return got;
    },
    checkSchoolPlan(date) {
      const p = Store.plan(date);
      if (!p.school.length) return 0;
      p.schoolItemAwarded = p.schoolItemAwarded || {};
      let got = 0;
      const itemPts = val('schoolHwItem');
      p.school.forEach(x => {
        if (x && x.done && !p.schoolItemAwarded[x.id]) {
          p.schoolItemAwarded[x.id] = true;
          got = round2(got + Points.award('schoolHwItem', itemPts, '🏫 完成学校作业：' + String(x.text || '').slice(0, 16)));
        }
      });
      const allDone = p.school.every(x => x.done);
      if (allDone && !p.schoolAwarded) {
        p.schoolAwarded = true;
        Store.save();
        got = round2(got + Points.award('schoolHwAll', val('schoolHwAll'), '🏫 今日学校作业全部清零奖，解锁课外拓展'));
      } else if (got > 0) {
        Store.save();
      }
      return got;
    },
    extraTaskDone(date, itemId, label) {
      const p = Store.plan(date);
      if (p.school.length && !p.school.every(x => x.done)) return 0; // 必须先完成学校作业
      p.extraAwarded = p.extraAwarded || {};
      if (p.extraAwarded[itemId]) return 0;
      const cap = val('extraHwCap');
      let pts = val('extraHwItem');
      if (cap < 50) {
        const left = round2(cap - Points.todayPoints('extraHwItem'));
        if (left <= 0) return 0;
        pts = round2(Math.min(pts, left));
      }
      p.extraAwarded[itemId] = true;
      Store.save();
      return Points.award('extraHwItem', pts, '🚀 课外拓展完成：' + (label || '').slice(0, 18));
    },
    extractDone() {
      const day = Store.day();
      if (day.flags.extractAwarded) return 0;
      day.flags.extractAwarded = true;
      Store.save();
      return Points.award('extractWin', val('extractWin'), '🚁 全战区 4 大地图主线通关撤离终极大奖');
    },
    maicLessonDone(lessonKey, title) {
      const day = Store.day();
      day.flags.maicLessons = day.flags.maicLessons || {};
      const k = String(lessonKey || 'lesson').slice(0, 48);
      if (day.flags.maicLessons[k]) return 0;
      day.flags.maicLessons[k] = true;
      Store.save();
      return Points.award('maicLesson', val('maicLesson'), '🎬 完整听完互动白板微课：' + String(title || '').slice(0, 18));
    },
    maicAsked(qTxt) {
      const day = Store.day();
      const cnt = day.flags.maicAskCount || 0;
      if (cnt >= 3) return 0;
      day.flags.maicAskCount = cnt + 1;
      Store.save();
      return Points.award('maicAsk', val('maicAsk'), '🙋 互动微课主动举手追问（' + (cnt + 1) + '/3）');
    },
    focusDone(mins) {
      const day = Store.day();
      const cnt = day.flags.focusCount || 0;
      if (cnt >= 3) return 0;
      day.flags.focusCount = cnt + 1;
      Store.save();
      const rule = mins >= 25 ? 'focus25' : 'focus15';
      return Points.award(rule, val(rule), '🍅 完成 ' + mins + ' 分钟专注伴读（' + (cnt + 1) + '/3）');
    },
    mapMissionDone(missionKey, title, reward, passed) {
      const day = Store.day();
      day.flags.mapOps = day.flags.mapOps || {};
      if (!passed) return 0;
      if (day.flags.mapOps[missionKey]) return 0;
      day.flags.mapOps[missionKey] = true;
      Store.save();
      return Points.award('mapOp', round2(reward || 0.08), '🗺️ 战区行动通关：' + title);
    },
    redeem(reward) {
      const s = S();
      const cost = round2(reward && reward.cost);
      if (!cost || cost <= 0 || s.points.balance < cost) return false;
      s.redeemed.unshift({ t: Date.now(), date: Store.today(), name: reward.name, cost: cost });
      Points.award('redeem', -cost, '兑换：' + reward.name);
      return true;
    }
  };
  window.Points = Points;
})();

;
/* === js\speech.js === */
/* 语音：标准真人英语发音（有道标准美音/英音，零中式口音）+ 中文朗读 + 本地录音回放 */
(function () {
  const synth = window.speechSynthesis;
  let voices = [];
  function loadVoices() { voices = synth ? synth.getVoices() : []; }
  if (synth) { loadVoices(); synth.onvoiceschanged = loadVoices; }

  function voiceFor(lang) {
    if (lang.startsWith('en')) {
      for (const p of ['en-US', 'en-GB', 'en']) {
        const v = voices.find(v => v.lang && v.lang.replace('_', '-').startsWith(p));
        if (v) return v;
      }
      return null;
    }
    // 中文优先选择柔和自然的女声（如晓晓/晓伊/瑶瑶/婷婷）
    const zhVoices = voices.filter(v => v.lang && v.lang.replace('_', '-').startsWith('zh'));
    const softFemale = zhVoices.find(v => /Xiaoxiao|Xiaoyi|Yaoyao|Yunxi|Ting-Ting|Meijia|Sin-ji|Female|女/i.test(v.name));
    return softFemale || zhVoices[0] || null;
  }

  let activeRec = null;
  let activeAudio = null;
  let activeWatchdog = null;
  let playToken = 0;
  let mediaRecorder = null;
  let mediaStream = null;
  let audioChunks = [];
  let lastAudioUrl = null;
  let accent = localStorage.getItem('tbxx_en_accent') || 'us'; // 'us' (type=2) | 'uk' (type=1)
  let ttsCtx = null;
  let activeSource = null;
  let activeXhr = null;
  const ttsBufferCache = new Map();

  function unlockAudioCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ttsCtx) {
      try { ttsCtx = new AC(); } catch (e) { return null; }
    }
    try {
      if (ttsCtx.state === 'suspended' && ttsCtx.resume) ttsCtx.resume();
      const silent = ttsCtx.createBuffer(1, 1, 22050);
      const src = ttsCtx.createBufferSource();
      src.buffer = silent;
      src.connect(ttsCtx.destination);
      src.start(0);
    } catch (e) {}
    return ttsCtx;
  }

  function setEngineBadge(engine) {
    Speech.lastEngine = engine;
    if (typeof window.onSpeechEngineChange === 'function') {
      try { window.onSpeechEngineChange(engine); } catch (e) {}
    }
  }

  const sfxBufCache = new Map();
  /** 播放真实录制的 GTI 对讲机接通/挂断音效（WebAudio 解码缓存，强制走同源防 CDN 无 CORS 拦截，100% 兼容 iPad 4） */
  function playRealSfx(ctx, url, onReadyStart) {
    if (!ctx) { if (onReadyStart) onReadyStart(0); return; }
    let resolvedUrl = url;
    if ((location.protocol === 'http:' || location.protocol === 'https:') && !/^https?:\/\//i.test(url)) {
      resolvedUrl = location.origin + location.pathname.replace(/[^/]*$/, '') + url.replace(/^\.?\//, '');
    }
    const trigger = (buf) => {
      try {
        if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
        const s = ctx.createBufferSource();
        s.buffer = buf;
        const g = ctx.createGain();
        g.gain.value = 1.1;
        s.connect(g);
        g.connect(ctx.destination);
        s.start(0);
        if (onReadyStart) onReadyStart(Math.min(0.45, buf.duration || 0.34));
      } catch (e) {
        if (onReadyStart) onReadyStart(0);
      }
    };
    if (sfxBufCache.has(resolvedUrl)) return trigger(sfxBufCache.get(resolvedUrl));
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', resolvedUrl, true);
      xhr.responseType = 'arraybuffer';
      xhr.timeout = 4000;
      xhr.onload = () => {
        if (xhr.status === 200 && xhr.response && xhr.response.byteLength > 200) {
          try {
            ctx.decodeAudioData(xhr.response.slice(0), (ab) => {
              sfxBufCache.set(resolvedUrl, ab);
              trigger(ab);
            }, () => { if (onReadyStart) onReadyStart(0); });
          } catch (e) { if (onReadyStart) onReadyStart(0); }
        } else {
          if (onReadyStart) onReadyStart(0);
        }
      };
      xhr.onerror = xhr.ontimeout = () => { if (onReadyStart) onReadyStart(0); };
      xhr.send();
    } catch (e) {
      if (onReadyStart) onReadyStart(0);
    }
  }

  /** 用 XHR(arraybuffer) + WebAudio(decodeAudioData 回调版) 播放腾讯云微软/GTI原声语音：
   *  100% 兼容老款 iPad 4 (iOS 10.3.4)，支持 radioOpts = { enabled, first, last } 播放真实 GTI 开麦/挂断音效！ */
  function playCloudTtsWebAudio(url, rate, token, onStart, onDone, onFail, radioOpts) {
    const ctx = ttsCtx || unlockAudioCtx();
    if (!ctx) return onFail('no_ctx');

    const startBuf = (audioBuf) => {
      if (token !== playToken) return;
      try {
        if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
        const isRadio = !!(radioOpts && radioOpts.enabled);
        const launchVoice = (delaySec) => {
          if (token !== playToken) return;
          const src = ctx.createBufferSource();
          src.buffer = audioBuf;
          if (rate && rate < 0.95) {
            try { src.playbackRate.value = rate; } catch (e) {}
          }
          src.connect(ctx.destination);
          activeSource = src;
          src.onended = () => {
            if (activeSource === src) activeSource = null;
            if (isRadio && radioOpts.last && token === playToken) {
              playRealSfx(ctx, 'assets/sfx/gti_close.m4a');
            }
            if (token === playToken && onDone) onDone();
          };
          setEngineBadge('ms');
          if (onStart) onStart();
          src.start(delaySec > 0 ? ctx.currentTime + delaySec : 0);
        };
        if (isRadio && radioOpts.first) {
          playRealSfx(ctx, 'assets/sfx/gti_open.m4a', (dur) => launchVoice(dur > 0 ? Math.max(0.05, dur - 0.04) : 0));
        } else {
          launchVoice(0);
        }
      } catch (e) {
        onFail('start');
      }
    };

    if (ttsBufferCache.has(url)) {
      return startBuf(ttsBufferCache.get(url));
    }

    const attemptLoad = (retryLeft) => {
      if (token !== playToken) return;
      try {
        const xhr = new XMLHttpRequest();
        activeXhr = xhr;
        xhr.open('GET', url, true);
        xhr.responseType = 'arraybuffer';
        xhr.timeout = 10000;
        const handleErr = (code) => {
          if (activeXhr === xhr) activeXhr = null;
          if (token !== playToken) return;
          if (retryLeft > 0) {
            setTimeout(() => attemptLoad(retryLeft - 1), 350);
          } else {
            onFail(code);
          }
        };
        xhr.onload = () => {
          if (activeXhr === xhr) activeXhr = null;
          if (token !== playToken) return;
          if (xhr.status !== 200 || !xhr.response || xhr.response.byteLength < 300) {
            return handleErr('http_' + xhr.status);
          }
          try {
            ctx.decodeAudioData(
              xhr.response.slice(0),
              (audioBuf) => {
                if (token !== playToken) return;
                if (ttsBufferCache.size >= 60) ttsBufferCache.delete(ttsBufferCache.keys().next().value);
                ttsBufferCache.set(url, audioBuf);
                startBuf(audioBuf);
              },
              () => handleErr('decode')
            );
          } catch (e) {
            handleErr('decode_ex');
          }
        };
        xhr.onerror = () => handleErr('xhr_err');
        xhr.ontimeout = () => handleErr('timeout');
        xhr.send();
      } catch (e) {
        onFail('send_ex');
      }
    };
    attemptLoad(1);
  }

  function stripEmojiSafe(str) {
    return String(str || '')
      .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '')
      .replace(/[\uD800-\uDFFF\u2600-\u27BF\uFE0F]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function clearWatchdog() {
    if (activeWatchdog) { clearTimeout(activeWatchdog); activeWatchdog = null; }
  }
  function playChunksOnAudio(audio, urlsList, rate, token, onAllFail, onComplete, isRadio) {
    let idx = 0;
    const playStep = (altIdx) => {
      if (token !== playToken || idx >= urlsList.length) return;
      clearWatchdog();
      const candidates = urlsList[idx];
      const url = candidates[altIdx];
      if (!url) {
        if (onAllFail) onAllFail(idx);
        return;
      }
      let settled = false;
      const markAlive = () => {
        if (token !== playToken) return;
        settled = true;
        clearWatchdog();
        if (rate && rate < 0.95) { try { audio.playbackRate = rate; } catch (e) {} }
      };
      const failNext = () => {
        if (settled || token !== playToken) return;
        settled = true;
        clearWatchdog();
        if (altIdx + 1 < candidates.length) {
          playStep(altIdx + 1);
        } else if (onAllFail) {
          onAllFail(idx);
        }
      };
      audio.onplaying = markAlive;
      audio.ontimeupdate = () => { if (!settled && audio.currentTime > 0) markAlive(); };
      audio.onloadedmetadata = () => { if (rate && rate < 0.95) { try { audio.playbackRate = rate; } catch (e) {} } };
      audio.onended = () => {
        clearWatchdog();
        if (token !== playToken) return;
        idx++;
        if (idx < urlsList.length) playStep(0);
        else if (typeof onComplete === 'function') onComplete();
      };
      audio.onerror = failNext;
      // 云端微软神经语音（cf-sync?action=tts）走 XHR(arraybuffer) + WebAudio(decodeAudioData 回调版)，
      // 100% 兼容 iOS 10.3.4 Safari，彻底绕过腾讯云 Content-Disposition: attachment 与 AVPlayer Range 拦截！
      if (url.indexOf('action=tts') !== -1) {
        activeWatchdog = setTimeout(() => failNext(), 16000);
        playCloudTtsWebAudio(
          url,
          rate,
          token,
          () => {
            // 关键：微软真人语音一开播立刻取消看门狗并标记 settled，杜绝长句子播到 9.5 秒时兜底声音插嘴重叠！
            markAlive();
          },
          () => {
            clearWatchdog();
            if (token !== playToken) return;
            idx++;
            if (idx < urlsList.length) playStep(0);
            else if (typeof onComplete === 'function') onComplete();
          },
          (reason) => {
            setEngineBadge('fallback:' + reason);
            failNext();
          },
          isRadio ? { enabled: true, first: idx === 0, last: idx === urlsList.length - 1 } : null
        );
        return;
      }
      setEngineBadge('fallback');
      // 5.5 秒防卡死看门狗（兼顾老 iPad TLS 建连），超时自动切换备用源
      activeWatchdog = setTimeout(failNext, 5500);
      try {
        audio.src = url;
        const p = audio.play();
        if (p && p.catch) p.catch(failNext);
      } catch (e) {
        failNext();
      }
    };
    playStep(0);
  }

  function speakSystem(text, lang, rate) {
    if (window.AndroidBridge && window.AndroidBridge.speak) {
      try { if (window.AndroidBridge.speak(String(text), lang, Number(rate))) return; } catch (e) {}
    }
    if (synth) {
      const doSpeak = () => {
        try {
          const u = new SpeechSynthesisUtterance(String(text));
          u.lang = lang;
          u.rate = lang.startsWith('zh') ? Math.min(rate || 1.0, 0.92) : rate;
          if (lang.startsWith('zh')) u.pitch = 1.05;
          const v = voiceFor(lang); if (v) u.voice = v;
          synth.speak(u);
        } catch (e) {}
      };
      // iOS 10 Safari 著名 Bug：未在朗读时调用 cancel() 再立刻 speak() 会静默吞掉语音
      if (synth.speaking || synth.pending) {
        try { synth.cancel(); } catch (e) {}
        setTimeout(doSpeak, 80);
      } else {
        doSpeak();
      }
    }
  }

  const Speech = {
    canSpeak: true,
    canListen: !!(window.SpeechRecognition || window.webkitSpeechRecognition),
    canRecord: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder),
    getAccent() { return accent; },
    setAccent(a) { accent = (a === 'uk' ? 'uk' : 'us'); localStorage.setItem('tbxx_en_accent', accent); },

    /** 后台静默预加载并解码下一轮微软真人语音，确保多角色接力对话 0 延迟不落兜底 */
    prefetch(text, role) {
      const clean = stripEmojiSafe(text);
      if (!clean || !ttsCtx) return;
      const zhRole = (role === 'weilong' || role === 'wolf' || role === 'stinger') ? role : 'stinger';
      const zhRate = zhRole === 'wolf' ? 4 : -4;
      const CB_TTS = 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/cf-sync?action=tts';
      const chunk = clean.length > 75 ? clean.slice(0, 75) : clean;
      const url = CB_TTS + '&role=' + zhRole + '&rate=' + zhRate + '&text=' + encodeURIComponent(chunk);
      if (ttsBufferCache.has(url)) return;
      try {
        const xhr = new XMLHttpRequest();
        xhr.open('GET', url, true);
        xhr.responseType = 'arraybuffer';
        xhr.timeout = 9000;
        xhr.onload = () => {
          if (xhr.status !== 200 || !xhr.response || xhr.response.byteLength < 300 || !ttsCtx) return;
          try {
            ttsCtx.decodeAudioData(xhr.response.slice(0), (audioBuf) => {
              if (ttsBufferCache.size >= 60) ttsBufferCache.delete(ttsBufferCache.keys().next().value);
              ttsBufferCache.set(url, audioBuf);
            }, () => {});
          } catch (e) {}
        };
        xhr.send();
      } catch (e) {}
    },

    /** 英语优先微软真人美/英音（有道/百度自动兜底）；中文优先微软真人多角色音色（weilong云希男师 / wolf云夏少年 / stinger晓晓温柔女师），断网自动回退本地语音 */
    speak(text, lang, rate, role, onComplete) {
      if (!text) return;
      Speech.stopAudio();
      const token = ++playToken;
      lang = lang || (/[\u4e00-\u9fa5]/.test(text) ? 'zh-CN' : 'en-US');
      rate = rate || 1.0;
      const CB_TTS = 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/cf-sync?action=tts';

      // 点击瞬间同步解锁 WebAudio Context（iOS 6~18 Safari 黄金解锁法），
      // 保证异步 XHR 下载完微软真人神经语音 MP3 后可直接硬件解码发声！
      unlockAudioCtx();
      const audio = new Audio();
      activeAudio = audio;

      if (lang.startsWith('en')) {
        const cleanEn = stripEmojiSafe(text).replace(/[’‘]/g, "'");
        if (!cleanEn) return;
        const type = accent === 'uk' ? 1 : 2;
        const spdEn = rate < 0.75 ? 2 : 3;
        const enRole = accent === 'uk' ? 'en_gb' : 'en_us';
        const enRate = rate < 0.75 ? -28 : -5;
        const cbEn = CB_TTS + '&role=' + enRole + '&rate=' + enRate + '&text=' + encodeURIComponent(cleanEn);
        const expanded = cleanEn
          .replace(/\bIt's\b/gi, 'It is').replace(/\bI'm\b/gi, 'I am')
          .replace(/\bWhat's\b/gi, 'What is').replace(/\bWho's\b/gi, 'Who is')
          .replace(/\bLet's\b/gi, 'Let us').replace(/\bThat's\b/gi, 'That is')
          .replace(/\bHe's\b/gi, 'He is').replace(/\bShe's\b/gi, 'She is')
          .replace(/\bDon't\b/gi, 'Do not').replace(/\bCan't\b/gi, 'Can not')
          .replace(/[^A-Za-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
        const plus = encodeURIComponent(expanded || cleanEn).replace(/%20/g, '+');
        const ydType = 'https://dict.youdao.com/dictvoice?audio=' + plus + '&type=' + type;
        const ydEng = 'https://dict.youdao.com/dictvoice?audio=' + plus + '&le=eng';
        const bdEn = 'https://fanyi.baidu.com/gettts?lan=en&text=' + encodeURIComponent(cleanEn) + '&spd=' + spdEn + '&source=web';
        // 1. 微软真人神经英语 → 2. 有道美/英音 → 3. 有道句子引擎 → 4. 百度英语 → 5. 系统语音
        try {
          playChunksOnAudio(audio, [[cbEn, ydType, ydEng, bdEn]], rate < 0.75 ? 0.88 : 1.0, token, () => {
            speakSystem(cleanEn, lang, rate < 0.75 ? 0.65 : 0.88);
            if (typeof onComplete === 'function') onComplete();
          }, onComplete);
          return;
        } catch (e) {
          speakSystem(cleanEn, lang, rate < 0.75 ? 0.65 : 0.88);
          return;
        }
      }

      // 中文：首选腾讯云微软真人/GTI原声克隆语音（支持 weilong/wolf/stinger/gti_radio），次选百度柔和女声、有道中文，断网兜底本地语音
      const clean = stripEmojiSafe(text);
      const isRadio = (role === 'gti_radio');
      const zhRole = isRadio ? 'gti_radio' : ((role === 'weilong' || role === 'wolf' || role === 'stinger') ? role : 'stinger');
      const zhRate = rate < 0.8 ? -18 : (isRadio ? 0 : (zhRole === 'wolf' ? 4 : -4));
      const rawParts = (clean.match(/[^。！？；\n]+[。！？；\n]?/g) || []).map(s => s.trim()).filter(Boolean);
      const chunks = [];
      let buf = '';
      rawParts.forEach(part => {
        if (part.length > 75) {
          if (buf) { chunks.push(buf); buf = ''; }
          for (let i = 0; i < part.length; i += 75) chunks.push(part.slice(i, i + 75));
        } else if ((buf + part).length <= 75) {
          buf += part;
        } else {
          if (buf) chunks.push(buf);
          buf = part;
        }
      });
      if (buf) chunks.push(buf);
      if (!chunks.length) return;
      const spd = rate < 0.8 ? 3 : 4;
      const urlsList = chunks.map((ch, ci) => {
        const enc = encodeURIComponent(ch);
        const plainZh = ch.replace(/[，。！？、：；《》“”‘’·.,!?;:'"()（）\s]+/g, '');
        const cbZh = CB_TTS + '&role=' + zhRole + '&rate=' + zhRate + '&text=' + enc;
        return [
          cbZh,
          'https://fanyi.baidu.com/gettts?lan=zh&text=' + enc + '&spd=' + spd + '&source=web',
          'https://fanyi.baidu.com/gettts?lan=zh&text=' + enc + '&spd=' + spd + '&source=wise&r=' + ci,
          'https://dict.youdao.com/dictvoice?audio=' + encodeURIComponent(plainZh || ch) + '&le=zh'
        ];
      });
      playChunksOnAudio(audio, urlsList, 1.0, token, fromIdx => {
        speakSystem(chunks.slice(fromIdx).join(''), lang, rate);
        if (typeof onComplete === 'function') onComplete();
      }, onComplete, isRadio);
    },

    stopAudio() {
      playToken++;
      clearWatchdog();
      if (activeXhr) {
        try { activeXhr.abort(); } catch (e) {}
        activeXhr = null;
      }
      if (activeSource) {
        try { activeSource.onended = null; activeSource.stop(0); activeSource.disconnect(); } catch (e) {}
        activeSource = null;
      }
      if (activeAudio) {
        try {
          activeAudio.onplaying = activeAudio.ontimeupdate = activeAudio.onloadedmetadata = activeAudio.onended = activeAudio.onerror = null;
          activeAudio.pause();
        } catch (e) {}
        activeAudio = null;
      }
      if (synth && (synth.speaking || synth.pending)) { try { synth.cancel(); } catch (e) {} }
    },

    stop() {
      Speech.stopAudio();
      if (activeRec) { try { activeRec.abort(); } catch (e) {} activeRec = null; }
      Speech.stopRecord();
    },

    /** 本地录音（离线可用），供孩子录下自己的发音并回放对比原音 */
    async startRecord(onStop, onError) {
      if (!Speech.canRecord) { onError && onError('当前浏览器不支持本地录音'); return false; }
      Speech.stopRecord();
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunks = [];
        mediaRecorder = new MediaRecorder(mediaStream);
        mediaRecorder.ondataavailable = e => { if (e.data && e.data.size > 0) audioChunks.push(e.data); };
        mediaRecorder.onstop = () => {
          if (mediaStream) { mediaStream.getTracks().forEach(t => t.stop()); mediaStream = null; }
          if (audioChunks.length) {
            if (lastAudioUrl) URL.revokeObjectURL(lastAudioUrl);
            const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
            lastAudioUrl = URL.createObjectURL(blob);
            onStop && onStop(lastAudioUrl);
          } else {
            onStop && onStop(null);
          }
          mediaRecorder = null;
        };
        mediaRecorder.start();
        return true;
      } catch (err) {
        onError && onError('无法访问麦克风，请检查设备权限。');
        return false;
      }
    },
    stopRecord() {
      if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        try { mediaRecorder.stop(); } catch (e) {}
      } else if (mediaStream) {
        mediaStream.getTracks().forEach(t => t.stop());
        mediaStream = null;
      }
    },
    isRecording() { return !!(mediaRecorder && mediaRecorder.state === 'recording'); },

    listen(onResult, onError, onEnd, lang) {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { onError && onError('当前浏览器不支持在线语音识别，请使用“录音对比”和下方评分。'); return null; }
      if (activeRec) { try { activeRec.abort(); } catch (e) {} activeRec = null; }
      const rec = new SR();
      activeRec = rec;
      rec.lang = lang || 'en-US'; rec.interimResults = false; rec.maxAlternatives = 3;
      let got = false;
      rec.onresult = e => {
        got = true;
        const alts = Array.from(e.results[0]).map(a => a.transcript);
        onResult && onResult(alts);
      };
      rec.onerror = e => {
        const map = {
          'not-allowed': '没有麦克风权限，请在浏览器/系统设置中允许使用麦克风。',
          'no-speech': '没有听到声音，请靠近麦克风大声读。',
          'network': '在线识别服务连不上，请直接使用【本地录音对比】+ 评分。',
          'aborted': '浏览器在线语音识别被中断，请直接使用【本地录音对比】+ 评分！',
          'audio-capture': '没有检测到麦克风设备。'
        };
        onError && onError(map[e.error] || ('识别出错：' + e.error));
      };
      rec.onend = () => { if (activeRec === rec) activeRec = null; onEnd && onEnd(got); };
      try { rec.start(); } catch (err) { onError && onError(String(err)); }
      return rec;
    },

    score(target, spoken) {
      const homophones = {
        read: 'red', blew: 'blue', to: 'two', too: 'two', '2': 'two',
        '1': 'one', won: 'one', '3': 'three', '4': 'four', 'for': 'four',
        '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', ate: 'eight',
        '9': 'nine', '10': 'ten', sea: 'see', c: 'see', u: 'you', r: 'are',
        i: 'eye', know: 'no', bye: 'by', buy: 'by', son: 'sun', hear: 'here',
        write: 'right', knew: 'new', wear: 'where', their: 'there', meet: 'meat',
        week: 'weak', our: 'hour', flour: 'flower', bear: 'bare', pear: 'pair',
        hi: 'high', tail: 'tale', dear: 'deer', wait: 'weight', mail: 'male'
      };
      const canon = w => homophones[w] || w;
      const norm = s => s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]/g, ' ')
        .replace(/\bi'm\b/g, 'i am').replace(/\bit's\b/g, 'it is').replace(/\bwhat's\b/g, 'what is').replace(/\bwho's\b/g, 'who is')
        .replace(/\blet's\b/g, 'let us').replace(/\bshe's\b/g, 'she is').replace(/\bhe's\b/g, 'he is').replace(/\bi'd\b/g, 'i would')
        .replace(/\bdon't\b/g, 'do not').replace(/\bcolor\b/g, 'colour')
        .split(/\s+/).filter(Boolean);
      const t = norm(target), s = norm(spoken);
      const tc = t.map(canon), sc = s.map(canon);
      const dp = Array.from({ length: t.length + 1 }, () => new Array(s.length + 1).fill(0));
      for (let i = 1; i <= t.length; i++) for (let j = 1; j <= s.length; j++)
        dp[i][j] = tc[i - 1] === sc[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
      const okSet = new Set(); let i = t.length, j = s.length;
      while (i > 0 && j > 0) { if (tc[i - 1] === sc[j - 1]) { okSet.add(i - 1); i--; j--; } else if (dp[i - 1][j] >= dp[i][j - 1]) i--; else j--; }
      const lcs = dp[t.length][s.length];
      const extra = Math.max(0, s.length - lcs);
      const acc = t.length ? Math.max(0, Math.round((lcs - extra * 0.25) / t.length * 100)) : 0;
      return { acc: Math.min(100, acc), marks: t.map((w, k) => ({ w, ok: okSet.has(k) })) };
    },

    scoreZh(target, spoken) {
      const clean = function (s) {
        return String(s || '').replace(/[\s，。！？、；：“”‘’（）()《》【】,.!?;:'"\-—…·]/g, '');
      };
      const t = clean(target).split('');
      const s = clean(spoken).split('');
      if (!t.length) return { acc: 0, marks: [] };
      const dp = Array.from({ length: t.length + 1 }, function () { return new Array(s.length + 1).fill(0); });
      for (let i = 1; i <= t.length; i++) {
        for (let j = 1; j <= s.length; j++) {
          dp[i][j] = t[i - 1] === s[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
        }
      }
      const okSet = new Set();
      let i = t.length, j = s.length;
      while (i > 0 && j > 0) {
        if (t[i - 1] === s[j - 1]) { okSet.add(i - 1); i--; j--; }
        else if (dp[i - 1][j] >= dp[i][j - 1]) i--;
        else j--;
      }
      const lcs = dp[t.length][s.length];
      const extra = Math.max(0, s.length - lcs);
      const acc = Math.max(0, Math.round((lcs - extra * 0.2) / t.length * 100));
      return { acc: Math.min(100, acc), marks: t.map(function (w, k) { return { w: w, ok: okSet.has(k) }; }) };
    }
  };
  window.Speech = Speech;

  /* ================= 三角洲真实游戏音效引擎（本地真实游戏 MP3 + Web Audio 兜底，支持 iOS 10+ / 安卓 / 电脑） ================= */
  let audioCtx = null;
  function getCtx() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      try { audioCtx.resume(); } catch (e) {}
    }
    return audioCtx;
  }
  if (typeof document !== 'undefined') {
    const unlock = () => { getCtx(); };
    document.addEventListener('touchstart', unlock, { passive: true, once: true });
    document.addEventListener('click', unlock, { passive: true, once: true });
  }
  function tone(ctx, freq, startOffset, dur, type, vol) {
    const t = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol || 0.16, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
  function playMp3(src, vol, fallbackFn) {
    try {
      const a = new Audio(src);
      a.volume = vol != null ? vol : 0.9;
      a.onerror = () => { if (fallbackFn) fallbackFn(); };
      const p = a.play();
      if (p && p.catch) p.catch(() => { if (fallbackFn) fallbackFn(); });
    } catch (e) {
      if (fallbackFn) fallbackFn();
    }
  }
  function fallbackSuccess() {
    try {
      const ctx = getCtx();
      if (!ctx) return;
      tone(ctx, 1046.50, 0.00, 0.12, 'triangle', 0.16);
      tone(ctx, 1567.98, 0.09, 0.18, 'triangle', 0.18);
      tone(ctx, 2093.00, 0.18, 0.28, 'sine', 0.20);
    } catch (e) {}
  }
  function fallbackFanfare() {
    try {
      const ctx = getCtx();
      if (!ctx) return;
      tone(ctx, 523.25, 0.00, 0.18, 'triangle', 0.18);
      tone(ctx, 659.25, 0.12, 0.18, 'triangle', 0.18);
      tone(ctx, 783.99, 0.24, 0.20, 'triangle', 0.20);
      tone(ctx, 1046.50, 0.36, 0.45, 'triangle', 0.24);
    } catch (e) {}
  }
  window.SoundFX = {
    success() {
      playMp3('assets/sfx/hit_confirm.mp3', 0.85, fallbackSuccess);
    },
    rankUp() {
      playMp3('assets/sfx/rank_up.mp3', 0.95, fallbackFanfare);
    },
    gunUnlock() {
      // 真实步枪上膛机械音 + 史诗军械库掉宝解锁音效
      playMp3('assets/sfx/gun_cock.mp3', 0.95, fallbackSuccess);
      setTimeout(() => playMp3('assets/sfx/gun_loot.mp3', 0.95, fallbackFanfare), 320);
    },
    extractWin() {
      playMp3('assets/sfx/extract_win.mp3', 0.95, fallbackFanfare);
    },
    fanfare() {
      playMp3('assets/sfx/rank_up.mp3', 0.95, fallbackFanfare);
    }
  };
})();

;
/* === js\ai.js === */
/*
 * AI 视觉与文字引擎（支持多张照片同时识别！）：
 * 1. 识别多张钉钉作业截图 / 家校本照片（或文字）-> 自动生成【学校当天作业清单】+【课外拓展作业清单】
 * 2. 孩子拍 1~多张纸质作业照片 -> AI 自动检查对错，并用适合三年级孩子的语气逐步指导错题
 * 注意：浏览器/iPhone 直接调用需要服务商支持 CORS 跨域，推荐【阿里通义千问】或【硅基流动】！
 */
(function () {
  const PRESETS = {
    modelscope:  { name: '🏆 魔搭社区 ModelScope（每天2000次长期免费 · 自动优选视觉模型）', baseUrl: 'https://api-inference.modelscope.cn/v1', model: 'Qwen/Qwen4-35B-A3B' },
    siliconflow: { name: '硅基流动（GLM-4.1V-9B · 永久免费视觉模型）', baseUrl: 'https://api.siliconflow.cn/v1', model: 'THUDM/GLM-4.1V-9B-Thinking' },
    qwen:        { name: '阿里百炼通义千问（Qwen-VL-Plus）', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-vl-plus' },
    custom:      { name: '自定义 OpenAI 兼容接口（需支持跨域）', baseUrl: '', model: '' }
  };

  // 实时对齐魔搭社区 API-Inference 在线 image-text-to-text 视觉多模态模型
  const MODELSCOPE_VL_FALLBACKS = [
    'Qwen/Qwen4-35B-A3B',
    'Qwen/Qwen3.8-27B',
    'Qwen/Qwen3.8-Flash-Next',
    'ZhipuAI/GLM-5.3-Flash',
    'deepseek-ai/DeepSeek-V4-Flash-Vision-Exp',
    'Qwen/Qwen3.5-35B-A3B',
    'OpenBMB/MiniCPM-V-4.7-35B-A3B',
    'moonshotai/Kimi-K3.1-Pro'
  ];

  function getConfig() {
    const c = (Store.state.settings && Store.state.settings.aiConfig) || {};
    const prov = PRESETS[c.provider] ? c.provider : 'modelscope';
    return {
      provider: prov,
      baseUrl: (c.baseUrl || PRESETS[prov].baseUrl).replace(/\/+$/, ''),
      model: c.model || PRESETS[prov].model,
      apiKey: (c.apiKey || '').trim()
    };
  }

  /** 将图片 File 压缩为合适大小的 base64 DataURL */
  function compressImage(file, maxSide, quality) {
    maxSide = maxSide || 1200;
    quality = quality || 0.8;
    return new Promise((resolve, reject) => {
      const rd = new FileReader();
      rd.onerror = () => reject(new Error('读取图片失败'));
      rd.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('图片格式无法解析'));
        img.onload = () => {
          let w = img.width, h = img.height;
          if (w > maxSide || h > maxSide) {
            if (w >= h) { h = Math.round(h * maxSide / w); w = maxSide; }
            else { w = Math.round(w * maxSide / h); h = maxSide; }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(file);
    });
  }

  /** 将 DataURL 按字节预算压缩到云网关上限以内（< 70 KB，清晰度足够 OCR/批改） */
  function fitDataUrl(dataUrl, maxChars) {
    maxChars = maxChars || 70000;
    if (!dataUrl || dataUrl.length <= maxChars) return Promise.resolve(dataUrl);
    return new Promise(resolve => {
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        let maxSide = 960, q = 0.68, out = dataUrl;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        for (let step = 0; step < 5; step++) {
          let w = img.width, h = img.height;
          if (w > maxSide || h > maxSide) {
            if (w >= h) { h = Math.round(h * maxSide / w); w = maxSide; }
            else { w = Math.round(w * maxSide / h); h = maxSide; }
          }
          canvas.width = w; canvas.height = h;
          ctx.drawImage(img, 0, 0, w, h);
          out = canvas.toDataURL('image/jpeg', q);
          if (out.length <= maxChars) break;
          q = Math.max(0.42, q - 0.1);
          maxSide = Math.round(maxSide * 0.82);
        }
        resolve(out);
      };
      img.src = dataUrl;
    });
  }

  /** 调用 OpenAI 兼容多模态接口（未填本地 Key 时自动走腾讯云免 Key AI 代理，自动分片防 413！） */
  async function callVision(prompt, images) {
    const cfg = getConfig();
    const list = Array.isArray(images) ? images.filter(Boolean) : (images ? [images] : []);

    // 魔搭接口在浏览器端会触发 CORS 跨域拦截，因此未填 Key 或使用默认魔搭时统一走腾讯云免 Key 代理
    if (!cfg.apiKey || cfg.provider === 'modelscope' || /modelscope\.cn/i.test(cfg.baseUrl)) {
      const CB_URL = 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/cf-sync';
      const fitted = [];
      const perBudget = list.length <= 1 ? 62000 : 52000;
      for (let i = 0; i < list.length; i++) fitted.push(await fitDataUrl(list[i], perBudget));
      let bodyObj;
      if (fitted.length <= 1 && JSON.stringify({ action: 'vision', prompt, images: fitted }).length < 85000) {
        bodyObj = { action: 'vision', prompt, images: fitted };
      } else {
        const jobId = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        for (let i = 0; i < fitted.length; i++) {
          const cr = await fetch(CB_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'chunk', jobId, idx: i, img: fitted[i] })
          }).catch(e => { throw new Error('上传图片分片失败：' + (e.message || '网络异常')); });
          if (!cr.ok) throw new Error('上传图片失败（HTTP ' + cr.status + '）');
        }
        bodyObj = { action: 'vision', jobId, count: fitted.length, prompt };
      }
      let res, lastNetErr = '';
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          res = await fetch(CB_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(bodyObj)
          });
          if (res.ok || res.status < 500) break;
          lastNetErr = 'HTTP ' + res.status;
        } catch (e) {
          lastNetErr = e.message || '网络异常';
          res = null;
        }
      }
      if (!res) throw new Error('云端免 Key AI 暂不可达（' + lastNetErr + '），请稍候重试。');
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok && data.content) return data.content;
      throw new Error(data.msg || ('云端 AI 接口返回错误（HTTP ' + res.status + '）'));
    }

    if (/bigmodel\.cn/i.test(cfg.baseUrl)) {
      throw new Error('智谱官网接口(open.bigmodel.cn)禁止手机/浏览器直接跨域访问，请在下方切换为【魔搭社区】或留空使用默认免 Key AI！');
    }

    const content = [{ type: 'text', text: prompt }];
    list.forEach(url => content.push({ type: 'image_url', image_url: { url } }));

    // 魔搭社区模型列表会定期升级，如果当前模型报 no provider supported，自动轮换尝试下一个可用视觉模型并记住！
    const candidates = [cfg.model];
    if (/modelscope\.cn/i.test(cfg.baseUrl)) {
      MODELSCOPE_VL_FALLBACKS.forEach(m => { if (!candidates.includes(m)) candidates.push(m); });
    }

    let lastErr = '';
    for (let i = 0; i < candidates.length; i++) {
      const modelId = candidates[i];
      let res;
      try {
        res = await fetch(cfg.baseUrl + '/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.apiKey },
          body: JSON.stringify({
            model: modelId,
            temperature: 0.2,
            messages: [{ role: 'user', content }]
          })
        });
      } catch (e) {
        throw new Error('网络或跨域请求被拦截（' + (e.message || 'Load failed') + '）。请检查手机网络是否正常。');
      }

      if (res.ok) {
        // 如果自动回退到了新的可用模型，自动保存下来，以后直接命中不再试错
        if (modelId !== cfg.model && Store.state.settings && Store.state.settings.aiConfig) {
          Store.state.settings.aiConfig.model = modelId;
          Store.save();
        }
        const data = await res.json();
        const msg = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
        if (!msg) throw new Error('AI 未返回有效内容');
        return typeof msg === 'string' ? msg : JSON.stringify(msg);
      }

      const txt = await res.text().catch(() => '');
      lastErr = 'AI 接口返回错误（HTTP ' + res.status + '）：' + txt.slice(0, 140);
      // 当模型下线、不支持或限流拥堵(429/503)时自动尝试下一个候选模型
      if (res.status === 429 || res.status === 503 || ((res.status === 400 || res.status === 404 || res.status === 422) && /no provider supported|Invalid model|not found|not support|vision|image|multimodal/i.test(txt))) {
        continue;
      }
      throw new Error(lastErr);
    }
    throw new Error(lastErr || '没有找到可用的视觉模型，请在魔搭模型库复制一个支持 API-Inference 的 VL 模型 ID');
  }

  /** 本地免 Key 智能拆单 */
  function parseTextLocal(rawText) {
    const lines = String(rawText || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const school = [];
    let curSub = 'chinese';
    const detectSub = s => {
      if (/语文|生字|课文|古诗|背诵|默写|习作|日记|阅读/.test(s)) return 'chinese';
      if (/数学|口算|竖式|脱式|计算|练习册|应用题|算式/.test(s)) return 'math';
      if (/英语|单词|字母|跟读|听写|unit|pep|english/i.test(s)) return 'english';
      if (/科学|实验|观察|天气|蚕|水|空气/.test(s)) return 'science';
      return null;
    };
    lines.forEach(line => {
      const subHit = detectSub(line);
      if (subHit) curSub = subHit;
      const cleaned = line.replace(/^【?([语数英科][文学语]?|今日|家庭|书面)?作业】?[:：]?\s*/, '').trim();
      if (!cleaned || /^(今天|今日|各位家长|大家好|同学们|收到请回复|请家长)/.test(cleaned)) return;
      const parts = cleaned.split(/(?=(?:^|\s)(?:[1-9]\.|[①②③④⑤⑥⑦⑧⑨]|（[1-9]）|\([1-9]\)))/).map(x => x.trim()).filter(Boolean);
      parts.forEach(p => {
        const text = p.replace(/^(?:[1-9][\.、]|[①②③④⑤⑥⑦⑧⑨]|（[1-9]）|\([1-9]\))\s*/, '').trim();
        if (text.length >= 2) {
          school.push({ id: Store.uid(), subject: detectSub(text) || curSub, text, done: false, feedback: '' });
        }
      });
    });

    const extra = [
      { id: Store.uid(), subject: 'math', text: '在软件里完成 1 局【⚡ 极速口算靶场】锻炼计算速度', action: 'oral', done: false },
      { id: Store.uid(), subject: 'english', text: '在软件里跟读 5 个本单元英语单词（【🎧 英语无线电复读】）', action: 'repeat', done: false },
      { id: Store.uid(), subject: 'chinese', text: '课外自主阅读 20 分钟，并向爸爸妈妈复述一个有趣的情节', action: '', done: false }
    ];
    if (school.some(x => x.subject === 'science')) {
      extra.push({ id: Store.uid(), subject: 'science', text: '在软件【📖 课本同步】中做 10 道本单元科学拓展练习题', action: 'learn', done: false });
    }
    return { school, extra };
  }

  /** 强制把合并在一起的编号/分号作业（如 "1.xxx 2.yyy 3.zzz" 或 "a; b; c"）拆成独立逐条任务（兼容 iOS 10，不使用正则后行断言） */
  function splitAtomicTasks(text) {
    let s = String(text || '').replace(/\r/g, '\n').trim();
    if (!s) return [];
    // 在编号前插入统一分隔符（跳过小数/页码如 p56、2-3、3.5）
    s = s.replace(/(^|[\s。；;，,！!\n])([1-9]\d?\s*[\.、\)）]|[①②③④⑤⑥⑦⑧⑨⑩]|[\(（][1-9]\d?[\)）])/g, '\n$2');
    // 分号也作为独立任务分隔符
    s = s.replace(/[;；]+/g, '\n');
    const rawParts = s.split(/\n+/).map(x => x.trim()).filter(Boolean);
    const out = [];
    rawParts.forEach(p => {
      const cleaned = p
        .replace(/^([1-9]\d?\s*[\.、\)）]|[①②③④⑤⑥⑦⑧⑨⑩]|[\(（][1-9]\d?[\)）])\s*/, '')
        .replace(/^[。，、；;：:\-—\s]+/, '')
        .trim();
      if (cleaned.length >= 2) out.push(cleaned);
    });
    return out.length ? out : [String(text || '').trim()];
  }

  /** AI 识别多张钉钉作业截图/家校本照片或文字 -> 返回 { school, extra } */
  async function parseDingTalkHomework(images, rawText) {
    const list = Array.isArray(images) ? images.filter(Boolean) : (images ? [images] : []);
    const cfg = getConfig();
    if (!list.length && rawText && !cfg.apiKey) {
      return parseTextLocal(rawText);
    }
    const gl = (window.Course && Course.gradeLabel) ? Course.gradeLabel() : '三年级';
    const buildPrompt = (imgCount, extraTxt) => `你是一位严谨的小学${gl}班主任助手。请仔细阅读${imgCount ? `这 ${imgCount} 张老师布置作业的截图/手写家校本照片` : '以下老师布置的作业文字'}，提取出所有学校作业并严格按下面 JSON 格式返回（不要输出任何 markdown 代码块之外的多余解释）：
{
  "school": [
    { "subject": "chinese|math|english|science|other", "text": "单条具体作业要求（去掉开头1.2.序号，保留页码和题号）" }
  ]
}
严格要求（必须遵守）：
1. 【逐条拆分铁律】：哪怕同一科目下面有 1. 2. 3. 多项作业，也**必须拆成多条独立的 JSON 对象**，绝不允许把两项及以上作业合并在同一条 text 里！
   例如语文老师发了“1.完成励耘天天练第21课 2.词语表第21课抄2遍 3.背诵第21课第2自然段上传视频”，必须输出 3 条独立对象：
   - {"subject":"chinese","text":"完成励耘天天练第21课"}
   - {"subject":"chinese","text":"词语表第21课的词语各抄写2遍"}
   - {"subject":"chinese","text":"背诵第21课第2自然段并上传视频"}
2. 钉钉里老师发完文字后常附带绿色“家校本”卡片重复其中某一条，请自动去重，不遗漏也不重复。
3. 跳过“语回/数回/英回”标题、成绩统计、已完成人数、截止时间、通知寒暄等非作业内容。
${extraTxt ? '\n补充文字：\n' + extraTxt : ''}`;

    const rawSchool = [];
    const parseOneReply = reply => {
      const m = String(reply || '').match(/\{[\s\S]*\}/);
      if (!m) return [];
      try {
        const obj = JSON.parse(m[0]);
        return Array.isArray(obj.school) ? obj.school : [];
      } catch (e) { return []; }
    };

    // 多张截图并发逐张识图（每张 4~6 秒，彻底避免 4 张图塞在一次请求里超过云函数 30 秒超时报 Load failed！）
    if (list.length > 1) {
      const tasks = list.map((img, idx) =>
        callVision(buildPrompt(1, idx === 0 ? rawText : ''), [img])
          .then(parseOneReply)
          .catch(() => [])
      );
      const settled = await Promise.all(tasks);
      settled.forEach(arr => arr.forEach(x => rawSchool.push(x)));
      if (!rawSchool.length) throw new Error('多张照片识别均超时，请稍候重试或每次上传 1~2 张');
    } else {
      const reply = await callVision(buildPrompt(list.length, rawText), list);
      const items = parseOneReply(reply);
      if (!items.length && !rawText) throw new Error('AI 返回格式无法解析，请重试');
      items.forEach(x => rawSchool.push(x));
    }

    const school = [];
    const seenKeys = [];
    rawSchool.forEach(x => {
      const sub = ['chinese', 'math', 'english', 'science', 'other'].includes(x.subject) ? x.subject : 'other';
      const parts = splitAtomicTasks(x.text);
      parts.forEach(part => {
        const key = sub + '|' + part.replace(/[\s。，、；;：:!！?？]/g, '');
        if (!part || seenKeys.includes(key)) return;
        seenKeys.push(key);
        school.push({ id: Store.uid(), subject: sub, text: part, action: '', done: false, feedback: '' });
      });
    });
    const extra = (window.Store && Store.defaultExtra) ? Store.defaultExtra() : [];
    if (!school.length && rawText) return parseTextLocal(rawText);
    return { school, extra };
  }

  /** AI 识别孩子手里真实课本的目录页（1~3张照片）-> 返回校准后的 units 数组 */
  async function parseTextbookToc(photos, subjectName) {
    const list = Array.isArray(photos) ? photos.filter(Boolean) : [photos];
    const gl = (window.Course && Course.gradeLabel) ? Course.gradeLabel() : '三年级';
    const prompt = `你是一位严谨的教材目录与出版社校对专家。请仔细阅读这 ${list.length} 张小学${gl}【${subjectName}】纸质课本的【封面/目录页】照片，识别教材出版社并一字不差地提取出所有单元、准确课号和课文/专题标题，严格按以下 JSON 格式输出（不要输出任何 markdown 之外的多余文字）：
{
  "publisherCode": "出版社代码，只能从以下值中选一个：pep（人教版/统编版）、bsd（北师大版）、sjb（苏教版）、wys（外研社版）、es（教科版）、jj（冀教版）、general（其他或无法确定）",
  "publisherName": "出版社中文简称（如：人教版、北师大版、苏教版、外研社版、教科版）",
  "edition": "课本完整版本与年份（如：2025新修订统编人教版）",
  "units": [
    {
      "title": "第一单元 · 单元主题名",
      "weeks": 2,
      "lessons": ["1 准确课文名", "2 准确课文名", "语文园地一"],
      "keypoints": ["本单元核心学习目标1", "本单元核心学习目标2"]
    }
  ]
}
铁律：
1. 必须根据照片中的出版社标志、版权页或目录体例准确判断 publisherCode 与 publisherName。
2. 所有课号（如 21、22、23）和课文名称必须 **100% 忠实于照片里的印刷文字**，绝不能用旧版记忆篡改！
3. 如果拍了 2~5 张目录页，请按课本先后顺序合并成完整的一整册 units 列表并去重。
4. 每个单元顺带提炼 2~3 条简明准确的小学${gl}知识点放入 keypoints。`;
    const reply = await callVision(prompt, list);
    const m = String(reply || '').match(/\{[\s\S]*\}/);
    if (!m) throw new Error('未能从目录照片中解析出结构化目录，请拍清晰一点重试');
    const obj = JSON.parse(m[0]);
    if (!obj || !Array.isArray(obj.units) || !obj.units.length) throw new Error('识别到的单元列表为空，请确保拍到了完整目录页');
    return obj;
  }

  /** AI 拍照检查孩子的纸质作业（支持 1~6 张照片：正反面试卷/多页作业/附课本原页），严防新旧教材错位误判 */
  function cleanMathText(str) {
    let s = String(str == null ? '' : str);
    // 1. \frac{a}{b} / \dfrac{a}{b} / \tfrac{a}{b} => a/b（循环处理嵌套分数）
    for (let k = 0; k < 3; k++) {
      s = s.replace(/\\[dt]?frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '$1/$2');
    }
    // 2. 常见 LaTeX 数学运算符转标准可读符号
    s = s
      .replace(/\\times\b/g, '×')
      .replace(/\\div\b/g, '÷')
      .replace(/\\cdot\b/g, '·')
      .replace(/\\pm\b/g, '±')
      .replace(/\\geq?\b/g, '≥')
      .replace(/\\leq?\b/g, '≤')
      .replace(/\\neq?\b/g, '≠')
      .replace(/\\approx\b/g, '≈')
      .replace(/\\circ\b/g, '°')
      .replace(/\\left\b|\\right\b/g, '')
      .replace(/\\(?:text|mathrm|mathbf|textbf)\s*\{([^{}]+)\}/g, '$1')
      .replace(/\\\(|\\\)|\\\[|\\\]/g, '');
    // 3. 去除成对的 $...$ 或 $$...$$ 公式包裹（保留纯数字/算式内容）
    s = s.replace(/\$\$([\s\S]*?)\$\$/g, '$1');
    s = s.replace(/\$([^$\n]{1,80})\$/g, '$1');
    return s;
  }

  async function checkHomeworkPhoto(taskText, subjectName, photos, subKey) {
    const list = Array.isArray(photos) ? photos.filter(Boolean) : [photos];
    const gl = (window.Course && Course.gradeLabel) ? Course.gradeLabel() : '三年级';
    const lessonHint = (window.Course && Course.resolveLessonHint && subKey) ? Course.resolveLessonHint(subKey, taskText) : '';
    const isCopyTask = /抄录|抄写|默写|听写|生字|词语|写字|练字|摘抄|背诵/.test(String(taskText || ''));
    const prompt = `你是一位严谨、温柔、专业的小学${gl}辅导老师（三角洲特训营教官）。
本项待检查作业为：【${subjectName}】${taskText}。孩子一次性上传了 ${list.length} 张照片（可能包含试卷正反面、多页作业，或同时附拍了课本原页作为对照）。
${lessonHint ? lessonHint + '\n' : ''}
【第一步·核验科目与完整性（严防新版教材课号错位误判！）】：
- 只有当明显传错了大科目（例如要求数学却拍了英语/语文，或拍了空白页、桌面、玩具、完全糊掉看不清）时，才判【🚫 照片不符】。
- 【核心红线 · 新版教材防幻觉铁律】：2025 年新版教材的课号（如第 21 课、第 22 课）与旧版不同！${isCopyTask ? '本次是【抄写/默写/词语抄录】作业，**严禁仅凭你记忆中的旧版课本第几课去判定“抄错课文/内容不符”**！如果孩子附拍了课本原页，严格以孩子拍的课本原页为唯一标准逐字核对；若未附课本页，则默认孩子抄的课文就是正确版本，重点检查错别字、漏字、标点、是否抄写完整和字迹工整度！' : '若孩子同时拍了试卷正反面或多页，请综合全部页面统一评判，不要只看第一页就下结论；若遇到课号或教辅题号，以照片里实际印出的题目为准！'}

【第二步·先独立推导验算再逐题批改（严防常识误判！）】：
- 每道题必须先在心里独立算出/推导出标准答案，再与孩子手写答案比对，绝不能凭第一眼直觉判错！
- 特别警惕小学高频陷阱：
  1) 科学/地理风向题：**风向是风吹来的方向，与红旗/树叶/烟飘向相反**（例如红旗向东飘 → 风从西来 → 刮西风是对的！）；
  2) 数学计算与应用题必须逐位验算；
  3) 填空题孩子若多写了题干括号外已有的单位（如括号后已有“风/厘米”，孩子写了“西风/5厘米”），应判为正确！
请用**简短点睛**的方式输出（总字数控制在 150 字以内），严格按下面 3 行格式：
1. 结论：开头必须且只能四选一：【✅ 全对】、【⚠️ 部分错误】、【❌ 错题较多】或【🚫 照片不符】。
2. 点评：
   - 若【🚫 照片不符】：1句话指出实际拍成了什么，提醒重拍正确科目作业；
   - 若【✅ 全对】：只用 1~2 句具体表扬亮点；
   - 若有错题：只用 1~2 句简要点出第几页/第几题错在哪里并给思路提示（不要直接甩答案）。
3. 🌟 鼓励：写 1 句温暖鼓励或提醒${gl}孩子的话（会用语音朗读给孩子听）。
【格式要求】：严禁输出任何 LaTeX 公式代码（绝对不要出现 $、\\frac、\\times 等符号），分数请直接写 1/3 或“三分之一”，乘除直接写 ×、÷！`;

    return cleanMathText(await callVision(prompt, list));
  }

  window.AIHelper = {
    PRESETS,
    cleanMathText,
    getConfig,
    hasKey() { return !!getConfig().apiKey; },
    compressImage,
    callVision,
    askText(prompt) { return callVision(prompt, []); },
    parseTextLocal,
    parseDingTalkHomework,
    parseTextbookToc,
    checkHomeworkPhoto
  };
})();

;
/* === js\jsqr.min.js === */
/**
 * Minified by jsDelivr using Terser v5.39.0.
 * Original file: /npm/jsqr@1.4.0/dist/jsQR.js
 *
 * Do NOT use SRI with dynamically generated files! More information: https://www.jsdelivr.com/using-sri-with-dynamic-files
 */
!function(o,e){"object"==typeof exports&&"object"==typeof module?module.exports=e():"function"==typeof define&&define.amd?define([],e):"object"==typeof exports?exports.jsQR=e():o.jsQR=e()}("undefined"!=typeof self?self:this,(function(){return function(o){var e={};function r(t){if(e[t])return e[t].exports;var c=e[t]={i:t,l:!1,exports:{}};return o[t].call(c.exports,c,c.exports,r),c.l=!0,c.exports}return r.m=o,r.c=e,r.d=function(o,e,t){r.o(o,e)||Object.defineProperty(o,e,{configurable:!1,enumerable:!0,get:t})},r.n=function(o){var e=o&&o.__esModule?function(){return o.default}:function(){return o};return r.d(e,"a",e),e},r.o=function(o,e){return Object.prototype.hasOwnProperty.call(o,e)},r.p="",r(r.s=3)}([function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=function(){function o(o,e){this.width=e,this.height=o.length/e,this.data=o}return o.createEmpty=function(e,r){return new o(new Uint8ClampedArray(e*r),e)},o.prototype.get=function(o,e){return!(o<0||o>=this.width||e<0||e>=this.height)&&!!this.data[e*this.width+o]},o.prototype.set=function(o,e,r){this.data[e*this.width+o]=r?1:0},o.prototype.setRegion=function(o,e,r,t,c){for(var s=e;s<e+t;s++)for(var a=o;a<o+r;a++)this.set(a,s,!!c)},o}();e.BitMatrix=t},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=r(2);e.addOrSubtractGF=function(o,e){return o^e};var c=function(){function o(o,e,r){this.primitive=o,this.size=e,this.generatorBase=r,this.expTable=new Array(this.size),this.logTable=new Array(this.size);for(var c=1,s=0;s<this.size;s++)this.expTable[s]=c,(c*=2)>=this.size&&(c=(c^this.primitive)&this.size-1);for(s=0;s<this.size-1;s++)this.logTable[this.expTable[s]]=s;this.zero=new t.default(this,Uint8ClampedArray.from([0])),this.one=new t.default(this,Uint8ClampedArray.from([1]))}return o.prototype.multiply=function(o,e){return 0===o||0===e?0:this.expTable[(this.logTable[o]+this.logTable[e])%(this.size-1)]},o.prototype.inverse=function(o){if(0===o)throw new Error("Can't invert 0");return this.expTable[this.size-this.logTable[o]-1]},o.prototype.buildMonomial=function(o,e){if(o<0)throw new Error("Invalid monomial degree less than 0");if(0===e)return this.zero;var r=new Uint8ClampedArray(o+1);return r[0]=e,new t.default(this,r)},o.prototype.log=function(o){if(0===o)throw new Error("Can't take log(0)");return this.logTable[o]},o.prototype.exp=function(o){return this.expTable[o]},o}();e.default=c},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=r(1),c=function(){function o(o,e){if(0===e.length)throw new Error("No coefficients.");this.field=o;var r=e.length;if(r>1&&0===e[0]){for(var t=1;t<r&&0===e[t];)t++;if(t===r)this.coefficients=o.zero.coefficients;else{this.coefficients=new Uint8ClampedArray(r-t);for(var c=0;c<this.coefficients.length;c++)this.coefficients[c]=e[t+c]}}else this.coefficients=e}return o.prototype.degree=function(){return this.coefficients.length-1},o.prototype.isZero=function(){return 0===this.coefficients[0]},o.prototype.getCoefficient=function(o){return this.coefficients[this.coefficients.length-1-o]},o.prototype.addOrSubtract=function(e){var r;if(this.isZero())return e;if(e.isZero())return this;var c=this.coefficients,s=e.coefficients;c.length>s.length&&(c=(r=[s,c])[0],s=r[1]);for(var a=new Uint8ClampedArray(s.length),n=s.length-c.length,d=0;d<n;d++)a[d]=s[d];for(d=n;d<s.length;d++)a[d]=t.addOrSubtractGF(c[d-n],s[d]);return new o(this.field,a)},o.prototype.multiply=function(e){if(0===e)return this.field.zero;if(1===e)return this;for(var r=this.coefficients.length,t=new Uint8ClampedArray(r),c=0;c<r;c++)t[c]=this.field.multiply(this.coefficients[c],e);return new o(this.field,t)},o.prototype.multiplyPoly=function(e){if(this.isZero()||e.isZero())return this.field.zero;for(var r=this.coefficients,c=r.length,s=e.coefficients,a=s.length,n=new Uint8ClampedArray(c+a-1),d=0;d<c;d++)for(var l=r[d],i=0;i<a;i++)n[d+i]=t.addOrSubtractGF(n[d+i],this.field.multiply(l,s[i]));return new o(this.field,n)},o.prototype.multiplyByMonomial=function(e,r){if(e<0)throw new Error("Invalid degree less than 0");if(0===r)return this.field.zero;for(var t=this.coefficients.length,c=new Uint8ClampedArray(t+e),s=0;s<t;s++)c[s]=this.field.multiply(this.coefficients[s],r);return new o(this.field,c)},o.prototype.evaluateAt=function(o){var e=0;if(0===o)return this.getCoefficient(0);var r=this.coefficients.length;if(1===o)return this.coefficients.forEach((function(o){e=t.addOrSubtractGF(e,o)})),e;e=this.coefficients[0];for(var c=1;c<r;c++)e=t.addOrSubtractGF(this.field.multiply(o,e),this.coefficients[c]);return e},o}();e.default=c},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=r(4),c=r(5),s=r(11),a=r(12);function n(o){var e=a.locate(o);if(!e)return null;for(var r=0,t=e;r<t.length;r++){var n=t[r],d=s.extract(o,n),l=c.decode(d.matrix);if(l)return{binaryData:l.bytes,data:l.text,chunks:l.chunks,version:l.version,location:{topRightCorner:d.mappingFunction(n.dimension,0),topLeftCorner:d.mappingFunction(0,0),bottomRightCorner:d.mappingFunction(n.dimension,n.dimension),bottomLeftCorner:d.mappingFunction(0,n.dimension),topRightFinderPattern:n.topRight,topLeftFinderPattern:n.topLeft,bottomLeftFinderPattern:n.bottomLeft,bottomRightAlignmentPattern:n.alignmentPattern}}}return null}var d={inversionAttempts:"attemptBoth"};function l(o,e,r,c){void 0===c&&(c={});var s=d;Object.keys(s||{}).forEach((function(o){s[o]=c[o]||s[o]}));var a="attemptBoth"===s.inversionAttempts||"invertFirst"===s.inversionAttempts,l="onlyInvert"===s.inversionAttempts||"invertFirst"===s.inversionAttempts,i=t.binarize(o,e,r,a),B=i.binarized,k=i.inverted,u=n(l?k:B);return u||"attemptBoth"!==s.inversionAttempts&&"invertFirst"!==s.inversionAttempts||(u=n(l?B:k)),u}l.default=l,e.default=l},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=r(0);function c(o,e,r){return o<e?e:o>r?r:o}var s=function(){function o(o,e){this.width=o,this.data=new Uint8ClampedArray(o*e)}return o.prototype.get=function(o,e){return this.data[e*this.width+o]},o.prototype.set=function(o,e,r){this.data[e*this.width+o]=r},o}();e.binarize=function(o,e,r,a){if(o.length!==e*r*4)throw new Error("Malformed data passed to binarizer.");for(var n=new s(e,r),d=0;d<e;d++)for(var l=0;l<r;l++){var i=o[4*(l*e+d)+0],B=o[4*(l*e+d)+1],k=o[4*(l*e+d)+2];n.set(d,l,.2126*i+.7152*B+.0722*k)}for(var u=Math.ceil(e/8),C=Math.ceil(r/8),m=new s(u,C),f=0;f<C;f++)for(var w=0;w<u;w++){var P=0,v=1/0,h=0;for(l=0;l<8;l++)for(d=0;d<8;d++){var y=n.get(8*w+d,8*f+l);P+=y,v=Math.min(v,y),h=Math.max(h,y)}var p=P/Math.pow(8,2);if(h-v<=24&&(p=v/2,f>0&&w>0)){var b=(m.get(w,f-1)+2*m.get(w-1,f)+m.get(w-1,f-1))/4;v<b&&(p=b)}m.set(w,f,p)}var g=t.BitMatrix.createEmpty(e,r),x=null;for(a&&(x=t.BitMatrix.createEmpty(e,r)),f=0;f<C;f++)for(w=0;w<u;w++){for(var M=c(w,2,u-3),L=c(f,2,C-3),N=(P=0,-2);N<=2;N++)for(var I=-2;I<=2;I++)P+=m.get(M+N,L+I);var O=P/25;for(N=0;N<8;N++)for(I=0;I<8;I++){d=8*w+N,l=8*f+I;var z=n.get(d,l);g.set(d,l,z<=O),a&&x.set(d,l,!(z<=O))}}return a?{binarized:g,inverted:x}:{binarized:g}}},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=r(0),c=r(6),s=r(9),a=r(10);function n(o,e){for(var r=o^e,t=0;r;)t++,r&=r-1;return t}function d(o,e){return e<<1|o}var l=[{bits:21522,formatInfo:{errorCorrectionLevel:1,dataMask:0}},{bits:20773,formatInfo:{errorCorrectionLevel:1,dataMask:1}},{bits:24188,formatInfo:{errorCorrectionLevel:1,dataMask:2}},{bits:23371,formatInfo:{errorCorrectionLevel:1,dataMask:3}},{bits:17913,formatInfo:{errorCorrectionLevel:1,dataMask:4}},{bits:16590,formatInfo:{errorCorrectionLevel:1,dataMask:5}},{bits:20375,formatInfo:{errorCorrectionLevel:1,dataMask:6}},{bits:19104,formatInfo:{errorCorrectionLevel:1,dataMask:7}},{bits:30660,formatInfo:{errorCorrectionLevel:0,dataMask:0}},{bits:29427,formatInfo:{errorCorrectionLevel:0,dataMask:1}},{bits:32170,formatInfo:{errorCorrectionLevel:0,dataMask:2}},{bits:30877,formatInfo:{errorCorrectionLevel:0,dataMask:3}},{bits:26159,formatInfo:{errorCorrectionLevel:0,dataMask:4}},{bits:25368,formatInfo:{errorCorrectionLevel:0,dataMask:5}},{bits:27713,formatInfo:{errorCorrectionLevel:0,dataMask:6}},{bits:26998,formatInfo:{errorCorrectionLevel:0,dataMask:7}},{bits:5769,formatInfo:{errorCorrectionLevel:3,dataMask:0}},{bits:5054,formatInfo:{errorCorrectionLevel:3,dataMask:1}},{bits:7399,formatInfo:{errorCorrectionLevel:3,dataMask:2}},{bits:6608,formatInfo:{errorCorrectionLevel:3,dataMask:3}},{bits:1890,formatInfo:{errorCorrectionLevel:3,dataMask:4}},{bits:597,formatInfo:{errorCorrectionLevel:3,dataMask:5}},{bits:3340,formatInfo:{errorCorrectionLevel:3,dataMask:6}},{bits:2107,formatInfo:{errorCorrectionLevel:3,dataMask:7}},{bits:13663,formatInfo:{errorCorrectionLevel:2,dataMask:0}},{bits:12392,formatInfo:{errorCorrectionLevel:2,dataMask:1}},{bits:16177,formatInfo:{errorCorrectionLevel:2,dataMask:2}},{bits:14854,formatInfo:{errorCorrectionLevel:2,dataMask:3}},{bits:9396,formatInfo:{errorCorrectionLevel:2,dataMask:4}},{bits:8579,formatInfo:{errorCorrectionLevel:2,dataMask:5}},{bits:11994,formatInfo:{errorCorrectionLevel:2,dataMask:6}},{bits:11245,formatInfo:{errorCorrectionLevel:2,dataMask:7}}],i=[function(o){return(o.y+o.x)%2==0},function(o){return o.y%2==0},function(o){return o.x%3==0},function(o){return(o.y+o.x)%3==0},function(o){return(Math.floor(o.y/2)+Math.floor(o.x/3))%2==0},function(o){return o.x*o.y%2+o.x*o.y%3==0},function(o){return(o.y*o.x%2+o.y*o.x%3)%2==0},function(o){return((o.y+o.x)%2+o.y*o.x%3)%2==0}];function B(o,e,r){for(var c=i[r.dataMask],s=o.height,a=function(o){var e=17+4*o.versionNumber,r=t.BitMatrix.createEmpty(e,e);r.setRegion(0,0,9,9,!0),r.setRegion(e-8,0,8,9,!0),r.setRegion(0,e-8,9,8,!0);for(var c=0,s=o.alignmentPatternCenters;c<s.length;c++)for(var a=s[c],n=0,d=o.alignmentPatternCenters;n<d.length;n++){var l=d[n];6===a&&6===l||6===a&&l===e-7||a===e-7&&6===l||r.setRegion(a-2,l-2,5,5,!0)}return r.setRegion(6,9,1,e-17,!0),r.setRegion(9,6,e-17,1,!0),o.versionNumber>6&&(r.setRegion(e-11,0,3,6,!0),r.setRegion(0,e-11,6,3,!0)),r}(e),n=[],l=0,B=0,k=!0,u=s-1;u>0;u-=2){6===u&&u--;for(var C=0;C<s;C++)for(var m=k?s-1-C:C,f=0;f<2;f++){var w=u-f;if(!a.get(w,m)){B++;var P=o.get(w,m);c({y:m,x:w})&&(P=!P),l=d(P,l),8===B&&(n.push(l),B=0,l=0)}}k=!k}return n}function k(o){var e=function(o){var e=o.height,r=Math.floor((e-17)/4);if(r<=6)return a.VERSIONS[r-1];for(var t=0,c=5;c>=0;c--)for(var s=e-9;s>=e-11;s--)t=d(o.get(s,c),t);var l=0;for(s=5;s>=0;s--)for(c=e-9;c>=e-11;c--)l=d(o.get(s,c),l);for(var i,B=1/0,k=0,u=a.VERSIONS;k<u.length;k++){var C=u[k];if(C.infoBits===t||C.infoBits===l)return C;var m=n(t,C.infoBits);m<B&&(i=C,B=m),(m=n(l,C.infoBits))<B&&(i=C,B=m)}return B<=3?i:void 0}(o);if(!e)return null;var r=function(o){for(var e=0,r=0;r<=8;r++)6!==r&&(e=d(o.get(r,8),e));for(var t=7;t>=0;t--)6!==t&&(e=d(o.get(8,t),e));var c=o.height,s=0;for(t=c-1;t>=c-7;t--)s=d(o.get(8,t),s);for(r=c-8;r<c;r++)s=d(o.get(r,8),s);for(var a=1/0,i=null,B=0,k=l;B<k.length;B++){var u=k[B],C=u.bits,m=u.formatInfo;if(C===e||C===s)return m;var f=n(e,C);f<a&&(i=m,a=f),e!==s&&(f=n(s,C))<a&&(i=m,a=f)}return a<=3?i:null}(o);if(!r)return null;var t=function(o,e,r){var t=e.errorCorrectionLevels[r],c=[],s=0;if(t.ecBlocks.forEach((function(o){for(var e=0;e<o.numBlocks;e++)c.push({numDataCodewords:o.dataCodewordsPerBlock,codewords:[]}),s+=o.dataCodewordsPerBlock+t.ecCodewordsPerBlock})),o.length<s)return null;o=o.slice(0,s);for(var a=t.ecBlocks[0].dataCodewordsPerBlock,n=0;n<a;n++)for(var d=0,l=c;d<l.length;d++)l[d].codewords.push(o.shift());if(t.ecBlocks.length>1){var i=t.ecBlocks[0].numBlocks,B=t.ecBlocks[1].numBlocks;for(n=0;n<B;n++)c[i+n].codewords.push(o.shift())}for(;o.length>0;)for(var k=0,u=c;k<u.length;k++)u[k].codewords.push(o.shift());return c}(B(o,e,r),e,r.errorCorrectionLevel);if(!t)return null;for(var i=t.reduce((function(o,e){return o+e.numDataCodewords}),0),k=new Uint8ClampedArray(i),u=0,C=0,m=t;C<m.length;C++){var f=m[C],w=s.decode(f.codewords,f.codewords.length-f.numDataCodewords);if(!w)return null;for(var P=0;P<f.numDataCodewords;P++)k[u++]=w[P]}try{return c.decode(k,e.versionNumber)}catch(o){return null}}e.decode=function(o){if(null==o)return null;var e=k(o);if(e)return e;for(var r=0;r<o.width;r++)for(var t=r+1;t<o.height;t++)o.get(r,t)!==o.get(t,r)&&(o.set(r,t,!o.get(r,t)),o.set(t,r,!o.get(t,r)));return k(o)}},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t,c,s=r(7),a=r(8);function n(o,e){for(var r=[],t="",c=[10,12,14][e],s=o.readBits(c);s>=3;){if((l=o.readBits(10))>=1e3)throw new Error("Invalid numeric value above 999");var a=Math.floor(l/100),n=Math.floor(l/10)%10,d=l%10;r.push(48+a,48+n,48+d),t+=a.toString()+n.toString()+d.toString(),s-=3}if(2===s){if((l=o.readBits(7))>=100)throw new Error("Invalid numeric value above 99");a=Math.floor(l/10),n=l%10;r.push(48+a,48+n),t+=a.toString()+n.toString()}else if(1===s){var l;if((l=o.readBits(4))>=10)throw new Error("Invalid numeric value above 9");r.push(48+l),t+=l.toString()}return{bytes:r,text:t}}!function(o){o.Numeric="numeric",o.Alphanumeric="alphanumeric",o.Byte="byte",o.Kanji="kanji",o.ECI="eci"}(t=e.Mode||(e.Mode={})),function(o){o[o.Terminator=0]="Terminator",o[o.Numeric=1]="Numeric",o[o.Alphanumeric=2]="Alphanumeric",o[o.Byte=4]="Byte",o[o.Kanji=8]="Kanji",o[o.ECI=7]="ECI"}(c||(c={}));var d=["0","1","2","3","4","5","6","7","8","9","A","B","C","D","E","F","G","H","I","J","K","L","M","N","O","P","Q","R","S","T","U","V","W","X","Y","Z"," ","$","%","*","+","-",".","/",":"];function l(o,e){for(var r=[],t="",c=[9,11,13][e],s=o.readBits(c);s>=2;){var a=o.readBits(11),n=Math.floor(a/45),l=a%45;r.push(d[n].charCodeAt(0),d[l].charCodeAt(0)),t+=d[n]+d[l],s-=2}if(1===s){n=o.readBits(6);r.push(d[n].charCodeAt(0)),t+=d[n]}return{bytes:r,text:t}}function i(o,e){for(var r=[],t="",c=[8,16,16][e],s=o.readBits(c),a=0;a<s;a++){var n=o.readBits(8);r.push(n)}try{t+=decodeURIComponent(r.map((function(o){return"%"+("0"+o.toString(16)).substr(-2)})).join(""))}catch(o){}return{bytes:r,text:t}}function B(o,e){for(var r=[],t="",c=[8,10,12][e],s=o.readBits(c),n=0;n<s;n++){var d=o.readBits(13),l=Math.floor(d/192)<<8|d%192;l+=l<7936?33088:49472,r.push(l>>8,255&l),t+=String.fromCharCode(a.shiftJISTable[l])}return{bytes:r,text:t}}e.decode=function(o,e){for(var r,a,d,k,u=new s.BitStream(o),C=e<=9?0:e<=26?1:2,m={text:"",bytes:[],chunks:[],version:e};u.available()>=4;){var f=u.readBits(4);if(f===c.Terminator)return m;if(f===c.ECI)0===u.readBits(1)?m.chunks.push({type:t.ECI,assignmentNumber:u.readBits(7)}):0===u.readBits(1)?m.chunks.push({type:t.ECI,assignmentNumber:u.readBits(14)}):0===u.readBits(1)?m.chunks.push({type:t.ECI,assignmentNumber:u.readBits(21)}):m.chunks.push({type:t.ECI,assignmentNumber:-1});else if(f===c.Numeric){var w=n(u,C);m.text+=w.text,(r=m.bytes).push.apply(r,w.bytes),m.chunks.push({type:t.Numeric,text:w.text})}else if(f===c.Alphanumeric){var P=l(u,C);m.text+=P.text,(a=m.bytes).push.apply(a,P.bytes),m.chunks.push({type:t.Alphanumeric,text:P.text})}else if(f===c.Byte){var v=i(u,C);m.text+=v.text,(d=m.bytes).push.apply(d,v.bytes),m.chunks.push({type:t.Byte,bytes:v.bytes,text:v.text})}else if(f===c.Kanji){var h=B(u,C);m.text+=h.text,(k=m.bytes).push.apply(k,h.bytes),m.chunks.push({type:t.Kanji,bytes:h.bytes,text:h.text})}}if(0===u.available()||0===u.readBits(u.available()))return m}},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=function(){function o(o){this.byteOffset=0,this.bitOffset=0,this.bytes=o}return o.prototype.readBits=function(o){if(o<1||o>32||o>this.available())throw new Error("Cannot read "+o.toString()+" bits");var e=0;if(this.bitOffset>0){var r=8-this.bitOffset,t=o<r?o:r,c=255>>8-t<<(s=r-t);e=(this.bytes[this.byteOffset]&c)>>s,o-=t,this.bitOffset+=t,8===this.bitOffset&&(this.bitOffset=0,this.byteOffset++)}if(o>0){for(;o>=8;)e=e<<8|255&this.bytes[this.byteOffset],this.byteOffset++,o-=8;if(o>0){var s;c=255>>(s=8-o)<<s;e=e<<o|(this.bytes[this.byteOffset]&c)>>s,this.bitOffset+=o}}return e},o.prototype.available=function(){return 8*(this.bytes.length-this.byteOffset)-this.bitOffset},o}();e.BitStream=t},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0}),e.shiftJISTable={32:32,33:33,34:34,35:35,36:36,37:37,38:38,39:39,40:40,41:41,42:42,43:43,44:44,45:45,46:46,47:47,48:48,49:49,50:50,51:51,52:52,53:53,54:54,55:55,56:56,57:57,58:58,59:59,60:60,61:61,62:62,63:63,64:64,65:65,66:66,67:67,68:68,69:69,70:70,71:71,72:72,73:73,74:74,75:75,76:76,77:77,78:78,79:79,80:80,81:81,82:82,83:83,84:84,85:85,86:86,87:87,88:88,89:89,90:90,91:91,92:165,93:93,94:94,95:95,96:96,97:97,98:98,99:99,100:100,101:101,102:102,103:103,104:104,105:105,106:106,107:107,108:108,109:109,110:110,111:111,112:112,113:113,114:114,115:115,116:116,117:117,118:118,119:119,120:120,121:121,122:122,123:123,124:124,125:125,126:8254,33088:12288,33089:12289,33090:12290,33091:65292,33092:65294,33093:12539,33094:65306,33095:65307,33096:65311,33097:65281,33098:12443,33099:12444,33100:180,33101:65344,33102:168,33103:65342,33104:65507,33105:65343,33106:12541,33107:12542,33108:12445,33109:12446,33110:12291,33111:20189,33112:12293,33113:12294,33114:12295,33115:12540,33116:8213,33117:8208,33118:65295,33119:92,33120:12316,33121:8214,33122:65372,33123:8230,33124:8229,33125:8216,33126:8217,33127:8220,33128:8221,33129:65288,33130:65289,33131:12308,33132:12309,33133:65339,33134:65341,33135:65371,33136:65373,33137:12296,33138:12297,33139:12298,33140:12299,33141:12300,33142:12301,33143:12302,33144:12303,33145:12304,33146:12305,33147:65291,33148:8722,33149:177,33150:215,33152:247,33153:65309,33154:8800,33155:65308,33156:65310,33157:8806,33158:8807,33159:8734,33160:8756,33161:9794,33162:9792,33163:176,33164:8242,33165:8243,33166:8451,33167:65509,33168:65284,33169:162,33170:163,33171:65285,33172:65283,33173:65286,33174:65290,33175:65312,33176:167,33177:9734,33178:9733,33179:9675,33180:9679,33181:9678,33182:9671,33183:9670,33184:9633,33185:9632,33186:9651,33187:9650,33188:9661,33189:9660,33190:8251,33191:12306,33192:8594,33193:8592,33194:8593,33195:8595,33196:12307,33208:8712,33209:8715,33210:8838,33211:8839,33212:8834,33213:8835,33214:8746,33215:8745,33224:8743,33225:8744,33226:172,33227:8658,33228:8660,33229:8704,33230:8707,33242:8736,33243:8869,33244:8978,33245:8706,33246:8711,33247:8801,33248:8786,33249:8810,33250:8811,33251:8730,33252:8765,33253:8733,33254:8757,33255:8747,33256:8748,33264:8491,33265:8240,33266:9839,33267:9837,33268:9834,33269:8224,33270:8225,33271:182,33276:9711,33359:65296,33360:65297,33361:65298,33362:65299,33363:65300,33364:65301,33365:65302,33366:65303,33367:65304,33368:65305,33376:65313,33377:65314,33378:65315,33379:65316,33380:65317,33381:65318,33382:65319,33383:65320,33384:65321,33385:65322,33386:65323,33387:65324,33388:65325,33389:65326,33390:65327,33391:65328,33392:65329,33393:65330,33394:65331,33395:65332,33396:65333,33397:65334,33398:65335,33399:65336,33400:65337,33401:65338,33409:65345,33410:65346,33411:65347,33412:65348,33413:65349,33414:65350,33415:65351,33416:65352,33417:65353,33418:65354,33419:65355,33420:65356,33421:65357,33422:65358,33423:65359,33424:65360,33425:65361,33426:65362,33427:65363,33428:65364,33429:65365,33430:65366,33431:65367,33432:65368,33433:65369,33434:65370,33439:12353,33440:12354,33441:12355,33442:12356,33443:12357,33444:12358,33445:12359,33446:12360,33447:12361,33448:12362,33449:12363,33450:12364,33451:12365,33452:12366,33453:12367,33454:12368,33455:12369,33456:12370,33457:12371,33458:12372,33459:12373,33460:12374,33461:12375,33462:12376,33463:12377,33464:12378,33465:12379,33466:12380,33467:12381,33468:12382,33469:12383,33470:12384,33471:12385,33472:12386,33473:12387,33474:12388,33475:12389,33476:12390,33477:12391,33478:12392,33479:12393,33480:12394,33481:12395,33482:12396,33483:12397,33484:12398,33485:12399,33486:12400,33487:12401,33488:12402,33489:12403,33490:12404,33491:12405,33492:12406,33493:12407,33494:12408,33495:12409,33496:12410,33497:12411,33498:12412,33499:12413,33500:12414,33501:12415,33502:12416,33503:12417,33504:12418,33505:12419,33506:12420,33507:12421,33508:12422,33509:12423,33510:12424,33511:12425,33512:12426,33513:12427,33514:12428,33515:12429,33516:12430,33517:12431,33518:12432,33519:12433,33520:12434,33521:12435,33600:12449,33601:12450,33602:12451,33603:12452,33604:12453,33605:12454,33606:12455,33607:12456,33608:12457,33609:12458,33610:12459,33611:12460,33612:12461,33613:12462,33614:12463,33615:12464,33616:12465,33617:12466,33618:12467,33619:12468,33620:12469,33621:12470,33622:12471,33623:12472,33624:12473,33625:12474,33626:12475,33627:12476,33628:12477,33629:12478,33630:12479,33631:12480,33632:12481,33633:12482,33634:12483,33635:12484,33636:12485,33637:12486,33638:12487,33639:12488,33640:12489,33641:12490,33642:12491,33643:12492,33644:12493,33645:12494,33646:12495,33647:12496,33648:12497,33649:12498,33650:12499,33651:12500,33652:12501,33653:12502,33654:12503,33655:12504,33656:12505,33657:12506,33658:12507,33659:12508,33660:12509,33661:12510,33662:12511,33664:12512,33665:12513,33666:12514,33667:12515,33668:12516,33669:12517,33670:12518,33671:12519,33672:12520,33673:12521,33674:12522,33675:12523,33676:12524,33677:12525,33678:12526,33679:12527,33680:12528,33681:12529,33682:12530,33683:12531,33684:12532,33685:12533,33686:12534,33695:913,33696:914,33697:915,33698:916,33699:917,33700:918,33701:919,33702:920,33703:921,33704:922,33705:923,33706:924,33707:925,33708:926,33709:927,33710:928,33711:929,33712:931,33713:932,33714:933,33715:934,33716:935,33717:936,33718:937,33727:945,33728:946,33729:947,33730:948,33731:949,33732:950,33733:951,33734:952,33735:953,33736:954,33737:955,33738:956,33739:957,33740:958,33741:959,33742:960,33743:961,33744:963,33745:964,33746:965,33747:966,33748:967,33749:968,33750:969,33856:1040,33857:1041,33858:1042,33859:1043,33860:1044,33861:1045,33862:1025,33863:1046,33864:1047,33865:1048,33866:1049,33867:1050,33868:1051,33869:1052,33870:1053,33871:1054,33872:1055,33873:1056,33874:1057,33875:1058,33876:1059,33877:1060,33878:1061,33879:1062,33880:1063,33881:1064,33882:1065,33883:1066,33884:1067,33885:1068,33886:1069,33887:1070,33888:1071,33904:1072,33905:1073,33906:1074,33907:1075,33908:1076,33909:1077,33910:1105,33911:1078,33912:1079,33913:1080,33914:1081,33915:1082,33916:1083,33917:1084,33918:1085,33920:1086,33921:1087,33922:1088,33923:1089,33924:1090,33925:1091,33926:1092,33927:1093,33928:1094,33929:1095,33930:1096,33931:1097,33932:1098,33933:1099,33934:1100,33935:1101,33936:1102,33937:1103,33951:9472,33952:9474,33953:9484,33954:9488,33955:9496,33956:9492,33957:9500,33958:9516,33959:9508,33960:9524,33961:9532,33962:9473,33963:9475,33964:9487,33965:9491,33966:9499,33967:9495,33968:9507,33969:9523,33970:9515,33971:9531,33972:9547,33973:9504,33974:9519,33975:9512,33976:9527,33977:9535,33978:9501,33979:9520,33980:9509,33981:9528,33982:9538,34975:20124,34976:21782,34977:23043,34978:38463,34979:21696,34980:24859,34981:25384,34982:23030,34983:36898,34984:33909,34985:33564,34986:31312,34987:24746,34988:25569,34989:28197,34990:26093,34991:33894,34992:33446,34993:39925,34994:26771,34995:22311,34996:26017,34997:25201,34998:23451,34999:22992,35e3:34427,35001:39156,35002:32098,35003:32190,35004:39822,35005:25110,35006:31903,35007:34999,35008:23433,35009:24245,35010:25353,35011:26263,35012:26696,35013:38343,35014:38797,35015:26447,35016:20197,35017:20234,35018:20301,35019:20381,35020:20553,35021:22258,35022:22839,35023:22996,35024:23041,35025:23561,35026:24799,35027:24847,35028:24944,35029:26131,35030:26885,35031:28858,35032:30031,35033:30064,35034:31227,35035:32173,35036:32239,35037:32963,35038:33806,35039:34915,35040:35586,35041:36949,35042:36986,35043:21307,35044:20117,35045:20133,35046:22495,35047:32946,35048:37057,35049:30959,35050:19968,35051:22769,35052:28322,35053:36920,35054:31282,35055:33576,35056:33419,35057:39983,35058:20801,35059:21360,35060:21693,35061:21729,35062:22240,35063:23035,35064:24341,35065:39154,35066:28139,35067:32996,35068:34093,35136:38498,35137:38512,35138:38560,35139:38907,35140:21515,35141:21491,35142:23431,35143:28879,35144:32701,35145:36802,35146:38632,35147:21359,35148:40284,35149:31418,35150:19985,35151:30867,35152:33276,35153:28198,35154:22040,35155:21764,35156:27421,35157:34074,35158:39995,35159:23013,35160:21417,35161:28006,35162:29916,35163:38287,35164:22082,35165:20113,35166:36939,35167:38642,35168:33615,35169:39180,35170:21473,35171:21942,35172:23344,35173:24433,35174:26144,35175:26355,35176:26628,35177:27704,35178:27891,35179:27945,35180:29787,35181:30408,35182:31310,35183:38964,35184:33521,35185:34907,35186:35424,35187:37613,35188:28082,35189:30123,35190:30410,35191:39365,35192:24742,35193:35585,35194:36234,35195:38322,35196:27022,35197:21421,35198:20870,35200:22290,35201:22576,35202:22852,35203:23476,35204:24310,35205:24616,35206:25513,35207:25588,35208:27839,35209:28436,35210:28814,35211:28948,35212:29017,35213:29141,35214:29503,35215:32257,35216:33398,35217:33489,35218:34199,35219:36960,35220:37467,35221:40219,35222:22633,35223:26044,35224:27738,35225:29989,35226:20985,35227:22830,35228:22885,35229:24448,35230:24540,35231:25276,35232:26106,35233:27178,35234:27431,35235:27572,35236:29579,35237:32705,35238:35158,35239:40236,35240:40206,35241:40644,35242:23713,35243:27798,35244:33659,35245:20740,35246:23627,35247:25014,35248:33222,35249:26742,35250:29281,35251:20057,35252:20474,35253:21368,35254:24681,35255:28201,35256:31311,35257:38899,35258:19979,35259:21270,35260:20206,35261:20309,35262:20285,35263:20385,35264:20339,35265:21152,35266:21487,35267:22025,35268:22799,35269:23233,35270:23478,35271:23521,35272:31185,35273:26247,35274:26524,35275:26550,35276:27468,35277:27827,35278:28779,35279:29634,35280:31117,35281:31166,35282:31292,35283:31623,35284:33457,35285:33499,35286:33540,35287:33655,35288:33775,35289:33747,35290:34662,35291:35506,35292:22057,35293:36008,35294:36838,35295:36942,35296:38686,35297:34442,35298:20420,35299:23784,35300:25105,35301:29273,35302:30011,35303:33253,35304:33469,35305:34558,35306:36032,35307:38597,35308:39187,35309:39381,35310:20171,35311:20250,35312:35299,35313:22238,35314:22602,35315:22730,35316:24315,35317:24555,35318:24618,35319:24724,35320:24674,35321:25040,35322:25106,35323:25296,35324:25913,35392:39745,35393:26214,35394:26800,35395:28023,35396:28784,35397:30028,35398:30342,35399:32117,35400:33445,35401:34809,35402:38283,35403:38542,35404:35997,35405:20977,35406:21182,35407:22806,35408:21683,35409:23475,35410:23830,35411:24936,35412:27010,35413:28079,35414:30861,35415:33995,35416:34903,35417:35442,35418:37799,35419:39608,35420:28012,35421:39336,35422:34521,35423:22435,35424:26623,35425:34510,35426:37390,35427:21123,35428:22151,35429:21508,35430:24275,35431:25313,35432:25785,35433:26684,35434:26680,35435:27579,35436:29554,35437:30906,35438:31339,35439:35226,35440:35282,35441:36203,35442:36611,35443:37101,35444:38307,35445:38548,35446:38761,35447:23398,35448:23731,35449:27005,35450:38989,35451:38990,35452:25499,35453:31520,35454:27179,35456:27263,35457:26806,35458:39949,35459:28511,35460:21106,35461:21917,35462:24688,35463:25324,35464:27963,35465:28167,35466:28369,35467:33883,35468:35088,35469:36676,35470:19988,35471:39993,35472:21494,35473:26907,35474:27194,35475:38788,35476:26666,35477:20828,35478:31427,35479:33970,35480:37340,35481:37772,35482:22107,35483:40232,35484:26658,35485:33541,35486:33841,35487:31909,35488:21e3,35489:33477,35490:29926,35491:20094,35492:20355,35493:20896,35494:23506,35495:21002,35496:21208,35497:21223,35498:24059,35499:21914,35500:22570,35501:23014,35502:23436,35503:23448,35504:23515,35505:24178,35506:24185,35507:24739,35508:24863,35509:24931,35510:25022,35511:25563,35512:25954,35513:26577,35514:26707,35515:26874,35516:27454,35517:27475,35518:27735,35519:28450,35520:28567,35521:28485,35522:29872,35523:29976,35524:30435,35525:30475,35526:31487,35527:31649,35528:31777,35529:32233,35530:32566,35531:32752,35532:32925,35533:33382,35534:33694,35535:35251,35536:35532,35537:36011,35538:36996,35539:37969,35540:38291,35541:38289,35542:38306,35543:38501,35544:38867,35545:39208,35546:33304,35547:20024,35548:21547,35549:23736,35550:24012,35551:29609,35552:30284,35553:30524,35554:23721,35555:32747,35556:36107,35557:38593,35558:38929,35559:38996,35560:39e3,35561:20225,35562:20238,35563:21361,35564:21916,35565:22120,35566:22522,35567:22855,35568:23305,35569:23492,35570:23696,35571:24076,35572:24190,35573:24524,35574:25582,35575:26426,35576:26071,35577:26082,35578:26399,35579:26827,35580:26820,35648:27231,35649:24112,35650:27589,35651:27671,35652:27773,35653:30079,35654:31048,35655:23395,35656:31232,35657:32e3,35658:24509,35659:35215,35660:35352,35661:36020,35662:36215,35663:36556,35664:36637,35665:39138,35666:39438,35667:39740,35668:20096,35669:20605,35670:20736,35671:22931,35672:23452,35673:25135,35674:25216,35675:25836,35676:27450,35677:29344,35678:30097,35679:31047,35680:32681,35681:34811,35682:35516,35683:35696,35684:25516,35685:33738,35686:38816,35687:21513,35688:21507,35689:21931,35690:26708,35691:27224,35692:35440,35693:30759,35694:26485,35695:40653,35696:21364,35697:23458,35698:33050,35699:34384,35700:36870,35701:19992,35702:20037,35703:20167,35704:20241,35705:21450,35706:21560,35707:23470,35708:24339,35709:24613,35710:25937,35712:26429,35713:27714,35714:27762,35715:27875,35716:28792,35717:29699,35718:31350,35719:31406,35720:31496,35721:32026,35722:31998,35723:32102,35724:26087,35725:29275,35726:21435,35727:23621,35728:24040,35729:25298,35730:25312,35731:25369,35732:28192,35733:34394,35734:35377,35735:36317,35736:37624,35737:28417,35738:31142,35739:39770,35740:20136,35741:20139,35742:20140,35743:20379,35744:20384,35745:20689,35746:20807,35747:31478,35748:20849,35749:20982,35750:21332,35751:21281,35752:21375,35753:21483,35754:21932,35755:22659,35756:23777,35757:24375,35758:24394,35759:24623,35760:24656,35761:24685,35762:25375,35763:25945,35764:27211,35765:27841,35766:29378,35767:29421,35768:30703,35769:33016,35770:33029,35771:33288,35772:34126,35773:37111,35774:37857,35775:38911,35776:39255,35777:39514,35778:20208,35779:20957,35780:23597,35781:26241,35782:26989,35783:23616,35784:26354,35785:26997,35786:29577,35787:26704,35788:31873,35789:20677,35790:21220,35791:22343,35792:24062,35793:37670,35794:26020,35795:27427,35796:27453,35797:29748,35798:31105,35799:31165,35800:31563,35801:32202,35802:33465,35803:33740,35804:34943,35805:35167,35806:35641,35807:36817,35808:37329,35809:21535,35810:37504,35811:20061,35812:20534,35813:21477,35814:21306,35815:29399,35816:29590,35817:30697,35818:33510,35819:36527,35820:39366,35821:39368,35822:39378,35823:20855,35824:24858,35825:34398,35826:21936,35827:31354,35828:20598,35829:23507,35830:36935,35831:38533,35832:20018,35833:27355,35834:37351,35835:23633,35836:23624,35904:25496,35905:31391,35906:27795,35907:38772,35908:36705,35909:31402,35910:29066,35911:38536,35912:31874,35913:26647,35914:32368,35915:26705,35916:37740,35917:21234,35918:21531,35919:34219,35920:35347,35921:32676,35922:36557,35923:37089,35924:21350,35925:34952,35926:31041,35927:20418,35928:20670,35929:21009,35930:20804,35931:21843,35932:22317,35933:29674,35934:22411,35935:22865,35936:24418,35937:24452,35938:24693,35939:24950,35940:24935,35941:25001,35942:25522,35943:25658,35944:25964,35945:26223,35946:26690,35947:28179,35948:30054,35949:31293,35950:31995,35951:32076,35952:32153,35953:32331,35954:32619,35955:33550,35956:33610,35957:34509,35958:35336,35959:35427,35960:35686,35961:36605,35962:38938,35963:40335,35964:33464,35965:36814,35966:39912,35968:21127,35969:25119,35970:25731,35971:28608,35972:38553,35973:26689,35974:20625,35975:27424,35976:27770,35977:28500,35978:31348,35979:32080,35980:34880,35981:35363,35982:26376,35983:20214,35984:20537,35985:20518,35986:20581,35987:20860,35988:21048,35989:21091,35990:21927,35991:22287,35992:22533,35993:23244,35994:24314,35995:25010,35996:25080,35997:25331,35998:25458,35999:26908,36e3:27177,36001:29309,36002:29356,36003:29486,36004:30740,36005:30831,36006:32121,36007:30476,36008:32937,36009:35211,36010:35609,36011:36066,36012:36562,36013:36963,36014:37749,36015:38522,36016:38997,36017:39443,36018:40568,36019:20803,36020:21407,36021:21427,36022:24187,36023:24358,36024:28187,36025:28304,36026:29572,36027:29694,36028:32067,36029:33335,36030:35328,36031:35578,36032:38480,36033:20046,36034:20491,36035:21476,36036:21628,36037:22266,36038:22993,36039:23396,36040:24049,36041:24235,36042:24359,36043:25144,36044:25925,36045:26543,36046:28246,36047:29392,36048:31946,36049:34996,36050:32929,36051:32993,36052:33776,36053:34382,36054:35463,36055:36328,36056:37431,36057:38599,36058:39015,36059:40723,36060:20116,36061:20114,36062:20237,36063:21320,36064:21577,36065:21566,36066:23087,36067:24460,36068:24481,36069:24735,36070:26791,36071:27278,36072:29786,36073:30849,36074:35486,36075:35492,36076:35703,36077:37264,36078:20062,36079:39881,36080:20132,36081:20348,36082:20399,36083:20505,36084:20502,36085:20809,36086:20844,36087:21151,36088:21177,36089:21246,36090:21402,36091:21475,36092:21521,36160:21518,36161:21897,36162:22353,36163:22434,36164:22909,36165:23380,36166:23389,36167:23439,36168:24037,36169:24039,36170:24055,36171:24184,36172:24195,36173:24218,36174:24247,36175:24344,36176:24658,36177:24908,36178:25239,36179:25304,36180:25511,36181:25915,36182:26114,36183:26179,36184:26356,36185:26477,36186:26657,36187:26775,36188:27083,36189:27743,36190:27946,36191:28009,36192:28207,36193:28317,36194:30002,36195:30343,36196:30828,36197:31295,36198:31968,36199:32005,36200:32024,36201:32094,36202:32177,36203:32789,36204:32771,36205:32943,36206:32945,36207:33108,36208:33167,36209:33322,36210:33618,36211:34892,36212:34913,36213:35611,36214:36002,36215:36092,36216:37066,36217:37237,36218:37489,36219:30783,36220:37628,36221:38308,36222:38477,36224:38917,36225:39321,36226:39640,36227:40251,36228:21083,36229:21163,36230:21495,36231:21512,36232:22741,36233:25335,36234:28640,36235:35946,36236:36703,36237:40633,36238:20811,36239:21051,36240:21578,36241:22269,36242:31296,36243:37239,36244:40288,36245:40658,36246:29508,36247:28425,36248:33136,36249:29969,36250:24573,36251:24794,36252:39592,36253:29403,36254:36796,36255:27492,36256:38915,36257:20170,36258:22256,36259:22372,36260:22718,36261:23130,36262:24680,36263:25031,36264:26127,36265:26118,36266:26681,36267:26801,36268:28151,36269:30165,36270:32058,36271:33390,36272:39746,36273:20123,36274:20304,36275:21449,36276:21766,36277:23919,36278:24038,36279:24046,36280:26619,36281:27801,36282:29811,36283:30722,36284:35408,36285:37782,36286:35039,36287:22352,36288:24231,36289:25387,36290:20661,36291:20652,36292:20877,36293:26368,36294:21705,36295:22622,36296:22971,36297:23472,36298:24425,36299:25165,36300:25505,36301:26685,36302:27507,36303:28168,36304:28797,36305:37319,36306:29312,36307:30741,36308:30758,36309:31085,36310:25998,36311:32048,36312:33756,36313:35009,36314:36617,36315:38555,36316:21092,36317:22312,36318:26448,36319:32618,36320:36001,36321:20916,36322:22338,36323:38442,36324:22586,36325:27018,36326:32948,36327:21682,36328:23822,36329:22524,36330:30869,36331:40442,36332:20316,36333:21066,36334:21643,36335:25662,36336:26152,36337:26388,36338:26613,36339:31364,36340:31574,36341:32034,36342:37679,36343:26716,36344:39853,36345:31545,36346:21273,36347:20874,36348:21047,36416:23519,36417:25334,36418:25774,36419:25830,36420:26413,36421:27578,36422:34217,36423:38609,36424:30352,36425:39894,36426:25420,36427:37638,36428:39851,36429:30399,36430:26194,36431:19977,36432:20632,36433:21442,36434:23665,36435:24808,36436:25746,36437:25955,36438:26719,36439:29158,36440:29642,36441:29987,36442:31639,36443:32386,36444:34453,36445:35715,36446:36059,36447:37240,36448:39184,36449:26028,36450:26283,36451:27531,36452:20181,36453:20180,36454:20282,36455:20351,36456:21050,36457:21496,36458:21490,36459:21987,36460:22235,36461:22763,36462:22987,36463:22985,36464:23039,36465:23376,36466:23629,36467:24066,36468:24107,36469:24535,36470:24605,36471:25351,36472:25903,36473:23388,36474:26031,36475:26045,36476:26088,36477:26525,36478:27490,36480:27515,36481:27663,36482:29509,36483:31049,36484:31169,36485:31992,36486:32025,36487:32043,36488:32930,36489:33026,36490:33267,36491:35222,36492:35422,36493:35433,36494:35430,36495:35468,36496:35566,36497:36039,36498:36060,36499:38604,36500:39164,36501:27503,36502:20107,36503:20284,36504:20365,36505:20816,36506:23383,36507:23546,36508:24904,36509:25345,36510:26178,36511:27425,36512:28363,36513:27835,36514:29246,36515:29885,36516:30164,36517:30913,36518:31034,36519:32780,36520:32819,36521:33258,36522:33940,36523:36766,36524:27728,36525:40575,36526:24335,36527:35672,36528:40235,36529:31482,36530:36600,36531:23437,36532:38635,36533:19971,36534:21489,36535:22519,36536:22833,36537:23241,36538:23460,36539:24713,36540:28287,36541:28422,36542:30142,36543:36074,36544:23455,36545:34048,36546:31712,36547:20594,36548:26612,36549:33437,36550:23649,36551:34122,36552:32286,36553:33294,36554:20889,36555:23556,36556:25448,36557:36198,36558:26012,36559:29038,36560:31038,36561:32023,36562:32773,36563:35613,36564:36554,36565:36974,36566:34503,36567:37034,36568:20511,36569:21242,36570:23610,36571:26451,36572:28796,36573:29237,36574:37196,36575:37320,36576:37675,36577:33509,36578:23490,36579:24369,36580:24825,36581:20027,36582:21462,36583:23432,36584:25163,36585:26417,36586:27530,36587:29417,36588:29664,36589:31278,36590:33131,36591:36259,36592:37202,36593:39318,36594:20754,36595:21463,36596:21610,36597:23551,36598:25480,36599:27193,36600:32172,36601:38656,36602:22234,36603:21454,36604:21608,36672:23447,36673:23601,36674:24030,36675:20462,36676:24833,36677:25342,36678:27954,36679:31168,36680:31179,36681:32066,36682:32333,36683:32722,36684:33261,36685:33311,36686:33936,36687:34886,36688:35186,36689:35728,36690:36468,36691:36655,36692:36913,36693:37195,36694:37228,36695:38598,36696:37276,36697:20160,36698:20303,36699:20805,36700:21313,36701:24467,36702:25102,36703:26580,36704:27713,36705:28171,36706:29539,36707:32294,36708:37325,36709:37507,36710:21460,36711:22809,36712:23487,36713:28113,36714:31069,36715:32302,36716:31899,36717:22654,36718:29087,36719:20986,36720:34899,36721:36848,36722:20426,36723:23803,36724:26149,36725:30636,36726:31459,36727:33308,36728:39423,36729:20934,36730:24490,36731:26092,36732:26991,36733:27529,36734:28147,36736:28310,36737:28516,36738:30462,36739:32020,36740:24033,36741:36981,36742:37255,36743:38918,36744:20966,36745:21021,36746:25152,36747:26257,36748:26329,36749:28186,36750:24246,36751:32210,36752:32626,36753:26360,36754:34223,36755:34295,36756:35576,36757:21161,36758:21465,36759:22899,36760:24207,36761:24464,36762:24661,36763:37604,36764:38500,36765:20663,36766:20767,36767:21213,36768:21280,36769:21319,36770:21484,36771:21736,36772:21830,36773:21809,36774:22039,36775:22888,36776:22974,36777:23100,36778:23477,36779:23558,36780:23567,36781:23569,36782:23578,36783:24196,36784:24202,36785:24288,36786:24432,36787:25215,36788:25220,36789:25307,36790:25484,36791:25463,36792:26119,36793:26124,36794:26157,36795:26230,36796:26494,36797:26786,36798:27167,36799:27189,36800:27836,36801:28040,36802:28169,36803:28248,36804:28988,36805:28966,36806:29031,36807:30151,36808:30465,36809:30813,36810:30977,36811:31077,36812:31216,36813:31456,36814:31505,36815:31911,36816:32057,36817:32918,36818:33750,36819:33931,36820:34121,36821:34909,36822:35059,36823:35359,36824:35388,36825:35412,36826:35443,36827:35937,36828:36062,36829:37284,36830:37478,36831:37758,36832:37912,36833:38556,36834:38808,36835:19978,36836:19976,36837:19998,36838:20055,36839:20887,36840:21104,36841:22478,36842:22580,36843:22732,36844:23330,36845:24120,36846:24773,36847:25854,36848:26465,36849:26454,36850:27972,36851:29366,36852:30067,36853:31331,36854:33976,36855:35698,36856:37304,36857:37664,36858:22065,36859:22516,36860:39166,36928:25325,36929:26893,36930:27542,36931:29165,36932:32340,36933:32887,36934:33394,36935:35302,36936:39135,36937:34645,36938:36785,36939:23611,36940:20280,36941:20449,36942:20405,36943:21767,36944:23072,36945:23517,36946:23529,36947:24515,36948:24910,36949:25391,36950:26032,36951:26187,36952:26862,36953:27035,36954:28024,36955:28145,36956:30003,36957:30137,36958:30495,36959:31070,36960:31206,36961:32051,36962:33251,36963:33455,36964:34218,36965:35242,36966:35386,36967:36523,36968:36763,36969:36914,36970:37341,36971:38663,36972:20154,36973:20161,36974:20995,36975:22645,36976:22764,36977:23563,36978:29978,36979:23613,36980:33102,36981:35338,36982:36805,36983:38499,36984:38765,36985:31525,36986:35535,36987:38920,36988:37218,36989:22259,36990:21416,36992:36887,36993:21561,36994:22402,36995:24101,36996:25512,36997:27700,36998:28810,36999:30561,37e3:31883,37001:32736,37002:34928,37003:36930,37004:37204,37005:37648,37006:37656,37007:38543,37008:29790,37009:39620,37010:23815,37011:23913,37012:25968,37013:26530,37014:36264,37015:38619,37016:25454,37017:26441,37018:26905,37019:33733,37020:38935,37021:38592,37022:35070,37023:28548,37024:25722,37025:23544,37026:19990,37027:28716,37028:30045,37029:26159,37030:20932,37031:21046,37032:21218,37033:22995,37034:24449,37035:24615,37036:25104,37037:25919,37038:25972,37039:26143,37040:26228,37041:26866,37042:26646,37043:27491,37044:28165,37045:29298,37046:29983,37047:30427,37048:31934,37049:32854,37050:22768,37051:35069,37052:35199,37053:35488,37054:35475,37055:35531,37056:36893,37057:37266,37058:38738,37059:38745,37060:25993,37061:31246,37062:33030,37063:38587,37064:24109,37065:24796,37066:25114,37067:26021,37068:26132,37069:26512,37070:30707,37071:31309,37072:31821,37073:32318,37074:33034,37075:36012,37076:36196,37077:36321,37078:36447,37079:30889,37080:20999,37081:25305,37082:25509,37083:25666,37084:25240,37085:35373,37086:31363,37087:31680,37088:35500,37089:38634,37090:32118,37091:33292,37092:34633,37093:20185,37094:20808,37095:21315,37096:21344,37097:23459,37098:23554,37099:23574,37100:24029,37101:25126,37102:25159,37103:25776,37104:26643,37105:26676,37106:27849,37107:27973,37108:27927,37109:26579,37110:28508,37111:29006,37112:29053,37113:26059,37114:31359,37115:31661,37116:32218,37184:32330,37185:32680,37186:33146,37187:33307,37188:33337,37189:34214,37190:35438,37191:36046,37192:36341,37193:36984,37194:36983,37195:37549,37196:37521,37197:38275,37198:39854,37199:21069,37200:21892,37201:28472,37202:28982,37203:20840,37204:31109,37205:32341,37206:33203,37207:31950,37208:22092,37209:22609,37210:23720,37211:25514,37212:26366,37213:26365,37214:26970,37215:29401,37216:30095,37217:30094,37218:30990,37219:31062,37220:31199,37221:31895,37222:32032,37223:32068,37224:34311,37225:35380,37226:38459,37227:36961,37228:40736,37229:20711,37230:21109,37231:21452,37232:21474,37233:20489,37234:21930,37235:22766,37236:22863,37237:29245,37238:23435,37239:23652,37240:21277,37241:24803,37242:24819,37243:25436,37244:25475,37245:25407,37246:25531,37248:25805,37249:26089,37250:26361,37251:24035,37252:27085,37253:27133,37254:28437,37255:29157,37256:20105,37257:30185,37258:30456,37259:31379,37260:31967,37261:32207,37262:32156,37263:32865,37264:33609,37265:33624,37266:33900,37267:33980,37268:34299,37269:35013,37270:36208,37271:36865,37272:36973,37273:37783,37274:38684,37275:39442,37276:20687,37277:22679,37278:24974,37279:33235,37280:34101,37281:36104,37282:36896,37283:20419,37284:20596,37285:21063,37286:21363,37287:24687,37288:25417,37289:26463,37290:28204,37291:36275,37292:36895,37293:20439,37294:23646,37295:36042,37296:26063,37297:32154,37298:21330,37299:34966,37300:20854,37301:25539,37302:23384,37303:23403,37304:23562,37305:25613,37306:26449,37307:36956,37308:20182,37309:22810,37310:22826,37311:27760,37312:35409,37313:21822,37314:22549,37315:22949,37316:24816,37317:25171,37318:26561,37319:33333,37320:26965,37321:38464,37322:39364,37323:39464,37324:20307,37325:22534,37326:23550,37327:32784,37328:23729,37329:24111,37330:24453,37331:24608,37332:24907,37333:25140,37334:26367,37335:27888,37336:28382,37337:32974,37338:33151,37339:33492,37340:34955,37341:36024,37342:36864,37343:36910,37344:38538,37345:40667,37346:39899,37347:20195,37348:21488,37349:22823,37350:31532,37351:37261,37352:38988,37353:40441,37354:28381,37355:28711,37356:21331,37357:21828,37358:23429,37359:25176,37360:25246,37361:25299,37362:27810,37363:28655,37364:29730,37365:35351,37366:37944,37367:28609,37368:35582,37369:33592,37370:20967,37371:34552,37372:21482,37440:21481,37441:20294,37442:36948,37443:36784,37444:22890,37445:33073,37446:24061,37447:31466,37448:36799,37449:26842,37450:35895,37451:29432,37452:40008,37453:27197,37454:35504,37455:20025,37456:21336,37457:22022,37458:22374,37459:25285,37460:25506,37461:26086,37462:27470,37463:28129,37464:28251,37465:28845,37466:30701,37467:31471,37468:31658,37469:32187,37470:32829,37471:32966,37472:34507,37473:35477,37474:37723,37475:22243,37476:22727,37477:24382,37478:26029,37479:26262,37480:27264,37481:27573,37482:30007,37483:35527,37484:20516,37485:30693,37486:22320,37487:24347,37488:24677,37489:26234,37490:27744,37491:30196,37492:31258,37493:32622,37494:33268,37495:34584,37496:36933,37497:39347,37498:31689,37499:30044,37500:31481,37501:31569,37502:33988,37504:36880,37505:31209,37506:31378,37507:33590,37508:23265,37509:30528,37510:20013,37511:20210,37512:23449,37513:24544,37514:25277,37515:26172,37516:26609,37517:27880,37518:34411,37519:34935,37520:35387,37521:37198,37522:37619,37523:39376,37524:27159,37525:28710,37526:29482,37527:33511,37528:33879,37529:36015,37530:19969,37531:20806,37532:20939,37533:21899,37534:23541,37535:24086,37536:24115,37537:24193,37538:24340,37539:24373,37540:24427,37541:24500,37542:25074,37543:25361,37544:26274,37545:26397,37546:28526,37547:29266,37548:30010,37549:30522,37550:32884,37551:33081,37552:33144,37553:34678,37554:35519,37555:35548,37556:36229,37557:36339,37558:37530,37559:38263,37560:38914,37561:40165,37562:21189,37563:25431,37564:30452,37565:26389,37566:27784,37567:29645,37568:36035,37569:37806,37570:38515,37571:27941,37572:22684,37573:26894,37574:27084,37575:36861,37576:37786,37577:30171,37578:36890,37579:22618,37580:26626,37581:25524,37582:27131,37583:20291,37584:28460,37585:26584,37586:36795,37587:34086,37588:32180,37589:37716,37590:26943,37591:28528,37592:22378,37593:22775,37594:23340,37595:32044,37596:29226,37597:21514,37598:37347,37599:40372,37600:20141,37601:20302,37602:20572,37603:20597,37604:21059,37605:35998,37606:21576,37607:22564,37608:23450,37609:24093,37610:24213,37611:24237,37612:24311,37613:24351,37614:24716,37615:25269,37616:25402,37617:25552,37618:26799,37619:27712,37620:30855,37621:31118,37622:31243,37623:32224,37624:33351,37625:35330,37626:35558,37627:36420,37628:36883,37696:37048,37697:37165,37698:37336,37699:40718,37700:27877,37701:25688,37702:25826,37703:25973,37704:28404,37705:30340,37706:31515,37707:36969,37708:37841,37709:28346,37710:21746,37711:24505,37712:25764,37713:36685,37714:36845,37715:37444,37716:20856,37717:22635,37718:22825,37719:23637,37720:24215,37721:28155,37722:32399,37723:29980,37724:36028,37725:36578,37726:39003,37727:28857,37728:20253,37729:27583,37730:28593,37731:3e4,37732:38651,37733:20814,37734:21520,37735:22581,37736:22615,37737:22956,37738:23648,37739:24466,37740:26007,37741:26460,37742:28193,37743:30331,37744:33759,37745:36077,37746:36884,37747:37117,37748:37709,37749:30757,37750:30778,37751:21162,37752:24230,37753:22303,37754:22900,37755:24594,37756:20498,37757:20826,37758:20908,37760:20941,37761:20992,37762:21776,37763:22612,37764:22616,37765:22871,37766:23445,37767:23798,37768:23947,37769:24764,37770:25237,37771:25645,37772:26481,37773:26691,37774:26812,37775:26847,37776:30423,37777:28120,37778:28271,37779:28059,37780:28783,37781:29128,37782:24403,37783:30168,37784:31095,37785:31561,37786:31572,37787:31570,37788:31958,37789:32113,37790:21040,37791:33891,37792:34153,37793:34276,37794:35342,37795:35588,37796:35910,37797:36367,37798:36867,37799:36879,37800:37913,37801:38518,37802:38957,37803:39472,37804:38360,37805:20685,37806:21205,37807:21516,37808:22530,37809:23566,37810:24999,37811:25758,37812:27934,37813:30643,37814:31461,37815:33012,37816:33796,37817:36947,37818:37509,37819:23776,37820:40199,37821:21311,37822:24471,37823:24499,37824:28060,37825:29305,37826:30563,37827:31167,37828:31716,37829:27602,37830:29420,37831:35501,37832:26627,37833:27233,37834:20984,37835:31361,37836:26932,37837:23626,37838:40182,37839:33515,37840:23493,37841:37193,37842:28702,37843:22136,37844:23663,37845:24775,37846:25958,37847:27788,37848:35930,37849:36929,37850:38931,37851:21585,37852:26311,37853:37389,37854:22856,37855:37027,37856:20869,37857:20045,37858:20970,37859:34201,37860:35598,37861:28760,37862:25466,37863:37707,37864:26978,37865:39348,37866:32260,37867:30071,37868:21335,37869:26976,37870:36575,37871:38627,37872:27741,37873:20108,37874:23612,37875:24336,37876:36841,37877:21250,37878:36049,37879:32905,37880:34425,37881:24319,37882:26085,37883:20083,37884:20837,37952:22914,37953:23615,37954:38894,37955:20219,37956:22922,37957:24525,37958:35469,37959:28641,37960:31152,37961:31074,37962:23527,37963:33905,37964:29483,37965:29105,37966:24180,37967:24565,37968:25467,37969:25754,37970:29123,37971:31896,37972:20035,37973:24316,37974:20043,37975:22492,37976:22178,37977:24745,37978:28611,37979:32013,37980:33021,37981:33075,37982:33215,37983:36786,37984:35223,37985:34468,37986:24052,37987:25226,37988:25773,37989:35207,37990:26487,37991:27874,37992:27966,37993:29750,37994:30772,37995:23110,37996:32629,37997:33453,37998:39340,37999:20467,38e3:24259,38001:25309,38002:25490,38003:25943,38004:26479,38005:30403,38006:29260,38007:32972,38008:32954,38009:36649,38010:37197,38011:20493,38012:22521,38013:23186,38014:26757,38016:26995,38017:29028,38018:29437,38019:36023,38020:22770,38021:36064,38022:38506,38023:36889,38024:34687,38025:31204,38026:30695,38027:33833,38028:20271,38029:21093,38030:21338,38031:25293,38032:26575,38033:27850,38034:30333,38035:31636,38036:31893,38037:33334,38038:34180,38039:36843,38040:26333,38041:28448,38042:29190,38043:32283,38044:33707,38045:39361,38046:40614,38047:20989,38048:31665,38049:30834,38050:31672,38051:32903,38052:31560,38053:27368,38054:24161,38055:32908,38056:30033,38057:30048,38058:20843,38059:37474,38060:28300,38061:30330,38062:37271,38063:39658,38064:20240,38065:32624,38066:25244,38067:31567,38068:38309,38069:40169,38070:22138,38071:22617,38072:34532,38073:38588,38074:20276,38075:21028,38076:21322,38077:21453,38078:21467,38079:24070,38080:25644,38081:26001,38082:26495,38083:27710,38084:27726,38085:29256,38086:29359,38087:29677,38088:30036,38089:32321,38090:33324,38091:34281,38092:36009,38093:31684,38094:37318,38095:29033,38096:38930,38097:39151,38098:25405,38099:26217,38100:30058,38101:30436,38102:30928,38103:34115,38104:34542,38105:21290,38106:21329,38107:21542,38108:22915,38109:24199,38110:24444,38111:24754,38112:25161,38113:25209,38114:25259,38115:26e3,38116:27604,38117:27852,38118:30130,38119:30382,38120:30865,38121:31192,38122:32203,38123:32631,38124:32933,38125:34987,38126:35513,38127:36027,38128:36991,38129:38750,38130:39131,38131:27147,38132:31800,38133:20633,38134:23614,38135:24494,38136:26503,38137:27608,38138:29749,38139:30473,38140:32654,38208:40763,38209:26570,38210:31255,38211:21305,38212:30091,38213:39661,38214:24422,38215:33181,38216:33777,38217:32920,38218:24380,38219:24517,38220:30050,38221:31558,38222:36924,38223:26727,38224:23019,38225:23195,38226:32016,38227:30334,38228:35628,38229:20469,38230:24426,38231:27161,38232:27703,38233:28418,38234:29922,38235:31080,38236:34920,38237:35413,38238:35961,38239:24287,38240:25551,38241:30149,38242:31186,38243:33495,38244:37672,38245:37618,38246:33948,38247:34541,38248:39981,38249:21697,38250:24428,38251:25996,38252:27996,38253:28693,38254:36007,38255:36051,38256:38971,38257:25935,38258:29942,38259:19981,38260:20184,38261:22496,38262:22827,38263:23142,38264:23500,38265:20904,38266:24067,38267:24220,38268:24598,38269:25206,38270:25975,38272:26023,38273:26222,38274:28014,38275:29238,38276:31526,38277:33104,38278:33178,38279:33433,38280:35676,38281:36e3,38282:36070,38283:36212,38284:38428,38285:38468,38286:20398,38287:25771,38288:27494,38289:33310,38290:33889,38291:34154,38292:37096,38293:23553,38294:26963,38295:39080,38296:33914,38297:34135,38298:20239,38299:21103,38300:24489,38301:24133,38302:26381,38303:31119,38304:33145,38305:35079,38306:35206,38307:28149,38308:24343,38309:25173,38310:27832,38311:20175,38312:29289,38313:39826,38314:20998,38315:21563,38316:22132,38317:22707,38318:24996,38319:25198,38320:28954,38321:22894,38322:31881,38323:31966,38324:32027,38325:38640,38326:25991,38327:32862,38328:19993,38329:20341,38330:20853,38331:22592,38332:24163,38333:24179,38334:24330,38335:26564,38336:20006,38337:34109,38338:38281,38339:38491,38340:31859,38341:38913,38342:20731,38343:22721,38344:30294,38345:30887,38346:21029,38347:30629,38348:34065,38349:31622,38350:20559,38351:22793,38352:29255,38353:31687,38354:32232,38355:36794,38356:36820,38357:36941,38358:20415,38359:21193,38360:23081,38361:24321,38362:38829,38363:20445,38364:33303,38365:37610,38366:22275,38367:25429,38368:27497,38369:29995,38370:35036,38371:36628,38372:31298,38373:21215,38374:22675,38375:24917,38376:25098,38377:26286,38378:27597,38379:31807,38380:33769,38381:20515,38382:20472,38383:21253,38384:21574,38385:22577,38386:22857,38387:23453,38388:23792,38389:23791,38390:23849,38391:24214,38392:25265,38393:25447,38394:25918,38395:26041,38396:26379,38464:27861,38465:27873,38466:28921,38467:30770,38468:32299,38469:32990,38470:33459,38471:33804,38472:34028,38473:34562,38474:35090,38475:35370,38476:35914,38477:37030,38478:37586,38479:39165,38480:40179,38481:40300,38482:20047,38483:20129,38484:20621,38485:21078,38486:22346,38487:22952,38488:24125,38489:24536,38490:24537,38491:25151,38492:26292,38493:26395,38494:26576,38495:26834,38496:20882,38497:32033,38498:32938,38499:33192,38500:35584,38501:35980,38502:36031,38503:37502,38504:38450,38505:21536,38506:38956,38507:21271,38508:20693,38509:21340,38510:22696,38511:25778,38512:26420,38513:29287,38514:30566,38515:31302,38516:37350,38517:21187,38518:27809,38519:27526,38520:22528,38521:24140,38522:22868,38523:26412,38524:32763,38525:20961,38526:30406,38528:25705,38529:30952,38530:39764,38531:40635,38532:22475,38533:22969,38534:26151,38535:26522,38536:27598,38537:21737,38538:27097,38539:24149,38540:33180,38541:26517,38542:39850,38543:26622,38544:40018,38545:26717,38546:20134,38547:20451,38548:21448,38549:25273,38550:26411,38551:27819,38552:36804,38553:20397,38554:32365,38555:40639,38556:19975,38557:24930,38558:28288,38559:28459,38560:34067,38561:21619,38562:26410,38563:39749,38564:24051,38565:31637,38566:23724,38567:23494,38568:34588,38569:28234,38570:34001,38571:31252,38572:33032,38573:22937,38574:31885,38575:27665,38576:30496,38577:21209,38578:22818,38579:28961,38580:29279,38581:30683,38582:38695,38583:40289,38584:26891,38585:23167,38586:23064,38587:20901,38588:21517,38589:21629,38590:26126,38591:30431,38592:36855,38593:37528,38594:40180,38595:23018,38596:29277,38597:28357,38598:20813,38599:26825,38600:32191,38601:32236,38602:38754,38603:40634,38604:25720,38605:27169,38606:33538,38607:22916,38608:23391,38609:27611,38610:29467,38611:30450,38612:32178,38613:32791,38614:33945,38615:20786,38616:26408,38617:40665,38618:30446,38619:26466,38620:21247,38621:39173,38622:23588,38623:25147,38624:31870,38625:36016,38626:21839,38627:24758,38628:32011,38629:38272,38630:21249,38631:20063,38632:20918,38633:22812,38634:29242,38635:32822,38636:37326,38637:24357,38638:30690,38639:21380,38640:24441,38641:32004,38642:34220,38643:35379,38644:36493,38645:38742,38646:26611,38647:34222,38648:37971,38649:24841,38650:24840,38651:27833,38652:30290,38720:35565,38721:36664,38722:21807,38723:20305,38724:20778,38725:21191,38726:21451,38727:23461,38728:24189,38729:24736,38730:24962,38731:25558,38732:26377,38733:26586,38734:28263,38735:28044,38736:29494,38737:29495,38738:30001,38739:31056,38740:35029,38741:35480,38742:36938,38743:37009,38744:37109,38745:38596,38746:34701,38747:22805,38748:20104,38749:20313,38750:19982,38751:35465,38752:36671,38753:38928,38754:20653,38755:24188,38756:22934,38757:23481,38758:24248,38759:25562,38760:25594,38761:25793,38762:26332,38763:26954,38764:27096,38765:27915,38766:28342,38767:29076,38768:29992,38769:31407,38770:32650,38771:32768,38772:33865,38773:33993,38774:35201,38775:35617,38776:36362,38777:36965,38778:38525,38779:39178,38780:24958,38781:25233,38782:27442,38784:27779,38785:28020,38786:32716,38787:32764,38788:28096,38789:32645,38790:34746,38791:35064,38792:26469,38793:33713,38794:38972,38795:38647,38796:27931,38797:32097,38798:33853,38799:37226,38800:20081,38801:21365,38802:23888,38803:27396,38804:28651,38805:34253,38806:34349,38807:35239,38808:21033,38809:21519,38810:23653,38811:26446,38812:26792,38813:29702,38814:29827,38815:30178,38816:35023,38817:35041,38818:37324,38819:38626,38820:38520,38821:24459,38822:29575,38823:31435,38824:33870,38825:25504,38826:30053,38827:21129,38828:27969,38829:28316,38830:29705,38831:30041,38832:30827,38833:31890,38834:38534,38835:31452,38836:40845,38837:20406,38838:24942,38839:26053,38840:34396,38841:20102,38842:20142,38843:20698,38844:20001,38845:20940,38846:23534,38847:26009,38848:26753,38849:28092,38850:29471,38851:30274,38852:30637,38853:31260,38854:31975,38855:33391,38856:35538,38857:36988,38858:37327,38859:38517,38860:38936,38861:21147,38862:32209,38863:20523,38864:21400,38865:26519,38866:28107,38867:29136,38868:29747,38869:33256,38870:36650,38871:38563,38872:40023,38873:40607,38874:29792,38875:22593,38876:28057,38877:32047,38878:39006,38879:20196,38880:20278,38881:20363,38882:20919,38883:21169,38884:23994,38885:24604,38886:29618,38887:31036,38888:33491,38889:37428,38890:38583,38891:38646,38892:38666,38893:40599,38894:40802,38895:26278,38896:27508,38897:21015,38898:21155,38899:28872,38900:35010,38901:24265,38902:24651,38903:24976,38904:28451,38905:29001,38906:31806,38907:32244,38908:32879,38976:34030,38977:36899,38978:37676,38979:21570,38980:39791,38981:27347,38982:28809,38983:36034,38984:36335,38985:38706,38986:21172,38987:23105,38988:24266,38989:24324,38990:26391,38991:27004,38992:27028,38993:28010,38994:28431,38995:29282,38996:29436,38997:31725,38998:32769,38999:32894,39e3:34635,39001:37070,39002:20845,39003:40595,39004:31108,39005:32907,39006:37682,39007:35542,39008:20525,39009:21644,39010:35441,39011:27498,39012:36036,39013:33031,39014:24785,39015:26528,39016:40434,39017:20121,39018:20120,39019:39952,39020:35435,39021:34241,39022:34152,39023:26880,39024:28286,39025:30871,39026:33109,39071:24332,39072:19984,39073:19989,39074:20010,39075:20017,39076:20022,39077:20028,39078:20031,39079:20034,39080:20054,39081:20056,39082:20098,39083:20101,39084:35947,39085:20106,39086:33298,39087:24333,39088:20110,39089:20126,39090:20127,39091:20128,39092:20130,39093:20144,39094:20147,39095:20150,39096:20174,39097:20173,39098:20164,39099:20166,39100:20162,39101:20183,39102:20190,39103:20205,39104:20191,39105:20215,39106:20233,39107:20314,39108:20272,39109:20315,39110:20317,39111:20311,39112:20295,39113:20342,39114:20360,39115:20367,39116:20376,39117:20347,39118:20329,39119:20336,39120:20369,39121:20335,39122:20358,39123:20374,39124:20760,39125:20436,39126:20447,39127:20430,39128:20440,39129:20443,39130:20433,39131:20442,39132:20432,39133:20452,39134:20453,39135:20506,39136:20520,39137:20500,39138:20522,39139:20517,39140:20485,39141:20252,39142:20470,39143:20513,39144:20521,39145:20524,39146:20478,39147:20463,39148:20497,39149:20486,39150:20547,39151:20551,39152:26371,39153:20565,39154:20560,39155:20552,39156:20570,39157:20566,39158:20588,39159:20600,39160:20608,39161:20634,39162:20613,39163:20660,39164:20658,39232:20681,39233:20682,39234:20659,39235:20674,39236:20694,39237:20702,39238:20709,39239:20717,39240:20707,39241:20718,39242:20729,39243:20725,39244:20745,39245:20737,39246:20738,39247:20758,39248:20757,39249:20756,39250:20762,39251:20769,39252:20794,39253:20791,39254:20796,39255:20795,39256:20799,39257:20800,39258:20818,39259:20812,39260:20820,39261:20834,39262:31480,39263:20841,39264:20842,39265:20846,39266:20864,39267:20866,39268:22232,39269:20876,39270:20873,39271:20879,39272:20881,39273:20883,39274:20885,39275:20886,39276:20900,39277:20902,39278:20898,39279:20905,39280:20906,39281:20907,39282:20915,39283:20913,39284:20914,39285:20912,39286:20917,39287:20925,39288:20933,39289:20937,39290:20955,39291:20960,39292:34389,39293:20969,39294:20973,39296:20976,39297:20981,39298:20990,39299:20996,39300:21003,39301:21012,39302:21006,39303:21031,39304:21034,39305:21038,39306:21043,39307:21049,39308:21071,39309:21060,39310:21067,39311:21068,39312:21086,39313:21076,39314:21098,39315:21108,39316:21097,39317:21107,39318:21119,39319:21117,39320:21133,39321:21140,39322:21138,39323:21105,39324:21128,39325:21137,39326:36776,39327:36775,39328:21164,39329:21165,39330:21180,39331:21173,39332:21185,39333:21197,39334:21207,39335:21214,39336:21219,39337:21222,39338:39149,39339:21216,39340:21235,39341:21237,39342:21240,39343:21241,39344:21254,39345:21256,39346:30008,39347:21261,39348:21264,39349:21263,39350:21269,39351:21274,39352:21283,39353:21295,39354:21297,39355:21299,39356:21304,39357:21312,39358:21318,39359:21317,39360:19991,39361:21321,39362:21325,39363:20950,39364:21342,39365:21353,39366:21358,39367:22808,39368:21371,39369:21367,39370:21378,39371:21398,39372:21408,39373:21414,39374:21413,39375:21422,39376:21424,39377:21430,39378:21443,39379:31762,39380:38617,39381:21471,39382:26364,39383:29166,39384:21486,39385:21480,39386:21485,39387:21498,39388:21505,39389:21565,39390:21568,39391:21548,39392:21549,39393:21564,39394:21550,39395:21558,39396:21545,39397:21533,39398:21582,39399:21647,39400:21621,39401:21646,39402:21599,39403:21617,39404:21623,39405:21616,39406:21650,39407:21627,39408:21632,39409:21622,39410:21636,39411:21648,39412:21638,39413:21703,39414:21666,39415:21688,39416:21669,39417:21676,39418:21700,39419:21704,39420:21672,39488:21675,39489:21698,39490:21668,39491:21694,39492:21692,39493:21720,39494:21733,39495:21734,39496:21775,39497:21780,39498:21757,39499:21742,39500:21741,39501:21754,39502:21730,39503:21817,39504:21824,39505:21859,39506:21836,39507:21806,39508:21852,39509:21829,39510:21846,39511:21847,39512:21816,39513:21811,39514:21853,39515:21913,39516:21888,39517:21679,39518:21898,39519:21919,39520:21883,39521:21886,39522:21912,39523:21918,39524:21934,39525:21884,39526:21891,39527:21929,39528:21895,39529:21928,39530:21978,39531:21957,39532:21983,39533:21956,39534:21980,39535:21988,39536:21972,39537:22036,39538:22007,39539:22038,39540:22014,39541:22013,39542:22043,39543:22009,39544:22094,39545:22096,39546:29151,39547:22068,39548:22070,39549:22066,39550:22072,39552:22123,39553:22116,39554:22063,39555:22124,39556:22122,39557:22150,39558:22144,39559:22154,39560:22176,39561:22164,39562:22159,39563:22181,39564:22190,39565:22198,39566:22196,39567:22210,39568:22204,39569:22209,39570:22211,39571:22208,39572:22216,39573:22222,39574:22225,39575:22227,39576:22231,39577:22254,39578:22265,39579:22272,39580:22271,39581:22276,39582:22281,39583:22280,39584:22283,39585:22285,39586:22291,39587:22296,39588:22294,39589:21959,39590:22300,39591:22310,39592:22327,39593:22328,39594:22350,39595:22331,39596:22336,39597:22351,39598:22377,39599:22464,39600:22408,39601:22369,39602:22399,39603:22409,39604:22419,39605:22432,39606:22451,39607:22436,39608:22442,39609:22448,39610:22467,39611:22470,39612:22484,39613:22482,39614:22483,39615:22538,39616:22486,39617:22499,39618:22539,39619:22553,39620:22557,39621:22642,39622:22561,39623:22626,39624:22603,39625:22640,39626:27584,39627:22610,39628:22589,39629:22649,39630:22661,39631:22713,39632:22687,39633:22699,39634:22714,39635:22750,39636:22715,39637:22712,39638:22702,39639:22725,39640:22739,39641:22737,39642:22743,39643:22745,39644:22744,39645:22757,39646:22748,39647:22756,39648:22751,39649:22767,39650:22778,39651:22777,39652:22779,39653:22780,39654:22781,39655:22786,39656:22794,39657:22800,39658:22811,39659:26790,39660:22821,39661:22828,39662:22829,39663:22834,39664:22840,39665:22846,39666:31442,39667:22869,39668:22864,39669:22862,39670:22874,39671:22872,39672:22882,39673:22880,39674:22887,39675:22892,39676:22889,39744:22904,39745:22913,39746:22941,39747:20318,39748:20395,39749:22947,39750:22962,39751:22982,39752:23016,39753:23004,39754:22925,39755:23001,39756:23002,39757:23077,39758:23071,39759:23057,39760:23068,39761:23049,39762:23066,39763:23104,39764:23148,39765:23113,39766:23093,39767:23094,39768:23138,39769:23146,39770:23194,39771:23228,39772:23230,39773:23243,39774:23234,39775:23229,39776:23267,39777:23255,39778:23270,39779:23273,39780:23254,39781:23290,39782:23291,39783:23308,39784:23307,39785:23318,39786:23346,39787:23248,39788:23338,39789:23350,39790:23358,39791:23363,39792:23365,39793:23360,39794:23377,39795:23381,39796:23386,39797:23387,39798:23397,39799:23401,39800:23408,39801:23411,39802:23413,39803:23416,39804:25992,39805:23418,39806:23424,39808:23427,39809:23462,39810:23480,39811:23491,39812:23495,39813:23497,39814:23508,39815:23504,39816:23524,39817:23526,39818:23522,39819:23518,39820:23525,39821:23531,39822:23536,39823:23542,39824:23539,39825:23557,39826:23559,39827:23560,39828:23565,39829:23571,39830:23584,39831:23586,39832:23592,39833:23608,39834:23609,39835:23617,39836:23622,39837:23630,39838:23635,39839:23632,39840:23631,39841:23409,39842:23660,39843:23662,39844:20066,39845:23670,39846:23673,39847:23692,39848:23697,39849:23700,39850:22939,39851:23723,39852:23739,39853:23734,39854:23740,39855:23735,39856:23749,39857:23742,39858:23751,39859:23769,39860:23785,39861:23805,39862:23802,39863:23789,39864:23948,39865:23786,39866:23819,39867:23829,39868:23831,39869:23900,39870:23839,39871:23835,39872:23825,39873:23828,39874:23842,39875:23834,39876:23833,39877:23832,39878:23884,39879:23890,39880:23886,39881:23883,39882:23916,39883:23923,39884:23926,39885:23943,39886:23940,39887:23938,39888:23970,39889:23965,39890:23980,39891:23982,39892:23997,39893:23952,39894:23991,39895:23996,39896:24009,39897:24013,39898:24019,39899:24018,39900:24022,39901:24027,39902:24043,39903:24050,39904:24053,39905:24075,39906:24090,39907:24089,39908:24081,39909:24091,39910:24118,39911:24119,39912:24132,39913:24131,39914:24128,39915:24142,39916:24151,39917:24148,39918:24159,39919:24162,39920:24164,39921:24135,39922:24181,39923:24182,39924:24186,39925:40636,39926:24191,39927:24224,39928:24257,39929:24258,39930:24264,39931:24272,39932:24271,4e4:24278,40001:24291,40002:24285,40003:24282,40004:24283,40005:24290,40006:24289,40007:24296,40008:24297,40009:24300,40010:24305,40011:24307,40012:24304,40013:24308,40014:24312,40015:24318,40016:24323,40017:24329,40018:24413,40019:24412,40020:24331,40021:24337,40022:24342,40023:24361,40024:24365,40025:24376,40026:24385,40027:24392,40028:24396,40029:24398,40030:24367,40031:24401,40032:24406,40033:24407,40034:24409,40035:24417,40036:24429,40037:24435,40038:24439,40039:24451,40040:24450,40041:24447,40042:24458,40043:24456,40044:24465,40045:24455,40046:24478,40047:24473,40048:24472,40049:24480,40050:24488,40051:24493,40052:24508,40053:24534,40054:24571,40055:24548,40056:24568,40057:24561,40058:24541,40059:24755,40060:24575,40061:24609,40062:24672,40064:24601,40065:24592,40066:24617,40067:24590,40068:24625,40069:24603,40070:24597,40071:24619,40072:24614,40073:24591,40074:24634,40075:24666,40076:24641,40077:24682,40078:24695,40079:24671,40080:24650,40081:24646,40082:24653,40083:24675,40084:24643,40085:24676,40086:24642,40087:24684,40088:24683,40089:24665,40090:24705,40091:24717,40092:24807,40093:24707,40094:24730,40095:24708,40096:24731,40097:24726,40098:24727,40099:24722,40100:24743,40101:24715,40102:24801,40103:24760,40104:24800,40105:24787,40106:24756,40107:24560,40108:24765,40109:24774,40110:24757,40111:24792,40112:24909,40113:24853,40114:24838,40115:24822,40116:24823,40117:24832,40118:24820,40119:24826,40120:24835,40121:24865,40122:24827,40123:24817,40124:24845,40125:24846,40126:24903,40127:24894,40128:24872,40129:24871,40130:24906,40131:24895,40132:24892,40133:24876,40134:24884,40135:24893,40136:24898,40137:24900,40138:24947,40139:24951,40140:24920,40141:24921,40142:24922,40143:24939,40144:24948,40145:24943,40146:24933,40147:24945,40148:24927,40149:24925,40150:24915,40151:24949,40152:24985,40153:24982,40154:24967,40155:25004,40156:24980,40157:24986,40158:24970,40159:24977,40160:25003,40161:25006,40162:25036,40163:25034,40164:25033,40165:25079,40166:25032,40167:25027,40168:25030,40169:25018,40170:25035,40171:32633,40172:25037,40173:25062,40174:25059,40175:25078,40176:25082,40177:25076,40178:25087,40179:25085,40180:25084,40181:25086,40182:25088,40183:25096,40184:25097,40185:25101,40186:25100,40187:25108,40188:25115,40256:25118,40257:25121,40258:25130,40259:25134,40260:25136,40261:25138,40262:25139,40263:25153,40264:25166,40265:25182,40266:25187,40267:25179,40268:25184,40269:25192,40270:25212,40271:25218,40272:25225,40273:25214,40274:25234,40275:25235,40276:25238,40277:25300,40278:25219,40279:25236,40280:25303,40281:25297,40282:25275,40283:25295,40284:25343,40285:25286,40286:25812,40287:25288,40288:25308,40289:25292,40290:25290,40291:25282,40292:25287,40293:25243,40294:25289,40295:25356,40296:25326,40297:25329,40298:25383,40299:25346,40300:25352,40301:25327,40302:25333,40303:25424,40304:25406,40305:25421,40306:25628,40307:25423,40308:25494,40309:25486,40310:25472,40311:25515,40312:25462,40313:25507,40314:25487,40315:25481,40316:25503,40317:25525,40318:25451,40320:25449,40321:25534,40322:25577,40323:25536,40324:25542,40325:25571,40326:25545,40327:25554,40328:25590,40329:25540,40330:25622,40331:25652,40332:25606,40333:25619,40334:25638,40335:25654,40336:25885,40337:25623,40338:25640,40339:25615,40340:25703,40341:25711,40342:25718,40343:25678,40344:25898,40345:25749,40346:25747,40347:25765,40348:25769,40349:25736,40350:25788,40351:25818,40352:25810,40353:25797,40354:25799,40355:25787,40356:25816,40357:25794,40358:25841,40359:25831,40360:33289,40361:25824,40362:25825,40363:25260,40364:25827,40365:25839,40366:25900,40367:25846,40368:25844,40369:25842,40370:25850,40371:25856,40372:25853,40373:25880,40374:25884,40375:25861,40376:25892,40377:25891,40378:25899,40379:25908,40380:25909,40381:25911,40382:25910,40383:25912,40384:30027,40385:25928,40386:25942,40387:25941,40388:25933,40389:25944,40390:25950,40391:25949,40392:25970,40393:25976,40394:25986,40395:25987,40396:35722,40397:26011,40398:26015,40399:26027,40400:26039,40401:26051,40402:26054,40403:26049,40404:26052,40405:26060,40406:26066,40407:26075,40408:26073,40409:26080,40410:26081,40411:26097,40412:26482,40413:26122,40414:26115,40415:26107,40416:26483,40417:26165,40418:26166,40419:26164,40420:26140,40421:26191,40422:26180,40423:26185,40424:26177,40425:26206,40426:26205,40427:26212,40428:26215,40429:26216,40430:26207,40431:26210,40432:26224,40433:26243,40434:26248,40435:26254,40436:26249,40437:26244,40438:26264,40439:26269,40440:26305,40441:26297,40442:26313,40443:26302,40444:26300,40512:26308,40513:26296,40514:26326,40515:26330,40516:26336,40517:26175,40518:26342,40519:26345,40520:26352,40521:26357,40522:26359,40523:26383,40524:26390,40525:26398,40526:26406,40527:26407,40528:38712,40529:26414,40530:26431,40531:26422,40532:26433,40533:26424,40534:26423,40535:26438,40536:26462,40537:26464,40538:26457,40539:26467,40540:26468,40541:26505,40542:26480,40543:26537,40544:26492,40545:26474,40546:26508,40547:26507,40548:26534,40549:26529,40550:26501,40551:26551,40552:26607,40553:26548,40554:26604,40555:26547,40556:26601,40557:26552,40558:26596,40559:26590,40560:26589,40561:26594,40562:26606,40563:26553,40564:26574,40565:26566,40566:26599,40567:27292,40568:26654,40569:26694,40570:26665,40571:26688,40572:26701,40573:26674,40574:26702,40576:26803,40577:26667,40578:26713,40579:26723,40580:26743,40581:26751,40582:26783,40583:26767,40584:26797,40585:26772,40586:26781,40587:26779,40588:26755,40589:27310,40590:26809,40591:26740,40592:26805,40593:26784,40594:26810,40595:26895,40596:26765,40597:26750,40598:26881,40599:26826,40600:26888,40601:26840,40602:26914,40603:26918,40604:26849,40605:26892,40606:26829,40607:26836,40608:26855,40609:26837,40610:26934,40611:26898,40612:26884,40613:26839,40614:26851,40615:26917,40616:26873,40617:26848,40618:26863,40619:26920,40620:26922,40621:26906,40622:26915,40623:26913,40624:26822,40625:27001,40626:26999,40627:26972,40628:27e3,40629:26987,40630:26964,40631:27006,40632:26990,40633:26937,40634:26996,40635:26941,40636:26969,40637:26928,40638:26977,40639:26974,40640:26973,40641:27009,40642:26986,40643:27058,40644:27054,40645:27088,40646:27071,40647:27073,40648:27091,40649:27070,40650:27086,40651:23528,40652:27082,40653:27101,40654:27067,40655:27075,40656:27047,40657:27182,40658:27025,40659:27040,40660:27036,40661:27029,40662:27060,40663:27102,40664:27112,40665:27138,40666:27163,40667:27135,40668:27402,40669:27129,40670:27122,40671:27111,40672:27141,40673:27057,40674:27166,40675:27117,40676:27156,40677:27115,40678:27146,40679:27154,40680:27329,40681:27171,40682:27155,40683:27204,40684:27148,40685:27250,40686:27190,40687:27256,40688:27207,40689:27234,40690:27225,40691:27238,40692:27208,40693:27192,40694:27170,40695:27280,40696:27277,40697:27296,40698:27268,40699:27298,40700:27299,40768:27287,40769:34327,40770:27323,40771:27331,40772:27330,40773:27320,40774:27315,40775:27308,40776:27358,40777:27345,40778:27359,40779:27306,40780:27354,40781:27370,40782:27387,40783:27397,40784:34326,40785:27386,40786:27410,40787:27414,40788:39729,40789:27423,40790:27448,40791:27447,40792:30428,40793:27449,40794:39150,40795:27463,40796:27459,40797:27465,40798:27472,40799:27481,40800:27476,40801:27483,40802:27487,40803:27489,40804:27512,40805:27513,40806:27519,40807:27520,40808:27524,40809:27523,40810:27533,40811:27544,40812:27541,40813:27550,40814:27556,40815:27562,40816:27563,40817:27567,40818:27570,40819:27569,40820:27571,40821:27575,40822:27580,40823:27590,40824:27595,40825:27603,40826:27615,40827:27628,40828:27627,40829:27635,40830:27631,40832:40638,40833:27656,40834:27667,40835:27668,40836:27675,40837:27684,40838:27683,40839:27742,40840:27733,40841:27746,40842:27754,40843:27778,40844:27789,40845:27802,40846:27777,40847:27803,40848:27774,40849:27752,40850:27763,40851:27794,40852:27792,40853:27844,40854:27889,40855:27859,40856:27837,40857:27863,40858:27845,40859:27869,40860:27822,40861:27825,40862:27838,40863:27834,40864:27867,40865:27887,40866:27865,40867:27882,40868:27935,40869:34893,40870:27958,40871:27947,40872:27965,40873:27960,40874:27929,40875:27957,40876:27955,40877:27922,40878:27916,40879:28003,40880:28051,40881:28004,40882:27994,40883:28025,40884:27993,40885:28046,40886:28053,40887:28644,40888:28037,40889:28153,40890:28181,40891:28170,40892:28085,40893:28103,40894:28134,40895:28088,40896:28102,40897:28140,40898:28126,40899:28108,40900:28136,40901:28114,40902:28101,40903:28154,40904:28121,40905:28132,40906:28117,40907:28138,40908:28142,40909:28205,40910:28270,40911:28206,40912:28185,40913:28274,40914:28255,40915:28222,40916:28195,40917:28267,40918:28203,40919:28278,40920:28237,40921:28191,40922:28227,40923:28218,40924:28238,40925:28196,40926:28415,40927:28189,40928:28216,40929:28290,40930:28330,40931:28312,40932:28361,40933:28343,40934:28371,40935:28349,40936:28335,40937:28356,40938:28338,40939:28372,40940:28373,40941:28303,40942:28325,40943:28354,40944:28319,40945:28481,40946:28433,40947:28748,40948:28396,40949:28408,40950:28414,40951:28479,40952:28402,40953:28465,40954:28399,40955:28466,40956:28364,161:65377,162:65378,163:65379,164:65380,165:65381,166:65382,167:65383,168:65384,169:65385,170:65386,171:65387,172:65388,173:65389,174:65390,175:65391,176:65392,177:65393,178:65394,179:65395,180:65396,181:65397,182:65398,183:65399,184:65400,185:65401,186:65402,187:65403,188:65404,189:65405,190:65406,191:65407,192:65408,193:65409,194:65410,195:65411,196:65412,197:65413,198:65414,199:65415,200:65416,201:65417,202:65418,203:65419,204:65420,205:65421,206:65422,207:65423,208:65424,209:65425,210:65426,211:65427,212:65428,213:65429,214:65430,215:65431,216:65432,217:65433,218:65434,219:65435,220:65436,221:65437,222:65438,223:65439,57408:28478,57409:28435,57410:28407,57411:28550,57412:28538,57413:28536,57414:28545,57415:28544,57416:28527,57417:28507,57418:28659,57419:28525,57420:28546,57421:28540,57422:28504,57423:28558,57424:28561,57425:28610,57426:28518,57427:28595,57428:28579,57429:28577,57430:28580,57431:28601,57432:28614,57433:28586,57434:28639,57435:28629,57436:28652,57437:28628,57438:28632,57439:28657,57440:28654,57441:28635,57442:28681,57443:28683,57444:28666,57445:28689,57446:28673,57447:28687,57448:28670,57449:28699,57450:28698,57451:28532,57452:28701,57453:28696,57454:28703,57455:28720,57456:28734,57457:28722,57458:28753,57459:28771,57460:28825,57461:28818,57462:28847,57463:28913,57464:28844,57465:28856,57466:28851,57467:28846,57468:28895,57469:28875,57470:28893,57472:28889,57473:28937,57474:28925,57475:28956,57476:28953,57477:29029,57478:29013,57479:29064,57480:29030,57481:29026,57482:29004,57483:29014,57484:29036,57485:29071,57486:29179,57487:29060,57488:29077,57489:29096,57490:29100,57491:29143,57492:29113,57493:29118,57494:29138,57495:29129,57496:29140,57497:29134,57498:29152,57499:29164,57500:29159,57501:29173,57502:29180,57503:29177,57504:29183,57505:29197,57506:29200,57507:29211,57508:29224,57509:29229,57510:29228,57511:29232,57512:29234,57513:29243,57514:29244,57515:29247,57516:29248,57517:29254,57518:29259,57519:29272,57520:29300,57521:29310,57522:29314,57523:29313,57524:29319,57525:29330,57526:29334,57527:29346,57528:29351,57529:29369,57530:29362,57531:29379,57532:29382,57533:29380,57534:29390,57535:29394,57536:29410,57537:29408,57538:29409,57539:29433,57540:29431,57541:20495,57542:29463,57543:29450,57544:29468,57545:29462,57546:29469,57547:29492,57548:29487,57549:29481,57550:29477,57551:29502,57552:29518,57553:29519,57554:40664,57555:29527,57556:29546,57557:29544,57558:29552,57559:29560,57560:29557,57561:29563,57562:29562,57563:29640,57564:29619,57565:29646,57566:29627,57567:29632,57568:29669,57569:29678,57570:29662,57571:29858,57572:29701,57573:29807,57574:29733,57575:29688,57576:29746,57577:29754,57578:29781,57579:29759,57580:29791,57581:29785,57582:29761,57583:29788,57584:29801,57585:29808,57586:29795,57587:29802,57588:29814,57589:29822,57590:29835,57591:29854,57592:29863,57593:29898,57594:29903,57595:29908,57596:29681,57664:29920,57665:29923,57666:29927,57667:29929,57668:29934,57669:29938,57670:29936,57671:29937,57672:29944,57673:29943,57674:29956,57675:29955,57676:29957,57677:29964,57678:29966,57679:29965,57680:29973,57681:29971,57682:29982,57683:29990,57684:29996,57685:30012,57686:30020,57687:30029,57688:30026,57689:30025,57690:30043,57691:30022,57692:30042,57693:30057,57694:30052,57695:30055,57696:30059,57697:30061,57698:30072,57699:30070,57700:30086,57701:30087,57702:30068,57703:30090,57704:30089,57705:30082,57706:30100,57707:30106,57708:30109,57709:30117,57710:30115,57711:30146,57712:30131,57713:30147,57714:30133,57715:30141,57716:30136,57717:30140,57718:30129,57719:30157,57720:30154,57721:30162,57722:30169,57723:30179,57724:30174,57725:30206,57726:30207,57728:30204,57729:30209,57730:30192,57731:30202,57732:30194,57733:30195,57734:30219,57735:30221,57736:30217,57737:30239,57738:30247,57739:30240,57740:30241,57741:30242,57742:30244,57743:30260,57744:30256,57745:30267,57746:30279,57747:30280,57748:30278,57749:30300,57750:30296,57751:30305,57752:30306,57753:30312,57754:30313,57755:30314,57756:30311,57757:30316,57758:30320,57759:30322,57760:30326,57761:30328,57762:30332,57763:30336,57764:30339,57765:30344,57766:30347,57767:30350,57768:30358,57769:30355,57770:30361,57771:30362,57772:30384,57773:30388,57774:30392,57775:30393,57776:30394,57777:30402,57778:30413,57779:30422,57780:30418,57781:30430,57782:30433,57783:30437,57784:30439,57785:30442,57786:34351,57787:30459,57788:30472,57789:30471,57790:30468,57791:30505,57792:30500,57793:30494,57794:30501,57795:30502,57796:30491,57797:30519,57798:30520,57799:30535,57800:30554,57801:30568,57802:30571,57803:30555,57804:30565,57805:30591,57806:30590,57807:30585,57808:30606,57809:30603,57810:30609,57811:30624,57812:30622,57813:30640,57814:30646,57815:30649,57816:30655,57817:30652,57818:30653,57819:30651,57820:30663,57821:30669,57822:30679,57823:30682,57824:30684,57825:30691,57826:30702,57827:30716,57828:30732,57829:30738,57830:31014,57831:30752,57832:31018,57833:30789,57834:30862,57835:30836,57836:30854,57837:30844,57838:30874,57839:30860,57840:30883,57841:30901,57842:30890,57843:30895,57844:30929,57845:30918,57846:30923,57847:30932,57848:30910,57849:30908,57850:30917,57851:30922,57852:30956,57920:30951,57921:30938,57922:30973,57923:30964,57924:30983,57925:30994,57926:30993,57927:31001,57928:31020,57929:31019,57930:31040,57931:31072,57932:31063,57933:31071,57934:31066,57935:31061,57936:31059,57937:31098,57938:31103,57939:31114,57940:31133,57941:31143,57942:40779,57943:31146,57944:31150,57945:31155,57946:31161,57947:31162,57948:31177,57949:31189,57950:31207,57951:31212,57952:31201,57953:31203,57954:31240,57955:31245,57956:31256,57957:31257,57958:31264,57959:31263,57960:31104,57961:31281,57962:31291,57963:31294,57964:31287,57965:31299,57966:31319,57967:31305,57968:31329,57969:31330,57970:31337,57971:40861,57972:31344,57973:31353,57974:31357,57975:31368,57976:31383,57977:31381,57978:31384,57979:31382,57980:31401,57981:31432,57982:31408,57984:31414,57985:31429,57986:31428,57987:31423,57988:36995,57989:31431,57990:31434,57991:31437,57992:31439,57993:31445,57994:31443,57995:31449,57996:31450,57997:31453,57998:31457,57999:31458,58e3:31462,58001:31469,58002:31472,58003:31490,58004:31503,58005:31498,58006:31494,58007:31539,58008:31512,58009:31513,58010:31518,58011:31541,58012:31528,58013:31542,58014:31568,58015:31610,58016:31492,58017:31565,58018:31499,58019:31564,58020:31557,58021:31605,58022:31589,58023:31604,58024:31591,58025:31600,58026:31601,58027:31596,58028:31598,58029:31645,58030:31640,58031:31647,58032:31629,58033:31644,58034:31642,58035:31627,58036:31634,58037:31631,58038:31581,58039:31641,58040:31691,58041:31681,58042:31692,58043:31695,58044:31668,58045:31686,58046:31709,58047:31721,58048:31761,58049:31764,58050:31718,58051:31717,58052:31840,58053:31744,58054:31751,58055:31763,58056:31731,58057:31735,58058:31767,58059:31757,58060:31734,58061:31779,58062:31783,58063:31786,58064:31775,58065:31799,58066:31787,58067:31805,58068:31820,58069:31811,58070:31828,58071:31823,58072:31808,58073:31824,58074:31832,58075:31839,58076:31844,58077:31830,58078:31845,58079:31852,58080:31861,58081:31875,58082:31888,58083:31908,58084:31917,58085:31906,58086:31915,58087:31905,58088:31912,58089:31923,58090:31922,58091:31921,58092:31918,58093:31929,58094:31933,58095:31936,58096:31941,58097:31938,58098:31960,58099:31954,58100:31964,58101:31970,58102:39739,58103:31983,58104:31986,58105:31988,58106:31990,58107:31994,58108:32006,58176:32002,58177:32028,58178:32021,58179:32010,58180:32069,58181:32075,58182:32046,58183:32050,58184:32063,58185:32053,58186:32070,58187:32115,58188:32086,58189:32078,58190:32114,58191:32104,58192:32110,58193:32079,58194:32099,58195:32147,58196:32137,58197:32091,58198:32143,58199:32125,58200:32155,58201:32186,58202:32174,58203:32163,58204:32181,58205:32199,58206:32189,58207:32171,58208:32317,58209:32162,58210:32175,58211:32220,58212:32184,58213:32159,58214:32176,58215:32216,58216:32221,58217:32228,58218:32222,58219:32251,58220:32242,58221:32225,58222:32261,58223:32266,58224:32291,58225:32289,58226:32274,58227:32305,58228:32287,58229:32265,58230:32267,58231:32290,58232:32326,58233:32358,58234:32315,58235:32309,58236:32313,58237:32323,58238:32311,58240:32306,58241:32314,58242:32359,58243:32349,58244:32342,58245:32350,58246:32345,58247:32346,58248:32377,58249:32362,58250:32361,58251:32380,58252:32379,58253:32387,58254:32213,58255:32381,58256:36782,58257:32383,58258:32392,58259:32393,58260:32396,58261:32402,58262:32400,58263:32403,58264:32404,58265:32406,58266:32398,58267:32411,58268:32412,58269:32568,58270:32570,58271:32581,58272:32588,58273:32589,58274:32590,58275:32592,58276:32593,58277:32597,58278:32596,58279:32600,58280:32607,58281:32608,58282:32616,58283:32617,58284:32615,58285:32632,58286:32642,58287:32646,58288:32643,58289:32648,58290:32647,58291:32652,58292:32660,58293:32670,58294:32669,58295:32666,58296:32675,58297:32687,58298:32690,58299:32697,58300:32686,58301:32694,58302:32696,58303:35697,58304:32709,58305:32710,58306:32714,58307:32725,58308:32724,58309:32737,58310:32742,58311:32745,58312:32755,58313:32761,58314:39132,58315:32774,58316:32772,58317:32779,58318:32786,58319:32792,58320:32793,58321:32796,58322:32801,58323:32808,58324:32831,58325:32827,58326:32842,58327:32838,58328:32850,58329:32856,58330:32858,58331:32863,58332:32866,58333:32872,58334:32883,58335:32882,58336:32880,58337:32886,58338:32889,58339:32893,58340:32895,58341:32900,58342:32902,58343:32901,58344:32923,58345:32915,58346:32922,58347:32941,58348:20880,58349:32940,58350:32987,58351:32997,58352:32985,58353:32989,58354:32964,58355:32986,58356:32982,58357:33033,58358:33007,58359:33009,58360:33051,58361:33065,58362:33059,58363:33071,58364:33099,58432:38539,58433:33094,58434:33086,58435:33107,58436:33105,58437:33020,58438:33137,58439:33134,58440:33125,58441:33126,58442:33140,58443:33155,58444:33160,58445:33162,58446:33152,58447:33154,58448:33184,58449:33173,58450:33188,58451:33187,58452:33119,58453:33171,58454:33193,58455:33200,58456:33205,58457:33214,58458:33208,58459:33213,58460:33216,58461:33218,58462:33210,58463:33225,58464:33229,58465:33233,58466:33241,58467:33240,58468:33224,58469:33242,58470:33247,58471:33248,58472:33255,58473:33274,58474:33275,58475:33278,58476:33281,58477:33282,58478:33285,58479:33287,58480:33290,58481:33293,58482:33296,58483:33302,58484:33321,58485:33323,58486:33336,58487:33331,58488:33344,58489:33369,58490:33368,58491:33373,58492:33370,58493:33375,58494:33380,58496:33378,58497:33384,58498:33386,58499:33387,58500:33326,58501:33393,58502:33399,58503:33400,58504:33406,58505:33421,58506:33426,58507:33451,58508:33439,58509:33467,58510:33452,58511:33505,58512:33507,58513:33503,58514:33490,58515:33524,58516:33523,58517:33530,58518:33683,58519:33539,58520:33531,58521:33529,58522:33502,58523:33542,58524:33500,58525:33545,58526:33497,58527:33589,58528:33588,58529:33558,58530:33586,58531:33585,58532:33600,58533:33593,58534:33616,58535:33605,58536:33583,58537:33579,58538:33559,58539:33560,58540:33669,58541:33690,58542:33706,58543:33695,58544:33698,58545:33686,58546:33571,58547:33678,58548:33671,58549:33674,58550:33660,58551:33717,58552:33651,58553:33653,58554:33696,58555:33673,58556:33704,58557:33780,58558:33811,58559:33771,58560:33742,58561:33789,58562:33795,58563:33752,58564:33803,58565:33729,58566:33783,58567:33799,58568:33760,58569:33778,58570:33805,58571:33826,58572:33824,58573:33725,58574:33848,58575:34054,58576:33787,58577:33901,58578:33834,58579:33852,58580:34138,58581:33924,58582:33911,58583:33899,58584:33965,58585:33902,58586:33922,58587:33897,58588:33862,58589:33836,58590:33903,58591:33913,58592:33845,58593:33994,58594:33890,58595:33977,58596:33983,58597:33951,58598:34009,58599:33997,58600:33979,58601:34010,58602:34e3,58603:33985,58604:33990,58605:34006,58606:33953,58607:34081,58608:34047,58609:34036,58610:34071,58611:34072,58612:34092,58613:34079,58614:34069,58615:34068,58616:34044,58617:34112,58618:34147,58619:34136,58620:34120,58688:34113,58689:34306,58690:34123,58691:34133,58692:34176,58693:34212,58694:34184,58695:34193,58696:34186,58697:34216,58698:34157,58699:34196,58700:34203,58701:34282,58702:34183,58703:34204,58704:34167,58705:34174,58706:34192,58707:34249,58708:34234,58709:34255,58710:34233,58711:34256,58712:34261,58713:34269,58714:34277,58715:34268,58716:34297,58717:34314,58718:34323,58719:34315,58720:34302,58721:34298,58722:34310,58723:34338,58724:34330,58725:34352,58726:34367,58727:34381,58728:20053,58729:34388,58730:34399,58731:34407,58732:34417,58733:34451,58734:34467,58735:34473,58736:34474,58737:34443,58738:34444,58739:34486,58740:34479,58741:34500,58742:34502,58743:34480,58744:34505,58745:34851,58746:34475,58747:34516,58748:34526,58749:34537,58750:34540,58752:34527,58753:34523,58754:34543,58755:34578,58756:34566,58757:34568,58758:34560,58759:34563,58760:34555,58761:34577,58762:34569,58763:34573,58764:34553,58765:34570,58766:34612,58767:34623,58768:34615,58769:34619,58770:34597,58771:34601,58772:34586,58773:34656,58774:34655,58775:34680,58776:34636,58777:34638,58778:34676,58779:34647,58780:34664,58781:34670,58782:34649,58783:34643,58784:34659,58785:34666,58786:34821,58787:34722,58788:34719,58789:34690,58790:34735,58791:34763,58792:34749,58793:34752,58794:34768,58795:38614,58796:34731,58797:34756,58798:34739,58799:34759,58800:34758,58801:34747,58802:34799,58803:34802,58804:34784,58805:34831,58806:34829,58807:34814,58808:34806,58809:34807,58810:34830,58811:34770,58812:34833,58813:34838,58814:34837,58815:34850,58816:34849,58817:34865,58818:34870,58819:34873,58820:34855,58821:34875,58822:34884,58823:34882,58824:34898,58825:34905,58826:34910,58827:34914,58828:34923,58829:34945,58830:34942,58831:34974,58832:34933,58833:34941,58834:34997,58835:34930,58836:34946,58837:34967,58838:34962,58839:34990,58840:34969,58841:34978,58842:34957,58843:34980,58844:34992,58845:35007,58846:34993,58847:35011,58848:35012,58849:35028,58850:35032,58851:35033,58852:35037,58853:35065,58854:35074,58855:35068,58856:35060,58857:35048,58858:35058,58859:35076,58860:35084,58861:35082,58862:35091,58863:35139,58864:35102,58865:35109,58866:35114,58867:35115,58868:35137,58869:35140,58870:35131,58871:35126,58872:35128,58873:35148,58874:35101,58875:35168,58876:35166,58944:35174,58945:35172,58946:35181,58947:35178,58948:35183,58949:35188,58950:35191,58951:35198,58952:35203,58953:35208,58954:35210,58955:35219,58956:35224,58957:35233,58958:35241,58959:35238,58960:35244,58961:35247,58962:35250,58963:35258,58964:35261,58965:35263,58966:35264,58967:35290,58968:35292,58969:35293,58970:35303,58971:35316,58972:35320,58973:35331,58974:35350,58975:35344,58976:35340,58977:35355,58978:35357,58979:35365,58980:35382,58981:35393,58982:35419,58983:35410,58984:35398,58985:35400,58986:35452,58987:35437,58988:35436,58989:35426,58990:35461,58991:35458,58992:35460,58993:35496,58994:35489,58995:35473,58996:35493,58997:35494,58998:35482,58999:35491,59e3:35524,59001:35533,59002:35522,59003:35546,59004:35563,59005:35571,59006:35559,59008:35556,59009:35569,59010:35604,59011:35552,59012:35554,59013:35575,59014:35550,59015:35547,59016:35596,59017:35591,59018:35610,59019:35553,59020:35606,59021:35600,59022:35607,59023:35616,59024:35635,59025:38827,59026:35622,59027:35627,59028:35646,59029:35624,59030:35649,59031:35660,59032:35663,59033:35662,59034:35657,59035:35670,59036:35675,59037:35674,59038:35691,59039:35679,59040:35692,59041:35695,59042:35700,59043:35709,59044:35712,59045:35724,59046:35726,59047:35730,59048:35731,59049:35734,59050:35737,59051:35738,59052:35898,59053:35905,59054:35903,59055:35912,59056:35916,59057:35918,59058:35920,59059:35925,59060:35938,59061:35948,59062:35960,59063:35962,59064:35970,59065:35977,59066:35973,59067:35978,59068:35981,59069:35982,59070:35988,59071:35964,59072:35992,59073:25117,59074:36013,59075:36010,59076:36029,59077:36018,59078:36019,59079:36014,59080:36022,59081:36040,59082:36033,59083:36068,59084:36067,59085:36058,59086:36093,59087:36090,59088:36091,59089:36100,59090:36101,59091:36106,59092:36103,59093:36111,59094:36109,59095:36112,59096:40782,59097:36115,59098:36045,59099:36116,59100:36118,59101:36199,59102:36205,59103:36209,59104:36211,59105:36225,59106:36249,59107:36290,59108:36286,59109:36282,59110:36303,59111:36314,59112:36310,59113:36300,59114:36315,59115:36299,59116:36330,59117:36331,59118:36319,59119:36323,59120:36348,59121:36360,59122:36361,59123:36351,59124:36381,59125:36382,59126:36368,59127:36383,59128:36418,59129:36405,59130:36400,59131:36404,59132:36426,59200:36423,59201:36425,59202:36428,59203:36432,59204:36424,59205:36441,59206:36452,59207:36448,59208:36394,59209:36451,59210:36437,59211:36470,59212:36466,59213:36476,59214:36481,59215:36487,59216:36485,59217:36484,59218:36491,59219:36490,59220:36499,59221:36497,59222:36500,59223:36505,59224:36522,59225:36513,59226:36524,59227:36528,59228:36550,59229:36529,59230:36542,59231:36549,59232:36552,59233:36555,59234:36571,59235:36579,59236:36604,59237:36603,59238:36587,59239:36606,59240:36618,59241:36613,59242:36629,59243:36626,59244:36633,59245:36627,59246:36636,59247:36639,59248:36635,59249:36620,59250:36646,59251:36659,59252:36667,59253:36665,59254:36677,59255:36674,59256:36670,59257:36684,59258:36681,59259:36678,59260:36686,59261:36695,59262:36700,59264:36706,59265:36707,59266:36708,59267:36764,59268:36767,59269:36771,59270:36781,59271:36783,59272:36791,59273:36826,59274:36837,59275:36834,59276:36842,59277:36847,59278:36999,59279:36852,59280:36869,59281:36857,59282:36858,59283:36881,59284:36885,59285:36897,59286:36877,59287:36894,59288:36886,59289:36875,59290:36903,59291:36918,59292:36917,59293:36921,59294:36856,59295:36943,59296:36944,59297:36945,59298:36946,59299:36878,59300:36937,59301:36926,59302:36950,59303:36952,59304:36958,59305:36968,59306:36975,59307:36982,59308:38568,59309:36978,59310:36994,59311:36989,59312:36993,59313:36992,59314:37002,59315:37001,59316:37007,59317:37032,59318:37039,59319:37041,59320:37045,59321:37090,59322:37092,59323:25160,59324:37083,59325:37122,59326:37138,59327:37145,59328:37170,59329:37168,59330:37194,59331:37206,59332:37208,59333:37219,59334:37221,59335:37225,59336:37235,59337:37234,59338:37259,59339:37257,59340:37250,59341:37282,59342:37291,59343:37295,59344:37290,59345:37301,59346:37300,59347:37306,59348:37312,59349:37313,59350:37321,59351:37323,59352:37328,59353:37334,59354:37343,59355:37345,59356:37339,59357:37372,59358:37365,59359:37366,59360:37406,59361:37375,59362:37396,59363:37420,59364:37397,59365:37393,59366:37470,59367:37463,59368:37445,59369:37449,59370:37476,59371:37448,59372:37525,59373:37439,59374:37451,59375:37456,59376:37532,59377:37526,59378:37523,59379:37531,59380:37466,59381:37583,59382:37561,59383:37559,59384:37609,59385:37647,59386:37626,59387:37700,59388:37678,59456:37657,59457:37666,59458:37658,59459:37667,59460:37690,59461:37685,59462:37691,59463:37724,59464:37728,59465:37756,59466:37742,59467:37718,59468:37808,59469:37804,59470:37805,59471:37780,59472:37817,59473:37846,59474:37847,59475:37864,59476:37861,59477:37848,59478:37827,59479:37853,59480:37840,59481:37832,59482:37860,59483:37914,59484:37908,59485:37907,59486:37891,59487:37895,59488:37904,59489:37942,59490:37931,59491:37941,59492:37921,59493:37946,59494:37953,59495:37970,59496:37956,59497:37979,59498:37984,59499:37986,59500:37982,59501:37994,59502:37417,59503:38e3,59504:38005,59505:38007,59506:38013,59507:37978,59508:38012,59509:38014,59510:38017,59511:38015,59512:38274,59513:38279,59514:38282,59515:38292,59516:38294,59517:38296,59518:38297,59520:38304,59521:38312,59522:38311,59523:38317,59524:38332,59525:38331,59526:38329,59527:38334,59528:38346,59529:28662,59530:38339,59531:38349,59532:38348,59533:38357,59534:38356,59535:38358,59536:38364,59537:38369,59538:38373,59539:38370,59540:38433,59541:38440,59542:38446,59543:38447,59544:38466,59545:38476,59546:38479,59547:38475,59548:38519,59549:38492,59550:38494,59551:38493,59552:38495,59553:38502,59554:38514,59555:38508,59556:38541,59557:38552,59558:38549,59559:38551,59560:38570,59561:38567,59562:38577,59563:38578,59564:38576,59565:38580,59566:38582,59567:38584,59568:38585,59569:38606,59570:38603,59571:38601,59572:38605,59573:35149,59574:38620,59575:38669,59576:38613,59577:38649,59578:38660,59579:38662,59580:38664,59581:38675,59582:38670,59583:38673,59584:38671,59585:38678,59586:38681,59587:38692,59588:38698,59589:38704,59590:38713,59591:38717,59592:38718,59593:38724,59594:38726,59595:38728,59596:38722,59597:38729,59598:38748,59599:38752,59600:38756,59601:38758,59602:38760,59603:21202,59604:38763,59605:38769,59606:38777,59607:38789,59608:38780,59609:38785,59610:38778,59611:38790,59612:38795,59613:38799,59614:38800,59615:38812,59616:38824,59617:38822,59618:38819,59619:38835,59620:38836,59621:38851,59622:38854,59623:38856,59624:38859,59625:38876,59626:38893,59627:40783,59628:38898,59629:31455,59630:38902,59631:38901,59632:38927,59633:38924,59634:38968,59635:38948,59636:38945,59637:38967,59638:38973,59639:38982,59640:38991,59641:38987,59642:39019,59643:39023,59644:39024,59712:39025,59713:39028,59714:39027,59715:39082,59716:39087,59717:39089,59718:39094,59719:39108,59720:39107,59721:39110,59722:39145,59723:39147,59724:39171,59725:39177,59726:39186,59727:39188,59728:39192,59729:39201,59730:39197,59731:39198,59732:39204,59733:39200,59734:39212,59735:39214,59736:39229,59737:39230,59738:39234,59739:39241,59740:39237,59741:39248,59742:39243,59743:39249,59744:39250,59745:39244,59746:39253,59747:39319,59748:39320,59749:39333,59750:39341,59751:39342,59752:39356,59753:39391,59754:39387,59755:39389,59756:39384,59757:39377,59758:39405,59759:39406,59760:39409,59761:39410,59762:39419,59763:39416,59764:39425,59765:39439,59766:39429,59767:39394,59768:39449,59769:39467,59770:39479,59771:39493,59772:39490,59773:39488,59774:39491,59776:39486,59777:39509,59778:39501,59779:39515,59780:39511,59781:39519,59782:39522,59783:39525,59784:39524,59785:39529,59786:39531,59787:39530,59788:39597,59789:39600,59790:39612,59791:39616,59792:39631,59793:39633,59794:39635,59795:39636,59796:39646,59797:39647,59798:39650,59799:39651,59800:39654,59801:39663,59802:39659,59803:39662,59804:39668,59805:39665,59806:39671,59807:39675,59808:39686,59809:39704,59810:39706,59811:39711,59812:39714,59813:39715,59814:39717,59815:39719,59816:39720,59817:39721,59818:39722,59819:39726,59820:39727,59821:39730,59822:39748,59823:39747,59824:39759,59825:39757,59826:39758,59827:39761,59828:39768,59829:39796,59830:39827,59831:39811,59832:39825,59833:39830,59834:39831,59835:39839,59836:39840,59837:39848,59838:39860,59839:39872,59840:39882,59841:39865,59842:39878,59843:39887,59844:39889,59845:39890,59846:39907,59847:39906,59848:39908,59849:39892,59850:39905,59851:39994,59852:39922,59853:39921,59854:39920,59855:39957,59856:39956,59857:39945,59858:39955,59859:39948,59860:39942,59861:39944,59862:39954,59863:39946,59864:39940,59865:39982,59866:39963,59867:39973,59868:39972,59869:39969,59870:39984,59871:40007,59872:39986,59873:40006,59874:39998,59875:40026,59876:40032,59877:40039,59878:40054,59879:40056,59880:40167,59881:40172,59882:40176,59883:40201,59884:40200,59885:40171,59886:40195,59887:40198,59888:40234,59889:40230,59890:40367,59891:40227,59892:40223,59893:40260,59894:40213,59895:40210,59896:40257,59897:40255,59898:40254,59899:40262,59900:40264,59968:40285,59969:40286,59970:40292,59971:40273,59972:40272,59973:40281,59974:40306,59975:40329,59976:40327,59977:40363,59978:40303,59979:40314,59980:40346,59981:40356,59982:40361,59983:40370,59984:40388,59985:40385,59986:40379,59987:40376,59988:40378,59989:40390,59990:40399,59991:40386,59992:40409,59993:40403,59994:40440,59995:40422,59996:40429,59997:40431,59998:40445,59999:40474,6e4:40475,60001:40478,60002:40565,60003:40569,60004:40573,60005:40577,60006:40584,60007:40587,60008:40588,60009:40594,60010:40597,60011:40593,60012:40605,60013:40613,60014:40617,60015:40632,60016:40618,60017:40621,60018:38753,60019:40652,60020:40654,60021:40655,60022:40656,60023:40660,60024:40668,60025:40670,60026:40669,60027:40672,60028:40677,60029:40680,60030:40687,60032:40692,60033:40694,60034:40695,60035:40697,60036:40699,60037:40700,60038:40701,60039:40711,60040:40712,60041:30391,60042:40725,60043:40737,60044:40748,60045:40766,60046:40778,60047:40786,60048:40788,60049:40803,60050:40799,60051:40800,60052:40801,60053:40806,60054:40807,60055:40812,60056:40810,60057:40823,60058:40818,60059:40822,60060:40853,60061:40860,60062:40864,60063:22575,60064:27079,60065:36953,60066:29796,60067:20956,60068:29081}},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=r(1),c=r(2);e.decode=function(o,e){var r=new Uint8ClampedArray(o.length);r.set(o);for(var s=new t.default(285,256,0),a=new c.default(s,r),n=new Uint8ClampedArray(e),d=!1,l=0;l<e;l++){var i=a.evaluateAt(s.exp(l+s.generatorBase));n[n.length-1-l]=i,0!==i&&(d=!0)}if(!d)return r;var B=new c.default(s,n),k=function(o,e,r,t){var c;e.degree()<r.degree()&&(e=(c=[r,e])[0],r=c[1]);for(var s=e,a=r,n=o.zero,d=o.one;a.degree()>=t/2;){var l=s,i=n;if(n=d,(s=a).isZero())return null;a=l;for(var B=o.zero,k=s.getCoefficient(s.degree()),u=o.inverse(k);a.degree()>=s.degree()&&!a.isZero();){var C=a.degree()-s.degree(),m=o.multiply(a.getCoefficient(a.degree()),u);B=B.addOrSubtract(o.buildMonomial(C,m)),a=a.addOrSubtract(s.multiplyByMonomial(C,m))}if(d=B.multiplyPoly(n).addOrSubtract(i),a.degree()>=s.degree())return null}var f=d.getCoefficient(0);if(0===f)return null;var w=o.inverse(f);return[d.multiply(w),a.multiply(w)]}(s,s.buildMonomial(e,1),B,e);if(null===k)return null;var u=function(o,e){var r=e.degree();if(1===r)return[e.getCoefficient(1)];for(var t=new Array(r),c=0,s=1;s<o.size&&c<r;s++)0===e.evaluateAt(s)&&(t[c]=o.inverse(s),c++);return c!==r?null:t}(s,k[0]);if(null==u)return null;for(var C=function(o,e,r){for(var c=r.length,s=new Array(c),a=0;a<c;a++){for(var n=o.inverse(r[a]),d=1,l=0;l<c;l++)a!==l&&(d=o.multiply(d,t.addOrSubtractGF(1,o.multiply(r[l],n))));s[a]=o.multiply(e.evaluateAt(n),o.inverse(d)),0!==o.generatorBase&&(s[a]=o.multiply(s[a],n))}return s}(s,k[1],u),m=0;m<u.length;m++){var f=r.length-1-s.log(u[m]);if(f<0)return null;r[f]=t.addOrSubtractGF(r[f],C[m])}return r}},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0}),e.VERSIONS=[{infoBits:null,versionNumber:1,alignmentPatternCenters:[],errorCorrectionLevels:[{ecCodewordsPerBlock:7,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:19}]},{ecCodewordsPerBlock:10,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:16}]},{ecCodewordsPerBlock:13,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:13}]},{ecCodewordsPerBlock:17,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:9}]}]},{infoBits:null,versionNumber:2,alignmentPatternCenters:[6,18],errorCorrectionLevels:[{ecCodewordsPerBlock:10,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:34}]},{ecCodewordsPerBlock:16,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:28}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:22}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:16}]}]},{infoBits:null,versionNumber:3,alignmentPatternCenters:[6,22],errorCorrectionLevels:[{ecCodewordsPerBlock:15,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:55}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:44}]},{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:17}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:13}]}]},{infoBits:null,versionNumber:4,alignmentPatternCenters:[6,26],errorCorrectionLevels:[{ecCodewordsPerBlock:20,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:80}]},{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:32}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:24}]},{ecCodewordsPerBlock:16,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:9}]}]},{infoBits:null,versionNumber:5,alignmentPatternCenters:[6,30],errorCorrectionLevels:[{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:108}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:43}]},{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:15},{numBlocks:2,dataCodewordsPerBlock:16}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:11},{numBlocks:2,dataCodewordsPerBlock:12}]}]},{infoBits:null,versionNumber:6,alignmentPatternCenters:[6,34],errorCorrectionLevels:[{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:68}]},{ecCodewordsPerBlock:16,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:27}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:19}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:15}]}]},{infoBits:31892,versionNumber:7,alignmentPatternCenters:[6,22,38],errorCorrectionLevels:[{ecCodewordsPerBlock:20,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:78}]},{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:31}]},{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:14},{numBlocks:4,dataCodewordsPerBlock:15}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:13},{numBlocks:1,dataCodewordsPerBlock:14}]}]},{infoBits:34236,versionNumber:8,alignmentPatternCenters:[6,24,42],errorCorrectionLevels:[{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:97}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:38},{numBlocks:2,dataCodewordsPerBlock:39}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:18},{numBlocks:2,dataCodewordsPerBlock:19}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:14},{numBlocks:2,dataCodewordsPerBlock:15}]}]},{infoBits:39577,versionNumber:9,alignmentPatternCenters:[6,26,46],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:116}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:36},{numBlocks:2,dataCodewordsPerBlock:37}]},{ecCodewordsPerBlock:20,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:16},{numBlocks:4,dataCodewordsPerBlock:17}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:12},{numBlocks:4,dataCodewordsPerBlock:13}]}]},{infoBits:42195,versionNumber:10,alignmentPatternCenters:[6,28,50],errorCorrectionLevels:[{ecCodewordsPerBlock:18,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:68},{numBlocks:2,dataCodewordsPerBlock:69}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:43},{numBlocks:1,dataCodewordsPerBlock:44}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:19},{numBlocks:2,dataCodewordsPerBlock:20}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:15},{numBlocks:2,dataCodewordsPerBlock:16}]}]},{infoBits:48118,versionNumber:11,alignmentPatternCenters:[6,30,54],errorCorrectionLevels:[{ecCodewordsPerBlock:20,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:81}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:50},{numBlocks:4,dataCodewordsPerBlock:51}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:22},{numBlocks:4,dataCodewordsPerBlock:23}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:12},{numBlocks:8,dataCodewordsPerBlock:13}]}]},{infoBits:51042,versionNumber:12,alignmentPatternCenters:[6,32,58],errorCorrectionLevels:[{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:92},{numBlocks:2,dataCodewordsPerBlock:93}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:36},{numBlocks:2,dataCodewordsPerBlock:37}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:20},{numBlocks:6,dataCodewordsPerBlock:21}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:7,dataCodewordsPerBlock:14},{numBlocks:4,dataCodewordsPerBlock:15}]}]},{infoBits:55367,versionNumber:13,alignmentPatternCenters:[6,34,62],errorCorrectionLevels:[{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:107}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:8,dataCodewordsPerBlock:37},{numBlocks:1,dataCodewordsPerBlock:38}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:8,dataCodewordsPerBlock:20},{numBlocks:4,dataCodewordsPerBlock:21}]},{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:12,dataCodewordsPerBlock:11},{numBlocks:4,dataCodewordsPerBlock:12}]}]},{infoBits:58893,versionNumber:14,alignmentPatternCenters:[6,26,46,66],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:115},{numBlocks:1,dataCodewordsPerBlock:116}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:40},{numBlocks:5,dataCodewordsPerBlock:41}]},{ecCodewordsPerBlock:20,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:16},{numBlocks:5,dataCodewordsPerBlock:17}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:12},{numBlocks:5,dataCodewordsPerBlock:13}]}]},{infoBits:63784,versionNumber:15,alignmentPatternCenters:[6,26,48,70],errorCorrectionLevels:[{ecCodewordsPerBlock:22,ecBlocks:[{numBlocks:5,dataCodewordsPerBlock:87},{numBlocks:1,dataCodewordsPerBlock:88}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:5,dataCodewordsPerBlock:41},{numBlocks:5,dataCodewordsPerBlock:42}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:5,dataCodewordsPerBlock:24},{numBlocks:7,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:12},{numBlocks:7,dataCodewordsPerBlock:13}]}]},{infoBits:68472,versionNumber:16,alignmentPatternCenters:[6,26,50,74],errorCorrectionLevels:[{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:5,dataCodewordsPerBlock:98},{numBlocks:1,dataCodewordsPerBlock:99}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:7,dataCodewordsPerBlock:45},{numBlocks:3,dataCodewordsPerBlock:46}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:15,dataCodewordsPerBlock:19},{numBlocks:2,dataCodewordsPerBlock:20}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:15},{numBlocks:13,dataCodewordsPerBlock:16}]}]},{infoBits:70749,versionNumber:17,alignmentPatternCenters:[6,30,54,78],errorCorrectionLevels:[{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:107},{numBlocks:5,dataCodewordsPerBlock:108}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:10,dataCodewordsPerBlock:46},{numBlocks:1,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:22},{numBlocks:15,dataCodewordsPerBlock:23}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:14},{numBlocks:17,dataCodewordsPerBlock:15}]}]},{infoBits:76311,versionNumber:18,alignmentPatternCenters:[6,30,56,82],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:5,dataCodewordsPerBlock:120},{numBlocks:1,dataCodewordsPerBlock:121}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:9,dataCodewordsPerBlock:43},{numBlocks:4,dataCodewordsPerBlock:44}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:22},{numBlocks:1,dataCodewordsPerBlock:23}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:14},{numBlocks:19,dataCodewordsPerBlock:15}]}]},{infoBits:79154,versionNumber:19,alignmentPatternCenters:[6,30,58,86],errorCorrectionLevels:[{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:113},{numBlocks:4,dataCodewordsPerBlock:114}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:44},{numBlocks:11,dataCodewordsPerBlock:45}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:21},{numBlocks:4,dataCodewordsPerBlock:22}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:9,dataCodewordsPerBlock:13},{numBlocks:16,dataCodewordsPerBlock:14}]}]},{infoBits:84390,versionNumber:20,alignmentPatternCenters:[6,34,62,90],errorCorrectionLevels:[{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:107},{numBlocks:5,dataCodewordsPerBlock:108}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:41},{numBlocks:13,dataCodewordsPerBlock:42}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:15,dataCodewordsPerBlock:24},{numBlocks:5,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:15,dataCodewordsPerBlock:15},{numBlocks:10,dataCodewordsPerBlock:16}]}]},{infoBits:87683,versionNumber:21,alignmentPatternCenters:[6,28,50,72,94],errorCorrectionLevels:[{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:116},{numBlocks:4,dataCodewordsPerBlock:117}]},{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:42}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:22},{numBlocks:6,dataCodewordsPerBlock:23}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:19,dataCodewordsPerBlock:16},{numBlocks:6,dataCodewordsPerBlock:17}]}]},{infoBits:92361,versionNumber:22,alignmentPatternCenters:[6,26,50,74,98],errorCorrectionLevels:[{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:111},{numBlocks:7,dataCodewordsPerBlock:112}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:46}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:7,dataCodewordsPerBlock:24},{numBlocks:16,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:24,ecBlocks:[{numBlocks:34,dataCodewordsPerBlock:13}]}]},{infoBits:96236,versionNumber:23,alignmentPatternCenters:[6,30,54,74,102],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:121},{numBlocks:5,dataCodewordsPerBlock:122}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:47},{numBlocks:14,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:24},{numBlocks:14,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:16,dataCodewordsPerBlock:15},{numBlocks:14,dataCodewordsPerBlock:16}]}]},{infoBits:102084,versionNumber:24,alignmentPatternCenters:[6,28,54,80,106],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:117},{numBlocks:4,dataCodewordsPerBlock:118}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:45},{numBlocks:14,dataCodewordsPerBlock:46}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:24},{numBlocks:16,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:30,dataCodewordsPerBlock:16},{numBlocks:2,dataCodewordsPerBlock:17}]}]},{infoBits:102881,versionNumber:25,alignmentPatternCenters:[6,32,58,84,110],errorCorrectionLevels:[{ecCodewordsPerBlock:26,ecBlocks:[{numBlocks:8,dataCodewordsPerBlock:106},{numBlocks:4,dataCodewordsPerBlock:107}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:8,dataCodewordsPerBlock:47},{numBlocks:13,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:7,dataCodewordsPerBlock:24},{numBlocks:22,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:22,dataCodewordsPerBlock:15},{numBlocks:13,dataCodewordsPerBlock:16}]}]},{infoBits:110507,versionNumber:26,alignmentPatternCenters:[6,30,58,86,114],errorCorrectionLevels:[{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:10,dataCodewordsPerBlock:114},{numBlocks:2,dataCodewordsPerBlock:115}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:19,dataCodewordsPerBlock:46},{numBlocks:4,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:28,dataCodewordsPerBlock:22},{numBlocks:6,dataCodewordsPerBlock:23}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:33,dataCodewordsPerBlock:16},{numBlocks:4,dataCodewordsPerBlock:17}]}]},{infoBits:110734,versionNumber:27,alignmentPatternCenters:[6,34,62,90,118],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:8,dataCodewordsPerBlock:122},{numBlocks:4,dataCodewordsPerBlock:123}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:22,dataCodewordsPerBlock:45},{numBlocks:3,dataCodewordsPerBlock:46}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:8,dataCodewordsPerBlock:23},{numBlocks:26,dataCodewordsPerBlock:24}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:12,dataCodewordsPerBlock:15},{numBlocks:28,dataCodewordsPerBlock:16}]}]},{infoBits:117786,versionNumber:28,alignmentPatternCenters:[6,26,50,74,98,122],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:117},{numBlocks:10,dataCodewordsPerBlock:118}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:3,dataCodewordsPerBlock:45},{numBlocks:23,dataCodewordsPerBlock:46}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:24},{numBlocks:31,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:15},{numBlocks:31,dataCodewordsPerBlock:16}]}]},{infoBits:119615,versionNumber:29,alignmentPatternCenters:[6,30,54,78,102,126],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:7,dataCodewordsPerBlock:116},{numBlocks:7,dataCodewordsPerBlock:117}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:21,dataCodewordsPerBlock:45},{numBlocks:7,dataCodewordsPerBlock:46}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:1,dataCodewordsPerBlock:23},{numBlocks:37,dataCodewordsPerBlock:24}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:19,dataCodewordsPerBlock:15},{numBlocks:26,dataCodewordsPerBlock:16}]}]},{infoBits:126325,versionNumber:30,alignmentPatternCenters:[6,26,52,78,104,130],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:5,dataCodewordsPerBlock:115},{numBlocks:10,dataCodewordsPerBlock:116}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:19,dataCodewordsPerBlock:47},{numBlocks:10,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:15,dataCodewordsPerBlock:24},{numBlocks:25,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:23,dataCodewordsPerBlock:15},{numBlocks:25,dataCodewordsPerBlock:16}]}]},{infoBits:127568,versionNumber:31,alignmentPatternCenters:[6,30,56,82,108,134],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:13,dataCodewordsPerBlock:115},{numBlocks:3,dataCodewordsPerBlock:116}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:46},{numBlocks:29,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:42,dataCodewordsPerBlock:24},{numBlocks:1,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:23,dataCodewordsPerBlock:15},{numBlocks:28,dataCodewordsPerBlock:16}]}]},{infoBits:133589,versionNumber:32,alignmentPatternCenters:[6,34,60,86,112,138],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:115}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:10,dataCodewordsPerBlock:46},{numBlocks:23,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:10,dataCodewordsPerBlock:24},{numBlocks:35,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:19,dataCodewordsPerBlock:15},{numBlocks:35,dataCodewordsPerBlock:16}]}]},{infoBits:136944,versionNumber:33,alignmentPatternCenters:[6,30,58,86,114,142],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:115},{numBlocks:1,dataCodewordsPerBlock:116}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:14,dataCodewordsPerBlock:46},{numBlocks:21,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:29,dataCodewordsPerBlock:24},{numBlocks:19,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:11,dataCodewordsPerBlock:15},{numBlocks:46,dataCodewordsPerBlock:16}]}]},{infoBits:141498,versionNumber:34,alignmentPatternCenters:[6,34,62,90,118,146],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:13,dataCodewordsPerBlock:115},{numBlocks:6,dataCodewordsPerBlock:116}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:14,dataCodewordsPerBlock:46},{numBlocks:23,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:44,dataCodewordsPerBlock:24},{numBlocks:7,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:59,dataCodewordsPerBlock:16},{numBlocks:1,dataCodewordsPerBlock:17}]}]},{infoBits:145311,versionNumber:35,alignmentPatternCenters:[6,30,54,78,102,126,150],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:12,dataCodewordsPerBlock:121},{numBlocks:7,dataCodewordsPerBlock:122}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:12,dataCodewordsPerBlock:47},{numBlocks:26,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:39,dataCodewordsPerBlock:24},{numBlocks:14,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:22,dataCodewordsPerBlock:15},{numBlocks:41,dataCodewordsPerBlock:16}]}]},{infoBits:150283,versionNumber:36,alignmentPatternCenters:[6,24,50,76,102,128,154],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:121},{numBlocks:14,dataCodewordsPerBlock:122}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:6,dataCodewordsPerBlock:47},{numBlocks:34,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:46,dataCodewordsPerBlock:24},{numBlocks:10,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:2,dataCodewordsPerBlock:15},{numBlocks:64,dataCodewordsPerBlock:16}]}]},{infoBits:152622,versionNumber:37,alignmentPatternCenters:[6,28,54,80,106,132,158],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:17,dataCodewordsPerBlock:122},{numBlocks:4,dataCodewordsPerBlock:123}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:29,dataCodewordsPerBlock:46},{numBlocks:14,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:49,dataCodewordsPerBlock:24},{numBlocks:10,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:24,dataCodewordsPerBlock:15},{numBlocks:46,dataCodewordsPerBlock:16}]}]},{infoBits:158308,versionNumber:38,alignmentPatternCenters:[6,32,58,84,110,136,162],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:4,dataCodewordsPerBlock:122},{numBlocks:18,dataCodewordsPerBlock:123}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:13,dataCodewordsPerBlock:46},{numBlocks:32,dataCodewordsPerBlock:47}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:48,dataCodewordsPerBlock:24},{numBlocks:14,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:42,dataCodewordsPerBlock:15},{numBlocks:32,dataCodewordsPerBlock:16}]}]},{infoBits:161089,versionNumber:39,alignmentPatternCenters:[6,26,54,82,110,138,166],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:20,dataCodewordsPerBlock:117},{numBlocks:4,dataCodewordsPerBlock:118}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:40,dataCodewordsPerBlock:47},{numBlocks:7,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:43,dataCodewordsPerBlock:24},{numBlocks:22,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:10,dataCodewordsPerBlock:15},{numBlocks:67,dataCodewordsPerBlock:16}]}]},{infoBits:167017,versionNumber:40,alignmentPatternCenters:[6,30,58,86,114,142,170],errorCorrectionLevels:[{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:19,dataCodewordsPerBlock:118},{numBlocks:6,dataCodewordsPerBlock:119}]},{ecCodewordsPerBlock:28,ecBlocks:[{numBlocks:18,dataCodewordsPerBlock:47},{numBlocks:31,dataCodewordsPerBlock:48}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:34,dataCodewordsPerBlock:24},{numBlocks:34,dataCodewordsPerBlock:25}]},{ecCodewordsPerBlock:30,ecBlocks:[{numBlocks:20,dataCodewordsPerBlock:15},{numBlocks:61,dataCodewordsPerBlock:16}]}]}]},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=r(0);function c(o,e,r,t){var c=o.x-e.x+r.x-t.x,s=o.y-e.y+r.y-t.y;if(0===c&&0===s)return{a11:e.x-o.x,a12:e.y-o.y,a13:0,a21:r.x-e.x,a22:r.y-e.y,a23:0,a31:o.x,a32:o.y,a33:1};var a=e.x-r.x,n=t.x-r.x,d=e.y-r.y,l=t.y-r.y,i=a*l-n*d,B=(c*l-n*s)/i,k=(a*s-c*d)/i;return{a11:e.x-o.x+B*e.x,a12:e.y-o.y+B*e.y,a13:B,a21:t.x-o.x+k*t.x,a22:t.y-o.y+k*t.y,a23:k,a31:o.x,a32:o.y,a33:1}}e.extract=function(o,e){for(var r,s,a=function(o,e,r,t){var s=c(o,e,r,t);return{a11:s.a22*s.a33-s.a23*s.a32,a12:s.a13*s.a32-s.a12*s.a33,a13:s.a12*s.a23-s.a13*s.a22,a21:s.a23*s.a31-s.a21*s.a33,a22:s.a11*s.a33-s.a13*s.a31,a23:s.a13*s.a21-s.a11*s.a23,a31:s.a21*s.a32-s.a22*s.a31,a32:s.a12*s.a31-s.a11*s.a32,a33:s.a11*s.a22-s.a12*s.a21}}({x:3.5,y:3.5},{x:e.dimension-3.5,y:3.5},{x:e.dimension-6.5,y:e.dimension-6.5},{x:3.5,y:e.dimension-3.5}),n=c(e.topLeft,e.topRight,e.alignmentPattern,e.bottomLeft),d=(s=a,{a11:(r=n).a11*s.a11+r.a21*s.a12+r.a31*s.a13,a12:r.a12*s.a11+r.a22*s.a12+r.a32*s.a13,a13:r.a13*s.a11+r.a23*s.a12+r.a33*s.a13,a21:r.a11*s.a21+r.a21*s.a22+r.a31*s.a23,a22:r.a12*s.a21+r.a22*s.a22+r.a32*s.a23,a23:r.a13*s.a21+r.a23*s.a22+r.a33*s.a23,a31:r.a11*s.a31+r.a21*s.a32+r.a31*s.a33,a32:r.a12*s.a31+r.a22*s.a32+r.a32*s.a33,a33:r.a13*s.a31+r.a23*s.a32+r.a33*s.a33}),l=t.BitMatrix.createEmpty(e.dimension,e.dimension),i=function(o,e){var r=d.a13*o+d.a23*e+d.a33;return{x:(d.a11*o+d.a21*e+d.a31)/r,y:(d.a12*o+d.a22*e+d.a32)/r}},B=0;B<e.dimension;B++)for(var k=0;k<e.dimension;k++){var u=i(k+.5,B+.5);l.set(k,B,o.get(Math.floor(u.x),Math.floor(u.y)))}return{matrix:l,mappingFunction:i}}},function(o,e,r){"use strict";Object.defineProperty(e,"__esModule",{value:!0});var t=function(o,e){return Math.sqrt(Math.pow(e.x-o.x,2)+Math.pow(e.y-o.y,2))};function c(o){return o.reduce((function(o,e){return o+e}))}function s(o,e,r,c){var s,a,n,d,l=[{x:Math.floor(o.x),y:Math.floor(o.y)}],i=Math.abs(e.y-o.y)>Math.abs(e.x-o.x);i?(s=Math.floor(o.y),a=Math.floor(o.x),n=Math.floor(e.y),d=Math.floor(e.x)):(s=Math.floor(o.x),a=Math.floor(o.y),n=Math.floor(e.x),d=Math.floor(e.y));for(var B=Math.abs(n-s),k=Math.abs(d-a),u=Math.floor(-B/2),C=s<n?1:-1,m=a<d?1:-1,f=!0,w=s,P=a;w!==n+C;w+=C){var v=i?P:w,h=i?w:P;if(r.get(v,h)!==f&&(f=!f,l.push({x:v,y:h}),l.length===c+1))break;if((u+=k)>0){if(P===d)break;P+=m,u-=B}}for(var y=[],p=0;p<c;p++)l[p]&&l[p+1]?y.push(t(l[p],l[p+1])):y.push(0);return y}function a(o,e,r,t){var c,a=e.y-o.y,n=e.x-o.x,d=s(o,e,r,Math.ceil(t/2)),l=s(o,{x:o.x-n,y:o.y-a},r,Math.ceil(t/2)),i=d.shift()+l.shift()-1;return(c=l.concat(i)).concat.apply(c,d)}function n(o,e){var r=c(o)/c(e),t=0;return e.forEach((function(e,c){t+=Math.pow(o[c]-e*r,2)})),{averageSize:r,error:t}}function d(o,e,r){try{var t=a(o,{x:-1,y:o.y},r,e.length),c=a(o,{x:o.x,y:-1},r,e.length),s=a(o,{x:Math.max(0,o.x-o.y)-1,y:Math.max(0,o.y-o.x)-1},r,e.length),d=a(o,{x:Math.min(r.width,o.x+o.y)+1,y:Math.min(r.height,o.y+o.x)+1},r,e.length),l=n(t,e),i=n(c,e),B=n(s,e),k=n(d,e),u=Math.sqrt(l.error*l.error+i.error*i.error+B.error*B.error+k.error*k.error),C=(l.averageSize+i.averageSize+B.averageSize+k.averageSize)/4;return u+(Math.pow(l.averageSize-C,2)+Math.pow(i.averageSize-C,2)+Math.pow(B.averageSize-C,2)+Math.pow(k.averageSize-C,2))/C}catch(o){return 1/0}}function l(o,e){for(var r=Math.round(e.x);o.get(r,Math.round(e.y));)r--;for(var t=Math.round(e.x);o.get(t,Math.round(e.y));)t++;for(var c=(r+t)/2,s=Math.round(e.y);o.get(Math.round(c),s);)s--;for(var a=Math.round(e.y);o.get(Math.round(c),a);)a++;return{x:c,y:(s+a)/2}}function i(o,e,r,s,n){var l,i,B;try{l=function(o,e,r,s){var n=(c(a(o,r,s,5))/7+c(a(o,e,s,5))/7+c(a(r,o,s,5))/7+c(a(e,o,s,5))/7)/4;if(n<1)throw new Error("Invalid module size");var d=Math.round(t(o,e)/n),l=Math.round(t(o,r)/n),i=Math.floor((d+l)/2)+7;switch(i%4){case 0:i++;break;case 2:i--}return{dimension:i,moduleSize:n}}(s,r,n,o),i=l.dimension,B=l.moduleSize}catch(o){return null}var k=r.x-s.x+n.x,u=r.y-s.y+n.y,C=(t(s,n)+t(s,r))/2/B,m=1-3/C,f={x:s.x+m*(k-s.x),y:s.y+m*(u-s.y)},w=e.map((function(e){var r=(e.top.startX+e.top.endX+e.bottom.startX+e.bottom.endX)/4,s=(e.top.y+e.bottom.y+1)/2;if(o.get(Math.floor(r),Math.floor(s))){var a=[e.top.endX-e.top.startX,e.bottom.endX-e.bottom.startX,e.bottom.y-e.top.y+1];c(a);return{x:r,y:s,score:d({x:Math.floor(r),y:Math.floor(s)},[1,1,1],o)+t({x:r,y:s},f)}}})).filter((function(o){return!!o})).sort((function(o,e){return o.score-e.score}));return{alignmentPattern:C>=15&&w.length?w[0]:f,dimension:i}}e.locate=function(o){for(var e=[],r=[],s=[],a=[],n=function(t){for(var n=0,d=!1,l=[0,0,0,0,0],i=function(e){var s=o.get(e,t);if(s===d)n++;else{l=[l[1],l[2],l[3],l[4],n],n=1,d=s;var i=c(l)/7,B=Math.abs(l[0]-i)<i&&Math.abs(l[1]-i)<i&&Math.abs(l[2]-3*i)<3*i&&Math.abs(l[3]-i)<i&&Math.abs(l[4]-i)<i&&!s,k=c(l.slice(-3))/3,u=Math.abs(l[2]-k)<k&&Math.abs(l[3]-k)<k&&Math.abs(l[4]-k)<k&&s;if(B){var C=e-l[3]-l[4],m=C-l[2],f={startX:m,endX:C,y:t};(w=r.filter((function(o){return m>=o.bottom.startX&&m<=o.bottom.endX||C>=o.bottom.startX&&m<=o.bottom.endX||m<=o.bottom.startX&&C>=o.bottom.endX&&l[2]/(o.bottom.endX-o.bottom.startX)<1.5&&l[2]/(o.bottom.endX-o.bottom.startX)>.5}))).length>0?w[0].bottom=f:r.push({top:f,bottom:f})}if(u){var w,P=e-l[4],v=P-l[3];f={startX:v,y:t,endX:P};(w=a.filter((function(o){return v>=o.bottom.startX&&v<=o.bottom.endX||P>=o.bottom.startX&&v<=o.bottom.endX||v<=o.bottom.startX&&P>=o.bottom.endX&&l[2]/(o.bottom.endX-o.bottom.startX)<1.5&&l[2]/(o.bottom.endX-o.bottom.startX)>.5}))).length>0?w[0].bottom=f:a.push({top:f,bottom:f})}}},B=-1;B<=o.width;B++)i(B);e.push.apply(e,r.filter((function(o){return o.bottom.y!==t&&o.bottom.y-o.top.y>=2}))),r=r.filter((function(o){return o.bottom.y===t})),s.push.apply(s,a.filter((function(o){return o.bottom.y!==t}))),a=a.filter((function(o){return o.bottom.y===t}))},B=0;B<=o.height;B++)n(B);e.push.apply(e,r.filter((function(o){return o.bottom.y-o.top.y>=2}))),s.push.apply(s,a);var k=e.filter((function(o){return o.bottom.y-o.top.y>=2})).map((function(e){var r=(e.top.startX+e.top.endX+e.bottom.startX+e.bottom.endX)/4,t=(e.top.y+e.bottom.y+1)/2;if(o.get(Math.round(r),Math.round(t))){var s=[e.top.endX-e.top.startX,e.bottom.endX-e.bottom.startX,e.bottom.y-e.top.y+1],a=c(s)/s.length;return{score:d({x:Math.round(r),y:Math.round(t)},[1,1,3,1,1],o),x:r,y:t,size:a}}})).filter((function(o){return!!o})).sort((function(o,e){return o.score-e.score})).map((function(o,e,r){if(e>4)return null;var t=r.filter((function(o,r){return e!==r})).map((function(e){return{x:e.x,y:e.y,score:e.score+Math.pow(e.size-o.size,2)/o.size,size:e.size}})).sort((function(o,e){return o.score-e.score}));if(t.length<2)return null;var c=o.score+t[0].score+t[1].score;return{points:[o].concat(t.slice(0,2)),score:c}})).filter((function(o){return!!o})).sort((function(o,e){return o.score-e.score}));if(0===k.length)return null;var u=function(o,e,r){var c,s,a,n,d,l,i,B=t(o,e),k=t(e,r),u=t(o,r);return k>=B&&k>=u?(d=(c=[e,o,r])[0],l=c[1],i=c[2]):u>=k&&u>=B?(d=(s=[o,e,r])[0],l=s[1],i=s[2]):(d=(a=[o,r,e])[0],l=a[1],i=a[2]),(i.x-l.x)*(d.y-l.y)-(i.y-l.y)*(d.x-l.x)<0&&(d=(n=[i,d])[0],i=n[1]),{bottomLeft:d,topLeft:l,topRight:i}}(k[0].points[0],k[0].points[1],k[0].points[2]),C=u.topRight,m=u.topLeft,f=u.bottomLeft,w=i(o,s,C,m,f),P=[];w&&P.push({alignmentPattern:{x:w.alignmentPattern.x,y:w.alignmentPattern.y},bottomLeft:{x:f.x,y:f.y},dimension:w.dimension,topLeft:{x:m.x,y:m.y},topRight:{x:C.x,y:C.y}});var v=l(o,C),h=l(o,m),y=l(o,f),p=i(o,s,v,h,y);return p&&P.push({alignmentPattern:{x:p.alignmentPattern.x,y:p.alignmentPattern.y},bottomLeft:{x:y.x,y:y.y},topLeft:{x:h.x,y:h.y},topRight:{x:v.x,y:v.y},dimension:p.dimension}),0===P.length?null:P}}]).default}));
//# sourceMappingURL=/sm/261261d91f249d4079ae119cfa50f739467d90fc365078a671172e0f499e862a.map
;
/* === js\qrscan.js === */
/* 离线二维码扫码绑定模块：支持实时摄像头扫码（安卓/现代iOS）+ 拍照/相册识码（兼容老款iPad 4） */
(function () {
  var activeStream = null;
  var scanTimer = null;

  function stopCamera() {
    if (scanTimer) { clearInterval(scanTimer); scanTimer = null; }
    if (activeStream) {
      try {
        activeStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
      } catch (e) {}
      activeStream = null;
    }
  }

  function extractFamilyCode(raw) {
    if (!raw) return '';
    var txt = String(raw).trim();
    var m = txt.match(/family=([0-9]{4,8})/i);
    if (m) return m[1];
    var m2 = txt.match(/\b([0-9]{6})\b/);
    if (m2) return m2[1];
    return '';
  }

  function decodeCanvas(canvas) {
    if (!window.jsQR) return '';
    try {
      var ctx = canvas.getContext('2d');
      var imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      var res = window.jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: 'attemptBoth' });
      return res && res.data ? res.data : '';
    } catch (e) {
      return '';
    }
  }

  function decodeImageFile(file, cb) {
    if (!file) return cb('');
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var maxSide = 1000;
        var w = img.width, h = img.height;
        if (w > maxSide || h > maxSide) {
          var ratio = Math.min(maxSide / w, maxSide / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        var c = document.createElement('canvas');
        c.width = w; c.height = h;
        var ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        cb(decodeCanvas(c));
      };
      img.onerror = function () { cb(''); };
      img.src = reader.result;
    };
    reader.onerror = function () { cb(''); };
    reader.readAsDataURL(file);
  }

  function requestCameraStream(preferRear) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return Promise.reject(new Error('no_getUserMedia'));
    }
    var primary = preferRear
      ? { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }
      : { video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false };
    return navigator.mediaDevices.getUserMedia(primary).catch(function () {
      return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    });
  }

  function open(onSuccess, title) {
    stopCamera();
    var hasLiveCam = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    UI.modal(
      '<h3 style="margin-top:0">📷 ' + (title || '扫描家庭二维码') + '</h3>' +
      (hasLiveCam
        ? '<div id="qrCamWrap" style="position:relative;width:100%;max-width:280px;height:260px;margin:0 auto 10px;border-radius:14px;overflow:hidden;background:#0f172a">' +
          '<video id="qrVideo" playsinline muted autoplay style="width:100%;height:100%;object-fit:cover;display:block"></video>' +
          '<div style="position:absolute;top:16%;left:16%;right:16%;bottom:16%;border:2px solid #38bdf8;border-radius:12px;box-shadow:0 0 0 9999px rgba(15,23,42,.38);pointer-events:none"></div>' +
          '</div>'
        : '') +
      '<div id="qrTip" style="font-size:12.5px;color:#64748b;text-align:center;margin-bottom:12px">' +
      (hasLiveCam ? '请将摄像头对准家长端显示的家庭二维码' : '请点击下方按钮拍摄或选择家长端的家庭二维码照片') +
      '</div>' +
      '<div style="display:flex;justify-content:center;flex-wrap:wrap;margin-bottom:12px">' +
        '<label class="btn small" style="cursor:pointer;margin:4px">📸 拍照识码<input type="file" id="qrCamFile" accept="image/*" capture="environment" class="hidden"></label>' +
        '<label class="btn ghost small" style="cursor:pointer;margin:4px">🖼️ 相册选二维码<input type="file" id="qrAlbumFile" accept="image/*" class="hidden"></label>' +
      '</div>' +
      '<div style="text-align:right"><button type="button" class="btn ghost small" id="qrCloseBtn">取消</button></div>'
    );

    var closeAll = function () {
      stopCamera();
      UI.close();
    };
    var closeBtn = document.getElementById('qrCloseBtn');
    if (closeBtn) closeBtn.onclick = closeAll;

    var handleDecoded = function (raw) {
      var code = extractFamilyCode(raw);
      if (!code) {
        var tip = document.getElementById('qrTip');
        if (tip) tip.textContent = '⚠️ 未识别到有效的家庭二维码，请对准二维码重试';
        return false;
      }
      closeAll();
      if (onSuccess) onSuccess(code);
      return true;
    };

    var bindFile = function (id) {
      var inp = document.getElementById(id);
      if (!inp) return;
      inp.onchange = function (e) {
        var f = e.target.files && e.target.files[0];
        if (!f) return;
        var tip = document.getElementById('qrTip');
        if (tip) tip.textContent = '🔍 正在识别二维码…';
        decodeImageFile(f, function (raw) {
          if (!handleDecoded(raw)) {
            if (tip) tip.textContent = '❌ 没能识别出二维码，请拍正拍清晰后重试';
          }
        });
        e.target.value = '';
      };
    };
    bindFile('qrCamFile');
    bindFile('qrAlbumFile');

    if (hasLiveCam) {
      var video = document.getElementById('qrVideo');
      var canvas = document.createElement('canvas');
      requestCameraStream(true)
        .then(function (stream) {
          if (!document.getElementById('qrVideo')) {
            stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
            return;
          }
          activeStream = stream;
          video.srcObject = stream;
          video.play().catch(function () {});
          scanTimer = setInterval(function () {
            if (!document.getElementById('qrVideo')) { stopCamera(); return; }
            if (video.readyState < 2 || !video.videoWidth) return;
            var w = Math.min(640, video.videoWidth);
            var h = Math.round(video.videoHeight * (w / video.videoWidth));
            canvas.width = w; canvas.height = h;
            canvas.getContext('2d').drawImage(video, 0, 0, w, h);
            var raw = decodeCanvas(canvas);
            if (raw) handleDecoded(raw);
          }, 260);
        })
        .catch(function () {
          var wrap = document.getElementById('qrCamWrap');
          if (wrap) wrap.style.display = 'none';
          var tip = document.getElementById('qrTip');
          if (tip) tip.textContent = '摄像头未授权或不可用，请点击下方「📸 拍照识码」或「🖼️ 相册选二维码」';
        });
    }
  }

  // 笔记本电脑 / 平板实时摄像头拍作业（支持连续拍正反面多张，自动降级兼容前置摄像头）
  function capturePhoto(onCaptured, title) {
    stopCamera();
    var shotCount = 0;
    UI.modal(
      '<h3 style="margin-top:0">📸 ' + (title || '电脑摄像头拍作业') + '</h3>' +
      '<div id="camCapWrap" style="position:relative;width:100%;max-width:480px;height:310px;margin:0 auto 10px;border-radius:14px;overflow:hidden;background:#0f172a">' +
        '<video id="camCapVideo" playsinline muted autoplay style="width:100%;height:100%;object-fit:contain;display:block"></video>' +
      '</div>' +
      '<div id="camCapTip" style="font-size:12.5px;color:#64748b;text-align:center;margin-bottom:12px">正在启动摄像头…请把作业本对准镜头，光线充足更清晰</div>' +
      '<div style="display:flex;justify-content:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">' +
        '<button type="button" class="btn green" id="camSnapBtn" disabled>📸 咔嚓拍一张</button>' +
        '<button type="button" class="btn ghost" id="camDoneBtn">✅ 拍好了，关闭</button>' +
      '</div>'
    );
    var closeAll = function () { stopCamera(); UI.close(); };
    var doneBtn = document.getElementById('camDoneBtn');
    if (doneBtn) doneBtn.onclick = closeAll;
    var snapBtn = document.getElementById('camSnapBtn');
    var tipEl = document.getElementById('camCapTip');
    var video = document.getElementById('camCapVideo');

    requestCameraStream(true).then(function (stream) {
      if (!document.getElementById('camCapVideo')) {
        stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
        return;
      }
      activeStream = stream;
      video.srcObject = stream;
      video.play().catch(function () {});
      if (snapBtn) snapBtn.disabled = false;
      if (tipEl) tipEl.textContent = '✅ 摄像头已就绪！把作业本正对镜头，点击「📸 咔嚓拍一张」（支持连拍多页）';
    }).catch(function () {
      if (tipEl) tipEl.textContent = '⚠️ 无法打开摄像头（请检查浏览器地址栏是否允许摄像头权限，或改用「本地选图」）';
    });

    if (snapBtn) {
      snapBtn.onclick = function () {
        if (!video || !video.videoWidth) return;
        var maxSide = 1280;
        var w = video.videoWidth, h = video.videoHeight;
        if (w > maxSide || h > maxSide) {
          var r = Math.min(maxSide / w, maxSide / h);
          w = Math.round(w * r); h = Math.round(h * r);
        }
        var c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(video, 0, 0, w, h);
        var dataUrl = c.toDataURL('image/jpeg', 0.85);
        shotCount++;
        if (onCaptured) onCaptured(dataUrl);
        if (tipEl) tipEl.textContent = '🎉 已成功拍摄第 ' + shotCount + ' 张！可继续拍下一页，或点「✅ 拍好了，关闭」去一键审核';
      };
    }
  }

  window.QRScan = { open: open, capturePhoto: capturePhoto, stop: stopCamera, extractFamilyCode: extractFamilyCode };
})();

;
/* === js\maic.js === */
/*
 * 三角洲小队多角色互动白板课堂 v2（完整版 OpenMAIC 移植）
 * 核心能力：
 *   1. 三角洲 3 角色专属微软真人神经语音：威龙教官(云希男师) + 红狼(云夏活泼少年) + 蜂医(晓晓温柔女师)
 *   2. 完整 6 幕深度教学结构：情境导入 → 可交互白板演示 → 红狼找茬互动 → 例题精讲 → 举一反三变式测验 → 蜂医口诀收官
 *   3. 真正可动手交互白板：分数切分涂色实验(fraction_lab) / 课文关键词点击拆解(highlight_text) / 动态奥数 SVG
 *   4. 🙋 随时举手向教官追问（支持打字或 iPad 键盘 🎙 麦克风直接语音输入，AI 教官结合当前白板现场解答并朗读，懂了无缝接回原幕）
 *   5. 100% 兼容老款 iPad 4 (iOS 10.3.4)，自动本地缓存，网络异常平滑降级 6 幕本地互动课
 */
(function () {
  const CACHE_KEY = 'df_maic_cache_v2';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toText = v => {
    if (v == null) return '';
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v);
    if (Array.isArray(v)) return v.map(toText).filter(Boolean).join(' ');
    if (typeof v === 'object') {
      const a = v.title || v.word || v.label || v.step || '';
      const b = v.text || v.desc || v.tip || v.meaning || v.explain || v.content || v.value || '';
      if (a && b && String(a) !== String(b)) return `${a}：${b}`;
      if (a || b) return String(a || b);
      return Object.values(v).map(toText).filter(Boolean).join('：');
    }
    return '';
  };

  const ROLES = {
    weilong: { id: 'weilong', name: '威龙教官', tag: '主讲男师', img: 'assets/delta/op_weilong.jpg', color: '#34d399', voice: 'weilong' },
    wolf:    { id: 'wolf',    name: '红狼',     tag: '活泼同桌', img: 'assets/delta/op_wolf.jpg',    color: '#f59e0b', voice: 'wolf' },
    stinger: { id: 'stinger', name: '蜂医',     tag: '温柔总结', img: 'assets/delta/op_stinger.jpg', color: '#38bdf8', voice: 'stinger' }
  };

  function speakRole(text, speakerId, onDone) {
    if (!text || !window.Speech) { if (onDone) onDone(); return; }
    const sp = ROLES[speakerId] || ROLES.weilong;
    Speech.speak(String(text), 'zh-CN', 1.0, sp.voice, onDone);
  }

  function sanitizeSvg(raw) {
    const s = String(raw || '').trim();
    const m = s.match(/<svg[\s\S]*<\/svg>/i);
    if (!m) return '';
    return m[0]
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript:/gi, '');
  }

  function loadCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function saveCache(key, script) {
    try {
      const db = loadCache();
      db[key] = { t: Date.now(), script };
      const keys = Object.keys(db);
      if (keys.length > 24) {
        keys.sort((a, b) => (db[a].t || 0) - (db[b].t || 0));
        keys.slice(0, keys.length - 24).forEach(k => delete db[k]);
      }
      localStorage.setItem(CACHE_KEY, JSON.stringify(db));
    } catch (e) {}
  }
  function getCache(key) {
    const db = loadCache();
    return (db[key] && db[key].script) ? db[key].script : null;
  }

  const CLOUD_COURSE_API = 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/cf-sync';
  function fetchCloudCourse(key) {
    return new Promise((resolve) => {
      try {
        const xhr = new XMLHttpRequest();
        xhr.open('GET', CLOUD_COURSE_API + '?action=course_get&key=' + encodeURIComponent(key), true);
        xhr.timeout = 4000;
        xhr.onload = () => {
          try {
            const j = JSON.parse(xhr.responseText || '{}');
            if (j && j.ok && j.script && Array.isArray(j.script.steps) && j.script.steps.length >= 5) {
              j.script.fromCloud = true;
              return resolve(j.script);
            }
          } catch (e) {}
          resolve(null);
        };
        xhr.onerror = xhr.ontimeout = () => resolve(null);
        xhr.send();
      } catch (e) { resolve(null); }
    });
  }
  function saveCloudCourse(key, script) {
    try {
      if (!script || script.source !== 'ai' || !Array.isArray(script.steps) || script.steps.length < 5) return;
      const xhr = new XMLHttpRequest();
      xhr.open('POST', CLOUD_COURSE_API, true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.send(JSON.stringify({ action: 'course_save', key, script }));
    } catch (e) {}
  }

  function extractJson(txt) {
    if (!txt) return null;
    const s = String(txt).trim();
    const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const body = fence ? fence[1].trim() : s;
    const i = body.indexOf('{');
    if (i < 0) return null;
    const j = body.lastIndexOf('}');
    const cand = (j > i ? body.slice(i, j + 1) : body.slice(i)).replace(/,\s*([}\]])/g, '$1');
    try { return JSON.parse(cand); } catch (e) {}
    // 自动修复大模型偶发漏写尾部 ] 或 } 的 JSON（实测 Qwen3.8-Flash-Next 偶发少 ]}）
    try {
      const stack = [];
      let inStr = false, escCh = false;
      for (let k = 0; k < cand.length; k++) {
        const ch = cand[k];
        if (escCh) { escCh = false; continue; }
        if (ch === '\\') { escCh = true; continue; }
        if (ch === '"') { inStr = !inStr; continue; }
        if (inStr) continue;
        if (ch === '{') stack.push('}');
        else if (ch === '[') stack.push(']');
        else if ((ch === '}' || ch === ']') && stack.length && stack[stack.length - 1] === ch) stack.pop();
      }
      if (stack.length) {
        const repaired = cand.replace(/,\s*$/, '') + stack.reverse().join('');
        return JSON.parse(repaired);
      }
    } catch (e2) {}
    return null;
  }

  /** 将奥数内置矢量动画自动升级为 OpenMAIC 3 角色互动课堂 */
  function enrichBuiltInAnim(q, hintOnly) {
    const raw = (q.anim && Array.isArray(q.anim.steps)) ? q.anim.steps : [];
    const ansText = window.QB ? QB.answerText(q) : String(q.a || '');
    if (hintOnly) {
      return {
        title: (q.anim && q.anim.title) || '🧑‍🏫 教官黑板思路提示',
        context: String(q.q || ''),
        source: 'builtin',
        steps: [
          Object.assign({}, raw[0] || { visual: 'formula', data: { lines: [String(q.q || '').slice(0, 72)], rule: '先圈出题目里的关键条件！' }, caption: '第一步：先画出题意图示。', say: '我们先画图把题目条件看清楚！' }, { speaker: 'weilong' }),
          {
            speaker: 'wolf',
            visual: 'formula',
            data: {
              lines: ['🦊 红狼提醒：我已经看懂教官画的图啦！', '✏️ 现在轮到特种兵自己动脑算一算最终答案～'],
              rule: '💡 不剧透提示：关掉黑板选出你的答案，交卷后还能看小队完整讲解与必背口诀！'
            },
            caption: '教官的图画得太清楚了！特种兵快去选答案吧，交卷后我们再揭晓完整算式！',
            say: '教官的图画得太清楚了！特种兵快去算一算选出答案吧，交卷后我们再揭晓完整算式！'
          }
        ]
      };
    }
    const out = [];
    raw.forEach((st, idx) => {
      const sp = idx === 0 ? 'weilong' : (idx === raw.length - 1 ? 'stinger' : 'wolf');
      const copy = Object.assign({}, st, { speaker: sp });
      if (idx === 1 && q.o && q.o.length >= 2) {
        const wrongOpt = q.o.find(x => String(x) !== String(ansText)) || q.o[0];
        const two = Math.random() < 0.5 ? [String(ansText), String(wrongOpt)] : [String(wrongOpt), String(ansText)];
        copy.quiz = {
          q: '🎯 威龙教官随堂点名：根据黑板上的图，你觉得正确答案是哪一个？',
          opts: two,
          ans: two.indexOf(String(ansText)),
          rightSay: '漂亮！特种兵一下就看穿了规律，太强了！',
          wrongSay: '别急，红狼刚才也差点选错，再仔细看看黑板上的图和数量关系，再选一次！'
        };
      }
      out.push(copy);
    });
    return { title: (q.anim && q.anim.title) || '🎬 三角洲小队互动微课', context: String(q.q || '') + ' 解析：' + String(q.e || ''), source: 'builtin', steps: out };
  }

  /** 离线/兜底 6 幕多角色剧本（断网时依然有故事、交互白板、找茬、变式、口诀） */
  function fallbackQuestionScript(q) {
    const ansText = window.QB ? QB.answerText(q) : String(q.a || '');
    const stem = String(q.q || '').replace(/\s+/g, ' ').slice(0, 96);
    const exp = String(q.e || '按步骤仔细检查关键条件，就能稳稳做对！');
    const wrongOpt = (q.o && q.o.find(x => String(x) !== String(ansText))) || '凭感觉随便猜';
    const opts = [String(ansText), String(wrongOpt)];
    if (Math.random() < 0.5) opts.reverse();
    const isFrac = /分数|几分之几|\d+\/\d+/.test(stem + exp);
    return {
      title: '🎬 三角洲小队 6 幕错题精讲',
      context: `题目：${stem}；正确答案：${ansText}；解析：${exp}`,
      source: 'local',
      steps: [
        {
          speaker: 'weilong',
          visual: 'story',
          data: { badge: '🎯 第 1 幕 · 战前审题', headline: '先看清敌人（题干）到底在问什么！', body: stem },
          caption: '全队集合！做错题一点都不可怕，咱们先一起把题干里的关键数字和问题圈出来。',
          say: '全队集合！做错题一点都不可怕，我们先一起把题目里的关键数字和条件圈出来。'
        },
        isFrac ? {
          speaker: 'weilong',
          visual: 'fraction_lab',
          data: { total: 4, filled: 1, prompt: '动手点一点下面方格涂色，感受“平均分成几份、取其中几份”！' },
          caption: '威龙教官打开了互动实验板！动手点一点小方块，亲眼看看分数是怎么变出来的。',
          say: '我打开了互动实验板！你亲手点一点屏幕上的小方块，感受一下平均分和取几份的关系。'
        } : {
          speaker: 'weilong',
          visual: 'steps',
          data: { items: ['① 找已知条件：圈出题目给出的数字与关键词', '② 看清最终问题：到底求什么、单位是什么', '③ 一步步列式或推导，算完回头检验'] },
          caption: '按这三步拆解，再难的题目也会立刻现出原形！',
          say: '按这三步拆解题目，先找已知条件，再看清问题，最后一步步推导，再难的题都能解开！'
        },
        {
          speaker: 'wolf',
          visual: 'compare',
          data: { bad: '红狼踩坑：看漏关键词，急着算直接蒙了一个答案', good: '正确突破口：' + exp.slice(0, 62) },
          caption: '教官等等！我刚才也掉坑里了，原来漏看了关键条件！特种兵快帮我选出正确答案！',
          say: '教官等等！我刚才也差点掉坑里了！特种兵，你快帮我找找茬，选出正确答案吧！',
          quiz: {
            q: '🎯 帮红狼纠错：结合上面的突破口，这道题的正确答案应该是？',
            opts,
            ans: opts.indexOf(String(ansText)),
            rightSay: '哇，太厉害了！多亏你帮我纠错，我一下子就明白了！',
            wrongSay: '哈哈，咱俩想到一块去了，但那是红狼踩的坑哦，看看绿色框再选一次！'
          }
        },
        {
          speaker: 'weilong',
          visual: 'formula',
          data: { lines: ['✅ 正确答案：' + ansText, '📝 完整思路：' + exp], rule: '核心原则：一步一验算，绝不跳步！' },
          caption: '把完整步骤写在黑板上，看懂每一步的来龙去脉，比背答案重要十倍！',
          say: '正确答案是：' + ansText + '。' + exp.replace(/[×]/g, '乘').replace(/÷/g, '除以')
        },
        {
          speaker: 'wolf',
          visual: 'steps',
          data: { items: ['🔍 举一反三检验：如果下次遇到换了数字的同类题，第一步该做什么？'] },
          caption: '威龙教官说光听懂还不够，咱们来一题举一反三小测验！',
          say: '教官说光听懂还不够，来答一道举一反三小问题，答对就能找蜂医领口诀啦！',
          quiz: {
            q: '🎯 举一反三验收：下次再遇到同类题，最稳妥的第一步是？',
            opts: ['先圈出题目里的关键条件和数字，按步骤推导', '凭第一眼感觉直接选一个顺眼的'],
            ans: 0,
            rightSay: '满分通过！这下真把这道题彻底吃透了！',
            wrongSay: '可不能凭感觉蒙哦，选更稳妥的做法再试一次！'
          }
        },
        {
          speaker: 'stinger',
          visual: 'formula',
          data: { lines: ['🏆 错题攻坚圆满通关！', '💡 有疑问随时在下方输入栏问威龙教官哦～'], rule: '🩺 蜂医必背口诀：审清题、找关键、避开红狼易错坑，同类题一枪秒杀！' },
          caption: '太棒了特种兵！今天又消灭了一只拦路虎，记住这句口诀，下次考试稳稳拿满分！',
          say: '太棒了特种兵！记住蜂医的通关口诀：审清题、找关键、避开易错坑，下次遇到同类题一定稳稳拿满分！'
        }
      ]
    };
  }

  function fallbackLessonScript(subKey, subName, unit, focusLesson) {
    const pts = (unit.keypoints || unit.points || []).slice(0, 4);
    const lessons = (unit.lessons || []).slice(0, 4);
    const firstPt = pts[0] || '先抓住本单元的核心主题与重点';
    const titleStr = String(focusLesson || unit.title || '');
    const isSimaguang = focusLesson ? /司马光/.test(focusLesson) : /司马光/.test(titleStr);
    const isMathFrac = subKey === 'math' && /分数/.test(titleStr + pts.join(''));
    const isMathPeri = subKey === 'math' && /周长|长方形|正方形/.test(titleStr + pts.join(''));
    const step1 = isSimaguang
      ? {
          speaker: 'weilong',
          visual: 'story_stage',
          data: {
            scene: 'simaguang',
            text: '群儿戏于庭，一儿登瓮，足跌没水中。众皆弃去，光持石击瓮破之，水迸，儿得活。',
            trans: '一群小孩在庭院里玩耍，一个小孩爬上大水缸，失足掉进水里淹没了。其他小孩都吓得抛下他跑了，只有司马光拿起石头砸破大水缸，水猛地涌出来，小孩得救了。'
          },
          turns: [
            { speaker: 'weilong', say: '看画面里的大水缸！一个小朋友失足掉进了水缸里，别人都吓跑了，只有司马光拿着石头准备砸缸救人！' },
            { speaker: 'wolf', say: '教官，文言文里的“瓮”是什么呀？为什么司马光不直接拉他出来，非要砸破它呢？' },
            { speaker: 'weilong', say: '红狼问得太好了！瓮就是口小肚子大的大陶缸，小孩力气小拉不动，砸破缸让水喷出来救人最快！你快点一下砸缸按钮看看！' }
          ],
          caption: '点一点「🪨 砸缸」看水迸动画，还可以点「🔄 白话译文」对照原文！',
          say: '快点一下砸缸按钮，看看司马光是怎么机智救人的！'
        }
      : (isMathPeri
        ? {
            speaker: 'weilong',
            visual: 'rect_perimeter',
            data: { w: 8, h: 5, unit: '厘米', label: '长方形训练场' },
            turns: [
              { speaker: 'weilong', say: '图形一周的长度就是周长！快点下面的按钮，让小蚂蚁沿着长方形四条边爬一圈！' },
              { speaker: 'wolf', say: '教官，是不是把长和宽加起来就行了呀？' },
              { speaker: 'weilong', say: '哈哈红狼可别漏了另外两条边！长方形有两条长和两条宽，所以周长等于长加宽的和再乘二！' }
            ],
            caption: '点按钮让小蚂蚁沿四条边爬一圈，亲眼看周长怎么算出来！',
            say: '点按钮让小蚂蚁沿四条边爬一圈，亲眼看周长怎么算出来！'
          }
        : (isMathFrac
          ? {
              speaker: 'weilong',
              visual: 'fraction_lab',
              data: { total: 6, filled: 2, prompt: '动手点一点方格涂色，或按 +/- 改变总份数！' },
              turns: [
                { speaker: 'weilong', say: '咱们来玩披萨切分实验！平均分成六份，涂色两份就是六分之二！' },
                { speaker: 'wolf', say: '教官，如果切得一大一小不均匀，也能叫六分之二吗？' },
                { speaker: 'weilong', say: '绝对不行！记住分数的铁律：必须“平均分”才行！快点下面方块试试看！' }
              ],
              caption: '点击小方块给披萨涂色，感受平均分与分数的关系！',
              say: '点击小方块给披萨涂色，感受平均分与分数的关系！'
            }
          : {
              speaker: 'weilong',
              visual: subKey === 'math' ? 'bar_model' : 'story',
              data: subKey === 'math'
                ? { title: titleStr + ' · 线段图思维', bars: [{ label: '基础量', val: 12, color: '#38bdf8' }, { label: '比较量', val: 24, color: '#f59e0b' }], formula: '先画线段图找数量关系，再列式！' }
                : { badge: `📘 ${subName} · 情境导入`, headline: titleStr, body: `本课包含：${lessons.join('、') || '核心新知识'}。今天威龙教官带你把核心考点彻底打通！` },
              caption: `欢迎来到《${subName}》${titleStr}！咱们用 6 幕互动小课堂把新课彻底学明白！`,
              say: `欢迎来到${subName}，${titleStr}！今天威龙教官带你用六幕互动小课堂把新课彻底学明白！`
            }));

    const visual2 = isSimaguang
      ? {
          visual: 'word_match',
          data: {
            prompt: '把左边的古文重点字，和右边正确的白话意思配对连起来！',
            pairs: [
              { word: '瓮(wèng)', tip: '口小肚大的大陶缸' },
              { word: '没(mò)', tip: '淹没、沉入水中' },
              { word: '皆(jiē)', tip: '全、都的意思' },
              { word: '迸(bèng)', tip: '水猛地涌出喷射' }
            ]
          }
        }
      : (isMathFrac
        ? {
            visual: 'fraction_lab',
            data: { total: 6, filled: 2, prompt: '动手点一点方格涂色，或按 +/- 改变总份数，亲眼看分数怎么变化！' }
          }
        : (subKey === 'chinese'
          ? {
              visual: 'highlight_text',
              data: {
                sentence: (lessons[0] || unit.title) + '：' + (pts[0] || '感受课文中生动形象的好词好句，学会仔细观察生活'),
                highlights: (function () {
                  const list = [];
                  if (lessons[0]) list.push({ word: lessons[0].slice(0, 8), tip: pts[0] || '朗读课文，借助注释理解重点句子的意思！' });
                  if (lessons[1]) list.push({ word: lessons[1].slice(0, 8), tip: pts[1] || '边读边画出生字词和描写人物品质的关键句！' });
                  if (lessons[2]) list.push({ word: lessons[2].slice(0, 8), tip: pts[2] || '试着用自己的话复述课文里的精彩故事！' });
                  if (list.length < 2) list.push({ word: '本单元要点', tip: pts[1] || pts[0] || '抓住人物言行体会美好品质。' });
                  return list;
                })()
              }
            }
          : {
              visual: 'steps',
              data: { items: pts.length ? pts.map((p, i) => `核心考点 ${i + 1}：${p}`) : ['通读本单元课题与学习目标', '圈出核心概念、公式与生词'] }
            }));

    return {
      title: `🎬 6 幕互动精讲 · ${titleStr}`,
      context: `学科：${subName}；课题：${titleStr}；课文：${lessons.join('、')}；核心要点：${pts.join('；')}`,
      source: 'local',
      steps: [
        step1,
        Object.assign({
          speaker: 'weilong',
          caption: isSimaguang
            ? '👆 来玩古文词义连连看：先点左边 1 个字，再点右边对应解释！'
            : (isMathFrac
              ? '👆 点一点中间的小方块给披萨涂色，或按加减号改变份数！'
              : (subKey === 'chinese'
                ? '👆 点一点中间带 🔍 放大镜的蓝色词卡，切换查看每一课重点解析！'
                : '看清屏幕中间这几条核心考点，每一步都很关键！')),
          say: isSimaguang
            ? '来玩古文词义连连看吧！先点左边的古文字，再点右边正确的白话解释！'
            : (isMathFrac
              ? '点一点屏幕中间的小方块涂色，或者按加减号，亲眼看看分数是怎么变化的！'
              : (subKey === 'chinese'
                ? '点一点屏幕中间带放大镜的词卡按钮，就能切换查看每一课的重点解析哦！'
                : '看清屏幕中间这几条核心考点，跟着威龙教官一起记住它们！'))
        }, visual2),
        {
          speaker: 'wolf',
          visual: 'compare',
          data: { bad: '红狼误区：预习只翻一眼目录就跳过，结果做题时一头雾水', good: '高效预习法：先抓核心要点「' + firstPt.slice(0, 34) + '」' },
          caption: '教官，我以前预习总是随便扫一眼就完事，怪不得上课跟不上！特种兵来帮我选对方法吧！',
          say: '教官，我以前预习总是随便扫一眼就完事，怪不得做题老出错！特种兵快来帮我选出正确方法！',
          quiz: {
            q: '🎯 帮红狼纠错：学习本单元时，下面哪一项是我们的核心目标？',
            opts: [firstPt.slice(0, 28), '不用看课本要点，直接凭感觉猜答案'],
            ans: 0,
            rightSay: '太棒了！红狼给你竖大拇指，抓准核心要点就能稳稳通关！',
            wrongSay: '哈哈，那是红狼偷懒的误区哦，看看上面第一项再选一次！'
          }
        },
        {
          speaker: 'weilong',
          visual: 'table',
          data: {
            headers: ['本单元课文 / 专题', '预习重点'],
            rows: lessons.length
              ? lessons.map((w, i) => [String(w), pts[i] || '读熟内容、掌握核心概念与例题'])
              : pts.slice(0, 3).map((p, i) => ['核心要点 ' + (i + 1), p])
          },
          caption: '这张白板对照表把本单元所有干货都浓缩在一起了，上课前看一眼心里特别有底！',
          say: '这张白板对照表把本单元所有干货都浓缩在一起了，跟着看一遍，心里就特别有底！'
        },
        {
          speaker: 'wolf',
          visual: 'steps',
          data: { items: ['🎯 预习验收：学完这一课，马上就要挑战 5 道预习闯关题！', '💡 有任何不懂的地方，现在就能在下方输入框直接向威龙教官举手提问！'] },
          caption: '教官，我现在信心满满！特种兵也来通过最后一关小检测吧！',
          say: '教官，我听完信心满满！特种兵也来通过最后一道小检测吧！',
          quiz: {
            q: '🎯 举一反三：预习完本单元微课后，下一步做什么最能检验自己真懂了？',
            opts: ['立刻去完成 5 道预习闯关题，错题再问教官', '合上平板什么也不练'],
            ans: 0,
            rightSay: '满分答对！快去拿预习赏金解锁同步巩固吧！',
            wrongSay: '光听不练容易忘哦，选第一个试试！'
          }
        },
        {
          speaker: 'stinger',
          visual: 'formula',
          data: {
            lines: ['📘 本课通关：' + unit.title, '🎁 下一步：完成 5 道预习闯关题（+0.05 分），自动解锁同步巩固！'],
            rule: '🩺 蜂医必背口诀：先听小队抓重点，动手互动记得牢，遇到不懂就举手！'
          },
          caption: '预习微课圆满结束！记住蜂医的口诀，现在关掉黑板去完成 5 道预习题领赏金吧！',
          say: '预习微课圆满结束！记住蜂医的口诀：先听小队抓重点，动手互动记得牢，现在去完成五道预习题领赏金吧！'
        }
      ]
    };
  }

  /** 调用腾讯云免费大模型即时生成 OpenMAIC 完整 6 幕深度互动剧本（支持数学参数化动态图解：线段图 bar_model / 周长蚂蚁爬圈 rect_perimeter / 分数实验 fraction_lab） */
  async function generateQuestionScriptAI(q) {
    const gl = window.Course ? Course.gradeLabel() : '三年级';
    const ansText = window.QB ? QB.answerText(q) : String(q.a || '');
    const qStr = String(q.q || '');
    const isMath = /[0-9＋+\-×÷=厘米分米千米米周长面积分数倍]|应用|计算|多少/.test(qStr);
    const mathVisHint = isMath
      ? `第2幕必须选最适合这道数学题的**参数化动态图解**（不要写空话）：
- 倍比/和差/加减/行程应用题 -> visual="bar_model", data:{"title":"线段图分析","bars":[{"label":"已知量名称","val":12,"color":"#38bdf8"},{"label":"所求/比较量","val":24,"color":"#f59e0b"}],"formula":"列式与得数"}
- 长方形/正方形周长题 -> visual="rect_perimeter", data:{"w":8,"h":5,"unit":"厘米","label":"长方形菜地"}
- 分数题 -> visual="fraction_lab", data:{"total":6,"filled":2,"prompt":"点方块涂色"}
- 纯计算/竖式题 -> visual="steps", data:{"items":["① 具体第一步算式","② 具体第二步算式","③ 验算"]}`
      : `第2幕 visual="highlight_text", data:{"sentence":"题干核心句","highlights":[{"word":"关键词1","tip":"具体解释"},{"word":"关键词2","tip":"具体解释"}]}`;

    const prompt = `你是小学${gl}《三角洲特训营》OpenMAIC 多智能体课堂导演。围绕下面题目写 6 幕深度互动白板课（威龙 weilong / 红狼 wolf / 蜂医 stinger），紧凑纯JSON（勿加markdown，不要写×÷符号，写乘/除以）：
题目：${qStr}
正确答案：${ansText}
解析：${String(q.e || '')}

要求：
1. 第1幕 visual="story"（生活场景引出题意），必须带 **3轮完整对话闭环 turns**：[weilong读题画重点, wolf提出真实疑惑, weilong当场解答并引出画图]（绝不能让wolf提问没下文！）；
2. ${mathVisHint}；
3. 第3幕 speaker="wolf", visual="compare"（红狼真实错解 bad vs 正解 good + 2选1纠错 quiz）；
4. 第4幕 speaker="weilong", visual="formula"（分步完整算式/推理 + ✅ 答案：${ansText}）；
5. 第5幕 speaker="wolf", visual="formula"（换数字的举一反三变式 2选1 quiz）；
6. 第6幕 speaker="stinger", visual="formula"（必背通关口诀）。
输出：{"title":"🎬 ...","steps":[...6幕...]}`;
    const raw = await Promise.race([
      AIHelper.askText(prompt),
      new Promise((_, rej) => setTimeout(() => rej(new Error('AI 备课超时')), 28000))
    ]);
    const parsed = extractJson(raw);
    if (!parsed || !Array.isArray(parsed.steps) || parsed.steps.length < 4) throw new Error('剧本解析失败');
    parsed.context = `题目：${qStr}；答案：${ansText}；解析：${String(q.e || '')}`;
    parsed.source = 'ai';
    return parsed;
  }

  async function generateLessonPart1AI(subKey, subName, unit, focusLesson) {
    const gl = window.Course ? Course.gradeLabel() : '三年级';
    const rawPts = (unit.keypoints || unit.points || []).join('；').slice(0, 260);
    // 关键：选定具体单篇课文时（如《25 掌声》），绝不把含其他课文名的整单元要点塞进 prompt，防止 AI 被带偏讲成《司马光》！
    const pts = focusLesson ? `专讲《${focusLesson}》这一篇课文的真实故事情节、重点词句与人物品质` : rawPts;
    const lessons = focusLesson ? String(focusLesson) : (unit.lessons || []).join('、').slice(0, 140);
    const topicTitle = focusLesson ? `${focusLesson}（${unit.title}）` : unit.title;
    const isSimaguang = focusLesson ? /司马光/.test(focusLesson) : /司马光/.test(unit.title);
    const focusGuard = focusLesson ? `【铁律】本节课只专讲《${focusLesson}》这一篇课文，严禁提及或讲成《司马光》或本单元其他课文！` : '';
    const isMathFrac = subKey === 'math' && /分数/.test(topicTitle + pts);
    const isMathPeri = subKey === 'math' && /周长|长方形|正方形/.test(topicTitle + pts);

    const vis1Rule = isSimaguang
      ? `第1幕 visual="story_stage", data:{"scene":"simaguang","text":"群儿戏于庭，一儿登瓮，足跌没水中。众皆弃去，光持石击瓮破之，水迸，儿得活。","trans":"一群小孩在庭院里玩耍，一个小孩爬上大水缸，失足掉进水里淹没了。其他小孩都吓得抛下他跑了，只有司马光拿起石头砸破大水缸，水猛地涌出来，小孩得救了。"}`
      : (subKey === 'chinese' || subKey === 'english'
        ? `第1幕 visual="story_stage", data:{"scene":"comic","text":"本课真实核心原文/句型","trans":"完整白话译文/中文意思","frames":[{"icon":"🌅","title":"起因/场景","desc":"20字具体画面"},{"icon":"⚡","title":"经过/关键动作","desc":"20字具体画面"},{"icon":"🌟","title":"结果/启发","desc":"20字具体画面"}]}（必须填满3个frames，台词里说“看白板上的三张故事卡片”，不要说“看漫画”或“看分镜”）`
        : (isMathPeri
          ? `第1幕 visual="rect_perimeter", data:{"w":8,"h":5,"unit":"厘米","label":"长方形训练场"}`
          : (isMathFrac
            ? `第1幕 visual="fraction_lab", data:{"total":6,"filled":2,"prompt":"点下面方块涂色，看看涂2份占6份的几分之几"}`
            : (subKey === 'math'
              ? `第1幕 visual="bar_model", data:{"title":"本课典型例题线段图","bars":[{"label":"第一份量","val":12,"color":"#38bdf8"},{"label":"第二份量","val":24,"color":"#f59e0b"}],"formula":"把具体算式写这里"}`
              : `第1幕 visual="story_stage", data:{"scene":"comic","text":"本课核心科学现象","trans":"背后的通俗科学原理","frames":[{"icon":"🔬","title":"观察现象","desc":"..."},{"icon":"⚗️","title":"动手实验","desc":"..."},{"icon":"💡","title":"科学结论","desc":"..."}]}`))));

    const vis2Rule = (subKey === 'chinese' || subKey === 'english')
      ? `第2幕 speaker="weilong", visual="word_match", data:{"prompt":"把左边的难懂字词/单词，和右边正确的意思配对连起来！","pairs":[{"word":"词1","tip":"通俗解释1"},{"word":"词2","tip":"通俗解释2"},{"word":"词3","tip":"通俗解释3"},{"word":"词4","tip":"通俗解释4"}]}, turns:[{"speaker":"weilong","say":"先来玩词义连连看，把重点词记牢！"},{"speaker":"wolf","say":"教官，这几个词里哪个最容易考呀？"},{"speaker":"weilong","say":"把四个词都配对成功，等会儿做题就能一秒选对！"}]`
      : (isMathFrac
        ? `第2幕 speaker="weilong", visual="steps", data:{"items":["分母：下面的数表示总共平均分成几份","分子：上面的数表示取了其中几份","平均分：必须每份大小完全相同才能用分数表示"]}, turns:[{"speaker":"weilong","say":"记住分数的三要素！分母在下面，表示一共平均分成几份。"},{"speaker":"wolf","say":"教官，那分子和分母我老搞混，怎么一眼记住呀？"},{"speaker":"weilong","say":"记住口诀：妈妈在下面托着孩子！分母在下面，分子在上面，而且必须平均分！"}]`
        : `第2幕 speaker="weilong", visual="steps", data:{"items":["① 具体审题条件","② 具体列式/推理步骤","③ 验算与单位检查"]}, turns:[{"speaker":"weilong","say":"第一步先找准题目里的关键条件和数字！"},{"speaker":"wolf","say":"教官，第二步列式的时候最容易在哪出错呀？"},{"speaker":"weilong","say":"千万别漏掉单位和括号，算完再用第三步倒推验算一遍！"}]`);

    const prompt = `你是小学${gl}《${subName}》特级名师，正在用 OpenMAIC 多角色互动课堂精讲《${topicTitle}》（要点：${pts || '本课核心内容'}）。${focusGuard}
严禁说目录废话！必须讲真实原文/例题，且不要出现×÷符号（写乘/除以）。
仅输出前半堂课（第1~3幕）紧凑纯JSON（勿加markdown代码块）：
- ${vis1Rule}
  并且第1幕**必须带完整 3 轮对话闭环 turns**（每句22~38字）：
  [ {"speaker":"weilong","say":"讲解画面与原文/例题"}, {"speaker":"wolf","say":"提出一个小学生真实会问的具体疑惑（如瓮是什么/为什么这样算）"}, {"speaker":"weilong","say":"当场用大白话直接回答红狼刚才的疑惑，形成完整闭环！"} ]
- ${vis2Rule}（键名严格用 word 和 tip，绝不用其他键名！）
- 第3幕 speaker="wolf", visual="compare", data:{"bad":"红狼真实读错/理解错/算错的例子","good":"正确读法/理解/算法"}, quiz:{"q":"2选1真实纠错题","opts":["正确项","错误项"],"ans":0,"rightSay":"答对表扬并解释","wrongSay":"温柔指出错因"}
格式：{"title":"🎬 精讲 · ${focusLesson || unit.title}","steps":[第1幕, 第2幕, 第3幕]}`;
    const raw = await Promise.race([
      AIHelper.askText(prompt),
      new Promise((_, rej) => setTimeout(() => rej(new Error('AI 备课超时')), 26000))
    ]);
    const parsed = extractJson(raw);
    if (!parsed || !Array.isArray(parsed.steps) || parsed.steps.length < 3) throw new Error('微课解析失败');
    parsed.steps = parsed.steps.slice(0, 3);
    parsed.context = `学科：${subName}；课题：${topicTitle}；要点：${pts}`;
    parsed.source = 'ai';
    return parsed;
  }

  async function generateLessonPart2AI(subKey, subName, unit, part1, focusLesson) {
    const gl = window.Course ? Course.gradeLabel() : '三年级';
    const topicTitle = focusLesson ? `${focusLesson}（${unit.title}）` : unit.title;
    const p1Summary = (part1.steps || []).map((s, i) => `第${i + 1}幕:${s.caption || ''}`).join('；').slice(0, 220);
    const prompt = `你是小学${gl}《${subName}》特级名师，接续刚才的前3幕（${p1Summary}），为《${topicTitle}》写后半堂课（第4~6幕）紧凑纯JSON（勿加markdown代码块），必须是有干货的具体对比、考试真题与必考考点：
- 第4幕 speaker="weilong", visual="table", data:{"headers":["对比项/考点","具体例子与解析"],"rows":[["项1","具体例子1"],["项2","具体例子2"],["项3","具体例子3"]]}, turns:[{"speaker":"weilong","say":"讲解对照表重点"},{"speaker":"wolf","say":"问一个对比里的细节"},{"speaker":"stinger","say":"蜂医温柔补充回答红狼的问题"}]
- 第5幕 speaker="wolf", visual="formula", data:{"lines":["本课高频考试真题"],"rule":"先思考再选答案"}, caption:"红狼出题考考你！", say:"听完讲解，来挑战一道考试真题吧！", quiz:{"q":"1道具体的本课真实考题","opts":["选项A","选项B"],"ans":0,"rightSay":"答对解析","wrongSay":"错因提示"}
- 第6幕 speaker="stinger", visual="formula", data:{"lines":["考点1:...","考点2:...","考点3:..."],"rule":"🩺 蜂医必背通关口诀：..."}, caption:"蜂医总结本课必考口诀！", say:"本课必考要点都记牢啦，记住蜂医口诀，考试稳稳拿满分！"
输出：{"steps":[第4幕, 第5幕, 第6幕]}`;
    const raw = await Promise.race([
      AIHelper.askText(prompt),
      new Promise((_, rej) => setTimeout(() => rej(new Error('后半课超时')), 24000))
    ]);
    const parsed = extractJson(raw);
    if (!parsed || !Array.isArray(parsed.steps) || parsed.steps.length < 2) throw new Error('后半课解析失败');
    return parsed.steps.slice(0, 3);
  }

  /** 渲染白板画面（参数化数学动态图解 + 具象情景互动舞台 + 词义配对小游戏 + 激光笔聚焦，100% 兼容 iOS 10.3.4） */
  function renderVisual(st, interactiveState) {
    const d = st.data || {};
    const laserIdx = interactiveState.laserIdx != null ? interactiveState.laserIdx : -1;

    // 1. 语文/科学具象情景互动舞台（含真正可点击砸缸的《司马光》大水缸 + 通用3格分镜 + 翻牌白话译文）
    if (st.visual === 'story_stage') {
      const showTrans = !!interactiveState.showTrans;
      if (d.scene === 'simaguang') {
        const smashed = !!interactiveState.smashed;
        return `<div class="maic-svg-wrap">
          <svg viewBox="0 0 420 185" xmlns="http://www.w3.org/2000/svg">
            <rect width="420" height="185" fill="#dbeafe" rx="8"/>
            <rect y="138" width="420" height="47" fill="#86efac"/>
            <circle cx="372" cy="34" r="18" fill="#fde047"/>
            <rect x="26" y="42" width="12" height="98" fill="#92400e"/>
            <circle cx="32" cy="36" r="24" fill="#22c55e"/>
            <!-- 真正的古代陶土大水缸（带卷边缸口、缸颈、圆鼓缸身、底座） -->
            <ellipse cx="215" cy="142" rx="56" ry="12" fill="#451a03" opacity="0.35"/>
            <path d="M168,78 C154,102 158,136 184,144 L246,144 C272,136 276,102 262,78 Z" fill="#9a3412" stroke="#431407" stroke-width="2.5"/>
            <ellipse cx="215" cy="76" rx="52" ry="12" fill="#c2410c" stroke="#431407" stroke-width="2.5"/>
            <ellipse cx="215" cy="76" rx="42" ry="7.5" fill="${smashed ? '#7c2d12' : '#38bdf8'}"/>
            <text x="215" y="122" fill="#fef3c7" font-size="13" font-weight="bold" text-anchor="middle">大水缸(瓮)</text>
            ${smashed ? `
              <!-- 砸破裂缝 + 喷涌水流（水迸） + 获救小孩 -->
              <polyline points="236,88 244,104 234,116 248,134" fill="none" stroke="#fef08a" stroke-width="3.5" class="maic-anim-shake"/>
              <path d="M244,114 Q285,110 315,142 L262,146 Z" fill="#38bdf8" opacity="0.9" class="maic-anim-splash"/>
              <circle cx="292" cy="120" r="6" fill="#0ea5e9" class="maic-anim-bounce"/>
              <circle cx="312" cy="130" r="5" fill="#38bdf8" class="maic-anim-bounce"/>
              <text x="278" y="96" fill="#0369a1" font-size="12.5" font-weight="bold" text-anchor="middle">💦 水迸！</text>
              <circle cx="362" cy="118" r="11" fill="#fed7aa" stroke="#9a3412" stroke-width="1.5"/>
              <rect x="353" y="130" width="18" height="20" rx="5" fill="#22c55e"/>
              <text x="362" y="98" fill="#15803d" font-size="12" font-weight="bold" text-anchor="middle">🎉 儿得活</text>
            ` : `
              <!-- 落水小孩呼救 + 司马光持石准备砸缸 -->
              <circle cx="215" cy="64" r="10" fill="#fed7aa" stroke="#9a3412" stroke-width="1.5" class="maic-anim-float"/>
              <text x="215" y="48" fill="#dc2626" font-size="12" font-weight="bold" text-anchor="middle">救命！没水中</text>
              <circle cx="110" cy="108" r="11" fill="#fed7aa" stroke="#7c2d12" stroke-width="1.5"/>
              <rect x="101" y="120" width="18" height="24" rx="5" fill="#2563eb"/>
              <text x="110" y="92" fill="#1e3a8a" font-size="12" font-weight="bold" text-anchor="middle">司马光(持石)</text>
              <polygon points="130,104 146,98 152,110 136,116" fill="#64748b" stroke="#1e293b" stroke-width="1.5" class="maic-anim-fly"/>
            `}
          </svg>
          <div style="margin-top:8px;display:flex;justify-content:center;flex-wrap:wrap">
            <button type="button" class="btn small ${smashed ? 'ghost' : 'orange'}" data-smash="1" style="margin:0 6px 4px 0;${smashed ? 'background:#334155;color:#fff;border:none' : ''}">${smashed ? '🔄 复原水缸再看一遍' : '🪨 点我帮司马光砸缸看「水迸」'}</button>
            ${d.trans ? `<button type="button" class="btn small green" data-trans="1" style="margin-bottom:4px">${showTrans ? '🙈 收起白话译文' : '🔄 点我看白话译文'}</button>` : ''}
          </div>
          ${d.text ? `<div class="maic-svg-sub">📖 <b>原文：</b>${esc(d.text)}</div>` : ''}
          ${(showTrans && d.trans) ? `<div class="maic-trans-box">💬 <b>白话译文：</b>${esc(d.trans)}</div>` : ''}
        </div>`;
      }
      let frames = Array.isArray(d.frames) ? d.frames.slice(0, 3)
        : (Array.isArray(d.panels) ? d.panels.slice(0, 3)
        : (Array.isArray(d.scenes) ? d.scenes.slice(0, 3) : []));
      if (!frames.length) {
        const srcTxt = toText(d.text || d.trans || st.caption || st.say || '');
        const sents = srcTxt.split(/[。！？；\n]+/).map(x => x.trim()).filter(Boolean);
        frames = [
          { icon: '🌅', title: '场景引入', desc: sents[0] || toText(st.turns && st.turns[0] && st.turns[0].say) || '先看本课故事背景与核心场景' },
          { icon: '⚡', title: '关键细节', desc: sents[1] || toText(st.turns && st.turns[1] && st.turns[1].say) || '抓住人物言行与最关键的变化' },
          { icon: '🌟', title: '核心收获', desc: sents[2] || toText(st.turns && st.turns[2] && st.turns[2].say) || '体会人物品质与本课必考重点' }
        ];
      }
      return `<div class="maic-svg-wrap" style="padding:10px">
        ${frames.length ? `<div style="display:flex;justify-content:space-between;margin-bottom:8px">${frames.map((fr, fi) => `
          <div class="maic-frame-card ${laserIdx === fi ? 'maic-laser' : ''}" style="width:31.5%;background:rgba(30,41,59,0.9);border:1.5px solid rgba(56,189,248,0.35);border-radius:10px;padding:8px 6px;text-align:center">
            <div style="font-size:20px;margin-bottom:3px">${esc(fr.icon || (fi + 1))}</div>
            <div style="font-size:12.5px;font-weight:800;color:#fde047;margin-bottom:3px"><span class="maic-laser-dot" style="display:${laserIdx === fi ? 'inline-block' : 'none'}"></span>${esc(toText(fr.title))}</div>
            <div style="font-size:11.5px;color:#cbd5e1;line-height:1.45">${esc(toText(fr.desc))}</div>
          </div>`).join('')}</div>` : ''}
        ${d.text ? `<div class="maic-svg-sub">📖 ${esc(d.text)}</div>` : ''}
        ${d.trans ? `<div style="margin-top:8px;text-align:left"><button type="button" class="btn small green" data-trans="1">${showTrans ? '🙈 收起解析/译文' : '🔄 点我看白话译文/原理'}</button></div>` : ''}
        ${(showTrans && d.trans) ? `<div class="maic-trans-box">💬 ${esc(d.trans)}</div>` : ''}
      </div>`;
    }

    // 2. 数学参数化动态线段图（倍比/和差/加减应用题分步画图演示）
    if (st.visual === 'bar_model') {
      const bars = (Array.isArray(d.bars) && d.bars.length) ? d.bars.slice(0, 4) : [{ label: '已知量', val: 12, color: '#38bdf8' }, { label: '比较量', val: 24, color: '#f59e0b' }];
      const stepShow = interactiveState.barStep != null ? interactiveState.barStep : bars.length;
      const maxVal = Math.max.apply(null, bars.map(b => Math.max(1, Number(b.val) || 10)));
      const h = 38 + bars.length * 42 + 28;
      let svgRows = '';
      bars.forEach((b, bi) => {
        const y = 36 + bi * 42;
        const val = Math.max(1, Number(b.val) || 10);
        const w = Math.max(36, Math.round((val / maxVal) * 250));
        const vis = bi < stepShow;
        const col = b.color || ['#38bdf8', '#f59e0b', '#34d399', '#a78bfa'][bi % 4];
        svgRows += `<text x="12" y="${y + 18}" fill="#e2e8f0" font-size="12.5" font-weight="bold">${esc(String(b.label || ('量' + (bi + 1))).slice(0, 7))}</text>`;
        if (vis) {
          svgRows += `<rect x="108" y="${y}" width="${w}" height="26" rx="6" fill="${col}" stroke="${laserIdx === bi ? '#facc15' : '#fff'}" stroke-width="${laserIdx === bi ? 3 : 1.2}"/>`;
          svgRows += `<text x="${108 + w + 8}" y="${y + 18}" fill="#fde047" font-size="13" font-weight="bold">${esc(b.valText || String(val))}</text>`;
        } else {
          svgRows += `<rect x="108" y="${y}" width="${w}" height="26" rx="6" fill="none" stroke="#475569" stroke-dasharray="4,4"/>`;
        }
      });
      return `<div class="maic-math-box">
        <div class="maic-hl-guide">📐 数学动态线段图：点下面按钮分步看画图过程！</div>
        <svg viewBox="0 0 420 ${h}" xmlns="http://www.w3.org/2000/svg">
          <text x="12" y="20" fill="#6ee7b7" font-size="13.5" font-weight="bold">${esc(d.title || '线段图分析')}</text>
          ${svgRows}
          ${(stepShow >= bars.length && d.formula) ? `<text x="12" y="${h - 8}" fill="#fef08a" font-size="13.5" font-weight="bold">✅ ${esc(d.formula)}</text>` : ''}
        </svg>
        <div style="margin-top:6px">
          <button type="button" class="btn small orange" data-barstep="1">▶ 分步演示画图（已画 ${Math.min(stepShow, bars.length)}/${bars.length} 条）</button>
        </div>
      </div>`;
    }

    // 3. 数学周长蚂蚁爬圈动态演示
    if (st.visual === 'rect_perimeter') {
      const rw = Math.max(1, Number(d.w) || 8), rh = Math.max(1, Number(d.h) || 5), unit = d.unit || '厘米';
      const side = interactiveState.periSide != null ? interactiveState.periSide : 4;
      const sum = (side >= 1 ? rw : 0) + (side >= 2 ? rh : 0) + (side >= 3 ? rw : 0) + (side >= 4 ? rh : 0);
      const c = i => side >= i ? '#facc15' : '#475569';
      return `<div class="maic-math-box">
        <div class="maic-hl-guide">🐜 周长爬圈实验：点按钮让小蚂蚁沿四条边走一圈！</div>
        <svg viewBox="0 0 420 175" xmlns="http://www.w3.org/2000/svg">
          <rect x="95" y="38" width="230" height="96" fill="rgba(52,211,153,0.14)"/>
          <line x1="95" y1="38" x2="325" y2="38" stroke="${c(1)}" stroke-width="${side >= 1 ? 5 : 2.5}"/>
          <line x1="325" y1="38" x2="325" y2="134" stroke="${c(2)}" stroke-width="${side >= 2 ? 5 : 2.5}"/>
          <line x1="325" y1="134" x2="95" y2="134" stroke="${c(3)}" stroke-width="${side >= 3 ? 5 : 2.5}"/>
          <line x1="95" y1="134" x2="95" y2="38" stroke="${c(4)}" stroke-width="${side >= 4 ? 5 : 2.5}"/>
          <text x="210" y="28" fill="#fef08a" font-size="13.5" font-weight="bold" text-anchor="middle">长 = ${rw}${unit}</text>
          <text x="342" y="90" fill="#38bdf8" font-size="13" font-weight="bold">宽=${rh}</text>
          <text x="210" y="156" fill="#a7f3d0" font-size="13" font-weight="bold" text-anchor="middle">已走周长：${sum} ${unit}${side >= 4 ? '（公式：(长+宽)×2 = ' + (2 * (rw + rh)) + unit + '）' : ''}</text>
          <text x="210" y="92" fill="#e2e8f0" font-size="14" font-weight="bold" text-anchor="middle">${esc(d.label || '长方形')}</text>
        </svg>
        <div style="margin-top:6px">
          <button type="button" class="btn small green" data-peri="1">🐜 ${side >= 4 ? '重新爬一圈' : '走下一条边 (' + side + '/4)'}</button>
        </div>
      </div>`;
    }

    // 4. 古文/英语词义配对小游戏（真正有用的互动：左手点词、右手点解释）
    if (st.visual === 'word_match') {
      const rawPairs = Array.isArray(d.pairs) ? d.pairs.slice(0, 4) : [];
      const pairs = rawPairs.map((p, pi) => ({
        id: pi,
        word: String(p.word || p.term || p.key || ('词' + (pi + 1))),
        tip: String(p.tip || p.meaning || p.explain || p.desc || p.definition || '结合句意理解')
      }));
      if (!interactiveState.matchOrder) {
        const ord = pairs.map((_, i) => i);
        if (ord.length >= 2) { const tmp = ord[0]; ord[0] = ord[ord.length - 1]; ord[ord.length - 1] = tmp; }
        if (ord.length >= 4) { const tmp = ord[1]; ord[1] = ord[2]; ord[2] = tmp; }
        interactiveState.matchOrder = ord;
      }
      const matched = interactiveState.matched || {};
      const selL = interactiveState.selL != null ? interactiveState.selL : -1;
      const errR = interactiveState.errR != null ? interactiveState.errR : -1;
      const doneCnt = Object.keys(matched).length;
      return `<div class="maic-hl">
        <div class="maic-hl-guide">🎮 词义连连看：先点左边 1 个词，再点右边对应解释（已配对 ${doneCnt}/${pairs.length}）</div>
        <div class="maic-match-grid">
          <div class="maic-match-col">
            ${pairs.map(p => `<button type="button" class="maic-mcard ${matched[p.id] ? 'ok' : (selL === p.id ? 'sel' : '')}" data-ml="${p.id}">${matched[p.id] ? '✅ ' : '🔹 '}${esc(p.word)}</button>`).join('')}
          </div>
          <div class="maic-match-col">
            ${interactiveState.matchOrder.map(rid => {
              const p = pairs[rid];
              if (!p) return '';
              return `<button type="button" class="maic-mcard ${matched[p.id] ? 'ok' : (errR === p.id ? 'err' : '')}" data-mr="${p.id}">${matched[p.id] ? '✅ ' : ''}${esc(p.tip)}</button>`;
            }).join('')}
          </div>
        </div>
        ${doneCnt >= pairs.length && pairs.length > 0 ? '<div class="maic-hl-tip">🎉 全部配对通关！这些重点词的意思你已经彻底记住啦！</div>' : ''}
      </div>`;
    }

    if (st.visual === 'svg_scene') {
      const safeSvg = sanitizeSvg(d.svg || '');
      if (safeSvg) {
        return `<div class="maic-svg-wrap">
          ${safeSvg}
          ${d.subtitle ? `<div class="maic-svg-sub">📖 ${esc(d.subtitle)}</div>` : ''}
        </div>`;
      }
      return `<div class="maic-story">
        <div class="maic-story-badge">🎬 动画场景</div>
        <div class="maic-story-bd">${esc(d.subtitle || st.caption || '')}</div>
      </div>`;
    }
    if (st.visual === 'story') {
      return `<div class="maic-story">
        <div class="maic-story-badge">${esc(d.badge || '🎯 战前情境导入')}</div>
        <div class="maic-story-hd">${esc(d.headline || '')}</div>
        <div class="maic-story-bd">${esc(d.body || '')}</div>
      </div>`;
    }
    if (st.visual === 'fraction_lab') {
      const total = interactiveState.fracTotal || Math.max(2, Math.min(8, Number(d.total) || 4));
      const filled = Math.min(total, interactiveState.fracFilled != null ? interactiveState.fracFilled : Math.max(1, Number(d.filled) || 1));
      const cells = [];
      for (let i = 0; i < total; i++) {
        cells.push(`<button type="button" class="maic-fcell ${i < filled ? 'on' : ''}" data-fcell="${i}">${i < filled ? '🍕' : ''}</button>`);
      }
      return `<div class="maic-flab">
        <div class="maic-hl-guide">👆 互动实验：点击下面小方块给披萨涂色，或按 ➖/➕ 改变总份数</div>
        <div class="maic-flab-top">
          <span class="maic-flab-val">${filled} / ${total}</span>
          <span class="maic-flab-desc">平均分成 <b>${total}</b> 份，涂色 <b>${filled}</b> 份（占 ${total} 分之 ${filled}）</span>
        </div>
        <div class="maic-flab-bar">${cells.join('')}</div>
        <div class="maic-flab-ctrl">
          <button type="button" class="btn small ghost" data-fadj="-1" style="background:#334155;color:#fff;border:none">➖ 少分1份</button>
          <button type="button" class="btn small green" data-fadj="1">➕ 多分1份</button>
        </div>
      </div>`;
    }
    if (st.visual === 'highlight_text') {
      const sent = String(d.sentence || '');
      const rawHls = Array.isArray(d.highlights) ? d.highlights : [];
      const hls = rawHls.map((h, hi) => ({
        word: String((h && (h.word || h.term || h.key || h.text)) || ('词' + (hi + 1))),
        tip: String((h && (h.tip || h.meaning || h.explain || h.desc || h.definition || h.note)) || '结合句子上下文体会这个词的意思！')
      }));
      const activeIdx = interactiveState.hlIdx != null ? interactiveState.hlIdx : 0;
      const curTip = hls[activeIdx] ? `${hls[activeIdx].word}：${hls[activeIdx].tip}` : '点击上方按钮查看重点解析！';
      return `<div class="maic-hl">
        <div class="maic-hl-sent">「${esc(sent)}」</div>
        <div class="maic-hl-guide">👆 请点下面带 🔍 的词卡按钮，切换查看每一条重点解析：</div>
        <div class="maic-hl-chips">${hls.map((h, hi) => `<button type="button" class="maic-hl-chip ${hi === activeIdx ? 'on' : ''}" data-hl="${hi}">🔍 ${esc(h.word)}${hi === activeIdx ? ' ✓' : ' · 点我看'}</button>`).join('')}</div>
        <div class="maic-hl-tip">💡 ${esc(curTip)}</div>
      </div>`;
    }
    if (st.visual === 'steps') {
      const items = Array.isArray(d.items) ? d.items : [];
      return `<div class="maic-steps">${items.map((txt, i) => `
        <div class="maic-step-row ${laserIdx === i ? 'maic-laser' : ''}">
          <span class="maic-step-num">${laserIdx === i ? '🔴' : (i + 1)}</span>
          <span class="maic-step-txt">${esc(toText(txt))}</span>
        </div>`).join('')}</div>`;
    }
    if (st.visual === 'compare') {
      return `<div class="maic-cmp">
        <div class="maic-cmp-box bad ${laserIdx === 0 ? 'maic-laser' : ''}"><div class="maic-cmp-hd">${laserIdx === 0 ? '<span class="maic-laser-dot"></span>' : ''}❌ 红狼常见误区</div><div class="maic-cmp-bd">${esc(toText(d.bad))}</div></div>
        <div class="maic-cmp-box good ${laserIdx >= 1 ? 'maic-laser' : ''}"><div class="maic-cmp-hd">${laserIdx >= 1 ? '<span class="maic-laser-dot"></span>' : ''}✅ 威龙正确思路</div><div class="maic-cmp-bd">${esc(toText(d.good))}</div></div>
      </div>`;
    }
    if (st.visual === 'table') {
      const h = Array.isArray(d.headers) ? d.headers : ['重点', '要点'];
      const rows = Array.isArray(d.rows) ? d.rows : [];
      return `<table class="maic-tbl">
        <tr>${h.map(x => `<th>${esc(toText(x))}</th>`).join('')}</tr>
        ${rows.map((r, ri) => `<tr class="maic-tbl-row ${laserIdx === ri ? 'maic-laser' : ''}">${(Array.isArray(r) ? r : [r, '']).map((c, ci) => `<td>${(ci === 0 && laserIdx === ri) ? '<span class="maic-laser-dot"></span>' : ''}${esc(toText(c))}</td>`).join('')}</tr>`).join('')}
      </table>`;
    }
    if (st.visual === 'trees') {
      const n = d.gaps || 5, stepX = 300 / n;
      let svg = `<svg viewBox="0 0 360 120" style="width:100%;max-width:360px;height:125px"><line x1="30" y1="88" x2="330" y2="88" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>`;
      for (let i = 0; i < n; i++) {
        const x1 = 30 + i * stepX, x2 = x1 + stepX;
        svg += `<line x1="${x1}" y1="82" x2="${x1}" y2="94" stroke="#94a3b8" stroke-width="2"/><text x="${(x1 + x2) / 2}" y="108" fill="#a7f3d0" font-size="11" text-anchor="middle">${d.dist}m</text>`;
      }
      svg += `<line x1="330" y1="82" x2="330" y2="94" stroke="#94a3b8" stroke-width="2"/>`;
      if (d.showTrees) {
        const startI = d.mode === 'none' ? 1 : 0;
        const endI = d.mode === 'both' ? n : n - 1;
        for (let i = startI; i <= endI; i++) svg += `<text x="${30 + i * stepX}" y="68" font-size="24" text-anchor="middle">🌳</text>`;
      }
      return svg + `</svg>`;
    }
    if (st.visual === 'bars') {
      const wA = 220, wB = Math.max(70, Math.round(220 * ((d.valB || 1) / Math.max(1, d.valA || 2))));
      return `<svg viewBox="0 0 360 130" style="width:100%;max-width:360px;height:130px">
        <text x="14" y="42" fill="#fde047" font-size="14" font-weight="bold">${esc(d.labelA || '甲')}</text>
        <rect x="65" y="24" width="${wB}" height="24" rx="6" fill="#34d399"/>
        <rect x="${65 + wB}" y="24" width="${wA - wB}" height="24" rx="6" fill="${d.phase === 2 && !d.askBig ? '#ef4444' : '#f59e0b'}"/>
        <text x="${65 + wB + (wA - wB) / 2}" y="40" fill="#0f172a" font-size="11" font-weight="bold" text-anchor="middle">+${esc(d.diff)}</text>
        <text x="14" y="92" fill="#93c5fd" font-size="14" font-weight="bold">${esc(d.labelB || '乙')}</text>
        <rect x="65" y="74" width="${wB}" height="24" rx="6" fill="#38bdf8"/>
        ${d.phase === 2 && d.askBig ? `<rect x="${65 + wB}" y="74" width="${wA - wB}" height="24" rx="6" fill="none" stroke="#fde047" stroke-width="2" stroke-dasharray="4,3"/><text x="${65 + wB + (wA - wB) / 2}" y="90" fill="#fde047" font-size="11" text-anchor="middle">补${esc(d.diff)}</text>` : ''}
        <text x="300" y="64" fill="#fef08a" font-size="13" font-weight="bold">共 ${esc(d.sum)}</text>
      </svg>`;
    }
    if (st.visual === 'chicken_rabbit') {
      let row = '';
      const cnt = Math.min(10, d.heads || 6);
      for (let i = 0; i < cnt; i++) {
        const isRab = d.phase === 2 && i < (d.rabbits || 0);
        row += `<div style="display:inline-block;margin:4px 6px;text-align:center"><div style="font-size:28px">${isRab ? '🐰' : '🐔'}</div><div style="font-size:11px;color:${isRab ? '#fde047' : '#a7f3d0'}">${isRab ? '4条腿(+2)' : '2条腿'}</div></div>`;
      }
      return `<div style="text-align:center">${row}<div style="margin-top:8px;font-size:13px;color:#fde047;font-weight:bold">${d.phase === 1 ? `全当成鸡：${d.heads}×2 = ${d.allChickenLegs} 条腿` : `多出 ${d.extraLegs} 条腿 → 换出 ${d.rabbits} 只兔子！`}</div></div>`;
    }
    if (st.visual === 'cycle') {
      const pat = d.pattern || [];
      const targetIdx = d.rem === 0 ? pat.length - 1 : d.rem - 1;
      const balls = pat.map((c, idx) => `<div style="display:inline-block;margin:0 8px;text-align:center">
        <div style="width:40px;height:40px;line-height:36px;border-radius:50%;background:${c.hex};border:${d.highlight && idx === targetIdx ? '4px solid #fde047' : '2px solid #fff'};font-weight:900;color:#fff;font-size:15px">${esc(c.name)}</div>
        <div style="font-size:11px;color:#cbd5e1;margin-top:4px">第${idx + 1}个</div>
      </div>`).join('');
      return `<div style="text-align:center"><div style="font-size:12px;color:#a7f3d0;margin-bottom:10px">循环周期 = ${d.k}</div><div>${balls}</div>${d.highlight ? `<div style="margin-top:10px;font-size:14px;color:#fde047;font-weight:bold">${d.pos} ÷ ${d.k} = ${d.groups} 组 …… 余 ${d.rem}</div>` : ''}</div>`;
    }
    if (st.visual === 'flow') {
      const arrow = d.reverse ? '⬅' : '➡';
      return `<div style="text-align:center;font-size:15px;font-weight:bold;line-height:2.2">
        <div style="color:${d.reverse ? '#fde047' : '#a7f3d0'}">${d.reverse ? '⏪ 火车倒着开（加变减，乘变除）' : '⏩ 按题意正着画'}</div>
        <div style="font-size:17px;margin-top:6px">
          <span style="padding:4px 10px;border-radius:8px;background:#1e3a2f;border:1px solid #34d399">${esc(d.start)}</span>
          <span style="margin:0 5px;color:#fde047">${arrow} ${d.reverse ? '÷' + d.mul : '×' + d.mul}</span>
          <span style="padding:4px 10px;border-radius:8px;background:#1e3a2f;border:1px solid #34d399">${d.reverse ? esc(d.mid) : '?'}</span>
          <span style="margin:0 5px;color:#fde047">${arrow} ${d.reverse ? '-' + d.add : '+' + d.add}</span>
          <span style="padding:4px 10px;border-radius:8px;background:#3b2414;border:1px solid #fbbf24;color:#fde047">${esc(d.end)}</span>
        </div>
      </div>`;
    }
    if (st.visual === 'segments') {
      const n = d.pts || 4, gap = 280 / (n - 1), names = 'ABCDEFG';
      let svg = `<svg viewBox="0 0 340 120" style="width:100%;max-width:340px;height:125px"><line x1="30" y1="88" x2="310" y2="88" stroke="#fde047" stroke-width="3"/>`;
      if (d.showArcs) {
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
          const x1 = 30 + i * gap, x2 = 30 + j * gap, h = 16 + (j - i) * 14;
          svg += `<path d="M ${x1} 86 Q ${(x1 + x2) / 2} ${86 - h} ${x2} 86" fill="none" stroke="${i === 0 ? '#34d399' : '#38bdf8'}" stroke-width="1.8" opacity="0.85"/>`;
        }
      }
      for (let i = 0; i < n; i++) {
        const x = 30 + i * gap;
        svg += `<circle cx="${x}" cy="88" r="5" fill="#fff"/><text x="${x}" y="108" fill="#fde047" font-size="13" font-weight="bold" text-anchor="middle">${names[i]}</text>`;
      }
      return svg + `</svg>`;
    }
    return `<div style="width:100%;text-align:left;padding:4px 8px">
      ${(d.lines || []).map((l, li) => `<div class="maic-form-line ${laserIdx === li ? 'maic-laser' : ''}" style="font-size:16px;font-weight:800;color:#fef08a;margin:7px 0;line-height:1.5;padding:4px 6px;border-radius:7px">${laserIdx === li ? '<span class="maic-laser-dot"></span>' : ''}${esc(toText(l))}</div>`).join('')}
      ${d.rule ? `<div style="margin-top:10px;padding:8px 12px;border-radius:9px;background:rgba(52,211,153,0.18);border:1px solid #34d399;color:#a7f3d0;font-size:13.5px;font-weight:bold">${esc(toText(d.rule))}</div>` : ''}
    </div>`;
  }

  /** 强校验补全每一幕台词与多轮对话，彻底杜绝 AI 漏写 say/turns 导致的“显示发言中却静音” */
  function normalizeStep(st) {
    if (!st || typeof st !== 'object') return st;
    if (!st.speaker || !ROLES[st.speaker]) st.speaker = 'weilong';
    const d = st.data || {};
    const hasTurns = Array.isArray(st.turns) && st.turns.filter(t => t && toText(t.say).trim()).length >= 2;
    if (hasTurns) {
      st.turns = st.turns.filter(t => t && toText(t.say).trim()).map(t => ({
        speaker: ROLES[t.speaker] ? t.speaker : st.speaker,
        say: toText(t.say).trim()
      }));
      if (!st.say) st.say = st.turns[0].say;
      if (!st.caption) st.caption = st.turns[0].say;
      return st;
    }
    let say = toText(st.say).trim();
    if (!say) {
      if (st.visual === 'steps' && Array.isArray(d.items) && d.items.length) {
        const txts = d.items.map(toText).filter(Boolean);
        if (txts.length >= 2) {
          st.turns = [
            { speaker: 'weilong', say: '先看第一条核心要点：' + txts[0] },
            { speaker: 'wolf', say: '教官，那下面这一条也很关键吧：' + txts[1] },
            { speaker: 'weilong', say: txts[2] ? ('没错！再加上第三条：' + txts[2] + '，全部记住就稳了！') : '没错！把这两条结合起来理解，做题绝对不会错！' }
          ];
          say = st.turns[0].say;
        } else {
          say = '请看白板上的核心步骤：' + txts.join('。');
        }
      } else if (st.visual === 'word_match' && Array.isArray(d.pairs) && d.pairs.length) {
        say = '来玩词义连连看！先点左边的重点词，再点右边正确的解释，把它们全部配对连起来！';
      } else if (st.visual === 'compare') {
        st.turns = [
          { speaker: 'wolf', say: '教官救命，我刚才犯了个错：' + toText(d.bad) },
          { speaker: 'weilong', say: '红狼别急，正确的思路是：' + toText(d.good) + '。特种兵快来选出正确答案帮红狼纠错！' }
        ];
        say = st.turns[0].say;
      } else if (st.visual === 'table' && Array.isArray(d.rows) && d.rows.length) {
        say = '快看白板上的重点对照表：' + d.rows.slice(0, 3).map(r => toText(r)).join('；');
      } else if (st.visual === 'formula') {
        say = toText((d.lines || []).join('。')) + (d.rule ? '。' + toText(d.rule) : '');
      } else if (st.visual === 'fraction_lab') {
        say = '动手点一点中间的小方块给披萨涂色，或者按加减号，亲眼看看分数怎么变化！';
      } else if (st.visual === 'bar_model') {
        say = '跟着威龙教官看数学动态线段图，先找数量关系再列算式！';
      } else if (st.visual === 'rect_perimeter') {
        say = '看小蚂蚁沿着四条边爬一圈，四条边加起来的总长度就是周长！';
      } else {
        say = toText(st.caption || d.headline || d.body || d.text || '请跟着白板一起学习本幕的核心重点！');
      }
    }
    st.say = say.replace(/×/g, '乘').replace(/÷/g, '除以');
    if (!st.caption) st.caption = st.say;
    return st;
  }

  function ensureOverlay() {
    let ov = document.getElementById('chalkOverlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'chalkOverlay';
      ov.addEventListener('click', e => { if (e.target === ov) MAIC.close(); });
      document.body.appendChild(ov);
    }
    ov.classList.remove('hidden');
    return ov;
  }

  function showLoading(title) {
    const ov = ensureOverlay();
    ov.innerHTML = `<div class="chalk-box">
      <div class="chalk-head">
        <div class="chalk-title">${esc(title || '📡 三角洲小队备课中…')}</div>
        <button type="button" class="btn small ghost" id="chalkClose" style="background:#334155;color:#fff;border:none">✖ 取消</button>
      </div>
      <div class="maic-squad-bar">
        ${['weilong', 'wolf', 'stinger'].map(id => `<div class="maic-agent active"><img src="${ROLES[id].img}" alt="${ROLES[id].name}"><div><div class="maic-ag-name">${ROLES[id].name}</div><div class="maic-ag-tag" style="color:${ROLES[id].color}">${ROLES[id].tag}</div></div></div>`).join('')}
      </div>
      <div class="chalk-stage" style="flex-direction:column;text-align:center;min-height:180px">
        <div style="font-size:36px;margin-bottom:10px">🎬</div>
        <div style="font-size:16px;font-weight:800;color:#fef08a">威龙教官 + 红狼 + 蜂医 正在联手编写 6 幕互动白板课…</div>
        <div style="font-size:12.5px;color:#94a3b8;margin-top:6px">含真人多角色配音、动手互动演示、红狼找茬与举手答疑（约 5~10 秒）</div>
      </div>
    </div>`;
    const btn = document.getElementById('chalkClose');
    if (btn) btn.onclick = () => MAIC.close();
  }

  function playScript(script, opts) {
    opts = opts || {};
    const steps = (script && Array.isArray(script.steps)) ? script.steps.map(normalizeStep) : [];
    if (!steps.length) return;
    const ov = ensureOverlay();
    let idx = 0;
    const quizPassed = {};
    let interactiveState = {};
    let qaPanel = null; // { loading, history: [{ role:'u'|'a'|'w', text, points }] }
    let qaHistory = [];
    let turnToken = 0;
    let animTimer = null;
    const clearAnimTimer = () => { if (animTimer) { clearInterval(animTimer); animTimer = null; } };

    window.onSpeechEngineChange = function (eng) {
      const tag = document.getElementById('maicVoiceTag');
      if (!tag) return;
      if (eng === 'ms') {
        tag.textContent = '🎙 微软真人';
        tag.style.background = 'rgba(16,185,129,0.22)';
        tag.style.color = '#6ee7b7';
      } else {
        tag.textContent = '🔊 备用语音';
        tag.style.background = 'rgba(245,158,11,0.22)';
        tag.style.color = '#fde047';
      }
    };

    const drawStep = (skipSpeak) => {
      const st = steps[idx];
      const sp = ROLES[st.speaker] || ROLES.weilong;
      const totalShown = script.expectTotal ? Math.max(steps.length, script.expectTotal) : steps.length;
      const pct = Math.round(((idx + 1) / totalShown) * 100);
      const hasQuiz = st.quiz && Array.isArray(st.quiz.opts) && st.quiz.opts.length >= 2;
      const needQuiz = hasQuiz && !quizPassed[idx];
      const srcBadge = script.fromCloud ? '☁️ 云端共享课库' : (script.source === 'ai' ? '✨ AI 深度精讲' : (script.source === 'builtin' ? '🎬 矢量精讲' : '⚠️ 离线精简版'));
      const cleanCap = toText(st.caption || st.say || '跟着白板一步一步看重点！').replace(/^(威龙教官|红狼|蜂医)[：:]\s*/, '');
      const curEng = (window.Speech && Speech.lastEngine === 'ms') ? '🎙 微软真人' : '🎙 语音就绪';

      ov.innerHTML = `<div class="chalk-box">
        <div class="chalk-head">
          <div class="chalk-title">${esc(script.title || '🎬 三角洲小队互动课堂')} <span class="maic-src-tag">${srcBadge} · ${idx + 1}/${totalShown}</span> <span id="maicVoiceTag" class="maic-src-tag">${curEng}</span></div>
          <div style="display:flex;align-items:center">
            ${(script.source === 'local' && opts.onRetryAI) ? '<button type="button" class="btn small amber" id="maicRetryAI" style="margin-right:6px">🔄 重试 AI 精讲</button>' : ''}
            ${(script.source === 'ai' && opts.onRegen) ? '<button type="button" class="btn small ghost" id="maicRegenBtn" style="margin-right:6px;background:#1e293b;color:#94a3b8;border:none" title="重新生成并更新云端课库">🔄 重生</button>' : ''}
            <button type="button" class="btn small ghost" id="chalkClose" style="background:#334155;color:#fff;border:none">✖ 关闭</button>
          </div>
        </div>
        <div class="chalk-prog"><div style="width:${pct}%"></div></div>
        <div class="maic-squad-bar">
          ${['weilong', 'wolf', 'stinger'].map(id => {
            const r = ROLES[id], on = (!qaPanel && r.id === sp.id) || (qaPanel && r.id === 'weilong');
            return `<div class="maic-agent ${on ? 'active' : ''}" style="${on ? 'border-color:' + r.color : ''}">
              <img src="${r.img}" alt="${r.name}">
              <div><div class="maic-ag-name">${r.name}</div><div class="maic-ag-tag" style="color:${on ? r.color : '#94a3b8'}">${on ? (qaPanel ? '🙋 现场答疑' : '🎙 发言中') : r.tag}</div></div>
            </div>`;
          }).join('')}
        </div>

        ${qaPanel ? `
          <div class="chalk-stage" style="display:block;text-align:left">
            <div style="font-size:12.5px;color:#fde68a;font-weight:800;margin-bottom:6px">🙋 威龙教官连续答疑室（可继续追问，记住上下文）</div>
            <div class="maic-qa-hist" id="maicQaHist">
              ${(qaPanel.history || []).map(h => {
                if (h.role === 'u') return `<div class="maic-qa-item u">🙋 <b>特种兵：</b>${esc(h.text)}</div>`;
                if (h.role === 'w') return `<div class="maic-qa-item w">🐺 <b>红狼插话：</b>${esc(h.text)}</div>`;
                return `<div class="maic-qa-item a">🎖️ <b>威龙教官：</b>${esc(h.text)}${(h.points && h.points.length) ? '<div style="margin-top:4px;font-size:12px;color:#a7f3d0">' + h.points.map((pt, pi) => `• ${esc(pt)}`).join('<br>') + '</div>' : ''}</div>`;
              }).join('')}
              ${qaPanel.loading ? `<div style="padding:10px 0;text-align:center;color:#a7f3d0;font-size:13.5px;font-weight:700">🧑‍🏫 威龙教官正在结合白板为你解答…</div>` : ''}
            </div>
            ${!qaPanel.loading ? `<div class="row" style="margin-top:6px">
              <button type="button" class="btn small green" id="qaReplayBtn">🔊 重听最后一条</button>
              <button type="button" class="btn small orange" id="qaResumeBtn">✅ 懂了，回到课堂</button>
            </div>` : ''}
          </div>
        ` : `
          <div class="chalk-stage">${renderVisual(st, interactiveState)}</div>
          ${(Array.isArray(st.turns) && st.turns.length >= 2) ? `
            <div class="maic-turns" id="maicTurnsBox">
              ${st.turns.map((t, ti) => {
                const tr = ROLES[t.speaker] || ROLES.weilong;
                return `<div class="maic-turn-row ${ti === 0 ? 'speaking' : ''}" data-tidx="${ti}">
                  <span class="maic-turn-who" style="color:${tr.color}">${tr.name}：</span>
                  <span>${esc(t.say || '')}</span>
                </div>`;
              }).join('')}
            </div>
          ` : `
            <div class="maic-dialogue" style="border-left:4px solid ${sp.color}">
              <b style="color:${sp.color}">${sp.name}：</b>${esc(cleanCap)}
            </div>
          `}
          ${hasQuiz ? `<div class="maic-quiz-box">
            <div class="maic-quiz-q">${esc(st.quiz.q)}</div>
            <div class="maic-quiz-opts">${st.quiz.opts.map((opt, oi) => `<button type="button" class="maic-qbtn ${quizPassed[idx] && oi === st.quiz.ans ? 'ok' : ''}" data-mq="${oi}">${'ABCD'[oi]}. ${esc(opt)}</button>`).join('')}</div>
            <div class="maic-quiz-fb" id="maicQuizFb">${quizPassed[idx] ? '✅ 互动过关！点下方「下一幕」继续听讲' : '👆 请先点选答案解锁下一幕'}</div>
          </div>` : ''}
        `}

        <div class="maic-ask-bar">
          <input type="text" id="maicAskIn" placeholder="🙋 听不懂？点此打字或用键盘 🎙 问威龙教官…" autocomplete="off">
          <button type="button" class="btn small purple" id="maicAskBtn" style="white-space:nowrap">🙋 举手问</button>
        </div>

        <div class="chalk-ctrl">
          <div>
            <button type="button" class="btn small ghost" id="chalkPrev" style="background:#334155;color:#fff;border:none" ${idx === 0 || qaPanel ? 'disabled' : ''}>⏮ 上一幕</button>
            <button type="button" class="btn small green" id="chalkReplay" ${qaPanel ? 'disabled' : ''}>🔊 重听</button>
            <button type="button" class="btn small orange" id="chalkNext" ${needQuiz || qaPanel ? 'disabled' : ''}>${idx < steps.length - 1 ? '下一幕 ⏭' : '🔁 重播'}</button>
          </div>
          <span style="font-size:12px;color:#94a3b8">${qaPanel ? '🙋 举手答疑中' : (needQuiz ? '🎯 请先答题解锁下一幕' : (idx < steps.length - 1 ? '听完点「下一幕 ⏭」继续' : '已到最后一幕'))}</span>
        </div>
      </div>`;

      document.getElementById('chalkClose').onclick = () => { turnToken++; clearAnimTimer(); MAIC.close(); };
      const retryBtn = document.getElementById('maicRetryAI');
      if (retryBtn && opts.onRetryAI) retryBtn.onclick = () => { clearAnimTimer(); opts.onRetryAI(); };
      const regenBtn = document.getElementById('maicRegenBtn');
      if (regenBtn && opts.onRegen) regenBtn.onclick = () => { clearAnimTimer(); turnToken++; opts.onRegen(); };
      document.getElementById('chalkPrev').onclick = () => { if (idx > 0) { clearAnimTimer(); idx--; interactiveState = {}; drawStep(); } };
      document.getElementById('chalkReplay').onclick = () => { playStepSpeech(); };
      document.getElementById('chalkNext').onclick = () => {
        clearAnimTimer();
        if (idx < steps.length - 1) {
          idx++;
          interactiveState = {};
          if (idx === steps.length - 1 && window.Points && Points.maicLessonDone) {
            Points.maicLessonDone(script.title || 'lesson', script.title || '互动微课');
          }
          drawStep();
        } else {
          idx = 0; interactiveState = {}; drawStep();
        }
      };

      // 交互白板事件：分数切分实验盘
      ov.querySelectorAll('[data-fcell]').forEach(btn => btn.onclick = () => {
        const ci = Number(btn.dataset.fcell);
        const curF = interactiveState.fracFilled != null ? interactiveState.fracFilled : (Number((st.data || {}).filled) || 1);
        interactiveState.fracFilled = (ci + 1 === curF) ? Math.max(0, ci) : (ci + 1);
        drawStep(true);
      });
      ov.querySelectorAll('[data-fadj]').forEach(btn => btn.onclick = () => {
        const delta = Number(btn.dataset.fadj);
        const curT = interactiveState.fracTotal || (Number((st.data || {}).total) || 4);
        const nextT = Math.max(2, Math.min(8, curT + delta));
        interactiveState.fracTotal = nextT;
        if (interactiveState.fracFilled != null && interactiveState.fracFilled > nextT) interactiveState.fracFilled = nextT;
        drawStep(true);
      });
      // 交互白板事件：司马光砸缸 & 白话译文翻牌 & 数学线段图分步 & 周长爬圈 & 词义连连看
      const smashBtn = ov.querySelector('[data-smash]');
      if (smashBtn) smashBtn.onclick = () => {
        interactiveState.smashed = !interactiveState.smashed;
        if (interactiveState.smashed && window.SoundFX) SoundFX.success();
        drawStep(true);
      };
      const transBtn = ov.querySelector('[data-trans]');
      if (transBtn) transBtn.onclick = () => {
        interactiveState.showTrans = !interactiveState.showTrans;
        drawStep(true);
      };
      const barBtn = ov.querySelector('[data-barstep]');
      if (barBtn) barBtn.onclick = () => {
        const totalB = ((st.data && st.data.bars) || []).length || 2;
        const curB = interactiveState.barStep != null ? interactiveState.barStep : totalB;
        interactiveState.barStep = curB >= totalB ? 1 : curB + 1;
        interactiveState.laserIdx = interactiveState.barStep - 1;
        drawStep(true);
      };
      const periBtn = ov.querySelector('[data-peri]');
      if (periBtn) periBtn.onclick = () => {
        const curS = interactiveState.periSide != null ? interactiveState.periSide : 4;
        interactiveState.periSide = curS >= 4 ? 1 : curS + 1;
        if (interactiveState.periSide === 4 && window.SoundFX) SoundFX.success();
        drawStep(true);
      };
      ov.querySelectorAll('[data-ml]').forEach(btn => btn.onclick = () => {
        const id = Number(btn.dataset.ml);
        if (interactiveState.matched && interactiveState.matched[id]) return;
        interactiveState.selL = id;
        interactiveState.errR = -1;
        drawStep(true);
      });
      ov.querySelectorAll('[data-mr]').forEach(btn => btn.onclick = () => {
        const rid = Number(btn.dataset.mr);
        if (interactiveState.selL == null || interactiveState.selL < 0) return window.UI && UI.toast('请先点左边 1 个词！');
        if (interactiveState.matched && interactiveState.matched[rid]) return;
        if (interactiveState.selL === rid) {
          interactiveState.matched = interactiveState.matched || {};
          interactiveState.matched[rid] = true;
          interactiveState.selL = -1;
          interactiveState.errR = -1;
          if (window.SoundFX) SoundFX.success();
          drawStep(true);
        } else {
          interactiveState.errR = rid;
          drawStep(true);
          if (window.UI) UI.toast('再想想哦，看看左边词和右边意思是否对应！');
        }
      });
      // 交互白板事件：课文关键词点击拆解
      ov.querySelectorAll('[data-hl]').forEach(btn => btn.onclick = () => {
        interactiveState.hlIdx = Number(btn.dataset.hl);
        drawStep(true);
      });

      // 随堂互动问答事件
      if (hasQuiz && !qaPanel) {
        ov.querySelectorAll('[data-mq]').forEach(btn => btn.onclick = () => {
          const picked = Number(btn.dataset.mq);
          const fb = document.getElementById('maicQuizFb');
          if (picked === Number(st.quiz.ans)) {
            quizPassed[idx] = true;
            if (window.SoundFX) SoundFX.success();
            btn.classList.add('ok');
            if (fb) fb.innerHTML = '🎉 <b style="color:#6ee7b7">' + esc(st.quiz.rightSay || '答对啦！继续前进！') + '</b>';
            const nxt = document.getElementById('chalkNext');
            if (nxt) nxt.disabled = false;
            if (st.quiz.rightSay) speakRole(st.quiz.rightSay, sp.id);
          } else {
            btn.classList.add('bad');
            if (fb) fb.innerHTML = '💡 <b style="color:#fde047">' + esc(st.quiz.wrongSay || '再仔细看看白板提示，换一个试试！') + '</b>';
            if (st.quiz.wrongSay) speakRole(st.quiz.wrongSay, 'weilong');
          }
        });
      }

      // 随时举手向教官连续追问事件（保留多轮上下文 + 红狼同桌搭话）
      const runAsk = async () => {
        const inp = document.getElementById('maicAskIn');
        const qTxt = (inp && inp.value || '').trim();
        if (!qTxt) return window.UI && UI.toast('请先输入或用键盘 🎙 说出你不懂的问题');
        turnToken++;
        if (window.Speech) Speech.stopAudio();
        qaHistory.push({ role: 'u', text: qTxt });
        qaPanel = { loading: true, history: qaHistory.slice() };
        drawStep(true);
        const histEl = document.getElementById('maicQaHist');
        if (histEl) histEl.scrollTop = histEl.scrollHeight;
        try {
          const gl = window.Course ? Course.gradeLabel() : '三年级';
          const recentChat = qaHistory.slice(-6).map(h => (h.role === 'u' ? '孩子：' : (h.role === 'w' ? '红狼：' : '威龙：')) + h.text).join('\n');
          const askPrompt = `你是小学${gl}《三角洲特训营》威龙教官。孩子正在听互动白板课，举手连续追问，请结合上下文用小学生听得懂的温暖大白话解答，并让同桌红狼顺带附和一句鼓励/提醒，严格输出纯JSON：
当前课程：${script.title || ''}（${script.context || ''}）
当前第 ${idx + 1} 幕：${st.caption || st.say || ''}
近期对话：
${recentChat}

输出格式：{"answer":"2~3句亲切大白话直接回答（勿写×÷，写乘/除以）","points":["重点1","重点2"],"wolfReply":"红狼1句不超过20字的俏皮搭话"}`;
          const raw = await Promise.race([
            AIHelper.askText(askPrompt),
            new Promise((_, rej) => setTimeout(() => rej(new Error('答疑超时')), 22000))
          ]);
          const obj = extractJson(raw);
          const ans = (obj && obj.answer) ? String(obj.answer) : String(raw || '').trim().slice(0, 180);
          const pts = (obj && Array.isArray(obj.points)) ? obj.points.slice(0, 3) : [];
          const wRep = (obj && obj.wolfReply) ? String(obj.wolfReply) : '';
          if (!qaPanel) return;
          qaHistory.push({ role: 'a', text: ans || '好问题！把这一步再对照白板慢慢看一遍就明白啦！', points: pts });
          if (wRep) qaHistory.push({ role: 'w', text: wRep });
          if (window.Points && Points.maicAsked) Points.maicAsked(qTxt);
          qaPanel = { loading: false, history: qaHistory.slice(), lastSay: ans, lastWolf: wRep };
          drawStep(true);
          const h2 = document.getElementById('maicQaHist');
          if (h2) h2.scrollTop = h2.scrollHeight;
          if (wRep && window.Speech && Speech.prefetch) Speech.prefetch(wRep, 'wolf');
          speakRole(qaPanel.lastSay, 'weilong', () => {
            if (qaPanel && qaPanel.lastWolf) setTimeout(() => speakRole(qaPanel.lastWolf, 'wolf'), 200);
          });
        } catch (e) {
          if (!qaPanel) return;
          const fbAns = '好问题！威龙教官建议你先看白板上的关键条件，把重点词句和步骤一一对应起来，再点「重听」听一遍就懂啦！';
          qaHistory.push({ role: 'a', text: fbAns, points: ['① 圈出最关键的 2 个信息', '② 可以继续打字追问具体哪一步不懂'] });
          qaPanel = { loading: false, history: qaHistory.slice(), lastSay: fbAns };
          drawStep(true);
          speakRole(fbAns, 'weilong');
        }
      };
      const askBtn = document.getElementById('maicAskBtn');
      const askIn = document.getElementById('maicAskIn');
      if (askBtn) askBtn.onclick = runAsk;
      if (askIn) askIn.onkeydown = e => { if (e.key === 'Enter') runAsk(); };
      const qaRep = document.getElementById('qaReplayBtn');
      if (qaRep) qaRep.onclick = () => { if (qaPanel && qaPanel.lastSay) speakRole(qaPanel.lastSay, 'weilong'); };
      const qaRes = document.getElementById('qaResumeBtn');
      if (qaRes) qaRes.onclick = () => { qaPanel = null; drawStep(true); };

      const playStepSpeech = () => {
        const myTok = ++turnToken;
        if (Array.isArray(st.turns) && st.turns.length >= 2) {
          let ti = 0;
          const nextTurn = () => {
            if (myTok !== turnToken || ti >= st.turns.length) return;
            const cur = st.turns[ti];
            const tr = ROLES[cur.speaker] || ROLES.weilong;
            const ovCur = document.getElementById('chalkOverlay');
            if (!ovCur || ovCur.classList.contains('hidden')) return;
            // 后台预加载下一轮的微软真人语音，确保无缝衔接绝不卡顿落兜底！
            if (ti + 1 < st.turns.length && window.Speech && Speech.prefetch) {
              const nxtTurn = st.turns[ti + 1];
              const nr = ROLES[nxtTurn.speaker] || ROLES.weilong;
              Speech.prefetch(nxtTurn.say, nr.voice);
            }
            ovCur.querySelectorAll('.maic-turn-row').forEach(el => {
              el.classList.toggle('speaking', Number(el.dataset.tidx) === ti);
            });
            // 激光笔同步聚焦：按轮次高亮对应步骤/分镜卡/对比框/表格行/公式行
            ovCur.querySelectorAll('.maic-step-row, .maic-tbl-row, .maic-form-line').forEach((el, si) => {
              el.classList.toggle('maic-laser', si === ti);
              const num = el.querySelector('.maic-step-num');
              if (num) num.textContent = (si === ti) ? '🔴' : String(si + 1);
            });
            ovCur.querySelectorAll('.maic-frame-card').forEach((el, fi) => {
              const on = fi === ti;
              el.classList.toggle('maic-laser', on);
              const dot = el.querySelector('.maic-laser-dot');
              if (dot) dot.style.display = on ? 'inline-block' : 'none';
            });
            ovCur.querySelectorAll('.maic-cmp-box').forEach((el, ci) => {
              el.classList.toggle('maic-laser', (ti === 0 && ci === 0) || (ti >= 1 && ci === 1));
            });
            ovCur.querySelectorAll('.maic-agent').forEach((el, ei) => {
              const id = ['weilong', 'wolf', 'stinger'][ei];
              const on = id === tr.id;
              el.classList.toggle('active', on);
              el.style.borderColor = on ? tr.color : '';
              const tg = el.querySelector('.maic-ag-tag');
              if (tg) { tg.textContent = on ? '🎙 发言中' : ROLES[id].tag; tg.style.color = on ? tr.color : '#94a3b8'; }
            });
            ti++;
            speakRole(cur.say, tr.id, () => {
              if (myTok === turnToken && ti < st.turns.length) setTimeout(nextTurn, 180);
            });
          };
          nextTurn();
        } else if (st.say) {
          speakRole(st.say, sp.id);
        }
      };

      const replayBtn = document.getElementById('chalkReplay');
      if (replayBtn) replayBtn.onclick = () => playStepSpeech();

      // 数学线段图 & 周长蚂蚁爬圈：首次进入该幕时自动播放一遍分步动画！
      if (!skipSpeak && !qaPanel) {
        clearAnimTimer();
        if (st.visual === 'bar_model' && interactiveState.barStep == null) {
          const totalB = ((st.data && st.data.bars) || []).length || 2;
          interactiveState.barStep = 1;
          drawStep(true);
          animTimer = setInterval(() => {
            if (interactiveState.barStep < totalB) {
              interactiveState.barStep++;
              interactiveState.laserIdx = interactiveState.barStep - 1;
              drawStep(true);
            } else { clearAnimTimer(); }
          }, 900);
        } else if (st.visual === 'rect_perimeter' && interactiveState.periSide == null) {
          interactiveState.periSide = 1;
          drawStep(true);
          animTimer = setInterval(() => {
            if (interactiveState.periSide < 4) {
              interactiveState.periSide++;
              drawStep(true);
            } else { clearAnimTimer(); }
          }, 750);
        }
        playStepSpeech();
      }
    };
    drawStep();
    return {
      appendSteps(extraSteps) {
        if (!Array.isArray(extraSteps) || !extraSteps.length) return;
        extraSteps.forEach(s => steps.push(normalizeStep(s)));
        script.expectTotal = steps.length;
        const ovNow = document.getElementById('chalkOverlay');
        if (ovNow && !ovNow.classList.contains('hidden')) {
          const nxt = document.getElementById('chalkNext');
          if (nxt && idx < steps.length - 1) nxt.textContent = '下一幕 ⏭';
        }
      }
    };
  }

  const MAIC = {
    close() {
      if (window.Speech) Speech.stopAudio();
      const ov = document.getElementById('chalkOverlay');
      if (ov) { ov.classList.add('hidden'); ov.innerHTML = ''; }
    },
    async openQuestion(q, opts) {
      if (!q) return;
      opts = opts || {};
      if (q.anim && Array.isArray(q.anim.steps) && q.anim.steps.length) {
        return playScript(enrichBuiltInAnim(q, !!opts.hintOnly));
      }
      const cacheKey = 'q2_' + String(q.q || '').slice(0, 60) + '_' + String(q.a || '');
      const cached = getCache(cacheKey);
      if (cached) return playScript(cached);

      showLoading('📡 召唤三角洲小队编写 6 幕互动课…');
      try {
        if (!window.AIHelper || !AIHelper.askText) throw new Error('无 AI 模块');
        const script = await generateQuestionScriptAI(q);
        const ov = document.getElementById('chalkOverlay');
        if (!ov || ov.classList.contains('hidden')) return;
        saveCache(cacheKey, script);
        playScript(script);
      } catch (e) {
        const ov = document.getElementById('chalkOverlay');
        if (!ov || ov.classList.contains('hidden')) return;
        playScript(fallbackQuestionScript(q));
      }
    },
    async openHomeworkMistake(taskText, subName, feedback) {
      const q = {
        q: `【${subName}作业错题】${taskText}`,
        a: '按正确思路订正',
        e: String(feedback || '').replace(/【[^】]+】/g, '').trim().slice(0, 180)
      };
      return MAIC.openQuestion(q, { hintOnly: false });
    },
    async openLesson(subKey, subName, unit, forceFresh, focusLesson) {
      if (!unit) return;
      const lessons = Array.isArray(unit.lessons) ? unit.lessons.filter(Boolean) : [];
      // 若本单元含多篇课文且尚未选定具体哪一篇，先弹出精准选课卡（OpenMAIC 两阶段选课）
      if (focusLesson === undefined && lessons.length > 1) {
        const ov = ensureOverlay();
        ov.innerHTML = `<div class="chalk-box">
          <div class="chalk-head">
            <div class="chalk-title">📚 选择要精讲的课文 · ${esc(unit.title)}</div>
            <button type="button" class="btn small ghost" id="chalkClose" style="background:#334155;color:#fff;border:none">✖ 关闭</button>
          </div>
          <div class="maic-picker" style="margin-top:8px">
            <div style="font-size:13px;color:#fde68a;margin-bottom:10px;font-weight:700">👆 点哪一篇课文，威龙教官 + 红狼 + 蜂医 就专门为你精讲哪一篇：</div>
            ${lessons.map((ls, li) => `<button type="button" class="maic-pick-btn" data-pick="${li}">📖 ${esc(ls)}<small>✨ 含情景动画/互动图解 + 词义配对游戏 + 3轮小队讨论 + 考试真题</small></button>`).join('')}
            <button type="button" class="maic-pick-btn" data-pick="-1" style="border-color:rgba(52,211,153,0.5)">🗺️ 全单元核心知识串讲<small>把本单元所有重点一网打尽</small></button>
          </div>
        </div>`;
        document.getElementById('chalkClose').onclick = () => MAIC.close();
        ov.querySelectorAll('[data-pick]').forEach(btn => btn.onclick = () => {
          const pi = Number(btn.dataset.pick);
          MAIC.openLesson(subKey, subName, unit, forceFresh, pi >= 0 ? lessons[pi] : '');
        });
        return;
      }

      const g = window.Course ? Course.grade() : 3;
      const focusKey = focusLesson ? '_' + String(focusLesson).slice(0, 12) : '_all';
      const cacheKey = `lesson8_g${g}_${subKey}_${unit.id}${focusKey}`;
      const regenCb = () => MAIC.openLesson(subKey, subName, unit, true, focusLesson || '');
      if (!forceFresh) {
        const cached = getCache(cacheKey);
        if (cached && cached.source === 'ai' && cached.steps && cached.steps.length >= 5) {
          return playScript(cached, { onRegen: regenCb });
        }
        // 1. 先查腾讯云共享课库（0.3秒秒开，全站复用，0次AI额度消耗）
        showLoading(`☁️ 正在连接云端共享课库：${focusLesson || unit.title}…`);
        const cloudScript = await fetchCloudCourse(cacheKey);
        const ovCheck = document.getElementById('chalkOverlay');
        if (!ovCheck || ovCheck.classList.contains('hidden')) return;
        if (cloudScript) {
          saveCache(cacheKey, cloudScript);
          return playScript(cloudScript, { onRegen: regenCb });
        }
      }

      // 2. 云端共享课库尚未收录本课时，实时召唤名师 AI 编写并自动入库供全站复用
      showLoading(`📡 名师小队正在深度备课并写入云端课库：${focusLesson || unit.title}…`);
      try {
        if (!window.AIHelper || !AIHelper.askText) throw new Error('无 AI 模块');
        const part1 = await generateLessonPart1AI(subKey, subName, unit, focusLesson || '');
        const ov = document.getElementById('chalkOverlay');
        if (!ov || ov.classList.contains('hidden')) return;
        part1.expectTotal = 6;
        const handle = playScript(part1, { onRegen: regenCb });
        // 后台无缝预加载后 3 幕（对比板书 + 考试真题 + 蜂医口诀），完成后自动同步存入云端共享课库！
        generateLessonPart2AI(subKey, subName, unit, part1, focusLesson || '').then(extra => {
          if (handle && handle.appendSteps) handle.appendSteps(extra);
          saveCache(cacheKey, part1);
          saveCloudCourse(cacheKey, part1);
        }).catch(() => {});
      } catch (e) {
        const ov = document.getElementById('chalkOverlay');
        if (!ov || ov.classList.contains('hidden')) return;
        playScript(fallbackLessonScript(subKey, subName, unit, focusLesson || ''), {
          onRetryAI: regenCb
        });
      }
    },
    /** 实拍课本页面直出 6 幕 OpenMAIC 深度互动微课（100% 忠实于孩子手里真实课本，防新旧版本错位且零侵权） */
    async openFromPhoto(files, subKey, subName, unit) {
      if (!files || !files.length) return;
      const arr = Array.from(files).slice(0, 2);
      showLoading(`📸 正在识别你拍的真实课本页面（${arr.length} 张），名师小队现场备课中…`);
      try {
        if (!window.AIHelper || !AIHelper.callVision) throw new Error('无视觉 AI 模块');
        const dataUrls = [];
        for (let i = 0; i < arr.length; i++) {
          dataUrls.push(await AIHelper.compressImage(arr[i], 1200, 0.82));
        }
        const gl = window.Course ? Course.gradeLabel() : '三年级';
        const prompt = `你是 OpenMAIC 小学${gl}${subName}名师小队编剧（威龙男教师+红狼活泼同桌+蜂医温柔总结）。
请**100% 忠实于这 ${dataUrls.length} 张真实纸质课本照片里的内容**（严禁拿旧版教材记忆篡改），为孩子现场编写一套 6 幕互动白板微课，严格返回如下 JSON（不要输出 JSON 以外的文字）：
{
  "title": "实拍精讲 · 照片中的真实课文/课题名",
  "steps": [
    {
      "badge": "实拍导入·1/6",
      "kind": "story_stage",
      "scene": "generic",
      "frames": ["① 课本核心内容1", "② 课本核心内容2", "③ 课本核心内容3"],
      "original": "从照片中摘录的最关键原文/例题/核心句",
      "translation": "通俗易懂的白话讲解或解题思路",
      "turns": [
        { "who": "weilong", "text": "带孩子看照片中这篇真实课文的开场精讲（40~65字）", "focus": 0 },
        { "who": "wolf", "text": "红狼围绕照片里的重难点提出一个真实疑问（20~35字）", "focus": 1 },
        { "who": "weilong", "text": "威龙教官结合照片原文当场解惑（35~55字）", "focus": 2 }
      ]
    },
    {
      "badge": "互动配对·2/6",
      "kind": "word_match",
      "pairs": [["照片生词/概念1","准确释义1"],["照片生词/概念2","准确释义2"],["照片生词/概念3","准确释义3"]],
      "turns": [
        { "who": "weilong", "text": "讲解照片里最核心的词句或概念（40字）", "focus": 0 },
        { "who": "wolf", "text": "红狼提问易混淆点（20字）", "focus": 1 },
        { "who": "stinger", "text": "蜂医提醒孩子动手点白板连连看（25字）", "focus": 2 }
      ]
    },
    {
      "badge": "重点拆解·3/6",
      "kind": "steps",
      "items": ["① 重点拆解1", "② 重点拆解2", "③ 重点拆解3"],
      "turns": [
        { "who": "weilong", "text": "分步拆解照片课文的写法或例题解法（45字）", "focus": 0 },
        { "who": "wolf", "text": "红狼举一反三提问（25字）", "focus": 1 },
        { "who": "weilong", "text": "威龙表扬并点拨关键技巧（35字）", "focus": 2 }
      ]
    },
    {
      "badge": "易错对比·4/6",
      "kind": "compare",
      "leftTitle": "❌ 常见错误/误区",
      "left": "具体易错点",
      "rightTitle": "✅ 课本正确方法",
      "right": "正确理解/做法",
      "turns": [
        { "who": "wolf", "text": "红狼故意踩坑示范常见错误（25字）", "focus": 0 },
        { "who": "weilong", "text": "威龙教官指出错因并示范正确做法（45字）", "focus": 1 },
        { "who": "stinger", "text": "蜂医总结避坑提醒（25字）", "focus": 1 }
      ]
    },
    {
      "badge": "随堂测验·5/6",
      "kind": "quiz",
      "question": "紧扣照片真实内容出的 1 道选择题",
      "options": ["选项A", "选项B", "选项C"],
      "answer": "正确答案（必须与options之一完全一致）",
      "explain": "一句话解析",
      "turns": [
        { "who": "weilong", "text": "引导孩子根据刚才照片内容动手答题（30字）", "focus": 0 }
      ]
    },
    {
      "badge": "口诀总结·6/6",
      "kind": "summary",
      "rhyme": "4句朗朗上口的记忆口诀",
      "tips": ["要点1", "要点2", "要点3"],
      "turns": [
        { "who": "stinger", "text": "蜂医带孩子念一遍总结口诀，鼓励完成今天作业（45字）", "focus": 0 }
      ]
    }
  ]
}`;
        const raw = await AIHelper.callVision(prompt, dataUrls);
        const ov = document.getElementById('chalkOverlay');
        if (!ov || ov.classList.contains('hidden')) return;
        const parsed = extractJson(raw);
        if (!parsed || !Array.isArray(parsed.steps) || !parsed.steps.length) {
          throw new Error('未能解析出微课剧本，请把课本拍清晰一点重试');
        }
        const script = {
          title: String(parsed.title || ('📸 实拍课本精讲 · ' + subName)).trim(),
          source: 'ai',
          steps: parsed.steps.map((st, idx) => normalizeStep(st, idx))
        };
        playScript(script, { onRegen: () => MAIC.openFromPhoto(files, subKey, subName, unit) });
      } catch (e) {
        const ov = document.getElementById('chalkOverlay');
        if (ov && !ov.classList.contains('hidden')) MAIC.close();
        if (window.UI && UI.toast) UI.toast('❌ 拍课本讲微课失败：' + (e && e.message ? e.message : '请重试'));
      }
    }
  };

  window.MAIC = MAIC;
})();

;
/* === js\pet_cards.js === */
/*
 * 132 张动物科普战斗卡库（12 SSR 十二生肖 + 40 SR 珍稀动物 + 80 R 身边萌宠）
 * 四维属性：[攻击 atk, 防御 def, 精神 spi, 体力 hp]（根据真实动物特征差异化设计，为好友卡片对战预留完整数值体系）
 * 上限等级：R 最高 Lv.4，SR 最高 Lv.7，SSR 最高 Lv.9
 */
(function () {
  function pack(rarity, rows) {
    return rows.map(function (r) {
      return {
        id: r[0],
        rarity: rarity,
        ico: r[1],
        name: r[2],
        tag: r[3],
        atk: r[4],
        def: r[5],
        spi: r[6],
        hp: r[7],
        fact: r[8],
        img: r[9] || ''
      };
    });
  }

  // ===== 12 张 SSR · 十二生肖传说卡（Lv.1 四维总和 ~370~410，最高 Lv.9）=====
  const SSR_CARDS = pack('SSR', [
    ['ssr_rat',     '🐭', '灵机鼠',   '十二生肖·子鼠', 78,  70, 122,  85, '老鼠门牙终生生长，嗅觉和听觉极度灵敏，是机智灵巧的代表！', 'assets/pet/cards/ssr_rat.png'],
    ['ssr_ox',      '🐮', '铁甲牛',   '十二生肖·丑牛', 84, 115,  72, 118, '牛有四个胃室，吃草先吞下休息时再反刍，力大无穷耐力惊人！', 'assets/pet/cards/ssr_ox.png'],
    ['ssr_tiger',   '🐯', '霸王虎',   '十二生肖·寅虎', 120, 82,  80, 102, '每只老虎条纹像指纹一样独一无二，爆发力极强且擅长游泳！', 'assets/pet/cards/ssr_tiger.png'],
    ['ssr_rabbit',  '🐰', '月宫玉兔', '十二生肖·卯兔', 74,  78, 120,  96, '兔子长耳朵既能听清远方动静，夏天还能帮忙快速散热降温！', 'assets/pet/cards/ssr_rabbit.png'],
    ['ssr_dragon',  '🐲', '苍穹神龙', '十二生肖·辰龙', 105, 95, 118,  98, '中华祥瑞图腾，融合鹿角、鱼鳞、鹰爪等特征，攻防精神全能！', 'assets/pet/cards/ssr_dragon.png'],
    ['ssr_snake',   '🐍', '翠影灵蛇', '十二生肖·巳蛇', 112, 68, 114,  82, '蛇吐信子是在收集空气中的气味分子，借此精准锁定周围动静！', 'assets/pet/cards/ssr_snake.png'],
    ['ssr_horse',   '🐴', '追风骏马', '十二生肖·午马', 98,  84,  88, 118, '马能站着睡觉，腿部关节有锁定结构，遇险可瞬间全速起跑！', 'assets/pet/cards/ssr_horse.png'],
    ['ssr_goat',    '🐑', '云朵绵羊', '十二生肖·未羊', 68, 108, 112, 102, '羊的瞳孔是长方形的，拥有接近 320 度的超广角安全视野！', 'assets/pet/cards/ssr_goat.png'],
    ['ssr_monkey',  '🐵', '齐天金猴', '十二生肖·申猴', 108, 78, 116,  88, '猴子非常聪明，会使用树枝和石头等工具获取食物，身手矫健！', 'assets/pet/cards/ssr_monkey.png'],
    ['ssr_rooster', '🐓', '晨曦金鸡', '十二生肖·酉鸡', 94,  75, 116,  86, '公鸡体内有精准生物钟，天快亮时准时打鸣唤醒大地！', 'assets/pet/cards/ssr_rooster.png'],
    ['ssr_dog',     '🐶', '忠诚神犬', '十二生肖·戌狗', 96, 102,  94, 102, '狗狗嗅觉细胞是人类 40 倍以上，鼻纹独一无二，忠诚守护主人！', 'assets/pet/cards/ssr_dog.png'],
    ['ssr_pig',     '🐷', '福气金猪', '十二生肖·亥猪', 76, 104,  82, 128, '猪的智商在动物界排前十，爱干净，泥潭打滚是为了防晒降温！', 'assets/pet/cards/ssr_pig.png']
  ]);

  // ===== 40 张 SR · 珍稀保护/大型野生动物（Lv.1 四维总和 ~260~290，最高 Lv.7）=====
  const SR_CARDS = pack('SR', [
    ['sr_panda',     '🐼', '大熊猫',     '中国国宝',   62, 82, 64, 84, '大熊猫前爪有一根“伪拇指”，专门用来稳稳抓握竹竿！', 'assets/pet/cards/sr_panda.png'],
    ['sr_koala',     '🐨', '树袋熊',     '澳洲萌宝',   45, 72, 76, 78, '考拉以桉树叶为食，每天睡 18~20 小时节省能量，几乎不喝水！', 'assets/pet/cards/sr_koala.png'],
    ['sr_fox',       '🦊', '北极狐',     '极地精灵',   68, 56, 86, 62, '北极狐冬天毛色雪白、夏天换灰褐夏装，是极地伪装大师！', 'assets/pet/cards/sr_fox.png'],
    ['sr_penguin',   '🐧', '帝企鹅',     '南极绅士',   58, 78, 68, 76, '帝企鹅虽不会飞却是游泳健将，而且由企鹅爸爸负责孵蛋！', 'assets/pet/cards/sr_penguin.png'],
    ['sr_giraffe',   '🦒', '长颈鹿',     '陆地最高',   66, 64, 68, 86, '长颈鹿脖子长达 2 米，但颈椎骨和人类一样都只有 7 块！', 'assets/pet/cards/sr_giraffe.png'],
    ['sr_elephant',  '🐘', '非洲象',     '陆地巨人',   76, 88, 60, 92, '大象鼻子有 4 万多块肌肉，既能拔大树也能轻柔捡起花生！', 'assets/pet/cards/sr_elephant.png'],
    ['sr_lion',      '🦁', '草原雄狮',   '草原之王',   90, 68, 62, 74, '狮子是唯一群居猫科动物，雄狮吼声在草原可传 8 公里外！', 'assets/pet/cards/sr_lion.png'],
    ['sr_dolphin',   '🐬', '宽吻海豚',   '海洋智者',   64, 58, 92, 68, '海豚睡觉只让一半大脑休息，另一半保持清醒随时换气！', 'assets/pet/cards/sr_dolphin.png'],
    ['sr_owl',       '🦉', '雪鸮',       '夜空哨兵',   72, 54, 90, 58, '猫头鹰羽毛边缘呈锯齿状，飞行几乎无声，脖子能转 270 度！', 'assets/pet/cards/sr_owl.png'],
    ['sr_flamingo',  '🦩', '火烈鸟',     '粉红舞者',   54, 58, 84, 68, '火烈鸟出生时是灰白色，吃了富含虾青素的藻和小虾才变粉红！', 'assets/pet/cards/sr_flamingo.png'],
    ['sr_kangaroo',  '🦘', '红袋鼠',     '跳远冠军',   82, 62, 58, 78, '袋鼠粗壮尾巴像第三条腿，全力一跃能跳出 8~9 米远！', 'assets/pet/cards/sr_kangaroo.png'],
    ['sr_turtle',    '🐢', '绿海龟',     '海洋航海家', 48, 94, 68, 82, '绿海龟能感知地球磁场，游几千公里仍能精准回到出生沙滩！', 'assets/pet/cards/sr_turtle.png'],
    ['sr_polarbear', '🐻‍❄️', '北极熊',   '冰原霸主',   86, 80, 54, 86, '北极熊皮肤其实是黑色的，透明中空毛发帮它锁住阳光热量！', 'assets/pet/cards/sr_polarbear.png'],
    ['sr_whale',     '🐋', '蓝鲸',       '地球最大',   68, 86, 70, 96, '蓝鲸是地球史上最大的动物，心跳每分钟最低只有 2 次！', 'assets/pet/cards/sr_whale.png'],
    ['sr_shark',     '🦈', '大白鲨',     '深海猎手',   94, 66, 62, 72, '大白鲨嗅觉极敏锐，且牙齿掉了一排后面新牙会立刻顶上！', 'assets/pet/cards/sr_shark.png'],
    ['sr_eagle',     '🦅', '金雕',       '天空王者',   88, 56, 82, 64, '金雕视力是人类数倍，能在几千米高空发现草丛里的小兔！', 'assets/pet/cards/sr_eagle.png'],
    ['sr_wolf',      '🐺', '灰狼',       '荒野团队',   82, 64, 76, 70, '狼群非常讲究团队配合，靠嚎叫声在几公里外互相联络！', 'assets/pet/cards/sr_wolf.png'],
    ['sr_leopard',   '🐆', '雪豹',       '雪山之王',   88, 60, 74, 66, '雪豹长尾巴几乎和身体一样长，跳跃时用来精准保持平衡！', 'assets/pet/cards/sr_leopard.png'],
    ['sr_rhino',     '🦏', '白犀牛',     '重甲冲锋',   78, 94, 48, 88, '犀牛角其实不是骨头，而是由角蛋白紧密压实长成的！', 'assets/pet/cards/sr_rhino.png'],
    ['sr_hippo',     '🦛', '河马',       '河道巨兽',   76, 84, 52, 92, '河马皮肤会分泌淡红色防晒汗液，别看胖，短跑比人还快！', 'assets/pet/cards/sr_hippo.png'],
    ['sr_gorilla',   '🦍', '银背大猩猩', '雨林守护',   84, 82, 74, 82, '大猩猩其实性格温和，主要吃植物，还会用简单手势交流！', 'assets/pet/cards/sr_gorilla.png'],
    ['sr_orangutan', '🦧', '红毛猩猩',   '树冠智者',   64, 68, 88, 72, '红毛猩猩臂展超过 2 米，几乎一生都生活在热带雨林树冠上！', 'assets/pet/cards/sr_orangutan.png'],
    ['sr_camel',     '🐪', '双峰驼',     '沙漠之舟',   58, 76, 64, 94, '骆驼驼峰里装的不是水而是脂肪，眼睫毛双层能挡风沙！', 'assets/pet/cards/sr_camel.png'],
    ['sr_bison',     '🦬', '美洲野牛',   '草原铁壁',   80, 86, 52, 86, '野牛冬天会用大脑袋铲开厚厚积雪，寻找底下枯草充饥！', 'assets/pet/cards/sr_bison.png'],
    ['sr_moose',     '🫎', '驼鹿',       '林海巨角',   76, 74, 62, 84, '驼鹿是世界上体型最大的鹿科动物，还特别擅长潜水吃水草！', 'assets/pet/cards/sr_moose.png'],
    ['sr_croc',      '🐊', '扬子鳄',     '活化石',     86, 88, 54, 72, '扬子鳄是中国特有珍稀动物，已在地球生存了两亿多年！', 'assets/pet/cards/sr_croc.png'],
    ['sr_peacock',   '🦚', '蓝孔雀',     '百鸟霓裳',   56, 58, 90, 64, '开屏的都是雄孔雀，羽毛上的眼状斑纹靠光线折射闪耀！', 'assets/pet/cards/sr_peacock.png'],
    ['sr_octopus',   '🐙', '拟态章鱼',   '深海变装',   66, 56, 96, 64, '章鱼有 3 颗心脏和 9 个大脑，还会瞬间变色伪装成礁石！', 'assets/pet/cards/sr_octopus.png'],
    ['sr_seal',      '🦭', '斑海豹',     '冰海萌将',   60, 74, 70, 78, '海豹潜水时能把心跳降到每分钟几下，一口气在水下待半小时！', 'assets/pet/cards/sr_seal.png'],
    ['sr_otter',     '🦦', '海獭',       '牵手萌宝',   58, 62, 84, 70, '海獭睡觉时会手拉手浮在海面上，还会用石头敲开贝壳吃！', 'assets/pet/cards/sr_otter.png'],
    ['sr_sloth',     '🦥', '三趾树懒',   '慢生活家',   42, 76, 82, 78, '树懒动作极慢，但其实是游泳高手，在水里比陆地上快 3 倍！', 'assets/pet/cards/sr_sloth.png'],
    ['sr_zebra',     '🦓', '平原斑马',   '条纹疾风',   68, 66, 66, 82, '斑马的黑白条纹奔跑时会让捕食者眼花，还能防叮咬昆虫！', 'assets/pet/cards/sr_zebra.png'],
    ['sr_cheetah',   '🐈‍⬛', '黑豹',      '暗夜影侠',   90, 58, 76, 64, '黑豹其实不是独立物种，而是毛色黑化的花豹或美洲豹！', 'assets/pet/cards/sr_cheetah.png'],
    ['sr_alpaca',    '🦙', '羊驼',       '高原绒球',   56, 70, 76, 76, '羊驼毛又轻又保暖，生起气来会朝对方吐口水警告！', 'assets/pet/cards/sr_alpaca.png'],
    ['sr_walrus',    '🦭', '海象',       '长牙卫士',   74, 84, 56, 86, '海象的两根长牙可以用来破冰，也能当登山镐帮自己爬上浮冰！', 'assets/pet/cards/sr_walrus.png'],
    ['sr_reindeer',  '🦌', '驯鹿',       '极地使者',   64, 68, 74, 82, '驯鹿是唯一雌雄都长角的鹿，蹄子宽大像雪鞋不怕陷进雪里！', 'assets/pet/cards/sr_reindeer.png'],
    ['sr_toucan',    '🦜', '巨嘴鸟',     '雨林彩嘴',   60, 58, 86, 66, '巨嘴鸟的大嘴巴看起来很重，其实里面是蜂窝状中空非常轻！', 'assets/pet/cards/sr_toucan.png'],
    ['sr_jelly',     '🪼', '灯塔水母',   '深海微光',   52, 48, 98, 64, '灯塔水母在危机时能返老还童回到幼体状态，堪称生物奇迹！', 'assets/pet/cards/sr_jelly.png'],
    ['sr_bat',       '🦇', '大耳狐蝠',   '声呐猎手',   66, 52, 92, 62, '蝙蝠是唯一真正会飞的哺乳动物，靠超声波回声在黑夜导航！', 'assets/pet/cards/sr_bat.png'],
    ['sr_mammoth',   '🦣', '远古猛犸',   '冰河传奇',   84, 90, 62, 92, '猛犸象身披厚长毛发生活在冰河时期，门牙弯曲长达数米！', 'assets/pet/cards/sr_mammoth.png']
  ]);

  // ===== 80 张 R · 身边可爱小动物与自然常见生物（第 1 张为照片同款「狸花白肚猫」，Lv.1 总和 ~170~195，最高 Lv.4）=====
  const R_CARDS = pack('R', [
    ['r_cat',        '🐱', '狸花白肚猫', '专属家猫',   48, 44, 52, 48, '灰白狸花猫是中国本土中华田园猫中的颜值担当，聪明机敏，呼噜声能治愈心情！', 'assets/pet/cards/r_cat.png'],
    ['r_hedgehog',   '🦔', '小刺猬',     '森林卫士',   38, 62, 44, 46, '刺猬的刺其实是变硬的毛发，遇险缩成刺球，冬天还会冬眠！', 'assets/pet/cards/r_hedgehog.png'],
    ['r_squirrel',   '🐿️', '小松鼠',     '坚果管家',   44, 38, 56, 44, '松鼠秋天把坚果埋土里当冬粮，忘掉的种子春天就长成大树！', 'assets/pet/cards/r_squirrel.png'],
    ['r_duck',       '🦆', '绿头鸭',     '水面健将',   42, 46, 44, 50, '鸭毛上有防水油脂，在水里游再久羽毛也能保持干爽！', 'assets/pet/cards/r_duck.png'],
    ['r_frog',       '🐸', '小青蛙',     '捕虫能手',   46, 40, 50, 44, '青蛙吞咽食物时会闭眼，眼球下压能帮食物滑进喉咙！', 'assets/pet/cards/r_frog.png'],
    ['r_bee',        '🐝', '小蜜蜂',     '勤劳园丁',   50, 34, 58, 38, '蜜蜂会跳“8 字摆尾舞”，精准告诉同伴花蜜的方向和距离！', 'assets/pet/cards/r_bee.png'],
    ['r_butterfly',  '🦋', '蓝闪蝶',     '空中花朵',   36, 34, 64, 42, '蝴蝶是用脚来品尝味道的，落到花上立刻知道花蜜甜不甜！', 'assets/pet/cards/r_butterfly.png'],
    ['r_parrot',     '🦜', '虎皮鹦鹉',   '学舌明星',   42, 38, 60, 42, '鹦鹉有特殊鸣管结构能模仿人声，最喜欢结伴叽叽喳喳！', 'assets/pet/cards/r_parrot.png'],
    ['r_hamster',    '🐹', '金丝熊',     '鼓腮吃货',   38, 42, 48, 52, '仓鼠脸颊有超大弹性颊囊，可以把瓜子全塞嘴里搬回家！', 'assets/pet/cards/r_hamster.png'],
    ['r_bunny',      '🐇', '垂耳兔',     '软萌跳跳',   40, 42, 50, 50, '兔子每天要吃很多干草磨牙，开心极了还会原地“兔子跳”！', 'assets/pet/cards/r_bunny.png'],
    ['r_deer',       '🦌', '梅花鹿',     '林间精灵',   46, 44, 52, 48, '梅花鹿夏天斑点最明显，雄鹿鹿角每年春天都会自然换新！', 'assets/pet/cards/r_deer.png'],
    ['r_swan',       '🦢', '白天鹅',     '优雅飞鸟',   44, 44, 54, 48, '白天鹅是候鸟，迁徙可飞数千公里，常排成省力的“人”字形！', 'assets/pet/cards/r_swan.png'],
    ['r_chick',      '🐥', '毛绒小鸡',   '农场萌新',   36, 38, 52, 48, '小鸡破壳后第一眼看到会动的对象，就会把它当成妈妈跟着走！', 'assets/pet/cards/r_chick.png'],
    ['r_hen',        '🐔', '芦花母鸡',   '晨间管家',   42, 44, 46, 50, '母鸡能记住一百多张同伴的脸，还会用不同叫声呼唤小鸡！', 'assets/pet/cards/r_hen.png'],
    ['r_turkey',     '🦃', '火鸡',       '羽扇勇士',   48, 46, 40, 50, '火鸡生气或兴奋时，脖子上的皮肤颜色会从淡蓝变成鲜红！', 'assets/pet/cards/r_turkey.png'],
    ['r_dove',       '🕊️', '白鸽',       '和平信使',   38, 40, 60, 46, '信鸽靠感应地磁场和太阳方向，能从几百公里外飞回家！', 'assets/pet/cards/r_dove.png'],
    ['r_goose',      '🪿', '大白鹅',     '村口守卫',   54, 46, 42, 46, '大白鹅领地意识超强，眼睛看东西会把物体放大，胆子超大！', 'assets/pet/cards/r_goose.png'],
    ['r_sparrow',    '🐦', '小麻雀',     '树梢跳跳',   40, 36, 54, 46, '麻雀在地上只能双脚并拢蹦跳，因为它的腿部肌腱构造很特别！', 'assets/pet/cards/r_sparrow.png'],
    ['r_blackbird',  '🐦‍⬛', '乌鸦',       '聪明黑羽',   46, 40, 64, 42, '乌鸦极其聪明，真的会像课本里一样往瓶子丢石子喝水！', 'assets/pet/cards/r_blackbird.png'],
    ['r_poodle',     '🐩', '卷毛贵宾',   '机灵萌犬',   44, 42, 56, 46, '贵宾犬智商在犬类排第二，卷卷的毛发几乎不怎么掉毛！', 'assets/pet/cards/r_poodle.png'],
    ['r_puppy',      '🐕', '田园黄狗',   '看家小将',   50, 46, 46, 48, '中华田园犬适应力极强，听觉能听见人类听不到的细微脚步声！', 'assets/pet/cards/r_puppy.png'],
    ['r_mouse',      '🐁', '小白鼠',     '迷宫探险',   36, 36, 58, 46, '小白鼠胡须像精密雷达，在漆黑洞穴也能靠胡须量出通道宽度！', 'assets/pet/cards/r_mouse.png'],
    ['r_chipmunk',   '🐿️', '花栗鼠',     '条纹跑酷',   46, 38, 52, 46, '花栗鼠背上有五道清晰黑条纹，爬树速度飞快！', 'assets/pet/cards/r_chipmunk.png'],
    ['r_beaver',     '🦫', '河狸',       '水坝工程师', 44, 54, 52, 46, '河狸会啃倒树干在河里筑水坝，把家园藏在水下安全处！', 'assets/pet/cards/r_beaver.png'],
    ['r_badger',     '🦡', '狗獾',       '地道专家',   52, 52, 40, 46, '狗獾前爪强壮，能挖出像迷宫一样带多个出口的地下洞穴！', 'assets/pet/cards/r_badger.png'],
    ['r_skunk',      '🦨', '斑臭鼬',     '气味防御',   42, 56, 52, 42, '臭鼬黑白花纹是警戒色，遇到天敌才会喷出难闻气味自卫！', 'assets/pet/cards/r_skunk.png'],
    ['r_raccoon',    '🦝', '小浣熊',     '洗洗萌侠',   46, 44, 58, 44, '小浣熊爱把食物放水里搓一搓，其实是沾湿爪子让触觉更灵敏！', 'assets/pet/cards/r_raccoon.png'],
    ['r_boar',       '🐗', '小野猪',     '林间冲锋',   56, 50, 36, 48, '野猪鼻子像铁铲一样结实，能轻松拱开泥土找植物根茎！', 'assets/pet/cards/r_boar.png'],
    ['r_donkey',     '🫏', '小毛驴',     '倔强搬运',   44, 50, 42, 56, '毛驴记忆力惊人，走过一次的山路隔很多年也能准确记住！', 'assets/pet/cards/r_donkey.png'],
    ['r_cow',        '🐄', '黑白奶牛',   '牧场元气',   42, 52, 40, 58, '每头奶牛身上的黑白花斑都不一样，而且奶牛喜欢听轻音乐！', 'assets/pet/cards/r_cow.png'],
    ['r_ram',        '🐏', '大角公羊',   '山坡铁头',   54, 54, 38, 46, '公羊弯曲的大角非常坚硬，适合在陡峭山岩上稳稳奔跑！', 'assets/pet/cards/r_ram.png'],
    ['r_goat_r',     '🐐', '小白山羊',   '攀岩能手',   46, 48, 46, 50, '山羊蹄子边缘硬中间软，像防滑吸盘一样能爬上近乎垂直的崖壁！', 'assets/pet/cards/r_goat_r.png'],
    ['r_piglet',     '🐖', '粉红小猪',   '快乐吃货',   40, 48, 44, 58, '小猪嗅觉比很多猎犬还灵敏，在欧洲常被训练找地下的松露！', 'assets/pet/cards/r_piglet.png'],
    ['r_lizard',     '🦎', '壁虎',       '飞檐走壁',   44, 42, 54, 42, '壁虎脚底有数百万根微小刚毛，靠分子吸力能在玻璃上倒挂！', 'assets/pet/cards/r_lizard.png'],
    ['r_tortoise',   '🐢', '陆龟',       '慢步铁甲',   34, 66, 44, 50, '陆龟壳和脊柱连在一起脱不下来，寿命常常超过一百年！', 'assets/pet/cards/r_tortoise.png'],
    ['r_snake_r',    '🐍', '菜花蛇',     '田间捕鼠',   50, 40, 48, 46, '菜花蛇是无毒蛇，专门帮农民伯伯捕捉田里偷吃粮食的老鼠！', 'assets/pet/cards/r_snake_r.png'],
    ['r_tadpole',    '🐸', '小蝌蚪',     '变身新星',   32, 34, 58, 50, '小蝌蚪长大变青蛙时，会先长出后腿，再长前腿，最后尾巴消失！', 'assets/pet/cards/r_tadpole.png'],
    ['r_goldfish',   '🐠', '红金鱼',     '水波精灵',   36, 38, 56, 48, '别误会金鱼只有 7 秒记忆，科学家证明金鱼记忆能保持好几个月！', 'assets/pet/cards/r_goldfish.png'],
    ['r_koi',        '🐟', '锦鲤',       '好运游鱼',   40, 42, 56, 50, '锦鲤寿命很长，花纹五彩斑斓，喜欢在温暖的池塘成群游动！', 'assets/pet/cards/r_koi.png'],
    ['r_puffer',     '🐡', '河豚',       '气球卫士',   44, 58, 46, 44, '河豚遇到危险会猛吸一口水，把自己鼓成带刺的大圆球吓退敌人！', 'assets/pet/cards/r_puffer.png'],
    ['r_crab',       '🦀', '大闸蟹',     '横行钳将',   52, 56, 38, 42, '螃蟹横着走是因为腿部关节只能向两侧弯曲，大钳子断了还能再生！', 'assets/pet/cards/r_crab.png'],
    ['r_lobster',    '🦞', '小龙虾',     '红甲护卫',   54, 52, 38, 44, '小龙虾遇到危险会猛拍尾巴快速向后倒退逃跑！', 'assets/pet/cards/r_lobster.png'],
    ['r_shrimp',     '🦐', '透明基围虾', '水底跳跳',   40, 38, 54, 46, '虾的心脏长在头部后面，游动时靠腹部一排小泳足划水！', 'assets/pet/cards/r_shrimp.png'],
    ['r_squid',      '🦑', '小鱿鱼',     '喷墨快艇',   50, 38, 54, 42, '鱿鱼靠身体喷水反推像小火箭一样游动，遇险会喷墨汁掩护！', 'assets/pet/cards/r_squid.png'],
    ['r_snail',      '🐌', '小蜗牛',     '背房旅行',   32, 62, 46, 48, '蜗牛牙齿数量世界第一，小舌头上竟排列着上万颗微小牙齿！', 'assets/pet/cards/r_snail.png'],
    ['r_shell',      '🐚', '海螺',       '浪花留声',   34, 60, 50, 44, '海螺壳是一圈圈按黄金比例长大的，保护柔软身体不被冲走！', 'assets/pet/cards/r_shell.png'],
    ['r_coral',      '🪸', '珊瑚虫',     '海洋花园',   34, 54, 56, 46, '珊瑚其实不是植物，而是成千上万只小小珊瑚虫共同建成的家园！', 'assets/pet/cards/r_coral.png'],
    ['r_starfish',   '⭐', '五角海星',   '再生之星',   42, 48, 52, 48, '海星没有大脑却有超强再生力，断掉一条腕还能重新长出来！', 'assets/pet/cards/r_starfish.png'],
    ['r_ant',        '🐜', '大力蚂蚁',   '举重冠军',   52, 44, 46, 44, '蚂蚁能举起比自己体重重 50 倍的东西，靠触角碰一碰传递情报！', 'assets/pet/cards/r_ant.png'],
    ['r_ladybug',    '🐞', '七星瓢虫',   '蚜虫克星',   46, 46, 48, 44, '七星瓢虫是益虫，一只瓢虫一天能吃掉上百只危害庄稼的蚜虫！', 'assets/pet/cards/r_ladybug.png'],
    ['r_cricket',    '🦗', '小蟋蟀',     '秋夜琴手',   42, 38, 58, 44, '蟋蟀唱歌不是用嘴，而是靠两片前翅膀快速摩擦发出清脆乐声！', 'assets/pet/cards/r_cricket.png'],
    ['r_beetle',     '🪲', '独角仙',     '甲虫力士',   54, 56, 36, 44, '独角仙身披闪亮硬甲，头上长角像小小推土机，是昆虫界力士！', 'assets/pet/cards/r_beetle.png'],
    ['r_mantis',     '🦗', '绿螳螂',     '镰刀剑客',   58, 38, 48, 40, '螳螂前足像两把锯齿小镰刀，捕虫出击速度只需几百分之一秒！', 'assets/pet/cards/r_mantis.png'],
    ['r_dragonfly',  '🪰', '红蜻蜓',     '空中直升机', 48, 36, 58, 42, '蜻蜓有两万多只复眼，能悬停、倒飞，是捕食蚊子的空中王牌！', 'assets/pet/cards/r_dragonfly.png'],
    ['r_firefly',    '✨', '萤火虫',     '夏夜灯笼',   36, 34, 66, 44, '萤火虫尾部的冷光几乎不发热，发光是为了在夏夜寻找伙伴！', 'assets/pet/cards/r_firefly.png'],
    ['r_caterpillar','🐛', '毛毛虫',     '蜕变旅者',   36, 40, 52, 52, '毛毛虫全身有几千块肌肉，蜕皮结茧后就会变成美丽的蝴蝶！', 'assets/pet/cards/r_caterpillar.png'],
    ['r_spider',     '🕷️', '园蛛',       '织网大师',   48, 38, 58, 40, '蜘蛛丝比同粗细的钢丝还结实，且蜘蛛自己走在丝上不会被粘住！', 'assets/pet/cards/r_spider.png'],
    ['r_scorpion',   '🦂', '沙漠小蝎',   '尾针哨兵',   56, 48, 44, 38, '蝎子在紫外线照射下全身会发出神奇的青绿色荧光！', 'assets/pet/cards/r_scorpion.png'],
    ['r_worm',       '🪱', '小蚯蚓',     '松土英雄',   32, 44, 48, 58, '蚯蚓没有眼睛靠皮肤感受光线，每天帮土地松土让庄稼长更好！', 'assets/pet/cards/r_worm.png'],
    ['r_silkworm',   '🐛', '白桑蚕',     '吐丝匠人',   34, 40, 54, 52, '一条桑蚕结茧能吐出上千米长的蚕丝，是古代丝绸之路的主角！', 'assets/pet/cards/r_silkworm.png'],
    ['r_grasshopper','🦗', '绿蚂蚱',     '草丛弹簧',   48, 38, 46, 50, '蚂蚱后腿像强力弹簧，能跳出自己身长 20 倍以上的距离！', 'assets/pet/cards/r_grasshopper.png'],
    ['r_cicada',     '🪲', '夏蝉',       '树梢歌手',   40, 42, 56, 46, '蝉在地下要生活好几年才爬出地面蜕壳，在夏天纵情高歌！', 'assets/pet/cards/r_cicada.png'],
    ['r_moth',       '🦋', '月光蛾',     '夜色精灵',   38, 36, 62, 44, '蛾子触角常呈羽毛状，能闻到几公里外花朵和同伴的微弱气息！', 'assets/pet/cards/r_moth.png'],
    ['r_bumblebee',  '🐝', '熊蜂',       '毛绒飞客',   46, 44, 52, 46, '熊蜂毛茸茸胖乎乎，振动翅膀能帮番茄花朵完成“嗡嗡授粉”！', 'assets/pet/cards/r_bumblebee.png'],
    ['r_woodpecker', '🐦', '啄木鸟',     '森林医生',   54, 48, 46, 42, '啄木鸟每秒啄木十几次却不头晕，因为头骨有海绵状防震结构！', 'assets/pet/cards/r_woodpecker.png'],
    ['r_swallow',    '🐦', '小燕子',     '屋檐建筑师', 42, 38, 58, 46, '燕子用泥巴和枯草混合唾液筑巢，春天北飞秋天南迁超准时！', 'assets/pet/cards/r_swallow.png'],
    ['r_magpie',     '🐦', '喜鹊',       '报喜精灵',   44, 40, 60, 44, '喜鹊非常聪明，是极少数能认出镜子里是自己的鸟类之一！', 'assets/pet/cards/r_magpie.png'],
    ['r_kingfisher', '🐦', '翠鸟',       '蓝色闪电',   54, 36, 54, 40, '翠鸟尖嘴流线型设计启发明了高铁车头，扎入水中几乎不溅水花！', 'assets/pet/cards/r_kingfisher.png'],
    ['r_seagull',    '🐦', '海鸥',       '浪花航员',   46, 42, 50, 48, '海鸥眼里有特殊盐腺，喝了咸海水也能把多余盐分排出去！', 'assets/pet/cards/r_seagull.png'],
    ['r_canary',     '🐤', '金丝雀',     '森林百灵',   36, 36, 64, 44, '金丝雀歌声清脆动听，能记住并唱出几十段不同的婉转旋律！', 'assets/pet/cards/r_canary.png'],
    ['r_robin',      '🐦', '知更鸟',     '晨歌小友',   40, 38, 58, 46, '知更鸟胸前有一片橘红色羽毛，天刚蒙蒙亮就站在枝头歌唱！', 'assets/pet/cards/r_robin.png'],
    ['r_cuckoo',     '🐦', '布谷鸟',     '春耕闹钟',   42, 40, 56, 46, '每年春夏交替时布谷鸟清脆叫声响起，提醒农民伯伯播种！', 'assets/pet/cards/r_cuckoo.png'],
    ['r_quail',      '🐦', '小鹌鹑',     '草地潜行',   38, 44, 48, 50, '鹌鹑羽毛带斑点藏在草丛很难被发现，蛋壳花纹也像迷彩！', 'assets/pet/cards/r_quail.png'],
    ['r_pheasant',   '🐓', '山鸡',       '彩羽奔跑',   48, 44, 46, 48, '山鸡羽毛绚丽，虽然会飞，但平时更喜欢在山坡上迈开大步快跑！', 'assets/pet/cards/r_pheasant.png'],
    ['r_weasel',     '🦦', '黄鼬',       '林间快影',   52, 38, 52, 42, '黄鼬身形细长钻洞飞快，其实它是捕鼠小能手，最爱吃田鼠！', 'assets/pet/cards/r_weasel.png'],
    ['r_mole',       '🐹', '小鼹鼠',     '地下矿工',   44, 48, 44, 50, '鼹鼠前爪像两把小铲子，一晚上就能在地下挖出几十米隧道！', 'assets/pet/cards/r_mole.png'],
    ['r_ferret',     '🦦', '雪貂',       '灵巧探员',   50, 40, 54, 44, '雪貂身体柔韧得像面条，好奇心特别强，爱钻各种纸箱隧道！', 'assets/pet/cards/r_ferret.png'],
    ['r_chinchilla', '🐭', '龙猫',       '绒球贵族',   36, 44, 56, 48, '龙猫毛发极其浓密，不碰水洗澡，而是靠在细火山灰里打滚清洁！', 'assets/pet/cards/r_chinchilla.png'],
    ['r_guineapig',  '🐹', '豚鼠',       '咕咕萌宝',   36, 44, 52, 52, '荷兰猪开心时会一边“咕咕”叫，一边像爆米花一样原地蹦起来！', 'assets/pet/cards/r_guineapig.png'],
    ['r_clownfish',  '🐠', '小丑鱼',     '海葵邻居',   42, 46, 52, 46, '小丑鱼皮肤有一层保护黏液，不怕海葵毒刺，和海葵互相保护！', 'assets/pet/cards/r_clownfish.png']
  ]);

  window.PET_CARDS = [].concat(SSR_CARDS, SR_CARDS, R_CARDS);
})();

;
/* === js\pet.js === */
/*
 * 单机版学习桌宠 & 全拟人 3D 动物科普战斗卡抽卡系统 v4
 * - 9 阶原创柴犬军衔形态（解锁过即永久保留，绝不随新学期清零，随时自由切换）
 * - 3D 拟人动物战斗科普卡（SSR 0.5% / SR 3% / R 70% / 26.5% 幸运安慰返还 +2 能量球）
 * - 单抽 10 能量球 / 五连抽 48 能量球（立省 2 颗）；双保底：30 抽必出 SR，90 抽必出 SSR（1 学期稳拿 3~4 张 SSR）
 * - 联动军衔提产（Lv.4~6 大任务 +1 / Lv.7~9 全任务 +1）与 5 大枪械学习战术被动技能
 * - 100% 兼容老款 iPad 4 (iOS 10.3.4)，状态随 Store.state.pet 自动云同步
 */
(function () {
  const STAGES = [
    { lv: 1, min: 0,   name: '萌新小柴',     rank: '🔺 零号列兵',     img: 'assets/pet/pet_lv1.png', line: '汪！我是你的学习小搭子，今天一起拿满分吧！' },
    { lv: 2, min: 3,   name: '突击小柴',     rank: '⚔️ 突击下士',     img: 'assets/pet/pet_lv2.png', line: '护目镜已戴好！侦察到今天还有任务等你通关哦！' },
    { lv: 3, min: 10,  name: '战术中士柴',   rank: '🛡️ 战术中士',    img: 'assets/pet/pet_r3.png',  line: '能量盾就位！先把学校作业清完赚能量球抽新动物吧！' },
    { lv: 4, min: 20,  name: '侦察上士柴',   rank: '🎖️ 侦察上士',    img: 'assets/pet/pet_lv3.png', line: '全息扫描启动！有不懂的错题记得召唤教官一起打败它！' },
    { lv: 5, min: 35,  name: '行动少尉柴',   rank: '⭐ 行动少尉',     img: 'assets/pet/pet_lv4.png', line: '星际推进器预热完毕！冲刺全图通关撤离！' },
    { lv: 6, min: 55,  name: '尖兵中尉柴',   rank: '⭐⭐ 尖兵中尉',   img: 'assets/pet/pet_r6.png',  line: '疾风战甲全开！今天口算和英语复读一定超稳！' },
    { lv: 7, min: 80,  name: '战区上尉柴',   rank: '⭐⭐⭐ 战区上尉', img: 'assets/pet/pet_r7.png',  line: '肩部雷达无人机已起飞，错题地雷一个也跑不掉！' },
    { lv: 8, min: 110, name: '指挥少校柴',   rank: '🏅 指挥少校',     img: 'assets/pet/pet_lv5.png', line: '黄金双翼展开！你离巅峰统帅只差最后一步啦！' },
    { lv: 9, min: 150, name: '巅峰统帅神柴', rank: '👑 巅峰统帅',     img: 'assets/pet/pet_r9.png',  line: '星河披风加身！你已经是全营最强的学习小统帅啦！' }
  ];

  const SINGLE_COST = 10; // 单抽 10 能量球
  const FIVE_COST = 48;   // 五连抽 48 能量球（立省 2 颗）
  const SR_PITY = 30;     // 30 抽必出 SR 或 SSR
  const SSR_PITY = 90;    // 90 抽必出 SSR 十二生肖
  const MAX_LV = { R: 4, SR: 7, SSR: 9 };
  const MAX_REFUND = { R: 3, SR: 8, SSR: 18 };

  const AURAS = [
    { id: 'none',    min: 0,   name: '基础状态',   ico: '🐾', cls: '' },
    { id: 'star',    min: 30,  name: '星光守护环', ico: '✨', cls: 'pet-aura-star' },
    { id: 'fire',    min: 80,  name: '疾风能量环', ico: '🔥', cls: 'pet-aura-fire' },
    { id: 'rainbow', min: 150, name: '幻彩荣耀环', ico: '🌈', cls: 'pet-aura-rainbow' }
  ];

  const CHEERS = [
    '汪汪！摸摸头好舒服，认真写作业赚能量球去抽十二生肖 SSR 吧！',
    '太棒啦！每 30 抽必出 SR，每 90 抽必出 SSR，抽到重复卡直接升级！',
    '累了就深呼吸一下，喝口水，我一直在这里陪着你！',
    '写纸质作业时可以点我开启「番茄伴读」，完成直接掉 2 颗能量球！',
    '点「📖 全部图鉴」里的「小柴」，可以随时切换已永久解锁的 9 阶军衔形态！'
  ];

  let bubbleTimer = null;
  let focusTimer = null;
  let focusRemainSec = 0;
  let focusTotalMin = 0;
  let houseTab = 'home'; // 'home' | 'gacha' | 'dex'
  let dexFilter = 'OWNED'; // 'OWNED' | 'SSR' | 'SR' | 'R'
  let dexPage = 1;
  let shibaExpanded = false; // 点击「小柴」卡片后展开其 9 阶军衔形态
  const DEX_PAGE_SIZE = 20;
  let lastDraws = [];    // [{ type:'card'|'miss', card, lv, status, refund }]

  function getCards() {
    // 仅上架已绘制 3D 拟人全身原画的卡片，绝不展示 Emoji 占位，画好一批自动上架一批
    return (Array.isArray(window.PET_CARDS) ? window.PET_CARDS : []).filter(function (c) { return !!c.img; });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function ensurePetState() {
    if (!window.Store || !Store.state) {
      return { name: '小柴', snacks: 6, intimacy: 10, focusMins: 0, collapsed: false, lastStage: 1, aura: 'auto', activeForm: 'auto', cards: [], cardLevels: {} };
    }
    if (!Store.state.pet || typeof Store.state.pet !== 'object') {
      Store.state.pet = { name: '小柴', snacks: 6, intimacy: 10, focusMins: 0, collapsed: false, lastStage: 1, aura: 'auto', activeForm: 'auto', cards: [], cardLevels: {} };
    }
    const p = Store.state.pet;
    if (!p.name) p.name = '小柴';
    if (typeof p.snacks !== 'number') p.snacks = 6;
    if (typeof p.intimacy !== 'number') p.intimacy = 10;
    if (typeof p.focusMins !== 'number') p.focusMins = 0;
    if (typeof p.lastStage !== 'number') p.lastStage = 1;
    if (!p.aura) p.aura = 'auto';
    if (!p.activeForm) p.activeForm = 'auto';
    if (!Array.isArray(p.cards)) {
      p.cards = (p.cards && typeof p.cards === 'object')
        ? Object.keys(p.cards).map(function (k) { return typeof p.cards[k] === 'string' ? p.cards[k] : k; }).filter(function (v) { return typeof v === 'string' && v && isNaN(Number(v)); })
        : [];
    }
    if (!p.cardLevels || typeof p.cardLevels !== 'object') p.cardLevels = {};
    // 自动自愈：确保 cardLevels 里每一张已抽到的卡都出现在 cards 数组中，绝不丢卡
    Object.keys(p.cardLevels).forEach(function (cid) {
      if (cid && (Number(p.cardLevels[cid]) || 0) >= 1 && p.cards.indexOf(cid) === -1) {
        p.cards.push(cid);
      }
    });
    if (!Array.isArray(p.unlockedRanks)) p.unlockedRanks = [1];
    if (typeof p.pitySR !== 'number') p.pitySR = 0;
    if (typeof p.pitySSR !== 'number') p.pitySSR = 0;
    // 永久保留已解锁过的小柴军衔形态（跨学期不清零）
    const curPts = (window.Points && Points.seasonPoints) ? Points.seasonPoints() : 0;
    STAGES.forEach(function (st) {
      if ((curPts >= st.min || st.lv <= (p.lastStage || 1)) && p.unlockedRanks.indexOf(st.lv) === -1) {
        p.unlockedRanks.push(st.lv);
      }
    });
    // 兼容迁移旧版已拥有卡片默认设为 Lv.1
    p.cards.forEach(function (cid) {
      if (!p.cardLevels[cid]) p.cardLevels[cid] = 1;
    });
    return p;
  }

  function isRankUnlocked(p, lv, pts) {
    if (p.unlockedRanks && p.unlockedRanks.indexOf(lv) !== -1) return true;
    const st = STAGES.find(function (x) { return x.lv === lv; });
    return !!(st && pts >= st.min);
  }

  function calcStats(card, lv) {
    const level = Math.max(1, Number(lv) || 1);
    const mult = 1 + (level - 1) * 0.12;
    const atk = Math.round((card.atk || 40) * mult);
    const def = Math.round((card.def || 40) * mult);
    const spi = Math.round((card.spi || 40) * mult);
    const hp  = Math.round((card.hp  || 40) * mult);
    return { atk: atk, def: def, spi: spi, hp: hp, power: atk + def + spi + hp };
  }

  function statsBarHtml(card, lv) {
    const st = calcStats(card, lv);
    return `<div class="pet-stat-row">
      <span>⚔️攻 <b>${st.atk}</b></span>
      <span>🛡️防 <b>${st.def}</b></span>
      <span>🧠精 <b>${st.spi}</b></span>
      <span>❤️体 <b>${st.hp}</b></span>
      <span style="color:#d97706">⚡战力 <b>${st.power}</b></span>
    </div>`;
  }

  function getStageInfo() {
    const pts = (window.Points && Points.seasonPoints) ? Points.seasonPoints() : 0;
    let cur = STAGES[0], next = null;
    for (let i = 0; i < STAGES.length; i++) {
      if (pts >= STAGES[i].min) {
        cur = STAGES[i];
        next = STAGES[i + 1] || null;
      }
    }
    return { cur: cur, next: next, pts: pts };
  }

  function getDisplayForm(p, info) {
    const af = p.activeForm || 'auto';
    if (af.indexOf('card_') === 0) {
      const cid = af.slice(5);
      if (p.cards.indexOf(cid) !== -1) {
        const c = getCards().find(function (x) { return x.id === cid; });
        if (c) {
          const lv = p.cardLevels[cid] || 1;
          return { type: 'card', card: c, lv: lv, label: c.rarity + '·Lv.' + lv + ' ' + c.name, line: '📖 百科：' + c.fact };
        }
      }
    }
    if (af.indexOf('rank_') === 0) {
      const lv = Number(af.slice(5));
      const st = STAGES.find(function (x) { return x.lv === lv; });
      if (st && isRankUnlocked(p, lv, info.pts)) {
        return { type: 'rank', stage: st, label: 'Lv.' + st.lv + ' ' + p.name, line: st.line };
      }
    }
    return { type: 'rank', stage: info.cur, label: 'Lv.' + info.cur.lv + ' ' + p.name, line: info.cur.line };
  }

  function getActiveAura(p) {
    const unlocked = AURAS.filter(function (a) { return (p.intimacy || 0) >= a.min; });
    const best = unlocked[unlocked.length - 1] || AURAS[0];
    if (p.aura && p.aura !== 'auto') {
      const picked = unlocked.find(function (a) { return a.id === p.aura; });
      if (picked) return picked;
    }
    return best;
  }

  function nextAuraInfo(p) {
    for (let i = 0; i < AURAS.length; i++) {
      if ((p.intimacy || 0) < AURAS[i].min) return AURAS[i];
    }
    return null;
  }

  function nextMissionTip() {
    if (!window.Points || !Points.campaignProgress) return '点我可以打开宠物小屋和能量球盲盒哦！';
    const cp = Points.campaignProgress();
    if (!cp || !cp.steps) return '今天也要元气满满地学习哦！';
    const firstTodo = cp.steps.find(function (st) { return !st.done; });
    if (!firstTodo) return '🎉 太牛啦！今天 4 张地图全部通关，快去领赏撤离吧！';
    return '🎯 下一步任务：去完成「' + firstTodo.name + '」赚积分和能量球吧！';
  }

  function fmtSec(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function sayBubble(msg, ms) {
    const b = document.getElementById('petBubble');
    if (!b) return;
    b.textContent = msg;
    b.classList.remove('hidden');
    if (bubbleTimer) clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(function () {
      const b2 = document.getElementById('petBubble');
      if (b2) b2.classList.add('hidden');
    }, ms || 4500);
  }

  function stopFocus(completed) {
    if (focusTimer) { clearInterval(focusTimer); focusTimer = null; }
    const p = ensurePetState();
    if (completed && focusTotalMin > 0) {
      p.focusMins += focusTotalMin;
      p.snacks += 2;
      p.intimacy += 15;
      const fPts = (window.Points && Points.focusDone) ? Points.focusDone(focusTotalMin) : 0;
      if (window.Store) Store.save();
      if (window.SoundFX && SoundFX.success) SoundFX.success();
      if (window.UI) UI.toast('🍅 专注伴读 ' + focusTotalMin + ' 分钟完成！奖励 ' + (fPts > 0 ? ('+' + fPts.toFixed(2) + ' 分 + ') : '') + '2 颗能量球 + 15 亲密度', 'points');
      sayBubble('🎉 专注伴读完成！奖励你 ' + (fPts > 0 ? ('+' + fPts.toFixed(2) + ' 分和 ') : '') + '2 颗能量球！', 5500);
    }
    focusRemainSec = 0;
    focusTotalMin = 0;
    Pet.renderDock();
  }

  function startFocus(mins) {
    stopFocus(false);
    focusTotalMin = mins;
    focusRemainSec = mins * 60;
    Pet.renderDock();
    sayBubble('🍅 已开启 ' + mins + ' 分钟番茄伴读，我会乖乖陪你写作业！', 4000);
    focusTimer = setInterval(function () {
      focusRemainSec--;
      const el = document.getElementById('petTimerTag');
      if (el) el.textContent = '🍅 ' + fmtSec(Math.max(0, focusRemainSec));
      const hEl = document.getElementById('petHouseTimer');
      if (hEl) hEl.textContent = '🍅 番茄伴读进行中：' + fmtSec(Math.max(0, focusRemainSec));
      if (focusRemainSec <= 0) stopFocus(true);
    }, 1000);
  }

  /** 硬核双保底抽卡：SSR 0.5% / SR 3% / R 70% / 26.5% 空盒返还 +2 能量球；30 抽必出 SR，90 抽必出 SSR */
  function drawOnce(p) {
    const cards = getCards();
    p.pitySR = (p.pitySR || 0) + 1;
    p.pitySSR = (p.pitySSR || 0) + 1;
    const r = Math.random() * 100;
    let tier = null;
    let pityTag = '';
    if (p.pitySSR >= SSR_PITY) {
      tier = 'SSR';
      pityTag = '👑 90抽SSR大保底！';
    } else if (p.pitySR >= SR_PITY) {
      tier = (r < 0.5) ? 'SSR' : 'SR';
      pityTag = tier === 'SSR' ? '👑 保底出SSR！' : '💜 30抽SR保底！';
    } else if (r < 0.5) {
      tier = 'SSR';
    } else if (r < 3.5) {
      tier = 'SR';
    } else if (r < 73.5) {
      tier = 'R';
    } else {
      // 26.5% 幸运安慰返还
      p.snacks += 2;
      p.intimacy += 8;
      return { type: 'miss', refund: 2 };
    }
    let pool = cards.filter(function (c) { return c.rarity === tier; });
    // 若 SR 精绘卡池暂未上架，保留 29 抽 SR 保底进度不浪费，并回落至 R 池（绝不误发 SSR）
    if (!pool.length) {
      if (tier === 'SR' && p.pitySR >= SR_PITY) p.pitySR = SR_PITY - 1;
      pityTag = '';
      pool = cards.filter(function (c) { return c.rarity === 'R'; });
    }
    if (!pool.length) {
      p.snacks += 2;
      p.intimacy += 8;
      return { type: 'miss', refund: 2 };
    }
    const card = pool[Math.floor(Math.random() * pool.length)];
    if (card.rarity === 'SSR') { p.pitySSR = 0; p.pitySR = 0; }
    else if (card.rarity === 'SR') { p.pitySR = 0; }
    const maxLv = MAX_LV[card.rarity] || 4;
    if (p.cards.indexOf(card.id) === -1) {
      p.cards.push(card.id);
      p.cardLevels[card.id] = 1;
      return { type: 'card', card: card, lv: 1, maxLv: maxLv, status: 'new', refund: 0, pityTag: pityTag };
    }
    const curLv = p.cardLevels[card.id] || 1;
    if (curLv < maxLv) {
      p.cardLevels[card.id] = curLv + 1;
      return { type: 'card', card: card, lv: curLv + 1, maxLv: maxLv, status: 'up', refund: 0, pityTag: pityTag };
    }
    const ref = MAX_REFUND[card.rarity] || 3;
    p.snacks += ref;
    return { type: 'card', card: card, lv: maxLv, maxLv: maxLv, status: 'max', refund: ref, pityTag: pityTag };
  }

  function renderCardThumb(card, sizeCls) {
    if (card.img) {
      return `<img src="${card.img}" alt="${esc(card.name)}" class="${sizeCls || 'pet-dex-img'}">`;
    }
    return `<div class="${sizeCls === 'pet-img' ? 'pet-card-dock-ico' : 'pet-dex-ico'}">${card.ico}</div>`;
  }

  const Pet = {
    STAGES: STAGES,
    MAX_LV: MAX_LV,
    calcStats: calcStats,

    renderDock() {
      const p = ensurePetState();
      const info = getStageInfo();
      if (info.cur.lv > p.lastStage) {
        p.lastStage = info.cur.lv;
        if (p.activeForm === 'auto' || p.activeForm.indexOf('rank_') === 0) p.activeForm = 'auto';
        if (window.Store) Store.save();
        if (window.SoundFX && SoundFX.success) SoundFX.success();
        if (window.UI) UI.toast('🐾 军衔晋升！解锁 Lv.' + info.cur.lv + ' ' + info.cur.name + '！', 'points');
      }
      let dock = document.getElementById('petDock');
      if (!dock) {
        dock = document.createElement('div');
        dock.id = 'petDock';
        document.body.appendChild(dock);
      }
      if (p.collapsed) {
        const miniKey = 'mini|' + (focusRemainSec > 0 ? '1' : '0');
        if (dock.dataset.renderKey === miniKey) return;
        dock.dataset.renderKey = miniKey;
        dock.className = 'pet-dock mini';
        dock.innerHTML = `<button type="button" class="pet-mini-btn" id="petExpandBtn" title="呼出学习桌宠">🐾${focusRemainSec > 0 ? '<span id="petTimerTag" class="pet-mini-t">🍅 ' + fmtSec(focusRemainSec) + '</span>' : ''}</button>`;
        const eb = document.getElementById('petExpandBtn');
        if (eb) eb.onclick = function () { p.collapsed = false; if (window.Store) Store.save(); Pet.renderDock(); sayBubble(nextMissionTip(), 4000); };
        return;
      }
      const aura = getActiveAura(p);
      const form = getDisplayForm(p, info);
      const fullKey = [
        'full',
        aura.id,
        form.type === 'card' ? ('c:' + form.card.id + ':' + (form.card.img || form.card.ico)) : ('r:' + form.stage.lv + ':' + form.stage.img),
        form.label,
        focusRemainSec > 0 ? '1' : '0'
      ].join('|');
      // 视觉状态未变化时严禁重建 DOM，避免云同步/刷新时桌宠图片闪烁重载
      if (dock.dataset.renderKey === fullKey) return;
      dock.dataset.renderKey = fullKey;
      let visualHtml = '';
      if (form.type === 'card') {
        visualHtml = form.card.img
          ? `<img src="${form.card.img}" alt="${esc(form.card.name)}" class="pet-img">`
          : `<div class="pet-card-dock"><span class="pet-card-dock-ico">${form.card.ico}</span></div>`;
      } else {
        visualHtml = `<img src="${form.stage.img}" alt="${esc(form.stage.name)}" class="pet-img">`;
      }

      dock.className = 'pet-dock';
      dock.innerHTML = `
        <div id="petBubble" class="pet-bubble hidden"></div>
        <div class="pet-card" id="petAvatarBtn">
          <button type="button" class="pet-fold" id="petFoldBtn" title="收起桌宠">−</button>
          <div class="pet-img-wrap ${aura.cls}">
            ${visualHtml}
            ${aura.id !== 'none' ? `<span class="pet-aura-ico">${aura.ico}</span>` : ''}
          </div>
          <div class="pet-badge">${esc(form.label)}</div>
          ${focusRemainSec > 0 ? `<div class="pet-timer-pill" id="petTimerTag">🍅 ${fmtSec(focusRemainSec)}</div>` : ''}
        </div>`;
      const fb = document.getElementById('petFoldBtn');
      if (fb) fb.onclick = function (e) {
        e.stopPropagation();
        p.collapsed = true;
        if (window.Store) Store.save();
        Pet.renderDock();
      };
      const ab = document.getElementById('petAvatarBtn');
      if (ab) ab.onclick = function () { Pet.openHouse(); };
    },

    mount() {
      Pet.renderDock();
    },

    addOrbs(n, reason) {
      if (!n || n <= 0) return 0;
      const p = ensurePetState();
      p.snacks = Math.min(9999, (p.snacks || 0) + n);
      if (window.Store) Store.save();
      Pet.renderDock();
      if (reason) {
        if (window.UI) UI.toast('🔮 +' + n + ' 能量球 · ' + reason, 'points');
        sayBubble('🔮 ' + reason + '，获得 +' + n + ' 颗能量球！', 4500);
      }
      return n;
    },

    onTaskReward(rule) {
      const p = ensurePetState();
      const info = getStageInfo();
      const rankLv = info.cur ? info.cur.lv : 1;
      const big = (rule === 'schoolHwAll' || rule === 'homeworkPass' || rule === 'examStep' || rule === 'examPerfect' || rule === 'mapOp');
      let add = big ? 2 : 1;
      let bonusNote = '';
      // 1. 军衔产量加成（Lv.4~6 大任务 +1；Lv.7~9 全任务 +1）
      if (rankLv >= 7) { add += 1; bonusNote += ' 🎖️军衔+1'; }
      else if (rankLv >= 4 && big) { add += 1; bonusNote += ' 🎖️军衔+1'; }
      // 2. 装备枪械学习战术被动技能加成
      const wid = window.getEquippedWeaponId ? window.getEquippedWeaponId() : 'm4a1';
      if (wid === 'm4a1' && rule === 'checkin') { add += 1; bonusNote += ' 🔫M4A1补给+1'; }
      else if (wid === 'vector' && (rule === 'oral' || rule === 'repeat')) { add += 1; bonusNote += ' ⚡维克托连射+1'; }
      else if (wid === 'm7' && rule === 'mistakeFix' && window.Store && Store.state.stats && (Store.state.stats.fixed % 3 === 0)) { add += 1; bonusNote += ' 🛡️M7排雷+1'; }
      else if (wid === 'awm' && (rule === 'perfectHomework' || rule === 'examPerfect')) { add += 2; bonusNote += ' 🎯AWM满分+2'; }
      p.snacks = Math.min(9999, (p.snacks || 0) + add);
      Pet.renderDock();
      sayBubble('🔮 奖励 +' + add + ' 颗能量球' + (bonusNote ? '（' + bonusNote.trim() + '）' : '') + '！攒够 10 颗单抽 / 48 颗五连抽！', 4200);
    },

    openHouse(tab) {
      if (tab) houseTab = tab;
      const p = ensurePetState();
      const info = getStageInfo();
      const aura = getActiveAura(p);
      const nxtAura = nextAuraInfo(p);
      const form = getDisplayForm(p, info);
      const allCards = getCards();
      const pct = info.next
        ? Math.max(4, Math.min(100, Math.round(((info.pts - info.cur.min) / Math.max(0.01, info.next.min - info.cur.min)) * 100)))
        : 100;
      const nextHint = info.next
        ? ('距解锁 <b>Lv.' + info.next.lv + ' ' + info.next.name + '</b> 还差 <b>' + Math.max(0, info.next.min - info.pts).toFixed(2) + '</b> 积分')
        : '👑 已解锁全部 9 阶军衔形态！';
      const unlockedRanks = STAGES.filter(function (s) { return isRankUnlocked(p, s.lv, info.pts); }).length;
      const ownedSet = {};
      p.cards.forEach(function (id) { ownedSet[id] = true; });
      const totalOwned = 1 + p.cards.length; // 「小柴」本身算 1 张专属伙伴卡，点开后展开 9 阶形态
      const totalAll = 1 + allCards.length;

      let bodyHtml = '';

      if (houseTab === 'home') {
        const heroVis = form.type === 'card'
          ? (form.card.img
            ? `<img src="${form.card.img}" alt="${esc(form.card.name)}" class="pet-hero-img" id="petHeroImg">`
            : `<div class="pet-hero-card ${form.card.rarity.toLowerCase()}" id="petHeroImg"><div style="font-size:48px;line-height:1">${form.card.ico}</div><div style="font-size:11px;font-weight:900;margin-top:4px">${form.card.rarity} Lv.${form.lv}</div></div>`)
          : `<img src="${form.stage.img}" alt="${esc(form.stage.name)}" class="pet-hero-img" id="petHeroImg">`;

        bodyHtml = `
          <div class="pet-hero">
            <div class="pet-hero-wrap ${aura.cls}">${heroVis}</div>
            <div class="pet-hero-info">
              <div style="font-size:13px;color:#64748b;margin-bottom:4px">当前展示：<b>${esc(form.label)}</b> · 光环：<b>${aura.ico} ${esc(aura.name)}</b></div>
              <div style="font-size:13px;color:#0f172a;margin-bottom:6px">${nextHint}</div>
              <div class="pet-prog"><div style="width:${pct}%"></div></div>
              <div class="pet-stats">
                <span>❤️ 亲密度 <b id="petIntimacyVal">${p.intimacy}</b></span>
                <span>🔮 能量球 <b>${p.snacks}</b></span>
                <span>🍅 伴读 <b>${p.focusMins}分</b></span>
              </div>
              ${form.type === 'card' ? statsBarHtml(form.card, form.lv) : ''}
            </div>
          </div>

          <div class="pet-say" id="petHouseSay">💬 ${esc(form.line)}</div>

          <div class="row" style="flex-wrap:wrap;margin:10px 0">
            <button type="button" class="btn small green" id="petPatBtn" style="margin:0 6px 6px 0">👋 摸摸头</button>
            <button type="button" class="btn small orange" id="petFeedBtn" style="margin:0 6px 6px 0">🔮 喂能量球 (${p.snacks})</button>
            <button type="button" class="btn small purple" id="petGoGachaBtn" style="margin:0 6px 6px 0">🎁 去抽能量球盲盒</button>
            ${focusRemainSec > 0
              ? `<button type="button" class="btn small ghost" id="petStopFocusBtn" style="margin:0 6px 6px 0;color:#dc2626">⏹ 结束伴读</button>`
              : `<button type="button" class="btn small ghost" id="petFocus25Btn" style="margin:0 6px 6px 0">🍅 25分伴读</button>
                 <button type="button" class="btn small ghost" id="petFocus15Btn" style="margin:0 6px 6px 0">⏱ 15分</button>`}
            <button type="button" class="btn small" id="petNextBtn" style="margin:0 0 6px 0">🎯 下一步？</button>
          </div>
          ${focusRemainSec > 0 ? `<div id="petHouseTimer" style="padding:8px 10px;border-radius:9px;background:#fef3c7;color:#92400e;font-weight:800;font-size:13.5px;margin-bottom:8px">🍅 番茄伴读进行中：${fmtSec(focusRemainSec)}</div>` : ''}

          <div style="font-size:13px;font-weight:900;color:#334155;margin:8px 0 6px">✨ 亲密度轮廓光效 ${nxtAura ? `<span class="muted" style="font-weight:600">（喂能量球到 ${nxtAura.min} 亲密度解锁 ${nxtAura.ico}${nxtAura.name}）</span>` : '<span style="color:#059669">（已全部解锁！）</span>'}</div>
          <div class="row" style="flex-wrap:wrap">
            ${AURAS.map(function (a) {
              const ok = (p.intimacy || 0) >= a.min;
              const on = aura.id === a.id;
              return `<button type="button" class="btn small ${on ? 'orange' : 'ghost'}" data-aura="${a.id}" ${ok ? '' : 'disabled'} style="margin:0 6px 6px 0;opacity:${ok ? '1' : '0.45'}">${a.ico} ${esc(a.name)}${ok ? (on ? ' ✓' : '') : ' (🔒' + a.min + ')'}</button>`;
            }).join('')}
          </div>`;
      } else if (houseTab === 'gacha') {
        const ssrAll = allCards.filter(function (c) { return c.rarity === 'SSR'; });
        const srAll = allCards.filter(function (c) { return c.rarity === 'SR'; });
        const rAll = allCards.filter(function (c) { return c.rarity === 'R'; });
        const ssrOwned = ssrAll.filter(function (c) { return ownedSet[c.id]; }).length;
        const srOwned = srAll.filter(function (c) { return ownedSet[c.id]; }).length;
        const rOwned = rAll.filter(function (c) { return ownedSet[c.id]; }).length;
        const srLeft = Math.max(1, SR_PITY - (p.pitySR || 0));
        const ssrLeft = Math.max(1, SSR_PITY - (p.pitySSR || 0));
        bodyHtml = `
          <div class="pet-gacha-box">
            <div style="font-size:14.5px;font-weight:900;color:#fef08a;margin-bottom:4px">🔮 3D 拟人动物能量球盲盒 · 收集 12 生肖 SSR！</div>
            <div style="font-size:12px;color:#cbd5e1;margin-bottom:6px">
              当前能量球：<b style="color:#fde047;font-size:15px">🔮 ${p.snacks}</b> 颗 · 爆率：<b>SSR 0.5%</b> / <b>SR 3%</b> / <b>R 70%</b>（重复自动升级，满级转能量球）
            </div>
            <div style="font-size:11.5px;color:#93c5fd;margin-bottom:6px;font-weight:700">
              🛡️ 双保底：再抽 <b>${srLeft}</b> 次必出 💜SR · 再抽 <b>${ssrLeft}</b> 次必出 👑SSR
            </div>
            <div style="font-size:11.5px;color:#94a3b8;margin-bottom:10px">
              已上架精绘卡：👑 SSR ${ssrOwned}/${ssrAll.length}${srAll.length ? ' · 💜 SR ' + srOwned + '/' + srAll.length : ''} · 💙 R ${rOwned}/${rAll.length}（其余精绘中陆续上架）
            </div>
            ${lastDraws.length ? `
              <div style="max-height:40vh;overflow-y:auto;-webkit-overflow-scrolling:touch;margin-bottom:10px">
                ${lastDraws.map(function (dr) {
                  if (dr.type === 'miss') {
                    return `<div class="pet-draw-res miss">
                      <div class="pet-draw-rar">💨 差一点点！开出幸运能量补给</div>
                      <div style="font-size:13px;margin:4px 0">返还 <b>+${dr.refund} 🔮 能量球</b> + 8 亲密度（已累计保底次数！）</div>
                    </div>`;
                  }
                  const c = dr.card;
                  const tagTxt = dr.status === 'new'
                    ? '✨ 新卡解锁 Lv.1！'
                    : (dr.status === 'up' ? ('⬆️ 重复自动升级 → Lv.' + dr.lv + '/' + dr.maxLv + '！') : ('🔮 已满级 Lv.' + dr.maxLv + ' · 转化 +' + dr.refund + ' 能量球！'));
                  return `<div class="pet-draw-res ${c.rarity.toLowerCase()}">
                    <div class="pet-draw-rar">${dr.pityTag ? dr.pityTag + ' ' : ''}${c.rarity === 'SSR' ? '👑 SSR 十二生肖传说' : (c.rarity === 'SR' ? '💜 SR 珍稀保护动物' : '💙 R 可爱萌宠')} · ${tagTxt}</div>
                    ${c.img ? `<img src="${c.img}" alt="${esc(c.name)}" style="width:68px;height:68px;object-fit:contain;margin:4px auto;display:block">` : `<div class="pet-draw-ico">${c.ico}</div>`}
                    <div class="pet-draw-name">${esc(c.name)} <span style="font-size:12px;font-weight:700">Lv.${dr.lv}/${dr.maxLv} · ${esc(c.tag)}</span></div>
                    ${statsBarHtml(c, dr.lv)}
                    <div class="pet-draw-fact">📖 ${esc(c.fact)}</div>
                    <button type="button" class="btn small green" data-equip="card_${c.id}" style="margin-top:6px">🐾 设为右下角桌宠</button>
                  </div>`;
                }).join('')}
              </div>
            ` : `
              <div style="padding:14px 8px;color:#e2e8f0;font-size:13px">
                <div style="font-size:42px;margin-bottom:6px">🔮</div>
                <div>单抽 <b>${SINGLE_COST} 颗能量球</b> / 五连抽 <b>${FIVE_COST} 颗能量球</b>（五连立省 2 颗）</div>
                <div style="font-size:11.5px;color:#94a3b8;margin-top:4px">R最高Lv.4 · SR最高Lv.7 · SSR最高Lv.9 · 30抽保底SR · 90抽保底SSR（所有卡片永久保留）</div>
              </div>
            `}
            <div class="row" style="justify-content:center;flex-wrap:wrap">
              <button type="button" class="btn orange" id="petDraw1Btn" style="margin:0 8px 6px 0" ${p.snacks < SINGLE_COST ? 'disabled' : ''}>🔮 单抽 (${SINGLE_COST}能量球)</button>
              <button type="button" class="btn purple" id="petDraw5Btn" style="margin:0 0 6px 0" ${p.snacks < FIVE_COST ? 'disabled' : ''}>✨ 五连抽 (${FIVE_COST}能量球)</button>
            </div>
            ${p.snacks < SINGLE_COST ? `<div style="font-size:12px;color:#fca5a5;margin-top:6px">能量球还差 ${SINGLE_COST - p.snacks} 颗就能单抽！快去做完今日作业、口算或番茄伴读赚能量球吧！</div>` : ''}
          </div>`;
      } else {
        const renderCardBtn = function (c) {
          const owned = !!ownedSet[c.id];
          const lv = p.cardLevels[c.id] || 1;
          const eq = p.activeForm === 'card_' + c.id;
          return `<button type="button" class="pet-dex-card ${c.rarity.toLowerCase()} ${owned ? 'on' : 'lock'} ${eq ? 'cur' : ''}" data-card-view="${c.id}">
            <span class="pet-dex-rar">${c.rarity}${owned ? ' Lv.' + lv : ''}</span>
            ${renderCardThumb(c, 'pet-dex-img')}
            <div class="pet-dex-name">${esc(c.name)}</div>
            <div class="pet-dex-st">${eq ? '🌟 展示中' : (owned ? '点击装备' : '🔒 未获得')}</div>
          </button>`;
        };
        const renderShibaMasterCard = function () {
          const isShibaActive = (p.activeForm === 'auto' || p.activeForm.indexOf('rank_') === 0);
          const showStage = (p.activeForm.indexOf('rank_') === 0)
            ? (STAGES.find(function (x) { return x.lv === Number(p.activeForm.slice(5)); }) || info.cur)
            : info.cur;
          return `<button type="button" class="pet-dex-card ssr on ${isShibaActive ? 'cur' : ''}" data-shiba-expand="1">
            <span class="pet-dex-rar">${unlockedRanks}/9形态</span>
            <img src="${showStage.img}" alt="${esc(p.name)}" class="pet-dex-img">
            <div class="pet-dex-name">${esc(p.name)} · Lv.${showStage.lv}</div>
            <div class="pet-dex-st">${shibaExpanded ? '▲ 收起形态' : '▼ 点击展开形态'}</div>
          </button>`;
        };
        const renderShibaFormsDrawer = function () {
          if (!shibaExpanded) return '';
          return `<div style="background:#f8fafc;border:1.5px solid #f59e0b;border-radius:12px;padding:8px;margin:4px 0 10px">
            <div class="row space" style="align-items:center;margin-bottom:6px">
              <span style="font-size:12.5px;font-weight:900;color:#92400e">🎖️ ${esc(p.name)} · 9 阶军衔形态（已解锁 ${unlockedRanks}/9，点击任意已解锁形态切换）</span>
              <button type="button" class="btn small ghost" data-shiba-expand="1" style="padding:2px 8px;font-size:11px">▲ 收起</button>
            </div>
            <div class="pet-dex-grid">
              ${STAGES.map(function (st) {
                const ok = isRankUnlocked(p, st.lv, info.pts);
                const eq = (p.activeForm === 'rank_' + st.lv) || (p.activeForm === 'auto' && st.lv === info.cur.lv);
                return `<button type="button" class="pet-dex-card rank ${ok ? 'on' : 'lock'} ${eq ? 'cur' : ''}" data-rank-pick="${st.lv}" ${ok ? '' : 'disabled'}>
                  <img src="${st.img}" alt="${esc(st.name)}" class="pet-dex-img">
                  <div class="pet-dex-name">Lv.${st.lv} ${esc(st.name)}</div>
                  <div class="pet-dex-st">${eq ? '🌟 展示中' : (ok ? '点击切换(永久)' : '🔒 ' + st.min + '分')}</div>
                </button>`;
              }).join('')}
            </div>
          </div>`;
        };
        const renderPagedGroup = function (rarity, title) {
          const list = allCards.filter(function (c) { return c.rarity === rarity; });
          const cnt = list.filter(function (c) { return ownedSet[c.id]; }).length;
          const totalPages = Math.max(1, Math.ceil(list.length / DEX_PAGE_SIZE));
          const curPage = Math.max(1, Math.min(dexPage, totalPages));
          const start = (curPage - 1) * DEX_PAGE_SIZE;
          const slice = list.slice(start, start + DEX_PAGE_SIZE);
          const pagerHtml = totalPages > 1 ? `<div class="pet-dex-pager">
            ${Array.from({ length: totalPages }, function (_, idx) {
              const pg = idx + 1;
              const s1 = idx * DEX_PAGE_SIZE + 1;
              const s2 = Math.min(list.length, pg * DEX_PAGE_SIZE);
              return `<button type="button" class="btn small ${pg === curPage ? 'orange' : 'ghost'}" data-dpage="${pg}">${s1}-${s2}</button>`;
            }).join('')}
          </div>` : '';
          return `
            <div style="font-size:13px;font-weight:900;color:#334155;margin:4px 0 6px">${title}（已获得 ${cnt}/${list.length} · 最高Lv.${MAX_LV[rarity]}）</div>
            ${pagerHtml}
            <div class="pet-dex-grid">${slice.map(renderCardBtn).join('')}</div>
            ${pagerHtml}`;
        };
        let dexContent = '';
        if (dexFilter === 'OWNED') {
          const ownedCards = allCards.filter(function (c) { return ownedSet[c.id]; });
          dexContent = `
            <div style="font-size:13px;font-weight:900;color:#334155;margin:4px 0 6px">⭐ 已拥有卡片（${totalOwned}/${totalAll} · 点击「${esc(p.name)}」可展开 9 阶形态）</div>
            <div class="pet-dex-grid">${renderShibaMasterCard()}${ownedCards.map(renderCardBtn).join('')}</div>
            ${renderShibaFormsDrawer()}
            ${!ownedCards.length ? `<div class="pet-say" style="margin-top:6px">🔮 还没有抽到其他拟人动物卡，攒够 ${SINGLE_COST} 颗能量球去「能量球盲盒」开第一张吧！</div>` : ''}`;
        } else if (dexFilter === 'SSR') {
          dexContent = renderPagedGroup('SSR', '👑 SSR 十二生肖传说卡');
        } else if (dexFilter === 'SR') {
          dexContent = renderPagedGroup('SR', '💜 SR 珍稀保护动物');
        } else {
          dexContent = renderPagedGroup('R', '💙 R 身边可爱萌宠');
        }
        const ssrCnt = allCards.filter(function (c) { return c.rarity === 'SSR'; }).length;
        const srCnt = allCards.filter(function (c) { return c.rarity === 'SR'; }).length;
        const rCnt = allCards.filter(function (c) { return c.rarity === 'R'; }).length;
        const dexTabs = [['OWNED', '⭐已拥有(' + totalOwned + ')']];
        if (ssrCnt) dexTabs.push(['SSR', '👑SSR(' + ssrCnt + ')']);
        if (srCnt) dexTabs.push(['SR', '💜SR(' + srCnt + ')']);
        if (rCnt) dexTabs.push(['R', '💙R(' + rCnt + ')']);
        bodyHtml = `
          <div class="row" style="flex-wrap:wrap;margin-bottom:6px">
            ${dexTabs.map(function (f) {
              return `<button type="button" class="btn small ${dexFilter === f[0] ? 'orange' : 'ghost'}" data-dflt="${f[0]}" style="margin:0 5px 5px 0;padding:4px 9px;font-size:11.5px">${f[1]}</button>`;
            }).join('')}
          </div>
          <div id="petDexList" style="max-height:48vh;overflow-y:auto;-webkit-overflow-scrolling:touch;padding-right:2px">
            ${dexContent}
          </div>
          <div id="petFactBar" class="pet-say" style="margin-top:8px">💡 点击「${esc(p.name)}」展开切换 9 阶形态；全部上架卡片均为 3D 拟人原画，其余动物正分批精绘上新！</div>`;
      }

      const html = `<div class="pet-house">
        <div class="row space" style="align-items:center;margin-bottom:8px">
          <h3 style="margin:0">🐾 ${esc(p.name)} 桌宠与卡库 <span class="pill orange">🔮 ${p.snacks} 能量球</span></h3>
          <button type="button" class="btn small ghost" id="petRenameBtn">✏️ 改名</button>
        </div>
        <div class="pet-tabs">
          <button type="button" class="pet-tab ${houseTab === 'home' ? 'on' : ''}" data-ptab="home">🏠 宠物小屋</button>
          <button type="button" class="pet-tab ${houseTab === 'gacha' ? 'on' : ''}" data-ptab="gacha">🔮 能量球盲盒</button>
          <button type="button" class="pet-tab ${houseTab === 'dex' ? 'on' : ''}" data-ptab="dex">📖 全部图鉴 (${totalOwned}/${totalAll})</button>
        </div>
        ${bodyHtml}
        <div style="text-align:right;margin-top:10px">
          <button type="button" class="btn ghost" onclick="UI.close()">关闭</button>
        </div>
      </div>`;

      if (window.UI && UI.modal) UI.modal(html);

      document.querySelectorAll('[data-ptab]').forEach(function (tb) {
        tb.onclick = function () { Pet.openHouse(tb.dataset.ptab); };
      });
      document.querySelectorAll('[data-dflt]').forEach(function (fb) {
        fb.onclick = function () { dexFilter = fb.dataset.dflt; dexPage = 1; Pet.openHouse('dex'); };
      });

      const renBtn = document.getElementById('petRenameBtn');
      if (renBtn) renBtn.onclick = function () {
        const nv = prompt('给你的学习桌宠起个酷炫名字（最多 6 个字）：', p.name);
        if (nv && nv.trim()) {
          p.name = nv.trim().slice(0, 6);
          if (window.Store) Store.save();
          Pet.renderDock();
          Pet.openHouse();
        }
      };

      const sayEl = document.getElementById('petHouseSay');
      const heroImg = document.getElementById('petHeroImg');
      const patBtn = document.getElementById('petPatBtn');
      if (patBtn) patBtn.onclick = function () {
        p.intimacy += 2;
        if (window.Store) Store.save();
        const iv = document.getElementById('petIntimacyVal');
        if (iv) iv.textContent = String(p.intimacy);
        if (heroImg) { heroImg.classList.remove('pet-hop'); void heroImg.offsetWidth; heroImg.classList.add('pet-hop'); }
        if (sayEl) sayEl.textContent = '💬 ' + CHEERS[Math.floor(Math.random() * CHEERS.length)];
        if (window.SoundFX && SoundFX.success) SoundFX.success();
      };

      const feedBtn = document.getElementById('petFeedBtn');
      if (feedBtn) feedBtn.onclick = function () {
        if (p.snacks <= 0) {
          if (sayEl) sayEl.textContent = '💬 能量球用光啦！完成学校作业、口算、英语复读都会自动掉能量球哦！';
          return;
        }
        p.snacks -= 1;
        const oldAura = getActiveAura(p).id;
        p.intimacy += 10;
        const newAura = getActiveAura(p);
        if (newAura.id !== oldAura) {
          p.aura = newAura.id;
          if (window.UI) UI.toast('🎉 亲密度达标！解锁全新桌宠光效：' + newAura.ico + ' ' + newAura.name + '！', 'points');
        }
        if (window.Store) Store.save();
        if (window.SoundFX && SoundFX.success) SoundFX.success();
        Pet.renderDock();
        Pet.openHouse('home');
        const s2 = document.getElementById('petHouseSay');
        if (s2) s2.textContent = '💬 吸收了 1 颗能量球！亲密度 +10，浑身充满学习能量！';
      };

      const goGacha = document.getElementById('petGoGachaBtn');
      if (goGacha) goGacha.onclick = function () { Pet.openHouse('gacha'); };
      const f25 = document.getElementById('petFocus25Btn');
      if (f25) f25.onclick = function () { startFocus(25); Pet.openHouse('home'); };
      const f15 = document.getElementById('petFocus15Btn');
      if (f15) f15.onclick = function () { startFocus(15); Pet.openHouse('home'); };
      const fStop = document.getElementById('petStopFocusBtn');
      if (fStop) fStop.onclick = function () { stopFocus(false); Pet.openHouse('home'); };
      const nxtBtn = document.getElementById('petNextBtn');
      if (nxtBtn) nxtBtn.onclick = function () {
        const tip = nextMissionTip();
        if (sayEl) sayEl.textContent = '💬 ' + tip;
        if (window.UI) UI.toast(tip);
      };
      document.querySelectorAll('[data-aura]').forEach(function (ab) {
        ab.onclick = function () {
          p.aura = ab.dataset.aura;
          if (window.Store) Store.save();
          Pet.renderDock();
          Pet.openHouse('home');
        };
      });

      const runDraw = function (times, cost) {
        if (p.snacks < cost) return;
        p.snacks -= cost;
        lastDraws = [];
        for (let i = 0; i < times; i++) lastDraws.push(drawOnce(p));
        if (window.Store) Store.save();
        if (window.SoundFX && SoundFX.success) SoundFX.success();
        Pet.renderDock();
        Pet.openHouse('gacha');
      };
      const d1 = document.getElementById('petDraw1Btn');
      if (d1) d1.onclick = function () { runDraw(1, SINGLE_COST); };
      const d5 = document.getElementById('petDraw5Btn');
      if (d5) d5.onclick = function () { runDraw(5, FIVE_COST); };

      document.querySelectorAll('[data-equip]').forEach(function (eb) {
        eb.onclick = function () {
          p.activeForm = eb.dataset.equip;
          if (window.Store) Store.save();
          Pet.renderDock();
          if (window.UI) UI.toast('🐾 已切换为右下角桌宠展示！');
          Pet.openHouse();
        };
      });

      const dexList = document.getElementById('petDexList');
      if (dexList) {
        dexList.onclick = function (e) {
          let el = e.target;
          while (el && el !== dexList && !el.dataset.shibaExpand && !el.dataset.dpage && !el.dataset.rankPick && !el.dataset.cardView) {
            el = el.parentElement;
          }
          if (!el || el === dexList) return;
          if (el.dataset.shibaExpand) {
            shibaExpanded = !shibaExpanded;
            Pet.openHouse('dex');
            return;
          }
          if (el.dataset.dpage) {
            dexPage = Number(el.dataset.dpage) || 1;
            Pet.openHouse('dex');
            return;
          }
          if (el.dataset.rankPick && !el.disabled) {
            p.activeForm = 'rank_' + el.dataset.rankPick;
            if (window.Store) Store.save();
            Pet.renderDock();
            if (window.UI) UI.toast('🎖️ 已切换为 Lv.' + el.dataset.rankPick + ' 军衔形态展示！');
            Pet.openHouse('dex');
            return;
          }
          if (el.dataset.cardView) {
            const cid = el.dataset.cardView;
            const card = allCards.find(function (x) { return x.id === cid; });
            if (!card) return;
            const fb = document.getElementById('petFactBar');
            if (!ownedSet[cid]) {
              if (fb) fb.innerHTML = '🔒 <b>' + esc(card.name) + '（' + card.rarity + ' · 最高Lv.' + MAX_LV[card.rarity] + '）</b>尚未获得！基础战力：' + statsBarHtml(card, 1);
              return;
            }
            const lv = p.cardLevels[cid] || 1;
            p.activeForm = 'card_' + cid;
            if (window.Store) Store.save();
            Pet.renderDock();
            Pet.openHouse('dex');
            const fb2 = document.getElementById('petFactBar');
            if (fb2) fb2.innerHTML = '🐾 已设为桌宠！<b>' + esc(card.name) + ' Lv.' + lv + '/' + MAX_LV[card.rarity] + '</b>：' + esc(card.fact) + statsBarHtml(card, lv);
          }
        };
      }
    }
  };

  window.Pet = Pet;
})();

;
/* === js\monopoly.js === */
/*
 * 周末专属副本：🏝️ 动物王国大富翁 · 64 格奇幻海岛环岛竞速版（v58）
 * - 固定周末限时开放：每周六、周日 09:00-11:30 & 14:30-17:30（家长可凭家长密码提前试玩）
 * - 纯正双模式：单人闯关 / 多人开黑（2~4人，同步回合零干等，无答题倒计时压迫）
 * - 64 格紧贴海岛实景道路排布（外环 + 穿过中央红亭广场 + 4 大生态区）+ 6 条发光捷径飞跃
 * - 真实 3D 翻滚大骰子动画 + 棋子逐格抛物线跳跃动画 + 答题后手动确认不自动消失
 * - 结束条件：完整跑完 1 圈（64 格冲过终点线）结算大号清晰积分与能量球战报
 * - 100% 兼容老款 iPad 4 (iOS 10.3.4)
 */
(function () {
  // ===== 大富翁专属强力 WebAudio 音效引擎（绝无背景音，支持一键静音开关，100% 兼容 iPad 4 iOS 10.3.4）=====
  var MonoSFX = (function () {
    var ctx = null;
    function isOn() { return localStorage.getItem('cf_mono_sfx') !== '0'; }
    function setOn(v) { localStorage.setItem('cf_mono_sfx', v ? '1' : '0'); }
    function getCtx() {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) ctx = new AC();
      if (ctx.state === 'suspended' && ctx.resume) { try { ctx.resume(); } catch (e) {} }
      return ctx;
    }
    function unlock() { if (isOn()) getCtx(); }
    function tone(c, type, f1, f2, startOff, dur, vol) {
      var t0 = c.currentTime + (startOff || 0);
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(f1, t0);
      if (f2 && f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol || 0.35, t0 + Math.min(0.015, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(c.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    }
    function noiseHit(c, startOff, dur, freq, vol) {
      var t0 = c.currentTime + (startOff || 0);
      var len = Math.max(1, Math.floor(c.sampleRate * dur));
      var buf = c.createBuffer(1, len, c.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
      var src = c.createBufferSource();
      src.buffer = buf;
      var filt = c.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(freq || 1200, t0);
      var g = c.createGain();
      g.gain.setValueAtTime(vol || 0.45, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filt); filt.connect(g); g.connect(c.destination);
      src.start(t0);
    }
    return {
      isOn: isOn,
      toggle: function () {
        var next = !isOn();
        setOn(next);
        if (next) {
          var c = getCtx();
          if (c) { tone(c, 'triangle', 587, 880, 0, 0.12, 0.38); tone(c, 'sine', 880, 1175, 0.08, 0.14, 0.32); }
        }
        return next;
      },
      unlock: unlock,
      // 投掷骰子翻滚咔哒声
      diceTick: function () {
        if (!isOn()) return;
        var c = getCtx(); if (!c) return;
        var base = 680 + Math.random() * 480;
        noiseHit(c, 0, 0.055, base * 1.4, 0.52);
        tone(c, 'triangle', base, base * 0.55, 0, 0.05, 0.36);
      },
      // 骰子落地重击 + 亮音
      diceLand: function () {
        if (!isOn()) return;
        var c = getCtx(); if (!c) return;
        tone(c, 'sine', 170, 48, 0, 0.18, 0.65);
        noiseHit(c, 0, 0.09, 650, 0.55);
        tone(c, 'triangle', 523.25, 783.99, 0.07, 0.18, 0.42);
        tone(c, 'sine', 1046.5, 1046.5, 0.15, 0.22, 0.36);
      },
      // 棋子弹性跳跃（每跳一步音调逐级升高，弹性十足！）
      hop: function (stepIdx) {
        if (!isOn()) return;
        var c = getCtx(); if (!c) return;
        var boost = Math.min(6, Number(stepIdx) || 1) * 38;
        tone(c, 'sine', 240 + boost, 660 + boost * 1.2, 0, 0.16, 0.52);
        tone(c, 'triangle', 480 + boost, 880 + boost, 0.03, 0.11, 0.28);
        // 落地轻咚
        tone(c, 'sine', 145, 75, 0.17, 0.07, 0.30);
      },
      // 答对强力胜利号角 + 金币叮铃
      correct: function () {
        if (!isOn()) return;
        var c = getCtx(); if (!c) return;
        var notes = [523.25, 659.25, 783.99, 1046.5];
        for (var i = 0; i < notes.length; i++) {
          tone(c, 'triangle', notes[i], notes[i], i * 0.08, 0.24, 0.48);
          tone(c, 'sine', notes[i] * 2, notes[i] * 2, i * 0.08 + 0.02, 0.16, 0.22);
        }
        // 金币叮铃尾音
        tone(c, 'sine', 1567.98, 2093, 0.34, 0.28, 0.36);
      },
      // 答错强烈警示低沉双响
      wrong: function () {
        if (!isOn()) return;
        var c = getCtx(); if (!c) return;
        tone(c, 'sawtooth', 300, 210, 0, 0.19, 0.34);
        tone(c, 'square', 150, 105, 0, 0.19, 0.24);
        tone(c, 'sawtooth', 210, 115, 0.20, 0.34, 0.38);
        tone(c, 'square', 105, 62, 0.20, 0.34, 0.26);
      },
      // 宝箱 / 捷径飞跃魔法琶音
      chest: function () {
        if (!isOn()) return;
        var c = getCtx(); if (!c) return;
        var arr = [523.25, 659.25, 783.99, 987.77, 1318.5, 1567.98];
        for (var i = 0; i < arr.length; i++) tone(c, 'triangle', arr[i], arr[i] * 1.04, i * 0.055, 0.18, 0.40);
      },
      // 环岛冲线大胜利号角
      victory: function () {
        if (!isOn()) return;
        var c = getCtx(); if (!c) return;
        var seq = [
          [523.25, 0, 0.16], [659.25, 0.12, 0.16], [783.99, 0.24, 0.16],
          [1046.5, 0.36, 0.30], [783.99, 0.56, 0.16], [1046.5, 0.70, 0.55]
        ];
        for (var i = 0; i < seq.length; i++) {
          tone(c, 'triangle', seq[i][0], seq[i][0], seq[i][1], seq[i][2], 0.52);
          tone(c, 'sine', seq[i][0] * 1.5, seq[i][0] * 1.5, seq[i][1], seq[i][2] * 0.8, 0.20);
        }
      }
    };
  })();

  var OPEN_SLOTS = [
    { startH: 9, startM: 0, endH: 11, endM: 30, label: '上午 09:00 - 11:30' },
    { startH: 14, startM: 30, endH: 17, endM: 30, label: '下午 14:30 - 17:30' }
  ];

  var WORLD_W = 1400;
  var WORLD_H = 1040;

  var FACTIONS = [
    { tag: '1P', color: '#2563eb', bg: '#dbeafe', ring: '#60a5fa' },
    { tag: '2P', color: '#059669', bg: '#d1fae5', ring: '#34d399' },
    { tag: '3P', color: '#ea580c', bg: '#ffedd5', ring: '#fb923c' },
    { tag: '4P', color: '#9333ea', bg: '#f3e8ff', ring: '#c084fc' }
  ];

  var AI_NAMES = ['明毅', '若宁', '小雨'];

  var SHORTCUTS = {
    5:  { to: 14, ico: '⛵', verb: '扬帆渡海', desc: '乘帆船跨海湾直达 #15（+9格）', color: '#0284c7' },
    17: { to: 27, ico: '🚠', verb: '树冠滑索', desc: '飞越迷雾瀑布直达 #28（+10格）', color: '#059669' },
    26: { to: 37, ico: '⛰️', verb: '峭壁攀岩', desc: '攀上水晶雪峰直达 #38（+11格）', color: '#d97706' },
    35: { to: 46, ico: '🌈', verb: '彩虹跳跃', desc: '彩虹弹跳跨越山谷直达 #47（+11格）', color: '#db2777' },
    44: { to: 54, ico: '🌀', verb: '时空传送', desc: '星光传送直入黄金城 #55（+10格）', color: '#7c3aed' },
    52: { to: 61, ico: '🚀', verb: '火箭冲刺', desc: '俯冲终点直达 #62（+9格）', color: '#dc2626' }
  };

  var BIOMES = [
    { name: '翡翠海湾', color: '#0284c7', names: ['起点码头','诗词栈道','贝壳湾','珊瑚浅滩','海风木桥','扬帆渡海','海湾广场','珍珠驿站','错题雷区','中央南道','红亭广场','海星宝箱','碧波桥头','极速口算','翡翠绿洲','海湾守卫'] },
    { name: '迷雾森林', color: '#059669', names: ['林间路口','树冠滑索','瀑布石阶','松林书院','古树谜阵','精灵泉眼','树屋营地','蘑菇集市','错题雷区','藤蔓吊桥','峭壁攀岩','森林宝箱','竹海幽径','溪谷口算','密林祭坛','森林领主'] },
    { name: '水晶雪峰', color: '#d97706', names: ['雪线营地','北麓大道','冰川石阶','彩虹跳跃','寒风峡谷','雪松栈道','水晶矿洞','冰雪宝箱','悬崖铁索','冰峰算台','错题雷区','雪豹哨所','时空传送','中央东道','霜火营地','雪峰霸主'] },
    { name: '黄金堡垒', color: '#7c3aed', names: ['王城外门','骑士大道','皇家书库','狮鹫雕像','火箭冲刺','黄金宝箱','荣耀广场','王者钟楼','红白灯塔','圣殿石阶','错题雷区','翡翠金库','巅峰口算','冲线前哨','冲线赏金','凯旋终点'] }
  ];

  // 紧贴 island_map.jpg 真实地形与中央广场排布的 64 个路点坐标（外环 + 穿行中央红亭广场）
  var WAYPOINTS = [
    // 0-15: 左下翡翠海湾 -> 中央红亭广场南侧
    [220, 880], [320, 855], [420, 815], [515, 765], [600, 705], [505, 645],
    [405, 610], [305, 645], [210, 690], [160, 595], [250, 525], [360, 505],
    [475, 505], [590, 505], [695, 545], [705, 445],
    // 16-31: 中央广场 -> 左上迷雾森林瀑布 & 树屋环线
    [605, 415], [505, 385], [405, 395], [305, 410], [205, 375], [165, 285],
    [235, 200], [335, 165], [435, 145], [535, 175], [615, 245], [530, 295],
    [435, 305], [520, 105], [625, 125], [720, 165],
    // 32-47: 右上水晶雪峰 -> 中央东路
    [820, 140], [925, 115], [1030, 120], [1130, 155], [1220, 215], [1255, 305],
    [1185, 385], [1085, 405], [985, 385], [890, 355], [805, 325], [790, 425],
    [885, 465], [985, 495], [1090, 495], [1195, 475],
    // 48-63: 右下黄金城堡 & 红白灯塔 -> 南岸冲回终点
    [1255, 565], [1235, 665], [1165, 750], [1225, 835], [1145, 905], [1040, 915],
    [935, 895], [840, 865], [885, 770], [985, 735], [1075, 675], [985, 615],
    [885, 625], [785, 665], [690, 745], [600, 835]
  ];

  function buildBoard64() {
    var nodes = [];
    for (var i = 0; i < 64; i++) {
      var pt = WAYPOINTS[i];
      var biomeIdx = Math.floor(i / 16);
      var localIdx = i % 16;
      var biome = BIOMES[biomeIdx];
      var name = biome.names[localIdx];
      var sc = SHORTCUTS[i] || null;
      var type = 'quiz', subKey = ['chinese', 'math', 'english', 'science'][i % 4], ico = '📖', badgeTxt = '+240金';

      if (i === 0) { type = 'start'; ico = '🏁'; badgeTxt = '出发起点'; }
      else if (i === 63) { type = 'finish'; ico = '🏆'; badgeTxt = '冲线+500'; }
      else if (sc) { type = 'shortcut'; ico = sc.ico; badgeTxt = '飞→#' + (sc.to + 1); }
      else if (i === 11 || i === 27 || i === 39 || i === 53) { type = 'chest'; ico = '🎁'; badgeTxt = '抽道具'; }
      else if (i === 15 || i === 31 || i === 47) { type = 'boss'; ico = '🐉'; badgeTxt = 'Boss+460'; }
      else if (i === 8 || i === 24 || i === 42 || i === 58) { type = 'mistake'; ico = '💣'; badgeTxt = '排雷+360'; }
      else if (i === 13 || i === 29 || i === 41 || i === 60) { type = 'oral'; ico = '⚡'; badgeTxt = '口算+320'; }
      else if (i === 62) { type = 'bonus'; ico = '💰'; badgeTxt = '白捡+320'; }
      else {
        ico = subKey === 'chinese' ? '📖' : (subKey === 'math' ? '🔢' : (subKey === 'english' ? '🎧' : '🔬'));
        badgeTxt = (subKey === 'chinese' ? '语文' : (subKey === 'math' ? '数学' : (subKey === 'english' ? '英语' : '科学'))) + '+240';
      }
      nodes.push({
        idx: i, x: pt[0], y: pt[1],
        biome: biome.name, color: sc ? sc.color : biome.color,
        type: type, subKey: subKey, ico: ico, name: name, badgeTxt: badgeTxt, shortcut: sc
      });
    }
    return nodes;
  }

  var BOARD = buildBoard64();
  var game = null;
  var parentPreviewUnlocked = false;
  var overviewMode = false;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function shibaImgForLevel(lv) {
    lv = Math.max(1, Math.min(9, Number(lv) || 1));
    if (lv <= 5) return 'assets/pet/pet_lv' + lv + '.png';
    if (lv === 6) return 'assets/pet/pet_r6.png';
    if (lv <= 8) return 'assets/pet/pet_r7.png';
    return 'assets/pet/pet_r9.png';
  }

  function setFullscreen(on) {
    if (document.body) document.body.classList.toggle('mono-fullscreen', !!on);
  }

  // 生成真实 3D 骰子点数 SVG（1~6 点）
  function diceFaceHtml(n) {
    n = Math.max(1, Math.min(6, Number(n) || 1));
    var map = {
      1: [[50, 50]],
      2: [[26, 26], [74, 74]],
      3: [[26, 26], [50, 50], [74, 74]],
      4: [[26, 26], [74, 26], [26, 74], [74, 74]],
      5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]],
      6: [[26, 24], [74, 24], [26, 50], [74, 50], [26, 76], [74, 76]]
    };
    var pts = map[n];
    var color = (n === 1 || n === 4) ? '#dc2626' : '#0f172a';
    var r = n === 1 ? 13 : 9.5;
    var circles = pts.map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + r + '" fill="' + color + '"/>'; }).join('');
    return '<svg viewBox="0 0 100 100" class="mono-die-svg">' + circles + '</svg>';
  }

  function getScheduleStatus(now) {
    now = now || new Date();
    var day = now.getDay();
    var mins = now.getHours() * 60 + now.getMinutes();
    if (day === 0 || day === 6) {
      for (var i = 0; i < OPEN_SLOTS.length; i++) {
        var sl = OPEN_SLOTS[i];
        var sM = sl.startH * 60 + sl.startM;
        var eM = sl.endH * 60 + sl.endM;
        if (mins >= sM && mins < eM) {
          var leftM = eM - mins;
          return {
            open: true,
            slotLabel: sl.label,
            statusText: '🔥 正在限时开放（本场剩余 ' + Math.floor(leftM / 60) + '小时' + (leftM % 60) + '分）',
            nextText: ''
          };
        }
      }
    }
    var candidates = [];
    for (var dOff = 0; dOff <= 7; dOff++) {
      var dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dOff, 0, 0, 0, 0);
      var wd = dt.getDay();
      if (wd === 0 || wd === 6) {
        for (var j = 0; j < OPEN_SLOTS.length; j++) {
          var slot = OPEN_SLOTS[j];
          var openDt = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), slot.startH, slot.startM, 0, 0);
          if (openDt.getTime() > now.getTime()) candidates.push({ dt: openDt, slot: slot, wd: wd });
        }
      }
    }
    candidates.sort(function (a, b) { return a.dt.getTime() - b.dt.getTime(); });
    var nxt = candidates[0];
    var diffMs = nxt ? Math.max(0, nxt.dt.getTime() - now.getTime()) : 0;
    var diffH = Math.floor(diffMs / 3600000);
    var diffD = Math.floor(diffH / 24);
    var remH = diffH % 24;
    var remM = Math.floor((diffMs % 3600000) / 60000);
    var wdName = nxt && nxt.wd === 6 ? '本周六' : '本周日';
    var nextLabel = nxt ? (wdName + ' ' + String(nxt.slot.startH).padStart(2, '0') + ':' + String(nxt.slot.startM).padStart(2, '0')) : '本周六 09:00';
    var cdText = diffD > 0 ? (diffD + '天 ' + remH + '小时') : (remH > 0 ? (remH + '小时 ' + remM + '分') : (remM + '分钟'));
    return {
      open: false,
      slotLabel: '每周六、日 09:00-11:30 & 14:30-17:30',
      statusText: '🕒 距离下次开黑开启还剩 ' + cdText,
      nextText: '下次开启：' + nextLabel
    };
  }

  function currentRankLevel() {
    try {
      if (window.Points && Array.isArray(Points.LEVELS) && Points.seasonPoints) {
        var sp = Number(Points.seasonPoints()) || 0;
        var lv = 1;
        for (var i = 0; i < Points.LEVELS.length; i++) {
          if (sp >= Points.LEVELS[i][0]) lv = i + 1;
        }
        return lv;
      }
    } catch (e) {}
    return 1;
  }

  // 柔和动漫风地块贴图 SVG（克制耐看不晃眼，按地块类型定制）
  function tileStickerSvg(n) {
    if (n.type === 'start') return '<svg class="mono-stk" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="#dbeafe"/><path d="M12 26V10l14 5-14 5" fill="#2563eb" stroke="#1e3a8a" stroke-width="1.6" stroke-linejoin="round"/><line x1="12" y1="9" x2="12" y2="27" stroke="#1e3a8a" stroke-width="2.2" stroke-linecap="round"/></svg>';
    if (n.type === 'finish') return '<svg class="mono-stk" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="#fef3c7"/><path d="M11 11h14v6c0 4-3 7-7 7s-7-3-7-7v-6z" fill="#f59e0b" stroke="#92400e" stroke-width="1.6"/><path d="M15 24h6v3h-6zM12 27h12v2H12z" fill="#b45309"/></svg>';
    if (n.type === 'shortcut') return '<svg class="mono-stk" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="#fef3c7"/><path d="M8 23 Q18 8 28 15" fill="none" stroke="' + n.color + '" stroke-width="3" stroke-linecap="round"/><polygon points="28,15 22,12 24,18" fill="' + n.color + '"/><circle cx="10" cy="23" r="3" fill="#f59e0b"/></svg>';
    if (n.type === 'boss') return '<svg class="mono-stk" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="#ede9fe"/><path d="M9 24V13l4 4 5-6 5 6 4-4v11z" fill="#7c3aed" stroke="#4c1d95" stroke-width="1.6" stroke-linejoin="round"/><circle cx="18" cy="19" r="2" fill="#fde047"/></svg>';
    if (n.type === 'chest') return '<svg class="mono-stk" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="#ffedd5"/><rect x="9" y="13" width="18" height="13" rx="3" fill="#d97706" stroke="#78350f" stroke-width="1.6"/><line x1="9" y1="18" x2="27" y2="18" stroke="#fef3c7" stroke-width="2"/><rect x="16" y="16" width="4" height="5" rx="1" fill="#fde047"/></svg>';
    if (n.type === 'mistake') return '<svg class="mono-stk" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="#fee2e2"/><path d="M18 8l9 4v6c0 5.5-3.8 9.5-9 11-5.2-1.5-9-5.5-9-11v-6l9-4z" fill="#ef4444" stroke="#991b1b" stroke-width="1.5"/><path d="M18 13v6M18 22v1" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>';
    if (n.type === 'oral') return '<svg class="mono-stk" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="#ffedd5"/><polygon points="20,7 11,19 17,19 15,29 25,16 19,16" fill="#ea580c" stroke="#9a3412" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    if (n.type === 'bonus') return '<svg class="mono-stk" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="#dcfce7"/><circle cx="18" cy="18" r="9" fill="#f59e0b" stroke="#92400e" stroke-width="1.6"/><text x="18" y="22" text-anchor="middle" fill="#fff" font-size="11" font-weight="900">★</text></svg>';
    if (n.subKey === 'chinese') return '<svg class="mono-stk" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="#fee2e2"/><rect x="10" y="10" width="16" height="16" rx="3" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.5"/><path d="M14 15h8M14 19h8M14 23h5" stroke="#fef2f2" stroke-width="1.8" stroke-linecap="round"/></svg>';
    if (n.subKey === 'math') return '<svg class="mono-stk" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="#dbeafe"/><rect x="10" y="10" width="16" height="16" rx="3" fill="#2563eb" stroke="#1e3a8a" stroke-width="1.5"/><path d="M13 15h4M15 13v4M19 21h4M13 21l4 3M17 21l-4 3" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>';
    if (n.subKey === 'english') return '<svg class="mono-stk" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="#d1fae5"/><rect x="10" y="10" width="16" height="16" rx="3" fill="#059669" stroke="#064e3b" stroke-width="1.5"/><text x="18" y="22" text-anchor="middle" fill="#fff" font-size="11" font-weight="900">EN</text></svg>';
    return '<svg class="mono-stk" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="#fef3c7"/><path d="M15 10h6v5l4 8a2 2 0 0 1-1.8 3H12.8A2 2 0 0 1 11 23l4-8v-5z" fill="#d97706" stroke="#78350f" stroke-width="1.5"/><line x1="13" y1="10" x2="23" y2="10" stroke="#78350f" stroke-width="1.8" stroke-linecap="round"/></svg>';
  }

  function getOwnedPieces() {
    var lvNow = currentRankLevel();
    var list = [{ id: 'shiba', name: '小柴伙伴', img: shibaImgForLevel(lvNow), atk: 65 + lvNow * 2, rarity: '伙伴' }];
    if (window.Store && Store.state && Store.state.pet && window.PET_CARDS) {
      var p = Store.state.pet;
      var owned = Array.isArray(p.cards) ? p.cards : [];
      for (var i = 0; i < owned.length; i++) {
        var cid = owned[i];
        for (var j = 0; j < PET_CARDS.length; j++) {
          if (PET_CARDS[j].id === cid) {
            var c = PET_CARDS[j];
            var lv = (p.cardLevels && p.cardLevels[cid]) || 1;
            var baseAtk = (c.stats && c.stats.atk) ? c.stats.atk : (c.rarity === 'SSR' ? 88 : (c.rarity === 'SR' ? 72 : 55));
            list.push({ id: c.id, name: c.name + '·Lv.' + lv, img: c.img, atk: baseAtk + (lv - 1) * 6, rarity: c.rarity });
            break;
          }
        }
      }
    }
    return list;
  }

  function pickQuestion(tile) {
    if (tile.type === 'mistake' && window.Store && Store.state && Array.isArray(Store.state.mistakes) && Store.state.mistakes.length) {
      var m = Store.state.mistakes[Math.floor(Math.random() * Store.state.mistakes.length)];
      if (m && m.q && m.o && m.o.length) {
        return { tag: '💣 错题排雷（双倍赏金）', q: m.q, o: m.o.slice(), a: m.a, exp: m.exp || '答对即可清雷！', reward: 360, isMistake: true, mId: m.id };
      }
    }
    if (tile.type === 'oral') {
      var g = window.Course ? Course.grade() : 3;
      var a = 0, b = 0, ans = 0, op = '+';
      if (g <= 2) {
        a = 12 + Math.floor(Math.random() * 40);
        b = 8 + Math.floor(Math.random() * 35);
        ans = a + b; op = '+';
      } else {
        var r = Math.random();
        if (r < 0.45) { a = 3 + Math.floor(Math.random() * 7); b = 12 + Math.floor(Math.random() * 28); ans = a * b; op = '×'; }
        else if (r < 0.75) { a = 120 + Math.floor(Math.random() * 280); b = 45 + Math.floor(Math.random() * 140); ans = a + b; op = '+'; }
        else { a = 200 + Math.floor(Math.random() * 300); b = 65 + Math.floor(Math.random() * 130); ans = a - b; op = '-'; }
      }
      var opts = [String(ans)];
      var deltas = [10, -10, 2, -2, 1, -1, 5, -5];
      for (var d = 0; d < deltas.length && opts.length < 4; d++) {
        var cand = String(Math.max(1, ans + deltas[d]));
        if (opts.indexOf(cand) === -1) opts.push(cand);
      }
      opts.sort(function () { return Math.random() - 0.5; });
      return { tag: '⚡ 极速口算（+320 金币）', q: '算一算：' + a + ' ' + op + ' ' + b + ' = ？', o: opts, a: opts.indexOf(String(ans)), exp: a + ' ' + op + ' ' + b + ' = ' + ans, reward: 320 };
    }
    var subKey = tile.subKey || ['chinese', 'math', 'english', 'science'][Math.floor(Math.random() * 4)];
    var seen = (game && game.seenQ) ? game.seenQ : {};
    if (window.QB && QB.monopolyQuestion) {
      var mq = QB.monopolyQuestion(subKey, seen);
      if (mq) {
        var subLabel = subKey === 'chinese' ? '语文同步' : (subKey === 'math' ? '数学同步' : (subKey === 'english' ? '英语同步' : '科学同步'));
        var pubBadge = mq.pubLabel ? (' · 【' + mq.pubLabel + '】') : '';
        var tag = tile.shortcut
          ? (tile.shortcut.ico + ' 捷径守关 · ' + tile.shortcut.verb + pubBadge)
          : (tile.type === 'boss' ? ('🐉 生态 Boss 守卫战' + pubBadge) : (tile.ico + ' ' + tile.name + ' · ' + subLabel + pubBadge));
        return {
          tag: tag, q: mq.q, o: mq.o, a: mq.a, exp: mq.e,
          reward: tile.type === 'boss' ? 460 : (tile.shortcut ? 300 : 240),
          isBoss: tile.type === 'boss',
          shortcut: tile.shortcut || null
        };
      }
    }
    return pickQuestion({ type: 'oral' });
  }

  function startMatch(mode, playerCount, pieceId) {
    overviewMode = false;
    var pieces = getOwnedPieces();
    var myPiece = pieces[0];
    for (var i = 0; i < pieces.length; i++) if (pieces[i].id === pieceId) { myPiece = pieces[i]; break; }
    var childName = (window.Store && Store.state && Store.state.profile && Store.state.profile.name) || '小特种兵';
    var count = mode === 'solo' ? 1 : Math.max(2, Math.min(4, Number(playerCount) || 4));
    var allPool = (window.PET_CARDS && PET_CARDS.length) ? PET_CARDS : [];

    var myAtk = Number(myPiece.atk);
    if (!isFinite(myAtk) || myAtk <= 0) myAtk = 68;
    var players = [{
      id: 'p1', idx: 0, tag: FACTIONS[0].tag, name: childName, isHuman: true,
      img: myPiece.img, color: FACTIONS[0].color, bg: FACTIONS[0].bg, ring: FACTIONS[0].ring,
      pos: 0, coins: 800, correct: 0, total: 0, atk: myAtk, lands: 0,
      buff: '', frozen: false, items: { freeze: 1, magnet: 1 },
      hopping: false, flying: false, roundStatus: ''
    }];

    for (var k = 1; k < count; k++) {
      var botImg = (k === 1 && allPool.length) ? allPool[Math.floor(Math.random() * Math.min(20, allPool.length))].img : (k === 2 ? myPiece.img : shibaImgForLevel(5));
      players.push({
        id: 'bot' + k, idx: k, tag: FACTIONS[k].tag, name: AI_NAMES[(k - 1) % AI_NAMES.length], isHuman: false,
        img: botImg, color: FACTIONS[k].color, bg: FACTIONS[k].bg, ring: FACTIONS[k].ring,
        pos: 0, coins: 800, correct: 0, total: 0, atk: 58 + k * 4, acc: 0.72 + (k % 2) * 0.06, lands: 0,
        buff: '', frozen: false, items: { freeze: 1, magnet: 0 },
        hopping: false, flying: false, roundStatus: ''
      });
    }

    game = {
      mode: mode,
      turnNo: 1,
      phase: 'roll', // 'roll' | 'dice' | 'moving' | 'event' | 'quiz' | 'finished'
      diceVal: 1,
      dicePopup: null, // { val, rolling, rollsText }
      owners: {},
      players: players,
      banner: '🏁 环岛竞速开始！率先跑完 64 格冲过「凯旋终点」获胜！',
      floatTip: '',
      pendingEvent: null, // 福利格/宝箱格停顿确认卡
      pendingQ: null,
      seenQ: {},
      armedItem: '',
      rewardSummary: null
    };
    setFullscreen(true);
    renderArena();
    setTimeout(centerCameraOnPlayer, 80);
  }

  function centerCameraOnPlayer() {
    if (!game || overviewMode) return;
    var vp = document.getElementById('monoViewport');
    if (!vp) return;
    var p1 = game.players[0];
    var node = BOARD[p1.pos];
    if (!node) return;
    var tx = Math.max(0, node.x - vp.clientWidth / 2);
    var ty = Math.max(0, node.y - vp.clientHeight / 2);
    try {
      if (vp.scrollTo) vp.scrollTo({ left: tx, top: ty, behavior: 'smooth' });
      else { vp.scrollLeft = tx; vp.scrollTop = ty; }
    } catch (e) {
      vp.scrollLeft = tx; vp.scrollTop = ty;
    }
  }

  function triggerSimultaneousRoll() {
    if (!game || game.phase !== 'roll') return;
    MonoSFX.unlock();
    game.phase = 'dice';
    game.floatTip = '';
    var p1 = game.players[0];
    var rolls = [];
    for (var i = 0; i < game.players.length; i++) {
      var p = game.players[i];
      p.roundStatus = '';
      var d = p.frozen ? 0 : (1 + Math.floor(Math.random() * 6));
      if (p.frozen) { p.frozen = false; p.roundStatus = '❄️ 被冰冻'; }
      rolls.push(d);
    }
    if (rolls[0] === 0) rolls[0] = 1; // 玩家保底至少前进 1 步

    // 道具生效
    if (game.armedItem === 'freeze' && game.players.length > 1) {
      var leader = null;
      for (var li = 1; li < game.players.length; li++) {
        if (!leader || game.players[li].pos > leader.pos) leader = game.players[li];
      }
      if (leader) {
        rolls[leader.idx] = 0;
        leader.roundStatus = '❄️ 被你冰冻';
        game.floatTip = '❄️ 冰冻命中领先的 ' + leader.name + '！';
      }
      game.armedItem = '';
    } else if (game.armedItem === 'magnet' && game.players.length > 1) {
      var rich = null;
      for (var ri = 1; ri < game.players.length; ri++) {
        if (!rich || game.players[ri].coins > rich.coins) rich = game.players[ri];
      }
      if (rich) {
        var steal = Math.min(120, rich.coins);
        rich.coins -= steal;
        p1.coins += steal;
        game.floatTip = '🧲 吸金磁铁吸走 ' + rich.name + ' +' + steal + ' 金！';
      }
      game.armedItem = '';
    }

    var finalRoll = rolls[0];
    game.diceVal = finalRoll;
    game.dicePopup = { val: 1 + Math.floor(Math.random() * 6), rolling: true, sub: '全员正在掷出 3D 骰子…' };
    renderArena();

    // 1. 真正的 3D 屏幕中央大骰子翻滚特效（840ms，每 90ms 切换一次点数！）
    var ticks = 0;
    MonoSFX.diceTick();
    var rollAnim = setInterval(function () {
      if (!game) { clearInterval(rollAnim); return; }
      ticks++;
      if (ticks < 9) {
        MonoSFX.diceTick();
        game.dicePopup.val = 1 + Math.floor(Math.random() * 6);
        var faceBox = document.getElementById('monoBigDieFace');
        if (faceBox) faceBox.innerHTML = diceFaceHtml(game.dicePopup.val);
      } else {
        clearInterval(rollAnim);
        MonoSFX.diceLand();
        game.dicePopup.val = finalRoll;
        game.dicePopup.rolling = false;
        game.dicePopup.sub = '🎉 掷出了 ' + finalRoll + ' 点！准备起跳前进！';
        renderArena();
        // 停顿 800ms 让孩子看清点数，再开始舒缓的逐格跳跃动画
        setTimeout(function () {
          if (!game) return;
          game.dicePopup = null;
          runHoppingAnimation(rolls);
        }, 800);
      }
    }, 95);
  }

  // 2. 逐格原地 DOM 更新抛物线跳跃动画（绝不重建整页 DOM，彻底杜绝画面晃动！）
  function updatePawnsInPlace() {
    if (!game) return;
    var byPos = {};
    game.players.forEach(function (p) {
      if (!byPos[p.pos]) byPos[p.pos] = [];
      byPos[p.pos].push(p);
    });
    var offsets = [[-18, -18], [18, -18], [-18, 16], [18, 16]];
    Object.keys(byPos).forEach(function (posKey) {
      var arr = byPos[posKey];
      var node = BOARD[Number(posKey)];
      if (!node) return;
      for (var i = 0; i < arr.length; i++) {
        var p = arr[i];
        var off = arr.length === 1 ? [0, -14] : offsets[i % 4];
        var el = document.getElementById('monoPawn_' + p.id);
        if (el) {
          el.style.left = (node.x + off[0]) + 'px';
          el.style.top = (node.y + off[1]) + 'px';
          el.classList.remove('hopping');
          if (p.hopping) {
            void el.offsetWidth;
            el.classList.add('hopping');
          }
        }
        var statEl = document.getElementById('monoHudStat_' + p.id);
        if (statEl) {
          var pct = Math.round(((p.pos + 1) / 64) * 100);
          statEl.textContent = '💰 ' + p.coins + '战币 · ' + pct + '%';
        }
      }
    });
    var progEl = document.getElementById('monoDockProg');
    if (progEl) progEl.textContent = '环岛进度 ' + Math.round(((game.players[0].pos + 1) / 64) * 100) + '%';
  }

  function runHoppingAnimation(rolls) {
    if (!game) return;
    game.phase = 'moving';
    // 先关闭骰子弹窗，保留视口滚动位置不动
    var diceOv = document.getElementById('monoDiceOverlay');
    if (diceOv) diceOv.style.display = 'none';
    var rollBtn = document.getElementById('monoRollBtn');
    if (rollBtn) rollBtn.disabled = true;

    var maxSteps = 0;
    for (var s = 0; s < rolls.length; s++) if (rolls[s] > maxSteps) maxSteps = rolls[s];
    var stepDone = 0;

    var doOneHop = function () {
      if (!game) return;
      stepDone++;
      MonoSFX.hop(stepDone);
      var someoneFinished = false;
      for (var j = 0; j < game.players.length; j++) {
        var p = game.players[j];
        if (stepDone <= rolls[j] && p.pos < 63) {
          p.pos = Math.min(63, p.pos + 1);
          p.hopping = true;
          if (p.pos >= 63) someoneFinished = true;
        } else {
          p.hopping = false;
        }
      }
      updatePawnsInPlace();
      centerCameraOnPlayer();

      setTimeout(function () {
        if (!game) return;
        for (var j2 = 0; j2 < game.players.length; j2++) game.players[j2].hopping = false;
        if (stepDone >= maxSteps || someoneFinished) {
          setTimeout(resolveLanding, 520);
        } else {
          doOneHop();
        }
      }, 580);
    };
    doOneHop();
  }

  function resolveBotsForTurn() {
    var lines = [];
    for (var i = 1; i < game.players.length; i++) {
      var b = game.players[i];
      if (b.roundStatus === '❄️ 被你冰冻' || b.roundStatus === '❄️ 被冰冻') {
        lines.push(b.tag + ' ' + b.name + '：❄️ 本回合被冰冻');
        continue;
      }
      var t = BOARD[b.pos];
      if (b.pos >= 63) {
        b.coins += 500;
        b.roundStatus = '🏆 冲线+500金';
        lines.push(b.tag + ' ' + b.name + '：🏆 率先冲过终点线 +500 金！');
        continue;
      }
      b.total++;
      var ok = Math.random() < (b.acc || 0.72);
      if (ok) {
        b.correct++;
        var g = t.type === 'boss' ? 400 : 220;
        b.coins += g;
        if (!game.owners[t.idx]) { game.owners[t.idx] = b.id; b.lands++; }
        if (t.shortcut) {
          b.pos = t.shortcut.to;
          b.roundStatus = t.shortcut.ico + ' 捷径飞跃至#' + (t.shortcut.to + 1);
          lines.push(b.tag + ' ' + b.name + '：✅ 答对并触发【' + t.shortcut.verb + '】飞至 #' + (t.shortcut.to + 1));
        } else {
          b.roundStatus = '✅ +' + g + '金';
          lines.push(b.tag + ' ' + b.name + '：✅ 答对【' + t.name + '】+' + g + ' 金');
        }
      } else {
        b.coins = Math.max(0, b.coins - 60);
        b.roundStatus = '😅 -60金';
        lines.push(b.tag + ' ' + b.name + '：😅 在【' + t.name + '】答错 -60 金');
      }
    }
    return lines;
  }

  function resolveLanding() {
    if (!game) return;
    var p1 = game.players[0];
    var tile = BOARD[p1.pos];

    // 检查是否有人已经冲过终点 #64（idx === 63）！
    if (p1.pos >= 63) {
      p1.coins += 500;
      finishMatch(p1.name + ' 率先冲过第 64 格「🏆 凯旋终点」，获得冲线大奖 +500 金币！');
      return;
    }
    for (var fi = 1; fi < game.players.length; fi++) {
      if (game.players[fi].pos >= 63) {
        game.players[fi].coins += 500;
        finishMatch(game.players[fi].name + ' 率先冲过第 64 格「🏆 凯旋终点」，比赛结束！');
        return;
      }
    }

    // 福利格/宝箱格：弹出清晰事件卡，手动点「继续」才关闭
    if (tile.type === 'start' || tile.type === 'bonus' || tile.type === 'chest') {
      var title = tile.ico + ' ' + tile.name;
      var detail = '';
      if (tile.type === 'chest') {
        var r = Math.random();
        if (r < 0.35) { p1.buff = 'x2'; detail = '开出【×2 双倍金币卡】！下回合答对金币直接翻倍！'; }
        else if (r < 0.7) { p1.items.freeze++; detail = '开出【❄️ 冰冻道具 +1】！可在下回合冻住领先对手！'; }
        else { p1.coins += 280; detail = '宝箱金光闪闪，直接获得 +280 金币！'; }
      } else {
        var add = tile.type === 'bonus' ? 320 : 200;
        p1.coins += add;
        detail = '触发海岛福运，直接获得 +' + add + ' 金币！';
      }
      var botLines = resolveBotsForTurn();
      game.phase = 'event';
      game.pendingEvent = { title: title, detail: detail, botLines: botLines };
      MonoSFX.chest();
      renderArena();
      return;
    }

    // 检查是否踩中其他玩家已占领的地块（过路费对决规则！）
    var tollOwner = null;
    if (game.owners[tile.idx] && game.owners[tile.idx] !== p1.id) {
      tollOwner = game.players.find(function (x) { return x.id === game.owners[tile.idx]; }) || null;
    }

    // 进入同步答题弹窗（无倒计时、无进度条，答完后停留等孩子点确认！）
    game.phase = 'quiz';
    game.pendingQ = { tile: tile, qObj: pickQuestion(tile), tollOwner: tollOwner, answered: false, picked: -1, resultText: '', shortcutMsg: '', botLines: [] };
    game.banner = tollOwner
      ? ('🚧 闯入 ' + tollOwner.tag + ' ' + tollOwner.name + ' 的领地！答对免过路费，答错支付 150 战币')
      : ('📝 来到【' + tile.name + '】，请认真作答（不限时）');
    renderArena();
  }

  function answerQuestion(optIdx) {
    if (!game || !game.pendingQ || game.pendingQ.answered) return;
    var pq = game.pendingQ;
    var p1 = game.players[0];
    var q = pq.qObj;
    pq.answered = true;
    pq.picked = optIdx;
    p1.total++;

    if (optIdx === q.a) {
      p1.correct++;
      var bossBonus = q.isBoss ? Math.round((p1.atk || 68) * 1.5) : 0;
      var gain = (pq.tollOwner ? 140 : (q.reward || 240)) + bossBonus;
      if (p1.buff === 'x2') { gain *= 2; p1.buff = ''; }
      p1.coins += gain;
      if (pq.tollOwner) {
        pq.resultText = '🎉 回答正确！成功免交 ' + pq.tollOwner.tag + ' ' + pq.tollOwner.name + ' 的过路费，并赢得 +' + gain + ' 局内战币！';
      } else {
        if (!game.owners[pq.tile.idx]) { game.owners[pq.tile.idx] = p1.id; p1.lands++; }
        pq.resultText = '🎉 回答正确！赢得 +' + gain + ' 局内战币' + (bossBonus ? '（🐾动物卡战力加成 +' + bossBonus + '）' : '') + '，成功占领【' + pq.tile.name + '】！';
      }

      if (q.shortcut) {
        p1.pos = q.shortcut.to;
        p1.flying = true;
        pq.shortcutMsg = q.shortcut.ico + ' 成功触发捷径【' + q.shortcut.verb + '】！你的棋子直接飞跃至【' + BOARD[q.shortcut.to].name + '】！';
        MonoSFX.chest();
      } else {
        MonoSFX.correct();
      }
      if (window.Store && Store.state && Store.state.stats) {
        Store.state.stats.correct = (Store.state.stats.correct || 0) + 1;
        if (q.isMistake && q.mId && Array.isArray(Store.state.mistakes)) {
          Store.state.mistakes = Store.state.mistakes.filter(function (m) { return m.id !== q.mId; });
          Store.state.stats.fixed = (Store.state.stats.fixed || 0) + 1;
        }
        Store.save();
      }
    } else {
      MonoSFX.wrong();
      if (pq.tollOwner) {
        var toll = Math.min(150, p1.coins);
        p1.coins -= toll;
        pq.tollOwner.coins += toll;
        pq.resultText = '🚧 答错了！需向领主 ' + pq.tollOwner.tag + ' ' + pq.tollOwner.name + ' 支付过路费 ' + toll + ' 局内战币！\n正确答案：' + ['A', 'B', 'C', 'D'][q.a] + '. ' + q.o[q.a] + '\n解析：' + q.exp;
      } else {
        p1.coins = Math.max(0, p1.coins - 60);
        pq.resultText = '💡 差一点点！扣除 60 局内战币\n正确答案：' + ['A', 'B', 'C', 'D'][q.a] + '. ' + q.o[q.a] + '\n解析：' + q.exp;
      }
    }

    // 同步结算其他玩家的本回合结果，展示在结果卡片里，绝不自动关闭！
    pq.botLines = resolveBotsForTurn();
    renderArena();
    centerCameraOnPlayer();
  }

  function continueAfterModal() {
    if (!game) return;
    game.pendingQ = null;
    game.pendingEvent = null;
    for (var i = 0; i < game.players.length; i++) game.players[i].flying = false;

    // 检查捷径或 AI 是否已经冲线到 #64
    for (var k = 0; k < game.players.length; k++) {
      if (game.players[k].pos >= 63) {
        finishMatch(game.players[k].name + ' 已抵达第 64 格「🏆 凯旋终点」，本局比赛结束！');
        return;
      }
    }
    game.turnNo++;
    game.phase = 'roll';
    var p1 = game.players[0];
    game.banner = '🎲 第 ' + game.turnNo + ' 回合 · 当前进度 #' + (p1.pos + 1) + '/64 格，点击下方骰子继续前进！';
    renderArena();
    centerCameraOnPlayer();
  }

  function finishMatch(finishReason) {
    if (!game || game.phase === 'finished') return;
    game.phase = 'finished';
    game.pendingQ = null;
    game.pendingEvent = null;
    // 按进度优先 + 金币综合排名（冲线者优先）
    var sorted = game.players.slice().sort(function (a, b) {
      if ((b.pos >= 63) !== (a.pos >= 63)) return b.pos - a.pos;
      return b.coins - a.coins;
    });
    var myRank = 1;
    for (var i = 0; i < sorted.length; i++) if (sorted[i].id === 'p1') { myRank = i + 1; break; }
    var p1 = game.players[0];
    var day = window.Store ? Store.day() : null;
    var isMulti = game.players.length > 1;
    var rankTable = [0.40, 0.30, 0.20, 0.10];
    var rankPts = isMulti ? (rankTable[myRank - 1] !== undefined ? rankTable[myRank - 1] : 0.10) : 0.40;
    var coinPts = Math.round(((p1.coins || 0) / 2000) * 100) / 100;
    var totalPts = Math.round((rankPts + coinPts) * 100) / 100;
    var gotPts = 0, gotBalls = 0, capMsg = '';
    if (day) {
      day.flags = day.flags || {};
      var played = Number(day.flags.weekendMonoCount || 0);
      if (played < 2) {
        day.flags.weekendMonoCount = played + 1;
        gotPts = totalPts;
        gotBalls = myRank === 1 ? 10 : (myRank === 2 ? 7 : 5);
        if (window.Points && Points.award) {
          Points.award('mapOp', gotPts, '🎲 动物王国大富翁（名次+' + rankPts.toFixed(2) + ' + 战币' + p1.coins + '÷2000=+' + coinPts.toFixed(2) + '）');
        }
        if (Store.state && Store.state.pet) Store.state.pet.snacks = (Number(Store.state.pet.snacks) || 0) + gotBalls;
        Store.save();
      } else {
        capMsg = '今日前 2 局周末奖励已全部领满（本局为自由畅玩）';
      }
    }
    game.rewardSummary = {
      rank: myRank, isMulti: isMulti, sorted: sorted,
      rankPts: rankPts, coinPts: coinPts, coins: p1.coins || 0,
      pts: gotPts, balls: gotBalls, capMsg: capMsg,
      reason: finishReason || '跑完一圈抵达终点！',
      acc: p1.total ? Math.round((p1.correct / p1.total) * 100) : 100
    };
    MonoSFX.victory();
    renderArena();
  }

  function buildMapSvg() {
    var pathD = BOARD.map(function (n, idx) { return (idx === 0 ? 'M ' : 'L ') + n.x + ' ' + n.y; }).join(' ');
    var scPaths = '';
    Object.keys(SHORTCUTS).forEach(function (k) {
      var from = BOARD[Number(k)];
      var sc = SHORTCUTS[k];
      var to = BOARD[sc.to];
      var mx = Math.round((from.x + to.x) / 2);
      var my = Math.round((from.y + to.y) / 2 - 42);
      scPaths += '<path d="M ' + from.x + ' ' + from.y + ' Q ' + mx + ' ' + my + ' ' + to.x + ' ' + to.y + '" fill="none" stroke="' + sc.color + '" stroke-width="5" stroke-dasharray="10,7" stroke-linecap="round" opacity="0.95"/>' +
        '<rect x="' + (mx - 52) + '" y="' + (my - 14) + '" width="104" height="24" rx="12" fill="#0f172a" fill-opacity="0.88" stroke="' + sc.color + '" stroke-width="2"/>' +
        '<text x="' + mx + '" y="' + (my + 3) + '" text-anchor="middle" fill="#ffffff" font-size="11.5" font-weight="800">' + sc.ico + ' ' + sc.verb + '→' + (sc.to + 1) + '</text>';
    });
    return '<svg class="mono-svg" viewBox="0 0 ' + WORLD_W + ' ' + WORLD_H + '" width="' + WORLD_W + '" height="' + WORLD_H + '">' +
      '<path d="' + pathD + '" fill="none" stroke="#0f172a" stroke-width="18" stroke-linejoin="round" stroke-linecap="round" opacity="0.45"/>' +
      '<path d="' + pathD + '" fill="none" stroke="#fef3c7" stroke-width="10" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="12,8" opacity="0.95"/>' +
      scPaths +
    '</svg>';
  }

  function renderArena() {
    var container = document.getElementById('view');
    if (!container || !game) return;
    var p1 = game.players[0];

    var hudHtml = game.players.map(function (p) {
      var pct = Math.round(((p.pos + 1) / 64) * 100);
      return '<div class="mono-hud-card" style="border-color:' + p.color + '">' +
        '<div class="mono-hud-ava" style="border-color:' + p.color + ';background:' + p.bg + '"><img src="' + esc(p.img) + '" alt="' + esc(p.name) + '"><span class="mono-hud-tag" style="background:' + p.color + '">' + p.tag + '</span></div>' +
        '<div class="mono-hud-info">' +
          '<div class="mono-hud-name">' + esc(p.name) + (p.id === 'p1' ? ' ⭐' : '') + '</div>' +
          '<div class="mono-hud-stat" id="monoHudStat_' + p.id + '">💰 ' + p.coins + '战币 · ' + pct + '%</div>' +
        '</div>' +
      '</div>';
    }).join('');

    // 64 个去数字编号、带柔和动漫贴图与领地旗帜的路点卡片
    var nodesHtml = BOARD.map(function (n) {
      var ownerId = game.owners[n.idx];
      var owner = ownerId ? game.players.find(function (x) { return x.id === ownerId; }) : null;
      var cls = 'mono-node t-' + n.type + (owner ? ' is-owned' : '');
      var subText = owner ? ('🚩' + owner.tag + ' ' + owner.name) : n.badgeTxt;
      var subStyle = owner ? ('background:' + owner.color + ';color:#fff') : ('background:' + n.color + '1c;color:' + n.color);
      return '<div class="' + cls + '" style="left:' + n.x + 'px;top:' + n.y + 'px;border-color:' + (owner ? owner.color : n.color) + '">' +
        (owner ? '<span class="mono-n-flag" style="background:' + owner.color + '">🚩' + owner.tag + '</span>' : '') +
        '<div class="mono-n-top">' + tileStickerSvg(n) + '<span class="mono-n-lbl">' + n.name + '</span></div>' +
        '<div class="mono-n-sub" style="' + subStyle + '">' + esc(subText) + '</div>' +
      '</div>';
    }).join('');

    // 棋子层（带固定 ID 支持原地丝滑跳跃，绝不晃屏）
    var byPos = {};
    game.players.forEach(function (p) {
      if (!byPos[p.pos]) byPos[p.pos] = [];
      byPos[p.pos].push(p);
    });
    var offsets = [[-18, -18], [18, -18], [-18, 16], [18, 16]];
    var pawnsHtml = '';
    Object.keys(byPos).forEach(function (posKey) {
      var arr = byPos[posKey];
      var node = BOARD[Number(posKey)];
      for (var i = 0; i < arr.length; i++) {
        var p = arr[i];
        var off = arr.length === 1 ? [0, -14] : offsets[i % 4];
        pawnsHtml += '<div id="monoPawn_' + p.id + '" class="mono-pawn ' + (p.id === 'p1' ? 'is-me' : '') + (p.hopping ? ' hopping' : '') + (p.flying ? ' flying' : '') + '" style="left:' + (node.x + off[0]) + 'px;top:' + (node.y + off[1]) + 'px;z-index:' + (p.id === 'p1' ? 35 : 22 + i) + '">' +
          (p.id === 'p1' ? '<div class="mono-me-arrow">▼ 你</div>' : '') +
          '<div class="mono-pawn-name" style="background:' + p.color + '">' + p.tag + ' ' + esc(p.name) + '</div>' +
          '<div class="mono-pawn-ring" style="border-color:' + p.color + ';box-shadow:0 0 12px ' + p.ring + '"><img src="' + esc(p.img) + '" alt="' + esc(p.name) + '"></div>' +
          '<div class="mono-pawn-shadow"></div>' +
        '</div>';
      }
    });

    // 弹窗层
    var modalHtml = '';
    if (game.dicePopup) {
      modalHtml = '<div class="mono-overlay" id="monoDiceOverlay" style="background:rgba(15,23,42,.55)">' +
        '<div class="mono-dice-stage">' +
          '<div class="mono-big-die ' + (game.dicePopup.rolling ? 'rolling' : 'landed') + '" id="monoBigDieFace">' + diceFaceHtml(game.dicePopup.val) + '</div>' +
          '<div class="mono-dice-sub">' + esc(game.dicePopup.sub) + '</div>' +
        '</div>' +
      '</div>';
    } else if (game.phase === 'event' && game.pendingEvent) {
      var ev = game.pendingEvent;
      modalHtml = '<div class="mono-overlay"><div class="mono-qbox">' +
        '<h3 style="margin:0 0 8px">' + esc(ev.title) + '</h3>' +
        '<div style="font-size:15px;font-weight:700;color:#1e293b;margin-bottom:12px;line-height:1.6">' + esc(ev.detail) + '</div>' +
        (ev.botLines && ev.botLines.length
          ? '<div class="mono-bot-log"><div style="font-size:12px;color:#64748b;margin-bottom:4px">📢 本回合其他玩家动态：</div>' + ev.botLines.map(function (l) { return '<div>' + esc(l) + '</div>'; }).join('') + '</div>'
          : '') +
        '<div style="text-align:right;margin-top:14px"><button type="button" class="btn" id="monoContinueBtn">✅ 知道了，继续前进</button></div>' +
      '</div></div>';
    } else if (game.phase === 'quiz' && game.pendingQ) {
      var pq = game.pendingQ;
      var q = pq.qObj;
      modalHtml = '<div class="mono-overlay"><div class="mono-qbox">' +
        '<div class="row space" style="margin-bottom:10px">' +
          '<span class="mono-qtag">' + esc(q.tag) + '</span>' +
          '<span class="pill" style="background:#eff6ff;color:#2563eb">不限时 · 认真作答</span>' +
        '</div>' +
        (pq.tollOwner ? '<div style="margin-bottom:10px;padding:8px 10px;border-radius:10px;background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;font-size:13px;font-weight:700">🚧 闯入 ' + pq.tollOwner.tag + ' ' + esc(pq.tollOwner.name) + ' 的领地！答对免过路费，答错需支付 150 局内战币！</div>' : '') +
        '<div class="mono-qtext">' + esc(q.q) + '</div>' +
        '<div class="mono-opts">' + q.o.map(function (opt, oi) {
          var cls = 'btn ghost';
          if (pq.answered) {
            if (oi === q.a) cls = 'btn';
            else if (oi === pq.picked) cls = 'btn red';
          }
          return '<button type="button" class="' + cls + ' mono-opt-btn" data-mopt="' + oi + '" ' + (pq.answered ? 'disabled' : '') + '>' + ['A', 'B', 'C', 'D'][oi] + '. ' + esc(opt) + '</button>';
        }).join('') + '</div>' +
        (pq.answered
          ? '<div class="mono-qres" style="white-space:pre-line">' + esc(pq.resultText) +
              (pq.shortcutMsg ? '<div style="color:#d97706;margin-top:6px;font-weight:800">' + esc(pq.shortcutMsg) + '</div>' : '') +
            '</div>' +
            (pq.botLines && pq.botLines.length
              ? '<div class="mono-bot-log"><div style="font-size:12px;color:#64748b;margin-bottom:4px">📢 本回合其他玩家同步结算：</div>' + pq.botLines.map(function (l) { return '<div>' + esc(l) + '</div>'; }).join('') + '</div>'
              : '') +
            '<div style="text-align:right;margin-top:14px"><button type="button" class="btn" id="monoContinueBtn">✅ 看懂了，继续下一回合 ➡</button></div>'
          : '') +
      '</div></div>';
    } else if (game.phase === 'finished' && game.rewardSummary) {
      var rs = game.rewardSummary;
      modalHtml = '<div class="mono-overlay"><div class="mono-qbox" style="text-align:center">' +
        '<div style="font-size:44px">🏆</div>' +
        '<h2 style="margin:6px 0 4px">环岛冲线！第 ' + rs.rank + ' 名！</h2>' +
        '<div style="font-size:13px;color:#64748b;margin-bottom:12px">' + esc(rs.reason) + '</div>' +
        '<div class="mono-reward-box">' +
          (rs.pts > 0
            ? '<div class="mono-rw-big">⭐ 本局实发特战积分：<b>+' + rs.pts.toFixed(2) + ' 分</b></div>' +
              '<div style="font-size:13px;color:#78350f;margin-top:6px;line-height:1.6">' +
                '🏅 固定名次奖励：<b>+' + rs.rankPts.toFixed(2) + ' 分</b><br>' +
                '💰 局内战币折算（' + rs.coins + ' ÷ 2000）：<b>+' + rs.coinPts.toFixed(2) + ' 分</b>' +
              '</div>' +
              '<div class="mono-rw-big" style="color:#7c3aed;margin-top:6px">🔮 实发能量球：<b>+' + rs.balls + ' 颗</b></div>' +
              '<div style="font-size:12px;color:#92400e;margin-top:6px">已自动存入你的特战积分与卡库（本局答题正确率 ' + rs.acc + '%）</div>'
            : '<div style="font-size:14px;font-weight:700;color:#475569">' + esc(rs.capMsg) + '（本局战币 ' + rs.coins + ' · 正确率 ' + rs.acc + '%）</div>') +
        '</div>' +
        '<div style="text-align:left;background:#f8fafc;border-radius:12px;padding:10px 12px;margin-bottom:14px">' +
          rs.sorted.map(function (p, idx) {
            return '<div style="padding:4px 0;font-size:13.5px;display:flex;justify-content:space-between"><span>第 ' + (idx + 1) + ' 名 · <b style="color:' + p.color + '">' + p.tag + ' ' + esc(p.name) + '</b></span><span>进度 ' + Math.round(((p.pos + 1) / 64) * 100) + '% · 💰 ' + p.coins + '战币</span></div>';
          }).join('') +
        '</div>' +
        '<div class="row" style="justify-content:center">' +
          '<button type="button" class="btn" id="monoReplayBtn" style="margin-right:8px">🎲 再跑一圈</button>' +
          '<button type="button" class="btn ghost" id="monoExitArenaBtn">返回大厅</button>' +
        '</div>' +
      '</div></div>';
    }

    var dockHtml = '<div class="mono-dock">' +
      '<div class="mono-dock-msg">' +
        '<span class="mono-rd-pill" id="monoDockProg">环岛进度 ' + Math.round(((p1.pos + 1) / 64) * 100) + '%</span> ' +
        '<span>' + esc(game.floatTip || game.banner) + '</span>' +
      '</div>' +
      '<div class="mono-dock-ctrl">' +
        (game.players.length > 1
          ? '<button type="button" class="mono-item-btn ' + (game.armedItem === 'freeze' ? 'on' : '') + '" id="monoUseFreeze" ' + (p1.items.freeze <= 0 || game.phase !== 'roll' ? 'disabled' : '') + '>❄️ 冰冻(' + p1.items.freeze + ')</button>' +
            '<button type="button" class="mono-item-btn ' + (game.armedItem === 'magnet' ? 'on' : '') + '" id="monoUseMagnet" ' + (p1.items.magnet <= 0 || game.phase !== 'roll' ? 'disabled' : '') + '>🧲 吸金(' + p1.items.magnet + ')</button>'
          : '<span class="mono-item-btn">🐾 战力 ' + p1.atk + '</span>') +
        '<button type="button" class="mono-dice-btn" id="monoRollBtn" ' + (game.phase !== 'roll' ? 'disabled' : '') + '>' +
          '<span class="mono-dice-cube">' + diceFaceHtml(game.diceVal) + '</span>' +
          '<span>' + (game.phase === 'roll' ? '掷骰子' : (game.phase === 'moving' ? '跳跃前进…' : '本回合中')) + '</span>' +
        '</button>' +
        '<button type="button" class="mono-item-btn" id="monoToggleView">' + (overviewMode ? '🎯 跟随' : '🗺️ 全景') + '</button>' +
      '</div>' +
    '</div>';

    // 记录重绘前的地图视口滚动位置，重绘后立刻原地恢复，彻底杜绝闪回左上角找原点！
    var oldVp = document.getElementById('monoViewport');
    var savedL = oldVp ? oldVp.scrollLeft : -1;
    var savedT = oldVp ? oldVp.scrollTop : -1;

    container.innerHTML =
      '<div class="mono-arena">' +
        '<div class="mono-topbar">' +
          '<div class="mono-hud-wrap">' + hudHtml + '</div>' +
          '<div style="display:flex;align-items:center;gap:6px;flex-shrink:0">' +
            '<button type="button" class="mono-exit-btn" id="monoSfxBtn" style="background:' + (MonoSFX.isOn() ? '#1d4ed8' : '#475569') + '">' + (MonoSFX.isOn() ? '🔊 音效开' : '🔇 静音') + '</button>' +
            '<button type="button" class="mono-exit-btn" id="monoQuitTopBtn">退出</button>' +
          '</div>' +
        '</div>' +
        '<div class="mono-viewport ' + (overviewMode ? 'overview' : '') + '" id="monoViewport">' +
          '<div class="mono-world" id="monoWorld" style="width:' + WORLD_W + 'px;height:' + WORLD_H + 'px">' +
            '<img class="mono-bg-img" src="assets/monopoly/island_map.jpg" alt="动物王国海岛">' +
            buildMapSvg() +
            nodesHtml +
            pawnsHtml +
          '</div>' +
        '</div>' +
        dockHtml +
        modalHtml +
      '</div>';

    if (!overviewMode && savedL >= 0 && savedT >= 0) {
      var newVp = document.getElementById('monoViewport');
      if (newVp) { newVp.scrollLeft = savedL; newVp.scrollTop = savedT; }
    }

    if (overviewMode) {
      var vp = document.getElementById('monoViewport');
      var wd = document.getElementById('monoWorld');
      if (vp && wd) {
        var scale = Math.min((vp.clientWidth - 10) / WORLD_W, (vp.clientHeight - 10) / WORLD_H);
        wd.style.transform = 'scale(' + Math.max(0.24, scale).toFixed(3) + ')';
        wd.style.transformOrigin = 'top left';
      }
    }

    var rollBtn = document.getElementById('monoRollBtn');
    if (rollBtn) rollBtn.onclick = triggerSimultaneousRoll;
    var sfxBtn = document.getElementById('monoSfxBtn');
    if (sfxBtn) sfxBtn.onclick = function () { MonoSFX.toggle(); renderArena(); };
    var quitTop = document.getElementById('monoQuitTopBtn');
    if (quitTop) quitTop.onclick = exitArena;
    var exitBtn = document.getElementById('monoExitArenaBtn');
    if (exitBtn) exitBtn.onclick = exitArena;
    var repBtn = document.getElementById('monoReplayBtn');
    if (repBtn) repBtn.onclick = function () { startMatch(game.mode, game.players.length, localStorage.getItem('cf_mono_piece') || 'shiba'); };
    var tvBtn = document.getElementById('monoToggleView');
    if (tvBtn) tvBtn.onclick = function () { overviewMode = !overviewMode; renderArena(); if (!overviewMode) setTimeout(centerCameraOnPlayer, 60); };
    var frzBtn = document.getElementById('monoUseFreeze');
    if (frzBtn) frzBtn.onclick = function () {
      if (p1.items.freeze <= 0 || game.phase !== 'roll') return;
      p1.items.freeze--;
      game.armedItem = 'freeze';
      game.floatTip = '❄️ 已装填冰冻道具，掷骰即冻住最领先的对手！';
      renderArena();
    };
    var magBtn = document.getElementById('monoUseMagnet');
    if (magBtn) magBtn.onclick = function () {
      if (p1.items.magnet <= 0 || game.phase !== 'roll') return;
      p1.items.magnet--;
      game.armedItem = 'magnet';
      game.floatTip = '🧲 已装填吸金磁铁，掷骰吸走首富 +120 金！';
      renderArena();
    };
    container.querySelectorAll('[data-mopt]').forEach(function (b) {
      b.onclick = function () { answerQuestion(Number(b.dataset.mopt)); };
    });
    var contBtn = document.getElementById('monoContinueBtn');
    if (contBtn) contBtn.onclick = continueAfterModal;
  }

  function exitArena() {
    game = null;
    setFullscreen(false);
    var v = document.getElementById('view');
    if (v) renderLobby(v);
  }

  function renderLobby(container) {
    setFullscreen(false);
    var sched = getScheduleStatus();
    var canEnter = sched.open || parentPreviewUnlocked;
    var pieces = getOwnedPieces();
    var selectedPiece = localStorage.getItem('cf_mono_piece') || pieces[0].id;
    var hasSel = false;
    for (var i = 0; i < pieces.length; i++) if (pieces[i].id === selectedPiece) hasSel = true;
    if (!hasSel) selectedPiece = pieces[0].id;
    var multiCount = Number(localStorage.getItem('cf_mono_cnt') || 4);

    container.innerHTML =
      '<div class="mono-hero" style="background:linear-gradient(135deg,rgba(15,23,42,.82),rgba(29,78,216,.76)),url(assets/monopoly/island_map.jpg) center/cover">' +
        '<div class="mono-hero-badge">' + (sched.open ? '🔥 周末限时副本 · 正在开放' : '🕒 周末专属副本 · 固定时间开启') + '</div>' +
        '<h1>🏝️ 动物王国大富翁 · 64 格环岛竞速</h1>' +
        '<div class="mono-hero-sub">每周六、周日固定时段开启（' + sched.slotLabel + '）· 跑完 1 圈 64 格冲过「凯旋终点」获胜 · 含 6 条捷径飞跃、不限时静心答题！</div>' +
        '<div class="mono-hero-timer">' + esc(sched.statusText) + (sched.nextText ? ' · ' + esc(sched.nextText) : '') + '</div>' +
      '</div>' +
      '<div class="card" style="margin-top:14px;background:linear-gradient(180deg,#fffdf5,#fef3c7);border:1px solid #f59e0b66">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">' +
          '<div style="font-size:14.5px;font-weight:800;color:#92400e">🏆 环岛带出积分规则（每周末每天前 2 局发奖）</div>' +
          '<button type="button" class="btn small ' + (MonoSFX.isOn() ? '' : 'ghost') + '" id="monoLobbySfxBtn">' + (MonoSFX.isOn() ? '🔊 音效已开' : '🔇 音效已关') + '</button>' +
        '</div>' +
        '<div style="font-size:13px;color:#78350f;line-height:1.75">' +
          '🏅 <b>固定名次奖</b>：多人模式 第 1~4 名分别为 <b>+0.40 / +0.30 / +0.20 / +0.10 分</b>（单人完赛 +0.40 分）<br>' +
          '💰 <b>局内战币折算</b>：本局最终 <b>总局内战币 ÷ 2000</b> 折算成特战积分，两项相加即为本局总积分收入！<br>' +
          '🔮 <b>能量球奖励</b>：第 1 名 +10 颗、第 2 名 +7 颗、第 3~4 名 +5 颗' +
        '</div>' +
      '</div>' +
      '<div class="card" style="margin-top:14px">' +
        '<h3 style="margin-top:0">🐾 选择出战动物卡 <span class="muted" style="font-size:12px;font-weight:400">（战力越高，答对 Boss 格额外多拿 战力×1.5 局内战币）</span></h3>' +
        '<div class="mono-pieces">' +
          pieces.slice(0, 16).map(function (p) {
            var on = p.id === selectedPiece;
            return '<button type="button" class="mono-piece ' + (on ? 'on' : '') + '" data-mpiece="' + esc(p.id) + '">' +
              '<img src="' + esc(p.img) + '" alt="' + esc(p.name) + '">' +
              '<div class="mp-name">' + esc(p.name) + '</div>' +
              '<div class="mp-atk">⚔️ 攻 ' + p.atk + '</div>' +
            '</button>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div class="card" style="margin-top:14px">' +
        '<h3 style="margin-top:0">🎮 选择游戏模式（跑完 1 圈 64 格决胜）</h3>' +
        (canEnter
          ? '<div style="margin-bottom:10px">' +
              '<span class="muted" style="font-size:13px;margin-right:8px">多人开黑人数：</span>' +
              [2, 3, 4].map(function (n) {
                return '<button type="button" class="btn small ' + (multiCount === n ? '' : 'ghost') + '" data-mcnt="' + n + '" style="margin-right:6px">' + n + ' 人开黑</button>';
              }).join('') +
            '</div>' +
            '<div class="mono-mode-row">' +
              '<button type="button" class="btn" id="monoStartMulti" style="margin:0 10px 8px 0">⚔️ 多人同步开黑（' + multiCount + '人）</button>' +
              '<button type="button" class="btn ghost" id="monoStartSolo" style="margin:0 10px 8px 0">🧍 单人环岛闯关</button>' +
            '</div>'
          : '<div style="padding:14px;border-radius:12px;background:#f8fafc;border:1px dashed #cbd5e1;text-align:center">' +
              '<div style="font-size:15px;font-weight:700;color:#1e293b;margin-bottom:6px">🔒 周末副本暂未到开放时间</div>' +
              '<div class="muted" style="font-size:13px;margin-bottom:10px">请在 <b>每周六、周日 09:00-11:30 或 14:30-17:30</b> 准时上线开黑！</div>' +
              '<button type="button" class="btn ghost small" id="monoParentPreviewBtn">🔒 家长提前试玩验收（需家长密码）</button>' +
            '</div>') +
      '</div>';

    container.querySelectorAll('[data-mpiece]').forEach(function (btn) {
      btn.onclick = function () {
        selectedPiece = btn.dataset.mpiece;
        localStorage.setItem('cf_mono_piece', selectedPiece);
        container.querySelectorAll('[data-mpiece]').forEach(function (x) { x.classList.toggle('on', x === btn); });
      };
    });
    container.querySelectorAll('[data-mcnt]').forEach(function (btn) {
      btn.onclick = function () {
        multiCount = Number(btn.dataset.mcnt) || 4;
        localStorage.setItem('cf_mono_cnt', String(multiCount));
        renderLobby(container);
      };
    });
    var lobbySfx = document.getElementById('monoLobbySfxBtn');
    if (lobbySfx) lobbySfx.onclick = function () { MonoSFX.toggle(); renderLobby(container); };
    var multiBtn = document.getElementById('monoStartMulti');
    if (multiBtn) multiBtn.onclick = function () { startMatch('multi', multiCount, selectedPiece); };
    var soloBtn = document.getElementById('monoStartSolo');
    if (soloBtn) soloBtn.onclick = function () { startMatch('solo', 1, selectedPiece); };
    var pvBtn = document.getElementById('monoParentPreviewBtn');
    if (pvBtn) pvBtn.onclick = function () {
      if (!window.Store || !Store.hasPin()) { parentPreviewUnlocked = true; renderLobby(container); return; }
      UI.modal('<h3>🔒 家长试玩验证</h3><div class="muted" style="margin-bottom:10px">请输入家长密码解锁本次试玩体验</div>' +
        '<input type="password" id="monoPinIn" style="font-size:18px;width:220px" placeholder="输入家长密码">' +
        '<div id="monoPinErr" style="color:#dc2626;font-size:13px;margin-top:6px"></div>' +
        '<div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn ghost small" onclick="UI.close()">取消</button><button class="btn small" id="monoPinOk">确认进入</button></div>');
      var okFn = function () {
        var res = Store.verifyPin(document.getElementById('monoPinIn').value);
        if (res.ok) { UI.close(); parentPreviewUnlocked = true; renderLobby(container); }
        else { document.getElementById('monoPinErr').textContent = res.msg; }
      };
      document.getElementById('monoPinOk').onclick = okFn;
      document.getElementById('monoPinIn').onkeydown = function (e) { if (e.key === 'Enter') okFn(); };
    };
  }

  function renderBannerHtml() {
    var sched = getScheduleStatus();
    return '<div class="card mono-banner ' + (sched.open ? 'open' : '') + '" id="weekendMonoBanner">' +
      '<div class="row space" style="flex-wrap:wrap">' +
        '<div style="margin:4px 0">' +
          '<div style="font-size:15.5px;font-weight:800;color:#1e293b">🏝️ 周末专属副本 · 动物王国大富翁（64格环岛竞速） ' + (sched.open ? '<span class="pill" style="background:#2563eb;color:#fff">正在开放</span>' : '<span class="pill">周六日限时</span>') + '</div>' +
          '<div class="muted" style="font-size:12.5px;margin-top:3px">' + esc(sched.statusText) + ' · 名次奖(0.4~0.1) + 局内战币÷2000 折算带出积分</div>' +
        '</div>' +
        '<button type="button" class="btn ' + (sched.open ? '' : 'ghost') + ' small" id="openWeekendMonoBtn" style="margin:4px 0">' + (sched.open ? '🎲 立即开黑' : '👀 查看预告') + '</button>' +
      '</div>' +
    '</div>';
  }

  window.WeekendMonopoly = {
    getScheduleStatus: getScheduleStatus,
    renderBannerHtml: renderBannerHtml,
    render: function (container) {
      if (game) renderArena();
      else renderLobby(container);
    }
  };
})();

;
/* === js\special.js === */
/*
 * 专项训练（对标三年级上册期末真卷最后一页压轴大题 · 严格不超纲）
 * - 语文：课内外阅读理解大题（每日精选 2 篇轮换，每篇 3 小题）
 * - 数学：期末压轴综合应用题（每日精选 2 大题轮换，每题 2~3 连环小问）
 * - 英语：2024 人教 PEP 新教材三上阅读理解（每日精选 2 篇轮换，支持美/英音朗读）
 * - 科学：教科版三上核心实验探究大题（不限每日 2 题，全部 6 大实验自由攻克）
 */
(function () {
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  const BANK = {
    chinese: [
      {
        id: 'sp_cn_1',
        title: '阅读理解一：《秋天的雨》（节选）',
        tag: '比喻修辞 · 提取信息',
        passage: '秋天的雨，有一盒五彩缤纷的颜料。你看，它把黄色给了银杏树，黄黄的叶子像一把把小扇子，扇哪扇哪，扇走了夏天的炎热。它把红色给了枫树，红红的枫叶像一枚枚邮票，飘哇飘哇，邮来了秋天的凉爽。金黄色是给田野的，看，田野像金色的海洋。橙红色是给果树的，橘子、柿子你挤我碰，争着要人们去摘呢！\n秋天的雨，藏着非常好闻的气味。梨香香的，苹果甜甜的，还有橘子、菠萝，许多好多香甜的气味，都躲在小雨滴里呢！小朋友的脚常被那香味勾住。',
        subs: [
          {
            q: '1. 选段第一自然段把银杏树叶比作小扇子，把红红的枫叶比作什么？',
            o: ['金色的海洋', '一枚枚邮票', '金色的小喇叭', '五彩缤纷的颜料'],
            a: '一枚枚邮票',
            e: '原文明确写道：“红红的枫叶像一枚枚邮票，飘哇飘哇，邮来了秋天的凉爽。”'
          },
          {
            q: '2. 联系上下文，“小朋友的脚常被那香味勾住”这句话的意思是（ ）。',
            o: ['小朋友的鞋子被果树枝挂住了', '水果太香甜，吸引小朋友停下脚步舍不得走', '小朋友把脚踩在了掉落的水果上', '秋天的雨把地面淋湿了不好走路'],
            a: '水果太香甜，吸引小朋友停下脚步舍不得走',
            e: '“勾住”是拟人化表达，写出秋果香甜诱人，把小朋友深深吸引住。'
          },
          {
            q: '3. 第一自然段围绕哪一句话来写（中心句）？',
            o: ['它把黄色给了银杏树。', '秋天的雨，有一盒五彩缤纷的颜料。', '橘子、柿子你挤我碰，争着要人们去摘呢！', '秋天的雨，藏着非常好闻的气味。'],
            a: '秋天的雨，有一盒五彩缤纷的颜料。',
            e: '第一句总起全段，后面分别写黄、红、金黄、橙红，印证“五彩缤纷”。'
          }
        ]
      },
      {
        id: 'sp_cn_2',
        title: '阅读理解二：《对岸》（泰戈尔 · 期末高频课外真题）',
        tag: '课外阅读 · 体会新鲜感',
        passage: '我渴望到河的对岸去。在那边，好些船只一行儿系在竹竿上。人们早晨乘船渡过去，肩上扛着犁头去耕田；黄昏的时候他们都回家了。妈妈，如果你不在意，我长大的时候，要做这渡船的船夫。\n雨过去了，一群一群的野鹜飞到那里去。茂盛的芦苇在岸边生长，水鸟在那里生蛋。黄昏的时候，长草顶着白花，邀月光在长草的波浪上浮游。妈妈，如果你不在意，我长大的时候，要做这渡船的船夫。\n一天完了，影子俯伏在树底下，我便要在黄昏中回家来。我将来不像爸爸那样，离开你去城里做事。妈妈，如果你不在意，我长大的时候，要做这渡船的船夫。',
        subs: [
          {
            q: '1. 文中“黄昏的时候，长草顶着白花，邀月光在长草的波浪上浮游”非常有新鲜感，它描绘的是（ ）。',
            o: ['夕阳西下的海天一色图', '长草白花与月光一同涌起的静谧画面', '暴风雨来临前的狂风大浪', '农民伯伯在田里耕地的忙碌景象'],
            a: '长草白花与月光一同涌起的静谧画面',
            e: '“顶着”“邀”“浮游”运用拟人，把长草白花随风起伏、月光洒在上面的柔美画面写活了。'
          },
          {
            q: '2. 文中反复三次出现“妈妈，如果你不在意，我长大的时候，要做这渡船的船夫”，表达了“我”（ ）。',
            o: ['只想每天在河边玩水不读书', '害怕离开家去城里', '对对岸美丽世界的向往，以及长大后陪伴妈妈的愿望', '觉得船夫能赚很多钱'],
            a: '对对岸美丽世界的向往，以及长大后陪伴妈妈的愿望',
            e: '结合“渴望到河的对岸去”和“我将来不像爸爸那样离开你”，可知既有向往又有爱妈妈之情。'
          },
          {
            q: '3. 短文题目《对岸》在诗中的深层含义最接近（ ）。',
            o: ['河对面的泥巴地', '诗人向往的美好世界和心中理想', '一座连接两岸的石桥', '爸爸去城里工作的地方'],
            a: '诗人向往的美好世界和心中理想',
            e: '泰戈尔借孩子眼中的“对岸”，寄托对美好自由世界与理想的向往。'
          }
        ]
      },
      {
        id: 'sp_cn_3',
        title: '阅读理解三：《富饶的西沙群岛》（节选）',
        tag: '总分结构 · 修辞赏析',
        passage: '西沙群岛一带海水五光十色，瑰丽无比：有深蓝的，淡青的，浅绿的，杏黄的。一块块，一条条，相互交错着。因为海底高低不平，有山崖，有峡谷，海水有深有浅，从海面看，色彩就不同了。\n鱼成群结队地在珊瑚丛中穿来穿去，好看极了。有的全身布满彩色的条纹；有的头上长着一簇红缨；有的周身像插着好些扇子，游动的时候飘飘摇摇；有的眼睛圆溜溜的，身上长满了刺，鼓起气来像皮球一样圆。各种各样的鱼多得数不清。正像人们说的那样，西沙群岛的海里一半是水，一半是鱼。',
        subs: [
          {
            q: '1. 西沙群岛一带海水为什么呈现出“五光十色”的不同色彩？',
            o: ['海里有很多彩色的珊瑚染色', '海底高低不平，海水有深有浅', '天上的云朵倒映在海面上', '海里的鱼颜色太多了'],
            a: '海底高低不平，海水有深有浅',
            e: '原文因果句：“因为海底高低不平，有山崖，有峡谷，海水有深有浅，从海面看，色彩就不同了。”'
          },
          {
            q: '2. “西沙群岛的海里一半是水，一半是鱼”运用了什么修辞手法？说明了什么？',
            o: ['比喻，说明鱼游得很快', '拟人，说明鱼很开心', '夸张，突出西沙群岛的鱼非常多', '排比，说明鱼的种类少'],
            a: '夸张，突出西沙群岛的鱼非常多',
            e: '并非真的各占一半，而是用夸张手法生动强调鱼的数量极多。'
          },
          {
            q: '3. 第二自然段是围绕哪两个特点来写鱼的？',
            o: ['鱼很大、很凶猛', '鱼的数量多、样子美（种类多）', '鱼会唱歌、会跳舞', '鱼游得很慢、爱睡觉'],
            a: '鱼的数量多、样子美（种类多）',
            e: '“成群结队”“多得数不清”写数量多；四个“有的……”排比句写形态各异、好看极了。'
          }
        ]
      },
      {
        id: 'sp_cn_4',
        title: '阅读理解四：《海滨小城》（节选）',
        tag: '关键句 · 细节观察',
        passage: '小城里每一个庭院都栽了很多树。有桉树、椰子树、橄榄树、凤凰树，还有别的许多亚热带树木。初夏，桉树叶子散发出来的香味，飘得满街满院都是。凤凰树开了花，开得那么热闹，小城好像笼罩在一片片红云中。\n小城的公园更美。这里栽着许许多多榕树。一棵棵榕树就像一顶顶撑开的绿绒大伞，树叶密不透风，可以遮太阳，挡风雨。树下摆着石凳，每逢休息的日子，石凳上总是坐满了人。',
        subs: [
          {
            q: '1. 第一自然段的关键句（中心句）是哪一句？',
            o: ['凤凰树开了花，开得那么热闹。', '小城里每一个庭院都栽了很多树。', '小城的公园更美。', '树下摆着石凳。'],
            a: '小城里每一个庭院都栽了很多树。',
            e: '第一句总写“庭院树很多”，后面列举树种、叶香、花红都是围绕这一句展开的。'
          },
          {
            q: '2. “凤凰树开了花，开得那么热闹”中“热闹”一词的意思是（ ）。',
            o: ['树下有很多人在吵闹', '凤凰花开得非常茂盛、鲜艳夺目', '树上有很多小鸟叽叽喳喳', '夏天的天气非常炎热'],
            a: '凤凰花开得非常茂盛、鲜艳夺目',
            e: '结合后半句“笼罩在一片片红云中”，可知“热闹”写出了花开得繁茂、红艳的盛况。'
          },
          {
            q: '3. 作者把公园里的一棵棵榕树比作“一顶顶撑开的绿绒大伞”，突出了榕树（ ）的特点。',
            o: ['树干很细、叶子发黄', '枝叶茂密、树冠宽大绿油油', '开花像红云一样', '香味飘得满街都是'],
            a: '枝叶茂密、树冠宽大绿油油',
            e: '“绿绒”写出叶子浓绿柔软，“撑开的大伞”和“密不透风”写出树冠大、遮阳挡雨。'
          }
        ]
      },
      {
        id: 'sp_cn_5',
        title: '阅读理解五：《小露珠》（期末高频课外真题）',
        tag: '课外阅读 · 拟人修辞',
        passage: '夜幕降临了，草叶上、花朵上、禾苗上出现了一颗颗小露珠。小露珠爬呀，滚呀，越来越大，越来越亮，到黎明的时候，已经有黄豆粒那么大了。\n“早哇，像钻石那么闪亮的小露珠。”蹦到大荷叶上的小青蛙对小露珠说。“早哇，像水晶那么透明的小露珠。”爬到草秆上的小蟋蟀对小露珠说。“早哇，像珍珠那么圆润的小露珠。”落在花朵上的小蝴蝶对小露珠说。\n一会儿，太阳公公披着云霞，从东边升起来了。小露珠把所有的植物都装点得格外精神，自己却在阳光下慢慢变成了水蒸气，笑着向大家告别。',
        subs: [
          {
            q: '1. 文中小青蛙、小蟋蟀、小蝴蝶分别把小露珠比作什么？',
            o: ['雨滴、冰块、雪花', '钻石、水晶、珍珠', '星星、月亮、太阳', '镜子、玻璃、宝石'],
            a: '钻石、水晶、珍珠',
            e: '定位第二自然段：小青蛙说像钻石（闪亮），小蟋蟀说像水晶（透明），小蝴蝶说像珍珠（圆润）。'
          },
          {
            q: '2. 太阳升起来后，小露珠为什么“慢慢变成了水蒸气”？',
            o: ['被小青蛙喝掉了', '滚进泥土里不见了', '受到太阳照射发生蒸发，变成了水蒸气', '飞到月亮上去了'],
            a: '受到太阳照射发生蒸发，变成了水蒸气',
            e: '小露珠受热蒸发变成水蒸气升到空中（刚好也和三年级科学《水》单元知识呼应！）。'
          },
          {
            q: '3. 小动物们都喜欢小露珠，太阳出来时小露珠还把植物装点得格外精神，赞美了小露珠（ ）的品质。',
            o: ['美丽纯洁、乐于美化世界、无私奉献', '非常骄傲自大', '特别害怕太阳', '只喜欢和小青蛙玩'],
            a: '美丽纯洁、乐于美化世界、无私奉献',
            e: '小露珠不仅外表闪亮透明圆润，还让植物生机勃勃，自己悄悄蒸发，体现美好与奉献。'
          }
        ]
      },
      {
        id: 'sp_cn_6',
        title: '阅读理解六：《司马光》（文言文期末必考）',
        tag: '文言实词 · 人物品质',
        passage: '群儿戏于庭，一儿登瓮，足跌没水中。众皆弃去，光持石击瓮破之，水迸，儿得活。',
        subs: [
          {
            q: '1. 下列加点字词解释完全正确的一项是（ ）。',
            o: ['庭：客厅；皆：全、都', '庭：庭院；皆：全、都；迸：涌出', '登：等着；去：来回走动', '持：扔掉；破：破旧的'],
            a: '庭：庭院；皆：全、都；迸：涌出',
            e: '“庭”指庭院，“皆”是全、都，“迸”指水一下子涌出来，“持”是拿着。'
          },
          {
            q: '2. 下面朗读停顿划分最准确的是（ ）。',
            o: ['光持石/击瓮/破之', '光/持石击瓮/破之', '光持/石击/瓮破之', '光持石击/瓮破/之'],
            a: '光/持石击瓮/破之',
            e: '按语义划分：司马光（主语）/ 拿起石头砸缸（动作）/ 把它砸破了（结果）。'
          },
          {
            q: '3. 面对同伴落水，“众皆弃去”与“光持石击瓮破之”形成鲜明对比，赞扬了司马光怎样的品质？',
            o: ['力气特别大，能搬动大石头', '遇事沉着冷静、机智勇敢、关爱同伴', '喜欢在庭院里玩石头游戏', '跑得比其他小朋友慢'],
            a: '遇事沉着冷静、机智勇敢、关爱同伴',
            e: '别人吓跑时司马光冷静想出“砸缸放水”的妙计，体现沉着机智与关爱同伴。'
          }
        ]
      }
    ],

    math: [
      {
        id: 'sp_ma_1',
        title: '压轴应用题一：一面靠墙围长方形菜地',
        tag: '周长逆运算 · 期末必考',
        passage: '王伯伯打算靠着院子的一面围墙，用篱笆围出一块长 12 米、宽 8 米的长方形菜地（围墙足够长）。',
        subs: [
          {
            q: '1. 如果让长方形的【长】靠墙，至少需要多少米篱笆？（只填数字）',
            t: 'i',
            a: '28',
            e: '长靠墙时只需围 1 条长 + 2 条宽：12 + 8 × 2 = 12 + 16 = 28（米）。'
          },
          {
            q: '2. 如果改用一根 36 米的篱笆，同样让【长 12 米】的一面靠墙，围成的长方形宽是多少米？（只填数字）',
            t: 'i',
            a: '12',
            e: '两条宽共长 36 - 12 = 24（米），所以一条宽是 24 ÷ 2 = 12（米）。'
          }
        ]
      },
      {
        id: 'sp_ma_2',
        title: '压轴应用题二：图形拼接与剪切周长变化',
        tag: '周长拼剪 · 空间思维',
        passage: '乐乐有两张完全相同的正方形手工纸，每张边长都是 4 分米。',
        subs: [
          {
            q: '1. 把这两张正方形手工纸拼成一个大长方形，拼成后大长方形的周长是多少分米？（只填数字）',
            t: 'i',
            a: '24',
            e: '拼成长方形后长 = 4 + 4 = 8 分米，宽 = 4 分米，周长 = (8 + 4) × 2 = 24（分米）。（或 4×4×2 - 4×2 = 24 分米）'
          },
          {
            q: '2. 如果另有一张长 10 厘米、宽 6 厘米的长方形彩纸，从中剪下一个最大的正方形，剩下图形的周长是多少厘米？（只填数字）',
            t: 'i',
            a: '20',
            e: '最大正方形边长 = 原来的宽 6 厘米；剩下长方形长 6 厘米、宽 10 - 6 = 4 厘米，周长 = (6 + 4) × 2 = 20（厘米）。'
          }
        ]
      },
      {
        id: 'sp_ma_3',
        title: '压轴应用题三：火车晚点与经过时间推算',
        tag: '时分秒 · 易错大题',
        passage: '一列高铁本应上午 9:20 到达上海站，因大雾天气晚点了 25 分钟。随后它继续开往下一站，于下午 1:00（13:00）准时到达。',
        subs: [
          {
            q: '1. 这列高铁实际到达上海站的时间是上午几时几分？',
            o: ['9:45', '9:35', '8:55', '9:50'],
            a: '9:45',
            e: '9 时 20 分 + 25 分 = 9 时 45 分。'
          },
          {
            q: '2. 从实际到达上海站（9:45）到下午 1:00（13:00）到达下一站，路上又行驶了多长时间？',
            o: ['3 小时 15 分钟', '3 小时 45 分钟', '4 小时 15 分钟', '2 小时 45 分钟'],
            a: '3 小时 15 分钟',
            e: '13 时 00 分 - 9 时 45 分 = 12 时 60 分 - 9 时 45 分 = 3 小时 15 分钟。'
          }
        ]
      },
      {
        id: 'sp_ma_4',
        title: '压轴应用题四：「倍」的综合应用',
        tag: '倍的认识 · 线段图',
        passage: '学校图书角新买来科技书 24 本，买来的故事书本数是科技书的 3 倍。',
        subs: [
          {
            q: '1. 买来的故事书比科技书多多少本？（只填数字）',
            t: 'i',
            a: '48',
            e: '方法一：故事书 24 × 3 = 72（本），多 72 - 24 = 48（本）；方法二：多 3 - 1 = 2 倍，24 × 2 = 48（本）。'
          },
          {
            q: '2. 图书角这次一共买来科技书和故事书多少本？（只填数字）',
            t: 'i',
            a: '96',
            e: '共 3 + 1 = 4 倍：24 × 4 = 96（本）（或 24 + 72 = 96 本）。'
          }
        ]
      },
      {
        id: 'sp_ma_5',
        title: '压轴应用题五：数学广角 · 集合重叠问题',
        tag: '集合思想 · 期末压轴',
        passage: '三（1）班共有 45 名同学。本学期参加数学兴趣小组的有 25 人，参加语文兴趣小组的有 22 人，两个小组都没参加的有 5 人。',
        subs: [
          {
            q: '1. 全班至少参加了一个兴趣小组的同学有多少人？（只填数字）',
            t: 'i',
            a: '40',
            e: '总人数减去两样都没参加的人数：45 - 5 = 40（人）。'
          },
          {
            q: '2. 既参加数学小组又参加语文小组（两样都参加）的同学有多少人？（只填数字）',
            t: 'i',
            a: '7',
            e: '两科人头之和减去至少参加一项的人数：25 + 22 - 40 = 47 - 40 = 7（人）。'
          }
        ]
      },
      {
        id: 'sp_ma_6',
        title: '压轴应用题六：归一与归总问题',
        tag: '多位数乘一位数 · 归一归总',
        passage: '建筑工地用 3 辆同样的大卡车一次共运送了 18 吨水泥。',
        subs: [
          {
            q: '1. 照这样计算，7 辆这样的大卡车一次能运送多少吨水泥？（只填数字）',
            t: 'i',
            a: '42',
            e: '先归一求 1 辆车运几吨：18 ÷ 3 = 6（吨），再算 7 辆：6 × 7 = 42（吨）。'
          },
          {
            q: '2. 如果工地一共需要运 54 吨水泥，改用载重 9 吨的特大卡车，需要派几辆一次运完？（只填数字）',
            t: 'i',
            a: '6',
            e: '54 ÷ 9 = 6（辆）。'
          }
        ]
      },
      {
        id: 'sp_ma_7',
        title: '压轴应用题七：分数的简单应用',
        tag: '分数加减与求几分之几',
        passage: '妈妈买回一盒共有 24 颗的夹心巧克力，平均分成 8 份。哥哥吃了其中的 3 份，妹妹吃了其中的 2 份。',
        subs: [
          {
            q: '1. 哥哥和妹妹一共吃了这盒巧克力的几分之几？（写成如 5/8 的形式）',
            t: 'i',
            a: '5/8',
            e: '哥哥吃了 3/8，妹妹吃了 2/8，一共吃了 3/8 + 2/8 = 5/8。'
          },
          {
            q: '2. 这盒巧克力还剩下多少颗没有吃？（只填数字）',
            t: 'i',
            a: '9',
            e: '还剩 1 - 5/8 = 3/8；每份有 24 ÷ 8 = 3（颗），剩下 3 份共 3 × 3 = 9（颗）。'
          }
        ]
      },
      {
        id: 'sp_ma_8',
        title: '压轴应用题八：万以内加减与满减优惠',
        tag: '购物估算 · 实际应用',
        passage: '文具店年底大促：“购物满 500 元立减 50 元”。妈妈想给小羽买一盏护眼灯 268 元、一个书包 155 元和一套彩笔 89 元。',
        subs: [
          {
            q: '1. 这三样物品的原价总和是多少元？（只填数字）',
            t: 'i',
            a: '512',
            e: '268 + 155 = 423（元），423 + 89 = 512（元）。'
          },
          {
            q: '2. 参加“满 500 减 50”活动后，妈妈实际需要付多少元？（只填数字）',
            t: 'i',
            a: '462',
            e: '512 元满 500 元，立减 50 元：512 - 50 = 462（元）。'
          }
        ]
      }
    ],

    english: [
      {
        id: 'sp_en_1',
        title: 'English Reading 1: Making Friends (Unit 1)',
        tag: '判断正误 T/F · 新教材真题',
        enAudio: 'Hello! My name is Sarah. I am a girl. I am nine years old. I have a new friend. His name is John. He is a boy. He is ten. We are in Class 2, Grade 3. We like English very much.',
        passage: 'Hello! My name is Sarah. I am a girl. I am nine years old. I have a new friend. His name is John. He is a boy. He is ten. We are in Class 2, Grade 3. We like English very much.',
        subs: [
          {
            q: '1. 判断正误：Sarah is a girl.',
            o: ['T (正确)', 'F (错误)'],
            a: 'T (正确)',
            e: '定位原文：“My name is Sarah. I am a girl.” 表述完全一致，选 T。'
          },
          {
            q: '2. 判断正误：John is nine years old.',
            o: ['T (正确)', 'F (错误)'],
            a: 'F (错误)',
            e: '定位原文：“His name is John... He is ten.” 约翰 10 岁，9 岁的是 Sarah，选 F。'
          },
          {
            q: '3. 判断正误：Sarah and John are in Grade 3.',
            o: ['T (正确)', 'F (错误)'],
            a: 'T (正确)',
            e: '定位原文：“We are in Class 2, Grade 3.” 他们在三年级二班，选 T。'
          }
        ]
      },
      {
        id: 'sp_en_2',
        title: 'English Reading 2: At the Zoo (Unit 3)',
        tag: '动物特征 · 细节选择',
        enAudio: "Look at the zoo! I can see many animals. Look at the panda. It is black and white. It is cute. What's that? It's a monkey. It is brown. It has a long tail. Look at the elephant! It is big. It has big ears.",
        passage: "Look at the zoo! I can see many animals. Look at the panda. It is black and white. It is cute. What's that? It's a monkey. It is brown. It has a long tail (尾巴). Look at the elephant! It is big. It has big ears.",
        subs: [
          {
            q: '1. The panda is ________.',
            o: ['black and white', 'brown', 'yellow and red', 'blue'],
            a: 'black and white',
            e: '定位原文：“Look at the panda. It is black and white.”'
          },
          {
            q: '2. What colour is the monkey?',
            o: ['White', 'Brown', 'Black', 'Green'],
            a: 'Brown',
            e: '定位原文：“It is a monkey. It is brown.”'
          },
          {
            q: '3. The elephant is ________ and has big ears.',
            o: ['small', 'short', 'big', 'tall'],
            a: 'big',
            e: '定位原文：“Look at the elephant! It is big. It has big ears.”'
          }
        ]
      },
      {
        id: 'sp_en_3',
        title: 'English Reading 3: My Big Family (Unit 2)',
        tag: '家庭成员 · 阅读选择',
        enAudio: 'Hi! I am Chen Jie. Look at my family photo! I have a big family. This is my grandpa and this is my grandma. This is my father and my mother. I have a baby sister. We share toys and listen with care. I love my family!',
        passage: 'Hi! I am Chen Jie. Look at my family photo! I have a big family. This is my grandpa and this is my grandma. This is my father and my mother. I have a baby sister. We share toys and listen with care. I love my family!',
        subs: [
          {
            q: '1. Chen Jie has a ________ family.',
            o: ['small', 'big', 'new', 'old'],
            a: 'big',
            e: '定位原文：“I have a big family.”'
          },
          {
            q: '2. Chen Jie has a ________.',
            o: ['brother', 'baby sister', 'cousin', 'uncle'],
            a: 'baby sister',
            e: '定位原文：“I have a baby sister.”'
          },
          {
            q: '3. How many people are there in Chen Jie\'s family? (数一数共有几口人)',
            o: ['4', '5', '6', '7'],
            a: '6',
            e: '爷爷、奶奶、爸爸、妈妈、小妹妹 + 陈杰本人 = 共 6 口人！'
          }
        ]
      },
      {
        id: 'sp_en_4',
        title: 'English Reading 4: Plants Around Us (Unit 4)',
        tag: '植物与水果 · 新教材重点',
        enAudio: 'Hello! I am Mike. I like apples and bananas. We have an apple tree in our school garden. Plants need air, water and sun. We can water the flowers and plant new trees. Plants can give us fresh fruit!',
        passage: 'Hello! I am Mike. I like apples and bananas. We have an apple tree in our school garden. Plants need air, water and sun. We can water the flowers and plant new trees. Plants can give us fresh fruit!',
        subs: [
          {
            q: '1. What fruit does Mike like?',
            o: ['Oranges and grapes', 'Apples and bananas', 'Pears and apples', 'Bananas and grapes'],
            a: 'Apples and bananas',
            e: '定位原文：“I like apples and bananas.”'
          },
          {
            q: '2. Plants need ________, water and sun.',
            o: ['air', 'milk', 'toys', 'cake'],
            a: 'air',
            e: '定位原文：“Plants need air, water and sun.”（植物需要空气、水和阳光）。'
          },
          {
            q: '3. 判断正误：There is an apple tree in Mike\'s school garden.',
            o: ['T (正确)', 'F (错误)'],
            a: 'T (正确)',
            e: '定位原文：“We have an apple tree in our school garden.” 选 T。'
          }
        ]
      },
      {
        id: 'sp_en_5',
        title: 'English Reading 5: The Colourful World (Unit 5)',
        tag: '颜色混合 · 跨学科阅读',
        enAudio: 'I like drawing! Red and yellow make orange. Blue and yellow make green. Red and blue make purple. Look at my picture: the sun is yellow, the grass is green, and the sea is blue. What a colourful world!',
        passage: 'I like drawing! Red and yellow make orange. Blue and yellow make green. Red and blue make purple. Look at my picture: the sun is yellow, the grass is green, and the sea is blue. What a colourful world!',
        subs: [
          {
            q: '1. Red and yellow make ________.',
            o: ['green', 'purple', 'orange', 'brown'],
            a: 'orange',
            e: '定位原文：“Red and yellow make orange.”（红+黄=橙）。'
          },
          {
            q: '2. Blue and ________ make green.',
            o: ['red', 'yellow', 'white', 'black'],
            a: 'yellow',
            e: '定位原文：“Blue and yellow make green.”（蓝+黄=绿）。'
          },
          {
            q: '3. In the picture, the sea is ________.',
            o: ['yellow', 'green', 'blue', 'purple'],
            a: 'blue',
            e: '定位原文：“and the sea is blue.”'
          }
        ]
      },
      {
        id: 'sp_en_6',
        title: 'English Reading 6: Happy Birthday! (Unit 6)',
        tag: '数字与购物 · 对话阅读',
        enAudio: 'Today is Sam\'s birthday! Sam is six years old. Look at the cake. It has six candles. Mom and Sam go to the shop. They have ten yuan. They buy two apples and three bananas. Happy birthday, Sam!',
        passage: "Today is Sam's birthday! Sam is six years old. Look at the cake. It has six candles (蜡烛). Mom and Sam go to the shop. They have ten yuan. They buy two apples and three bananas. Happy birthday, Sam!",
        subs: [
          {
            q: '1. How old is Sam?',
            o: ['Five', 'Six', 'Seven', 'Ten'],
            a: 'Six',
            e: '定位原文：“Sam is six years old.”'
          },
          {
            q: '2. How much money do Mom and Sam have?',
            o: ['Six yuan', 'Eight yuan', 'Nine yuan', 'Ten yuan'],
            a: 'Ten yuan',
            e: '定位原文：“They have ten yuan.”'
          },
          {
            q: '3. How many fruits do they buy in total? (一共买了几个水果？)',
            o: ['2', '3', '5', '6'],
            a: '5',
            e: '2 个苹果（two apples）+ 3 根香蕉（three bananas）= 5 个水果！'
          }
        ]
      }
    ],

    science: [
      {
        id: 'sp_sc_1',
        title: '科学实验一：水结冰与体积变化探究',
        tag: '水单元 · 必考实验',
        passage: '【实验步骤】在试管中加入适量清水并在液面处画一条红线标记；将试管插入装满碎冰的烧杯中，往碎冰里加入大量食盐并搅拌，用温度计持续测量试管内水温变化。',
        subs: [
          {
            q: '1. 往碎冰中加入食盐的目的是（ ）。',
            o: ['让试管里的水变咸', '制造更低的温度，加快降温结冰', '让碎冰立刻变成热水', '把水染色方便观察'],
            a: '制造更低的温度，加快降温结冰',
            e: '食盐溶解吸热，能使冰水混合物温度降到 0℃ 以下，帮助试管内的水快速结冰。'
          },
          {
            q: '2. 在标准大气压下，当温度计示数下降到（ ）时，试管里的水开始结冰。',
            o: ['100℃', '37℃', '10℃', '0℃'],
            a: '0℃',
            e: '水的凝固点（结冰温度）是 0℃。'
          },
          {
            q: '3. 水完全结成冰后，冰柱高度比原来的红线标记（ ）。',
            o: ['高了，说明水结冰体积变大', '低了，说明水结冰体积变小', '完全重合，体积不变', '全部蒸发不见了'],
            a: '高了，说明水结冰体积变大',
            e: '水结冰后体积会膨胀变大，这也是冬天装满水的玻璃瓶放室外容易冻裂的原因。'
          }
        ]
      },
      {
        id: 'sp_sc_2',
        title: '科学实验二：加快食盐溶解的对比实验',
        tag: '水单元 · 控制变量法',
        passage: '【实验步骤】小科准备了两只一样的烧杯，各倒入 50 毫升温度相同的清水，同时放入 5 克同样粗细的食盐。1 号杯静置不动，2 号杯用玻璃棒不停搅拌。',
        subs: [
          {
            q: '1. 这个对比实验研究的问题是（ ）。',
            o: ['水温高低对食盐溶解快慢的影响', '搅拌能否加快食盐在水中的溶解', '水量多少对溶解的影响', '食盐颗粒大小对溶解的影响'],
            a: '搅拌能否加快食盐在水中的溶解',
            e: '对比实验中唯一改变的条件就是“是否搅拌”，因此研究的是搅拌对溶解快慢的影响。'
          },
          {
            q: '2. 为什么两只烧杯的水量、水温、食盐克数都必须完全相同？',
            o: ['为了好看整齐', '控制变量，保证实验公平科学', '因为烧杯不够大', '随便倒多少其实都一样'],
            a: '控制变量，保证实验公平科学',
            e: '对比实验只能改变 1 个研究条件，其余条件必须保持完全一致。'
          },
          {
            q: '3. 除了“搅拌”，下列哪项组合也能加快食盐在水中的溶解？',
            o: ['放进冰箱 + 换大块盐', '提高水温（用热水）+ 把盐粒研碎', '盖上盖子 + 减少水量', '静置不动 + 吹冷风'],
            a: '提高水温（用热水）+ 把盐粒研碎',
            e: '加快溶解的三大法宝：搅拌、加热（提高水温）、研碎（减小颗粒）。'
          }
        ]
      },
      {
        id: 'sp_sc_3',
        title: '科学实验三：分离食盐和沙子的混合物',
        tag: '水单元 · 溶解/过滤/蒸发',
        passage: '【实验情境】小羽不小心把一勺食盐和一勺细沙混在了一起，想利用科学课学过的方法把它们重新分离开来。',
        subs: [
          {
            q: '1. 第一步往混合物里加水并搅拌，这样做的原理是（ ）。',
            o: ['沙子能溶解在水中，食盐不能', '食盐能溶解在水中，沙子不能溶解', '两者都能溶解在水中', '两者都不能溶解在水中'],
            a: '食盐能溶解在水中，沙子不能溶解',
            e: '利用“食盐易溶于水、沙子不溶于水”的特性先把沙子留下来。'
          },
          {
            q: '2. 用滤纸过滤盐水与沙子的混合物后，留在滤纸上的是（ ）。',
            o: ['食盐颗粒', '沙子', '清水', '食盐和沙子都在滤纸上'],
            a: '沙子',
            e: '溶解在水里的食盐会随水穿过漏斗滤纸，不溶解的沙子被截留在滤纸上。'
          },
          {
            q: '3. 最后要想把溶解在滤液里的食盐重新变回白色晶体，应该使用（ ）的方法。',
            o: ['继续多加水', '用蒸发皿加热蒸发水分', '用磁铁去吸', '用滤纸再过滤十次'],
            a: '用蒸发皿加热蒸发水分',
            e: '加热蒸发后水分变成水蒸气跑掉，食盐不会随水蒸气蒸发，最终析出白色食盐晶体。'
          }
        ]
      },
      {
        id: 'sp_sc_4',
        title: '科学实验四：杯底纸团倒扣入水（空气占据空间）',
        tag: '空气单元 · 经典压轴实验',
        passage: '【实验步骤】把一团干燥的餐巾纸紧紧塞在透明塑料杯底部，然后将杯子【杯口朝下、竖直】慢慢压入装满水的水槽底部；再竖直向上把杯子提离水面，取出纸团检查。',
        subs: [
          {
            q: '1. 正确操作后取出杯底的纸团，观察到的现象是（ ）。',
            o: ['纸团全湿透了', '纸团依然是干的，没有湿', '纸团变成冰了', '纸团沉到了水槽底'],
            a: '纸团依然是干的，没有湿',
            e: '因为杯子里充满了空气，空气占据了杯内空间，挡住了水进入杯底。'
          },
          {
            q: '2. 如果把压在水底的杯子稍微倾斜，或者在杯底扎一个小孔，会看到（ ）。',
            o: ['没有任何变化', '有气泡冒出，水进入杯中，纸团变湿', '水全部流出水槽', '空气变成固体'],
            a: '有气泡冒出，水进入杯中，纸团变湿',
            e: '空气从倾斜的杯口或小孔跑出（形成气泡），腾出空间后水立刻进入打湿纸团。'
          },
          {
            q: '3. 这个经典实验直接证明了空气具有什么性质？',
            o: ['空气有颜色', '空气占据空间', '空气比水重', '空气不能流动'],
            a: '空气占据空间',
            e: '正因为空气占据了杯中空间，水才进不去；空气跑掉后水才能占领这个空间。'
          }
        ]
      },
      {
        id: 'sp_sc_5',
        title: '科学实验五：用简易天平称量空气的质量',
        tag: '空气单元 · 质量探究',
        passage: '【实验步骤】在简易天平左端放一个打好气的皮球，右端放若干绿豆使天平刚好水平平衡。取下皮球，用打气筒再往里面打入 20 筒空气，放回天平左端观察。',
        subs: [
          {
            q: '1. 把多打了 20 筒空气的皮球放回左端后，天平会（ ）。',
            o: ['依然保持完全平衡', '向左端（皮球一侧）倾斜下沉', '向右端（绿豆一侧）倾斜下沉', '剧烈摇晃后停在水平位置'],
            a: '向左端（皮球一侧）倾斜下沉',
            e: '空气是有质量的，多打入 20 筒空气后皮球变重了，所以天平向皮球一端下沉。'
          },
          {
            q: '2. 如果在右端再加 12 颗绿豆天平重新平衡，说明打入的这 20 筒空气质量大约等于（ ）。',
            o: ['12 颗绿豆的质量', '20 颗绿豆的质量', '皮球本身的质量', '0 克'],
            a: '12 颗绿豆的质量',
            e: '新增的 12 颗绿豆刚好抵消了新增的 20 筒空气的质量。'
          },
          {
            q: '3. 生活中皮球能拍得高高弹起、注射器堵住管口活塞能被往下压，说明空气还具有（ ）的特点。',
            o: ['不能被压缩', '容易被压缩，压缩空气有弹性', '没有质量', '是液体'],
            a: '容易被压缩，压缩空气有弹性',
            e: '空气微粒之间间隙大，容易被压缩，且压缩后的空气具有弹性。'
          }
        ]
      },
      {
        id: 'sp_sc_6',
        title: '科学实验六：校园天气观测站（风向/气温/降水）',
        tag: '天气单元 · 期末综合实验',
        passage: '【观测情境】气象小组同学在校园观测当天天气：看到操场红旗向正东方飘扬，自制风向标箭头指向正西方；随后准备测量校园气温和降水量。',
        subs: [
          {
            q: '1. 操场红旗向【东】飘、风向标箭头指向【西】，此时刮的是（ ）。',
            o: ['东风', '西风', '南风', '北风'],
            a: '西风',
            e: '风向是指风吹来的方向！风从西边吹来把红旗吹向东边，风向标箭头也迎风指向风来的方向（西），所以是西风。'
          },
          {
            q: '2. 测量校园空气温度时，气温计应该悬挂在（ ）。',
            o: ['操场太阳直射的空地上', '室外阴凉、通风、离地约 1.5 米处', '密闭的教室抽屉里', '空调出风口正下方'],
            a: '室外阴凉、通风、离地约 1.5 米处',
            e: '阳光直射会使气温计示数偏高，必须放在室外阴凉通风处才能测出真实气温。'
          },
          {
            q: '3. 下雨天用直筒雨量器测 24 小时降水量时，读数方法正确的是（ ）。',
            o: ['把雨量器倾斜倒着看', '把雨量器放水平桌面，视线与水面凹液面最低处平齐读数（单位毫米）', '用手举高仰视读数', '用普通漏斗形杯子也可以直接读厘米数'],
            a: '把雨量器放水平桌面，视线与水面凹液面最低处平齐读数（单位毫米）',
            e: '雨量器必须是直筒透明容器，平放后平视液面读数，降水量单位是毫米（mm）。'
          }
        ]
      }
    ]
  };

  // ===== 零基础汉语拼音 63 音全表（从 0 练起：单韵母 6 / 声母 23 / 复韵母 9 / 鼻韵母 9 / 整体认读 16）=====
  // 注意：speak 用于精准普通话朗读；homo 为 iPad/手机输入法听写同音汉字白名单（解决单音被转成汉字的问题 + 支持反向抓错音！）
  const CN_G0_GROUPS = [
    { id: 'single', name: '单韵母 (6)', items: [
      { id: 'py0_a',  sym: 'a',  tones: 'ā  á  ǎ  à',   speak: '啊', homo: '啊阿呵嗄腌锕阿姨大马', word: '阿姨、大马',   chant: '张大嘴巴 a a a（阿姨的阿）', tip: '嘴巴张到最大，舌头放平，声音响亮！' },
      { id: 'py0_o',  sym: 'o',  tones: 'ō  ó  ǒ  ò',   speak: '喔', homo: '喔哦噢嚄公鸡叫',       word: '公鸡喔喔叫', chant: '拢圆嘴巴 o o o（公鸡喔喔叫）', tip: '嘴唇收成一个小圆圈，不要扁！' },
      { id: 'py0_e',  sym: 'e',  tones: 'ē  é  ě  è',   speak: '鹅', homo: '鹅额俄饿恶厄鄂娥峨讹白鹅', word: '大白鹅',     chant: '扁扁嘴巴 e e e（大白鹅的鹅）', tip: '嘴角向两边裂开像微笑，舌头后缩！' },
      { id: 'py0_i',  sym: 'i',  tones: 'ī  í  ǐ  ì',   speak: '衣', homo: '衣一医依伊移姨宜仪椅以已乙意易亿义议艺衣服椅子', word: '衣服、椅子', chant: '牙齿对齐 i i i（衣服的衣）', tip: '上下牙齿轻轻对齐，嘴角拉扁；标调时要把上面的点去掉！' },
      { id: 'py0_u',  sym: 'u',  tones: 'ū  ú  ǔ  ù',   speak: '乌', homo: '乌屋污呜无吴吾五午武舞雾物务误悟乌鸦小兔', word: '乌鸦、小兔', chant: '嘴巴突出 u u u（乌鸦的乌）', tip: '嘴唇向前撮成很小的圆孔！' },
      { id: 'py0_v',  sym: 'ü',  tones: 'ǖ  ǘ  ǚ  ǜ',   speak: '迂', homo: '迂淤鱼于余愚雨语羽宇玉育遇郁预域小鱼下雨', word: '小鱼、下雨', chant: '嘴吹口哨 ü ü ü（小鱼的鱼）', tip: '撮圆嘴唇像吹笛子一样发“鱼”的一声！' }
    ]},
    { id: 'initial', name: '声母 (23)', items: [
      { id: 'py0_b',  sym: 'b',  tones: 'bā  bá  bǎ  bà', speak: '波', homo: '波播拨玻脖博伯驳薄爸八拔把吧巴芭广播爸爸', word: '爸爸、广播', chant: '右下半圆 b b b（听广播）', tip: '注意分清 b 和 d：b 的大肚子朝右！双唇闭紧再轻放开，不送气。' },
      { id: 'py0_p',  sym: 'p',  tones: 'pā  pá  pǎ  pà', speak: '坡', homo: '坡泼颇婆破迫魄怕爬趴帕拍皮爬坡皮球', word: '爬坡、皮球', chant: '右上半圆 p p p（爬山坡）', tip: '注意分清 p 和 q：p 的脑袋朝右！双唇用力向外吹气。' },
      { id: 'py0_m',  sym: 'm',  tones: 'mā  má  mǎ  mà', speak: '摸', homo: '摸模摩磨魔抹末莫墨默妈麻马骂妈妈小马', word: '妈妈、小马', chant: '两个门洞 m m m（摸一摸）', tip: '双唇闭紧，声音从鼻子里出来。' },
      { id: 'py0_f',  sym: 'f',  tones: 'fā  fá  fǎ  fà', speak: '佛', homo: '佛否发伐法发飞肥菲福服大佛飞机', word: '大佛、飞机', chant: '一根拐棍 f f f（大佛的佛）', tip: '上牙轻轻咬住下嘴唇再吹气，别和 h 混淆！' },
      { id: 'py0_d',  sym: 'd',  tones: 'dā  dá  dǎ  dà', speak: '得', homo: '得的德地大打搭达答弟底敌大鼓弟弟', word: '大鼓、弟弟', chant: '左下半圆 d d d（马蹄声）', tip: '注意分清 d 和 b：d 的大肚子朝左！舌尖抵上牙床轻放，不送气。' },
      { id: 'py0_t',  sym: 't',  tones: 'tā  tá  tǎ  tà', speak: '特', homo: '特他她它塔踏踢提题兔兔子踢球', word: '兔子、踢球', chant: '伞柄朝下 t t t（小雨伞）', tip: '舌尖用力弹出气流，和 d 比一比谁的气流强！' },
      { id: 'py0_n',  sym: 'n',  tones: 'nā  ná  nǎ  nà', speak: '呢', homo: '呢那哪拿纳娜奶牛奶奶牛奶', word: '奶奶、牛奶', chant: '一个门洞 n n n（鼻音呢）', tip: 'n 是鼻音，读的时候捏住鼻子会读不出来，和 l 区分开！' },
      { id: 'py0_l',  sym: 'l',  tones: 'lā  lá  lǎ  là', speak: '勒', homo: '勒乐了拉辣啦腊蓝来老快乐萝卜', word: '快乐、萝卜', chant: '一根小棍 l l l（快乐的乐）', tip: 'l 是边音，气流从舌头两边出来，鼻子不震动！' },
      { id: 'py0_g',  sym: 'g',  tones: 'gā  gá  gǎ  gà', speak: '哥', homo: '哥哥歌鸽割格革葛个各白鸽哥哥', word: '哥哥、白鸽', chant: '9 字加弯 g g g（小白鸽）', tip: '舌根抬起抵住软腭，轻声放开不送气。' },
      { id: 'py0_k',  sym: 'k',  tones: 'kā  ká  kǎ  kà', speak: '科', homo: '科棵颗咳壳可渴克客课刻蝌蚪科学', word: '蝌蚪、科学', chant: '小鸡出壳 k k k（小蝌蚪）', tip: '舌根抬起用力向外吐气，比 g 气流强！' },
      { id: 'py0_h',  sym: 'h',  tones: 'hā  há  hǎ  hà', speak: '喝', homo: '喝呵河禾合何荷核和贺赫哈喝水荷花', word: '喝水、荷花', chant: '一把椅子 h h h（喝口水）', tip: '舌根抬起呼气，不要咬嘴唇（咬嘴唇就变成 f 了）。' },
      { id: 'py0_j',  sym: 'j',  tones: 'jī  jí  jǐ  jì', speak: '基', homo: '基机鸡积击激及吉级急极几己挤记计季技既寄小鸡积木', word: '小鸡、积木', chant: '竖弯加点 j j j（小公鸡）', tip: '舌面贴近硬腭，轻声发“鸡”；见到 ü 要去掉两点！' },
      { id: 'py0_q',  sym: 'q',  tones: 'qī  qí  qǐ  qì', speak: '欺', homo: '欺七妻期漆齐奇其旗棋起企启气汽器弃气球七个', word: '气球、七个', chant: '左上半圆 q q q（大气球）', tip: '注意分清 q 和 p：q 的圆圈在左上方！向外送气。' },
      { id: 'py0_x',  sym: 'x',  tones: 'xī  xí  xǐ  xì', speak: '希', homo: '希西吸稀惜夕息习席袭洗喜系细戏西瓜喜欢', word: '西瓜、喜欢', chant: '一个大叉 x x x（切西瓜）', tip: '嘴角微展，舌面轻擦硬腭发“西”。' },
      { id: 'py0_zh', sym: 'zh', tones: 'zhā zhá zhǎ zhà', speak: '知', homo: '知之只织枝汁肢直值植职执止纸指旨址至志治制质智置织布竹子', word: '织布、竹子', chant: 'z 加椅子 zh zh zh（织毛衣）', tip: '翘舌音！舌尖向上翘起顶住硬腭前部。' },
      { id: 'py0_ch', sym: 'ch', tones: 'chā chá chǎ chà', speak: '吃', homo: '吃痴池驰迟持齿尺耻赤斥翅吃饭长城', word: '吃饭、长城', chant: 'c 加椅子 ch ch ch（吃苹果）', tip: '翘舌音 + 用力送气！' },
      { id: 'py0_sh', sym: 'sh', tones: 'shā shá shǎ shà', speak: '诗', homo: '诗师狮施失湿十石时实识食拾史使始驶矢士世市事式试视室饰势狮子老师', word: '狮子、老师', chant: 's 加椅子 sh sh sh（大狮子）', tip: '翘舌音！舌尖翘起，气流从缝隙摩擦而出。' },
      { id: 'py0_r',  sym: 'r',  tones: 'rā  rá  rǎ  rà', speak: '日', homo: '日热人仁认日出热水', word: '日出、热水', chant: '一轮红日 r r r（小幼苗）', tip: '翘舌浊音，舌尖翘起发“日”的轻短音。' },
      { id: 'py0_z',  sym: 'z',  tones: 'zā  zá  zǎ  zà', speak: '资', homo: '资姿咨滋子紫仔籽字自写字早上', word: '写字、早上', chant: '像个 2 字 z z z（写生字）', tip: '平舌音！舌尖平伸抵住上门牙背后，不要翘舌。' },
      { id: 'py0_c',  sym: 'c',  tones: 'cā  cá  cǎ  cà', speak: '雌', homo: '雌词辞瓷慈磁此刺次赐刺猬草地', word: '刺猬、草地', chant: '半个圆圈 c c c（小刺猬）', tip: '平舌音 + 用力送气！' },
      { id: 'py0_s',  sym: 's',  tones: 'sā  sá  sǎ  sà', speak: '思', homo: '思丝司私斯撕死四寺似饲肆吐丝三只', word: '吐丝、三只', chant: '半个 8 字 s s s（蚕吐丝）', tip: '平舌音！舌尖平伸靠近门牙，气流轻擦而出。' },
      { id: 'py0_y',  sym: 'y',  tones: 'yā  yá  yǎ  yà', speak: '衣', homo: '衣一医依移姨椅以意易义呀鸭牙芽雅亚衣服爷爷', word: '衣服、爷爷', chant: '树杈像 y y y（大树杈）', tip: '大 y 和小 i 读音相近，但 y 是声母读得轻短。' },
      { id: 'py0_w',  sym: 'w',  tones: 'wā  wá  wǎ  wà', speak: '乌', homo: '乌屋无吴五午舞雾物哇蛙娃瓦袜乌鸦青蛙', word: '乌鸦、青蛙', chant: '屋顶像 w w w（小房屋）', tip: '大 w 和小 u 读音相近，但 w 是声母读得轻短。' }
    ]},
    { id: 'compound', name: '复韵母 (9)', items: [
      { id: 'py0_ai', sym: 'ai', tones: 'āi  ái  ǎi  ài', speak: '哀', homo: '哀挨埃唉哎癌皑矮蔼爱艾碍隘白菜可爱', word: '白菜、可爱', chant: 'a 和 i 手拉手 ai ai ai（挨在一起）', tip: '先张大嘴发 a，迅速滑向扁嘴 i，一口气连起来读！' },
      { id: 'py0_ei', sym: 'ei', tones: 'ēi  éi  ěi  èi', speak: '诶', homo: '诶欸哎杯北背被飞肥非美每妹梅水杯妹妹', word: '水杯、妹妹', chant: 'e 和 i 手拉手 ei ei ei（水杯的杯）', tip: '先发 e 再快速滑向 i；注意 e 在前是 ei，i 在前是 ie！' },
      { id: 'py0_ui', sym: 'ui', tones: 'uī  uí  uǐ  uì', speak: '威', homo: '威微危巍围违维唯伟尾伪委纬卫位为未味胃慰围巾喝水', word: '围巾、喝水', chant: 'u 和 i 手拉手 ui ui ui（戴围巾）', tip: '圆嘴 u 滑向 ei，声调标在后面的 i 上！别和 iu 弄混！' },
      { id: 'py0_ao', sym: 'ao', tones: 'āo  áo  ǎo  ào', speak: '凹', homo: '凹熬敖嗷翱袄奥傲澳懊棉袄小猫', word: '棉袄、小猫', chant: 'a 和 o 手拉手 ao ao ao（穿棉袄）', tip: '先张大嘴发 a，嘴唇迅速收圆滑向 o，听起来像“熬/袄”！' },
      { id: 'py0_ou', sym: 'ou', tones: 'ōu  óu  ǒu  òu', speak: '欧', homo: '欧鸥殴区偶藕呕沤海鸥莲藕', word: '海鸥、莲藕', chant: 'o 和 u 手拉手 ou ou ou（小海鸥）', tip: '圆嘴 o 滑向更圆更小的 u，嘴唇越收越圆！' },
      { id: 'py0_iu', sym: 'iu', tones: 'iū  iú  iǔ  iù', speak: '优', homo: '优忧悠幽由游油邮尤犹友有又右幼柚诱游泳皮球', word: '游泳、皮球', chant: 'i 和 u 手拉手 iu iu iu（去游泳）', tip: '扁嘴 i 快速滑向 ou，声调标在后面的 u 上！口诀：i u 并列标在后。' },
      { id: 'py0_ie', sym: 'ie', tones: 'iē  ié  iě  iè', speak: '耶', homo: '耶椰爷也野冶夜叶业页液曳爷爷树叶', word: '爷爷、树叶', chant: 'i 和 e 手拉手 ie ie ie（一片树叶）', tip: '扁嘴 i 滑向 ê（耶），注意区分 ei 和 ie 的字母顺序！' },
      { id: 'py0_ve', sym: 'üe', tones: 'üē  üé  üě  üè', speak: '约', homo: '约曰月乐岳悦阅跃越粤月亮喜鹊', word: '月亮、喜鹊', chant: 'ü 和 e 手拉手 üe üe üe（弯弯月亮）', tip: '撮圆嘴 ü 滑向 ê（约），遇到 j q x y 时去掉两点！' },
      { id: 'py0_er', sym: 'er', tones: 'ēr  ér  ěr  èr', speak: '而', homo: '而儿耳尔饵二贰耳朵一二三', word: '耳朵、一二三', chant: '特殊韵母 er er er（小耳朵）', tip: '发 e 的同时把舌尖向上卷起来，它是独立韵母不和声母拼！' }
    ]},
    { id: 'nasal', name: '鼻韵母 (9)', items: [
      { id: 'py0_an',  sym: 'an',  tones: 'ān  án  ǎn  àn',     speak: '安', homo: '安鞍氨俺按案暗岸黯天安门高山', word: '天安门、高山', chant: '前鼻音 an an an（天安门）', tip: '先发 a，舌尖立刻顶住上齿龈收尾，不要读成 ang！' },
      { id: 'py0_en',  sym: 'en',  tones: 'ēn  én  ěn  èn',     speak: '恩', homo: '恩嗯摁门们认真大门', word: '大门、认真',   chant: '前鼻音 en en en（摁门铃）', tip: '先发 e，舌尖抵住上齿龈收尾。' },
      { id: 'py0_in',  sym: 'in',  tones: 'īn  ín  ǐn  ìn',     speak: '音', homo: '音因阴殷银吟引饮隐印荫音乐树林', word: '音乐、树林',   chant: '前鼻音 in in in（听音乐）', tip: '先发 i，舌尖轻顶上齿龈，声音靠前！' },
      { id: 'py0_un',  sym: 'un',  tones: 'ūn  ún  ǔn  ùn',     speak: '温', homo: '温瘟文闻纹蚊稳吻问温度春天', word: '温度、春天',   chant: '前鼻音 un un un（温暖太阳）', tip: 'u 滑向 en，舌尖抵上齿龈收尾。' },
      { id: 'py0_vn',  sym: 'ün',  tones: 'ǖn  ǘn  ǚn  ǜn',     speak: '晕', homo: '晕云匀耘允陨运韵孕蕴白云军舰', word: '白云、军舰',   chant: '前鼻音 ün ün ün（朵朵白云）', tip: '撮圆嘴发 ü，接前鼻音 n！' },
      { id: 'py0_ang', sym: 'ang', tones: 'āng áng ǎng àng',    speak: '昂', homo: '昂肮盎太阳山羊', word: '太阳、山羊',   chant: '后鼻音 ang ang ang（昂首挺胸）', tip: '嘴巴张大发 a，舌根往后抬起，鼻腔共鸣响亮！' },
      { id: 'py0_eng', sym: 'eng', tones: 'ēng éng ěng èng',    speak: '哼', homo: '哼风峰灯登大风台灯', word: '大风、台灯',   chant: '后鼻音 eng eng eng（刮大风）', tip: '舌根往后抬起收尾，比 en 更浑厚！' },
      { id: 'py0_ing', sym: 'ing', tones: 'īng íng ǐng ìng',    speak: '英', homo: '英鹰应婴樱迎营赢莹盈影颖硬映星星老鹰', word: '星星、老鹰',   chant: '后鼻音 ing ing ing（满天星星）', tip: '先发 i，舌根往后抬发 ng，别读成前鼻音 in！' },
      { id: 'py0_ong', sym: 'ong', tones: 'ōng óng ǒng òng',    speak: '翁', homo: '翁嗡红龙东冬中钟红色闹钟', word: '红色、闹钟',   chant: '后鼻音 ong ong ong（小闹钟）', tip: '圆嘴发 o，接后鼻音 ng，声音圆润响亮！' }
    ]},
    { id: 'whole', name: '整体认读 (16)', items: [
      { id: 'py0_zhi',  sym: 'zhi',  tones: 'zhī zhí zhǐ zhì', speak: '知', homo: '知之只织枝汁直值植职止纸指至志治制质智知识树枝', word: '知识、树枝', chant: '整体认读 zhi（不用拼直接读）', tip: '翘舌整体认读，直接读“知”，不要拆成 zh-i 去拼！' },
      { id: 'py0_chi',  sym: 'chi',  tones: 'chī chí chǐ chì', speak: '吃', homo: '吃痴池驰迟持齿尺耻赤斥翅吃饭池塘', word: '吃饭、池塘', chant: '整体认读 chi（不用拼直接读）', tip: '翘舌送气，直接读“吃”！' },
      { id: 'py0_shi',  sym: 'shi',  tones: 'shī shí shǐ shì', speak: '诗', homo: '诗师狮施失湿十石时实识食史使始士世市事式试视室狮子老师', word: '狮子、老师', chant: '整体认读 shi（不用拼直接读）', tip: '翘舌整体认读，直接读“诗”！' },
      { id: 'py0_ri',   sym: 'ri',   tones: 'rì',              speak: '日', homo: '日日出节日', word: '日出、节日', chant: '整体认读 ri（一轮红日）',     tip: '翘舌整体认读，直接读“日”！' },
      { id: 'py0_zi',   sym: 'zi',   tones: 'zī  zí  zǐ  zì',  speak: '资', homo: '资姿咨滋子紫仔籽字自写字紫色', word: '写字、紫色', chant: '整体认读 zi（平舌直接读）',   tip: '平舌音，直接读“资”！' },
      { id: 'py0_ci',   sym: 'ci',   tones: 'cī  cí  cǐ  cì',  speak: '雌', homo: '雌词辞瓷慈磁此刺次赐刺猬词语', word: '刺猬、词语', chant: '整体认读 ci（平舌送气读）',   tip: '平舌送气，直接读“雌”！' },
      { id: 'py0_si',   sym: 'si',   tones: 'sī  sí  sǐ  sì',  speak: '思', homo: '思丝司私斯撕死四寺似饲丝瓜四个', word: '丝瓜、四个', chant: '整体认读 si（平舌直接读）',   tip: '平舌音，直接读“思”！' },
      { id: 'py0_yi',   sym: 'yi',   tones: 'yī  yí  yǐ  yì',  speak: '衣', homo: '衣一医依移姨宜椅以已意易亿义一二衣服', word: '一二、衣服', chant: '整体认读 yi（一件衣服）',     tip: '直接读“衣”！' },
      { id: 'py0_wu',   sym: 'wu',   tones: 'wū  wú  wǔ  wù',  speak: '乌', homo: '乌屋污呜无吴吾五午武舞雾物务误乌鸦五个', word: '乌鸦、五个', chant: '整体认读 wu（一只乌鸦）',     tip: '直接读“乌”！' },
      { id: 'py0_yu',   sym: 'yu',   tones: 'yū  yú  yǔ  yù',  speak: '迂', homo: '迂淤鱼于余愚雨语羽宇玉育遇郁预小鱼下雨', word: '小鱼、下雨', chant: '整体认读 yu（小鱼吐泡）',     tip: '小 ü 见大 y 去掉两点，直接读“迂/鱼”！' },
      { id: 'py0_ye',   sym: 'ye',   tones: 'yē  yé  yě  yè',  speak: '耶', homo: '耶椰爷也野冶夜叶业页液爷爷树叶', word: '爷爷、树叶', chant: '整体认读 ye（绿绿树叶）',     tip: '直接读“耶/爷”！' },
      { id: 'py0_yue',  sym: 'yue',  tones: 'yuē yuě yuè',     speak: '约', homo: '约曰月乐岳悦阅跃越月亮音乐', word: '月亮、音乐', chant: '整体认读 yue（弯弯月亮）',    tip: '直接读“约/月”！' },
      { id: 'py0_yuan', sym: 'yuan', tones: 'yuān yuán yuǎn yuàn', speak: '冤', homo: '冤渊鸳元园员原圆源援远院愿怨圆圈花园', word: '圆圈、花园', chant: '整体认读 yuan（圆圆太阳）', tip: '直接读“冤/圆”！' },
      { id: 'py0_yin',  sym: 'yin',  tones: 'yīn yín yǐn yìn', speak: '音', homo: '音因阴殷银吟引饮隐印荫音乐声音', word: '音乐、声音', chant: '整体认读 yin（美妙音乐）',    tip: '前鼻音，直接读“音”！' },
      { id: 'py0_yun',  sym: 'yun',  tones: 'yūn yún yǔn yùn', speak: '晕', homo: '晕云匀耘允陨运韵孕蕴白云运动', word: '白云、运动', chant: '整体认读 yun（蓝天白云）',    tip: '前鼻音，直接读“晕/云”！' },
      { id: 'py0_ying', sym: 'ying', tones: 'yīng yíng yǐng yìng', speak: '英', homo: '英鹰应婴樱迎营赢莹盈影颖硬映英雄老鹰', word: '英雄、老鹰', chant: '整体认读 ying（展翅老鹰）', tip: '后鼻音，直接读“英”！' }
    ]}
  ];

  // ===== 一年级拼音基础攻坚库（16 组：四声调 / 易混声母 / 复韵母 / 前后鼻韵母 / 整体认读 / 三拼，每日精选 6 组轮换）=====
  const CN_G1_PINYIN_BANK = [
    { id: 'sp_g1_1',  tag: '四声调 · bā bá bǎ bà', pinyin: 'bā  bá  bǎ  bà · bà ba bá luó bo，bā bǎ dà sǎo bǎ', text: '爸爸拔萝卜，八把大扫把。', tip: '四声口诀：一声平（bā）、二声扬（bá）、三声拐弯（bǎ）、四声降（bà）！' },
    { id: 'sp_g1_2',  tag: '四声调 · mā má mǎ mà', pinyin: 'mā  má  mǎ  mà · mā ma qí xiǎo mǎ，bù pà fēng hé yǔ', text: '妈妈骑小马，不怕风和雨。', tip: '重点练三声“马 mǎ”，先降后升读饱满！' },
    { id: 'sp_g1_3',  tag: '易混声母 · b / p',    pinyin: 'bō pō · bái tù pāi pí qiú，pǎo bù bǐ yī bǐ', text: '白兔拍皮球，跑步比一比。', tip: 'b 不送气（白、比），p 用力送气（拍、皮、跑），把手放嘴前感受气流！' },
    { id: 'sp_g1_4',  tag: '易混声母 · d / t',    pinyin: 'dē tē · dà xiàng tī pí qiú，tù zi dǎ dà gǔ', text: '大象踢皮球，兔子打大鼓。', tip: 'd 不送气（大、打），t 用力送气（踢、兔），舌尖轻弹上齿龈！' },
    { id: 'sp_g1_5',  tag: '易混声母 · n / l',    pinyin: 'nē lē · nǎi nai lā lái lǎo huáng niú，niú nǎi zhēn hǎo hē', text: '奶奶拉来老黄牛，牛奶真好喝。', tip: 'n 是鼻音（奶、牛），鼻子会微微震动；l 是边音（拉、来、老），气流从舌头两边出来！' },
    { id: 'sp_g1_6',  tag: '易混声母 · f / h',    pinyin: 'fō hē · fēng er chuī huā duǒ，hú dié fēi guò hé', text: '风儿吹花朵，蝴蝶飞过河。', tip: 'f 上齿轻咬下唇（风、飞），h 舌根抬起呼气（花、蝴、河），千万别混！' },
    { id: 'sp_g1_7',  tag: '平舌音 · z c s',      pinyin: 'zī cī sī · zǎo shàng cǎo dì shàng，sān zhī xiǎo cì wei', text: '早上草地上，三只小刺猬。', tip: '平舌音 z c s 舌尖平伸抵住上门牙背后，不要翘舌！' },
    { id: 'sp_g1_8',  tag: '翘舌音 · zh ch sh r',  pinyin: 'zhī chī shī rì · rì chū zhào shān pō，zhú zi zhēn gāo dà', text: '日出照山坡，竹子真高大。', tip: '翘舌音 zh ch sh r 舌尖轻轻向上翘起顶住硬腭前部！' },
    { id: 'sp_g1_9',  tag: '复韵母 · ai ei ui',   pinyin: 'āi ēi uī · bái cài pèi wéi jīn，mèi mei huí jiā lái', text: '白菜配围巾，妹妹回家来。', tip: '复韵母要从前一个字母滑向后一个字母，口型自然变化，一口气连读！' },
    { id: 'sp_g1_10', tag: '复韵母 · ao ou iu',   pinyin: 'āo ōu iū · xiǎo hóu ài chī táo，liǔ shù xià dǎ qiú', text: '小猴爱吃桃，柳树下打球。', tip: '注意区分 ui 和 iu：iu 声调标在 u 上（liǔ / qiú），ui 声调标在 i 上（huí）！' },
    { id: 'sp_g1_11', tag: '复韵母 · ie üe er',   pinyin: 'iē üē ér · yé ye kàn yuè liang，ěr duo tīng ér gē', text: '爷爷看月亮，耳朵听儿歌。', tip: 'er 是特殊卷舌韵母，不和声母相拼；üe 遇 y 去掉两点写成 yuè！' },
    { id: 'sp_g1_12', tag: '前鼻韵母 · an en in', pinyin: 'ān ēn īn · lán tiān bái yún xià，sēn lín zhēn ān jìng', text: '蓝天白云下，森林真安静。', tip: '前鼻音 -n 结束时舌尖要轻轻顶住上齿龈，声音靠前清亮！' },
    { id: 'sp_g1_13', tag: '后鼻韵母 · ang eng ing ong', pinyin: 'āng ēng īng ōng · tīng fēng kàn xīng xing，dōng fāng hóng tài yáng', text: '听风看星星，东方红太阳。', tip: '后鼻音 -ng 结束时舌根往后抬，鼻腔共鸣浑厚！' },
    { id: 'sp_g1_14', tag: 'j q x 碰 ü 去两点',    pinyin: 'jū qū xū · xiǎo jú huā kāi le，qù kàn xiǎo jīn yú', text: '小菊花开了，去看小金鱼。', tip: '口诀：小 ü 见到 j q x y，擦掉眼泪笑嘻嘻（写成 ju qu xu yu，仍读 ü）！' },
    { id: 'sp_g1_15', tag: '三拼音节 · guā kuā huā', pinyin: 'guā kuā huā · dà xī guā zhēn tián，hóng huā duǒ duǒ kāi', text: '大西瓜真甜，红花朵朵开。', tip: '三拼连读口诀：声轻介快韵母响，三音连读很顺当（g-u-ā → guā）！' },
    { id: 'sp_g1_16', tag: '整体认读音节',         pinyin: 'yī wǔ yǔ yè yuán · yī zhī wū yā fēi，yǔ hòu shù yè yuán', text: '一只乌鸦飞，雨后树叶圆。', tip: '整体认读音节不用拼，直接一口气整体读出（yi wu yu ye yue yuan）！' }
  ];

  // ===== 三年级语文拼音进阶库（18 组三上必考多音字 / 平翘舌 / 前后鼻音 / 易错绕口令，每日精选 6 组轮换）=====
  const CN_PINYIN_BANK = [
    { id: 'sp_py_1',  tag: '多音字 · 假',   pinyin: 'fàng jià qī jiān，bù néng jiǎ zhuāng rèn zhēn dú shū', text: '放假期间，不能假装认真读书。', tip: '“放假”读 jià（四声），“假装”读 jiǎ（三声）；注意“认真 rèn zhēn”都是前鼻音！' },
    { id: 'sp_py_2',  tag: '多音字 · 答',   pinyin: 'tā dā ying bāng máng，bìng rèn zhēn huí dá le wèn tí', text: '他答应帮忙，并认真回答了问题。', tip: '“答应”读 dā（一声），“回答”读 dá（二声），注意声调区别！' },
    { id: 'sp_py_3',  tag: '多音字 · 挑',   pinyin: 'yé ye tiāo zhe dàn zi，wǒ men yǒng gǎn yíng jiē tiǎo zhàn', text: '爷爷挑着担子，我们勇敢迎接挑战。', tip: '“挑担子”读 tiāo（一声），“挑战”读 tiǎo（三声）；“担子”读 dàn（四声）！' },
    { id: 'sp_py_4',  tag: '多音字 · 中',   pinyin: 'zhè zhī jiàn zhèng zhòng bǎ xīn zhōng jiān', text: '这支箭正中靶心中间。', tip: '“正中（打中）”读 zhòng（四声），“中间”读 zhōng（一声）！' },
    { id: 'sp_py_5',  tag: '多音字 · 处',   pinyin: 'dào chù dōu shì luò yè，qǐng jí shí chǔ lǐ gān jìng', text: '到处都是落叶，请及时处理干净。', tip: '“到处”读 chù（四声，名词），“处理”读 chǔ（三声，动词）！' },
    { id: 'sp_py_6',  tag: '多音字 · 几',   pinyin: 'zhuō shàng jǐ gè píng guǒ jī hū bèi chī guāng le', text: '桌上几个苹果几乎被吃光了。', tip: '“几个”读 jǐ（三声），“几乎”读 jī（一声）！' },
    { id: 'sp_py_7',  tag: '多音字 · 压',   pinyin: 'wū yán yā dī le，tā yà gēn méi zhù yì dào', text: '屋檐压低了，他压根没注意到。', tip: '“压低”读 yā（一声），“压根”读 yà（四声）！' },
    { id: 'sp_py_8',  tag: '多音字 · 骨',   pinyin: 'xiǎo gǒu kěn zhe gǔ tou，huā gū duo zhèng yào kāi fàng', text: '小狗啃着骨头，花骨朵正要开放。', tip: '“骨头”读 gǔ（三声），“花骨朵”读 gū（一声）！' },
    { id: 'sp_py_9',  tag: '平翘舌攻坚',   pinyin: 'zǎo chén de cǎo cóng lǐ，zhī zhū zhèng zài zhī wǎng', text: '早晨的草丛里，蜘蛛正在织网。', tip: '平舌 z/c（早、草、丛、在）与翘舌 zh/ch（晨、蜘、蛛、正、织）分清楚！' },
    { id: 'sp_py_10', tag: '平翘舌绕口令', pinyin: 'sì shí sì zhī shí shī zi，bù shì sì shí sì zhī sǐ shī zi', text: '四十四只石狮子，不是四十四只死狮子。', tip: '经典平翘舌考验：“四 sì / 死 sǐ”平舌，“十 shí / 只 zhī / 石 shí / 狮 shī”翘舌！' },
    { id: 'sp_py_11', tag: '前后鼻音',     pinyin: 'qīng chén de jīng yíng lù zhū，zài ān jìng de lín jiān shǎn liàng', text: '清晨的晶莹露珠，在安静的林间闪亮。', tip: '后鼻音 ing（清、晶、莹、静）要舌根抬起，前鼻音 in/en（晨、安、林）舌尖抵上齿龈！' },
    { id: 'sp_py_12', tag: '前后鼻音',     pinyin: 'rèn zhēn tīng jiǎng néng zēng zhǎng zhī shi，zhēn zhèng biàn cōng ming', text: '认真听讲能增长知识，真正变聪明。', tip: '注意“认真 rèn zhēn / 真正 zhēn zhèng”前后鼻音切换，“聪明 cōng ming”轻声！' },
    { id: 'sp_py_13', tag: '多音字 · 兴',   pinyin: 'tīng dào zhè ge xīng fèn de xiāo xi，dà jiā gāo xìng jí le', text: '听到这个兴奋的消息，大家高兴极了。', tip: '“兴奋”读 xīng（一声），“高兴”读 xìng（四声）！' },
    { id: 'sp_py_14', tag: '多音字 · 舍',   pinyin: 'zài sù shè lǐ，wǒ shě bu dé lí kāi hǎo péng you', text: '在宿舍里，我舍不得离开好朋友。', tip: '“宿舍”读 shè（四声，房屋），“舍不得”读 shě（三声，放弃）！' },
    { id: 'sp_py_15', tag: '多音字 · 磨',   pinyin: 'shí mò màn màn zhuàn dòng，bǎ mài zi mó chéng le miàn fěn', text: '石磨慢慢转动，把麦子磨成了面粉。', tip: '“石磨”读 mò（四声，工具），“磨成”读 mó（二声，动词）！' },
    { id: 'sp_py_16', tag: '多音字 · 参',   pinyin: 'hǎi dǐ de hǎi shēn zhēn qí tè，wǒ xiǎng cān guān hǎi yáng guǎn', text: '海底的海参真奇特，我想参观海洋馆。', tip: '“海参”读 shēn（一声），“参观”读 cān（一声）！' },
    { id: 'sp_py_17', tag: '多音字 · 调',   pinyin: 'lǎo shī diào dòng dà jiā de jī jí xìng，tiáo zhěng le zuò wèi', text: '老师调动大家的积极性，调整了座位。', tip: '“调动”读 diào（四声），“调整”读 tiáo（二声）！' },
    { id: 'sp_py_18', tag: '文言韵律跟读', pinyin: 'qún ér xì yú tíng，yī ér dēng wèng，zú diē mò shuǐ zhōng', text: '群儿戏于庭，一儿登瓮，足跌没水中。', tip: '注意“没水中”的“没”读 mò（四声，淹没），不是 méi！' }
  ];

  // ===== 英语深度跟读库：每日固定组合为「4 句实用进阶中短句 + 1 句压轴挑战长句」（独立于地图基础复读，阶梯难度 + 高额赏金）=====
  const EN_DEEP_STD = [
    { id: 'sp_ens_1',  tag: 'Unit 1 · 交友进阶', text: 'Nice to meet you! Let us share our toys.', zh: '很高兴认识你！让我们一起分享玩具吧。', tip: 'Nice to meet you 连读自然；share toys 注意复数 -s 尾音！' },
    { id: 'sp_ens_2',  tag: 'Unit 1 · 互助表达', text: 'I smile and listen with care to my friends.', zh: '我微笑并用心倾听我的朋友们。', tip: 'smile 尾音 /l/ 舌尖抵上齿龈，with care 咬舌音 th 要清晰！' },
    { id: 'sp_ens_3',  tag: 'Unit 2 · 家庭介绍', text: 'This is my big family. I love my sister.', zh: '这是我的大家庭。我爱我的妹妹。', tip: 'This is 连读轻快；family 读三音节，重音在首音节！' },
    { id: 'sp_ens_4',  tag: 'Unit 2 · 家庭问答', text: 'Is that your cousin? Yes, we play together.', zh: '那是你的堂兄妹吗？是的，我们一起玩。', tip: '一般疑问句句尾升调 ↗，回答句尾降调 ↘！' },
    { id: 'sp_ens_5',  tag: 'Unit 3 · 动物特征', text: 'Look at the tall giraffe! It has a long neck.', zh: '看那只高高的长颈鹿！它有长长的脖子。', tip: 'giraffe 重音在第二音节；long neck 饱满重读！' },
    { id: 'sp_ens_6',  tag: 'Unit 3 · 宠物喜爱', text: 'Do you have a pet? Yes, I have a cute dog.', zh: '你有宠物吗？是的，我有一只可爱的小狗。', tip: 'Do you have 节奏轻快，cute 发长元音 /juː/！' },
    { id: 'sp_ens_7',  tag: 'Unit 4 · 植物需求', text: 'Plants need air, water, and warm sun to grow.', zh: '植物需要空气、水和温暖的阳光才能生长。', tip: 'Plants 尾音 /ts/ 清脆；列举 air, water 时微升调！' },
    { id: 'sp_ens_8',  tag: 'Unit 4 · 水果问答', text: 'Do you like fresh apples? Yes, I like grapes too.', zh: '你喜欢新鲜苹果吗？是的，我也喜欢葡萄。', tip: 'fresh apples 连读流畅；apples / grapes 复数尾音读清楚！' },
    { id: 'sp_ens_9',  tag: 'Unit 5 · 颜色魔法', text: 'Red and blue make purple. What colour do you like?', zh: '红配蓝变成紫色。你喜欢什么颜色？', tip: '特殊疑问句 What colour... 句尾用降调 ↘！' },
    { id: 'sp_ens_10', tag: 'Unit 5 · 色彩世界', text: 'Green can say go, and yellow can say be careful!', zh: '绿色表示通行，黄色表示小心！', tip: 'be careful 重音在 care，语气提醒感十足！' },
    { id: 'sp_ens_11', tag: 'Unit 6 · 生日祝福', text: 'Happy birthday, Sam! How old are you today?', zh: '山姆生日快乐！你今天几岁啦？', tip: 'birthday 咬舌音 th 别读成 s；How old are you 连读自然！' },
    { id: 'sp_ens_12', tag: 'Unit 6 · 超市购物', text: 'I have ten yuan. Let us buy six red apples.', zh: '我有十元钱。我们去买六个红苹果吧。', tip: 'ten yuan / six red apples 数字清晰重读！' },
    { id: 'sp_ens_13', tag: '校园日常',          text: 'I am in Class Two, Grade Three. I love English!', zh: '我在三年级二班。我爱英语！', tip: 'Class Two, Grade Three 专有名词重读清晰！' },
    { id: 'sp_ens_14', tag: '动物园见闻',        text: 'The panda is black and white. It is so cute!', zh: '大熊猫是黑白相间的。它太可爱了！', tip: 'black and white 中 and 轻读成 /ən/，节奏更地道！' },
    { id: 'sp_ens_15', tag: '自然爱护',          text: 'We can water the flowers and plant new trees.', zh: '我们可以给花浇水、种新树。', tip: 'flowers 和 trees 复数尾音读出来，语气温柔！' },
    { id: 'sp_ens_16', tag: '周末天气',          text: 'It is sunny and warm today. Let us go outside!', zh: '今天阳光温暖。我们去外面玩吧！', tip: 'sunny and warm 语调明快，go outside 连读流畅！' }
  ];

  // 每天只放 1 句作为「🔥 今日挑战长句」（赏金更高 +0.15 分！）
  const EN_DEEP_CHALLENGE = [
    { id: 'sp_enc_1', isChallenge: true, tag: '🔥 挑战长句 · 动物园', text: 'It is sunny and warm this weekend, so my family will go to the zoo to see pandas and elephants.', zh: '这个周末阳光温暖，所以我们全家要去动物园看大熊猫和大象。', tip: '今日唯一挑战长句！在 weekend 后自然换气，elephants 三音节读清楚！' },
    { id: 'sp_enc_2', isChallenge: true, tag: '🔥 挑战长句 · 大家庭', text: 'Look at my big family photo! I have a brother, a baby sister, two cousins, and a kind uncle.', zh: '看我的大家庭照片！我有一个哥哥、一个小妹妹、两个堂兄妹和一位慈祥的叔叔。', tip: '今日唯一挑战长句！逗号处略停顿，an / a 与后面词自然连读！' },
    { id: 'sp_enc_3', isChallenge: true, tag: '🔥 挑战长句 · 果园',   text: 'Do you like fresh apples and sweet grapes? Not really, I like fresh bananas and juicy oranges best.', zh: '你喜欢新鲜苹果和甜葡萄吗？不太喜欢，我最喜欢新鲜香蕉和多汁橙子。', tip: '今日唯一挑战长句！oranges 读三音节，Not really 语气自然！' },
    { id: 'sp_enc_4', isChallenge: true, tag: '🔥 挑战长句 · 色彩',   text: 'Red can say no, green can say go, yellow can say be careful, and blue can say use again.', zh: '红色表示禁止，绿色表示通行，黄色表示小心，蓝色表示循环利用。', tip: '今日唯一挑战长句！四组排比节奏感强，no / go 押韵清脆！' },
    { id: 'sp_enc_5', isChallenge: true, tag: '🔥 挑战长句 · 绕口令', text: 'She sees six small sheep sleeping softly under the shiny green tree in the sunny spring morning.', zh: '在阳光明媚的春日清晨，她看见六只小绵羊在闪亮的绿树下轻柔熟睡。', tip: '今日终极绕口令挑战！区分 She/sheep/shiny（卷舌 sh）和 sees/six/small/sleeping（平舌 s）！' },
    { id: 'sp_enc_6', isChallenge: true, tag: '🔥 挑战长句 · 交友',   text: 'Hello! Nice to meet you. I smile, listen with care, and share my favourite toys with my new friends.', zh: '你好！很高兴认识你。我微笑、用心倾听，并和新朋友分享我最爱的玩具。', tip: '今日唯一挑战长句！短句间稍作停顿，大方自信地读完！' }
  ];

  let activeSub = 'chinese';
  let activeMode = { chinese: 'read', english: 'read' }; // 'read'=阅读理解大题, 'shadow'=深度跟读
  let cnShadowLevel = 'g0'; // 'g0'=零基础单音/韵母(a b d ao ai), 'g1'=一年级拼音拼读, 'g3'=三年级多音字/绕口令
  let g0GroupId = 'single'; // 'single' | 'initial' | 'compound' | 'nasal' | 'whole'
  let g0Idx = 0;
  let g0Quiz = null; // 听音辨音小测验状态 { target, opts, picked, ok, streak }
  let activeProb = null;
  let probAns = {};
  let probSubmitted = false;
  let shadowIdx = { cn_g1: 0, cn_g3: 0, english: 0 };
  let shadowAudioUrl = null;
  let lastView = null;

  function dateSeed(dateStr) {
    const s = String(dateStr || (window.Store ? Store.today() : '2026-12-19'));
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 100000;
    return h;
  }

  function ensureDaySpecial() {
    const day = Store.day();
    day.flags.specialDone = day.flags.specialDone || {};
    day.flags.specialRewarded = day.flags.specialRewarded || {};
    day.flags.specialTier = day.flags.specialTier || {}; // 0=未达标, 1=达标, 2=满分
    day.flags.specialShadowDone = day.flags.specialShadowDone || {}; // { id: { acc, tier, t } }
    day.flags.specialShadowRewarded = day.flags.specialShadowRewarded || {};
    return day.flags;
  }

  function getShadowKey(sub) {
    return sub === 'chinese' ? ('cn_' + cnShadowLevel) : 'english';
  }

  function getTodayShadowList(sub) {
    const seed = dateSeed(Store.today());
    if (sub === 'chinese') {
      if (cnShadowLevel === 'g0') return getG0Group().items;
      const src = cnShadowLevel === 'g1' ? CN_G1_PINYIN_BANK : CN_PINYIN_BANK;
      const count = 6;
      const s = seed + (cnShadowLevel === 'g1' ? 3 : 11);
      const out = [];
      for (let k = 0; k < count; k++) out.push(src[(s + k) % src.length]);
      return out;
    }
    // 英语：每天 4 句实用进阶中短句 + 1 句压轴挑战长句
    const out = [];
    const s1 = seed + 17;
    for (let k = 0; k < 4; k++) out.push(EN_DEEP_STD[(s1 + k) % EN_DEEP_STD.length]);
    out.push(EN_DEEP_CHALLENGE[seed % EN_DEEP_CHALLENGE.length]);
    return out;
  }

  function getTodayList(sub) {
    const list = BANK[sub] || [];
    if (sub === 'science') return list; // 科学不限每日 2 题，全部开放探究
    if (list.length <= 2) return list;
    const seed = dateSeed(Store.today()) + (sub === 'math' ? 3 : (sub === 'english' ? 5 : 0));
    const i1 = seed % list.length;
    const i2 = (i1 + 1) % list.length;
    return [list[i1], list[i2]];
  }

  function checkSubAnswer(sq, val) {
    if (sq.t === 'i') {
      const a = String(val || '').trim().replace(/\s+/g, '');
      const b = String(sq.a || '').trim().replace(/\s+/g, '');
      if (a === b) return true;
      // 容错：去掉末尾常见单位
      const stripped = a.replace(/(米|分米|厘米|毫米|元|本|人|辆|吨|颗|个|岁|天|只|块)$/g, '');
      return stripped === b;
    }
    return String(val || '') === String(sq.a || '');
  }

  function getShadowTierPts(isCn, item) {
    if (isCn) return [0.02, 0.05, 0.08];
    if (item && item.isChallenge) return [0.03, 0.08, 0.15];
    return [0.02, 0.05, 0.08];
  }

  function getG0Group() {
    return CN_G0_GROUPS.find(function (g) { return g.id === g0GroupId; }) || CN_G0_GROUPS[0];
  }

  /** 方案 A：63 音同音字白名单 + 易混音反向抓错评测引擎（专为 iPad 输入法听写优化！） */
  function evalG0Spoken(targetItem, spokenRaw) {
    const clean = String(spokenRaw || '').replace(/[\s，。！？、；：“”‘’（）()《》【】,.!?;:'"\-—…·]/g, '');
    const lower = clean.toLowerCase();
    if (!clean) return { ok: false, acc: 0, msg: '还没有听到声音哦，再读一次！' };
    // 1. 直接匹配拼音字母本身（如英文/拼音键盘直接打出 ao / ai / b）
    const symLow = String(targetItem.sym || '').toLowerCase();
    if (lower === symLow || (symLow.length >= 2 && lower.indexOf(symLow) !== -1)) {
      return { ok: true, acc: 95, msg: '✅ 识别到「' + clean + '」，读准了「' + targetItem.sym + '」！' };
    }
    // 2. 同音汉字白名单 & 例词精准匹配（如读 ao 被转成 凹/熬/袄/奥/棉袄 均判读准！）
    const allow = String(targetItem.homo || '') + String(targetItem.speak || '') + String(targetItem.word || '');
    for (let i = 0; i < clean.length; i++) {
      const ch = clean.charAt(i);
      if (/[\u4e00-\u9fa5]/.test(ch) && allow.indexOf(ch) !== -1) {
        return { ok: true, acc: 95, msg: '✅ 识别到同音字「' + ch + '」（原话：“' + clean + '”），读准了「' + targetItem.sym + '」！' };
      }
    }
    // 3. 反向抓易混错音：检查是否读成了本组或全表里其他易混拼音（如把 b 读成 d、把 ao 读成 ai）
    let confused = null;
    for (let gi = 0; gi < CN_G0_GROUPS.length && !confused; gi++) {
      const arr = CN_G0_GROUPS[gi].items;
      for (let ii = 0; ii < arr.length; ii++) {
        const other = arr[ii];
        if (other.id === targetItem.id) continue;
        const oAllow = String(other.homo || '') + String(other.speak || '');
        for (let k = 0; k < clean.length; k++) {
          const ch = clean.charAt(k);
          if (/[\u4e00-\u9fa5]/.test(ch) && oAllow.indexOf(ch) !== -1) {
            confused = { sym: other.sym, ch: ch };
            break;
          }
        }
        if (confused) break;
      }
    }
    if (confused) {
      return {
        ok: false,
        acc: 40,
        msg: '⚠️ 听起来像读成了「' + confused.sym + '」（识别到“' + confused.ch + '”），请再听一遍「' + targetItem.sym + '」原音，连读“' + targetItem.speak + '，' + targetItem.word.split('、')[0] + '”试试！'
      };
    }
    return {
      ok: false,
      acc: 50,
      msg: '⚠️ 机器听到“' + clean + '”，还不够准！建议连读「' + targetItem.speak + '，' + targetItem.word.split('、')[0] + '」（避免单字被输入法吞掉）再测一次！'
    };
  }

  function makeG0Quiz(grp) {
    const items = grp.items;
    const target = items[Math.floor(Math.random() * items.length)];
    const pool = items.filter(function (x) { return x.id !== target.id; });
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }
    const opts = [target].concat(pool.slice(0, 3));
    for (let i = opts.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = opts[i]; opts[i] = opts[j]; opts[j] = tmp;
    }
    return { target: target, opts: opts, picked: null, ok: false, spokenOk: false, spokenMsg: '', streak: (g0Quiz ? g0Quiz.streak : 0) };
  }

  function renderG0PinyinView(v, flags) {
    const grp = getG0Group();
    const items = grp.items;
    const doneMap = flags.specialShadowDone || {};
    if (g0Idx >= items.length) g0Idx = 0;
    const item = items[g0Idx];
    const doneCnt = items.filter(function (x) { return doneMap[x.id] && doneMap[x.id].acc >= 80; }).length;
    const prevRec = doneMap[item.id];
    const targetGoal = Math.min(items.length, 6);

    const groupBar = `
      <div class="row space" style="flex-wrap:wrap;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:8px 12px;margin-bottom:12px">
        <div class="row" style="flex-wrap:wrap">
          <span style="font-size:13px;font-weight:700;color:#475569;margin-right:8px">分类：</span>
          <select id="spG0GrpSel" style="padding:6px 10px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:14px;font-weight:700;background:#fff;color:#1e293b;margin-right:8px">
            ${CN_G0_GROUPS.map(function (g) {
              const gd = g.items.filter(function (x) { return doneMap[x.id] && doneMap[x.id].acc >= 80; }).length;
              return `<option value="${g.id}" ${g.id === g0GroupId ? 'selected' : ''}>${esc(g.name)} · 已读准 ${gd}/${g.items.length}</option>`;
            }).join('')}
          </select>
          <span class="pill ${doneCnt >= targetGoal ? 'green' : 'orange'}" style="font-size:12px">${doneCnt >= targetGoal ? '👑 本组已达标' : '读准 ' + doneCnt + '/' + targetGoal + ' 领组奖'}</span>
        </div>
        <button type="button" class="btn small ${g0Quiz ? 'ghost' : 'purple'}" id="spG0QuizToggle" onclick="window.SpecialTrain.toggleG0Quiz()">${g0Quiz ? '⬅ 返回点读卡' : '🎯 听音辨音'}</button>
      </div>`;

    if (g0Quiz) {
      const q = g0Quiz;
      return groupBar + `
        <div class="card" style="max-width:640px;margin:0 auto 12px;border-top:4px solid #7c3aed;text-align:center;padding:14px">
          <div class="row space" style="margin-bottom:8px">
            <span class="pill">🎯 听音辨音 · ${esc(grp.name)}</span>
            <span class="pill green">🔥 连对 ${q.streak} 题</span>
          </div>
          <div class="row" style="justify-content:center;margin-bottom:10px">
            <button type="button" class="btn small green" id="spG0QuizPlay" style="margin-right:8px">🔊 听单音</button>
            <button type="button" class="btn small ghost" id="spG0QuizPlayWord">🗣️ 听例词</button>
          </div>
          <div style="text-align:center;max-width:460px;margin:0 auto 10px">
            ${q.opts.map(function (opt) {
              let bg = '#ffffff';
              let bd = '#cbd5e1';
              if (q.picked) {
                if (opt.id === q.target.id) { bg = '#dcfce7'; bd = '#16a34a'; }
                else if (opt.id === q.picked) { bg = '#fee2e2'; bd = '#dc2626'; }
              }
              return `<button type="button" data-g0pick="${opt.id}" style="display:inline-block;width:46%;margin:5px 1.5%;background:${bg};border:2.5px solid ${bd};border-radius:12px;padding:14px 6px;cursor:pointer;font-size:34px;font-weight:900;color:#1e293b;font-family:Arial,sans-serif;vertical-align:top">${esc(opt.sym)}</button>`;
            }).join('')}
          </div>
          ${q.picked ? (q.ok ? `
            <div style="padding:10px 12px;border-radius:10px;background:${q.spokenOk ? '#f0fdf4' : '#fffbeb'};border:1.5px solid ${q.spokenOk ? '#86efac' : '#fcd34d'};margin-bottom:10px;text-align:left">
              <div style="font-weight:800;font-size:14.5px;color:${q.spokenOk ? '#15803d' : '#b45309'}">${q.spokenOk ? '🌟 选对又读准！已发放 +0.05 分！' : '✅ 选对啦！但光选对不给分哦——请大声读出来才能领 +0.05 分！'}</div>
              <div class="muted" style="font-size:13px;margin-top:3px">${esc(q.target.chant)} · 例词：<b>${esc(q.target.word)}</b></div>
              ${!q.spokenOk ? `
                <div class="rep-dict-row" style="margin-top:8px">
                  <input type="text" id="spG0QuizDict" lang="zh-CN" autocomplete="off" autocorrect="off" autocapitalize="off" placeholder="用键盘 🎙 连读「${esc(q.target.speak)}，${esc(q.target.word.split('、')[0])}」防吞音">
                  <button type="button" class="btn small green" id="spG0QuizSpeakBtn" style="height:36px;white-space:nowrap">🎙 测读音领分</button>
                </div>
                <div style="margin-top:6px;text-align:right">
                  <button type="button" class="btn small ghost" id="spG0QuizParentOk" style="font-size:12px">👨‍👩‍👦 家长听完确认已读准（发 +0.05 分）</button>
                </div>
              ` : ''}
              ${q.spokenMsg ? `<div style="font-size:12.5px;color:#475569;margin-top:4px">${esc(q.spokenMsg)}</div>` : ''}
            </div>
            <button type="button" class="btn orange" id="spG0QuizNext">下一题 ➡</button>
          ` : `
            <div style="padding:10px 12px;border-radius:10px;background:#fef2f2;border:1px solid #fca5a5;margin-bottom:10px">
              <b>❌ 差一点！正确答案是「${esc(q.target.sym)}」</b>
              <div class="muted" style="font-size:13px;margin-top:3px">${esc(q.target.chant)} · 例词：${esc(q.target.word)}</div>
            </div>
            <button type="button" class="btn orange" id="spG0QuizNext">下一题 ➡</button>
          `) : '<div class="muted" style="font-size:12.5px">💡 规则：先听音选对卡片，再大声读出来，才能领 <b>+0.05 分</b> 赏金哦！</div>'}
        </div>`;
    }

    return groupBar + `
      <div class="card" style="max-width:680px;margin:0 auto 12px;border-top:4px solid #16a34a;padding:14px">
        <div class="row space" style="margin-bottom:8px">
          <span class="pill">第 ${g0Idx + 1} / ${items.length} 个 · ${esc(grp.name)}</span>
          ${prevRec ? `<span class="pill green">✅ 已读准（${prevRec.acc}%）</span>` : '<span class="pill orange">开口读准 +0.05 分</span>'}
        </div>

        <div style="text-align:center;padding:12px 10px;background:repeating-linear-gradient(to bottom,#fffbeb 0px,#fffbeb 24px,#fbbf24 25px,#fffbeb 26px);border:2px solid #f59e0b;border-radius:12px;margin-bottom:8px">
          <div style="font-size:58px;font-weight:900;color:#b45309;line-height:1.08;font-family:Arial,sans-serif;letter-spacing:2px">${esc(item.sym)}</div>
          <div style="font-size:19px;font-weight:800;color:#c2410c;margin-top:4px;letter-spacing:2px">${esc(item.tones)}</div>
          <div id="spShadowBox" style="font-size:16px;font-weight:800;color:#1e293b;margin-top:4px">${esc(item.chant)} · 例词：${esc(item.word)}</div>
        </div>

        <div style="background:#f8fafc;border-left:4px solid #16a34a;border-radius:8px;padding:6px 10px;font-size:12.5px;color:#334155;margin-bottom:10px">
          💡 ${esc(item.tip)}
        </div>

        <div class="row" style="justify-content:center;flex-wrap:wrap;margin-bottom:8px">
          <button type="button" class="btn small green" id="spG0PlaySym" style="margin:0 6px 6px 0">🔊 读单音（${esc(item.sym)}）</button>
          <button type="button" class="btn small orange" id="spG0PlayWord" style="margin:0 6px 6px 0">🗣️ 读例词</button>
          <button type="button" class="btn small ghost" id="spG0PlaySlow" style="margin:0 0 6px 0">🐢 慢速</button>
        </div>

        <div class="rep-dict-row" style="margin-bottom:8px">
          <input type="text" id="spDictIn" lang="zh-CN" autocomplete="off" autocorrect="off" autocapitalize="off" placeholder="用键盘 🎙 连读「${esc(item.speak)}，${esc(item.word.split('、')[0])}」自动判音">
          <button type="button" class="btn small green" id="spDictBtn" style="height:38px;white-space:nowrap">🎙 测读音领分</button>
          ${Speech.canRecord ? `<button type="button" class="btn small orange" id="spRecBtn" style="height:38px;white-space:nowrap">🎙 录音</button><button type="button" class="btn small ghost ${shadowAudioUrl ? '' : 'hidden'}" id="spPlayMine" style="height:38px">▶️</button>` : ''}
        </div>

        <div id="spShadowRes" style="text-align:center;font-size:13px;color:#64748b;min-height:20px;margin-bottom:8px">听完单音大声读出来，测读音达标或家长听完验收即可领 +0.05 分</div>

        <div class="row space" style="flex-wrap:wrap;border-top:1px dashed #e2e8f0;padding-top:8px;margin-bottom:8px">
          <span class="muted" style="font-size:12px">👨‍👩‍👦 家长听读验收：</span>
          <div>
            <button type="button" class="btn small ghost" data-g0sc="95" style="margin:0 4px 4px 0;font-size:12px">🌟 读准 +0.05</button>
            <button type="button" class="btn small ghost" data-g0sc="80" style="margin:0 4px 4px 0;font-size:12px">👍 基本对 +0.03</button>
            <button type="button" class="btn small ghost" data-g0sc="65" style="margin:0 0 4px 0;font-size:12px">💪 再练 +0.01</button>
          </div>
        </div>

        <div class="rep-nav-grid">
          <button type="button" class="btn small ghost" id="spG0Prev">⬅ 上一个</button>
          <button type="button" class="btn small orange" id="spG0Next">下一个 ➡</button>
        </div>
      </div>

      <div class="card" style="max-width:680px;margin:0 auto;padding:8px 12px">
        <div style="font-size:12px;font-weight:700;color:#475569;margin-bottom:6px">🎹 点读盘（点哪个就读哪个）：</div>
        <div class="row" style="flex-wrap:wrap">
          ${items.map(function (x, i) {
            const ok = doneMap[x.id] && doneMap[x.id].acc >= 80;
            return `<button type="button" class="btn small ${i === g0Idx ? '' : 'ghost'}" data-g0jump="${i}" style="margin:0 5px 5px 0;min-width:42px;padding:5px 8px;font-family:Arial,sans-serif;font-weight:900;${ok && i !== g0Idx ? 'border:1.5px solid var(--green);color:var(--green)' : ''}">${ok ? '✓ ' : ''}${esc(x.sym)}</button>`;
          }).join('')}
        </div>
      </div>`;
  }

  function bindG0PinyinEvents(v, flags) {
    const grp = getG0Group();
    const items = grp.items;
    const item = items[g0Idx] || items[0];
    const targetGoal = Math.min(items.length, 6);

    function awardG0(targetItem, acc, heardText) {
      if (acc >= 90 && window.SoundFX) SoundFX.success();
      const tierPts = [0.01, 0.03, 0.05];
      const newTier = acc >= 90 ? 3 : (acc >= 75 ? 2 : (acc >= 60 ? 1 : 0));
      const rec = flags.specialShadowDone[targetItem.id] || { acc: 0, tier: 0 };
      const prevTier = rec.tier || 0;
      let earned = 0;
      if (acc > (rec.acc || 0)) rec.acc = acc;
      if (newTier > prevTier) {
        const prevAmt = prevTier > 0 ? tierPts[prevTier - 1] : 0;
        const newAmt = tierPts[newTier - 1];
        earned = Points.round2(newAmt - prevAmt);
        rec.tier = newTier;
      }
      rec.t = Date.now();
      rec.label = '单音 ' + targetItem.sym;
      rec.kind = 'g0';
      flags.specialShadowDone[targetItem.id] = rec;
      Store.save();
      if (earned > 0) Points.award('mapOp', earned, '🌱 零基础拼音跟读：' + targetItem.sym);
      const doneCnt = items.filter(function (x) { return flags.specialShadowDone[x.id] && flags.specialShadowDone[x.id].acc >= 80; }).length;
      const crownKey = 'shadow_crown_g0_' + grp.id;
      let gotCrown = false;
      if (doneCnt >= targetGoal && !flags.specialShadowRewarded[crownKey]) {
        flags.specialShadowRewarded[crownKey] = true;
        Store.save();
        gotCrown = true;
        Points.award('mapOp', 0.20, '👑 零基础拼音通关奖：' + grp.name);
        if (window.Pet && Pet.addOrbs) Pet.addOrbs(2, '🌱 零基础拼音能量球奖励');
      }
      const resEl = document.getElementById('spShadowRes');
      if (resEl) {
        resEl.innerHTML = `<div style="font-size:21px;font-weight:800;color:${acc >= 90 ? 'var(--green)' : acc >= 75 ? 'var(--orange)' : 'var(--red)'}">准确率 ${acc}%</div>
          <div>${acc >= 90 ? '这个单音读得太准啦！🌟' : acc >= 75 ? '不错哦，再听一遍冲 90%！' : '再听一遍单音，看清口型再来～'}${earned > 0 ? '　<b>+' + earned.toFixed(2) + ' 分</b>' : ''}${gotCrown ? '　<b style="color:#d97706">👑 本组通关奖 +0.20 分 + 2🔮！</b>' : ''}</div>
          ${heardText ? '<div class="muted" style="font-size:12px;margin-top:3px">机器听到的内容：“' + esc(heardText) + '”</div>' : ''}`;
      }
    }

    const grpSel = document.getElementById('spG0GrpSel');
    if (grpSel) grpSel.onchange = function () { window.SpecialTrain.setG0Group(grpSel.value); };

    if (g0Quiz) {
      const playQ = document.getElementById('spG0QuizPlay');
      const playQW = document.getElementById('spG0QuizPlayWord');
      const nextQ = document.getElementById('spG0QuizNext');
      if (playQ) playQ.onclick = function () { Speech.speak(g0Quiz.target.speak + '，' + g0Quiz.target.speak, 'zh-CN', 0.85); };
      if (playQW) playQW.onclick = function () { Speech.speak(g0Quiz.target.word, 'zh-CN', 0.9); };
      if (nextQ) nextQ.onclick = function () {
        g0Quiz = makeG0Quiz(grp);
        renderHome(v);
        setTimeout(function () { Speech.speak(g0Quiz.target.speak + '，' + g0Quiz.target.speak, 'zh-CN', 0.85); }, 180);
      };
      v.querySelectorAll('[data-g0pick]').forEach(function (btn) {
        btn.onclick = function () {
          if (g0Quiz.picked) return;
          const pid = btn.getAttribute('data-g0pick');
          g0Quiz.picked = pid;
          g0Quiz.ok = (pid === g0Quiz.target.id);
          if (g0Quiz.ok) {
            g0Quiz.streak = (g0Quiz.streak || 0) + 1;
            if (window.SoundFX) SoundFX.success();
            // 关键规则：光选对不给积分！必须再大声读出来才发积分
          } else {
            g0Quiz.streak = 0;
            if (window.SoundFX && SoundFX.hit) SoundFX.hit();
          }
          renderHome(v);
        };
      });
      const qDictBtn = document.getElementById('spG0QuizSpeakBtn');
      const qDictIn = document.getElementById('spG0QuizDict');
      const runQDict = function () {
        const spoken = (qDictIn ? qDictIn.value : '').trim();
        if (!spoken) return UI.toast('请先点输入框，用键盘 🎙 连读「' + g0Quiz.target.speak + '，' + g0Quiz.target.word.split('、')[0] + '」');
        const ev = evalG0Spoken(g0Quiz.target, spoken);
        if (ev.ok) {
          g0Quiz.spokenOk = true;
          g0Quiz.spokenMsg = ev.msg;
          awardG0(g0Quiz.target, ev.acc, spoken);
          renderHome(v);
        } else {
          g0Quiz.spokenMsg = ev.msg;
          renderHome(v);
        }
      };
      if (qDictBtn) qDictBtn.onclick = runQDict;
      if (qDictIn) qDictIn.onkeydown = function (e) { if (e.key === 'Enter') runQDict(); };
      const qParentOk = document.getElementById('spG0QuizParentOk');
      if (qParentOk) qParentOk.onclick = function () {
        g0Quiz.spokenOk = true;
        g0Quiz.spokenMsg = '家长听读验收通过！';
        awardG0(g0Quiz.target, 95, '');
        renderHome(v);
      };
      return;
    }

    const pSym = document.getElementById('spG0PlaySym');
    const pWord = document.getElementById('spG0PlayWord');
    const pSlow = document.getElementById('spG0PlaySlow');
    const prevB = document.getElementById('spG0Prev');
    const nextB = document.getElementById('spG0Next');
    if (pSym) pSym.onclick = function () { Speech.speak(item.speak + '，' + item.speak, 'zh-CN', 0.85); };
    if (pWord) pWord.onclick = function () { Speech.speak(item.speak + '，' + item.word, 'zh-CN', 0.95); };
    if (pSlow) pSlow.onclick = function () { Speech.speak(item.speak + '，' + item.word, 'zh-CN', 0.65); };
    if (prevB) prevB.onclick = function () { g0Idx = (g0Idx - 1 + items.length) % items.length; shadowAudioUrl = null; renderHome(v); };
    if (nextB) nextB.onclick = function () { g0Idx = (g0Idx + 1) % items.length; shadowAudioUrl = null; renderHome(v); };
    v.querySelectorAll('[data-g0jump]').forEach(function (b) {
      b.onclick = function () {
        g0Idx = Number(b.getAttribute('data-g0jump'));
        shadowAudioUrl = null;
        renderHome(v);
        const picked = items[g0Idx];
        if (picked) Speech.speak(picked.speak, 'zh-CN', 0.85);
      };
    });
    v.querySelectorAll('[data-g0sc]').forEach(function (b) {
      b.onclick = function () { awardG0(item, Number(b.getAttribute('data-g0sc')), ''); };
    });
    const dictBtn = document.getElementById('spDictBtn');
    const dictIn = document.getElementById('spDictIn');
    const runDict = function () {
      const spoken = (dictIn ? dictIn.value : '').trim();
      if (!spoken) return UI.toast('请先点输入框，用键盘 🎙 连读「' + item.speak + '，' + item.word.split('、')[0] + '」');
      const ev = evalG0Spoken(item, spoken);
      if (ev.ok) {
        awardG0(item, ev.acc, spoken);
      } else {
        const resEl = document.getElementById('spShadowRes');
        if (resEl) resEl.innerHTML = '<div style="color:#dc2626;font-weight:700;font-size:13.5px">' + esc(ev.msg) + '</div>';
      }
    };
    if (dictBtn) dictBtn.onclick = runDict;
    if (dictIn) dictIn.onkeydown = function (e) { if (e.key === 'Enter') runDict(); };
    const playMine = document.getElementById('spPlayMine');
    if (playMine) playMine.onclick = function () { if (shadowAudioUrl) new Audio(shadowAudioUrl).play(); };
    const recBtn = document.getElementById('spRecBtn');
    if (recBtn) recBtn.onclick = async function () {
      const resEl = document.getElementById('spShadowRes');
      if (Speech.isRecording()) {
        Speech.stopRecord();
        recBtn.textContent = '🎙 录音';
        recBtn.classList.remove('red'); recBtn.classList.add('orange');
        return;
      }
      Speech.stop();
      const ok = await Speech.startRecord(function (url) {
        recBtn.textContent = '🎙 录音';
        recBtn.classList.remove('red'); recBtn.classList.add('orange');
        if (url) {
          shadowAudioUrl = url;
          if (playMine) playMine.classList.remove('hidden');
          if (resEl) resEl.innerHTML = '✅ 录音完成！正在回放你的发音……听完后点击下方评分吧！';
          new Audio(url).play();
        }
      }, function (err) { if (resEl) resEl.textContent = '⚠ ' + err; });
      if (ok) {
        recBtn.textContent = '⏹ 停止';
        recBtn.classList.remove('orange'); recBtn.classList.add('red');
        if (resEl) resEl.textContent = '🎙 正在本地录音……读完点击【⏹ 停止】自动回放对比';
      }
    };
  }

  function renderShadowView(v, flags) {
    const isCn = (activeSub === 'chinese');
    if (isCn && cnShadowLevel === 'g0') return renderG0PinyinView(v, flags);
    const sKey = getShadowKey(activeSub);
    const list = getTodayShadowList(activeSub);
    const doneMap = flags.specialShadowDone || {};
    if ((shadowIdx[sKey] || 0) >= list.length) shadowIdx[sKey] = 0;
    const idx = shadowIdx[sKey] || 0;
    const item = list[idx];
    const doneCnt = list.filter(function (x) { return doneMap[x.id] && doneMap[x.id].acc >= 80; }).length;
    const tierPts = getShadowTierPts(isCn, item);
    const crownPts = isCn ? 0.25 : 0.30;
    const crownOrbs = isCn ? 3 : 4;
    const maxTotal = isCn ? (0.08 * list.length + crownPts).toFixed(2) : (0.08 * 4 + 0.15 + crownPts).toFixed(2);
    const prevRec = doneMap[item.id];
    const isChallenge = !isCn && !!item.isChallenge;

    return `
      <div class="card" style="background:#f8fafc;border-left:5px solid ${isCn ? (cnShadowLevel === 'g1' ? '#16a34a' : '#e11d48') : '#7c3aed'};margin-bottom:12px;padding:10px 14px">
        <div class="row space" style="flex-wrap:wrap">
          <b>${isCn ? (cnShadowLevel === 'g1' ? '🔤 一年级拼音拼读 · 声母韵母四声攻坚' : '🗣️ 三年级多音字 / 平翘舌深度跟读') : '🎙️ 英语 · 阶梯深度跟读（4 实用句 + 1 挑战长句）'}</b>
          <span class="pill ${doneCnt >= list.length ? 'green' : 'orange'}">${doneCnt >= list.length ? '👑 今日全部通关！' : '已读准 ' + doneCnt + '/' + list.length + ' 条'}</span>
        </div>
        <div class="muted" style="font-size:12.5px;margin-top:4px">
          ${isCn
            ? '大声读出每条很准 <b>+0.08 分</b>，今日 ' + list.length + ' 条全达标再奖 <b>+' + crownPts.toFixed(2) + ' 分 + ' + crownOrbs + '🔮</b>！'
            : '前 4 句实用句很准 <b>+0.08 分</b>，第 5 句 <b>🔥 挑战长句 +0.15 分</b>；全达标再奖 <b>+' + crownPts.toFixed(2) + ' 分 + ' + crownOrbs + '🔮</b>！'}
        </div>
      </div>

      <div class="card" style="max-width:720px;margin:0 auto 14px;border-top:4px solid ${isChallenge ? '#dc2626' : (isCn ? '#e11d48' : '#7c3aed')}">
        <div class="row space" style="margin-bottom:10px;flex-wrap:wrap">
          <span class="pill ${isChallenge ? 'orange' : ''}">${isChallenge ? '🔥 第 5 / 5 条 · 今日压轴挑战长句（+0.15 分）' : ('第 ' + (idx + 1) + ' / ' + list.length + ' 条 · ' + esc(item.tag))}</span>
          ${prevRec ? `<span class="pill green">✅ 最高准确率 ${prevRec.acc}%</span>` : '<span class="pill orange">待挑战</span>'}
        </div>

        ${isCn ? `
          <div style="text-align:center;padding:14px 12px;background:#fff7ed;border:1.5px solid #fed7aa;border-radius:12px;margin-bottom:10px">
            <div style="font-size:18px;font-weight:800;color:#c2410c;letter-spacing:0.6px;line-height:1.6;margin-bottom:6px">${esc(item.pinyin)}</div>
            <div id="spShadowBox" style="font-size:24px;font-weight:900;color:#1e293b;line-height:1.55">${esc(item.text)}</div>
          </div>
        ` : `
          <div style="text-align:center;padding:14px 12px;background:#f5f3ff;border:1.5px solid #ddd6fe;border-radius:12px;margin-bottom:10px">
            <div id="spShadowBox" style="font-size:21px;font-weight:800;color:#1e293b;line-height:1.55">${esc(item.text)}</div>
            <div class="muted" style="font-size:13.5px;margin-top:8px">${esc(item.zh)}</div>
          </div>
        `}

        <div style="background:#f8fafc;border-left:4px solid #f59e0b;border-radius:8px;padding:8px 12px;font-size:13px;color:#475569;margin-bottom:12px">
          💡 <b>发音要点：</b>${esc(item.tip)}
        </div>

        <div class="row" style="justify-content:center;flex-wrap:wrap;margin-bottom:10px">
          <button type="button" class="btn green" id="spPlayN" style="margin:0 8px 8px 0">🔊 标准原音</button>
          <button type="button" class="btn ghost" id="spPlayS" style="margin:0 8px 8px 0">🐢 慢速跟读</button>
          ${!isCn ? `<button type="button" class="btn ghost" id="spAccentBtn" style="margin:0 0 8px 0">${Speech.getAccent() === 'uk' ? '🇬🇧 英音' : '🇺🇸 美音'}</button>` : ''}
        </div>

        <div class="rep-dict-row" style="margin-bottom:10px">
          <input type="text" id="spDictIn" lang="${isCn ? 'zh-CN' : 'en'}" autocomplete="off" autocorrect="off" autocapitalize="off" placeholder="${isCn ? '点此用键盘 🎙 读出中文测拼音发音' : '点此用键盘 🎙 读出英文长句评测'}">
          <button type="button" class="btn small green" id="spDictBtn" style="height:38px;white-space:nowrap">✅ 测发音</button>
          ${Speech.canRecord ? `<button type="button" class="btn small orange" id="spRecBtn" style="height:38px;white-space:nowrap">🎙 录音</button><button type="button" class="btn small ghost ${shadowAudioUrl ? '' : 'hidden'}" id="spPlayMine" style="height:38px">▶️</button>` : ''}
        </div>

        <div id="spShadowRes" style="text-align:center;font-size:13px;color:#64748b;min-height:22px;margin-bottom:10px">先听标准原音再跟读，用键盘 🎙 评测或点下方评分即可领高额赏金</div>

        <div class="rep-score-grid" style="margin-bottom:12px">
          <button type="button" class="rep-score-btn" data-spsc="95">🌟 很准<small>+${tierPts[2].toFixed(2)} 分</small></button>
          <button type="button" class="rep-score-btn" data-spsc="80">👍 基本对<small>+${tierPts[1].toFixed(2)} 分</small></button>
          <button type="button" class="rep-score-btn" data-spsc="65">💪 再练练<small>+${tierPts[0].toFixed(2)} 分</small></button>
        </div>

        <div class="rep-nav-grid">
          <button type="button" class="btn ghost" id="spPrevSh">⬅ 上一条</button>
          <button type="button" class="btn orange" id="spNextSh">下一条 ➡</button>
        </div>
      </div>

      <div class="card" style="max-width:720px;margin:0 auto;padding:10px 12px">
        <div style="font-size:12.5px;font-weight:700;color:#475569;margin-bottom:8px">📋 今日全部 ${list.length} 条快速切换：</div>
        <div class="row" style="flex-wrap:wrap">
          ${list.map(function (x, i) {
            const ok = doneMap[x.id] && doneMap[x.id].acc >= 80;
            return `<button type="button" class="btn small ${i === idx ? '' : 'ghost'}" data-spjump="${i}" style="margin:0 6px 6px 0;${ok && i !== idx ? 'border:1px solid var(--green);color:var(--green)' : ''}">${ok ? '✅ ' : (i + 1) + '. '}${esc(x.tag)}</button>`;
          }).join('')}
        </div>
      </div>`;
  }

  function bindShadowEvents(v, flags) {
    const isCn = (activeSub === 'chinese');
    if (isCn && cnShadowLevel === 'g0') return bindG0PinyinEvents(v, flags);
    const sKey = getShadowKey(activeSub);
    const list = getTodayShadowList(activeSub);
    const idx = shadowIdx[sKey] || 0;
    const item = list[idx];
    const tierPts = getShadowTierPts(isCn, item);
    const crownPts = isCn ? 0.25 : 0.30;
    const crownOrbs = isCn ? 3 : 4;

    const playN = document.getElementById('spPlayN');
    const playS = document.getElementById('spPlayS');
    const accBtn = document.getElementById('spAccentBtn');
    const prevBtn = document.getElementById('spPrevSh');
    const nextBtn = document.getElementById('spNextSh');

    if (playN) playN.onclick = function () { Speech.speak(item.text, isCn ? 'zh-CN' : 'en-US', 1.0); };
    if (playS) playS.onclick = function () { Speech.speak(item.text, isCn ? 'zh-CN' : 'en-US', 0.65); };
    if (accBtn) accBtn.onclick = function () {
      Speech.setAccent(Speech.getAccent() === 'uk' ? 'us' : 'uk');
      renderHome(v);
      Speech.speak(item.text, 'en-US', 1.0);
    };
    if (prevBtn) prevBtn.onclick = function () { shadowIdx[sKey] = (idx - 1 + list.length) % list.length; shadowAudioUrl = null; renderHome(v); };
    if (nextBtn) nextBtn.onclick = function () { shadowIdx[sKey] = (idx + 1) % list.length; shadowAudioUrl = null; renderHome(v); };
    v.querySelectorAll('[data-spjump]').forEach(function (b) {
      b.onclick = function () { shadowIdx[sKey] = Number(b.dataset.spjump); shadowAudioUrl = null; renderHome(v); };
    });

    function applyShadowScore(acc, marks, heardText) {
      if (acc >= 90 && window.SoundFX) SoundFX.success();
      const box = document.getElementById('spShadowBox');
      if (marks && box) {
        box.innerHTML = marks.map(function (m) {
          return '<span class="' + (m.ok ? 'word-ok' : 'word-bad') + '">' + esc(m.w) + '</span>';
        }).join(isCn ? '' : ' ');
      }
      const newTier = acc >= 90 ? 3 : (acc >= 75 ? 2 : (acc >= 60 ? 1 : 0));
      const rec = flags.specialShadowDone[item.id] || { acc: 0, tier: 0 };
      const prevTier = rec.tier || 0;
      let earned = 0;
      if (acc > (rec.acc || 0)) rec.acc = acc;
      if (newTier > prevTier) {
        const prevAmt = prevTier > 0 ? tierPts[prevTier - 1] : 0;
        const newAmt = tierPts[newTier - 1];
        earned = Points.round2(newAmt - prevAmt);
        rec.tier = newTier;
      }
      rec.t = Date.now();
      rec.label = item.tag || item.id;
      rec.kind = isCn ? cnShadowLevel : (item.isChallenge ? 'en_challenge' : 'en');
      flags.specialShadowDone[item.id] = rec;
      Store.save();
      if (earned > 0) {
        Points.award('mapOp', earned, (isCn ? '🗣️ 语文拼音深度跟读：' : '🎙️ 英语深度跟读：') + item.tag);
      }
      // 今日全部条数达标（>=80%）发放额外王冠大奖 + 能量球
      const allPass = list.every(function (x) { return flags.specialShadowDone[x.id] && flags.specialShadowDone[x.id].acc >= 80; });
      const crownKey = 'shadow_crown_' + sKey;
      let gotCrown = false;
      if (allPass && !flags.specialShadowRewarded[crownKey]) {
        flags.specialShadowRewarded[crownKey] = true;
        Store.save();
        gotCrown = true;
        Points.award('mapOp', crownPts, (isCn ? '👑 今日语文拼音深度跟读通关大奖' : '👑 今日英语深度跟读通关大奖'));
        if (window.Pet && Pet.addOrbs) Pet.addOrbs(crownOrbs, (isCn ? '🗣️ 语文深度跟读能量球奖励' : '🎙️ 英语深度跟读能量球奖励'));
      }
      const resEl = document.getElementById('spShadowRes');
      if (resEl) {
        resEl.innerHTML = `<div style="font-size:22px;font-weight:800;color:${acc >= 90 ? 'var(--green)' : acc >= 75 ? 'var(--orange)' : 'var(--red)'}">准确率 ${acc}%</div>
          <div>${acc >= 90 ? '发音超标准！🌟' : acc >= 75 ? '很不错，再读一遍冲 90% 拿满赏！' : '再听一遍标准原音，注意发音要点～'}${earned > 0 ? '　<b>+' + earned.toFixed(2) + ' 分</b>' : ''}${gotCrown ? '　<b style="color:#d97706">👑 额外王冠奖 +' + crownPts.toFixed(2) + ' 分 + ' + crownOrbs + '🔮！</b>' : ''}</div>
          ${heardText ? '<div class="muted" style="font-size:12px;margin-top:3px">机器听到的内容：“' + esc(heardText) + '”</div>' : ''}`;
      }
    }

    v.querySelectorAll('[data-spsc]').forEach(function (b) {
      b.onclick = function () { applyShadowScore(Number(b.dataset.spsc), null, ''); };
    });

    const dictBtn = document.getElementById('spDictBtn');
    const dictIn = document.getElementById('spDictIn');
    const runDict = function () {
      const spoken = (dictIn ? dictIn.value : '').trim();
      if (!spoken) return UI.toast(isCn ? '请先点输入框，再用键盘 🎙 麦克风读出中文' : '请先点输入框，再用键盘 🎙 麦克风读出英文');
      const sc = isCn ? Speech.scoreZh(item.text, spoken) : Speech.score(item.text, spoken);
      applyShadowScore(sc.acc, sc.marks, spoken);
    };
    if (dictBtn) dictBtn.onclick = runDict;
    if (dictIn) dictIn.onkeydown = function (e) { if (e.key === 'Enter') runDict(); };

    const playMine = document.getElementById('spPlayMine');
    if (playMine) playMine.onclick = function () { if (shadowAudioUrl) new Audio(shadowAudioUrl).play(); };
    const recBtn = document.getElementById('spRecBtn');
    if (recBtn) recBtn.onclick = async function () {
      const resEl = document.getElementById('spShadowRes');
      if (Speech.isRecording()) {
        Speech.stopRecord();
        recBtn.textContent = '🎙 录音';
        recBtn.classList.remove('red'); recBtn.classList.add('orange');
        return;
      }
      Speech.stop();
      const ok = await Speech.startRecord(function (url) {
        recBtn.textContent = '🎙 录音';
        recBtn.classList.remove('red'); recBtn.classList.add('orange');
        if (url) {
          shadowAudioUrl = url;
          if (playMine) playMine.classList.remove('hidden');
          if (resEl) resEl.innerHTML = '✅ 录音完成！正在回放你的发音……听完后点击下方按钮评分吧！';
          new Audio(url).play();
        }
      }, function (err) { if (resEl) resEl.textContent = '⚠ ' + err; });
      if (ok) {
        recBtn.textContent = '⏹ 停止';
        recBtn.classList.remove('orange'); recBtn.classList.add('red');
        if (resEl) resEl.textContent = '🎙 正在本地录音……读完点击【⏹ 停止】自动回放对比';
      }
    };
  }

  function renderHome(v) {
    v = v || lastView || document.getElementById('view');
    if (!v) return;
    lastView = v;
    const flags = ensureDaySpecial();
    const subs = [
      { id: 'chinese', name: '语文 · 阅读理解 + 拼音跟读', ico: '📖', desc: '阅读理解（每日 2 篇，最高 +0.80 分 + 8🔮）+ 拼音/多音字深度跟读（每日 6 条，最高 +0.73 分 + 3🔮）！' },
      { id: 'math',    name: '数学 · 综合应用题', ico: '📐', desc: '每天精选 2 道期末压轴应用题：每题满分 +0.30 分（达标 +0.15），2 题全满分再奖 +0.20（最高 +0.80 分 + 8🔮）！' },
      { id: 'english', name: '英语 · 阅读理解 + 深度跟读', ico: '🔤', desc: '英语阅读（每日 2 篇，最高 +0.80 分 + 8🔮）+ 高难英语深度跟读（独立于地图、积分翻倍，每日 5 段最高 +0.80 分 + 4🔮）！' },
      { id: 'science', name: '科学 · 实验探究', ico: '🔬', desc: '6 大必考核心实验随时可练（不限每日 2 题）：每实验满分 +0.25 分 + 3🔮（达标 +0.12 分 + 1🔮）！' }
    ];
    const curMeta = subs.find(function (x) { return x.id === activeSub; }) || subs[0];
    const list = getTodayList(activeSub);
    const doneCnt = list.filter(function (p) { return !!flags.specialDone[p.id]; }).length;
    const hasShadow = (activeSub === 'chinese' || activeSub === 'english');
    const curMode = hasShadow ? (activeMode[activeSub] || 'read') : 'read';
    const shList = hasShadow ? getTodayShadowList(activeSub) : [];
    const shDone = hasShadow ? shList.filter(function (x) { return flags.specialShadowDone[x.id] && flags.specialShadowDone[x.id].acc >= 80; }).length : 0;

    v.innerHTML = `<h1 style="margin-bottom:4px">🏆 期末专项训练 · 高额赏金区</h1>
      <div class="sub" style="margin-bottom:10px">🔥 独立于主线自由刷题，压轴大题 + 拼音/英语开口跟读，积分超高！</div>
      <div class="row" style="flex-wrap:wrap;margin-bottom:8px">
        ${subs.map(function (s) {
          const sl = getTodayList(s.id);
          const sd = sl.filter(function (p) { return !!flags.specialDone[p.id]; }).length;
          return `<button type="button" class="btn small ${activeSub === s.id ? '' : 'ghost'}" data-spsub="${s.id}" onclick="window.SpecialTrain.setSub('${s.id}')" style="margin:0 6px 6px 0">${s.ico} ${s.name.split(' · ')[0]} (${sd}/${sl.length})</button>`;
        }).join('')}
      </div>
      ${activeSub === 'chinese' ? `
      <div class="row" style="flex-wrap:wrap;margin-bottom:10px">
        <button type="button" class="btn small ${curMode === 'read' ? 'green' : 'ghost'}" data-spmode="read" onclick="window.SpecialTrain.setMode('read')" style="margin:0 6px 6px 0">📖 阅读理解 (${doneCnt}/${list.length})</button>
        <button type="button" class="btn small ${curMode === 'shadow' && cnShadowLevel === 'g0' ? 'orange' : 'ghost'}" data-cnlv="g0" onclick="window.SpecialTrain.setCnLevel('g0')" style="margin:0 6px 6px 0">🌱 零基础单音</button>
        <button type="button" class="btn small ${curMode === 'shadow' && cnShadowLevel === 'g1' ? 'orange' : 'ghost'}" data-cnlv="g1" onclick="window.SpecialTrain.setCnLevel('g1')" style="margin:0 6px 6px 0">🔤 一年级拼读</button>
        <button type="button" class="btn small ${curMode === 'shadow' && cnShadowLevel === 'g3' ? 'orange' : 'ghost'}" data-cnlv="g3" onclick="window.SpecialTrain.setCnLevel('g3')" style="margin:0 0 6px 0">🗣️ 三年级多音字</button>
      </div>` : (activeSub === 'english' ? `
      <div class="row" style="flex-wrap:wrap;margin-bottom:10px">
        <button type="button" class="btn small ${curMode === 'read' ? 'green' : 'ghost'}" data-spmode="read" onclick="window.SpecialTrain.setMode('read')" style="margin:0 6px 6px 0">🔤 英语阅读 (${doneCnt}/${list.length})</button>
        <button type="button" class="btn small ${curMode === 'shadow' ? 'orange' : 'ghost'}" data-spmode="shadow" onclick="window.SpecialTrain.setMode('shadow')" style="margin:0 0 6px 0">🎙️ 英语深度跟读 (${shDone}/${shList.length})</button>
      </div>` : '')}
      ${curMode === 'shadow' && hasShadow ? renderShadowView(v, flags) : `
      <div class="card" style="background:#f8fafc;border-left:5px solid #0284c7;margin-bottom:14px;padding:12px 14px">
        <div class="row space">
          <b>${curMeta.ico} ${curMeta.name}</b>
          <span class="pill ${doneCnt >= list.length ? 'green' : 'orange'}">${activeSub === 'science' ? ('已完成 ' + doneCnt + '/' + list.length + ' 个实验') : (doneCnt >= list.length ? '✅ 今日 2 大题已全部通关' : '今日进度 ' + doneCnt + '/2 大题')}</span>
        </div>
        <div class="muted" style="font-size:13px;margin-top:4px">${curMeta.desc}</div>
      </div>
      <div class="grid grid-2">
        ${list.map(function (prob, idx) {
          const rec = flags.specialDone[prob.id];
          return `<div class="card b-${activeSub}" style="display:flex;flex-direction:column;justify-content:space-between">
            <div>
              <div class="row space">
                <span class="pill">${activeSub === 'science' ? '实验 ' + (idx + 1) : '今日第 ' + (idx + 1) + ' 大题'}</span>
                ${rec ? `<span class="pill green">✅ 已练（对 ${rec.ok}/${rec.total}）</span>` : '<span class="pill orange">未作答</span>'}
              </div>
              <h3 style="margin:10px 0 4px">${esc(prob.title)}</h3>
              <div class="muted" style="font-size:12.5px;margin-bottom:8px">🏷️ ${esc(prob.tag)} · 共 ${prob.subs.length} 小题</div>
              <div class="muted" style="font-size:13px;line-height:1.55;max-height:66px;overflow:hidden">${esc(prob.passage.slice(0, 72))}...</div>
            </div>
            <div style="margin-top:12px">
              <button type="button" class="btn ${rec ? 'ghost' : 'green'}" data-spopen="${prob.id}" style="width:100%">${rec ? '🔄 再做一遍巩固' : '✏️ 开始攻克本大题'}</button>
            </div>
          </div>`;
        }).join('')}
      </div>`}`;

    if (curMode === 'shadow' && hasShadow) {
      bindShadowEvents(v, flags);
    } else {
      v.querySelectorAll('[data-spopen]').forEach(function (b) {
        b.onclick = function () {
          const prob = list.find(function (x) { return x.id === b.dataset.spopen; });
          if (!prob) return;
          activeProb = prob;
          probAns = {};
          probSubmitted = false;
          renderProblem(v);
        };
      });
    }
  }

  function renderProblem(v) {
    const p = activeProb;
    if (!p) return renderHome(v);
    const paras = String(p.passage || '').split('\n').filter(Boolean);
    let okCount = 0;
    if (probSubmitted) {
      p.subs.forEach(function (sq, idx) {
        if (checkSubAnswer(sq, probAns[idx])) okCount++;
      });
    }
    v.innerHTML = `<div class="quiz-wrap">
      <div class="row space" style="margin-bottom:10px">
        <button type="button" class="btn small ghost" id="spBackBtn">⬅ 返回专项列表</button>
        <span class="pill orange">🏷️ ${esc(p.tag)}</span>
      </div>
      <div class="card" style="border-top:4px solid #0284c7;margin-bottom:14px">
        <div class="row space" style="margin-bottom:8px">
          <h2 style="margin:0;font-size:18px">${esc(p.title)}</h2>
          ${p.enAudio ? `<div class="row"><button type="button" class="btn small green" id="spReadEn" style="margin-right:6px">🔊 听英文短文</button><button type="button" class="btn small ghost" id="spReadEnSlow">🐢 慢速</button></div>` : ''}
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;font-size:15.5px;line-height:1.85;color:#1e293b">
          ${paras.map(function (line) { return `<p style="margin:0 0 8px 0;text-indent:${activeSub === 'chinese' ? '2em' : '0'}">${esc(line)}</p>`; }).join('')}
        </div>
      </div>

      ${p.subs.map(function (sq, idx) {
        const val = probAns[idx];
        const ok = probSubmitted ? checkSubAnswer(sq, val) : false;
        return `<div class="card" style="margin-bottom:12px;border-left:4px solid ${probSubmitted ? (ok ? '#16a34a' : '#dc2626') : '#f59e0b'}">
          <div style="font-size:15.5px;font-weight:800;margin-bottom:10px;line-height:1.5">${esc(sq.q)}</div>
          ${sq.t === 'i' ? `
            <input class="q-input" data-spinp="${idx}" placeholder="在这里输入答案" value="${esc(val || '')}" ${probSubmitted ? 'disabled' : ''} autocomplete="off">
          ` : `
            <div class="q-options">
              ${sq.o.map(function (opt, oi) {
                const picked = val === opt;
                let cls = picked ? 'selected' : '';
                if (probSubmitted) {
                  if (opt === sq.a) cls = 'correct';
                  else if (picked && opt !== sq.a) cls = 'wrong';
                }
                return `<div class="q-opt ${cls}" data-spopt="${idx}" data-spval="${oi}">${'ABCD'[oi]}. ${esc(opt)}</div>`;
              }).join('')}
            </div>
          `}
          ${probSubmitted ? `<div class="explain" style="margin-top:10px">
            <b>${ok ? '✅ 回答正确！' : '❌ 答错了，正确答案：' + esc(sq.a)}</b><br>
            💡 解析：${esc(sq.e)}
          </div>` : ''}
        </div>`;
      }).join('')}

      ${!probSubmitted ? `
        <div class="row" style="justify-content:flex-end;margin-top:14px">
          <button type="button" class="btn green" id="spSubmitBtn">✅ 提交本大题并查看解析</button>
        </div>
      ` : `
        <div class="card" style="background:${okCount === p.subs.length ? '#f0fdf4' : '#fffbeb'};border:1.5px solid ${okCount === p.subs.length ? '#86efac' : '#fcd34d'};margin-top:12px">
          <div class="row space" style="flex-wrap:wrap">
            <div>
              <b style="font-size:16px">本大题得分：${okCount} / ${p.subs.length} 题</b>
              <div class="muted" style="font-size:13px;margin-top:3px">${okCount === p.subs.length ? '🎉 全部答对！期末考卷最后一页大题稳拿满分！' : '已将错题自动收入「错题排雷本」，认真看解析再巩固一次吧！'}</div>
            </div>
            <div class="row">
              <button type="button" class="btn ghost" id="spRetryBtn" style="margin-right:8px">🔄 重做一遍</button>
              <button type="button" class="btn orange" id="spDoneBackBtn">完成并返回列表</button>
            </div>
          </div>
        </div>
      `}
    </div>`;

    const back = document.getElementById('spBackBtn');
    if (back) back.onclick = function () { activeProb = null; renderHome(v); };
    const doneBack = document.getElementById('spDoneBackBtn');
    if (doneBack) doneBack.onclick = function () { activeProb = null; renderHome(v); };
    const retry = document.getElementById('spRetryBtn');
    if (retry) retry.onclick = function () { probAns = {}; probSubmitted = false; renderProblem(v); };
    const readEn = document.getElementById('spReadEn');
    if (readEn && p.enAudio) readEn.onclick = function () { Speech.speak(p.enAudio, 'en-US', 0.95); };
    const readEnSlow = document.getElementById('spReadEnSlow');
    if (readEnSlow && p.enAudio) readEnSlow.onclick = function () { Speech.speak(p.enAudio, 'en-US', 0.65); };

    if (!probSubmitted) {
      v.querySelectorAll('[data-spopt]').forEach(function (el) {
        el.onclick = function () {
          const i = Number(el.dataset.spopt);
          const oi = Number(el.dataset.spval);
          probAns[i] = p.subs[i].o[oi];
          renderProblem(v);
        };
      });
      v.querySelectorAll('[data-spinp]').forEach(function (inp) {
        inp.oninput = function () { probAns[Number(inp.dataset.spinp)] = inp.value; };
      });
      const subBtn = document.getElementById('spSubmitBtn');
      if (subBtn) subBtn.onclick = function () {
        const missing = p.subs.filter(function (_, i) { return !probAns[i] || !String(probAns[i]).trim(); }).length;
        if (missing > 0) {
          UI.toast('还有 ' + missing + ' 道小题没作答，请全部做完再提交哦！');
          return;
        }
        probSubmitted = true;
        let ok = 0;
        p.subs.forEach(function (sq, i) {
          if (checkSubAnswer(sq, probAns[i])) {
            ok++;
          } else {
            // 错题自动进入错题排雷本
            const mList = Store.state.mistakes || (Store.state.mistakes = []);
            const mid = p.id + '_' + i;
            if (!mList.some(function (m) { return m.mid === mid; })) {
              mList.unshift({
                mid: mid,
                date: Store.today(),
                subject: activeSub,
                q: '【专项 · ' + p.title + '】' + sq.q,
                t: sq.t || 'c',
                o: sq.o || null,
                a: sq.a,
                e: sq.e,
                userAns: probAns[i]
              });
            }
          }
        });
        const flags = ensureDaySpecial();
        flags.specialDone[p.id] = { ok: ok, total: p.subs.length, title: p.title, sub: activeSub, t: Date.now() };
        if (window.SoundFX) { ok === p.subs.length ? SoundFX.success() : SoundFX.hit && SoundFX.hit(); }
        const isPerfect = (ok === p.subs.length);
        const isPass = (ok >= Math.ceil(p.subs.length * 0.66));
        const prevTier = flags.specialTier[p.id] || 0;
        const newTier = isPerfect ? 2 : (isPass ? 1 : 0);
        if (newTier > prevTier) {
          flags.specialTier[p.id] = newTier;
          const fullPts = activeSub === 'science' ? 0.25 : 0.30;
          const passPts = activeSub === 'science' ? 0.12 : 0.15;
          const addPts = prevTier === 0 ? (newTier === 2 ? fullPts : passPts) : Points.round2(fullPts - passPts);
          const addOrbs = prevTier === 0 ? (newTier === 2 ? 3 : (activeSub === 'science' ? 1 : 2)) : 1;
          Store.save();
          Points.award('mapOp', addPts, (newTier === 2 ? '🏆 专项大题满分：' : '🎯 专项大题达标：') + p.title);
          if (window.Pet && Pet.addOrbs && addOrbs > 1) {
            Pet.addOrbs(addOrbs - 1, '🏆 专项高分额外能量球');
          }
        } else {
          Store.save();
        }
        // 语数英当天 2 大题全部满分，额外发放 +0.20 分双满分王冠奖 + 2 能量球
        if (activeSub !== 'science') {
          const todayList = getTodayList(activeSub);
          const allPerfect = todayList.every(function (x) { return (flags.specialTier[x.id] || 0) >= 2; });
          const crownKey = 'crown_' + activeSub;
          if (allPerfect && !flags.specialRewarded[crownKey]) {
            flags.specialRewarded[crownKey] = true;
            Store.save();
            const subCn = { chinese: '语文阅读', math: '数学应用题', english: '英语阅读' }[activeSub] || activeSub;
            Points.award('mapOp', 0.20, '👑 今日' + subCn + '专项双满分王冠奖');
            if (window.Pet && Pet.addOrbs) Pet.addOrbs(2, '👑 专项双满分能量球大奖');
          }
        }
        renderProblem(v);
      };
    }
  }

  window.SpecialTrain = {
    render(v, sub) {
      lastView = v || document.getElementById('view');
      if (sub && BANK[sub]) { activeSub = sub; activeProb = null; }
      if (activeProb) renderProblem(lastView);
      else renderHome(lastView);
    },
    setSub(sub) {
      if (!BANK[sub]) return;
      activeSub = sub;
      activeProb = null;
      shadowAudioUrl = null;
      renderHome(lastView || document.getElementById('view'));
    },
    setMode(mode) {
      if (activeSub === 'chinese' || activeSub === 'english') {
        activeMode[activeSub] = mode;
      }
      activeProb = null;
      shadowAudioUrl = null;
      renderHome(lastView || document.getElementById('view'));
    },
    setCnLevel(lv) {
      if (lv !== 'g0' && lv !== 'g1' && lv !== 'g3') return;
      cnShadowLevel = lv;
      g0Quiz = null;
      activeSub = 'chinese';
      activeMode.chinese = 'shadow';
      activeProb = null;
      shadowAudioUrl = null;
      renderHome(lastView || document.getElementById('view'));
    },
    setG0Group(gid) {
      g0GroupId = gid;
      g0Idx = 0;
      g0Quiz = null;
      shadowAudioUrl = null;
      renderHome(lastView || document.getElementById('view'));
    },
    toggleG0Quiz() {
      if (g0Quiz) {
        g0Quiz = null;
      } else {
        const grp = getG0Group();
        g0Quiz = makeG0Quiz(grp);
        setTimeout(function () { Speech.speak(g0Quiz.target.speak + '，' + g0Quiz.target.speak, 'zh-CN', 0.85); }, 180);
      }
      renderHome(lastView || document.getElementById('view'));
    }
  };
})();

;
/* === js\beta_feedback.js === */
/*
 * 内测专属：自动异常静默上报 + 语音/文字提意见与需求入口（仅内测阶段开放）
 * 正式收费版上线前，只需将 BETA_FEEDBACK_ENABLED 改为 false 即可一键隐藏入口！
 * 100% 兼容华为 MatePad / 安卓 / iPad 4 (iOS 10.3.4) / 电脑浏览器
 */
(function () {
  var BETA_FEEDBACK_ENABLED = true;
  var APP_VER = 'v2.0.68';
  var CLOUDBASE_URL = 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/cf-sync';
  var errCache = {};

  function getApiUrl() {
    try {
      if (window.Store && Store.getSyncUrl && Store.getSyncUrl()) return Store.getSyncUrl();
    } catch (e) {}
    return CLOUDBASE_URL;
  }

  function detectRole() {
    return /admin\.html/i.test(location.pathname || '') || document.getElementById('adminApp') ? 'parent' : 'student';
  }

  function collectMeta() {
    var role = detectRole();
    var grade = '';
    var fam = '';
    var route = (location.hash || '').replace(/^#/, '') || (role === 'parent' ? 'admin' : 'home');
    try {
      if (window.Course && Course.gradeLabel) grade = Course.gradeLabel();
      if (window.Store && Store.getFamilyCode) fam = Store.getFamilyCode() || '';
    } catch (e) {}
    var ua = (navigator.userAgent || '').slice(0, 110);
    return { role: role, version: APP_VER, route: route, grade: grade, familyCode: fam, device: ua };
  }

  function postReport(payload, cb) {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', getApiUrl(), true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.timeout = 20000;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        var res = null;
        try { res = JSON.parse(xhr.responseText || '{}'); } catch (e) {}
        if (cb) cb(xhr.status >= 200 && xhr.status < 300 && res && res.ok, res);
      };
      xhr.onerror = function () { if (cb) cb(false, null); };
      xhr.ontimeout = function () { if (cb) cb(false, null); };
      xhr.send(JSON.stringify(payload));
    } catch (e) {
      if (cb) cb(false, null);
    }
  }

  // ===== 1. 全局异常静默自动上报（30秒防抖去重，绝不打扰用户） =====
  function reportAutoErr(msg, stack) {
    if (!BETA_FEEDBACK_ENABLED) return;
    var clean = String(msg || '').trim();
    if (!clean || /ResizeObserver|Script error\.?$/i.test(clean)) return;
    var key = clean.slice(0, 80);
    var now = Date.now();
    if (errCache[key] && now - errCache[key] < 30000) return;
    errCache[key] = now;
    var meta = collectMeta();
    postReport({
      action: 'beta_report',
      kind: 'auto_err',
      text: clean.slice(0, 300),
      context: String(stack || '').slice(0, 380),
      role: meta.role,
      version: meta.version,
      route: meta.route,
      grade: meta.grade,
      device: meta.device,
      familyCode: meta.familyCode
    });
  }

  window.addEventListener('error', function (ev) {
    if (!ev) return;
    var msg = ev.message || (ev.error && ev.error.message) || '';
    var st = (ev.error && ev.error.stack) || ((ev.filename || '') + ':' + (ev.lineno || 0));
    reportAutoErr(msg, st);
  });

  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev && ev.reason;
    var msg = r ? (r.message || String(r)) : 'Unhandled Promise Rejection';
    var st = (r && r.stack) || '';
    reportAutoErr('[Promise] ' + msg, st);
  });

  if (!BETA_FEEDBACK_ENABLED) return;

  // ===== 2. 内测专用悬浮入口：语音 + 文字提意见/需求 =====
  function injectStyle() {
    if (document.getElementById('betaFbStyle')) return;
    var st = document.createElement('style');
    st.id = 'betaFbStyle';
    st.textContent =
      '#betaFbFab{position:fixed;right:12px;bottom:76px;z-index:960;height:36px;padding:0 12px;border-radius:999px;border:1px solid rgba(37,99,235,.28);background:rgba(255,255,255,.94);color:#1d4ed8;font-size:12.5px;font-weight:700;box-shadow:0 4px 14px rgba(15,23,42,.14);cursor:pointer;display:flex;align-items:center;gap:5px;-webkit-tap-highlight-color:transparent}' +
      '#betaFbFab:active{transform:scale(.96)}' +
      '#betaFbMask{position:fixed;left:0;top:0;right:0;bottom:0;z-index:9990;background:rgba(15,23,42,.56);display:flex;align-items:center;justify-content:center;padding:14px}' +
      '#betaFbBox{width:100%;max-width:440px;background:#fff;border-radius:20px;padding:18px;box-shadow:0 20px 44px rgba(15,23,42,.24);color:#0f172a;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;max-height:88vh;overflow-y:auto}' +
      '.bfb-kinds{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 12px}' +
      '.bfb-k{flex:1;min-width:92px;height:36px;border-radius:11px;border:1px solid #cbd5e1;background:#f8fafc;color:#334155;font-size:12.5px;font-weight:600;cursor:pointer}' +
      '.bfb-k.on{background:#2563eb;color:#fff;border-color:#2563eb}' +
      '.bfb-ta{width:100%;box-sizing:border-box;min-height:96px;border-radius:13px;border:1px solid #cbd5e1;padding:10px 12px;font-size:14px;line-height:1.55;resize:vertical;font-family:inherit;outline:none}' +
      '.bfb-ta:focus{border-color:#2563eb}' +
      '.bfb-voice-row{display:flex;align-items:center;gap:8px;margin:10px 0;flex-wrap:wrap}' +
      '.bfb-vbtn{height:40px;padding:0 14px;border-radius:12px;border:none;background:#eff6ff;color:#1d4ed8;font-size:13px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:6px}' +
      '.bfb-vbtn.rec{background:#dc2626;color:#fff}' +
      '.bfb-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}' +
      '.bfb-btn{height:40px;padding:0 16px;border-radius:12px;border:none;font-size:13.5px;font-weight:700;cursor:pointer}' +
      '.bfb-btn.sub{background:#2563eb;color:#fff}' +
      '.bfb-btn.can{background:#f1f5f9;color:#475569}';
    document.head.appendChild(st);
  }

  function openFeedbackModal() {
    if (document.getElementById('betaFbMask')) return;
    var selKind = 'feature';
    var audioB64 = '';
    var audioMime = '';
    var audioUrl = '';
    var isRecording = false;
    var recObj = null;
    var recChunks = [];
    var recStream = null;
    var srObj = null;

    var mask = document.createElement('div');
    mask.id = 'betaFbMask';
    mask.innerHTML =
      '<div id="betaFbBox">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px">' +
          '<div style="font-size:16px;font-weight:800">💬 内测意见与需求箱</div>' +
          '<span style="font-size:11px;padding:2px 8px;border-radius:999px;background:#fef3c7;color:#b45309;font-weight:700">仅内测开放</span>' +
        '</div>' +
        '<div style="font-size:12px;color:#64748b;margin-top:4px">支持语音说话或打字，提交后直达云端，开发者汇总确认后迭代优化！</div>' +
        '<div class="bfb-kinds">' +
          '<button type="button" class="bfb-k on" data-bfk="feature">💡 提需求/建议</button>' +
          '<button type="button" class="bfb-k" data-bfk="bug">🐛 报问题/Bug</button>' +
          '<button type="button" class="bfb-k" data-bfk="question">📚 题目有误</button>' +
        '</div>' +
        '<textarea id="bfbText" class="bfb-ta" placeholder="可以直接打字，或点下方「🎙 语音说话」口述你的意见或新需求…"></textarea>' +
        '<div class="bfb-voice-row">' +
          '<button type="button" id="bfbVoiceBtn" class="bfb-vbtn">🎙 点击语音说话</button>' +
          '<button type="button" id="bfbPlayBtn" class="bfb-vbtn" style="display:none;background:#ecfdf5;color:#047857">▶️ 试听语音</button>' +
          '<span id="bfbVoiceTip" style="font-size:12px;color:#64748b"></span>' +
        '</div>' +
        '<div id="bfbStatus" style="font-size:12.5px;min-height:18px;color:#059669"></div>' +
        '<div class="bfb-foot">' +
          '<button type="button" id="bfbCancel" class="bfb-btn can">取消</button>' +
          '<button type="button" id="bfbSubmit" class="bfb-btn sub">🚀 提交到云端</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(mask);

    function cleanupVoice() {
      isRecording = false;
      if (srObj) { try { srObj.stop(); } catch (e) {} srObj = null; }
      if (recObj && recObj.state === 'recording') { try { recObj.stop(); } catch (e) {} }
      if (recStream) { try { recStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} recStream = null; }
    }
    function closeModal() {
      cleanupVoice();
      if (mask.parentNode) mask.parentNode.removeChild(mask);
    }

    mask.onclick = function (e) { if (e.target === mask) closeModal(); };
    document.getElementById('bfbCancel').onclick = closeModal;

    var kBtns = mask.querySelectorAll('[data-bfk]');
    for (var i = 0; i < kBtns.length; i++) {
      kBtns[i].onclick = function () {
        selKind = this.getAttribute('data-bfk');
        for (var j = 0; j < kBtns.length; j++) kBtns[j].classList.toggle('on', kBtns[j] === this);
      };
    }

    var vBtn = document.getElementById('bfbVoiceBtn');
    var pBtn = document.getElementById('bfbPlayBtn');
    var vTip = document.getElementById('bfbVoiceTip');
    var ta = document.getElementById('bfbText');
    var stEl = document.getElementById('bfbStatus');

    pBtn.onclick = function () {
      if (audioUrl) { try { new Audio(audioUrl).play(); } catch (e) {} }
    };

    vBtn.onclick = function () {
      if (isRecording) {
        cleanupVoice();
        vBtn.classList.remove('rec');
        vBtn.textContent = '🎙 点击语音说话';
        return;
      }
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SR) {
        try {
          srObj = new SR();
          srObj.lang = 'zh-CN';
          srObj.interimResults = false;
          srObj.maxAlternatives = 1;
          isRecording = true;
          vBtn.classList.add('rec');
          vBtn.textContent = '⏹ 正在听，点此结束';
          vTip.textContent = '请直接说中文…';
          srObj.onresult = function (ev) {
            var resTxt = ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript;
            if (resTxt) ta.value = (ta.value ? ta.value + ' ' : '') + resTxt;
            vTip.textContent = '✅ 已转为文字，可直接提交或补充';
          };
          srObj.onerror = function () { vTip.textContent = '语音识别未成功，可重试或直接打字'; };
          srObj.onend = function () {
            isRecording = false;
            vBtn.classList.remove('rec');
            vBtn.textContent = '🎙 点击语音说话';
          };
          srObj.start();
          return;
        } catch (e) {}
      }
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder) {
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
          recStream = stream;
          recChunks = [];
          recObj = new MediaRecorder(stream);
          recObj.ondataavailable = function (ev) { if (ev.data && ev.data.size > 0) recChunks.push(ev.data); };
          recObj.onstop = function () {
            var mime = recObj.mimeType || 'audio/webm';
            var blob = new Blob(recChunks, { type: mime });
            audioMime = mime;
            audioUrl = URL.createObjectURL(blob);
            var reader = new FileReader();
            reader.onloadend = function () {
              audioB64 = String(reader.result || '');
              pBtn.style.display = 'inline-flex';
              vTip.textContent = '✅ 语音已录好，提交时自动转文字！';
            };
            reader.readAsDataURL(blob);
            if (recStream) { try { recStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} recStream = null; }
          };
          isRecording = true;
          vBtn.classList.add('rec');
          vBtn.textContent = '⏹ 录音中，点此完成';
          vTip.textContent = '请对着麦克风说话（最长 60 秒）…';
          recObj.start();
          setTimeout(function () {
            if (isRecording && recObj && recObj.state === 'recording') {
              recObj.stop();
              isRecording = false;
              vBtn.classList.remove('rec');
              vBtn.textContent = '🎙 重新录音';
            }
          }, 60000);
        }).catch(function () {
          vTip.textContent = '请允许麦克风权限，或使用输入法自带 🎙 语音输入';
        });
      } else {
        vTip.textContent = '当前设备请点输入框，使用键盘自带 🎙 语音听写键';
        ta.focus();
      }
    };

    document.getElementById('bfbSubmit').onclick = function () {
      var btn = this;
      var txt = (ta.value || '').trim();
      if (!txt && !audioB64) {
        stEl.style.color = '#dc2626';
        stEl.textContent = '请先输入文字或录制一段语音哦！';
        return;
      }
      cleanupVoice();
      btn.disabled = true;
      btn.textContent = '提交中…';
      stEl.style.color = '#2563eb';
      stEl.textContent = audioB64 ? '正在上传语音并智能转写文字…' : '正在提交到云端…';
      var meta = collectMeta();
      var qStemEl = document.querySelector('.q-stem, .mono-qtext');
      var ctx = qStemEl ? ('当前题目：' + (qStemEl.textContent || '').trim().slice(0, 160)) : '';
      postReport({
        action: 'beta_report',
        kind: selKind,
        text: txt,
        audioB64: audioB64 || undefined,
        audioMime: audioMime || undefined,
        role: meta.role,
        version: meta.version,
        route: meta.route,
        grade: meta.grade,
        device: meta.device,
        familyCode: meta.familyCode,
        context: ctx
      }, function (ok, res) {
        btn.disabled = false;
        btn.textContent = '🚀 提交到云端';
        if (ok) {
          stEl.style.color = '#059669';
          stEl.textContent = '✅ 收到啦！' + (res && res.transcript ? ('（已识别语音：' + res.transcript.slice(0, 40) + '）') : '已同步给开发者评估处理！');
          setTimeout(closeModal, 1400);
        } else {
          stEl.style.color = '#dc2626';
          stEl.textContent = '⚠️ 提交失败，请检查网络后重试';
        }
      });
    };
  }

  function mountFab() {
    if (document.getElementById('betaFbFab')) return;
    injectStyle();
    var fab = document.createElement('button');
    fab.type = 'button';
    fab.id = 'betaFbFab';
    fab.textContent = '💬 提意见';
    fab.onclick = openFeedbackModal;
    document.body.appendChild(fab);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountFab);
  else setTimeout(mountFab, 300);

  window.BetaFeedback = {
    enabled: BETA_FEEDBACK_ENABLED,
    open: openFeedbackModal,
    reportAutoErr: reportAutoErr
  };
})();

;
/* === js\app.js === */
/* 主程序：三角洲特训营（三角洲行动战术风格 + 1:1 零花钱积分 + 枪械军械库） */
(function () {
  const C = CURRICULUM;
  const $ = sel => document.querySelector(sel);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const subName = s => C.semesters.up.subjects[s].name;
  const subTag = s => `<span class="subject-tag s-${s}">${C.subjectIcon[s]} ${subName(s)}</span>`;
  const fmt = x => Points.fmt(x);

  const AVATARS = [
    { id: 'wolf',     name: '红狼 · Wolf',     img: 'assets/delta/op_wolf.jpg',     desc: '突击干员 · 动力外骨骼' },
    { id: 'hackclaw', name: '骇爪 · 麦晓雯',   img: 'assets/delta/op_hackclaw.jpg', desc: '侦察干员 · 信号破译器' },
    { id: 'stinger',  name: '蜂医 · 罗伊',     img: 'assets/delta/op_stinger.jpg',  desc: '支援干员 · 激素治疗枪' },
    { id: 'weilong',  name: '威龙 · 王宇昊',   img: 'assets/delta/op_weilong.jpg',  desc: '突击干员 · 动力推进' }
  ];
  const ARMORY = [
    { id: 'm4a1',   name: 'M4A1 战术突击步枪',   min: 0,   img: 'assets/delta/gun_m4a1.jpg',       desc: '零号列兵标配 · 全能突击主武器', skill: '🔫 均衡补给：每日签到额外 +1 🔮能量球', fire: 76, acc: 80, mob: 84 },
    { id: 'vector', name: 'Vector 维克托冲锋枪', min: 3,   img: 'assets/delta/gun_vector.jpg?v=2', desc: '突击下士解锁 (3分) · 超高射速', skill: '⚡ 极速连射：口算/英语复读额外 +1 🔮能量球', fire: 72, acc: 74, mob: 96 },
    { id: 'm7',     name: 'M7 全威力战斗步枪',   min: 20,  img: 'assets/delta/gun_m7.jpg?v=2',     desc: '侦察上士解锁 (20分) · 6.8mm重火力', skill: '🛡️ 精准排雷：错题排雷每清 3 题额外 +1 🔮能量球', fire: 90, acc: 86, mob: 76 },
    { id: 'awm',    name: 'AWM 战术狙击步枪',    min: 35,  img: 'assets/delta/gun_awm.jpg?v=2',    desc: '行动少尉解锁 (35分) · .338一枪定乾坤', skill: '🎯 狙击提示镜：每日 1 次免费思路点拨 + 满分额外 +2 🔮', fire: 99, acc: 98, mob: 62 },
    { id: 'pkm',    name: 'PKM 通用机枪 · 典藏', min: 110, img: 'assets/delta/gun_pkm.jpg?v=2',    desc: '指挥少校解锁 (110分) · 巅峰火力压制', skill: '🔥 巅峰火力：4 图全通撤离额外狂掉 +5 🔮能量球', fire: 96, acc: 82, mob: 58 }
  ];
  const DELTA_MAPS = [
    { id: 'dam',     stars: '⭐',     name: '零号大坝', img: 'assets/delta/maps/map_dam.jpg',     desc: 'Lv.1 入门基础区 · 巩固本单元核心考点' },
    { id: 'valley',  stars: '⭐⭐',   name: '长弓溪谷', img: 'assets/delta/maps/map_valley.jpg',  desc: 'Lv.2 能力提升区 · 语数英进阶综合拉练' },
    { id: 'bakkesh', stars: '⭐⭐⭐', name: '巴克什',   img: 'assets/delta/maps/map_bakkesh.jpg', desc: 'Lv.3 思维攻坚区 · 跨单元数科突围挑战' },
    { id: 'space',   stars: '⭐⭐⭐⭐', name: '航天基地', img: 'assets/delta/maps/map_space.jpg',   desc: 'Lv.4 巅峰战神区 · 超纲侦察 & 奥数试炼' }
  ];
  function getCurMap() {
    const id = localStorage.getItem('df_active_map') || 'dam';
    return DELTA_MAPS.find(m => m.id === id) || DELTA_MAPS[0];
  }
  function setCurMap(id) { try { localStorage.setItem('df_active_map', id); } catch (e) {} }
  function getCurMapMode() { return localStorage.getItem('df_active_map_mode') === 'secret' ? 'secret' : 'conf'; }
  function setCurMapMode(m) { try { localStorage.setItem('df_active_map_mode', m === 'secret' ? 'secret' : 'conf'); } catch (e) {} }
  function curAvatar() {
    const p = Store.state.profile;
    if (p.avatar === 'custom' && p.customAvatar) return { id: 'custom', name: p.customAvatarName || '自定义特战干员', img: p.customAvatar, desc: '自定义三角洲干员造型' };
    return AVATARS.find(a => a.id === p.avatar) || AVATARS[0];
  }
  function isWeaponUnlocked(g) {
    const p = Store.state.profile || {};
    const saved = Array.isArray(p.unlockedWeapons) ? p.unlockedWeapons : [];
    if (saved.includes(g.id)) return true;
    if (Points.seasonPoints() >= g.min) {
      if (!Array.isArray(p.unlockedWeapons)) p.unlockedWeapons = [];
      if (!p.unlockedWeapons.includes(g.id)) p.unlockedWeapons.push(g.id);
      return true;
    }
    return false;
  }
  function curWeapon() {
    const unlocked = ARMORY.filter(g => isWeaponUnlocked(g));
    const wid = Store.state.profile.weapon;
    return unlocked.find(g => g.id === wid) || unlocked[unlocked.length - 1] || ARMORY[0];
  }
  window.getEquippedWeaponId = () => curWeapon().id;

  let parentUnlocked = false;
  let activeTimer = null;

  /* ================= 通用 UI ================= */
  const UI = window.UI = {
    toast(msg, cls) {
      const el = document.createElement('div');
      el.className = 'toast-item ' + (cls || ''); el.textContent = msg;
      $('#toast').appendChild(el);
      setTimeout(() => el.remove(), 3400);
    },
    modal(html) { $('#modalBox').innerHTML = html; $('#modal').classList.remove('hidden'); },
    close() { $('#modal').classList.add('hidden'); },
    confirm(msg, ok) {
      UI.modal(`<h3>${esc(msg)}</h3><div class="row" style="justify-content:flex-end;margin-top:20px"><button class="btn ghost" id="cNo">取消</button><button class="btn" id="cYes">确定</button></div>`);
      $('#cNo').onclick = UI.close; $('#cYes').onclick = () => { UI.close(); ok(); };
    },
    chooseAvatar() {
      const cur = curAvatar().id, p = Store.state.profile;
      const list = AVATARS.concat(p.customAvatar ? [{ id: 'custom', name: p.customAvatarName || '自定义特战干员', img: p.customAvatar, desc: '已上传的干员图片' }] : []);
      UI.modal(`<h3>🎖️ 选择你的三角洲特战干员</h3>
        <div class="muted">选一个你最喜欢的三角洲干员，或上传电脑里的干员图片（如威龙、露娜、牧羊人等）！</div>
        <div class="avatar-grid">${list.map(a => `<div class="avatar-opt ${a.id === cur ? 'selected' : ''}" data-av="${a.id}">
          <img src="${a.img}" alt="${esc(a.name)}"><div style="font-weight:bold;margin-top:6px">${esc(a.name)}</div>
          <div class="muted" style="font-size:12px">${esc(a.desc)}</div></div>`).join('')}</div>
        <div class="row space" style="margin-top:16px">
          <label class="btn small ghost">📁 上传自定义干员图片<input type="file" id="customAvFile" accept="image/*" class="hidden"></label>
          <button class="btn ghost" onclick="UI.close()">关闭</button>
        </div>`);
      document.querySelectorAll('[data-av]').forEach(el => el.onclick = () => {
        Store.state.profile.avatar = el.dataset.av; Store.save();
        UI.close(); refreshSide();
        const active = document.querySelector('#nav a.active');
        if (active && active.dataset.route === 'home') go('home');
        UI.toast('🎖️ 已切换特战角色：' + curAvatar().name);
      });
      $('#customAvFile').onchange = e => {
        const f = e.target.files[0]; if (!f) return;
        const rd = new FileReader();
        rd.onload = () => {
          Store.state.profile.customAvatar = rd.result;
          Store.state.profile.customAvatarName = f.name.replace(/\.[^.]+$/, '').slice(0, 12);
          Store.state.profile.avatar = 'custom';
          Store.save(); UI.close(); refreshSide();
          const active = document.querySelector('#nav a.active');
          if (active && active.dataset.route === 'home') go('home');
          UI.toast('🎖️ 已换上自定义 CF 角色造型！');
        };
        rd.readAsDataURL(f);
      };
    },
    chooseWeapon() {
      const pts = Points.seasonPoints(), eq = curWeapon().id;
      UI.modal(`<h3>🔫 三角洲军械库 · 切换主战武器</h3>
        <div class="muted" style="margin-bottom:12px">当前本学期战功：<b>${fmt(pts)} 分</b>。点击已解锁的武器即可立刻装备！</div>
        <div class="armory-grid">${ARMORY.map(g => {
          const unlocked = isWeaponUnlocked(g);
          return `<div class="gun-card ${unlocked ? (eq === g.id ? 'equipped' : 'clickable') : 'locked'}" data-pickgun="${g.id}" data-unlocked="${unlocked ? 1 : 0}">
            <img src="${g.img}" alt="${esc(g.name)}">
            <div class="gun-card-body">
              <div class="gun-name">${eq === g.id ? '✅ 已装备 · ' : (unlocked ? '🔓 点击装备 · ' : '🔒 ')}${esc(g.name)}</div>
              <div class="gun-meta">${esc(g.desc)}</div>
              <div style="font-size:11.5px;color:#059669;font-weight:800;margin-top:4px">${esc(g.skill || '')}</div>
            </div></div>`;
        }).join('')}</div>
        <div style="text-align:right;margin-top:14px"><button class="btn ghost" onclick="UI.close()">关闭</button></div>`);
      document.querySelectorAll('[data-pickgun]').forEach(el => el.onclick = () => {
        if (el.dataset.unlocked !== '1') return UI.toast('🔒 战功达到要求后自动解锁这把武器！');
        Store.state.profile.weapon = el.dataset.pickgun; Store.save();
        if (window.SoundFX) SoundFX.success();
        UI.close(); refreshSide();
        const active = document.querySelector('#nav a.active');
        if (active && (active.dataset.route === 'home' || active.dataset.route === 'points')) go(active.dataset.route);
        UI.toast('🔫 已切换主战武器：' + curWeapon().name);
      });
    },
    closeCel() {
      const ov = $('#celOverlay');
      if (ov) { ov.classList.add('hidden'); ov.innerHTML = ''; }
    },
    _openCel(innerHtml, colorA, colorB) {
      let ov = $('#celOverlay');
      if (!ov) {
        ov = document.createElement('div');
        ov.id = 'celOverlay';
        document.body.appendChild(ov);
      }
      ov.innerHTML = `<canvas id="celCanvas"></canvas>${innerHtml}`;
      ov.classList.remove('hidden');
      const cv = $('#celCanvas');
      if (cv && cv.getContext) {
        cv.width = window.innerWidth; cv.height = window.innerHeight;
        const ctx = cv.getContext('2d');
        const cx = cv.width / 2, cy = cv.height * 0.45;
        const pts = [];
        for (let i = 0; i < 65; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 2.5 + Math.random() * 8.5;
          pts.push({
            x: cx, y: cy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 2,
            r: 2 + Math.random() * 3.5, life: 1, dec: 0.012 + Math.random() * 0.015,
            col: i % 2 === 0 ? (colorA || '#fbbf24') : (colorB || '#34d399')
          });
        }
        const tick = () => {
          if (ov.classList.contains('hidden')) return;
          ctx.clearRect(0, 0, cv.width, cv.height);
          let alive = 0;
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            if (p.life <= 0) continue;
            alive++;
            p.x += p.vx; p.y += p.vy; p.vy += 0.14; p.vx *= 0.985; p.life -= p.dec;
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.fillStyle = p.col;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
          }
          ctx.globalAlpha = 1;
          if (alive > 0) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }
    },
    celebrateRankUp(oldRankName, newRank, nextCb) {
      if (!newRank) return;
      const rName = Array.isArray(newRank) ? newRank[1] : (newRank.name || String(newRank));
      const rPts = Array.isArray(newRank) ? newRank[0] : (newRank.min || 0);
      if (window.SoundFX && SoundFX.rankUp) SoundFX.rankUp();
      UI._openCel(`
        <div class="cel-rays"></div>
        <div class="cel-shock"></div>
        <div class="cel-stage">
          <div class="cel-badge">🎖️ 三角洲战功军衔晋升</div>
          <div class="cel-emblem">
            <div class="cel-emblem-ico">🎖️</div>
            <div class="cel-emblem-chev">▲ ▲ ▲</div>
          </div>
          ${oldRankName ? `<div class="cel-old-rank">原军衔：${esc(oldRankName)}</div>` : ''}
          <div style="font-size:13px;color:#fde68a;letter-spacing:1px">恭喜晋升全新军衔</div>
          <div class="cel-rank">${esc(rName)}</div>
          <div style="font-size:12.5px;color:#94a3b8;margin-bottom:16px">本学期累计战功突破 ${fmt(rPts)} 分 · 荣耀特战干员！</div>
          <div class="row" style="justify-content:center;gap:10px">
            <button type="button" class="btn orange big" id="celRankNextBtn">${nextCb ? '🔫 下一步：领取解锁武器' : '🔥 荣耀归队！'}</button>
          </div>
        </div>`, '#fbbf24', '#f97316');
      $('#celRankNextBtn').onclick = () => {
        UI.closeCel();
        if (nextCb) setTimeout(nextCb, 120);
      };
    },
    celebrateGunUnlock(g) {
      if (!g) return;
      if (window.SoundFX && SoundFX.gunUnlock) SoundFX.gunUnlock();
      UI._openCel(`
        <div class="cel-rays green"></div>
        <div class="cel-shock green"></div>
        <div class="cel-stage gun-mode">
          <div class="cel-badge green">🔓 三角洲军械库 · 新武器空投解锁</div>
          <div style="font-size:20px;font-weight:900;color:#6ee7b7;margin-top:2px">${esc(g.name)}</div>
          <div class="cel-gun-frame">
            <img class="cel-gun-img" src="${g.img}" alt="${esc(g.name)}">
            <div class="cel-scanline"></div>
          </div>
          <div style="font-size:12.5px;color:#cbd5e1;margin-bottom:6px">${esc(g.desc)}</div>
          <div class="cel-stats">
            <div class="cel-stat-row"><span>火力</span><div class="cel-stat-bar"><div class="cel-stat-fill" style="width:${g.fire || 85}%"></div></div><b>${g.fire || 85}</b></div>
            <div class="cel-stat-row"><span>精度</span><div class="cel-stat-bar"><div class="cel-stat-fill" style="width:${g.acc || 85}%"></div></div><b>${g.acc || 85}</b></div>
            <div class="cel-stat-row"><span>机动</span><div class="cel-stat-bar"><div class="cel-stat-fill" style="width:${g.mob || 80}%"></div></div><b>${g.mob || 80}</b></div>
          </div>
          <div class="row" style="justify-content:center;gap:10px">
            <button type="button" class="btn orange" id="celEquipBtn">🔫 立即装备这把枪</button>
            <button type="button" class="btn green" id="celGunCloseBtn">🔥 收进军械库</button>
          </div>
        </div>`, '#34d399', '#fbbf24');
      $('#celGunCloseBtn').onclick = () => UI.closeCel();
      $('#celEquipBtn').onclick = () => {
        Store.state.profile.weapon = g.id; Store.save();
        if (window.SoundFX) SoundFX.success();
        UI.closeCel(); refreshSide();
        UI.toast('🔫 已装备新武器：' + g.name);
      };
    },
    celebrateExtract(mapName, todayPts) {
      if (window.SoundFX && SoundFX.extractWin) SoundFX.extractWin();
      UI._openCel(`
        <div class="cel-rays green"></div>
        <div class="cel-shock green"></div>
        <div class="cel-stage gun-mode">
          <div class="cel-badge green">🚁 三角洲行动 · 满载撤离成功</div>
          <div class="cel-emblem" style="background:radial-gradient(circle at 35% 30%, #6ee7b7, #059669 65%, #064e3b 100%);border-color:#d1fae5">
            <div class="cel-emblem-ico">🚁</div>
            <div class="cel-emblem-chev">CLEAR</div>
          </div>
          <div class="cel-rank" style="color:#6ee7b7;font-size:26px">${esc(mapName)} · 全清撤离！</div>
          <div style="font-size:14px;color:#e2e8f0;margin-bottom:16px">今日作战任务全部圆满完成，共带出赏金 <b style="color:#fbbf24;font-size:18px">${fmt(todayPts)} 分</b>！</div>
          <button type="button" class="btn green big" id="celExtCloseBtn">🎖️ 完美收工！</button>
        </div>`, '#34d399', '#fbbf24');
      $('#celExtCloseBtn').onclick = () => UI.closeCel();
    },
    celebrateUnlock(newRank, guns, oldRankName) {
      const g = guns && guns.length ? guns[guns.length - 1] : null;
      if (newRank && g) {
        UI.celebrateRankUp(oldRankName, newRank, () => UI.celebrateGunUnlock(g));
      } else if (newRank) {
        UI.celebrateRankUp(oldRankName, newRank);
      } else if (g) {
        UI.celebrateGunUnlock(g);
      }
    },
    closeChalk() {
      if (window.MAIC) return MAIC.close();
      if (UI._chalkTimer) { clearTimeout(UI._chalkTimer); UI._chalkTimer = null; }
      Speech.stopAudio();
      const ov = $('#chalkOverlay');
      if (ov) { ov.classList.add('hidden'); ov.innerHTML = ''; }
    },
    playChalkboard(q, hintOnly) {
      if (window.MAIC) return MAIC.openQuestion(q, { hintOnly: !!hintOnly });
      if (!q) return;
      const ansText = QB.answerText(q);
      const anim = q.anim || {
        title: '🧑‍🏫 教官黑板分步精讲',
        steps: [
          { visual: 'formula', data: { lines: ['📌 审题：', String(q.q || '').slice(0, 72)], rule: q.hint || '先抓住题目里的关键信息！' }, caption: '第一步：仔细读题，圈出关键数字与条件。', say: '我们先仔细审题。' + String(q.q || '').replace(/【[^】]+】/g, '') },
          { visual: 'formula', data: { lines: ['✅ 正确答案：' + ansText, '💡 思路：' + String(q.e || '')], rule: '理解过程比背答案更重要！' }, caption: '第二步：对照讲解理清解题思路！', say: '正确答案是：' + ansText + '。' + String(q.e || '') }
        ]
      };
      const rawSteps = anim.steps || [];
      if (!rawSteps.length) return;
      const steps = hintOnly
        ? [
            rawSteps[0],
            {
              visual: 'formula',
              data: {
                lines: ['🧠 教官黑板思路已画好！', '✏️ 现在轮到特种兵自己动脑算一算最终答案啦～'],
                rule: '💡 提示：交卷后点击「🎬 看黑板动画讲解」，还能看完整分步算式与必背口诀！'
              },
              caption: '思路提示完毕！关掉黑板去选出你的答案吧，交卷后可看完整答案动画～',
              say: '思路已经画在黑板上了，现在轮到特种兵自己算一算，去选出正确答案吧！交卷后还可以看完整算式讲解哦。'
            }
          ]
        : rawSteps;
      let ov = $('#chalkOverlay');
      if (!ov) {
        ov = document.createElement('div');
        ov.id = 'chalkOverlay';
        ov.addEventListener('click', e => { if (e.target === ov) UI.closeChalk(); });
        document.body.appendChild(ov);
      }
      ov.classList.remove('hidden');

      const renderVisual = (st) => {
        const d = st.data || {};
        if (st.visual === 'trees') {
          const n = d.gaps || 5;
          const stepX = 300 / n;
          let svg = `<svg viewBox="0 0 360 120" style="width:100%;max-width:360px;height:125px">
            <line x1="30" y1="88" x2="330" y2="88" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>`;
          for (let i = 0; i < n; i++) {
            const x1 = 30 + i * stepX, x2 = x1 + stepX;
            svg += `<line x1="${x1}" y1="82" x2="${x1}" y2="94" stroke="#94a3b8" stroke-width="2"/>
              <text x="${(x1 + x2) / 2}" y="108" fill="#a7f3d0" font-size="11" text-anchor="middle">${d.dist}m</text>`;
          }
          svg += `<line x1="330" y1="82" x2="330" y2="94" stroke="#94a3b8" stroke-width="2"/>`;
          if (d.showTrees) {
            const startI = d.mode === 'none' ? 1 : 0;
            const endI = d.mode === 'both' ? n : (d.mode === 'one' ? n - 1 : n - 1);
            for (let i = startI; i <= endI; i++) {
              const tx = 30 + i * stepX;
              svg += `<text x="${tx}" y="68" font-size="24" text-anchor="middle">🌳</text>`;
            }
          }
          return svg + `</svg>`;
        }
        if (st.visual === 'bars') {
          const wA = 220, wB = Math.max(70, Math.round(220 * (d.valB / Math.max(1, d.valA))));
          return `<svg viewBox="0 0 360 130" style="width:100%;max-width:360px;height:130px">
            <text x="14" y="42" fill="#fde047" font-size="14" font-weight="bold">${esc(d.labelA)}</text>
            <rect x="65" y="24" width="${wB}" height="24" rx="6" fill="#34d399"/>
            <rect x="${65 + wB}" y="24" width="${wA - wB}" height="24" rx="6" fill="${d.phase === 2 && !d.askBig ? '#ef4444' : '#f59e0b'}"/>
            <text x="${65 + wB + (wA - wB) / 2}" y="40" fill="#0f172a" font-size="11" font-weight="bold" text-anchor="middle">+${d.diff}</text>
            <text x="14" y="92" fill="#93c5fd" font-size="14" font-weight="bold">${esc(d.labelB)}</text>
            <rect x="65" y="74" width="${wB}" height="24" rx="6" fill="#38bdf8"/>
            ${d.phase === 2 && d.askBig ? `<rect x="${65 + wB}" y="74" width="${wA - wB}" height="24" rx="6" fill="none" stroke="#fde047" stroke-width="2" stroke-dasharray="4,3"/><text x="${65 + wB + (wA - wB) / 2}" y="90" fill="#fde047" font-size="11" text-anchor="middle">补${d.diff}</text>` : ''}
            <text x="300" y="64" fill="#fef08a" font-size="13" font-weight="bold">共 ${d.sum}</text>
          </svg>`;
        }
        if (st.visual === 'chicken_rabbit') {
          let row = '';
          const cnt = Math.min(10, d.heads || 6);
          for (let i = 0; i < cnt; i++) {
            const isRab = d.phase === 2 && i < (d.rabbits || 0);
            row += `<div style="display:inline-block;margin:4px 6px;text-align:center"><div style="font-size:28px">${isRab ? '🐰' : '🐔'}</div><div style="font-size:11px;color:${isRab ? '#fde047' : '#a7f3d0'}">${isRab ? '4条腿(+2)' : '2条腿'}</div></div>`;
          }
          return `<div style="text-align:center">${row}<div style="margin-top:8px;font-size:13px;color:#fde047;font-weight:bold">${d.phase === 1 ? `全当成鸡：${d.heads}×2 = ${d.allChickenLegs} 条腿` : `多出 ${d.extraLegs} 条腿 → 换出 ${d.rabbits} 只兔子！`}</div></div>`;
        }
        if (st.visual === 'cycle') {
          const pat = d.pattern || [];
          const targetIdx = d.rem === 0 ? pat.length - 1 : d.rem - 1;
          const balls = pat.map((c, idx) => `<div style="display:inline-flex;flex-direction:column;align-items:center;margin:0 8px">
            <div style="width:42px;height:42px;border-radius:50%;background:${c.hex};border:${d.highlight && idx === targetIdx ? '4px solid #fde047' : '2px solid #fff'};display:flex;align-items:center;justify-content:center;font-weight:900;color:#fff;font-size:15px">${c.name}</div>
            <div style="font-size:11px;color:#cbd5e1;margin-top:4px">第${idx + 1}个</div>
          </div>`).join('');
          return `<div style="text-align:center"><div style="font-size:12px;color:#a7f3d0;margin-bottom:10px">循环周期 = ${d.k}（每 ${d.k} 个为一组）</div><div>${balls}</div>${d.highlight ? `<div style="margin-top:10px;font-size:14px;color:#fde047;font-weight:bold">${d.pos} ÷ ${d.k} = ${d.groups} 组 …… 余 ${d.rem}</div>` : ''}</div>`;
        }
        if (st.visual === 'flow') {
          const arrow = d.reverse ? '⬅' : '➡';
          return `<div style="text-align:center;font-size:15px;font-weight:bold;line-height:2.2">
            <div style="color:${d.reverse ? '#fde047' : '#a7f3d0'}">${d.reverse ? '⏪ 火车倒着开（加变减，乘变除）' : '⏩ 按题意正着画'}</div>
            <div style="font-size:18px;margin-top:6px">
              <span style="padding:5px 12px;border-radius:8px;background:#1e3a2f;border:1px solid #34d399">${d.start}</span>
              <span style="margin:0 6px;color:#fde047">${arrow} ${d.reverse ? '÷' + d.mul : '×' + d.mul}</span>
              <span style="padding:5px 12px;border-radius:8px;background:#1e3a2f;border:1px solid #34d399">${d.reverse ? d.mid : '?'}</span>
              <span style="margin:0 6px;color:#fde047">${arrow} ${d.reverse ? '-' + d.add : '+' + d.add}</span>
              <span style="padding:5px 12px;border-radius:8px;background:#3b2414;border:1px solid #fbbf24;color:#fde047">${d.end}</span>
            </div>
          </div>`;
        }
        if (st.visual === 'segments') {
          const n = d.pts || 4, gap = 280 / (n - 1);
          const names = 'ABCDEFG';
          let svg = `<svg viewBox="0 0 340 120" style="width:100%;max-width:340px;height:125px">
            <line x1="30" y1="88" x2="310" y2="88" stroke="#fde047" stroke-width="3"/>`;
          if (d.showArcs) {
            for (let i = 0; i < n; i++) {
              for (let j = i + 1; j < n; j++) {
                const x1 = 30 + i * gap, x2 = 30 + j * gap, h = 16 + (j - i) * 14;
                svg += `<path d="M ${x1} 86 Q ${(x1 + x2) / 2} ${86 - h} ${x2} 86" fill="none" stroke="${i === 0 ? '#34d399' : '#38bdf8'}" stroke-width="1.8" opacity="0.85"/>`;
              }
            }
          }
          for (let i = 0; i < n; i++) {
            const x = 30 + i * gap;
            svg += `<circle cx="${x}" cy="88" r="5" fill="#fff"/><text x="${x}" y="108" fill="#fde047" font-size="13" font-weight="bold" text-anchor="middle">${names[i]}</text>`;
          }
          return svg + `</svg>`;
        }
        // formula / default
        return `<div style="width:100%;text-align:left;padding:6px 10px">
          ${(d.lines || []).map(l => `<div style="font-size:17px;font-weight:800;color:#fef08a;margin:8px 0;line-height:1.5">${esc(l)}</div>`).join('')}
          ${d.rule ? `<div style="margin-top:12px;padding:8px 12px;border-radius:9px;background:rgba(52,211,153,0.18);border:1px solid #34d399;color:#a7f3d0;font-size:13.5px;font-weight:bold">${esc(d.rule)}</div>` : ''}
        </div>`;
      };

      let idx = 0, autoPlay = true;
      const drawStep = () => {
        if (UI._chalkTimer) { clearTimeout(UI._chalkTimer); UI._chalkTimer = null; }
        const st = steps[idx];
        const pct = Math.round(((idx + 1) / steps.length) * 100);
        ov.innerHTML = `<div class="chalk-box">
          <div class="chalk-head">
            <div class="chalk-title">${esc(anim.title)}（第 ${idx + 1}/${steps.length} 幕）</div>
            <button type="button" class="btn small ghost" id="chalkClose" style="background:#334155;color:#fff;border:none">✖ 关闭</button>
          </div>
          <div class="chalk-prog"><div style="width:${pct}%"></div></div>
          <div class="chalk-stage">${renderVisual(st)}</div>
          <div class="chalk-caption">${esc(st.caption)}</div>
          <div class="chalk-ctrl">
            <div>
              <button type="button" class="btn small ghost" id="chalkPrev" style="background:#334155;color:#fff;border:none" ${idx === 0 ? 'disabled' : ''}>⏮ 上一幕</button>
              <button type="button" class="btn small green" id="chalkReplay">🔊 重听本幕</button>
              <button type="button" class="btn small orange" id="chalkNext">${idx < steps.length - 1 ? '下一幕 ⏭' : '🔁 重新播放'}</button>
            </div>
            <span style="font-size:12px;color:#94a3b8">${autoPlay && idx < steps.length - 1 ? '▶ 自动播放中…' : '已到最后一幕'}</span>
          </div>
        </div>`;
        $('#chalkClose').onclick = () => UI.closeChalk();
        $('#chalkPrev').onclick = () => { autoPlay = false; if (idx > 0) { idx--; drawStep(); } };
        $('#chalkReplay').onclick = () => { if (st.say) Speech.speak(st.say, 'zh-CN'); };
        $('#chalkNext').onclick = () => {
          autoPlay = false;
          if (idx < steps.length - 1) { idx++; drawStep(); }
          else { idx = 0; autoPlay = true; drawStep(); }
        };
        if (st.say) Speech.speak(st.say, 'zh-CN');
        if (autoPlay && idx < steps.length - 1) {
          const waitMs = Math.max(4800, Math.min(9500, (st.say ? st.say.length : 20) * 230));
          UI._chalkTimer = setTimeout(() => {
            if (!ov.classList.contains('hidden') && idx < steps.length - 1) { idx++; drawStep(); }
          }, waitMs);
        }
      };
      drawStep();
    }
  };
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') UI.close(); });
  $('#avatarSwitch').onclick = () => UI.chooseAvatar();

  function syncBadgeHtml() {
    const st = Store.syncStatus, fc = Store.getFamilyCode();
    const txt = st === 'cloud' ? '☁️ 家庭已同步' : st === 'synced' ? '🟢 已与电脑同步' : st === 'syncing' ? '🟡 同步中...' : (fc ? '⚪ 家庭离线' : '📷 扫码绑定家庭');
    const cls = st === 'cloud' ? 'synced' : st;
    return `<button type="button" class="sync-pill ${cls}" id="syncBtn" title="点击扫码绑定家庭或立即同步">${txt}</button>`;
  }
  function refreshSide() {
    const s = Store.state, lv = Points.level(), av = curAvatar(), wp = curWeapon();
    document.title = `三角洲特训营 · 小学${Course.gradeLabel()}同步特训`;
    const avEl = $('#sideAvatar');
    if (avEl && avEl.dataset.avImg !== av.img) { avEl.dataset.avImg = av.img; avEl.src = av.img; }
    $('#brandSub').textContent = `${s.profile.name} · ${Course.semester().label}`;
    $('#sideRank').textContent = lv.name;
    const sw = $('#sideWeapon');
    if (sw && sw.dataset.wpId !== wp.id) {
      sw.dataset.wpId = wp.id;
      sw.innerHTML = `<img src="${wp.img}" alt="${esc(wp.name)}"><div class="side-weapon-name">🔫 ${esc(wp.name)} · 换枪</div>`;
      sw.onclick = () => UI.chooseWeapon();
    }
    $('#sidePoints').innerHTML = `特战积分<br><b>${fmt(s.points.balance)} 分</b><br>连续报到 ${Points.streak()} 天${syncBadgeHtml()}`;
    if (window.Pet && Pet.mount) Pet.mount();
    const sb = $('#syncBtn');
    if (sb) sb.onclick = () => {
      const fc = Store.getFamilyCode();
      UI.modal(`<h3>🏠 家庭云同步</h3>
        <div class="muted" style="margin-bottom:12px">扫描爸爸妈妈家长端顶部的<b>家庭二维码</b>，即可自动绑定并同步年级、作业清单、积分和军衔！</div>
        <div class="card" style="background:#f0fdf4;border-color:#86efac;margin-bottom:12px;text-align:center">
          <div style="font-size:13.5px;font-weight:700;color:#15803d;margin-bottom:10px">${fc ? '✅ 当前已绑定家庭' : '📷 尚未绑定家庭'}</div>
          <div class="row" style="justify-content:center;flex-wrap:wrap">
            <button class="btn green" id="scanBindFamilyBtn" style="margin:4px">📷 ${fc ? '重新扫码绑定家庭' : '扫家长二维码绑定'}</button>
            ${fc ? '<button class="btn ghost" id="syncNowBtn" style="margin:4px">🔄 立即同步</button>' : ''}
          </div>
        </div>
        ${Store.getChildren().length > 1 ? `<div class="card" style="background:#eff6ff;border-color:#93c5fd;margin-bottom:12px">
          <div style="font-weight:bold;color:#1d4ed8;margin-bottom:8px">👶 切换当前使用这台设备的孩子</div>
          <div class="row" style="flex-wrap:wrap">${Store.getChildren().map(ch => `<button type="button" class="btn small ${ch.id === Store.getChildId() ? 'orange' : 'ghost'}" style="margin:3px" data-mod-child="${ch.id}">${ch.id === Store.getChildId() ? '✅ ' : '👤 '}${esc(ch.name)}（${ch.grade}年级）</button>`).join('')}</div>
        </div>` : ''}
        <div style="text-align:right"><button class="btn ghost" onclick="UI.close()">关闭</button></div>`);
      document.querySelectorAll('[data-mod-child]').forEach(b => b.onclick = async () => {
        UI.close();
        UI.toast('🔄 正在切换孩子档案...');
        await Store.switchChild(b.dataset.modChild);
        go('home');
      });
      if ($('#scanBindFamilyBtn')) $('#scanBindFamilyBtn').onclick = () => {
        if (!window.QRScan) return UI.toast('扫码模块未加载');
        QRScan.open(async c => {
          Store.setFamilyCode(c);
          UI.toast('☁️ 已扫描家庭二维码，正在同步…');
          const r = await Store.pullFromCloudForce();
          if (r.ok) { UI.toast('✅ 家庭绑定成功，已同步家长设置与作业！'); go('home'); }
          else { await Store.sync(false); UI.toast('✅ 已绑定家庭'); refreshSide(); go('home'); }
        }, '扫家长二维码绑定');
      };
      if ($('#syncNowBtn')) $('#syncNowBtn').onclick = () => Store.sync(false).then(ok => { UI.toast(ok ? '☁️ 已与腾讯云同步完成！' : '⚪ 当前网络不佳，离线照常学习'); if (ok) UI.close(); });
    };
    renderDailyDock();
  }

  function renderDailyDock() {
    const el = $('#dailyDock');
    if (!el) return;
    const c = Points.campaignProgress();
    const sp = Points.specialProgress ? Points.specialProgress() : { done: 0, total: 8, rate: 0 };
    const baseDone = c.rate >= 100;
    const specDone = sp.rate >= 100;
    el.innerHTML = `
      <button type="button" class="dd-item dd-base ${baseDone ? 'dd-done' : ''}" id="ddBaseBtn" title="点击查看当日基础主线任务">
        <div class="dd-top">
          <span>${baseDone ? '✅ 今日作业已完成' : '📋 今日作业'} <span style="opacity:.78;font-weight:600">(${c.doneCount}/${c.totalCount})</span></span>
          <span class="dd-pct">${c.rate}%</span>
        </div>
        <div class="dd-bar"><i style="width:${c.rate}%"></i></div>
      </button>
      <button type="button" class="dd-item dd-spec ${specDone ? 'dd-done' : ''}" id="ddSpecBtn" title="点击去专项特训赚超高积分！">
        <div class="dd-top">
          <span>${specDone ? '👑 专项全满' : '🏆 专项作业'}<span class="dd-hot">🔥高积分</span></span>
          <span class="dd-pct">${sp.rate}%</span>
        </div>
        <div class="dd-bar"><i style="width:${sp.rate}%"></i></div>
      </button>`;
    const b1 = $('#ddBaseBtn');
    const b2 = $('#ddSpecBtn');
    if (b1) b1.onclick = () => go(c.rate < 100 && c.activeStep && (c.activeStep.id === 'school' || c.activeStep.id === 'extra' || c.activeStep.id === 'sync') ? 'homework' : 'home');
    if (b2) b2.onclick = () => go('special');
  }
  let prevSeasonPts = Points.seasonPoints();
  let prevRankName = Points.level().name;
  Points.onChange(() => {
    refreshSide();
    const curPts = Points.seasonPoints(), curLv = Points.level();
    if (curPts > prevSeasonPts) {
      const oldName = prevRankName;
      const rankUp = curLv.name !== prevRankName ? curLv : null;
      const newGuns = ARMORY.filter(g => prevSeasonPts < g.min && curPts >= g.min);
      prevSeasonPts = curPts; prevRankName = curLv.name;
      if (rankUp || newGuns.length) {
        setTimeout(() => UI.celebrateUnlock(rankUp, newGuns, oldName), 260);
      }
    } else {
      prevSeasonPts = curPts; prevRankName = curLv.name;
    }
  });
  Store.onSync((st, updated) => {
    refreshSide();
    if (updated) {
      const ae = document.activeElement;
      const aeTag = ae && ae.tagName ? ae.tagName.toUpperCase() : '';
      const typing = aeTag === 'INPUT' || aeTag === 'TEXTAREA' || aeTag === 'SELECT';
      const modalEl = document.getElementById('modal');
      const modalOpen = modalEl && !modalEl.classList.contains('hidden');
      if (typing || modalOpen) return;
      const active = document.querySelector('#nav a.active');
      if (active && !session) go(active.dataset.route);
    }
  });

  /* ================= 路由 ================= */
  const routes = {};
  function go(route, arg) {
    if (activeTimer) { clearInterval(activeTimer); activeTimer = null; }
    Speech.stop();
    document.querySelectorAll('#nav a, #mobileNav a').forEach(a => a.classList.toggle('active', a.dataset.route === route));
    const v = $('#view'); v.scrollTop = 0;
    (routes[route] || routes.home)(v, arg);
    refreshSide();
  }
  window.go = go;
  document.querySelectorAll('#nav a, #mobileNav a').forEach(a => a.onclick = () => go(a.dataset.route));

  /* ================= 首页：作战指挥部 ================= */
  routes.home = v => {
    const s = Store.state, today = Store.today(), day = Store.day(), av = curAvatar();
    const lv = Points.level();
    const pct = lv.next ? Math.min(100, Math.round((lv.seasonPts - lv.min) / (lv.next[0] - lv.min) * 100)) : 100;
    const camp = Points.campaignProgress();
    const rate = camp.rate;
    const hour = new Date().getHours();
    const hello = hour < 12 ? '早上好' : hour < 18 ? '下午好' : '晚上好';
    // 默认自动定位到当前正在闯关的那张地图
    let activeViewMapId = camp.activeMapId;
    v.innerHTML = `
      ${!Store.getFamilyCode() ? `<div class="card" id="inlineBindCard" style="margin-bottom:14px;background:#f0fdf4;border:2px solid #22c55e">
        <div class="row space" style="flex-wrap:wrap">
          <div style="margin:4px 0">
            <b style="font-size:16px;color:#15803d">🏠 扫码绑定家庭（自动同步家长作业与积分）</b>
            <div class="muted" style="font-size:13px;margin-top:2px">打开家长端顶部的「家庭配对二维码」，点击右侧按钮扫一扫即可</div>
          </div>
          <div class="row" style="margin:4px 0">
            <button type="button" class="btn green" id="inlineScanBindBtn">📷 扫家长二维码</button>
          </div>
        </div>
      </div>` : ''}
      ${(() => {
        const chs = Store.getChildren(), cid = Store.getChildId();
        if (chs.length <= 1) return '';
        const picked = Store.hasPickedChild();
        return `<div class="card" style="margin-bottom:14px;background:${picked ? '#eff6ff' : '#fef3c7'};border:2px solid ${picked ? '#60a5fa' : '#f59e0b'}">
          <div class="row space" style="gap:10px;flex-wrap:wrap">
            <div>
              <b style="font-size:15.5px;color:${picked ? '#1d4ed8' : '#b45309'}">${picked ? '👦 当前账号：' + esc(s.profile.name) + '（可点右侧切换）' : '👶 请选择这台设备属于哪位小特种兵：'}</b>
              ${!picked ? '<div class="muted" style="font-size:12.5px">选好后这台平板会永久记住你的专属作业与赏金！</div>' : ''}
            </div>
            <div class="row" style="gap:8px;flex-wrap:wrap">
              ${chs.map(ch => `<button type="button" class="btn small ${ch.id === cid && picked ? 'orange' : 'green'}" data-pick-child="${ch.id}">${ch.id === cid && picked ? '✅ ' : '👤 '}${esc(ch.name)}（${ch.grade}年级）</button>`).join('')}
            </div>
          </div>
        </div>`;
      })()}
      <div class="cf-banner">
        <div class="cf-banner-left">
          <div>
            <div class="cf-tag">🔺 ${esc(av.name)} · ${lv.name} · 🔫 ${esc(curWeapon().name)}</div>
            <h1>${hello}，${esc(s.profile.name)}！按地图顺序闯关领赏金！</h1>
            <div class="sub">${today}${camp.isWeekend ? '（周末特训）' : ''} · ${Course.semester().label} · 主线进度 ${camp.doneCount}/${camp.totalCount} 步（作业完成率 ${rate}%）</div>
          </div>
        </div>
        <div class="cf-banner-right">
          <div style="text-align:right;font-size:12.5px;color:#fde68a;font-weight:700;background:rgba(15,23,42,0.55);padding:6px 10px;border-radius:10px;border:1px solid rgba(251,191,36,0.35)">
            ${rate === 100 ? '🏆 今日全图通关！' : `🎯 下一步：${camp.activeStep.num} ${esc(camp.activeStep.name)}`}
          </div>
          <img class="cf-hero-img" id="heroSwitch" src="${av.img}" alt="${esc(av.name)}" title="点击更换三角洲特战干员">
        </div>
      </div>
      <div id="tacticalMapBox"></div>
      <div class="home-stats-compact">
        <div class="card stat"><div class="num">${fmt(s.points.balance)} 分</div><div class="lbl">可用积分</div></div>
        <div class="card stat"><div class="num">${fmt(Points.todayPoints())} 分</div><div class="lbl">今日已赚赏金</div></div>
        <div class="card stat"><div class="num" style="color:${rate === 100 ? 'var(--green)' : 'var(--orange)'}">${rate}%</div><div class="lbl">今日作业完成率</div></div>
        <div class="card stat"><div class="num">${Points.streak()} 天</div><div class="lbl">连续报到天数</div></div>
      </div>
      <div class="card" style="margin-top:12px">
        <div class="row space"><b>🎖️ ${Course.semester().label}军衔：${lv.name}（本学期战功 ${fmt(lv.seasonPts)} 分）</b><span class="muted">${lv.next ? '距离晋升 ' + lv.next[1] + ' 还差 ' + fmt(lv.next[0] - lv.seasonPts) + ' 分' : '已晋升本学期最高军衔！'}</span></div>
        <div class="progress" style="margin-top:8px"><div style="width:${pct}%"></div></div>
      </div>
      ${window.WeekendMonopoly ? WeekendMonopoly.renderBannerHtml() : ''}`;
    v.querySelectorAll('[data-pick-child]').forEach(b => b.onclick = async () => {
      UI.toast('🔄 正在切换孩子档案...');
      await Store.switchChild(b.dataset.pickChild);
      go('home');
    });
    if ($('#inlineScanBindBtn')) {
      $('#inlineScanBindBtn').onclick = () => {
        if (!window.QRScan) return UI.toast('扫码模块未加载');
        QRScan.open(async c => {
          Store.setFamilyCode(c);
          UI.toast('☁️ 已扫描家庭二维码，正在同步…');
          const r = await Store.pullFromCloudForce();
          if (r.ok) { UI.toast('✅ 家庭绑定成功，已同步家长设置与作业！'); go('home'); }
          else { await Store.sync(false); UI.toast('✅ 已绑定家庭'); go('home'); }
        }, '扫家长二维码绑定');
      };
    }
    if ($('#openWeekendMonoBtn')) $('#openWeekendMonoBtn').onclick = () => go('monopoly');
    $('#heroSwitch').onclick = () => UI.chooseAvatar();

    const pinMeta = {
      checkin:  { cls: 'preview', ico: '🎯', run: () => { Points.checkin(); go('home'); } },
      preview:  { cls: 'preview', ico: '📖', run: () => {
        const subs = Course.enabledSubjects();
        const nextUnprev = subs.find(sub => !(day.flags.lesson && day.flags.lesson[sub])) || subs[0];
        go('learn', nextUnprev);
      } },
      school:   { cls: 'school',  ico: '🏫', run: () => go('homework', 'school') },
      extra:    { cls: 'sync',    ico: '🚀', run: () => go('homework', 'extra') },
      sync:     { cls: 'sync',    ico: '⚔️', run: () => go('homework', 'sync') },
      oral:     { cls: 'special', ico: '⚡', run: () => go('oral') },
      repeat:   { cls: 'special', ico: '🎧', run: () => go('repeat') },
      exam:     { cls: 'school',  ico: '📝', run: () => go('exam') },
      mistakes: { cls: 'special', ico: '💣', run: () => go('mistakes') },
      extract:  { cls: 'extract', ico: '🚁', run: () => {
        const firstExtract = !Store.day().flags.extracted;
        Store.day().flags.extracted = true;
        Store.save();
        if (firstExtract) Points.extractDone();
        if (firstExtract && curWeapon().id === 'pkm' && window.Pet && Pet.addOrbs) {
          Pet.addOrbs(5, '🔥 PKM 巅峰火力全图撤离奖励');
        }
        UI.celebrateExtract('全战区 4 大地图', Points.todayPoints());
        go('home');
      } }
    };

    const renderTacticalMap = () => {
      const box = $('#tacticalMapBox');
      if (!box) return;
      const c = Points.campaignProgress();
      const mp = DELTA_MAPS.find(m => m.id === activeViewMapId) || DELTA_MAPS[0];
      const mSteps = c.steps.filter(st => st.map === mp.id);
      const coords = mSteps.length === 2
        ? [{ x: 28, y: 54 }, { x: 72, y: 46 }]
        : [{ x: 20, y: 58 }, { x: 50, y: 38 }, { x: 80, y: 56 }];
      const pins = mSteps.map((st, idx) => {
        const meta = pinMeta[st.id] || { cls: 'special', ico: '🎯', run: () => {} };
        const pos = coords[idx] || { x: 50, y: 50 };
        const isExtractReady = st.id === 'extract' && st.unlocked && !st.done;
        return {
          id: st.id, x: pos.x, y: pos.y,
          cls: meta.cls + (st.done ? ' done' : (isExtractReady ? ' ready' : '')),
          ico: st.done ? '✅' : (!st.unlocked ? '🔒' : meta.ico),
          label: st.label,
          st,
          act: () => {
            if (!st.unlocked && st.lockedBy) {
              UI.toast(`🔒 请先完成上一步：【${st.lockedBy.num} ${st.lockedBy.name}】！`);
              activeViewMapId = st.lockedBy.map;
              renderTacticalMap();
              return;
            }
            meta.run();
          }
        };
      });
      const polyPts = pins.map(p => `${p.x},${p.y}`).join(' ');
      const ms = c.mapStatus[mp.id] || { cleared: 0, total: pins.length, done: false, unlocked: false };

      const mode = getCurMapMode();
      const mapOps = (day.flags && day.flags.mapOps) || {};
      const mCfg = (QB.MAP_MISSIONS[mp.id] && QB.MAP_MISSIONS[mp.id][mode]) || QB.MAP_MISSIONS.dam.conf;
      const mKey = mp.id + '_' + mode;
      const mDone = !!mapOps[mKey];
      const confDone = !!mapOps[mp.id + '_conf'];
      const secDone = !!mapOps[mp.id + '_secret'];

      box.innerHTML = `<div class="tmap-card">
        <div class="tmap-head">
          <div>
            <div class="tmap-title">🗺️ 三角洲闯关导航 · ${mp.stars} ${esc(mp.name)}</div>
            <div style="font-size:12px;color:#94a3b8;margin-top:2px">全图主线总进度：<b>${c.doneCount}/${c.totalCount} 步（${c.rate}%）</b>${c.isWeekend ? ' · 含周末必练考卷' : ''} · 按顺序做完上一步解锁下一步</div>
          </div>
          <div class="tmap-tabs">
            ${DELTA_MAPS.map(m => {
              const stM = c.mapStatus[m.id] || { cleared: 0, total: 1 };
              const mPct = stM.total ? Math.round(stM.cleared / stM.total * 100) : 0;
              const badge = stM.done ? ' 100% ✅' : (stM.unlocked ? (' ' + mPct + '%') : ' 🔒');
              return `<button type="button" class="tmap-tab ${m.id === mp.id ? 'active' : ''}" data-mapid="${m.id}">${m.stars} ${esc(m.name)}${badge}</button>`;
            }).join('')}
          </div>
        </div>
        <div class="tmap-mode-bar">
          <div class="tmap-modes">
            <button type="button" class="tmap-mode-btn ${mode === 'conf' ? 'on-conf' : ''}" data-mapmode="conf">🟠 机密行动${confDone ? ' ✅' : ''}</button>
            <button type="button" class="tmap-mode-btn ${mode === 'secret' ? 'on-secret' : ''}" data-mapmode="secret">🔴 绝密行动${secDone ? ' ✅' : ''}</button>
          </div>
          <span style="font-size:11.5px;color:#94a3b8">选修副本：${(confDone ? 1 : 0) + (secDone ? 1 : 0)}/2 通关</span>
        </div>
        <div class="tmap-stage" style="background-image:url('${mp.img}')">
          <div class="tmap-hud">📡 本图进度：${ms.cleared}/${ms.total} 步（${ms.total ? Math.round(ms.cleared / ms.total * 100) : 0}%） · ${ms.done ? '🟢 本图已通关，前往下一战区' : (ms.unlocked ? '🟡 当前作战中 · 点击亮起据点出发' : '🔒 请先通关前序战区')}</div>
          <svg class="tmap-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
            <polyline points="${polyPts}" fill="none" stroke="rgba(52,211,153,0.78)" stroke-width="0.9" stroke-dasharray="2.4,1.8"/>
          </svg>
          ${pins.map(p => `<button type="button" class="tmap-pin ${p.cls}" data-pin="${p.id}" style="left:${p.x}%;top:${p.y}%;${!p.st.unlocked && !p.st.done ? 'opacity:0.72;' : ''}">
            <span class="tmap-dot">${p.ico}</span>
            <span class="tmap-label">${esc(p.label)}</span>
          </button>`).join('')}
          <div class="tmap-live-prog">
            <div class="tmap-live-top">
              <span>🎯 今日基础主线推进：${c.doneCount}/${c.totalCount} 步</span>
              <span style="color:${c.rate >= 100 ? '#4ade80' : '#fbbf24'};font-size:14px">${c.rate}%</span>
            </div>
            <div class="tmap-live-bar"><i style="width:${c.rate}%"></i></div>
          </div>
        </div>
        <div class="tmap-op-strip ${mode === 'secret' ? 'secret-mode' : ''}">
          <div class="tmap-op-info">
            <div class="tmap-op-name">${mode === 'secret' ? '🔴 绝密选修副本' : '🟠 机密选修副本'} · ${esc(mCfg.name)}（+${fmt(mCfg.reward)} 分）</div>
            <div class="tmap-op-desc">${esc(mCfg.desc)}</div>
          </div>
          <button type="button" class="btn small ${mDone ? 'green' : (mode === 'secret' ? 'red' : 'orange')}" id="startMapOpBtn">${mDone ? '✅ 今日已清剿 · 再练' : '🚀 立即出击'}</button>
        </div>
        <div class="tmap-foot">
          <span>🏆 专项完成率 <b style="color:#fbbf24">${(Points.specialProgress ? Points.specialProgress().rate : 0)}%</b>（积分超高🔥 <a href="javascript:void(0)" onclick="go('special')" style="color:#fde047;text-decoration:underline;font-weight:800">立即去赚高分 ➡</a>）</span>
          <span style="color:#fbbf24;font-weight:bold">今日已带出：${fmt(Points.todayPoints())} 分</span>
        </div>
      </div>`;
      box.querySelectorAll('[data-mapid]').forEach(btn => btn.onclick = () => {
        activeViewMapId = btn.dataset.mapid;
        setCurMap(activeViewMapId);
        renderTacticalMap();
      });
      box.querySelectorAll('[data-mapmode]').forEach(btn => btn.onclick = () => {
        setCurMapMode(btn.dataset.mapmode);
        renderTacticalMap();
      });
      if ($('#startMapOpBtn')) $('#startMapOpBtn').onclick = () => {
        const res = QB.mapMission(mp.id, mode);
        startQuiz({
          mode: 'mapop',
          subject: 'math',
          mapId: mp.id,
          mapMode: mode,
          missionKey: mKey,
          passScore: res.cfg.pass,
          reward: res.cfg.reward,
          title: `${mp.name}·${mode === 'secret' ? '绝密' : '机密'}｜${res.cfg.name}`,
          questions: res.questions
        });
      };
      box.querySelectorAll('[data-pin]').forEach(btn => btn.onclick = () => {
        const p = pins.find(x => x.id === btn.dataset.pin);
        if (p && p.act) p.act();
      });
    };
    renderTacticalMap();
  };

  /* ================= 课本同步 ================= */
  let learnState = { sub: 'chinese', unit: null };
  routes.learn = (v, sub) => {
    if (sub) { learnState.sub = sub; learnState.unit = null; }
    const subj = Course.subject(learnState.sub);
    const curIdx = Course.unitIndex(learnState.sub);
    const uIdx = learnState.unit === null ? curIdx : learnState.unit;
    const u = subj.units[uIdx];
    const semLabel = Course.semester().label;
    const read = Store.day().flags.lesson && Store.day().flags.lesson[learnState.sub];
    v.innerHTML = `
      <h1>📖 课本同步</h1>
      <div class="sub">${semLabel} · 和学校课本同步预习。${subj.verified ? '' : '<span class="pill orange">目录待家长核对</span>'}</div>
      <div class="row" style="margin-bottom:16px">${Course.enabledSubjects().map(s => `<button class="btn ${s === learnState.sub ? '' : 'ghost'}" data-sub="${s}">${C.subjectIcon[s]} ${subName(s)}</button>`).join('')}</div>
      <div class="grid learn-grid">
        <div class="card">
          <h3>${subName(learnState.sub)} · ${esc(subj.edition)}</h3>
          <div class="muted" style="margin-bottom:10px">${esc(subj.note)}</div>
          <ul class="unit-list">${subj.units.map((x, i) => `<li class="${i === uIdx ? 'current' : ''} ${i < curIdx ? 'done' : ''}" data-u="${i}" style="cursor:pointer"><span>${esc(x.title)}</span>${i === curIdx ? '<span class="pill">当前进度</span>' : i < curIdx ? '<span class="pill green">已学</span>' : ''}</li>`).join('')}</ul>
        </div>
        <div class="card b-${learnState.sub}" id="learnDetailCard">
          <div class="row space" style="align-items:center">
            <h2 style="margin:0;font-size:20px">${esc(u.title)}</h2>
            <div class="row" style="flex-wrap:wrap">
              <button class="btn small purple" id="maicLessonBtn" style="margin:0 6px 6px 0">🎬 小队动画微课</button>
              <label class="btn small orange" style="margin:0 6px 6px 0" title="对着孩子手里真实课本拍 1~2 页，100%按真课本讲 6 幕微课">📸 拍课本页讲微课<input type="file" id="maicPhotoIn" accept="image/*" multiple capture="environment" class="hidden"></label>
              <button class="btn small ghost" id="readKp" style="margin:0 6px 6px 0">🔊 读给我听</button>
              ${learnState.sub === 'english' ? `<button class="btn small purple" onclick="go('repeat')" style="margin:0 6px 6px 0">🎧 英语复读</button>` : ''}
              <button class="btn small ghost" id="bookBtn" style="margin:0 0 6px 0">🌐 智慧教材</button>
            </div>
          </div>

          <div style="margin-top:16px">
            <div style="font-size:15px;font-weight:900;color:#1e293b;margin-bottom:8px">📚 本单元课文 / 专题 <span class="muted" style="font-size:12px;font-weight:600">（点任意一篇直接进入名师动画精讲）</span></div>
            <div class="row" style="flex-wrap:wrap">
              ${u.lessons.map((l, li) => `<button type="button" class="btn small ghost" data-lesson-idx="${li}" style="font-size:15px;font-weight:800;padding:8px 14px;background:#fff;border:1.5px solid #cbd5e1;color:#0f172a;margin:0 8px 8px 0">📖 ${esc(l)}</button>`).join('')}
            </div>
          </div>

          <div style="margin-top:14px;padding:12px 14px;background:rgba(255,255,255,0.65);border:1px solid #e2e8f0;border-radius:12px">
            <div style="font-size:14.5px;font-weight:900;color:#334155;margin-bottom:8px">💡 本单元核心知识目标</div>
            <ol class="kp" style="margin:0;padding-left:20px;font-size:14.5px;line-height:1.7;color:#1e293b">${u.keypoints.map(k => `<li style="margin-bottom:4px">${esc(k)}</li>`).join('')}</ol>
          </div>

          <div id="xylPanel" style="margin-top:16px;padding:14px;background:#fff7ed;border:1.5px solid #fdba74;border-radius:14px">
            <div class="row space" style="margin-bottom:10px;align-items:center">
              <div style="font-size:15.5px;font-weight:900;color:#c2410c">📘 同步分层特训（${Course.semester().label} · ${subName(learnState.sub)}）</div>
              ${uIdx === curIdx ? (read
                ? `<span class="pill green" style="font-size:12.5px">✅ 今日预复习已达标</span>`
                : `<span class="pill orange" style="font-size:12.5px">🎁 完成任意一关即领 +${fmt(Points.val('lessonRead'))} 分</span>`) : ''}
            </div>
            <div class="row" style="flex-wrap:wrap">
              <button type="button" class="btn green" id="xylBase" style="margin:0 8px 8px 0">① 基础过关（6题 · +${fmt(Points.val('lessonRead'))} 分）</button>
              <button type="button" class="btn" id="xylMid" style="margin:0 8px 8px 0">② 能力提升（8题 · +0.08 分）</button>
              <button type="button" class="btn purple" id="xylHard" style="margin:0 8px 8px 0">③ 思维拓展（6题 · +0.10 分）</button>
              <label class="btn orange" style="margin:0 0 8px 0">📸 拍纸质练习册 AI 批改<input type="file" id="xylPhotoIn" accept="image/*" multiple capture="environment" class="hidden"></label>
            </div>
            <div class="muted" style="font-size:12.5px;margin-top:4px">📌 完成「① 基础过关」即算本科目今日课本预复习通关（解锁下一步作战任务）；②/③ 关正确率 ≥80% 额外再领分层赏金！</div>
            <div id="xylFbBox" class="hidden" style="margin-top:10px"></div>
          </div>
        </div>
      </div>`;
    v.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => { learnState = { sub: b.dataset.sub, unit: null }; go('learn'); });
    v.querySelectorAll('[data-u]').forEach(li => li.onclick = () => {
      learnState.unit = Number(li.dataset.u);
      go('learn');
      setTimeout(() => { const dc = $('#learnDetailCard'); if (dc && dc.scrollIntoView) dc.scrollIntoView(true); }, 60);
    });
    $('#readKp').onclick = () => Speech.speak(u.title.replace(/·/g, '，') + '。' + u.keypoints.join('。'), 'zh-CN');
    if ($('#maicLessonBtn')) $('#maicLessonBtn').onclick = () => window.MAIC && MAIC.openLesson(learnState.sub, subName(learnState.sub), u);
    if ($('#maicPhotoIn')) $('#maicPhotoIn').onchange = e => {
      const files = e.target.files;
      if (files && files.length && window.MAIC && MAIC.openFromPhoto) {
        MAIC.openFromPhoto(files, learnState.sub, subName(learnState.sub), u);
      }
      e.target.value = '';
    };
    v.querySelectorAll('[data-lesson-idx]').forEach(btn => btn.onclick = () => {
      const li = Number(btn.dataset.lessonIdx);
      const lName = u.lessons[li] || '';
      if (window.MAIC) MAIC.openLesson(learnState.sub, subName(learnState.sub), u, false, lName);
    });
    if ($('#xylBase')) $('#xylBase').onclick = () => startQuiz({ mode: 'preview', subject: learnState.sub, title: `同步分层练·基础过关 · ${subName(learnState.sub)} · ${u.title}`, questions: QB.make(learnState.sub, u.id, 6) });
    if ($('#xylMid')) $('#xylMid').onclick = () => startQuiz({ mode: 'mapop', subject: learnState.sub, missionKey: 'xyl_mid_' + learnState.sub + '_' + u.id, reward: 0.08, passScore: 80, markPreview: true, title: `同步分层练·能力提升 · ${subName(learnState.sub)} · ${u.title}`, questions: QB.make(learnState.sub, u.id, 8) });
    if ($('#xylHard')) $('#xylHard').onclick = () => startQuiz({ mode: 'mapop', subject: learnState.sub, missionKey: 'xyl_hard_' + learnState.sub + '_' + u.id, reward: 0.10, passScore: 80, markPreview: true, title: `同步分层练·思维拓展 · ${subName(learnState.sub)} · ${u.title}`, questions: QB.homework(learnState.sub, 6) });
    if ($('#xylPhotoIn')) $('#xylPhotoIn').onchange = async e => {
      const files = e.target.files; if (!files || !files.length) return;
      const box = $('#xylFbBox');
      box.classList.remove('hidden');
      box.innerHTML = `<div class="muted">🤖 AI 教官正在批改你的纸质练习册，请稍等 5~10 秒...</div>`;
      try {
        const urls = [];
        for (const f of Array.from(files).slice(0, 4)) urls.push(await AIHelper.compressImage(f, 1200, 0.82));
        const fb = (window.AIHelper && AIHelper.cleanMathText) ? AIHelper.cleanMathText(await AIHelper.checkHomeworkPhoto(`${u.title} 纸质同步练习`, subName(learnState.sub), urls)) : await AIHelper.checkHomeworkPhoto(`${u.title} 纸质同步练习`, subName(learnState.sub), urls);
        const gotPrev = Points.lessonRead(learnState.sub);
        box.innerHTML = `<div class="explain" style="max-height:45vh;overflow-y:auto">${esc(fb)}</div>${gotPrev > 0 ? `<div style="margin-top:6px;color:var(--green);font-weight:800">🎉 纸质练习批改完成，已同步点亮今日预复习并奖励 +${fmt(gotPrev)} 分！</div>` : ''}`;
      } catch (err) {
        box.innerHTML = `<div style="color:var(--red)">❌ ${esc(err.message)}</div>`;
      }
    };
    $('#bookBtn').onclick = () => {
      const semDir = Course.semester().label;
      const fileName = subName(learnState.sub) + '.pdf';
      const local = `../textbooks/${semDir}/${fileName}`;
      if (window.AndroidBridge && window.AndroidBridge.openPdf) {
        UI.modal(`<h3>🌐 国家中小学智慧教育平台（${semDir} · ${subName(learnState.sub)}）</h3>
          <p><a class="btn green big" style="width:100%;text-align:center" href="${C.officialLinks.platform}" target="_blank">🌐 在线免费看官方正版课本（免下载）</a></p>
          <p class="muted">在国家中小学智慧教育平台选择：小学 → ${Course.gradeLabel()} → ${subName(learnState.sub)} → ${esc(subj.edition)}</p>
          <hr style="border:none;border-top:1px solid var(--border);margin:14px 0">
          <p><button class="btn ghost" style="width:100%" id="androidOpenPdf">📁 打开电脑已下载的本地 PDF（离线缓存）</button></p>
          <div style="text-align:right;margin-top:12px"><button class="btn ghost" onclick="UI.close()">关闭</button></div>`);
        $('#androidOpenPdf').onclick = () => {
          UI.close();
          window.AndroidBridge.openPdf(semDir, fileName, Store.apiBase());
        };
        return;
      }
      UI.modal(`<h3>📖 打开电子课本（${semDir} · ${subName(learnState.sub)}）</h3>
        <p><a class="btn green" href="${C.officialLinks.platform}" target="_blank">🌐 在线免费看官方正版课本（免下载 · 推荐）</a></p>
        <p class="muted">国家中小学智慧教育平台：小学 → ${Course.gradeLabel()} → ${subName(learnState.sub)} → ${esc(subj.edition)}</p>
        <p style="margin-top:14px"><a class="btn ghost" href="${local}" target="_blank">📁 打开本地已下载 PDF</a> <span class="muted">textbooks/${semDir}/${fileName}</span></p>
        <div style="text-align:right"><button class="btn ghost" onclick="UI.close()">关闭</button></div>`);
    };
  };

  /* ================= 专项训练（语数英科期末压轴大题） ================= */
  routes.special = (v, sub) => {
    if (window.SpecialTrain) SpecialTrain.render(v, sub);
  };

  /* ================= 每日作战作业（先完成签到与课本预复习 → 学校作业 → 拓展作业 → 同步巩固） ================= */
  const hwPhotoQueue = {}; // itemId -> [dataUrl, ...] 多图连拍暂存队列（支持试卷正反面/多页/附课本页拍完后一键审核）
  routes.homework = (v, section) => {
    Points.updateCompletion();
    const day = Store.day(), rate = Points.syncQuizRate(), plan = Store.plan();
    const camp = Points.campaignProgress();
    const prereqBlock = !camp.byId.school.unlocked ? camp.byId.school.lockedBy : null;
    const schoolDone = plan.school.filter(x => x.done).length;
    const schoolAllDone = plan.school.length === 0 || schoolDone === plan.school.length;
    const syncUnlocked = !!(camp.byId.sync && camp.byId.sync.unlocked);
    const syncLockBy = !syncUnlocked ? (camp.byId.sync && camp.byId.sync.lockedBy) : null;
    const tagFor = s => s === 'other' ? '<span class="pill">📌 综合</span>' : subTag(s);
    const fbBadge = fb => {
      if (/照片不符|科目不符|内容不符|传错|不是.{0,6}作业|空白|未完成/.test(fb)) return { cls: 'red', label: '🚫 照片不符', color: '#dc2626' };
      const firstLine = String(fb || '').split(/\n/)[0] || '';
      if (/全对|全部正确|完全正确/.test(firstLine)) return { cls: 'green', label: '✅ 全对', color: '#15803d' };
      if (/部分错误|错题|有[1-9一二两三四五]道|需要修改|漏题/.test(fb)) return { cls: 'orange', label: '⚠️ 部分错误', color: '#c2410c' };
      return { cls: '', label: '📝 已批改', color: '#0369a1' };
    };
    const extractPraise = fb => {
      const m = String(fb || '').match(/(?:🌟\s*鼓励[:：]|鼓励[:：])\s*([^\n]+)/);
      if (m) return m[1].trim();
      const lines = String(fb || '').split(/\n+/).map(s => s.trim()).filter(Boolean);
      return lines[lines.length - 1] || fb;
    };
    const renderFbFold = (fb, title, itemObj) => {
      if (!fb) return '';
      fb = (window.AIHelper && AIHelper.cleanMathText) ? AIHelper.cleanMathText(fb) : fb;
      const b = fbBadge(fb);
      const isMismatch = b.cls === 'red';
      const hasErrors = b.cls === 'orange' || /错题较多/.test(fb);
      return `<details style="margin-top:8px"${isMismatch ? ' open' : ''}>
        <summary style="cursor:pointer;font-weight:bold;color:${b.color};user-select:none">
          <span class="pill ${b.cls}">${b.label}</span> ${title}（点击展开/收起评语）
        </summary>
        <div class="explain" style="margin-top:6px">${esc(fb)}
          <div class="row" style="margin-top:8px;gap:8px">
            <button type="button" class="btn small ghost" data-read-fb="${esc(extractPraise(fb))}" style="margin:0 6px 6px 0">📻 听指挥部表扬</button>
            <button type="button" class="btn small ghost" data-read-fb="${esc(fb)}" style="margin:0 6px 6px 0">📻 听指挥部评语</button>
            ${hasErrors && itemObj ? `<button type="button" class="btn small" data-maic-hw="${esc(itemObj.id)}" style="margin:0 0 6px 0">🎬 召唤小队白板讲错题</button>` : ''}
          </div>
        </div>
      </details>`;
    };

    const isDesktopCam = !/Android|iPhone|iPad|iPod|HarmonyOS/i.test(navigator.userAgent || '') && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    const renderQueueBox = (itemId, isExtra) => {
      const q = hwPhotoQueue[itemId];
      if (!q || !q.length) return '';
      return `<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#fffbeb;border:1.5px solid #f59e0b">
        <div class="row space" style="flex-wrap:wrap;margin-bottom:6px">
          <span style="font-size:12.5px;font-weight:800;color:#92400e">📸 已拍 <b>${q.length}</b> 张（试卷正反面/多页/课本原页可继续连拍）</span>
          <button type="button" class="btn small green" data-audit-id="${esc(itemId)}" data-audit-extra="${isExtra ? '1' : '0'}">✅ 拍完了，一键审核（共 ${q.length} 张）</button>
        </div>
        <div class="row" style="flex-wrap:wrap">
          ${q.map((u, qi) => `<div style="position:relative;display:inline-block;margin:0 8px 4px 0">
            <img src="${u}" alt="已拍${qi + 1}" style="width:54px;height:54px;object-fit:cover;border-radius:7px;border:1.5px solid #cbd5e1;display:block">
            <button type="button" data-del-q="${esc(itemId)}" data-del-qi="${qi}" style="position:absolute;top:-5px;right:-5px;width:18px;height:18px;border-radius:50%;border:none;background:#dc2626;color:#fff;font-size:11px;font-weight:900;line-height:18px;padding:0;cursor:pointer">×</button>
          </div>`).join('')}
        </div>
      </div>`;
    };

    const schoolCardHtml = plan.school.length ? `
      <div class="card" id="hwSecSchool" style="border-top:4px solid #0284c7;margin-bottom:16px">
        <div class="row space">
          <h2 style="margin:0">🏫 第一关：今日学校作业清单（${schoolDone}/${plan.school.length}）</h2>
          ${schoolAllDone ? '<span class="pill green">✅ 全部完成（每项 +' + fmt(Points.val('schoolHwItem')) + ' + 全清 +' + fmt(Points.val('schoolHwAll')) + '）</span>' : '<span class="pill orange">每做 1 项 +' + fmt(Points.val('schoolHwItem')) + '，全清再 +' + fmt(Points.val('schoolHwAll')) + '</span>'}
        </div>
        <div class="muted" style="margin:6px 0 12px">支持<b>连拍多张</b>（如试卷正反面、多页作业、或附拍课本原页对照），全部拍完后再点<b>「✅ 拍完了，一键审核」</b>统一批改！</div>
        ${plan.school.map((item, idx) => `<div style="padding:12px;border-radius:10px;background:${item.done ? '#f0fdf4' : '#f8fafc'};border:1px solid ${item.done ? '#86efac' : 'var(--border)'};margin-bottom:10px">
          <div class="row space" style="flex-wrap:wrap">
            <div style="font-size:15.5px;margin-bottom:4px">${item.done ? '✅' : '⬜'} ${tagFor(item.subject)} ${item.fromDate ? `<span class="pill orange" style="margin-right:4px">📌 补做 ${esc(item.fromDate.slice(5))}</span>` : ''}<b>${idx + 1}. ${esc(item.text)}</b></div>
            <div class="row" style="flex-wrap:wrap">
              ${isDesktopCam
                ? `<button type="button" class="btn small green" style="margin:0 6px 4px 0" data-cam-school="${item.id}">📸 摄像头拍一张</button>`
                : `<label class="btn small green" style="margin:0 6px 4px 0">📸 拍一张<input type="file" accept="image/*" capture="environment" class="hidden" data-photo-school="${item.id}"></label>`}
              <label class="btn small ghost" style="margin:0 6px 4px 0">🖼️ ${isDesktopCam ? '本地选图' : '相册多选'}<input type="file" accept="image/*" multiple class="hidden" data-photo-school="${item.id}"></label>
              ${item.done ? '<span class="pill green">已通过</span>' : `<button class="btn small ghost" data-pass-school="${item.id}" style="margin:0 0 4px 0">✔ 家长验收</button>`}
            </div>
          </div>
          ${renderQueueBox(item.id, false)}
          ${renderFbFold(item.feedback, 'AI 教官批改', item)}
        </div>`).join('')}
      </div>` : `<div class="card" style="background:#f8fafc;margin-bottom:16px">
        <div class="muted">💡 提示：家长在「家长管理后台」上传今天的钉钉作业截图后，这里会自动出现 <b>🏫 第一关：学校当天作业清单</b>（支持连拍正反面一键 AI 批改）。</div>
      </div>`;

    const planHtml = `${schoolCardHtml}
      <div class="card" style="border-top:4px solid #8b5cf6;margin-bottom:18px;${schoolAllDone ? '' : 'opacity:.72'}">
        <div class="row space">
          <h2 style="margin:0">🚀 第二关：每日固定拓展清单（每项 +${fmt(Points.val('extraHwItem'))} 分，不封顶做得多拿得多）</h2>
          ${schoolAllDone ? '<span class="pill green">🔓 已解锁</span>' : '<span class="pill red">🔒 请先完成上方全部学校作业</span>'}
        </div>
        <div class="muted" style="margin:6px 0 12px">${schoolAllDone ? '每项均可连拍多页后点「✅ 拍完了，一键审核」（科学点「⚡ 去练习」随机答 5 题自动完成）！' : '完成学校当天全部作业后，这里会自动解锁，完成后可再赚额外积分！'}</div>
        ${plan.extra.map((item, idx) => {
          const validAct = (item.action === 'oral' && item.subject !== 'math') ? '' : (item.action === 'repeat' && item.subject !== 'english') ? '' : (item.action || '');
          return `<div style="padding:12px;border-radius:10px;background:${item.done ? '#f0fdf4' : '#f8fafc'};border:1px solid ${item.done ? '#86efac' : 'var(--border)'};margin-bottom:8px">
          <div class="row space" style="flex-wrap:wrap">
            <div style="margin-bottom:4px">${item.done ? '✅' : '⬜'} ${tagFor(item.subject)} ${idx + 1}. ${esc(item.text)}</div>
            <div class="row" style="flex-wrap:wrap">
              ${validAct && schoolAllDone ? `<button class="btn small orange" data-go-act="${validAct}" data-go-sub="${esc(item.subject || '')}" style="margin:0 6px 4px 0">⚡ 去练习</button>` : ''}
              ${schoolAllDone && !item.done ? `${isDesktopCam
                ? `<button type="button" class="btn small green" style="margin:0 6px 4px 0" data-cam-extra="${item.id}">📸 摄像头拍一张</button>`
                : `<label class="btn small green" style="margin:0 6px 4px 0">📸 拍一张<input type="file" accept="image/*" capture="environment" class="hidden" data-photo-extra="${item.id}"></label>`}<label class="btn small ghost" style="margin:0 6px 4px 0">🖼️ ${isDesktopCam ? '本地选图' : '相册选图'}<input type="file" accept="image/*" multiple class="hidden" data-photo-extra="${item.id}"></label><button class="btn small ghost" data-pass-extra="${item.id}" style="margin:0 0 4px 0">✔ 验收领赏金</button>` : ''}
              ${item.done ? '<span class="pill green">已完成</span>' : ''}
            </div>
          </div>
          ${renderQueueBox(item.id, true)}
          ${renderFbFold(item.feedback, 'AI 教官批改', item)}
        </div>`;
        }).join('') || '<div class="muted">今天没有额外课外拓展项</div>'}
      </div>`;

    v.innerHTML = `<h1>✏️ 每日作战作业</h1>
      <div class="card" style="margin-bottom:14px;padding:12px 14px">
        <div class="row space"><b>🗺️ 今日全图作业完成率：${camp.rate}%（${camp.doneCount}/${camp.totalCount} 步）</b><span class="pill ${camp.rate === 100 ? 'green' : 'orange'}">${camp.rate === 100 ? '✅ 全部通关' : '当前：' + camp.activeStep.num + ' ' + esc(camp.activeStep.name)}</span></div>
        <div class="progress" style="margin-top:8px"><div style="width:${camp.rate}%"></div></div>
      </div>
      ${prereqBlock ? `<div class="card" style="margin-bottom:16px;background:#fef2f2;border:2px solid #f87171">
        <div class="row space" style="gap:10px;flex-wrap:wrap">
          <div>
            <b style="font-size:16px;color:#b91c1c">🔒 请先完成上一步：【${prereqBlock.num} ${esc(prereqBlock.name)}】！</b>
            <div class="muted" style="font-size:13px;margin-top:4px">必须按地图顺序先完成战前签到与课本预复习，后面的学校作业、拓展作业与同步巩固才会解锁哦。</div>
          </div>
          <button type="button" class="btn orange" id="goPrereqBtn">🚀 立刻去做【${prereqBlock.num} ${esc(prereqBlock.name)}】</button>
        </div>
      </div>` : ''}
      <div style="${prereqBlock ? 'opacity:0.45;pointer-events:none;user-select:none;' : ''}">
      ${planHtml}
      <h2 id="hwSecSync">🎯 第三关：同步巩固（每科 ${Store.state.settings.perSubject} 题） ${syncUnlocked ? '<span class="pill green" style="font-size:12px">🔓 已解锁</span>' : '<span class="pill red" style="font-size:12px">🔒 需先完成上一关</span>'}</h2>
      ${!syncUnlocked && syncLockBy ? `<div class="card" style="background:#fef2f2;border:1.5px solid #f87171;margin-bottom:12px;padding:12px 14px">
        <div style="font-weight:bold;color:#b91c1c">🔒 暂未解锁：请先按顺序完成【${syncLockBy.num} ${esc(syncLockBy.name)}】，完成后自动解锁同步巩固！</div>
      </div>` : ''}
      <div style="${syncUnlocked ? '' : 'opacity:0.52;'}">
      <div class="card" style="background:#fffbeb;border-left:5px solid #f59e0b;margin-bottom:12px;padding:12px 14px">
        <div style="font-weight:bold;color:#b45309;margin-bottom:4px">🔒 作战规则：必须按顺序完成<b>【战前签到 → 课本预复习 → 学校作业 → 拓展作业】</b>，才能解锁同步巩固！</div>
        <div class="muted" style="font-size:13px">当前进度：${Course.enabledSubjects().map(sub => {
          const u = Course.currentUnit(sub), read = day.flags.lesson && day.flags.lesson[sub];
          return `<b>${subName(sub)}</b>《${esc(u.title)}》(${read ? '✅已预习' : '🔒需先预习'})`;
        }).join(' ｜ ')}</div>
      </div>
      <div class="sub"><b>规则：同步巩固完成率达到 95% 及以上额外发放达标赏金（+${fmt(Points.val('homeworkPass'))} 分，每科全对再 +${fmt(Points.val('perfectHomework'))} 分）；全部完成才算完成本步主线！</b></div>
      <div class="grid grid-2">${Course.enabledSubjects().map(sub => {
        const hw = day.homework[sub], u = Course.currentUnit(sub), read = day.flags.lesson && day.flags.lesson[sub];
        const canDo = syncUnlocked && read;
        return `<div class="card b-${sub}">
          <div class="row space">${subTag(sub)}${hw && hw.submitted ? `<span class="pill green">已完成（对 ${hw.correct}/${hw.total}）</span>` : (canDo ? '<span class="pill green">✅ 已解锁</span>' : '<span class="pill red">🔒 暂锁定</span>')}</div>
          <h3 style="margin-top:10px">${esc(u.title)}</h3>
          <div class="row" style="margin-top:8px;gap:8px">
            ${!read ? `<button type="button" class="btn small green" data-pre-sub="${sub}">📖 1. 先去预习（5题）</button>` : ''}
            <button class="btn ${canDo ? '' : 'ghost'}" onclick="startHomework('${sub}')">${canDo ? (hw && hw.submitted ? '再练一次（不计分）' : '✏️ 开始同步巩固') : (syncLockBy ? '🔒 先完成' + esc(syncLockBy.name) : '🔒 预习后解锁做题')}</button>
          </div></div>`;
      }).join('')}</div>
      <div class="card" style="margin-top:16px">
        <div class="row space"><b>同步巩固进度：${rate}%</b>${rate >= 95 ? '<span class="pill green">✅ 已达标（≥95%），赏金已发放！</span>' : '<span class="pill red">⚠ 未达 95%，做完所有科目即可达标领赏金</span>'}</div>
        <div class="progress" style="margin-top:8px"><div style="width:${rate}%"></div></div>
      </div>
      </div>
      </div>`;
    if ($('#goPrereqBtn')) $('#goPrereqBtn').onclick = () => {
      if (prereqBlock.id === 'checkin') go('home');
      else {
        const subs = Course.enabledSubjects();
        const nextUnprev = subs.find(sub => !(day.flags.lesson && day.flags.lesson[sub])) || subs[0];
        go('learn', nextUnprev);
      }
    };
    if (!prereqBlock && section) {
      const targetEl = section === 'sync' ? $('#hwSecSync') : (section === 'school' ? $('#hwSecSchool') : null);
      if (targetEl && targetEl.scrollIntoView) setTimeout(() => targetEl.scrollIntoView(true), 60);
    }

    // 连拍/多选照片先暂存到队列（不立刻审核），拍完所有页（如试卷正反面）后点「一键审核」统一送审！
    const stagePhotos = async (files, item) => {
      if (!files || !files.length) return;
      const cur = hwPhotoQueue[item.id] || (hwPhotoQueue[item.id] = []);
      const room = Math.max(0, 6 - cur.length);
      if (!room) { UI.toast('最多同时提交 6 张照片，请先点「✅ 拍完了，一键审核」'); return; }
      const arr = Array.from(files).slice(0, room);
      try {
        for (const f of arr) cur.push(await AIHelper.compressImage(f, 1200, 0.82));
        UI.toast('📸 已添加 ' + arr.length + ' 张（共 ' + cur.length + ' 张），拍完正反面后点「✅ 拍完了，一键审核」！');
        go('homework');
      } catch (err) {
        UI.toast('❌ 图片读取失败：' + err.message);
      }
    };
    const runBatchAudit = async (item, isExtra) => {
      const dataUrls = (hwPhotoQueue[item.id] || []).slice();
      if (!dataUrls.length) { UI.toast('请先拍至少 1 张照片再审核哦！'); return; }
      UI.modal(`<h3>🤖 AI 教官正在统一审核你的作业（共 ${dataUrls.length} 张照片）...</h3><div class="muted">正在合并检查正反面/全部页面并逐题核对，大约需要 6~12 秒，请稍等...</div>`);
      try {
        const sLabel = (C.semesters.up.subjects[item.subject] && subName(item.subject)) || item.subject || '综合';
        const fb = await AIHelper.checkHomeworkPhoto(item.text, sLabel, dataUrls, item.subject);
        item.feedback = fb;
        delete hwPhotoQueue[item.id];
        const mismatch = /照片不符|科目不符|内容不符|传错|不是.{0,6}作业|空白|未完成|未作答/.test(fb);
        const firstLine = String(fb || '').split(/\n/)[0] || '';
        const allRight = !mismatch && /全对|全部正确|完全正确/.test(firstLine);
        const hasErr = !mismatch && !allRight && /部分错误|错题|有[1-9一二两三四五]道|需要修改|漏题/.test(fb);
        item.verdict = mismatch ? 'mismatch' : (allRight ? 'all_right' : (hasErr ? 'needs_correction' : 'submitted'));
        item.updatedAt = Date.now();
        if (allRight) {
          item.done = true;
          if (isExtra) Points.extraTaskDone(Store.today(), item.id, item.text);
          else Points.checkSchoolPlan(Store.today());
          if (window.SoundFX) SoundFX.success();
        }
        Store.save();
        UI.close();
        UI.toast(mismatch ? '🚫 照片与本项作业不符，未通过！请重拍正确科目作业' : (allRight ? '🎉 太棒了！全部页面审核全对通过！' : '📝 全部页面批改完成，已收起评语（可点击展开查看）'));
        go('homework');
        setTimeout(() => Speech.speak(extractPraise(fb), 'zh-CN', 1.0, 'gti_radio'), 150);
      } catch (err) {
        UI.close();
        UI.toast('❌ ' + err.message);
      }
    };
    v.querySelectorAll('[data-photo-school]').forEach(inp => inp.onchange = e => {
      const it = plan.school.find(x => x.id === inp.dataset.photoSchool);
      if (it) stagePhotos(e.target.files, it);
      e.target.value = '';
    });
    v.querySelectorAll('[data-photo-extra]').forEach(inp => inp.onchange = e => {
      const it = plan.extra.find(x => x.id === inp.dataset.photoExtra);
      if (it) stagePhotos(e.target.files, it);
      e.target.value = '';
    });
    const stageDataUrl = (dataUrl, item) => {
      if (!dataUrl || !item) return;
      const cur = hwPhotoQueue[item.id] || (hwPhotoQueue[item.id] = []);
      if (cur.length >= 6) { UI.toast('最多同时提交 6 张照片，请先点「✅ 拍完了，一键审核」'); return; }
      cur.push(dataUrl);
      go('homework');
    };
    v.querySelectorAll('[data-cam-school]').forEach(b => b.onclick = () => {
      const item = plan.school.find(x => x.id === b.dataset.camSchool);
      if (item && window.QRScan && QRScan.capturePhoto) QRScan.capturePhoto(url => stageDataUrl(url, item), '电脑摄像头拍作业：' + item.text.slice(0, 16));
    });
    v.querySelectorAll('[data-cam-extra]').forEach(b => b.onclick = () => {
      const item = plan.extra.find(x => x.id === b.dataset.camExtra);
      if (item && window.QRScan && QRScan.capturePhoto) QRScan.capturePhoto(url => stageDataUrl(url, item), '电脑摄像头拍作业：' + item.text.slice(0, 16));
    });
    v.querySelectorAll('[data-del-q]').forEach(b => b.onclick = () => {
      const id = b.dataset.delQ, qi = Number(b.dataset.delQi);
      if (hwPhotoQueue[id]) { hwPhotoQueue[id].splice(qi, 1); if (!hwPhotoQueue[id].length) delete hwPhotoQueue[id]; }
      go('homework');
    });
    v.querySelectorAll('[data-audit-id]').forEach(b => b.onclick = () => {
      const id = b.dataset.auditId, isEx = b.dataset.auditExtra === '1';
      const it = isEx ? plan.extra.find(x => x.id === id) : plan.school.find(x => x.id === id);
      if (it) runBatchAudit(it, isEx);
    });
    v.querySelectorAll('[data-pass-school]').forEach(b => b.onclick = () => {
      const it = plan.school.find(x => x.id === b.dataset.passSchool);
      if (!it) return;
      askPin(() => { it.done = true; it.verdict = 'parent_confirmed'; it.updatedAt = Date.now(); Store.save(); Points.checkSchoolPlan(Store.today()); go('homework'); });
    });
    v.querySelectorAll('[data-pass-extra]').forEach(b => b.onclick = () => {
      const it = plan.extra.find(x => x.id === b.dataset.passExtra);
      if (!it) return;
      askPin(() => { it.done = true; it.verdict = 'parent_confirmed'; it.updatedAt = Date.now(); Store.save(); Points.extraTaskDone(Store.today(), it.id, it.text); go('homework'); });
    });
    v.querySelectorAll('[data-go-act]').forEach(b => b.onclick = () => {
      const act = b.dataset.goAct, sub = b.dataset.goSub;
      if (act === 'science5') {
        const u = Course.currentUnit('science');
        return startQuiz({ mode: 'practice', subject: 'science', title: `科学 · ${u.title} · 单元随机 5 题`, questions: QB.make('science', u.id, 5) });
      }
      if (act === 'learn' && sub && C.semesters.up.subjects[sub]) return go('learn', sub);
      if (act === 'homework' && sub && C.semesters.up.subjects[sub]) return startHomework(sub);
      go(act);
    });
    v.querySelectorAll('[data-pre-sub]').forEach(b => b.onclick = () => { learnState.sub = b.dataset.preSub; go('learn'); });
    v.querySelectorAll('[data-read-fb]').forEach(b => b.onclick = () => Speech.speak(b.dataset.readFb.replace(/[\n#]+/g, '。'), 'zh-CN', 1.0, 'gti_radio'));
    v.querySelectorAll('[data-maic-hw]').forEach(b => b.onclick = () => {
      const id = b.dataset.maicHw;
      const it = plan.school.find(x => x.id === id) || plan.extra.find(x => x.id === id);
      if (it && window.MAIC) MAIC.openHomeworkMistake(it.text, (C.semesters.up.subjects[it.subject] && subName(it.subject)) || '综合', it.feedback);
    });
  };
  window.startHomework = sub => {
    const camp = Points.campaignProgress();
    if (!camp.byId.sync || !camp.byId.sync.unlocked) {
      const lk = camp.byId.sync && camp.byId.sync.lockedBy;
      UI.toast('🔒 必须按顺序先完成【' + (lk ? (lk.num + ' ' + lk.name) : '前面关卡') + '】，才能解锁同步巩固！');
      return;
    }
    const day = Store.day();
    const read = day.flags.lesson && day.flags.lesson[sub];
    if (!read) {
      UI.toast('🔒 必须先完成【' + subName(sub) + '】课本预习（5 题），才能开始作战训练！');
      learnState.sub = sub;
      return go('learn', sub);
    }
    const hw = day.homework[sub];
    const u = Course.currentUnit(sub);
    startQuiz({ mode: hw && hw.submitted ? 'practice' : 'homework', subject: sub, title: `${subName(sub)}作业 · ${u.title}`, questions: QB.homework(sub, Store.state.settings.perSubject) });
  };

  /* ================= 做题引擎 ================= */
  let session = null;
  function startQuiz(opts) {
    session = Object.assign({ answers: {}, idx: 0, start: Date.now() }, opts);
    if (!session.questions.length) { UI.toast('这个单元暂时没有题目'); return; }
    document.querySelectorAll('#nav a').forEach(a => a.classList.remove('active'));
    if (activeTimer) clearInterval(activeTimer);
    if (session.minutes) {
      session.deadline = Date.now() + session.minutes * 60000;
      activeTimer = setInterval(() => {
        const left = Math.max(0, session.deadline - Date.now());
        const el = $('#timer'); if (el) el.textContent = '⏱ ' + Math.floor(left / 60000) + ':' + String(Math.floor(left / 1000) % 60).padStart(2, '0');
        if (left <= 0) { clearInterval(activeTimer); activeTimer = null; UI.toast('时间到，自动交卷！'); submitQuiz(); }
      }, 500);
    }
    renderQuiz();
  }
  window.startQuiz = startQuiz;

  function renderQuiz() {
    const v = $('#view'), q = session.questions[session.idx], n = session.questions.length;
    const ans = session.answers[q.id];
    const modeName = { homework: '每日作战作业', preview: '课本预习闯关', practice: '靶场练习', exam: '实战考卷', mistake: '错题排雷', mapop: '战区拓展副本' }[session.mode] || '特训任务';
    v.innerHTML = `<div class="quiz-wrap">
      <div class="row space"><h2 style="margin:0">${esc(session.title)}</h2><div class="row"><span class="pill">${modeName}</span>${session.minutes ? '<span class="timer" id="timer"></span>' : ''}</div></div>
      <div class="dots">${session.questions.map((x, i) => `<div class="dot ${i === session.idx ? 'cur' : session.answers[x.id] !== undefined && session.answers[x.id] !== '' ? 'done' : ''}" data-i="${i}">${i + 1}</div>`).join('')}</div>
      <div class="q-card">
        <div class="q-head"><span>${subTag(q.subject)}${q.isOlympiad ? '<span class="pill orange" style="margin-left:4px">🧠 奥数思维</span>' : (q.isAhead ? '<span class="pill" style="margin-left:4px">🚀 超前侦察</span>' : '')}</span><span class="muted">第 ${session.idx + 1} / ${n} 题</span></div>
        ${q.hint ? `<div class="q-hint-box">${esc(q.hint)}</div>` : ''}
        ${q.passage ? `<div class="q-passage" style="background:#f8fafc;border-left:4px solid #2563eb;border-radius:10px;padding:12px 14px;margin-bottom:14px;font-size:15px;line-height:1.8;color:#1e293b;white-space:pre-wrap"><b>📖 阅读短文：</b>\n${esc(q.passage)}</div>` : ''}
        <div class="q-stem">${esc(q.q)}</div>
        ${q.isOlympiad ? `<div class="row" style="margin-bottom:14px"><button type="button" class="btn small purple" id="qChalkHint">💡 不会做？看教官黑板思路提示</button></div>` : (curWeapon().id === 'awm' && !Store.day().flags.awmHintUsed ? `<div class="row" style="margin-bottom:14px"><button type="button" class="btn small orange" id="qAwmHint">🎯 AWM 狙击提示（今日剩 1 次）</button></div>` : '')}
        ${q.listen ? `<div class="row" style="margin-bottom:16px"><button type="button" class="btn green" id="listenBtn">🔊 听一听</button><button type="button" class="btn ghost small" id="listenSlow">🐢 慢速</button></div>` : ''}
        ${q.t === 'c' ? `<div class="q-options">${q.o.map((o, i) => `<div class="q-opt ${ans === o ? 'selected' : ''}" data-o="${i}">${'ABCDEF'[i]}. ${esc(o)}</div>`).join('')}</div>`
          : `<input class="q-input" id="qInput" placeholder="在这里输入答案" value="${esc(ans || '')}" autocomplete="off">
             <div class="muted" style="margin-top:8px">${q.subject === 'math' ? '只填数字（分数写成 3/8，小数写成 0.5）' : '输入后按回车进入下一题'}</div>`}
        <div class="q-nav">
          <button class="btn ghost" id="prevBtn" ${session.idx === 0 ? 'disabled' : ''}>⬅ 上一题</button>
          ${session.idx < n - 1 ? '<button class="btn" id="nextBtn">下一题 ➡</button>' : '<button class="btn green" id="submitBtn">✅ 交卷结算</button>'}
        </div>
      </div>
      ${session.idx < n - 1 ? '<div style="text-align:right;margin-top:12px"><button class="btn small ghost" id="submitEarly">提前交卷</button></div>' : ''}
    </div>`;
    if (q.listen) { const lg = q.listenLang || 'en-US'; $('#listenBtn').onclick = () => Speech.speak(q.listen, lg, 1.0); $('#listenSlow').onclick = () => Speech.speak(q.listen, lg, 0.55); }
    if ($('#qChalkHint')) $('#qChalkHint').onclick = () => UI.playChalkboard(q, true);
    if ($('#qAwmHint')) $('#qAwmHint').onclick = () => {
      Store.day().flags.awmHintUsed = true;
      Store.save();
      const raw = String(q.hint || q.e || '仔细读题，圈出题目里的关键词和已知条件，一步一步验算！');
      const tip = raw.replace(/答案[是为：:]\s*[^\s，。！；]+/g, '（自己算一算答案吧！）');
      UI.modal(`<h3>🎯 AWM 狙击提示镜 · 教官思路点拨</h3>
        <div class="card" style="background:#fefce8;border-color:#facc15;font-size:15px;line-height:1.7;margin:12px 0">${esc(tip)}</div>
        <div class="muted" style="font-size:12px">提示：今日 AWM 免费狙击点拨已使用（明天自动刷新），试着根据思路自己选出正确答案吧！</div>
        <div style="text-align:right;margin-top:14px"><button class="btn green" onclick="UI.close()">明白了，继续答题</button></div>`);
      const b = $('#qAwmHint'); if (b) b.remove();
    };
    v.querySelectorAll('.q-opt').forEach(el => el.onclick = () => {
      const picked = q.o[Number(el.dataset.o)];
      session.answers[q.id] = picked;
      if (session.mode !== 'exam' && QB.check(q, picked) && window.SoundFX) SoundFX.success();
      renderQuiz();
      if (session.idx < n - 1) setTimeout(() => { session.idx++; renderQuiz(); }, 250);
    });
    const inp = $('#qInput');
    if (inp) {
      inp.focus();
      inp.oninput = () => { session.answers[q.id] = inp.value; };
      inp.onkeydown = e => {
        if (e.key === 'Enter') {
          session.answers[q.id] = inp.value;
          if (session.mode !== 'exam' && QB.check(q, inp.value) && window.SoundFX) SoundFX.success();
          if (session.idx < n - 1) { session.idx++; renderQuiz(); } else submitQuiz();
        }
      };
    }
    v.querySelectorAll('.dot').forEach(d => d.onclick = () => { session.idx = Number(d.dataset.i); renderQuiz(); });
    $('#prevBtn').onclick = () => { session.idx--; renderQuiz(); };
    if ($('#nextBtn')) $('#nextBtn').onclick = () => { session.idx++; renderQuiz(); };
    const trySubmit = () => {
      const left = session.questions.filter(x => session.answers[x.id] === undefined || session.answers[x.id] === '').length;
      if (left) UI.confirm(`还有 ${left} 道题没做（未做会影响完成率哦！），确定要交卷吗？`, submitQuiz); else submitQuiz();
    };
    if ($('#submitBtn')) $('#submitBtn').onclick = trySubmit;
    if ($('#submitEarly')) $('#submitEarly').onclick = trySubmit;
  }

  function addMistake(q, ans) {
    const list = Store.state.mistakes;
    if (list.some(m => m.q === q.q && QB.answerText(m) === QB.answerText(q))) return;
    list.unshift(Object.assign({}, q, { wrongAns: ans, date: Store.today(), mid: Store.uid() }));
    if (list.length > 300) list.length = 300;
  }

  function autoCompleteExtra(actType, sub) {
    const plan = Store.plan();
    if (!plan || !plan.extra || !plan.extra.length) return;
    const schoolAllDone = !plan.school.length || plan.school.every(x => x.done);
    if (!schoolAllDone) return;
    const completed = [];
    plan.extra.forEach(item => {
      if (item.done) return;
      let match = false;
      if (actType === 'oral' && (item.action === 'oral' || (item.subject === 'math' && /口算|速算/.test(item.text)))) match = true;
      else if (actType === 'repeat' && (item.action === 'repeat' || (item.subject === 'english' && /跟读|复读|单词|句子|朗读/.test(item.text)))) match = true;
      else if ((actType === 'quiz' || actType === 'learn' || actType === 'homework') && sub && item.subject === sub && (item.action === 'learn' || item.action === 'homework' || item.action === 'practice' || item.action === 'science5')) match = true;
      if (match) {
        item.done = true;
        Points.extraTaskDone(Store.today(), item.id, item.text);
        completed.push(item.text);
      }
    });
    if (completed.length) {
      Store.save();
      UI.toast('✅ 已自动完成第二关任务：' + completed[0].slice(0, 18));
    }
  }

  function submitQuiz() {
    if (activeTimer) { clearInterval(activeTimer); activeTimer = null; }
    const s = session; const qs = s.questions;
    const results = qs.map(q => ({ q, ans: s.answers[q.id], ok: QB.check(q, s.answers[q.id]) }));
    const correct = results.filter(r => r.ok).length;
    const answered = results.filter(r => r.ans !== undefined && r.ans !== '').length;
    results.filter(r => !r.ok).forEach(r => addMistake(r.q, r.ans));
    Store.save();
    let got = 0, scoreText = `${correct} / ${qs.length}`, score = Math.round(correct / qs.length * 100);
    let extraTip = '';
    if (s.mode === 'preview') {
      if (answered === qs.length) {
        got = Points.lessonRead(s.subject);
      } else {
        extraTip = `还有 ${qs.length - answered} 道预习题没做，必须全部做完才算预习完成哦！`;
      }
    }
    if (s.mode === 'homework') {
      got = Points.homeworkSubmitted(s.subject, correct, qs.length, answered);
      const rate = Points.syncQuizRate();
      if (rate < 95) extraTip = `当前今日同步题完成率 ${rate}%（需 ≥95% 才发放今日同步题赏金，快去完成其他科目吧！）`;
    }
    if (s.mode === 'exam') {
      got = Points.examSubmitted(s.paperId, s.subject, score, s.title);
      scoreText = score + ' 分';
      if (score >= 80 && score <= 90) extraTip = '👏 认真作答已领努力奖 +' + fmt(Points.val('examEffort')) + ' 分！继续冲刺 91+ / 100 分赏金更高哦！';
      else if (score < 80) extraTip = '看看错题讲解，下次冲刺 80+ 拿努力奖、91+ 拿高额阶梯赏金！';
    }
    if (s.mode === 'mistake') {
      let fixedNow = 0;
      results.filter(r => r.ok).forEach(r => { Store.state.mistakes = Store.state.mistakes.filter(m => m.mid !== r.q.mid); got = Points.round2(got + Points.mistakeFixed()); fixedNow++; });
      if (fixedNow > 0 && Store.state.mistakes.length === 0) got = Points.round2(got + Points.checkMistakesCleared());
      else if (Store.state.mistakes.length === 0) Store.day().flags.mistakesCleared = true;
      Store.save();
    }
    if (s.mode === 'mapop') {
      if (s.markPreview && answered === qs.length) Points.lessonRead(s.subject);
      const passNeed = s.passScore || 80;
      if (score >= passNeed) {
        got = Points.mapMissionDone(s.missionKey, s.title, s.reward, true);
        if (window.SoundFX && SoundFX.extractWin) SoundFX.extractWin();
        extraTip = `🎉 战区副本通关成功（正确率 ${score}% ≥ ${passNeed}%）！`;
      } else {
        extraTip = `当前正确率 ${score}%（需 ≥${passNeed}% 通关拿赏金），点下方「🎬 看黑板动画讲解」弄懂后再战！`;
      }
    }
    if ((s.mode === 'preview' || s.mode === 'homework' || s.mode === 'practice') && answered >= Math.min(qs.length, 3)) {
      autoCompleteExtra('quiz', s.subject);
    }
    if (s.mode === 'exam' && score === 100 && window.SoundFX) SoundFX.success();
    const av = curAvatar();
    const praise = score === 100 ? '🔥 ACE 满分！三角洲战神级发挥！' : score > 90 ? '🎯 干得漂亮！精准命中目标！' : score >= 70 ? '💪 任务完成，复盘错题再提升！' : '🛡️ 别灰心，看懂讲解就能反杀！';
    const v = $('#view');
    v.innerHTML = `<div class="quiz-wrap">
      <div class="result-banner">
        <img class="cf-hero-img" src="${av.img}" alt="${esc(av.name)}">
        <div>
          <div class="cf-tag">MISSION COMPLETE · 战果结算</div>
          <div>${esc(s.title)}</div>
          <div class="big">${scoreText}</div>
          <div>${praise}</div>
          <div style="margin-top:6px;color:#cbd5e1">${s.mode === 'practice' ? '靶场练习模式不计赏金' : '本次获得 <b style="color:#ffb800">+' + fmt(got) + ' 积分（' + fmt(got) + '）</b>'}　用时 ${Math.max(1, Math.round((Date.now() - s.start) / 60000))} 分钟</div>
          ${extraTip ? `<div style="margin-top:6px;color:#fde047;font-size:13.5px">📌 ${extraTip}</div>` : ''}
        </div>
      </div>
      <div class="row space"><h2>📚 战后复盘与讲解</h2><div class="row"><button class="btn small ghost" id="onlyWrong">只看错题</button><button class="btn small" onclick="go('home')">返回指挥部</button></div></div>
      <div id="reviewList">${results.map((r, i) => `
        <div class="review-item ${r.ok ? '' : 'bad'}" data-ok="${r.ok}">
          <div class="row space"><b>${i + 1}. ${r.ok ? '✅ 命中' : '❌ 脱靶'}</b>${subTag(r.q.subject)}</div>
          ${r.q.passage ? `<div style="margin:6px 0;padding:8px 10px;border-radius:8px;background:#f8fafc;border-left:3px solid #2563eb;font-size:13px;line-height:1.6;color:#334155;white-space:pre-wrap">📖 ${esc(r.q.passage)}</div>` : ''}
          <div style="margin:8px 0;font-size:17px;white-space:pre-wrap">${esc(r.q.q)}${r.q.listen ? '　（听力原文：' + esc(r.q.listen) + '）' : ''}</div>
          <div>你的答案：<b style="color:${r.ok ? 'var(--green)' : 'var(--red)'}">${esc(r.ans === undefined || r.ans === '' ? '（未作答）' : r.ans)}</b>　正确答案：<b style="color:var(--green)">${esc(QB.answerText(r.q))}</b></div>
          <div class="explain">💡 讲解：${esc(r.q.e)}</div>
          <div class="row" style="margin-top:8px"><button class="btn small purple" data-chalk="${i}">🎬 召唤小队互动课堂</button><button class="btn small ghost" data-say="${i}">🔊 听教官讲</button>${r.q.tts ? `<button class="btn small ghost" data-en="${i}">🔤 读英语</button>` : ''}${!r.ok ? `<button class="btn small ghost" data-override="${i}" style="color:#d97706">🛠️ 判错了？家长改判</button>` : ''}</div>
        </div>`).join('')}</div></div>`;
    v.querySelectorAll('[data-chalk]').forEach(b => b.onclick = () => UI.playChalkboard(results[b.dataset.chalk].q));
    v.querySelectorAll('[data-say]').forEach(b => b.onclick = () => { const r = results[b.dataset.say]; Speech.speak(`正确答案是：${QB.answerText(r.q)}。${r.q.e}`.replace(/[×]/g, '乘').replace(/÷/g, '除以').replace(/−/g, '减').replace(/\n/g, '。'), 'zh-CN'); });
    v.querySelectorAll('[data-en]').forEach(b => b.onclick = () => Speech.speak(results[b.dataset.en].q.tts, 'en-US'));
    v.querySelectorAll('[data-override]').forEach(b => b.onclick = () => {
      const r = results[Number(b.dataset.override)];
      parentOverrideCorrect({
        subject: r.q.subject || '',
        question: r.q.q || '',
        childAns: r.ans === undefined ? '' : String(r.ans),
        expected: String(QB.answerText(r.q) || ''),
        source: 'quiz_review',
        onDone: () => {
          b.disabled = true;
          b.textContent = '✅ 家长已改判为对';
        }
      });
    });
    let onlyWrong = false;
    $('#onlyWrong').onclick = () => { onlyWrong = !onlyWrong; v.querySelectorAll('.review-item').forEach(el => el.style.display = onlyWrong && el.dataset.ok === 'true' ? 'none' : ''); };
    session = null;
    refreshSide();
  }

  /* ================= 单元实战考卷 ================= */
  routes.exam = v => {
    const st = Store.state.settings, semKey = Course.semesterKey();
    const step = Points.val('examStep'), perf = Points.val('examPerfect');
    v.innerHTML = `<h1>📝 单元实战考卷</h1>
      <div class="sub">每张卷 ${st.examSize} 题，限时 ${st.examMinutes} 分钟，满分 100 分。<b>仅首次作答计分：≤90 分为 0 分；91~99 分每超 90 分 1 分奖 ${fmt(step)} 分（如 95 分=${fmt(5 * step)} 分，99 分=${fmt(9 * step)} 分）；100 分再额外奖 ${fmt(perf)} 分（共 ${fmt(10 * step + perf)} 分）！</b></div>
      ${Course.enabledSubjects().map(sub => {
        const subj = Course.subject(sub), cur = Course.unitIndex(sub);
        const papers = subj.units.map((u, i) => ({ id: `${semKey}-${u.id}`, title: `${subName(sub)} · ${u.title} 实战卷`, units: [u.id], lock: i > cur }));
        const half = Math.ceil(subj.units.length / 2);
        papers.push({ id: `${semKey}-${sub}-mid`, title: `${subName(sub)} · 期中综合实战卷`, units: subj.units.slice(0, half).map(u => u.id), lock: cur < half - 1 });
        papers.push({ id: `${semKey}-${sub}-final`, title: `${subName(sub)} · 期末综合实战卷`, units: subj.units.map(u => u.id), lock: cur < subj.units.length - 1 });
        return `<h2>${subTag(sub)}</h2><table><tr><th>试卷</th><th>首次得分</th><th>最高分</th><th>次数</th><th></th></tr>
          ${papers.map(p => { const r = Store.state.exams[p.id]; return `<tr><td>${esc(p.title)}</td><td>${r ? (r.first > 90 ? '<b style="color:var(--green)">' + r.first + ' 分</b>' : r.first + ' 分') : '-'}</td><td>${r ? r.best : '-'}</td><td>${r ? r.attempts : 0}</td>
          <td>${p.lock ? '<span class="muted">🔒 尚未解锁</span>' : `<button class="btn small ${r ? 'ghost' : ''}" data-paper='${esc(JSON.stringify({ id: p.id, title: p.title, units: p.units, sub }))}'>${r ? '再考一次' : '开始实战'}</button>`}</td></tr>`; }).join('')}</table>`;
      }).join('')}`;
    v.querySelectorAll('[data-paper]').forEach(b => b.onclick = () => {
      const p = JSON.parse(b.dataset.paper);
      UI.confirm(`准备好了吗？「${p.title}」共 ${st.examSize} 题，限时 ${st.examMinutes} 分钟。高于 90 分才计赏金，100 分有额外 ACE 大奖！`, () =>
        startQuiz({ mode: 'exam', subject: p.sub, paperId: p.id, title: p.title, minutes: st.examMinutes, questions: QB.exam(p.sub, p.units, st.examSize) }));
    });
  };

  /* ================= 英语无线电复读（随机顺序单词为主 + 句子结合 + 本地录音对比） ================= */
  let repeatState = { unitIdx: null, filter: 'all', i: 0, audioUrl: null, orderKey: '', list: [] };
  routes.repeat = v => {
    const subj = Course.subject('english');
    const cur = Course.unitIndex('english');
    if (repeatState.unitIdx === null) repeatState.unitIdx = cur;
    const u = subj.units[repeatState.unitIdx];
    const curList = QB.englishRepeatItems(u.id, repeatState.filter);
    if (!curList.length) { repeatState.filter = 'all'; repeatState.orderKey = ''; return go('repeat'); }
    const oKey = u.id + '|' + repeatState.filter;
    if (repeatState.orderKey !== oKey || !repeatState.list.length) {
      repeatState.orderKey = oKey;
      // 以当前单元为主，适当混入以前已学单元的单词/句子温故防遗忘（约占 20%-25%，2~5 项）
      let reviewItems = [];
      if (repeatState.unitIdx > 0) {
        const curTexts = new Set(curList.map(x => String(x.text || '').toLowerCase()));
        const prevPool = [];
        for (let pi = 0; pi < repeatState.unitIdx; pi++) {
          const pu = subj.units[pi];
          const shortTag = (pu.title || ('U' + (pi + 1))).split(/\s+/)[0] || ('Unit ' + (pi + 1));
          QB.englishRepeatItems(pu.id, repeatState.filter).forEach(it => {
            const k = String(it.text || '').toLowerCase();
            if (!curTexts.has(k)) {
              curTexts.add(k);
              prevPool.push(Object.assign({}, it, { isReview: true, unitTag: shortTag }));
            }
          });
        }
        const revCount = Math.min(prevPool.length, Math.max(2, Math.min(5, Math.round(curList.length * 0.25))));
        reviewItems = shuffle(prevPool).slice(0, revCount);
      }
      repeatState.reviewCount = reviewItems.length;
      repeatState.list = shuffle(curList.concat(reviewItems));
      repeatState.i = 0;
    }
    const list = repeatState.list;
    if (repeatState.i >= list.length) repeatState.i = 0;
    const item = list[repeatState.i];
    const today = Store.today();
    const r = Store.state.repeatStats[today];
    const doneMap = (r && r.done) || {};
    const wordCount = QB.englishRepeatItems(u.id, 'word').length;
    const sentCount = QB.englishRepeatItems(u.id, 'sentence').length;
    const revBadge = repeatState.reviewCount ? ` · 含 ${repeatState.reviewCount} 项温故` : '';
    v.innerHTML = `<div class="rep-shell">
      <div class="rep-top-bar">
        <select id="unitSel">${subj.units.map((x, i) => `<option value="${i}" ${i === repeatState.unitIdx ? 'selected' : ''}>${esc(x.title)}${i === cur ? '（当前）' : ''}</option>`).join('')}</select>
        <button type="button" class="btn small ghost" id="reshuffleRepeat" style="height:38px;white-space:nowrap">🔀 随机</button>
      </div>
      <div class="rep-seg">
        <button type="button" class="${repeatState.filter === 'all' ? 'on' : ''}" data-flt="all">全部 ${wordCount + sentCount}</button>
        <button type="button" class="${repeatState.filter === 'word' ? 'on' : ''}" data-flt="word">单词 ${wordCount}</button>
        <button type="button" class="${repeatState.filter === 'sentence' ? 'on' : ''}" data-flt="sentence">句子 ${sentCount}</button>
      </div>
      <div class="rep-card">
        <div class="rep-meta">
          <span><span class="pill ${item.kind === 'word' ? 'green' : 'orange'}">${item.kind === 'word' ? '🔤 单词' : '💬 句子'}</span>${item.isReview ? ` <span class="pill" style="background:#eef2ff;color:#4338ca;border:1px solid #c7d2fe">🔁 温故·${esc(item.unitTag)}</span>` : ''}${doneMap[item.text] ? ' <span class="pill green">✅ 已得分</span>' : ''}</span>
          <span>第 <b>${repeatState.i + 1}</b> / ${list.length}${revBadge} · 今日 ${fmt(Points.todayPoints('repeat'))} 分</span>
        </div>
        <div class="rep-word-box">
          <div class="rep-word-txt ${item.kind === 'word' ? '' : 'sent'}" id="sentBox">${esc(item.text)}</div>
          <div class="rep-word-cn">${esc(item.cn)}</div>
        </div>
        <div class="rep-play-grid">
          <button type="button" class="btn green" id="playN">🔊 听原音</button>
          <button type="button" class="btn ghost" id="playS">🐢 慢速</button>
          <button type="button" class="btn ghost" id="accentBtn" title="切换标准美音/英音">${Speech.getAccent() === 'uk' ? '🇬🇧 英音' : '🇺🇸 美音'}</button>
        </div>
        <div class="rep-dict-row">
          <input type="text" id="dictateIn" lang="en" autocomplete="off" autocorrect="off" autocapitalize="off" placeholder="点此用键盘 🎙 读出英文评测">
          <button type="button" class="btn small green" id="dictateBtn" style="height:38px;white-space:nowrap">✅ 测发音</button>
          ${Speech.canRecord ? `<button type="button" class="btn small orange" id="recBtn" style="height:38px;white-space:nowrap">🎙 录音</button><button type="button" class="btn small ghost ${repeatState.audioUrl ? '' : 'hidden'}" id="playMine" style="height:38px">▶️</button>` : ''}
        </div>
        <div id="repeatResult" style="text-align:center;font-size:12.5px;color:#64748b;min-height:18px">先听原音再跟读，点下方评分或听写自动领赏金</div>
        <div id="parentScore" class="rep-score-grid">
          <button type="button" class="rep-score-btn" data-ps="95">🌟 很准<small>+0.05 分</small></button>
          <button type="button" class="rep-score-btn" data-ps="80">👍 基本对<small>+0.03 分</small></button>
          <button type="button" class="rep-score-btn" data-ps="65">💪 再练练<small>+0.01 分</small></button>
        </div>
        <div class="rep-nav-grid">
          <button type="button" class="btn ghost" id="prevS">⬅ 上一个</button>
          <button type="button" class="btn orange" id="nextS">下一个 ➡</button>
        </div>
      </div>
      <details style="margin-top:4px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:8px 12px">
        <summary style="cursor:pointer;font-size:12.5px;font-weight:700;color:#475569;user-select:none">📋 展开本单元全部 ${list.length} 项快速点选</summary>
        <div class="row" style="gap:6px;margin-top:8px">${list.map((x, idx) => `<button class="btn small ${idx === repeatState.i ? '' : 'ghost'}" data-jump="${idx}" style="${doneMap[x.text] && idx !== repeatState.i ? 'border:1px solid var(--green);color:var(--green)' : ''}">${doneMap[x.text] ? '✅ ' : (x.kind === 'word' ? '🔤 ' : '💬 ')}${esc(x.text.length > 18 ? x.text.slice(0, 16) + '…' : x.text)}</button>`).join('')}</div>
      </details>
    </div>`;
    $('#unitSel').onchange = e => { repeatState = { unitIdx: Number(e.target.value), filter: repeatState.filter, i: 0, audioUrl: null, orderKey: '', list: [], reviewCount: 0 }; go('repeat'); };
    v.querySelectorAll('[data-flt]').forEach(b => b.onclick = () => { repeatState.filter = b.dataset.flt; repeatState.orderKey = ''; repeatState.i = 0; repeatState.audioUrl = null; go('repeat'); });
    if ($('#reshuffleRepeat')) $('#reshuffleRepeat').onclick = () => { repeatState.orderKey = ''; repeatState.i = 0; repeatState.audioUrl = null; go('repeat'); UI.toast('🔀 已重新随机打乱单词顺序！'); };
    v.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => { repeatState.i = Number(b.dataset.jump); repeatState.audioUrl = null; go('repeat'); });
    $('#playN').onclick = () => Speech.speak(item.text, 'en-US', 1.0);
    $('#playS').onclick = () => Speech.speak(item.text, 'en-US', 0.6);
    $('#accentBtn').onclick = () => { Speech.setAccent(Speech.getAccent() === 'uk' ? 'us' : 'uk'); go('repeat'); Speech.speak(item.text, 'en-US', 1.0); };
    $('#prevS').onclick = () => { repeatState.i = (repeatState.i - 1 + list.length) % list.length; repeatState.audioUrl = null; go('repeat'); };
    $('#nextS').onclick = () => { repeatState.i = (repeatState.i + 1) % list.length; repeatState.audioUrl = null; go('repeat'); };
    const showScore = (acc, marks) => {
      if (acc === 100 && window.SoundFX) SoundFX.success();
      const pts = Points.repeatScored(item.text, acc);
      if (marks) $('#sentBox').innerHTML = marks.map(m => `<span class="${m.ok ? 'word-ok' : 'word-bad'}">${esc(m.w)}</span>`).join(' ');
      $('#repeatResult').innerHTML = `<div style="font-size:24px;font-weight:bold;color:${acc >= 90 ? 'var(--green)' : acc >= 60 ? 'var(--orange)' : 'var(--red)'}">准确率 ${acc}%</div>
        <div>${acc >= 90 ? '发音标准，精准传令！🌟' : acc >= 75 ? '很不错，再读一遍冲 90%！' : acc >= 60 ? '加油，再听一遍原音跟读～' : '再听一遍原音，慢慢读～'}${pts ? '　<b>+' + fmt(pts) + '</b>' : ''}</div>`;
      refreshSide();
      const repStat = Store.state.repeatStats[Store.today()];
      if (acc >= 60 && repStat && repStat.count >= 2) autoCompleteExtra('repeat', 'english');
    };
    v.querySelectorAll('[data-ps]').forEach(b => b.onclick = () => showScore(Number(b.dataset.ps)));
    const runDictateScore = () => {
      const spoken = ($('#dictateIn').value || '').trim();
      if (!spoken) return UI.toast('请先点输入框，再用键盘上的 🎙 麦克风读出英文');
      const sc = Speech.score(item.text, spoken);
      showScore(sc.acc, sc.marks);
      $('#repeatResult').insertAdjacentHTML('beforeend', `<div class="muted">机器听到的内容："${esc(spoken)}"</div>`);
    };
    if ($('#dictateBtn')) $('#dictateBtn').onclick = runDictateScore;
    if ($('#dictateIn')) $('#dictateIn').onkeydown = e => { if (e.key === 'Enter') runDictateScore(); };
    if ($('#playMine')) $('#playMine').onclick = () => { if (repeatState.audioUrl) new Audio(repeatState.audioUrl).play(); };
    if ($('#recBtn')) $('#recBtn').onclick = async () => {
      const btn = $('#recBtn');
      if (Speech.isRecording()) {
        Speech.stopRecord();
        btn.textContent = '🎙 录音自听对比';
        btn.classList.remove('red'); btn.classList.add('orange');
        return;
      }
      Speech.stop();
      const ok = await Speech.startRecord(url => {
        btn.textContent = '🎙 录音自听对比';
        btn.classList.remove('red'); btn.classList.add('orange');
        if (url) {
          repeatState.audioUrl = url;
          $('#playMine').classList.remove('hidden');
          $('#repeatResult').innerHTML = '✅ 录音完成！正在回放你的发音……听完后点击下方按钮评分吧！';
          new Audio(url).play();
        }
      }, err => { $('#repeatResult').textContent = '⚠ ' + err; });
      if (ok) {
        btn.textContent = '⏹ 停止录音';
        btn.classList.remove('orange'); btn.classList.add('red');
        $('#repeatResult').textContent = '🎙 正在本地录音……读完后点击【⏹ 停止录音】自动回放对比';
      }
    };
    if ($('#aiMicBtn')) $('#aiMicBtn').onclick = () => {
      const btn = $('#aiMicBtn'); Speech.stop();
      btn.textContent = '🎙 正在识别…';
      Speech.listen(alts => {
        let best = null;
        alts.forEach(a => { const sc = Speech.score(item.text, a); if (!best || sc.acc > best.acc) best = Object.assign(sc, { heard: a }); });
        showScore(best.acc, best.marks);
        $('#repeatResult').insertAdjacentHTML('beforeend', `<div class="muted">AI 识别结果："${esc(best.heard)}"</div>`);
      }, err => { $('#repeatResult').textContent = '⚠ ' + err; }, () => { btn.textContent = '🤖 在线AI识别'; });
    };
  };

  /* ================= 极速口算靶场 ================= */
  routes.oral = v => {
    v.innerHTML = `<h1>⚡ 极速口算靶场</h1>
      <div class="sub">60 秒连射口算（加减乘除）。答对 <b>5 / 10 / 15 题</b>分别奖 0.05 分 / 0.10 分 / 0.15 分，打破个人纪录再 +${fmt(Points.val('oralRecord'))} 分。最高纪录：<b>${Store.state.oral.best || 0}</b> 题</div>
      <div class="card" style="text-align:center;max-width:600px;margin:0 auto"><button class="btn big orange" id="oralStart">🔥 开始连射挑战！</button></div>`;
    $('#oralStart').onclick = () => {
      let ok = 0, wrong = 0, q = BANK.mathOral(); const end = Date.now() + 60000;
      const card = v.querySelector('.card');
      const draw = () => {
        card.innerHTML = `<div class="row space"><span class="timer" id="oralT">⏱ 60</span><span>🎯 命中 ${ok}　❌ 脱靶 ${wrong}</span></div>
          <div style="font-size:56px;margin:26px 0;font-weight:bold">${q.q} = ?</div>
          <div class="row" style="justify-content:center;gap:10px;max-width:340px;margin:0 auto">
            <input class="q-input" id="oralIn" type="number" inputmode="numeric" pattern="[0-9]*" style="text-align:center;flex:1;max-width:200px" autocomplete="off" placeholder="输入得数">
            <button type="button" class="btn green" id="oralSubmit" style="height:48px;padding:0 20px">✅ 下一题</button>
          </div>
          <div class="muted" style="margin-top:8px">输入数字后按回车或点【✅ 下一题】</div>`;
        const inp = $('#oralIn'); inp.focus();
        const checkAndNext = () => {
          if (inp.value.trim() === '') return;
          if (Number(inp.value) === q.a) { ok++; if (window.SoundFX) SoundFX.success(); } else wrong++;
          q = BANK.mathOral(); draw();
        };
        inp.onkeydown = e => { if (e.key === 'Enter') checkAndNext(); };
        $('#oralSubmit').onclick = checkAndNext;
      };
      draw();
      activeTimer = setInterval(() => {
        const left = Math.ceil((end - Date.now()) / 1000); const t = $('#oralT'); if (t) t.textContent = '⏱ ' + Math.max(0, left);
        if (left <= 0) {
          clearInterval(activeTimer); activeTimer = null;
          const got = Points.oralDone(ok);
          Store.day().flags.oralPlayed = true;
          Store.save();
          if (ok >= 1) autoCompleteExtra('oral', 'math');
          card.innerHTML = `<h2>⏱ 时间到！</h2><div style="font-size:48px;font-weight:bold;color:var(--cf-gold)">命中 ${ok} 题</div><div class="muted">脱靶 ${wrong} 题　获得 ${fmt(got)} 分 赏金　最高纪录 ${Store.state.oral.best} 题</div><button class="btn" style="margin-top:20px" onclick="go('oral')">再来一局</button>`;
          refreshSide();
        }
      }, 250);
    };
  };

  /* ================= 家长一键改判为对 + 上报云端纠错库 ================= */
  function parentOverrideCorrect(info) {
    const needPin = String((Store.state.settings && Store.state.settings.parentPin) || '1234');
    const pin = prompt('🛠️ 家长改判确认：请输入家长密码（默认 1234）以将此题改判为正确、移出错题本并上报云端纠错库：', '');
    if (pin === null) return;
    if (String(pin).trim() !== needPin) return UI.toast('❌ 家长密码不对，未改判');
    const note = prompt('（可选）简单写一句正确原因（如“红旗向东飘应为西风”），直接点确定可跳过：', '') || '';
    // 1. 若在错题排雷本中，立刻移出
    if (info.mid) {
      Store.state.mistakes = Store.state.mistakes.filter(m => m.mid !== info.mid);
    } else if (info.question) {
      Store.state.mistakes = Store.state.mistakes.filter(m => m.q !== info.question);
    }
    if (Store.state.mistakes.length === 0) Store.day().flags.mistakesCleared = true;
    Store.save();
    // 2. 补发积分与能量球
    Points.award('mistakeFix', Points.val('mistakeFix'), '家长改判纠错补分');
    // 3. 静默上报腾讯云 _feedback_log 纠错库，持续优化题库与 AI 批改准确率
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/cf-sync', true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.send(JSON.stringify({
        action: 'feedback_save',
        item: {
          familyCode: Store.getFamilyCode() || 'local',
          subject: info.subject || '',
          question: info.question || '',
          childAns: info.childAns || '',
          expected: info.expected || '',
          source: info.source || 'mistakes',
          note: note
        }
      }));
    } catch (e) {}
    UI.toast('✅ 已改判为对（移出错题并补分+能量球），并已上报云端纠错库！', 'points');
    if (info.onDone) info.onDone();
  }

  /* ================= 错题排雷本 ================= */
  routes.mistakes = v => {
    const list = Store.state.mistakes;
    v.innerHTML = `<h1>💣 错题排雷本</h1>
      <div class="sub">做错的题会自动收录。重做答对即成功排雷并移出，每题 +${fmt(Points.val('mistakeFix'))} 分（不封顶），全部清零再奖 +${fmt(Points.val('mistakeClear'))} 分！</div>
      ${list.length ? `<div class="row" style="margin-bottom:14px">${Course.enabledSubjects().map(s => { const n = list.filter(m => m.subject === s).length; return n ? `<button class="btn" data-redo="${s}">清除${subName(s)}错题（${n}）</button>` : ''; }).join('')}<button class="btn green" data-redo="all">一键全量排雷（共 ${list.length} 题）</button></div>
      ${list.map((m, mi) => `<div class="review-item bad"><div class="row space">${subTag(m.subject)}<div class="row"><button class="btn small purple" data-maic-m="${mi}">🎬 小队讲这题</button><button class="btn small ghost" data-fix-m="${mi}" style="color:#d97706">🛠️ 判错了？家长改判</button><span class="muted">${m.date}</span></div></div>
        <div style="margin:8px 0;white-space:pre-wrap">${esc(m.q)}</div><div class="muted">当时的答案：${esc(m.wrongAns === undefined || m.wrongAns === '' ? '未作答' : m.wrongAns)}</div></div>`).join('')}`
      : '<div class="card" style="text-align:center;font-size:20px">🎉 战场已清空，没有任何错题地雷！</div>'}`;
    v.querySelectorAll('[data-maic-m]').forEach(b => b.onclick = () => UI.playChalkboard(list[Number(b.dataset.maicM)], false));
    v.querySelectorAll('[data-fix-m]').forEach(b => b.onclick = () => {
      const m = list[Number(b.dataset.fixM)];
      if (!m) return;
      parentOverrideCorrect({
        mid: m.mid,
        subject: m.subject || '',
        question: m.q || '',
        childAns: m.wrongAns === undefined ? '' : String(m.wrongAns),
        expected: String(QB.answerText(m) || ''),
        source: 'mistakes_book',
        onDone: () => go('mistakes')
      });
    });
    v.querySelectorAll('[data-redo]').forEach(b => b.onclick = () => {
      const s = b.dataset.redo;
      const qs = list.filter(m => s === 'all' || m.subject === s).map(m => Object.assign({}, m, { id: Store.uid(), o: m.o ? shuffle(m.o) : m.o }));
      startQuiz({ mode: 'mistake', subject: s === 'all' ? qs[0].subject : s, title: '错题排雷行动', questions: qs });
    });
  };

  routes.monopoly = v => {
    if (window.WeekendMonopoly) WeekendMonopoly.render(v);
    else v.innerHTML = '<div class="card">周末大富翁副本加载中…</div>';
  };

  /* ================= 赏金与军衔（积分中心） ================= */
  routes.points = v => {
    Points.checkBadges();
    const s = Store.state, lv = Points.level(), R = Points.RULES;
    const ruleRows = Object.keys(R).filter(k => !['parent', 'redeem'].includes(k)).map(k => {
      const r = R[k];
      const pts = r.tiers
        ? r.tiers.map(t => (k === 'streak' ? t[0] + '天' : k === 'oral' ? t[0] + '题' : t[0] + '%') + '→' + fmt(t[1])).join('，')
        : (k.endsWith('Cap') ? (Points.val(k) >= 50 ? '不封顶' : '每日上限 ' + fmt(Points.val(k))) : '+' + fmt(Points.val(k)));
      return `<tr><td><b>${r.name}</b></td><td style="color:#ea580c;font-weight:bold">${pts}</td><td class="muted">${r.desc}</td></tr>`;
    }).join('');
    v.innerHTML = `<h1>💰 积分与军衔</h1>
      <div class="grid grid-3">
        <div class="card stat"><div class="num">${fmt(s.points.balance)} 分</div><div class="lbl">可用积分</div></div>
        <div class="card stat"><div class="num">${fmt(lv.seasonPts)} 分</div><div class="lbl">本学期战功（新学期清零，积分不清零）</div></div>
        <div class="card stat"><div class="num" style="font-size:22px;line-height:42px">${lv.name}</div><div class="lbl">当前特战军衔</div></div>
      </div>
      <h2>💵 积分兑换商城（兑换奖励需家长密码）</h2>
      <div class="grid grid-4">${s.rewards.map(r => `<div class="card"><h3>${esc(r.name)}</h3><div class="row space"><b style="color:var(--cf-gold)">${fmt(r.cost)} 积分</b><button class="btn small" data-rw="${r.id}" ${s.points.balance < r.cost ? 'disabled' : ''}>兑换</button></div></div>`).join('')}
        <div class="card custom-redeem-card">
          <h3>✏️ 自定义任意积分兑换</h3>
          <div class="muted" style="font-size:12px;margin-bottom:8px">一次换完不用反复点 · 当前可用 <b>${fmt(s.points.balance)}</b> 积分</div>
          <div class="custom-redeem-row">
            <input type="number" id="customRedeemVal" min="0.01" max="${fmt(s.points.balance)}" step="0.01" inputmode="decimal" placeholder="输入积分如 25">
            <button class="btn ghost small" id="customRedeemAll" ${s.points.balance <= 0 ? 'disabled' : ''}>全部</button>
            <button class="btn small" id="customRedeemBtn" ${s.points.balance <= 0 ? 'disabled' : ''}>兑换</button>
          </div>
        </div>
      </div>
      <h2>🎖️ 特战勋章墙 <span class="muted" style="font-size:13px;font-weight:normal">（已点亮 ${Points.BADGES.filter(b => !!s.badges[b.id]).length}/${Points.BADGES.length} · 点击勋章查看达成条件）</span></h2>
      <div class="card">
        <div class="badge-tabs" id="badgeFilterTabs">
          <button type="button" class="badge-tab active" data-bf="all">全部 (${Points.BADGES.length})</button>
          <button type="button" class="badge-tab" data-bf="done">已点亮 (${Points.BADGES.filter(b => !!s.badges[b.id]).length})</button>
          <button type="button" class="badge-tab" data-bf="lock">未解锁 (${Points.BADGES.filter(b => !s.badges[b.id]).length})</button>
        </div>
        <div class="badge-wall" id="badgeWallGrid">${Points.BADGES.map(b => {
          const done = !!s.badges[b.id];
          const pg = b.progress ? b.progress(s) : null;
          const pct = pg ? Math.max(0, Math.min(100, Math.round((Math.min(pg.cur, pg.target) / (pg.target || 1)) * 100))) : 0;
          const pgTxt = pg ? (Math.min(pg.cur, pg.target) + '/' + pg.target + pg.unit) : '未解锁';
          return `<div class="badge-cell" data-bstate="${done ? 'done' : 'lock'}">
            <div class="badge ${done ? '' : 'locked'}" data-badge="${b.id}" title="${esc(b.desc || '')}">
              <div class="badge-ring"><span class="ico">${b.ico}</span></div>
              <div class="bname">${b.name}</div>
              ${done
                ? '<div class="badge-date">' + s.badges[b.id] + '</div>'
                : '<div style="width:100%"><div class="badge-bar"><div class="badge-bar-fill" style="width:' + pct + '%"></div></div><div class="badge-prog">' + pgTxt + '</div></div>'}
            </div>
          </div>`;
        }).join('')}</div>
      </div>
      <h2>📏 积分获取规则（约 1.00 分/天）</h2><table><tr><th>项目</th><th>赏金</th><th>说明</th></tr>${ruleRows}</table>
      <h2>🎖️ 本学期军衔晋升表（新学期自动从零号列兵重新开始）</h2><div class="card">${Points.LEVELS.map(l => `<span class="pill" style="margin:3px">${l[1]}：${l[0]} 分</span>`).join('')}</div>
      <h2>🔫 三角洲军械库（战功自动解锁 · 点击装备主武器）</h2>
      <div class="armory-grid" id="armoryGrid">${(() => {
        const eq = curWeapon().id;
        return ARMORY.map(g => {
          const unlocked = isWeaponUnlocked(g);
          return `<div class="gun-card ${unlocked ? (eq === g.id ? 'equipped' : 'clickable') : 'locked'}" data-gun="${g.id}" data-unlocked="${unlocked ? 1 : 0}">
            <img src="${g.img}" alt="${esc(g.name)}">
            <div class="gun-card-body">
              <div class="gun-name">${eq === g.id ? '✅ 已装备 · ' : (unlocked ? '🔓 ' : '🔒 ')}${esc(g.name)}</div>
              <div class="gun-meta">${esc(g.desc)}</div>
            </div></div>`;
        }).join('');
      })()}</div>
      <h2>🧾 赏金明细（最近 100 条）</h2>
      <table><tr><th>日期</th><th>项目</th><th>积分（元）</th></tr>${s.points.log.slice(0, 100).map(l => `<tr><td>${l.date}</td><td>${esc(l.note)}</td><td style="font-weight:bold;color:${l.pts > 0 ? 'var(--green)' : 'var(--red)'}">${l.pts > 0 ? '+' : ''}${fmt(l.pts)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">还没有赏金记录</td></tr>'}</table>
      ${(window.AndroidBridge && AndroidBridge.isUnifiedApp && AndroidBridge.isUnifiedApp()) ? `<div style="text-align:center;margin:22px 0 8px"><button type="button" class="btn ghost small" id="switchParentBtn" style="font-size:12px;opacity:.72">🔒 家长入口（切换至家长端）</button></div>` : ''}`;
    v.querySelectorAll('[data-gun]').forEach(el => el.onclick = () => {
      if (el.dataset.unlocked !== '1') return UI.toast('🔒 战功达到要求后自动解锁这把武器！');
      Store.state.profile.weapon = el.dataset.gun; Store.save();
      if (window.SoundFX) SoundFX.success();
      UI.toast('🔫 已装备主武器：' + curWeapon().name);
      go('points');
    });
    v.querySelectorAll('[data-rw]').forEach(b => b.onclick = () => {
      const r = s.rewards.find(x => x.id === b.dataset.rw);
      if (!r) return;
      askPin(() => { if (Points.redeem(r)) { UI.toast('💵 兑换成功：' + r.name); go('points'); } }, '即将兑换：<b>' + esc(r.name) + '</b>（扣除 <b>' + fmt(r.cost) + '</b> 积分）');
    });
    const cIn = $('#customRedeemVal'), cAll = $('#customRedeemAll'), cBtn = $('#customRedeemBtn');
    if (cAll && cIn) {
      cAll.onclick = () => {
        const bal = Points.round2(s.points.balance || 0);
        if (bal <= 0) return UI.toast('当前没有可用积分哦');
        cIn.value = fmt(bal);
      };
    }
    if (cBtn && cIn) {
      const doCustomRedeem = () => {
        const amt = Points.round2(parseFloat(cIn.value));
        const bal = Points.round2(s.points.balance || 0);
        if (!amt || isNaN(amt) || amt <= 0) return UI.toast('请输入大于 0 的兑换积分数字');
        if (amt > bal) return UI.toast('可用积分不足，当前最多可兑换 ' + fmt(bal) + ' 积分');
        const rw = { id: 'custom_' + Date.now(), name: '兑换 ¥' + fmt(amt) + ' 零花钱', cost: amt };
        askPin(() => {
          if (Points.redeem(rw)) { UI.toast('💵 兑换成功：' + rw.name); go('points'); }
          else { UI.toast('可用积分不足，请刷新后重试'); }
        }, '即将自定义兑换：<b>' + esc(rw.name) + '</b>（扣除 <b>' + fmt(amt) + '</b> 积分）');
      };
      cBtn.onclick = doCustomRedeem;
      cIn.onkeydown = e => { if (e.key === 'Enter') doCustomRedeem(); };
    }
    v.querySelectorAll('[data-bf]').forEach(tab => tab.onclick = () => {
      const f = tab.dataset.bf;
      v.querySelectorAll('[data-bf]').forEach(x => x.classList.toggle('active', x === tab));
      v.querySelectorAll('.badge-cell').forEach(cell => {
        cell.style.display = (f === 'all' || cell.dataset.bstate === f) ? '' : 'none';
      });
    });
    v.querySelectorAll('[data-badge]').forEach(el => el.onclick = () => {
      const b = Points.BADGES.find(x => x.id === el.dataset.badge);
      if (!b) return;
      const doneDate = s.badges[b.id];
      const pg = b.progress ? b.progress(s) : { cur: doneDate ? 1 : 0, target: 1, unit: '次' };
      const curVal = doneDate ? Math.max(pg.cur, pg.target) : pg.cur;
      const pct = Math.max(0, Math.min(100, Math.round((curVal / (pg.target || 1)) * 100)));
      const left = Points.round2(Math.max(0, pg.target - pg.cur));
      UI.modal(`
        <div style="text-align:center;margin-bottom:10px">
          <div style="font-size:48px;line-height:1.2">${b.ico}</div>
          <h3 style="margin:6px 0 4px">${esc(b.name)}</h3>
          <span class="pill" style="background:${doneDate ? 'rgba(34,197,94,.16);color:#16a34a' : 'rgba(148,163,184,.18);color:#64748b'}">${doneDate ? '✅ 已于 ' + doneDate + ' 点亮' : '🔒 尚未解锁'}</span>
        </div>
        <div style="background:var(--inset);border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:12px">
          <div style="font-size:13px;color:var(--muted);margin-bottom:4px">🎯 达成条件</div>
          <div style="font-size:15px;font-weight:700;line-height:1.5">${esc(b.desc || '完成对应学习挑战即可点亮')}</div>
        </div>
        <div style="margin-bottom:14px">
          <div class="row space" style="font-size:13px;margin-bottom:6px">
            <span>📊 当前进度：<b>${curVal} / ${pg.target} ${pg.unit}</b></span>
            <span style="color:${doneDate ? '#16a34a' : '#ea580c'};font-weight:700">${doneDate ? '已完成 100%' : '还差 ' + left + ' ' + pg.unit}</span>
          </div>
          <div style="height:10px;border-radius:999px;background:var(--inset);overflow:hidden;border:1px solid var(--border)">
            <div style="height:100%;width:${pct}%;background:${doneDate ? 'linear-gradient(90deg,#22c55e,#16a34a)' : 'linear-gradient(90deg,#f59e0b,#ea580c)'};border-radius:999px"></div>
          </div>
        </div>
        <div style="text-align:right"><button class="btn" onclick="UI.close()">知道了</button></div>
      `);
    });
    const spBtn = $('#switchParentBtn');
    if (spBtn) {
      spBtn.onclick = () => {
        if (!Store.hasPin()) {
          AndroidBridge.openRole('parent');
          return;
        }
        askPin(() => { AndroidBridge.openRole('parent'); }, '输入家长密码后将切换至<b>家长指挥官</b>');
      };
    }
  };

  function askPin(ok, summary) {
    if (!Store.hasPin()) {
      UI.modal(`<h3>🔒 尚未设置家长密码</h3><p class="muted">为保证安全，请家长打开独立的<b>【家长管理后台】</b>设置专属密码后，再进行赏金兑换。</p><div style="text-align:right;margin-top:16px"><button class="btn" onclick="UI.close()">知道了</button></div>`);
      return;
    }
    UI.modal(`<h3>🔒 家长兑换确认</h3>${summary ? '<div style="margin-bottom:10px;padding:8px 10px;border-radius:8px;background:var(--inset);font-size:14px">' + summary + '</div>' : ''}<div class="muted" style="margin-bottom:10px">请由家长输入专属密码确认兑换（连错 3 次将锁定 5 分钟）</div>
      <input type="password" id="pinIn" style="font-size:20px;width:240px" placeholder="请输入家长密码" autocomplete="off">
      <div id="pinErr" style="color:var(--red);font-size:13px;margin-top:8px"></div>
      <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn ghost" onclick="UI.close()">取消</button><button class="btn" id="pinOk">确定</button></div>`);
    const f = () => {
      const res = Store.verifyPin($('#pinIn').value);
      if (res.ok) { UI.close(); ok(); }
      else { $('#pinErr').textContent = res.msg; $('#pinIn').value = ''; $('#pinIn').focus(); }
    };
    $('#pinOk').onclick = f; $('#pinIn').onkeydown = e => { if (e.key === 'Enter') f(); }; $('#pinIn').focus();
  }

  /* ================= 启动 ================= */
  go('home');
})();

;
