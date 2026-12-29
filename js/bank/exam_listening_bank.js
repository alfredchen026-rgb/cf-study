/*
 * 小学 1~6 年级【听力理解】专项大题库（英语听力对话/独白/听选答语 + 语文古诗/字词听辨）
 * 每道题自带 listen 朗读文本 + listenLang ('en-US' / 'zh-CN')，学生端点击「🔊 听一听 / 🐢 慢速」直接播放！
 */
(function () {
  window.MEGA_EXAM_ITEMS = window.MEGA_EXAM_ITEMS || [];
  function addListen(sub, pub, minG, maxG, listenText, lang, q, opts, ansIdx, e, source) {
    window.MEGA_EXAM_ITEMS.push({
      sub: sub, pub: pub, minG: minG, maxG: maxG,
      t: 'c', kind: 'listening', listen: listenText, listenLang: lang, tts: lang === 'en-US' ? listenText : null,
      q: q, o: opts, a: opts[ansIdx], e: e, source: source || '期末听力专练'
    });
  }

  // ==================== 英语听力理解（3~6 年级，全出版社） ====================
  addListen('english','pep',3,3,'Good morning, Sarah! How are you?','en-US','🔊 听录音，选出最恰当的答语：',['Fine, thank you!','Goodbye!','My name is John.','I am nine.'],0,'录音问“早上好，你好吗？”，应回答 Fine, thank you!','53天天练');
  addListen('english','pep',3,3,'Show me your red ruler and blue pencil.','en-US','🔊 听录音，小朋友需要拿出哪两样文具？',['红色尺子和蓝色铅笔','蓝色尺子和红色橡皮','绿色书包和黄色蜡笔','红色铅笔和白色纸'],0,'录音原文：red ruler（红色尺子）and blue pencil（蓝色铅笔）。','黄冈小状元');
  addListen('english','pep',3,4,'Look at that panda! It is black and white. It is so cute.','en-US','🔊 听录音，录音中描述的是哪种动物？',['熊猫 (panda)','大象 (elephant)','老虎 (tiger)','猴子 (monkey)'],0,'录音原文提到了 panda，颜色是 black and white（黑白相间）。','同步期末卷');
  addListen('english','wys',3,4,'Hello, I am Daming. I am ten years old. I have a yellow dog.','en-US','🔊 听录音，Daming 今年几岁了？',['10 岁','8 岁','9 岁','12 岁'],0,'录音原文：I am ten years old.（我十岁了）。','外研社期末卷');
  addListen('english','wys',3,4,'Point to the door, please! Now open the window.','en-US','🔊 听录音，指令最后要求打开什么？',['窗户 (window)','门 (door)','书本 (book)','文具盒 (pencil box)'],0,'录音原文最后一句：Now open the window.（现在打开窗户）。','外研社同步卷');
  addListen('english','sjb',3,4,'Would you like a hot dog? No, thank you. I would like an ice cream.','en-US','🔊 听录音，说话人想要吃什么？',['冰淇淋 (ice cream)','热狗 (hot dog)','蛋糕 (cake)','苹果派 (pie)'],0,'录音回答：No, thank you. I would like an ice cream.','译林同步卷');
  addListen('english','jj',3,4,'My favourite colour is green. I like apples and bananas.','en-US','🔊 听录音，说话人最喜欢的颜色是什么？',['绿色 (green)','红色 (red)','黄色 (yellow)','蓝色 (blue)'],0,'录音原文：My favourite colour is green.','冀教同步卷');

  addListen('english','pep',4,5,'What day is it today, Mike? It is Wednesday. We have PE and computer class.','en-US','🔊 听对话，今天是星期几？',['星期三 (Wednesday)','星期二 (Tuesday)','星期四 (Thursday)','星期五 (Friday)'],0,'对话原文：It is Wednesday.（今天是星期三）。','黄冈名卷');
  addListen('english','pep',4,5,'What can you do, Amy? I can play the pipa. John can play basketball.','en-US','🔊 听对话，John 会做什么运动？',['打篮球 (play basketball)','弹琵琶 (play the pipa)','游泳 (swim)','踢足球 (play football)'],0,'录音原文：John can play basketball.','名校期末真题');
  addListen('english','pep',4,5,'Where are my keys? Are they on the table? No, they are near the phone.','en-US','🔊 听对话，钥匙现在在哪里？',['在电话旁边 (near the phone)','在桌子上 (on the table)','在书包里 (in the bag)','在门后面 (behind the door)'],0,'录音原文：No, they are near the phone.','53天天练');
  addListen('english','wys',4,6,'Tomorrow is Sunday. Sam is going to visit the zoo with his sister by bus.','en-US','🔊 听录音，Sam 明天打算乘什么交通工具去动物园？',['公交车 (by bus)','自行车 (by bike)','步行 (on foot)','火车 (by train)'],0,'录音原文：visit the zoo with his sister by bus.','外研社期末卷');
  addListen('english','sjb',4,6,'What time do you get up, Liu Tao? I usually get up at six thirty in the morning.','en-US','🔊 听对话，刘涛通常早上几点起床？',['6:30','6:00','7:00','7:30'],0,'录音原文：at six thirty in the morning（早上六点半）。','译林期末卷');
  addListen('english','jj',4,6,'How is the weather in Shijiazhuang today? It is windy and cool. Put on your coat.','en-US','🔊 听对话，今天石家庄的天气怎么样？',['多风且凉爽 (windy and cool)','晴朗炎热 (sunny and hot)','下雪寒冷 (snowy and cold)','下大雨 (rainy)'],0,'录音原文：It is windy and cool.','冀教期末卷');

  addListen('english','pep',5,6,'Excuse me, where is the science museum? Go straight and turn left at the bookstore.','en-US','🔊 听指路对话，去科学博物馆应该在书店怎么转弯？',['向左转 (turn left)','向右转 (turn right)','直走不转弯','往回走'],0,'录音原文：Go straight and turn left at the bookstore.','实验班提优');
  addListen('english','pep',5,6,'What did you do last weekend, Wu Binbin? I stayed at home and washed my clothes.','en-US','🔊 听对话，吴彬彬上周末做了什么？',['待在家里洗衣服','去公园放风筝','去图书馆看书','去爬山'],0,'录音原文：I stayed at home and washed my clothes.','名校期末真题');
  addListen('english','general',5,6,'My mother is a teacher. She goes to work by subway every day because her school is far.','en-US','🔊 听独白，妈妈的职业和上班方式分别是？',['老师，乘地铁上班','医生，开车上班','护士，步行上班','警察，骑车上班'],0,'录音原文：a teacher ... goes to work by subway.','黄冈名卷');

  // ==================== 语文听力 / 听辨专项（1~6 年级） ====================
  addListen('chinese','pep',1,2,'鹅，鹅，鹅，曲项向天歌。白毛浮绿水，红掌拨清波。','zh-CN','🔊 听古诗朗读，这首诗的题目是哪一首？',['《咏鹅》','《画》','《静夜思》','《春晓》'],0,'这是唐代骆宾王七岁时写下的名作《咏鹅》。','同步听力卷');
  addListen('chinese','pep',2,3,'听写词语：穿戴整齐、引人注目、一本正经。','zh-CN','🔊 听词语朗读，下面哪一组书写完全没有错别字？',['穿戴整齐、引人注目、一本正经','穿带整齐、引人注目、一本正经','穿戴整齐、引人住目、一本正经','穿戴整齐、引人注目、一本政经'],0,'“穿戴”用“戴”，“注目”是目光专注，“正经”是“正”。','黄冈小状元');
  addListen('chinese','pep',3,4,'听古诗：远上寒山石径斜，白云生处有人家。','zh-CN','🔊 听这句古诗，它的后两句是什么？',['停车坐爱枫林晚，霜叶红于二月花。','一年好景君须记，最是橙黄橘绿时。','萧萧梧叶送寒声，江上秋风动客情。','两岸青山相对出，孤帆一片日边来。'],0,'出自唐代杜牧《山行》。','53天天练');
  addListen('chinese','general',4,6,'听成语故事线索：战国时期，有个人在船上掉了宝剑，他在船舷上刻了一个记号，等船靠岸后再下水找剑。','zh-CN','🔊 听故事描述，这说的是哪个成语？',['刻舟求剑','画蛇添足','掩耳盗铃','守株待兔'],0,'“刻舟求剑”比喻拘泥成法、不知变通。','名校期末真题');
})();
