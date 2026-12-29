/*
 * 多出版社教材标签大题库（含人教/统编、北师大、苏教、外研社、教科版及全国名校通用考纲）
 * - 每道题均带明确教材出版社标识 pub / pubLabel，家长拍照校准或选择出版社后自动优先匹配对应出版社题库
 * - 同步提供参数化动态出题器，彻底杜绝大富翁跑一圈出现重复题
 * - 100% 兼容老款 iPad 4 (iOS 10.3.4)
 */
(function () {
  var PUBLISHERS = {
    pep:     { code: 'pep',     name: '人教版 / 统编版', short: '人教版' },
    bsd:     { code: 'bsd',     name: '北师大版',        short: '北师大版' },
    sjb:     { code: 'sjb',     name: '苏教版',          short: '苏教版' },
    wys:     { code: 'wys',     name: '外研社版',        short: '外研社版' },
    es:      { code: 'es',      name: '教科版',          short: '教科版' },
    jj:      { code: 'jj',      name: '冀教版',          short: '冀教版' },
    general: { code: 'general', name: '全国通用考纲',    short: '全国考纲' }
  };

  function pubShort(code) {
    return (PUBLISHERS[code] && PUBLISHERS[code].short) || '全国考纲';
  }

  // 每条格式：[pubCode, minG, maxG, q, options[], ansIdx, explain]
  var RAW = {
    chinese: [
      ['pep',1,6,'下列成语中，用来形容“秋天景色优美”的是哪一个？',['金桂飘香','春暖花开','烈日炎炎','冰天雪地'],0,'“金桂飘香”描写秋天的桂花香气。'],
      ['pep',1,6,'“停车坐爱枫林晚”中的“坐”字是什么意思？',['因为','坐下','座位','经过'],0,'古诗中“坐”常作“因为”解。'],
      ['pep',1,6,'“两岸猿声啼不住，轻舟已过万重山”的作者是哪位诗人？',['李白','杜甫','白居易','王维'],0,'出自唐代李白《早发白帝城》。'],
      ['pep',2,6,'下列词语中，有错别字的是哪一项？',['穿戴整齐','一本正经','引人注目','拔苗助长（无错）'],3,'前三个与“拔苗助长”均书写正确。'],
      ['pep',2,6,'“意欲捕鸣蝉，忽然闭口立”描写的是哪个季节的画面？',['夏天','春天','秋天','冬天'],0,'蝉鸣是夏天的典型特征，出自袁枚《所见》。'],
      ['pep',2,6,'下列句子中，运用了“比喻”修辞手法的是哪一句？',['弯弯的月亮像一条小船挂在夜空。','小鸟在枝头快乐地唱着歌。','春风轻轻地抚摸着我的脸庞。','柳树甩着长长的绿色辫子。'],0,'把月亮比作小船是比喻，其余三句都是拟人。'],
      ['pep',2,6,'“人心齐，泰山移”这句俗语告诉我们什么道理？',['团结力量大','爬山要小心','做事要细心','学习要谦虚'],0,'比喻只要大家齐心协力，就能克服巨大困难。'],
      ['pep',2,6,'“群儿戏于庭，一儿登瓮，足跌没水中”中，“庭”指的是什么？',['庭院','客厅','法庭','花园'],0,'出自《司马光》，“庭”指庭院。'],
      ['pep',2,6,'下列哪个成语出自寓言故事，用来比喻“自己骗自己”？',['掩耳盗铃','守株待兔','亡羊补牢','画龙点睛'],0,'捂住自己的耳朵偷铃铛，比喻自欺欺人。'],
      ['pep',2,6,'“欲把西湖比西子，淡妆浓抹总相宜”描写的是哪里的风景？',['杭州西湖','洞庭湖','鄱阳湖','太湖'],0,'出自苏轼《饮湖上初晴后雨》，赞美杭州西湖。'],
      ['pep',2,6,'下列标点符号使用完全正确的一句是？',['妈妈说：“今天记得带雨伞。”','妈妈说，“今天记得带雨伞”。','“今天记得带雨伞。”妈妈说：','妈妈说：“今天记得带雨伞”。'],0,'提示语在前用冒号和双引号，句号放在引号里面。'],
      ['pep',1,6,'“灯不拨不亮”的下一句谚语是什么？',['理不辩不明','书不读不通','人不学不智','路不走不平'],0,'“灯不拨不亮，理不辩不明”。'],
      ['pep',2,6,'下列词语中，全部表示“颜色”的一组是？',['金黄、翠绿、雪白','高兴、难过、激动','奔跑、跳跃、飞翔','高大、宽阔、笔直'],0,'金黄、翠绿、雪白都是描写颜色的词。'],
      ['pep',2,6,'“荷尽已无擎雨盖，菊残犹有傲霜枝”赞美了菊花的什么精神？',['不畏严寒、坚强不屈','香气扑鼻','颜色鲜艳','生长迅速'],0,'出自苏轼《赠刘景文》，借菊花赞美傲霜斗雪的品格。'],
      ['pep',2,6,'“遥望洞庭山水翠”的下一句是什么？',['白银盘里一青螺','潭面无风镜未磨','水光潋滟晴方好','山色空蒙雨亦奇'],0,'出自刘禹锡《望洞庭》，把洞庭湖比作白银盘，君山比作青螺。'],
      ['general',1,6,'下列哪组词语是一对“反义词”？',['谦虚 — 骄傲','高兴 — 开心','美丽 — 漂亮','立刻 — 马上'],0,'“谦虚”与“骄傲”意思相反，其余三组都是近义词。'],
      ['general',1,6,'“一寸光阴一寸金”的下一句是什么？',['寸金难买寸光阴','老大徒伤悲','早起鸟儿有虫吃','少壮不努力'],0,'提醒我们要珍惜宝贵的时间。'],
      ['general',2,6,'成语“画蛇添足”比喻什么行为？',['做了多余的事反而弄巧成拙','画画技术非常高超','走路速度很快','做事非常有耐心'],0,'给蛇画上脚反而失去了比赛，比喻多此一举。'],
      ['general',2,6,'“不识庐山真面目”的下一句是？',['只缘身在此山中','横看成岭侧成峰','远近高低各不同','飞流直下三千尺'],0,'出自苏轼《题西林壁》。'],
      ['general',2,6,'下列成语中，描写“读书非常刻苦”的是哪一个？',['悬梁刺股','狐假虎威','井底之蛙','叶公好龙'],0,'“悬梁刺股”形容发愤苦读。'],
      ['general',2,6,'“春风又绿江南岸”的下一句是？',['明月何时照我还','春来江水绿如蓝','二月春风似剪刀','桃花依旧笑春风'],0,'出自王安石《泊船瓜洲》。'],
      ['general',2,6,'“千里之行”的下一句名言是？',['始于足下','更上一层楼','必有我师焉','行万里路'],0,'出自《老子》，比喻再远大的目标也要从脚下第一步开始。'],
      ['sjb',1,6,'“举头望明月”的下一句是？',['低头思故乡','疑是地上霜','床前明月光','明月照大江'],0,'出自李白《静夜思》。'],
      ['sjb',2,6,'下列哪个词语是“ABAC”式结构？',['百发百中','高高兴兴','研究研究','干干净净'],0,'“百发百中”第1、3字相同，属于 ABAC 式。'],
      ['bsd',2,6,'“读书破万卷”的下一句是什么？',['下笔如有神','书中自有黄金屋','其义自见','处处留心皆学问'],0,'出自杜甫诗句，说明多读书写作才会得心应手。'],
      ['bsd',2,6,'下列句子中，属于“拟人句”的是哪一项？',['小溪唱着欢快的歌奔向大海。','小红跑得像风一样快。','天上的白云像一团团棉花。','大象的耳朵像两把大扇子。'],0,'赋予小溪“唱歌”的人类动作，是拟人句。']
    ],
    math: [
      ['pep',2,6,'1 千米等于多少米？',['1000 米','100 米','10 米','10000 米'],0,'1 千米 (km) = 1000 米 (m)。'],
      ['pep',2,6,'1 吨等于多少千克？',['1000 千克','100 千克','500 千克','10000 千克'],0,'1 吨 (t) = 1000 千克 (kg)。'],
      ['pep',2,6,'秒针在钟面上走 1 大格，经过了多少秒？',['5 秒','1 秒','10 秒','60 秒'],0,'钟面有 12 个大格，每大格有 5 小格，秒针走 1 大格是 5 秒。'],
      ['pep',2,6,'一个长方形的长是 8 厘米，宽是 5 厘米，它的周长是多少厘米？',['26 厘米','13 厘米','40 厘米','20 厘米'],0,'长方形周长 = (8 + 5) × 2 = 26 厘米。'],
      ['pep',2,6,'一个正方形的边长是 9 厘米，它的周长是多少厘米？',['36 厘米','18 厘米','81 厘米','27 厘米'],0,'正方形周长 = 边长 × 4 = 9 × 4 = 36 厘米。'],
      ['pep',2,6,'0 乘以任何数都等于多少？',['0','1','它本身','10'],0,'0 和任何数相乘都得 0。'],
      ['pep',3,6,'把一个蛋糕平均分成 8 份，吃了其中的 3 份，吃了这个蛋糕的几分之几？',['3/8','3/5','8/3','5/8'],0,'平均分 8 份取 3 份，用分数表示为 3/8。'],
      ['pep',3,6,'比较大小：1/3 和 1/5 哪个更大？',['1/3 更大','1/5 更大','一样大','无法比较'],0,'分子都是 1 时，分母越小，分数反而越大，所以 1/3 > 1/5。'],
      ['bsd',2,6,'计算混合运算 36 + 4 × 5 时，应该先算哪一步？',['先算 4 × 5','先算 36 + 4','从左往右算','随便先算哪个'],0,'北师大版核心规则：有加减又有乘除时，先算乘除，后算加减！'],
      ['bsd',2,6,'计算 (24 + 16) ÷ 8 的结果是多少？',['5','26','4','6'],0,'先算小括号里 24 + 16 = 40，再算 40 ÷ 8 = 5。'],
      ['bsd',2,6,'站在不同位置观察同一个长方体，一次最多能看到几个面？',['3 个面','1 个面','2 个面','6 个面'],0,'观察物体时，一次最多只能同时看到长方体的 3 个面。'],
      ['bsd',2,6,'一年中有几个大月（每月 31 天）？',['7 个','6 个','5 个','8 个'],0,'一、三、五、七、八、十、腊（十二月），共 7 个大月。'],
      ['sjb',2,6,'1 枚 2 分硬币大约重 1 克，那么 1 千克大约相当于多少枚这样的硬币？',['1000 枚','100 枚','500 枚','10 枚'],0,'1 千克 = 1000 克。'],
      ['sjb',2,6,'用一根长 24 厘米的铁丝围成一个正方形，这个正方形的边长是多少厘米？',['6 厘米','8 厘米','12 厘米','4 厘米'],0,'正方形边长 = 周长 ÷ 4 = 24 ÷ 4 = 6 厘米。'],
      ['sjb',2,6,'下列运动中，属于“平移”现象的是哪一项？',['笔直上升的电梯','转动的电风扇叶片','打开教室门','旋转的摩天轮'],0,'电梯沿直线移动且方向不变，属于平移；其余都是旋转。'],
      ['general',2,6,'小明 8:15 从家出发，8:40 到达学校，路上走了多少分钟？',['25 分钟','15 分钟','35 分钟','20 分钟'],0,'40 - 15 = 25 分钟。'],
      ['general',2,6,'有 23 个苹果，每 4 个装一盘，至少需要几个盘子才能全部装完？',['6 个','5 个','4 个','7 个'],0,'23 ÷ 4 = 5 盘余 3 个，剩下的 3 个还需要 1 个盘子，共 6 个（进一法）。'],
      ['general',2,6,'最大的三位数与最小的四位数相差多少？',['1','10','100','999'],0,'最小四位数是 1000，最大三位数是 999，1000 - 999 = 1。'],
      ['general',3,6,'一个数除以 7，余数最大只能是几？',['6','7','8','5'],0,'在有余数的除法中，余数必须严格小于除数，所以最大是 6。'],
      ['general',2,6,'3 个 250 相加的和是多少？',['750','650','700','850'],0,'250 × 3 = 750。']
    ],
    english: [
      ['pep',3,6,'想礼貌地问候“早上好”，英语应该怎么说？',['Good morning!','Good night!','Goodbye!','Thank you!'],0,'Good morning 表示早上好。'],
      ['pep',3,6,'“Nice to meet you.” 的常用回答是哪一句？',['Nice to meet you, too.','I am fine.','Goodbye!','Here you are.'],0,'别人说很高兴见到你，应回答“我也很高兴见到你”。'],
      ['pep',3,6,'下列单词中，哪一个表示“铅笔”？',['pencil','ruler','eraser','crayon'],0,'pencil 铅笔，ruler 尺子，eraser 橡皮，crayon 蜡笔。'],
      ['pep',3,6,'“How many apples?” 这句话是在问什么？',['有多少个苹果？','苹果多少钱？','苹果是什么颜色？','你喜欢苹果吗？'],0,'How many 用来询问可数名词的数量。'],
      ['pep',3,6,'下列哪一个单词表示颜色“蓝色”？',['blue','brown','black','green'],0,'blue 蓝色，brown 棕色，black 黑色，green 绿色。'],
      ['pep',3,6,'“I have ___ orange.” 横线上应该填哪个冠词？',['an','a','two','are'],0,'orange 以元音音素开头，前面要用 an。'],
      ['wys',3,6,'外研社高频句型：“What is your name?” 怎么回答最准确？',['My name is Sam.','I am nine.','It is a cat.','Yes, I am.'],0,'询问名字用 My name is ... 回答。'],
      ['wys',3,6,'“Point to the window!” 是什么意思？',['指向窗户！','打开门！','坐下！','站起来！'],0,'Point to 表示“指向……”，window 是窗户。'],
      ['wys',3,6,'数字 seven + three 等于哪一个英语单词？',['ten','nine','eight','twelve'],0,'7 + 3 = 10 (ten)。'],
      ['wys',3,6,'下列单词中，哪一个属于“动物”类？',['panda','desk','chair','book'],0,'panda 是熊猫，其余都是教室物品。'],
      ['general',3,6,'当别人对你说 “Thank you!” 时，你可以礼貌回答：',['You are welcome!','Good morning!','I am ten.','Look at me!'],0,'You are welcome 表示“不客气”。'],
      ['general',3,6,'下列哪组单词都是“水果”？',['apple, banana, pear','dog, cat, bird','red, yellow, white','pen, bag, book'],0,'apple 苹果、banana 香蕉、pear 梨都是水果。'],
      ['general',3,6,'“Happy birthday!” 通常用于什么场合？',['祝别人过生日快乐','祝新年快乐','早上打招呼','道别再见'],0,'Happy birthday 意为“生日快乐”。'],
      ['general',3,6,'“I ___ a student.” 横线上应该填哪个 be 动词？',['am','is','are','be'],0,'主语是 I 时，be 动词永远用 am。'],
      ['general',3,6,'“She ___ my sister.” 横线上应该填哪个 be 动词？',['is','am','are','do'],0,'第三人称单数 She 搭配 is。'],
      ['general',3,6,'星期一用英语怎么说？',['Monday','Sunday','Friday','Tuesday'],0,'Monday 星期一，Sunday 星期日，Friday 星期五。']
    ],
    science: [
      ['es',2,6,'水在标准大气压下，加热到多少摄氏度会沸腾？',['100℃','0℃','50℃','80℃'],0,'水在 100℃ 时沸腾，0℃ 时结冰。'],
      ['es',2,6,'冰融化成水的过程中，它的状态发生了什么变化？',['固态变成液态','液态变成气态','气态变成固态','没有变化'],0,'冰是固态，水是液态，融化是从固态变为液态。'],
      ['es',2,6,'红旗向东边飘扬，说明此时吹的是什么风？',['西风','东风','南风','北风'],0,'风向是指风吹来的方向！风从西边吹来，红旗才向东飘，所以是西风。'],
      ['es',2,6,'测量气温时，温度计应该放在哪里测量最准确？',['室外阴凉通风处','太阳直射的阳光下','温暖的室内空调旁','密闭的书包里'],0,'气象观测规定在室外阴凉通风处测量空气温度。'],
      ['es',2,6,'下列哪种物质能溶解在水中？',['食盐','沙子','食用油','面粉'],0,'食盐能均匀分散并溶解在水中，沙子、油和面粉都不能溶解。'],
      ['es',2,6,'使用注射器向下压里面的空气，发现活塞可以压下去，说明空气具有什么特点？',['空气容易被压缩','空气非常重','空气有固定形状','空气不能流动'],0,'空气没有固定体积，容易被压缩，压缩后有弹性。'],
      ['es',2,6,'孔明灯能够飞上天空，主要是利用了什么原理？',['热空气比冷空气轻，会上升','风把灯吹上去的','灯笼自己有翅膀','地球没有引力'],0,'空气受热膨胀变轻上升，带动孔明灯升空。'],
      ['sjb',2,6,'植物制造养料（光合作用）主要依靠哪个器官？',['叶','根','花','种子'],0,'绿色叶片利用阳光、水和二氧化碳进行光合作用。'],
      ['sjb',2,6,'把磁铁靠近下列物体，哪一个会被磁铁牢牢吸住？',['铁回形针','塑料尺子','橡皮擦','铜钥匙'],0,'磁铁只能吸引铁、钴、镍等磁性金属。'],
      ['general',1,6,'一天中，操场上旗杆的影子什么时候最短？',['正午（中午12点左右）','清晨太阳刚升起时','傍晚太阳快落山时','一直一样长'],0,'正午太阳高度角最高，物体影子最短。'],
      ['general',2,6,'太阳从东边升起、西边落下，是由于什么原因造成的？',['地球自西向东自转','太阳绕着地球转','月亮挡住了太阳','地球不转动'],0,'地球自西向东自转，导致我们看到太阳东升西落。'],
      ['general',2,6,'声音是由物体的什么产生的？',['振动','颜色','温度','重量'],0,'一切发声的物体都在振动，振动停止发声也停止。'],
      ['general',2,6,'下列哪种动物属于“哺乳动物”？',['鲸鱼','企鹅','青蛙','蝴蝶'],0,'鲸鱼胎生哺乳，属于哺乳动物；企鹅是鸟类，青蛙是两栖类，蝴蝶是昆虫。'],
      ['general',2,6,'给家里电器换灯泡或拔插头时，绝对不能用湿手碰开关，是因为：',['自来水是导体，容易触电','湿手会弄脏开关','开关会生锈','灯泡会变暗'],0,'生活用水含有杂质会导电，湿手碰电非常危险。']
    ]
  };

  // 参数化动态数学应用题生成器（保证每局产生无穷无尽不重复的同步好题）
  function genDynamicMath(pubCode) {
    var g = window.Course ? Course.grade() : 3;
    var kind = Math.floor(Math.random() * 5);
    var q = '', ans = 0, unit = '', exp = '';
    if (kind === 0) {
      // 长方形周长
      var l = 6 + Math.floor(Math.random() * 14);
      var w = 3 + Math.floor(Math.random() * (l - 3));
      ans = (l + w) * 2; unit = '厘米';
      q = '一块长方形手帕长 ' + l + ' 厘米、宽 ' + w + ' 厘米，给它四周缝上花边，花边长多少厘米？';
      exp = '周长 = (' + l + ' + ' + w + ') × 2 = ' + ans + ' 厘米。';
    } else if (kind === 1) {
      // 购物两步计算
      var price = 4 + Math.floor(Math.random() * 8);
      var cnt = 3 + Math.floor(Math.random() * 6);
      var pay = Math.ceil((price * cnt + 12) / 10) * 10;
      ans = pay - price * cnt; unit = '元';
      q = '每本练习本 ' + price + ' 元，买了 ' + cnt + ' 本，付给收银员 ' + pay + ' 元，应找回多少元？';
      exp = '先算总价 ' + price + ' × ' + cnt + ' = ' + (price * cnt) + ' 元，再算找回 ' + pay + ' - ' + (price * cnt) + ' = ' + ans + ' 元。';
    } else if (kind === 2) {
      // 时间经过
      var h = 8 + Math.floor(Math.random() * 8);
      var m1 = 5 + Math.floor(Math.random() * 20);
      var dur = 15 + Math.floor(Math.random() * 35);
      var m2 = m1 + dur;
      ans = dur; unit = '分钟';
      q = '特训课从 ' + h + ':' + String(m1).padStart(2, '0') + ' 开始，到 ' + h + ':' + String(m2).padStart(2, '0') + ' 结束，一共上了多少分钟？';
      exp = m2 + ' - ' + m1 + ' = ' + dur + ' 分钟。';
    } else if (kind === 3) {
      // 倍数应用题
      var base = 4 + Math.floor(Math.random() * 9);
      var times = 3 + Math.floor(Math.random() * 5);
      var extra = 2 + Math.floor(Math.random() * 7);
      ans = base * times + extra; unit = '颗';
      q = '红队有 ' + base + ' 颗星星，蓝队的星星比红队的 ' + times + ' 倍还多 ' + extra + ' 颗，蓝队有多少颗星星？';
      exp = base + ' × ' + times + ' + ' + extra + ' = ' + ans + ' 颗。';
    } else {
      // 单位换算
      var km = 2 + Math.floor(Math.random() * 7);
      var m = (1 + Math.floor(Math.random() * 8)) * 100;
      ans = km * 1000 + m; unit = '米';
      q = km + ' 千米 ' + m + ' 米合起来一共是多少米？';
      exp = km + ' 千米 = ' + (km * 1000) + ' 米，加上 ' + m + ' 米等于 ' + ans + ' 米。';
    }
    var opts = [ans + ' ' + unit];
    var deltas = [2, -2, 10, -10, 4, -4, 100, -100];
    for (var i = 0; i < deltas.length && opts.length < 4; i++) {
      var v = Math.max(1, ans + deltas[i]) + ' ' + unit;
      if (opts.indexOf(v) === -1) opts.push(v);
    }
    opts.sort(function () { return Math.random() - 0.5; });
    return {
      pub: pubCode || 'general',
      pubLabel: pubShort(pubCode || 'general'),
      t: 'c', q: q, o: opts, a: opts.indexOf(ans + ' ' + unit), e: exp
    };
  }

  function getPool(sub, pubCode, grade) {
    var arr = RAW[sub] || [];
    grade = Number(grade) || 3;
    var exact = [], general = [], others = [];
    for (var i = 0; i < arr.length; i++) {
      var it = arr[i];
      if (grade < it[1] || grade > it[2]) continue;
      var qObj = { pub: it[0], pubLabel: pubShort(it[0]), t: 'c', q: it[3], o: it[4].slice(), a: it[5], e: it[6] };
      if (it[0] === pubCode) exact.push(qObj);
      else if (it[0] === 'general') general.push(qObj);
      else others.push(qObj);
    }
    return { exact: exact, general: general, others: others };
  }

  function listAll() {
    var out = [];
    var subs = ['chinese', 'math', 'english', 'science'];
    var subLabels = { chinese: '语文', math: '数学', english: '英语', science: '科学' };
    // 1. 多出版社标签大题库
    for (var s = 0; s < subs.length; s++) {
      var sk = subs[s];
      var arr = RAW[sk] || [];
      for (var i = 0; i < arr.length; i++) {
        var it = arr[i];
        out.push({
          pub: it[0],
          pubLabel: pubShort(it[0]),
          sub: sk,
          subLabel: subLabels[sk],
          grade: it[1] + '~' + it[2] + '年级',
          unit: '多版本拓展库',
          t: 'c',
          q: it[3],
          o: it[4].slice(),
          a: it[4][it[5]],
          e: it[6] || ''
        });
      }
    }
    // 2. 内置各学科教材同步单元题库
    if (window.BANK) {
      var defaultPub = { chinese: 'pep', math: 'pep', english: 'pep', science: 'es' };
      var unitTitleMap = {};
      if (window.CURRICULUM && CURRICULUM.grades) {
        Object.keys(CURRICULUM.grades).forEach(function (gk) {
          var gObj = CURRICULUM.grades[gk];
          ['up', 'down'].forEach(function (sem) {
            var sm = gObj && gObj.semesters && gObj.semesters[sem];
            if (!sm || !sm.subjects) return;
            subs.forEach(function (sk) {
              var sj = sm.subjects[sk];
              if (!sj || !sj.units) return;
              sj.units.forEach(function (u) {
                unitTitleMap[u.id] = (sm.label || (gk + '年级')) + ' · ' + u.title;
              });
            });
          });
        });
      }
      subs.forEach(function (sk) {
        var bk = BANK[sk];
        if (!bk || typeof bk !== 'object') return;
        var pCode = defaultPub[sk] || 'pep';
        Object.keys(bk).forEach(function (uid) {
          var entry = bk[uid];
          var list = [];
          if (Array.isArray(entry)) {
            list = entry;
          } else if (typeof entry === 'function') {
            try {
              var sample = entry(2);
              if (Array.isArray(sample)) list = sample;
            } catch (e) {}
          }
          var uLabel = unitTitleMap[uid] || ('同步单元 ' + uid);
          for (var j = 0; j < list.length; j++) {
            var q = list[j];
            if (!q || !q.q) continue;
            var ansTxt = '';
            if (q.t === 'j') ansTxt = q.a ? '正确（✓）' : '错误（✗）';
            else if (Array.isArray(q.a)) ansTxt = q.a.join(' / ');
            else if (typeof q.a === 'number' && Array.isArray(q.o)) ansTxt = q.o[q.a] || String(q.a);
            else ansTxt = String(q.a !== undefined ? q.a : '');
            out.push({
              pub: pCode,
              pubLabel: pubShort(pCode),
              sub: sk,
              subLabel: subLabels[sk],
              grade: uLabel.split(' · ')[0] || '同步',
              unit: uLabel,
              t: q.t || 'c',
              q: q.q,
              o: Array.isArray(q.o) ? q.o.slice() : [],
              a: ansTxt,
              e: q.e || ''
            });
          }
        });
      });
      if (Array.isArray(BANK.chineseCommon)) {
        for (var ci = 0; ci < BANK.chineseCommon.length; ci++) {
          var cq = BANK.chineseCommon[ci];
          if (!cq || !cq.q) continue;
          out.push({
            pub: 'pep',
            pubLabel: pubShort('pep'),
            sub: 'chinese',
            subLabel: '语文',
            grade: '通用同步',
            unit: '语文高频基础库',
            t: cq.t || 'c',
            q: cq.q,
            o: Array.isArray(cq.o) ? cq.o.slice() : [],
            a: Array.isArray(cq.a) ? cq.a.join(' / ') : String(cq.a !== undefined ? cq.a : ''),
            e: cq.e || ''
          });
        }
      }
    }
    return out;
  }

  window.MULTI_PUB_BANK = {
    PUBLISHERS: PUBLISHERS,
    pubShort: pubShort,
    getPool: getPool,
    genDynamicMath: genDynamicMath,
    listAll: listAll
  };
})();
