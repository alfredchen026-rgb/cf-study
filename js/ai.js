/*
 * AI 视觉与文字引擎（支持多张照片同时识别！）：
 * 1. 识别多张钉钉作业截图 / 家校本照片（或文字）-> 自动生成【学校当天作业清单】+【课外拓展作业清单】
 * 2. 孩子拍 1~多张纸质作业照片 -> AI 自动检查对错，并用适合三年级孩子的语气逐步指导错题
 * 注意：浏览器/iPhone 直接调用需要服务商支持 CORS 跨域，推荐【阿里通义千问】或【硅基流动】！
 */
(function () {
  const PRESETS = {
    modelscope:  { name: '🏆 魔搭社区 ModelScope（每天2000次长期免费 · 自动优选视觉模型）', baseUrl: 'https://api-inference.modelscope.cn/v1', model: 'Qwen/Qwen4-35B-A3B' },
    siliconflow: { name: '硅基流动（GLM-4.1V-9B · 永久免费视觉模型）', baseUrl: 'https://api.siliconflow.cn/v1', model: 'THUDM/GLM-4.1V-9B-Thinking' },
    qwen:        { name: '阿里百炼通义千问（Qwen-VL-Plus）', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-vl-plus' },
    custom:      { name: '自定义 OpenAI 兼容接口（需支持跨域）', baseUrl: '', model: '' }
  };

  // 实时对齐魔搭社区 API-Inference 在线 image-text-to-text 视觉多模态模型
  const MODELSCOPE_VL_FALLBACKS = [
    'Qwen/Qwen4-35B-A3B',
    'Qwen/Qwen3.8-27B',
    'Qwen/Qwen3.8-Flash-Next',
    'ZhipuAI/GLM-5.3-Flash',
    'deepseek-ai/DeepSeek-V4-Flash-Vision-Exp',
    'Qwen/Qwen3.5-35B-A3B',
    'OpenBMB/MiniCPM-V-4.7-35B-A3B',
    'moonshotai/Kimi-K3.1-Pro'
  ];

  function getConfig() {
    const c = (Store.state.settings && Store.state.settings.aiConfig) || {};
    const prov = PRESETS[c.provider] ? c.provider : 'modelscope';
    return {
      provider: prov,
      baseUrl: (c.baseUrl || PRESETS[prov].baseUrl).replace(/\/+$/, ''),
      model: c.model || PRESETS[prov].model,
      apiKey: (c.apiKey || '').trim()
    };
  }

  /** 将图片 File 压缩为合适大小的 base64 DataURL */
  /** 读取 JPEG EXIF Orientation（1~8），用于兼容老款 iPad 4 (iOS 10.3.4) 等不自动扶正 EXIF 的设备 */
  function readJpegExifOrientation(file) {
    return new Promise(resolve => {
      try {
        const rd = new FileReader();
        rd.onerror = () => resolve(1);
        rd.onload = () => {
          try {
            const view = new DataView(rd.result);
            if (view.byteLength < 12 || view.getUint16(0, false) !== 0xFFD8) return resolve(1);
            let off = 2;
            while (off + 4 < view.byteLength) {
              const marker = view.getUint16(off, false);
              off += 2;
              if (marker === 0xFFE1) {
                if (off + 8 >= view.byteLength || view.getUint32(off + 2, false) !== 0x45786966) return resolve(1);
                const tiff = off + 8;
                const little = view.getUint16(tiff, false) === 0x4949;
                const ifd0 = tiff + view.getUint32(tiff + 4, little);
                if (ifd0 + 2 >= view.byteLength) return resolve(1);
                const tags = view.getUint16(ifd0, little);
                for (let i = 0; i < tags; i++) {
                  const ent = ifd0 + 2 + i * 12;
                  if (ent + 10 >= view.byteLength) break;
                  if (view.getUint16(ent, little) === 0x0112) {
                    return resolve(view.getUint16(ent + 8, little) || 1);
                  }
                }
                return resolve(1);
              } else if ((marker & 0xFF00) !== 0xFF00) {
                break;
              } else {
                off += view.getUint16(off, false);
              }
            }
          } catch (e) {}
          resolve(1);
        };
        rd.readAsArrayBuffer(file.slice(0, 65536));
      } catch (e) { resolve(1); }
    });
  }

  /** 智能文本行投影检测：若孩子横握设备把竖版作业本拍成 90° 歪图（纵行方差显著大于横行方差），自动顺时针扶正 90° */
  function autoStraightenCanvas(srcCanvas) {
    try {
      const sw = srcCanvas.width, sh = srcCanvas.height;
      // 仅对横向照片（宽 > 高）检测是否为竖版作业本横拍
      if (sw <= sh * 1.08) return srcCanvas;
      const N = 140;
      const tmp = document.createElement('canvas');
      tmp.width = N; tmp.height = N;
      const tctx = tmp.getContext('2d');
      // 取中间 76% 区域，避开桌面/边框干扰
      tctx.drawImage(srcCanvas, sw * 0.12, sh * 0.12, sw * 0.76, sh * 0.76, 0, 0, N, N);
      const d = tctx.getImageData(0, 0, N, N).data;
      const rowMean = new Float32Array(N);
      const colMean = new Float32Array(N);
      for (let y = 0; y < N; y++) {
        let rs = 0;
        for (let x = 0; x < N; x++) {
          const p = (y * N + x) * 4;
          const lum = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
          rs += lum;
          colMean[x] += lum;
        }
        rowMean[y] = rs / N;
      }
      for (let x = 0; x < N; x++) colMean[x] /= N;
      const calcDiffEnergy = (arr) => {
        let e = 0;
        for (let i = 1; i < arr.length; i++) {
          const diff = arr[i] - arr[i - 1];
          e += diff * diff;
        }
        return e;
      };
      const rowEnergy = calcDiffEnergy(rowMean);
      const colEnergy = calcDiffEnergy(colMean);
      // 纵行黑白交替能量明显高于横行 => 文字行是竖着排的，自动顺时针旋转 90° 扶正！
      if (colEnergy > rowEnergy * 1.25) {
        const rot = document.createElement('canvas');
        rot.width = sh; rot.height = sw;
        const rctx = rot.getContext('2d');
        rctx.translate(rot.width / 2, rot.height / 2);
        rctx.rotate(Math.PI / 2);
        rctx.drawImage(srcCanvas, -sw / 2, -sh / 2);
        return rot;
      }
    } catch (e) {}
    return srcCanvas;
  }

  function compressImage(file, maxSide, quality) {
    maxSide = maxSide || 1200;
    quality = quality || 0.8;
    const browserAutoExif = !!(window.CSS && CSS.supports && CSS.supports('image-orientation', 'from-image'));
    return Promise.all([
      browserAutoExif ? Promise.resolve(1) : readJpegExifOrientation(file),
      new Promise((resolve, reject) => {
        const rd = new FileReader();
        rd.onerror = () => reject(new Error('读取图片失败'));
        rd.onload = () => resolve(rd.result);
        rd.readAsDataURL(file);
      })
    ]).then(([orient, dataUrl]) => new Promise((resolve, reject) => {
      const img = new Image();
      img.onerror = () => reject(new Error('图片格式无法解析'));
      img.onload = () => {
        let w = img.width, h = img.height;
        if (w > maxSide || h > maxSide) {
          if (w >= h) { h = Math.round(h * maxSide / w); w = maxSide; }
          else { w = Math.round(w * maxSide / h); h = maxSide; }
        }
        let canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!browserAutoExif && (orient === 6 || orient === 8)) {
          canvas.width = h; canvas.height = w;
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.rotate(orient === 6 ? Math.PI / 2 : -Math.PI / 2);
          ctx.drawImage(img, -w / 2, -h / 2, w, h);
        } else if (!browserAutoExif && orient === 3) {
          canvas.width = w; canvas.height = h;
          ctx.translate(w / 2, h / 2);
          ctx.rotate(Math.PI);
          ctx.drawImage(img, -w / 2, -h / 2, w, h);
        } else {
          canvas.width = w; canvas.height = h;
          ctx.drawImage(img, 0, 0, w, h);
        }
        // 自动文本行方向扶正：横拍歪图无需孩子手动点击，软件自动扶正后再送 AI 批改
        canvas = autoStraightenCanvas(canvas);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = dataUrl;
    }));
  }

  /** 将 DataURL 按字节预算压缩到云网关上限以内（< 70 KB，清晰度足够 OCR/批改） */
  function fitDataUrl(dataUrl, maxChars) {
    maxChars = maxChars || 70000;
    if (!dataUrl || dataUrl.length <= maxChars) return Promise.resolve(dataUrl);
    return new Promise(resolve => {
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        let maxSide = 960, q = 0.68, out = dataUrl;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        for (let step = 0; step < 5; step++) {
          let w = img.width, h = img.height;
          if (w > maxSide || h > maxSide) {
            if (w >= h) { h = Math.round(h * maxSide / w); w = maxSide; }
            else { w = Math.round(w * maxSide / h); h = maxSide; }
          }
          canvas.width = w; canvas.height = h;
          ctx.drawImage(img, 0, 0, w, h);
          out = canvas.toDataURL('image/jpeg', q);
          if (out.length <= maxChars) break;
          q = Math.max(0.42, q - 0.1);
          maxSide = Math.round(maxSide * 0.82);
        }
        resolve(out);
      };
      img.src = dataUrl;
    });
  }

  /** 调用 OpenAI 兼容多模态接口（未填本地 Key 时自动走腾讯云免 Key AI 代理，自动分片防 413！） */
  async function callVision(prompt, images) {
    const cfg = getConfig();
    const list = Array.isArray(images) ? images.filter(Boolean) : (images ? [images] : []);

    // 魔搭接口在浏览器端会触发 CORS 跨域拦截，因此未填 Key 或使用默认魔搭时统一走腾讯云免 Key 代理
    if (!cfg.apiKey || cfg.provider === 'modelscope' || /modelscope\.cn/i.test(cfg.baseUrl)) {
      const CB_URL = 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/cf-sync';
      const fitted = [];
      const perBudget = list.length <= 1 ? 62000 : 52000;
      for (let i = 0; i < list.length; i++) fitted.push(await fitDataUrl(list[i], perBudget));
      let bodyObj;
      if (fitted.length <= 1 && JSON.stringify({ action: 'vision', prompt, images: fitted }).length < 85000) {
        bodyObj = { action: 'vision', prompt, images: fitted };
      } else {
        const jobId = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        for (let i = 0; i < fitted.length; i++) {
          const cr = await fetch(CB_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'chunk', jobId, idx: i, img: fitted[i] })
          }).catch(e => { throw new Error('上传图片分片失败：' + (e.message || '网络异常')); });
          if (!cr.ok) throw new Error('上传图片失败（HTTP ' + cr.status + '）');
        }
        bodyObj = { action: 'vision', jobId, count: fitted.length, prompt };
      }
      let res, lastNetErr = '';
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          res = await fetch(CB_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(bodyObj)
          });
          if (res.ok || res.status < 500) break;
          lastNetErr = 'HTTP ' + res.status;
        } catch (e) {
          lastNetErr = e.message || '网络异常';
          res = null;
        }
      }
      if (!res) throw new Error('云端免 Key AI 暂不可达（' + lastNetErr + '），请稍候重试。');
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok && data.content) return data.content;
      throw new Error(data.msg || ('云端 AI 接口返回错误（HTTP ' + res.status + '）'));
    }

    if (/bigmodel\.cn/i.test(cfg.baseUrl)) {
      throw new Error('智谱官网接口(open.bigmodel.cn)禁止手机/浏览器直接跨域访问，请在下方切换为【魔搭社区】或留空使用默认免 Key AI！');
    }

    const content = [{ type: 'text', text: prompt }];
    list.forEach(url => content.push({ type: 'image_url', image_url: { url } }));

    // 魔搭社区模型列表会定期升级，如果当前模型报 no provider supported，自动轮换尝试下一个可用视觉模型并记住！
    const candidates = [cfg.model];
    if (/modelscope\.cn/i.test(cfg.baseUrl)) {
      MODELSCOPE_VL_FALLBACKS.forEach(m => { if (!candidates.includes(m)) candidates.push(m); });
    }

    let lastErr = '';
    for (let i = 0; i < candidates.length; i++) {
      const modelId = candidates[i];
      let res;
      try {
        res = await fetch(cfg.baseUrl + '/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.apiKey },
          body: JSON.stringify({
            model: modelId,
            temperature: 0.2,
            messages: [{ role: 'user', content }]
          })
        });
      } catch (e) {
        throw new Error('网络或跨域请求被拦截（' + (e.message || 'Load failed') + '）。请检查手机网络是否正常。');
      }

      if (res.ok) {
        // 如果自动回退到了新的可用模型，自动保存下来，以后直接命中不再试错
        if (modelId !== cfg.model && Store.state.settings && Store.state.settings.aiConfig) {
          Store.state.settings.aiConfig.model = modelId;
          Store.save();
        }
        const data = await res.json();
        const msg = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
        if (!msg) throw new Error('AI 未返回有效内容');
        return typeof msg === 'string' ? msg : JSON.stringify(msg);
      }

      const txt = await res.text().catch(() => '');
      lastErr = 'AI 接口返回错误（HTTP ' + res.status + '）：' + txt.slice(0, 140);
      // 当模型下线、不支持或限流拥堵(429/503)时自动尝试下一个候选模型
      if (res.status === 429 || res.status === 503 || ((res.status === 400 || res.status === 404 || res.status === 422) && /no provider supported|Invalid model|not found|not support|vision|image|multimodal/i.test(txt))) {
        continue;
      }
      throw new Error(lastErr);
    }
    throw new Error(lastErr || '没有找到可用的视觉模型，请在魔搭模型库复制一个支持 API-Inference 的 VL 模型 ID');
  }

  /** 本地免 Key 智能拆单 */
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
      const cleaned = line.replace(/^【?([语数英科][文学语]?|今日|家庭|书面)?作业】?[:：]?\s*/, '').trim();
      if (!cleaned || /^(今天|今日|各位家长|大家好|同学们|收到请回复|请家长)/.test(cleaned)) return;
      const parts = cleaned.split(/(?=(?:^|\s)(?:[1-9]\.|[①②③④⑤⑥⑦⑧⑨]|（[1-9]）|\([1-9]\)))/).map(x => x.trim()).filter(Boolean);
      parts.forEach(p => {
        const text = p.replace(/^(?:[1-9][\.、]|[①②③④⑤⑥⑦⑧⑨]|（[1-9]）|\([1-9]\))\s*/, '').trim();
        if (text.length >= 2) {
          school.push({ id: Store.uid(), subject: detectSub(text) || curSub, text, done: false, feedback: '' });
        }
      });
    });

    const extra = [
      { id: Store.uid(), subject: 'math', text: '在软件里完成 1 局【⚡ 极速口算靶场】锻炼计算速度', action: 'oral', done: false },
      { id: Store.uid(), subject: 'english', text: '在软件里跟读 5 个本单元英语单词（【🎧 英语无线电复读】）', action: 'repeat', done: false },
      { id: Store.uid(), subject: 'chinese', text: '课外自主阅读 20 分钟，并向爸爸妈妈复述一个有趣的情节', action: '', done: false }
    ];
    if (school.some(x => x.subject === 'science')) {
      extra.push({ id: Store.uid(), subject: 'science', text: '在软件【📖 课本同步】中做 10 道本单元科学拓展练习题', action: 'learn', done: false });
    }
    return { school, extra };
  }

  /** 强制把合并在一起的编号/分号作业（如 "1.xxx 2.yyy 3.zzz" 或 "a; b; c"）拆成独立逐条任务（兼容 iOS 10，不使用正则后行断言） */
  function splitAtomicTasks(text) {
    let s = String(text || '').replace(/\r/g, '\n').trim();
    if (!s) return [];
    // 在编号前插入统一分隔符（跳过小数/页码如 p56、2-3、3.5）
    s = s.replace(/(^|[\s。；;，,！!\n])([1-9]\d?\s*[\.、\)）]|[①②③④⑤⑥⑦⑧⑨⑩]|[\(（][1-9]\d?[\)）])/g, '\n$2');
    // 分号也作为独立任务分隔符
    s = s.replace(/[;；]+/g, '\n');
    const rawParts = s.split(/\n+/).map(x => x.trim()).filter(Boolean);
    const out = [];
    rawParts.forEach(p => {
      const cleaned = p
        .replace(/^([1-9]\d?\s*[\.、\)）]|[①②③④⑤⑥⑦⑧⑨⑩]|[\(（][1-9]\d?[\)）])\s*/, '')
        .replace(/^[。，、；;：:\-—\s]+/, '')
        .trim();
      if (cleaned.length >= 2) out.push(cleaned);
    });
    return out.length ? out : [String(text || '').trim()];
  }

  /** AI 识别多张钉钉作业截图/家校本照片或文字 -> 返回 { school, extra } */
  async function parseDingTalkHomework(images, rawText) {
    const list = Array.isArray(images) ? images.filter(Boolean) : (images ? [images] : []);
    const cfg = getConfig();
    if (!list.length && rawText && !cfg.apiKey) {
      return parseTextLocal(rawText);
    }
    const gl = (window.Course && Course.gradeLabel) ? Course.gradeLabel() : '三年级';
    const buildPrompt = (imgCount, extraTxt) => `你是一位严谨的小学${gl}班主任助手。请仔细阅读${imgCount ? `这 ${imgCount} 张老师布置作业的截图/手写家校本照片` : '以下老师布置的作业文字'}，提取出所有学校作业并严格按下面 JSON 格式返回（不要输出任何 markdown 代码块之外的多余解释）：
{
  "school": [
    { "subject": "chinese|math|english|science|other", "text": "单条具体作业要求（去掉开头1.2.序号，保留页码和题号）" }
  ]
}
严格要求（必须遵守）：
1. 【逐条拆分铁律】：哪怕同一科目下面有 1. 2. 3. 多项作业，也**必须拆成多条独立的 JSON 对象**，绝不允许把两项及以上作业合并在同一条 text 里！
   例如语文老师发了“1.完成励耘天天练第21课 2.词语表第21课抄2遍 3.背诵第21课第2自然段上传视频”，必须输出 3 条独立对象：
   - {"subject":"chinese","text":"完成励耘天天练第21课"}
   - {"subject":"chinese","text":"词语表第21课的词语各抄写2遍"}
   - {"subject":"chinese","text":"背诵第21课第2自然段并上传视频"}
2. 钉钉里老师发完文字后常附带绿色“家校本”卡片重复其中某一条，请自动去重，不遗漏也不重复。
3. 跳过“语回/数回/英回”标题、成绩统计、已完成人数、截止时间、通知寒暄等非作业内容。
${extraTxt ? '\n补充文字：\n' + extraTxt : ''}`;

    const rawSchool = [];
    const parseOneReply = reply => {
      const m = String(reply || '').match(/\{[\s\S]*\}/);
      if (!m) return [];
      try {
        const obj = JSON.parse(m[0]);
        return Array.isArray(obj.school) ? obj.school : [];
      } catch (e) { return []; }
    };

    // 多张截图并发逐张识图（每张 4~6 秒，彻底避免 4 张图塞在一次请求里超过云函数 30 秒超时报 Load failed！）
    if (list.length > 1) {
      const tasks = list.map((img, idx) =>
        callVision(buildPrompt(1, idx === 0 ? rawText : ''), [img])
          .then(parseOneReply)
          .catch(() => [])
      );
      const settled = await Promise.all(tasks);
      settled.forEach(arr => arr.forEach(x => rawSchool.push(x)));
      if (!rawSchool.length) throw new Error('多张照片识别均超时，请稍候重试或每次上传 1~2 张');
    } else {
      const reply = await callVision(buildPrompt(list.length, rawText), list);
      const items = parseOneReply(reply);
      if (!items.length && !rawText) throw new Error('AI 返回格式无法解析，请重试');
      items.forEach(x => rawSchool.push(x));
    }

    const school = [];
    const seenKeys = [];
    rawSchool.forEach(x => {
      const sub = ['chinese', 'math', 'english', 'science', 'other'].includes(x.subject) ? x.subject : 'other';
      const parts = splitAtomicTasks(x.text);
      parts.forEach(part => {
        const key = sub + '|' + part.replace(/[\s。，、；;：:!！?？]/g, '');
        if (!part || seenKeys.includes(key)) return;
        seenKeys.push(key);
        school.push({ id: Store.uid(), subject: sub, text: part, action: '', done: false, feedback: '' });
      });
    });
    const extra = (window.Store && Store.defaultExtra) ? Store.defaultExtra() : [];
    if (!school.length && rawText) return parseTextLocal(rawText);
    return { school, extra };
  }

  /** AI 识别孩子手里真实课本的目录页（1~3张照片）-> 返回校准后的 units 数组 */
  async function parseTextbookToc(photos, subjectName) {
    const list = Array.isArray(photos) ? photos.filter(Boolean) : [photos];
    const gl = (window.Course && Course.gradeLabel) ? Course.gradeLabel() : '三年级';
    const prompt = `你是一位严谨的教材目录与出版社校对专家。请仔细阅读这 ${list.length} 张小学${gl}【${subjectName}】纸质课本的【封面/目录页】照片，识别教材出版社并一字不差地提取出所有单元、准确课号和课文/专题标题，严格按以下 JSON 格式输出（不要输出任何 markdown 之外的多余文字）：
{
  "publisherCode": "出版社代码，只能从以下值中选一个：pep（人教版/统编版）、bsd（北师大版）、sjb（苏教版）、wys（外研社版）、es（教科版）、jj（冀教版）、general（其他或无法确定）",
  "publisherName": "出版社中文简称（如：人教版、北师大版、苏教版、外研社版、教科版）",
  "edition": "课本完整版本与年份（如：2025新修订统编人教版）",
  "units": [
    {
      "title": "第一单元 · 单元主题名",
      "weeks": 2,
      "lessons": ["1 准确课文名", "2 准确课文名", "语文园地一"],
      "keypoints": ["本单元核心学习目标1", "本单元核心学习目标2"]
    }
  ]
}
铁律：
1. 必须根据照片中的出版社标志、版权页或目录体例准确判断 publisherCode 与 publisherName。
2. 所有课号（如 21、22、23）和课文名称必须 **100% 忠实于照片里的印刷文字**，绝不能用旧版记忆篡改！
3. 如果拍了 2~5 张目录页，请按课本先后顺序合并成完整的一整册 units 列表并去重。
4. 每个单元顺带提炼 2~3 条简明准确的小学${gl}知识点放入 keypoints。`;
    const reply = await callVision(prompt, list);
    const m = String(reply || '').match(/\{[\s\S]*\}/);
    if (!m) throw new Error('未能从目录照片中解析出结构化目录，请拍清晰一点重试');
    const obj = JSON.parse(m[0]);
    if (!obj || !Array.isArray(obj.units) || !obj.units.length) throw new Error('识别到的单元列表为空，请确保拍到了完整目录页');
    return obj;
  }

  /** AI 拍照检查孩子的纸质作业（支持 1~9 张照片：正反面试卷/多页作业/附课本原页），严防新旧教材错位误判 */
  function cleanMathText(str) {
    let s = String(str == null ? '' : str);
    // 1. \frac{a}{b} / \dfrac{a}{b} / \tfrac{a}{b} => a/b（循环处理嵌套分数）
    for (let k = 0; k < 3; k++) {
      s = s.replace(/\\[dt]?frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '$1/$2');
    }
    // 2. 常见 LaTeX 数学运算符转标准可读符号
    s = s
      .replace(/\\times\b/g, '×')
      .replace(/\\div\b/g, '÷')
      .replace(/\\cdot\b/g, '·')
      .replace(/\\pm\b/g, '±')
      .replace(/\\geq?\b/g, '≥')
      .replace(/\\leq?\b/g, '≤')
      .replace(/\\neq?\b/g, '≠')
      .replace(/\\approx\b/g, '≈')
      .replace(/\\circ\b/g, '°')
      .replace(/\\left\b|\\right\b/g, '')
      .replace(/\\(?:text|mathrm|mathbf|textbf)\s*\{([^{}]+)\}/g, '$1')
      .replace(/\\\(|\\\)|\\\[|\\\]/g, '');
    // 3. 去除成对的 $...$ 或 $$...$$ 公式包裹（保留纯数字/算式内容）
    s = s.replace(/\$\$([\s\S]*?)\$\$/g, '$1');
    s = s.replace(/\$([^$\n]{1,80})\$/g, '$1');
    return s;
  }

  async function checkHomeworkPhoto(taskText, subjectName, photos, subKey) {
    const list = Array.isArray(photos) ? photos.filter(Boolean) : [photos];
    const gl = (window.Course && Course.gradeLabel) ? Course.gradeLabel() : '三年级';
    const lessonHint = (window.Course && Course.resolveLessonHint && subKey) ? Course.resolveLessonHint(subKey, taskText) : '';
    const isCopyTask = /抄录|抄写|默写|听写|生字|词语|写字|练字|摘抄|背诵/.test(String(taskText || ''));
    const prompt = `你是一位严谨、温柔、专业的小学${gl}辅导老师（三角洲特训营教官）。
本项待检查作业为：【${subjectName}】${taskText}。孩子一次性上传了 ${list.length} 张照片（可能包含试卷正反面、多页作业，或同时附拍了课本原页作为对照）。
${lessonHint ? lessonHint + '\n' : ''}
【第一步·核验科目与完整性（严防新版教材课号错位误判！）】：
- 只有当明显传错了大科目（例如要求数学却拍了英语/语文，或拍了空白页、桌面、玩具、完全糊掉看不清）时，才判【🚫 照片不符】。
- 【核心红线 · 新版教材防幻觉铁律】：2025 年新版教材的课号（如第 21 课、第 22 课）与旧版不同！${isCopyTask ? '本次是【抄写/默写/词语抄录】作业，**严禁仅凭你记忆中的旧版课本第几课去判定“抄错课文/内容不符”**！如果孩子附拍了课本原页，严格以孩子拍的课本原页为唯一标准逐字核对；若未附课本页，则默认孩子抄的课文就是正确版本，重点检查错别字、漏字、标点、是否抄写完整和字迹工整度！' : '若孩子同时拍了试卷正反面或多页，请综合全部页面统一评判，不要只看第一页就下结论；若遇到课号或教辅题号，以照片里实际印出的题目为准！'}

【第二步·双栏核对防乌龙铁律（严禁误判好孩子！）】：
- 若照片横拍或倾斜，务必先在脑中旋转扶正后再辨认孩子手写的字母（A/B/C/D）、数字与汉字；如果局部反光模糊拿不准，宁可提醒“略模糊请正拍”，绝不草率判错！
- 每道题必须先独立严格推导出标准答案，再仔细看清孩子手写的答案，将「孩子手写答案」与「标准答案」逐一比对；**如果两者等价或一致，严禁判错！**
- **凡是要判某题错，点评里必须明确写清“孩子写了X，正确应为/思路提示…”**，绝不能出现自己算出的结论和孩子答案一致却判错的乌龙！
- 特别警惕小学高频陷阱：
  1) 科学/地理风向题：**风向是风吹来的方向，与红旗/树叶/烟飘向相反**（例如红旗向东飘 → 风从西来 → 刮西风是对的！）；
  2) 数学分数/截绳题（如“一根绳截成两段，第二段占全长的 1/4”，则第一段占 1-1/4=3/4 > 1/4，第一段一定更长）、计算与应用题必须逐位验算；
  3) 填空题孩子若多写了题干括号外已有的单位（如括号后已有“风/厘米”，孩子写了“西风/5厘米”），应判为正确！
请用**简短点睛**的方式输出（总字数控制在 200 字以内），严格按下面 3 行格式：
1. 结论：开头必须且只能四选一：【✅ 全对】、【⚠️ 部分错误】、【❌ 错题较多】或【🚫 照片不符】。
2. 点评：
   - 若【🚫 照片不符】：1句话指出实际拍成了什么，提醒重拍正确科目作业；
   - 若【✅ 全对】：只用 1~2 句具体表扬亮点；
   - 若有错题：点出第几题、孩子手写了什么、错在哪里并给思路提示（不要直接甩最终答案）。
3. 🌟 鼓励：写 1 句温暖鼓励或提醒${gl}孩子的话（会用语音朗读给孩子听）。
【格式要求】：严禁输出任何 LaTeX 公式代码（绝对不要出现 $、\\frac、\\times 等符号），分数请直接写 1/3 或“三分之一”，乘除直接写 ×、÷！`;

    return cleanMathText(await callVision(prompt, list));
  }

  window.AIHelper = {
    PRESETS,
    cleanMathText,
    getConfig,
    hasKey() { return !!getConfig().apiKey; },
    compressImage,
    callVision,
    askText(prompt) { return callVision(prompt, []); },
    parseTextLocal,
    parseDingTalkHomework,
    parseTextbookToc,
    checkHomeworkPhoto
  };
})();
