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
  let sharedAudio = null;
  let audioUnlocked = false;
  let playToken = 0;
  let mediaRecorder = null;
  let mediaStream = null;
  let audioChunks = [];
  let lastAudioUrl = null;
  let accent = localStorage.getItem('tbxx_en_accent') || 'us'; // 'us' (type=2) | 'uk' (type=1)

  function getSharedAudio() {
    if (!sharedAudio) {
      sharedAudio = new Audio();
      sharedAudio.preload = 'auto';
    }
    return sharedAudio;
  }
  function stripEmojiSafe(str) {
    return String(str || '')
      .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '')
      .replace(/[\uD800-\uDFFF\u2600-\u27BF\uFE0F]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  if (typeof document !== 'undefined') {
    const unlockMedia = () => {
      if (audioUnlocked) return;
      audioUnlocked = true;
      try {
        const a = getSharedAudio();
        a.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
        const p = a.play();
        if (p && p.then) p.then(() => { a.pause(); }).catch(() => {});
      } catch (e) {}
    };
    document.addEventListener('touchstart', unlockMedia, { passive: true, once: true });
    document.addEventListener('click', unlockMedia, { passive: true, once: true });
  }

  function speakSystem(text, lang, rate) {
    if (window.AndroidBridge && window.AndroidBridge.speak) {
      try { if (window.AndroidBridge.speak(String(text), lang, Number(rate))) return; } catch (e) {}
    }
    if (synth) {
      const doSpeak = () => {
        try {
          const u = new SpeechSynthesisUtterance(String(text));
          u.lang = lang;
          u.rate = lang.startsWith('zh') ? Math.min(rate || 1.0, 0.92) : rate;
          if (lang.startsWith('zh')) u.pitch = 1.05;
          const v = voiceFor(lang); if (v) u.voice = v;
          synth.speak(u);
        } catch (e) {}
      };
      // iOS 10 Safari 著名 Bug：未在朗读时调用 cancel() 再立刻 speak() 会静默吞掉语音
      if (synth.speaking || synth.pending) {
        try { synth.cancel(); } catch (e) {}
        setTimeout(doSpeak, 80);
      } else {
        doSpeak();
      }
    }
  }

  const Speech = {
    canSpeak: true,
    canListen: !!(window.SpeechRecognition || window.webkitSpeechRecognition),
    canRecord: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder),
    getAccent() { return accent; },
    setAccent(a) { accent = (a === 'uk' ? 'uk' : 'us'); localStorage.setItem('tbxx_en_accent', accent); },

    /** 英语播放有道真人发音，中文优先播放柔和自然的女声真人级合成音频，断网自动回退本地语音 */
    speak(text, lang, rate) {
      if (!text) return;
      Speech.stopAudio();
      const token = ++playToken;
      lang = lang || (/[\u4e00-\u9fa5]/.test(text) ? 'zh-CN' : 'en-US');
      rate = rate || 1.0;

      if (lang.startsWith('en')) {
        const cleanEn = stripEmojiSafe(text);
        if (!cleanEn) return;
        const type = accent === 'uk' ? 1 : 2;
        try {
          const url = 'https://dict.youdao.com/dictvoice?audio=' + encodeURIComponent(cleanEn) + '&type=' + type;
          const audio = getSharedAudio();
          audio.onended = null;
          audio.onerror = () => {
            if (token === playToken) speakSystem(cleanEn, lang, rate < 0.75 ? 0.6 : 0.85);
          };
          audio.src = url;
          activeAudio = audio;
          if (rate < 0.75) audio.playbackRate = 0.72;
          else audio.playbackRate = 1.0;
          const p = audio.play();
          if (p && p.catch) p.catch(() => { if (token === playToken) speakSystem(cleanEn, lang, rate < 0.75 ? 0.6 : 0.85); });
          return;
        } catch (e) {
          speakSystem(cleanEn, lang, rate < 0.75 ? 0.6 : 0.85);
          return;
        }
      }

      // 中文：安全去除 emoji（避免孤立代理项导致 encodeURIComponent 抛 URIError），按 <=60 字切块并复用已解锁的 sharedAudio 顺序播放（完美兼容 iOS 10）
      const clean = stripEmojiSafe(text);
      const rawParts = (clean.match(/[^。！？；\n]+[。！？；\n]?/g) || []).map(s => s.trim()).filter(Boolean);
      const chunks = [];
      let buf = '';
      rawParts.forEach(part => {
        if (part.length > 60) {
          if (buf) { chunks.push(buf); buf = ''; }
          for (let i = 0; i < part.length; i += 60) chunks.push(part.slice(i, i + 60));
        } else if ((buf + part).length <= 60) {
          buf += part;
        } else {
          if (buf) chunks.push(buf);
          buf = part;
        }
      });
      if (buf) chunks.push(buf);
      if (!chunks.length) return;
      const spd = rate < 0.8 ? 3 : 4;
      const audio = getSharedAudio();
      activeAudio = audio;
      let idx = 0;
      const playCurrent = () => {
        if (token !== playToken || idx >= chunks.length) return;
        try {
          const url = 'https://fanyi.baidu.com/gettts?lan=zh&text=' + encodeURIComponent(chunks[idx]) + '&spd=' + spd + '&source=web';
          audio.playbackRate = 1.0;
          audio.src = url;
          const p = audio.play();
          if (p && p.catch) p.catch(() => { if (token === playToken) speakSystem(chunks.slice(idx).join(''), lang, rate); });
        } catch (e) {
          speakSystem(chunks.slice(idx).join(''), lang, rate);
        }
      };
      audio.onended = () => {
        if (token !== playToken) return;
        idx++;
        if (idx < chunks.length) playCurrent();
      };
      audio.onerror = () => {
        if (token === playToken) speakSystem(chunks.slice(idx).join(''), lang, rate);
      };
      playCurrent();
    },

    stopAudio() {
      playToken++;
      if (activeAudio) { try { activeAudio.pause(); activeAudio.currentTime = 0; } catch (e) {} activeAudio = null; }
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

    listen(onResult, onError, onEnd) {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { onError && onError('当前浏览器不支持在线语音识别，请使用“录音对比”和下方评分。'); return null; }
      if (activeRec) { try { activeRec.abort(); } catch (e) {} activeRec = null; }
      const rec = new SR();
      activeRec = rec;
      rec.lang = 'en-US'; rec.interimResults = false; rec.maxAlternatives = 3;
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
