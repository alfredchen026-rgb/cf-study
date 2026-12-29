/*
 * 周末专属副本：🎲 动物王国大富翁 · 64 格奇幻海岛版
 * - 固定周末限时开放：每周六、周日 09:00-11:30 & 14:30-17:30（家长可凭家长密码提前试玩）
 * - 纯正双模式：单人闯关 / 多人开黑（2~4人，全员同步回合制 + 20秒倒计时，零干等）
 * - 64 格 4 大生态区环形大地图 + 6 条发光捷径（扬帆渡海/树冠滑索/峭壁攀岩/彩虹跳跃/时空传送/火箭飞跃）
 * - 4 重同卡身份区分（阵营光环底座 + 1P/2P/3P/4P 姓名铭牌 + 「▼你」金色指针 + 同格四角错位）
 * - 100% 兼容老款 iPad 4 (iOS 10.3.4)：零 ?. / ?? / replaceAll / flex gap / Unicode 10+ emoji
 */
(function () {
  var OPEN_SLOTS = [
    { startH: 9, startM: 0, endH: 11, endM: 30, label: '上午 09:00 - 11:30' },
    { startH: 14, startM: 30, endH: 17, endM: 30, label: '下午 14:30 - 17:30' }
  ];

  var WORLD_W = 1400;
  var WORLD_H = 1040;

  // 4 个阵营专属颜色（即使选同一张动物卡也能 0.1 秒分清谁是谁）
  var FACTIONS = [
    { tag: '1P', color: '#2563eb', bg: '#dbeafe', ring: '#60a5fa' },
    { tag: '2P', color: '#059669', bg: '#d1fae5', ring: '#34d399' },
    { tag: '3P', color: '#ea580c', bg: '#ffedd5', ring: '#fb923c' },
    { tag: '4P', color: '#9333ea', bg: '#f3e8ff', ring: '#c084fc' }
  ];

  var AI_NAMES = ['明毅', '若宁', '小雨'];

  // 6 条地图捷径（踩中并答对守关题即沿发光弧线飞跃！）
  var SHORTCUTS = {
    5:  { to: 14, ico: '⛵', verb: '扬帆渡海', desc: '跨越翡翠海湾直达 #14（+9格）', color: '#0ea5e9' },
    13: { to: 24, ico: '🚠', verb: '树冠滑索', desc: '凌空穿越迷雾森林直达 #24（+11格）', color: '#10b981' },
    22: { to: 35, ico: '⛰️', verb: '峭壁攀岩', desc: '徒手攀上水晶雪峰直达 #35（+13格）', color: '#f59e0b' },
    30: { to: 41, ico: '🌈', verb: '彩虹跳跃', desc: '借力弹跳飞跃峡谷直达 #41（+11格）', color: '#ec4899' },
    40: { to: 52, ico: '🌀', verb: '时空传送', desc: '穿过星光传送门直达 #52（+12格）', color: '#8b5cf6' },
    50: { to: 60, ico: '🚀', verb: '火箭飞跃', desc: '极速俯冲黄金城直达 #60（+10格）', color: '#ef4444' }
  };

  // 4 大生态区地标库（共 64 格）
  var BIOMES = [
    { name: '翡翠海湾', color: '#0ea5e9', names: ['起点码头','诗词栈道','贝壳湾','珊瑚浅滩','海风灯塔','扬帆渡海','浪花广场','珍珠驿站','海鸥悬崖','渔火长桥','潮汐钟楼','海星宝箱','碧波港湾','树冠滑索','翡翠营地','海湾哨塔'] },
    { name: '迷雾森林', color: '#10b981', names: ['林间入口','松林书院','瀑布石桥','萤火小径','古树谜阵','精灵泉眼','峭壁攀岩','蘑菇集市','藤蔓吊桥','青苔石碑','猫头鹰塔','森林宝箱','竹海迷宫','溪谷口算','彩虹跳跃','秘境神坛'] },
    { name: '水晶雪峰', color: '#f59e0b', names: ['雪线营地','冰川阶梯','风车高塔','雪松栈道','寒风峡谷','极光观测','水晶矿洞','冰雪宝箱','时空传送','云海铁索','冰峰试炼','雪豹哨所','银装石桥','星辰算台','霜火营地','峰顶烽火'] },
    { name: '黄金堡垒', color: '#a855f7', names: ['王城外门','骑士大道','火箭飞跃','皇家书库','狮鹫雕像','黄金宝箱','荣耀广场','王者钟楼','星光祭坛','圣殿石阶','龙吟回廊','翡翠金库','巅峰口算','守护圣门','冲线赏金','凯旋皇冠'] }
  ];

  // 生成 64 格蜿蜒环岛坐标（围绕 1400x1040 海岛地图，带自然海湾与山谷弯曲）
  function buildBoard64() {
    var nodes = [];
    // 4 条边各 16 格，带轻微正弦波蜿蜒，避开边缘留出 75px 安全边距
    var padX = 86, padY = 82;
    var spanX = WORLD_W - padX * 2;
    var spanY = WORLD_H - padY * 2;
    for (var i = 0; i < 64; i++) {
      var x = 0, y = 0;
      if (i < 16) {
        // 底边从左下 -> 右下（翡翠海湾）
        var t = i / 16;
        x = padX + t * spanX;
        y = WORLD_H - padY - Math.sin(t * Math.PI * 2) * 34;
      } else if (i < 32) {
        // 右边从右下 -> 右上（迷雾森林）
        var t2 = (i - 16) / 16;
        x = WORLD_W - padX - Math.sin(t2 * Math.PI * 2) * 42;
        y = (WORLD_H - padY) - t2 * spanY;
      } else if (i < 48) {
        // 顶边从右上 -> 左上（水晶雪峰）
        var t3 = (i - 32) / 16;
        x = (WORLD_W - padX) - t3 * spanX;
        y = padY + Math.sin(t3 * Math.PI * 2) * 36;
      } else {
        // 左边从左上 -> 左下（黄金堡垒）
        var t4 = (i - 48) / 16;
        x = padX + Math.sin(t4 * Math.PI * 2) * 42;
        y = padY + t4 * spanY;
      }
      var biomeIdx = Math.floor(i / 16);
      var localIdx = i % 16;
      var biome = BIOMES[biomeIdx];
      var name = biome.names[localIdx];
      var sc = SHORTCUTS[i] || null;

      var type = 'quiz', subKey = ['chinese', 'math', 'english', 'science'][i % 4], ico = '📖';
      if (i === 0) { type = 'start'; ico = '🏁'; }
      else if (sc) { type = 'shortcut'; ico = sc.ico; }
      else if (i === 11 || i === 27 || i === 39 || i === 53) { type = 'chest'; ico = '🎁'; }
      else if (i === 15 || i === 31 || i === 47 || i === 63) { type = 'boss'; ico = '🐉'; }
      else if (i === 8 || i === 24 || i === 42 || i === 58) { type = 'mistake'; ico = '💣'; }
      else if (i === 13 || i === 29 || i === 45 || i === 60) { type = 'oral'; ico = '⚡'; }
      else if (i === 62) { type = 'bonus'; ico = '💰'; }
      else {
        ico = subKey === 'chinese' ? '📖' : (subKey === 'math' ? '🔢' : (subKey === 'english' ? '🎧' : '🔬'));
      }
      nodes.push({
        idx: i, x: Math.round(x), y: Math.round(y),
        biome: biome.name, color: sc ? sc.color : biome.color,
        type: type, subKey: subKey, ico: ico, name: name, shortcut: sc
      });
    }
    return nodes;
  }

  var BOARD = buildBoard64();
  var game = null;
  var quizTimer = null;
  var starTimer = null;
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

  function clearTimers() {
    if (quizTimer) { clearInterval(quizTimer); quizTimer = null; }
    if (starTimer) { clearInterval(starTimer); starTimer = null; }
  }

  function setFullscreen(on) {
    if (document.body) document.body.classList.toggle('mono-fullscreen', !!on);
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

  function getOwnedPieces() {
    var lvNow = window.Points ? (Points.level().idx + 1) : 1;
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
      return { tag: '⚡ 极速口算（双倍赏金）', q: '快速口算：' + a + ' ' + op + ' ' + b + ' = ？', o: opts, a: opts.indexOf(String(ans)), exp: a + ' ' + op + ' ' + b + ' = ' + ans, reward: 320 };
    }
    var subKey = tile.subKey || ['chinese', 'math', 'english', 'science'][Math.floor(Math.random() * 4)];
    var pool = [];
    try { if (window.Questions && Questions.buildUnitQuiz) pool = Questions.buildUnitQuiz(subKey, 6) || []; } catch (e) {}
    var valid = pool.filter(function (x) { return x && x.q && Array.isArray(x.o) && x.o.length >= 2 && typeof x.a === 'number'; });
    if (valid.length) {
      var pick = valid[Math.floor(Math.random() * valid.length)];
      var tag = tile.shortcut ? (tile.shortcut.ico + ' 捷径守关 · ' + tile.shortcut.verb) : (tile.type === 'boss' ? '🐉 生态 Boss 守卫战' : (tile.ico + ' #' + (tile.idx + 1) + ' ' + tile.name));
      return {
        tag: tag, q: pick.q, o: pick.o.slice(), a: pick.a,
        exp: pick.exp || '掌握本单元核心知识点即可轻松拿下！',
        reward: tile.type === 'boss' ? 460 : (tile.shortcut ? 300 : 240),
        isBoss: tile.type === 'boss',
        shortcut: tile.shortcut || null
      };
    }
    return pickQuestion({ type: 'oral' });
  }

  function startMatch(mode, playerCount, pieceId) {
    clearTimers();
    overviewMode = false;
    var pieces = getOwnedPieces();
    var myPiece = pieces[0];
    for (var i = 0; i < pieces.length; i++) if (pieces[i].id === pieceId) { myPiece = pieces[i]; break; }
    var childName = (window.Store && Store.state && Store.state.profile && Store.state.profile.name) || '小特种兵';
    var count = mode === 'solo' ? 1 : Math.max(2, Math.min(4, Number(playerCount) || 4));
    var allPool = (window.PET_CARDS && PET_CARDS.length) ? PET_CARDS : [];

    var players = [{
      id: 'p1', idx: 0, tag: FACTIONS[0].tag, name: childName, isHuman: true,
      img: myPiece.img, color: FACTIONS[0].color, bg: FACTIONS[0].bg, ring: FACTIONS[0].ring,
      pos: 0, coins: 800, correct: 0, total: 0, atk: myPiece.atk, lands: 0,
      buff: '', frozen: false, items: { freeze: 1, magnet: 1 },
      roundDone: false, roundGain: 0, roundTime: 0, roundStatus: ''
    }];

    for (var k = 1; k < count; k++) {
      // 故意允许偶尔与玩家选同款卡，实测验证 4 重阵营区分！
      var botImg = (k === 1 && allPool.length) ? allPool[Math.floor(Math.random() * Math.min(20, allPool.length))].img : (k === 2 ? myPiece.img : shibaImgForLevel(5));
      players.push({
        id: 'bot' + k, idx: k, tag: FACTIONS[k].tag, name: AI_NAMES[(k - 1) % AI_NAMES.length], isHuman: false,
        img: botImg, color: FACTIONS[k].color, bg: FACTIONS[k].bg, ring: FACTIONS[k].ring,
        pos: 0, coins: 800, correct: 0, total: 0, atk: 58 + k * 4, acc: 0.72 + (k % 2) * 0.06, lands: 0,
        buff: '', frozen: false, items: { freeze: 1, magnet: 0 },
        roundDone: false, roundGain: 0, roundTime: 0, roundStatus: ''
      });
    }

    game = {
      mode: mode,
      round: 1,
      maxRounds: 8,
      phase: 'roll', // 'roll' | 'moving' | 'quiz' | 'summary' | 'finished'
      diceVal: 0,
      diceSpinning: false,
      owners: {},
      players: players,
      banner: '🏝️ 第 1 回合开始！点击下方「3D 骰子」全员同时出发！',
      floatTip: '',
      pendingQ: null,
      quizLeft: 20,
      quizStartMs: 0,
      bonusStars: 0,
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
    vp.scrollLeft = tx;
    vp.scrollTop = ty;
  }

  function triggerSimultaneousRoll() {
    if (!game || game.phase !== 'roll') return;
    game.phase = 'moving';
    game.diceSpinning = true;
    game.floatTip = '';
    var p1 = game.players[0];
    if (p1.frozen) {
      p1.frozen = false;
      game.banner = '❄️ 你本回合被冰冻，本轮原地蓄力 +100 金！';
      p1.coins += 100;
    }
    // 为所有玩家同时掷骰子（支持双倍移动/普通 1~6）
    var rolls = [];
    for (var i = 0; i < game.players.length; i++) {
      var p = game.players[i];
      p.roundDone = false; p.roundGain = 0; p.roundTime = 0; p.roundStatus = '';
      var d = p.frozen ? 0 : (1 + Math.floor(Math.random() * 6));
      if (p.frozen && i > 0) { p.frozen = false; p.roundStatus = '❄️ 被冰冻'; }
      rolls.push(d);
    }
    game.diceVal = rolls[0] || 1;
    // 如果玩家提前装备了道具，在本回合生效
    if (game.armedItem === 'freeze' && game.players.length > 1) {
      var leader = null;
      for (var li = 1; li < game.players.length; li++) {
        if (!leader || game.players[li].coins > leader.coins) leader = game.players[li];
      }
      if (leader) {
        rolls[leader.idx] = 0;
        leader.roundStatus = '❄️ 被你冰冻';
        game.floatTip = '❄️ 冰冻命中 ' + leader.name + '！';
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

    renderArena();
    // 步进蹦跳动画（同时前进）
    var maxSteps = 0;
    for (var s = 0; s < rolls.length; s++) if (rolls[s] > maxSteps) maxSteps = rolls[s];
    var stepDone = 0;
    var hopTimer = setInterval(function () {
      stepDone++;
      for (var j = 0; j < game.players.length; j++) {
        if (stepDone <= rolls[j]) {
          var prev = game.players[j].pos;
          game.players[j].pos = (prev + 1) % BOARD.length;
          if (game.players[j].pos === 0) game.players[j].coins += 200;
        }
      }
      renderArena();
      centerCameraOnPlayer();
      if (stepDone >= maxSteps) {
        clearInterval(hopTimer);
        game.diceSpinning = false;
        enterSimultaneousQuiz();
      }
    }, 170);
  }

  function enterSimultaneousQuiz() {
    if (!game) return;
    var p1 = game.players[0];
    var tile = BOARD[p1.pos];

    // 先处理免答题直接福利格（起点/宝箱/冲线赏金）
    if (tile.type === 'start' || tile.type === 'bonus' || tile.type === 'chest') {
      var msg = '';
      if (tile.type === 'chest') {
        var r = Math.random();
        if (r < 0.35) { p1.buff = 'x2'; msg = '🎁 宝箱开出【×2 双倍金币卡】，下回合答题翻倍！'; }
        else if (r < 0.7) { p1.items.freeze++; msg = '🎁 宝箱开出【❄️ 冰冻道具 +1】，可冻住领先对手！'; }
        else { p1.coins += 280; msg = '🎁 宝箱爆出 +280 金币大奖！'; }
      } else {
        var add = tile.type === 'bonus' ? 320 : 220;
        p1.coins += add;
        msg = '💰 踩中【' + tile.name + '】，直接获得 +' + add + ' 金币！';
      }
      p1.roundDone = true;
      p1.roundStatus = '✅ 领福利';
      // 同步结算 AI 本回合
      simulateBotsInstant();
      game.banner = msg;
      game.phase = 'roll';
      advanceRoundOrFinish();
      return;
    }

    // 进入 20 秒全员同步答题阶段！
    game.phase = 'quiz';
    game.quizLeft = 20;
    game.quizStartMs = Date.now();
    game.bonusStars = 0;
    game.pendingQ = { tile: tile, qObj: pickQuestion(tile), answered: false, picked: -1, resultText: '', shortcutMsg: '' };
    game.banner = '⚡ 全员同步答题（20秒倒计时）· 最快答对额外奖 +100 金！';

    // 为 AI 设定真实随机交卷时间（4~14 秒），在答题面板里实时刷新他们的状态气泡
    for (var i = 1; i < game.players.length; i++) {
      var bot = game.players[i];
      if (bot.roundStatus === '❄️ 被你冰冻' || bot.roundStatus === '❄️ 被冰冻') {
        bot.roundDone = true;
      } else {
        bot.roundDone = false;
        bot.botFinishAt = 4 + Math.floor(Math.random() * 10); // 第几秒交卷
        bot.roundStatus = '🤔 思考中…';
      }
    }

    clearTimers();
    quizTimer = setInterval(function () {
      if (!game || game.phase !== 'quiz') { clearTimers(); return; }
      game.quizLeft--;
      var elapsed = 20 - game.quizLeft;
      // 刷新 AI 交卷进度
      var allBotsDone = true;
      for (var bi = 1; bi < game.players.length; bi++) {
        var b = game.players[bi];
        if (!b.roundDone) {
          if (elapsed >= b.botFinishAt || game.quizLeft <= 0) {
            resolveBotAnswer(b, elapsed);
          } else {
            allBotsDone = false;
          }
        }
      }
      // 超时自动交卷
      if (game.quizLeft <= 0) {
        if (!game.pendingQ.answered) answerQuestion(-1);
        clearTimers();
        setTimeout(finishSimultaneousRound, 900);
        return;
      }
      // 如果玩家和所有 AI 都答完了，1.2 秒后自动结算下一回合
      if (game.pendingQ.answered && allBotsDone) {
        clearTimers();
        setTimeout(finishSimultaneousRound, 1100);
      }
      renderQuizOverlayOnly();
    }, 1000);

    renderArena();
  }

  function resolveBotAnswer(bot, elapsedSec) {
    bot.roundDone = true;
    bot.total++;
    var tile = BOARD[bot.pos];
    var ok = Math.random() < (bot.acc || 0.72);
    if (ok) {
      bot.correct++;
      bot.roundTime = elapsedSec;
      var gain = tile.type === 'boss' ? 380 : 220;
      bot.coins += gain;
      bot.roundGain = gain;
      if (!game.owners[tile.idx]) { game.owners[tile.idx] = bot.id; bot.lands++; }
      // AI 踩中捷径也会飞跃！
      if (tile.shortcut) {
        bot.pos = tile.shortcut.to;
        bot.roundStatus = '✅ ' + elapsedSec + '秒 · ' + tile.shortcut.ico + '飞跃#' + (tile.shortcut.to + 1);
      } else {
        bot.roundStatus = '✅ ' + elapsedSec + '秒 +' + gain + '金';
      }
    } else {
      bot.coins = Math.max(0, bot.coins - 60);
      bot.roundStatus = '😅 答错 -60金';
    }
  }

  function simulateBotsInstant() {
    for (var i = 1; i < game.players.length; i++) {
      var b = game.players[i];
      if (!b.roundDone) resolveBotAnswer(b, 6 + i * 2);
    }
  }

  function answerQuestion(optIdx) {
    if (!game || !game.pendingQ || game.pendingQ.answered) return;
    var pq = game.pendingQ;
    var p1 = game.players[0];
    var q = pq.qObj;
    pq.answered = true;
    pq.picked = optIdx;
    p1.roundDone = true;
    p1.total++;
    var elapsed = Math.max(1, Math.round((Date.now() - game.quizStartMs) / 1000));
    p1.roundTime = elapsed;

    if (optIdx === q.a) {
      p1.correct++;
      var bossBonus = q.isBoss ? Math.round((p1.atk || 65) * 1.5) : 0;
      var speedBonus = (game.players.length > 1 && elapsed <= 8) ? 100 : 0;
      var gain = (q.reward || 240) + bossBonus + speedBonus;
      if (p1.buff === 'x2') { gain *= 2; p1.buff = ''; }
      p1.coins += gain;
      p1.roundGain = gain;
      if (!game.owners[pq.tile.idx]) { game.owners[pq.tile.idx] = p1.id; p1.lands++; }
      p1.roundStatus = '✅ ' + elapsed + '秒 +' + gain + '金';
      pq.resultText = '🎉 答对了！+' + gain + ' 金币' + (speedBonus ? '（⚡极速抢答王 +100）' : '') + (bossBonus ? '（🐾动物卡战力 +' + bossBonus + '）' : '');

      // 触发捷径飞跃！
      if (q.shortcut) {
        p1.pos = q.shortcut.to;
        pq.shortcutMsg = q.shortcut.ico + ' 触发捷径【' + q.shortcut.verb + '】！棋子直接飞跃至 #' + (q.shortcut.to + 1) + ' 格！';
      }
      if (window.Store && Store.state && Store.state.stats) {
        Store.state.stats.correct = (Store.state.stats.correct || 0) + 1;
        if (q.isMistake && q.mId && Array.isArray(Store.state.mistakes)) {
          Store.state.mistakes = Store.state.mistakes.filter(function (m) { return m.id !== q.mId; });
          Store.state.stats.fixed = (Store.state.stats.fixed || 0) + 1;
        }
        Store.save();
      }
      if (window.SoundFX && SoundFX.success) SoundFX.success();
    } else {
      p1.coins = Math.max(0, p1.coins - 60);
      p1.roundStatus = optIdx === -1 ? '⏱️ 超时 -60金' : '😅 答错 -60金';
      pq.resultText = (optIdx === -1 ? '⏱️ 时间到！' : '💡 差一点！') + '正确答案：' + q.o[q.a] + '（' + q.exp + '）';
    }
    renderArena();
    centerCameraOnPlayer();
  }

  function finishSimultaneousRound() {
    if (!game) return;
    clearTimers();
    simulateBotsInstant();
    game.pendingQ = null;
    game.phase = 'roll';
    advanceRoundOrFinish();
  }

  function advanceRoundOrFinish() {
    if (!game) return;
    if (game.round >= game.maxRounds) {
      finishMatch();
      return;
    }
    game.round++;
    game.banner = '🎲 第 ' + game.round + ' / ' + game.maxRounds + ' 回合！全员准备掷骰子！';
    renderArena();
    centerCameraOnPlayer();
  }

  function finishMatch() {
    if (!game || game.phase === 'finished') return;
    clearTimers();
    game.phase = 'finished';
    var sorted = game.players.slice().sort(function (a, b) { return b.coins - a.coins; });
    var myRank = 1;
    for (var i = 0; i < sorted.length; i++) if (sorted[i].id === 'p1') { myRank = i + 1; break; }
    var p1 = game.players[0];
    var day = window.Store ? Store.day() : null;
    var gotPts = 0, gotBalls = 0, capMsg = '';
    if (day) {
      day.flags = day.flags || {};
      var played = Number(day.flags.weekendMonoCount || 0);
      if (played < 2) {
        day.flags.weekendMonoCount = played + 1;
        gotPts = myRank === 1 ? 0.50 : (myRank === 2 ? 0.35 : 0.20);
        gotBalls = myRank === 1 ? 10 : (myRank === 2 ? 7 : 5);
        if (window.Points && Points.award) Points.award('mapOp', gotPts, '🎲 周末动物王国大富翁（第 ' + myRank + ' 名）');
        if (Store.state && Store.state.pet) Store.state.pet.snacks = (Number(Store.state.pet.snacks) || 0) + gotBalls;
        Store.save();
      } else {
        capMsg = '（今日 2 局周末奖励已领满）';
      }
    }
    game.rewardSummary = { rank: myRank, sorted: sorted, pts: gotPts, balls: gotBalls, capMsg: capMsg, acc: p1.total ? Math.round((p1.correct / p1.total) * 100) : 100 };
    if (window.SoundFX && SoundFX.success) SoundFX.success();
    renderArena();
  }

  function renderQuizOverlayOnly() {
    var cdEl = document.getElementById('monoQuizCd');
    var barEl = document.getElementById('monoQuizBar');
    var botsEl = document.getElementById('monoBotLive');
    if (cdEl) cdEl.textContent = game.quizLeft + 's';
    if (barEl) barEl.style.width = Math.max(0, Math.round((game.quizLeft / 20) * 100)) + '%';
    if (botsEl && game.players.length > 1) {
      botsEl.innerHTML = game.players.slice(1).map(function (b) {
        return '<span class="mono-live-pill" style="border-color:' + b.color + ';color:' + b.color + '">' + b.tag + ' ' + esc(b.name) + ' · ' + esc(b.roundStatus || '思考中…') + '</span>';
      }).join('');
    }
  }

  function buildMapSvg() {
    var pathD = BOARD.map(function (n, idx) { return (idx === 0 ? 'M ' : 'L ') + n.x + ' ' + n.y; }).join(' ') + ' Z';
    var scPaths = '';
    Object.keys(SHORTCUTS).forEach(function (k) {
      var from = BOARD[Number(k)];
      var sc = SHORTCUTS[k];
      var to = BOARD[sc.to];
      var mx = Math.round((from.x + to.x) / 2);
      var my = Math.round((from.y + to.y) / 2 - 48);
      scPaths += '<path d="M ' + from.x + ' ' + from.y + ' Q ' + mx + ' ' + my + ' ' + to.x + ' ' + to.y + '" fill="none" stroke="' + sc.color + '" stroke-width="5" stroke-dasharray="10,8" stroke-linecap="round" opacity="0.9"/>' +
        '<rect x="' + (mx - 48) + '" y="' + (my - 14) + '" width="96" height="24" rx="12" fill="#0f172a" fill-opacity="0.82" stroke="' + sc.color + '" stroke-width="2"/>' +
        '<text x="' + mx + '" y="' + (my + 3) + '" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="700">' + sc.ico + ' ' + sc.verb + '→' + (sc.to + 1) + '</text>';
    });
    return '<svg class="mono-svg" viewBox="0 0 ' + WORLD_W + ' ' + WORLD_H + '" width="' + WORLD_W + '" height="' + WORLD_H + '">' +
      '<path d="' + pathD + '" fill="none" stroke="#1e293b" stroke-width="20" stroke-linejoin="round" opacity="0.45"/>' +
      '<path d="' + pathD + '" fill="none" stroke="#fef3c7" stroke-width="12" stroke-linejoin="round" stroke-dasharray="14,8" opacity="0.92"/>' +
      scPaths +
    '</svg>';
  }

  function renderArena() {
    var container = document.getElementById('view');
    if (!container || !game) return;
    var p1 = game.players[0];

    // 4 人顶部游戏 HUD
    var hudHtml = game.players.map(function (p) {
      return '<div class="mono-hud-card" style="border-color:' + p.color + '">' +
        '<div class="mono-hud-ava" style="border-color:' + p.color + ';background:' + p.bg + '"><img src="' + esc(p.img) + '" alt="' + esc(p.name) + '"><span class="mono-hud-tag" style="background:' + p.color + '">' + p.tag + '</span></div>' +
        '<div class="mono-hud-info">' +
          '<div class="mono-hud-name">' + esc(p.name) + (p.id === 'p1' ? ' ⭐' : '') + '</div>' +
          '<div class="mono-hud-stat">💰 ' + p.coins + ' · #' + (p.pos + 1) + '格</div>' +
        '</div>' +
      '</div>';
    }).join('');

    // 64 个发光立体路点
    var nodesHtml = BOARD.map(function (n) {
      var ownerId = game.owners[n.idx];
      var owner = ownerId ? game.players.find(function (x) { return x.id === ownerId; }) : null;
      var cls = 'mono-node' + (n.shortcut ? ' is-sc' : '') + (n.type === 'boss' ? ' is-boss' : '') + (n.type === 'start' ? ' is-start' : '');
      return '<div class="' + cls + '" style="left:' + n.x + 'px;top:' + n.y + 'px;border-color:' + n.color + (owner ? ';box-shadow:0 0 0 3px ' + owner.color + ',0 6px 14px rgba(0,0,0,.45)' : '') + '">' +
        '<span class="mono-n-num">' + (n.idx + 1) + '</span>' +
        '<span class="mono-n-ico">' + n.ico + '</span>' +
        '<span class="mono-n-lbl">' + n.name + '</span>' +
        (owner ? '<span class="mono-n-flag" style="background:' + owner.color + '">' + owner.tag + '</span>' : '') +
      '</div>';
    }).join('');

    // 棋子层（同格自动 4 角错位，绝不重叠！头顶阵营铭牌 + 本人「▼你」金标）
    var byPos = {};
    game.players.forEach(function (p) {
      if (!byPos[p.pos]) byPos[p.pos] = [];
      byPos[p.pos].push(p);
    });
    var offsets = [[-16, -18], [16, -18], [-16, 14], [16, 14]];
    var pawnsHtml = '';
    Object.keys(byPos).forEach(function (posKey) {
      var arr = byPos[posKey];
      var node = BOARD[Number(posKey)];
      for (var i = 0; i < arr.length; i++) {
        var p = arr[i];
        var off = arr.length === 1 ? [0, -14] : offsets[i % 4];
        pawnsHtml += '<div class="mono-pawn ' + (p.id === 'p1' ? 'is-me' : '') + '" style="left:' + (node.x + off[0]) + 'px;top:' + (node.y + off[1]) + 'px;z-index:' + (p.id === 'p1' ? 30 : 20 + i) + '">' +
          (p.id === 'p1' ? '<div class="mono-me-arrow">▼ 你</div>' : '') +
          '<div class="mono-pawn-name" style="background:' + p.color + '">' + p.tag + ' ' + esc(p.name) + '</div>' +
          '<div class="mono-pawn-ring" style="border-color:' + p.color + ';box-shadow:0 0 12px ' + p.ring + '"><img src="' + esc(p.img) + '" alt="' + esc(p.name) + '"></div>' +
        '</div>';
      }
    });

    // 答题悬浮对战弹窗（20 秒同步倒计时 + 提前交卷小游戏捡金星）
    var modalHtml = '';
    if (game.phase === 'quiz' && game.pendingQ) {
      var pq = game.pendingQ;
      var q = pq.qObj;
      modalHtml = '<div class="mono-overlay"><div class="mono-qbox">' +
        '<div class="row space" style="margin-bottom:8px">' +
          '<span class="mono-qtag">' + esc(q.tag) + '</span>' +
          '<span class="mono-qcd" id="monoQuizCd">' + game.quizLeft + 's</span>' +
        '</div>' +
        '<div class="mono-qbar-wrap"><div class="mono-qbar" id="monoQuizBar" style="width:' + Math.round((game.quizLeft / 20) * 100) + '%"></div></div>' +
        (game.players.length > 1
          ? '<div class="mono-bot-live" id="monoBotLive">' + game.players.slice(1).map(function (b) {
              return '<span class="mono-live-pill" style="border-color:' + b.color + ';color:' + b.color + '">' + b.tag + ' ' + esc(b.name) + ' · ' + esc(b.roundStatus || '思考中…') + '</span>';
            }).join('') + '</div>'
          : '') +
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
          ? '<div class="mono-qres">' + esc(pq.resultText) + (pq.shortcutMsg ? '<div style="color:#d97706;margin-top:4px;font-weight:800">' + esc(pq.shortcutMsg) + '</div>' : '') + '</div>' +
            '<div class="row space" style="margin-top:10px;flex-wrap:wrap">' +
              '<button type="button" class="btn ghost small" id="monoGrabStarBtn">✨ 趁等待点我捡金星 (+15金 · 已捡' + game.bonusStars + ')</button>' +
              '<button type="button" class="btn small" id="monoSkipWaitBtn">⏩ 立即结算下回合</button>' +
            '</div>'
          : '') +
      '</div></div>';
    } else if (game.phase === 'finished' && game.rewardSummary) {
      var rs = game.rewardSummary;
      modalHtml = '<div class="mono-overlay"><div class="mono-qbox" style="text-align:center">' +
        '<div style="font-size:40px">🏆</div>' +
        '<h2 style="margin:6px 0">第 ' + rs.rank + ' 名 · 冒险大捷！</h2>' +
        '<div style="font-size:14px;margin-bottom:10px;color:#334155">答题正确率 <b>' + rs.acc + '%</b>' +
        (rs.pts > 0 ? (' · 赢得 <b>+' + rs.pts.toFixed(2) + ' 积分</b> & <b>+' + rs.balls + ' 能量球</b>！') : (' ' + esc(rs.capMsg))) + '</div>' +
        '<div style="text-align:left;background:#f8fafc;border-radius:12px;padding:10px 12px;margin-bottom:14px">' +
          rs.sorted.map(function (p, idx) {
            return '<div style="padding:4px 0;font-size:13.5px;display:flex;justify-content:space-between"><span>第 ' + (idx + 1) + ' 名 · <b style="color:' + p.color + '">' + p.tag + ' ' + esc(p.name) + '</b></span><span>💰 ' + p.coins + ' 金（' + p.lands + ' 地）</span></div>';
          }).join('') +
        '</div>' +
        '<div class="row" style="justify-content:center">' +
          '<button type="button" class="btn" id="monoReplayBtn" style="margin-right:8px">🎲 再来一局</button>' +
          '<button type="button" class="btn ghost" id="monoExitArenaBtn">返回大厅</button>' +
        '</div>' +
      '</div></div>';
    }

    // 底部游戏控制台（3D 骰子 + 道具栏 + 视角切换）
    var dockHtml = '<div class="mono-dock">' +
      '<div class="mono-dock-msg">' +
        '<span class="mono-rd-pill">第 ' + game.round + '/' + game.maxRounds + ' 回合</span> ' +
        '<span>' + esc(game.floatTip || game.banner) + '</span>' +
      '</div>' +
      '<div class="mono-dock-ctrl">' +
        (game.players.length > 1
          ? '<button type="button" class="mono-item-btn ' + (game.armedItem === 'freeze' ? 'on' : '') + '" id="monoUseFreeze" ' + (p1.items.freeze <= 0 ? 'disabled' : '') + '>❄️ 冰冻(' + p1.items.freeze + ')</button>' +
            '<button type="button" class="mono-item-btn ' + (game.armedItem === 'magnet' ? 'on' : '') + '" id="monoUseMagnet" ' + (p1.items.magnet <= 0 ? 'disabled' : '') + '>🧲 吸金(' + p1.items.magnet + ')</button>'
          : '<span class="mono-item-btn">🐾 攻 ' + p1.atk + '</span>') +
        '<button type="button" class="mono-dice-btn ' + (game.diceSpinning ? 'spin' : '') + '" id="monoRollBtn" ' + (game.phase !== 'roll' ? 'disabled' : '') + '>' +
          '<span class="mono-dice-cube">' + (game.diceVal ? game.diceVal : '🎲') + '</span>' +
          '<span>' + (game.phase === 'roll' ? '掷骰子' : (game.phase === 'moving' ? '前进中…' : '答题中')) + '</span>' +
        '</button>' +
        '<button type="button" class="mono-item-btn" id="monoToggleView">' + (overviewMode ? '🎯 跟随' : '🗺️ 全景') + '</button>' +
      '</div>' +
    '</div>';

    container.innerHTML =
      '<div class="mono-arena">' +
        '<div class="mono-topbar">' +
          '<div class="mono-hud-wrap">' + hudHtml + '</div>' +
          '<button type="button" class="mono-exit-btn" id="monoQuitTopBtn">退出</button>' +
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

    // 全景缩放适配屏幕
    if (overviewMode) {
      var vp = document.getElementById('monoViewport');
      var wd = document.getElementById('monoWorld');
      if (vp && wd) {
        var scale = Math.min((vp.clientWidth - 12) / WORLD_W, (vp.clientHeight - 12) / WORLD_H);
        wd.style.transform = 'scale(' + Math.max(0.24, scale).toFixed(3) + ')';
        wd.style.transformOrigin = 'top left';
      }
    }

    var rollBtn = document.getElementById('monoRollBtn');
    if (rollBtn) rollBtn.onclick = triggerSimultaneousRoll;
    var quitTop = document.getElementById('monoQuitTopBtn');
    if (quitTop) quitTop.onclick = exitArena;
    var exitBtn = document.getElementById('monoExitArenaBtn');
    if (exitBtn) exitBtn.onclick = exitArena;
    var repBtn = document.getElementById('monoReplayBtn');
    if (repBtn) repBtn.onclick = function () { startMatch(game.mode, game.players.length, localStorage.getItem('cf_mono_piece') || 'shiba'); };
    var tvBtn = document.getElementById('monoToggleView');
    if (tvBtn) tvBtn.onclick = function () { overviewMode = !overviewMode; renderArena(); if (!overviewMode) setTimeout(centerCameraOnPlayer, 50); };
    var frzBtn = document.getElementById('monoUseFreeze');
    if (frzBtn) frzBtn.onclick = function () {
      if (p1.items.freeze <= 0 || game.phase !== 'roll') return;
      p1.items.freeze--;
      game.armedItem = 'freeze';
      game.floatTip = '❄️ 已装填冰冻道具，本回合掷骰即冻住领先对手！';
      renderArena();
    };
    var magBtn = document.getElementById('monoUseMagnet');
    if (magBtn) magBtn.onclick = function () {
      if (p1.items.magnet <= 0 || game.phase !== 'roll') return;
      p1.items.magnet--;
      game.armedItem = 'magnet';
      game.floatTip = '🧲 已装填吸金磁铁，本回合掷骰吸走首富 120 金！';
      renderArena();
    };
    container.querySelectorAll('[data-mopt]').forEach(function (b) {
      b.onclick = function () { answerQuestion(Number(b.dataset.mopt)); };
    });
    var starBtn = document.getElementById('monoGrabStarBtn');
    if (starBtn) starBtn.onclick = function () {
      if (game.bonusStars >= 5) return;
      game.bonusStars++;
      p1.coins += 15;
      starBtn.textContent = '✨ 趁等待点我捡金星 (+15金 · 已捡' + game.bonusStars + '/5)';
    };
    var skipBtn = document.getElementById('monoSkipWaitBtn');
    if (skipBtn) skipBtn.onclick = finishSimultaneousRound;
  }

  function exitArena() {
    clearTimers();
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
      '<div class="mono-hero" style="background:linear-gradient(135deg,rgba(15,23,42,.82),rgba(29,78,216,.78)),url(assets/monopoly/island_map.jpg) center/cover">' +
        '<div class="mono-hero-badge">' + (sched.open ? '🔥 周末限时副本 · 正在开放' : '🕒 周末专属副本 · 固定时间开启') + '</div>' +
        '<h1>🏝️ 动物王国大富翁 · 64 格奇幻大地图</h1>' +
        '<div class="mono-hero-sub">每周六、周日固定时段开启（' + sched.slotLabel + '）· 4 大生态区 + 6 条捷径飞跃（渡海/滑索/攀岩/跳跃/传送/火箭）· 全员同步回合零等待！</div>' +
        '<div class="mono-hero-timer">' + esc(sched.statusText) + (sched.nextText ? ' · ' + esc(sched.nextText) : '') + '</div>' +
      '</div>' +
      '<div class="card" style="margin-top:14px">' +
        '<h3 style="margin-top:0">🐾 选择出战动物卡（同卡自动配 1P~4P 阵营光环与铭牌，绝不混淆）</h3>' +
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
        '<h3 style="margin-top:0">🎮 选择游戏模式（8 回合 · 全员同步 0 等待）</h3>' +
        (canEnter
          ? '<div style="margin-bottom:10px">' +
              '<span class="muted" style="font-size:13px;margin-right:8px">多人开黑人数：</span>' +
              [2, 3, 4].map(function (n) {
                return '<button type="button" class="btn small ' + (multiCount === n ? '' : 'ghost') + '" data-mcnt="' + n + '" style="margin-right:6px">' + n + ' 人开黑</button>';
              }).join('') +
            '</div>' +
            '<div class="mono-mode-row">' +
              '<button type="button" class="btn" id="monoStartMulti" style="margin:0 10px 8px 0">⚔️ 多人同步开黑（' + multiCount + '人）</button>' +
              '<button type="button" class="btn ghost" id="monoStartSolo" style="margin:0 10px 8px 0">🧍 单人闯关冒险</button>' +
            '</div>' +
            '<div class="muted" style="font-size:12.5px;margin-top:6px">🏆 完赛奖励：冠军 +0.50 积分 & +10 能量球，亚军 +0.35 积分 & +7 能量球，参与 +0.20 积分 & +5 能量球（每周末每天前 2 局发奖）</div>'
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
          '<div style="font-size:15.5px;font-weight:800;color:#1e293b">🏝️ 周末专属副本 · 动物王国大富翁（64格大地图） ' + (sched.open ? '<span class="pill" style="background:#2563eb;color:#fff">正在开放</span>' : '<span class="pill">周六日限时</span>') + '</div>' +
          '<div class="muted" style="font-size:12.5px;margin-top:3px">' + esc(sched.statusText) + ' · 单人/2~4人同步开黑 · 6 条捷径飞跃</div>' +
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
