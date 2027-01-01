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
  var arenaMounted = false;
  var renderedOwners = {};
  var lastModalSig = '';
  var lastRollCubeVal = -1;
  var camAnimId = 0;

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
    arenaMounted = false;
    renderArena();
    setTimeout(function () { centerCameraOnPlayer(true); }, 60);
  }

  function centerCameraOnPlayer(instant) {
    if (!game || overviewMode) return;
    var vp = document.getElementById('monoViewport');
    if (!vp) return;
    var p1 = game.players[0];
    var node = BOARD[p1.pos];
    if (!node) return;
    var maxL = Math.max(0, WORLD_W - vp.clientWidth);
    var maxT = Math.max(0, WORLD_H - vp.clientHeight);
    var tx = Math.max(0, Math.min(maxL, Math.round(node.x - vp.clientWidth / 2)));
    var ty = Math.max(0, Math.min(maxT, Math.round(node.y - vp.clientHeight / 2)));
    if (camAnimId && window.cancelAnimationFrame) {
      cancelAnimationFrame(camAnimId);
      camAnimId = 0;
    }
    var sx = vp.scrollLeft;
    var sy = vp.scrollTop;
    if (instant || !window.requestAnimationFrame || (Math.abs(tx - sx) < 4 && Math.abs(ty - sy) < 4)) {
      vp.scrollLeft = tx;
      vp.scrollTop = ty;
      return;
    }
    var startTs = 0;
    var dur = 420;
    function step(ts) {
      if (!game || overviewMode) { camAnimId = 0; return; }
      if (!startTs) startTs = ts;
      var p = Math.min(1, (ts - startTs) / dur);
      var ease = 1 - Math.pow(1 - p, 3);
      vp.scrollLeft = Math.round(sx + (tx - sx) * ease);
      vp.scrollTop = Math.round(sy + (ty - sy) * ease);
      if (p < 1) camAnimId = requestAnimationFrame(step);
      else camAnimId = 0;
    }
    camAnimId = requestAnimationFrame(step);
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

  // 2. 逐格原地 GPU transform 更新抛物线跳跃动画（绝不重建整页 DOM、绝不触发回流，彻底杜绝 iPad 闪屏！）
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
          var tf = 'translate3d(' + (node.x + off[0]) + 'px,' + (node.y + off[1]) + 'px,0)';
          el.style.webkitTransform = tf;
          el.style.transform = tf;
          el.style.zIndex = String(p.id === 'p1' ? 35 : 22 + i);
          if (p.hopping) el.classList.add('hopping');
          else el.classList.remove('hopping');
          if (p.flying) el.classList.add('flying');
          else el.classList.remove('flying');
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
    // 先原地关闭骰子弹窗与更新底栏，绝不重建地图 DOM
    updateModalInPlace();
    updateDockInPlace();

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
      centerCameraOnPlayer(false);

      // 480ms 时自然移除 hopping 类，给浏览器留出 100ms 缓冲再进入下一跳，彻底告别同步 offsetWidth 闪屏
      setTimeout(function () {
        if (!game) return;
        for (var j2 = 0; j2 < game.players.length; j2++) {
          game.players[j2].hopping = false;
          var pel = document.getElementById('monoPawn_' + game.players[j2].id);
          if (pel) pel.classList.remove('hopping');
        }
      }, 480);

      setTimeout(function () {
        if (!game) return;
        if (stepDone >= maxSteps || someoneFinished) {
          setTimeout(resolveLanding, 420);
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

  function updateNodesInPlace() {
    if (!game) return;
    for (var i = 0; i < BOARD.length; i++) {
      var ownerId = game.owners[i] || '';
      if (renderedOwners[i] === ownerId) continue;
      renderedOwners[i] = ownerId;
      var el = document.getElementById('monoNode_' + i);
      if (!el) continue;
      var n = BOARD[i];
      var owner = ownerId ? game.players.find(function (x) { return x.id === ownerId; }) : null;
      el.className = 'mono-node t-' + n.type + (owner ? ' is-owned' : '');
      el.style.borderColor = owner ? owner.color : n.color;
      var flagEl = el.querySelector('.mono-n-flag');
      if (owner) {
        if (!flagEl) {
          flagEl = document.createElement('span');
          flagEl.className = 'mono-n-flag';
          el.insertBefore(flagEl, el.firstChild);
        }
        flagEl.style.background = owner.color;
        flagEl.textContent = '🚩' + owner.tag;
      } else if (flagEl) {
        flagEl.parentNode.removeChild(flagEl);
      }
      var subEl = el.querySelector('.mono-n-sub');
      if (subEl) {
        subEl.textContent = owner ? ('🚩' + owner.tag + ' ' + owner.name) : n.badgeTxt;
        subEl.style.background = owner ? owner.color : (n.color + '1c');
        subEl.style.color = owner ? '#fff' : n.color;
      }
    }
  }

  function updateOverviewScale() {
    var vp = document.getElementById('monoViewport');
    var wd = document.getElementById('monoWorld');
    if (!vp || !wd) return;
    vp.classList.toggle('overview', !!overviewMode);
    if (overviewMode) {
      var scale = Math.min((vp.clientWidth - 10) / WORLD_W, (vp.clientHeight - 10) / WORLD_H);
      var tf = 'scale(' + Math.max(0.24, scale).toFixed(3) + ') translateZ(0)';
      wd.style.webkitTransform = tf;
      wd.style.transform = tf;
      wd.style.webkitTransformOrigin = 'top left';
      wd.style.transformOrigin = 'top left';
    } else {
      wd.style.webkitTransform = 'translateZ(0)';
      wd.style.transform = 'translateZ(0)';
    }
  }

  function updateDockInPlace() {
    if (!game) return;
    var p1 = game.players[0];
    var progEl = document.getElementById('monoDockProg');
    if (progEl) progEl.textContent = '环岛进度 ' + Math.round(((p1.pos + 1) / 64) * 100) + '%';
    var msgEl = document.getElementById('monoDockMsgText');
    if (msgEl) msgEl.textContent = game.floatTip || game.banner || '';
    var frzBtn = document.getElementById('monoUseFreeze');
    if (frzBtn) {
      frzBtn.textContent = '❄️ 冰冻(' + p1.items.freeze + ')';
      frzBtn.disabled = (p1.items.freeze <= 0 || game.phase !== 'roll');
      frzBtn.classList.toggle('on', game.armedItem === 'freeze');
    }
    var magBtn = document.getElementById('monoUseMagnet');
    if (magBtn) {
      magBtn.textContent = '🧲 吸金(' + p1.items.magnet + ')';
      magBtn.disabled = (p1.items.magnet <= 0 || game.phase !== 'roll');
      magBtn.classList.toggle('on', game.armedItem === 'magnet');
    }
    var rollBtn = document.getElementById('monoRollBtn');
    if (rollBtn) rollBtn.disabled = (game.phase !== 'roll');
    if (lastRollCubeVal !== game.diceVal) {
      lastRollCubeVal = game.diceVal;
      var cubeEl = document.getElementById('monoRollCube');
      if (cubeEl) cubeEl.innerHTML = diceFaceHtml(game.diceVal);
    }
    var rollTxt = document.getElementById('monoRollText');
    if (rollTxt) rollTxt.textContent = game.phase === 'roll' ? '掷骰子' : (game.phase === 'moving' ? '跳跃前进…' : '本回合中');
    var tvBtn = document.getElementById('monoToggleView');
    if (tvBtn) tvBtn.textContent = overviewMode ? '🎯 跟随' : '🗺️ 全景';
    var sfxBtn = document.getElementById('monoSfxBtn');
    if (sfxBtn) {
      var on = MonoSFX.isOn();
      sfxBtn.textContent = on ? '🔊 音效开' : '🔇 静音';
      sfxBtn.style.background = on ? '#1d4ed8' : '#475569';
    }
  }

  function updateModalInPlace() {
    var root = document.getElementById('monoModalRoot');
    if (!root || !game) return;

    // 1. 3D 骰子弹窗（翻滚 -> 落地原地更新，绝不闪屏）
    if (game.dicePopup) {
      var dSig = 'dice';
      root.style.background = 'rgba(15,23,42,.55)';
      if (lastModalSig !== dSig) {
        lastModalSig = dSig;
        root.innerHTML =
          '<div class="mono-dice-stage">' +
            '<div class="mono-big-die ' + (game.dicePopup.rolling ? 'rolling' : 'landed') + '" id="monoBigDieFace">' + diceFaceHtml(game.dicePopup.val) + '</div>' +
            '<div class="mono-dice-sub" id="monoDiceSub">' + esc(game.dicePopup.sub) + '</div>' +
          '</div>';
      } else {
        var faceBox = document.getElementById('monoBigDieFace');
        if (faceBox) {
          faceBox.className = 'mono-big-die ' + (game.dicePopup.rolling ? 'rolling' : 'landed');
          faceBox.innerHTML = diceFaceHtml(game.dicePopup.val);
        }
        var subBox = document.getElementById('monoDiceSub');
        if (subBox) subBox.textContent = game.dicePopup.sub || '';
      }
      root.classList.add('is-open');
      return;
    }

    root.style.background = '';

    // 2. 福利格 / 宝箱格弹窗
    if (game.phase === 'event' && game.pendingEvent) {
      var ev = game.pendingEvent;
      var eSig = 'event:' + game.turnNo + ':' + ev.title;
      if (lastModalSig !== eSig) {
        lastModalSig = eSig;
        root.innerHTML = '<div class="mono-qbox">' +
          '<h3 style="margin:0 0 8px">' + esc(ev.title) + '</h3>' +
          '<div style="font-size:15px;font-weight:700;color:#1e293b;margin-bottom:12px;line-height:1.6">' + esc(ev.detail) + '</div>' +
          (ev.botLines && ev.botLines.length
            ? '<div class="mono-bot-log"><div style="font-size:12px;color:#64748b;margin-bottom:4px">📢 本回合其他玩家动态：</div>' + ev.botLines.map(function (l) { return '<div>' + esc(l) + '</div>'; }).join('') + '</div>'
            : '') +
          '<div style="text-align:right;margin-top:14px"><button type="button" class="btn" id="monoContinueBtn">✅ 知道了，继续前进</button></div>' +
        '</div>';
        var contEv = document.getElementById('monoContinueBtn');
        if (contEv) contEv.onclick = continueAfterModal;
      }
      root.classList.add('is-open');
      return;
    }

    // 3. 答题弹窗（作答前后都在同一卡片内原地更新，零重建零闪屏！）
    if (game.phase === 'quiz' && game.pendingQ) {
      var pq = game.pendingQ;
      var q = pq.qObj;
      var qBaseSig = 'quiz:' + game.turnNo + ':' + pq.tile.idx;
      if (lastModalSig !== qBaseSig) {
        lastModalSig = qBaseSig;
        root.innerHTML = '<div class="mono-qbox" id="monoQuizBox">' +
          '<div class="row space" style="margin-bottom:10px">' +
            '<span class="mono-qtag">' + esc(q.tag) + '</span>' +
            '<span class="pill" style="background:#eff6ff;color:#2563eb">不限时 · 认真作答</span>' +
          '</div>' +
          (pq.tollOwner ? '<div style="margin-bottom:10px;padding:8px 10px;border-radius:10px;background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;font-size:13px;font-weight:700">🚧 闯入 ' + pq.tollOwner.tag + ' ' + esc(pq.tollOwner.name) + ' 的领地！答对免过路费，答错需支付 150 局内战币！</div>' : '') +
          '<div class="mono-qtext">' + esc(q.q) + '</div>' +
          '<div class="mono-opts">' + q.o.map(function (opt, oi) {
            return '<button type="button" class="btn ghost mono-opt-btn" data-mopt="' + oi + '">' + ['A', 'B', 'C', 'D'][oi] + '. ' + esc(opt) + '</button>';
          }).join('') + '</div>' +
          '<div id="monoQuizResultWrap"></div>' +
        '</div>';
        root.querySelectorAll('[data-mopt]').forEach(function (b) {
          b.onclick = function () { answerQuestion(Number(b.dataset.mopt)); };
        });
      }
      if (pq.answered) {
        root.querySelectorAll('[data-mopt]').forEach(function (b) {
          var oi = Number(b.dataset.mopt);
          b.disabled = true;
          if (oi === q.a) b.className = 'btn mono-opt-btn';
          else if (oi === pq.picked) b.className = 'btn red mono-opt-btn';
          else b.className = 'btn ghost mono-opt-btn';
        });
        var resWrap = document.getElementById('monoQuizResultWrap');
        if (resWrap && !resWrap.dataset.filled) {
          resWrap.dataset.filled = '1';
          resWrap.innerHTML =
            '<div class="mono-qres" style="white-space:pre-line">' + esc(pq.resultText) +
              (pq.shortcutMsg ? '<div style="color:#d97706;margin-top:6px;font-weight:800">' + esc(pq.shortcutMsg) + '</div>' : '') +
            '</div>' +
            (pq.botLines && pq.botLines.length
              ? '<div class="mono-bot-log"><div style="font-size:12px;color:#64748b;margin-bottom:4px">📢 本回合其他玩家同步结算：</div>' + pq.botLines.map(function (l) { return '<div>' + esc(l) + '</div>'; }).join('') + '</div>'
              : '') +
            '<div style="text-align:right;margin-top:14px"><button type="button" class="btn" id="monoContinueBtn">✅ 看懂了，继续下一回合 ➡</button></div>';
          var contQ = document.getElementById('monoContinueBtn');
          if (contQ) contQ.onclick = continueAfterModal;
        }
      }
      root.classList.add('is-open');
      return;
    }

    // 4. 完赛结算弹窗
    if (game.phase === 'finished' && game.rewardSummary) {
      var fSig = 'finished:' + game.turnNo;
      if (lastModalSig !== fSig) {
        lastModalSig = fSig;
        var rs = game.rewardSummary;
        root.innerHTML = '<div class="mono-qbox" style="text-align:center">' +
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
        '</div>';
        var exitBtn = document.getElementById('monoExitArenaBtn');
        if (exitBtn) exitBtn.onclick = exitArena;
        var repBtn = document.getElementById('monoReplayBtn');
        if (repBtn) repBtn.onclick = function () { startMatch(game.mode, game.players.length, localStorage.getItem('cf_mono_piece') || 'shiba'); };
      }
      root.classList.add('is-open');
      return;
    }

    // 5. 无弹窗：仅隐藏持久化遮罩层，绝不动地图
    if (lastModalSig !== '') {
      lastModalSig = '';
      root.classList.remove('is-open');
      root.innerHTML = '';
    }
  }

  function mountArena(container) {
    var p1 = game.players[0];
    renderedOwners = {};
    lastModalSig = '';
    lastRollCubeVal = -1;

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

    var nodesHtml = BOARD.map(function (n) {
      renderedOwners[n.idx] = '';
      return '<div id="monoNode_' + n.idx + '" class="mono-node t-' + n.type + '" style="left:' + n.x + 'px;top:' + n.y + 'px;border-color:' + n.color + '">' +
        '<div class="mono-n-top">' + tileStickerSvg(n) + '<span class="mono-n-lbl">' + n.name + '</span></div>' +
        '<div class="mono-n-sub" style="background:' + n.color + '1c;color:' + n.color + '">' + esc(n.badgeTxt) + '</div>' +
      '</div>';
    }).join('');

    var pawnsHtml = game.players.map(function (p, i) {
      return '<div id="monoPawn_' + p.id + '" class="mono-pawn ' + (p.id === 'p1' ? 'is-me' : '') + '" style="z-index:' + (p.id === 'p1' ? 35 : 22 + i) + '">' +
        '<div class="mono-pawn-inner">' +
          (p.id === 'p1' ? '<div class="mono-me-arrow">▼ 你</div>' : '') +
          '<div class="mono-pawn-name" style="background:' + p.color + '">' + p.tag + ' ' + esc(p.name) + '</div>' +
          '<div class="mono-pawn-ring" style="border-color:' + p.color + ';box-shadow:0 0 12px ' + p.ring + '"><img src="' + esc(p.img) + '" alt="' + esc(p.name) + '"></div>' +
          '<div class="mono-pawn-shadow"></div>' +
        '</div>' +
      '</div>';
    }).join('');

    var dockHtml = '<div class="mono-dock">' +
      '<div class="mono-dock-msg">' +
        '<span class="mono-rd-pill" id="monoDockProg">环岛进度 2%</span> ' +
        '<span id="monoDockMsgText"></span>' +
      '</div>' +
      '<div class="mono-dock-ctrl">' +
        (game.players.length > 1
          ? '<button type="button" class="mono-item-btn" id="monoUseFreeze">❄️ 冰冻(' + p1.items.freeze + ')</button>' +
            '<button type="button" class="mono-item-btn" id="monoUseMagnet">🧲 吸金(' + p1.items.magnet + ')</button>'
          : '<span class="mono-item-btn">🐾 战力 ' + p1.atk + '</span>') +
        '<button type="button" class="mono-dice-btn" id="monoRollBtn">' +
          '<span class="mono-dice-cube" id="monoRollCube"></span>' +
          '<span id="monoRollText">掷骰子</span>' +
        '</button>' +
        '<button type="button" class="mono-item-btn" id="monoToggleView">🗺️ 全景</button>' +
      '</div>' +
    '</div>';

    container.innerHTML =
      '<div class="mono-arena" id="monoArenaRoot">' +
        '<div class="mono-topbar">' +
          '<div class="mono-hud-wrap">' + hudHtml + '</div>' +
          '<div style="display:flex;align-items:center;gap:6px;flex-shrink:0">' +
            '<button type="button" class="mono-exit-btn" id="monoSfxBtn">🔊 音效开</button>' +
            '<button type="button" class="mono-exit-btn" id="monoQuitTopBtn">退出</button>' +
          '</div>' +
        '</div>' +
        '<div class="mono-viewport" id="monoViewport">' +
          '<div class="mono-world" id="monoWorld" style="width:' + WORLD_W + 'px;height:' + WORLD_H + 'px">' +
            '<img class="mono-bg-img" src="assets/monopoly/island_map.jpg" alt="动物王国海岛">' +
            buildMapSvg() +
            nodesHtml +
            pawnsHtml +
          '</div>' +
        '</div>' +
        dockHtml +
        '<div class="mono-overlay" id="monoModalRoot"></div>' +
      '</div>';

    arenaMounted = true;

    var rollBtn = document.getElementById('monoRollBtn');
    if (rollBtn) rollBtn.onclick = triggerSimultaneousRoll;
    var sfxBtn = document.getElementById('monoSfxBtn');
    if (sfxBtn) sfxBtn.onclick = function () { MonoSFX.toggle(); updateDockInPlace(); };
    var quitTop = document.getElementById('monoQuitTopBtn');
    if (quitTop) quitTop.onclick = exitArena;
    var tvBtn = document.getElementById('monoToggleView');
    if (tvBtn) tvBtn.onclick = function () {
      overviewMode = !overviewMode;
      updateOverviewScale();
      updateDockInPlace();
      if (!overviewMode) setTimeout(function () { centerCameraOnPlayer(false); }, 60);
    };
    var frzBtn = document.getElementById('monoUseFreeze');
    if (frzBtn) frzBtn.onclick = function () {
      if (!game || game.players[0].items.freeze <= 0 || game.phase !== 'roll') return;
      game.players[0].items.freeze--;
      game.armedItem = 'freeze';
      game.floatTip = '❄️ 已装填冰冻道具，掷骰即冻住最领先的对手！';
      updateDockInPlace();
    };
    var magBtn = document.getElementById('monoUseMagnet');
    if (magBtn) magBtn.onclick = function () {
      if (!game || game.players[0].items.magnet <= 0 || game.phase !== 'roll') return;
      game.players[0].items.magnet--;
      game.armedItem = 'magnet';
      game.floatTip = '🧲 已装填吸金磁铁，掷骰吸走首富 +120 金！';
      updateDockInPlace();
    };
  }

  function renderArena() {
    var container = document.getElementById('view');
    if (!container || !game) return;
    if (!arenaMounted || !document.getElementById('monoArenaRoot')) {
      mountArena(container);
    }
    updateNodesInPlace();
    updatePawnsInPlace();
    updateOverviewScale();
    updateDockInPlace();
    updateModalInPlace();
  }

  function exitArena() {
    if (camAnimId && window.cancelAnimationFrame) {
      cancelAnimationFrame(camAnimId);
      camAnimId = 0;
    }
    arenaMounted = false;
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
