/*
 * 小学 1~6 年级英语多出版社 + 黄冈小状元 / 53天天练 / 期末真题大题库
 * 覆盖：人教PEP (pep) / 外研社版 (wys) / 译林苏教版 (sjb) / 冀教版 (jj) / 全国通用 (general)
 * 每条格式：[pubCode, minG, maxG, q, options[], ansIdx, explain, sourceTag]
 */
(function () {
  window.MEGA_BANK_EXTRA = window.MEGA_BANK_EXTRA || { chinese: [], math: [], english: [], science: [] };
  var EN = [
    // ===== 人教 PEP 版 (pep) =====
    ['pep',3,4,'— Look! I have ___ elephant. — Wow, it is so big!',['an','a','the','/'],0,'elephant 以元音音素 /e/ 开头，表示“一头”要用 an。','黄冈小状元'],
    ['pep',3,4,'— ___ is your name? — My name is John.',['What','How','Where','Who'],0,'询问姓名用固定句型 What is your name?','53天天练'],
    ['pep',3,4,'— How are you? — ___, thank you.',['Fine','Nine','Five','Hello'],0,'别人问你好不好，礼貌回答 Fine, thank you. / I am fine.','同步期末卷'],
    ['pep',3,5,'— Where ___ the keys? — They are on the desk.',['are','is','am','be'],0,'主语 the keys 是复数，be 动词要用 are。','黄冈小状元'],
    ['pep',3,5,'My schoolbag ___ heavy. I have many books in it.',['is','am','are','be'],0,'主语 My schoolbag 是单数（相当于 it），be 动词用 is。','53天天练'],
    ['pep',3,5,'— How many ___ do you have? — I have six.',['crayons','crayon','a crayon','the crayon'],0,'How many 后面必须接可数名词复数形式 crayons。','黄冈名卷'],
    ['pep',3,5,'— What colour is your new bag? — It is ___.',['blue and white','big','on the desk','ten yuan'],0,'What colour 问颜色，回答 blue and white（蓝白相间）。','同步单元测试'],
    ['pep',4,6,'— ___ do you have for lunch on Mondays? — Rice and fish.',['What','Where','When','Why'],0,'答语是食物，问句问“吃什么”，用 What。','黄冈小状元'],
    ['pep',4,6,'Mr. Zhao is strict, ___ he is very kind.',['but','and','or','so'],0,'“严厉”和“和蔼”是转折关系，用连词 but（但是）。','53天天练'],
    ['pep',4,6,'There ___ a clock and two books on the desk.',['is','are','am','have'],0,'There be 句型遵循“就近原则”，紧挨着单数 a clock，故用 is。','实验班提优'],
    ['pep',4,6,'— Can you play ___ pipa? — Yes, I can.',['the','a','an','/'],0,'弹奏西洋或民族乐器前面通常要加定冠词 the（play the pipa / piano）。','名校期末真题'],
    ['pep',5,6,'— What are you doing now? — I am ___ a book.',['reading','read','reads','to read'],0,'now 提示现在进行时，结构为 be + 动词-ing（am reading）。','黄冈名卷'],
    ['pep',5,6,'We ___ a picnic in the park last Sunday.',['had','have','has','having'],0,'last Sunday（上周日）提示一般过去时，have 的过去式是 had。','实验班提优'],
    ['pep',5,6,'— Whose dictionary is this? — It is ___. She bought it yesterday.',['hers','her','she','his'],0,'空后没有名词，必须用名词性物主代词 hers（= her dictionary）。','名校期末真题'],

    // ===== 外研社版 (wys) =====
    ['wys',3,4,'— Good morning, Ms Smart. — ___, boys and girls.',['Good morning','Good night','Goodbye','Thank you'],0,'上午问候 Good morning 对应回答 Good morning。','外研社同步卷'],
    ['wys',3,4,'— How old are you? — I am ___.',['nine','fine','Sam','red'],0,'How old 询问年龄，回答数字 nine（九岁）。','53天天练'],
    ['wys',3,4,'— Is it a monster? — No, it ___. It is a kite.',['isn\'t','is','aren\'t','am not'],0,'Is it ...? 的否定回答为 No, it isn\'t.','外研社期末卷'],
    ['wys',3,5,'Look ___ the elephant! It has a very long nose.',['at','in','on','to'],0,'固定短语 look at 表示“看……”。','黄冈小状元'],
    ['wys',3,5,'— What is this? — ___ is a yellow cap.',['It','This','They','He'],0,'回答 What is this/that? 时，主语通常用人称代词 It。','外研社同步卷'],
    ['wys',4,6,'There are three ___ in the classroom.',['children','child','childs','a child'],0,'three 接可数名词复数，child 的复数是不规则变化 children。','外研社期末卷'],
    ['wys',4,6,'— Can I have ___ juice, please? — Sure, here you are.',['some','any','a','an'],0,'表示委婉请求并希望得到肯定回答的疑问句中，用 some 不用 any。','实验班提优'],
    ['wys',4,6,'Amy ___ going to visit Hainan tomorrow.',['is','am','are','be'],0,'主语 Amy 是第三人称单数，be going to 中 be 动词用 is。','53天天练'],
    ['wys',5,6,'Daming ___ to the Great Wall with his father yesterday.',['went','go','goes','going'],0,'yesterday 是一般过去时标志，go 的过去式是 went。','外研社期末卷'],
    ['wys',5,6,'Look at the dark clouds. It ___ rain soon.',['is going to','is going','go to','going to'],0,'有明显迹象预测即将发生，用 be going to + 动词原形。','黄冈名卷'],
    ['wys',5,6,'— How much ___ the apples? — Ten yuan.',['are','is','am','do'],0,'主语 the apples 是复数，问价格用 How much are ...?','53天天练'],

    // ===== 译林 / 苏教版 (sjb) =====
    ['sjb',3,4,'— Would you like a pie? — ___. I am hungry.',['Yes, please','No, thank you','Goodbye','Good afternoon'],0,'因为饿了（hungry），所以接受邀请回答 Yes, please.','译林同步卷'],
    ['sjb',3,4,'— Is this your pencil? — No, ___ isn\'t.',['it','this','that','he'],0,'Is this/that ...? 简略回答统一用 it 指代。','53天天练'],
    ['sjb',3,5,'— Where is the cat? — It is ___ the door, so I can\'t see it.',['behind','on','in','under'],0,'看不见猫，说明躲在门后面（behind the door）。','译林期末卷'],
    ['sjb',4,6,'My sister ___ reading books and drawing pictures.',['likes','like','liking','to like'],0,'一般现在时，主语 My sister 是第三人称单数，动词加 s 变为 likes。','黄冈小状元'],
    ['sjb',4,6,'— What time is it? — It is seven o\'clock. It is time ___ breakfast.',['for','to','in','at'],0,'固定搭配：It\'s time for + 名词；It\'s time to + 动词。breakfast 是名词故用 for。','译林期末卷'],
    ['sjb',4,6,'— Whose ruler is longer, yours ___ mine? — Yours.',['or','and','but','so'],0,'选择疑问句“你的还是我的”用连词 or 连接。','实验班提优'],
    ['sjb',5,6,'Tom\'s bag is heavy, but Jack\'s bag is ___ than Tom\'s.',['heavier','heavy','heaviest','more heavy'],0,'句中有 than（比），用比较级；heavy 变 y 为 i 加 er 得 heavier。','名校期末真题'],
    ['sjb',5,6,'We shouldn\'t ___ too much plastic in our daily life.',['use','uses','using','used'],0,'情态动词 should / shouldn\'t 后面永远接动词原形 use。','译林期末卷'],

    // ===== 冀教版 (jj) =====
    ['jj',3,4,'— Nice to meet you! — ___.',['Nice to meet you, too','Thank you','Goodbye','I am fine'],0,'初次见面问候标准回应 Nice to meet you, too.','冀教同步卷'],
    ['jj',3,4,'How many ___ are there in a week? Seven!',['days','day','months','years'],0,'一周有 7 天（seven days），How many 后接复数 days。','冀教同步卷'],
    ['jj',3,5,'I usually go to school ___ foot because my home is near.',['on','by','in','at'],0,'步行固定搭配是 on foot（乘交通工具用 by，如 by bus/bike）。','冀教期末卷'],
    ['jj',3,5,'— What is your favourite ___? — Autumn. It is cool.',['season','colour','food','subject'],0,'答语 Autumn（秋天）是季节，故问 favourite season。','53天天练'],
    ['jj',4,6,'Danny ___ up at 7:00 every morning.',['gets','get','getting','got'],0,'every morning 表示经常习惯（一般现在时），三单 Danny 配 gets。','冀教期末卷'],
    ['jj',4,6,'— What is the weather like today? — It is ___ and warm.',['sunny','sun','rain','snow'],0,'be 动词后面接形容词描述天气：sunny（晴朗的）。','黄冈小状元'],
    ['jj',5,6,'Canada is famous for its red ___ leaves.',['maple','apple','banana','pear'],0,'冀教版核心文化考点：加拿大以红枫叶（maple leaves）闻名。','冀教期末卷'],
    ['jj',5,6,'We ___ a spelling test yesterday morning.',['had','have','has','will have'],0,'yesterday morning 提示过去时，用 had。','名校期末真题'],

    // ===== 全国英语通用考纲 (general) =====
    ['general',3,5,'下列单词中，哪一个与其他三个不同类？',['tiger','apple','banana','orange'],0,'tiger（老虎）是动物，其余三个都是水果。','53天天练'],
    ['general',3,5,'下列单词中，划线字母 a 发音与 cake 相同的是？',['name','cat','bag','dad'],0,'cake 和 name 中的 a 发字母本身音 /eɪ/，其余发 /æ/。','黄冈小状元'],
    ['general',3,6,'一年中的第一个月（一月）用英语怎么说？',['January','February','March','December'],0,'January 一月，February 二月，March 三月，December 十二月。','名校期末真题'],
    ['general',3,6,'— Let\'s go to the zoo! — ___!',['Great','Thank you','Sorry, I am ten','You are welcome'],0,'对 Let\'s ... 的提议表示赞同，常用 Great! / Good idea!','53天天练'],
    ['general',4,6,'— Excuse me, how can I get to the library? — Turn right ___ the crossing.',['at','in','on','to'],0,'在十字路口右转固定用介词 at（at the crossing）。','黄冈名卷'],
    ['general',4,6,'Don\'t ___ in the library. Please keep quiet.',['talk','talking','talks','talked'],0,'祈使句否定形式 Don\'t 后面必须用动词原形 talk。','实验班提优'],
    ['general',5,6,'— ___ did you go last summer holiday? — I went to Beijing.',['Where','What','When','How'],0,'回答地点 Beijing，询问“去哪里”用 Where。','名校期末真题'],
    ['general',5,6,'My mother is a doctor. She works in a ___.',['hospital','school','post office','cinema'],0,'医生（doctor）在医院（hospital）工作。','53天天练']
  ];
  for (var i = 0; i < EN.length; i++) window.MEGA_BANK_EXTRA.english.push(EN[i]);
})();
