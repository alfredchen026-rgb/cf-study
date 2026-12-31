/* 语音：标准真人英语发音（有道标准美音/英音，零中式口音）+ 中文朗读 + 本地录音回放 */
(function () {
  const synth = window.speechSynthesis;
  let voices = [];
  function loadVoices() { voices = synth ? synth.getVoices() : []; }
  if (synth) { loadVoices(); synth.onvoiceschanged = loadVoices; }

  function voiceFor(lang) {
    if (lang.startsWith('en')) {
      for (const p of ['en-US', 'en-GB', 'en']) {
        const v = voices.find(v => v.lang && v.lang.replace('_', '-').startsWith(p));
        if (v) return v;
      }
      return null;
    }
    // 中文优先选择柔和自然的女声（如晓晓/晓伊/瑶瑶/婷婷）
    const zhVoices = voices.filter(v => v.lang && v.lang.replace('_', '-').startsWith('zh'));
    const softFemale = zhVoices.find(v => /Xiaoxiao|Xiaoyi|Yaoyao|Yunxi|Ting-Ting|Meijia|Sin-ji|Female|女/i.test(v.name));
    return softFemale || zhVoices[0] || null;
  }

  let activeRec = null;
  let activeAudio = null;
  let activeWatchdog = null;
  let playToken = 0;
  let mediaRecorder = null;
  let mediaStream = null;
  let audioChunks = [];
  let lastAudioUrl = null;
  let accent = localStorage.getItem('tbxx_en_accent') || 'us'; // 'us' (type=2) | 'uk' (type=1)
  let ttsCtx = null;
  let activeSource = null;
  let activeXhr = null;
  let lastAudioEndAt = 0;
  const ttsBufferCache = new Map();

  function unlockAudioCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ttsCtx) {
      try { ttsCtx = new AC(); } catch (e) { return null; }
    }
    try {
      if (ttsCtx.state === 'suspended' && ttsCtx.resume) ttsCtx.resume();
      const silent = ttsCtx.createBuffer(1, 1, 22050);
      const src = ttsCtx.createBufferSource();
      src.buffer = silent;
      src.connect(ttsCtx.destination);
      src.start(0);
    } catch (e) {}
    return ttsCtx;
  }

  function setEngineBadge(engine) {
    Speech.lastEngine = engine;
    if (typeof window.onSpeechEngineChange === 'function') {
      try { window.onSpeechEngineChange(engine); } catch (e) {}
    }
  }

  const sfxBufCache = new Map();
  /** 播放真实录制的 GTI 对讲机接通/挂断音效（WebAudio 解码缓存，强制走同源防 CDN 无 CORS 拦截，100% 兼容 iPad 4） */
  function playRealSfx(ctx, url, onReadyStart) {
    if (!ctx) { if (onReadyStart) onReadyStart(0); return; }
    let resolvedUrl = url;
    if ((location.protocol === 'http:' || location.protocol === 'https:') && !/^https?:\/\//i.test(url)) {
      resolvedUrl = location.origin + location.pathname.replace(/[^/]*$/, '') + url.replace(/^\.?\//, '');
    }
    const trigger = (buf) => {
      try {
        if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
        const s = ctx.createBufferSource();
        s.buffer = buf;
        const g = ctx.createGain();
        g.gain.value = 1.1;
        s.connect(g);
        g.connect(ctx.destination);
        s.start(0);
        if (onReadyStart) onReadyStart(Math.min(0.45, buf.duration || 0.34));
      } catch (e) {
        if (onReadyStart) onReadyStart(0);
      }
    };
    if (sfxBufCache.has(resolvedUrl)) return trigger(sfxBufCache.get(resolvedUrl));
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', resolvedUrl, true);
      xhr.responseType = 'arraybuffer';
      xhr.timeout = 4000;
      xhr.onload = () => {
        if (xhr.status === 200 && xhr.response && xhr.response.byteLength > 200) {
          try {
            ctx.decodeAudioData(xhr.response.slice(0), (ab) => {
              sfxBufCache.set(resolvedUrl, ab);
              trigger(ab);
            }, () => { if (onReadyStart) onReadyStart(0); });
          } catch (e) { if (onReadyStart) onReadyStart(0); }
        } else {
          if (onReadyStart) onReadyStart(0);
        }
      };
      xhr.onerror = xhr.ontimeout = () => { if (onReadyStart) onReadyStart(0); };
      xhr.send();
    } catch (e) {
      if (onReadyStart) onReadyStart(0);
    }
  }

  /** 用 XHR(arraybuffer) + WebAudio(decodeAudioData 回调版) 播放腾讯云微软/GTI原声语音：
   *  100% 兼容老款 iPad 4 (iOS 10.3.4)，支持 radioOpts = { enabled, first, last } 播放真实 GTI 开麦/挂断音效！ */
  function playCloudTtsWebAudio(url, rate, token, onStart, onDone, onFail, radioOpts) {
    const ctx = ttsCtx || unlockAudioCtx();
    if (!ctx) return onFail('no_ctx');

    const startBuf = (audioBuf) => {
      if (token !== playToken) return;
      try {
        if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
        const isRadio = !!(radioOpts && radioOpts.enabled);
        const launchVoice = (delaySec) => {
          if (token !== playToken) return;
          const src = ctx.createBufferSource();
          src.buffer = audioBuf;
          if (rate && rate < 0.95) {
            try { src.playbackRate.value = rate; } catch (e) {}
          }
          src.connect(ctx.destination);
          activeSource = src;
          src.onended = () => {
            lastAudioEndAt = Date.now();
            if (activeSource === src) activeSource = null;
            if (isRadio && radioOpts.last && token === playToken) {
              playRealSfx(ctx, 'assets/sfx/gti_close.m4a');
            }
            if (token === playToken && onDone) onDone();
          };
          setEngineBadge('ms');
          if (onStart) onStart();
          const wakeupLead = (delaySec <= 0 && (Date.now() - lastAudioEndAt > 2500)) ? 0.22 : 0;
          const startAt = (delaySec > 0 ? ctx.currentTime + delaySec : (wakeupLead > 0 ? ctx.currentTime + wakeupLead : 0));
          src.start(startAt);
        };
        if (isRadio && radioOpts.first) {
          playRealSfx(ctx, 'assets/sfx/gti_open.m4a', (dur) => launchVoice(dur > 0 ? Math.max(0.05, dur - 0.04) : 0));
        } else {
          launchVoice(0);
        }
      } catch (e) {
        onFail('start');
      }
    };

    if (ttsBufferCache.has(url)) {
      return startBuf(ttsBufferCache.get(url));
    }

    const attemptLoad = (retryLeft) => {
      if (token !== playToken) return;
      try {
        const xhr = new XMLHttpRequest();
        activeXhr = xhr;
        xhr.open('GET', url, true);
        xhr.responseType = 'arraybuffer';
        xhr.timeout = 10000;
        const handleErr = (code) => {
          if (activeXhr === xhr) activeXhr = null;
          if (token !== playToken) return;
          if (retryLeft > 0) {
            setTimeout(() => attemptLoad(retryLeft - 1), 350);
          } else {
            onFail(code);
          }
        };
        xhr.onload = () => {
          if (activeXhr === xhr) activeXhr = null;
          if (token !== playToken) return;
          if (xhr.status !== 200 || !xhr.response || xhr.response.byteLength < 300) {
            return handleErr('http_' + xhr.status);
          }
          try {
            ctx.decodeAudioData(
              xhr.response.slice(0),
              (audioBuf) => {
                if (token !== playToken) return;
                if (ttsBufferCache.size >= 60) ttsBufferCache.delete(ttsBufferCache.keys().next().value);
                ttsBufferCache.set(url, audioBuf);
                startBuf(audioBuf);
              },
              () => handleErr('decode')
            );
          } catch (e) {
            handleErr('decode_ex');
          }
        };
        xhr.onerror = () => handleErr('xhr_err');
        xhr.ontimeout = () => handleErr('timeout');
        xhr.send();
      } catch (e) {
        onFail('send_ex');
      }
    };
    attemptLoad(1);
  }

  function stripEmojiSafe(str) {
    return String(str || '')
      .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '')
      .replace(/[\uD800-\uDFFF\u2600-\u27BF\uFE0F]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function clearWatchdog() {
    if (activeWatchdog) { clearTimeout(activeWatchdog); activeWatchdog = null; }
  }
  function playChunksOnAudio(audio, urlsList, rate, token, onAllFail, onComplete, isRadio) {
    let idx = 0;
    const playStep = (altIdx) => {
      if (token !== playToken || idx >= urlsList.length) return;
      clearWatchdog();
      const candidates = urlsList[idx];
      const url = candidates[altIdx];
      if (!url) {
        if (onAllFail) onAllFail(idx);
        return;
      }
      let settled = false;
      const markAlive = () => {
        if (token !== playToken) return;
        settled = true;
        clearWatchdog();
        if (rate && rate < 0.95) { try { audio.playbackRate = rate; } catch (e) {} }
      };
      const failNext = () => {
        if (settled || token !== playToken) return;
        settled = true;
        clearWatchdog();
        if (altIdx + 1 < candidates.length) {
          playStep(altIdx + 1);
        } else if (onAllFail) {
          onAllFail(idx);
        }
      };
      audio.onplaying = markAlive;
      audio.ontimeupdate = () => { if (!settled && audio.currentTime > 0) markAlive(); };
      audio.onloadedmetadata = () => { if (rate && rate < 0.95) { try { audio.playbackRate = rate; } catch (e) {} } };
      audio.onended = () => {
        clearWatchdog();
        if (token !== playToken) return;
        idx++;
        if (idx < urlsList.length) playStep(0);
        else if (typeof onComplete === 'function') onComplete();
      };
      audio.onerror = failNext;
      // 云端微软神经语音（cf-sync?action=tts）走 XHR(arraybuffer) + WebAudio(decodeAudioData 回调版)，
      // 100% 兼容 iOS 10.3.4 Safari，彻底绕过腾讯云 Content-Disposition: attachment 与 AVPlayer Range 拦截！
      if (url.indexOf('action=tts') !== -1) {
        activeWatchdog = setTimeout(() => failNext(), 16000);
        playCloudTtsWebAudio(
          url,
          rate,
          token,
          () => {
            // 关键：微软真人语音一开播立刻取消看门狗并标记 settled，杜绝长句子播到 9.5 秒时兜底声音插嘴重叠！
            markAlive();
          },
          () => {
            clearWatchdog();
            if (token !== playToken) return;
            idx++;
            if (idx < urlsList.length) playStep(0);
            else if (typeof onComplete === 'function') onComplete();
          },
          (reason) => {
            setEngineBadge('fallback:' + reason);
            failNext();
          },
          isRadio ? { enabled: true, first: idx === 0, last: idx === urlsList.length - 1 } : null
        );
        return;
      }
      setEngineBadge('fallback');
      // 5.5 秒防卡死看门狗（兼顾老 iPad TLS 建连），超时自动切换备用源
      activeWatchdog = setTimeout(failNext, 5500);
      try {
        audio.src = url;
        const p = audio.play();
        if (p && p.catch) p.catch(failNext);
      } catch (e) {
        failNext();
      }
    };
    playStep(0);
  }

  function speakSystem(text, lang, rate, token, onComplete) {
    let doneCalled = false;
    const finish = () => {
      if (doneCalled) return;
      doneCalled = true;
      if (typeof onComplete === 'function' && (token === undefined || token === playToken)) onComplete();
    };
    if (window.AndroidBridge && window.AndroidBridge.speak) {
      try {
        if (window.AndroidBridge.speak(String(text), lang, Number(rate))) {
          setTimeout(finish, Math.max(1800, String(text || '').length * 260));
          return;
        }
      } catch (e) {}
    }
    if (synth) {
      const doSpeak = () => {
        if (token !== undefined && token !== playToken) return;
        try {
          const u = new SpeechSynthesisUtterance(String(text));
          u.lang = lang;
          u.rate = lang.startsWith('zh') ? Math.min(rate || 1.0, 0.92) : rate;
          if (lang.startsWith('zh')) u.pitch = 1.05;
          const v = voiceFor(lang); if (v) u.voice = v;
          u.onend = finish;
          u.onerror = finish;
          synth.speak(u);
        } catch (e) { finish(); }
      };
      // iOS 10 Safari 著名 Bug：未在朗读时调用 cancel() 再立刻 speak() 会静默吞掉语音
      if (synth.speaking || synth.pending) {
        try { synth.cancel(); } catch (e) {}
        setTimeout(doSpeak, 80);
      } else {
        doSpeak();
      }
    } else {
      setTimeout(finish, 1200);
    }
  }

  const Speech = {
    canSpeak: true,
    canListen: !!(window.SpeechRecognition || window.webkitSpeechRecognition),
    canRecord: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder),
    getAccent() { return accent; },
    setAccent(a) { accent = (a === 'uk' ? 'uk' : 'us'); localStorage.setItem('tbxx_en_accent', accent); },

    /** 后台静默预加载并解码下一轮微软真人语音（支持中/英文），确保听写与多角色接力 0 延迟不卡顿 */
    prefetch(text, role, lang) {
      const clean = stripEmojiSafe(text);
      if (!clean) return;
      const ctx = ttsCtx || unlockAudioCtx();
      if (!ctx) return;
      const isEn = lang ? String(lang).startsWith('en') : !/[\u4e00-\u9fa5]/.test(clean);
      const CB_TTS = 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/cf-sync?action=tts';
      let url = '';
      if (isEn) {
        const cleanEn = clean.replace(/[’‘]/g, "'");
        const enRole = accent === 'uk' ? 'en_gb' : 'en_us';
        url = CB_TTS + '&role=' + enRole + '&rate=-5&text=' + encodeURIComponent(cleanEn);
      } else {
        const zhRole = (role === 'weilong' || role === 'wolf' || role === 'stinger') ? role : 'stinger';
        const zhRate = zhRole === 'wolf' ? 4 : -4;
        const chunk = clean.length > 75 ? clean.slice(0, 75) : clean;
        url = CB_TTS + '&role=' + zhRole + '&rate=' + zhRate + '&text=' + encodeURIComponent(chunk);
      }
      if (ttsBufferCache.has(url)) return;
      try {
        const xhr = new XMLHttpRequest();
        xhr.open('GET', url, true);
        xhr.responseType = 'arraybuffer';
        xhr.timeout = 9000;
        xhr.onload = () => {
          if (xhr.status !== 200 || !xhr.response || xhr.response.byteLength < 300 || !ctx) return;
          try {
            ctx.decodeAudioData(xhr.response.slice(0), (audioBuf) => {
              if (ttsBufferCache.size >= 80) ttsBufferCache.delete(ttsBufferCache.keys().next().value);
              ttsBufferCache.set(url, audioBuf);
            }, () => {});
          } catch (e) {}
        };
        xhr.send();
      } catch (e) {}
    },

    /** 英语优先微软真人美/英音（有道/百度自动兜底）；中文优先微软真人多角色音色（weilong云希男师 / wolf云夏少年 / stinger晓晓温柔女师），断网自动回退本地语音 */
    speak(text, lang, rate, role, onComplete) {
      if (!text) return;
      Speech.stopAudio();
      const token = ++playToken;
      lang = lang || (/[\u4e00-\u9fa5]/.test(text) ? 'zh-CN' : 'en-US');
      rate = rate || 1.0;
      const CB_TTS = 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/cf-sync?action=tts';

      // 点击瞬间同步解锁 WebAudio Context（iOS 6~18 Safari 黄金解锁法），
      // 保证异步 XHR 下载完微软真人神经语音 MP3 后可直接硬件解码发声！
      unlockAudioCtx();
      const audio = new Audio();
      activeAudio = audio;

      if (lang.startsWith('en')) {
        const cleanEn = stripEmojiSafe(text).replace(/[’‘]/g, "'");
        if (!cleanEn) return;
        const type = accent === 'uk' ? 1 : 2;
        const spdEn = rate < 0.75 ? 2 : 3;
        const enRole = accent === 'uk' ? 'en_gb' : 'en_us';
        const enRate = rate < 0.75 ? -28 : -5;
        const cbEn = CB_TTS + '&role=' + enRole + '&rate=' + enRate + '&text=' + encodeURIComponent(cleanEn);
        const expanded = cleanEn
          .replace(/\bIt's\b/gi, 'It is').replace(/\bI'm\b/gi, 'I am')
          .replace(/\bWhat's\b/gi, 'What is').replace(/\bWho's\b/gi, 'Who is')
          .replace(/\bLet's\b/gi, 'Let us').replace(/\bThat's\b/gi, 'That is')
          .replace(/\bHe's\b/gi, 'He is').replace(/\bShe's\b/gi, 'She is')
          .replace(/\bDon't\b/gi, 'Do not').replace(/\bCan't\b/gi, 'Can not')
          .replace(/[^A-Za-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
        const plus = encodeURIComponent(expanded || cleanEn).replace(/%20/g, '+');
        const ydType = 'https://dict.youdao.com/dictvoice?audio=' + plus + '&type=' + type;
        const ydEng = 'https://dict.youdao.com/dictvoice?audio=' + plus + '&le=eng';
        const bdEn = 'https://fanyi.baidu.com/gettts?lan=en&text=' + encodeURIComponent(cleanEn) + '&spd=' + spdEn + '&source=web';
        // 1. 微软真人神经英语 → 2. 有道美/英音 → 3. 有道句子引擎 → 4. 百度英语 → 5. 系统语音
        try {
          playChunksOnAudio(audio, [[cbEn, ydType, ydEng, bdEn]], rate < 0.75 ? 0.88 : 1.0, token, () => {
            speakSystem(cleanEn, lang, rate < 0.75 ? 0.65 : 0.88, token, onComplete);
          }, onComplete);
          return;
        } catch (e) {
          speakSystem(cleanEn, lang, rate < 0.75 ? 0.65 : 0.88, token, onComplete);
          return;
        }
      }

      // 中文：首选腾讯云微软真人/GTI原声克隆语音（支持 weilong/wolf/stinger/gti_radio），次选百度柔和女声、有道中文，断网兜底本地语音
      const clean = stripEmojiSafe(text);
      const isRadio = (role === 'gti_radio');
      const zhRole = isRadio ? 'gti_radio' : ((role === 'weilong' || role === 'wolf' || role === 'stinger') ? role : 'stinger');
      const zhRate = rate < 0.8 ? -18 : (isRadio ? 0 : (zhRole === 'wolf' ? 4 : -4));
      const rawParts = (clean.match(/[^。！？；\n]+[。！？；\n]?/g) || []).map(s => s.trim()).filter(Boolean);
      const chunks = [];
      let buf = '';
      rawParts.forEach(part => {
        if (part.length > 75) {
          if (buf) { chunks.push(buf); buf = ''; }
          for (let i = 0; i < part.length; i += 75) chunks.push(part.slice(i, i + 75));
        } else if ((buf + part).length <= 75) {
          buf += part;
        } else {
          if (buf) chunks.push(buf);
          buf = part;
        }
      });
      if (buf) chunks.push(buf);
      if (!chunks.length) return;
      const spd = rate < 0.8 ? 3 : 4;
      const urlsList = chunks.map((ch, ci) => {
        const enc = encodeURIComponent(ch);
        const plainZh = ch.replace(/[，。！？、：；《》“”‘’·.,!?;:'"()（）\s]+/g, '');
        const cbZh = CB_TTS + '&role=' + zhRole + '&rate=' + zhRate + '&text=' + enc;
        return [
          cbZh,
          'https://fanyi.baidu.com/gettts?lan=zh&text=' + enc + '&spd=' + spd + '&source=web',
          'https://fanyi.baidu.com/gettts?lan=zh&text=' + enc + '&spd=' + spd + '&source=wise&r=' + ci,
          'https://dict.youdao.com/dictvoice?audio=' + encodeURIComponent(plainZh || ch) + '&le=zh'
        ];
      });
      playChunksOnAudio(audio, urlsList, 1.0, token, fromIdx => {
        speakSystem(chunks.slice(fromIdx).join(''), lang, rate, token, onComplete);
      }, onComplete, isRadio);
    },

    stopAudio() {
      playToken++;
      clearWatchdog();
      if (activeXhr) {
        try { activeXhr.abort(); } catch (e) {}
        activeXhr = null;
      }
      if (activeSource) {
        try { activeSource.onended = null; activeSource.stop(0); activeSource.disconnect(); } catch (e) {}
        activeSource = null;
      }
      if (activeAudio) {
        try {
          activeAudio.onplaying = activeAudio.ontimeupdate = activeAudio.onloadedmetadata = activeAudio.onended = activeAudio.onerror = null;
          activeAudio.pause();
        } catch (e) {}
        activeAudio = null;
      }
      if (synth && (synth.speaking || synth.pending)) { try { synth.cancel(); } catch (e) {} }
    },

    stop() {
      Speech.stopAudio();
      if (activeRec) { try { activeRec.abort(); } catch (e) {} activeRec = null; }
      Speech.stopRecord();
    },

    /** 本地录音（离线可用），供孩子录下自己的发音并回放对比原音 */
    async startRecord(onStop, onError) {
      if (!Speech.canRecord) { onError && onError('当前浏览器不支持本地录音'); return false; }
      Speech.stopRecord();
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunks = [];
        mediaRecorder = new MediaRecorder(mediaStream);
        mediaRecorder.ondataavailable = e => { if (e.data && e.data.size > 0) audioChunks.push(e.data); };
        mediaRecorder.onstop = () => {
          if (mediaStream) { mediaStream.getTracks().forEach(t => t.stop()); mediaStream = null; }
          if (audioChunks.length) {
            if (lastAudioUrl) URL.revokeObjectURL(lastAudioUrl);
            const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
            lastAudioUrl = URL.createObjectURL(blob);
            onStop && onStop(lastAudioUrl);
          } else {
            onStop && onStop(null);
          }
          mediaRecorder = null;
        };
        mediaRecorder.start();
        return true;
      } catch (err) {
        onError && onError('无法访问麦克风，请检查设备权限。');
        return false;
      }
    },
    stopRecord() {
      if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        try { mediaRecorder.stop(); } catch (e) {}
      } else if (mediaStream) {
        mediaStream.getTracks().forEach(t => t.stop());
        mediaStream = null;
      }
    },
    isRecording() { return !!(mediaRecorder && mediaRecorder.state === 'recording'); },

    listen(onResult, onError, onEnd, lang) {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { onError && onError('当前浏览器不支持在线语音识别，请使用“录音对比”和下方评分。'); return null; }
      if (activeRec) { try { activeRec.abort(); } catch (e) {} activeRec = null; }
      const rec = new SR();
      activeRec = rec;
      rec.lang = lang || 'en-US'; rec.interimResults = false; rec.maxAlternatives = 3;
      let got = false;
      rec.onresult = e => {
        got = true;
        const alts = Array.from(e.results[0]).map(a => a.transcript);
        onResult && onResult(alts);
      };
      rec.onerror = e => {
        const map = {
          'not-allowed': '没有麦克风权限，请在浏览器/系统设置中允许使用麦克风。',
          'no-speech': '没有听到声音，请靠近麦克风大声读。',
          'network': '在线识别服务连不上，请直接使用【本地录音对比】+ 评分。',
          'aborted': '浏览器在线语音识别被中断，请直接使用【本地录音对比】+ 评分！',
          'audio-capture': '没有检测到麦克风设备。'
        };
        onError && onError(map[e.error] || ('识别出错：' + e.error));
      };
      rec.onend = () => { if (activeRec === rec) activeRec = null; onEnd && onEnd(got); };
      try { rec.start(); } catch (err) { onError && onError(String(err)); }
      return rec;
    },

    score(target, spoken) {
      const homophones = {
        read: 'red', blew: 'blue', to: 'two', too: 'two', '2': 'two',
        '1': 'one', won: 'one', '3': 'three', '4': 'four', 'for': 'four',
        '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', ate: 'eight',
        '9': 'nine', '10': 'ten', sea: 'see', c: 'see', u: 'you', r: 'are',
        i: 'eye', know: 'no', bye: 'by', buy: 'by', son: 'sun', hear: 'here',
        write: 'right', knew: 'new', wear: 'where', their: 'there', meet: 'meat',
        week: 'weak', our: 'hour', flour: 'flower', bear: 'bare', pear: 'pair',
        hi: 'high', tail: 'tale', dear: 'deer', wait: 'weight', mail: 'male'
      };
      const canon = w => homophones[w] || w;
      const norm = s => s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]/g, ' ')
        .replace(/\bi'm\b/g, 'i am').replace(/\bit's\b/g, 'it is').replace(/\bwhat's\b/g, 'what is').replace(/\bwho's\b/g, 'who is')
        .replace(/\blet's\b/g, 'let us').replace(/\bshe's\b/g, 'she is').replace(/\bhe's\b/g, 'he is').replace(/\bi'd\b/g, 'i would')
        .replace(/\bdon't\b/g, 'do not').replace(/\bcolor\b/g, 'colour')
        .split(/\s+/).filter(Boolean);
      const t = norm(target), s = norm(spoken);
      const tc = t.map(canon), sc = s.map(canon);
      const dp = Array.from({ length: t.length + 1 }, () => new Array(s.length + 1).fill(0));
      for (let i = 1; i <= t.length; i++) for (let j = 1; j <= s.length; j++)
        dp[i][j] = tc[i - 1] === sc[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
      const okSet = new Set(); let i = t.length, j = s.length;
      while (i > 0 && j > 0) { if (tc[i - 1] === sc[j - 1]) { okSet.add(i - 1); i--; j--; } else if (dp[i - 1][j] >= dp[i][j - 1]) i--; else j--; }
      const lcs = dp[t.length][s.length];
      const extra = Math.max(0, s.length - lcs);
      const acc = t.length ? Math.max(0, Math.round((lcs - extra * 0.25) / t.length * 100)) : 0;
      return { acc: Math.min(100, acc), marks: t.map((w, k) => ({ w, ok: okSet.has(k) })) };
    },

    scoreZh(target, spoken) {
      const clean = function (s) {
        return String(s || '').replace(/[\s，。！？、；：“”‘’（）()《》【】,.!?;:'"\-—…·]/g, '');
      };
      const t = clean(target).split('');
      const s = clean(spoken).split('');
      if (!t.length) return { acc: 0, marks: [] };
      const dp = Array.from({ length: t.length + 1 }, function () { return new Array(s.length + 1).fill(0); });
      for (let i = 1; i <= t.length; i++) {
        for (let j = 1; j <= s.length; j++) {
          dp[i][j] = t[i - 1] === s[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
        }
      }
      const okSet = new Set();
      let i = t.length, j = s.length;
      while (i > 0 && j > 0) {
        if (t[i - 1] === s[j - 1]) { okSet.add(i - 1); i--; j--; }
        else if (dp[i - 1][j] >= dp[i][j - 1]) i--;
        else j--;
      }
      const lcs = dp[t.length][s.length];
      const extra = Math.max(0, s.length - lcs);
      const acc = Math.max(0, Math.round((lcs - extra * 0.2) / t.length * 100));
      return { acc: Math.min(100, acc), marks: t.map(function (w, k) { return { w: w, ok: okSet.has(k) }; }) };
    }
  };
  window.Speech = Speech;

  /* ================= 三角洲真实游戏音效引擎（本地真实游戏 MP3 + Web Audio 兜底，支持 iOS 10+ / 安卓 / 电脑） ================= */
  let audioCtx = null;
  function getCtx() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      try { audioCtx.resume(); } catch (e) {}
    }
    return audioCtx;
  }
  if (typeof document !== 'undefined') {
    const unlock = () => { getCtx(); };
    document.addEventListener('touchstart', unlock, { passive: true, once: true });
    document.addEventListener('click', unlock, { passive: true, once: true });
  }
  function tone(ctx, freq, startOffset, dur, type, vol) {
    const t = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol || 0.16, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
  function playMp3(src, vol, fallbackFn) {
    try {
      const a = new Audio(src);
      a.volume = vol != null ? vol : 0.9;
      a.onerror = () => { if (fallbackFn) fallbackFn(); };
      const p = a.play();
      if (p && p.catch) p.catch(() => { if (fallbackFn) fallbackFn(); });
    } catch (e) {
      if (fallbackFn) fallbackFn();
    }
  }
  function fallbackSuccess() {
    try {
      const ctx = getCtx();
      if (!ctx) return;
      tone(ctx, 1046.50, 0.00, 0.12, 'triangle', 0.16);
      tone(ctx, 1567.98, 0.09, 0.18, 'triangle', 0.18);
      tone(ctx, 2093.00, 0.18, 0.28, 'sine', 0.20);
    } catch (e) {}
  }
  function fallbackFanfare() {
    try {
      const ctx = getCtx();
      if (!ctx) return;
      tone(ctx, 523.25, 0.00, 0.18, 'triangle', 0.18);
      tone(ctx, 659.25, 0.12, 0.18, 'triangle', 0.18);
      tone(ctx, 783.99, 0.24, 0.20, 'triangle', 0.20);
      tone(ctx, 1046.50, 0.36, 0.45, 'triangle', 0.24);
    } catch (e) {}
  }
  window.SoundFX = {
    success() {
      playMp3('assets/sfx/hit_confirm.mp3', 0.85, fallbackSuccess);
    },
    rankUp() {
      playMp3('assets/sfx/rank_up.mp3', 0.95, fallbackFanfare);
    },
    gunUnlock() {
      // 真实步枪上膛机械音 + 史诗军械库掉宝解锁音效
      playMp3('assets/sfx/gun_cock.mp3', 0.95, fallbackSuccess);
      setTimeout(() => playMp3('assets/sfx/gun_loot.mp3', 0.95, fallbackFanfare), 320);
    },
    extractWin() {
      playMp3('assets/sfx/extract_win.mp3', 0.95, fallbackFanfare);
    },
    fanfare() {
      playMp3('assets/sfx/rank_up.mp3', 0.95, fallbackFanfare);
    }
  };
})();
