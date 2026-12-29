/*
 * 周末专属副本：🎲 动物王国大富翁（每周六、周日固定时段开启）
 * - 默认开放时段：周六、周日 09:00-11:30 & 14:30-17:30（培养定时学习习惯 + 方便统一组队）
 * - 非开放时段展示倒计时预告；家长可凭家长密码提前试玩验收
 * - 16 格海岛环形棋盘 · 动物卡棋子与 4 维属性联动 · 同步题库 + 错题雷区 + 道具卡 · 8 回合快节奏结算积分与能量球
 * - 100% 兼容老款 iPad 4 (iOS 10.3.4)：零 ?. / ?? / replaceAll / flex gap / Unicode 10+ emoji
 */
(function () {
  var OPEN_SLOTS = [
    { startH: 9, startM: 0, endH: 11, endM: 30, label: '上午 09:00 - 11:30' },
    { startH: 14, startM: 30, endH: 17, endM: 30, label: '下午 14:30 - 17:30' }
  ];

  // 16 格环形海岛棋盘（顺时针：顶行 0-4，右列 5-7，底行 8-12，左列 13-15）
  var BOARD = [
    { idx: 0,  r: 0, c: 0, type: 'start',   ico: '🏁', name: '起点码头', sub: '经过+200金', color: '#0ea5e9' },
    { idx: 1,  r: 0, c: 1, type: 'quiz',    subKey: 'chinese', ico: '📖', name: '诗词栈道', sub: '语文同步', color: '#c84b31' },
    { idx: 2,  r: 0, c: 2, type: 'quiz',    subKey: 'math',    ico: '🔢', name: '逻辑钟楼', sub: '数学同步', color: '#1d6fa5' },
    { idx: 3,  r: 0, c: 3, type: 'chest',   ico: '🎁', name: '海岛宝箱', sub: '抽道具/能量', color: '#d97706' },
    { idx: 4,  r: 0, c: 4, type: 'quiz',    subKey: 'english', ico: '🎧', name: '英语灯塔', sub: '英语同步', color: '#1f7a4c' },
    { idx: 5,  r: 1, c: 4, type: 'oral',    ico: '⚡', name: '极速口算', sub: '双倍金币', color: '#ea580c' },
    { idx: 6,  r: 2, c: 4, type: 'quiz',    subKey: 'science', ico: '🔬', name: '探索营地', sub: '科学同步', color: '#b86b14' },
    { idx: 7,  r: 3, c: 4, type: 'mistake', ico: '💣', name: '错题雷区', sub: '排雷翻倍', color: '#dc2626' },
    { idx: 8,  r: 4, c: 4, type: 'boss',    ico: '🐉', name: '黄金堡垒', sub: '属性打Boss', color: '#7c3aed' },
    { idx: 9,  r: 4, c: 3, type: 'quiz',    subKey: 'math',    ico: '📐', name: '立体石桥', sub: '数学挑战', color: '#1d6fa5' },
    { idx: 10, r: 4, c: 2, type: 'chest',   ico: '🔮', name: '星光祭坛', sub: '随机奇遇', color: '#2563eb' },
    { idx: 11, r: 4, c: 1, type: 'quiz',    subKey: 'chinese', ico: '✍️', name: '文墨书院', sub: '语文挑战', color: '#c84b31' },
    { idx: 12, r: 4, c: 0, type: 'bonus',   ico: '💰', name: '冲线赏金', sub: '直接+260金', color: '#16a34a' },
    { idx: 13, r: 3, c: 0, type: 'quiz',    subKey: 'english', ico: '🌍', name: '国际港口', sub: '英语挑战', color: '#1f7a4c' },
    { idx: 14, r: 2, c: 0, type: 'oral',    ico: '🚀', name: '速算飞艇', sub: '双倍金币', color: '#ea580c' },
    { idx: 15, r: 1, c: 0, type: 'quiz',    subKey: 'science', ico: '🌟', name: '天文高塔', sub: '科学挑战', color: '#b86b14' }
  ];

  var AI_BOTS = [
    { name: '明毅', ico: '🐯', color: '#059669', atk: 58, acc: 0.72 },
    { name: '若宁', ico: '🐰', color: '#db2777', atk: 54, acc: 0.68 },
    { name: '小雨', ico: '🦊', color: '#d97706', atk: 62, acc: 0.75 }
  ];

  var game = null;
  var parentPreviewUnlocked = false;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function getScheduleStatus(now) {
    now = now || new Date();
    var day = now.getDay(); // 0=周日, 6=周六
    var mins = now.getHours() * 60 + now.getMinutes();
    var isWeekend = (day === 0 || day === 6);
    if (isWeekend) {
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
    // 计算下一次开启时间
    var candidates = [];
    for (var dOff = 0; dOff <= 7; dOff++) {
      var dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dOff, 0, 0, 0, 0);
      var wd = dt.getDay();
      if (wd === 0 || wd === 6) {
        for (var j = 0; j < OPEN_SLOTS.length; j++) {
          var slot = OPEN_SLOTS[j];
          var openDt = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), slot.startH, slot.startM, 0, 0);
          if (openDt.getTime() > now.getTime()) {
            candidates.push({ dt: openDt, slot: slot, wd: wd });
          }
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
    var list = [{ id: 'shiba', name: '小柴伙伴', img: 'assets/pet/pet_lv' + Math.min(9, Math.max(1, (window.Points ? Points.level().idx + 1 : 1))) + '.png', atk: 65, def: 60, rarity: '伙伴' }];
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
            list.push({
              id: c.id,
              name: c.name + '·Lv.' + lv,
              img: c.img,
              atk: baseAtk + (lv - 1) * 6,
              def: (c.stats && c.stats.def ? c.stats.def : 55) + (lv - 1) * 4,
              rarity: c.rarity
            });
            break;
          }
        }
      }
    }
    return list;
  }

  function pickQuestion(tile) {
    // 1. 错题雷区：优先从孩子真实错题本抽 1 题
    if (tile.type === 'mistake' && window.Store && Store.state && Array.isArray(Store.state.mistakes) && Store.state.mistakes.length) {
      var m = Store.state.mistakes[Math.floor(Math.random() * Store.state.mistakes.length)];
      if (m && m.q && m.o && m.o.length) {
        return { tag: '💣 错题排雷（双倍赏金）', q: m.q, o: m.o.slice(), a: m.a, exp: m.exp || '答对即可排雷成功！', reward: 320, isMistake: true, mId: m.id };
      }
    }
    // 2. 极速口算：动态生成本年级速算题
    if (tile.type === 'oral') {
      var g = window.Course ? Course.grade() : 3;
      var a = 0, b = 0, ans = 0, op = '+';
      if (g <= 2) {
        a = 12 + Math.floor(Math.random() * 40);
        b = 8 + Math.floor(Math.random() * 35);
        ans = a + b; op = '+';
      } else {
        var r = Math.random();
        if (r < 0.45) {
          a = 3 + Math.floor(Math.random() * 7);
          b = 12 + Math.floor(Math.random() * 28);
          ans = a * b; op = '×';
        } else if (r < 0.75) {
          a = 120 + Math.floor(Math.random() * 280);
          b = 45 + Math.floor(Math.random() * 140);
          ans = a + b; op = '+';
        } else {
          a = 200 + Math.floor(Math.random() * 300);
          b = 65 + Math.floor(Math.random() * 130);
          ans = a - b; op = '-';
        }
      }
      var opts = [String(ans)];
      var deltas = [10, -10, 2, -2, 1, -1, 5, -5];
      for (var d = 0; d < deltas.length && opts.length < 4; d++) {
        var cand = String(Math.max(1, ans + deltas[d]));
        if (opts.indexOf(cand) === -1) opts.push(cand);
      }
      opts.sort(function () { return Math.random() - 0.5; });
      return {
        tag: '⚡ 极速口算（双倍赏金）',
        q: '快速口算：' + a + ' ' + op + ' ' + b + ' = ？',
        o: opts,
        a: opts.indexOf(String(ans)),
        exp: a + ' ' + op + ' ' + b + ' = ' + ans,
        reward: 300
      };
    }
    // 3. 同步学科题 / Boss 题
    var subKey = tile.subKey || ['chinese', 'math', 'english', 'science'][Math.floor(Math.random() * 4)];
    var pool = [];
    try {
      if (window.Questions && Questions.buildUnitQuiz) {
        pool = Questions.buildUnitQuiz(subKey, 6) || [];
      }
    } catch (e) {}
    var valid = pool.filter(function (x) { return x && x.q && Array.isArray(x.o) && x.o.length >= 2 && typeof x.a === 'number'; });
    if (valid.length) {
      var pick = valid[Math.floor(Math.random() * valid.length)];
      return {
        tag: tile.type === 'boss' ? '🐉 黄金堡垒 Boss 战' : (tile.ico + ' ' + tile.name + ' · ' + tile.sub),
        q: pick.q,
        o: pick.o.slice(),
        a: pick.a,
        exp: pick.exp || '掌握本单元核心知识点即可轻松拿下！',
        reward: tile.type === 'boss' ? 420 : 220,
        isBoss: tile.type === 'boss'
      };
    }
    // 兜底口算题
    return pickQuestion({ type: 'oral' });
  }

  function startMatch(mode, pieceId) {
    var pieces = getOwnedPieces();
    var myPiece = pieces[0];
    for (var i = 0; i < pieces.length; i++) {
      if (pieces[i].id === pieceId) { myPiece = pieces[i]; break; }
    }
    var childName = (window.Store && Store.state && Store.state.profile && Store.state.profile.name) || '小特种兵';
    var players = [
      { id: 'p1', name: childName, isHuman: true, img: myPiece.img, ico: '🐾', color: '#2563eb', pos: 0, coins: 600, correct: 0, total: 0, atk: myPiece.atk, buff: '', frozen: false, lands: 0 }
    ];
    if (mode === 'pvp2') {
      players.push({ id: 'p2', name: '爸爸/妈妈', isHuman: true, img: '', ico: '👨‍👩‍👧', color: '#059669', pos: 0, coins: 600, correct: 0, total: 0, atk: 65, buff: '', frozen: false, lands: 0 });
    } else {
      for (var b = 0; b < AI_BOTS.length; b++) {
        players.push({
          id: 'bot' + b, name: AI_BOTS[b].name, isHuman: false, img: '', ico: AI_BOTS[b].ico,
          color: AI_BOTS[b].color, pos: 0, coins: 600, correct: 0, total: 0, atk: AI_BOTS[b].atk, acc: AI_BOTS[b].acc, buff: '', frozen: false, lands: 0
        });
      }
    }
    game = {
      mode: mode,
      round: 1,
      maxRounds: 8,
      turnIdx: 0,
      rolling: false,
      lastDice: 0,
      log: '🎲 比赛开始！点击「掷骰子」出发占领海岛！',
      owners: {}, // tileIdx -> playerId
      players: players,
      pendingQ: null,
      finished: false,
      rewardSummary: null
    };
    renderGame();
  }

  function finishMatch() {
    if (!game || game.finished) return;
    game.finished = true;
    var sorted = game.players.slice().sort(function (a, b) { return b.coins - a.coins; });
    var myRank = 1;
    for (var i = 0; i < sorted.length; i++) {
      if (sorted[i].id === 'p1') { myRank = i + 1; break; }
    }
    var p1 = game.players[0];
    // 周末完赛奖励（每天最多领 2 局全额奖励，防止刷分）
    var day = window.Store ? Store.day() : null;
    var gotPts = 0, gotBalls = 0, capMsg = '';
    if (day) {
      day.flags = day.flags || {};
      var played = Number(day.flags.weekendMonoCount || 0);
      if (played < 2) {
        day.flags.weekendMonoCount = played + 1;
        gotPts = myRank === 1 ? 0.50 : (myRank === 2 ? 0.35 : 0.20);
        gotBalls = myRank === 1 ? 10 : (myRank === 2 ? 7 : 5);
        if (window.Points && Points.award) {
          Points.award('mapOp', gotPts, '🎲 周末动物王国大富翁（第 ' + myRank + ' 名）');
        }
        if (Store.state && Store.state.pet) {
          Store.state.pet.snacks = (Number(Store.state.pet.snacks) || 0) + gotBalls;
        }
        Store.save();
      } else {
        capMsg = '（今日 2 局周末奖励已领满，继续玩为纯娱乐练习）';
      }
    }
    game.rewardSummary = { rank: myRank, sorted: sorted, pts: gotPts, balls: gotBalls, capMsg: capMsg, acc: p1.total ? Math.round((p1.correct / p1.total) * 100) : 100 };
    if (window.SoundFX && SoundFX.success) SoundFX.success();
    renderGame();
  }

  function advanceTurn() {
    if (!game || game.finished) return;
    game.turnIdx++;
    if (game.turnIdx >= game.players.length) {
      game.turnIdx = 0;
      game.round++;
      if (game.round > game.maxRounds) {
        finishMatch();
        return;
      }
    }
    var cur = game.players[game.turnIdx];
    if (cur.frozen) {
      cur.frozen = false;
      game.log = '❄️ ' + cur.name + ' 被冰冻跳过本回合！';
      renderGame();
      setTimeout(advanceTurn, 700);
      return;
    }
    renderGame();
    if (!cur.isHuman) {
      setTimeout(function () { doRoll(); }, 750);
    }
  }

  function doRoll() {
    if (!game || game.finished || game.rolling || game.pendingQ) return;
    var cur = game.players[game.turnIdx];
    game.rolling = true;
    var steps = 1 + Math.floor(Math.random() * 6);
    game.lastDice = steps;
    var oldPos = cur.pos;
    cur.pos = (cur.pos + steps) % BOARD.length;
    var passedStart = (oldPos + steps) >= BOARD.length;
    if (passedStart) cur.coins += 200;
    var tile = BOARD[cur.pos];
    game.log = '🎲 ' + cur.name + ' 掷出了 ' + steps + ' 点，来到【' + tile.name + '】' + (passedStart ? '（经过起点 +200 金！）' : '');
    renderGame();

    setTimeout(function () {
      if (!game) return;
      game.rolling = false;
      resolveTile(cur, tile);
    }, 520);
  }

  function resolveTile(cur, tile) {
    if (tile.type === 'start' || tile.type === 'bonus') {
      var add = tile.type === 'bonus' ? 260 : 180;
      cur.coins += add;
      game.log = '💰 ' + cur.name + ' 触发【' + tile.name + '】，直接获得 +' + add + ' 金币！';
      renderGame();
      setTimeout(advanceTurn, 750);
      return;
    }
    if (tile.type === 'chest') {
      var r = Math.random();
      if (r < 0.35) {
        cur.buff = 'x2';
        game.log = '🎁 ' + cur.name + ' 开出【双倍金币卡】！下次答对金币翻倍！';
      } else if (r < 0.65) {
        // 冰冻一位领先对手
        var target = null;
        for (var i = 0; i < game.players.length; i++) {
          if (game.players[i].id !== cur.id && (!target || game.players[i].coins > target.coins)) target = game.players[i];
        }
        if (target) {
          target.frozen = true;
          game.log = '❄️ ' + cur.name + ' 抽到【冰冻道具】，冻住了 ' + target.name + ' 一回合！';
        }
      } else {
        cur.coins += 240;
        game.log = '🔮 ' + cur.name + ' 触发星光奇遇，捡到 +240 金币！';
      }
      renderGame();
      setTimeout(advanceTurn, 850);
      return;
    }
    // 答题类格子：AI 自动模拟答题，真人弹出同步题卡
    if (!cur.isHuman) {
      var ok = Math.random() < (cur.acc || 0.7);
      cur.total++;
      if (ok) {
        cur.correct++;
        var gain = tile.type === 'boss' ? 350 : 200;
        if (cur.buff === 'x2') { gain *= 2; cur.buff = ''; }
        cur.coins += gain;
        if (!game.owners[tile.idx]) { game.owners[tile.idx] = cur.id; cur.lands++; }
        game.log = '✅ ' + cur.name + ' 答对了【' + tile.name + '】，赢得 +' + gain + ' 金币！';
      } else {
        cur.coins = Math.max(0, cur.coins - 60);
        game.log = '😅 ' + cur.name + ' 在【' + tile.name + '】答错了，交了 60 金币过路费';
      }
      renderGame();
      setTimeout(advanceTurn, 850);
      return;
    }
    // 真人答题
    game.pendingQ = { player: cur, tile: tile, qObj: pickQuestion(tile), answered: false, picked: -1 };
    renderGame();
  }

  function answerQuestion(optIdx) {
    if (!game || !game.pendingQ || game.pendingQ.answered) return;
    var pq = game.pendingQ;
    var cur = pq.player;
    var q = pq.qObj;
    pq.answered = true;
    pq.picked = optIdx;
    cur.total++;
    var ok = (optIdx === q.a);
    if (ok) {
      cur.correct++;
      var bonus = q.isBoss ? Math.round((cur.atk || 60) * 1.5) : 0;
      var gain = (q.reward || 220) + bonus;
      if (cur.buff === 'x2') { gain *= 2; cur.buff = ''; }
      cur.coins += gain;
      if (!game.owners[pq.tile.idx]) { game.owners[pq.tile.idx] = cur.id; cur.lands++; }
      pq.resultText = '🎉 答对了！赢得 +' + gain + ' 金币' + (bonus ? '（动物卡攻击加成 +' + bonus + '）' : '') + '，成功占领【' + pq.tile.name + '】！';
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
      cur.coins = Math.max(0, cur.coins - 60);
      pq.resultText = '💡 差一点点！正确答案是：' + q.o[q.a] + '（' + q.exp + '）';
    }
    renderGame();
  }

  function closeQuestionAndContinue() {
    if (!game) return;
    game.pendingQ = null;
    advanceTurn();
  }

  function renderLobby(container) {
    var sched = getScheduleStatus();
    var canEnter = sched.open || parentPreviewUnlocked;
    var pieces = getOwnedPieces();
    var selectedPiece = localStorage.getItem('cf_mono_piece') || pieces[0].id;
    var hasSel = false;
    for (var i = 0; i < pieces.length; i++) if (pieces[i].id === selectedPiece) hasSel = true;
    if (!hasSel) selectedPiece = pieces[0].id;

    container.innerHTML =
      '<div class="mono-hero">' +
        '<div class="mono-hero-badge">' + (sched.open ? '🔥 周末限时副本 · 正在开放' : '🕒 周末专属副本 · 固定时间开启') + '</div>' +
        '<h1>🎲 动物王国大富翁</h1>' +
        '<div class="mono-hero-sub">每周六、周日固定时段开启（' + sched.slotLabel + '），养成周末定时学习好习惯，拿双倍积分与能量球！</div>' +
        '<div class="mono-hero-timer">' + esc(sched.statusText) + (sched.nextText ? ' · ' + esc(sched.nextText) : '') + '</div>' +
      '</div>' +
      '<div class="card" style="margin-top:14px">' +
        '<h3 style="margin-top:0">🐾 选择你的出战动物棋子（攻击力越高，Boss 战赏金越高）</h3>' +
        '<div class="mono-pieces">' +
          pieces.slice(0, 12).map(function (p) {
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
        '<h3 style="margin-top:0">🎮 选择开黑模式（每局 8 回合 · 约 5 分钟）</h3>' +
        (canEnter
          ? '<div class="mono-mode-row">' +
              '<button type="button" class="btn" id="monoStartAi" style="margin:0 10px 8px 0">🎲 4 人开黑刷题（匹配 3 名 AI 同学）</button>' +
              '<button type="button" class="btn ghost" id="monoStartPvp" style="margin:0 10px 8px 0">👨‍👩‍👧 亲子双人同屏 PK</button>' +
            '</div>' +
            '<div class="muted" style="font-size:12.5px;margin-top:6px">🏆 完赛奖励：冠军 +0.50 积分 & +10 能量球，亚军 +0.35 积分 & +7 能量球，参与 +0.20 积分 & +5 能量球（每周末每天前 2 局发奖）</div>'
          : '<div style="padding:14px;border-radius:12px;background:#f8fafc;border:1px dashed #cbd5e1;text-align:center">' +
              '<div style="font-size:15px;font-weight:700;color:#1e293b;margin-bottom:6px">🔒 周末副本暂未到开放时间</div>' +
              '<div class="muted" style="font-size:13px;margin-bottom:10px">请在 <b>每周六、周日 09:00-11:30 或 14:30-17:30</b> 准时上线开黑！平时请先完成今日主线任务与专项训练。</div>' +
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
    var aiBtn = document.getElementById('monoStartAi');
    if (aiBtn) aiBtn.onclick = function () { startMatch('ai4', selectedPiece); };
    var pvpBtn = document.getElementById('monoStartPvp');
    if (pvpBtn) pvpBtn.onclick = function () { startMatch('pvp2', selectedPiece); };
    var pvBtn = document.getElementById('monoParentPreviewBtn');
    if (pvBtn) pvBtn.onclick = function () {
      if (!window.Store || !Store.hasPin()) {
        parentPreviewUnlocked = true;
        renderLobby(container);
        return;
      }
      UI.modal('<h3>🔒 家长试玩验证</h3><div class="muted" style="margin-bottom:10px">请输入家长密码解锁本次试玩体验（孩子平时工作日无法自行进入）</div>' +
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

  function renderGame() {
    var container = document.getElementById('view');
    if (!container || !game) return;
    var cur = game.players[game.turnIdx];
    var renderTile = function (t) {
      var here = game.players.filter(function (p) { return p.pos === t.idx; });
      var owner = game.owners[t.idx] ? game.players.find(function (p) { return p.id === game.owners[t.idx]; }) : null;
      var tokensHtml = here.map(function (p) {
        return p.img
          ? '<img class="mono-tok-img" src="' + esc(p.img) + '" style="border-color:' + p.color + '" alt="' + esc(p.name) + '">'
          : '<span class="mono-tok-ico" style="background:' + p.color + '">' + p.ico + '</span>';
      }).join('');
      return '<div class="mono-cell" style="border-top:3px solid ' + t.color + (owner ? ';box-shadow:inset 0 0 0 2px ' + owner.color : '') + '">' +
        '<div class="mono-c-ico">' + t.ico + '</div>' +
        '<div class="mono-c-name">' + t.name + '</div>' +
        '<div class="mono-c-toks">' + tokensHtml + '</div>' +
      '</div>';
    };

    var topRow = '<div class="mono-row">' + [0, 1, 2, 3, 4].map(function (i) { return '<div class="mono-slot">' + renderTile(BOARD[i]) + '</div>'; }).join('') + '</div>';
    var leftCol = '<div class="mono-side-col">' + [15, 14, 13].map(function (i) { return renderTile(BOARD[i]); }).join('') + '</div>';
    var rightCol = '<div class="mono-side-col">' + [5, 6, 7].map(function (i) { return renderTile(BOARD[i]); }).join('') + '</div>';
    var centerBox = '<div class="mono-center">' +
      '<div class="mono-round">第 ' + Math.min(game.round, game.maxRounds) + ' / ' + game.maxRounds + ' 回合</div>' +
      '<div class="mono-dice-box">' + (game.lastDice ? ('🎲 ' + game.lastDice + ' 点') : '🏝️ 动物海岛') + '</div>' +
      '<div class="mono-log">' + esc(game.log) + '</div>' +
      (game.finished
        ? '<div class="mono-act"><button type="button" class="btn small" id="monoReplayBtn" style="margin:0 6px 0 0">再玩一局</button><button type="button" class="btn ghost small" id="monoBackLobbyBtn">返回大厅</button></div>'
        : (cur.isHuman && !game.pendingQ
          ? '<div class="mono-act"><button type="button" class="btn" id="monoRollBtn" ' + (game.rolling ? 'disabled' : '') + '>🎲 ' + esc(cur.name) + ' 掷骰子</button></div>'
          : '<div class="mono-act muted" style="font-size:12px">' + (game.pendingQ ? '👇 请在下方完成题目挑战' : ('⏳ 等待 ' + esc(cur.name) + ' 行动…')) + '</div>')) +
    '</div>';
    var midRow = '<div class="mono-mid">' + leftCol + centerBox + rightCol + '</div>';
    var botRow = '<div class="mono-row">' + [12, 11, 10, 9, 8].map(function (i) { return '<div class="mono-slot">' + renderTile(BOARD[i]) + '</div>'; }).join('') + '</div>';
    var cellsHtml = topRow + midRow + botRow;

    var boardBar = '<div class="mono-players">' + game.players.map(function (p, idx) {
      var active = (!game.finished && idx === game.turnIdx);
      return '<div class="mono-pcard ' + (active ? 'active' : '') + '" style="border-left:4px solid ' + p.color + '">' +
        '<div class="mono-pname">' + (p.img ? '<img src="' + esc(p.img) + '" class="mono-pava">' : '<span>' + p.ico + '</span>') + ' ' + esc(p.name) + (p.buff === 'x2' ? ' <span class="pill">×2</span>' : '') + (p.frozen ? ' ❄️' : '') + '</div>' +
        '<div class="mono-pcoins">💰 ' + p.coins + ' 金 · 🚩 ' + p.lands + ' 地</div>' +
      '</div>';
    }).join('') + '</div>';

    var extraHtml = '';
    if (game.pendingQ) {
      var pq = game.pendingQ;
      var q = pq.qObj;
      extraHtml = '<div class="card mono-qcard" style="margin-top:12px">' +
        '<div style="font-size:12.5px;font-weight:700;color:#2563eb;margin-bottom:6px">' + esc(q.tag) + ' · ' + esc(pq.player.name) + ' 作答</div>' +
        '<div style="font-size:16px;font-weight:700;line-height:1.5;margin-bottom:12px">' + esc(q.q) + '</div>' +
        '<div class="mono-opts">' + q.o.map(function (opt, oi) {
          var cls = 'btn ghost';
          if (pq.answered) {
            if (oi === q.a) cls = 'btn';
            else if (oi === pq.picked) cls = 'btn red';
          }
          return '<button type="button" class="' + cls + ' mono-opt-btn" data-mopt="' + oi + '" ' + (pq.answered ? 'disabled' : '') + '>' + ['A', 'B', 'C', 'D'][oi] + '. ' + esc(opt) + '</button>';
        }).join('') + '</div>' +
        (pq.answered
          ? '<div style="margin-top:12px;padding:10px 12px;border-radius:10px;background:#f8fafc;border:1px solid #cbd5e1;font-size:13.5px;font-weight:600">' + esc(pq.resultText) + '</div>' +
            '<div style="text-align:right;margin-top:10px"><button type="button" class="btn" id="monoNextTurnBtn">继续下一回合 ➡</button></div>'
          : '') +
      '</div>';
    } else if (game.finished && game.rewardSummary) {
      var rs = game.rewardSummary;
      extraHtml = '<div class="card" style="margin-top:12px;background:linear-gradient(180deg,#fffdf5,#fef3c7);border:1px solid #f59e0b">' +
        '<h3 style="margin-top:0">🏆 本局结算：第 ' + rs.rank + ' 名！</h3>' +
        '<div style="font-size:14px;margin-bottom:8px">个人答题正确率：<b>' + rs.acc + '%</b>' +
        (rs.pts > 0 ? (' · 获得 <b>+' + rs.pts.toFixed(2) + ' 积分</b> & <b>+' + rs.balls + ' 能量球</b>！') : (' ' + esc(rs.capMsg))) + '</div>' +
        '<div>' + rs.sorted.map(function (p, idx) {
          return '<div style="padding:4px 0;font-size:13.5px">第 ' + (idx + 1) + ' 名：<b>' + esc(p.name) + '</b> — 💰 ' + p.coins + ' 金（占领 ' + p.lands + ' 地）</div>';
        }).join('') + '</div>' +
      '</div>';
    }

    container.innerHTML =
      '<div class="row space" style="margin-bottom:10px">' +
        '<h2 style="margin:0">🎲 动物王国大富翁</h2>' +
        '<button type="button" class="btn ghost small" id="monoQuitBtn">返回大厅</button>' +
      '</div>' +
      boardBar +
      '<div class="mono-board">' + cellsHtml + '</div>' +
      extraHtml;

    var rollBtn = document.getElementById('monoRollBtn');
    if (rollBtn) rollBtn.onclick = doRoll;
    var quitBtn = document.getElementById('monoQuitBtn');
    if (quitBtn) quitBtn.onclick = function () { game = null; renderLobby(container); };
    var backBtn = document.getElementById('monoBackLobbyBtn');
    if (backBtn) backBtn.onclick = function () { game = null; renderLobby(container); };
    var repBtn = document.getElementById('monoReplayBtn');
    if (repBtn) repBtn.onclick = function () { startMatch(game.mode, localStorage.getItem('cf_mono_piece') || 'shiba'); };
    var nextBtn = document.getElementById('monoNextTurnBtn');
    if (nextBtn) nextBtn.onclick = closeQuestionAndContinue;
    container.querySelectorAll('[data-mopt]').forEach(function (b) {
      b.onclick = function () { answerQuestion(Number(b.dataset.mopt)); };
    });
  }

  function renderBannerHtml() {
    var sched = getScheduleStatus();
    return '<div class="card mono-banner ' + (sched.open ? 'open' : '') + '" id="weekendMonoBanner">' +
      '<div class="row space" style="flex-wrap:wrap">' +
        '<div style="margin:4px 0">' +
          '<div style="font-size:15.5px;font-weight:800;color:#1e293b">🎲 周末专属副本 · 动物王国大富翁 ' + (sched.open ? '<span class="pill" style="background:#2563eb;color:#fff">正在开放</span>' : '<span class="pill">周六日限时</span>') + '</div>' +
          '<div class="muted" style="font-size:12.5px;margin-top:3px">' + esc(sched.statusText) + ' · 每周六日 09:00-11:30 / 14:30-17:30 统一开黑</div>' +
        '</div>' +
        '<button type="button" class="btn ' + (sched.open ? '' : 'ghost') + ' small" id="openWeekendMonoBtn" style="margin:4px 0">' + (sched.open ? '🎲 立即开黑' : '👀 查看预告') + '</button>' +
      '</div>' +
    '</div>';
  }

  window.WeekendMonopoly = {
    getScheduleStatus: getScheduleStatus,
    renderBannerHtml: renderBannerHtml,
    render: function (container) {
      if (game) renderGame();
      else renderLobby(container);
    }
  };
})();
