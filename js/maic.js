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
  const toText = v => {
    if (v == null) return '';
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v);
    if (Array.isArray(v)) return v.map(toText).filter(Boolean).join(' ');
    if (typeof v === 'object') {
      const a = v.title || v.word || v.label || v.step || '';
      const b = v.text || v.desc || v.tip || v.meaning || v.explain || v.content || v.value || '';
      if (a && b && String(a) !== String(b)) return `${a}：${b}`;
      if (a || b) return String(a || b);
      return Object.values(v).map(toText).filter(Boolean).join('：');
    }
    return '';
  };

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

  const CLOUD_COURSE_API = 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/cf-sync';
  function fetchCloudCourse(key) {
    return new Promise((resolve) => {
      try {
        const xhr = new XMLHttpRequest();
        xhr.open('GET', CLOUD_COURSE_API + '?action=course_get&key=' + encodeURIComponent(key), true);
        xhr.timeout = 4000;
        xhr.onload = () => {
          try {
            const j = JSON.parse(xhr.responseText || '{}');
            if (j && j.ok && j.script && Array.isArray(j.script.steps) && j.script.steps.length >= 5) {
              j.script.fromCloud = true;
              return resolve(j.script);
            }
          } catch (e) {}
          resolve(null);
        };
        xhr.onerror = xhr.ontimeout = () => resolve(null);
        xhr.send();
      } catch (e) { resolve(null); }
    });
  }
  function saveCloudCourse(key, script) {
    try {
      if (!script || script.source !== 'ai' || !Array.isArray(script.steps) || script.steps.length < 5) return;
      const xhr = new XMLHttpRequest();
      xhr.open('POST', CLOUD_COURSE_API, true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.send(JSON.stringify({ action: 'course_save', key, script }));
    } catch (e) {}
  }

  function extractJson(txt) {
    if (!txt) return null;
    const s = String(txt).trim();
    const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const body = fence ? fence[1].trim() : s;
    const i = body.indexOf('{');
    if (i < 0) return null;
    const j = body.lastIndexOf('}');
    const cand = (j > i ? body.slice(i, j + 1) : body.slice(i)).replace(/,\s*([}\]])/g, '$1');
    try { return JSON.parse(cand); } catch (e) {}
    // 自动修复大模型偶发漏写尾部 ] 或 } 的 JSON（实测 Qwen3.8-Flash-Next 偶发少 ]}）
    try {
      const stack = [];
      let inStr = false, escCh = false;
      for (let k = 0; k < cand.length; k++) {
        const ch = cand[k];
        if (escCh) { escCh = false; continue; }
        if (ch === '\\') { escCh = true; continue; }
        if (ch === '"') { inStr = !inStr; continue; }
        if (inStr) continue;
        if (ch === '{') stack.push('}');
        else if (ch === '[') stack.push(']');
        else if ((ch === '}' || ch === ']') && stack.length && stack[stack.length - 1] === ch) stack.pop();
      }
      if (stack.length) {
        const repaired = cand.replace(/,\s*$/, '') + stack.reverse().join('');
        return JSON.parse(repaired);
      }
    } catch (e2) {}
    return null;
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

  function fallbackLessonScript(subKey, subName, unit, focusLesson) {
    const pts = (unit.keypoints || unit.points || []).slice(0, 4);
    const lessons = (unit.lessons || []).slice(0, 4);
    const firstPt = pts[0] || '先抓住本单元的核心主题与重点';
    const titleStr = String(focusLesson || unit.title || '');
    const isSimaguang = focusLesson ? /司马光/.test(focusLesson) : /司马光/.test(titleStr);
    const isMathFrac = subKey === 'math' && /分数/.test(titleStr + pts.join(''));
    const isMathPeri = subKey === 'math' && /周长|长方形|正方形/.test(titleStr + pts.join(''));
    const step1 = isSimaguang
      ? {
          speaker: 'weilong',
          visual: 'story_stage',
          data: {
            scene: 'simaguang',
            text: '群儿戏于庭，一儿登瓮，足跌没水中。众皆弃去，光持石击瓮破之，水迸，儿得活。',
            trans: '一群小孩在庭院里玩耍，一个小孩爬上大水缸，失足掉进水里淹没了。其他小孩都吓得抛下他跑了，只有司马光拿起石头砸破大水缸，水猛地涌出来，小孩得救了。'
          },
          turns: [
            { speaker: 'weilong', say: '看画面里的大水缸！一个小朋友失足掉进了水缸里，别人都吓跑了，只有司马光拿着石头准备砸缸救人！' },
            { speaker: 'wolf', say: '教官，文言文里的“瓮”是什么呀？为什么司马光不直接拉他出来，非要砸破它呢？' },
            { speaker: 'weilong', say: '红狼问得太好了！瓮就是口小肚子大的大陶缸，小孩力气小拉不动，砸破缸让水喷出来救人最快！你快点一下砸缸按钮看看！' }
          ],
          caption: '点一点「🪨 砸缸」看水迸动画，还可以点「🔄 白话译文」对照原文！',
          say: '快点一下砸缸按钮，看看司马光是怎么机智救人的！'
        }
      : (isMathPeri
        ? {
            speaker: 'weilong',
            visual: 'rect_perimeter',
            data: { w: 8, h: 5, unit: '厘米', label: '长方形训练场' },
            turns: [
              { speaker: 'weilong', say: '图形一周的长度就是周长！快点下面的按钮，让小蚂蚁沿着长方形四条边爬一圈！' },
              { speaker: 'wolf', say: '教官，是不是把长和宽加起来就行了呀？' },
              { speaker: 'weilong', say: '哈哈红狼可别漏了另外两条边！长方形有两条长和两条宽，所以周长等于长加宽的和再乘二！' }
            ],
            caption: '点按钮让小蚂蚁沿四条边爬一圈，亲眼看周长怎么算出来！',
            say: '点按钮让小蚂蚁沿四条边爬一圈，亲眼看周长怎么算出来！'
          }
        : (isMathFrac
          ? {
              speaker: 'weilong',
              visual: 'fraction_lab',
              data: { total: 6, filled: 2, prompt: '动手点一点方格涂色，或按 +/- 改变总份数！' },
              turns: [
                { speaker: 'weilong', say: '咱们来玩披萨切分实验！平均分成六份，涂色两份就是六分之二！' },
                { speaker: 'wolf', say: '教官，如果切得一大一小不均匀，也能叫六分之二吗？' },
                { speaker: 'weilong', say: '绝对不行！记住分数的铁律：必须“平均分”才行！快点下面方块试试看！' }
              ],
              caption: '点击小方块给披萨涂色，感受平均分与分数的关系！',
              say: '点击小方块给披萨涂色，感受平均分与分数的关系！'
            }
          : {
              speaker: 'weilong',
              visual: subKey === 'math' ? 'bar_model' : 'story',
              data: subKey === 'math'
                ? { title: titleStr + ' · 线段图思维', bars: [{ label: '基础量', val: 12, color: '#38bdf8' }, { label: '比较量', val: 24, color: '#f59e0b' }], formula: '先画线段图找数量关系，再列式！' }
                : { badge: `📘 ${subName} · 情境导入`, headline: titleStr, body: `本课包含：${lessons.join('、') || '核心新知识'}。今天威龙教官带你把核心考点彻底打通！` },
              caption: `欢迎来到《${subName}》${titleStr}！咱们用 6 幕互动小课堂把新课彻底学明白！`,
              say: `欢迎来到${subName}，${titleStr}！今天威龙教官带你用六幕互动小课堂把新课彻底学明白！`
            }));

    const visual2 = isSimaguang
      ? {
          visual: 'word_match',
          data: {
            prompt: '把左边的古文重点字，和右边正确的白话意思配对连起来！',
            pairs: [
              { word: '瓮(wèng)', tip: '口小肚大的大陶缸' },
              { word: '没(mò)', tip: '淹没、沉入水中' },
              { word: '皆(jiē)', tip: '全、都的意思' },
              { word: '迸(bèng)', tip: '水猛地涌出喷射' }
            ]
          }
        }
      : (isMathFrac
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
            }));

    return {
      title: `🎬 6 幕互动精讲 · ${titleStr}`,
      context: `学科：${subName}；课题：${titleStr}；课文：${lessons.join('、')}；核心要点：${pts.join('；')}`,
      source: 'local',
      steps: [
        step1,
        Object.assign({
          speaker: 'weilong',
          caption: isSimaguang
            ? '👆 来玩古文词义连连看：先点左边 1 个字，再点右边对应解释！'
            : (isMathFrac
              ? '👆 点一点中间的小方块给披萨涂色，或按加减号改变份数！'
              : (subKey === 'chinese'
                ? '👆 点一点中间带 🔍 放大镜的蓝色词卡，切换查看每一课重点解析！'
                : '看清屏幕中间这几条核心考点，每一步都很关键！')),
          say: isSimaguang
            ? '来玩古文词义连连看吧！先点左边的古文字，再点右边正确的白话解释！'
            : (isMathFrac
              ? '点一点屏幕中间的小方块涂色，或者按加减号，亲眼看看分数是怎么变化的！'
              : (subKey === 'chinese'
                ? '点一点屏幕中间带放大镜的词卡按钮，就能切换查看每一课的重点解析哦！'
                : '看清屏幕中间这几条核心考点，跟着威龙教官一起记住它们！'))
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
            lines: ['📘 本课通关：' + unit.title, '🎁 下一步：完成 5 道预习闯关题（+0.05 分），自动解锁同步巩固！'],
            rule: '🩺 蜂医必背口诀：先听小队抓重点，动手互动记得牢，遇到不懂就举手！'
          },
          caption: '预习微课圆满结束！记住蜂医的口诀，现在关掉黑板去完成 5 道预习题领赏金吧！',
          say: '预习微课圆满结束！记住蜂医的口诀：先听小队抓重点，动手互动记得牢，现在去完成五道预习题领赏金吧！'
        }
      ]
    };
  }

  /** 调用腾讯云免费大模型即时生成 OpenMAIC 完整 6 幕深度互动剧本（支持数学参数化动态图解：线段图 bar_model / 周长蚂蚁爬圈 rect_perimeter / 分数实验 fraction_lab） */
  async function generateQuestionScriptAI(q) {
    const gl = window.Course ? Course.gradeLabel() : '三年级';
    const ansText = window.QB ? QB.answerText(q) : String(q.a || '');
    const qStr = String(q.q || '');
    const isMath = /[0-9＋+\-×÷=厘米分米千米米周长面积分数倍]|应用|计算|多少/.test(qStr);
    const mathVisHint = isMath
      ? `第2幕必须选最适合这道数学题的**参数化动态图解**（不要写空话）：
- 倍比/和差/加减/行程应用题 -> visual="bar_model", data:{"title":"线段图分析","bars":[{"label":"已知量名称","val":12,"color":"#38bdf8"},{"label":"所求/比较量","val":24,"color":"#f59e0b"}],"formula":"列式与得数"}
- 长方形/正方形周长题 -> visual="rect_perimeter", data:{"w":8,"h":5,"unit":"厘米","label":"长方形菜地"}
- 分数题 -> visual="fraction_lab", data:{"total":6,"filled":2,"prompt":"点方块涂色"}
- 纯计算/竖式题 -> visual="steps", data:{"items":["① 具体第一步算式","② 具体第二步算式","③ 验算"]}`
      : `第2幕 visual="highlight_text", data:{"sentence":"题干核心句","highlights":[{"word":"关键词1","tip":"具体解释"},{"word":"关键词2","tip":"具体解释"}]}`;

    const prompt = `你是小学${gl}《三角洲特训营》OpenMAIC 多智能体课堂导演。围绕下面题目写 6 幕深度互动白板课（威龙 weilong / 红狼 wolf / 蜂医 stinger），紧凑纯JSON（勿加markdown，不要写×÷符号，写乘/除以）：
题目：${qStr}
正确答案：${ansText}
解析：${String(q.e || '')}

要求：
1. 第1幕 visual="story"（生活场景引出题意），必须带 **3轮完整对话闭环 turns**：[weilong读题画重点, wolf提出真实疑惑, weilong当场解答并引出画图]（绝不能让wolf提问没下文！）；
2. ${mathVisHint}；
3. 第3幕 speaker="wolf", visual="compare"（红狼真实错解 bad vs 正解 good + 2选1纠错 quiz）；
4. 第4幕 speaker="weilong", visual="formula"（分步完整算式/推理 + ✅ 答案：${ansText}）；
5. 第5幕 speaker="wolf", visual="formula"（换数字的举一反三变式 2选1 quiz）；
6. 第6幕 speaker="stinger", visual="formula"（必背通关口诀）。
输出：{"title":"🎬 ...","steps":[...6幕...]}`;
    const raw = await Promise.race([
      AIHelper.askText(prompt),
      new Promise((_, rej) => setTimeout(() => rej(new Error('AI 备课超时')), 28000))
    ]);
    const parsed = extractJson(raw);
    if (!parsed || !Array.isArray(parsed.steps) || parsed.steps.length < 4) throw new Error('剧本解析失败');
    parsed.context = `题目：${qStr}；答案：${ansText}；解析：${String(q.e || '')}`;
    parsed.source = 'ai';
    return parsed;
  }

  async function generateLessonPart1AI(subKey, subName, unit, focusLesson) {
    const gl = window.Course ? Course.gradeLabel() : '三年级';
    const rawPts = (unit.keypoints || unit.points || []).join('；').slice(0, 260);
    // 关键：选定具体单篇课文时（如《25 掌声》），绝不把含其他课文名的整单元要点塞进 prompt，防止 AI 被带偏讲成《司马光》！
    const pts = focusLesson ? `专讲《${focusLesson}》这一篇课文的真实故事情节、重点词句与人物品质` : rawPts;
    const lessons = focusLesson ? String(focusLesson) : (unit.lessons || []).join('、').slice(0, 140);
    const topicTitle = focusLesson ? `${focusLesson}（${unit.title}）` : unit.title;
    const isSimaguang = focusLesson ? /司马光/.test(focusLesson) : /司马光/.test(unit.title);
    const focusGuard = focusLesson ? `【铁律】本节课只专讲《${focusLesson}》这一篇课文，严禁提及或讲成《司马光》或本单元其他课文！` : '';
    const isMathFrac = subKey === 'math' && /分数/.test(topicTitle + pts);
    const isMathPeri = subKey === 'math' && /周长|长方形|正方形/.test(topicTitle + pts);

    const vis1Rule = isSimaguang
      ? `第1幕 visual="story_stage", data:{"scene":"simaguang","text":"群儿戏于庭，一儿登瓮，足跌没水中。众皆弃去，光持石击瓮破之，水迸，儿得活。","trans":"一群小孩在庭院里玩耍，一个小孩爬上大水缸，失足掉进水里淹没了。其他小孩都吓得抛下他跑了，只有司马光拿起石头砸破大水缸，水猛地涌出来，小孩得救了。"}`
      : (subKey === 'chinese' || subKey === 'english'
        ? `第1幕 visual="story_stage", data:{"scene":"comic","text":"本课真实核心原文/句型","trans":"完整白话译文/中文意思","frames":[{"icon":"🌅","title":"起因/场景","desc":"20字具体画面"},{"icon":"⚡","title":"经过/关键动作","desc":"20字具体画面"},{"icon":"🌟","title":"结果/启发","desc":"20字具体画面"}]}（必须填满3个frames，台词里说“看白板上的三张故事卡片”，不要说“看漫画”或“看分镜”）`
        : (isMathPeri
          ? `第1幕 visual="rect_perimeter", data:{"w":8,"h":5,"unit":"厘米","label":"长方形训练场"}`
          : (isMathFrac
            ? `第1幕 visual="fraction_lab", data:{"total":6,"filled":2,"prompt":"点下面方块涂色，看看涂2份占6份的几分之几"}`
            : (subKey === 'math'
              ? `第1幕 visual="bar_model", data:{"title":"本课典型例题线段图","bars":[{"label":"第一份量","val":12,"color":"#38bdf8"},{"label":"第二份量","val":24,"color":"#f59e0b"}],"formula":"把具体算式写这里"}`
              : `第1幕 visual="story_stage", data:{"scene":"comic","text":"本课核心科学现象","trans":"背后的通俗科学原理","frames":[{"icon":"🔬","title":"观察现象","desc":"..."},{"icon":"⚗️","title":"动手实验","desc":"..."},{"icon":"💡","title":"科学结论","desc":"..."}]}`))));

    const vis2Rule = (subKey === 'chinese' || subKey === 'english')
      ? `第2幕 speaker="weilong", visual="word_match", data:{"prompt":"把左边的难懂字词/单词，和右边正确的意思配对连起来！","pairs":[{"word":"词1","tip":"通俗解释1"},{"word":"词2","tip":"通俗解释2"},{"word":"词3","tip":"通俗解释3"},{"word":"词4","tip":"通俗解释4"}]}, turns:[{"speaker":"weilong","say":"先来玩词义连连看，把重点词记牢！"},{"speaker":"wolf","say":"教官，这几个词里哪个最容易考呀？"},{"speaker":"weilong","say":"把四个词都配对成功，等会儿做题就能一秒选对！"}]`
      : (isMathFrac
        ? `第2幕 speaker="weilong", visual="steps", data:{"items":["分母：下面的数表示总共平均分成几份","分子：上面的数表示取了其中几份","平均分：必须每份大小完全相同才能用分数表示"]}, turns:[{"speaker":"weilong","say":"记住分数的三要素！分母在下面，表示一共平均分成几份。"},{"speaker":"wolf","say":"教官，那分子和分母我老搞混，怎么一眼记住呀？"},{"speaker":"weilong","say":"记住口诀：妈妈在下面托着孩子！分母在下面，分子在上面，而且必须平均分！"}]`
        : `第2幕 speaker="weilong", visual="steps", data:{"items":["① 具体审题条件","② 具体列式/推理步骤","③ 验算与单位检查"]}, turns:[{"speaker":"weilong","say":"第一步先找准题目里的关键条件和数字！"},{"speaker":"wolf","say":"教官，第二步列式的时候最容易在哪出错呀？"},{"speaker":"weilong","say":"千万别漏掉单位和括号，算完再用第三步倒推验算一遍！"}]`);

    const prompt = `你是小学${gl}《${subName}》特级名师，正在用 OpenMAIC 多角色互动课堂精讲《${topicTitle}》（要点：${pts || '本课核心内容'}）。${focusGuard}
严禁说目录废话！必须讲真实原文/例题，且不要出现×÷符号（写乘/除以）。
仅输出前半堂课（第1~3幕）紧凑纯JSON（勿加markdown代码块）：
- ${vis1Rule}
  并且第1幕**必须带完整 3 轮对话闭环 turns**（每句22~38字）：
  [ {"speaker":"weilong","say":"讲解画面与原文/例题"}, {"speaker":"wolf","say":"提出一个小学生真实会问的具体疑惑（如瓮是什么/为什么这样算）"}, {"speaker":"weilong","say":"当场用大白话直接回答红狼刚才的疑惑，形成完整闭环！"} ]
- ${vis2Rule}（键名严格用 word 和 tip，绝不用其他键名！）
- 第3幕 speaker="wolf", visual="compare", data:{"bad":"红狼真实读错/理解错/算错的例子","good":"正确读法/理解/算法"}, quiz:{"q":"2选1真实纠错题","opts":["正确项","错误项"],"ans":0,"rightSay":"答对表扬并解释","wrongSay":"温柔指出错因"}
格式：{"title":"🎬 精讲 · ${focusLesson || unit.title}","steps":[第1幕, 第2幕, 第3幕]}`;
    const raw = await Promise.race([
      AIHelper.askText(prompt),
      new Promise((_, rej) => setTimeout(() => rej(new Error('AI 备课超时')), 26000))
    ]);
    const parsed = extractJson(raw);
    if (!parsed || !Array.isArray(parsed.steps) || parsed.steps.length < 3) throw new Error('微课解析失败');
    parsed.steps = parsed.steps.slice(0, 3);
    parsed.context = `学科：${subName}；课题：${topicTitle}；要点：${pts}`;
    parsed.source = 'ai';
    return parsed;
  }

  async function generateLessonPart2AI(subKey, subName, unit, part1, focusLesson) {
    const gl = window.Course ? Course.gradeLabel() : '三年级';
    const topicTitle = focusLesson ? `${focusLesson}（${unit.title}）` : unit.title;
    const p1Summary = (part1.steps || []).map((s, i) => `第${i + 1}幕:${s.caption || ''}`).join('；').slice(0, 220);
    const prompt = `你是小学${gl}《${subName}》特级名师，接续刚才的前3幕（${p1Summary}），为《${topicTitle}》写后半堂课（第4~6幕）紧凑纯JSON（勿加markdown代码块），必须是有干货的具体对比、考试真题与必考考点：
- 第4幕 speaker="weilong", visual="table", data:{"headers":["对比项/考点","具体例子与解析"],"rows":[["项1","具体例子1"],["项2","具体例子2"],["项3","具体例子3"]]}, turns:[{"speaker":"weilong","say":"讲解对照表重点"},{"speaker":"wolf","say":"问一个对比里的细节"},{"speaker":"stinger","say":"蜂医温柔补充回答红狼的问题"}]
- 第5幕 speaker="wolf", visual="formula", data:{"lines":["本课高频考试真题"],"rule":"先思考再选答案"}, caption:"红狼出题考考你！", say:"听完讲解，来挑战一道考试真题吧！", quiz:{"q":"1道具体的本课真实考题","opts":["选项A","选项B"],"ans":0,"rightSay":"答对解析","wrongSay":"错因提示"}
- 第6幕 speaker="stinger", visual="formula", data:{"lines":["考点1:...","考点2:...","考点3:..."],"rule":"🩺 蜂医必背通关口诀：..."}, caption:"蜂医总结本课必考口诀！", say:"本课必考要点都记牢啦，记住蜂医口诀，考试稳稳拿满分！"
输出：{"steps":[第4幕, 第5幕, 第6幕]}`;
    const raw = await Promise.race([
      AIHelper.askText(prompt),
      new Promise((_, rej) => setTimeout(() => rej(new Error('后半课超时')), 24000))
    ]);
    const parsed = extractJson(raw);
    if (!parsed || !Array.isArray(parsed.steps) || parsed.steps.length < 2) throw new Error('后半课解析失败');
    return parsed.steps.slice(0, 3);
  }

  /** 渲染白板画面（参数化数学动态图解 + 具象情景互动舞台 + 词义配对小游戏 + 激光笔聚焦，100% 兼容 iOS 10.3.4） */
  function renderVisual(st, interactiveState) {
    const d = st.data || {};
    const laserIdx = interactiveState.laserIdx != null ? interactiveState.laserIdx : -1;

    // 1. 语文/科学具象情景互动舞台（含真正可点击砸缸的《司马光》大水缸 + 通用3格分镜 + 翻牌白话译文）
    if (st.visual === 'story_stage') {
      const showTrans = !!interactiveState.showTrans;
      if (d.scene === 'simaguang') {
        const smashed = !!interactiveState.smashed;
        return `<div class="maic-svg-wrap">
          <svg viewBox="0 0 420 185" xmlns="http://www.w3.org/2000/svg">
            <rect width="420" height="185" fill="#dbeafe" rx="8"/>
            <rect y="138" width="420" height="47" fill="#86efac"/>
            <circle cx="372" cy="34" r="18" fill="#fde047"/>
            <rect x="26" y="42" width="12" height="98" fill="#92400e"/>
            <circle cx="32" cy="36" r="24" fill="#22c55e"/>
            <!-- 真正的古代陶土大水缸（带卷边缸口、缸颈、圆鼓缸身、底座） -->
            <ellipse cx="215" cy="142" rx="56" ry="12" fill="#451a03" opacity="0.35"/>
            <path d="M168,78 C154,102 158,136 184,144 L246,144 C272,136 276,102 262,78 Z" fill="#9a3412" stroke="#431407" stroke-width="2.5"/>
            <ellipse cx="215" cy="76" rx="52" ry="12" fill="#c2410c" stroke="#431407" stroke-width="2.5"/>
            <ellipse cx="215" cy="76" rx="42" ry="7.5" fill="${smashed ? '#7c2d12' : '#38bdf8'}"/>
            <text x="215" y="122" fill="#fef3c7" font-size="13" font-weight="bold" text-anchor="middle">大水缸(瓮)</text>
            ${smashed ? `
              <!-- 砸破裂缝 + 喷涌水流（水迸） + 获救小孩 -->
              <polyline points="236,88 244,104 234,116 248,134" fill="none" stroke="#fef08a" stroke-width="3.5" class="maic-anim-shake"/>
              <path d="M244,114 Q285,110 315,142 L262,146 Z" fill="#38bdf8" opacity="0.9" class="maic-anim-splash"/>
              <circle cx="292" cy="120" r="6" fill="#0ea5e9" class="maic-anim-bounce"/>
              <circle cx="312" cy="130" r="5" fill="#38bdf8" class="maic-anim-bounce"/>
              <text x="278" y="96" fill="#0369a1" font-size="12.5" font-weight="bold" text-anchor="middle">💦 水迸！</text>
              <circle cx="362" cy="118" r="11" fill="#fed7aa" stroke="#9a3412" stroke-width="1.5"/>
              <rect x="353" y="130" width="18" height="20" rx="5" fill="#22c55e"/>
              <text x="362" y="98" fill="#15803d" font-size="12" font-weight="bold" text-anchor="middle">🎉 儿得活</text>
            ` : `
              <!-- 落水小孩呼救 + 司马光持石准备砸缸 -->
              <circle cx="215" cy="64" r="10" fill="#fed7aa" stroke="#9a3412" stroke-width="1.5" class="maic-anim-float"/>
              <text x="215" y="48" fill="#dc2626" font-size="12" font-weight="bold" text-anchor="middle">救命！没水中</text>
              <circle cx="110" cy="108" r="11" fill="#fed7aa" stroke="#7c2d12" stroke-width="1.5"/>
              <rect x="101" y="120" width="18" height="24" rx="5" fill="#2563eb"/>
              <text x="110" y="92" fill="#1e3a8a" font-size="12" font-weight="bold" text-anchor="middle">司马光(持石)</text>
              <polygon points="130,104 146,98 152,110 136,116" fill="#64748b" stroke="#1e293b" stroke-width="1.5" class="maic-anim-fly"/>
            `}
          </svg>
          <div style="margin-top:8px;display:flex;justify-content:center;flex-wrap:wrap">
            <button type="button" class="btn small ${smashed ? 'ghost' : 'orange'}" data-smash="1" style="margin:0 6px 4px 0;${smashed ? 'background:#334155;color:#fff;border:none' : ''}">${smashed ? '🔄 复原水缸再看一遍' : '🪨 点我帮司马光砸缸看「水迸」'}</button>
            ${d.trans ? `<button type="button" class="btn small green" data-trans="1" style="margin-bottom:4px">${showTrans ? '🙈 收起白话译文' : '🔄 点我看白话译文'}</button>` : ''}
          </div>
          ${d.text ? `<div class="maic-svg-sub">📖 <b>原文：</b>${esc(d.text)}</div>` : ''}
          ${(showTrans && d.trans) ? `<div class="maic-trans-box">💬 <b>白话译文：</b>${esc(d.trans)}</div>` : ''}
        </div>`;
      }
      let frames = Array.isArray(d.frames) ? d.frames.slice(0, 3)
        : (Array.isArray(d.panels) ? d.panels.slice(0, 3)
        : (Array.isArray(d.scenes) ? d.scenes.slice(0, 3) : []));
      if (!frames.length) {
        const srcTxt = toText(d.text || d.trans || st.caption || st.say || '');
        const sents = srcTxt.split(/[。！？；\n]+/).map(x => x.trim()).filter(Boolean);
        frames = [
          { icon: '🌅', title: '场景引入', desc: sents[0] || toText(st.turns && st.turns[0] && st.turns[0].say) || '先看本课故事背景与核心场景' },
          { icon: '⚡', title: '关键细节', desc: sents[1] || toText(st.turns && st.turns[1] && st.turns[1].say) || '抓住人物言行与最关键的变化' },
          { icon: '🌟', title: '核心收获', desc: sents[2] || toText(st.turns && st.turns[2] && st.turns[2].say) || '体会人物品质与本课必考重点' }
        ];
      }
      return `<div class="maic-svg-wrap" style="padding:10px">
        ${frames.length ? `<div style="display:flex;justify-content:space-between;margin-bottom:8px">${frames.map((fr, fi) => `
          <div class="maic-frame-card ${laserIdx === fi ? 'maic-laser' : ''}" style="width:31.5%;background:rgba(30,41,59,0.9);border:1.5px solid rgba(56,189,248,0.35);border-radius:10px;padding:8px 6px;text-align:center">
            <div style="font-size:20px;margin-bottom:3px">${esc(fr.icon || (fi + 1))}</div>
            <div style="font-size:12.5px;font-weight:800;color:#fde047;margin-bottom:3px"><span class="maic-laser-dot" style="display:${laserIdx === fi ? 'inline-block' : 'none'}"></span>${esc(toText(fr.title))}</div>
            <div style="font-size:11.5px;color:#cbd5e1;line-height:1.45">${esc(toText(fr.desc))}</div>
          </div>`).join('')}</div>` : ''}
        ${d.text ? `<div class="maic-svg-sub">📖 ${esc(d.text)}</div>` : ''}
        ${d.trans ? `<div style="margin-top:8px;text-align:left"><button type="button" class="btn small green" data-trans="1">${showTrans ? '🙈 收起解析/译文' : '🔄 点我看白话译文/原理'}</button></div>` : ''}
        ${(showTrans && d.trans) ? `<div class="maic-trans-box">💬 ${esc(d.trans)}</div>` : ''}
      </div>`;
    }

    // 2. 数学参数化动态线段图（倍比/和差/加减应用题分步画图演示）
    if (st.visual === 'bar_model') {
      const bars = (Array.isArray(d.bars) && d.bars.length) ? d.bars.slice(0, 4) : [{ label: '已知量', val: 12, color: '#38bdf8' }, { label: '比较量', val: 24, color: '#f59e0b' }];
      const stepShow = interactiveState.barStep != null ? interactiveState.barStep : bars.length;
      const maxVal = Math.max.apply(null, bars.map(b => Math.max(1, Number(b.val) || 10)));
      const h = 38 + bars.length * 42 + 28;
      let svgRows = '';
      bars.forEach((b, bi) => {
        const y = 36 + bi * 42;
        const val = Math.max(1, Number(b.val) || 10);
        const w = Math.max(36, Math.round((val / maxVal) * 250));
        const vis = bi < stepShow;
        const col = b.color || ['#38bdf8', '#f59e0b', '#34d399', '#a78bfa'][bi % 4];
        svgRows += `<text x="12" y="${y + 18}" fill="#e2e8f0" font-size="12.5" font-weight="bold">${esc(String(b.label || ('量' + (bi + 1))).slice(0, 7))}</text>`;
        if (vis) {
          svgRows += `<rect x="108" y="${y}" width="${w}" height="26" rx="6" fill="${col}" stroke="${laserIdx === bi ? '#facc15' : '#fff'}" stroke-width="${laserIdx === bi ? 3 : 1.2}"/>`;
          svgRows += `<text x="${108 + w + 8}" y="${y + 18}" fill="#fde047" font-size="13" font-weight="bold">${esc(b.valText || String(val))}</text>`;
        } else {
          svgRows += `<rect x="108" y="${y}" width="${w}" height="26" rx="6" fill="none" stroke="#475569" stroke-dasharray="4,4"/>`;
        }
      });
      return `<div class="maic-math-box">
        <div class="maic-hl-guide">📐 数学动态线段图：点下面按钮分步看画图过程！</div>
        <svg viewBox="0 0 420 ${h}" xmlns="http://www.w3.org/2000/svg">
          <text x="12" y="20" fill="#6ee7b7" font-size="13.5" font-weight="bold">${esc(d.title || '线段图分析')}</text>
          ${svgRows}
          ${(stepShow >= bars.length && d.formula) ? `<text x="12" y="${h - 8}" fill="#fef08a" font-size="13.5" font-weight="bold">✅ ${esc(d.formula)}</text>` : ''}
        </svg>
        <div style="margin-top:6px">
          <button type="button" class="btn small orange" data-barstep="1">▶ 分步演示画图（已画 ${Math.min(stepShow, bars.length)}/${bars.length} 条）</button>
        </div>
      </div>`;
    }

    // 3. 数学周长蚂蚁爬圈动态演示
    if (st.visual === 'rect_perimeter') {
      const rw = Math.max(1, Number(d.w) || 8), rh = Math.max(1, Number(d.h) || 5), unit = d.unit || '厘米';
      const side = interactiveState.periSide != null ? interactiveState.periSide : 4;
      const sum = (side >= 1 ? rw : 0) + (side >= 2 ? rh : 0) + (side >= 3 ? rw : 0) + (side >= 4 ? rh : 0);
      const c = i => side >= i ? '#facc15' : '#475569';
      return `<div class="maic-math-box">
        <div class="maic-hl-guide">🐜 周长爬圈实验：点按钮让小蚂蚁沿四条边走一圈！</div>
        <svg viewBox="0 0 420 175" xmlns="http://www.w3.org/2000/svg">
          <rect x="95" y="38" width="230" height="96" fill="rgba(52,211,153,0.14)"/>
          <line x1="95" y1="38" x2="325" y2="38" stroke="${c(1)}" stroke-width="${side >= 1 ? 5 : 2.5}"/>
          <line x1="325" y1="38" x2="325" y2="134" stroke="${c(2)}" stroke-width="${side >= 2 ? 5 : 2.5}"/>
          <line x1="325" y1="134" x2="95" y2="134" stroke="${c(3)}" stroke-width="${side >= 3 ? 5 : 2.5}"/>
          <line x1="95" y1="134" x2="95" y2="38" stroke="${c(4)}" stroke-width="${side >= 4 ? 5 : 2.5}"/>
          <text x="210" y="28" fill="#fef08a" font-size="13.5" font-weight="bold" text-anchor="middle">长 = ${rw}${unit}</text>
          <text x="342" y="90" fill="#38bdf8" font-size="13" font-weight="bold">宽=${rh}</text>
          <text x="210" y="156" fill="#a7f3d0" font-size="13" font-weight="bold" text-anchor="middle">已走周长：${sum} ${unit}${side >= 4 ? '（公式：(长+宽)×2 = ' + (2 * (rw + rh)) + unit + '）' : ''}</text>
          <text x="210" y="92" fill="#e2e8f0" font-size="14" font-weight="bold" text-anchor="middle">${esc(d.label || '长方形')}</text>
        </svg>
        <div style="margin-top:6px">
          <button type="button" class="btn small green" data-peri="1">🐜 ${side >= 4 ? '重新爬一圈' : '走下一条边 (' + side + '/4)'}</button>
        </div>
      </div>`;
    }

    // 4. 古文/英语词义配对小游戏（真正有用的互动：左手点词、右手点解释）
    if (st.visual === 'word_match') {
      const rawPairs = Array.isArray(d.pairs) ? d.pairs.slice(0, 4) : [];
      const pairs = rawPairs.map((p, pi) => ({
        id: pi,
        word: String(p.word || p.term || p.key || ('词' + (pi + 1))),
        tip: String(p.tip || p.meaning || p.explain || p.desc || p.definition || '结合句意理解')
      }));
      if (!interactiveState.matchOrder) {
        const ord = pairs.map((_, i) => i);
        if (ord.length >= 2) { const tmp = ord[0]; ord[0] = ord[ord.length - 1]; ord[ord.length - 1] = tmp; }
        if (ord.length >= 4) { const tmp = ord[1]; ord[1] = ord[2]; ord[2] = tmp; }
        interactiveState.matchOrder = ord;
      }
      const matched = interactiveState.matched || {};
      const selL = interactiveState.selL != null ? interactiveState.selL : -1;
      const errR = interactiveState.errR != null ? interactiveState.errR : -1;
      const doneCnt = Object.keys(matched).length;
      return `<div class="maic-hl">
        <div class="maic-hl-guide">🎮 词义连连看：先点左边 1 个词，再点右边对应解释（已配对 ${doneCnt}/${pairs.length}）</div>
        <div class="maic-match-grid">
          <div class="maic-match-col">
            ${pairs.map(p => `<button type="button" class="maic-mcard ${matched[p.id] ? 'ok' : (selL === p.id ? 'sel' : '')}" data-ml="${p.id}">${matched[p.id] ? '✅ ' : '🔹 '}${esc(p.word)}</button>`).join('')}
          </div>
          <div class="maic-match-col">
            ${interactiveState.matchOrder.map(rid => {
              const p = pairs[rid];
              if (!p) return '';
              return `<button type="button" class="maic-mcard ${matched[p.id] ? 'ok' : (errR === p.id ? 'err' : '')}" data-mr="${p.id}">${matched[p.id] ? '✅ ' : ''}${esc(p.tip)}</button>`;
            }).join('')}
          </div>
        </div>
        ${doneCnt >= pairs.length && pairs.length > 0 ? '<div class="maic-hl-tip">🎉 全部配对通关！这些重点词的意思你已经彻底记住啦！</div>' : ''}
      </div>`;
    }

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
      const rawHls = Array.isArray(d.highlights) ? d.highlights : [];
      const hls = rawHls.map((h, hi) => ({
        word: String((h && (h.word || h.term || h.key || h.text)) || ('词' + (hi + 1))),
        tip: String((h && (h.tip || h.meaning || h.explain || h.desc || h.definition || h.note)) || '结合句子上下文体会这个词的意思！')
      }));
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
        <div class="maic-step-row ${laserIdx === i ? 'maic-laser' : ''}">
          <span class="maic-step-num">${laserIdx === i ? '🔴' : (i + 1)}</span>
          <span class="maic-step-txt">${esc(toText(txt))}</span>
        </div>`).join('')}</div>`;
    }
    if (st.visual === 'compare') {
      return `<div class="maic-cmp">
        <div class="maic-cmp-box bad ${laserIdx === 0 ? 'maic-laser' : ''}"><div class="maic-cmp-hd">${laserIdx === 0 ? '<span class="maic-laser-dot"></span>' : ''}❌ 红狼常见误区</div><div class="maic-cmp-bd">${esc(toText(d.bad))}</div></div>
        <div class="maic-cmp-box good ${laserIdx >= 1 ? 'maic-laser' : ''}"><div class="maic-cmp-hd">${laserIdx >= 1 ? '<span class="maic-laser-dot"></span>' : ''}✅ 威龙正确思路</div><div class="maic-cmp-bd">${esc(toText(d.good))}</div></div>
      </div>`;
    }
    if (st.visual === 'table') {
      const h = Array.isArray(d.headers) ? d.headers : ['重点', '要点'];
      const rows = Array.isArray(d.rows) ? d.rows : [];
      return `<table class="maic-tbl">
        <tr>${h.map(x => `<th>${esc(toText(x))}</th>`).join('')}</tr>
        ${rows.map((r, ri) => `<tr class="maic-tbl-row ${laserIdx === ri ? 'maic-laser' : ''}">${(Array.isArray(r) ? r : [r, '']).map((c, ci) => `<td>${(ci === 0 && laserIdx === ri) ? '<span class="maic-laser-dot"></span>' : ''}${esc(toText(c))}</td>`).join('')}</tr>`).join('')}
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
      ${(d.lines || []).map((l, li) => `<div class="maic-form-line ${laserIdx === li ? 'maic-laser' : ''}" style="font-size:16px;font-weight:800;color:#fef08a;margin:7px 0;line-height:1.5;padding:4px 6px;border-radius:7px">${laserIdx === li ? '<span class="maic-laser-dot"></span>' : ''}${esc(toText(l))}</div>`).join('')}
      ${d.rule ? `<div style="margin-top:10px;padding:8px 12px;border-radius:9px;background:rgba(52,211,153,0.18);border:1px solid #34d399;color:#a7f3d0;font-size:13.5px;font-weight:bold">${esc(toText(d.rule))}</div>` : ''}
    </div>`;
  }

  /** 强校验补全每一幕台词与多轮对话，彻底杜绝 AI 漏写 say/turns 导致的“显示发言中却静音” */
  function normalizeStep(st) {
    if (!st || typeof st !== 'object') return st;
    if (!st.speaker || !ROLES[st.speaker]) st.speaker = 'weilong';
    const d = st.data || {};
    const hasTurns = Array.isArray(st.turns) && st.turns.filter(t => t && toText(t.say).trim()).length >= 2;
    if (hasTurns) {
      st.turns = st.turns.filter(t => t && toText(t.say).trim()).map(t => ({
        speaker: ROLES[t.speaker] ? t.speaker : st.speaker,
        say: toText(t.say).trim()
      }));
      if (!st.say) st.say = st.turns[0].say;
      if (!st.caption) st.caption = st.turns[0].say;
      return st;
    }
    let say = toText(st.say).trim();
    if (!say) {
      if (st.visual === 'steps' && Array.isArray(d.items) && d.items.length) {
        const txts = d.items.map(toText).filter(Boolean);
        if (txts.length >= 2) {
          st.turns = [
            { speaker: 'weilong', say: '先看第一条核心要点：' + txts[0] },
            { speaker: 'wolf', say: '教官，那下面这一条也很关键吧：' + txts[1] },
            { speaker: 'weilong', say: txts[2] ? ('没错！再加上第三条：' + txts[2] + '，全部记住就稳了！') : '没错！把这两条结合起来理解，做题绝对不会错！' }
          ];
          say = st.turns[0].say;
        } else {
          say = '请看白板上的核心步骤：' + txts.join('。');
        }
      } else if (st.visual === 'word_match' && Array.isArray(d.pairs) && d.pairs.length) {
        say = '来玩词义连连看！先点左边的重点词，再点右边正确的解释，把它们全部配对连起来！';
      } else if (st.visual === 'compare') {
        st.turns = [
          { speaker: 'wolf', say: '教官救命，我刚才犯了个错：' + toText(d.bad) },
          { speaker: 'weilong', say: '红狼别急，正确的思路是：' + toText(d.good) + '。特种兵快来选出正确答案帮红狼纠错！' }
        ];
        say = st.turns[0].say;
      } else if (st.visual === 'table' && Array.isArray(d.rows) && d.rows.length) {
        say = '快看白板上的重点对照表：' + d.rows.slice(0, 3).map(r => toText(r)).join('；');
      } else if (st.visual === 'formula') {
        say = toText((d.lines || []).join('。')) + (d.rule ? '。' + toText(d.rule) : '');
      } else if (st.visual === 'fraction_lab') {
        say = '动手点一点中间的小方块给披萨涂色，或者按加减号，亲眼看看分数怎么变化！';
      } else if (st.visual === 'bar_model') {
        say = '跟着威龙教官看数学动态线段图，先找数量关系再列算式！';
      } else if (st.visual === 'rect_perimeter') {
        say = '看小蚂蚁沿着四条边爬一圈，四条边加起来的总长度就是周长！';
      } else {
        say = toText(st.caption || d.headline || d.body || d.text || '请跟着白板一起学习本幕的核心重点！');
      }
    }
    st.say = say.replace(/×/g, '乘').replace(/÷/g, '除以');
    if (!st.caption) st.caption = st.say;
    return st;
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
    const steps = (script && Array.isArray(script.steps)) ? script.steps.map(normalizeStep) : [];
    if (!steps.length) return;
    const ov = ensureOverlay();
    let idx = 0;
    const quizPassed = {};
    let interactiveState = {};
    let qaPanel = null; // { loading, history: [{ role:'u'|'a'|'w', text, points }] }
    let qaHistory = [];
    let turnToken = 0;
    let animTimer = null;
    const clearAnimTimer = () => { if (animTimer) { clearInterval(animTimer); animTimer = null; } };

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
      const srcBadge = script.fromCloud ? '☁️ 云端共享课库' : (script.source === 'ai' ? '✨ AI 深度精讲' : (script.source === 'builtin' ? '🎬 矢量精讲' : '⚠️ 离线精简版'));
      const cleanCap = toText(st.caption || st.say || '跟着白板一步一步看重点！').replace(/^(威龙教官|红狼|蜂医)[：:]\s*/, '');
      const curEng = (window.Speech && Speech.lastEngine === 'ms') ? '🎙 微软真人' : '🎙 语音就绪';

      ov.innerHTML = `<div class="chalk-box">
        <div class="chalk-head">
          <div class="chalk-title">${esc(script.title || '🎬 三角洲小队互动课堂')} <span class="maic-src-tag">${srcBadge} · ${idx + 1}/${totalShown}</span> <span id="maicVoiceTag" class="maic-src-tag">${curEng}</span></div>
          <div style="display:flex;align-items:center">
            ${(script.source === 'local' && opts.onRetryAI) ? '<button type="button" class="btn small amber" id="maicRetryAI" style="margin-right:6px">🔄 重试 AI 精讲</button>' : ''}
            ${(script.source === 'ai' && opts.onRegen) ? '<button type="button" class="btn small ghost" id="maicRegenBtn" style="margin-right:6px;background:#1e293b;color:#94a3b8;border:none" title="重新生成并更新云端课库">🔄 重生</button>' : ''}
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
            <div style="font-size:12.5px;color:#fde68a;font-weight:800;margin-bottom:6px">🙋 威龙教官连续答疑室（可继续追问，记住上下文）</div>
            <div class="maic-qa-hist" id="maicQaHist">
              ${(qaPanel.history || []).map(h => {
                if (h.role === 'u') return `<div class="maic-qa-item u">🙋 <b>特种兵：</b>${esc(h.text)}</div>`;
                if (h.role === 'w') return `<div class="maic-qa-item w">🐺 <b>红狼插话：</b>${esc(h.text)}</div>`;
                return `<div class="maic-qa-item a">🎖️ <b>威龙教官：</b>${esc(h.text)}${(h.points && h.points.length) ? '<div style="margin-top:4px;font-size:12px;color:#a7f3d0">' + h.points.map((pt, pi) => `• ${esc(pt)}`).join('<br>') + '</div>' : ''}</div>`;
              }).join('')}
              ${qaPanel.loading ? `<div style="padding:10px 0;text-align:center;color:#a7f3d0;font-size:13.5px;font-weight:700">🧑‍🏫 威龙教官正在结合白板为你解答…</div>` : ''}
            </div>
            ${!qaPanel.loading ? `<div class="row" style="margin-top:6px">
              <button type="button" class="btn small green" id="qaReplayBtn">🔊 重听最后一条</button>
              <button type="button" class="btn small orange" id="qaResumeBtn">✅ 懂了，回到课堂</button>
            </div>` : ''}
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

      document.getElementById('chalkClose').onclick = () => { turnToken++; clearAnimTimer(); MAIC.close(); };
      const retryBtn = document.getElementById('maicRetryAI');
      if (retryBtn && opts.onRetryAI) retryBtn.onclick = () => { clearAnimTimer(); opts.onRetryAI(); };
      const regenBtn = document.getElementById('maicRegenBtn');
      if (regenBtn && opts.onRegen) regenBtn.onclick = () => { clearAnimTimer(); turnToken++; opts.onRegen(); };
      document.getElementById('chalkPrev').onclick = () => { if (idx > 0) { clearAnimTimer(); idx--; interactiveState = {}; drawStep(); } };
      document.getElementById('chalkReplay').onclick = () => { playStepSpeech(); };
      document.getElementById('chalkNext').onclick = () => {
        clearAnimTimer();
        if (idx < steps.length - 1) {
          idx++;
          interactiveState = {};
          if (idx === steps.length - 1 && window.Points && Points.maicLessonDone) {
            Points.maicLessonDone(script.title || 'lesson', script.title || '互动微课');
          }
          drawStep();
        } else {
          idx = 0; interactiveState = {}; drawStep();
        }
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
      // 交互白板事件：司马光砸缸 & 白话译文翻牌 & 数学线段图分步 & 周长爬圈 & 词义连连看
      const smashBtn = ov.querySelector('[data-smash]');
      if (smashBtn) smashBtn.onclick = () => {
        interactiveState.smashed = !interactiveState.smashed;
        if (interactiveState.smashed && window.SoundFX) SoundFX.success();
        drawStep(true);
      };
      const transBtn = ov.querySelector('[data-trans]');
      if (transBtn) transBtn.onclick = () => {
        interactiveState.showTrans = !interactiveState.showTrans;
        drawStep(true);
      };
      const barBtn = ov.querySelector('[data-barstep]');
      if (barBtn) barBtn.onclick = () => {
        const totalB = ((st.data && st.data.bars) || []).length || 2;
        const curB = interactiveState.barStep != null ? interactiveState.barStep : totalB;
        interactiveState.barStep = curB >= totalB ? 1 : curB + 1;
        interactiveState.laserIdx = interactiveState.barStep - 1;
        drawStep(true);
      };
      const periBtn = ov.querySelector('[data-peri]');
      if (periBtn) periBtn.onclick = () => {
        const curS = interactiveState.periSide != null ? interactiveState.periSide : 4;
        interactiveState.periSide = curS >= 4 ? 1 : curS + 1;
        if (interactiveState.periSide === 4 && window.SoundFX) SoundFX.success();
        drawStep(true);
      };
      ov.querySelectorAll('[data-ml]').forEach(btn => btn.onclick = () => {
        const id = Number(btn.dataset.ml);
        if (interactiveState.matched && interactiveState.matched[id]) return;
        interactiveState.selL = id;
        interactiveState.errR = -1;
        drawStep(true);
      });
      ov.querySelectorAll('[data-mr]').forEach(btn => btn.onclick = () => {
        const rid = Number(btn.dataset.mr);
        if (interactiveState.selL == null || interactiveState.selL < 0) return window.UI && UI.toast('请先点左边 1 个词！');
        if (interactiveState.matched && interactiveState.matched[rid]) return;
        if (interactiveState.selL === rid) {
          interactiveState.matched = interactiveState.matched || {};
          interactiveState.matched[rid] = true;
          interactiveState.selL = -1;
          interactiveState.errR = -1;
          if (window.SoundFX) SoundFX.success();
          drawStep(true);
        } else {
          interactiveState.errR = rid;
          drawStep(true);
          if (window.UI) UI.toast('再想想哦，看看左边词和右边意思是否对应！');
        }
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

      // 随时举手向教官连续追问事件（保留多轮上下文 + 红狼同桌搭话）
      const runAsk = async () => {
        const inp = document.getElementById('maicAskIn');
        const qTxt = (inp && inp.value || '').trim();
        if (!qTxt) return window.UI && UI.toast('请先输入或用键盘 🎙 说出你不懂的问题');
        turnToken++;
        if (window.Speech) Speech.stopAudio();
        qaHistory.push({ role: 'u', text: qTxt });
        qaPanel = { loading: true, history: qaHistory.slice() };
        drawStep(true);
        const histEl = document.getElementById('maicQaHist');
        if (histEl) histEl.scrollTop = histEl.scrollHeight;
        try {
          const gl = window.Course ? Course.gradeLabel() : '三年级';
          const recentChat = qaHistory.slice(-6).map(h => (h.role === 'u' ? '孩子：' : (h.role === 'w' ? '红狼：' : '威龙：')) + h.text).join('\n');
          const askPrompt = `你是小学${gl}《三角洲特训营》威龙教官。孩子正在听互动白板课，举手连续追问，请结合上下文用小学生听得懂的温暖大白话解答，并让同桌红狼顺带附和一句鼓励/提醒，严格输出纯JSON：
当前课程：${script.title || ''}（${script.context || ''}）
当前第 ${idx + 1} 幕：${st.caption || st.say || ''}
近期对话：
${recentChat}

输出格式：{"answer":"2~3句亲切大白话直接回答（勿写×÷，写乘/除以）","points":["重点1","重点2"],"wolfReply":"红狼1句不超过20字的俏皮搭话"}`;
          const raw = await Promise.race([
            AIHelper.askText(askPrompt),
            new Promise((_, rej) => setTimeout(() => rej(new Error('答疑超时')), 22000))
          ]);
          const obj = extractJson(raw);
          const ans = (obj && obj.answer) ? String(obj.answer) : String(raw || '').trim().slice(0, 180);
          const pts = (obj && Array.isArray(obj.points)) ? obj.points.slice(0, 3) : [];
          const wRep = (obj && obj.wolfReply) ? String(obj.wolfReply) : '';
          if (!qaPanel) return;
          qaHistory.push({ role: 'a', text: ans || '好问题！把这一步再对照白板慢慢看一遍就明白啦！', points: pts });
          if (wRep) qaHistory.push({ role: 'w', text: wRep });
          if (window.Points && Points.maicAsked) Points.maicAsked(qTxt);
          qaPanel = { loading: false, history: qaHistory.slice(), lastSay: ans, lastWolf: wRep };
          drawStep(true);
          const h2 = document.getElementById('maicQaHist');
          if (h2) h2.scrollTop = h2.scrollHeight;
          if (wRep && window.Speech && Speech.prefetch) Speech.prefetch(wRep, 'wolf');
          speakRole(qaPanel.lastSay, 'weilong', () => {
            if (qaPanel && qaPanel.lastWolf) setTimeout(() => speakRole(qaPanel.lastWolf, 'wolf'), 200);
          });
        } catch (e) {
          if (!qaPanel) return;
          const fbAns = '好问题！威龙教官建议你先看白板上的关键条件，把重点词句和步骤一一对应起来，再点「重听」听一遍就懂啦！';
          qaHistory.push({ role: 'a', text: fbAns, points: ['① 圈出最关键的 2 个信息', '② 可以继续打字追问具体哪一步不懂'] });
          qaPanel = { loading: false, history: qaHistory.slice(), lastSay: fbAns };
          drawStep(true);
          speakRole(fbAns, 'weilong');
        }
      };
      const askBtn = document.getElementById('maicAskBtn');
      const askIn = document.getElementById('maicAskIn');
      if (askBtn) askBtn.onclick = runAsk;
      if (askIn) askIn.onkeydown = e => { if (e.key === 'Enter') runAsk(); };
      const qaRep = document.getElementById('qaReplayBtn');
      if (qaRep) qaRep.onclick = () => { if (qaPanel && qaPanel.lastSay) speakRole(qaPanel.lastSay, 'weilong'); };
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
            // 后台预加载下一轮的微软真人语音，确保无缝衔接绝不卡顿落兜底！
            if (ti + 1 < st.turns.length && window.Speech && Speech.prefetch) {
              const nxtTurn = st.turns[ti + 1];
              const nr = ROLES[nxtTurn.speaker] || ROLES.weilong;
              Speech.prefetch(nxtTurn.say, nr.voice);
            }
            ovCur.querySelectorAll('.maic-turn-row').forEach(el => {
              el.classList.toggle('speaking', Number(el.dataset.tidx) === ti);
            });
            // 激光笔同步聚焦：按轮次高亮对应步骤/分镜卡/对比框/表格行/公式行
            ovCur.querySelectorAll('.maic-step-row, .maic-tbl-row, .maic-form-line').forEach((el, si) => {
              el.classList.toggle('maic-laser', si === ti);
              const num = el.querySelector('.maic-step-num');
              if (num) num.textContent = (si === ti) ? '🔴' : String(si + 1);
            });
            ovCur.querySelectorAll('.maic-frame-card').forEach((el, fi) => {
              const on = fi === ti;
              el.classList.toggle('maic-laser', on);
              const dot = el.querySelector('.maic-laser-dot');
              if (dot) dot.style.display = on ? 'inline-block' : 'none';
            });
            ovCur.querySelectorAll('.maic-cmp-box').forEach((el, ci) => {
              el.classList.toggle('maic-laser', (ti === 0 && ci === 0) || (ti >= 1 && ci === 1));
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
              if (myTok === turnToken && ti < st.turns.length) setTimeout(nextTurn, 180);
            });
          };
          nextTurn();
        } else if (st.say) {
          speakRole(st.say, sp.id);
        }
      };

      const replayBtn = document.getElementById('chalkReplay');
      if (replayBtn) replayBtn.onclick = () => playStepSpeech();

      // 数学线段图 & 周长蚂蚁爬圈：首次进入该幕时自动播放一遍分步动画！
      if (!skipSpeak && !qaPanel) {
        clearAnimTimer();
        if (st.visual === 'bar_model' && interactiveState.barStep == null) {
          const totalB = ((st.data && st.data.bars) || []).length || 2;
          interactiveState.barStep = 1;
          drawStep(true);
          animTimer = setInterval(() => {
            if (interactiveState.barStep < totalB) {
              interactiveState.barStep++;
              interactiveState.laserIdx = interactiveState.barStep - 1;
              drawStep(true);
            } else { clearAnimTimer(); }
          }, 900);
        } else if (st.visual === 'rect_perimeter' && interactiveState.periSide == null) {
          interactiveState.periSide = 1;
          drawStep(true);
          animTimer = setInterval(() => {
            if (interactiveState.periSide < 4) {
              interactiveState.periSide++;
              drawStep(true);
            } else { clearAnimTimer(); }
          }, 750);
        }
        playStepSpeech();
      }
    };
    drawStep();
    return {
      appendSteps(extraSteps) {
        if (!Array.isArray(extraSteps) || !extraSteps.length) return;
        extraSteps.forEach(s => steps.push(normalizeStep(s)));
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
    async openLesson(subKey, subName, unit, forceFresh, focusLesson) {
      if (!unit) return;
      const lessons = Array.isArray(unit.lessons) ? unit.lessons.filter(Boolean) : [];
      // 若本单元含多篇课文且尚未选定具体哪一篇，先弹出精准选课卡（OpenMAIC 两阶段选课）
      if (focusLesson === undefined && lessons.length > 1) {
        const ov = ensureOverlay();
        ov.innerHTML = `<div class="chalk-box">
          <div class="chalk-head">
            <div class="chalk-title">📚 选择要精讲的课文 · ${esc(unit.title)}</div>
            <button type="button" class="btn small ghost" id="chalkClose" style="background:#334155;color:#fff;border:none">✖ 关闭</button>
          </div>
          <div class="maic-picker" style="margin-top:8px">
            <div style="font-size:13px;color:#fde68a;margin-bottom:10px;font-weight:700">👆 点哪一篇课文，威龙教官 + 红狼 + 蜂医 就专门为你精讲哪一篇：</div>
            ${lessons.map((ls, li) => `<button type="button" class="maic-pick-btn" data-pick="${li}">📖 ${esc(ls)}<small>✨ 含情景动画/互动图解 + 词义配对游戏 + 3轮小队讨论 + 考试真题</small></button>`).join('')}
            <button type="button" class="maic-pick-btn" data-pick="-1" style="border-color:rgba(52,211,153,0.5)">🗺️ 全单元核心知识串讲<small>把本单元所有重点一网打尽</small></button>
          </div>
        </div>`;
        document.getElementById('chalkClose').onclick = () => MAIC.close();
        ov.querySelectorAll('[data-pick]').forEach(btn => btn.onclick = () => {
          const pi = Number(btn.dataset.pick);
          MAIC.openLesson(subKey, subName, unit, forceFresh, pi >= 0 ? lessons[pi] : '');
        });
        return;
      }

      const g = window.Course ? Course.grade() : 3;
      const focusKey = focusLesson ? '_' + String(focusLesson).slice(0, 12) : '_all';
      const cacheKey = `lesson8_g${g}_${subKey}_${unit.id}${focusKey}`;
      const regenCb = () => MAIC.openLesson(subKey, subName, unit, true, focusLesson || '');
      if (!forceFresh) {
        const cached = getCache(cacheKey);
        if (cached && cached.source === 'ai' && cached.steps && cached.steps.length >= 5) {
          return playScript(cached, { onRegen: regenCb });
        }
        // 1. 先查腾讯云共享课库（0.3秒秒开，全站复用，0次AI额度消耗）
        showLoading(`☁️ 正在连接云端共享课库：${focusLesson || unit.title}…`);
        const cloudScript = await fetchCloudCourse(cacheKey);
        const ovCheck = document.getElementById('chalkOverlay');
        if (!ovCheck || ovCheck.classList.contains('hidden')) return;
        if (cloudScript) {
          saveCache(cacheKey, cloudScript);
          return playScript(cloudScript, { onRegen: regenCb });
        }
      }

      // 2. 云端共享课库尚未收录本课时，实时召唤名师 AI 编写并自动入库供全站复用
      showLoading(`📡 名师小队正在深度备课并写入云端课库：${focusLesson || unit.title}…`);
      try {
        if (!window.AIHelper || !AIHelper.askText) throw new Error('无 AI 模块');
        const part1 = await generateLessonPart1AI(subKey, subName, unit, focusLesson || '');
        const ov = document.getElementById('chalkOverlay');
        if (!ov || ov.classList.contains('hidden')) return;
        part1.expectTotal = 6;
        const handle = playScript(part1, { onRegen: regenCb });
        // 后台无缝预加载后 3 幕（对比板书 + 考试真题 + 蜂医口诀），完成后自动同步存入云端共享课库！
        generateLessonPart2AI(subKey, subName, unit, part1, focusLesson || '').then(extra => {
          if (handle && handle.appendSteps) handle.appendSteps(extra);
          saveCache(cacheKey, part1);
          saveCloudCourse(cacheKey, part1);
        }).catch(() => {});
      } catch (e) {
        const ov = document.getElementById('chalkOverlay');
        if (!ov || ov.classList.contains('hidden')) return;
        playScript(fallbackLessonScript(subKey, subName, unit, focusLesson || ''), {
          onRetryAI: regenCb
        });
      }
    },
    /** 实拍课本页面直出 6 幕 OpenMAIC 深度互动微课（100% 忠实于孩子手里真实课本，防新旧版本错位且零侵权） */
    async openFromPhoto(files, subKey, subName, unit) {
      if (!files || !files.length) return;
      const arr = Array.from(files).slice(0, 2);
      showLoading(`📸 正在识别你拍的真实课本页面（${arr.length} 张），名师小队现场备课中…`);
      try {
        if (!window.AIHelper || !AIHelper.callVision) throw new Error('无视觉 AI 模块');
        const dataUrls = [];
        for (let i = 0; i < arr.length; i++) {
          dataUrls.push(await AIHelper.compressImage(arr[i], 1200, 0.82));
        }
        const gl = window.Course ? Course.gradeLabel() : '三年级';
        const prompt = `你是 OpenMAIC 小学${gl}${subName}名师小队编剧（威龙男教师+红狼活泼同桌+蜂医温柔总结）。
请**100% 忠实于这 ${dataUrls.length} 张真实纸质课本照片里的内容**（严禁拿旧版教材记忆篡改），为孩子现场编写一套 6 幕互动白板微课，严格返回如下 JSON（不要输出 JSON 以外的文字）：
{
  "title": "实拍精讲 · 照片中的真实课文/课题名",
  "steps": [
    {
      "badge": "实拍导入·1/6",
      "kind": "story_stage",
      "scene": "generic",
      "frames": ["① 课本核心内容1", "② 课本核心内容2", "③ 课本核心内容3"],
      "original": "从照片中摘录的最关键原文/例题/核心句",
      "translation": "通俗易懂的白话讲解或解题思路",
      "turns": [
        { "who": "weilong", "text": "带孩子看照片中这篇真实课文的开场精讲（40~65字）", "focus": 0 },
        { "who": "wolf", "text": "红狼围绕照片里的重难点提出一个真实疑问（20~35字）", "focus": 1 },
        { "who": "weilong", "text": "威龙教官结合照片原文当场解惑（35~55字）", "focus": 2 }
      ]
    },
    {
      "badge": "互动配对·2/6",
      "kind": "word_match",
      "pairs": [["照片生词/概念1","准确释义1"],["照片生词/概念2","准确释义2"],["照片生词/概念3","准确释义3"]],
      "turns": [
        { "who": "weilong", "text": "讲解照片里最核心的词句或概念（40字）", "focus": 0 },
        { "who": "wolf", "text": "红狼提问易混淆点（20字）", "focus": 1 },
        { "who": "stinger", "text": "蜂医提醒孩子动手点白板连连看（25字）", "focus": 2 }
      ]
    },
    {
      "badge": "重点拆解·3/6",
      "kind": "steps",
      "items": ["① 重点拆解1", "② 重点拆解2", "③ 重点拆解3"],
      "turns": [
        { "who": "weilong", "text": "分步拆解照片课文的写法或例题解法（45字）", "focus": 0 },
        { "who": "wolf", "text": "红狼举一反三提问（25字）", "focus": 1 },
        { "who": "weilong", "text": "威龙表扬并点拨关键技巧（35字）", "focus": 2 }
      ]
    },
    {
      "badge": "易错对比·4/6",
      "kind": "compare",
      "leftTitle": "❌ 常见错误/误区",
      "left": "具体易错点",
      "rightTitle": "✅ 课本正确方法",
      "right": "正确理解/做法",
      "turns": [
        { "who": "wolf", "text": "红狼故意踩坑示范常见错误（25字）", "focus": 0 },
        { "who": "weilong", "text": "威龙教官指出错因并示范正确做法（45字）", "focus": 1 },
        { "who": "stinger", "text": "蜂医总结避坑提醒（25字）", "focus": 1 }
      ]
    },
    {
      "badge": "随堂测验·5/6",
      "kind": "quiz",
      "question": "紧扣照片真实内容出的 1 道选择题",
      "options": ["选项A", "选项B", "选项C"],
      "answer": "正确答案（必须与options之一完全一致）",
      "explain": "一句话解析",
      "turns": [
        { "who": "weilong", "text": "引导孩子根据刚才照片内容动手答题（30字）", "focus": 0 }
      ]
    },
    {
      "badge": "口诀总结·6/6",
      "kind": "summary",
      "rhyme": "4句朗朗上口的记忆口诀",
      "tips": ["要点1", "要点2", "要点3"],
      "turns": [
        { "who": "stinger", "text": "蜂医带孩子念一遍总结口诀，鼓励完成今天作业（45字）", "focus": 0 }
      ]
    }
  ]
}`;
        const raw = await AIHelper.callVision(prompt, dataUrls);
        const ov = document.getElementById('chalkOverlay');
        if (!ov || ov.classList.contains('hidden')) return;
        const parsed = extractJson(raw);
        if (!parsed || !Array.isArray(parsed.steps) || !parsed.steps.length) {
          throw new Error('未能解析出微课剧本，请把课本拍清晰一点重试');
        }
        const script = {
          title: String(parsed.title || ('📸 实拍课本精讲 · ' + subName)).trim(),
          source: 'ai',
          steps: parsed.steps.map((st, idx) => normalizeStep(st, idx))
        };
        playScript(script, { onRegen: () => MAIC.openFromPhoto(files, subKey, subName, unit) });
      } catch (e) {
        const ov = document.getElementById('chalkOverlay');
        if (ov && !ov.classList.contains('hidden')) MAIC.close();
        if (window.UI && UI.toast) UI.toast('❌ 拍课本讲微课失败：' + (e && e.message ? e.message : '请重试'));
      }
    }
  };

  window.MAIC = MAIC;
})();
