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
    if (dictState.timer) { clearTimeout(dictState.timer); dictState.timer = null; }
    if (dictState.cdTimer) { clearInterval(dictState.cdTimer); dictState.cdTimer = null; }
    if (window.Speech && Speech.stop) Speech.stop();
  }

  function buildDictItems() {
    if (dictState.sub === 'custom') {
      var raw = String(dictState.customText || '').split(/[\n,，、;；]+/);
      var arr = [];
      for (var i = 0; i < raw.length; i++) {
        var t = raw[i].trim();
        if (t) arr.push({ word: t, hint: '' });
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

  function speakDictWord(item, isEn, repIdx, onDone) {
    if (!dictState.running || dictState.paused) return;
    if (!window.Speech || !Speech.speak) {
      dictState.timer = setTimeout(function () { if (onDone) onDone(); }, 900);
      return;
    }
    var finished = false;
    var finishOnce = function (pauseMs) {
      if (finished) return;
      finished = true;
      if (dictState.timer) { clearTimeout(dictState.timer); dictState.timer = null; }
      if (!dictState.running || dictState.paused) return;
      dictState.timer = setTimeout(function () {
        dictState.timer = null;
        if (dictState.running && !dictState.paused && onDone) onDone();
      }, pauseMs || 550);
    };
    // 安全兜底（极端弱网防卡死）
    dictState.timer = setTimeout(function () { finishOnce(200); }, 10000);

    // 统一使用 0.9 清晰播报语速，确保第 2/3 遍直接命中内存缓存 0ms 瞬播无卡顿
    if (isEn) {
      Speech.speak(item.word, 'en-US', 0.9, 'stinger', function () {
        if (!dictState.running || dictState.paused) return;
        if (repIdx === 0 && dictState.enReadCn && item.hint) {
          if (dictState.timer) { clearTimeout(dictState.timer); dictState.timer = null; }
          dictState.timer = setTimeout(function () {
            if (!dictState.running || dictState.paused) return;
            dictState.timer = setTimeout(function () { finishOnce(200); }, 9000);
            Speech.speak('意思是：' + item.hint, 'zh-CN', 0.9, 'stinger', function () {
              finishOnce(650);
            });
          }, 350);
        } else {
          finishOnce(600);
        }
      });
    } else {
      Speech.speak(item.word, 'zh-CN', 0.9, 'stinger', function () {
        finishOnce(650);
      });
    }
  }

  function playCurrentDictStep(container) {
    clearDictTimers();
    if (!dictState.running || dictState.paused) return;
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
      if (!dictState.running || dictState.paused) return;
      if (repDone < dictState.repeatCnt) {
        var curRep = repDone;
        repDone++;
        speakDictWord(item, isEn, curRep, nextRep);
      } else {
        // 播完本词，开始书写停顿倒计时
        if (dictState.gapSec <= 0) return; // 手动模式等待孩子点下一词
        dictState.cdLeft = dictState.gapSec;
        updateDictCountdown();
        dictState.cdTimer = setInterval(function () {
          if (!dictState.running || dictState.paused) { clearDictTimers(); return; }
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
    nextRep();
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
            ? '<textarea id="dictCustomTa" style="width:100%;min-height:84px;border-radius:12px;border:1px solid #cbd5e1;padding:10px;font-size:14px;box-sizing:border-box" placeholder="输入或粘贴要听写的词语或英文单词，用逗号或换行隔开，例如：\n鲜艳，穿戴，五彩缤纷，apple，pencil">' + esc(dictState.customText) + '</textarea>'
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
            [2, 3].map(function (rc) {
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
      '<div class="row space" style="margin-bottom:12px">' +
        '<div><h2 style="margin:0">✍️ AI 自动报听写</h2><div class="muted" style="font-size:12.5px">独立完成语文生字词 & 英语单词听写，写完一键拍照 AI 批改</div></div>' +
        '<button type="button" class="btn ghost small" id="dictBackHome">⬅ 返回指挥部</button>' +
      '</div>' +
      bodyHtml;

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
    if (cTa) cTa.oninput = function () { dictState.customText = cTa.value; };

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
      if (advanced || !bedState.playing) return;
      advanced = true;
      if (bedState.timer) { clearTimeout(bedState.timer); bedState.timer = null; }
      bedState.timer = setTimeout(function () {
        if (!bedState.playing) return;
        bedState.idx++;
        playNextBedTrack(container);
      }, waitMs || 900);
    };
    // 安全兜底定时，防止弱网回调丢失
    var maxGuard = Math.max(8000, Math.min(28000, item.text.length * 360 + 5000));
    bedState.timer = setTimeout(function () { goNext(400); }, maxGuard);

    if (window.Speech && Speech.speak) {
      Speech.speak(item.text, item.lang, 0.9, 'stinger', function () {
        if (!bedState.playing) return;
        if (item.lang === 'en-US' && item.cnHint) {
          if (bedState.timer) { clearTimeout(bedState.timer); bedState.timer = null; }
          bedState.timer = setTimeout(function () {
            if (!bedState.playing) return;
            bedState.timer = setTimeout(function () { goNext(400); }, 10000);
            Speech.speak(item.cnHint, 'zh-CN', 0.9, 'stinger', function () {
              goNext(900);
            });
          }, 400);
        } else {
          goNext(950);
        }
      });
    } else {
      goNext(2000);
    }
  }

  function generateBedtimeStory(container) {
    bedState.storyLoading = true;
    renderBedtime(container);
    var g = getGrade();
    var ms = (window.Store && Store.state && Array.isArray(Store.state.mistakes)) ? Store.state.mistakes.slice(0, 2) : [];
    var hint = ms.length ? ('把这两道知识悄悄融入故事里：' + ms.map(function (m) { return m.q + '(答案:' + m.a + ')'; }).join('；')) : ('融入一个小学' + g + '年级有趣的语文或科学小知识');
    var prompt = '请为小学' + g + '年级的孩子创作一段 220 字左右的温暖睡前小故事，主角是可爱的“小柴伙伴”。' + hint + '。要求：语气温柔舒缓适合睡前听，纯中文段落，不要输出任何 Markdown 符号或标题。';
    var url = (window.Store && Store.getSyncUrl && Store.getSyncUrl()) || 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/cf-sync';
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'vision', prompt: prompt, images: [] })
    }).then(function (r) { return r.json(); }).then(function (j) {
      bedState.storyLoading = false;
      if (j && j.ok && j.content) {
        bedState.storyText = String(j.content).replace(/[*#`]/g, '').trim();
        bedState.playlist = buildBedPlaylist();
        bedState.idx = 0;
        bedState.playing = true;
        if (bedState.sleepMin > 0) bedState.sleepDeadline = Date.now() + bedState.sleepMin * 60000;
        playNextBedTrack(container);
      } else {
        bedState.storyText = '夜晚的森林静悄悄的，小柴伙伴盖好暖暖的小被子，看着窗外的星星。它轻轻数着今天学到的新本领，觉得自己又勇敢又聪明。晚安啦，愿你今夜做个甜甜的好梦！';
        renderBedtime(container);
      }
    }).catch(function () {
      bedState.storyLoading = false;
      bedState.storyText = '夜晚的星空闪闪发亮，小柴伙伴趴在柔软的小枕头上，回顾着今天认真学习的点点滴滴，嘴角露出了微笑。晚安，明天见！';
      renderBedtime(container);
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
