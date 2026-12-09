/* 独立家长管理后台（与孩子端完全分离，支持强密码哈希、3次试错锁定、10分钟无操作自动上锁） */
(function () {
  const C = CURRICULUM;
  const $ = sel => document.querySelector(sel);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const subName = s => C.semesters.up.subjects[s].name;
  const fmt = x => Points.fmt(x);

  let unlocked = false;
  let idleTimer = null;
  let ddImages = [];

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
      UI.modal(`<h3>${esc(msg)}</h3><div class="row" style="justify-content:flex-end;margin-top:20px"><button class="btn ghost" id="cNo">取消</button><button class="btn" id="cYes">确定</button></div>`);
      $('#cNo').onclick = UI.close; $('#cYes').onclick = () => { UI.close(); ok(); };
    }
  };
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') UI.close(); });

  function resetIdle() {
    if (!unlocked) return;
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { unlocked = false; render(); UI.toast('🔒 超过 10 分钟未操作，已自动锁定'); }, 10 * 60 * 1000);
  }
  ['click', 'keydown', 'mousemove'].forEach(ev => document.addEventListener(ev, resetIdle, { passive: true }));

  function renderSetup() {
    $('#adminApp').innerHTML = `<div class="login-card">
      <h1 style="margin:0 0 8px">🔒 首次设置家长专属密码</h1>
      <div class="sub">孩子端软件已完全隐藏后台入口。请设置一个至少 6 位的家长专属密码（不存明文，防止孩子偷改积分）。</div>
      <label class="field" style="margin-bottom:12px">设置新密码（至少 4 位）<input type="password" id="p1" placeholder="请输入至少 4 位密码" autocomplete="new-password"></label>
      <label class="field" style="margin-bottom:12px">再次确认密码<input type="password" id="p2" placeholder="请再输入一次" autocomplete="new-password"></label>
      <div id="err" style="color:var(--red);font-size:13px;min-height:20px"></div>
      <button class="btn green big" style="width:100%;margin-top:8px" id="setupBtn">✅ 保存并进入家长后台</button>
    </div>`;
    const goSet = () => {
      const a = $('#p1').value.trim(), b = $('#p2').value.trim();
      if (a !== b) { $('#err').textContent = '两次输入的密码不一致'; return; }
      const res = Store.setPin(a);
      if (!res.ok) { $('#err').textContent = res.msg; return; }
      unlocked = true; resetIdle(); UI.toast('✅ 家长专属密码已设置'); render();
    };
    $('#setupBtn').onclick = goSet;
    $('#p2').onkeydown = e => { if (e.key === 'Enter') goSet(); };
    $('#p1').focus();
  }

  function renderLogin() {
    $('#adminApp').innerHTML = `<div class="login-card">
      <h1 style="margin:0 0 8px">🔒 家长指挥官独立后台</h1>
      <div class="sub">请输入家长专属密码登录（连续输错 3 次将自动锁定 5 分钟）。</div>
      <label class="field" style="margin-bottom:12px">家长密码<input type="password" id="pinIn" placeholder="请输入家长密码" autocomplete="off" style="font-size:18px"></label>
      <div id="err" style="color:var(--red);font-size:13px;min-height:20px"></div>
      <button class="btn big" style="width:100%;margin-top:8px" id="loginBtn">🔓 解锁后台</button>
    </div>`;
    const tryLogin = () => {
      const res = Store.verifyPin($('#pinIn').value);
      if (res.ok) { unlocked = true; resetIdle(); render(); }
      else { $('#err').textContent = res.msg; $('#pinIn').value = ''; $('#pinIn').focus(); }
    };
    $('#loginBtn').onclick = tryLogin;
    $('#pinIn').onkeydown = e => { if (e.key === 'Enter') tryLogin(); };
    $('#pinIn').focus();
  }

  function renderPanel() {
    if (!Store.getFamilyCode()) { Store.genFamilyCode(); Store.save(); }
    const fcode = Store.getFamilyCode();
    const s = Store.state, st = s.settings, semKey = Course.semesterKey(), lv = Points.level();
    const days = []; for (let i = 0; i < 14; i++) { const d = new Date(); d.setDate(d.getDate() - i); days.push(Store.today(d)); }
    const editable = ['checkin', 'lessonRead', 'homeworkPass', 'perfectHomework', 'earlyBird', 'weeklyFull', 'schoolHwAll', 'extraHwItem', 'extraHwCap', 'examStep', 'examPerfect', 'examImprove', 'examRetryPass', 'repeatCap', 'mistakeFix', 'mistakeFixCap', 'oralRecord', 'recite'];
    const plan = Store.plan();
    const aiCfg = AIHelper.getConfig();
    const children = Store.getChildren();
    const curCid = Store.getChildId();
    const subLabel = k => ({ chinese: '语文', math: '数学', english: '英语', science: '科学', other: '其他' }[k] || '其他');
    $('#adminApp').innerHTML = `<div class="admin-wrap">
      <div class="admin-header">
        <div>
          <h1>🔒 家长指挥官独立后台</h1>
          <div style="color:#94a3b8;font-size:13px;margin-top:4px">当前管理：<b>${esc(s.profile.name)}</b> · ${Course.semester().label} · ${lv.name} · 可用零花钱 ¥${fmt(s.points.balance)}</div>
          <div class="row" style="margin-top:8px;gap:6px;flex-wrap:wrap">
            ${children.length > 1 ? children.map(ch => `<button type="button" class="btn small ${ch.id === curCid ? 'orange' : 'ghost'}" data-sw-child="${ch.id}">${ch.id === curCid ? '✅ ' : '👤 '}${esc(ch.name)}（${ch.grade}年级）</button>`).join('') : ''}
            <button type="button" class="btn small green" id="addChildBtn" style="font-weight:bold">➕ 添加双胞胎 / 第二个孩子</button>
          </div>
        </div>
        <div class="row">
          <button class="btn small ghost" id="chgPinBtn">🔑 修改家长密码</button>
          <button class="btn small red" id="lockBtn">🔒 立即锁定退出</button>
        </div>
      </div>
      <div class="admin-body">
        <div class="card" style="background:linear-gradient(135deg,#f0fdf4,#eff6ff);border:2px solid #22c55e;margin-bottom:16px" id="mobileSyncCard">
          <div class="row space">
            <div>
              <b style="font-size:17px;color:#15803d">🏠 家庭配对码（腾讯云国内直连 · 开箱即用）</b>
              <div class="muted" style="margin-top:4px">不同家庭各自拥有独立 6 位配对码，数据 100% 隔离！孩子平板/手机输入此码即可永久自动云同步。</div>
            </div>
            <div style="font-size:34px;font-weight:900;letter-spacing:6px;color:#ea580c;background:#fff;padding:6px 18px;border-radius:12px;border:2px dashed #ff8c00;user-select:all">${esc(fcode)}</div>
          </div>
          <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin-top:12px;background:#fff;padding:12px;border-radius:10px;border:1px solid #dcfce7">
            <div style="text-align:center">
              <img src="https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=6&data=${encodeURIComponent('https://alfredchen026-rgb.github.io/cf-study/index.html#family=' + fcode)}" alt="iPad扫码绑定" style="width:130px;height:130px;border:1px solid #e2e8f0;border-radius:8px">
              <div style="font-size:11.5px;color:#0369a1;font-weight:bold">iPad 相机扫一扫直接绑定</div>
            </div>
            <div style="flex:1;min-width:220px;font-size:13.5px;line-height:1.85">
              <b>📱 怎么关联自家孩子平板 / 另一位家长手机？</b><br>
              1. <b>孩子端（安卓平板/手机/iPad）</b>：打开「三角洲特训营」→ 点同步标签 → 输入 <b>${esc(fcode)}</b> → 完成！<br>
              2. <b>爸妈共用同一家庭码</b>：在另一部手机的「家长指挥官」下方输入同一个 6 位码点切换即可共同管理。<br>
              <div class="row" style="margin-top:8px">
                <input type="text" id="switchFamilyIn" placeholder="输入已有 6 位家庭码" style="width:170px">
                <button class="btn small green" id="switchFamilyBtn">🔗 切换/加入该家庭</button>
                <button class="btn small ghost" id="ghPushBtn">⬆️ 立即同步</button>
              </div>
            </div>
          </div>
          <details style="margin-top:10px;font-size:12.5px;color:var(--muted)">
            <summary style="cursor:pointer">⚙️ 高级：自定义 Gitee / GitHub / 局域网地址（一般无需动）</summary>
            <div class="row" style="margin-top:8px">
              <select id="cloudProvider">
                <option value="gitee" ${(!Store.getCloud() || Store.getCloud().provider === 'gitee') ? 'selected' : ''}>🇨🇳 Gitee 码云</option>
                <option value="github" ${(Store.getCloud() && Store.getCloud().provider === 'github') ? 'selected' : ''}>GitHub</option>
              </select>
              <input type="password" id="ghToken" placeholder="私人令牌 Token" style="width:200px" value="${esc(Store.getCloud() ? Store.getCloud().token : '')}">
              <input type="text" id="ghGistId" placeholder="Gist ID" style="width:180px" value="${esc(Store.getCloud() ? Store.getCloud().gistId : '')}">
              <button class="btn small ghost" id="ghSaveBtn">保存</button>
              <button class="btn small ghost" id="ghPullBtn">⬇️ 拉取</button>
              ${Store.getCloud() ? '<button class="btn small red" id="ghClearBtn">关闭</button>' : ''}
            </div>
            <div class="muted" style="margin-top:6px" id="syncInfoBox"></div>
          </details>
        </div>

        <h2>📸 今日家校作业发布（${Store.today()}）</h2>
        <div class="card" style="border-top:4px solid #0284c7">
          <div class="muted" style="margin-bottom:10px">支持<b>连续拍多张手写家校本</b>，或<b>一次多选多张钉钉截图</b>（电脑端也支持多次 Ctrl+V 粘贴截图 / 粘贴文字），AI 合并识别并拆分成<b>① 学校当天作业清单</b>和<b>② 课外拓展清单</b>！</div>
          <div class="row" style="margin-bottom:10px">
            <label class="btn small green">📸 拍照添加（可连拍多张）<input type="file" id="ddCamFile" accept="image/*" capture="environment" class="hidden"></label>
            <label class="btn small">🖼️ 相册多选（支持多张）<input type="file" id="ddImgFile" accept="image/*" multiple class="hidden"></label>
            <button class="btn small ghost hidden" id="ddClearImgs">🗑️ 清空照片</button>
            <span id="ddImgStatus" class="muted">当前已选 0 张照片</span>
          </div>
          <div id="ddImgPreview" class="row hidden" style="margin-bottom:10px;gap:10px"></div>
          <textarea id="ddRawText" rows="3" style="width:100%;margin-bottom:10px" placeholder="（可选）也可以直接把钉钉群里的作业文字粘贴在这里（即使没配 AI Key 也能免 Key 自动按科目拆分）"></textarea>
          <div class="row" style="gap:10px;flex-wrap:wrap">
            <button class="btn green" id="ddParseBtn">🤖 智能生成今日学校清单 + 课外清单</button>
            ${children.length > 1 ? `<label style="display:flex;align-items:center;gap:6px;font-size:13.5px;cursor:pointer;background:#f0fdf4;padding:6px 10px;border-radius:8px;border:1px solid #86efac"><input type="checkbox" id="ddBroadcastAll"> 📋 同班作业：同时发给全部 ${children.length} 个孩子</label>` : ''}
            <span id="ddParseMsg" class="muted"></span>
          </div>
          ${children.length > 1 && (plan.school.length || plan.extra.length) ? `<div style="margin-top:8px"><button type="button" class="btn small ghost" id="broadcastNowBtn">📋 把当前这份清单一键同步发给其他孩子（同班适用）</button></div>` : ''}

          <div class="grid grid-2" style="margin-top:16px">
            <div style="background:#f8fafc;padding:12px;border-radius:10px;border:1px solid var(--border)">
              <h3>🏫 学校当天作业清单（必做优先，${plan.school.filter(x => x.done).length}/${plan.school.length}）</h3>
              ${plan.school.map(x => `<div class="row space" style="padding:6px 0;border-bottom:1px dashed var(--border)">
                <span>${x.done ? '✅' : '⬜'} <b>[${subLabel(x.subject)}]</b> ${esc(x.text)}</span>
                <button class="btn small red" data-del-school="${x.id}">删</button>
              </div>`).join('') || '<div class="muted">今天还没有发布学校作业</div>'}
              <div class="row" style="margin-top:8px">
                <select id="addSchSub"><option value="chinese">语文</option><option value="math">数学</option><option value="english">英语</option><option value="science">科学</option><option value="other">其他</option></select>
                <input type="text" id="addSchTxt" placeholder="手动补充一条学校作业" style="flex:1">
                <button class="btn small" id="addSchBtn">添加</button>
              </div>
            </div>
            <div style="background:#f8fafc;padding:12px;border-radius:10px;border:1px solid var(--border)">
              <h3>🚀 课外拓展清单（学校作业完成后解锁，${plan.extra.filter(x => x.done).length}/${plan.extra.length}）</h3>
              ${plan.extra.map(x => `<div class="row space" style="padding:6px 0;border-bottom:1px dashed var(--border)">
                <span>${x.done ? '✅' : '⬜'} <b>[${subLabel(x.subject)}]</b> ${esc(x.text)}</span>
                <button class="btn small red" data-del-extra="${x.id}">删</button>
              </div>`).join('') || '<div class="muted">今天还没有课外拓展清单</div>'}
              <div class="row" style="margin-top:8px">
                <select id="addExtSub"><option value="chinese">语文</option><option value="math">数学</option><option value="english">英语</option><option value="science">科学</option><option value="other">其他</option></select>
                <input type="text" id="addExtTxt" placeholder="手动补充一条课外作业" style="flex:1">
                <button class="btn small" id="addExtBtn">添加</button>
              </div>
            </div>
          </div>
        </div>

        <div class="desktop-only-ai">
        <h2>🤖 AI 识图拆作业 & 拍照批改错题配置</h2>
        <div class="card">
          <div class="muted" style="margin-bottom:10px">首推<b>🏆 魔搭社区 ModelScope</b>（阿里旗下，国内直连、支持跨域、<b>每天 2000 次长期免费</b>，直接用顶配 72B 视觉模型！）或<b>硅基流动永久免费视觉模型</b>。</div>
          <div class="grid grid-4">
            <label class="field">服务商预设<select id="aiProvider">
              <option value="modelscope" ${aiCfg.provider === 'modelscope' ? 'selected' : ''}>🏆 魔搭社区（每天2000次长期免费 · 推荐）</option>
              <option value="siliconflow" ${aiCfg.provider === 'siliconflow' ? 'selected' : ''}>硅基流动（GLM-4.1V 永久免费）</option>
              <option value="qwen" ${aiCfg.provider === 'qwen' ? 'selected' : ''}>阿里百炼通义千问（Qwen-VL）</option>
              <option value="custom" ${aiCfg.provider === 'custom' ? 'selected' : ''}>自定义 OpenAI 兼容</option>
            </select></label>
            <label class="field">接口地址 Base URL<input type="text" id="aiBaseUrl" value="${esc(aiCfg.baseUrl)}"></label>
            <label class="field">视觉模型名称<input type="text" id="aiModel" value="${esc(aiCfg.model)}"></label>
            <label class="field">API Key<input type="password" id="aiKey" value="${esc(aiCfg.apiKey)}" placeholder="填入您的 API Key"></label>
          </div>
          <div class="row" style="margin-top:10px">
            <button class="btn small green" id="saveAiBtn">💾 保存 AI 配置</button>
            <span class="muted">${AIHelper.hasKey() ? '✅ 已配置 API Key（支持截图识别与拍照批改）' : '未配置 Key（当前仅支持粘贴钉钉文字自动拆单）'}</span>
          </div>
        </div>
        </div>

        <h2>📊 最近 14 天战报</h2>
        <table><tr><th>日期</th><th>签到</th><th>完成率</th>${Course.enabledSubjects().map(x => `<th>${subName(x)}</th>`).join('')}<th>英语跟读</th><th>当天赚取(¥)</th></tr>
        ${days.map(d => { const day = s.daily[d] || { homework: {} }; const rp = s.repeatStats[d]; const pts = Points.round2(s.points.log.filter(l => l.date === d && l.pts > 0).reduce((a, b) => a + b.pts, 0));
          return `<tr><td>${d}</td><td>${s.checkins.includes(d) ? '✅' : ''}</td><td>${Points.completionRate(d)}%</td>${Course.enabledSubjects().map(x => { const h = day.homework[x]; return `<td>${h && h.submitted ? h.correct + '/' + h.total : '-'}</td>`; }).join('')}<td>${rp ? rp.count + '句 ' + Math.round(rp.sumAcc / rp.count) + '%' : '-'}</td><td><b>¥${fmt(pts)}</b></td></tr>`; }).join('')}</table>

        <h2>👤 基本设置</h2>
        <div class="card grid grid-4">
          <label class="field">孩子代号/昵称<input type="text" id="sName" value="${esc(s.profile.name)}"></label>
          <label class="field">孩子年级（小学全阶段）<select id="sGrade">
            ${[1, 2, 3, 4, 5, 6].map(g => `<option value="${g}" ${Course.grade() === g ? 'selected' : ''}>${['', '一年级', '二年级', '三年级', '四年级', '五年级', '六年级'][g]}</option>`).join('')}
          </select></label>
          <label class="field">当前学期<select id="sSem"><option value="auto" ${st.semester === 'auto' ? 'selected' : ''}>按日期自动</option><option value="up" ${st.semester === 'up' ? 'selected' : ''}>上册</option><option value="down" ${st.semester === 'down' ? 'selected' : ''}>下册</option></select></label>
          <label class="field">每日作业每科题数<input type="number" id="sPer" min="3" max="20" value="${st.perSubject}"></label>
          <label class="field">上册开学日期<input type="date" id="sUp" value="${st.upStart}"></label>
          <label class="field">下册开学日期<input type="date" id="sDown" value="${st.downStart}"></label>
          <label class="field">考卷题数<input type="number" id="sExam" min="10" max="50" value="${st.examSize}"></label>
          <label class="field">考试时长（分钟）<input type="number" id="sMin" min="10" max="90" value="${st.examMinutes}"></label>
        </div>
        <div class="card" style="margin-top:12px"><b>开启的科目：</b>${C.subjectOrder.map(x => `<label style="margin-right:16px"><input type="checkbox" data-on="${x}" ${st.subjectsOn[x] !== false ? 'checked' : ''}> ${subName(x)}</label>`).join('')}</div>

        <h2>📍 教材进度（${Course.semester().label}，当前第 ${Course.weekNo()} 周）</h2>
        <div class="card grid grid-2">${C.subjectOrder.map(x => { const key = Course.unitOverrideKey(x); const ov = st.unitOverride[key]; return `<label class="field">${subName(x)}：学校实际讲到
          <select data-ov="${key}"><option value="">按开学日期自动推算（目前：${esc(Course.subject(x).units[(() => { const t = st.unitOverride[key]; delete st.unitOverride[key]; const i = Course.unitIndex(x); if (t !== undefined) st.unitOverride[key] = t; return i; })()].title)}）</option>
          ${Course.subject(x).units.map((u, i) => `<option value="${i}" ${String(ov) === String(i) ? 'selected' : ''}>${esc(u.title)}</option>`).join('')}</select></label>`; }).join('')}</div>

        <h2>⚙️ 赏金数值调整（1 积分 = ¥1.00，支持小数如 0.05）</h2>
        <div class="card grid grid-4">${editable.map(k => `<label class="field">${Points.RULES[k].name}<input type="number" step="0.01" data-rv="${k}" value="${Points.val(k)}"></label>`).join('')}</div>

        <div class="row" style="margin-top:14px"><button class="btn green big" id="saveSet">💾 保存所有设置</button></div>

        <h2>💵 赏金商城奖励管理</h2>
        <div class="card"><table><tr><th>奖励</th><th>所需积分（元）</th><th></th></tr>${s.rewards.map(r => `<tr><td>${esc(r.name)}</td><td>¥${fmt(r.cost)}</td><td><button class="btn small red" data-delrw="${r.id}">删除</button></td></tr>`).join('')}</table>
          <div class="row" style="margin-top:10px"><input type="text" id="rwName" placeholder="奖励名称，如：兑换 ¥20 零花钱"><input type="number" step="0.01" id="rwCost" placeholder="积分" style="width:110px"><button class="btn small" id="rwAdd">添加奖励</button></div>
          ${s.redeemed.length ? '<h3 style="margin-top:14px">兑换记录</h3>' + s.redeemed.slice(0, 20).map(r => `<div class="muted">${r.date}　${esc(r.name)}　-¥${fmt(r.cost)}</div>`).join('') : ''}</div>

        <h2>✋ 家长手动奖惩（元）</h2>
        <div class="card row">
          <button class="btn green" id="reciteBtn">📜 背诵打卡通过 +¥${fmt(Points.val('recite'))}</button>
          <input type="text" id="pNote" placeholder="原因，如：主动做家务"><input type="number" step="0.01" id="pPts" placeholder="金额（可为负数）" style="width:150px"><button class="btn" id="pAward">确定</button>
        </div>

        <h2>💾 数据备份与重置</h2>
        <div class="card row"><button class="btn ghost" id="exportBtn">导出 JSON 备份</button><label class="btn ghost">导入 JSON 备份<input type="file" id="importFile" accept=".json" class="hidden"></label><button class="btn red" id="resetBtn">清空所有学习数据</button></div>
      </div>
    </div>`;

    $('#lockBtn').onclick = () => { unlocked = false; render(); };
    document.querySelectorAll('[data-sw-child]').forEach(b => b.onclick = async () => {
      UI.toast('🔄 正在切换孩子档案...');
      await Store.switchChild(b.dataset.swChild);
      render();
    });
    $('#addChildBtn').onclick = () => {
      UI.modal(`<h3>👶 添加双胞胎 / 第二个孩子（共用同一个家庭码）</h3>
        <div class="muted" style="margin-bottom:12px">两个孩子的积分、军衔、枪械库、错题本完全独立；同班可一键同时发作业，不同班可切换名字各自发！</div>
        <div class="grid" style="gap:10px">
          <label class="field">孩子昵称（如：二宝、妹妹）<input type="text" id="newChName" value="二宝"></label>
          <label class="field">所在年级<select id="newChGrade">
            ${[1, 2, 3, 4, 5, 6].map(g => `<option value="${g}" ${g === s.profile.grade ? 'selected' : ''}>${g} 年级</option>`).join('')}
          </select></label>
        </div>
        <div class="row" style="justify-content:flex-end;margin-top:16px">
          <button class="btn ghost" onclick="UI.close()">取消</button>
          <button class="btn green" id="newChOk">✅ 创建并切换过去</button>
        </div>`);
      $('#newChOk').onclick = async () => {
        const nm = ($('#newChName').value || '').trim() || '二宝';
        const gr = Number($('#newChGrade').value) || 3;
        UI.close();
        UI.toast('🔄 正在创建独立档案并同步云端...');
        await Store.addChild(nm, gr);
        UI.toast(`✅ 已添加「${nm}」，现在管理的是 ${nm} 的独立档案！`);
        render();
      };
    };
    if ($('#broadcastNowBtn')) $('#broadcastNowBtn').onclick = async () => {
      const p = Store.plan();
      await Store.broadcastHomework(p.school, p.extra);
      UI.toast(`✅ 已把当前作业清单同时下发给全部 ${children.length} 个孩子！`);
    };
    $('#switchFamilyBtn').onclick = async () => {
      const c = $('#switchFamilyIn').value.trim();
      if (!/^[A-Za-z0-9]{6,16}$/.test(c)) return UI.toast('请输入 6 位数字或字母组成的家庭配对码');
      Store.setFamilyCode(c);
      const r = await Store.pullFromCloudForce();
      if (r.ok) UI.toast('✅ 已加入家庭 ' + c + ' 并同步完成！');
      else { await Store.pushToCloudForce(); UI.toast('✅ 已绑定家庭码 ' + c + ' 并上传本机存档！'); }
      render();
    };

    // 支持多张照片（连拍家校本 / 相册多选钉钉截图 / 多次 Ctrl+V）& AI 合并拆单
    const renderDdPreviews = () => {
      const box = $('#ddImgPreview'), stEl = $('#ddImgStatus'), clr = $('#ddClearImgs');
      if (!ddImages.length) {
        box.classList.add('hidden'); box.innerHTML = '';
        clr.classList.add('hidden');
        stEl.textContent = '当前已选 0 张照片';
        return;
      }
      stEl.innerHTML = `<b style="color:var(--green)">✅ 已添加 ${ddImages.length} 张照片（可继续拍/选更多）</b>`;
      clr.classList.remove('hidden');
      box.classList.remove('hidden');
      box.innerHTML = ddImages.map((src, i) => `<div style="position:relative;display:inline-block">
        <img src="${src}" style="height:120px;border-radius:8px;border:1px solid var(--border)">
        <button data-rm-img="${i}" style="position:absolute;top:-6px;right:-6px;width:22px;height:22px;border-radius:50%;border:none;background:#e53935;color:#fff;cursor:pointer;font-size:12px">✕</button>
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
      if (fs.length) { await addDdFiles(fs); UI.toast(`📷 已粘贴 ${fs.length} 张截图`); }
    };
    $('#ddParseBtn').onclick = async () => {
      const rawText = $('#ddRawText').value.trim();
      if (!ddImages.length && !rawText) return UI.toast('请先拍照/选择作业图片，或粘贴作业文字');
      $('#ddParseBtn').disabled = true;
      $('#ddParseMsg').textContent = ddImages.length ? `🤖 AI 正在同时识别 ${ddImages.length} 张照片并拆分清单（约 5~10 秒）...` : '⚡ 正在解析作业清单...';
      try {
        const res = await AIHelper.parseDingTalkHomework(ddImages, rawText);
        const p = Store.plan();
        p.school = res.school;
        p.extra = res.extra;
        p.schoolAwarded = false;
        p.extraAwarded = {};
        if ($('#ddBroadcastAll') && $('#ddBroadcastAll').checked) {
          await Store.broadcastHomework(res.school, res.extra);
          UI.toast(`✅ 已生成并同时下发给全部 ${children.length} 个孩子！`);
        } else {
          Store.save();
          UI.toast(`✅ 已为【${s.profile.name}】生成 ${res.school.length} 项学校作业 + ${res.extra.length} 项课外作业！`);
        }
        ddImages = [];
        render();
      } catch (err) {
        $('#ddParseBtn').disabled = false;
        $('#ddParseMsg').innerHTML = '<span style="color:var(--red)">❌ ' + esc(err.message) + '</span>';
      }
    };
    document.querySelectorAll('[data-del-school]').forEach(b => b.onclick = () => {
      const p = Store.plan(); p.school = p.school.filter(x => x.id !== b.dataset.delSchool); Store.save(); render();
    });
    document.querySelectorAll('[data-del-extra]').forEach(b => b.onclick = () => {
      const p = Store.plan(); p.extra = p.extra.filter(x => x.id !== b.dataset.delExtra); Store.save(); render();
    });
    $('#addSchBtn').onclick = () => {
      const txt = $('#addSchTxt').value.trim(); if (!txt) return;
      Store.plan().school.push({ id: Store.uid(), subject: $('#addSchSub').value, text: txt, done: false, feedback: '' });
      Store.save(); render();
    };
    $('#addExtBtn').onclick = () => {
      const txt = $('#addExtTxt').value.trim(); if (!txt) return;
      Store.plan().extra.push({ id: Store.uid(), subject: $('#addExtSub').value, text: txt, action: '', done: false, feedback: '' });
      Store.save(); render();
    };
    $('#aiProvider').onchange = e => {
      const pr = AIHelper.PRESETS[e.target.value];
      if (pr && pr.baseUrl) { $('#aiBaseUrl').value = pr.baseUrl; $('#aiModel').value = pr.model; }
    };
    $('#saveAiBtn').onclick = async () => {
      st.aiConfig = {
        provider: $('#aiProvider').value,
        baseUrl: $('#aiBaseUrl').value.trim(),
        model: $('#aiModel').value.trim(),
        apiKey: $('#aiKey').value.trim()
      };
      Store.save();
      if (Store.getCloud()) {
        const r = await Store.pushToCloudForce();
        UI.toast(r.ok ? '✅ AI 配置已保存并自动同步到所有手机/平板！' : '⚠ 已保存在本机，但云同步失败：' + r.msg);
      } else {
        UI.toast('✅ AI 配置已保存');
      }
      render();
    };
    $('#ghSaveBtn').onclick = async () => {
      const prov = $('#cloudProvider').value;
      const tk = $('#ghToken').value.trim(), gid = $('#ghGistId').value.trim();
      if (!tk) return UI.toast('请先填写私人令牌 Token');
      try {
        if (gid) {
          Store.setCloud(tk, gid, prov);
          const ok = await Store.sync(false);
          UI.toast(ok ? '☁️ 已绑定私有云并同步完成！' : '⚠ 绑定失败，请检查令牌和 Gist ID');
        } else {
          UI.toast('正在创建私有云存档...');
          await Store.createPrivateGist(tk, prov);
          UI.toast('☁️ 私有云存档创建成功！现在可复制口令给手机/iPad');
        }
        render();
      } catch (e) { UI.toast('❌ ' + e.message); }
    };
    if ($('#ghPushBtn')) $('#ghPushBtn').onclick = async () => { const r = await Store.pushToCloudForce(); UI.toast((r.ok ? '✅ ' : '❌ ') + r.msg); render(); };
    if ($('#ghPullBtn')) $('#ghPullBtn').onclick = async () => { const r = await Store.pullFromCloudForce(); UI.toast((r.ok ? '✅ ' : '❌ ') + r.msg); render(); };
    if ($('#ghClearBtn')) $('#ghClearBtn').onclick = () => { Store.setCloud('', ''); UI.toast('已关闭云同步'); render(); };
    fetch('/api/info').then(r => r.json()).then(info => {
      const box = $('#syncInfoBox');
      if (!box) return;
      box.innerHTML = `局域网直连地址（同 Wi-Fi）：<b style="color:#0369a1;user-select:all">${esc(info.url)}</b>`;
    }).catch(() => {});
    $('#chgPinBtn').onclick = () => {
      UI.modal(`<h3>🔑 修改家长密码</h3>
        <label class="field" style="margin-bottom:10px">新密码（至少 4 位）<input type="password" id="np1"></label>
        <label class="field" style="margin-bottom:10px">确认新密码<input type="password" id="np2"></label>
        <div id="npErr" style="color:var(--red);font-size:13px"></div>
        <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn ghost" onclick="UI.close()">取消</button><button class="btn green" id="npOk">保存新密码</button></div>`);
      $('#npOk').onclick = () => {
        const a = $('#np1').value.trim(), b = $('#np2').value.trim();
        if (a !== b) { $('#npErr').textContent = '两次输入不一致'; return; }
        const res = Store.setPin(a);
        if (!res.ok) { $('#npErr').textContent = res.msg; return; }
        UI.close(); UI.toast('✅ 家长密码已更新');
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
      // 小白友好：切换到 3~6 年级时自动确保开启英语
      if (oldGrade <= 2 && newGrade >= 3) st.subjectsOn.english = true;
      document.querySelectorAll('[data-ov]').forEach(sel => { if (sel.value === '') delete st.unitOverride[sel.dataset.ov]; else st.unitOverride[sel.dataset.ov] = Number(sel.value); });
      document.querySelectorAll('[data-rv]').forEach(inp => { const k = inp.dataset.rv; if (inp.value !== '' && Number(inp.value) !== Points.RULES[k].value) st.ruleValues[k] = Number(inp.value); else delete st.ruleValues[k]; });
      Store.save();
      if (Store.getCloud()) {
        const r = await Store.pushToCloudForce();
        UI.toast(r.ok ? '✅ 设置已保存并自动同步到手机/平板！' : '⚠ 已保存，但云同步失败：' + r.msg);
      } else {
        UI.toast('✅ 设置已保存');
      }
      render();
    };
    document.querySelectorAll('[data-delrw]').forEach(b => b.onclick = () => { s.rewards = s.rewards.filter(r => r.id !== b.dataset.delrw); Store.save(); render(); });
    $('#rwAdd').onclick = () => { const n = $('#rwName').value.trim(), c = Number($('#rwCost').value); if (!n || !c) return UI.toast('请填写奖励名称和积分'); s.rewards.push({ id: Store.uid(), name: n, cost: c }); Store.save(); render(); };
    $('#reciteBtn').onclick = () => { Points.award('recite', Points.val('recite'), '背诵打卡（家长确认）'); render(); };
    $('#pAward').onclick = () => { const p = Number($('#pPts').value); if (!p) return UI.toast('请输入金额'); Points.award('parent', p, '家长：' + ($('#pNote').value.trim() || (p > 0 ? '奖励' : '扣除'))); render(); };
    $('#exportBtn').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([Store.exportJSON()], { type: 'application/json' })); a.download = `三角洲特训营备份-${Store.today()}.json`; a.click(); };
    $('#importFile').onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { try { Store.importJSON(rd.result); UI.toast('✅ 导入成功'); render(); } catch (err) { UI.toast('导入失败：文件格式不正确'); } }; rd.readAsText(f); };
    $('#resetBtn').onclick = () => UI.confirm('确定清空所有学习记录和赏金积分吗？此操作不可恢复！', () => { Store.reset(); unlocked = false; render(); });
  }

  function render() {
    if (!Store.hasPin()) return renderSetup();
    if (!unlocked) return renderLogin();
    renderPanel();
  }
  Store.onSync((st, updated) => { if (updated) render(); });
  render();
})();
