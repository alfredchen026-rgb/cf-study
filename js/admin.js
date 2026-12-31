/* 独立家长管理后台（旗舰极简风 · 3 栏底部导航 · 一码多娃 · 免 Key 云端 AI） */
(function () {
  const C = CURRICULUM;
  const $ = sel => document.querySelector(sel);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const subName = s => C.semesters.up.subjects[s].name;
  const fmt = x => Points.fmt(x);

  const ADMIN_LOCAL_VER = 82;
  const REMEMBER_PIN_KEY = 'cf_admin_remember_pin_v1';
  const knownPendingIds = new Set();
  let pendingInited = false;
  let webUpdating = false;

  /** 清脆双音提示铃声（iPhone Safari 解锁后自动发声，零外部音频依赖） */
  function playNotifyBeep() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
      const now = ctx.currentTime;
      [[880, 0, 0.14], [1174.66, 0.16, 0.22]].forEach(pair => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(pair[0], now + pair[1]);
        gain.gain.setValueAtTime(0.001, now + pair[1]);
        gain.gain.exponentialRampToValueAtTime(0.18, now + pair[1] + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + pair[1] + pair[2]);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + pair[1]);
        osc.stop(now + pair[1] + pair[2] + 0.02);
      });
    } catch (e) {}
  }

  /** 检查孩子是否提交了新的作业复核：更新标题角标 + 响铃 + 顶部提醒条 + 系统通知 */
  function checkNewPendingReviews(triggerAlert) {
    try {
      const plan = Store.plan();
      const list = [].concat(plan.school || [], plan.extra || []).filter(x => x && x.parentReview && x.parentReview.status === 'pending');
      document.title = list.length ? `(${list.length} 待复核) 家长指挥官 · 三角洲特训营` : '家长指挥官 · 三角洲特训营';
      if (!pendingInited) {
        list.forEach(x => knownPendingIds.add(x.parentReview.appealId || x.id));
        pendingInited = true;
        return;
      }
      const fresh = list.filter(x => !knownPendingIds.has(x.parentReview.appealId || x.id));
      fresh.forEach(x => knownPendingIds.add(x.parentReview.appealId || x.id));
      if (fresh.length && triggerAlert) {
        playNotifyBeep();
        if (navigator.vibrate) try { navigator.vibrate([160, 80, 160]); } catch (e) {}
        const firstText = fresh[0].text ? String(fresh[0].text).slice(0, 18) : '作业';
        UI.toast(`🔔 孩子刚提交了 ${fresh.length} 项作业复核：「${firstText}」，请及时审核！`);
        if (window.Notification && Notification.permission === 'granted') {
          try {
            new Notification('🔔 孩子提交了作业复核', {
              body: `待复核：${firstText}（共 ${list.length} 项待审核）`,
              tag: 'cf-parent-review'
            });
          } catch (e) {}
        }
      }
    } catch (e) {}
  }

  /** iPhone / Web 家长端带进度条自动热更新（无需杀后台或清缓存） */
  async function checkAdminWebUpdate() {
    if (webUpdating || (window.AndroidBridge && AndroidBridge.checkUpdateNow)) return;
    try {
      const r = await fetch('app-version.json?_=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return;
      const info = await r.json();
      const remoteVer = Number(info && info.version) || 0;
      if (remoteVer <= ADMIN_LOCAL_VER) return;
      const tried = Number(sessionStorage.getItem('cf_admin_upd_ver') || '0');
      if (tried === remoteVer) return;
      webUpdating = true;
      sessionStorage.setItem('cf_admin_upd_ver', String(remoteVer));

      const ov = document.createElement('div');
      ov.id = 'adminUpdOverlay';
      ov.style.cssText = 'position:fixed;inset:0;z-index:99998;background:rgba(15,23,42,.72);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:20px';
      ov.innerHTML = `<div style="width:100%;max-width:340px;background:#fff;border-radius:20px;padding:22px 20px;box-shadow:0 20px 50px rgba(0,0,0,.3);text-align:center">
        <div style="font-size:32px;margin-bottom:6px">🚀</div>
        <div style="font-size:17px;font-weight:800;color:#0f172a">发现新版本 ${esc(info.versionName || ('v2.0.' + remoteVer))}</div>
        <div style="font-size:12.5px;color:#64748b;margin:6px 0 14px;line-height:1.5;max-height:76px;overflow-y:auto;text-align:left;white-space:pre-wrap">${esc(info.summary || '正在自动更新家长端资源…')}</div>
        <div style="height:10px;border-radius:999px;background:#e2e8f0;overflow:hidden;margin-bottom:8px">
          <div id="adminUpdBar" style="height:100%;width:18%;background:linear-gradient(90deg,#2563eb,#10b981);transition:width .28s ease"></div>
        </div>
        <div id="adminUpdLbl" style="font-size:12.5px;font-weight:700;color:#2563eb">正在准备更新 18%…</div>
      </div>`;
      document.body.appendChild(ov);
      const setProg = (pct, txt) => {
        const b = document.getElementById('adminUpdBar');
        const l = document.getElementById('adminUpdLbl');
        if (b) b.style.width = pct + '%';
        if (l) l.textContent = txt + ' ' + pct + '%';
      };

      setProg(35, '正在清理旧版缓存…');
      if (window.caches && caches.keys) {
        try {
          const ks = await caches.keys();
          await Promise.all(ks.map(k => caches.delete(k)));
        } catch (e) {}
      }
      setProg(68, '正在拉取最新家长端程序…');
      try { await fetch('js/bundle.admin.js?v=' + remoteVer, { cache: 'reload' }); } catch (e) {}
      setProg(92, '正在校验最新页面…');
      try { await fetch('admin.html?v=' + remoteVer + '&_=' + Date.now(), { cache: 'reload' }); } catch (e) {}
      setProg(100, '更新完成，即将自动刷新！');
      setTimeout(() => {
        const base = location.origin + location.pathname;
        location.replace(base + '?v=' + remoteVer + '&_t=' + Date.now());
      }, 450);
    } catch (e) {
      webUpdating = false;
    }
  }
  function getCurPinHash() {
    return (Store.state && Store.state.settings && Store.state.settings.parentPinHash) || '';
  }
  function isRememberedPinValid() {
    try {
      const saved = localStorage.getItem(REMEMBER_PIN_KEY) || '';
      const cur = getCurPinHash();
      return !!(saved && cur && saved === cur);
    } catch (e) { return false; }
  }
  function saveRememberedPin(enable) {
    try {
      if (enable && getCurPinHash()) localStorage.setItem(REMEMBER_PIN_KEY, getCurPinHash());
      else localStorage.removeItem(REMEMBER_PIN_KEY);
    } catch (e) {}
  }

  let unlocked = false;
  let idleTimer = null;
  let ddImages = [];
  let tocImages = [];
  let activeTab = 'hw'; // 'hw' | 'set' | 'bank' | 'pts'
  let bankPub = 'all';
  let bankSub = 'all';
  let bankGrade = 'all';
  let bankKind = 'all';
  let bankKw = '';
  let bankLimit = 30;

  const ICO = {
    home: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    key:  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>',
    lock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    plus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    cam:  '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>',
    img:  '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>',
    spark:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>',
    navHw:'<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect width="6" height="4" x="9" y="3" rx="1"/><path d="m9 14 2 2 4-4"/></svg>',
    navSet:'<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>',
    navBank:'<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/><path d="M8 7h6"/><path d="M8 11h8"/></svg>',
    navPts:'<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><path d="M9.5 9.5 12 12l2.5-2.5"/><path d="M9.5 13.5h5"/><path d="M12 12v4.5"/></svg>'
  };

  const UI = window.UI = {
    toast(msg, cls) {
      const el = document.createElement('div');
      el.className = 'toast-item ' + (cls || ''); el.textContent = msg;
      $('#toast').appendChild(el);
      setTimeout(() => el.remove(), 3400);
    },
    modal(html) { $('#modalBox').innerHTML = html; $('#modal').classList.remove('hidden'); },
    close() { $('#modal').classList.add('hidden'); },
    confirm(msg, ok) {
      UI.modal(`<h3 style="margin-top:0">${esc(msg)}</h3><div class="row" style="justify-content:flex-end;margin-top:20px;gap:10px"><button class="p-btn sm soft" id="cNo">取消</button><button class="p-btn sm primary" id="cYes">确定</button></div>`);
      $('#cNo').onclick = UI.close; $('#cYes').onclick = () => { UI.close(); ok(); };
    }
  };
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') UI.close(); });

  function resetIdle() {
    if (!unlocked) return;
    if (idleTimer) clearTimeout(idleTimer);
    // 已勾选本机「记住密码」时，不再 10 分钟自动锁屏打断家长使用
    if (isRememberedPinValid()) return;
    idleTimer = setTimeout(() => { unlocked = false; render(); UI.toast('超过 10 分钟未操作，已自动锁定'); }, 10 * 60 * 1000);
  }
  ['click', 'keydown', 'mousemove'].forEach(ev => document.addEventListener(ev, resetIdle, { passive: true }));

  function renderSetup() {
    $('#adminApp').innerHTML = `<div style="padding:16px"><div class="p-login-card">
      <div style="width:48px;height:48px;border-radius:14px;background:#eff6ff;color:#2563eb;display:flex;align-items:center;justify-content:center;margin-bottom:14px">${ICO.lock}</div>
      <h2 style="margin:0 0 6px;font-size:20px">设置家长专属密码</h2>
      <p style="color:#64748b;font-size:13.5px;line-height:1.6;margin:0 0 18px">首次使用请设置至少 4 位家长密码，用于保护作业管理与赏金兑换。</p>
      <div style="display:flex;flex-direction:column;gap:12px">
        <label class="p-field">新密码（至少 4 位）<input type="password" id="p1" class="p-input" placeholder="如：8848"></label>
        <label class="p-field">再输入一次<input type="password" id="p2" class="p-input" placeholder="确认密码"></label>
        <div id="err" style="color:#dc2626;font-size:13px"></div>
        <button class="p-btn primary" id="setupBtn" style="width:100%">完成设置并进入</button>
      </div>
    </div></div>`;
    const goSet = () => {
      const a = $('#p1').value.trim(), b = $('#p2').value.trim();
      if (a !== b) { $('#err').textContent = '两次输入的密码不一致'; return; }
      const res = Store.setPin(a);
      if (!res.ok) { $('#err').textContent = res.msg; return; }
      unlocked = true; resetIdle(); UI.toast('家长专属密码已设置'); render();
    };
    $('#setupBtn').onclick = goSet;
    $('#p2').onkeydown = e => { if (e.key === 'Enter') goSet(); };
    $('#p1').focus();
  }

  function renderLogin() {
    $('#adminApp').innerHTML = `<div style="padding:16px"><div class="p-login-card">
      <div style="width:48px;height:48px;border-radius:14px;background:#0f172a;color:#ffffff;display:flex;align-items:center;justify-content:center;margin-bottom:14px">${ICO.lock}</div>
      <h2 style="margin:0 0 6px;font-size:20px">家长指挥官验证</h2>
      <p style="color:#64748b;font-size:13.5px;margin:0 0 18px">请输入家长密码解锁（连续输错 3 次将锁定 5 分钟）。</p>
      <div style="display:flex;flex-direction:column;gap:12px">
        <input type="password" id="pinIn" class="p-input" style="font-size:18px;letter-spacing:3px;text-align:center" placeholder="输入家长密码" autocomplete="off">
        <label style="display:flex;align-items:center;gap:8px;font-size:13.5px;color:#334155;cursor:pointer;user-select:none">
          <input type="checkbox" id="rememberPinChk" checked style="width:17px;height:17px;accent-color:#2563eb">
          <span>记住密码（本机下次免输，点右上角 🔒 可随时退出）</span>
        </label>
        <div id="err" style="color:#dc2626;font-size:13px;min-height:18px"></div>
        <button class="p-btn primary" id="loginBtn" style="width:100%">解锁进入</button>
        ${(window.AndroidBridge && AndroidBridge.isUnifiedApp && AndroidBridge.isUnifiedApp()) ? '<button type="button" class="p-btn soft" id="backStudentLoginBtn" style="width:100%">← 返回孩子作业端</button>' : ''}
      </div>
    </div></div>`;
    const tryLogin = () => {
      const res = Store.verifyPin($('#pinIn').value);
      if (res.ok) {
        const rem = !!($('#rememberPinChk') && $('#rememberPinChk').checked);
        saveRememberedPin(rem);
        unlocked = true;
        resetIdle();
        render();
      } else {
        $('#err').textContent = res.msg; $('#pinIn').value = ''; $('#pinIn').focus();
      }
    };
    $('#loginBtn').onclick = tryLogin;
    if ($('#backStudentLoginBtn')) $('#backStudentLoginBtn').onclick = () => AndroidBridge.openRole('student');
    $('#pinIn').onkeydown = e => { if (e.key === 'Enter') tryLogin(); };
    $('#pinIn').focus();
  }

  const appealPhotoCache = {}; // appealId -> [dataUrl, ...]

  function renderPendingReviewsCard(plan, subLabel) {
    const pending = [];
    (plan.school || []).forEach(x => {
      if (x && x.parentReview && x.parentReview.status === 'pending') pending.push({ item: x, isExtra: false });
    });
    (plan.extra || []).forEach(x => {
      if (x && x.parentReview && x.parentReview.status === 'pending') pending.push({ item: x, isExtra: true });
    });
    if (!pending.length) return '';
    return `<div class="p-card" style="display:flex;flex-direction:column;gap:12px;border:2px solid #f59e0b;background:#fffbeb">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <div style="font-size:15.5px;font-weight:800;color:#b45309">🔔 孩子提交了 ${pending.length} 项作业复核（疑似 AI 误判）</div>
        <span style="font-size:12px;color:#b45309;background:#fef3c7;padding:2px 8px;border-radius:999px;font-weight:700">待家长审核</span>
      </div>
      ${pending.map(({ item, isExtra }) => {
        const pr = item.parentReview;
        const tStr = pr.submittedAt ? new Date(pr.submittedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '';
        const cached = appealPhotoCache[pr.appealId];
        return `<div style="background:#ffffff;border:1px solid #fde68a;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:10px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <div style="font-size:14px;font-weight:700;color:#0f172a">
              <span class="p-dot ${esc(item.subject)}" style="display:inline-block;margin-right:6px"></span>
              ${esc(subLabel(item.subject))} · ${esc(item.text)}
              <span style="font-size:11.5px;color:#64748b;font-weight:500">（${isExtra ? '拓展作业' : '学校作业'}）</span>
            </div>
            <span class="num" style="font-size:12px;color:#94a3b8">${tStr} 提交</span>
          </div>
          <div id="apPhotos_${esc(pr.appealId)}" style="display:flex;flex-wrap:wrap;gap:8px">
            ${cached
              ? (cached.length ? cached.map((src, pi) => `<img src="${src}" data-zoom-src="${esc(src)}" style="height:108px;border-radius:10px;border:1px solid #cbd5e1;cursor:zoom-in" title="点击放大查看">`).join('') : '<span style="font-size:12.5px;color:#94a3b8">未附照片</span>')
              : (pr.photoCount > 0 ? `<span style="font-size:12.5px;color:#2563eb">📷 正在加载孩子拍的 ${pr.photoCount} 张作业照片…</span>` : '<span style="font-size:12.5px;color:#94a3b8">本次仅提交了 AI 批改记录（未附照片）</span>')}
          </div>
          ${pr.aiFeedback ? `<details open style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px">
            <summary style="cursor:pointer;font-size:12.5px;font-weight:700;color:#475569">🤖 AI 原始批改记录（点击展开/收起）</summary>
            <div style="margin-top:6px;font-size:12.5px;line-height:1.6;color:#334155;white-space:pre-wrap;max-height:160px;overflow-y:auto">${esc(pr.aiFeedback)}</div>
          </details>` : ''}
          <input type="text" class="p-input" id="apNote_${esc(item.id)}" placeholder="给孩子的批注（选填，如：AI 误判已判对 / 第3题漏写单位请订正）" style="height:38px;font-size:13px">
          <div class="p-grid-2">
            <button type="button" class="p-btn primary" style="background:#059669" data-ap-approve="${esc(item.id)}" data-ap-extra="${isExtra ? '1' : '0'}">✅ AI 判错了，直接判正确</button>
            <button type="button" class="p-btn soft-red" data-ap-reject="${esc(item.id)}" data-ap-extra="${isExtra ? '1' : '0'}">↩️ 确实错了，打回订正</button>
          </div>
        </div>`;
      }).join('')}
    </div>`;
  }

  function renderPanel() {
    const s = Store.state, st = s.settings, lv = Points.level();
    let fcode = Store.getFamilyCode();
    if (!fcode) {
      if (!window._allocatingFamilyCode) {
        window._allocatingFamilyCode = true;
        $('#adminApp').innerHTML = '<div style="padding:60px 20px;text-align:center;color:#475569;font-size:15px">☁️ 正在向云端申请全球唯一 6 位家庭码…</div>';
        Store.ensureUniqueFamilyCode().then(() => {
          window._allocatingFamilyCode = false;
          render();
        }).catch(() => {
          window._allocatingFamilyCode = false;
          Store.genFamilyCode();
          render();
        });
      }
      return;
    }
    const cloud = Store.getCloud();
    const children = Store.getChildren();
    const curCid = Store.getChildId();
    const plan = Store.plan();
    const aiCfg = AIHelper.getConfig();
    const subLabel = k => ({ chinese: '语文', math: '数学', english: '英语', science: '科学', other: '其他' }[k] || '其他');

    const days = [];
    for (let i = 0; i < 14; i++) { const d = new Date(Date.now() - i * 86400000); days.push(Store.today(d)); }
    const editable = ['checkin', 'lessonRead', 'homeworkPass', 'perfectHomework', 'earlyBird', 'weeklyFull', 'schoolHwAll', 'extraHwItem', 'extraHwCap', 'examStep', 'examPerfect', 'examImprove', 'examRetryPass', 'repeatCap', 'mistakeFix', 'mistakeFixCap', 'oralRecord', 'recite'];

    const schoolDone = plan.school.filter(x => x.done).length;
    const rateNow = Points.completionRate(Store.today());
    const spNow = Points.specialProgress ? Points.specialProgress(Store.today()) : { done: 0, total: 8, rate: 0 };

    function renderSpecialDetailCard(dateStr) {
      const d = dateStr || Store.today();
      const dayObj = s.daily[d] || { flags: {} };
      const f = dayObj.flags || {};
      const spDone = f.specialDone || {};
      const shDone = f.specialShadowDone || {};
      const spProg = Points.specialProgress ? Points.specialProgress(d) : { done: 0, total: 8, rate: 0 };

      const fmtClock = ts => {
        if (!ts) return '';
        const dt = new Date(ts);
        return String(dt.getHours()).padStart(2, '0') + ':' + String(dt.getMinutes()).padStart(2, '0');
      };
      const inferSub = (id, sub) => {
        if (sub) return sub;
        if (id.indexOf('sp_cn_') === 0) return 'chinese';
        if (id.indexOf('sp_ma_') === 0) return 'math';
        if (id.indexOf('sp_en_') === 0) return 'english';
        if (id.indexOf('sp_sc_') === 0) return 'science';
        return 'other';
      };
      const inferProbTitle = (id, rec) => {
        if (rec && rec.title) return rec.title;
        const map = { sp_cn: '语文阅读理解', sp_ma: '数学压轴应用题', sp_en: '英语阅读理解', sp_sc: '科学实验探究' };
        const pfx = id.slice(0, 5);
        return (map[pfx] || '专项大题') + ' #' + id.slice(6);
      };
      const inferShadowLabel = (id, rec) => {
        if (rec && rec.label) return rec.label;
        if (id.indexOf('py0_') === 0) return '单音 ' + id.slice(4);
        if (id.indexOf('sp_g1_') === 0) return '一年级拼读 #' + id.slice(6);
        if (id.indexOf('sp_py_') === 0) return '三年级多音字 #' + id.slice(6);
        if (id.indexOf('sp_enc_') === 0) return '🔥挑战长句 #' + id.slice(7);
        if (id.indexOf('sp_ens_') === 0) return '英语进阶句 #' + id.slice(7);
        return id;
      };

      const probRows = Object.keys(spDone).map(id => {
        const rec = spDone[id] || {};
        const sub = inferSub(id, rec.sub);
        const ok = Number(rec.ok) || 0;
        const tot = Number(rec.total) || 1;
        const full = ok >= tot;
        const pass = ok >= Math.ceil(tot * 0.66);
        const badge = full
          ? '<span style="padding:2px 7px;border-radius:99px;background:#dcfce7;color:#15803d;font-size:11.5px;font-weight:700">🌟 满分</span>'
          : (pass
            ? '<span style="padding:2px 7px;border-radius:99px;background:#fef3c7;color:#b45309;font-size:11.5px;font-weight:700">✅ 达标</span>'
            : '<span style="padding:2px 7px;border-radius:99px;background:#fee2e2;color:#b91c1c;font-size:11.5px;font-weight:700">⚠️ 需巩固</span>');
        return `<div class="p-list-item" style="padding:8px 0">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1">
            <span class="p-dot ${esc(sub)}"></span>
            <span style="font-size:13px;color:#0f172a;font-weight:600;word-break:break-word">${esc(subLabel(sub))} · ${esc(inferProbTitle(id, rec))}</span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
            <span class="num" style="font-size:12.5px;font-weight:700;color:#334155">对 ${ok}/${tot}</span>
            ${badge}
            ${rec.t ? `<span class="num" style="font-size:11px;color:#94a3b8">${fmtClock(rec.t)}</span>` : ''}
          </div>
        </div>`;
      }).join('');

      const cnShadows = [], enShadows = [];
      Object.keys(shDone).forEach(id => {
        const rec = shDone[id] || {};
        const item = { id, label: inferShadowLabel(id, rec), acc: Number(rec.acc) || 0, t: rec.t || 0 };
        if (id.indexOf('sp_en') === 0 || rec.kind === 'en' || rec.kind === 'en_challenge') enShadows.push(item);
        else cnShadows.push(item);
      });

      const renderShadowSummary = (title, ico, arr) => {
        if (!arr.length) return `<div style="font-size:12.5px;color:#94a3b8;padding:4px 0">${ico} ${title}：今日暂未练习</div>`;
        const passCnt = arr.filter(x => x.acc >= 80).length;
        const avgAcc = Math.round(arr.reduce((a, b) => a + b.acc, 0) / arr.length);
        return `<div style="padding:8px 10px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;margin-top:6px">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;color:#1e293b">
            <span>${ico} ${title}（已练 ${arr.length} 条 · 达标 ${passCnt} 条）</span>
            <span class="num" style="color:${avgAcc >= 85 ? '#059669' : '#d97706'}">均分 ${avgAcc}%</span>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:6px">
            ${arr.map(x => `<span style="font-size:11.5px;padding:2px 7px;border-radius:6px;background:${x.acc >= 90 ? '#dcfce7' : (x.acc >= 80 ? '#fef3c7' : '#fee2e2')};color:${x.acc >= 90 ? '#15803d' : (x.acc >= 80 ? '#b45309' : '#b91c1c')};font-weight:600">${esc(x.label)} ${x.acc}%</span>`).join('')}
          </div>
        </div>`;
      };

      return `<div class="p-card" style="display:flex;flex-direction:column;gap:8px;border-left:4px solid #f59e0b">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
          <div style="font-size:15px;font-weight:700">🏆 今日专项作业详细情况</div>
          <span class="num" style="font-size:13px;font-weight:800;padding:2px 9px;border-radius:99px;background:${spProg.rate >= 100 ? '#dcfce7' : '#fef3c7'};color:${spProg.rate >= 100 ? '#15803d' : '#b45309'}">完成率 ${spProg.rate}%（${spProg.done}/${spProg.total}）</span>
        </div>
        <div style="height:6px;background:#f1f5f9;border-radius:4px;overflow:hidden"><div style="height:100%;width:${spProg.rate}%;background:linear-gradient(90deg,#f59e0b,#22c55e)"></div></div>
        <div>
          <div style="font-size:12.5px;font-weight:700;color:#475569;margin-top:4px">📝 期末压轴大题（语/数/英/科学）：</div>
          ${probRows || '<div style="font-size:12.5px;color:#94a3b8;padding:6px 0">今日暂未作答专项大题（孩子可在「🏆 专项」中自由刷题赚高分）</div>'}
        </div>
        <div>
          <div style="font-size:12.5px;font-weight:700;color:#475569">🎙️ 专项开口深度跟读（语文拼音 + 英语阶梯）：</div>
          ${renderShadowSummary('语文拼音/多音字跟读', '🌱', cnShadows)}
          ${renderShadowSummary('英语阶梯深度跟读', '🎙️', enShadows)}
        </div>
      </div>`;
    }

    const prevMain = document.querySelector('#adminApp .p-main');
    const savedMainTop = prevMain ? prevMain.scrollTop : 0;
    const adminRootEl = $('#adminApp');
    const savedAppTop = adminRootEl ? adminRootEl.scrollTop : 0;

    $('#adminApp').innerHTML = `<div class="p-shell">
      <header class="p-header">
        <div class="p-child-pills">
          ${children.map(ch => `<button type="button" class="p-child-pill ${ch.id === curCid ? 'active' : ''}" data-sw-child="${ch.id}">${esc(ch.name)} · ${ch.grade}年</button>`).join('')}
          <button type="button" class="p-icon-btn plus" id="addChildBtn" title="添加双胞胎 / 第二个孩子" aria-label="添加孩子">${ICO.plus}</button>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <button type="button" class="p-icon-btn soft" id="headerSyncBtn" title="立即刷新最新数据与复核申请" aria-label="刷新数据">🔄</button>
          ${(window.AndroidBridge && AndroidBridge.isUnifiedApp && AndroidBridge.isUnifiedApp()) ? '<button type="button" class="p-btn sm soft-blue" id="toStudentBtn" style="height:34px;padding:0 10px;border-radius:999px;font-size:12px">👦 孩子端</button>' : ''}
          <button type="button" class="p-icon-btn soft" id="chgPinBtn" title="修改家长密码" aria-label="修改密码">${ICO.key}</button>
          <button type="button" class="p-icon-btn dark" id="lockBtn" title="立即锁定退出" aria-label="锁定退出">${ICO.lock}</button>
        </div>
      </header>

      <main class="p-main">
        <!-- 默认折叠的家庭配对二维码（不暴露明文配对码） -->
        <details class="p-fold">
          <summary>
            <div style="display:flex;align-items:center;gap:10px">
              <span style="width:28px;height:28px;border-radius:9px;background:#eff6ff;color:#2563eb;display:inline-flex;align-items:center;justify-content:center">${ICO.home}</span>
              <span style="font-size:13.5px;color:#0f172a;font-weight:600">家庭配对二维码</span>
              <span style="font-size:11.5px;color:#059669;background:#ecfdf5;padding:2px 8px;border-radius:999px;font-weight:600">已连接云端</span>
            </div>
            <span style="font-size:12.5px;font-weight:600;color:#2563eb">扫码 / 管理 ▾</span>
          </summary>
          <div style="margin-top:14px;padding-top:14px;border-top:1px solid #f1f5f9;display:flex;flex-direction:column;gap:12px">
            <div style="display:flex;align-items:center;gap:14px">
              <img src="https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=${encodeURIComponent('https://cf-study-bkb.pages.dev/#family=' + fcode)}" alt="家庭二维码" style="width:108px;height:108px;border-radius:14px;border:1px solid #e2e8f0;flex-shrink:0;background:#fff">
              <div style="font-size:12.5px;color:#64748b;line-height:1.65">
                <div style="font-weight:700;color:#0f172a;margin-bottom:4px">📱 扫码即可加入本家庭</div>
                孩子端打开「扫码绑定」，或家里其他家长点击下方「扫码加入家庭」，扫描此二维码即可自动同步作业与积分。
              </div>
            </div>
            <div class="p-grid-2">
              <button type="button" class="p-btn sm primary" id="scanJoinFamilyBtn">📷 扫码加入家庭</button>
              <button type="button" class="p-btn sm soft" id="syncNowCloudBtn">🔄 立即同步数据</button>
            </div>
            <details class="desktop-only-ai" style="font-size:12px;color:#64748b">
              <summary style="cursor:pointer">高级同步选项</summary>
              <div style="margin-top:10px;display:flex;flex-direction:column;gap:8px">
                <div id="syncInfoBox"></div>
                <select id="cloudProvider" class="p-select"><option value="gitee" ${(!cloud || cloud.provider === 'gitee') ? 'selected' : ''}>Gitee 码云</option><option value="github" ${(cloud && cloud.provider === 'github') ? 'selected' : ''}>GitHub Gist</option></select>
                <input type="password" id="ghToken" class="p-input" value="${esc(cloud ? cloud.token : '')}" placeholder="私人令牌">
                <input type="text" id="ghGistId" class="p-input" value="${esc(cloud ? cloud.gistId : '')}" placeholder="代码片段 ID（留空自动建）">
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <button type="button" class="p-btn sm soft-blue" id="ghSaveBtn">保存高级同步</button>
                  ${cloud ? '<button type="button" class="p-btn sm soft" id="ghPushBtn">上传</button><button type="button" class="p-btn sm soft" id="ghPullBtn">拉取</button><button type="button" class="p-btn sm soft-red" id="ghClearBtn">关闭</button>' : ''}
                </div>
              </div>
            </details>
          </div>
        </details>

        <!-- ===== TAB 1: 发作业 ===== -->
        <section id="tab-hw" class="${activeTab === 'hw' ? '' : 'hidden'}" style="display:flex;flex-direction:column;gap:14px">
          <div class="p-stats">
            <div class="p-stat-box">
              <div class="p-stat-lbl">学校作业</div>
              <div class="p-stat-val num">${schoolDone}<span style="font-size:12px;font-weight:400;color:#94a3b8"> / ${plan.school.length}</span></div>
            </div>
            <div class="p-stat-box">
              <div class="p-stat-lbl">基础作业完成率</div>
              <div class="p-stat-val num" style="color:${rateNow === 100 ? '#059669' : '#0f172a'}">${rateNow}%</div>
            </div>
            <div class="p-stat-box">
              <div class="p-stat-lbl">🏆 专项作业完成率</div>
              <div class="p-stat-val num" style="color:${spNow.rate === 100 ? '#059669' : '#d97706'}">${spNow.rate}%<span style="font-size:11.5px;font-weight:500;color:#94a3b8"> (${spNow.done}/${spNow.total})</span></div>
            </div>
            <div class="p-stat-box">
              <div class="p-stat-lbl">可用零花钱</div>
              <div class="p-stat-val num" style="color:#2563eb">${fmt(s.points.balance)} 分</div>
            </div>
          </div>

          ${renderPendingReviewsCard(plan, subLabel)}

          ${renderSpecialDetailCard(Store.today())}

          <div class="p-card" style="display:flex;flex-direction:column;gap:12px">
            <div style="display:flex;align-items:center;justify-content:space-between">
              <div style="font-size:15.5px;font-weight:700">发布今日家校作业</div>
              <span class="num" style="font-size:12px;color:#94a3b8">${Store.today()}</span>
            </div>

            <div class="p-grid-2">
              <label class="p-btn dark" style="cursor:pointer">${ICO.cam} 拍照添加<input type="file" id="ddCamFile" accept="image/*" capture="environment" class="hidden"></label>
              <label class="p-btn soft" style="cursor:pointer">${ICO.img} 相册多选<input type="file" id="ddImgFile" accept="image/*" multiple class="hidden"></label>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;font-size:12.5px;color:#64748b">
              <span id="ddImgStatus">当前已选 0 张照片</span>
              <button type="button" class="p-btn sm soft-red hidden" id="ddClearImgs">清空照片</button>
            </div>
            <div id="ddImgPreview" class="row hidden" style="gap:10px"></div>

            <textarea id="ddRawText" rows="2" class="p-textarea" placeholder="或直接粘贴钉钉群里的作业文字…"></textarea>

            ${children.length > 1 ? `<label style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;background:#f8fafc;font-size:13px;color:#334155;cursor:pointer">
              <input type="checkbox" id="ddBroadcastAll" style="width:18px;height:18px;accent-color:#2563eb">
              <span>同班作业：同时发给全部 ${children.length} 个孩子</span>
            </label>` : ''}

            <button type="button" class="p-btn primary" id="ddParseBtn" style="width:100%">${ICO.spark} ${plan.school.length ? '智能补充上传学校作业（追加）' : '智能生成今日作业清单'}</button>
            <div id="ddParseMsg" style="font-size:12.5px;color:#64748b"></div>
          </div>

          <div class="p-card" style="display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
              <div style="font-size:15px;font-weight:700">学校清单 <span class="num" style="font-size:12.5px;font-weight:500;color:#94a3b8">${schoolDone}/${plan.school.length}</span></div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                ${plan.school.length > 1 ? `<button type="button" class="p-btn sm soft-red" id="clearAllSchoolBtn">清空全部</button>` : ''}
                ${children.length > 1 && (plan.school.length || plan.extra.length) ? `<button type="button" class="p-btn sm soft-blue" id="broadcastNowBtn">同步给其他孩子</button>` : ''}
              </div>
            </div>
            <div>
              ${plan.school.map(x => `<div class="p-list-item">
                <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1">
                  <span class="p-dot ${esc(x.subject)}"></span>
                  <span style="font-size:13.5px;${x.done ? 'color:#94a3b8;text-decoration:line-through;' : 'color:#0f172a;font-weight:500;'}word-break:break-word">${x.fromDate ? `<span style="display:inline-block;padding:1px 6px;border-radius:6px;background:#fef3c7;color:#b45309;font-size:11px;font-weight:700;margin-right:4px">补做 ${esc(x.fromDate.slice(5))}</span>` : ''}${esc(subLabel(x.subject))} · ${esc(x.text)}</span>
                </div>
                <div style="display:flex;gap:6px;flex-shrink:0">
                  <button type="button" class="p-btn sm ${x.done ? 'soft' : 'soft-blue'}" data-done-school="${x.id}">${x.done ? '已完成' : '✔ 完成'}</button>
                  <button type="button" class="p-btn sm soft" data-del-school="${x.id}">删</button>
                </div>
              </div>`).join('') || '<div style="font-size:13px;color:#94a3b8;padding:8px 0">今天还没有发布学校作业</div>'}
            </div>
            <div style="display:flex;gap:8px;padding-top:4px">
              <select id="addSchSub" class="p-select" style="width:88px;flex-shrink:0"><option value="chinese">语文</option><option value="math">数学</option><option value="english">英语</option><option value="science">科学</option><option value="other">其他</option></select>
              <input type="text" id="addSchTxt" class="p-input" placeholder="手动补充学校作业…" style="flex:1">
              <button type="button" class="p-btn sm dark" id="addSchBtn" style="height:44px;padding:0 16px;flex-shrink:0">添加</button>
            </div>
          </div>

          <div class="p-card" style="display:flex;flex-direction:column;gap:10px">
            <div style="font-size:15px;font-weight:700">课外拓展清单 <span class="num" style="font-size:12.5px;font-weight:500;color:#94a3b8">${plan.extra.filter(x => x.done).length}/${plan.extra.length}</span></div>
            <div>
              ${plan.extra.map(x => `<div class="p-list-item">
                <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1">
                  <span class="p-dot ${esc(x.subject)}"></span>
                  <span style="font-size:13.5px;${x.done ? 'color:#94a3b8;text-decoration:line-through;' : 'color:#0f172a;'}word-break:break-word">${esc(subLabel(x.subject))} · ${esc(x.text)}</span>
                </div>
                <button type="button" class="p-btn sm soft" data-del-extra="${x.id}" style="flex-shrink:0">删</button>
              </div>`).join('') || '<div style="font-size:13px;color:#94a3b8;padding:8px 0">暂无课外拓展项</div>'}
            </div>
            <div style="display:flex;gap:8px;padding-top:4px">
              <select id="addExtSub" class="p-select" style="width:88px;flex-shrink:0"><option value="chinese">语文</option><option value="math">数学</option><option value="english">英语</option><option value="science">科学</option><option value="other">其他</option></select>
              <input type="text" id="addExtTxt" class="p-input" placeholder="手动补充课外拓展…" style="flex:1">
              <button type="button" class="p-btn sm dark" id="addExtBtn" style="height:44px;padding:0 16px;flex-shrink:0">添加</button>
            </div>
          </div>

          <div class="desktop-only-ai p-card" style="display:flex;flex-direction:column;gap:10px">
            <div style="font-size:14.5px;font-weight:700">AI 接口高级配置（默认已走云端免 Key，一般无需修改）</div>
            <div class="p-grid-auto">
              <label class="p-field">服务商<select id="aiProvider" class="p-select">
                <option value="modelscope" ${aiCfg.provider === 'modelscope' ? 'selected' : ''}>魔搭社区（免费）</option>
                <option value="siliconflow" ${aiCfg.provider === 'siliconflow' ? 'selected' : ''}>硅基流动</option>
                <option value="qwen" ${aiCfg.provider === 'qwen' ? 'selected' : ''}>阿里百炼</option>
                <option value="custom" ${aiCfg.provider === 'custom' ? 'selected' : ''}>自定义</option>
              </select></label>
              <label class="p-field">接口地址<input type="text" id="aiBaseUrl" class="p-input" value="${esc(aiCfg.baseUrl)}"></label>
              <label class="p-field">视觉模型<input type="text" id="aiModel" class="p-input" value="${esc(aiCfg.model)}"></label>
              <label class="p-field">API Key（留空即用云端免 Key）<input type="password" id="aiKey" class="p-input" value="${esc(aiCfg.apiKey)}"></label>
            </div>
            <div><button type="button" class="p-btn sm soft-blue" id="saveAiBtn">保存 AI 配置</button></div>
          </div>
        </section>

        <!-- ===== TAB 2: 设进度 ===== -->
        <section id="tab-set" class="${activeTab === 'set' ? '' : 'hidden'}" style="display:flex;flex-direction:column;gap:14px">
          <div class="p-card" style="display:flex;flex-direction:column;gap:12px">
            <div style="font-size:15.5px;font-weight:700">孩子资料与作业参数</div>
            <div class="p-grid-2">
              <label class="p-field">孩子昵称<input type="text" id="sName" class="p-input" value="${esc(s.profile.name)}"></label>
              <label class="p-field">所在年级<select id="sGrade" class="p-select">
                ${[1, 2, 3, 4, 5, 6].map(g => `<option value="${g}" ${s.profile.grade === g ? 'selected' : ''}>${g} 年级</option>`).join('')}
              </select></label>
              <label class="p-field">当前学期<select id="sSem" class="p-select">
                <option value="auto" ${st.semester === 'auto' ? 'selected' : ''}>自动判断</option>
                <option value="up" ${st.semester === 'up' ? 'selected' : ''}>上册</option>
                <option value="down" ${st.semester === 'down' ? 'selected' : ''}>下册</option>
              </select></label>
              <label class="p-field">每日每科题数<input type="number" id="sPer" class="p-input" min="3" max="20" value="${st.perSubject}"></label>
              <label class="p-field">上学期开学<input type="date" id="sUp" class="p-input" value="${st.upStart}"></label>
              <label class="p-field">下学期开学<input type="date" id="sDown" class="p-input" value="${st.downStart}"></label>
              <label class="p-field">考卷题数<input type="number" id="sExam" class="p-input" min="10" max="50" value="${st.examSize}"></label>
              <label class="p-field">考试时长（分钟）<input type="number" id="sMin" class="p-input" min="10" max="90" value="${st.examMinutes}"></label>
            </div>
            <div style="display:flex;gap:14px;flex-wrap:wrap;padding:6px 0;font-size:13.5px">
              <span style="color:#64748b">开启科目：</span>
              ${Object.keys(C.semesters.up.subjects).map(k => `<label style="display:flex;align-items:center;gap:5px"><input type="checkbox" data-on="${k}" ${st.subjectsOn[k] ? 'checked' : ''} style="width:17px;height:17px;accent-color:#2563eb"> ${subName(k)}</label>`).join('')}
            </div>
          </div>

          <div class="p-card" style="display:flex;flex-direction:column;gap:12px">
            <div style="font-size:15.5px;font-weight:700">📸 课本真实目录校准（防新旧教材错位）</div>
            <div style="font-size:12.5px;color:var(--p-muted);line-height:1.5">
              对着课本目录页可<b>连拍多张</b>（如目录第 1~3 页），全部拍好后点「拍好了，开始校准」统一上传识别，自动云同步给孩子。
            </div>
            <div class="p-grid-2">
              <label class="p-field">选择要校准的科目
                <select class="p-select" id="tocSubSel">
                  ${Object.keys(C.semesters.up.subjects).map(k => {
                    const sj = Course.subject(k);
                    const pb = Course.publisherFor ? Course.publisherFor(k) : { name: '人教版' };
                    return `<option value="${k}">${subName(k)}（${sj && sj.customCalibrated ? '✅ ' : ''}${pb.name}）</option>`;
                  }).join('')}
                </select>
              </label>
              <label class="p-field">对应教材出版社（出题自动匹配）
                <select class="p-select" id="tocPubSel">
                  ${[['pep','人教版 / 统编版'],['bsd','北师大版'],['sjb','苏教版'],['wys','外研社版'],['es','教科版'],['jj','冀教版'],['general','全国通用考纲']].map(p => {
                    const curP = Course.publisherFor ? Course.publisherFor('chinese').code : 'pep';
                    return `<option value="${p[0]}" ${p[0] === curP ? 'selected' : ''}>${p[1]}</option>`;
                  }).join('')}
                </select>
              </label>
            </div>
            <div class="p-grid-2">
              <label class="p-btn sm soft-blue" style="cursor:pointer;width:100%">📷 拍一张目录页<input type="file" id="tocPhotoIn" accept="image/*" capture="environment" class="hidden"></label>
              <label class="p-btn sm soft-blue" style="cursor:pointer;width:100%">🖼️ 从相册多选<input type="file" id="tocAlbumIn" accept="image/*" multiple class="hidden"></label>
            </div>
            <div id="tocPreviewBox" class="hidden" style="display:flex;gap:8px;flex-wrap:wrap;padding:6px 0"></div>
            <div id="tocStatusTxt" style="font-size:12px;color:var(--p-muted)">当前已选 0 张目录页照片</div>
            <div class="p-grid-2">
              <button type="button" class="p-btn sm primary" id="tocSubmitBtn" style="width:100%" disabled>✅ 拍好了，开始校准</button>
              <button type="button" class="p-btn sm soft" id="tocResetBtn" style="width:100%">🔄 恢复默认目录</button>
            </div>
          </div>

          <div class="p-card" style="display:flex;flex-direction:column;gap:12px">
            <div style="font-size:15.5px;font-weight:700">教材单元进度（${Course.semester().label} 第 ${Course.weekNo()} 周）</div>
            ${Object.keys(C.semesters.up.subjects).map(k => {
              const subj = Course.subject(k), autoU = Course.unitIndex(k), ovKey = Course.unitOverrideKey(k), curOv = st.unitOverride[ovKey];
              return `<label class="p-field">${subName(k)}当前单元
                <select class="p-select" data-ov="${ovKey}">
                  <option value="" ${curOv === undefined ? 'selected' : ''}>自动推算（${esc(subj.units[autoU].title)}）</option>
                  ${subj.units.map((u, idx) => `<option value="${idx}" ${curOv === idx ? 'selected' : ''}>${esc(u.title)}</option>`).join('')}
                </select>
              </label>`;
            }).join('')}
            <button type="button" class="p-btn primary" id="saveSet" style="width:100%;margin-top:4px">保存全部设置</button>
          </div>

          ${(window.AndroidBridge && AndroidBridge.isUnifiedApp && AndroidBridge.isUnifiedApp()) ? (() => {
            const defRole = AndroidBridge.getDefaultRole ? AndroidBridge.getDefaultRole() : 'student';
            const webVer = AndroidBridge.getWebVersion ? AndroidBridge.getWebVersion() : 51;
            const isDefParent = defRole === 'parent';
            return `<div class="p-card" style="display:flex;flex-direction:column;gap:10px">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                <span style="font-size:15px;font-weight:700">📱 本机启动身份与在线更新</span>
                <span style="font-size:12px;color:var(--p-muted)">当前版本 v2.0.${webVer}</span>
              </div>
              <div style="font-size:12.5px;color:var(--p-muted);line-height:1.5">
                本机当前默认启动：<b>${isDefParent ? '👨‍👩‍👧 家长指挥官' : '👦 孩子作业端'}</b>。家长手机可设为默认家长端，孩子平板保持默认孩子端即可。
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="p-btn sm ${isDefParent ? 'soft' : 'primary'}" id="toggleDefRoleBtn">${isDefParent ? '切换为：默认启动孩子端' : '设为：本机默认家长端'}</button>
                <button type="button" class="p-btn sm soft-blue" id="checkHotUpdateBtn">🔄 检查在线更新</button>
              </div>
            </div>`;
          })() : ''}

          <details class="p-fold">
            <summary><span style="font-size:14px;font-weight:700">积分单价微调</span><span style="font-size:12.5px;color:#2563eb">展开 ▾</span></summary>
            <div class="p-grid-2" style="margin-top:12px">
              ${editable.map(k => `<label class="p-field">${Points.RULES[k].name}<input type="number" step="0.01" min="0" class="p-input" data-rv="${k}" value="${Points.val(k)}"></label>`).join('')}
            </div>
          </details>

          <details class="p-fold">
            <summary><span style="font-size:14px;font-weight:700">数据备份与恢复</span><span style="font-size:12.5px;color:#2563eb">展开 ▾</span></summary>
            <div style="margin-top:12px" class="p-grid-2">
              <button type="button" class="p-btn sm primary" id="openBackupRestoreBtn" style="width:100%">📂 导入 / 恢复备份</button>
              <button type="button" class="p-btn sm soft" id="exportBtn" style="width:100%">📤 立即导出备份</button>
            </div>
            <input type="file" id="importFile" accept=".json" class="hidden">
            <div style="font-size:12px;color:#64748b;margin-top:8px;line-height:1.5">🛡️ 每天早上 8:00 后自动导出备份至默认备份文件夹（单份约 50KB，自动保留近 7 天），随时可按日期恢复。</div>
          </details>
        </section>

        <!-- ===== TAB 3: 总题库（按出版社分类） ===== -->
        <section id="tab-bank" class="${activeTab === 'bank' ? '' : 'hidden'}" style="display:flex;flex-direction:column;gap:14px">
          ${(() => {
            if (activeTab !== 'bank') return '';
            const allQs = (window.MULTI_PUB_BANK && MULTI_PUB_BANK.listAll) ? MULTI_PUB_BANK.listAll() : [];
            const pubs = [
              { code: 'all', name: '全部出版社' },
              { code: 'pep', name: '人教 / 统编版' },
              { code: 'bsd', name: '北师大版' },
              { code: 'sjb', name: '苏教版' },
              { code: 'wys', name: '外研社版' },
              { code: 'es',  name: '教科版' },
              { code: 'jj',  name: '冀教版' },
              { code: 'general', name: '全国通用考纲' }
            ];
            const pubCounts = { all: allQs.length };
            allQs.forEach(q => { pubCounts[q.pub] = (pubCounts[q.pub] || 0) + 1; });
            const kw = bankKw.trim().toLowerCase();
            const filtered = allQs.filter(q => {
              if (bankPub !== 'all' && q.pub !== bankPub) return false;
              if (bankSub !== 'all' && q.sub !== bankSub) return false;
              if (bankGrade !== 'all') {
                const gn = Number(bankGrade);
                if (gn < (q.minG || 1) || gn > (q.maxG || 6)) return false;
              }
              if (bankKind !== 'all') {
                const k = q.kind || (q.t === 'i' ? 'fill' : (q.t === 'j' ? 'judge' : 'mcq'));
                if (k !== bankKind) return false;
              }
              if (kw && !((q.q || '').toLowerCase().includes(kw) || (q.a || '').toLowerCase().includes(kw) || (q.e || '').toLowerCase().includes(kw) || (q.unit || '').toLowerCase().includes(kw) || (q.source || '').toLowerCase().includes(kw) || (q.passage || '').toLowerCase().includes(kw) || (q.listen || '').toLowerCase().includes(kw))) return false;
              return true;
            });
            const shown = filtered.slice(0, bankLimit);
            const pubColor = { pep:'#2563eb', bsd:'#059669', sjb:'#d97706', wys:'#7c3aed', es:'#0284c7', jj:'#db2777', general:'#475569' };
            return `
              <div class="p-card" style="display:flex;flex-direction:column;gap:12px">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                  <div>
                    <div style="font-size:15.5px;font-weight:700">📚 系统总题库（按教材出版社分类）</div>
                    <div style="font-size:12px;color:#64748b;margin-top:2px">已收录全科静态题 <b>${allQs.length}</b> 道 + 数学参数化无限动态题生成器</div>
                  </div>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:6px">
                  ${pubs.map(p => {
                    const cnt = pubCounts[p.code] || 0;
                    const on = bankPub === p.code;
                    return `<button type="button" class="p-btn sm ${on ? 'dark' : 'soft'}" data-bpub="${p.code}" style="height:34px;padding:0 11px;font-size:12px">${p.name} (${cnt})</button>`;
                  }).join('')}
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
                  <select id="bankGradeSel" class="p-select" style="width:104px;height:40px;flex-shrink:0">
                    <option value="all" ${bankGrade === 'all' ? 'selected' : ''}>全部年级</option>
                    ${[1,2,3,4,5,6].map(g => `<option value="${g}" ${String(bankGrade) === String(g) ? 'selected' : ''}>${g}年级</option>`).join('')}
                  </select>
                  <select id="bankSubSel" class="p-select" style="width:104px;height:40px;flex-shrink:0">
                    <option value="all" ${bankSub === 'all' ? 'selected' : ''}>全部学科</option>
                    <option value="chinese" ${bankSub === 'chinese' ? 'selected' : ''}>语文</option>
                    <option value="math" ${bankSub === 'math' ? 'selected' : ''}>数学</option>
                    <option value="english" ${bankSub === 'english' ? 'selected' : ''}>英语</option>
                    <option value="science" ${bankSub === 'science' ? 'selected' : ''}>科学</option>
                  </select>
                  <select id="bankKindSel" class="p-select" style="width:108px;height:40px;flex-shrink:0">
                    <option value="all" ${bankKind === 'all' ? 'selected' : ''}>全部题型</option>
                    <option value="mcq" ${bankKind === 'mcq' ? 'selected' : ''}>选择题</option>
                    <option value="fill" ${bankKind === 'fill' ? 'selected' : ''}>填空题</option>
                    <option value="reading" ${bankKind === 'reading' ? 'selected' : ''}>阅读理解</option>
                    <option value="listening" ${bankKind === 'listening' ? 'selected' : ''}>听力题</option>
                    <option value="judge" ${bankKind === 'judge' ? 'selected' : ''}>判断题</option>
                  </select>
                  <input type="text" id="bankSearchIn" class="p-input" style="flex:1;min-width:140px;height:40px" placeholder="搜索题干 / 短文 / 黄冈 / 53..." value="${esc(bankKw)}">
                </div>
                <div style="font-size:12px;color:#64748b">当前筛选命中 <b>${filtered.length}</b> 道题（显示前 ${shown.length} 道）</div>
              </div>
              <div style="display:flex;flex-direction:column;gap:10px">
                ${shown.length ? shown.map((q, idx) => {
                  const pc = pubColor[q.pub] || '#2563eb';
                  const kMap = { mcq: '选择题', fill: '填空题', reading: '📖 阅读理解', listening: '🔊 听力题', judge: '判断题' };
                  const kKey = q.kind || (q.t === 'i' ? 'fill' : (q.t === 'j' ? 'judge' : 'mcq'));
                  return `<div class="p-card" style="padding:13px 14px;display:flex;flex-direction:column;gap:7px">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap">
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                        <span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;color:#fff;background:${pc}">${esc(q.pubLabel)}</span>
                        <span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;color:#b45309;background:#fef3c7">${esc(q.grade || '同步')}</span>
                        <span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;color:#334155;background:#f1f5f9">${esc(q.subLabel)} · ${kMap[kKey] || '选择题'}</span>
                        ${q.source ? `<span style="display:inline-block;padding:2px 7px;border-radius:999px;font-size:11px;font-weight:600;color:#1d4ed8;background:#eff6ff">${esc(q.source)}</span>` : ''}
                      </div>
                      <span style="font-size:11px;color:#94a3b8">#${idx + 1}</span>
                    </div>
                    ${q.passage ? `<div style="font-size:12.5px;color:#334155;background:#f8fafc;border-left:3px solid #2563eb;padding:7px 10px;border-radius:8px;line-height:1.6;white-space:pre-wrap"><b>📖 阅读短文：</b>${esc(q.passage)}</div>` : ''}
                    ${q.listen ? `<div style="font-size:12.5px;color:#0f766e;background:#f0fdfa;border-left:3px solid #0d9488;padding:7px 10px;border-radius:8px;line-height:1.5"><b>🔊 听力原文：</b>${esc(q.listen)}</div>` : ''}
                    <div style="font-size:14px;font-weight:600;color:#0f172a;line-height:1.5">${esc(q.q)}</div>
                    ${q.o && q.o.length ? `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:2px">
                      ${q.o.map((opt, oi) => {
                        const isAns = String(opt) === String(q.a);
                        return `<div style="font-size:12.5px;padding:5px 8px;border-radius:9px;border:1px solid ${isAns ? '#10b981' : '#e2e8f0'};background:${isAns ? '#ecfdf5' : '#f8fafc'};color:${isAns ? '#047857' : '#334155'};font-weight:${isAns ? '700' : '400'}">${['A','B','C','D'][oi] || ''}. ${esc(opt)}${isAns ? ' ✓' : ''}</div>`;
                      }).join('')}
                    </div>` : `<div style="font-size:12.5px;color:#047857;font-weight:700">标准答案：${esc(q.a)}</div>`}
                    ${q.e ? `<div style="font-size:12px;color:#64748b;background:#f8fafc;padding:6px 9px;border-radius:9px;line-height:1.5">💡 解析：${esc(q.e)}</div>` : ''}
                  </div>`;
                }).join('') : `<div class="p-card" style="text-align:center;color:#94a3b8;padding:28px 16px">当前筛选条件下暂无题目，请切换出版社或清空搜索词。</div>`}
                ${filtered.length > shown.length ? `<button type="button" class="p-btn soft-blue" id="bankLoadMoreBtn" style="width:100%">加载更多题目（剩余 ${filtered.length - shown.length} 道）</button>` : ''}
              </div>
            `;
          })()}
        </section>

        <!-- ===== TAB 4: 赏金账 ===== -->
        <section id="tab-pts" class="${activeTab === 'pts' ? '' : 'hidden'}" style="display:flex;flex-direction:column;gap:14px">
          <div class="p-card" style="display:flex;flex-direction:column;gap:12px">
            <div style="font-size:15.5px;font-weight:700">赏金奖惩与背诵验收</div>
            <div class="p-grid-2">
              <input type="number" step="0.05" id="pPts" class="p-input" placeholder="金额（如 0.5 或 -0.2）">
              <input type="text" id="pNote" class="p-input" placeholder="原因备注">
            </div>
            <button type="button" class="p-btn dark" id="pAward" style="width:100%">确认发放 / 扣除</button>
            <button type="button" class="p-btn soft-green" id="reciteBtn" style="width:100%">古诗/课文背诵过关（+${fmt(Points.val('recite'))} 分）</button>
          </div>

          <div class="p-card" style="display:flex;flex-direction:column;gap:10px">
            <div style="font-size:15.5px;font-weight:700">最近 14 天战报</div>
            <div class="p-table-wrap">
              <table><tr><th>日期</th><th>签到</th><th>基础完成率</th><th>专项完成率</th>${Course.enabledSubjects().map(x => `<th>${subName(x)}</th>`).join('')}<th>英语跟读</th><th>当日赚取</th></tr>
              ${days.map(d => { const day = s.daily[d] || { homework: {} }; const rp = s.repeatStats[d]; const spD = Points.specialProgress ? Points.specialProgress(d) : { rate: 0 }; const pts = Points.round2(s.points.log.filter(l => l.date === d && l.pts > 0).reduce((a, b) => a + b.pts, 0));
                return `<tr><td>${d.slice(5)}</td><td>${s.checkins.includes(d) ? '✓' : '-'}</td><td>${Points.completionRate(d)}%</td><td style="color:${spD.rate > 0 ? '#d97706' : '#94a3b8'};font-weight:${spD.rate > 0 ? '700' : '400'}">${spD.rate}%</td>${Course.enabledSubjects().map(x => { const h = day.homework[x]; return `<td>${h && h.submitted ? h.correct + '/' + h.total : '-'}</td>`; }).join('')}<td>${rp ? rp.count + '句' : '-'}</td><td><b>${fmt(pts)} 分</b></td></tr>`; }).join('')}</table>
            </div>
          </div>

          <div class="p-card" style="display:flex;flex-direction:column;gap:10px">
            <div style="font-size:15.5px;font-weight:700">赏金兑换项目</div>
            <div>
              ${s.rewards.map(r => `<div class="p-list-item">
                <span style="font-size:13.5px">${esc(r.name)} <b style="color:#2563eb;margin-left:6px">${fmt(r.cost)} 分</b></span>
                <button type="button" class="p-btn sm soft" data-delrw="${r.id}">删</button>
              </div>`).join('')}
            </div>
            <div style="display:flex;gap:8px;padding-top:4px">
              <input type="text" id="rwName" class="p-input" placeholder="新兑换项目" style="flex:1">
              <input type="number" step="0.5" id="rwCost" class="p-input" placeholder="元" style="width:82px;flex-shrink:0">
              <button type="button" class="p-btn sm dark" id="rwAdd" style="height:44px;padding:0 16px;flex-shrink:0">添加</button>
            </div>
          </div>
        </section>
      </main>

      <!-- 底部磨砂 4 栏导航 -->
      <nav class="p-bottom-nav">
        <div class="p-bottom-inner">
          <button type="button" class="p-nav-btn ${activeTab === 'hw' ? 'active' : ''}" data-ptab="hw">${ICO.navHw}<span>发作业</span></button>
          <button type="button" class="p-nav-btn ${activeTab === 'set' ? 'active' : ''}" data-ptab="set">${ICO.navSet}<span>设进度</span></button>
          <button type="button" class="p-nav-btn ${activeTab === 'bank' ? 'active' : ''}" data-ptab="bank">${ICO.navBank}<span>总题库</span></button>
          <button type="button" class="p-nav-btn ${activeTab === 'pts' ? 'active' : ''}" data-ptab="pts">${ICO.navPts}<span>赏金账</span></button>
        </div>
      </nav>
    </div>`;

    // 底部 4 栏切换
    document.querySelectorAll('[data-ptab]').forEach(b => b.onclick = () => {
      activeTab = b.dataset.ptab;
      renderPanel();
      window.scrollTo(0, 0);
    });

    // 总题库筛选与加载更多
    document.querySelectorAll('[data-bpub]').forEach(b => b.onclick = () => {
      bankPub = b.dataset.bpub;
      bankLimit = 30;
      renderPanel();
    });
    if ($('#bankGradeSel')) $('#bankGradeSel').onchange = () => {
      bankGrade = $('#bankGradeSel').value;
      bankLimit = 30;
      renderPanel();
    };
    if ($('#bankSubSel')) $('#bankSubSel').onchange = () => {
      bankSub = $('#bankSubSel').value;
      bankLimit = 30;
      renderPanel();
    };
    if ($('#bankKindSel')) $('#bankKindSel').onchange = () => {
      bankKind = $('#bankKindSel').value;
      bankLimit = 30;
      renderPanel();
    };
    if ($('#bankSearchIn')) {
      let tmr = null;
      $('#bankSearchIn').oninput = () => {
        clearTimeout(tmr);
        tmr = setTimeout(() => {
          bankKw = $('#bankSearchIn').value;
          bankLimit = 30;
          renderPanel();
          const inp = $('#bankSearchIn');
          if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
        }, 280);
      };
    }
    if ($('#bankLoadMoreBtn')) $('#bankLoadMoreBtn').onclick = () => {
      bankLimit += 40;
      renderPanel();
    };

    $('#lockBtn').onclick = () => { saveRememberedPin(false); unlocked = false; render(); };
    if ($('#headerSyncBtn')) $('#headerSyncBtn').onclick = async () => {
      UI.toast('🔄 正在同步最新作业与复核状态…');
      await Store.sync(false);
      checkNewPendingReviews(true);
      checkAdminWebUpdate();
      render();
    };
    if ($('#toStudentBtn')) $('#toStudentBtn').onclick = () => AndroidBridge.openRole('student');
    if ($('#toggleDefRoleBtn')) $('#toggleDefRoleBtn').onclick = () => {
      const cur = AndroidBridge.getDefaultRole ? AndroidBridge.getDefaultRole() : 'student';
      const next = cur === 'parent' ? 'student' : 'parent';
      AndroidBridge.setDefaultRole(next);
      UI.toast(next === 'parent' ? '✅ 已设为本机默认家长端，下次打开直进家长端' : '✅ 已恢复本机默认孩子端');
      render();
    };
    if ($('#checkHotUpdateBtn')) $('#checkHotUpdateBtn').onclick = () => {
      if (AndroidBridge.checkUpdateNow) AndroidBridge.checkUpdateNow();
    };
    document.querySelectorAll('[data-sw-child]').forEach(b => b.onclick = async () => {
      UI.toast('正在切换孩子档案…');
      await Store.switchChild(b.dataset.swChild);
      render();
    });
    $('#addChildBtn').onclick = () => {
      UI.modal(`<h3 style="margin-top:0">添加双胞胎 / 第二个孩子</h3>
        <div style="color:#64748b;font-size:13px;margin-bottom:14px">共用同一个家庭配对码，积分、军衔、错题本各自独立；同班可一键同时发作业，不同班可切换名字单独发。</div>
        <div style="display:flex;flex-direction:column;gap:12px">
          <label class="p-field">孩子昵称（如：二宝、妹妹）<input type="text" id="newChName" class="p-input" value="二宝"></label>
          <label class="p-field">所在年级<select id="newChGrade" class="p-select">
            ${[1, 2, 3, 4, 5, 6].map(g => `<option value="${g}" ${g === s.profile.grade ? 'selected' : ''}>${g} 年级</option>`).join('')}
          </select></label>
        </div>
        <div class="row" style="justify-content:flex-end;margin-top:16px;gap:10px">
          <button type="button" class="p-btn sm soft" onclick="UI.close()">取消</button>
          <button type="button" class="p-btn sm primary" id="newChOk">创建并切换过去</button>
        </div>`);
      $('#newChOk').onclick = async () => {
        const nm = ($('#newChName').value || '').trim() || '二宝';
        const gr = Number($('#newChGrade').value) || 3;
        UI.close();
        UI.toast('正在创建独立档案…');
        await Store.addChild(nm, gr);
        UI.toast(`已添加「${nm}」`);
        render();
      };
    };

    if ($('#broadcastNowBtn')) $('#broadcastNowBtn').onclick = async () => {
      const p = Store.plan();
      await Store.broadcastHomework(p.school, p.extra);
      UI.toast(`已同步下发给全部 ${children.length} 个孩子`);
    };

    if ($('#scanJoinFamilyBtn')) $('#scanJoinFamilyBtn').onclick = () => {
      if (!window.QRScan) return UI.toast('扫码模块未加载');
      QRScan.open(async code => {
        Store.setFamilyCode(code);
        UI.toast('☁️ 已扫描家庭二维码，正在同步家庭数据…');
        const r = await Store.pullFromCloudForce();
        if (r.ok) UI.toast('✅ 已加入家庭并同步完成！');
        else { await Store.pushToCloudForce(); UI.toast('✅ 已加入该家庭'); }
        render();
      }, '扫码加入已有家庭');
    };
    if ($('#syncNowCloudBtn')) $('#syncNowCloudBtn').onclick = async () => {
      const r = await Store.pullFromCloudForce();
      if (r.ok) UI.toast('已同步最新云端数据');
      else { const p = await Store.pushToCloudForce(); UI.toast(p.ok ? '已同步到云端' : p.msg); }
      render();
    };

    // 多图上传 & AI 拆单
    const renderDdPreviews = () => {
      const box = $('#ddImgPreview'), stEl = $('#ddImgStatus'), clr = $('#ddClearImgs');
      if (!ddImages.length) {
        box.classList.add('hidden'); box.innerHTML = '';
        clr.classList.add('hidden');
        stEl.textContent = '当前已选 0 张照片';
        return;
      }
      stEl.innerHTML = `<b style="color:#059669">已添加 ${ddImages.length} 张照片</b>`;
      clr.classList.remove('hidden');
      box.classList.remove('hidden');
      box.innerHTML = ddImages.map((src, i) => `<div style="position:relative;display:inline-block">
        <img src="${src}" style="height:108px;border-radius:12px;border:1px solid #e2e8f0">
        <button type="button" data-rm-img="${i}" style="position:absolute;top:-6px;right:-6px;width:22px;height:22px;border-radius:50%;border:none;background:#dc2626;color:#fff;cursor:pointer;font-size:12px">✕</button>
      </div>`).join('');
      box.querySelectorAll('[data-rm-img]').forEach(b => b.onclick = () => { ddImages.splice(Number(b.dataset.rmImg), 1); renderDdPreviews(); });
    };
    const addDdFiles = async files => {
      if (!files || !files.length) return;
      for (const f of Array.from(files)) {
        if (ddImages.length >= 9) { UI.toast('最多同时上传 9 张照片'); break; }
        try { ddImages.push(await AIHelper.compressImage(f, 1200, 0.8)); } catch (err) { UI.toast('读取图片失败：' + err.message); }
      }
      renderDdPreviews();
    };
    $('#ddCamFile').onchange = e => { addDdFiles(e.target.files); e.target.value = ''; };
    $('#ddImgFile').onchange = e => { addDdFiles(e.target.files); e.target.value = ''; };
    $('#ddClearImgs').onclick = () => { ddImages = []; renderDdPreviews(); };
    if (ddImages.length) renderDdPreviews();
    document.onpaste = async e => {
      const items = (e.clipboardData && e.clipboardData.items) || [];
      const fs = [];
      for (const it of items) if (it.type && it.type.startsWith('image/')) { const f = it.getAsFile(); if (f) fs.push(f); }
      if (fs.length) { await addDdFiles(fs); UI.toast(`已粘贴 ${fs.length} 张截图`); }
    };
    $('#ddParseBtn').onclick = async () => {
      const rawText = $('#ddRawText').value.trim();
      if (!ddImages.length && !rawText) return UI.toast('请先拍照/选择作业图片，或粘贴作业文字');
      $('#ddParseBtn').disabled = true;
      $('#ddParseMsg').textContent = ddImages.length ? `正在识别 ${ddImages.length} 张照片并拆分清单…` : '正在解析作业清单…';
      try {
        const res = await AIHelper.parseDingTalkHomework(ddImages, rawText);
        const p = Store.plan();
        if (!Array.isArray(p.school)) p.school = [];
        const normKey = x => (x.subject || 'other') + '|' + String(x.text || '').replace(/[\s。，、；;：:!！?？]/g, '');
        const seen = new Set(p.school.map(normKey));
        let addedCount = 0;
        (res.school || []).forEach(item => {
          const k = normKey(item);
          if (!item || !item.text || seen.has(k)) return;
          seen.add(k);
          p.school.push(item);
          addedCount++;
        });
        if (!p.extra || !p.extra.length) p.extra = Store.defaultExtra();
        p.extraInited = true;
        if (addedCount > 0) p.schoolAwarded = false;
        if ($('#ddBroadcastAll') && $('#ddBroadcastAll').checked) {
          await Store.broadcastHomework(p.school, p.extra);
          UI.toast(addedCount > 0 ? `已补充 ${addedCount} 项作业并同步给全部 ${children.length} 个孩子（共 ${p.school.length} 项）` : `识别到的作业均已在清单中，已同步全部 ${children.length} 个孩子`);
        } else {
          Store.save();
          UI.toast(addedCount > 0 ? `已补充添加 ${addedCount} 项学校作业（当前共 ${p.school.length} 项）` : `识别到的作业均已在清单中，未重复添加`);
        }
        ddImages = [];
        render();
      } catch (err) {
        $('#ddParseBtn').disabled = false;
        $('#ddParseMsg').innerHTML = '<span style="color:#dc2626">' + esc(err.message) + '</span>';
      }
    };
    // 自动加载待复核作业照片 + 绑定放大查看 / 判正确 / 打回订正按钮
    const docCodeNow = Store.cloudDocCode ? Store.cloudDocCode() : Store.getFamilyCode();
    const syncUrlNow = Store.cloudSyncUrl ? Store.cloudSyncUrl() : 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/cf-sync';
    const openLightbox = (src) => {
      const old = document.getElementById('pPhotoLightbox');
      if (old) old.remove();
      let scale = 1, rot = 0, tx = 0, ty = 0;
      const ov = document.createElement('div');
      ov.id = 'pPhotoLightbox';
      ov.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.95);display:flex;flex-direction:column;touch-action:none;user-select:none;-webkit-user-select:none';
      ov.innerHTML = `
        <div style="flex-shrink:0;display:flex;align-items:center;justify-content:space-between;padding:12px 14px;background:rgba(15,23,42,.85);color:#fff;gap:8px;flex-wrap:wrap">
          <div style="font-size:13px;color:#cbd5e1" id="lbZoomLbl">100% · 双指捏合/双击放大 · 单指拖动</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" id="lbRotBtn" style="border:none;border-radius:10px;padding:7px 12px;background:#334155;color:#fff;font-size:13px;font-weight:700;cursor:pointer">↻ 旋转90°</button>
            <button type="button" id="lbZoomIn" style="border:none;border-radius:10px;padding:7px 12px;background:#2563eb;color:#fff;font-size:13px;font-weight:700;cursor:pointer">🔍+</button>
            <button type="button" id="lbZoomOut" style="border:none;border-radius:10px;padding:7px 12px;background:#334155;color:#fff;font-size:13px;font-weight:700;cursor:pointer">🔍-</button>
            <button type="button" id="lbResetBtn" style="border:none;border-radius:10px;padding:7px 12px;background:#334155;color:#fff;font-size:13px;font-weight:700;cursor:pointer">重置</button>
            <button type="button" id="lbCloseBtn" style="border:none;border-radius:10px;padding:7px 14px;background:#dc2626;color:#fff;font-size:13px;font-weight:700;cursor:pointer">✕ 关闭</button>
          </div>
        </div>
        <div id="lbStage" style="flex:1;overflow:hidden;position:relative;display:flex;align-items:center;justify-content:center;cursor:grab">
          <img id="lbImg" src="${esc(src)}" draggable="false" style="max-width:96vw;max-height:84vh;transform-origin:center center;transition:transform .08s linear;will-change:transform;pointer-events:none">
        </div>`;
      document.body.appendChild(ov);
      const imgEl = document.getElementById('lbImg');
      const stage = document.getElementById('lbStage');
      const lbl = document.getElementById('lbZoomLbl');
      const apply = (smooth) => {
        scale = Math.max(0.6, Math.min(6, scale));
        imgEl.style.transition = smooth ? 'transform .16s ease' : 'none';
        imgEl.style.transform = `translate3d(${tx}px,${ty}px,0) scale(${scale}) rotate(${rot}deg)`;
        if (lbl) lbl.textContent = `${Math.round(scale * 100)}% · 双指捏合/双击放大 · 单指拖动`;
      };
      document.getElementById('lbCloseBtn').onclick = () => ov.remove();
      document.getElementById('lbRotBtn').onclick = () => { rot = (rot + 90) % 360; apply(true); };
      document.getElementById('lbZoomIn').onclick = () => { scale = Math.min(6, scale * 1.45); apply(true); };
      document.getElementById('lbZoomOut').onclick = () => { scale = Math.max(0.6, scale / 1.45); if (scale <= 1.05) { tx = 0; ty = 0; } apply(true); };
      document.getElementById('lbResetBtn').onclick = () => { scale = 1; rot = 0; tx = 0; ty = 0; apply(true); };

      let dragging = false, sx = 0, sy = 0, otx = 0, oty = 0;
      let pinchDist0 = 0, pinchScale0 = 1, lastTap = 0;
      const dist2 = (t1, t2) => Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);

      stage.addEventListener('touchstart', e => {
        if (e.touches.length === 2) {
          dragging = false;
          pinchDist0 = dist2(e.touches[0], e.touches[1]);
          pinchScale0 = scale;
        } else if (e.touches.length === 1) {
          const now = Date.now();
          if (now - lastTap < 280) {
            scale = scale > 1.3 ? 1 : 2.6;
            if (scale === 1) { tx = 0; ty = 0; }
            apply(true);
            lastTap = 0;
            return;
          }
          lastTap = now;
          dragging = true;
          sx = e.touches[0].clientX; sy = e.touches[0].clientY;
          otx = tx; oty = ty;
        }
      }, { passive: true });
      stage.addEventListener('touchmove', e => {
        if (e.cancelable) e.preventDefault();
        if (e.touches.length === 2 && pinchDist0 > 10) {
          scale = pinchScale0 * (dist2(e.touches[0], e.touches[1]) / pinchDist0);
          apply(false);
        } else if (e.touches.length === 1 && dragging) {
          tx = otx + (e.touches[0].clientX - sx);
          ty = oty + (e.touches[0].clientY - sy);
          apply(false);
        }
      }, { passive: false });
      stage.addEventListener('touchend', () => { dragging = false; pinchDist0 = 0; });

      stage.addEventListener('mousedown', e => {
        dragging = true; sx = e.clientX; sy = e.clientY; otx = tx; oty = ty;
        stage.style.cursor = 'grabbing';
      });
      stage.addEventListener('mousemove', e => {
        if (!dragging) return;
        tx = otx + (e.clientX - sx); ty = oty + (e.clientY - sy);
        apply(false);
      });
      stage.addEventListener('mouseup', () => { dragging = false; stage.style.cursor = 'grab'; });
      stage.addEventListener('dblclick', () => { scale = scale > 1.3 ? 1 : 2.6; if (scale === 1) { tx = 0; ty = 0; } apply(true); });
      stage.addEventListener('wheel', e => {
        e.preventDefault();
        scale *= (e.deltaY < 0 ? 1.18 : 0.85);
        if (scale <= 1.05) { tx = 0; ty = 0; }
        apply(false);
      }, { passive: false });
    };
    const bindZoomImgs = (root) => {
      (root || document).querySelectorAll('[data-zoom-src]').forEach(img => {
        img.onclick = () => openLightbox(img.dataset.zoomSrc);
      });
    };
    bindZoomImgs(document);
    [].concat(plan.school || [], plan.extra || []).forEach(it => {
      const pr = it && it.parentReview;
      if (!pr || pr.status !== 'pending' || !pr.appealId || !pr.photoCount || appealPhotoCache[pr.appealId] || !docCodeNow) return;
      fetch(syncUrlNow + '?action=appeal_photos&code=' + encodeURIComponent(docCodeNow) + '&appealId=' + encodeURIComponent(pr.appealId) + '&count=' + pr.photoCount + '&_=' + Date.now(), { cache: 'no-store' })
        .then(r => r.json())
        .then(d => {
          const photos = (d && d.ok && Array.isArray(d.photos)) ? d.photos : [];
          appealPhotoCache[pr.appealId] = photos;
          const box = document.getElementById('apPhotos_' + pr.appealId);
          if (box) {
            box.innerHTML = photos.length
              ? photos.map(src => `<img src="${src}" data-zoom-src="${esc(src)}" style="height:108px;border-radius:10px;border:1px solid #cbd5e1;cursor:zoom-in" title="点击放大查看">`).join('')
              : '<span style="font-size:12.5px;color:#94a3b8">未能加载到照片</span>';
            bindZoomImgs(box);
          }
        }).catch(() => {});
    });
    const handleReviewDecision = (id, isExtra, approve) => {
      const p = Store.plan();
      const list = isExtra ? p.extra : p.school;
      const it = list.find(x => x.id === id);
      if (!it) return;
      const noteEl = document.getElementById('apNote_' + id);
      const note = noteEl ? noteEl.value.trim() : '';
      it.parentReview = Object.assign({}, it.parentReview || {}, {
        status: approve ? 'approved' : 'rejected',
        parentNote: note || (approve ? '家长复核确认全对（AI 误判已纠正）' : '家长复核确认有错，请订正后重新拍照提交'),
        reviewedAt: Date.now()
      });
      it.updatedAt = Date.now();
      if (approve) {
        it.done = true;
        it.verdict = 'all_right';
        if (isExtra) Points.extraTaskDone(Store.today(), it.id, it.text);
        else Points.checkSchoolPlan(Store.today());
      } else {
        it.done = false;
        it.verdict = 'needs_correction';
      }
      Store.save();
      UI.toast(approve ? '✅ 已判正确并自动给孩子记分！' : '↩️ 已打回订正，孩子端将立刻收到提示');
      render();
    };
    document.querySelectorAll('[data-ap-approve]').forEach(b => b.onclick = () => handleReviewDecision(b.dataset.apApprove, b.dataset.apExtra === '1', true));
    document.querySelectorAll('[data-ap-reject]').forEach(b => b.onclick = () => handleReviewDecision(b.dataset.apReject, b.dataset.apExtra === '1', false));

    document.querySelectorAll('[data-done-school]').forEach(b => b.onclick = () => {
      const p = Store.plan();
      const it = p.school.find(x => x.id === b.dataset.doneSchool);
      if (!it) return;
      it.done = !it.done;
      Store.save();
      if (it.done) Points.checkSchoolPlan(Store.today());
      render();
    });
    document.querySelectorAll('[data-del-school]').forEach(b => b.onclick = () => {
      const id = b.dataset.delSchool;
      const p = Store.plan(); p.school = p.school.filter(x => x.id !== id);
      if (Store.markPlanDeleted) Store.markPlanDeleted(id);
      Store.save(); render();
    });
    if ($('#clearAllSchoolBtn')) $('#clearAllSchoolBtn').onclick = () => {
      const p = Store.plan();
      if (!p.school.length) return;
      UI.modal(`<h3 style="margin-top:0">确认清空今日学校作业？</h3>
        <div style="color:#64748b;font-size:13.5px;margin-bottom:16px">将一次性清空今日清单中的全部 <b>${p.school.length}</b> 条学校作业（不影响课外拓展清单）。</div>
        <div class="row" style="justify-content:flex-end;gap:10px">
          <button type="button" class="p-btn sm soft" onclick="UI.close()">取消</button>
          <button type="button" class="p-btn sm soft-red" id="confirmClearSchBtn">确认清空</button>
        </div>`);
      $('#confirmClearSchBtn').onclick = () => {
        p.school.forEach(x => { if (x && x.id && Store.markPlanDeleted) Store.markPlanDeleted(x.id); });
        p.school = [];
        Store.save();
        UI.close();
        UI.toast('已清空今日学校作业清单');
        render();
      };
    };
    const nextMain = document.querySelector('#adminApp .p-main');
    if (nextMain && savedMainTop > 0) nextMain.scrollTop = savedMainTop;
    if (adminRootEl && savedAppTop > 0) adminRootEl.scrollTop = savedAppTop;
    document.querySelectorAll('[data-del-extra]').forEach(b => b.onclick = () => {
      const id = b.dataset.delExtra;
      const p = Store.plan();
      p.extra = p.extra.filter(x => x.id !== id);
      if (Store.markPlanDeleted) Store.markPlanDeleted(id);
      Store.saveExtraTemplate(p.extra);
      Store.save(); render();
    });
    $('#addSchBtn').onclick = () => {
      const txt = $('#addSchTxt').value.trim(); if (!txt) return;
      Store.plan().school.push({ id: Store.uid(), subject: $('#addSchSub').value, text: txt, done: false, feedback: '' });
      Store.save(); render();
    };
    $('#addExtBtn').onclick = () => {
      const txt = $('#addExtTxt').value.trim(); if (!txt) return;
      const p = Store.plan();
      p.extra.push({ id: Store.uid(), subject: $('#addExtSub').value, text: txt, action: '', done: false, feedback: '' });
      Store.saveExtraTemplate(p.extra);
      Store.save(); render();
    };

    if ($('#aiProvider')) $('#aiProvider').onchange = e => {
      const pr = AIHelper.PRESETS[e.target.value];
      if (pr && pr.baseUrl) { $('#aiBaseUrl').value = pr.baseUrl; $('#aiModel').value = pr.model; }
    };
    if ($('#saveAiBtn')) $('#saveAiBtn').onclick = async () => {
      st.aiConfig = {
        provider: $('#aiProvider').value,
        baseUrl: $('#aiBaseUrl').value.trim(),
        model: $('#aiModel').value.trim(),
        apiKey: $('#aiKey').value.trim()
      };
      Store.save();
      UI.toast('AI 配置已保存');
      render();
    };

    if ($('#ghSaveBtn')) $('#ghSaveBtn').onclick = async () => {
      const prov = $('#cloudProvider').value;
      const tk = $('#ghToken').value.trim(), gid = $('#ghGistId').value.trim();
      if (!tk) return UI.toast('请先填写私人令牌');
      try {
        if (gid) {
          Store.setCloud(tk, gid, prov);
          const r = await Store.pullFromCloudForce();
          UI.toast(r.ok ? '绑定成功：' + r.msg : '已绑定');
        } else {
          await Store.createCloudGist(tk, prov);
          UI.toast('高级同步创建成功');
        }
        render();
      } catch (e) { UI.toast(e.message); }
    };
    if ($('#ghPushBtn')) $('#ghPushBtn').onclick = async () => { const r = await Store.pushToCloudForce(); UI.toast(r.msg); render(); };
    if ($('#ghPullBtn')) $('#ghPullBtn').onclick = async () => { const r = await Store.pullFromCloudForce(); UI.toast(r.msg); render(); };
    if ($('#ghClearBtn')) $('#ghClearBtn').onclick = () => { Store.setCloud('', ''); UI.toast('已关闭高级同步'); render(); };
    fetch('/api/info').then(r => r.json()).then(info => {
      const box = $('#syncInfoBox');
      if (box) box.innerHTML = `局域网地址：<b style="user-select:all">${esc(info.url)}</b>`;
    }).catch(() => {});

    $('#chgPinBtn').onclick = () => {
      UI.modal(`<h3 style="margin-top:0">修改家长密码</h3>
        <div style="display:flex;flex-direction:column;gap:12px">
          <label class="p-field">新密码（至少 4 位）<input type="password" id="np1" class="p-input"></label>
          <label class="p-field">再输入一次<input type="password" id="np2" class="p-input"></label>
          <div id="npErr" style="color:#dc2626;font-size:13px"></div>
        </div>
        <div class="row" style="justify-content:flex-end;margin-top:16px;gap:10px"><button type="button" class="p-btn sm soft" onclick="UI.close()">取消</button><button type="button" class="p-btn sm primary" id="npOk">保存新密码</button></div>`);
      $('#npOk').onclick = () => {
        const a = $('#np1').value.trim(), b = $('#np2').value.trim();
        if (a !== b) { $('#npErr').textContent = '两次输入不一致'; return; }
        const res = Store.setPin(a);
        if (!res.ok) { $('#npErr').textContent = res.msg; return; }
        UI.close(); UI.toast('家长密码已更新');
      };
    };

    $('#saveSet').onclick = async () => {
      const oldGrade = Course.grade();
      const newGrade = Number($('#sGrade').value) || 3;
      s.profile.name = $('#sName').value.trim() || '小特种兵';
      s.profile.grade = newGrade;
      const chList = Store.getChildren().map(c => c.id === Store.getChildId() ? Object.assign({}, c, { name: s.profile.name, grade: newGrade }) : c);
      localStorage.setItem('tbxx_children_list', JSON.stringify(chList));
      if (Store.getChildId() === 'c1') s.children = chList;
      st.semester = $('#sSem').value; st.upStart = $('#sUp').value || st.upStart; st.downStart = $('#sDown').value || st.downStart;
      st.perSubject = Math.min(20, Math.max(3, Number($('#sPer').value) || 5));
      st.examSize = Math.min(50, Math.max(10, Number($('#sExam').value) || 20));
      st.examMinutes = Math.min(90, Math.max(10, Number($('#sMin').value) || 30));
      document.querySelectorAll('[data-on]').forEach(c => st.subjectsOn[c.dataset.on] = c.checked);
      if (oldGrade <= 2 && newGrade >= 3) st.subjectsOn.english = true;
      document.querySelectorAll('[data-ov]').forEach(sel => { if (sel.value === '') delete st.unitOverride[sel.dataset.ov]; else st.unitOverride[sel.dataset.ov] = Number(sel.value); });
      document.querySelectorAll('[data-rv]').forEach(inp => { const k = inp.dataset.rv; if (inp.value !== '' && Number(inp.value) !== Points.RULES[k].value) st.ruleValues[k] = Number(inp.value); else delete st.ruleValues[k]; });
      Store.save();
      UI.toast('设置已保存并同步');
      render();
    };

    const renderTocPreviews = () => {
      const box = $('#tocPreviewBox'), stEl = $('#tocStatusTxt'), subBtn = $('#tocSubmitBtn');
      if (!box || !stEl || !subBtn) return;
      if (!tocImages.length) {
        box.classList.add('hidden'); box.innerHTML = '';
        stEl.textContent = '当前已选 0 张目录页照片';
        subBtn.disabled = true;
        return;
      }
      stEl.innerHTML = `<b style="color:#059669">已添加 ${tocImages.length} 张目录页照片</b>（可继续补拍或直接点开始校准）`;
      subBtn.disabled = false;
      box.classList.remove('hidden');
      box.innerHTML = tocImages.map((src, i) => `<div style="position:relative;display:inline-block">
        <img src="${src}" style="height:96px;border-radius:10px;border:1px solid #e2e8f0">
        <button type="button" data-del-toc="${i}" style="position:absolute;top:-6px;right:-6px;width:22px;height:22px;border-radius:50%;border:none;background:#0f172a;color:#fff;font-size:12px;cursor:pointer">×</button>
      </div>`).join('');
      box.querySelectorAll('[data-del-toc]').forEach(b => b.onclick = () => {
        tocImages.splice(Number(b.dataset.delToc), 1);
        renderTocPreviews();
      });
    };
    renderTocPreviews();
    const addTocFiles = async files => {
      if (!files || !files.length) return;
      const stEl = $('#tocStatusTxt');
      if (stEl) stEl.textContent = '⏳ 正在处理目录页照片…';
      for (const f of Array.from(files)) {
        if (tocImages.length >= 5) { UI.toast('最多添加 5 张目录页照片'); break; }
        try { tocImages.push(await AIHelper.compressImage(f, 1400, 0.85)); } catch (e) {}
      }
      renderTocPreviews();
    };
    if ($('#tocPhotoIn')) $('#tocPhotoIn').onchange = e => { addTocFiles(e.target.files); e.target.value = ''; };
    if ($('#tocAlbumIn')) $('#tocAlbumIn').onchange = e => { addTocFiles(e.target.files); e.target.value = ''; };
    if ($('#tocSubSel') && $('#tocPubSel')) {
      const syncPubSel = () => {
        const sub = $('#tocSubSel').value;
        const pb = Course.publisherFor ? Course.publisherFor(sub) : { code: 'pep' };
        $('#tocPubSel').value = pb.code;
      };
      syncPubSel();
      $('#tocSubSel').onchange = syncPubSel;
      $('#tocPubSel').onchange = () => {
        const sub = $('#tocSubSel').value;
        const pCode = $('#tocPubSel').value;
        st.publishers = st.publishers || {};
        st.publishers[sub] = pCode;
        const key = Course.unitOverrideKey(sub);
        if (s.customCurriculum && s.customCurriculum[key]) {
          s.customCurriculum[key].publisherCode = pCode;
          s.customCurriculum[key].publisherName = (window.MULTI_PUB_BANK && MULTI_PUB_BANK.pubShort) ? MULTI_PUB_BANK.pubShort(pCode) : pCode;
        }
        Store.save();
        UI.toast('✅ 已将' + subName(sub) + '题库切换为【' + (MULTI_PUB_BANK ? MULTI_PUB_BANK.pubShort(pCode) : pCode) + '】');
      };
    }
    if ($('#tocSubmitBtn')) $('#tocSubmitBtn').onclick = async () => {
      if (!tocImages.length) return UI.toast('请先拍至少 1 张课本目录页');
      const sub = $('#tocSubSel') ? $('#tocSubSel').value : 'chinese';
      const stEl = $('#tocStatusTxt'), subBtn = $('#tocSubmitBtn');
      subBtn.disabled = true;
      if (stEl) stEl.textContent = '🤖 正在识别 ' + tocImages.length + ' 张目录页与出版社信息，请稍等 6~12 秒…';
      try {
        const parsed = await AIHelper.parseTextbookToc(tocImages.slice(0, 5), subName(sub));
        s.customCurriculum = s.customCurriculum || {};
        const key = Course.unitOverrideKey(sub);
        const pubCode = parsed.publisherCode || ($('#tocPubSel') ? $('#tocPubSel').value : 'pep');
        const pubName = parsed.publisherName || (window.MULTI_PUB_BANK ? MULTI_PUB_BANK.pubShort(pubCode) : '人教版');
        s.customCurriculum[key] = {
          edition: parsed.edition || (pubName + ' 实拍校准版'),
          publisherCode: pubCode,
          publisherName: pubName,
          units: parsed.units,
          updatedAt: Date.now()
        };
        st.publishers = st.publishers || {};
        st.publishers[sub] = pubCode;
        tocImages = [];
        Store.save();
        const totalL = parsed.units.reduce((a, u) => a + (Array.isArray(u.lessons) ? u.lessons.length : 0), 0);
        UI.toast('✅ ' + subName(sub) + '【' + pubName + '】目录校准成功！共 ' + parsed.units.length + ' 个单元 / ' + totalL + ' 课，出题已自动匹配该出版社！');
        render();
      } catch (err) {
        subBtn.disabled = false;
        if (stEl) stEl.textContent = '❌ 识别失败，请确认照片清晰后重试';
        UI.toast('❌ 目录识别失败：' + (err && err.message ? err.message : '请拍清晰重试'));
      }
    };
    if ($('#tocResetBtn')) $('#tocResetBtn').onclick = () => {
      const sub = $('#tocSubSel') ? $('#tocSubSel').value : 'chinese';
      const key = Course.unitOverrideKey(sub);
      if (s.customCurriculum && s.customCurriculum[key]) {
        delete s.customCurriculum[key];
        Store.save();
        UI.toast('🔄 已恢复' + subName(sub) + '默认目录并云同步');
        render();
      } else {
        UI.toast('当前已是默认目录');
      }
    };

    document.querySelectorAll('[data-delrw]').forEach(b => b.onclick = () => { s.rewards = s.rewards.filter(r => r.id !== b.dataset.delrw); Store.save(); render(); });
    $('#rwAdd').onclick = () => { const n = $('#rwName').value.trim(), c = Number($('#rwCost').value); if (!n || !c) return UI.toast('请填写名称和金额'); s.rewards.push({ id: Store.uid(), name: n, cost: c }); Store.save(); render(); };
    $('#reciteBtn').onclick = () => { Points.award('recite', Points.val('recite'), '背诵打卡（家长确认）'); render(); };
    $('#pAward').onclick = () => { const p = Number($('#pPts').value); if (!p) return UI.toast('请输入金额'); Points.award('parent', p, '家长：' + ($('#pNote').value.trim() || (p > 0 ? '奖励' : '扣除'))); render(); };
    if ($('#openBackupRestoreBtn')) $('#openBackupRestoreBtn').onclick = () => {
      const list = Store.listLocalBackups();
      UI.modal(`<h3 style="margin-top:0">📂 选择备份日期恢复</h3>
        <div class="muted" style="font-size:12.5px;margin-bottom:12px">默认备份文件夹（每天 8:00 自动备份，保留近 7 天）：</div>
        <div style="max-height:280px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;margin-bottom:14px">
          ${list.length ? list.map((x, idx) => `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px">
            <div><div style="font-weight:700;font-size:14px">${esc(x.date)}</div><div style="font-size:12px;color:#64748b">${esc(x.name)} · ${x.sizeKB} KB</div></div>
            <button type="button" class="p-btn sm primary" data-restore-local="${idx}">恢复</button>
          </div>`).join('') : '<div style="padding:18px;text-align:center;color:#64748b;background:#f8fafc;border-radius:12px;font-size:13px">暂无自动备份记录，点击「立即导出备份」可立刻生成今天的备份</div>'}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <button type="button" class="p-btn sm soft-blue" id="pickExternalJsonBtn">📁 从手机文件导入 .json</button>
          <button type="button" class="p-btn sm soft" onclick="UI.close()">关闭</button>
        </div>`);
      document.querySelectorAll('[data-restore-local]').forEach(b => b.onclick = () => {
        const item = list[Number(b.dataset.restoreLocal)];
        if (!item) return;
        UI.confirm(`确定要恢复 ${item.date} 的备份数据吗？`, () => {
          const rr = Store.restoreLocalBackup(item);
          UI.toast(rr.msg);
          if (rr.ok) { UI.close(); render(); }
        });
      });
      if ($('#pickExternalJsonBtn')) $('#pickExternalJsonBtn').onclick = () => {
        UI.close();
        $('#importFile').click();
      };
    };
    $('#exportBtn').onclick = () => {
      Store.runDailyAutoBackup(true);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([Store.exportJSON()], { type: 'application/json' }));
      a.download = `三角洲特训营备份-${Store.today()}.json`;
      a.click();
      UI.toast('✅ 已导出今日备份并保存至默认备份文件夹');
    };
    $('#importFile').onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { try { Store.importJSON(rd.result); UI.toast('✅ 备份导入成功'); render(); } catch (err) { UI.toast('❌ 文件格式不正确'); } }; rd.readAsText(f); e.target.value = ''; };
  }

  function render() {
    if (!Store.hasPin()) return renderSetup();
    if (!unlocked && isRememberedPinValid()) unlocked = true;
    if (!unlocked) return renderLogin();
    checkNewPendingReviews(false);
    renderPanel();
  }
  function isUserTyping() {
    const el = document.activeElement;
    if (!el) return false;
    const tag = (el.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }
  Store.onSync((st, updated) => {
    if (!updated) return;
    if (unlocked) checkNewPendingReviews(true);
    // 未解锁且登录框/设密框已在页面上时，绝不因后台云同步重绘 DOM 导致密码输入被清空
    if (!unlocked) {
      const pinBox = document.getElementById('pinIn');
      const setupBox = document.getElementById('p1');
      if ((pinBox && Store.hasPin()) || (setupBox && !Store.hasPin()) || isUserTyping()) return;
    }
    // 已解锁状态下，若家长正在输入文字或弹窗打开中，暂不打断重绘
    const modalEl = document.getElementById('modal');
    const modalOpen = modalEl && !modalEl.classList.contains('hidden');
    if (isUserTyping() || modalOpen) return;
    render();
  });

  // 自动后台轮询（每 12 秒静默同步一次，孩子一提交复核家长端立刻响铃提示，无需杀后台重进！）
  const silentAutoPoll = () => {
    if (document.hidden || !unlocked || isUserTyping()) return;
    const modalEl = document.getElementById('modal');
    if (modalEl && !modalEl.classList.contains('hidden')) return;
    if (document.getElementById('pPhotoLightbox')) return;
    Store.sync(false);
  };
  setInterval(silentAutoPoll, 12000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      silentAutoPoll();
      checkAdminWebUpdate();
    }
  });
  window.addEventListener('focus', () => { silentAutoPoll(); });
  window.addEventListener('pageshow', () => { silentAutoPoll(); checkAdminWebUpdate(); });
  // 自动检测 iPhone / Web 新版本（打开 2 秒后检查一次，之后每 3 分钟检查一次）
  setTimeout(checkAdminWebUpdate, 2000);
  setInterval(checkAdminWebUpdate, 180000);

  render();
})();
