/*
 * 三角洲小队多角色互动白板课堂（移植自清华 OpenMAIC 核心多智能体互动教学引擎）
 * 角色：威龙教官（主讲画图） + 红狼（战友提问/排坑） + 蜂医（口诀总结）
 * 支持：
 *   1. 任意错题 / 考卷复盘 / 奥数题 → AI 即时生成 4 幕多角色互动白板微课（带随堂点选互动 + 语音朗读）
 *   2. 课本同步预习 → 2 分钟三角洲小队互动微课（自动按单元缓存）
 *   3. 100% 兼容老款 iPad 4 (iOS 10.3.4)，网络异常时自动平滑降级本地多角色剧本，永不白屏
 */
(function () {
  const CACHE_KEY = 'df_maic_cache_v1';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const ROLES = {
    weilong: { id: 'weilong', name: '威龙教官', tag: '主讲教官', img: 'assets/delta/op_weilong.jpg', color: '#34d399' },
    wolf:    { id: 'wolf',    name: '红狼',     tag: '提问战友', img: 'assets/delta/op_wolf.jpg',    color: '#f59e0b' },
    stinger: { id: 'stinger', name: '蜂医',     tag: '口诀总结', img: 'assets/delta/op_stinger.jpg', color: '#38bdf8' }
  };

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

  /** 将奥数内置矢量动画自动升级为 OpenMAIC 三角洲 3 角色互动课堂 */
  function enrichBuiltInAnim(q, hintOnly) {
    const raw = (q.anim && Array.isArray(q.anim.steps)) ? q.anim.steps : [];
    const ansText = window.QB ? QB.answerText(q) : String(q.a || '');
    if (hintOnly) {
      return {
        title: (q.anim && q.anim.title) || '🧑‍🏫 教官黑板思路提示',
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
            caption: '红狼：教官的图画得太清楚了！特种兵快去选答案吧，交卷后我们再揭晓完整算式！',
            say: '教官的图画得太清楚了！特种兵快去算一算选出答案吧，交卷后我们再揭晓完整算式！'
          }
        ]
      };
    }
    const out = [];
    raw.forEach((st, idx) => {
      const sp = idx === 0 ? 'weilong' : (idx === raw.length - 1 ? 'stinger' : 'wolf');
      const copy = Object.assign({}, st, { speaker: sp });
      // 在第 2 幕自动插入一道轻量随堂互动，增强参与感
      if (idx === 1 && q.o && q.o.length >= 2) {
        const wrongOpt = q.o.find(x => String(x) !== String(ansText)) || q.o[0];
        const two = Math.random() < 0.5 ? [String(ansText), String(wrongOpt)] : [String(wrongOpt), String(ansText)];
        copy.quiz = {
          q: '🎯 威龙教官随堂点名：根据黑板上的图，你觉得正确答案更可能是哪一个？',
          opts: two,
          ans: two.indexOf(String(ansText)),
          rightSay: '漂亮！特种兵一下就看穿了规律，太强了！',
          wrongSay: '别急，红狼刚才也差点选错，再仔细看看黑板上的图和数量关系，再选一次！'
        };
      }
      out.push(copy);
    });
    return { title: (q.anim && q.anim.title) || '🎬 三角洲小队互动微课', source: 'builtin', steps: out };
  }

  /** 离线/兜底本地多角色剧本（零网络也能 100% 开课） */
  function fallbackQuestionScript(q) {
    const ansText = window.QB ? QB.answerText(q) : String(q.a || '');
    const stem = String(q.q || '').replace(/\s+/g, ' ').slice(0, 90);
    const exp = String(q.e || '按步骤仔细检查关键条件，就能稳稳做对！');
    const wrongOpt = (q.o && q.o.find(x => String(x) !== String(ansText))) || '再想想看';
    const opts = [String(ansText), String(wrongOpt)];
    if (Math.random() < 0.5) opts.reverse();
    return {
      title: '🎬 三角洲小队错题精讲',
      source: 'local',
      steps: [
        {
          speaker: 'weilong',
          visual: 'steps',
          data: { items: ['① 读清题干：' + stem, '② 锁定考点：圈出关键词、数字或单位', '③ 稳扎稳打推导，不凭感觉瞎猜'] },
          caption: '威龙教官：全队集合！咱们先一起审题，把这道题的关键条件圈出来。',
          say: '全队集合！我们先一起审题，把题目里的关键数字和条件圈出来。'
        },
        {
          speaker: 'wolf',
          visual: 'compare',
          data: { bad: '容易踩坑：看漏关键词或直接凭直觉蒙一个', good: '正确突破口：' + exp.slice(0, 56) },
          caption: '红狼：教官等等！我刚才也差点掉坑里了，原来关键在这里！特种兵来帮我选一下？',
          say: '教官等等！我刚才也差点掉坑里了！特种兵，你先帮我选一下正确答案是哪一个？',
          quiz: {
            q: '🎯 随堂小提问：结合刚才的突破口，这道题的正确答案是？',
            opts,
            ans: opts.indexOf(String(ansText)),
            rightSay: '太棒了！红狼给你点赞，完全选对了！',
            wrongSay: '再看一下绿色框里的正确突破口，换一个选项试试！'
          }
        },
        {
          speaker: 'stinger',
          visual: 'formula',
          data: { lines: ['✅ 正确答案：' + ansText, '💡 核心解析：' + exp], rule: '🩺 蜂医通关口诀：先圈关键词，再对照条件验证，绝不丢冤枉分！' },
          caption: '蜂医：漂亮通关！记住这句解析，下次遇到同类题直接一枪秒杀！',
          say: '正确答案是：' + ansText + '。' + exp.replace(/[×]/g, '乘').replace(/÷/g, '除以')
        }
      ]
    };
  }

  function fallbackLessonScript(subName, unit) {
    const pts = (unit.keypoints || unit.points || []).slice(0, 4);
    const lessons = (unit.lessons || []).slice(0, 4);
    return {
      title: `🎬 小队预习微课 · ${unit.title}`,
      source: 'local',
      steps: [
        {
          speaker: 'weilong',
          visual: 'steps',
          data: { items: pts.length ? pts.map((p, i) => `考点 ${i + 1}：${p}`) : ['通读本单元标题与核心目标', '圈出重点概念、字词或公式'] },
          caption: `威龙教官：欢迎来到《${subName}》${unit.title}！今天咱们用 2 分钟把核心考点拿下。`,
          say: `欢迎来到${subName}，${unit.title}！今天威龙教官带你用两分钟把核心考点全部拿下。`
        },
        {
          speaker: 'wolf',
          visual: 'table',
          data: {
            headers: ['本单元课文 / 专题', '预习要求'],
            rows: lessons.length
              ? lessons.map(w => [String(w), '读熟核心概念与例题'])
              : pts.slice(0, 3).map((p, i) => ['必会要点 ' + (i + 1), p])
          },
          caption: '红狼：教官，本单元的重点目录我整理成表格了！只要记住这些，后面的预习 5 题肯定稳过！',
          say: '教官，我已经把本单元最容易考的重点整理到白板表格里了！'
        },
        {
          speaker: 'stinger',
          visual: 'formula',
          data: {
            lines: ['📘 本课目标：' + unit.title, '🎯 下一步：马上挑战 5 道预习闯关题（+¥0.05）'],
            rule: '🩺 蜂医口诀：先看白板抓主干，再做 5 题稳通关！'
          },
          caption: '蜂医：预习侦察完成！现在关掉黑板去完成 5 道预习题，直接拿赏金并解锁同步作战！',
          say: '预习侦察完成！现在去挑战5道预习题，轻松拿赏金！'
        }
      ]
    };
  }

  /** 调用现有腾讯云免费大模型即时生成 OpenMAIC 4 幕多角色互动剧本 */
  async function generateQuestionScriptAI(q) {
    const gl = window.Course ? Course.gradeLabel() : '三年级';
    const ansText = window.QB ? QB.answerText(q) : String(q.a || '');
    const prompt = `你是小学${gl}《三角洲特训营》多角色互动微课导演。请把下面这道题编排成 4 幕“威龙教官(weilong) + 红狼战友(wolf) + 蜂医总结官(stinger)”的互动白板小课堂，必须严格只输出纯 JSON（不要任何额外解释文字）：

题目：${String(q.q || '')}
正确答案：${ansText}
参考解析：${String(q.e || '')}

要求：
1. 语言亲切、生动、像老师和同学对话，适合小学${gl}孩子，每幕 say 语音控制在 25~50 字（口语化，不要出现英文符号或×÷，乘号写“乘”，除号写“除以”）。
2. 第 1 幕 speaker="weilong"（审题拆条件，visual="steps"）；
3. 第 2 幕 speaker="wolf"（红狼提出孩子最容易犯的典型错误/疑问，visual="compare"，并必须带一个 quiz 随堂2选1小互动让孩子点选）；
4. 第 3 幕 speaker="weilong"（分步正解板书，visual="formula"）；
5. 第 4 幕 speaker="stinger"（蜂医给1句必背口诀+夸奖，visual="formula"）。

JSON 严格格式：
{
  "title": "🎬 简短有趣的6~12字课题名",
  "steps": [
    {
      "speaker": "weilong",
      "visual": "steps",
      "data": { "items": ["① ...", "② ...", "③ ..."] },
      "caption": "黑板底部简短字幕",
      "say": "威龙教官口语配音"
    },
    {
      "speaker": "wolf",
      "visual": "compare",
      "data": { "bad": "红狼常见错法", "good": "正确思路提示" },
      "caption": "红狼提问字幕",
      "say": "红狼口语配音",
      "quiz": {
        "q": "随堂小问题？",
        "opts": ["选项A", "选项B"],
        "ans": 0,
        "rightSay": "答对时的夸奖配音",
        "wrongSay": "答错时的温柔提示配音"
      }
    },
    {
      "speaker": "weilong",
      "visual": "formula",
      "data": { "lines": ["步骤1...", "步骤2...", "✅ 答案：${ansText}"], "rule": "核心方法总结" },
      "caption": "正解字幕",
      "say": "威龙正解配音"
    },
    {
      "speaker": "stinger",
      "visual": "formula",
      "data": { "lines": ["🏆 通关秘诀：..."], "rule": "💡 必背口诀：..." },
      "caption": "蜂医口诀字幕",
      "say": "蜂医口诀配音"
    }
  ]
}`;
    const raw = await Promise.race([
      AIHelper.askText(prompt),
      new Promise((_, rej) => setTimeout(() => rej(new Error('AI 备课超时')), 15000))
    ]);
    const parsed = extractJson(raw);
    if (!parsed || !Array.isArray(parsed.steps) || parsed.steps.length < 2) throw new Error('剧本解析失败');
    parsed.source = 'ai';
    return parsed;
  }

  async function generateLessonScriptAI(subName, unit) {
    const gl = window.Course ? Course.gradeLabel() : '三年级';
    const pts = (unit.keypoints || unit.points || []).join('；').slice(0, 260);
    const lessons = (unit.lessons || []).join('、').slice(0, 120);
    const prompt = `你是小学${gl}《三角洲特训营》多角色互动微课导演。请为《${subName}》${unit.title} 编写 1 节 2 分钟、共 4 幕的“威龙教官(weilong) + 红狼战友(wolf) + 蜂医总结官(stinger)”互动白板预习微课，严格只输出纯 JSON：

单元：${unit.title}
课文/专题：${lessons || '本单元核心内容'}
核心要点：${pts || '本单元重点基础概念与应用'}

要求：
1. 适合小学${gl}孩子，每幕 say 口语配音 25~50 字，生动有趣；
2. 第 1 幕 weilong（visual="steps"，列出本课2~3个核心目标）；
3. 第 2 幕 wolf（visual="compare"，红狼提出本课最容易搞混的易错点，并带 1 道超简单的 2 选 1 随堂 quiz 互动）；
4. 第 3 幕 weilong（visual="table"，headers 2列 + rows 3行，汇总重点知识/例题/字词）；
5. 第 4 幕 stinger（visual="formula"，给出 1 句预习必背口诀）。

JSON 格式同：{ "title": "...", "steps": [ { "speaker": "weilong|wolf|stinger", "visual": "steps|compare|table|formula", "data": {...}, "caption": "...", "say": "...", "quiz": ... } ] }`;
    const raw = await Promise.race([
      AIHelper.askText(prompt),
      new Promise((_, rej) => setTimeout(() => rej(new Error('AI 备课超时')), 15000))
    ]);
    const parsed = extractJson(raw);
    if (!parsed || !Array.isArray(parsed.steps) || parsed.steps.length < 2) throw new Error('微课解析失败');
    parsed.source = 'ai';
    return parsed;
  }

  /** 渲染白板画面（同时兼容 OpenMAIC 5 类新画布 + 6 类奥数原生 SVG 动画，100% iOS 10 安全） */
  function renderVisual(st) {
    const d = st.data || {};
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

  let timer = null;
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
        ${['weilong', 'wolf', 'stinger'].map(id => `<div class="maic-agent active"><img src="${ROLES[id].img}" alt="${ROLES[id].name}"><span>${ROLES[id].name}</span></div>`).join('')}
      </div>
      <div class="chalk-stage" style="flex-direction:column;text-align:center;min-height:170px">
        <div style="font-size:34px;margin-bottom:10px">🎬</div>
        <div style="font-size:16px;font-weight:800;color:#fef08a">威龙教官 + 红狼 + 蜂医 正在联手绘制白板剧本…</div>
        <div style="font-size:12.5px;color:#94a3b8;margin-top:6px">约需 3~6 秒，备课完成后自动开讲并同步语音</div>
      </div>
    </div>`;
    const btn = document.getElementById('chalkClose');
    if (btn) btn.onclick = () => MAIC.close();
  }

  function playScript(script) {
    const steps = (script && Array.isArray(script.steps)) ? script.steps : [];
    if (!steps.length) return;
    const ov = ensureOverlay();
    let idx = 0, autoPlay = true;
    const quizPassed = {};

    const drawStep = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      const st = steps[idx];
      const sp = ROLES[st.speaker] || ROLES.weilong;
      const pct = Math.round(((idx + 1) / steps.length) * 100);
      const hasQuiz = st.quiz && Array.isArray(st.quiz.opts) && st.quiz.opts.length >= 2;
      const needQuiz = hasQuiz && !quizPassed[idx];
      const srcBadge = script.source === 'ai' ? '✨ AI 实时课堂' : (script.source === 'builtin' ? '🎬 矢量精讲' : '📚 小队精讲');

      ov.innerHTML = `<div class="chalk-box">
        <div class="chalk-head">
          <div class="chalk-title">${esc(script.title || '🎬 三角洲小队互动课堂')} <span class="maic-src-tag">${srcBadge} · ${idx + 1}/${steps.length}</span></div>
          <button type="button" class="btn small ghost" id="chalkClose" style="background:#334155;color:#fff;border:none">✖ 关闭</button>
        </div>
        <div class="chalk-prog"><div style="width:${pct}%"></div></div>
        <div class="maic-squad-bar">
          ${['weilong', 'wolf', 'stinger'].map(id => {
            const r = ROLES[id], on = r.id === sp.id;
            return `<div class="maic-agent ${on ? 'active' : ''}" style="${on ? 'border-color:' + r.color : ''}">
              <img src="${r.img}" alt="${r.name}">
              <div><div class="maic-ag-name">${r.name}</div><div class="maic-ag-tag" style="color:${on ? r.color : '#94a3b8'}">${on ? '🎙 发言中' : r.tag}</div></div>
            </div>`;
          }).join('')}
        </div>
        <div class="chalk-stage">${renderVisual(st)}</div>
        <div class="maic-dialogue" style="border-left:4px solid ${sp.color}">
          <b style="color:${sp.color}">${sp.name}：</b>${esc(st.caption || st.say || '')}
        </div>
        ${hasQuiz ? `<div class="maic-quiz-box">
          <div class="maic-quiz-q">${esc(st.quiz.q)}</div>
          <div class="maic-quiz-opts">${st.quiz.opts.map((opt, oi) => `<button type="button" class="maic-qbtn ${quizPassed[idx] && oi === st.quiz.ans ? 'ok' : ''}" data-mq="${oi}">${'ABCD'[oi]}. ${esc(opt)}</button>`).join('')}</div>
          <div class="maic-quiz-fb" id="maicQuizFb">${quizPassed[idx] ? '✅ 互动过关！点下方「下一幕」继续听讲' : '👆 请先点选答案解锁下一幕'}</div>
        </div>` : ''}
        <div class="chalk-ctrl">
          <div>
            <button type="button" class="btn small ghost" id="chalkPrev" style="background:#334155;color:#fff;border:none" ${idx === 0 ? 'disabled' : ''}>⏮ 上一幕</button>
            <button type="button" class="btn small green" id="chalkReplay">🔊 重听</button>
            <button type="button" class="btn small orange" id="chalkNext" ${needQuiz ? 'disabled' : ''}>${idx < steps.length - 1 ? '下一幕 ⏭' : '🔁 重播'}</button>
          </div>
          <span style="font-size:12px;color:#94a3b8">${needQuiz ? '🎯 等待特种兵作答…' : (autoPlay && idx < steps.length - 1 ? '▶ 自动播放中…' : '已到最后一幕')}</span>
        </div>
      </div>`;

      document.getElementById('chalkClose').onclick = () => MAIC.close();
      document.getElementById('chalkPrev').onclick = () => { autoPlay = false; if (idx > 0) { idx--; drawStep(); } };
      document.getElementById('chalkReplay').onclick = () => { if (st.say && window.Speech) Speech.speak(st.say, 'zh-CN'); };
      document.getElementById('chalkNext').onclick = () => {
        autoPlay = false;
        if (idx < steps.length - 1) { idx++; drawStep(); }
        else { idx = 0; autoPlay = true; drawStep(); }
      };

      if (hasQuiz) {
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
            if (window.Speech && st.quiz.rightSay) Speech.speak(st.quiz.rightSay, 'zh-CN');
          } else {
            btn.classList.add('bad');
            if (fb) fb.innerHTML = '💡 <b style="color:#fde047">' + esc(st.quiz.wrongSay || '再仔细看看白板提示，换一个试试！') + '</b>';
            if (window.Speech && st.quiz.wrongSay) Speech.speak(st.quiz.wrongSay, 'zh-CN');
          }
        });
      }

      if (st.say && window.Speech) Speech.speak(st.say, 'zh-CN');
      if (autoPlay && !needQuiz && idx < steps.length - 1) {
        const waitMs = Math.max(5000, Math.min(9800, (st.say ? st.say.length : 22) * 235));
        timer = setTimeout(() => {
          if (!ov.classList.contains('hidden') && idx < steps.length - 1) { idx++; drawStep(); }
        }, waitMs);
      }
    };
    drawStep();
  }

  const MAIC = {
    close() {
      if (timer) { clearTimeout(timer); timer = null; }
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
      const cacheKey = 'q_' + String(q.q || '').slice(0, 60) + '_' + String(q.a || '');
      const cached = getCache(cacheKey);
      if (cached) return playScript(cached);

      showLoading('📡 召唤三角洲小队备课中…');
      try {
        if (!window.AIHelper || !AIHelper.askText) throw new Error('无 AI 模块');
        const script = await generateQuestionScriptAI(q);
        const ov = document.getElementById('chalkOverlay');
        if (!ov || ov.classList.contains('hidden')) return; // 用户中途点了取消
        saveCache(cacheKey, script);
        playScript(script);
      } catch (e) {
        const ov = document.getElementById('chalkOverlay');
        if (!ov || ov.classList.contains('hidden')) return;
        playScript(fallbackQuestionScript(q));
      }
    },
    async openLesson(subKey, subName, unit) {
      if (!unit) return;
      const g = window.Course ? Course.grade() : 3;
      const cacheKey = `lesson_g${g}_${subKey}_${unit.id}`;
      const cached = getCache(cacheKey);
      if (cached) return playScript(cached);

      showLoading(`📡 小队正在备课：${unit.title}…`);
      try {
        if (!window.AIHelper || !AIHelper.askText) throw new Error('无 AI 模块');
        const script = await generateLessonScriptAI(subName, unit);
        const ov = document.getElementById('chalkOverlay');
        if (!ov || ov.classList.contains('hidden')) return;
        saveCache(cacheKey, script);
        playScript(script);
      } catch (e) {
        const ov = document.getElementById('chalkOverlay');
        if (!ov || ov.classList.contains('hidden')) return;
        playScript(fallbackLessonScript(subName, unit));
      }
    }
  };

  window.MAIC = MAIC;
})();
