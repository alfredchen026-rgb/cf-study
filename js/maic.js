/*
 * 三角洲小队多角色互动白板课堂 v2（完整版 OpenMAIC 移植）
 * 核心能力：
 *   1. 三角洲 3 角色专属微软真人神经语音：威龙教官(云希男师) + 红狼(云夏活泼少年) + 蜂医(晓晓温柔女师)
 *   2. 完整 6 幕深度教学结构：情境导入 → 可交互白板演示 → 红狼找茬互动 → 例题精讲 → 举一反三变式测验 → 蜂医口诀收官
 *   3. 真正可动手交互白板：分数切分涂色实验(fraction_lab) / 课文关键词点击拆解(highlight_text) / 动态奥数 SVG
 *   4. 🙋 随时举手向教官追问（支持打字或 iPad 键盘 🎙 麦克风直接语音输入，AI 教官结合当前白板现场解答并朗读，懂了无缝接回原幕）
 *   5. 100% 兼容老款 iPad 4 (iOS 10.3.4)，自动本地缓存，网络异常平滑降级 6 幕本地互动课
 */
(function () {
  const CACHE_KEY = 'df_maic_cache_v2';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const ROLES = {
    weilong: { id: 'weilong', name: '威龙教官', tag: '主讲男师', img: 'assets/delta/op_weilong.jpg', color: '#34d399', voice: 'weilong' },
    wolf:    { id: 'wolf',    name: '红狼',     tag: '活泼同桌', img: 'assets/delta/op_wolf.jpg',    color: '#f59e0b', voice: 'wolf' },
    stinger: { id: 'stinger', name: '蜂医',     tag: '温柔总结', img: 'assets/delta/op_stinger.jpg', color: '#38bdf8', voice: 'stinger' }
  };

  function speakRole(text, speakerId, onDone) {
    if (!text || !window.Speech) { if (onDone) onDone(); return; }
    const sp = ROLES[speakerId] || ROLES.weilong;
    Speech.speak(String(text), 'zh-CN', 1.0, sp.voice, onDone);
  }

  function sanitizeSvg(raw) {
    const s = String(raw || '').trim();
    const m = s.match(/<svg[\s\S]*<\/svg>/i);
    if (!m) return '';
    return m[0]
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript:/gi, '');
  }

  function loadCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function saveCache(key, script) {
    try {
      const db = loadCache();
      db[key] = { t: Date.now(), script };
      const keys = Object.keys(db);
      if (keys.length > 24) {
        keys.sort((a, b) => (db[a].t || 0) - (db[b].t || 0));
        keys.slice(0, keys.length - 24).forEach(k => delete db[k]);
      }
      localStorage.setItem(CACHE_KEY, JSON.stringify(db));
    } catch (e) {}
  }
  function getCache(key) {
    const db = loadCache();
    return (db[key] && db[key].script) ? db[key].script : null;
  }

  function extractJson(txt) {
    if (!txt) return null;
    const s = String(txt).trim();
    const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const body = fence ? fence[1].trim() : s;
    const i = body.indexOf('{'), j = body.lastIndexOf('}');
    if (i < 0 || j <= i) return null;
    try { return JSON.parse(body.slice(i, j + 1)); } catch (e) { return null; }
  }

  /** 将奥数内置矢量动画自动升级为 OpenMAIC 3 角色互动课堂 */
  function enrichBuiltInAnim(q, hintOnly) {
    const raw = (q.anim && Array.isArray(q.anim.steps)) ? q.anim.steps : [];
    const ansText = window.QB ? QB.answerText(q) : String(q.a || '');
    if (hintOnly) {
      return {
        title: (q.anim && q.anim.title) || '🧑‍🏫 教官黑板思路提示',
        context: String(q.q || ''),
        source: 'builtin',
        steps: [
          Object.assign({}, raw[0] || { visual: 'formula', data: { lines: [String(q.q || '').slice(0, 72)], rule: '先圈出题目里的关键条件！' }, caption: '第一步：先画出题意图示。', say: '我们先画图把题目条件看清楚！' }, { speaker: 'weilong' }),
          {
            speaker: 'wolf',
            visual: 'formula',
            data: {
              lines: ['🦊 红狼提醒：我已经看懂教官画的图啦！', '✏️ 现在轮到特种兵自己动脑算一算最终答案～'],
              rule: '💡 不剧透提示：关掉黑板选出你的答案，交卷后还能看小队完整讲解与必背口诀！'
            },
            caption: '教官的图画得太清楚了！特种兵快去选答案吧，交卷后我们再揭晓完整算式！',
            say: '教官的图画得太清楚了！特种兵快去算一算选出答案吧，交卷后我们再揭晓完整算式！'
          }
        ]
      };
    }
    const out = [];
    raw.forEach((st, idx) => {
      const sp = idx === 0 ? 'weilong' : (idx === raw.length - 1 ? 'stinger' : 'wolf');
      const copy = Object.assign({}, st, { speaker: sp });
      if (idx === 1 && q.o && q.o.length >= 2) {
        const wrongOpt = q.o.find(x => String(x) !== String(ansText)) || q.o[0];
        const two = Math.random() < 0.5 ? [String(ansText), String(wrongOpt)] : [String(wrongOpt), String(ansText)];
        copy.quiz = {
          q: '🎯 威龙教官随堂点名：根据黑板上的图，你觉得正确答案是哪一个？',
          opts: two,
          ans: two.indexOf(String(ansText)),
          rightSay: '漂亮！特种兵一下就看穿了规律，太强了！',
          wrongSay: '别急，红狼刚才也差点选错，再仔细看看黑板上的图和数量关系，再选一次！'
        };
      }
      out.push(copy);
    });
    return { title: (q.anim && q.anim.title) || '🎬 三角洲小队互动微课', context: String(q.q || '') + ' 解析：' + String(q.e || ''), source: 'builtin', steps: out };
  }

  /** 离线/兜底 6 幕多角色剧本（断网时依然有故事、交互白板、找茬、变式、口诀） */
  function fallbackQuestionScript(q) {
    const ansText = window.QB ? QB.answerText(q) : String(q.a || '');
    const stem = String(q.q || '').replace(/\s+/g, ' ').slice(0, 96);
    const exp = String(q.e || '按步骤仔细检查关键条件，就能稳稳做对！');
    const wrongOpt = (q.o && q.o.find(x => String(x) !== String(ansText))) || '凭感觉随便猜';
    const opts = [String(ansText), String(wrongOpt)];
    if (Math.random() < 0.5) opts.reverse();
    const isFrac = /分数|几分之几|\d+\/\d+/.test(stem + exp);
    return {
      title: '🎬 三角洲小队 6 幕错题精讲',
      context: `题目：${stem}；正确答案：${ansText}；解析：${exp}`,
      source: 'local',
      steps: [
        {
          speaker: 'weilong',
          visual: 'story',
          data: { badge: '🎯 第 1 幕 · 战前审题', headline: '先看清敌人（题干）到底在问什么！', body: stem },
          caption: '全队集合！做错题一点都不可怕，咱们先一起把题干里的关键数字和问题圈出来。',
          say: '全队集合！做错题一点都不可怕，我们先一起把题目里的关键数字和条件圈出来。'
        },
        isFrac ? {
          speaker: 'weilong',
          visual: 'fraction_lab',
          data: { total: 4, filled: 1, prompt: '动手点一点下面方格涂色，感受“平均分成几份、取其中几份”！' },
          caption: '威龙教官打开了互动实验板！动手点一点小方块，亲眼看看分数是怎么变出来的。',
          say: '我打开了互动实验板！你亲手点一点屏幕上的小方块，感受一下平均分和取几份的关系。'
        } : {
          speaker: 'weilong',
          visual: 'steps',
          data: { items: ['① 找已知条件：圈出题目给出的数字与关键词', '② 看清最终问题：到底求什么、单位是什么', '③ 一步步列式或推导，算完回头检验'] },
          caption: '按这三步拆解，再难的题目也会立刻现出原形！',
          say: '按这三步拆解题目，先找已知条件，再看清问题，最后一步步推导，再难的题都能解开！'
        },
        {
          speaker: 'wolf',
          visual: 'compare',
          data: { bad: '红狼踩坑：看漏关键词，急着算直接蒙了一个答案', good: '正确突破口：' + exp.slice(0, 62) },
          caption: '教官等等！我刚才也掉坑里了，原来漏看了关键条件！特种兵快帮我选出正确答案！',
          say: '教官等等！我刚才也差点掉坑里了！特种兵，你快帮我找找茬，选出正确答案吧！',
          quiz: {
            q: '🎯 帮红狼纠错：结合上面的突破口，这道题的正确答案应该是？',
            opts,
            ans: opts.indexOf(String(ansText)),
            rightSay: '哇，太厉害了！多亏你帮我纠错，我一下子就明白了！',
            wrongSay: '哈哈，咱俩想到一块去了，但那是红狼踩的坑哦，看看绿色框再选一次！'
          }
        },
        {
          speaker: 'weilong',
          visual: 'formula',
          data: { lines: ['✅ 正确答案：' + ansText, '📝 完整思路：' + exp], rule: '核心原则：一步一验算，绝不跳步！' },
          caption: '把完整步骤写在黑板上，看懂每一步的来龙去脉，比背答案重要十倍！',
          say: '正确答案是：' + ansText + '。' + exp.replace(/[×]/g, '乘').replace(/÷/g, '除以')
        },
        {
          speaker: 'wolf',
          visual: 'steps',
          data: { items: ['🔍 举一反三检验：如果下次遇到换了数字的同类题，第一步该做什么？'] },
          caption: '威龙教官说光听懂还不够，咱们来一题举一反三小测验！',
          say: '教官说光听懂还不够，来答一道举一反三小问题，答对就能找蜂医领口诀啦！',
          quiz: {
            q: '🎯 举一反三验收：下次再遇到同类题，最稳妥的第一步是？',
            opts: ['先圈出题目里的关键条件和数字，按步骤推导', '凭第一眼感觉直接选一个顺眼的'],
            ans: 0,
            rightSay: '满分通过！这下真把这道题彻底吃透了！',
            wrongSay: '可不能凭感觉蒙哦，选更稳妥的做法再试一次！'
          }
        },
        {
          speaker: 'stinger',
          visual: 'formula',
          data: { lines: ['🏆 错题攻坚圆满通关！', '💡 有疑问随时在下方输入栏问威龙教官哦～'], rule: '🩺 蜂医必背口诀：审清题、找关键、避开红狼易错坑，同类题一枪秒杀！' },
          caption: '太棒了特种兵！今天又消灭了一只拦路虎，记住这句口诀，下次考试稳稳拿满分！',
          say: '太棒了特种兵！记住蜂医的通关口诀：审清题、找关键、避开易错坑，下次遇到同类题一定稳稳拿满分！'
        }
      ]
    };
  }

  function fallbackLessonScript(subKey, subName, unit) {
    const pts = (unit.keypoints || unit.points || []).slice(0, 4);
    const lessons = (unit.lessons || []).slice(0, 4);
    const firstPt = pts[0] || '先抓住本单元的核心主题与重点';
    const isMathFrac = subKey === 'math' && /分数/.test(unit.title + pts.join(''));
    const visual2 = isMathFrac
      ? {
          visual: 'fraction_lab',
          data: { total: 6, filled: 2, prompt: '动手点一点方格涂色，或按 +/- 改变总份数，亲眼看分数怎么变化！' }
        }
      : (subKey === 'chinese'
        ? {
            visual: 'highlight_text',
            data: {
              sentence: (lessons[0] || unit.title) + '：' + (pts[0] || '感受课文中生动形象的好词好句，学会仔细观察生活'),
              highlights: (function () {
                const list = [];
                if (lessons[0]) list.push({ word: lessons[0].slice(0, 8), tip: pts[0] || '朗读课文，借助注释理解重点句子的意思！' });
                if (lessons[1]) list.push({ word: lessons[1].slice(0, 8), tip: pts[1] || '边读边画出生字词和描写人物品质的关键句！' });
                if (lessons[2]) list.push({ word: lessons[2].slice(0, 8), tip: pts[2] || '试着用自己的话复述课文里的精彩故事！' });
                if (list.length < 2) list.push({ word: '本单元要点', tip: pts[1] || pts[0] || '抓住人物言行体会美好品质。' });
                return list;
              })()
            }
          }
        : {
            visual: 'steps',
            data: { items: pts.length ? pts.map((p, i) => `核心考点 ${i + 1}：${p}`) : ['通读本单元课题与学习目标', '圈出核心概念、公式与生词'] }
          });

    return {
      title: `🎬 6 幕小队预习微课 · ${unit.title}`,
      context: `学科：${subName}；单元：${unit.title}；课文：${lessons.join('、')}；核心要点：${pts.join('；')}`,
      source: 'local',
      steps: [
        {
          speaker: 'weilong',
          visual: 'story',
          data: { badge: `📘 ${subName} · 战前情境导入`, headline: unit.title, body: `本单元包含：${lessons.join('、') || '核心新知识'}。今天威龙教官带你在 2 分钟内把核心考点彻底打通！` },
          caption: `欢迎来到《${subName}》${unit.title}！今天咱们不死记硬背，用 6 幕互动小课堂把新课彻底学明白！`,
          say: `欢迎来到${subName}，${unit.title}！今天威龙教官带你在两分钟内，用六幕互动小课堂把新课彻底学明白！`
        },
        Object.assign({
          speaker: 'weilong',
          caption: isMathFrac
            ? '👆 点一点中间的小方块给披萨涂色，或按加减号改变份数，看看分数怎么变化！'
            : (subKey === 'chinese'
              ? '👆 点一点中间带 🔍 放大镜的蓝色词卡，就能切换查看每一课的重点解析！'
              : '看清屏幕中间这几条核心考点，每一步都很关键！'),
          say: isMathFrac
            ? '点一点屏幕中间的小方块涂色，或者按加减号，亲眼看看分数是怎么变化的！'
            : (subKey === 'chinese'
              ? '点一点屏幕中间带放大镜的词卡按钮，就能切换查看每一课的重点解析哦！'
              : '看清屏幕中间这几条核心考点，跟着威龙教官一起记住它们！')
        }, visual2),
        {
          speaker: 'wolf',
          visual: 'compare',
          data: { bad: '红狼误区：预习只翻一眼目录就跳过，结果做题时一头雾水', good: '高效预习法：先抓核心要点「' + firstPt.slice(0, 34) + '」' },
          caption: '教官，我以前预习总是随便扫一眼就完事，怪不得上课跟不上！特种兵来帮我选对方法吧！',
          say: '教官，我以前预习总是随便扫一眼就完事，怪不得做题老出错！特种兵快来帮我选出正确方法！',
          quiz: {
            q: '🎯 帮红狼纠错：学习本单元时，下面哪一项是我们的核心目标？',
            opts: [firstPt.slice(0, 28), '不用看课本要点，直接凭感觉猜答案'],
            ans: 0,
            rightSay: '太棒了！红狼给你竖大拇指，抓准核心要点就能稳稳通关！',
            wrongSay: '哈哈，那是红狼偷懒的误区哦，看看上面第一项再选一次！'
          }
        },
        {
          speaker: 'weilong',
          visual: 'table',
          data: {
            headers: ['本单元课文 / 专题', '预习重点'],
            rows: lessons.length
              ? lessons.map((w, i) => [String(w), pts[i] || '读熟内容、掌握核心概念与例题'])
              : pts.slice(0, 3).map((p, i) => ['核心要点 ' + (i + 1), p])
          },
          caption: '这张白板对照表把本单元所有干货都浓缩在一起了，上课前看一眼心里特别有底！',
          say: '这张白板对照表把本单元所有干货都浓缩在一起了，跟着看一遍，心里就特别有底！'
        },
        {
          speaker: 'wolf',
          visual: 'steps',
          data: { items: ['🎯 预习验收：学完这一课，马上就要挑战 5 道预习闯关题！', '💡 有任何不懂的地方，现在就能在下方输入框直接向威龙教官举手提问！'] },
          caption: '教官，我现在信心满满！特种兵也来通过最后一关小检测吧！',
          say: '教官，我听完信心满满！特种兵也来通过最后一道小检测吧！',
          quiz: {
            q: '🎯 举一反三：预习完本单元微课后，下一步做什么最能检验自己真懂了？',
            opts: ['立刻去完成 5 道预习闯关题，错题再问教官', '合上平板什么也不练'],
            ans: 0,
            rightSay: '满分答对！快去拿预习赏金解锁同步巩固吧！',
            wrongSay: '光听不练容易忘哦，选第一个试试！'
          }
        },
        {
          speaker: 'stinger',
          visual: 'formula',
          data: {
            lines: ['📘 本课通关：' + unit.title, '🎁 下一步：完成 5 道预习闯关题（+¥0.05），自动解锁同步巩固！'],
            rule: '🩺 蜂医必背口诀：先听小队抓重点，动手互动记得牢，遇到不懂就举手！'
          },
          caption: '预习微课圆满结束！记住蜂医的口诀，现在关掉黑板去完成 5 道预习题领赏金吧！',
          say: '预习微课圆满结束！记住蜂医的口诀：先听小队抓重点，动手互动记得牢，现在去完成五道预习题领赏金吧！'
        }
      ]
    };
  }

  /** 调用腾讯云免费大模型即时生成 OpenMAIC 完整 6 幕深度互动剧本 */
  async function generateQuestionScriptAI(q) {
    const gl = window.Course ? Course.gradeLabel() : '三年级';
    const ansText = window.QB ? QB.answerText(q) : String(q.a || '');
    const prompt = `你是小学${gl}《三角洲特训营》OpenMAIC 多智能体互动课堂导演。请围绕下面这道题，编排一节**内容扎实、真正能帮孩子学透的 6 幕互动白板课**（威龙教官 weilong 主讲、红狼 wolf 活泼同桌、蜂医 stinger 温柔总结），严格只输出纯 JSON：

题目：${String(q.q || '')}
正确答案：${ansText}
参考解析：${String(q.e || '')}

严格要求：
1. 必须有真干货、讲透原理，禁止空喊口号！每幕 say 口语配音 30~55 字（不要出现 × ÷ 等符号，写成“乘”“除以”，读起来像真人老师和同桌对话）。
2. 第 1 幕 speaker="weilong"，visual="story"（用小学生听得懂的生活场景引出这道题）；
3. 第 2 幕 speaker="weilong"，visual 选 "fraction_lab"（如果是分数题，给 total 2~8 和 filled）或 "highlight_text"（如果是语文/阅读/英语句子题，给 sentence 和 2~3 个 highlights:{word,tip}）或 "steps"（如果是数学/科学题，拆解 3 步具体条件）；
4. 第 3 幕 speaker="wolf"，visual="compare"（红狼故意给出小学生最容易犯的错误思路 bad 和正确突破口 good，并必须带 quiz 让孩子帮红狼找茬纠错）；
5. 第 4 幕 speaker="weilong"，visual="formula"（完整分步正解板书 + 正确答案）；
6. 第 5 幕 speaker="wolf"，visual="formula"（**举一反三变式小测验**：换个数字或场景出 1 道同类超简单 2 选 1 quiz 验收孩子真懂了没）；
7. 第 6 幕 speaker="stinger"，visual="formula"（蜂医温柔总结 1 句必背通关口诀 + 夸奖）。

JSON 严格结构：
{
  "title": "🎬 8~14字有趣课题名",
  "steps": [
    { "speaker":"weilong","visual":"story","data":{"badge":"第1幕·情境导入","headline":"...","body":"..."},"caption":"...","say":"..." },
    { "speaker":"weilong","visual":"steps","data":{"items":["① ...","② ...","③ ..."]},"caption":"...","say":"..." },
    { "speaker":"wolf","visual":"compare","data":{"bad":"...","good":"..."},"caption":"...","say":"...","quiz":{"q":"...","opts":["选项A","选项B"],"ans":0,"rightSay":"...","wrongSay":"..."} },
    { "speaker":"weilong","visual":"formula","data":{"lines":["步骤1...","步骤2...","✅ 答案：${ansText}"],"rule":"..."},"caption":"...","say":"..." },
    { "speaker":"wolf","visual":"formula","data":{"lines":["🔄 举一反三变式题：..."],"rule":"考考你真的掌握了吗？"},"caption":"...","say":"...","quiz":{"q":"变式题提问？","opts":["选项A","选项B"],"ans":0,"rightSay":"...","wrongSay":"..."} },
    { "speaker":"stinger","visual":"formula","data":{"lines":["🏆 今日掌握：..."],"rule":"💡 必背口诀：..."},"caption":"...","say":"..." }
  ]
}`;
    const raw = await Promise.race([
      AIHelper.askText(prompt),
      new Promise((_, rej) => setTimeout(() => rej(new Error('AI 备课超时')), 26000))
    ]);
    const parsed = extractJson(raw);
    if (!parsed || !Array.isArray(parsed.steps) || parsed.steps.length < 4) throw new Error('剧本解析失败');
    parsed.context = `题目：${String(q.q || '')}；答案：${ansText}；解析：${String(q.e || '')}`;
    parsed.source = 'ai';
    return parsed;
  }

  async function generateLessonPart1AI(subKey, subName, unit) {
    const gl = window.Course ? Course.gradeLabel() : '三年级';
    const pts = (unit.keypoints || unit.points || []).join('；').slice(0, 260);
    const lessons = (unit.lessons || []).join('、').slice(0, 140);
    const isMathFrac = subKey === 'math' && /分数/.test(unit.title + pts);
    const subjectRule = subKey === 'chinese'
      ? `第1幕 visual="svg_scene"，必须在 data.svg 里画一个生动彩色的卡通教学动画 <svg viewBox="0 0 420 200">（配背景色、人物/道具图形、中文标注，并给运动元素加 class="maic-anim-fly" / "maic-anim-splash" / "maic-anim-shake" / "maic-anim-float" / "maic-anim-bounce" 动起来，如司马光砸缸画出庭院、大水缸、飞石、裂缝、喷涌水流与获救小孩），data.subtitle 写本课真实原文/断句；第2幕 visual="highlight_text"，sentence 放课文原句，highlights 放 4~5 个真实难懂字词/多音字释义；第3幕红狼故意读错或理解错其中一个具体字词，出2选1纠错题！`
      : (isMathFrac
        ? `第1幕 visual="svg_scene"，在 data.svg 画一个生动彩色的分披萨/切西瓜动画 <svg viewBox="0 0 420 200">（用 class="maic-anim-float"/"maic-anim-bounce" 突出等分与涂色）；第2幕 visual="fraction_lab"，data 含 {"total":6,"filled":2,"prompt":"点方块涂色，看看涂2份占6份的几分之几"}；第3幕红狼把“没有平均分”误当成分数，出2选1纠错题！`
        : (subKey === 'math'
          ? `第1幕 visual="svg_scene"，在 data.svg 画一道带具体数字的动态线段图/几何图形/生活场景动画 <svg viewBox="0 0 420 200">（标清数字和箭头，加 class="maic-anim-float"/"maic-anim-bounce"）；第2幕 visual="steps"，items 写 3~4 步完整列式计算与验算过程；第3幕红狼故意算错一步（写出具体错算式），出2选1纠错题！`
          : (subKey === 'english'
            ? `第1幕 visual="svg_scene"，在 data.svg 画本单元英文情景对话卡通插画动画 <svg viewBox="0 0 420 200">（含两个卡通人物和英文气泡）；第2幕 visual="highlight_text"，sentence 放核心英语句型，highlights 放 3~4 个核心单词的读音与用法巧记；第3幕红狼故意说错一个语法/词义，出2选1纠错题！`
            : `第1幕 visual="svg_scene"，在 data.svg 画一个彩色动态科学实验动画图 <svg viewBox="0 0 420 200">（如水滴上升 class="maic-anim-float"、气泡冒出 class="maic-anim-bounce"、标出实验现象）；第2幕 visual="steps"，items 写 3 步具体实验观察与背后原理；第3幕红狼提出一个常见错误猜想，出2选1纠错题！`)));

    const prompt = `你是小学${gl}《${subName}》特级名师，正在用 OpenMAIC 多角色动画课堂精讲《${unit.title}》（课文/专题：${lessons || '核心内容'}；要点：${pts || '基础概念'}）。
严禁写空泛目录废话！必须有**真实动态卡通SVG画面 + 真实原文/例题 + 师徒多轮互动对话**！
仅输出前半堂课（第1~3幕）紧凑纯JSON（勿加markdown代码块），不要出现×÷符号（写乘/除以）：
${subjectRule}
第1幕必须带 turns 数组（2轮对话：先 weilong 讲解画面，再 wolf 好奇插嘴提问，每句25~40字）！
格式：{"title":"🎬 动画精讲 · ${unit.title}","steps":[第1幕(speaker:"weilong",visual:"svg_scene",data:{svg:"<svg viewBox='0 0 420 200' ...>...</svg>",subtitle:"原文或核心场景说明"},turns:[{speaker:"weilong",say:"..."},{speaker:"wolf",say:"..."}],caption:"...",say:"..."), 第2幕(speaker:"weilong",visual:"${isMathFrac ? 'fraction_lab' : (subKey === 'chinese' || subKey === 'english' ? 'highlight_text' : 'steps')}",data:{...},caption,say), 第3幕(speaker:"wolf",visual:"compare",data:{bad,good},caption,say,quiz:{q,opts:[2项],ans:0或1,rightSay,wrongSay})]}`;
    const raw = await Promise.race([
      AIHelper.askText(prompt),
      new Promise((_, rej) => setTimeout(() => rej(new Error('AI 备课超时')), 24000))
    ]);
    const parsed = extractJson(raw);
    if (!parsed || !Array.isArray(parsed.steps) || parsed.steps.length < 3) throw new Error('微课解析失败');
    parsed.steps = parsed.steps.slice(0, 3);
    parsed.context = `学科：${subName}；单元：${unit.title}；课文：${lessons}；要点：${pts}`;
    parsed.source = 'ai';
    return parsed;
  }

  async function generateLessonPart2AI(subKey, subName, unit, part1) {
    const gl = window.Course ? Course.gradeLabel() : '三年级';
    const lessons = (unit.lessons || []).join('、').slice(0, 140);
    const p1Summary = (part1.steps || []).map((s, i) => `第${i + 1}幕:${s.caption || ''}`).join('；').slice(0, 220);
    const prompt = `你是小学${gl}《${subName}》特级名师，接续刚才的前3幕（${p1Summary}），为《${unit.title}》（${lessons}）写后半堂课（第4~6幕）紧凑纯JSON（勿加markdown代码块），必须是有干货的具体对比、考试真题与必考考点：
- 第4幕 speaker="weilong", visual="table", data:{"headers":["对比项/考点","具体例子与解析"],"rows":[[3行真实课文人物对比/例题对比/词句对比]]}, caption, say(35~50字)
- 第5幕 speaker="wolf", visual="formula", data:{"lines":["本单元高频考试真题"],"rule":"先思考再选答案"}, caption, say(30~45字), quiz:{"q":"1道具体的本单元真实考题（如字义/算式/句型）","opts":["选项A","选项B"],"ans":0或1,"rightSay":"答对解析","wrongSay":"错因提示"}
- 第6幕 speaker="stinger", visual="formula", data:{"lines":["考点1:...","考点2:...","考点3:..."],"rule":"🩺 蜂医必背通关口诀：..."}, caption, say(35~50字)
输出：{"steps":[第4幕, 第5幕, 第6幕]}`;
    const raw = await Promise.race([
      AIHelper.askText(prompt),
      new Promise((_, rej) => setTimeout(() => rej(new Error('后半课超时')), 24000))
    ]);
    const parsed = extractJson(raw);
    if (!parsed || !Array.isArray(parsed.steps) || parsed.steps.length < 2) throw new Error('后半课解析失败');
    return parsed.steps.slice(0, 3);
  }

  /** 渲染白板画面（支持 OpenMAIC 交互实验 + 原生奥数 SVG，100% 兼容 iOS 10.3.4） */
  function renderVisual(st, interactiveState) {
    const d = st.data || {};
    if (st.visual === 'svg_scene') {
      const safeSvg = sanitizeSvg(d.svg || '');
      if (safeSvg) {
        return `<div class="maic-svg-wrap">
          ${safeSvg}
          ${d.subtitle ? `<div class="maic-svg-sub">📖 ${esc(d.subtitle)}</div>` : ''}
        </div>`;
      }
      return `<div class="maic-story">
        <div class="maic-story-badge">🎬 动画场景</div>
        <div class="maic-story-bd">${esc(d.subtitle || st.caption || '')}</div>
      </div>`;
    }
    if (st.visual === 'story') {
      return `<div class="maic-story">
        <div class="maic-story-badge">${esc(d.badge || '🎯 战前情境导入')}</div>
        <div class="maic-story-hd">${esc(d.headline || '')}</div>
        <div class="maic-story-bd">${esc(d.body || '')}</div>
      </div>`;
    }
    if (st.visual === 'fraction_lab') {
      const total = interactiveState.fracTotal || Math.max(2, Math.min(8, Number(d.total) || 4));
      const filled = Math.min(total, interactiveState.fracFilled != null ? interactiveState.fracFilled : Math.max(1, Number(d.filled) || 1));
      const cells = [];
      for (let i = 0; i < total; i++) {
        cells.push(`<button type="button" class="maic-fcell ${i < filled ? 'on' : ''}" data-fcell="${i}">${i < filled ? '🍕' : ''}</button>`);
      }
      return `<div class="maic-flab">
        <div class="maic-hl-guide">👆 互动实验：点击下面小方块给披萨涂色，或按 ➖/➕ 改变总份数</div>
        <div class="maic-flab-top">
          <span class="maic-flab-val">${filled} / ${total}</span>
          <span class="maic-flab-desc">平均分成 <b>${total}</b> 份，涂色 <b>${filled}</b> 份（占 ${total} 分之 ${filled}）</span>
        </div>
        <div class="maic-flab-bar">${cells.join('')}</div>
        <div class="maic-flab-ctrl">
          <button type="button" class="btn small ghost" data-fadj="-1" style="background:#334155;color:#fff;border:none">➖ 少分1份</button>
          <button type="button" class="btn small green" data-fadj="1">➕ 多分1份</button>
        </div>
      </div>`;
    }
    if (st.visual === 'highlight_text') {
      const sent = String(d.sentence || '');
      const hls = Array.isArray(d.highlights) ? d.highlights : [];
      const activeIdx = interactiveState.hlIdx != null ? interactiveState.hlIdx : 0;
      const curTip = hls[activeIdx] ? `${hls[activeIdx].word}：${hls[activeIdx].tip}` : '点击上方按钮查看重点解析！';
      return `<div class="maic-hl">
        <div class="maic-hl-sent">「${esc(sent)}」</div>
        <div class="maic-hl-guide">👆 请点下面带 🔍 的词卡按钮，切换查看每一条重点解析：</div>
        <div class="maic-hl-chips">${hls.map((h, hi) => `<button type="button" class="maic-hl-chip ${hi === activeIdx ? 'on' : ''}" data-hl="${hi}">🔍 ${esc(h.word)}${hi === activeIdx ? ' ✓' : ' · 点我看'}</button>`).join('')}</div>
        <div class="maic-hl-tip">💡 ${esc(curTip)}</div>
      </div>`;
    }
    if (st.visual === 'steps') {
      const items = Array.isArray(d.items) ? d.items : [];
      return `<div class="maic-steps">${items.map((txt, i) => `
        <div class="maic-step-row">
          <span class="maic-step-num">${i + 1}</span>
          <span class="maic-step-txt">${esc(txt)}</span>
        </div>`).join('')}</div>`;
    }
    if (st.visual === 'compare') {
      return `<div class="maic-cmp">
        <div class="maic-cmp-box bad"><div class="maic-cmp-hd">❌ 红狼常见误区</div><div class="maic-cmp-bd">${esc(d.bad || '')}</div></div>
        <div class="maic-cmp-box good"><div class="maic-cmp-hd">✅ 威龙正确思路</div><div class="maic-cmp-bd">${esc(d.good || '')}</div></div>
      </div>`;
    }
    if (st.visual === 'table') {
      const h = Array.isArray(d.headers) ? d.headers : ['重点', '要点'];
      const rows = Array.isArray(d.rows) ? d.rows : [];
      return `<table class="maic-tbl">
        <tr>${h.map(x => `<th>${esc(x)}</th>`).join('')}</tr>
        ${rows.map(r => `<tr>${(Array.isArray(r) ? r : [r, '']).map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}
      </table>`;
    }
    if (st.visual === 'trees') {
      const n = d.gaps || 5, stepX = 300 / n;
      let svg = `<svg viewBox="0 0 360 120" style="width:100%;max-width:360px;height:125px"><line x1="30" y1="88" x2="330" y2="88" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>`;
      for (let i = 0; i < n; i++) {
        const x1 = 30 + i * stepX, x2 = x1 + stepX;
        svg += `<line x1="${x1}" y1="82" x2="${x1}" y2="94" stroke="#94a3b8" stroke-width="2"/><text x="${(x1 + x2) / 2}" y="108" fill="#a7f3d0" font-size="11" text-anchor="middle">${d.dist}m</text>`;
      }
      svg += `<line x1="330" y1="82" x2="330" y2="94" stroke="#94a3b8" stroke-width="2"/>`;
      if (d.showTrees) {
        const startI = d.mode === 'none' ? 1 : 0;
        const endI = d.mode === 'both' ? n : n - 1;
        for (let i = startI; i <= endI; i++) svg += `<text x="${30 + i * stepX}" y="68" font-size="24" text-anchor="middle">🌳</text>`;
      }
      return svg + `</svg>`;
    }
    if (st.visual === 'bars') {
      const wA = 220, wB = Math.max(70, Math.round(220 * ((d.valB || 1) / Math.max(1, d.valA || 2))));
      return `<svg viewBox="0 0 360 130" style="width:100%;max-width:360px;height:130px">
        <text x="14" y="42" fill="#fde047" font-size="14" font-weight="bold">${esc(d.labelA || '甲')}</text>
        <rect x="65" y="24" width="${wB}" height="24" rx="6" fill="#34d399"/>
        <rect x="${65 + wB}" y="24" width="${wA - wB}" height="24" rx="6" fill="${d.phase === 2 && !d.askBig ? '#ef4444' : '#f59e0b'}"/>
        <text x="${65 + wB + (wA - wB) / 2}" y="40" fill="#0f172a" font-size="11" font-weight="bold" text-anchor="middle">+${esc(d.diff)}</text>
        <text x="14" y="92" fill="#93c5fd" font-size="14" font-weight="bold">${esc(d.labelB || '乙')}</text>
        <rect x="65" y="74" width="${wB}" height="24" rx="6" fill="#38bdf8"/>
        ${d.phase === 2 && d.askBig ? `<rect x="${65 + wB}" y="74" width="${wA - wB}" height="24" rx="6" fill="none" stroke="#fde047" stroke-width="2" stroke-dasharray="4,3"/><text x="${65 + wB + (wA - wB) / 2}" y="90" fill="#fde047" font-size="11" text-anchor="middle">补${esc(d.diff)}</text>` : ''}
        <text x="300" y="64" fill="#fef08a" font-size="13" font-weight="bold">共 ${esc(d.sum)}</text>
      </svg>`;
    }
    if (st.visual === 'chicken_rabbit') {
      let row = '';
      const cnt = Math.min(10, d.heads || 6);
      for (let i = 0; i < cnt; i++) {
        const isRab = d.phase === 2 && i < (d.rabbits || 0);
        row += `<div style="display:inline-block;margin:4px 6px;text-align:center"><div style="font-size:28px">${isRab ? '🐰' : '🐔'}</div><div style="font-size:11px;color:${isRab ? '#fde047' : '#a7f3d0'}">${isRab ? '4条腿(+2)' : '2条腿'}</div></div>`;
      }
      return `<div style="text-align:center">${row}<div style="margin-top:8px;font-size:13px;color:#fde047;font-weight:bold">${d.phase === 1 ? `全当成鸡：${d.heads}×2 = ${d.allChickenLegs} 条腿` : `多出 ${d.extraLegs} 条腿 → 换出 ${d.rabbits} 只兔子！`}</div></div>`;
    }
    if (st.visual === 'cycle') {
      const pat = d.pattern || [];
      const targetIdx = d.rem === 0 ? pat.length - 1 : d.rem - 1;
      const balls = pat.map((c, idx) => `<div style="display:inline-block;margin:0 8px;text-align:center">
        <div style="width:40px;height:40px;line-height:36px;border-radius:50%;background:${c.hex};border:${d.highlight && idx === targetIdx ? '4px solid #fde047' : '2px solid #fff'};font-weight:900;color:#fff;font-size:15px">${esc(c.name)}</div>
        <div style="font-size:11px;color:#cbd5e1;margin-top:4px">第${idx + 1}个</div>
      </div>`).join('');
      return `<div style="text-align:center"><div style="font-size:12px;color:#a7f3d0;margin-bottom:10px">循环周期 = ${d.k}</div><div>${balls}</div>${d.highlight ? `<div style="margin-top:10px;font-size:14px;color:#fde047;font-weight:bold">${d.pos} ÷ ${d.k} = ${d.groups} 组 …… 余 ${d.rem}</div>` : ''}</div>`;
    }
    if (st.visual === 'flow') {
      const arrow = d.reverse ? '⬅' : '➡';
      return `<div style="text-align:center;font-size:15px;font-weight:bold;line-height:2.2">
        <div style="color:${d.reverse ? '#fde047' : '#a7f3d0'}">${d.reverse ? '⏪ 火车倒着开（加变减，乘变除）' : '⏩ 按题意正着画'}</div>
        <div style="font-size:17px;margin-top:6px">
          <span style="padding:4px 10px;border-radius:8px;background:#1e3a2f;border:1px solid #34d399">${esc(d.start)}</span>
          <span style="margin:0 5px;color:#fde047">${arrow} ${d.reverse ? '÷' + d.mul : '×' + d.mul}</span>
          <span style="padding:4px 10px;border-radius:8px;background:#1e3a2f;border:1px solid #34d399">${d.reverse ? esc(d.mid) : '?'}</span>
          <span style="margin:0 5px;color:#fde047">${arrow} ${d.reverse ? '-' + d.add : '+' + d.add}</span>
          <span style="padding:4px 10px;border-radius:8px;background:#3b2414;border:1px solid #fbbf24;color:#fde047">${esc(d.end)}</span>
        </div>
      </div>`;
    }
    if (st.visual === 'segments') {
      const n = d.pts || 4, gap = 280 / (n - 1), names = 'ABCDEFG';
      let svg = `<svg viewBox="0 0 340 120" style="width:100%;max-width:340px;height:125px"><line x1="30" y1="88" x2="310" y2="88" stroke="#fde047" stroke-width="3"/>`;
      if (d.showArcs) {
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
          const x1 = 30 + i * gap, x2 = 30 + j * gap, h = 16 + (j - i) * 14;
          svg += `<path d="M ${x1} 86 Q ${(x1 + x2) / 2} ${86 - h} ${x2} 86" fill="none" stroke="${i === 0 ? '#34d399' : '#38bdf8'}" stroke-width="1.8" opacity="0.85"/>`;
        }
      }
      for (let i = 0; i < n; i++) {
        const x = 30 + i * gap;
        svg += `<circle cx="${x}" cy="88" r="5" fill="#fff"/><text x="${x}" y="108" fill="#fde047" font-size="13" font-weight="bold" text-anchor="middle">${names[i]}</text>`;
      }
      return svg + `</svg>`;
    }
    return `<div style="width:100%;text-align:left;padding:4px 8px">
      ${(d.lines || []).map(l => `<div style="font-size:16px;font-weight:800;color:#fef08a;margin:7px 0;line-height:1.5">${esc(l)}</div>`).join('')}
      ${d.rule ? `<div style="margin-top:10px;padding:8px 12px;border-radius:9px;background:rgba(52,211,153,0.18);border:1px solid #34d399;color:#a7f3d0;font-size:13.5px;font-weight:bold">${esc(d.rule)}</div>` : ''}
    </div>`;
  }

  function ensureOverlay() {
    let ov = document.getElementById('chalkOverlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'chalkOverlay';
      ov.addEventListener('click', e => { if (e.target === ov) MAIC.close(); });
      document.body.appendChild(ov);
    }
    ov.classList.remove('hidden');
    return ov;
  }

  function showLoading(title) {
    const ov = ensureOverlay();
    ov.innerHTML = `<div class="chalk-box">
      <div class="chalk-head">
        <div class="chalk-title">${esc(title || '📡 三角洲小队备课中…')}</div>
        <button type="button" class="btn small ghost" id="chalkClose" style="background:#334155;color:#fff;border:none">✖ 取消</button>
      </div>
      <div class="maic-squad-bar">
        ${['weilong', 'wolf', 'stinger'].map(id => `<div class="maic-agent active"><img src="${ROLES[id].img}" alt="${ROLES[id].name}"><div><div class="maic-ag-name">${ROLES[id].name}</div><div class="maic-ag-tag" style="color:${ROLES[id].color}">${ROLES[id].tag}</div></div></div>`).join('')}
      </div>
      <div class="chalk-stage" style="flex-direction:column;text-align:center;min-height:180px">
        <div style="font-size:36px;margin-bottom:10px">🎬</div>
        <div style="font-size:16px;font-weight:800;color:#fef08a">威龙教官 + 红狼 + 蜂医 正在联手编写 6 幕互动白板课…</div>
        <div style="font-size:12.5px;color:#94a3b8;margin-top:6px">含真人多角色配音、动手互动演示、红狼找茬与举手答疑（约 5~10 秒）</div>
      </div>
    </div>`;
    const btn = document.getElementById('chalkClose');
    if (btn) btn.onclick = () => MAIC.close();
  }

  function playScript(script, opts) {
    opts = opts || {};
    const steps = (script && Array.isArray(script.steps)) ? script.steps : [];
    if (!steps.length) return;
    const ov = ensureOverlay();
    let idx = 0;
    const quizPassed = {};
    let interactiveState = {};
    let qaPanel = null; // { q, loading, answer, points, say }
    let turnToken = 0;

    window.onSpeechEngineChange = function (eng) {
      const tag = document.getElementById('maicVoiceTag');
      if (!tag) return;
      if (eng === 'ms') {
        tag.textContent = '🎙 微软真人';
        tag.style.background = 'rgba(16,185,129,0.22)';
        tag.style.color = '#6ee7b7';
      } else {
        tag.textContent = '🔊 备用语音';
        tag.style.background = 'rgba(245,158,11,0.22)';
        tag.style.color = '#fde047';
      }
    };

    const drawStep = (skipSpeak) => {
      const st = steps[idx];
      const sp = ROLES[st.speaker] || ROLES.weilong;
      const totalShown = script.expectTotal ? Math.max(steps.length, script.expectTotal) : steps.length;
      const pct = Math.round(((idx + 1) / totalShown) * 100);
      const hasQuiz = st.quiz && Array.isArray(st.quiz.opts) && st.quiz.opts.length >= 2;
      const needQuiz = hasQuiz && !quizPassed[idx];
      const srcBadge = script.source === 'ai' ? '✨ AI 深度精讲' : (script.source === 'builtin' ? '🎬 矢量精讲' : '⚠️ 离线精简版');
      const cleanCap = String(st.caption || st.say || '').replace(/^(威龙教官|红狼|蜂医)[：:]\s*/, '');
      const curEng = (window.Speech && Speech.lastEngine === 'ms') ? '🎙 微软真人' : '🎙 语音就绪';

      ov.innerHTML = `<div class="chalk-box">
        <div class="chalk-head">
          <div class="chalk-title">${esc(script.title || '🎬 三角洲小队互动课堂')} <span class="maic-src-tag">${srcBadge} · ${idx + 1}/${totalShown}</span> <span id="maicVoiceTag" class="maic-src-tag">${curEng}</span></div>
          <div style="display:flex;align-items:center">
            ${(script.source === 'local' && opts.onRetryAI) ? '<button type="button" class="btn small amber" id="maicRetryAI" style="margin-right:6px">🔄 重试 AI 精讲</button>' : ''}
            <button type="button" class="btn small ghost" id="chalkClose" style="background:#334155;color:#fff;border:none">✖ 关闭</button>
          </div>
        </div>
        <div class="chalk-prog"><div style="width:${pct}%"></div></div>
        <div class="maic-squad-bar">
          ${['weilong', 'wolf', 'stinger'].map(id => {
            const r = ROLES[id], on = (!qaPanel && r.id === sp.id) || (qaPanel && r.id === 'weilong');
            return `<div class="maic-agent ${on ? 'active' : ''}" style="${on ? 'border-color:' + r.color : ''}">
              <img src="${r.img}" alt="${r.name}">
              <div><div class="maic-ag-name">${r.name}</div><div class="maic-ag-tag" style="color:${on ? r.color : '#94a3b8'}">${on ? (qaPanel ? '🙋 现场答疑' : '🎙 发言中') : r.tag}</div></div>
            </div>`;
          }).join('')}
        </div>

        ${qaPanel ? `
          <div class="chalk-stage" style="display:block;text-align:left">
            <div style="font-size:12.5px;color:#fde68a;font-weight:800;margin-bottom:8px">🙋 特种兵刚刚举手提问：「${esc(qaPanel.q)}」</div>
            ${qaPanel.loading
              ? `<div style="padding:20px 0;text-align:center;color:#a7f3d0;font-size:14.5px;font-weight:700">🧑‍🏫 威龙教官正在结合白板为你组织通俗解答…</div>`
              : `<div style="font-size:15px;line-height:1.65;color:#fef9c3;margin-bottom:10px">${esc(qaPanel.answer)}</div>
                 ${(qaPanel.points && qaPanel.points.length) ? `<div class="maic-steps">${qaPanel.points.map((pt, pi) => `<div class="maic-step-row"><span class="maic-step-num">${pi + 1}</span><span class="maic-step-txt">${esc(pt)}</span></div>`).join('')}</div>` : ''}
                 <div class="row" style="margin-top:12px">
                   <button type="button" class="btn small green" id="qaReplayBtn">🔊 重听教官解答</button>
                   <button type="button" class="btn small orange" id="qaResumeBtn">✅ 懂了，继续上课</button>
                 </div>`}
          </div>
        ` : `
          <div class="chalk-stage">${renderVisual(st, interactiveState)}</div>
          ${(Array.isArray(st.turns) && st.turns.length >= 2) ? `
            <div class="maic-turns" id="maicTurnsBox">
              ${st.turns.map((t, ti) => {
                const tr = ROLES[t.speaker] || ROLES.weilong;
                return `<div class="maic-turn-row ${ti === 0 ? 'speaking' : ''}" data-tidx="${ti}">
                  <span class="maic-turn-who" style="color:${tr.color}">${tr.name}：</span>
                  <span>${esc(t.say || '')}</span>
                </div>`;
              }).join('')}
            </div>
          ` : `
            <div class="maic-dialogue" style="border-left:4px solid ${sp.color}">
              <b style="color:${sp.color}">${sp.name}：</b>${esc(cleanCap)}
            </div>
          `}
          ${hasQuiz ? `<div class="maic-quiz-box">
            <div class="maic-quiz-q">${esc(st.quiz.q)}</div>
            <div class="maic-quiz-opts">${st.quiz.opts.map((opt, oi) => `<button type="button" class="maic-qbtn ${quizPassed[idx] && oi === st.quiz.ans ? 'ok' : ''}" data-mq="${oi}">${'ABCD'[oi]}. ${esc(opt)}</button>`).join('')}</div>
            <div class="maic-quiz-fb" id="maicQuizFb">${quizPassed[idx] ? '✅ 互动过关！点下方「下一幕」继续听讲' : '👆 请先点选答案解锁下一幕'}</div>
          </div>` : ''}
        `}

        <div class="maic-ask-bar">
          <input type="text" id="maicAskIn" placeholder="🙋 听不懂？点此打字或用键盘 🎙 问威龙教官…" autocomplete="off">
          <button type="button" class="btn small purple" id="maicAskBtn" style="white-space:nowrap">🙋 举手问</button>
        </div>

        <div class="chalk-ctrl">
          <div>
            <button type="button" class="btn small ghost" id="chalkPrev" style="background:#334155;color:#fff;border:none" ${idx === 0 || qaPanel ? 'disabled' : ''}>⏮ 上一幕</button>
            <button type="button" class="btn small green" id="chalkReplay" ${qaPanel ? 'disabled' : ''}>🔊 重听</button>
            <button type="button" class="btn small orange" id="chalkNext" ${needQuiz || qaPanel ? 'disabled' : ''}>${idx < steps.length - 1 ? '下一幕 ⏭' : '🔁 重播'}</button>
          </div>
          <span style="font-size:12px;color:#94a3b8">${qaPanel ? '🙋 举手答疑中' : (needQuiz ? '🎯 请先答题解锁下一幕' : (idx < steps.length - 1 ? '听完点「下一幕 ⏭」继续' : '已到最后一幕'))}</span>
        </div>
      </div>`;

      document.getElementById('chalkClose').onclick = () => { turnToken++; MAIC.close(); };
      const retryBtn = document.getElementById('maicRetryAI');
      if (retryBtn && opts.onRetryAI) retryBtn.onclick = () => opts.onRetryAI();
      document.getElementById('chalkPrev').onclick = () => { if (idx > 0) { idx--; interactiveState = {}; drawStep(); } };
      document.getElementById('chalkReplay').onclick = () => { if (st.say) speakRole(st.say, sp.id); };
      document.getElementById('chalkNext').onclick = () => {
        if (idx < steps.length - 1) { idx++; interactiveState = {}; drawStep(); }
        else { idx = 0; interactiveState = {}; drawStep(); }
      };

      // 交互白板事件：分数切分实验盘
      ov.querySelectorAll('[data-fcell]').forEach(btn => btn.onclick = () => {
        const ci = Number(btn.dataset.fcell);
        const curF = interactiveState.fracFilled != null ? interactiveState.fracFilled : (Number((st.data || {}).filled) || 1);
        interactiveState.fracFilled = (ci + 1 === curF) ? Math.max(0, ci) : (ci + 1);
        drawStep(true);
      });
      ov.querySelectorAll('[data-fadj]').forEach(btn => btn.onclick = () => {
        const delta = Number(btn.dataset.fadj);
        const curT = interactiveState.fracTotal || (Number((st.data || {}).total) || 4);
        const nextT = Math.max(2, Math.min(8, curT + delta));
        interactiveState.fracTotal = nextT;
        if (interactiveState.fracFilled != null && interactiveState.fracFilled > nextT) interactiveState.fracFilled = nextT;
        drawStep(true);
      });
      // 交互白板事件：课文关键词点击拆解
      ov.querySelectorAll('[data-hl]').forEach(btn => btn.onclick = () => {
        interactiveState.hlIdx = Number(btn.dataset.hl);
        drawStep(true);
      });

      // 随堂互动问答事件
      if (hasQuiz && !qaPanel) {
        ov.querySelectorAll('[data-mq]').forEach(btn => btn.onclick = () => {
          const picked = Number(btn.dataset.mq);
          const fb = document.getElementById('maicQuizFb');
          if (picked === Number(st.quiz.ans)) {
            quizPassed[idx] = true;
            if (window.SoundFX) SoundFX.success();
            btn.classList.add('ok');
            if (fb) fb.innerHTML = '🎉 <b style="color:#6ee7b7">' + esc(st.quiz.rightSay || '答对啦！继续前进！') + '</b>';
            const nxt = document.getElementById('chalkNext');
            if (nxt) nxt.disabled = false;
            if (st.quiz.rightSay) speakRole(st.quiz.rightSay, sp.id);
          } else {
            btn.classList.add('bad');
            if (fb) fb.innerHTML = '💡 <b style="color:#fde047">' + esc(st.quiz.wrongSay || '再仔细看看白板提示，换一个试试！') + '</b>';
            if (st.quiz.wrongSay) speakRole(st.quiz.wrongSay, 'weilong');
          }
        });
      }

      // 随时举手向教官追问事件
      const runAsk = async () => {
        const inp = document.getElementById('maicAskIn');
        const qTxt = (inp && inp.value || '').trim();
        if (!qTxt) return window.UI && UI.toast('请先输入或用键盘 🎙 说出你不懂的问题');
        if (window.Speech) Speech.stopAudio();
        qaPanel = { q: qTxt, loading: true, answer: '', points: [], say: '' };
        drawStep(true);
        try {
          const gl = window.Course ? Course.gradeLabel() : '三年级';
          const askPrompt = `你是小学${gl}《三角洲特训营》的威龙教官。孩子正在听互动白板课，突然举手提问，请你用小学生一听就懂的温暖大白话现场答疑，严格只输出纯 JSON：
当前课程：${script.title || ''}
课程背景：${script.context || ''}
当前第 ${idx + 1} 幕内容：${st.caption || st.say || ''}
孩子的提问：${qTxt}

输出格式：
{"answer":"用 2~3 句亲切大白话直接回答孩子的疑惑（不要出现×÷符号，写乘/除以）","points":["重点板书1","重点板书2"]}`;
          const raw = await Promise.race([
            AIHelper.askText(askPrompt),
            new Promise((_, rej) => setTimeout(() => rej(new Error('答疑超时')), 22000))
          ]);
          const obj = extractJson(raw);
          const ans = (obj && obj.answer) ? String(obj.answer) : String(raw || '').trim().slice(0, 180);
          const pts = (obj && Array.isArray(obj.points)) ? obj.points.slice(0, 3) : [];
          if (!qaPanel) return;
          qaPanel = { q: qTxt, loading: false, answer: ans || '好问题！把这一步再对照黑板上的数字慢慢看一遍，就能明白啦！', points: pts, say: ans };
          drawStep(true);
          speakRole(qaPanel.say, 'weilong');
        } catch (e) {
          if (!qaPanel) return;
          const fbAns = '好问题！威龙教官建议你先看看黑板上的关键条件，把数字和要求一一对应起来，慢慢想一步就能解开！';
          qaPanel = { q: qTxt, loading: false, answer: fbAns, points: ['① 圈出题目里最关键的 2 个信息', '② 可以再点「重听」听一遍这一幕'], say: fbAns };
          drawStep(true);
          speakRole(fbAns, 'weilong');
        }
      };
      const askBtn = document.getElementById('maicAskBtn');
      const askIn = document.getElementById('maicAskIn');
      if (askBtn) askBtn.onclick = runAsk;
      if (askIn) askIn.onkeydown = e => { if (e.key === 'Enter') runAsk(); };
      const qaRep = document.getElementById('qaReplayBtn');
      if (qaRep) qaRep.onclick = () => { if (qaPanel && qaPanel.say) speakRole(qaPanel.say, 'weilong'); };
      const qaRes = document.getElementById('qaResumeBtn');
      if (qaRes) qaRes.onclick = () => { qaPanel = null; drawStep(true); };

      const playStepSpeech = () => {
        const myTok = ++turnToken;
        if (Array.isArray(st.turns) && st.turns.length >= 2) {
          let ti = 0;
          const nextTurn = () => {
            if (myTok !== turnToken || ti >= st.turns.length) return;
            const cur = st.turns[ti];
            const tr = ROLES[cur.speaker] || ROLES.weilong;
            const ovCur = document.getElementById('chalkOverlay');
            if (!ovCur || ovCur.classList.contains('hidden')) return;
            ovCur.querySelectorAll('.maic-turn-row').forEach(el => {
              el.classList.toggle('speaking', Number(el.dataset.tidx) === ti);
            });
            ovCur.querySelectorAll('.maic-agent').forEach((el, ei) => {
              const id = ['weilong', 'wolf', 'stinger'][ei];
              const on = id === tr.id;
              el.classList.toggle('active', on);
              el.style.borderColor = on ? tr.color : '';
              const tg = el.querySelector('.maic-ag-tag');
              if (tg) { tg.textContent = on ? '🎙 发言中' : ROLES[id].tag; tg.style.color = on ? tr.color : '#94a3b8'; }
            });
            ti++;
            speakRole(cur.say, tr.id, () => {
              if (myTok === turnToken && ti < st.turns.length) setTimeout(nextTurn, 250);
            });
          };
          nextTurn();
        } else if (st.say) {
          speakRole(st.say, sp.id);
        }
      };

      const replayBtn = document.getElementById('chalkReplay');
      if (replayBtn) replayBtn.onclick = () => playStepSpeech();

      if (!skipSpeak && !qaPanel) playStepSpeech();
    };
    drawStep();
    return {
      appendSteps(extraSteps) {
        if (!Array.isArray(extraSteps) || !extraSteps.length) return;
        extraSteps.forEach(s => steps.push(s));
        script.expectTotal = steps.length;
        const ovNow = document.getElementById('chalkOverlay');
        if (ovNow && !ovNow.classList.contains('hidden')) {
          const nxt = document.getElementById('chalkNext');
          if (nxt && idx < steps.length - 1) nxt.textContent = '下一幕 ⏭';
        }
      }
    };
  }

  const MAIC = {
    close() {
      if (window.Speech) Speech.stopAudio();
      const ov = document.getElementById('chalkOverlay');
      if (ov) { ov.classList.add('hidden'); ov.innerHTML = ''; }
    },
    async openQuestion(q, opts) {
      if (!q) return;
      opts = opts || {};
      if (q.anim && Array.isArray(q.anim.steps) && q.anim.steps.length) {
        return playScript(enrichBuiltInAnim(q, !!opts.hintOnly));
      }
      const cacheKey = 'q2_' + String(q.q || '').slice(0, 60) + '_' + String(q.a || '');
      const cached = getCache(cacheKey);
      if (cached) return playScript(cached);

      showLoading('📡 召唤三角洲小队编写 6 幕互动课…');
      try {
        if (!window.AIHelper || !AIHelper.askText) throw new Error('无 AI 模块');
        const script = await generateQuestionScriptAI(q);
        const ov = document.getElementById('chalkOverlay');
        if (!ov || ov.classList.contains('hidden')) return;
        saveCache(cacheKey, script);
        playScript(script);
      } catch (e) {
        const ov = document.getElementById('chalkOverlay');
        if (!ov || ov.classList.contains('hidden')) return;
        playScript(fallbackQuestionScript(q));
      }
    },
    async openHomeworkMistake(taskText, subName, feedback) {
      const q = {
        q: `【${subName}作业错题】${taskText}`,
        a: '按正确思路订正',
        e: String(feedback || '').replace(/【[^】]+】/g, '').trim().slice(0, 180)
      };
      return MAIC.openQuestion(q, { hintOnly: false });
    },
    async openLesson(subKey, subName, unit, forceFresh) {
      if (!unit) return;
      const g = window.Course ? Course.grade() : 3;
      const cacheKey = `lesson4_g${g}_${subKey}_${unit.id}`;
      if (!forceFresh) {
        const cached = getCache(cacheKey);
        if (cached && cached.source === 'ai' && cached.steps && cached.steps.length >= 5) {
          return playScript(cached);
        }
      }

      showLoading(`📡 名师小队正在精讲备课：${unit.title}…`);
      try {
        if (!window.AIHelper || !AIHelper.askText) throw new Error('无 AI 模块');
        const part1 = await generateLessonPart1AI(subKey, subName, unit);
        const ov = document.getElementById('chalkOverlay');
        if (!ov || ov.classList.contains('hidden')) return;
        part1.expectTotal = 6;
        const handle = playScript(part1);
        // 后台无缝预加载后 3 幕（对比板书 + 考试真题 + 蜂医口诀），孩子听前 3 幕时零等待自动接续！
        generateLessonPart2AI(subKey, subName, unit, part1).then(extra => {
          if (handle && handle.appendSteps) handle.appendSteps(extra);
          saveCache(cacheKey, part1);
        }).catch(() => {});
      } catch (e) {
        const ov = document.getElementById('chalkOverlay');
        if (!ov || ov.classList.contains('hidden')) return;
        playScript(fallbackLessonScript(subKey, subName, unit), {
          onRetryAI: () => MAIC.openLesson(subKey, subName, unit, true)
        });
      }
    }
  };

  window.MAIC = MAIC;
})();
