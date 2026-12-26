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
