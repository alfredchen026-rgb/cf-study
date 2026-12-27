/* 独立家长管理后台（旗舰极简风 · 3 栏底部导航 · 一码多娃 · 免 Key 云端 AI） */
(function () {
  const C = CURRICULUM;
  const $ = sel => document.querySelector(sel);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const subName = s => C.semesters.up.subjects[s].name;
  const fmt = x => Points.fmt(x);

  let unlocked = false;
  let idleTimer = null;
  let ddImages = [];
  let activeTab = 'hw'; // 'hw' | 'set' | 'pts'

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
        <div id="err" style="color:#dc2626;font-size:13px;min-height:18px"></div>
        <button class="p-btn primary" id="loginBtn" style="width:100%">解锁进入</button>
        ${(window.AndroidBridge && AndroidBridge.isUnifiedApp && AndroidBridge.isUnifiedApp()) ? '<button type="button" class="p-btn soft" id="backStudentLoginBtn" style="width:100%">← 返回孩子作业端</button>' : ''}
      </div>
    </div></div>`;
    const tryLogin = () => {
      const res = Store.verifyPin($('#pinIn').value);
      if (res.ok) { unlocked = true; resetIdle(); render(); }
      else { $('#err').textContent = res.msg; $('#pinIn').value = ''; $('#pinIn').focus(); }
    };
    $('#loginBtn').onclick = tryLogin;
    if ($('#backStudentLoginBtn')) $('#backStudentLoginBtn').onclick = () => AndroidBridge.openRole('student');
    $('#pinIn').onkeydown = e => { if (e.key === 'Enter') tryLogin(); };
    $('#pinIn').focus();
  }

  function renderPanel() {
    const s = Store.state, st = s.settings, lv = Points.level();
    let fcode = Store.getFamilyCode();
    if (!fcode) {
      if (!window._allocatingFamilyCode) {
        window._allocatingFamilyCode = true;
        $('#adminRoot').innerHTML = '<div style="padding:60px 20px;text-align:center;color:#475569;font-size:15px">☁️ 正在向云端申请全球唯一 6 位家庭码…</div>';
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

    $('#adminApp').innerHTML = `<div class="p-shell">
      <header class="p-header">
        <div class="p-child-pills">
          ${children.map(ch => `<button type="button" class="p-child-pill ${ch.id === curCid ? 'active' : ''}" data-sw-child="${ch.id}">${esc(ch.name)} · ${ch.grade}年</button>`).join('')}
          <button type="button" class="p-icon-btn plus" id="addChildBtn" title="添加双胞胎 / 第二个孩子" aria-label="添加孩子">${ICO.plus}</button>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          ${(window.AndroidBridge && AndroidBridge.isUnifiedApp && AndroidBridge.isUnifiedApp()) ? '<button type="button" class="p-btn sm soft-blue" id="toStudentBtn" style="height:34px;padding:0 10px;border-radius:999px;font-size:12px">👦 孩子端</button>' : ''}
          <button type="button" class="p-icon-btn soft" id="chgPinBtn" title="修改家长密码" aria-label="修改密码">${ICO.key}</button>
          <button type="button" class="p-icon-btn dark" id="lockBtn" title="立即锁定退出" aria-label="锁定退出">${ICO.lock}</button>
        </div>
      </header>

      <main class="p-main">
        <!-- 默认折叠的家庭配对码（无技术术语） -->
        <details class="p-fold">
          <summary>
            <div style="display:flex;align-items:center;gap:10px">
              <span style="width:28px;height:28px;border-radius:9px;background:#eff6ff;color:#2563eb;display:inline-flex;align-items:center;justify-content:center">${ICO.home}</span>
              <span style="font-size:12.5px;color:#64748b;font-weight:500">家庭配对码</span>
              <span class="num" style="font-size:16px;font-weight:700;letter-spacing:3px;color:#0f172a;user-select:all">${esc(fcode)}</span>
            </div>
            <span style="font-size:12.5px;font-weight:600;color:#2563eb">管理 ▾</span>
          </summary>
          <div style="margin-top:14px;padding-top:14px;border-top:1px solid #f1f5f9;display:flex;flex-direction:column;gap:12px">
            <div style="display:flex;align-items:center;gap:14px">
              <img src="https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=6&data=${encodeURIComponent('https://cf-study-bkb.pages.dev/#family=' + fcode)}" alt="扫码绑定" style="width:78px;height:78px;border-radius:12px;border:1px solid #e2e8f0;flex-shrink:0">
              <div style="font-size:12.5px;color:#64748b;line-height:1.6">
                孩子端输入 <b style="color:#0f172a">${esc(fcode)}</b> 即可自动同步；爸妈另一台手机输入同一串数字即可共同管理。
              </div>
            </div>
            <div style="display:flex;gap:8px">
              <input type="text" id="switchFamilyIn" class="p-input" placeholder="加入其他家庭码（6位）" style="flex:1">
              <button type="button" class="p-btn dark sm" id="switchFamilyBtn" style="height:44px;padding:0 16px">切换</button>
              <button type="button" class="p-btn soft sm" id="syncNowCloudBtn" style="height:44px;padding:0 14px">同步</button>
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
              ${children.length > 1 && (plan.school.length || plan.extra.length) ? `<button type="button" class="p-btn sm soft-blue" id="broadcastNowBtn">同步给其他孩子</button>` : ''}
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
              如果孩子手里是 2025 新修订版或地方版本课本，对着课本<b>目录页拍 1~3 张照片</b>，AI 自动提取准确课号与篇名并云同步到孩子端，彻底解决小课堂和 AI 批改课号对不上的问题！
            </div>
            <div class="p-grid-2">
              <label class="p-field">选择要校准的科目
                <select class="p-select" id="tocSubSel">
                  ${Object.keys(C.semesters.up.subjects).map(k => {
                    const sj = Course.subject(k);
                    return `<option value="${k}">${subName(k)}${sj && sj.customCalibrated ? '（✅ 已校准）' : '（默认目录）'}</option>`;
                  }).join('')}
                </select>
              </label>
              <div class="p-field" style="justify-content:flex-end">
                <label class="p-btn primary" style="width:100%;cursor:pointer">📸 拍课本目录页<input type="file" id="tocPhotoIn" accept="image/*" multiple capture="environment" class="hidden"></label>
              </div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
              <label class="p-btn sm soft-blue" style="cursor:pointer">🖼️ 从相册选目录页<input type="file" id="tocAlbumIn" accept="image/*" multiple class="hidden"></label>
              <button type="button" class="p-btn sm soft-red" id="tocResetBtn">🔄 恢复该科默认目录</button>
              <span id="tocStatusTxt" style="font-size:12px;color:var(--p-muted)"></span>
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
            <summary><span style="font-size:14px;font-weight:700">🔗 连接外部智能终端（高级选配）</span><span style="font-size:12.5px;color:#2563eb">展开 ▾</span></summary>
            <div style="display:flex;flex-direction:column;gap:10px;margin-top:12px">
              <div style="font-size:12.5px;color:var(--p-muted);line-height:1.5">
                可选配置：授权兼容的外部智能设备只读同步今日学习进度与作业完成状态（绝不泄露照片、声纹、密码与密钥，且不支持修改积分或代打勾）。
              </div>
              <label class="p-field">接口地址（选填）
                <input class="p-input" id="hmBaseUrl" value="${esc(localStorage.getItem('hm_base_url') || 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/assistant-v1')}" placeholder="https://.../assistant-v1">
              </label>
              <div class="p-grid-2">
                <label class="p-field">独立管理口令（非本地PIN）
                  <input class="p-input" type="password" id="hmAdminPwd" placeholder="输入已初始化的管理口令">
                </label>
                <label class="p-field">授权孩子
                  <select class="p-select" id="hmChildSel">
                    ${Store.getChildren().map(ch => `<option value="${esc(ch.id)}">${esc(ch.name)} (${esc(ch.id)})</option>`).join('')}
                  </select>
                </label>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="p-btn sm primary" id="hmPairBtn">🔗 生成 5 分钟配对码</button>
                <button type="button" class="p-btn sm soft-blue" id="hmListGrantsBtn">📋 查看已连设备</button>
              </div>
              <div id="hmOutBox" style="font-size:12.5px;color:#0f172a"></div>
            </div>
          </details>

          <details class="p-fold">
            <summary><span style="font-size:14px;font-weight:700">积分单价微调</span><span style="font-size:12.5px;color:#2563eb">展开 ▾</span></summary>
            <div class="p-grid-2" style="margin-top:12px">
              ${editable.map(k => `<label class="p-field">${Points.RULES[k].name}<input type="number" step="0.01" min="0" class="p-input" data-rv="${k}" value="${Points.val(k)}"></label>`).join('')}
            </div>
          </details>

          <details class="p-fold">
            <summary><span style="font-size:14px;font-weight:700">数据备份、云端快照与重置</span><span style="font-size:12.5px;color:#2563eb">展开 ▾</span></summary>
            <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap">
              <button type="button" class="p-btn sm primary" id="cloudSnapBtn">☁️ 云端 30 天快照恢复</button>
              <button type="button" class="p-btn sm soft" id="exportBtn">导出备份</button>
              <label class="p-btn sm soft" style="cursor:pointer">导入备份<input type="file" id="importFile" accept=".json" class="hidden"></label>
              <button type="button" class="p-btn sm soft-red" id="resetBtn">清空数据</button>
            </div>
            <div style="font-size:12px;color:#64748b;margin-top:8px">🛡️ 云端已开启防倒退熔断与每日自动快照（保留 30 天），旧设备缓存绝不会再覆盖历史数据。</div>
          </details>
        </section>

        <!-- ===== TAB 3: 赏金账 ===== -->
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

      <!-- 底部磨砂 3 栏导航 -->
      <nav class="p-bottom-nav">
        <div class="p-bottom-inner">
          <button type="button" class="p-nav-btn ${activeTab === 'hw' ? 'active' : ''}" data-ptab="hw">${ICO.navHw}<span>发作业</span></button>
          <button type="button" class="p-nav-btn ${activeTab === 'set' ? 'active' : ''}" data-ptab="set">${ICO.navSet}<span>设进度</span></button>
          <button type="button" class="p-nav-btn ${activeTab === 'pts' ? 'active' : ''}" data-ptab="pts">${ICO.navPts}<span>赏金账</span></button>
        </div>
      </nav>
    </div>`;

    // 底部 3 栏切换
    document.querySelectorAll('[data-ptab]').forEach(b => b.onclick = () => {
      activeTab = b.dataset.ptab;
      renderPanel();
      window.scrollTo(0, 0);
    });

    $('#lockBtn').onclick = () => { unlocked = false; render(); };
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

    $('#switchFamilyBtn').onclick = async () => {
      const c = $('#switchFamilyIn').value.trim();
      if (!/^[A-Za-z0-9]{6,16}$/.test(c)) return UI.toast('请输入 6 位家庭配对码');
      Store.setFamilyCode(c);
      const r = await Store.pullFromCloudForce();
      if (r.ok) UI.toast('已加入家庭 ' + c + ' 并同步完成');
      else { await Store.pushToCloudForce(); UI.toast('已绑定家庭码 ' + c); }
      render();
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
        if (ddImages.length >= 6) { UI.toast('最多同时上传 6 张照片'); break; }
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
      const p = Store.plan(); p.school = p.school.filter(x => x.id !== b.dataset.delSchool); Store.save(); render();
    });
    document.querySelectorAll('[data-del-extra]').forEach(b => b.onclick = () => {
      const p = Store.plan();
      p.extra = p.extra.filter(x => x.id !== b.dataset.delExtra);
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

    const handleTocUpload = async files => {
      if (!files || !files.length) return;
      const sub = $('#tocSubSel') ? $('#tocSubSel').value : 'chinese';
      const stEl = $('#tocStatusTxt');
      const arr = Array.from(files).slice(0, 3);
      if (stEl) stEl.textContent = '🤖 正在识别 ' + arr.length + ' 张目录页照片，请稍等 6~12 秒…';
      try {
        const urls = [];
        for (const f of arr) urls.push(await AIHelper.compressImage(f, 1400, 0.85));
        const parsed = await AIHelper.parseTextbookToc(urls, subName(sub));
        s.customCurriculum = s.customCurriculum || {};
        const key = Course.unitOverrideKey(sub);
        s.customCurriculum[key] = {
          edition: parsed.edition || (subName(sub) + ' 实拍校准版'),
          units: parsed.units,
          updatedAt: Date.now()
        };
        Store.save();
        const totalL = parsed.units.reduce((a, u) => a + (Array.isArray(u.lessons) ? u.lessons.length : 0), 0);
        UI.toast('✅ ' + subName(sub) + '目录校准成功！共 ' + parsed.units.length + ' 个单元 / ' + totalL + ' 课，已云同步给孩子！');
        render();
      } catch (err) {
        if (stEl) stEl.textContent = '';
        UI.toast('❌ 目录识别失败：' + (err && err.message ? err.message : '请拍清晰重试'));
      }
    };
    if ($('#tocPhotoIn')) $('#tocPhotoIn').onchange = e => { handleTocUpload(e.target.files); e.target.value = ''; };
    if ($('#tocAlbumIn')) $('#tocAlbumIn').onchange = e => { handleTocUpload(e.target.files); e.target.value = ''; };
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

    // HomeMind P0 连接家庭管家：独立管理口令登录 -> 签发一次性 128 位配对码 / 查看与撤销设备
    const getHmOwnerToken = async () => {
      const base = ($('#hmBaseUrl') ? $('#hmBaseUrl').value.trim() : '').replace(/\/+$/, '');
      const pwd = $('#hmAdminPwd') ? $('#hmAdminPwd').value : '';
      const fc = Store.getFamilyCode();
      if (!base || !fc || !pwd) throw new Error('请先填写家庭码、服务端地址和独立管理口令');
      localStorage.setItem('hm_base_url', base);
      const r = await fetch(base + '/owner/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ familyCode: fc, adminPassword: pwd })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ownerToken) throw new Error((d.error && d.error.code) || ('登录失败 HTTP ' + r.status));
      return { base, ownerToken: d.ownerToken };
    };
    if ($('#hmPairBtn')) $('#hmPairBtn').onclick = async () => {
      const box = $('#hmOutBox');
      if (box) box.textContent = '⏳ 正在向 assistant-v1 申请一次性配对码…';
      try {
        const { base, ownerToken } = await getHmOwnerToken();
        const subjectId = $('#hmChildSel') ? $('#hmChildSel').value : 'c1';
        const r = await fetch(base + '/pairings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + ownerToken },
          body: JSON.stringify({ appId: 'cn.jiaoxueruanj.study', subjectId, scopes: ['study.today:read'] })
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.pairingCode) throw new Error((d.error && d.error.code) || ('生成失败 HTTP ' + r.status));
        if (box) box.innerHTML = `<div style="padding:10px;border-radius:10px;background:#ecfdf5;border:1px solid #6ee7b7">
          <b>✅ 配对码已生成（5 分钟内有效，仅可用 1 次）：</b>
          <div style="font-family:monospace;font-size:15px;font-weight:900;margin:6px 0;word-break:break-all">${esc(d.pairingCode)}</div>
          <div style="font-size:11.5px;color:#065f46">请在 K70 Pro 上的 HomeMind 中粘贴或扫码完成连接（权限：仅只读今日主线与作业状态）。</div>
        </div>`;
      } catch (err) {
        if (box) box.textContent = '❌ ' + (err && err.message ? err.message : '请求失败');
      }
    };
    if ($('#hmListGrantsBtn')) $('#hmListGrantsBtn').onclick = async () => {
      const box = $('#hmOutBox');
      if (box) box.textContent = '⏳ 正在查询已授权设备…';
      try {
        const { base, ownerToken } = await getHmOwnerToken();
        const r = await fetch(base + '/grants', { headers: { 'Authorization': 'Bearer ' + ownerToken } });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error((d.error && d.error.code) || ('查询失败 HTTP ' + r.status));
        const list = Array.isArray(d.grants) ? d.grants : [];
        if (!list.length) { if (box) box.textContent = '当前没有已连接的家庭管家设备。'; return; }
        if (box) box.innerHTML = list.map(g => `<div class="p-list-item">
          <div><b>${esc(g.deviceName)}</b> <span style="font-size:11.5px;color:var(--p-muted)">(${esc(g.subjectId)} · ${esc((g.scopes || []).join(','))})</span></div>
          <button type="button" class="p-btn sm soft-red" data-hm-revoke="${esc(g.grantId)}">撤销授权</button>
        </div>`).join('');
        box.querySelectorAll('[data-hm-revoke]').forEach(btn => btn.onclick = async () => {
          const gid = btn.dataset.hmRevoke;
          const dr = await fetch(base + '/grants/' + encodeURIComponent(gid), { method: 'DELETE', headers: { 'Authorization': 'Bearer ' + ownerToken } });
          if (dr.status === 204) { UI.toast('✅ 已立即撤销该设备授权'); btn.closest('.p-list-item').remove(); }
          else UI.toast('❌ 撤销失败 HTTP ' + dr.status);
        });
      } catch (err) {
        if (box) box.textContent = '❌ ' + (err && err.message ? err.message : '查询失败');
      }
    };

    document.querySelectorAll('[data-delrw]').forEach(b => b.onclick = () => { s.rewards = s.rewards.filter(r => r.id !== b.dataset.delrw); Store.save(); render(); });
    $('#rwAdd').onclick = () => { const n = $('#rwName').value.trim(), c = Number($('#rwCost').value); if (!n || !c) return UI.toast('请填写名称和金额'); s.rewards.push({ id: Store.uid(), name: n, cost: c }); Store.save(); render(); };
    $('#reciteBtn').onclick = () => { Points.award('recite', Points.val('recite'), '背诵打卡（家长确认）'); render(); };
    $('#pAward').onclick = () => { const p = Number($('#pPts').value); if (!p) return UI.toast('请输入金额'); Points.award('parent', p, '家长：' + ($('#pNote').value.trim() || (p > 0 ? '奖励' : '扣除'))); render(); };
    if ($('#cloudSnapBtn')) $('#cloudSnapBtn').onclick = async () => {
      UI.modal(`<h3 style="margin-top:0">☁️ 云端 30 天自动快照</h3><div class="muted">正在从腾讯云拉取历史快照列表…</div>`);
      const r = await Store.listCloudSnapshots();
      if (!r.ok) {
        return UI.modal(`<h3 style="margin-top:0">☁️ 云端 30 天自动快照</h3><div style="color:#dc2626">${esc(r.msg)}</div><div style="text-align:right;margin-top:14px"><button class="p-btn sm soft" onclick="UI.close()">关闭</button></div>`);
      }
      if (!r.list.length) {
        return UI.modal(`<h3 style="margin-top:0">☁️ 云端 30 天自动快照</h3><div class="muted">云端快照已开启，今天起每次同步都会自动生成每日备份（保留 30 天）。</div><div style="text-align:right;margin-top:14px"><button class="p-btn sm soft" onclick="UI.close()">知道了</button></div>`);
      }
      UI.modal(`<h3 style="margin-top:0">☁️ 云端 30 天自动快照</h3>
        <div class="muted" style="font-size:12.5px;margin-bottom:12px">点击任意日期即可把家庭存档恢复到当天的完整状态：</div>
        <div style="max-height:300px;overflow-y:auto;display:flex;flex-direction:column;gap:8px">
          ${r.list.map(x => `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px">
            <div><div style="font-weight:700;font-size:14px">${esc(x.date)}</div><div style="font-size:12px;color:#64748b">战功 ${fmt(x.total)} 分 · 余额 ${fmt(x.balance)} 分 · 签到 ${x.checkins}天 · 勋章 ${x.badges}枚</div></div>
            <button type="button" class="p-btn sm primary" data-restore-snap="${esc(x.date)}">恢复</button>
          </div>`).join('')}
        </div>
        <div style="text-align:right;margin-top:14px"><button class="p-btn sm soft" onclick="UI.close()">关闭</button></div>`);
      document.querySelectorAll('[data-restore-snap]').forEach(b => b.onclick = () => {
        const dt = b.dataset.restoreSnap;
        UI.confirm(`确定要将当前档案恢复到 ${dt} 的云端快照吗？`, async () => {
          UI.toast('正在恢复云端快照…');
          const rr = await Store.restoreCloudSnapshot(dt);
          UI.toast(rr.msg);
          if (rr.ok) render();
        });
      });
    };
    $('#exportBtn').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([Store.exportJSON()], { type: 'application/json' })); a.download = `三角洲特训营备份-${Store.today()}.json`; a.click(); };
    $('#importFile').onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { try { Store.importJSON(rd.result); UI.toast('导入成功'); render(); } catch (err) { UI.toast('文件格式不正确'); } }; rd.readAsText(f); };
    $('#resetBtn').onclick = () => UI.confirm('确定清空所有学习记录和赏金积分吗？此操作不可恢复！', () => { Store.reset(); unlocked = false; render(); });
  }

  function render() {
    if (!Store.hasPin()) return renderSetup();
    if (!unlocked) return renderLogin();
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
  render();
})();
