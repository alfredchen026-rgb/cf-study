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
  let lastPullAt = 0;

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

      // 作业清单双向并集保护（按 id 合并，彻底防止多端并发签到/做题覆盖家长新布置的作业或孩子已打勾的进度）
      const delSet = new Set([].concat(
        Array.isArray(secondary.deletedPlanIds) ? secondary.deletedPlanIds : [],
        Array.isArray(primary.deletedPlanIds) ? primary.deletedPlanIds : []
      ));
      if (delSet.size) primary.deletedPlanIds = Array.from(delSet).slice(-120);

      if (secondary.schoolPlan || primary.schoolPlan) {
        const priSP = (primary.schoolPlan && typeof primary.schoolPlan === 'object') ? primary.schoolPlan : {};
        const secSP = (secondary.schoolPlan && typeof secondary.schoolPlan === 'object') ? secondary.schoolPlan : {};
        const mergedSP = {};
        const allDates = new Set(Object.keys(priSP).concat(Object.keys(secSP)));
        const mergeList = function (aList, bList) {
          const map = new Map();
          const order = [];
          const ingest = function (list, isSec) {
            if (!Array.isArray(list)) return;
            list.forEach(function (it) {
              if (!it || !it.id || delSet.has(it.id)) return;
              if (!map.has(it.id)) {
                map.set(it.id, Object.assign({}, it));
                order.push(it.id);
                if (isSec) recoveredLocal = true;
              } else {
                const cur = map.get(it.id);
                const curPr = cur.parentReview || null;
                const itPr = it.parentReview || null;
                const prTs = function (pr) { return pr ? Math.max(Number(pr.reviewedAt) || 0, Number(pr.submittedAt) || 0) : 0; };
                let winPr = curPr;
                if (prTs(itPr) > prTs(curPr)) {
                  winPr = Object.assign({}, itPr);
                  if (isSec) recoveredLocal = true;
                }
                let mergedDone = !!(cur.done || it.done);
                if (winPr && winPr.status === 'approved') mergedDone = true;
                else if (winPr && winPr.status === 'rejected' && (Number(winPr.reviewedAt) || 0) >= Math.max(Number(cur.updatedAt) || 0, Number(it.updatedAt) || 0)) {
                  mergedDone = false;
                }
                if (mergedDone && !cur.done && isSec) recoveredLocal = true;
                const mergedObj = Object.assign({}, cur, {
                  done: mergedDone,
                  feedback: cur.feedback || it.feedback || '',
                  fromDate: cur.fromDate || it.fromDate || ''
                });
                if (winPr) mergedObj.parentReview = winPr;
                map.set(it.id, mergedObj);
              }
            });
          };
          ingest(aList, false);
          ingest(bList, true);
          return order.map(function (id) { return map.get(id); });
        };
        allDates.forEach(function (d) {
          const a = priSP[d], b = secSP[d];
          if (a && !b) {
            mergedSP[d] = Object.assign({}, a, {
              school: Array.isArray(a.school) ? a.school.filter(function (x) { return x && !delSet.has(x.id); }) : [],
              extra: Array.isArray(a.extra) ? a.extra.filter(function (x) { return x && !delSet.has(x.id); }) : []
            });
          } else if (!a && b) {
            mergedSP[d] = Object.assign({}, b, {
              school: Array.isArray(b.school) ? b.school.filter(function (x) { return x && !delSet.has(x.id); }) : [],
              extra: Array.isArray(b.extra) ? b.extra.filter(function (x) { return x && !delSet.has(x.id); }) : []
            });
            if (mergedSP[d].school.length) recoveredLocal = true;
          } else if (a && b) {
            mergedSP[d] = Object.assign({}, b, a, {
              school: mergeList(a.school, b.school),
              extra: mergeList(a.extra, b.extra),
              schoolAwarded: !!(a.schoolAwarded || b.schoolAwarded),
              extraAwarded: Object.assign({}, b.extraAwarded || {}, a.extraAwarded || {})
            });
          }
        });
        primary.schoolPlan = mergedSP;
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
        // 推送前防覆盖护盾：距上次拉取超 15 秒时先快速拉一次云端并做双向并集合并，彻底杜绝旧缓存设备覆盖家长刚布置的作业！
        if (!force && (Date.now() - lastPullAt > 15000)) {
          try {
            const preRes = await fetch(CLOUDBASE_URL + '?code=' + encodeURIComponent(fcode) + '&_=' + Date.now(), { cache: 'no-store' });
            if (preRes.ok) {
              const preData = await preRes.json();
              if (preData && preData.ok && preData.state && preData.state.version) {
                state = mergeHistorySafe(state, preData.state);
                delete state._recoveredLocal;
                state.updatedAt = Math.max(Number(state.updatedAt) || 0, Number(preData.state.updatedAt) || 0) + 1;
                localStorage.setItem(storageKey(), JSON.stringify(state));
                lastPullAt = Date.now();
              }
            }
          } catch (e) {}
        }
        compactStateForSync(state);
        delete state._recoveredLocal;
        const res = await fetch(CLOUDBASE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: fcode, state, force: !!force })
        });
        if (res.ok) { lastCloudError = ''; lastPullAt = Date.now(); notifySync('cloud', false); return true; }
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
        lastPullAt = Date.now();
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
    markPlanDeleted(id) {
      if (!id) return;
      if (!Array.isArray(state.deletedPlanIds)) state.deletedPlanIds = [];
      if (state.deletedPlanIds.indexOf(id) === -1) state.deletedPlanIds.push(id);
      if (state.deletedPlanIds.length > 120) state.deletedPlanIds = state.deletedPlanIds.slice(-120);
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
    cloudDocCode() { return cloudDocCode(); },
    cloudSyncUrl() { return CLOUDBASE_URL; },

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
