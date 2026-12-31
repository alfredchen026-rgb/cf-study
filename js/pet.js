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

  const PET_POS_KEY = 'cf_pet_pos_v1';

  function applySavedPetPos(dock) {
    if (!dock) return;
    try {
      const raw = localStorage.getItem(PET_POS_KEY);
      if (!raw) return;
      const pos = JSON.parse(raw);
      if (typeof pos.left !== 'number' || typeof pos.top !== 'number') return;
      const w = dock.offsetWidth || 88;
      const h = dock.offsetHeight || 100;
      const maxL = Math.max(6, window.innerWidth - w - 6);
      const maxT = Math.max(6, window.innerHeight - h - 6);
      const l = Math.max(6, Math.min(maxL, pos.left));
      const t = Math.max(6, Math.min(maxT, pos.top));
      dock.style.left = l + 'px';
      dock.style.top = t + 'px';
      dock.style.right = 'auto';
      dock.style.bottom = 'auto';
    } catch (e) {}
  }

  function bindPetDrag(dock) {
    if (!dock || dock._dragBound) return;
    dock._dragBound = true;
    dock.style.touchAction = 'none';
    dock.style.userSelect = 'none';
    dock.style.webkitUserSelect = 'none';
    dock.style.cursor = 'grab';

    let dragging = false, moved = false;
    let startX = 0, startY = 0, origL = 0, origT = 0;

    function getPt(e) {
      if (e.touches && e.touches.length) return { x: e.touches[0].clientX, y: e.touches[0].clientY };
      return { x: e.clientX, y: e.clientY };
    }

    function onStart(e) {
      if (e.target && e.target.closest && e.target.closest('#petFoldBtn')) return;
      if (e.type === 'mousedown' && e.button !== 0) return;
      const pt = getPt(e);
      const rect = dock.getBoundingClientRect();
      dragging = true;
      moved = false;
      startX = pt.x;
      startY = pt.y;
      origL = rect.left;
      origT = rect.top;
      dock.style.cursor = 'grabbing';
    }

    function onMove(e) {
      if (!dragging) return;
      const pt = getPt(e);
      const dx = pt.x - startX;
      const dy = pt.y - startY;
      if (!moved && Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      moved = true;
      dock._justDragged = true;
      if (e.cancelable) e.preventDefault();
      const w = dock.offsetWidth || 88;
      const h = dock.offsetHeight || 100;
      const l = Math.max(6, Math.min(window.innerWidth - w - 6, origL + dx));
      const t = Math.max(6, Math.min(window.innerHeight - h - 6, origT + dy));
      dock.style.left = l + 'px';
      dock.style.top = t + 'px';
      dock.style.right = 'auto';
      dock.style.bottom = 'auto';
    }

    function onEnd() {
      if (!dragging) return;
      dragging = false;
      dock.style.cursor = 'grab';
      if (moved) {
        try {
          const rect = dock.getBoundingClientRect();
          localStorage.setItem(PET_POS_KEY, JSON.stringify({ left: Math.round(rect.left), top: Math.round(rect.top) }));
        } catch (e) {}
        setTimeout(function () { dock._justDragged = false; }, 280);
      }
    }

    dock.addEventListener('mousedown', onStart);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onEnd);
    dock.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    window.addEventListener('resize', function () { applySavedPetPos(dock); });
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
      bindPetDrag(dock);
      if (p.collapsed) {
        const miniKey = 'mini|' + (focusRemainSec > 0 ? '1' : '0');
        if (dock.dataset.renderKey === miniKey) return;
        dock.dataset.renderKey = miniKey;
        dock.className = 'pet-dock mini';
        dock.innerHTML = `<button type="button" class="pet-mini-btn" id="petExpandBtn" title="呼出学习桌宠（可按住拖动）">🐾${focusRemainSec > 0 ? '<span id="petTimerTag" class="pet-mini-t">🍅 ' + fmtSec(focusRemainSec) + '</span>' : ''}</button>`;
        const eb = document.getElementById('petExpandBtn');
        if (eb) eb.onclick = function () {
          if (dock._justDragged) return;
          p.collapsed = false;
          if (window.Store) Store.save();
          Pet.renderDock();
          sayBubble(nextMissionTip(), 4000);
        };
        applySavedPetPos(dock);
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
      if (ab) ab.onclick = function () {
        if (dock._justDragged) return;
        Pet.openHouse();
      };
      applySavedPetPos(dock);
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
