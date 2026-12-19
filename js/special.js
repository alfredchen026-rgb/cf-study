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
        title: '阅读理解五：《掌声》（节选）',
        tag: '人物心理 · 情感体会',
        passage: '英子犹豫了一会儿，慢吞吞地站了起来，眼圈红红的。在全班同学的注视下，她终于一摇一晃地走上了讲台。就在英子刚刚站定的那一刻，教室里骤然间响起了掌声，那掌声热烈而持久。在掌声里，我们看到，英子的泪水流了下来。掌声渐渐平息，英子也镇定了情绪，开始讲述自己的一个小故事。她的普通话说得很好，声音也十分动听。故事讲完了，教室里又响起了热烈的掌声。英子向大家深深地鞠了一躬，然后，在掌声里一摇一晃地走下了讲台。',
        subs: [
          {
            q: '1. 选段开头描写英子“犹豫了一会儿”“慢吞吞”“眼圈红红的”，表现了她此时怎样的心情？',
            o: ['非常得意和骄傲', '自卑、紧张、害怕被大家嘲笑', '因为没背熟故事而生气', '因为生病发烧很难受'],
            a: '自卑、紧张、害怕被大家嘲笑',
            e: '英子因为腿脚不便不愿当众走路，这些神态动作细节真实写出她内心的紧张与自卑。'
          },
          {
            q: '2. 教室里先后响起两次掌声，第一次掌声和第二次掌声分别包含什么意思？',
            o: ['两次都是催促她快点讲完', '第一次是鼓励她勇敢上台，第二次是赞扬她讲得非常精彩', '第一次是欢迎老师，第二次是下课了', '两次都是同情她腿脚不便'],
            a: '第一次是鼓励她勇敢上台，第二次是赞扬她讲得非常精彩',
            e: '刚站定时的掌声给了她莫大的鼓励，讲完后的掌声是对她精彩表现的真诚赞美。'
          },
          {
            q: '3. 英子走下讲台前“向大家深深地鞠了一躬”，说明她此刻内心充满了（ ）。',
            o: ['无奈和难过', '感激与重拾的自信', '羞愧和后悔', '急着想回座位'],
            a: '感激与重拾的自信',
            e: '同学们的关爱和掌声融化了她的自卑，深鞠一躬表达了她由衷的感谢。'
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

  let activeSub = 'chinese';
  let activeProb = null;
  let probAns = {};
  let probSubmitted = false;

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
    return day.flags;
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

  function renderHome(v) {
    const flags = ensureDaySpecial();
    const subs = [
      { id: 'chinese', name: '语文 · 阅读理解', ico: '📖', desc: '每天精选 2 篇期末阅读真题：每篇满分 +0.30 分（达标 +0.15），2 篇全满分再奖 +0.20（最高 +0.80 分 + 8🔮）！' },
      { id: 'math',    name: '数学 · 综合应用题', ico: '📐', desc: '每天精选 2 道期末压轴应用题：每题满分 +0.30 分（达标 +0.15），2 题全满分再奖 +0.20（最高 +0.80 分 + 8🔮）！' },
      { id: 'english', name: '英语 · 阅读理解', ico: '🔤', desc: '每天精选 2 篇新教材英语阅读：每篇满分 +0.30 分（达标 +0.15），2 篇全满分再奖 +0.20（最高 +0.80 分 + 8🔮）！' },
      { id: 'science', name: '科学 · 实验探究', ico: '🔬', desc: '6 大必考核心实验随时可练（不限每日 2 题）：每实验满分 +0.25 分 + 3🔮（达标 +0.12 分 + 1🔮）！' }
    ];
    const curMeta = subs.find(function (x) { return x.id === activeSub; }) || subs[0];
    const list = getTodayList(activeSub);
    const doneCnt = list.filter(function (p) { return !!flags.specialDone[p.id]; }).length;

    v.innerHTML = `<h1>🧠 期末专项训练 · 高额赏金特训区</h1>
      <div class="sub">🔥 <b>完全自由支配（独立于主线顺序，可做可不做，不锁关）</b>：对标期末真卷最后一页压轴大题，<b>做好了积分超高</b>（单科 2 大题全满分狂赚 <b>+0.80 积分 + 8 颗🔮能量球</b>）！</div>
      <div class="row" style="flex-wrap:wrap;margin-bottom:14px">
        ${subs.map(function (s) {
          const sl = getTodayList(s.id);
          const sd = sl.filter(function (p) { return !!flags.specialDone[p.id]; }).length;
          return `<button type="button" class="btn ${activeSub === s.id ? '' : 'ghost'}" data-spsub="${s.id}" style="margin:0 8px 8px 0">${s.ico} ${s.name.split(' · ')[0]} (${sd}/${sl.length})</button>`;
        }).join('')}
      </div>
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
      </div>`;

    v.querySelectorAll('[data-spsub]').forEach(function (b) {
      b.onclick = function () { activeSub = b.dataset.spsub; activeProb = null; renderHome(v); };
    });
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
        flags.specialDone[p.id] = { ok: ok, total: p.subs.length, t: Date.now() };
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
            Pet.addOrbs(addOrbs - 1, '🧠 专项高分额外能量球');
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
      if (sub && BANK[sub]) { activeSub = sub; activeProb = null; }
      if (activeProb) renderProblem(v);
      else renderHome(v);
    }
  };
})();
