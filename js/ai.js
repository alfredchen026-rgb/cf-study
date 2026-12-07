/*
 * AI 视觉与文字引擎：
 * 1. 识别钉钉作业截图（或粘贴的钉钉文字）-> 自动生成【学校当天作业清单】+【课外拓展作业清单】
 * 2. 孩子拍纸质作业照片 -> AI 自动检查对错，并用适合三年级孩子的语气逐步指导错题
 * 支持：智谱 GLM-4V-Flash（免费）、阿里通义千问 Qwen-VL、任意 OpenAI 兼容多模态接口
 * 即使未配置 API Key，也内置本地中文规则解析器，粘贴钉钉文字即可一键拆单！
 */
(function () {
  const PRESETS = {
    zhipu:  { name: '智谱 AI（GLM-4V-Flash · 免费）', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4v-flash' },
    qwen:   { name: '阿里通义千问（Qwen-VL-Plus）',    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-vl-plus' },
    custom: { name: '自定义 OpenAI 兼容接口',          baseUrl: '', model: '' }
  };

  function getConfig() {
    const c = (Store.state.settings && Store.state.settings.aiConfig) || {};
    return {
      provider: c.provider || 'zhipu',
      baseUrl: (c.baseUrl || PRESETS.zhipu.baseUrl).replace(/\/+$/, ''),
      model: c.model || PRESETS.zhipu.model,
      apiKey: (c.apiKey || '').trim()
    };
  }

  /** 将图片 File 压缩为合适大小的 base64 DataURL（控制体积，加快上传与同步） */
  function compressImage(file, maxSide, quality) {
    maxSide = maxSide || 1280;
    quality = quality || 0.82;
    return new Promise((resolve, reject) => {
      const rd = new FileReader();
      rd.onerror = () => reject(new Error('读取图片失败'));
      rd.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('图片格式无法解析'));
        img.onload = () => {
          let w = img.width, h = img.height;
          if (w > maxSide || h > maxSide) {
            if (w >= h) { h = Math.round(h * maxSide / w); w = maxSide; }
            else { w = Math.round(w * maxSide / h); h = maxSide; }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(file);
    });
  }

  /** 调用 OpenAI 兼容多模态聊天接口 */
  async function callVision(prompt, imageDataUrl) {
    const cfg = getConfig();
    if (!cfg.apiKey) throw new Error('尚未配置 AI 接口 Key，请先在家长后台填入 API Key（推荐免费的智谱 GLM-4V-Flash）');
    const content = [{ type: 'text', text: prompt }];
    if (imageDataUrl) content.push({ type: 'image_url', image_url: { url: imageDataUrl } });

    const res = await fetch(cfg.baseUrl + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.apiKey },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.2,
        messages: [{ role: 'user', content }]
      })
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error('AI 接口返回错误（HTTP ' + res.status + '）：' + txt.slice(0, 120));
    }
    const data = await res.json();
    const msg = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!msg) throw new Error('AI 未返回有效内容');
    return typeof msg === 'string' ? msg : JSON.stringify(msg);
  }

  /** 本地免 Key 智能拆单：把钉钉作业文字按科目和序号拆成学校清单 + 课外拓展清单 */
  function parseTextLocal(rawText) {
    const lines = String(rawText || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const school = [];
    let curSub = 'chinese';
    const detectSub = s => {
      if (/语文|生字|课文|古诗|背诵|默写|习作|日记|阅读/.test(s)) return 'chinese';
      if (/数学|口算|竖式|脱式|计算|练习册|应用题|算式/.test(s)) return 'math';
      if (/英语|单词|字母|跟读|听写|unit|pep|english/i.test(s)) return 'english';
      if (/科学|实验|观察|天气|蚕|水|空气/.test(s)) return 'science';
      return null;
    };
    lines.forEach(line => {
      const subHit = detectSub(line);
      if (subHit) curSub = subHit;
      // 跳过纯标题行如 "语文作业：" "今日作业"
      const cleaned = line.replace(/^【?([语数英科][文学语]?|今日|家庭|书面)?作业】?[:：]?\s*/, '').trim();
      if (!cleaned || /^(今天|今日|各位家长|大家好|同学们|收到请回复|请家长)/.test(cleaned)) return;
      // 按 1. 2. ① ② 拆分同一行里的多项
      const parts = cleaned.split(/(?=(?:^|\s)(?:[1-9]\.|[①②③④⑤⑥⑦⑧⑨]|（[1-9]）|\([1-9]\)))/).map(x => x.trim()).filter(Boolean);
      parts.forEach(p => {
        const text = p.replace(/^(?:[1-9][\.、]|[①②③④⑤⑥⑦⑧⑨]|（[1-9]）|\([1-9]\))\s*/, '').trim();
        if (text.length >= 2) {
          school.push({ id: Store.uid(), subject: detectSub(text) || curSub, text, done: false, feedback: '' });
        }
      });
    });

    // 根据学校作业自动生成匹配的课外拓展清单
    const extra = [
      { id: Store.uid(), subject: 'math', text: '在软件里完成 1 局【⚡ 极速口算靶场】锻炼计算速度', action: 'oral', done: false },
      { id: Store.uid(), subject: 'english', text: '在软件里跟读 5 个本单元英语单词（【🎧 英语无线电复读】）', action: 'repeat', done: false },
      { id: Store.uid(), subject: 'chinese', text: '课外自主阅读 20 分钟，并向爸爸妈妈复述一个有趣的情节', action: '', done: false }
    ];
    const hasSci = school.some(x => x.subject === 'science');
    if (hasSci) {
      extra.push({ id: Store.uid(), subject: 'science', text: '在软件【📖 课本同步】中做 10 道本单元科学拓展练习题', action: 'learn', done: false });
    }
    return { school, extra };
  }

  /** AI 识别钉钉作业截图或文字 -> 返回 { school: [...], extra: [...] } */
  async function parseDingTalkHomework(imageDataUrl, rawText) {
    const cfg = getConfig();
    if (!imageDataUrl && rawText && !cfg.apiKey) {
      return parseTextLocal(rawText);
    }
    const prompt = `你是一位严谨的小学三年级班主任助手。请仔细阅读${imageDataUrl ? '这张老师在钉钉群布置作业的截图' : '以下老师布置的作业文字'}，提取出所有作业并严格按下面 JSON 格式返回（不要输出任何 markdown 代码块之外的多余解释）：
{
  "school": [
    { "subject": "chinese|math|english|science|other", "text": "具体作业要求（保持清晰简洁）" }
  ],
  "extra": [
    { "subject": "chinese|math|english|science|other", "text": "针对今天学校作业薄弱点设计的1条课外拓展/巩固任务", "action": "oral|repeat|homework|learn|" }
  ]
}
要求：
1. school 清单必须 100% 准确还原老师布置的每一项学校作业，不遗漏页码、题号和要求。
2. extra 清单生成 3~4 条合理的课外拓展作业（总耗时约 20~30 分钟），供孩子做完学校作业后有余力时选做；如果是软件里可以做的练习，action 可填 oral(口算)、repeat(英语复读)、homework(每日同步题)、learn(课本练习)，否则留空字符串。
${rawText ? '\n补充文字：\n' + rawText : ''}`;

    const reply = await callVision(prompt, imageDataUrl);
    const m = reply.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('AI 返回格式无法解析，请重试');
    const obj = JSON.parse(m[0]);
    const normList = (arr, isExtra) => (Array.isArray(arr) ? arr : []).map(x => ({
      id: Store.uid(),
      subject: ['chinese', 'math', 'english', 'science', 'other'].includes(x.subject) ? x.subject : 'other',
      text: String(x.text || '').trim(),
      action: isExtra ? String(x.action || '') : '',
      done: false,
      feedback: ''
    })).filter(x => x.text);
    const school = normList(obj.school, false);
    const extra = normList(obj.extra, true);
    if (!school.length && rawText) return parseTextLocal(rawText);
    return { school, extra };
  }

  /** AI 拍照检查孩子的纸质作业并分步指导错题 */
  async function checkHomeworkPhoto(taskText, subjectName, photoDataUrl) {
    const prompt = `你是一位温柔、耐心、专业的小学三年级辅导老师（火线学习营教官）。
孩子刚刚完成了这项作业：【${subjectName}】${taskText}。
请仔细看这张孩子的作业照片，给出以下格式的批改与指导（语言鼓励、通俗，适合9岁孩子读懂）：
1. 【总体评价】：先表扬书写或做对的部分，并说明是否已全部做完、大概正确率。
2. 【错题排查与分步指导】：
   - 如果全部正确，请直接回复包含“✅ 全部正确”的鼓励语；
   - 如果发现错题或漏题，请逐题指出【第几题错了】→【错在哪里】→【一步一步引导孩子思考怎么算/怎么改，不要只甩答案】。
3. 【小提醒】：给一条实用的审题或书写建议。`;

    return await callVision(prompt, photoDataUrl);
  }

  window.AIHelper = {
    PRESETS,
    getConfig,
    hasKey() { return !!getConfig().apiKey; },
    compressImage,
    parseTextLocal,
    parseDingTalkHomework,
    checkHomeworkPhoto
  };
})();
