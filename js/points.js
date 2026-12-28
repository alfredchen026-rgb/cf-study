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
