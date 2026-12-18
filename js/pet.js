/*
 * 单机版学习桌宠「柴犬小特工」（与用户本学期军衔等级 1:1 挂钩进化）
 * - 5 阶原创无版权进化形态（0 / 3 / 20 / 35 / 110 积分自动进化）
 * - 悬浮常驻右下角（可一键折叠成小角标，绝不遮挡做题按钮）
 * - 摸头互动、完成学习任务自动掉能量果喂养、25/15 分钟番茄专注伴读、下一步主线提醒、5 阶进化图鉴
 * - 100% 兼容老款 iPad 4 (iOS 10.3.4)，状态自动随 Store.state.pet 同步至云端
 */
(function () {
  const STAGES = [
    { lv: 1, min: 0,   name: '萌新小柴',   rank: '零号列兵',       img: 'assets/pet/pet_lv1.jpg', line: '汪！我是你的学习小搭子，今天一起拿满分吧！' },
    { lv: 2, min: 3,   name: '侦察小柴',   rank: '突击下士/中士',   img: 'assets/pet/pet_lv2.jpg', line: '护目镜已戴好！侦察到今天还有任务等你通关哦！' },
    { lv: 3, min: 20,  name: '精锐科技柴', rank: '侦察上士',       img: 'assets/pet/pet_lv3.jpg', line: '全息扫描启动！有不懂的错题记得召唤教官一起打败它！' },
    { lv: 4, min: 35,  name: '王牌机甲柴', rank: '行动尉官',       img: 'assets/pet/pet_lv4.jpg', line: '星际推进器预热完毕！冲刺全图通关撤离！' },
    { lv: 5, min: 110, name: '黄金统帅柴', rank: '少校/巅峰统帅',  img: 'assets/pet/pet_lv5.jpg', line: '黄金双翼展开！你已经是全营最强的学习小统帅啦！' }
  ];

  const AURAS = [
    { id: 'none',    min: 0,   name: '基础状态',   ico: '🐾', cls: '' },
    { id: 'star',    min: 30,  name: '星光守护环', ico: '✨', cls: 'pet-aura-star' },
    { id: 'fire',    min: 80,  name: '疾风能量环', ico: '🔥', cls: 'pet-aura-fire' },
    { id: 'rainbow', min: 150, name: '幻彩荣耀环', ico: '🌈', cls: 'pet-aura-rainbow' }
  ];

  const CHEERS = [
    '汪汪！摸摸头好舒服，今天也要元气满满哦！',
    '太棒啦！每认真做完一题，我都会离下一阶进化更近一步！',
    '累了就深呼吸一下，喝口水，我一直在这里陪着你！',
    '写纸质作业时可以点我开启「番茄伴读」，一起专注冲刺！',
    '遇到不会的题别慌，点开小队动画课堂听威龙教官讲一遍！'
  ];

  let bubbleTimer = null;
  let focusTimer = null;
  let focusRemainSec = 0;
  let focusTotalMin = 0;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function ensurePetState() {
    if (!window.Store || !Store.state) return { name: '小柴', snacks: 3, intimacy: 10, focusMins: 0, collapsed: false, lastStage: 1 };
    if (!Store.state.pet || typeof Store.state.pet !== 'object') {
      Store.state.pet = { name: '小柴', snacks: 3, intimacy: 10, focusMins: 0, collapsed: false, lastStage: 1 };
    }
    const p = Store.state.pet;
    if (!p.name) p.name = '小柴';
    if (typeof p.snacks !== 'number') p.snacks = 3;
    if (typeof p.intimacy !== 'number') p.intimacy = 10;
    if (typeof p.focusMins !== 'number') p.focusMins = 0;
    if (typeof p.lastStage !== 'number') p.lastStage = 1;
    if (!p.aura) p.aura = 'auto';
    return p;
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

  function nextMissionTip() {
    if (!window.Points || !Points.campaignProgress) return '点我可以打开宠物小屋和番茄伴读哦！';
    const cp = Points.campaignProgress();
    if (!cp || !cp.steps) return '今天也要元气满满地学习哦！';
    const firstTodo = cp.steps.find(function (st) { return !st.done; });
    if (!firstTodo) return '🎉 太牛啦！今天 4 张地图全部通关，快去领赏撤离吧！';
    return '🎯 下一步任务：去完成「' + firstTodo.name + '」吧！';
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
      if (window.Store) Store.save();
      if (window.SoundFX) SoundFX.success();
      if (window.UI) UI.toast('🍅 专注伴读 ' + focusTotalMin + ' 分钟完成！获得 2 颗能量果 + 15 亲密度', 'points');
      sayBubble('🎉 专注伴读完成！奖励你 2 颗能量果，快点我喂食吧！', 5500);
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

  const Pet = {
    STAGES: STAGES,

    renderDock() {
      const p = ensurePetState();
      const info = getStageInfo();
      // 检测升级进化
      if (info.cur.lv > p.lastStage) {
        p.lastStage = info.cur.lv;
        if (window.Store) Store.save();
        if (window.SoundFX) SoundFX.success();
        if (window.UI) UI.toast('🐾 进化成功！你的桌宠升级为 Lv.' + info.cur.lv + ' ' + info.cur.name + '！', 'points');
      }
      let dock = document.getElementById('petDock');
      if (!dock) {
        dock = document.createElement('div');
        dock.id = 'petDock';
        document.body.appendChild(dock);
      }
      if (p.collapsed) {
        dock.className = 'pet-dock mini';
        dock.innerHTML = `<button type="button" class="pet-mini-btn" id="petExpandBtn" title="呼出学习桌宠">🐾${focusRemainSec > 0 ? '<span id="petTimerTag" class="pet-mini-t">🍅 ' + fmtSec(focusRemainSec) + '</span>' : ''}</button>`;
        const eb = document.getElementById('petExpandBtn');
        if (eb) eb.onclick = function () { p.collapsed = false; if (window.Store) Store.save(); Pet.renderDock(); sayBubble(nextMissionTip(), 4000); };
        return;
      }
      const aura = getActiveAura(p);
      dock.className = 'pet-dock';
      dock.innerHTML = `
        <div id="petBubble" class="pet-bubble hidden"></div>
        <div class="pet-card" id="petAvatarBtn">
          <button type="button" class="pet-fold" id="petFoldBtn" title="收起桌宠">−</button>
          <div class="pet-img-wrap ${aura.cls}">
            <img src="${info.cur.img}" alt="${esc(info.cur.name)}" class="pet-img">
            ${aura.id !== 'none' ? `<span class="pet-aura-ico">${aura.ico}</span>` : ''}
          </div>
          <div class="pet-badge">Lv.${info.cur.lv} ${esc(p.name)}</div>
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

    /** 孩子每次赚到积分/完成任务时，桌宠自动获得 1 颗能量果并欢呼 */
    onTaskReward() {
      const p = ensurePetState();
      p.snacks = Math.min(99, (p.snacks || 0) + 1);
      Pet.renderDock();
      sayBubble('🍎 掉落 1 颗学习能量果！点我进小屋喂食升级亲密度！', 3800);
    },

    openHouse() {
      const p = ensurePetState();
      const info = getStageInfo();
      const pct = info.next
        ? Math.max(4, Math.min(100, Math.round(((info.pts - info.cur.min) / Math.max(0.01, info.next.min - info.cur.min)) * 100)))
        : 100;
      const nextHint = info.next
        ? ('距进化 <b>Lv.' + info.next.lv + ' ' + info.next.name + '</b> 还差 <b>' + Math.max(0, info.next.min - info.pts).toFixed(2) + '</b> 积分')
        : '👑 已达满阶形态「黄金统帅柴」！';

      const aura = getActiveAura(p);
      const nxtAura = nextAuraInfo(p);
      const html = `<div class="pet-house">
        <div class="row space" style="align-items:center;margin-bottom:10px">
          <h3 style="margin:0">🐾 ${esc(p.name)} 的学习小屋 <span class="pill orange">Lv.${info.cur.lv} ${esc(info.cur.name)}</span></h3>
          <button type="button" class="btn small ghost" id="petRenameBtn">✏️ 改名</button>
        </div>

        <div class="pet-hero">
          <div class="pet-hero-wrap ${aura.cls}">
            <img src="${info.cur.img}" alt="${esc(info.cur.name)}" class="pet-hero-img" id="petHeroImg">
          </div>
          <div class="pet-hero-info">
            <div style="font-size:13px;color:#64748b;margin-bottom:4px">对应军衔：<b>${esc(info.cur.rank)}</b> · 特效：<b>${aura.ico} ${esc(aura.name)}</b></div>
            <div style="font-size:13.5px;color:#0f172a;margin-bottom:6px">${nextHint}</div>
            <div class="pet-prog"><div style="width:${pct}%"></div></div>
            <div class="pet-stats">
              <span>❤️ 亲密度 <b id="petIntimacyVal">${p.intimacy}</b></span>
              <span>🍎 能量果 <b>${p.snacks}</b></span>
              <span>🍅 伴读 <b>${p.focusMins}分</b></span>
            </div>
          </div>
        </div>

        <div class="pet-say" id="petHouseSay">💬 ${esc(info.cur.line)}</div>

        <div class="row" style="flex-wrap:wrap;margin:10px 0">
          <button type="button" class="btn small green" id="petPatBtn" style="margin:0 8px 8px 0">👋 摸摸头</button>
          <button type="button" class="btn small orange" id="petFeedBtn" style="margin:0 8px 8px 0">🍎 喂能量果 (${p.snacks})</button>
          ${focusRemainSec > 0
            ? `<button type="button" class="btn small ghost" id="petStopFocusBtn" style="margin:0 8px 8px 0;color:#dc2626">⏹ 结束伴读</button>`
            : `<button type="button" class="btn small purple" id="petFocus25Btn" style="margin:0 8px 8px 0">🍅 25分番茄伴读</button>
               <button type="button" class="btn small ghost" id="petFocus15Btn" style="margin:0 8px 8px 0">⏱ 15分伴读</button>`}
          <button type="button" class="btn small" id="petNextBtn" style="margin:0 0 8px 0">🎯 下一步做什么？</button>
        </div>
        ${focusRemainSec > 0 ? `<div id="petHouseTimer" style="padding:8px 10px;border-radius:9px;background:#fef3c7;color:#92400e;font-weight:800;font-size:13.5px;margin-bottom:10px">🍅 番茄伴读进行中：${fmtSec(focusRemainSec)}</div>` : ''}

        <div style="font-size:13px;font-weight:900;color:#334155;margin:8px 0 6px">✨ 亲密度光环特效 ${nxtAura ? `<span class="muted" style="font-weight:600">（再喂能量果到 ${nxtAura.min} 亲密度解锁 ${nxtAura.ico}${nxtAura.name}）</span>` : '<span style="color:#059669">（已全部解锁！）</span>'}</div>
        <div class="row" style="flex-wrap:wrap;margin-bottom:10px">
          ${AURAS.map(function (a) {
            const ok = (p.intimacy || 0) >= a.min;
            const on = aura.id === a.id;
            return `<button type="button" class="btn small ${on ? 'orange' : 'ghost'}" data-aura="${a.id}" ${ok ? '' : 'disabled'} style="margin:0 6px 6px 0;opacity:${ok ? '1' : '0.45'}">${a.ico} ${esc(a.name)}${ok ? (on ? ' ✓' : '') : ' (🔒' + a.min + ')'}</button>`;
          }).join('')}
        </div>

        <div style="font-size:13.5px;font-weight:900;color:#334155;margin:10px 0 8px">🌟 5 阶军衔进化图鉴（随本学期积分自动解锁）</div>
        <div class="pet-evo-row">
          ${STAGES.map(function (st) {
            const unlocked = info.pts >= st.min;
            return `<div class="pet-evo-card ${unlocked ? 'on' : 'lock'} ${st.lv === info.cur.lv ? 'cur' : ''}">
              <img src="${st.img}" alt="${esc(st.name)}">
              <div class="pet-evo-lv">Lv.${st.lv} ${esc(st.name)}</div>
              <div class="pet-evo-req">${unlocked ? '✅ 已解锁' : '🔒 ' + st.min + '分'}</div>
            </div>`;
          }).join('')}
        </div>

        <div style="text-align:right;margin-top:12px">
          <button type="button" class="btn ghost" onclick="UI.close()">关闭</button>
        </div>
      </div>`;

      if (window.UI && UI.modal) UI.modal(html);

      const sayEl = document.getElementById('petHouseSay');
      const heroImg = document.getElementById('petHeroImg');
      const bounceHero = function () {
        if (!heroImg) return;
        heroImg.classList.remove('pet-hop');
        void heroImg.offsetWidth;
        heroImg.classList.add('pet-hop');
      };

      const patBtn = document.getElementById('petPatBtn');
      if (patBtn) patBtn.onclick = function () {
        p.intimacy += 2;
        if (window.Store) Store.save();
        const iv = document.getElementById('petIntimacyVal');
        if (iv) iv.textContent = String(p.intimacy);
        bounceHero();
        const msg = CHEERS[Math.floor(Math.random() * CHEERS.length)];
        if (sayEl) sayEl.textContent = '💬 ' + msg;
        if (window.SoundFX && SoundFX.success) SoundFX.success();
      };

      const feedBtn = document.getElementById('petFeedBtn');
      if (feedBtn) feedBtn.onclick = function () {
        if (p.snacks <= 0) {
          if (sayEl) sayEl.textContent = '💬 能量果吃光啦！每完成 1 项学习任务就会自动掉落能量果哦！';
          return;
        }
        p.snacks -= 1;
        const oldAura = getActiveAura(p).id;
        p.intimacy += 10;
        const newAura = getActiveAura(p);
        if (newAura.id !== oldAura) {
          p.aura = newAura.id;
          if (window.UI) UI.toast('🎉 亲密度达标！解锁全新桌宠特效：' + newAura.ico + ' ' + newAura.name + '！', 'points');
        }
        if (window.Store) Store.save();
        if (window.SoundFX) SoundFX.success();
        Pet.renderDock();
        Pet.openHouse();
        const s2 = document.getElementById('petHouseSay');
        if (s2) s2.textContent = '💬 啊呜！能量果真好吃！亲密度 +10，感觉浑身充满力量！';
      };

      document.querySelectorAll('[data-aura]').forEach(function (ab) {
        ab.onclick = function () {
          p.aura = ab.dataset.aura;
          if (window.Store) Store.save();
          Pet.renderDock();
          Pet.openHouse();
        };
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

      const f25 = document.getElementById('petFocus25Btn');
      if (f25) f25.onclick = function () { startFocus(25); Pet.openHouse(); };
      const f15 = document.getElementById('petFocus15Btn');
      if (f15) f15.onclick = function () { startFocus(15); Pet.openHouse(); };
      const fStop = document.getElementById('petStopFocusBtn');
      if (fStop) fStop.onclick = function () { stopFocus(false); Pet.openHouse(); };

      const nxtBtn = document.getElementById('petNextBtn');
      if (nxtBtn) nxtBtn.onclick = function () {
        const tip = nextMissionTip();
        if (sayEl) sayEl.textContent = '💬 ' + tip;
        if (window.UI) UI.toast(tip);
      };
    }
  };

  window.Pet = Pet;
})();
