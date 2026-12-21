/*
 * 教材同步目录（三年级）
 * ------------------------------------------------------------
 * 语文：统编版（教育部组织编写，人民教育出版社出版）
 * 数学：人教版（2024 审定新版，2025 年秋季起三年级使用）
 * 英语：人教版 PEP（三年级起点，2024 审定新版）
 * 科学：人教鄂教版（人民教育出版社 + 湖北教育出版社）
 *
 * verified: true  = 多个来源交叉核对过的目录
 * verified: false = 网上资料不一致/新版细节未完全公开，请家长对照孩子手里的课本在本文件中修改
 * weeks          = 该单元计划用几周学完（用于"按教材进度"自动推算今天学哪个单元）
 */
window.CURRICULUM = {
  grade: 3,
  semesters: {
    up: {
      label: '三年级上册',
      subjects: {
        chinese: {
          name: '语文', edition: '统编版', verified: false,
          note: '目录依据 2019 年起使用的统编版三上整理；2025 年后修订版个别篇目可能调整，请对照课本。',
          units: [
            { id: 'c3a1', title: '第一单元 · 学校生活', weeks: 2, lessons: ['1 大青树下的小学', '2 花的学校', '3* 不懂就要问', '习作：猜猜他是谁', '语文园地一'],
              keypoints: ['边读边想象画面，感受学校生活的美好', '学会本单元生字：坪、戴、鲜、艳、服、装、汉、族、静、粗', '体会"不懂就要问"的道理：遇到问题要敢于提问'] },
            { id: 'c3a2', title: '第二单元 · 金秋时节', weeks: 2, lessons: ['4 古诗三首（山行 / 赠刘景文 / 夜书所见）', '5 铺满金色巴掌的水泥道', '6 秋天的雨', '7* 听听，秋的声音', '习作：写日记', '语文园地二'],
              keypoints: ['背诵古诗《山行》《赠刘景文》《夜书所见》', '积累描写秋天的优美词句，如"五彩缤纷""凉爽""丰收"', '运用比喻、拟人感受秋天的美'] },
            { id: 'c3a3', title: '第三单元 · 童话世界', weeks: 2, lessons: ['8 卖火柴的小女孩', '9 那一定会很好', '10 在牛肚子里旅行', '11* 一块奶酪', '习作：我来编童话', '语文园地三'],
              keypoints: ['感受童话丰富的想象', '了解童话中人物的特点', '尝试自己编童话故事'] },
            { id: 'c3a4', title: '第四单元 · 预测', weeks: 2, lessons: ['12 总也倒不了的老屋', '13* 胡萝卜先生的长胡子', '14* 小狗学叫', '习作：续写故事', '语文园地四'],
              keypoints: ['阅读策略：一边读一边预测', '根据题目、插图、内容里的线索进行预测', '预测之后要继续读，验证或修正自己的预测'] },
            { id: 'c3a5', title: '第五单元 · 留心观察（习作单元）', weeks: 2, lessons: ['15 搭船的鸟', '16 金色的草地', '习作例文：我家的小狗 / 我爱故乡的杨梅', '习作：我们眼中的缤纷世界'],
              keypoints: ['体会作者是怎样留心观察的', '观察时调动多种感官：看、听、闻、摸、尝', '把观察到的写清楚'] },
            { id: 'c3a6', title: '第六单元 · 祖国河山', weeks: 3, lessons: ['17 古诗三首（望天门山 / 饮湖上初晴后雨 / 望洞庭）', '18 富饶的西沙群岛', '19 海滨小城', '20 美丽的小兴安岭', '习作：这儿真美', '语文园地六'],
              keypoints: ['背诵古诗《望天门山》《饮湖上初晴后雨》《望洞庭》', '借助关键语句理解一段话的意思（总分结构）', '感受祖国山河的美丽'] },
            { id: 'c3a7', title: '第七单元 · 我与自然', weeks: 2, lessons: ['21 大自然的声音', '22 父亲、树林和鸟', '23* 带刺的朋友', '习作：我有一个想法', '语文园地七'],
              keypoints: ['感受课文生动的语言，积累喜欢的语句', '大自然有许多美妙的声音：风、水、动物', '学习留心观察大自然'] },
            { id: 'c3a8', title: '第八单元 · 美好品质', weeks: 3, lessons: ['24 司马光', '25 灰雀', '26 手术台就是阵地', '27* 一个粗瓷大碗', '习作：那次玩得真高兴', '语文园地八'],
              keypoints: ['学习第一篇文言文《司马光》，能借助注释理解意思', '体会人物的美好品质：机智、诚实、坚守、无私奉献', '学习复述故事（注：若与手头新版教材个别篇目不同，可在家长端「课本真实目录校准」拍照一键同步）'] }
          ]
        },
        math: {
          name: '数学', edition: '人教版（2024 新版）', verified: false,
          note: '新版三上单元结构依据网络公开目录整理，课时细节以课本为准。',
          units: [
            { id: 'm3a1', title: '第一单元 · 观察物体', weeks: 1, lessons: ['从不同方向观察物体', '根据看到的形状摆小正方体'],
              keypoints: ['从前面、上面、左面（侧面）观察同一个物体，看到的形状可能不同', '能根据看到的图形判断是从哪个方向看到的'] },
            { id: 'm3a2', title: '第二单元 · 混合运算', weeks: 3, lessons: ['同级运算（只有加减或只有乘除）', '两级运算（先乘除后加减）', '含有小括号的运算', '解决问题'],
              keypoints: ['只有加减法或只有乘除法：从左往右依次计算', '既有乘除又有加减：先算乘除，再算加减', '有小括号：先算小括号里面的', '用递等式（脱式）一步一步写出计算过程'] },
            { id: 'm3a3', title: '第三单元 · 毫米、分米和千米', weeks: 2, lessons: ['毫米的认识', '分米的认识', '千米的认识', '估测与解决问题'],
              keypoints: ['1 厘米 = 10 毫米，1 分米 = 10 厘米，1 米 = 10 分米', '1 米 = 100 厘米，1 千米 = 1000 米', '测量较短物体用毫米/厘米，路程用千米'] },
            { id: 'm3a4', title: '综合实践 · 曹冲称象的故事', weeks: 1, lessons: ['曹冲称象的方法', '认识质量单位：克、千克、吨'],
              keypoints: ['等量代换：大象的重量 = 石头的总重量', '1 千克 = 1000 克，1 吨 = 1000 千克'] },
            { id: 'm3a5', title: '第四单元 · 多位数乘一位数', weeks: 4, lessons: ['口算乘法', '笔算乘法（不进位、进位、连续进位）', '因数中间或末尾有 0 的乘法', '估算与解决问题'],
              keypoints: ['笔算乘法：相同数位对齐，从个位乘起', '哪一位上乘得的积满几十，就向前一位进几', '0 乘任何数都得 0', '估算时把多位数看作接近的整十、整百数'] },
            { id: 'm3a6', title: '第五单元 · 线和角', weeks: 2, lessons: ['线段、射线、直线', '角的认识', '直角、锐角、钝角'],
              keypoints: ['线段有 2 个端点，可以量长度；射线有 1 个端点；直线没有端点', '角由一个顶点和两条边组成', '比直角小的角是锐角，比直角大的角是钝角（小于平角）'] },
            { id: 'm3a7', title: '第六单元 · 分数的初步认识', weeks: 3, lessons: ['认识几分之一', '认识几分之几', '分数的大小比较', '简单的分数加减法', '分数的简单应用'],
              keypoints: ['把一个物体平均分成几份，每份是它的几分之一', '分母相同：分子大的分数大', '分子相同（都是1）：分母小的分数大', '同分母分数相加减：分母不变，分子相加减'] },
            { id: 'm3a8', title: '第七单元 · 复习与关联', weeks: 2, lessons: ['数与运算', '图形与几何', '综合复习'],
              keypoints: ['整理本学期学过的知识', '综合运用知识解决问题'] }
          ]
        },
        english: {
          name: '英语', edition: '人教版 PEP（2024 新版）', verified: true,
          note: '单元名称已核对；单词与句型按单元主题整理，个别词以课本 Words in each unit 为准。',
          units: [
            { id: 'e3a1', title: 'Unit 1 Making friends', weeks: 3, lessons: ['Part A 打招呼与自我介绍', 'Part B 怎样做好朋友', 'Part C 项目与拓展阅读', 'Letters Aa–Dd'],
              keypoints: ['问候：Hello! / Hi! / Good morning!', '介绍自己：I\'m Sarah. / My name is ...', '交朋友：Let\'s be friends! / Nice to meet you.', '字母 Aa Bb Cc Dd'] },
            { id: 'e3a2', title: 'Unit 2 Different families', weeks: 3, lessons: ['Part A 介绍家庭成员', 'Part B 不同的家庭', 'Letters Ee–Hh'],
              keypoints: ['家庭成员：father, mother, brother, sister, grandpa, grandma', '介绍：This is my father. / Who\'s that?', '字母 Ee Ff Gg Hh'] },
            { id: 'e3a3', title: 'Unit 3 Amazing animals', weeks: 3, lessons: ['Part A 认识动物', 'Part B 描述动物', 'Letters Ii–Ll'],
              keypoints: ['动物：cat, dog, bird, fish, panda, rabbit, duck, elephant', '询问：What\'s this? It\'s a panda.', '描述：It\'s big / small / cute.'] },
            { id: 'e3a4', title: 'Unit 4 Plants around us', weeks: 3, lessons: ['Part A 身边的植物', 'Part B 水果与植物', 'Letters Mm–Pp'],
              keypoints: ['植物：tree, flower, grass, leaf, seed', '水果：apple, banana, orange, pear', 'I see a tree. / I like flowers.'] },
            { id: 'e3a5', title: 'Unit 5 The colourful world', weeks: 3, lessons: ['Part A 认识颜色', 'Part B 多彩的世界', 'Letters Qq–Tt'],
              keypoints: ['颜色：red, yellow, blue, green, black, white, orange, purple, brown, pink', 'What colour is it? It\'s red.', 'I like blue.'] },
            { id: 'e3a6', title: 'Unit 6 Useful numbers', weeks: 2, lessons: ['Part A 数字 1–10', 'Part B 生活中的数字', 'Letters Uu–Zz'],
              keypoints: ['数字：one, two, three ... ten', 'How many? / How old are you? I\'m nine.', '字母 Uu Vv Ww Xx Yy Zz'] },
            { id: 'e3a7', title: 'Revision 复习单元', weeks: 1, lessons: ['综合复习'], keypoints: ['复习全册单词与句型'] }
          ]
        },
        science: {
          name: '科学', edition: '教科版（浙江统一）', verified: true,
          note: '浙江省湖州市小学科学使用教育科学出版社（教科版）教材。',
          units: [
            { id: 's3a1', title: '第一单元 · 水', weeks: 6, lessons: ['1 水到哪里去了', '2 水沸腾了', '3 水结冰了', '4 冰融化了', '5 水能溶解多少物质', '6 加快溶解', '7 混合与分离', '8 它们发生了什么变化'],
              keypoints: ['水变成水蒸气叫蒸发，水蒸气无色无味透明', '标准大气压下，水在 100℃ 沸腾，在 0℃ 结冰，水结冰后体积变大', '搅拌、加热（用热水）、研碎都能加快物质的溶解', '食盐和沙混合：先溶解、再过滤分出沙、最后蒸发分出食盐'] },
            { id: 's3a2', title: '第二单元 · 空气', weeks: 6, lessons: ['1 感受空气', '2 空气能占据空间吗', '3 压缩空气', '4 空气有质量吗', '5 一袋空气的质量是多少', '6 我们来做“热气球”', '7 风的成因', '8 空气和我们的生活'],
              keypoints: ['空气无色无味、会流动、能占据空间、容易被压缩、有质量', '空气受热体积膨胀变轻会上升（热气球原理）', '冷热空气流动形成了风'] },
            { id: 's3a3', title: '第三单元 · 天气', weeks: 6, lessons: ['1 我们关心天气', '2 认识气温计', '3 测量气温', '4 测量降水量', '5 观测风', '6 观察云', '7 整理我们的天气日历', '8 天气预报是怎样制作出来的'],
              keypoints: ['气温计要放在室外阴凉通风处测量，读数时视线与液柱顶端平齐', '降水量用雨量器测量，单位是毫米（mm）', '风向是指风吹来的方向，风向标箭头指向风吹来的方向', '云主要分为积云、层云、卷云'] }
          ]
        }
      }
    },
    down: {
      label: '三年级下册',
      subjects: {
        chinese: {
          name: '语文', edition: '统编版', verified: false,
          note: '目录依据现行统编版三下整理；修订版可能调整，请对照课本。',
          units: [
            { id: 'c3b1', title: '第一单元 · 可爱的生灵', weeks: 2, lessons: ['1 古诗三首（绝句 / 惠崇春江晚景 / 三衢道中）', '2 燕子', '3 荷花', '4* 昆虫备忘录', '习作：我的植物朋友'],
              keypoints: ['背诵古诗《绝句》《惠崇春江晚景》《三衢道中》', '感受课文优美生动的语言', '学会观察植物，写植物朋友'] },
            { id: 'c3b2', title: '第二单元 · 寓言故事', weeks: 2, lessons: ['5 守株待兔', '6 陶罐和铁罐', '7 鹿角和鹿腿', '8* 池子与河流', '习作：看图画，写一写'],
              keypoints: ['读寓言，明白其中的道理', '《守株待兔》告诉我们不能心存侥幸、不劳而获', '每个人都有长处和短处，要正确看待'] },
            { id: 'c3b3', title: '第三单元 · 传统文化', weeks: 2, lessons: ['9 古诗三首（元日 / 清明 / 九月九日忆山东兄弟）', '10 纸的发明', '11 赵州桥', '12* 一幅名扬中外的画', '综合性学习：中华传统节日'],
              keypoints: ['了解传统节日：春节、清明节、重阳节等', '了解蔡伦改进造纸术', '赵州桥设计合理、坚固美观'] },
            { id: 'c3b4', title: '第四单元 · 观察与发现', weeks: 2, lessons: ['13 花钟', '14 蜜蜂', '15* 小虾', '习作：我做了一项小实验'],
              keypoints: ['借助关键句理解一段话的意思', '学习作者连续细致的观察方法', '不同的花开放的时间不同'] },
            { id: 'c3b5', title: '第五单元 · 想象（习作单元）', weeks: 2, lessons: ['16 宇宙的另一边', '17 我变成了一棵树', '习作：奇妙的想象'],
              keypoints: ['走进想象的世界，感受想象的神奇', '尝试大胆想象，写出奇妙的故事'] },
            { id: 'c3b6', title: '第六单元 · 多彩童年', weeks: 2, lessons: ['18 童年的水墨画', '19 剃头大师', '20* 肥皂泡', '21* 我不能失信', '习作：身边那些有特点的人'],
              keypoints: ['感受童年生活的乐趣', '学习通过事例写出人物的特点', '诚实守信是美好的品质'] },
            { id: 'c3b7', title: '第七单元 · 奇妙的世界', weeks: 2, lessons: ['22 我们奇妙的世界', '23 海底世界', '24* 火烧云', '习作：国宝大熊猫'],
              keypoints: ['了解课文是怎样围绕一个意思把一段话写清楚的', '海底世界景色奇异、物产丰富', '火烧云颜色和形状变化多、变化快'] },
            { id: 'c3b8', title: '第八单元 · 有趣的故事', weeks: 2, lessons: ['25 慢性子裁缝和急性子顾客', '26* 方帽子店', '27 漏', '28* 枣核', '习作：这样想象真有趣'],
              keypoints: ['了解故事的主要内容，学习复述故事', '感受民间故事的趣味'] }
          ]
        },
        math: {
          name: '数学', edition: '人教版', verified: false,
          note: '以下为旧版三下目录（新版三下单元可能有调整，开学拿到新课本后请在此修改）。',
          units: [
            { id: 'm3b1', title: '第一单元 · 位置与方向（一）', weeks: 2, lessons: ['认识东南西北', '认识东北、西北、东南、西南', '简单的路线图'],
              keypoints: ['早晨太阳从东方升起，面向太阳：前东后西、左北右南', '地图通常按"上北下南、左西右东"绘制'] },
            { id: 'm3b2', title: '第二单元 · 除数是一位数的除法', weeks: 3, lessons: ['口算除法', '笔算除法', '商中间或末尾有 0 的除法', '解决问题'],
              keypoints: ['从被除数的高位除起，除到哪一位，商就写在那一位上面', '每次除得的余数要比除数小', '验算：商 × 除数 + 余数 = 被除数'] },
            { id: 'm3b3', title: '第三单元 · 复式统计表', weeks: 1, lessons: ['认识复式统计表', '根据统计表回答问题'],
              keypoints: ['复式统计表能把几组数据合在一张表里，便于比较'] },
            { id: 'm3b4', title: '第四单元 · 两位数乘两位数', weeks: 3, lessons: ['口算乘法', '笔算乘法', '解决问题'],
              keypoints: ['用第二个因数个位上的数去乘第一个因数，再用十位上的数去乘，最后把两次乘得的数加起来', '用十位上的数乘得的数，末位要和十位对齐'] },
            { id: 'm3b5', title: '第五单元 · 面积', weeks: 3, lessons: ['面积和面积单位', '长方形、正方形面积的计算', '面积单位间的进率'],
              keypoints: ['长方形面积 = 长 × 宽，正方形面积 = 边长 × 边长', '1 平方分米 = 100 平方厘米，1 平方米 = 100 平方分米', '周长和面积意义不同，单位也不同'] },
            { id: 'm3b6', title: '第六单元 · 年、月、日', weeks: 2, lessons: ['年、月、日', '24 时计时法', '计算经过的时间'],
              keypoints: ['大月：1、3、5、7、8、10、12 月，每月 31 天；小月：4、6、9、11 月，每月 30 天', '平年 2 月 28 天，闰年 2 月 29 天；平年 365 天，闰年 366 天', '24 时计时法：下午 3 时 = 15 时'] },
            { id: 'm3b7', title: '第七单元 · 小数的初步认识', weeks: 2, lessons: ['认识小数', '简单的小数加减法'],
              keypoints: ['1 元 = 10 角，3 角 = 0.3 元', '比较小数大小：先比整数部分，再比小数部分', '小数加减：小数点对齐'] },
            { id: 'm3b8', title: '第八单元 · 数学广角——搭配', weeks: 1, lessons: ['简单的排列', '简单的组合'],
              keypoints: ['有序思考，做到不重复、不遗漏', '3 件上衣和 2 条裤子有 3 × 2 = 6 种搭配'] }
          ]
        },
        english: {
          name: '英语', edition: '人教版 PEP（2024 新版）', verified: true,
          note: '单元名称已核对；单词与句型按单元主题整理，以课本为准。',
          units: [
            { id: 'e3b1', title: 'Unit 1 Meeting new people', weeks: 3, lessons: ['Part A 认识新朋友', 'Part B 介绍他人'],
              keypoints: ['Where are you from? I\'m from China.', 'This is Amy. She\'s from the UK.', 'he / she 的用法'] },
            { id: 'e3b2', title: 'Unit 2 Expressing yourself', weeks: 3, lessons: ['Part A 表达感受', 'Part B 身体部位'],
              keypoints: ['感受：happy, sad, angry, tired, hungry', '身体部位：head, face, eye, ear, nose, mouth, hand, arm, leg, foot', 'I\'m happy. / Touch your nose.'] },
            { id: 'e3b3', title: 'Unit 3 Learning better', weeks: 3, lessons: ['Part A 学习用品', 'Part B 好的学习习惯'],
              keypoints: ['学习用品：pen, pencil, ruler, eraser, book, bag, crayon', 'I have a ruler. / Do you have a pen?', 'Listen carefully. / Read every day.'] },
            { id: 'e3b4', title: 'Unit 4 Healthy food', weeks: 3, lessons: ['Part A 食物', 'Part B 健康饮食'],
              keypoints: ['食物：rice, noodles, bread, egg, milk, fish, chicken, vegetables, juice, water', 'I\'d like some rice. / Can I have some milk?', 'Eat healthy food.'] },
            { id: 'e3b5', title: 'Unit 5 Old toys', weeks: 3, lessons: ['Part A 玩具', 'Part B 描述玩具'],
              keypoints: ['玩具：ball, doll, car, kite, boat, plane, puzzle', 'Where is my car? It\'s in / on / under the box.', 'It\'s old / new.'] },
            { id: 'e3b6', title: 'Unit 6 Numbers in life', weeks: 2, lessons: ['Part A 数字 11–20', 'Part B 生活中的数字'],
              keypoints: ['eleven, twelve ... twenty', 'How many ... do you have? I have twelve.'] },
            { id: 'e3b7', title: 'Revision · Going to a school fair', weeks: 1, lessons: ['综合复习'], keypoints: ['复习全册单词与句型'] }
          ]
        },
        science: {
          name: '科学', edition: '教科版（浙江统一）', verified: true,
          note: '浙江省湖州市小学科学使用教育科学出版社（教科版）教材。',
          units: [
            { id: 's3b1', title: '第一单元 · 物体的运动', weeks: 6, lessons: ['1 运动和位置', '2 各种各样的运动', '3 直线运动和曲线运动', '4 物体在斜面上运动', '5 比较相同距离内运动的快慢', '6 比较相同时间内运动的快慢', '7 我们的“过山车”', '8 测试“过山车”'],
              keypoints: ['描述位置需要参照物、方向和距离', '物体在斜面上的运动有静止、滑动、滚动，斜面越陡运动越快', '相同距离比时间（用时短的快），相同时间比距离（走得远的快）'] },
            { id: 's3b2', title: '第二单元 · 动物的一生', weeks: 6, lessons: ['1 迎接蚕宝宝的到来', '2 认识其他动物的卵', '3 蚕长大了', '4 蚕变了新模样', '5 茧中钻出了蚕蛾', '6 蚕的一生', '7 动物的繁殖', '8 动物的一生'],
              keypoints: ['蚕的一生经历卵、幼虫、蛹、成虫四个阶段（完全变态）', '蚕蛾属于昆虫，身体分头、胸、腹三部分，有三对足', '动物繁殖方式主要分为卵生和胎生，胎生动物一般用哺乳喂养幼崽'] },
            { id: 's3b3', title: '第三单元 · 太阳、地球和月球', weeks: 6, lessons: ['1 仰望天空', '2 阳光下物体的影子', '3 影子的秘密', '4 月相变化的规律', '5 月球——地球的卫星', '6 地球的形状', '7 地球——水的星球', '8 太阳、月球和地球'],
              keypoints: ['太阳是恒星，地球是行星，月球是地球的天然卫星', '影子形成需要光源、遮挡物和屏；一天中影子长→短→长，正午最短', '农历上半月月相由缺变圆（亮面在右），下半月由圆变缺（亮面在左）', '地球表面海洋约占 71%，陆地约占 29%'] }
          ]
        }
      }
    }
  },
  // 官方免费电子课本入口（国家中小学智慧教育平台，需要浏览器打开）
  officialLinks: {
    platform: 'https://basic.smartedu.cn/tchMaterial',
    pep: 'https://www.pep.com.cn/'
  },
  subjectOrder: ['chinese', 'math', 'english', 'science'],
  subjectIcon: { chinese: '📖', math: '🔢', english: '🔤', science: '🔬' }
};
