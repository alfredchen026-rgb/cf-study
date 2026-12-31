/*
 * 内测专属：自动异常静默上报 + 语音/文字提意见与需求入口（仅内测阶段开放）
 * 正式收费版上线前，只需将 BETA_FEEDBACK_ENABLED 改为 false 即可一键隐藏入口！
 * 100% 兼容华为 MatePad / 安卓 / iPad 4 (iOS 10.3.4) / 电脑浏览器
 */
(function () {
  var BETA_FEEDBACK_ENABLED = true;
  var APP_VER = 'v2.0.71';
  var CLOUDBASE_URL = 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/cf-sync';
  var errCache = {};

  function getApiUrl() {
    try {
      if (window.Store && Store.getSyncUrl && Store.getSyncUrl()) return Store.getSyncUrl();
    } catch (e) {}
    return CLOUDBASE_URL;
  }

  function detectRole() {
    return /admin\.html/i.test(location.pathname || '') || document.getElementById('adminApp') ? 'parent' : 'student';
  }

  function collectMeta() {
    var role = detectRole();
    var grade = '';
    var fam = '';
    var route = (location.hash || '').replace(/^#/, '') || (role === 'parent' ? 'admin' : 'home');
    try {
      if (window.Course && Course.gradeLabel) grade = Course.gradeLabel();
      if (window.Store && Store.getFamilyCode) fam = Store.getFamilyCode() || '';
    } catch (e) {}
    var ua = (navigator.userAgent || '').slice(0, 110);
    return { role: role, version: APP_VER, route: route, grade: grade, familyCode: fam, device: ua };
  }

  function postReport(payload, cb) {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', getApiUrl(), true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.timeout = 20000;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        var res = null;
        try { res = JSON.parse(xhr.responseText || '{}'); } catch (e) {}
        if (cb) cb(xhr.status >= 200 && xhr.status < 300 && res && res.ok, res);
      };
      xhr.onerror = function () { if (cb) cb(false, null); };
      xhr.ontimeout = function () { if (cb) cb(false, null); };
      xhr.send(JSON.stringify(payload));
    } catch (e) {
      if (cb) cb(false, null);
    }
  }

  // ===== 1. 全局异常静默自动上报（30秒防抖去重，绝不打扰用户） =====
  function reportAutoErr(msg, stack) {
    if (!BETA_FEEDBACK_ENABLED) return;
    var clean = String(msg || '').trim();
    if (!clean || /ResizeObserver|Script error\.?$/i.test(clean)) return;
    var key = clean.slice(0, 80);
    var now = Date.now();
    if (errCache[key] && now - errCache[key] < 30000) return;
    errCache[key] = now;
    var meta = collectMeta();
    postReport({
      action: 'beta_report',
      kind: 'auto_err',
      text: clean.slice(0, 300),
      context: String(stack || '').slice(0, 380),
      role: meta.role,
      version: meta.version,
      route: meta.route,
      grade: meta.grade,
      device: meta.device,
      familyCode: meta.familyCode
    });
  }

  window.addEventListener('error', function (ev) {
    if (!ev) return;
    var msg = ev.message || (ev.error && ev.error.message) || '';
    var st = (ev.error && ev.error.stack) || ((ev.filename || '') + ':' + (ev.lineno || 0));
    reportAutoErr(msg, st);
  });

  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev && ev.reason;
    var msg = r ? (r.message || String(r)) : 'Unhandled Promise Rejection';
    var st = (r && r.stack) || '';
    reportAutoErr('[Promise] ' + msg, st);
  });

  if (!BETA_FEEDBACK_ENABLED) return;

  // ===== 2. 内测专用悬浮入口：语音 + 文字提意见/需求 =====
  function injectStyle() {
    if (document.getElementById('betaFbStyle')) return;
    var st = document.createElement('style');
    st.id = 'betaFbStyle';
    st.textContent =
      '#betaFbFab{position:fixed;right:12px;bottom:76px;z-index:960;height:36px;padding:0 12px;border-radius:999px;border:1px solid rgba(37,99,235,.28);background:rgba(255,255,255,.94);color:#1d4ed8;font-size:12.5px;font-weight:700;box-shadow:0 4px 14px rgba(15,23,42,.14);cursor:pointer;display:flex;align-items:center;gap:5px;-webkit-tap-highlight-color:transparent}' +
      '#betaFbFab:active{transform:scale(.96)}' +
      '#betaFbMask{position:fixed;left:0;top:0;right:0;bottom:0;z-index:9990;background:rgba(15,23,42,.56);display:flex;align-items:center;justify-content:center;padding:14px}' +
      '#betaFbBox{width:100%;max-width:440px;background:#fff;border-radius:20px;padding:18px;box-shadow:0 20px 44px rgba(15,23,42,.24);color:#0f172a;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;max-height:88vh;overflow-y:auto}' +
      '.bfb-kinds{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 12px}' +
      '.bfb-k{flex:1;min-width:92px;height:36px;border-radius:11px;border:1px solid #cbd5e1;background:#f8fafc;color:#334155;font-size:12.5px;font-weight:600;cursor:pointer}' +
      '.bfb-k.on{background:#2563eb;color:#fff;border-color:#2563eb}' +
      '.bfb-ta{width:100%;box-sizing:border-box;min-height:96px;border-radius:13px;border:1px solid #cbd5e1;padding:10px 12px;font-size:14px;line-height:1.55;resize:vertical;font-family:inherit;outline:none}' +
      '.bfb-ta:focus{border-color:#2563eb}' +
      '.bfb-voice-row{display:flex;align-items:center;gap:8px;margin:10px 0;flex-wrap:wrap}' +
      '.bfb-vbtn{height:40px;padding:0 14px;border-radius:12px;border:none;background:#eff6ff;color:#1d4ed8;font-size:13px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:6px}' +
      '.bfb-vbtn.rec{background:#dc2626;color:#fff}' +
      '.bfb-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}' +
      '.bfb-btn{height:40px;padding:0 16px;border-radius:12px;border:none;font-size:13.5px;font-weight:700;cursor:pointer}' +
      '.bfb-btn.sub{background:#2563eb;color:#fff}' +
      '.bfb-btn.can{background:#f1f5f9;color:#475569}';
    document.head.appendChild(st);
  }

  function openFeedbackModal() {
    if (document.getElementById('betaFbMask')) return;
    var selKind = 'feature';
    var audioB64 = '';
    var audioMime = '';
    var audioUrl = '';
    var isRecording = false;
    var recObj = null;
    var recChunks = [];
    var recStream = null;
    var srObj = null;

    var mask = document.createElement('div');
    mask.id = 'betaFbMask';
    mask.innerHTML =
      '<div id="betaFbBox">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px">' +
          '<div style="font-size:16px;font-weight:800">💬 内测意见与需求箱</div>' +
          '<span style="font-size:11px;padding:2px 8px;border-radius:999px;background:#fef3c7;color:#b45309;font-weight:700">仅内测开放</span>' +
        '</div>' +
        '<div style="font-size:12px;color:#64748b;margin-top:4px">支持语音说话或打字，提交后直达云端，开发者汇总确认后迭代优化！</div>' +
        '<div class="bfb-kinds">' +
          '<button type="button" class="bfb-k on" data-bfk="feature">💡 提需求/建议</button>' +
          '<button type="button" class="bfb-k" data-bfk="bug">🐛 报问题/Bug</button>' +
          '<button type="button" class="bfb-k" data-bfk="question">📚 题目有误</button>' +
        '</div>' +
        '<textarea id="bfbText" class="bfb-ta" placeholder="可以直接打字，或点下方「🎙 语音说话」口述你的意见或新需求…"></textarea>' +
        '<div class="bfb-voice-row">' +
          '<button type="button" id="bfbVoiceBtn" class="bfb-vbtn">🎙 点击语音说话</button>' +
          '<button type="button" id="bfbPlayBtn" class="bfb-vbtn" style="display:none;background:#ecfdf5;color:#047857">▶️ 试听语音</button>' +
          '<span id="bfbVoiceTip" style="font-size:12px;color:#64748b"></span>' +
        '</div>' +
        '<div id="bfbStatus" style="font-size:12.5px;min-height:18px;color:#059669"></div>' +
        '<div class="bfb-foot">' +
          '<button type="button" id="bfbCancel" class="bfb-btn can">取消</button>' +
          '<button type="button" id="bfbSubmit" class="bfb-btn sub">🚀 提交到云端</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(mask);

    function cleanupVoice() {
      isRecording = false;
      if (srObj) { try { srObj.stop(); } catch (e) {} srObj = null; }
      if (recObj && recObj.state === 'recording') { try { recObj.stop(); } catch (e) {} }
      if (recStream) { try { recStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} recStream = null; }
    }
    function closeModal() {
      cleanupVoice();
      if (mask.parentNode) mask.parentNode.removeChild(mask);
    }

    mask.onclick = function (e) { if (e.target === mask) closeModal(); };
    document.getElementById('bfbCancel').onclick = closeModal;

    var kBtns = mask.querySelectorAll('[data-bfk]');
    for (var i = 0; i < kBtns.length; i++) {
      kBtns[i].onclick = function () {
        selKind = this.getAttribute('data-bfk');
        for (var j = 0; j < kBtns.length; j++) kBtns[j].classList.toggle('on', kBtns[j] === this);
      };
    }

    var vBtn = document.getElementById('bfbVoiceBtn');
    var pBtn = document.getElementById('bfbPlayBtn');
    var vTip = document.getElementById('bfbVoiceTip');
    var ta = document.getElementById('bfbText');
    var stEl = document.getElementById('bfbStatus');

    pBtn.onclick = function () {
      if (audioUrl) { try { new Audio(audioUrl).play(); } catch (e) {} }
    };

    vBtn.onclick = function () {
      if (isRecording) {
        cleanupVoice();
        vBtn.classList.remove('rec');
        vBtn.textContent = '🎙 点击语音说话';
        return;
      }
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SR) {
        try {
          srObj = new SR();
          srObj.lang = 'zh-CN';
          srObj.interimResults = false;
          srObj.maxAlternatives = 1;
          isRecording = true;
          vBtn.classList.add('rec');
          vBtn.textContent = '⏹ 正在听，点此结束';
          vTip.textContent = '请直接说中文…';
          srObj.onresult = function (ev) {
            var resTxt = ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript;
            if (resTxt) ta.value = (ta.value ? ta.value + ' ' : '') + resTxt;
            vTip.textContent = '✅ 已转为文字，可直接提交或补充';
          };
          srObj.onerror = function () { vTip.textContent = '语音识别未成功，可重试或直接打字'; };
          srObj.onend = function () {
            isRecording = false;
            vBtn.classList.remove('rec');
            vBtn.textContent = '🎙 点击语音说话';
          };
          srObj.start();
          return;
        } catch (e) {}
      }
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder) {
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
          recStream = stream;
          recChunks = [];
          recObj = new MediaRecorder(stream);
          recObj.ondataavailable = function (ev) { if (ev.data && ev.data.size > 0) recChunks.push(ev.data); };
          recObj.onstop = function () {
            var mime = recObj.mimeType || 'audio/webm';
            var blob = new Blob(recChunks, { type: mime });
            audioMime = mime;
            audioUrl = URL.createObjectURL(blob);
            var reader = new FileReader();
            reader.onloadend = function () {
              audioB64 = String(reader.result || '');
              pBtn.style.display = 'inline-flex';
              vTip.textContent = '✅ 语音已录好，提交时自动转文字！';
            };
            reader.readAsDataURL(blob);
            if (recStream) { try { recStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} recStream = null; }
          };
          isRecording = true;
          vBtn.classList.add('rec');
          vBtn.textContent = '⏹ 录音中，点此完成';
          vTip.textContent = '请对着麦克风说话（最长 60 秒）…';
          recObj.start();
          setTimeout(function () {
            if (isRecording && recObj && recObj.state === 'recording') {
              recObj.stop();
              isRecording = false;
              vBtn.classList.remove('rec');
              vBtn.textContent = '🎙 重新录音';
            }
          }, 60000);
        }).catch(function () {
          vTip.textContent = '请允许麦克风权限，或使用输入法自带 🎙 语音输入';
        });
      } else {
        vTip.textContent = '当前设备请点输入框，使用键盘自带 🎙 语音听写键';
        ta.focus();
      }
    };

    document.getElementById('bfbSubmit').onclick = function () {
      var btn = this;
      var txt = (ta.value || '').trim();
      if (!txt && !audioB64) {
        stEl.style.color = '#dc2626';
        stEl.textContent = '请先输入文字或录制一段语音哦！';
        return;
      }
      cleanupVoice();
      btn.disabled = true;
      btn.textContent = '提交中…';
      stEl.style.color = '#2563eb';
      stEl.textContent = audioB64 ? '正在上传语音并智能转写文字…' : '正在提交到云端…';
      var meta = collectMeta();
      var qStemEl = document.querySelector('.q-stem, .mono-qtext');
      var ctx = qStemEl ? ('当前题目：' + (qStemEl.textContent || '').trim().slice(0, 160)) : '';
      postReport({
        action: 'beta_report',
        kind: selKind,
        text: txt,
        audioB64: audioB64 || undefined,
        audioMime: audioMime || undefined,
        role: meta.role,
        version: meta.version,
        route: meta.route,
        grade: meta.grade,
        device: meta.device,
        familyCode: meta.familyCode,
        context: ctx
      }, function (ok, res) {
        btn.disabled = false;
        btn.textContent = '🚀 提交到云端';
        if (ok) {
          stEl.style.color = '#059669';
          stEl.textContent = '✅ 收到啦！' + (res && res.transcript ? ('（已识别语音：' + res.transcript.slice(0, 40) + '）') : '已同步给开发者评估处理！');
          setTimeout(closeModal, 1400);
        } else {
          stEl.style.color = '#dc2626';
          stEl.textContent = '⚠️ 提交失败，请检查网络后重试';
        }
      });
    };
  }

  function mountFab() {
    if (document.getElementById('betaFbFab')) return;
    injectStyle();
    var fab = document.createElement('button');
    fab.type = 'button';
    fab.id = 'betaFbFab';
    fab.textContent = '💬 提意见';
    fab.onclick = openFeedbackModal;
    document.body.appendChild(fab);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountFab);
  else setTimeout(mountFab, 300);

  window.BetaFeedback = {
    enabled: BETA_FEEDBACK_ENABLED,
    open: openFeedbackModal,
    reportAutoErr: reportAutoErr
  };
})();
