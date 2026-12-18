/*
 * 单机版学习桌宠 & 动物科普盲盒抽卡系统 v2（9 阶军衔形态 + 36 张 R/SR/SSR 动物百科卡）
 * - 9 阶原创无版权柴犬形态与本学期 9 大军衔 1:1 挂钩，已解锁的任意形态可随时切换展示在右下角
 * - 36 张动物百科卡片（12 张 SSR 十二生肖 + 12 张 SR 珍稀保护动物 + 12 张 R 可爱萌宠），未解锁灰色展示，已解锁可看科普并设为桌宠
 * - 完成作业/任务奖励「🍬 学习糖果」，糖果既可喂宠物提亲密度解锁轮廓光效，也可 3 颗抽 1 次动物盲盒，反推孩子积极做作业
 * - 100% 兼容老款 iPad 4 (iOS 10.3.4)，存档写入 Store.state.pet 自动云同步
 */
(function () {
  const STAGES = [
    { lv: 1, min: 0,   name: '萌新小柴',     rank: '🔺 零号列兵',     img: 'assets/pet/pet_lv1.png', line: '汪！我是你的学习小搭子，今天一起拿满分吧！' },
    { lv: 2, min: 3,   name: '突击小柴',     rank: '⚔️ 突击下士',     img: 'assets/pet/pet_lv2.png', line: '护目镜已戴好！侦察到今天还有任务等你通关哦！' },
    { lv: 3, min: 10,  name: '战术中士柴',   rank: '🛡️ 战术中士',    img: 'assets/pet/pet_r3.png',  line: '能量盾就位！先把学校作业清完赚糖果抽新动物吧！' },
    { lv: 4, min: 20,  name: '侦察上士柴',   rank: '🎖️ 侦察上士',    img: 'assets/pet/pet_lv3.png', line: '全息扫描启动！有不懂的错题记得召唤教官一起打败它！' },
    { lv: 5, min: 35,  name: '行动少尉柴',   rank: '⭐ 行动少尉',     img: 'assets/pet/pet_lv4.png', line: '星际推进器预热完毕！冲刺全图通关撤离！' },
    { lv: 6, min: 55,  name: '尖兵中尉柴',   rank: '⭐⭐ 尖兵中尉',   img: 'assets/pet/pet_r6.png',  line: '疾风战甲全开！今天口算和英语复读一定超稳！' },
    { lv: 7, min: 80,  name: '战区上尉柴',   rank: '⭐⭐⭐ 战区上尉', img: 'assets/pet/pet_r7.png',  line: '肩部雷达无人机已起飞，错题地雷一个也跑不掉！' },
    { lv: 8, min: 110, name: '指挥少校柴',   rank: '🏅 指挥少校',     img: 'assets/pet/pet_lv5.png', line: '黄金双翼展开！你离巅峰统帅只差最后一步啦！' },
    { lv: 9, min: 150, name: '巅峰统帅神柴', rank: '👑 巅峰统帅',     img: 'assets/pet/pet_r9.png',  line: '星河披风加身！你已经是全营最强的学习小统帅啦！' }
  ];

  // 36 张动物科普盲盒卡：12 生肖全为 SSR（爆率 6%），12 珍稀动物 SR（24%），12 常见萌宠 R（70%）
  const CARDS = [
    // ===== SSR · 十二生肖传说卡（12张）=====
    { id: 'ssr_rat',     rarity: 'SSR', ico: '🐭', name: '灵机鼠', tag: '十二生肖·子鼠', bg: '#fef3c7', fact: '老鼠的门牙终生都在生长，所以它们每天都要磨牙，嗅觉和听觉都非常灵敏！' },
    { id: 'ssr_ox',      rarity: 'SSR', ico: '🐮', name: '铁甲牛', tag: '十二生肖·丑牛', bg: '#fef3c7', fact: '牛有四个胃室，吃草时会先吞下去，休息时再反刍细嚼慢咽，是勤劳的象征！' },
    { id: 'ssr_tiger',   rarity: 'SSR', ico: '🐯', name: '霸王虎', tag: '十二生肖·寅虎', bg: '#fef3c7', fact: '每只老虎身上的条纹都像人类指纹一样独一无二，而且老虎其实很擅长游泳！' },
    { id: 'ssr_rabbit',  rarity: 'SSR', ico: '🐰', name: '月宫玉兔', tag: '十二生肖·卯兔', bg: '#fef3c7', fact: '兔子的长耳朵不仅能听清远处的动静，夏天还能帮助身体散热降温！' },
    { id: 'ssr_dragon',  rarity: 'SSR', ico: '🐲', name: '苍穹神龙', tag: '十二生肖·辰龙', bg: '#fef3c7', fact: '龙是中华文化中祥瑞与智慧的图腾，融合了鹿角、鱼鳞、鹰爪等多种动物的特征！' },
    { id: 'ssr_snake',   rarity: 'SSR', ico: '🐍', name: '翠影灵蛇', tag: '十二生肖·巳蛇', bg: '#fef3c7', fact: '蛇吐信子不是在吓人，而是在收集空气中的气味分子来“闻”出周围环境！' },
    { id: 'ssr_horse',   rarity: 'SSR', ico: '🐴', name: '追风骏马', tag: '十二生肖·午马', bg: '#fef3c7', fact: '马可以站着睡觉！它的腿部关节有特殊的锁定结构，遇到危险能瞬间起跑！' },
    { id: 'ssr_goat',    rarity: 'SSR', ico: '🐑', name: '云朵绵羊', tag: '十二生肖·未羊', bg: '#fef3c7', fact: '山羊和绵羊的瞳孔是长方形的，这让它们拥有接近 320 度的超广角视野！' },
    { id: 'ssr_monkey',  rarity: 'SSR', ico: '🐵', name: '齐天金猴', tag: '十二生肖·申猴', bg: '#fef3c7', fact: '猴子是灵长类动物，非常聪明，会使用树枝和石头等简单工具来获取食物！' },
    { id: 'ssr_rooster', rarity: 'SSR', ico: '🐓', name: '晨曦金鸡', tag: '十二生肖·酉鸡', bg: '#fef3c7', fact: '公鸡体内有精准的“生物钟”，每天天快亮时就会准时打鸣唤醒大家！' },
    { id: 'ssr_dog',     rarity: 'SSR', ico: '🐶', name: '忠诚神犬', tag: '十二生肖·戌狗', bg: '#fef3c7', fact: '狗狗的嗅觉细胞是人类的 40 倍以上，鼻纹也和人类指纹一样绝不重复！' },
    { id: 'ssr_pig',     rarity: 'SSR', ico: '🐷', name: '福气金猪', tag: '十二生肖·亥猪', bg: '#fef3c7', fact: '别看小猪圆滚滚，其实猪的智商在动物界排前十，非常爱干净，打滚是为了防晒降温！' },

    // ===== SR · 珍稀保护动物（12张）=====
    { id: 'sr_panda',    rarity: 'SR', ico: '🐼', name: '大熊猫', tag: '中国国宝', bg: '#ede9fe', fact: '大熊猫每天要花十几个小时吃竹子，它前爪还有一根“伪拇指”专门用来抓竹竿！' },
    { id: 'sr_koala',    rarity: 'SR', ico: '🐨', name: '树袋熊', tag: '澳洲萌宝', bg: '#ede9fe', fact: '考拉几乎只吃桉树叶，每天要睡 18~20 个小时来节省能量，几乎不用喝水！' },
    { id: 'sr_fox',      rarity: 'SR', ico: '🦊', name: '北极狐', tag: '极地精灵', bg: '#ede9fe', fact: '北极狐冬天毛色雪白像雪球，夏天会换上灰褐色夏装，完美融入大自然伪装！' },
    { id: 'sr_penguin',  rarity: 'SR', ico: '🐧', name: '帝企鹅', tag: '南极绅士', bg: '#ede9fe', fact: '帝企鹅是鸟类却不会飞，但在水里是游泳健将，而且是由企鹅爸爸负责孵蛋哦！' },
    { id: 'sr_giraffe',  rarity: 'SR', ico: '🦒', name: '长颈鹿', tag: '陆地最高', bg: '#ede9fe', fact: '长颈鹿虽然脖子长达 2 米，但颈椎骨数量居然和人类一样，都只有 7 块！' },
    { id: 'sr_elephant', rarity: 'SR', ico: '🐘', name: '非洲象', tag: '陆地巨人', bg: '#ede9fe', fact: '大象的鼻子有 4 万多块肌肉，既能拔起大树，又能温柔地捡起地上的一颗花生！' },
    { id: 'sr_lion',     rarity: 'SR', ico: '🦁', name: '草原雄狮', tag: '草原之王', bg: '#ede9fe', fact: '狮子是唯一群居的猫科动物，雄狮的吼声在安静的草原上可以传到 8 公里以外！' },
    { id: 'sr_dolphin',  rarity: 'SR', ico: '🐬', name: '宽吻海豚', tag: '海洋智者', bg: '#ede9fe', fact: '海豚睡觉时只让一半大脑休息，另一半保持清醒，好随时浮出水面呼吸空气！' },
    { id: 'sr_owl',      rarity: 'SR', ico: '🦉', name: '雪鸮',   tag: '夜空哨兵', bg: '#ede9fe', fact: '猫头鹰的羽毛边缘呈锯齿状，飞行时几乎没有声音，脖子能转动 270 度！' },
    { id: 'sr_flamingo', rarity: 'SR', ico: '🦩', name: '火烈鸟', tag: '粉红舞者', bg: '#ede9fe', fact: '火烈鸟刚出生时羽毛是灰白色的，长大后因为吃了富含虾青素的藻类和小虾才变粉红！' },
    { id: 'sr_kangaroo', rarity: 'SR', ico: '🦘', name: '红袋鼠', tag: '跳远冠军', bg: '#ede9fe', fact: '袋鼠的粗壮尾巴像第三条腿，走路时当支架，跳跃时能一跃跳出 8~9 米远！' },
    { id: 'sr_turtle',   rarity: 'SR', ico: '🐢', name: '绿海龟', tag: '海洋航海家', bg: '#ede9fe', fact: '绿海龟能感知地球磁场，游出几千公里后仍能精准游回自己出生的那片沙滩！' },

    // ===== R · 身边可爱小动物（12张）=====
    { id: 'r_cat',       rarity: 'R', ico: '🐱', name: '橘猫',     tag: '治愈伙伴', bg: '#e0f2fe', fact: '猫咪发出“呼噜呼噜”声不仅代表开心，还能帮助自己放松心情、舒缓紧张！' },
    { id: 'r_hedgehog',  rarity: 'R', ico: '🦔', name: '小刺猬',   tag: '森林卫士', bg: '#e0f2fe', fact: '刺猬身上的刺其实是变硬的毛发，遇到危险会缩成刺球，冬天还会冬眠哦！' },
    { id: 'r_squirrel',  rarity: 'R', ico: '🐿️', name: '小松鼠',   tag: '坚果管家', bg: '#e0f2fe', fact: '松鼠秋天把坚果埋在土里当冬粮，偶尔忘记藏在哪的种子春天就会长成大树！' },
    { id: 'r_duck',      rarity: 'R', ico: '🦆', name: '绿头鸭',   tag: '水面健将', bg: '#e0f2fe', fact: '鸭子羽毛上涂有一层防水油脂，所以它们在水里游再久，羽毛也能保持干爽！' },
    { id: 'r_frog',      rarity: 'R', ico: '🐸', name: '小青蛙',   tag: '捕虫能手', bg: '#e0f2fe', fact: '青蛙吞咽食物时会闭上眼睛，因为眼球向下压可以帮助把食物推进喉咙里！' },
    { id: 'r_bee',       rarity: 'R', ico: '🐝', name: '小蜜蜂',   tag: '勤劳园丁', bg: '#e0f2fe', fact: '蜜蜂会跳“8 字摆尾舞”，用舞步的方向和速度告诉同伴花蜜在多远的地方！' },
    { id: 'r_butterfly', rarity: 'R', ico: '🦋', name: '蓝闪蝶',   tag: '空中花朵', bg: '#e0f2fe', fact: '蝴蝶是用脚来品尝味道的！它们落到花朵上时，脚上的味觉感受器立刻知道甜不甜！' },
    { id: 'r_parrot',    rarity: 'R', ico: '🦜', name: '虎皮鹦鹉', tag: '学舌明星', bg: '#e0f2fe', fact: '鹦鹉有特别的鸣管结构，能模仿人类的声音说话，而且它们非常喜欢结伴聊天！' },
    { id: 'r_hamster',   rarity: 'R', ico: '🐹', name: '金丝熊',   tag: '鼓腮吃货', bg: '#e0f2fe', fact: '仓鼠脸颊两侧有弹性超大的颊囊，可以把爱吃的瓜子全塞在嘴里搬回家！' },
    { id: 'r_bunny',     rarity: 'R', ico: '🐇', name: '垂耳兔',   tag: '软萌跳跳', bg: '#e0f2fe', fact: '兔子每天要吃很多干草来磨牙和助消化，开心得不得了时还会原地“兔子跳”！' },
    { id: 'r_deer',      rarity: 'R', ico: '🦌', name: '梅花鹿',   tag: '林间精灵', bg: '#e0f2fe', fact: '梅花鹿身上的白色斑点夏天最明显，雄鹿的鹿角每年春天都会自然脱落再长出新角！' },
    { id: 'r_swan',      rarity: 'R', ico: '🦢', name: '白天鹅',   tag: '优雅飞鸟', bg: '#e0f2fe', fact: '白天鹅是候鸟，每年迁徙可以飞越数千公里，飞行时常常排成省力的“人”字形！' }
  ];

  const GACHA_COST = 3; // 3 颗学习糖果抽 1 次动物盲盒
  const AURAS = [
    { id: 'none',    min: 0,   name: '基础状态',   ico: '🐾', cls: '' },
    { id: 'star',    min: 30,  name: '星光守护环', ico: '✨', cls: 'pet-aura-star' },
    { id: 'fire',    min: 80,  name: '疾风能量环', ico: '🔥', cls: 'pet-aura-fire' },
    { id: 'rainbow', min: 150, name: '幻彩荣耀环', ico: '🌈', cls: 'pet-aura-rainbow' }
  ];

  const CHEERS = [
    '汪汪！摸摸头好舒服，做完作业赚糖果抽十二生肖 SSR 吧！',
    '太棒啦！每认真做完一项任务都能拿学习糖果哦！',
    '累了就深呼吸一下，喝口水，我一直在这里陪着你！',
    '写纸质作业时可以点我开启「番茄伴读」，完成直接掉 2 颗糖果！',
    '点「📖 图鉴」可以把你解锁的任何军衔柴犬或动物卡设为桌宠哦！'
  ];

  let bubbleTimer = null;
  let focusTimer = null;
  let focusRemainSec = 0;
  let focusTotalMin = 0;
  let houseTab = 'home'; // 'home' | 'gacha' | 'dex'
  let lastDraw = null;   // { card, isDup }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function ensurePetState() {
    if (!window.Store || !Store.state) {
      return { name: '小柴', snacks: 6, intimacy: 10, focusMins: 0, collapsed: false, lastStage: 1, aura: 'auto', activeForm: 'auto', cards: [] };
    }
    if (!Store.state.pet || typeof Store.state.pet !== 'object') {
      Store.state.pet = { name: '小柴', snacks: 6, intimacy: 10, focusMins: 0, collapsed: false, lastStage: 1, aura: 'auto', activeForm: 'auto', cards: [] };
    }
    const p = Store.state.pet;
    if (!p.name) p.name = '小柴';
    if (typeof p.snacks !== 'number') p.snacks = 6;
    if (typeof p.intimacy !== 'number') p.intimacy = 10;
    if (typeof p.focusMins !== 'number') p.focusMins = 0;
    if (typeof p.lastStage !== 'number') p.lastStage = 1;
    if (!p.aura) p.aura = 'auto';
    if (!p.activeForm) p.activeForm = 'auto';
    if (!Array.isArray(p.cards)) p.cards = [];
    return p;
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

  /** 获取当前装备展示在右下角的桌宠（支持自动最高军衔 / 任意已解锁军衔 / 任意已抽到的动物卡） */
  function getDisplayForm(p, info) {
    const af = p.activeForm || 'auto';
    if (af.indexOf('card_') === 0) {
      const cid = af.slice(5);
      if (p.cards.indexOf(cid) !== -1) {
        const c = CARDS.find(function (x) { return x.id === cid; });
        if (c) return { type: 'card', card: c, label: c.rarity + ' ' + c.name, line: '🐾 百科小知识：' + c.fact };
      }
    }
    if (af.indexOf('rank_') === 0) {
      const lv = Number(af.slice(5));
      const st = STAGES.find(function (x) { return x.lv === lv; });
      if (st && info.pts >= st.min) {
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
    if (!window.Points || !Points.campaignProgress) return '点我可以打开宠物小屋和糖果盲盒哦！';
    const cp = Points.campaignProgress();
    if (!cp || !cp.steps) return '今天也要元气满满地学习哦！';
    const firstTodo = cp.steps.find(function (st) { return !st.done; });
    if (!firstTodo) return '🎉 太牛啦！今天 4 张地图全部通关，快去领赏撤离吧！';
    return '🎯 下一步任务：去完成「' + firstTodo.name + '」赚积分和学习糖果吧！';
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
      if (window.SoundFX && SoundFX.success) SoundFX.success();
      if (window.UI) UI.toast('🍅 专注伴读 ' + focusTotalMin + ' 分钟完成！奖励 2 颗学习糖果 + 15 亲密度', 'points');
      sayBubble('🎉 专注伴读完成！奖励你 2 颗学习糖果，快去喂食或抽动物盲盒吧！', 5500);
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

  /** 低爆率盲盒抽卡：SSR (12生肖) 6% / SR (珍稀) 24% / R (常见) 70% */
  function rollCard() {
    const r = Math.random() * 100;
    const tier = r < 6 ? 'SSR' : (r < 30 ? 'SR' : 'R');
    const pool = CARDS.filter(function (c) { return c.rarity === tier; });
    return pool[Math.floor(Math.random() * pool.length)] || CARDS[0];
  }

  const Pet = {
    STAGES: STAGES,
    CARDS: CARDS,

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
        dock.className = 'pet-dock mini';
        dock.innerHTML = `<button type="button" class="pet-mini-btn" id="petExpandBtn" title="呼出学习桌宠">🐾${focusRemainSec > 0 ? '<span id="petTimerTag" class="pet-mini-t">🍅 ' + fmtSec(focusRemainSec) + '</span>' : ''}</button>`;
        const eb = document.getElementById('petExpandBtn');
        if (eb) eb.onclick = function () { p.collapsed = false; if (window.Store) Store.save(); Pet.renderDock(); sayBubble(nextMissionTip(), 4000); };
        return;
      }
      const aura = getActiveAura(p);
      const form = getDisplayForm(p, info);
      const visualHtml = form.type === 'card'
        ? `<div class="pet-card-dock ${form.card.rarity.toLowerCase()}"><span class="pet-card-dock-ico">${form.card.ico}</span></div>`
        : `<img src="${form.stage.img}" alt="${esc(form.stage.name)}" class="pet-img">`;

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

    /** 孩子每次赚积分/完成作业时，同步奖励学习糖果（学校作业/考卷多给 2 颗！） */
    onTaskReward(rule) {
      const p = ensurePetState();
      const big = (rule === 'schoolHwAll' || rule === 'homeworkPass' || rule === 'exam' || rule === 'mapOp');
      const add = big ? 2 : 1;
      p.snacks = Math.min(999, (p.snacks || 0) + add);
      Pet.renderDock();
      sayBubble('🍬 奖励 ' + add + ' 颗学习糖果！攒够 3 颗就能抽十二生肖 SSR 动物卡！', 4000);
    },

    openHouse(tab) {
      if (tab) houseTab = tab;
      const p = ensurePetState();
      const info = getStageInfo();
      const aura = getActiveAura(p);
      const nxtAura = nextAuraInfo(p);
      const form = getDisplayForm(p, info);
      const pct = info.next
        ? Math.max(4, Math.min(100, Math.round(((info.pts - info.cur.min) / Math.max(0.01, info.next.min - info.cur.min)) * 100)))
        : 100;
      const nextHint = info.next
        ? ('距解锁 <b>Lv.' + info.next.lv + ' ' + info.next.name + '</b> 还差 <b>' + Math.max(0, info.next.min - info.pts).toFixed(2) + '</b> 积分')
        : '👑 已解锁全部 9 阶军衔形态！';
      const unlockedRanks = STAGES.filter(function (s) { return info.pts >= s.min; }).length;
      const ownedSet = {};
      p.cards.forEach(function (id) { ownedSet[id] = true; });
      const totalOwned = unlockedRanks + p.cards.length;
      const totalAll = STAGES.length + CARDS.length;

      let bodyHtml = '';

      if (houseTab === 'home') {
        const heroVis = form.type === 'card'
          ? `<div class="pet-hero-card ${form.card.rarity.toLowerCase()}" id="petHeroImg"><div style="font-size:48px;line-height:1">${form.card.ico}</div><div style="font-size:11px;font-weight:900;margin-top:4px">${form.card.rarity}</div></div>`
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
                <span>🍬 糖果 <b>${p.snacks}</b></span>
                <span>🍅 伴读 <b>${p.focusMins}分</b></span>
              </div>
            </div>
          </div>

          <div class="pet-say" id="petHouseSay">💬 ${esc(form.line)}</div>

          <div class="row" style="flex-wrap:wrap;margin:10px 0">
            <button type="button" class="btn small green" id="petPatBtn" style="margin:0 6px 6px 0">👋 摸摸头</button>
            <button type="button" class="btn small orange" id="petFeedBtn" style="margin:0 6px 6px 0">🍬 喂糖果 (${p.snacks})</button>
            <button type="button" class="btn small purple" id="petGoGachaBtn" style="margin:0 6px 6px 0">🎁 去抽动物盲盒</button>
            ${focusRemainSec > 0
              ? `<button type="button" class="btn small ghost" id="petStopFocusBtn" style="margin:0 6px 6px 0;color:#dc2626">⏹ 结束伴读</button>`
              : `<button type="button" class="btn small ghost" id="petFocus25Btn" style="margin:0 6px 6px 0">🍅 25分伴读</button>
                 <button type="button" class="btn small ghost" id="petFocus15Btn" style="margin:0 6px 6px 0">⏱ 15分</button>`}
            <button type="button" class="btn small" id="petNextBtn" style="margin:0 0 6px 0">🎯 下一步？</button>
          </div>
          ${focusRemainSec > 0 ? `<div id="petHouseTimer" style="padding:8px 10px;border-radius:9px;background:#fef3c7;color:#92400e;font-weight:800;font-size:13.5px;margin-bottom:8px">🍅 番茄伴读进行中：${fmtSec(focusRemainSec)}</div>` : ''}

          <div style="font-size:13px;font-weight:900;color:#334155;margin:8px 0 6px">✨ 亲密度轮廓光效 ${nxtAura ? `<span class="muted" style="font-weight:600">（喂糖果到 ${nxtAura.min} 亲密度解锁 ${nxtAura.ico}${nxtAura.name}）</span>` : '<span style="color:#059669">（已全部解锁！）</span>'}</div>
          <div class="row" style="flex-wrap:wrap">
            ${AURAS.map(function (a) {
              const ok = (p.intimacy || 0) >= a.min;
              const on = aura.id === a.id;
              return `<button type="button" class="btn small ${on ? 'orange' : 'ghost'}" data-aura="${a.id}" ${ok ? '' : 'disabled'} style="margin:0 6px 6px 0;opacity:${ok ? '1' : '0.45'}">${a.ico} ${esc(a.name)}${ok ? (on ? ' ✓' : '') : ' (🔒' + a.min + ')'}</button>`;
            }).join('')}
          </div>`;
      } else if (houseTab === 'gacha') {
        const ssrOwned = CARDS.filter(function (c) { return c.rarity === 'SSR' && ownedSet[c.id]; }).length;
        bodyHtml = `
          <div class="pet-gacha-box">
            <div style="font-size:14.5px;font-weight:900;color:#fef08a;margin-bottom:4px">🎁 动物百科盲盒机 · 收集 12 生肖 SSR 传说卡！</div>
            <div style="font-size:12px;color:#cbd5e1;margin-bottom:10px">做完作业/口算/番茄伴读自动赚 🍬 学习糖果 · 当前拥有 <b style="color:#fde047;font-size:14px">${p.snacks}</b> 颗 · 爆率：SSR 6% / SR 24% / R 70%</div>
            ${lastDraw ? `
              <div class="pet-draw-res ${lastDraw.card.rarity.toLowerCase()}">
                <div class="pet-draw-rar">${lastDraw.card.rarity === 'SSR' ? '👑 SSR 十二生肖传说！' : (lastDraw.card.rarity === 'SR' ? '💜 SR 珍稀保护动物！' : '💙 R 可爱萌宠')} ${lastDraw.isDup ? '（已有 · 返还 1 糖果 + 15 亲密度）' : '（✨ 新图鉴解锁！）'}</div>
                <div class="pet-draw-ico">${lastDraw.card.ico}</div>
                <div class="pet-draw-name">${esc(lastDraw.card.name)} <span style="font-size:12px;font-weight:600;opacity:0.85">· ${esc(lastDraw.card.tag)}</span></div>
                <div class="pet-draw-fact">📖 动物小百科：${esc(lastDraw.card.fact)}</div>
                <button type="button" class="btn small green" data-equip="card_${lastDraw.card.id}" style="margin-top:8px">🐾 立即设为右下角桌宠</button>
              </div>
            ` : `
              <div style="padding:18px 10px;color:#e2e8f0;font-size:13.5px">
                <div style="font-size:44px;margin-bottom:6px">🎁</div>
                <div>每次消耗 <b>${GACHA_COST} 颗学习糖果</b>，随机开出 36 种动物科普卡！</div>
                <div style="font-size:12px;color:#94a3b8;margin-top:4px">十二生肖 SSR 已收集：<b>${ssrOwned} / 12</b></div>
              </div>
            `}
            <div style="margin-top:12px">
              <button type="button" class="btn orange" id="petDrawBtn" ${p.snacks < GACHA_COST ? 'disabled' : ''}>🍬 消耗 ${GACHA_COST} 颗糖果抽 1 张${p.snacks < GACHA_COST ? '（还差 ' + (GACHA_COST - p.snacks) + ' 颗，快去做作业！）' : ''}</button>
            </div>
          </div>`;
      } else {
        const renderGroup = function (rarity, title) {
          const list = CARDS.filter(function (c) { return c.rarity === rarity; });
          const cnt = list.filter(function (c) { return ownedSet[c.id]; }).length;
          return `
            <div style="font-size:13px;font-weight:900;color:#334155;margin:10px 0 6px">${title}（${cnt}/${list.length}）</div>
            <div class="pet-dex-grid">
              ${list.map(function (c) {
                const owned = !!ownedSet[c.id];
                const eq = p.activeForm === 'card_' + c.id;
                return `<button type="button" class="pet-dex-card ${rarity.toLowerCase()} ${owned ? 'on' : 'lock'} ${eq ? 'cur' : ''}" data-card-view="${c.id}">
                  <span class="pet-dex-rar">${rarity}</span>
                  <div class="pet-dex-ico">${c.ico}</div>
                  <div class="pet-dex-name">${esc(c.name)}</div>
                  <div class="pet-dex-st">${eq ? '🌟 展示中' : (owned ? '点击设为桌宠' : '🔒 未获得')}</div>
                </button>`;
              }).join('')}
            </div>`;
        };
        bodyHtml = `
          <div style="max-height:56vh;overflow-y:auto;-webkit-overflow-scrolling:touch;padding-right:2px">
            <div style="font-size:13px;font-weight:900;color:#334155;margin:4px 0 6px">🎖️ 9 阶军衔柴犬（${unlockedRanks}/9 · 点任意已解锁等级即可随时切换展示）</div>
            <div class="pet-dex-grid">
              ${STAGES.map(function (st) {
                const ok = info.pts >= st.min;
                const eq = (p.activeForm === 'rank_' + st.lv) || (p.activeForm === 'auto' && st.lv === info.cur.lv);
                return `<button type="button" class="pet-dex-card rank ${ok ? 'on' : 'lock'} ${eq ? 'cur' : ''}" data-rank-pick="${st.lv}" ${ok ? '' : 'disabled'}>
                  <img src="${st.img}" alt="${esc(st.name)}" class="pet-dex-img">
                  <div class="pet-dex-name">Lv.${st.lv} ${esc(st.name)}</div>
                  <div class="pet-dex-st">${eq ? '🌟 展示中' : (ok ? '点击切换' : '🔒 ' + st.min + '分')}</div>
                </button>`;
              }).join('')}
            </div>
            ${renderGroup('SSR', '👑 SSR 十二生肖传说卡')}
            ${renderGroup('SR', '💜 SR 珍稀保护动物')}
            ${renderGroup('R', '💙 R 身边可爱萌宠')}
          </div>
          <div id="petFactBar" class="pet-say" style="margin-top:8px">💡 点击任意已解锁卡片即可切换为右下角桌宠并查看动物百科小知识！</div>`;
      }

      const html = `<div class="pet-house">
        <div class="row space" style="align-items:center;margin-bottom:8px">
          <h3 style="margin:0">🐾 ${esc(p.name)} 桌宠与图鉴 <span class="pill orange">🍬 ${p.snacks} 糖果</span></h3>
          <button type="button" class="btn small ghost" id="petRenameBtn">✏️ 改名</button>
        </div>
        <div class="pet-tabs">
          <button type="button" class="pet-tab ${houseTab === 'home' ? 'on' : ''}" data-ptab="home">🏠 宠物小屋</button>
          <button type="button" class="pet-tab ${houseTab === 'gacha' ? 'on' : ''}" data-ptab="gacha">🎁 糖果盲盒</button>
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

      // 小屋事件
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
          if (sayEl) sayEl.textContent = '💬 糖果吃光啦！完成学校作业、口算、英语复读都会自动掉糖果哦！';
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
        if (s2) s2.textContent = '💬 啊呜！学习糖果真甜！亲密度 +10，浑身充满学习能量！';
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

      // 抽卡事件
      const drawBtn = document.getElementById('petDrawBtn');
      if (drawBtn) drawBtn.onclick = function () {
        if (p.snacks < GACHA_COST) return;
        p.snacks -= GACHA_COST;
        const card = rollCard();
        const isDup = p.cards.indexOf(card.id) !== -1;
        if (isDup) {
          p.snacks += 1;
          p.intimacy += 15;
        } else {
          p.cards.push(card.id);
        }
        lastDraw = { card: card, isDup: isDup };
        if (window.Store) Store.save();
        if (window.SoundFX && SoundFX.success) SoundFX.success();
        Pet.renderDock();
        Pet.openHouse('gacha');
      };

      document.querySelectorAll('[data-equip]').forEach(function (eb) {
        eb.onclick = function () {
          p.activeForm = eb.dataset.equip;
          if (window.Store) Store.save();
          Pet.renderDock();
          if (window.UI) UI.toast('🐾 已切换为右下角桌宠展示！');
          Pet.openHouse();
        };
      });

      // 图鉴切换军衔或动物卡
      document.querySelectorAll('[data-rank-pick]').forEach(function (rb) {
        rb.onclick = function () {
          p.activeForm = 'rank_' + rb.dataset.rankPick;
          if (window.Store) Store.save();
          Pet.renderDock();
          if (window.UI) UI.toast('🎖️ 已切换为 Lv.' + rb.dataset.rankPick + ' 军衔形态展示！');
          Pet.openHouse('dex');
        };
      });
      document.querySelectorAll('[data-card-view]').forEach(function (cb) {
        cb.onclick = function () {
          const cid = cb.dataset.cardView;
          const card = CARDS.find(function (x) { return x.id === cid; });
          if (!card) return;
          const fb = document.getElementById('petFactBar');
          if (!ownedSet[cid]) {
            if (fb) fb.textContent = '🔒 「' + card.name + '（' + card.rarity + '）」尚未解锁！快去做作业攒糖果去盲盒机抽它吧！';
            return;
          }
          p.activeForm = 'card_' + cid;
          if (window.Store) Store.save();
          Pet.renderDock();
          Pet.openHouse('dex');
          const fb2 = document.getElementById('petFactBar');
          if (fb2) fb2.textContent = '🐾 已设为桌宠！' + card.name + '小百科：' + card.fact;
        };
      });
    }
  };

  window.Pet = Pet;
})();
