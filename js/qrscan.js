/* 离线二维码扫码绑定模块：支持实时摄像头扫码（安卓/现代iOS）+ 拍照/相册识码（兼容老款iPad 4） */
(function () {
  var activeStream = null;
  var scanTimer = null;

  function stopCamera() {
    if (scanTimer) { clearInterval(scanTimer); scanTimer = null; }
    if (activeStream) {
      try {
        activeStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
      } catch (e) {}
      activeStream = null;
    }
  }

  function extractFamilyCode(raw) {
    if (!raw) return '';
    var txt = String(raw).trim();
    var m = txt.match(/family=([0-9]{4,8})/i);
    if (m) return m[1];
    var m2 = txt.match(/\b([0-9]{6})\b/);
    if (m2) return m2[1];
    return '';
  }

  function decodeCanvas(canvas) {
    if (!window.jsQR) return '';
    try {
      var ctx = canvas.getContext('2d');
      var imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      var res = window.jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: 'attemptBoth' });
      return res && res.data ? res.data : '';
    } catch (e) {
      return '';
    }
  }

  function decodeImageFile(file, cb) {
    if (!file) return cb('');
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var maxSide = 1000;
        var w = img.width, h = img.height;
        if (w > maxSide || h > maxSide) {
          var ratio = Math.min(maxSide / w, maxSide / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        var c = document.createElement('canvas');
        c.width = w; c.height = h;
        var ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        cb(decodeCanvas(c));
      };
      img.onerror = function () { cb(''); };
      img.src = reader.result;
    };
    reader.onerror = function () { cb(''); };
    reader.readAsDataURL(file);
  }

  function requestCameraStream(preferRear) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return Promise.reject(new Error('no_getUserMedia'));
    }
    var primary = preferRear
      ? { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }
      : { video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false };
    return navigator.mediaDevices.getUserMedia(primary).catch(function () {
      return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    });
  }

  function open(onSuccess, title) {
    stopCamera();
    var hasLiveCam = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    UI.modal(
      '<h3 style="margin-top:0">📷 ' + (title || '扫描家庭二维码') + '</h3>' +
      (hasLiveCam
        ? '<div id="qrCamWrap" style="position:relative;width:100%;max-width:280px;height:260px;margin:0 auto 10px;border-radius:14px;overflow:hidden;background:#0f172a">' +
          '<video id="qrVideo" playsinline muted autoplay style="width:100%;height:100%;object-fit:cover;display:block"></video>' +
          '<div style="position:absolute;top:16%;left:16%;right:16%;bottom:16%;border:2px solid #38bdf8;border-radius:12px;box-shadow:0 0 0 9999px rgba(15,23,42,.38);pointer-events:none"></div>' +
          '</div>'
        : '') +
      '<div id="qrTip" style="font-size:12.5px;color:#64748b;text-align:center;margin-bottom:12px">' +
      (hasLiveCam ? '请将摄像头对准家长端显示的家庭二维码' : '请点击下方按钮拍摄或选择家长端的家庭二维码照片') +
      '</div>' +
      '<div style="display:flex;justify-content:center;flex-wrap:wrap;margin-bottom:12px">' +
        '<label class="btn small" style="cursor:pointer;margin:4px">📸 拍照识码<input type="file" id="qrCamFile" accept="image/*" capture="environment" class="hidden"></label>' +
        '<label class="btn ghost small" style="cursor:pointer;margin:4px">🖼️ 相册选二维码<input type="file" id="qrAlbumFile" accept="image/*" class="hidden"></label>' +
      '</div>' +
      '<div style="text-align:right"><button type="button" class="btn ghost small" id="qrCloseBtn">取消</button></div>'
    );

    var closeAll = function () {
      stopCamera();
      UI.close();
    };
    var closeBtn = document.getElementById('qrCloseBtn');
    if (closeBtn) closeBtn.onclick = closeAll;

    var handleDecoded = function (raw) {
      var code = extractFamilyCode(raw);
      if (!code) {
        var tip = document.getElementById('qrTip');
        if (tip) tip.textContent = '⚠️ 未识别到有效的家庭二维码，请对准二维码重试';
        return false;
      }
      closeAll();
      if (onSuccess) onSuccess(code);
      return true;
    };

    var bindFile = function (id) {
      var inp = document.getElementById(id);
      if (!inp) return;
      inp.onchange = function (e) {
        var f = e.target.files && e.target.files[0];
        if (!f) return;
        var tip = document.getElementById('qrTip');
        if (tip) tip.textContent = '🔍 正在识别二维码…';
        decodeImageFile(f, function (raw) {
          if (!handleDecoded(raw)) {
            if (tip) tip.textContent = '❌ 没能识别出二维码，请拍正拍清晰后重试';
          }
        });
        e.target.value = '';
      };
    };
    bindFile('qrCamFile');
    bindFile('qrAlbumFile');

    if (hasLiveCam) {
      var video = document.getElementById('qrVideo');
      var canvas = document.createElement('canvas');
      requestCameraStream(true)
        .then(function (stream) {
          if (!document.getElementById('qrVideo')) {
            stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
            return;
          }
          activeStream = stream;
          video.srcObject = stream;
          video.play().catch(function () {});
          scanTimer = setInterval(function () {
            if (!document.getElementById('qrVideo')) { stopCamera(); return; }
            if (video.readyState < 2 || !video.videoWidth) return;
            var w = Math.min(640, video.videoWidth);
            var h = Math.round(video.videoHeight * (w / video.videoWidth));
            canvas.width = w; canvas.height = h;
            canvas.getContext('2d').drawImage(video, 0, 0, w, h);
            var raw = decodeCanvas(canvas);
            if (raw) handleDecoded(raw);
          }, 260);
        })
        .catch(function () {
          var wrap = document.getElementById('qrCamWrap');
          if (wrap) wrap.style.display = 'none';
          var tip = document.getElementById('qrTip');
          if (tip) tip.textContent = '摄像头未授权或不可用，请点击下方「📸 拍照识码」或「🖼️ 相册选二维码」';
        });
    }
  }

  // 笔记本电脑 / 平板实时摄像头拍作业（支持连续拍正反面多张，自动降级兼容前置摄像头）
  function capturePhoto(onCaptured, title) {
    stopCamera();
    var shotCount = 0;
    UI.modal(
      '<h3 style="margin-top:0">📸 ' + (title || '电脑摄像头拍作业') + '</h3>' +
      '<div id="camCapWrap" style="position:relative;width:100%;max-width:480px;height:310px;margin:0 auto 10px;border-radius:14px;overflow:hidden;background:#0f172a">' +
        '<video id="camCapVideo" playsinline muted autoplay style="width:100%;height:100%;object-fit:contain;display:block"></video>' +
      '</div>' +
      '<div id="camCapTip" style="font-size:12.5px;color:#64748b;text-align:center;margin-bottom:12px">正在启动摄像头…请把作业本对准镜头，光线充足更清晰</div>' +
      '<div style="display:flex;justify-content:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">' +
        '<button type="button" class="btn green" id="camSnapBtn" disabled>📸 咔嚓拍一张</button>' +
        '<button type="button" class="btn ghost" id="camDoneBtn">✅ 拍好了，关闭</button>' +
      '</div>'
    );
    var closeAll = function () { stopCamera(); UI.close(); };
    var doneBtn = document.getElementById('camDoneBtn');
    if (doneBtn) doneBtn.onclick = closeAll;
    var snapBtn = document.getElementById('camSnapBtn');
    var tipEl = document.getElementById('camCapTip');
    var video = document.getElementById('camCapVideo');

    requestCameraStream(true).then(function (stream) {
      if (!document.getElementById('camCapVideo')) {
        stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
        return;
      }
      activeStream = stream;
      video.srcObject = stream;
      video.play().catch(function () {});
      if (snapBtn) snapBtn.disabled = false;
      if (tipEl) tipEl.textContent = '✅ 摄像头已就绪！把作业本正对镜头，点击「📸 咔嚓拍一张」（支持连拍多页）';
    }).catch(function () {
      if (tipEl) tipEl.textContent = '⚠️ 无法打开摄像头（请检查浏览器地址栏是否允许摄像头权限，或改用「本地选图」）';
    });

    if (snapBtn) {
      snapBtn.onclick = function () {
        if (!video || !video.videoWidth) return;
        var maxSide = 1280;
        var w = video.videoWidth, h = video.videoHeight;
        if (w > maxSide || h > maxSide) {
          var r = Math.min(maxSide / w, maxSide / h);
          w = Math.round(w * r); h = Math.round(h * r);
        }
        var c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(video, 0, 0, w, h);
        var dataUrl = c.toDataURL('image/jpeg', 0.85);
        shotCount++;
        if (onCaptured) onCaptured(dataUrl);
        if (tipEl) tipEl.textContent = '🎉 已成功拍摄第 ' + shotCount + ' 张！可继续拍下一页，或点「✅ 拍好了，关闭」去一键审核';
      };
    }
  }

  window.QRScan = { open: open, capturePhoto: capturePhoto, stop: stopCamera, extractFamilyCode: extractFamilyCode };
})();
