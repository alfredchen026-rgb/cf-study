/*
 * 小学 1~6 年级【阅读理解】专项大题库（语文短文阅读 + 英语短文阅读）
 * 每道题自带完整 passage 短文 + 严格年级区间 minG~maxG + 出版社标签 + 教辅来源
 */
(function () {
  window.MEGA_EXAM_ITEMS = window.MEGA_EXAM_ITEMS || [];
  function addRead(sub, pub, minG, maxG, passage, q, opts, ansIdx, e, source) {
    window.MEGA_EXAM_ITEMS.push({
      sub: sub, pub: pub, minG: minG, maxG: maxG,
      t: 'c', kind: 'reading', passage: passage, q: q, o: opts, a: opts[ansIdx], e: e, source: source || '阅读理解专练'
    });
  }

  // ==================== 语文阅读理解（1~6 年级） ====================
  var pCh1 = '春天来了，冰雪融化了，小草从泥土里探出嫩绿的小脑袋。柳树垂下长长的绿丝绦，在微风中轻轻摇摆。小燕子从南方飞回来了，叽叽喳喳地唱着欢快的歌，好像在说：“春天真美呀！”';
  addRead('chinese','pep',1,2,pCh1,'短文中“小草从泥土里探出嫩绿的小脑袋”运用了什么修辞手法？',['拟人','比喻','夸张','反问'],0,'“探出小脑袋”赋予小草人的动作，是拟人手法。','53天天练');
  addRead('chinese','pep',1,2,pCh1,'根据短文内容，是谁从南方飞回来唱歌了？',['小燕子','小黄鹂','布谷鸟','大雁'],0,'短文明确写道“小燕子从南方飞回来了”。','53天天练');

  var pCh2 = '秋天的雨，有一盒五彩缤纷的颜料。你看，它把黄色给了银杏树，黄黄的叶子像一把把小扇子，扇哪扇哪，扇走了夏天的炎热。它把红色给了枫树，红红的枫叶像一枚枚邮票，飘哇飘哇，邮来了秋天的凉爽。';
  addRead('chinese','pep',3,3,pCh2,'选段是围绕哪一句话（中心句）来写的？',['秋天的雨，有一盒五彩缤纷的颜料。','黄黄的叶子像一把把小扇子。','红红的枫叶像一枚枚邮票。','它把黄色给了银杏树。'],0,'第一句总起全段，后面用银杏叶和枫叶的颜色具体印证“五彩缤纷”。','黄冈小状元');
  addRead('chinese','pep',3,3,pCh2,'作者把银杏树的叶子和枫树的叶子分别比作什么？',['小扇子和邮票','小船和蝴蝶','棉花和星星','钥匙和灯笼'],0,'文中清晰写出：银杏叶像“小扇子”，枫叶像“邮票”。','黄冈小状元');
  addRead('chinese','pep',3,3,pCh2,'结合选段内容，“五彩缤纷”的意思最接近哪一项？',['颜色非常繁多而艳丽','只有五种颜色','颜色非常暗淡','味道很香甜'],0,'从黄色银杏、红色枫叶等可知，“五彩缤纷”形容色彩绚丽繁多。','名校期末真题');

  var pCh3 = '西沙群岛一带海水五光十色，瑰丽无比：有深蓝的，淡青的，浅绿的，杏黄的。一块块，一条条，相互交错着。因为海底高低不平，有山崖，有峡谷，海水有深有浅，从海面看，色彩就不同了。';
  addRead('chinese','pep',3,4,pCh3,'西沙群岛一带的海水为什么会呈现不同的颜色？',['因为海底高低不平，海水有深有浅','因为水里有很多彩色颜料','因为天空颜色一直在变','因为海里有很多鱼'],0,'文末用“因为……”直接交代了因果关系：海底高低不平，海水深浅不一。','53天天练');
  addRead('chinese','pep',3,4,pCh3,'选段主要写出了西沙群岛海水的什么特点？',['五光十色、瑰丽无比','风平浪静','十分冰冷','非常浑浊'],0,'开头第一句直接点明海水“五光十色，瑰丽无比”的特点。','同步期末卷');

  var pCh4 = '午后一点左右，从远处传来隆隆的响声，好像闷雷滚动。顿时人声鼎沸，有人告诉我们，潮来了！过了一会儿，响声越来越大，只见东边水天相接的地方出现了一条白线，人群又沸腾起来。那条白线很快地向我们移来，逐渐拉长，变粗，横贯江面。';
  addRead('chinese','pep',4,4,pCh4,'选段是按照什么顺序来描写钱塘江大潮的？',['由远及近的时间与空间顺序','从上到下的顺序','从里到外的顺序','总分总顺序'],0,'从“远处闷雷”→“水天相接一条白线”→“很快移来、拉长变粗”，是典型的由远及近。','黄冈小状元');
  addRead('chinese','pep',4,4,pCh4,'“顿时人声鼎沸”一句写出了观潮人群怎样的场面？',['人群喧闹沸腾、非常激动','人群鸦雀无声','人群全都散开了','人群感到害怕'],0,'“人声鼎沸”形容人声喧闹嘈杂，像锅里烧开的水一样沸腾。','名校期末真题');

  var pCh5 = '父亲说：“花生的好处很多，有一样最可贵。它的果实埋在地里，不像桃子、石榴、苹果那样，把鲜红嫩绿的果实高高地挂在枝上，使人一见就生爱慕之心。你们看它矮矮地长在地上，等到成熟了，也不能立刻分辨出来它有没有果实，必须挖起来才知道。”';
  addRead('chinese','pep',5,5,pCh5,'父亲把花生和桃子、石榴、苹果作对比，是为了突出花生的什么品质？',['朴实无华、默默奉献、不炫耀自己','味道比水果更甜','价格更便宜','长得更高大'],0,'通过对比，赞美花生把果实埋在土里、不图虚名、默默奉献的可贵品格。','实验班提优');
  addRead('chinese','pep',5,5,pCh5,'《落花生》一文运用了哪种经典的写作手法？',['借物喻人','首尾倒叙','夸张讽刺','纯景物描写'],0,'借花生的特点比喻要做“有用的人，不要做只讲体面而对别人没有好处的人”。','黄冈名卷');

  var pCh6 = '燕子去了，有再来的时候；杨柳枯了，有再青的时候；桃花谢了，有再开的时候。但是，聪明的，你告诉我，我们的日子为什么一去不复返呢？——是有人偷了他们吧：那是谁？又藏在何处呢？';
  addRead('chinese','pep',6,6,pCh6,'选段开头连用三个结构相似的句子（燕子、杨柳、桃花），运用了什么修辞手法，有何作用？',['排比与对比，反衬时间一去不复返','比喻，描写春天美景','拟人，表达对春天的喜爱','夸张，形容植物生长快'],0,'用自然界周而复始的景物，反衬人类时光一去不复返的紧迫与惋惜。','实验班提优');
  addRead('chinese','pep',6,6,pCh6,'这段文字出自现代著名散文家朱自清的哪篇名作？',['《匆匆》','《背影》','《春》','《荷塘月色》'],0,'出自朱自清散文《匆匆》，抒发对时光飞逝的感叹。','名校期末真题');

  var pCh7 = '松鼠是一种漂亮的小动物，乖巧，驯良，很讨人喜欢。它们面容清秀，眼睛闪闪发光，身体矫健，四肢轻快。玲珑的小面孔，衬上一条帽缨形的美丽尾巴，显得格外漂亮。';
  addRead('chinese','bsd',3,5,pCh7,'选段从哪几个方面描写了松鼠的外形特点？',['面容、眼睛、身体、四肢和尾巴','叫声和食物','冬眠和筑巢','奔跑速度和体重'],0,'文中依次描写了面容、眼睛、身体、四肢以及帽缨形的尾巴。','北师大期末卷');
  addRead('chinese','sjb',3,5,pCh7,'选段第一句在全文或本段中起到了什么作用？',['总起全段，概括松鼠漂亮、乖巧、驯良的特点','承上启下','总结全文','设置悬念'],0,'首句总领全段，后面的具体描写都围绕“漂亮、讨人喜欢”展开。','苏教期末卷');

  var pCh8 = '竹子虽然没有牡丹那样雍容华贵，也没有桂花那样十里飘香，但它四季常青，中空有节，宁折不弯。不管狂风暴雨怎样吹打，它始终挺直腰杆，傲然挺立。';
  addRead('chinese','jj',4,6,pCh8,'短文赞美了竹子怎样的精神品格？',['虚心有节、刚正不阿、不畏艰难','色彩艳丽、香气扑鼻','娇嫩柔弱','只怕风雨'],0,'“中空有节”象征虚心有气节，“宁折不弯”象征坚韧刚直。','冀教期末卷');
  addRead('chinese','general',3,5,pCh8,'文中提到牡丹和桂花，主要是为了运用什么手法来衬托竹子？',['对比衬托，突出竹子朴实坚韧的内在美','说明竹子不如牡丹好看','介绍三种植物的价格','说明作者不喜欢桂花'],0,'用牡丹的华贵、桂花的香气作对比，反衬竹子不慕虚华、坚贞不屈的高尚品格。','黄冈名卷');

  // ==================== 英语短文阅读理解（3~6 年级） ====================
  var pEn1 = 'Hello! My name is Lucy. I am nine years old. I have a cute cat. Its name is Mimi. Mimi is white and yellow. It has two big green eyes and a long tail. It likes fish very much. We often play together after school.';
  addRead('english','pep',3,4,pEn1,'How old is Lucy?',['Nine years old.','Eight years old.','Ten years old.','Seven years old.'],0,'文中原句：I am nine years old.','53天天练');
  addRead('english','pep',3,4,pEn1,'What colour is Mimi the cat?',['White and yellow.','Black and white.','Brown and red.','Only green.'],0,'文中原句：Mimi is white and yellow.','53天天练');
  addRead('english','wys',3,4,pEn1,'What does Mimi like to eat?',['Fish.','Apples.','Bread.','Noodles.'],0,'文中原句：It likes fish very much.','外研社期末卷');

  var pEn2 = 'Today is Sunday. It is sunny and warm. Mike and his family go to the zoo. They see many animals there. Look! The elephants are drinking water near the river. Two monkeys are climbing the tree. A cute panda is eating bamboo. Mike takes many photos. Everyone is very happy.';
  addRead('english','pep',4,5,pEn2,'What is the weather like today?',['Sunny and warm.','Rainy and cold.','Windy and cool.','Snowy.'],0,'文中原句：It is sunny and warm.','黄冈小状元');
  addRead('english','sjb',4,5,pEn2,'What are the monkeys doing?',['They are climbing the tree.','They are drinking water.','They are eating bamboo.','They are sleeping.'],0,'文中原句：Two monkeys are climbing the tree.','译林期末卷');
  addRead('english','jj',4,5,pEn2,'Where do Mike and his family go on Sunday?',['To the zoo.','To the school.','To the library.','To the cinema.'],0,'文中原句：Mike and his family go to the zoo.','冀教期末卷');

  var pEn3 = 'Tom is a 12-year-old boy. He is an English boy, but now he lives in Beijing with his parents because his father works here. Tom studies in a primary school from Monday to Friday. He likes sports very much. He can play football, basketball and ping-pong. Tomorrow is Saturday. In the morning, he is going to visit the Great Wall with his family. In the afternoon, he is going to read books in the library.';
  addRead('english','pep',5,6,pEn3,'Why does Tom live in Beijing now?',['Because his father works here.','Because he was born in Beijing.','Because he likes Beijing food only.','Because he doesn\'t like England.'],0,'文中原句：because his father works here.','名校期末真题');
  addRead('english','wys',5,6,pEn3,'What is Tom going to do on Saturday afternoon?',['Read books in the library.','Visit the Great Wall.','Go to school.','Play football at home.'],0,'文中原句：In the afternoon, he is going to read books in the library.','外研社期末卷');
  addRead('english','sjb',5,6,pEn3,'Which statement is TRUE (正确的) according to the passage?',['Tom is from England and loves sports.','Tom is an American boy.','Tom goes to school on Saturday.','Tom can\'t play ping-pong.'],0,'Tom 是英国男孩（English boy），喜欢运动，周六不上学。','实验班提优');

  var pEn4 = 'Hello, I am Sarah. I live in a new house. There is a big living room, a nice kitchen and three bedrooms. My bedroom is small, but it is clean and tidy. There is a desk, a bed and a clock in my room. On the desk, there are some storybooks and a computer. I love reading in my room.';
  addRead('english','general',4,6,pEn4,'How many bedrooms are there in Sarah\'s new house?',['Three.','Two.','One.','Four.'],0,'文中原句：three bedrooms.','黄冈名卷');
  addRead('english','general',4,6,pEn4,'What is on Sarah\'s desk?',['Some storybooks and a computer.','A bed and a clock.','A TV and a sofa.','Some apples and milk.'],0,'文中原句：On the desk, there are some storybooks and a computer.','53天天练');
})();
