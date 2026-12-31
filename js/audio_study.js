/*
 * 昱青智学 · 音频伴学双核心模块：
 * 1. ✍️ AI 自动报听写（语文生字词 / 英语单词 / 自定义词表 + 可调停顿间隔 + 防偷看 + 拍照 AI 自动批改）
 * 2. 🌙 睡前磨耳朵（护眼暗夜界面 + 英语课本磨耳朵 / 必背古诗 / 今日错题串讲 / AI 定制睡前故事 + 睡眠定时器）
 * 100% 兼容老款 iPad 4 (iOS 10.3.4)、华为 MatePad 与电脑浏览器
 */
(function () {
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // 各年级高频必考语文听写词库（按 1~6 年级严格分级）
  var CN_DICT_BY_GRADE = {
    1: ['天地', '阳光', '白云', '小鸟', '花朵', '春风', '冰雪', '西瓜', '书本', '同学', '高兴', '明天', '回家', '认真', '自己', '朋友'],
    2: ['晴朗', '风景', '温暖', '植物', '熊猫', '办法', '知识', '花园', '秋天', '明亮', '森林', '故事', '仔细', '发现', '团结', '诚实'],
    3: ['鲜艳', '穿戴', '安静', '粗壮', '规则', '颜料', '邮票', '丰收', '旅行', '准备', '暴风雨', '漂亮', '观察', '宝贵', '风景优美', '五彩缤纷', '一本正经', '引人注目'],
    4: ['宽阔', '笼罩', '沸腾', '逐渐', '舒适', '均匀', '重叠', '空隙', '牢固', '研究', '驾驶', '奥秘', '敬佩', '严肃', '清晰', '齐头并进', '随遇而安', '人声鼎沸'],
    5: ['精巧', '配合', '身段', '适宜', '白鹤', '寻常', '恩惠', '懂得', '兰花', '吩咐', '爱慕', '体面', '协调', '理所当然', '同心协力', '难以置信', '金碧辉煌'],
    6: ['绿毯', '线条', '柔美', '惊叹', '回味', '幽雅', '笨拙', '单薄', '照耀', '沸腾', '豪迈', '爆发', '屹立', '沮丧', '抵御', '居高临下', '粉身碎骨', '技高一筹']
  };

  // 各年级睡前必背古诗与赏析（按 1~6 年级严格分级）
  var BEDTIME_POEMS = {
    1: [
      { title: '静夜思 · 李白', text: '床前明月光，疑是地上霜。举头望明月，低头思故乡。', note: '月光洒在床前像一层白霜，抬头看明月，不由得想起远方的家乡。' },
      { title: '咏鹅 · 骆宾王', text: '鹅，鹅，鹅，曲项向天歌。白毛浮绿水，红掌拨清波。', note: '白鹅弯着脖子朝天欢唱，洁白的羽毛漂浮在碧绿的湖水上。' },
      { title: '春晓 · 孟浩然', text: '春眠不觉晓，处处闻啼鸟。夜来风雨声，花落知多少。', note: '春天的早晨睡得真香，醒来听到窗外到处是小鸟清脆的叫声。' }
    ],
    2: [
      { title: '登鹳雀楼 · 王之涣', text: '白日依山尽，黄河入海流。欲穷千里目，更上一层楼。', note: '想要看到更远更美的风景，就要再勇敢地往上登一层楼。' },
      { title: '望庐山瀑布 · 李白', text: '日照香炉生紫烟，遥看瀑布挂前川。飞流直下三千尺，疑是银河落九天。', note: '高耸的瀑布飞泻而下，就像天上的银河落到了人间一样壮观。' },
      { title: '咏柳 · 贺知章', text: '碧玉妆成一树高，万条垂下绿丝绦。不知细叶谁裁出，二月春风似剪刀。', note: '是谁把柳叶剪得这么精致？原来是温暖的二月春风这把神奇的小剪刀。' }
    ],
    3: [
      { title: '山行 · 杜牧', text: '远上寒山石径斜，白云生处有人家。停车坐爱枫林晚，霜叶红于二月花。', note: '因为喜爱傍晚的枫树林停下车来，经霜的枫叶比二月的春花还要火红。' },
      { title: '饮湖上初晴后雨 · 苏轼', text: '水光潋滟晴方好，山色空蒙雨亦奇。欲把西湖比西子，淡妆浓抹总相宜。', note: '西湖晴天波光闪耀，雨天烟雨迷蒙，无论晴雨都美得恰到好处。' },
      { title: '望天门山 · 李白', text: '天门中断楚江开，碧水东流至此回。两岸青山相对出，孤帆一片日边来。', note: '滚滚长江劈开天门山，小船乘风破浪从太阳升起的地方驶来。' },
      { title: '夜书所见 · 叶绍翁', text: '萧萧梧叶送寒声，江上秋风动客情。知有儿童挑促织，夜深篱落一灯明。', note: '秋风吹动梧桐叶勾起思乡情，远处篱笆旁亮着一盏灯，孩子们正在捉蟋蟀呢。' }
    ],
    4: [
      { title: '题西林壁 · 苏轼', text: '横看成岭侧成峰，远近高低各不同。不识庐山真面目，只缘身在此山中。', note: '看问题不能只看一面，站在不同角度才能看清事物的全貌。' },
      { title: '暮江吟 · 白居易', text: '一道残阳铺水中，半江瑟瑟半江红。可怜九月初三夜，露似真珠月似弓。', note: '夕阳铺在江面上，露珠像珍珠一样晶莹，弯弯的新月像一把小弓。' },
      { title: '出塞 · 王昌龄', text: '秦时明月汉时关，万里长征人未还。但使龙城飞将在，不教胡马度阴山。', note: '歌颂保家卫国的边关将士，盼望和平安宁。' }
    ],
    5: [
      { title: '山居秋暝 · 王维', text: '空山新雨后，天气晚来秋。明月松间照，清泉石上流。', note: '雨后的秋山格外清新，皎洁的月光照在松林间，清澈泉水在石头上叮咚流淌。' },
      { title: '枫桥夜泊 · 张继', text: '月落乌啼霜满天，江枫渔火对愁眠。姑苏城外寒山寺，夜半钟声到客船。', note: '秋夜江边渔火点点，寒山寺悠远的钟声轻轻传到客船上。' },
      { title: '示儿 · 陆游', text: '死去元知万事空，但悲不见九州同。王师北定中原日，家祭无忘告乃翁。', note: '南宋诗人陆游深沉炽热的爱国情怀。' }
    ],
    6: [
      { title: '六月二十七日望湖楼醉书 · 苏轼', text: '黑云翻墨未遮山，白雨跳珠乱入船。卷地风来忽吹散，望湖楼下水如天。', note: '夏日西湖阵雨来得急去得快，雨后湖水清澈得像蓝天一样。' },
      { title: '西江月·夜行黄沙道中 · 辛弃疾', text: '明月别枝惊鹊，清风半夜鸣蝉。稻花香里说丰年，听取蛙声一片。', note: '月光清风伴着稻花香和蛙声，一派宁静丰收的乡村夏夜图。' },
      { title: '石灰吟 · 于谦', text: '千锤万凿出深山，烈火焚烧若等闲。粉骨碎身浑不怕，要留清白在人间。', note: '借石灰赞美坚守清白高洁、不怕磨难的品格。' }
    ]
  };

  function getGrade() {
    return (window.Course && Course.grade) ? Course.grade() : 3;
  }

  function getEnglishWordsForUnit() {
    var out = [];
    try {
      var u = Course.currentUnit('english');
      var bank = window.BANK && BANK.english;
      if (u && bank && bank[u.id]) {
        var ids = bank[u.id].reviewOf || [u.id];
        for (var i = 0; i < ids.length; i++) {
          var d = bank[ids[i]];
          if (d && Array.isArray(d.words)) {
            for (var j = 0; j < d.words.length; j++) {
              out.push({ word: d.words[j][0], hint: d.words[j][1] });
            }
          }
        }
      }
    } catch (e) {}
    if (!out.length) {
      out = [
        { word: 'apple', hint: '苹果' }, { word: 'pencil', hint: '铅笔' },
        { word: 'ruler', hint: '尺子' }, { word: 'panda', hint: '熊猫' },
        { word: 'morning', hint: '早上' }, { word: 'school', hint: '学校' },
        { word: 'orange', hint: '橙子' }, { word: 'friend', hint: '朋友' }
      ];
    }
    return out;
  }

  // ==================== 1. AI 自动报听写 ====================
  var dictState = {
    sub: 'chinese',      // 'chinese' | 'english' | 'custom'
    gapSec: 8,           // 0 = 手动点下一词
    repeatCnt: 2,
    enReadCn: true,      // 英语听写时顺便念中文意思
    customText: '',
    items: [],           // [{ word, hint }]
    running: false,
    paused: false,
    idx: 0,
    reveal: false,
    finished: false,
    timer: null,
    cdLeft: 0,
    cdTimer: null,
    auditResult: ''
  };

  function clearDictTimers() {
    dictState.runToken = (dictState.runToken || 0) + 1;
    if (dictState.timer) { clearTimeout(dictState.timer); dictState.timer = null; }
    if (dictState.cdTimer) { clearInterval(dictState.cdTimer); dictState.cdTimer = null; }
    if (window.Speech && Speech.stop) Speech.stop();
  }

  function fitImageForOcr(dataUrl, cb) {
    var img = new Image();
    img.onload = function () {
      try {
        var maxSide = 960;
        var w = img.width, h = img.height;
        if (w > maxSide || h > maxSide) {
          var ratio = maxSide / Math.max(w, h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        var c = document.createElement('canvas');
        c.width = w; c.height = h;
        var ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        var q = 0.75;
        var out = c.toDataURL('image/jpeg', q);
        while (out.length > 90000 && q > 0.35) {
          q -= 0.1;
          out = c.toDataURL('image/jpeg', q);
        }
        cb(out);
      } catch (e) { cb(dataUrl); }
    };
    img.onerror = function () { cb(dataUrl); };
    img.src = dataUrl;
  }

  function runCustomListOcr(dataUrl, container) {
    if (!dataUrl) return;
    dictState.ocrLoading = true;
    renderDictation(container);
    fitImageForOcr(dataUrl, function (compressed) {
      var url = (window.Store && Store.getSyncUrl && Store.getSyncUrl()) || 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/cf-sync';
      var prompt = '这是一张家长拍摄的小学听写词语表或英语单词表照片。请只提取出需要听写的中文词语或英文单词，严格忽略标题、页码、序号、拼音、音标和无关说明文字。每个词语或单词单独占一行，不要加编号、不要加任何解释或 Markdown 符号。';
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'vision', prompt: prompt, images: [compressed] })
      }).then(function (r) { return r.json(); }).then(function (j) {
        dictState.ocrLoading = false;
        if (j && j.ok && j.content) {
          var lines = String(j.content)
            .replace(/[*#`]/g, '')
            .split(/[\n,，、;；]+/)
            .map(function (s) {
              return s.replace(/^\s*(?:\d+[\.、\)\s]+|[（(]\d+[)）]\s*|[①-⑳]\s*)/, '')
                .replace(/[（(][^）)]*[）)]/g, '')
                .trim();
            })
            .filter(function (s) { return s.length > 0 && s.length <= 28; });
          if (lines.length) {
            dictState.customText = dictState.customText && dictState.customText.trim()
              ? (dictState.customText.trim() + '\n' + lines.join('\n'))
              : lines.join('\n');
            if (window.UI && UI.toast) UI.toast('✅ 已从照片识别出 ' + lines.length + ' 个听写词！');
          } else {
            if (window.UI && UI.toast) UI.toast('⚠️ 未在照片中识别到清晰的词语，请重新拍清楚一点');
          }
        } else {
          if (window.UI && UI.toast) UI.toast('⚠️ 识图识别失败：' + ((j && j.msg) || '请稍后重试'));
        }
        renderDictation(container);
      }).catch(function () {
        dictState.ocrLoading = false;
        if (window.UI && UI.toast) UI.toast('⚠️ 网络异常，词表识别失败');
        renderDictation(container);
      });
    });
  }

  function buildDictItems() {
    if (dictState.sub === 'custom') {
      // 先按换行/标点/制表符/连续2个以上空格拆段；含中文的段落再按任意空格拆分（兼顾「优秀 如此」与英文短语）
      var raw = String(dictState.customText || '').split(/[\n,，、;；\t]+|\s{2,}/);
      var arr = [];
      for (var i = 0; i < raw.length; i++) {
        var seg = raw[i].trim();
        if (!seg) continue;
        if (/[\u4e00-\u9fa5]/.test(seg)) {
          var subParts = seg.split(/\s+/);
          for (var j = 0; j < subParts.length; j++) {
            var w = subParts[j].trim();
            if (w) arr.push({ word: w, hint: '' });
          }
        } else {
          arr.push({ word: seg, hint: '' });
        }
      }
      return arr;
    }
    if (dictState.sub === 'english') {
      return getEnglishWordsForUnit().slice(0, 12);
    }
    var g = getGrade();
    var list = (CN_DICT_BY_GRADE[g] || CN_DICT_BY_GRADE[3]).slice();
    return list.slice(0, 12).map(function (w) { return { word: w, hint: '' }; });
  }

  function prefetchDictRange(startIdx) {
    if (!window.Speech || !Speech.prefetch) return;
    for (var k = startIdx; k < Math.min(dictState.items.length, startIdx + 3); k++) {
      var it = dictState.items[k];
      if (!it || !it.word) continue;
      var en = dictState.sub === 'english' || (dictState.sub === 'custom' && /^[a-zA-Z\s'-]+$/.test(it.word));
      Speech.prefetch(it.word, 'stinger', en ? 'en-US' : 'zh-CN');
      if (en && dictState.enReadCn && it.hint) {
        Speech.prefetch('意思是：' + it.hint, 'stinger', 'zh-CN');
      }
    }
  }

  function speakDictWord(item, isEn, repIdx, myToken, onDone) {
    if (!dictState.running || dictState.paused || myToken !== dictState.runToken) return;
    if (!window.Speech || !Speech.speak) {
      dictState.timer = setTimeout(function () { if (myToken === dictState.runToken && onDone) onDone(); }, 900);
      return;
    }
    var cdEl = document.getElementById('dictCdHint');
    if (cdEl) cdEl.textContent = '🔊 正在播报第 ' + (repIdx + 1) + ' / ' + dictState.repeatCnt + ' 遍…';
    var finished = false;
    var finishOnce = function (pauseMs) {
      if (finished || myToken !== dictState.runToken) return;
      finished = true;
      if (dictState.timer) { clearTimeout(dictState.timer); dictState.timer = null; }
      if (!dictState.running || dictState.paused) return;
      dictState.timer = setTimeout(function () {
        dictState.timer = null;
        if (dictState.running && !dictState.paused && myToken === dictState.runToken && onDone) onDone();
      }, pauseMs || 650);
    };
    // 安全兜底（极端弱网防卡死）
    dictState.timer = setTimeout(function () { finishOnce(200); }, 11000);

    // 统一直接清晰报出词语（0.9 语速），第 2/3 遍直接命中内存缓存 0ms 瞬播无卡顿
    if (isEn) {
      Speech.speak(item.word, 'en-US', 0.9, 'stinger', function () {
        if (!dictState.running || dictState.paused || myToken !== dictState.runToken) return;
        if (repIdx === 0 && dictState.enReadCn && item.hint) {
          if (dictState.timer) { clearTimeout(dictState.timer); dictState.timer = null; }
          dictState.timer = setTimeout(function () {
            if (!dictState.running || dictState.paused || myToken !== dictState.runToken) return;
            dictState.timer = setTimeout(function () { finishOnce(200); }, 9000);
            Speech.speak('意思是：' + item.hint, 'zh-CN', 0.9, 'stinger', function () {
              finishOnce(700);
            });
          }, 380);
        } else {
          finishOnce(700);
        }
      });
    } else {
      Speech.speak(item.word, 'zh-CN', 0.9, 'stinger', function () {
        finishOnce(750);
      });
    }
  }

  function playCurrentDictStep(container) {
    clearDictTimers();
    if (!dictState.running || dictState.paused) return;
    var myToken = dictState.runToken;
    if (dictState.idx >= dictState.items.length) {
      dictState.running = false;
      dictState.finished = true;
      dictState.reveal = true;
      // 每日首次完成听写发 +0.08 积分
      if (window.Store && window.Points) {
        var day = Store.day();
        day.flags = day.flags || {};
        if (!day.flags.dictationDone) {
          day.flags.dictationDone = true;
          if (Points.award) Points.award('oralRecord', 0.08, '✍️ 完成 AI 自动报听写（' + dictState.items.length + '词）');
          Store.save();
        }
      }
      if (window.Speech && Speech.speak) Speech.speak('全部听写完成啦！快核对一下，或者拍照让教官帮你批改吧！', 'zh-CN', 1.0);
      renderDictation(container);
      return;
    }

    // 后台提前静默预加载当前及后续 2 个词，彻底消除播报网络等待与卡顿
    prefetchDictRange(dictState.idx);

    var item = dictState.items[dictState.idx];
    var isEn = dictState.sub === 'english' || (dictState.sub === 'custom' && /^[a-zA-Z\s'-]+$/.test(item.word));
    var repDone = 0;

    var nextRep = function () {
      if (!dictState.running || dictState.paused || myToken !== dictState.runToken) return;
      if (repDone < dictState.repeatCnt) {
        var curRep = repDone;
        repDone++;
        speakDictWord(item, isEn, curRep, myToken, nextRep);
      } else {
        // 播完本词，开始书写停顿倒计时
        if (dictState.gapSec <= 0) {
          var cdEl2 = document.getElementById('dictCdHint');
          if (cdEl2) cdEl2.textContent = '✍️ 写完后点击下方「⏭ 下一个词」';
          return;
        }
        dictState.cdLeft = dictState.gapSec;
        updateDictCountdown();
        dictState.cdTimer = setInterval(function () {
          if (!dictState.running || dictState.paused || myToken !== dictState.runToken) { clearDictTimers(); return; }
          dictState.cdLeft--;
          updateDictCountdown();
          if (dictState.cdLeft <= 0) {
            clearInterval(dictState.cdTimer);
            dictState.cdTimer = null;
            dictState.idx++;
            dictState.reveal = false;
            renderDictation(container);
            playCurrentDictStep(container);
          }
        }, 1000);
      }
    };
    // 首个词给音频硬件预留 220ms 唤醒缓冲，杜绝吞掉第一个字
    if (dictState.idx === 0) {
      dictState.timer = setTimeout(function () {
        dictState.timer = null;
        nextRep();
      }, 220);
    } else {
      nextRep();
    }
  }

  function updateDictCountdown() {
    var el = document.getElementById('dictCdHint');
    if (el) {
      el.textContent = dictState.cdLeft > 0
        ? ('✍️ 请在纸上书写… ' + dictState.cdLeft + ' 秒后自动报下一个词')
        : '🔊 正在准备下一个词…';
    }
  }

  function runDictPhotoAudit(dataUrl, container) {
    if (!dataUrl || !window.AIHelper || !AIHelper.checkHomeworkPhoto) {
      if (window.UI && UI.toast) UI.toast('AI 批改模块暂不可用');
      return;
    }
    var wordsStr = dictState.items.map(function (x, i) { return (i + 1) + '.' + x.word; }).join('、');
    var promptTask = '核对孩子纸质听写本，本次标准听写词表共 ' + dictState.items.length + ' 词：' + wordsStr + '。请逐一核对孩子手写是否正确，清晰列出写对几个、哪几个写错并给出正确写法。';
    dictState.auditResult = '🤖 AI 正在逐字批改你的听写纸，请稍等 6~10 秒…';
    renderDictation(container);
    AIHelper.checkHomeworkPhoto(promptTask, dictState.sub === 'english' ? '英语听写' : '语文听写', [dataUrl], dictState.sub === 'english' ? 'english' : 'chinese')
      .then(function (fb) {
        dictState.auditResult = fb || '批改完成！';
        renderDictation(container);
      })
      .catch(function (err) {
        dictState.auditResult = '⚠️ AI 批改失败：' + (err && err.message ? err.message : err);
        renderDictation(container);
      });
  }

  function renderDictation(container) {
    var g = getGrade();
    var isDesktopCam = !/Android|iPhone|iPad|iPod|HarmonyOS/i.test(navigator.userAgent || '') && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    var curItem = dictState.items[dictState.idx];

    var bodyHtml = '';
    if (!dictState.running && !dictState.finished) {
      var previewList = buildDictItems();
      bodyHtml =
        '<div class="card">' +
          '<div style="font-size:15px;font-weight:800;margin-bottom:10px">1️⃣ 选择听写内容（已自动匹配 ' + g + ' 年级）</div>' +
          '<div class="row" style="flex-wrap:wrap;gap:8px;margin-bottom:12px">' +
            '<button type="button" class="btn small ' + (dictState.sub === 'chinese' ? '' : 'ghost') + '" data-dsub="chinese">📖 语文生字词</button>' +
            '<button type="button" class="btn small ' + (dictState.sub === 'english' ? '' : 'ghost') + '" data-dsub="english">🔤 英语单元单词</button>' +
            '<button type="button" class="btn small ' + (dictState.sub === 'custom' ? '' : 'ghost') + '" data-dsub="custom">✏️ 自定义词表</button>' +
          '</div>' +
          (dictState.sub === 'custom'
            ? '<div class="row" style="flex-wrap:wrap;gap:8px;margin-bottom:8px;align-items:center">' +
                (isDesktopCam
                  ? '<button type="button" class="btn small green" id="dictCustomCamBtn" ' + (dictState.ocrLoading ? 'disabled' : '') + '>📷 摄像头拍词表识别</button>'
                  : '<label class="btn small green" style="cursor:pointer">📷 拍照上传词表（AI 识别）<input type="file" id="dictCustomPhotoIn" accept="image/*" capture="environment" class="hidden"></label>') +
                '<label class="btn small ghost" style="cursor:pointer">🖼️ 相册选图识别<input type="file" id="dictCustomAlbumIn" accept="image/*" class="hidden"></label>' +
                (dictState.customText && dictState.customText.trim() ? '<button type="button" class="btn small ghost" id="dictCustomClearBtn" style="color:#dc2626">🗑️ 清空</button>' : '') +
                (dictState.ocrLoading ? '<span style="font-size:12.5px;color:#059669;font-weight:700">🤖 AI 正在识别照片中的词表，请稍候…</span>' : '') +
              '</div>' +
              '<textarea id="dictCustomTa" style="width:100%;min-height:96px;border-radius:12px;border:1px solid #cbd5e1;padding:10px;font-size:14px;box-sizing:border-box" placeholder="输入、粘贴或直接拍照上传词表，用空格、逗号或换行隔开，例如：\n优秀 如此 五彩缤纷\napple   banana">' + esc(dictState.customText) + '</textarea>' +
              '<div id="dictCustomPreview" style="font-size:12.5px;color:#475569;margin-top:6px">' +
                (previewList.length ? ('✅ 已自动拆分为 <b>' + previewList.length + '</b> 个词：' + previewList.map(function (x) { return '<span style="display:inline-block;margin:2px 4px 0 0;padding:1px 7px;background:#f1f5f9;border-radius:6px">' + esc(x.word) + '</span>'; }).join('')) : '提示：中文词语用空格、逗号或换行隔开都会自动拆分逐个报读') +
              '</div>'
            : '<div style="font-size:13px;color:#475569;background:#f8fafc;border-radius:12px;padding:10px 12px;line-height:1.7">本次共 <b>' + previewList.length + '</b> 个词（开始后自动隐藏防偷看）：<br>' +
                previewList.map(function (x) { return '<span style="display:inline-block;margin:2px 6px 2px 0;padding:2px 8px;background:#fff;border:1px solid #e2e8f0;border-radius:8px;font-size:12.5px">' + esc(x.word) + (x.hint ? ' <span style="color:#64748b">(' + esc(x.hint) + ')</span>' : '') + '</span>'; }).join('') +
              '</div>') +
        '</div>' +
        '<div class="card" style="margin-top:12px">' +
          '<div style="font-size:15px;font-weight:800;margin-bottom:10px">2️⃣ 播报节奏设置（解放家长，自动念词）</div>' +
          '<div class="row" style="flex-wrap:wrap;gap:8px;margin-bottom:10px;align-items:center">' +
            '<span class="muted" style="font-size:13px">书写停顿：</span>' +
            [[5, '5秒(快)'], [8, '8秒(推荐)'], [12, '12秒(慢)'], [0, '手动下一词']].map(function (p) {
              return '<button type="button" class="btn small ' + (dictState.gapSec === p[0] ? '' : 'ghost') + '" data-dgap="' + p[0] + '">' + p[1] + '</button>';
            }).join('') +
          '</div>' +
          '<div class="row" style="flex-wrap:wrap;gap:8px;align-items:center">' +
            '<span class="muted" style="font-size:13px">每词连读：</span>' +
            [1, 2, 3].map(function (rc) {
              return '<button type="button" class="btn small ' + (dictState.repeatCnt === rc ? '' : 'ghost') + '" data-drep="' + rc + '">读 ' + rc + ' 遍</button>';
            }).join('') +
            (dictState.sub === 'english'
              ? '<label style="font-size:13px;margin-left:8px;cursor:pointer"><input type="checkbox" id="dictEnCnChk" ' + (dictState.enReadCn ? 'checked' : '') + '> 顺带报中文意思</label>'
              : '') +
          '</div>' +
          '<div style="margin-top:16px">' +
            '<button type="button" class="btn green" id="dictStartBtn" style="width:100%;height:48px;font-size:16px">🎙️ 准备好纸笔，开始 AI 报听写！</button>' +
          '</div>' +
        '</div>';
    } else if (dictState.running) {
      var pct = Math.round(((dictState.idx + 1) / Math.max(1, dictState.items.length)) * 100);
      bodyHtml =
        '<div class="card" style="text-align:center;padding:22px 16px">' +
          '<div style="font-size:13px;color:#64748b;margin-bottom:6px">第 <b>' + (dictState.idx + 1) + '</b> / ' + dictState.items.length + ' 词（进度 ' + pct + '%）</div>' +
          '<div style="height:8px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin:0 auto 18px;max-width:360px"><div style="height:100%;width:' + pct + '%;background:linear-gradient(90deg,#10b981,#2563eb)"></div></div>' +
          '<div style="min-height:90px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#f8fafc;border:2px dashed #cbd5e1;border-radius:18px;padding:18px;margin-bottom:14px">' +
            (dictState.reveal && curItem
              ? '<div style="font-size:32px;font-weight:800;color:#0f172a">' + esc(curItem.word) + '</div>' + (curItem.hint ? '<div style="font-size:14px;color:#64748b;margin-top:4px">' + esc(curItem.hint) + '</div>' : '')
              : '<div style="font-size:40px">✍️</div><div style="font-size:15px;font-weight:700;color:#334155;margin-top:6px">防偷看模式 · 请认真听写到纸上</div>') +
          '</div>' +
          '<div id="dictCdHint" style="font-size:13.5px;color:#2563eb;font-weight:700;margin-bottom:16px">' + (dictState.paused ? '⏸ 已暂停播报' : (dictState.gapSec === 0 ? '写完后点击下方「⏭ 下一个词」' : '🔊 正在播报中…')) + '</div>' +
          '<div class="row" style="justify-content:center;flex-wrap:wrap;gap:8px">' +
            '<button type="button" class="btn small" id="dictReplayBtn">🔊 重读本词</button>' +
            '<button type="button" class="btn small ghost" id="dictPauseBtn">' + (dictState.paused ? '▶️ 继续' : '⏸ 暂停') + '</button>' +
            '<button type="button" class="btn small orange" id="dictNextBtn">⏭ 下一个词</button>' +
            '<button type="button" class="btn small ghost" id="dictPeekBtn">' + (dictState.reveal ? '🙈 隐藏' : '👁 偷看答案') + '</button>' +
            '<button type="button" class="btn small red" id="dictStopBtn">⏹ 结束</button>' +
          '</div>' +
        '</div>';
    } else {
      bodyHtml =
        '<div class="card">' +
          '<div style="font-size:18px;font-weight:800;color:#059669;margin-bottom:6px">🎉 全部 ' + dictState.items.length + ' 词听写完成！（每日首完已奖 +0.08 分）</div>' +
          '<div style="font-size:13px;color:#64748b;margin-bottom:12px">对照下方标准词表自查，或直接拍照让 AI 教官一键批改你的手写听写本！</div>' +
          '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;margin-bottom:14px">' +
            dictState.items.map(function (x, i) {
              return '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;font-size:14px;font-weight:700;color:#0f172a">' + (i + 1) + '. ' + esc(x.word) + (x.hint ? '<div style="font-size:11.5px;color:#64748b;font-weight:400">' + esc(x.hint) + '</div>' : '') + '</div>';
            }).join('') +
          '</div>' +
          '<div class="row" style="flex-wrap:wrap;gap:8px">' +
            (isDesktopCam
              ? '<button type="button" class="btn green" id="dictCamAuditBtn">📸 电脑摄像头拍听写纸批改</button>'
              : '<label class="btn green" style="cursor:pointer">📸 拍听写纸 AI 自动批改<input type="file" id="dictPhotoIn" accept="image/*" capture="environment" class="hidden"></label>') +
            '<label class="btn ghost" style="cursor:pointer">🖼️ 相册选图批改<input type="file" id="dictAlbumIn" accept="image/*" class="hidden"></label>' +
            '<button type="button" class="btn ghost" id="dictResetBtn">🔄 重新听写</button>' +
          '</div>' +
          (dictState.auditResult
            ? '<div style="margin-top:14px;padding:12px 14px;border-radius:12px;background:#f0fdf4;border:1px solid #86efac;white-space:pre-wrap;font-size:13.5px;line-height:1.65;color:#14532d">' + esc(dictState.auditResult) + '</div>'
            : '') +
        '</div>';
    }

    container.innerHTML =
      '<div class="row space" style="margin-bottom:12px;flex-wrap:wrap;gap:8px">' +
        '<div><h2 style="margin:0">✍️ AI 自动报听写</h2><div class="muted" style="font-size:12.5px">独立完成语文生字词 & 英语单词听写，写完一键拍照 AI 批改</div></div>' +
        '<div class="row" style="gap:8px;flex-wrap:wrap">' +
          ((dictState.running || dictState.finished) ? '<button type="button" class="btn small" id="dictBackSetup">⬅ 返回听写页</button>' : '') +
          '<button type="button" class="btn ghost small" id="dictBackHome">⬅ 返回指挥部</button>' +
        '</div>' +
      '</div>' +
      bodyHtml;

    var backSetupBtn = document.getElementById('dictBackSetup');
    if (backSetupBtn) backSetupBtn.onclick = function () {
      clearDictTimers();
      dictState.running = false;
      dictState.finished = false;
      dictState.paused = false;
      dictState.reveal = false;
      renderDictation(container);
    };
    var backBtn = document.getElementById('dictBackHome');
    if (backBtn) backBtn.onclick = function () { clearDictTimers(); dictState.running = false; if (window.go) go('home'); };

    container.querySelectorAll('[data-dsub]').forEach(function (b) {
      b.onclick = function () { dictState.sub = b.dataset.dsub; renderDictation(container); };
    });
    container.querySelectorAll('[data-dgap]').forEach(function (b) {
      b.onclick = function () { dictState.gapSec = Number(b.dataset.dgap); renderDictation(container); };
    });
    container.querySelectorAll('[data-drep]').forEach(function (b) {
      b.onclick = function () { dictState.repeatCnt = Number(b.dataset.drep); renderDictation(container); };
    });
    var enCnChk = document.getElementById('dictEnCnChk');
    if (enCnChk) enCnChk.onchange = function () { dictState.enReadCn = !!enCnChk.checked; };
    var cTa = document.getElementById('dictCustomTa');
    if (cTa) cTa.oninput = function () {
      dictState.customText = cTa.value;
      var pv = document.getElementById('dictCustomPreview');
      if (pv) {
        var ls = buildDictItems();
        pv.innerHTML = ls.length
          ? ('✅ 已自动拆分为 <b>' + ls.length + '</b> 个词：' + ls.map(function (x) { return '<span style="display:inline-block;margin:2px 4px 0 0;padding:1px 7px;background:#f1f5f9;border-radius:6px">' + esc(x.word) + '</span>'; }).join(''))
          : '提示：中文词语用空格、逗号或换行隔开都会自动拆分逐个报读';
      }
    };
    var bindCustomFile = function (id) {
      var inp = document.getElementById(id);
      if (inp) inp.onchange = function (e) {
        var f = e.target.files && e.target.files[0];
        if (!f) return;
        var fr = new FileReader();
        fr.onload = function () { runCustomListOcr(fr.result, container); };
        fr.readAsDataURL(f);
      };
    };
    bindCustomFile('dictCustomPhotoIn');
    bindCustomFile('dictCustomAlbumIn');
    var cCam = document.getElementById('dictCustomCamBtn');
    if (cCam) cCam.onclick = function () {
      if (window.QRScan && QRScan.capturePhoto) {
        QRScan.capturePhoto(function (dataUrl) { runCustomListOcr(dataUrl, container); }, '拍摄自定义听写词表');
      } else {
        if (window.UI && UI.toast) UI.toast('请使用相册选图识别词表');
      }
    };
    var cClr = document.getElementById('dictCustomClearBtn');
    if (cClr) cClr.onclick = function () { dictState.customText = ''; renderDictation(container); };

    var startBtn = document.getElementById('dictStartBtn');
    if (startBtn) startBtn.onclick = function () {
      var list = buildDictItems();
      if (!list.length) { if (window.UI && UI.toast) UI.toast('请先输入至少 1 个听写词语！'); return; }
      dictState.items = list;
      dictState.idx = 0;
      dictState.running = true;
      dictState.paused = false;
      dictState.reveal = false;
      dictState.finished = false;
      dictState.auditResult = '';
      renderDictation(container);
      playCurrentDictStep(container);
    };

    var repBtn = document.getElementById('dictReplayBtn');
    if (repBtn) repBtn.onclick = function () { dictState.paused = false; playCurrentDictStep(container); };
    var pauseBtn = document.getElementById('dictPauseBtn');
    if (pauseBtn) pauseBtn.onclick = function () {
      dictState.paused = !dictState.paused;
      if (dictState.paused) clearDictTimers();
      renderDictation(container);
      if (!dictState.paused) playCurrentDictStep(container);
    };
    var nextBtn = document.getElementById('dictNextBtn');
    if (nextBtn) nextBtn.onclick = function () {
      clearDictTimers();
      dictState.idx++;
      dictState.reveal = false;
      dictState.paused = false;
      renderDictation(container);
      playCurrentDictStep(container);
    };
    var peekBtn = document.getElementById('dictPeekBtn');
    if (peekBtn) peekBtn.onclick = function () { dictState.reveal = !dictState.reveal; renderDictation(container); };
    var stopBtn = document.getElementById('dictStopBtn');
    if (stopBtn) stopBtn.onclick = function () { clearDictTimers(); dictState.running = false; dictState.finished = true; dictState.reveal = true; renderDictation(container); };
    var resetBtn = document.getElementById('dictResetBtn');
    if (resetBtn) resetBtn.onclick = function () { clearDictTimers(); dictState.running = false; dictState.finished = false; dictState.auditResult = ''; renderDictation(container); };

    var handleFileIn = function (inp) {
      if (!inp) return;
      inp.onchange = function (e) {
        var f = e.target.files && e.target.files[0];
        if (!f || !window.AIHelper || !AIHelper.compressImage) return;
        AIHelper.compressImage(f, 1280, 0.84).then(function (url) { runDictPhotoAudit(url, container); });
        e.target.value = '';
      };
    };
    handleFileIn(document.getElementById('dictPhotoIn'));
    handleFileIn(document.getElementById('dictAlbumIn'));
    var camBtn = document.getElementById('dictCamAuditBtn');
    if (camBtn) camBtn.onclick = function () {
      if (window.QRScan && QRScan.capturePhoto) {
        QRScan.capturePhoto(function (url) {
          if (window.UI && UI.close) UI.close();
          runDictPhotoAudit(url, container);
        }, '拍听写纸 AI 批改');
      }
    };
  }

  // ==================== 2. 🌙 睡前磨耳朵 ====================
  var bedState = {
    mode: 'english',   // 'english' | 'poem' | 'mistakes' | 'story'
    sleepMin: 15,      // 0 = 播完本轮停止, 10/15/30 分钟定时关
    playing: false,
    playlist: [],      // [{ title, text, lang, subText }]
    idx: 0,
    timer: null,
    sleepDeadline: 0,
    sleepTick: null,
    storyText: '',
    storyLoading: false
  };

  function stopBedtime() {
    bedState.playing = false;
    bedState.runToken = (bedState.runToken || 0) + 1;
    if (bedState.timer) { clearTimeout(bedState.timer); bedState.timer = null; }
    if (bedState.sleepTick) { clearInterval(bedState.sleepTick); bedState.sleepTick = null; }
    if (window.Speech && Speech.stop) Speech.stop();
  }

  function buildBedPlaylist() {
    var g = getGrade();
    if (bedState.mode === 'english') {
      var words = getEnglishWordsForUnit();
      var out = [];
      for (var i = 0; i < words.length; i++) {
        out.push({ title: words[i].word, subText: words[i].hint, text: words[i].word, lang: 'en-US', cnHint: words[i].hint });
      }
      return out;
    }
    if (bedState.mode === 'poem') {
      var ps = BEDTIME_POEMS[g] || BEDTIME_POEMS[3];
      return ps.map(function (p) {
        return { title: p.title, subText: p.text, text: p.title.replace('·', '，') + '。' + p.text + ' ' + p.note, lang: 'zh-CN' };
      });
    }
    if (bedState.mode === 'mistakes') {
      var ms = (window.Store && Store.state && Array.isArray(Store.state.mistakes)) ? Store.state.mistakes : [];
      if (!ms.length) {
        return [{ title: '错题本全清啦！', subText: '今天没有遗留错题，给你点个大大的赞！', text: '太棒了，你的错题本今天干干净净没有错题，好好睡一觉，明天继续加油！', lang: 'zh-CN' }];
      }
      return ms.slice(0, 8).map(function (m, i) {
        var ans = Array.isArray(m.a) ? m.a[0] : m.a;
        return {
          title: '错题回顾 #' + (i + 1),
          subText: m.q,
          text: '第' + (i + 1) + '道错题复习。' + String(m.q || '').replace(/[（(]\s*[）)]/g, '括号') + '。正确答案是：' + ans + '。' + (m.e || m.exp || ''),
          lang: 'zh-CN'
        };
      });
    }
    // AI 睡前故事
    if (bedState.storyText) {
      var segs = bedState.storyText.split(/[。！？\n]+/).filter(function (x) { return x.trim().length > 2; });
      return segs.map(function (s, i) {
        return { title: '✨ 今晚专属睡前故事（' + (i + 1) + '/' + segs.length + '）', subText: s.trim() + '。', text: s.trim() + '。', lang: 'zh-CN' };
      });
    }
    return [];
  }

  function awardBedtimeOnce() {
    if (window.Store && window.Points) {
      var day = Store.day();
      day.flags = day.flags || {};
      if (!day.flags.bedtimeAudioDone) {
        day.flags.bedtimeAudioDone = true;
        if (Points.award) Points.award('lessonRead', 0.05, '🌙 完成睡前磨耳朵护眼听学');
        Store.save();
      }
    }
  }

  function playNextBedTrack(container) {
    if (!bedState.playing) return;
    if (bedState.timer) { clearTimeout(bedState.timer); bedState.timer = null; }
    if (window.Speech && Speech.stop) Speech.stop();
    var myToken = (bedState.runToken = (bedState.runToken || 0) + 1);

    if (bedState.sleepDeadline > 0 && Date.now() >= bedState.sleepDeadline) {
      stopBedtime();
      awardBedtimeOnce();
      renderBedtime(container);
      return;
    }
    if (bedState.idx >= bedState.playlist.length) {
      if (bedState.sleepMin > 0 && Date.now() < bedState.sleepDeadline) {
        bedState.idx = 0; // 睡眠定时未到则柔和循环
      } else {
        stopBedtime();
        awardBedtimeOnce();
        renderBedtime(container);
        return;
      }
    }
    var item = bedState.playlist[bedState.idx];
    renderBedtime(container);
    // 提前预加载下一段音频，保证睡前磨耳朵平滑衔接无卡顿
    if (window.Speech && Speech.prefetch && bedState.playlist[bedState.idx + 1]) {
      var nxt = bedState.playlist[bedState.idx + 1];
      Speech.prefetch(nxt.text, 'stinger', nxt.lang);
      if (nxt.lang === 'en-US' && nxt.cnHint) Speech.prefetch(nxt.cnHint, 'stinger', 'zh-CN');
    }
    var advanced = false;
    var goNext = function (waitMs) {
      if (advanced || !bedState.playing || myToken !== bedState.runToken) return;
      advanced = true;
      if (bedState.timer) { clearTimeout(bedState.timer); bedState.timer = null; }
      bedState.timer = setTimeout(function () {
        if (!bedState.playing || myToken !== bedState.runToken) return;
        bedState.idx++;
        playNextBedTrack(container);
      }, waitMs || 1200);
    };
    // 充足的安全兜底定时（按每字 450ms + 8 秒余量），绝不提前打断古诗或长段落
    var maxGuard = Math.max(18000, Math.min(45000, item.text.length * 450 + 8000));
    bedState.timer = setTimeout(function () { goNext(500); }, maxGuard);

    if (window.Speech && Speech.speak) {
      Speech.speak(item.text, item.lang, 0.9, 'stinger', function () {
        if (!bedState.playing || myToken !== bedState.runToken) return;
        if (item.lang === 'en-US' && item.cnHint) {
          if (bedState.timer) { clearTimeout(bedState.timer); bedState.timer = null; }
          bedState.timer = setTimeout(function () {
            if (!bedState.playing || myToken !== bedState.runToken) return;
            bedState.timer = setTimeout(function () { goNext(500); }, 12000);
            Speech.speak(item.cnHint, 'zh-CN', 0.9, 'stinger', function () {
              goNext(1100);
            });
          }, 420);
        } else {
          goNext(1300);
        }
      });
    } else {
      goNext(2000);
    }
  }

  var FALLBACK_LONG_STORY =
    '夜幕轻轻降临，青绿色的森林披上了一层银白色的月光。小柴伙伴洗漱完，乖乖盖好暖暖的小棉被，耳朵轻轻动了动，听着窗外晚风吹过树叶发出的沙沙声。' +
    '今晚的星星格外明亮，就像有人在深蓝色的夜空里撒了一大把会眨眼睛的小珍珠。小柴忽然发现，窗台边落着一只提着微弱萤火虫灯笼的小猫头鹰。' +
    '小猫头鹰轻声说，小柴呀，云朵图书馆今晚要举办一场安静的星空故事会，想邀请今天认真学习的小朋友一起去散散步。' +
    '小柴坐上一片柔软的蒲公英云朵，慢悠悠地飘进了夜空。微风凉凉的，吹在脸上像妈妈的手一样温柔。' +
    '它们先飞过了一条会发光的银色小河，河面上倒映着弯弯的月亮，就像一把挂在水里的金色小船。小柴想起课本里写过的诗句，觉得夜晚的大自然真像一幅会呼吸的水墨画。' +
    '飞着飞着，云朵轻轻停在了一座由棉花糖般云雾搭成的小屋前。屋檐下挂着一串风铃，风一吹，就发出叮咚叮咚的轻响，让人心里一下子平静下来。' +
    '小屋里，松鼠管理员正把白天大家学过的生字词和新知识，一颗一颗擦拭得亮晶晶的，小心放进透明的玻璃星愿瓶里。' +
    '松鼠笑着告诉小柴，每一个认真思考过的白天，都会在夜里悄悄长成一颗闪亮的小星星。哪怕白天遇到过一两道不会做的难题，只要睡前轻轻回想一遍，大脑就会在梦里帮你把它们整理得井井有条。' +
    '小柴点点头，帮松鼠把最后一颗温暖的橙色小星星放进了瓶子里。星愿瓶散发出柔和的暖阳微光，照亮了整间小屋，也照得小柴眼皮微微发沉。' +
    '故事会快结束时，猫头鹰送给小柴一片带着青草香气的月光树叶，说把它放在枕头边，夜里就会梦到最美的星空草原。' +
    '小柴乘着蒲公英云朵，缓缓降落回温暖的小房间。它重新钻进软绵绵的被窝，把小手轻轻放在被子上，慢慢做了一次深呼吸。' +
    '吸气，闻到夜晚清新的微风；呼气，把一整天的疲惫都轻轻送走。窗外的月光静静守护着房间，风铃不再摇晃，整片森林都进入了甜甜的梦乡。' +
    '小柴闭上眼睛，嘴角带着安心的微笑，对自己轻轻说了一声，今天辛苦啦，晚安，好梦，明天又是充满阳光和能量的新一天。';

  function generateBedtimeStory(container) {
    bedState.storyLoading = true;
    renderBedtime(container);
    var g = getGrade();
    var childName = (window.Store && Store.state && Store.state.profile && Store.state.profile.name) ? Store.state.profile.name : '小朋友';
    var ms = (window.Store && Store.state && Array.isArray(Store.state.mistakes)) ? Store.state.mistakes.slice(0, 2) : [];
    var hint = ms.length ? ('把这两道知识温和自然地融入故事情节中：' + ms.map(function (m) { return m.q + '(答案:' + m.a + ')'; }).join('；')) : ('巧妙融入 2 个小学' + g + '年级有趣的语文、自然或生活小知识');
    var prompt = '请为小学' + g + '年级的「' + childName + '」创作一篇约 900～1000 字（朗读时长约 5 分钟）的完整睡前长故事，主角是温暖勇敢的“小柴伙伴”。' + hint + '。要求：1. 有完整的起承转合和舒缓的睡前氛围，画面感强、语气温柔治愈；2. 拆分为 18～24 个自然流畅的中文句子，每句 35～55 字左右，结尾引导孩子闭眼深呼吸安然入睡；3. 只输出纯中文故事正文，不要输出标题、序号或任何 Markdown 符号。';
    var url = (window.Store && Store.getSyncUrl && Store.getSyncUrl()) || 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/cf-sync';
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'vision', prompt: prompt, images: [] })
    }).then(function (r) { return r.json(); }).then(function (j) {
      bedState.storyLoading = false;
      if (j && j.ok && j.content && String(j.content).trim().length > 180) {
        bedState.storyText = String(j.content).replace(/[*#`]/g, '').trim();
      } else {
        bedState.storyText = FALLBACK_LONG_STORY;
      }
      bedState.playlist = buildBedPlaylist();
      bedState.idx = 0;
      bedState.playing = true;
      if (bedState.sleepMin > 0) bedState.sleepDeadline = Date.now() + bedState.sleepMin * 60000;
      playNextBedTrack(container);
    }).catch(function () {
      bedState.storyLoading = false;
      bedState.storyText = FALLBACK_LONG_STORY;
      bedState.playlist = buildBedPlaylist();
      bedState.idx = 0;
      bedState.playing = true;
      if (bedState.sleepMin > 0) bedState.sleepDeadline = Date.now() + bedState.sleepMin * 60000;
      playNextBedTrack(container);
    });
  }

  function renderBedtime(container) {
    var cur = bedState.playlist[bedState.idx];
    var remainMin = (bedState.playing && bedState.sleepDeadline > 0) ? Math.max(1, Math.ceil((bedState.sleepDeadline - Date.now()) / 60000)) : 0;

    container.innerHTML =
      '<div style="background:linear-gradient(160deg,#0f172a,#1e293b 55%,#134e4a);color:#f8fafc;border-radius:22px;padding:20px 18px;box-shadow:0 16px 36px rgba(15,23,42,.28)">' +
        '<div class="row space" style="margin-bottom:14px">' +
          '<div><h2 style="margin:0;color:#fde68a">🌙 睡前磨耳朵 · 护眼伴听</h2><div style="font-size:12.5px;color:#94a3b8;margin-top:3px">低亮度暗夜护眼模式 · 扣放床头闭眼听，定时自动关闭</div></div>' +
          '<button type="button" class="btn small ghost" id="bedBackHome" style="color:#e2e8f0;border-color:rgba(255,255,255,.25)">⬅ 返回</button>' +
        '</div>' +

        '<div class="row" style="flex-wrap:wrap;gap:8px;margin-bottom:14px">' +
          [['english', '🇬🇧 英语课本磨耳朵'], ['poem', '📜 必背古诗赏析'], ['mistakes', '💣 今日错题温柔串讲'], ['story', '✨ AI 专属睡前故事']].map(function (m) {
            var on = bedState.mode === m[0];
            return '<button type="button" class="btn small" data-bmode="' + m[0] + '" style="background:' + (on ? '#f59e0b' : 'rgba(255,255,255,.1)') + ';color:' + (on ? '#0f172a' : '#e2e8f0') + ';border:none">' + m[1] + '</button>';
          }).join('') +
        '</div>' +

        '<div style="background:rgba(15,23,42,.55);border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:18px;text-align:center;min-height:130px;display:flex;flex-direction:column;justify-content:center;margin-bottom:14px">' +
          (bedState.storyLoading
            ? '<div style="font-size:15px;color:#fde68a">✨ 正在为你编织今晚的专属睡前小故事，请稍等 5 秒…</div>'
            : (bedState.playing && cur
                ? '<div style="font-size:13px;color:#34d399;margin-bottom:6px">🎵 正在轻柔播报（' + (bedState.idx + 1) + '/' + bedState.playlist.length + '）' + (remainMin ? ' · ' + remainMin + ' 分钟后自动关机' : '') + '</div>' +
                  '<div style="font-size:20px;font-weight:800;color:#fef3c7;margin-bottom:6px">' + esc(cur.title) + '</div>' +
                  '<div style="font-size:14px;color:#cbd5e1;line-height:1.7">' + esc(cur.subText) + '</div>'
                : '<div style="font-size:34px;margin-bottom:6px">🌟</div>' +
                  '<div style="font-size:15px;font-weight:700;color:#e2e8f0">选好频道与定时，点下方「开始播放」即可闭眼入睡</div>' +
                  '<div style="font-size:12px;color:#94a3b8;margin-top:4px">每日听完一轮自动奖励 +0.05 特战积分</div>')) +
        '</div>' +

        '<div class="row" style="flex-wrap:wrap;gap:8px;margin-bottom:14px;align-items:center">' +
          '<span style="font-size:12.5px;color:#cbd5e1">⏰ 睡眠定时：</span>' +
          [[0, '播完本轮停'], [10, '10 分钟'], [15, '15 分钟'], [30, '30 分钟']].map(function (t) {
            var on = bedState.sleepMin === t[0];
            return '<button type="button" class="btn small" data-bsleep="' + t[0] + '" style="background:' + (on ? '#10b981' : 'rgba(255,255,255,.1)') + ';color:' + (on ? '#0f172a' : '#e2e8f0') + ';border:none">' + t[1] + '</button>';
          }).join('') +
        '</div>' +

        '<div class="row" style="justify-content:center;gap:10px;flex-wrap:wrap">' +
          (bedState.playing
            ? '<button type="button" class="btn" id="bedNextBtn" style="background:#334155;color:#fff">⏭ 下一段</button>' +
              '<button type="button" class="btn red" id="bedStopBtn">⏹ 停止播放</button>'
            : '<button type="button" class="btn" id="bedPlayBtn" style="background:linear-gradient(90deg,#f59e0b,#10b981);color:#0f172a;font-weight:800;min-width:200px">▶️ 开始睡前播放</button>') +
        '</div>' +
      '</div>';

    var backBtn = document.getElementById('bedBackHome');
    if (backBtn) backBtn.onclick = function () { stopBedtime(); if (window.go) go('home'); };

    container.querySelectorAll('[data-bmode]').forEach(function (b) {
      b.onclick = function () {
        stopBedtime();
        bedState.mode = b.dataset.bmode;
        bedState.idx = 0;
        renderBedtime(container);
      };
    });
    container.querySelectorAll('[data-bsleep]').forEach(function (b) {
      b.onclick = function () {
        bedState.sleepMin = Number(b.dataset.bsleep);
        if (bedState.playing && bedState.sleepMin > 0) bedState.sleepDeadline = Date.now() + bedState.sleepMin * 60000;
        else if (bedState.sleepMin === 0) bedState.sleepDeadline = 0;
        renderBedtime(container);
      };
    });
    var playBtn = document.getElementById('bedPlayBtn');
    if (playBtn) playBtn.onclick = function () {
      if (bedState.mode === 'story' && !bedState.storyText) {
        generateBedtimeStory(container);
        return;
      }
      bedState.playlist = buildBedPlaylist();
      if (!bedState.playlist.length) return;
      bedState.idx = 0;
      bedState.playing = true;
      bedState.sleepDeadline = bedState.sleepMin > 0 ? (Date.now() + bedState.sleepMin * 60000) : 0;
      playNextBedTrack(container);
    };
    var nextBtn = document.getElementById('bedNextBtn');
    if (nextBtn) nextBtn.onclick = function () {
      if (bedState.timer) { clearTimeout(bedState.timer); bedState.timer = null; }
      if (window.Speech && Speech.stop) Speech.stop();
      bedState.idx++;
      playNextBedTrack(container);
    };
    var stopBtn = document.getElementById('bedStopBtn');
    if (stopBtn) stopBtn.onclick = function () { stopBedtime(); renderBedtime(container); };
  }

  function renderBannerHtml() {
    return '<div class="card" style="margin-top:12px;background:linear-gradient(135deg,#ecfdf5,#fffbeb);border:1px solid #a7f3d0">' +
      '<div class="row space" style="flex-wrap:wrap;gap:8px">' +
        '<div>' +
          '<div style="font-size:15px;font-weight:800;color:#065f46">🎧 护眼音频伴学 · 解放家长双手</div>' +
          '<div class="muted" style="font-size:12.5px;margin-top:2px">独立完成语文/英语自动报听写（可拍照 AI 批改），睡前暗夜磨耳朵定时关</div>' +
        '</div>' +
        '<div class="row" style="gap:8px;flex-wrap:wrap">' +
          '<button type="button" class="btn small green" id="openDictationBtn">✍️ AI 报听写</button>' +
          '<button type="button" class="btn small" id="openBedtimeBtn" style="background:#1e293b;color:#fde68a">🌙 睡前磨耳朵</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  window.AudioStudy = {
    renderBannerHtml: renderBannerHtml,
    renderDictation: renderDictation,
    renderBedtime: renderBedtime,
    stopAll: function () { clearDictTimers(); stopBedtime(); }
  };
})();
