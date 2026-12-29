/*
 * 英语全考卷超级扩容库 Vol.2（3~6 年级 × 全出版社 × 单选/判断/填空/阅读理解/听力理解）
 */
(function () {
  window.MEGA_EXAM_ITEMS = window.MEGA_EXAM_ITEMS || [];
  function Q(pub, minG, maxG, q, o, ansIdx, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'english', pub:pub, minG:minG, maxG:maxG, t:'c', kind:'mcq', q:q, o:o, a:o[ansIdx], e:e, source:src });
  }
  function F(pub, minG, maxG, q, a, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'english', pub:pub, minG:minG, maxG:maxG, t:'i', kind:'fill', q:q, a:Array.isArray(a)?a:[a], e:e, source:src });
  }
  function R(pub, minG, maxG, passage, q, o, ansIdx, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'english', pub:pub, minG:minG, maxG:maxG, t:'c', kind:'reading', passage:passage, q:q, o:o, a:o[ansIdx], e:e, source:src });
  }
  function L(pub, minG, maxG, txt, q, o, ansIdx, e, src) {
    window.MEGA_EXAM_ITEMS.push({ sub:'english', pub:pub, minG:minG, maxG:maxG, t:'c', kind:'listening', listen:txt, listenLang:'en-US', tts:txt, q:q, o:o, a:o[ansIdx], e:e, source:src });
  }

  // ===== 三年级英语 =====
  Q('pep',3,3,'— Who is that woman? — ___ is my mother.',['She','He','It','They'],0,'woman 是女性，代词用 She。','53天天练');
  Q('pep',3,3,'— Do you like pears? — Yes, I ___.',['do','am','is','can'],0,'Do you ...? 的肯定回答是 Yes, I do.','同步期末卷');
  Q('pep',3,3,'Look at the giraffe! It is so ___.',['tall','short','small','thin'],0,'长颈鹿（giraffe）的典型特征是高（tall）。','黄冈小状元');
  Q('wys',3,3,'— What\'s this? — It\'s ___ English book.',['an','a','two','are'],0,'English 以元音音素开头，用不定冠词 an。','外研社同步卷');
  Q('sjb',3,3,'— Goodbye, Miss Li. — ___, Liu Tao.',['Goodbye','Good morning','Hello','Nice to meet you'],0,'道别时互说 Goodbye。','译林同步卷');
  Q('jj',3,3,'I have two ___ and one nose.',['eyes','eye','an eye','a eye'],0,'two 后接可数名词复数 eyes。','冀教同步卷');
  F('pep',3,3,'写出英文数字：three + five = (  ).','eight','3 + 5 = 8 (eight)。','53天天练');
  F('wys',3,3,'用 is / are 填空：This (  ) my father.','is','This 是单数指示代词，配 is。','外研社同步卷');
  F('sjb',3,3,'根据中文写单词：红色的英语是 (  ).','red','红色 = red。','译林同步卷');

  // ===== 四年级英语 =====
  Q('pep',4,4,'— Let\'s clean the classroom! — ___!',['OK','Thank you','Goodbye','Excuse me'],0,'响应 Let\'s ... 的建议常用 OK! / Good idea!','同步期末卷');
  Q('pep',4,4,'— Is she in the study? — No, she ___. She is in the kitchen.',['isn\'t','is','aren\'t','doesn\'t'],0,'Is she ...? 否定回答 No, she isn\'t.','53天天练');
  Q('pep',4,4,'What would you like ___ dinner?',['for','to','in','at'],0,'一日三餐前用介词 for（for breakfast / lunch / dinner）。','黄冈小状元');
  Q('wys',4,4,'Can you jump high? Yes, I ___.',['can','do','am','is'],0,'Can you ...? 肯定回答 Yes, I can.','外研社期末卷');
  Q('sjb',4,4,'— How many ___ do you have? — I have twelve.',['mangoes','mango','a mango','milks'],0,'How many 接复数，mango 的复数是 mangoes。','译林期末卷');
  Q('jj',4,4,'Let\'s go to the ___ to buy some new clothes.',['clothes shop','hospital','zoo','park'],0,'买新衣服去服装店（clothes shop）。','冀教期末卷');
  F('pep',4,4,'用介词填空：The picture is (  ) the wall.','on','挂在墙上用介词 on（on the wall）。','53天天练');
  F('wys',4,4,'用动词-ing 填空：Lingling is (  ) (swim) in the pool.','swimming','swim 属于重读闭音节，双写 m 加 ing：swimming。','外研社期末卷');
  F('jj',4,4,'根据中文写单词：图书馆的英语是 (  ).','library','图书馆 = library。','冀教同步卷');

  // ===== 五年级英语 =====
  Q('pep',5,5,'— Which season do you like best? — ___. I can make a snowman.',['Winter','Summer','Spring','Autumn'],0,'堆雪人（make a snowman）是在冬天（Winter）。','黄冈小状元');
  Q('pep',5,5,'Tree Planting Day is in ___.',['March','January','June','October'],0,'植树节是 3 月 12 日，在三月（March）。','53天天练');
  Q('pep',5,5,'— Are these books yours? — Yes, they are ___.',['mine','my','me','I'],0,'空后无名词，用名词性物主代词 mine（= my books）。','名校期末真题');
  Q('wys',5,5,'There ___ some milk in the glass.',['is','are','am','be'],0,'milk 是不可数名词，There be 句型中用单数 is。','外研社期末卷');
  Q('sjb',5,5,'— What does your father do? — He is a ___. He drives a bus.',['driver','teacher','doctor','cook'],0,'开公交车的是司机（driver）。','译林期末卷');
  Q('jj',5,5,'Beijing is the capital city ___ China.',['of','in','on','at'],0,'……的首都：the capital city of ...','冀教期末卷');
  F('pep',5,5,'写出序数词：one → first, two → (  ).','second','第二是 second。','53天天练');
  F('sjb',5,5,'用三单填空：He often (  ) (watch) TV on Sundays.','watches','以 ch 结尾的动词三单加 es：watches。','译林期末卷');
  F('general',5,5,'用介词填空：My birthday is (  ) May 1st.','on','具体到某一天前面用介词 on（on May 1st）。','黄冈名卷');

  // ===== 六年级英语 =====
  Q('pep',6,6,'— How ___ are you? — I am 1.62 metres.',['tall','heavy','old','long'],0,'回答身高 1.62 米，提问用 How tall。','53天天练');
  Q('pep',6,6,'My brother is two years ___ than me.',['older','old','oldest','more old'],0,'句中有 than，用比较级 older。','黄冈小状元');
  Q('pep',6,6,'Did you ___ a film last night?',['see','saw','sees','seeing'],0,'助动词 Did 后面必须恢复动词原形 see！','名校期末真题');
  Q('wys',6,6,'He is playing the suona, ___ the phone rings.',['but','and','or','so'],0,'外研社核心句型：正在做某事，突然另一件事打断，用连词 but。','外研社期末卷');
  Q('sjb',6,6,'To keep safe, we must wait for the ___ light before crossing the road.',['green','red','yellow','blue'],0,'绿灯行（green light），红灯停。','译林期末卷');
  Q('jj',6,6,'Before breakfast, Li Ming always ___ his teeth.',['brushes','brush','brushed','brushing'],0,'always 提示一般现在时，三单 Li Ming 配 brushes。','冀教期末卷');
  F('pep',6,6,'用过去式填空：Yesterday I (  ) (buy) a gift for my mom.','bought','buy 的不规则过去式是 bought。','实验班提优');
  F('wys',6,6,'用名词复数填空：There are many (  ) (box) on the floor.','boxes','以 x 结尾的名词复数加 es：boxes。','外研社期末卷');
  F('general',6,6,'用动词原形填空：We are going to (  ) (visit) the museum tomorrow.','visit','be going to 后接动词原形 visit。','名校期末真题');

  // ===== 新增 6 篇英语短文阅读理解（3~6 年级） =====
  var er1 = 'Hi! I am Ben. Look at my schoolbag. It is blue and big. What is in it? There are two storybooks, a maths book, an English book and a black pencil box. In the pencil box, I have three pencils, a ruler and an eraser.';
  R('pep',3,4,er1,'What colour is Ben\'s schoolbag?',['Blue.','Black.','Red.','Green.'],0,'文中原句：It is blue and big.','53天天练');
  R('pep',3,4,er1,'How many pencils are there in Ben\'s pencil box?',['Three.','Two.','One.','Four.'],0,'文中原句：I have three pencils.','53天天练');

  var er2 = 'My name is Lily. I love animals. On my uncle\'s farm, there are many cute animals. There are ten ducks, six sheep, four cows and two horses. The ducks are swimming in the pond. The sheep are eating green grass. I often help my uncle feed the ducks.';
  R('wys',4,5,er2,'Where are the animals?',['On Lily\'s uncle\'s farm.','In a city zoo.','At Lily\'s school.','In a big park.'],0,'文中原句：On my uncle\'s farm.','外研社期末卷');
  R('sjb',4,5,er2,'What are the sheep doing?',['They are eating green grass.','They are swimming in the pond.','They are running.','They are sleeping.'],0,'文中原句：The sheep are eating green grass.','译林期末卷');

  var er3 = 'There are four seasons in a year: spring, summer, autumn and winter. Spring is warm and green. Flowers bloom everywhere. Summer is hot and sunny. We can eat ice cream and swim. Autumn is cool and golden. Farmers are busy harvesting crops. Winter is cold and snowy. Children love making snowmen.';
  R('jj',4,6,er3,'Which season is cool and golden?',['Autumn.','Spring.','Summer.','Winter.'],0,'文中原句：Autumn is cool and golden.','冀教期末卷');
  R('general',4,6,er3,'What can we do in summer according to the passage?',['Eat ice cream and swim.','Make snowmen.','Harvest crops.','Plant trees only.'],0,'文中原句：We can eat ice cream and swim.','黄冈小状元');

  var er4 = 'Last Saturday was Sarah\'s twelfth birthday. Her parents had a big party for her at home. Her friends came and brought many gifts. Sarah\'s mother made a delicious chocolate cake. They sang the birthday song, ate the cake and played interesting games. Everyone had a wonderful time.';
  R('pep',5,6,er4,'How old was Sarah last Saturday?',['12 years old.','11 years old.','10 years old.','13 years old.'],0,'twelfth birthday 表示 12 岁生日。','名校期末真题');
  R('pep',5,6,er4,'Who made the chocolate cake?',['Sarah\'s mother.','Sarah\'s father.','Sarah\'s friends.','Sarah herself.'],0,'文中原句：Sarah\'s mother made a delicious chocolate cake.','实验班提优');

  // ===== 新增 10 道英语听力理解题（3~6 年级） =====
  L('pep',3,4,'Hello! I am Chen Jie. I would like some bread and milk for breakfast.','en-US','🔊 听录音，Chen Jie 早饭想吃什么？',['面包和牛奶','鸡蛋和面条','米饭和鱼','汉堡和果汁'],0,'录音原文：bread and milk for breakfast.','53天天练');
  L('wys',3,4,'Happy birthday, Sam! Here is your present. It is a blue toy car!','en-US','🔊 听录音，Sam 收到的生日礼物是什么？',['蓝色玩具小汽车','红色风筝','黄色足球','绿色书包'],0,'录音原文：It is a blue toy car!','外研社同步卷');
  L('sjb',3,4,'Look at my new jacket. It is brown and very nice.','en-US','🔊 听录音，这件新夹克是什么颜色的？',['棕色 (brown)','黑色 (black)','白色 (white)','黄色 (yellow)'],0,'录音原文：It is brown and very nice.','译林同步卷');
  L('pep',4,5,'It is 7:30 in the morning. Hurry up, John! It is time to go to school.','en-US','🔊 听录音，现在是几点，John 该去做什么了？',['7:30，该去上学了','7:00，该吃晚饭了','8:30，该睡觉了','6:30，该起床了'],0,'录音原文：It is 7:30 ... time to go to school.','黄冈小状元');
  L('jj',4,5,'My father is a farmer. He works on a big farm and grows vegetables.','en-US','🔊 听录音，爸爸的职业是什么？',['农民 (farmer)','医生 (doctor)','厨师 (cook)','司机 (driver)'],0,'录音原文：My father is a farmer.','冀教期末卷');
  L('pep',5,6,'Usually I go to school by bike, because it is good exercise. Sometimes I walk.','en-US','🔊 听录音，说话人通常怎么去上学？',['骑自行车 (by bike)','乘地铁 (by subway)','坐小汽车 (by car)','乘公交车 (by bus)'],0,'录音原文：Usually I go to school by bike.','名校期末真题');
  L('wys',5,6,'Daming is going to study Physics and Chemistry in middle school this September.','en-US','🔊 听录音，大明今年九月升入中学后要学习哪两门新学科？',['物理和化学','美术和音乐','体育和语文','历史和地理'],0,'录音原文：Physics（物理）and Chemistry（化学）。','外研社期末卷');
  L('sjb',5,6,'Don\'t throw rubbish on the ground. We should put it in the bin to keep our city clean.','en-US','🔊 听录音，我们应该把垃圾放在哪里？',['垃圾桶里 (in the bin)','地上','书桌里','河里'],0,'录音原文：put it in the bin.','译林期末卷');
  L('general',4,6,'What is your hobby, Lily? I like collecting stamps and playing the piano.','en-US','🔊 听对话，Lily 的爱好是什么？',['集邮和弹钢琴','画画和游泳','踢足球和唱歌','看电视和跑步'],0,'录音原文：collecting stamps（集邮）and playing the piano（弹钢琴）。','黄冈名卷');
  L('general',5,6,'Excuse me, how can I get to the post office? Go straight for five minutes, and it is on your right.','en-US','🔊 听指路对话，邮局在说话人的哪一边？',['右手边 (on your right)','左手边 (on your left)','正后方','正对面'],0,'录音原文：it is on your right.','实验班提优');
})();
