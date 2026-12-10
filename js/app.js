/* 主程序：三角洲特训营（三角洲行动战术风格 + 1:1 零花钱积分 + 枪械军械库） */
(function () {
  const C = CURRICULUM;
  const $ = sel => document.querySelector(sel);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const subName = s => C.semesters.up.subjects[s].name;
  const subTag = s => `<span class="subject-tag s-${s}">${C.subjectIcon[s]} ${subName(s)}</span>`;
  const fmt = x => Points.fmt(x);

  const AVATARS = [
    { id: 'wolf',     name: '红狼 · Wolf',     img: 'assets/delta/op_wolf.jpg',     desc: '突击干员 · 动力外骨骼' },
    { id: 'hackclaw', name: '骇爪 · 麦晓雯',   img: 'assets/delta/op_hackclaw.jpg', desc: '侦察干员 · 信号破译器' },
    { id: 'stinger',  name: '蜂医 · 罗伊',     img: 'assets/delta/op_stinger.jpg',  desc: '支援干员 · 激素治疗枪' },
    { id: 'weilong',  name: '威龙 · 王宇昊',   img: 'assets/delta/op_weilong.jpg',  desc: '突击干员 · 动力推进' }
  ];
  const ARMORY = [
    { id: 'm4a1',   name: 'M4A1 战术突击步枪',   min: 0,   img: 'assets/delta/gun_m4a1.jpg',       desc: '零号列兵标配 · 全能突击主武器', fire: 76, acc: 80, mob: 84 },
    { id: 'vector', name: 'Vector 维克托冲锋枪', min: 3,   img: 'assets/delta/gun_vector.jpg?v=2', desc: '突击下士解锁 (3分) · 超高射速', fire: 72, acc: 74, mob: 96 },
    { id: 'm7',     name: 'M7 全威力战斗步枪',   min: 20,  img: 'assets/delta/gun_m7.jpg?v=2',     desc: '侦察上士解锁 (20分) · 6.8mm重火力', fire: 90, acc: 86, mob: 76 },
    { id: 'awm',    name: 'AWM 战术狙击步枪',    min: 35,  img: 'assets/delta/gun_awm.jpg?v=2',    desc: '行动少尉解锁 (35分) · .338一枪定乾坤', fire: 99, acc: 98, mob: 62 },
    { id: 'pkm',    name: 'PKM 通用机枪 · 典藏', min: 110, img: 'assets/delta/gun_pkm.jpg?v=2',    desc: '指挥少校解锁 (110分) · 巅峰火力压制', fire: 96, acc: 82, mob: 58 }
  ];
  const DELTA_MAPS = [
    { id: 'dam',     name: '零号大坝', img: 'assets/delta/maps/map_dam.jpg',     desc: '阿萨拉水力发电枢纽 · 每日必刷主战场' },
    { id: 'valley',  name: '长弓溪谷', img: 'assets/delta/maps/map_valley.jpg',  desc: '水边森林与铁路码头 · 情报侦察战区' },
    { id: 'space',   name: '航天基地', img: 'assets/delta/maps/map_space.jpg',   desc: '哈夫克发射中心 · 高价值物资战区' },
    { id: 'bakkesh', name: '巴克什',   img: 'assets/delta/maps/map_bakkesh.jpg', desc: '海港新城与尖塔 · 特战精英行动区' }
  ];
  function getCurMap() {
    const id = localStorage.getItem('df_active_map') || 'dam';
    return DELTA_MAPS.find(m => m.id === id) || DELTA_MAPS[0];
  }
  function setCurMap(id) { try { localStorage.setItem('df_active_map', id); } catch (e) {} }
  function curAvatar() {
    const p = Store.state.profile;
    if (p.avatar === 'custom' && p.customAvatar) return { id: 'custom', name: p.customAvatarName || '自定义特战干员', img: p.customAvatar, desc: '自定义三角洲干员造型' };
    return AVATARS.find(a => a.id === p.avatar) || AVATARS[0];
  }
  function curWeapon() {
    const pts = Points.seasonPoints();
    const unlocked = ARMORY.filter(g => pts >= g.min);
    const wid = Store.state.profile.weapon;
    return unlocked.find(g => g.id === wid) || unlocked[unlocked.length - 1] || ARMORY[0];
  }

  let parentUnlocked = false;
  let activeTimer = null;

  /* ================= 通用 UI ================= */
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
    },
    chooseAvatar() {
      const cur = curAvatar().id, p = Store.state.profile;
      const list = AVATARS.concat(p.customAvatar ? [{ id: 'custom', name: p.customAvatarName || '自定义特战干员', img: p.customAvatar, desc: '已上传的干员图片' }] : []);
      UI.modal(`<h3>🎖️ 选择你的三角洲特战干员</h3>
        <div class="muted">选一个你最喜欢的三角洲干员，或上传电脑里的干员图片（如威龙、露娜、牧羊人等）！</div>
        <div class="avatar-grid">${list.map(a => `<div class="avatar-opt ${a.id === cur ? 'selected' : ''}" data-av="${a.id}">
          <img src="${a.img}" alt="${esc(a.name)}"><div style="font-weight:bold;margin-top:6px">${esc(a.name)}</div>
          <div class="muted" style="font-size:12px">${esc(a.desc)}</div></div>`).join('')}</div>
        <div class="row space" style="margin-top:16px">
          <label class="btn small ghost">📁 上传自定义干员图片<input type="file" id="customAvFile" accept="image/*" class="hidden"></label>
          <button class="btn ghost" onclick="UI.close()">关闭</button>
        </div>`);
      document.querySelectorAll('[data-av]').forEach(el => el.onclick = () => {
        Store.state.profile.avatar = el.dataset.av; Store.save();
        UI.close(); refreshSide();
        const active = document.querySelector('#nav a.active');
        if (active && active.dataset.route === 'home') go('home');
        UI.toast('🎖️ 已切换特战角色：' + curAvatar().name);
      });
      $('#customAvFile').onchange = e => {
        const f = e.target.files[0]; if (!f) return;
        const rd = new FileReader();
        rd.onload = () => {
          Store.state.profile.customAvatar = rd.result;
          Store.state.profile.customAvatarName = f.name.replace(/\.[^.]+$/, '').slice(0, 12);
          Store.state.profile.avatar = 'custom';
          Store.save(); UI.close(); refreshSide();
          const active = document.querySelector('#nav a.active');
          if (active && active.dataset.route === 'home') go('home');
          UI.toast('🎖️ 已换上自定义 CF 角色造型！');
        };
        rd.readAsDataURL(f);
      };
    },
    chooseWeapon() {
      const pts = Points.seasonPoints(), eq = curWeapon().id;
      UI.modal(`<h3>🔫 三角洲军械库 · 切换主战武器</h3>
        <div class="muted" style="margin-bottom:12px">当前本学期战功：<b>${fmt(pts)} 分</b>。点击已解锁的武器即可立刻装备！</div>
        <div class="armory-grid">${ARMORY.map(g => {
          const unlocked = pts >= g.min;
          return `<div class="gun-card ${unlocked ? (eq === g.id ? 'equipped' : 'clickable') : 'locked'}" data-pickgun="${g.id}" data-unlocked="${unlocked ? 1 : 0}">
            <img src="${g.img}" alt="${esc(g.name)}">
            <div class="gun-card-body">
              <div class="gun-name">${eq === g.id ? '✅ 已装备 · ' : (unlocked ? '🔓 点击装备 · ' : '🔒 ')}${esc(g.name)}</div>
              <div class="gun-meta">${esc(g.desc)}</div>
            </div></div>`;
        }).join('')}</div>
        <div style="text-align:right;margin-top:14px"><button class="btn ghost" onclick="UI.close()">关闭</button></div>`);
      document.querySelectorAll('[data-pickgun]').forEach(el => el.onclick = () => {
        if (el.dataset.unlocked !== '1') return UI.toast('🔒 战功达到要求后自动解锁这把武器！');
        Store.state.profile.weapon = el.dataset.pickgun; Store.save();
        if (window.SoundFX) SoundFX.success();
        UI.close(); refreshSide();
        const active = document.querySelector('#nav a.active');
        if (active && (active.dataset.route === 'home' || active.dataset.route === 'points')) go(active.dataset.route);
        UI.toast('🔫 已切换主战武器：' + curWeapon().name);
      });
    },
    closeCel() {
      const ov = $('#celOverlay');
      if (ov) { ov.classList.add('hidden'); ov.innerHTML = ''; }
    },
    _openCel(innerHtml, colorA, colorB) {
      let ov = $('#celOverlay');
      if (!ov) {
        ov = document.createElement('div');
        ov.id = 'celOverlay';
        document.body.appendChild(ov);
      }
      ov.innerHTML = `<canvas id="celCanvas"></canvas>${innerHtml}`;
      ov.classList.remove('hidden');
      const cv = $('#celCanvas');
      if (cv && cv.getContext) {
        cv.width = window.innerWidth; cv.height = window.innerHeight;
        const ctx = cv.getContext('2d');
        const cx = cv.width / 2, cy = cv.height * 0.45;
        const pts = [];
        for (let i = 0; i < 65; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 2.5 + Math.random() * 8.5;
          pts.push({
            x: cx, y: cy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 2,
            r: 2 + Math.random() * 3.5, life: 1, dec: 0.012 + Math.random() * 0.015,
            col: i % 2 === 0 ? (colorA || '#fbbf24') : (colorB || '#34d399')
          });
        }
        const tick = () => {
          if (ov.classList.contains('hidden')) return;
          ctx.clearRect(0, 0, cv.width, cv.height);
          let alive = 0;
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            if (p.life <= 0) continue;
            alive++;
            p.x += p.vx; p.y += p.vy; p.vy += 0.14; p.vx *= 0.985; p.life -= p.dec;
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.fillStyle = p.col;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
          }
          ctx.globalAlpha = 1;
          if (alive > 0) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }
    },
    celebrateRankUp(oldRankName, newRank, nextCb) {
      if (!newRank) return;
      const rName = Array.isArray(newRank) ? newRank[1] : (newRank.name || String(newRank));
      const rPts = Array.isArray(newRank) ? newRank[0] : (newRank.min || 0);
      if (window.SoundFX && SoundFX.rankUp) SoundFX.rankUp();
      UI._openCel(`
        <div class="cel-rays"></div>
        <div class="cel-shock"></div>
        <div class="cel-stage">
          <div class="cel-badge">🎖️ 三角洲战功军衔晋升</div>
          <div class="cel-emblem">
            <div class="cel-emblem-ico">🎖️</div>
            <div class="cel-emblem-chev">▲ ▲ ▲</div>
          </div>
          ${oldRankName ? `<div class="cel-old-rank">原军衔：${esc(oldRankName)}</div>` : ''}
          <div style="font-size:13px;color:#fde68a;letter-spacing:1px">恭喜晋升全新军衔</div>
          <div class="cel-rank">${esc(rName)}</div>
          <div style="font-size:12.5px;color:#94a3b8;margin-bottom:16px">本学期累计战功突破 ${fmt(rPts)} 分 · 荣耀特战干员！</div>
          <div class="row" style="justify-content:center;gap:10px">
            <button type="button" class="btn orange big" id="celRankNextBtn">${nextCb ? '🔫 下一步：领取解锁武器' : '🔥 荣耀归队！'}</button>
          </div>
        </div>`, '#fbbf24', '#f97316');
      $('#celRankNextBtn').onclick = () => {
        UI.closeCel();
        if (nextCb) setTimeout(nextCb, 120);
      };
    },
    celebrateGunUnlock(g) {
      if (!g) return;
      if (window.SoundFX && SoundFX.gunUnlock) SoundFX.gunUnlock();
      UI._openCel(`
        <div class="cel-rays green"></div>
        <div class="cel-shock green"></div>
        <div class="cel-stage gun-mode">
          <div class="cel-badge green">🔓 三角洲军械库 · 新武器空投解锁</div>
          <div style="font-size:20px;font-weight:900;color:#6ee7b7;margin-top:2px">${esc(g.name)}</div>
          <div class="cel-gun-frame">
            <img class="cel-gun-img" src="${g.img}" alt="${esc(g.name)}">
            <div class="cel-scanline"></div>
          </div>
          <div style="font-size:12.5px;color:#cbd5e1;margin-bottom:6px">${esc(g.desc)}</div>
          <div class="cel-stats">
            <div class="cel-stat-row"><span>火力</span><div class="cel-stat-bar"><div class="cel-stat-fill" style="width:${g.fire || 85}%"></div></div><b>${g.fire || 85}</b></div>
            <div class="cel-stat-row"><span>精度</span><div class="cel-stat-bar"><div class="cel-stat-fill" style="width:${g.acc || 85}%"></div></div><b>${g.acc || 85}</b></div>
            <div class="cel-stat-row"><span>机动</span><div class="cel-stat-bar"><div class="cel-stat-fill" style="width:${g.mob || 80}%"></div></div><b>${g.mob || 80}</b></div>
          </div>
          <div class="row" style="justify-content:center;gap:10px">
            <button type="button" class="btn orange" id="celEquipBtn">🔫 立即装备这把枪</button>
            <button type="button" class="btn green" id="celGunCloseBtn">🔥 收进军械库</button>
          </div>
        </div>`, '#34d399', '#fbbf24');
      $('#celGunCloseBtn').onclick = () => UI.closeCel();
      $('#celEquipBtn').onclick = () => {
        Store.state.profile.weapon = g.id; Store.save();
        if (window.SoundFX) SoundFX.success();
        UI.closeCel(); refreshSide();
        UI.toast('🔫 已装备新武器：' + g.name);
      };
    },
    celebrateExtract(mapName, todayPts) {
      if (window.SoundFX && SoundFX.extractWin) SoundFX.extractWin();
      UI._openCel(`
        <div class="cel-rays green"></div>
        <div class="cel-shock green"></div>
        <div class="cel-stage gun-mode">
          <div class="cel-badge green">🚁 三角洲行动 · 满载撤离成功</div>
          <div class="cel-emblem" style="background:radial-gradient(circle at 35% 30%, #6ee7b7, #059669 65%, #064e3b 100%);border-color:#d1fae5">
            <div class="cel-emblem-ico">🚁</div>
            <div class="cel-emblem-chev">CLEAR</div>
          </div>
          <div class="cel-rank" style="color:#6ee7b7;font-size:26px">${esc(mapName)} · 全清撤离！</div>
          <div style="font-size:14px;color:#e2e8f0;margin-bottom:16px">今日作战任务全部圆满完成，共带出赏金 <b style="color:#fbbf24;font-size:18px">¥${fmt(todayPts)}</b>！</div>
          <button type="button" class="btn green big" id="celExtCloseBtn">🎖️ 完美收工！</button>
        </div>`, '#34d399', '#fbbf24');
      $('#celExtCloseBtn').onclick = () => UI.closeCel();
    },
    celebrateUnlock(newRank, guns, oldRankName) {
      const g = guns && guns.length ? guns[guns.length - 1] : null;
      if (newRank && g) {
        UI.celebrateRankUp(oldRankName, newRank, () => UI.celebrateGunUnlock(g));
      } else if (newRank) {
        UI.celebrateRankUp(oldRankName, newRank);
      } else if (g) {
        UI.celebrateGunUnlock(g);
      }
    }
  };
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') UI.close(); });
  $('#avatarSwitch').onclick = () => UI.chooseAvatar();

  function syncBadgeHtml() {
    const st = Store.syncStatus, fc = Store.getFamilyCode();
    const txt = st === 'cloud' ? (fc ? `☁️ 家庭 ${fc} 已同步` : '☁️ 云端已同步') : st === 'synced' ? '🟢 已与电脑同步' : st === 'syncing' ? '🟡 同步中...' : (fc ? `⚪ 家庭 ${fc} 离线` : '🔗 点此绑定家庭码');
    const cls = st === 'cloud' ? 'synced' : st;
    return `<button type="button" class="sync-pill ${cls}" id="syncBtn" title="点击绑定 6 位家庭配对码或立即同步">${txt}</button>`;
  }
  function refreshSide() {
    const s = Store.state, lv = Points.level(), av = curAvatar(), wp = curWeapon();
    document.title = `三角洲特训营 · 小学${Course.gradeLabel()}同步特训`;
    $('#sideAvatar').src = av.img;
    $('#brandSub').textContent = `${s.profile.name} · ${Course.semester().label}`;
    $('#sideRank').textContent = lv.name;
    const sw = $('#sideWeapon');
    if (sw) {
      sw.innerHTML = `<img src="${wp.img}" alt="${esc(wp.name)}"><div class="side-weapon-name">🔫 ${esc(wp.name)} · 换枪</div>`;
      sw.onclick = () => UI.chooseWeapon();
    }
    $('#sidePoints').innerHTML = `赏金积分（1:1）<br><b>${fmt(s.points.balance)}</b> <span class="rmb">≈ ¥${fmt(s.points.balance)}</span><br>连续报到 ${Points.streak()} 天${syncBadgeHtml()}`;
    const sb = $('#syncBtn');
    if (sb) sb.onclick = () => {
      const fc = Store.getFamilyCode();
      UI.modal(`<h3>🏠 绑定家庭（腾讯云自动同步）</h3>
        <div class="muted" style="margin-bottom:12px">向爸爸妈妈要 <b>6 位家庭配对码</b>（显示在家长端顶部），填进来后，年级、作业清单、积分和军衔都会自动云同步！</div>
        <div class="card" style="background:#f0fdf4;border-color:#86efac;margin-bottom:12px">
          <label class="field">6 位家庭配对码
            <input type="text" id="familyCodeIn" value="${esc(fc)}" placeholder="例如：582914" style="font-size:24px;letter-spacing:4px;text-align:center;font-weight:bold">
          </label>
          <div class="row" style="margin-top:10px;justify-content:center">
            <button class="btn green" id="bindFamilyBtn">✅ 绑定并立即同步</button>
            ${fc ? '<button class="btn ghost" id="syncNowBtn">🔄 立即同步</button>' : ''}
          </div>
        </div>
        ${Store.getChildren().length > 1 ? `<div class="card" style="background:#eff6ff;border-color:#93c5fd;margin-bottom:12px">
          <div style="font-weight:bold;color:#1d4ed8;margin-bottom:8px">👶 切换当前使用这台设备的孩子</div>
          <div class="row" style="gap:8px;flex-wrap:wrap">${Store.getChildren().map(ch => `<button type="button" class="btn small ${ch.id === Store.getChildId() ? 'orange' : 'ghost'}" data-mod-child="${ch.id}">${ch.id === Store.getChildId() ? '✅ ' : '👤 '}${esc(ch.name)}（${ch.grade}年级）</button>`).join('')}</div>
        </div>` : ''}
        <div style="text-align:right"><button class="btn ghost" onclick="UI.close()">关闭</button></div>`);
      document.querySelectorAll('[data-mod-child]').forEach(b => b.onclick = async () => {
        UI.close();
        UI.toast('🔄 正在切换孩子档案...');
        await Store.switchChild(b.dataset.modChild);
        go('home');
      });
      $('#bindFamilyBtn').onclick = async () => {
        const c = $('#familyCodeIn').value.trim();
        if (!/^[A-Za-z0-9]{6,16}$/.test(c)) return UI.toast('请输入 6 位家庭配对码');
        Store.setFamilyCode(c);
        const r = await Store.pullFromCloudForce();
        if (r.ok) { UI.toast('☁️ 家庭 ' + c + ' 绑定成功，已同步家长设置与作业！'); UI.close(); go('home'); }
        else { await Store.sync(false); UI.toast('☁️ 已绑定家庭码 ' + c); UI.close(); refreshSide(); }
      };
      if ($('#syncNowBtn')) $('#syncNowBtn').onclick = () => Store.sync(false).then(ok => { UI.toast(ok ? '☁️ 已与腾讯云同步完成！' : '⚪ 当前网络不佳，离线照常学习'); if (ok) UI.close(); });
    };
  }
  let prevSeasonPts = Points.seasonPoints();
  let prevRankName = Points.level().name;
  Points.onChange(() => {
    refreshSide();
    const curPts = Points.seasonPoints(), curLv = Points.level();
    if (curPts > prevSeasonPts) {
      const oldName = prevRankName;
      const rankUp = curLv.name !== prevRankName ? curLv : null;
      const newGuns = ARMORY.filter(g => prevSeasonPts < g.min && curPts >= g.min);
      prevSeasonPts = curPts; prevRankName = curLv.name;
      if (rankUp || newGuns.length) {
        setTimeout(() => UI.celebrateUnlock(rankUp, newGuns, oldName), 260);
      }
    } else {
      prevSeasonPts = curPts; prevRankName = curLv.name;
    }
  });
  Store.onSync((st, updated) => {
    refreshSide();
    if (updated) {
      const active = document.querySelector('#nav a.active');
      if (active && !session) go(active.dataset.route);
    }
  });

  /* ================= 路由 ================= */
  const routes = {};
  function go(route, arg) {
    if (activeTimer) { clearInterval(activeTimer); activeTimer = null; }
    Speech.stop();
    document.querySelectorAll('#nav a, #mobileNav a').forEach(a => a.classList.toggle('active', a.dataset.route === route));
    const v = $('#view'); v.scrollTop = 0;
    (routes[route] || routes.home)(v, arg);
    refreshSide();
  }
  window.go = go;
  document.querySelectorAll('#nav a, #mobileNav a').forEach(a => a.onclick = () => go(a.dataset.route));

  /* ================= 首页：作战指挥部 ================= */
  routes.home = v => {
    const s = Store.state, today = Store.today(), day = Store.day(), av = curAvatar();
    const checked = s.checkins.includes(today);
    const lv = Points.level();
    const pct = lv.next ? Math.min(100, Math.round((lv.seasonPts - lv.min) / (lv.next[0] - lv.min) * 100)) : 100;
    const rate = Points.completionRate();
    const rep = s.repeatStats[today];
    const hour = new Date().getHours();
    const hello = hour < 12 ? '早上好' : hour < 18 ? '下午好' : '晚上好';
    v.innerHTML = `
      ${!Store.getFamilyCode() ? `<div class="card" id="inlineBindCard" style="margin-bottom:14px;background:#f0fdf4;border:2px solid #22c55e">
        <div class="row space" style="gap:10px">
          <div>
            <b style="font-size:16px;color:#15803d">🏠 绑定家庭配对码（自动同步家长作业与积分）</b>
            <div class="muted" style="font-size:13px;margin-top:2px">输入家长端顶部的 6 位数字家庭码即可</div>
          </div>
          <div class="row" style="gap:8px">
            <input type="text" id="inlineFamilyIn" placeholder="例如 822606" style="width:150px;font-size:18px;font-weight:bold;text-align:center;letter-spacing:2px">
            <button type="button" class="btn green" id="inlineFamilyBtn">✅ 绑定同步</button>
          </div>
        </div>
      </div>` : ''}
      ${(() => {
        const chs = Store.getChildren(), cid = Store.getChildId();
        if (chs.length <= 1) return '';
        const picked = Store.hasPickedChild();
        return `<div class="card" style="margin-bottom:14px;background:${picked ? '#eff6ff' : '#fef3c7'};border:2px solid ${picked ? '#60a5fa' : '#f59e0b'}">
          <div class="row space" style="gap:10px;flex-wrap:wrap">
            <div>
              <b style="font-size:15.5px;color:${picked ? '#1d4ed8' : '#b45309'}">${picked ? '👦 当前账号：' + esc(s.profile.name) + '（可点右侧切换）' : '👶 请选择这台设备属于哪位小特种兵：'}</b>
              ${!picked ? '<div class="muted" style="font-size:12.5px">选好后这台平板会永久记住你的专属作业与赏金！</div>' : ''}
            </div>
            <div class="row" style="gap:8px;flex-wrap:wrap">
              ${chs.map(ch => `<button type="button" class="btn small ${ch.id === cid && picked ? 'orange' : 'green'}" data-pick-child="${ch.id}">${ch.id === cid && picked ? '✅ ' : '👤 '}${esc(ch.name)}（${ch.grade}年级）</button>`).join('')}
            </div>
          </div>
        </div>`;
      })()}
      <div class="cf-banner">
        <div class="cf-banner-left">
          <div>
            <div class="cf-tag">🔺 ${esc(av.name)} · ${lv.name} · 🔫 ${esc(curWeapon().name)}</div>
            <h1>${hello}，${esc(s.profile.name)}！准备空降特训！</h1>
            <div class="sub">${today} · ${Course.semester().label} · 第 ${Course.weekNo()} 周 · 每日目标：稳赚 ¥1.00 赏金</div>
          </div>
        </div>
        <div class="cf-banner-right">
          <button class="btn ${checked ? 'ghost' : 'orange'}" id="checkinBtn" ${checked ? 'disabled' : ''}>${checked ? '✅ 已报到' : '🎯 战前签到 +¥' + fmt(Points.val('checkin'))}</button>
          <img class="cf-hero-img" id="heroSwitch" src="${av.img}" alt="${esc(av.name)}" title="点击更换三角洲特战干员">
        </div>
      </div>
      <div id="tacticalMapBox"></div>
      <div class="grid grid-4" style="margin-top:15px">
        <div class="card stat"><div class="num">¥${fmt(s.points.balance)}</div><div class="lbl">可用赏金积分（1:1真钱）</div></div>
        <div class="card stat"><div class="num">¥${fmt(Points.todayPoints())}</div><div class="lbl">今日已赚赏金</div></div>
        <div class="card stat"><div class="num" style="color:${rate > 95 ? 'var(--green)' : 'var(--orange)'}">${rate}%</div><div class="lbl">今日作业完成率（>95%才得分）</div></div>
        <div class="card stat"><div class="num">${Points.streak()} 天</div><div class="lbl">连续报到天数</div></div>
      </div>
      <div class="card" style="margin-top:15px">
        <div class="row space"><b>🎖️ ${Course.semester().label}军衔：${lv.name}（本学期战功 ${fmt(lv.seasonPts)} 分）</b><span class="muted">${lv.next ? '距离晋升 ' + lv.next[1] + ' 还差 ' + fmt(lv.next[0] - lv.seasonPts) + ' 分（新学期自动重置）' : '已晋升本学期最高军衔！'}</span></div>
        <div class="progress" style="margin-top:8px"><div style="width:${pct}%"></div></div>
      </div>
      ${(() => {
        const p = Store.plan();
        if (!p.school.length) return '';
        const doneN = p.school.filter(x => x.done).length;
        const allOk = doneN === p.school.length;
        return `<div class="card clickable" style="margin-top:15px;border-left:5px solid ${allOk ? 'var(--green)' : '#0284c7'};background:${allOk ? '#f0fdf4' : '#f0f9ff'}" onclick="go('homework')">
          <div class="row space">
            <div><h3 style="margin:0">🏫 今日学校钉钉作业清单（已完成 ${doneN} / ${p.school.length}）</h3>
            <div class="muted" style="margin-top:4px">${allOk ? '✅ 学校作业已全部完成！课外拓展清单已解锁，快去赚额外赏金吧！' : '请优先完成学校布置的作业并拍照让教官检查指导，全完成奖 +¥' + fmt(Points.val('schoolHwAll'))}</div></div>
            <button class="btn ${allOk ? 'green' : ''}">📋 进入作业清单</button>
          </div></div>`;
      })()}
      <h2>🎯 今日作战任务（按教材进度同步）</h2>
      <div class="grid grid-4" id="taskCards"></div>
      <h2>🔥 专项特训靶场</h2>
      <div class="grid grid-3">
        <div class="card clickable" onclick="go('repeat')"><h3>🎧 英语无线电复读</h3><div class="muted">今日已跟读 ${rep ? rep.count : 0} 句${rep && rep.count ? '，平均准确率 ' + Math.round(rep.sumAcc / rep.count) + '%' : ''}（每日上限 ¥${fmt(Points.val('repeatCap'))}）</div></div>
        <div class="card clickable" onclick="go('oral')"><h3>⚡ 极速口算靶场</h3><div class="muted">60 秒连射口算，最高纪录 ${s.oral.best || 0} 题</div></div>
        <div class="card clickable" onclick="go('mistakes')"><h3>💣 错题排雷本</h3><div class="muted">还有 ${s.mistakes.length} 颗错题地雷等你清除</div></div>
      </div>`;
    v.querySelectorAll('[data-pick-child]').forEach(b => b.onclick = async () => {
      UI.toast('🔄 正在切换孩子档案...');
      await Store.switchChild(b.dataset.pickChild);
      go('home');
    });
    $('#checkinBtn').onclick = () => { Points.checkin(); go('home'); };
    if ($('#inlineFamilyBtn')) {
      $('#inlineFamilyBtn').onclick = async () => {
        const c = ($('#inlineFamilyIn').value || '').trim();
        if (!/^[A-Za-z0-9]{6,16}$/.test(c)) return UI.toast('请输入 6 位家庭配对码');
        Store.setFamilyCode(c);
        const r = await Store.pullFromCloudForce();
        if (r.ok) { UI.toast('☁️ 家庭 ' + c + ' 绑定成功，已同步家长设置与作业！'); go('home'); }
        else { await Store.sync(false); UI.toast('☁️ 已绑定家庭码 ' + c); go('home'); }
      };
    }
    $('#heroSwitch').onclick = () => UI.chooseAvatar();
    const renderTacticalMap = () => {
      const box = $('#tacticalMapBox');
      if (!box) return;
      const mp = getCurMap();
      const subs = Course.enabledSubjects();
      const plan = Store.plan();
      const schoolTotal = plan.school.length;
      const schoolDone = plan.school.filter(x => x.done).length;
      const schoolOk = schoolTotal > 0 && schoolDone === schoolTotal;
      const prevDone = subs.filter(sub => day.flags.lesson && day.flags.lesson[sub]).length;
      const prevOk = prevDone >= subs.length;
      const nextUnprev = subs.find(sub => !(day.flags.lesson && day.flags.lesson[sub])) || subs[0];
      const syncDone = subs.filter(sub => day.homework[sub] && day.homework[sub].submitted).length;
      const syncOk = syncDone >= subs.length;
      const repCount = rep ? rep.count : 0;
      const repOk = repCount >= 3;
      const misCount = s.mistakes.length;
      const oralBest = s.oral.best || 0;
      const oralPlayedToday = !!(day.flags && (day.flags.oralPlayed || day.flags.oralPts > 0));
      const specOk = misCount === 0 && oralPlayedToday;
      const totalPins = schoolTotal > 0 ? 5 : 4;
      const cleared = (schoolOk ? 1 : 0) + (prevOk ? 1 : 0) + (syncOk ? 1 : 0) + (repOk ? 1 : 0) + (specOk ? 1 : 0);
      const canExtract = (schoolTotal === 0 || schoolOk) && prevOk && syncOk;

      const pins = [
        {
          id: 'school', x: 18, y: 27, cls: 'school' + (schoolOk ? ' done' : ''),
          ico: schoolOk ? '✅' : '🏫',
          label: schoolTotal ? `学校作业 ${schoolDone}/${schoolTotal}` : '学校作业(待发布)',
          act: () => go('homework')
        },
        {
          id: 'preview', x: 48, y: 24, cls: 'preview' + (prevOk ? ' done' : ''),
          ico: prevOk ? '✅' : '📖',
          label: `课本预习 ${prevDone}/${subs.length}`,
          act: () => go('learn', nextUnprev)
        },
        {
          id: 'sync', x: 77, y: 28, cls: 'sync' + (syncOk ? ' done' : ''),
          ico: syncOk ? '✅' : (prevDone === 0 ? '🔒' : '⚔️'),
          label: prevDone === 0 ? '同步题(先预习)' : `同步作战 ${syncDone}/${subs.length}`,
          act: () => go('homework')
        },
        {
          id: 'repeat', x: 22, y: 74, cls: 'special' + (repOk ? ' done' : ''),
          ico: repOk ? '✅' : '🎧',
          label: `英语复读 ${repCount}句`,
          act: () => go('repeat')
        },
        {
          id: 'special', x: 52, y: 74, cls: 'special' + (specOk ? ' done' : ''),
          ico: specOk ? '✅' : (misCount ? '💣' : '⚡'),
          label: misCount ? `错题排雷 ${misCount}题` : `极速口算(${oralBest})`,
          act: () => go(misCount ? 'mistakes' : 'oral')
        },
        {
          id: 'extract', x: 83, y: 72, cls: 'extract' + (canExtract ? ' ready' : ''),
          ico: '🚁',
          label: canExtract ? '撤离点·点击撤离!' : '撤离点(待清剿)',
          act: () => {
            if (canExtract) UI.celebrateExtract(mp.name, Points.todayPoints());
            else UI.toast('🚁 请先完成「学校作业」和「课本预习/同步作战」，再呼叫直升机撤离！');
          }
        }
      ];

      box.innerHTML = `<div class="tmap-card">
        <div class="tmap-head">
          <div>
            <div class="tmap-title">🗺️ 三角洲战术行动地图 · ${esc(mp.name)}</div>
            <div style="font-size:12px;color:#94a3b8;margin-top:2px">${esc(mp.desc)} · 点击地图据点直接执行今日任务</div>
          </div>
          <div class="tmap-tabs">
            ${DELTA_MAPS.map(m => `<button type="button" class="tmap-tab ${m.id === mp.id ? 'active' : ''}" data-mapid="${m.id}">${esc(m.name)}</button>`).join('')}
          </div>
        </div>
        <div class="tmap-stage" style="background-image:url('${mp.img}')">
          <div class="tmap-hud">📡 战区进度：已占领 ${cleared}/${totalPins} 个据点 · ${canExtract ? '🟢 撤离直升机已就绪' : '🟡 行动进行中'}</div>
          <svg class="tmap-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
            <polyline points="18,27 48,24 77,28 83,72 52,74 22,74 18,27" fill="none" stroke="rgba(52,211,153,0.68)" stroke-width="0.7" stroke-dasharray="2.4,1.8"/>
          </svg>
          ${pins.map(p => `<button type="button" class="tmap-pin ${p.cls}" data-pin="${p.id}" style="left:${p.x}%;top:${p.y}%">
            <span class="tmap-dot">${p.ico}</span>
            <span class="tmap-label">${esc(p.label)}</span>
          </button>`).join('')}
        </div>
        <div class="tmap-foot">
          <span>🔴 红色=学校作业　🔵 蓝色=课本预习　🟠 橙色=同步题　🟢 绿色=已占领</span>
          <span style="color:#fbbf24;font-weight:bold">今日已带出：¥${fmt(Points.todayPoints())}</span>
        </div>
      </div>`;
      box.querySelectorAll('[data-mapid]').forEach(btn => btn.onclick = () => {
        setCurMap(btn.dataset.mapid);
        renderTacticalMap();
      });
      box.querySelectorAll('[data-pin]').forEach(btn => btn.onclick = () => {
        const p = pins.find(x => x.id === btn.dataset.pin);
        if (p && p.act) p.act();
      });
    };
    renderTacticalMap();
    $('#taskCards').innerHTML = Course.enabledSubjects().map(sub => {
      const u = Course.currentUnit(sub), hw = day.homework[sub];
      const read = day.flags.lesson && day.flags.lesson[sub];
      return `<div class="card b-${sub}">
        <div class="row space">${subTag(sub)}<span class="muted">第 ${Course.unitIndex(sub) + 1}/${Course.subject(sub).units.length} 单元</span></div>
        <h3 style="margin-top:10px">${esc(u.title)}</h3>
        <div style="margin:10px 0;line-height:2;font-size:14px">
          ${read ? '✅' : '⬜'} 课本预习（+¥${fmt(Points.val('lessonRead'))}）<br>
          ${hw && hw.submitted ? '✅ 作战完成（对 ' + hw.correct + '/' + hw.total + '）' : '⬜ 每日作业'}
        </div>
        <div class="row">
          <button class="btn small ${read ? 'ghost' : 'green'}" onclick="go('learn','${sub}')">${read ? '📖 复习课文' : '📖 1. 先预习（5题）'}</button>
          <button class="btn small ${read ? (hw && hw.submitted ? 'ghost' : '') : 'ghost'}" onclick="startHomework('${sub}')">${read ? (hw && hw.submitted ? '再练一次' : '✏️ 2. 出击做题') : '🔒 需先预习'}</button>
        </div></div>`;
    }).join('');
  };

  /* ================= 课本同步 ================= */
  let learnState = { sub: 'chinese', unit: null };
  routes.learn = (v, sub) => {
    if (sub) { learnState.sub = sub; learnState.unit = null; }
    const subj = Course.subject(learnState.sub);
    const curIdx = Course.unitIndex(learnState.sub);
    const uIdx = learnState.unit === null ? curIdx : learnState.unit;
    const u = subj.units[uIdx];
    const semLabel = Course.semester().label;
    const read = Store.day().flags.lesson && Store.day().flags.lesson[learnState.sub];
    v.innerHTML = `
      <h1>📖 课本同步</h1>
      <div class="sub">${semLabel} · 和学校课本同步预习。${subj.verified ? '' : '<span class="pill orange">目录待家长核对</span>'}</div>
      <div class="row" style="margin-bottom:16px">${Course.enabledSubjects().map(s => `<button class="btn ${s === learnState.sub ? '' : 'ghost'}" data-sub="${s}">${C.subjectIcon[s]} ${subName(s)}</button>`).join('')}</div>
      <div class="grid learn-grid">
        <div class="card">
          <h3>${subName(learnState.sub)} · ${esc(subj.edition)}</h3>
          <div class="muted" style="margin-bottom:10px">${esc(subj.note)}</div>
          <ul class="unit-list">${subj.units.map((x, i) => `<li class="${i === uIdx ? 'current' : ''} ${i < curIdx ? 'done' : ''}" data-u="${i}" style="cursor:pointer"><span>${esc(x.title)}</span>${i === curIdx ? '<span class="pill">当前进度</span>' : i < curIdx ? '<span class="pill green">已学</span>' : ''}</li>`).join('')}</ul>
        </div>
        <div class="card b-${learnState.sub}">
          <div class="row space"><h2 style="margin:0">${esc(u.title)}</h2><button class="btn small ghost" id="readKp">🔊 读给我听</button></div>
          <h3 style="margin-top:16px">本单元内容</h3>
          <div class="row">${u.lessons.map(l => `<span class="pill">${esc(l)}</span>`).join('')}</div>
          <h3 style="margin-top:18px">💡 知识要点</h3>
          <ol class="kp">${u.keypoints.map(k => `<li>${esc(k)}</li>`).join('')}</ol>
          <div class="row" style="margin-top:20px">
            ${uIdx === curIdx ? (read
              ? `<span class="pill green" style="padding:8px 14px;font-size:14px">✅ 今日预习已完成</span>`
              : `<button class="btn green" id="previewBtn">🎯 开始预习闯关（5 题，做完 +¥${fmt(Points.val('lessonRead'))}）</button>`) : ''}
            <button class="btn orange" id="xylBtn">📘 《学与练》同步练习</button>
            <button class="btn ${uIdx === curIdx && !read ? 'ghost' : ''}" id="practiceBtn">✏️ 练习本单元（10 题）</button>
            <button class="btn ghost" id="bookBtn">📖 打开电子课本</button>
          </div>
          <div id="xylPanel" class="hidden" style="margin-top:12px;padding:12px;background:#fff7ed;border:1px solid #fdba74;border-radius:12px">
            <div style="font-weight:bold;color:#c2410c;margin-bottom:8px">📘 《学与练》分层特训（${Course.semester().label} ${subName(learnState.sub)} · ${esc(u.title)}）</div>
            <div class="row" style="gap:8px;flex-wrap:wrap">
              <button type="button" class="btn small green" id="xylBase">① 基础过关（6题）</button>
              <button type="button" class="btn small" id="xylMid">② 能力提升（8题）</button>
              <button type="button" class="btn small purple" id="xylHard">③ 思维拓展（6题）</button>
              <label class="btn small orange" style="margin:0">📸 拍纸质《学与练》AI批改<input type="file" id="xylPhotoIn" accept="image/*" multiple capture="environment" class="hidden"></label>
            </div>
            <div id="xylFbBox" class="hidden" style="margin-top:10px"></div>
          </div>
          ${uIdx === curIdx && !read ? '<div class="muted" style="margin-top:8px">📌 必须看完要点并把 5 道预习题全部做完，才算预习完成并获得赏金！</div>' : ''}
        </div>
      </div>`;
    v.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => { learnState = { sub: b.dataset.sub, unit: null }; go('learn'); });
    v.querySelectorAll('[data-u]').forEach(li => li.onclick = () => { learnState.unit = Number(li.dataset.u); go('learn'); });
    $('#readKp').onclick = () => Speech.speak(u.title.replace(/·/g, '，') + '。' + u.keypoints.join('。'), 'zh-CN');
    if ($('#previewBtn')) $('#previewBtn').onclick = () => startQuiz({ mode: 'preview', subject: learnState.sub, title: `${subName(learnState.sub)} · ${u.title} · 预习闯关`, questions: QB.make(learnState.sub, u.id, 5) });
    $('#practiceBtn').onclick = () => startQuiz({ mode: 'practice', subject: learnState.sub, title: `${subName(learnState.sub)} · ${u.title} · 练习`, questions: QB.make(learnState.sub, u.id, 10) });
    $('#xylBtn').onclick = () => {
      const p = $('#xylPanel');
      if (p) p.classList.toggle('hidden');
    };
    if ($('#xylBase')) $('#xylBase').onclick = () => startQuiz({ mode: 'practice', subject: learnState.sub, title: `《学与练·基础过关》${subName(learnState.sub)} · ${u.title}`, questions: QB.make(learnState.sub, u.id, 6) });
    if ($('#xylMid')) $('#xylMid').onclick = () => startQuiz({ mode: 'practice', subject: learnState.sub, title: `《学与练·能力提升》${subName(learnState.sub)} · ${u.title}`, questions: QB.make(learnState.sub, u.id, 8) });
    if ($('#xylHard')) $('#xylHard').onclick = () => startQuiz({ mode: 'practice', subject: learnState.sub, title: `《学与练·思维拓展》${subName(learnState.sub)} · ${u.title}`, questions: QB.homework(learnState.sub, 6) });
    if ($('#xylPhotoIn')) $('#xylPhotoIn').onchange = async e => {
      const files = e.target.files; if (!files || !files.length) return;
      const box = $('#xylFbBox');
      box.classList.remove('hidden');
      box.innerHTML = `<div class="muted">🤖 AI 教官正在批改你的《学与练》，请稍等 5~10 秒...</div>`;
      try {
        const urls = [];
        for (const f of Array.from(files).slice(0, 4)) urls.push(await AIHelper.compressImage(f, 1200, 0.82));
        const fb = await AIHelper.checkHomeworkPhoto(`《学与练》${u.title} 同步练习`, subName(learnState.sub), urls);
        box.innerHTML = `<div class="explain" style="max-height:45vh;overflow-y:auto">${esc(fb)}</div>`;
      } catch (err) {
        box.innerHTML = `<div style="color:var(--red)">❌ ${esc(err.message)}</div>`;
      }
    };
    $('#bookBtn').onclick = () => {
      const semDir = Course.semester().label;
      const fileName = subName(learnState.sub) + '.pdf';
      const local = `../textbooks/${semDir}/${fileName}`;
      if (window.AndroidBridge && window.AndroidBridge.openPdf) {
        UI.modal(`<h3>📖 打开电子课本（${semDir} · ${subName(learnState.sub)}）</h3>
          <p><a class="btn green big" style="width:100%;text-align:center" href="${C.officialLinks.platform}" target="_blank">🌐 在线免费看官方正版课本（免下载）</a></p>
          <p class="muted">在国家中小学智慧教育平台选择：小学 → ${Course.gradeLabel()} → ${subName(learnState.sub)} → ${esc(subj.edition)}</p>
          <hr style="border:none;border-top:1px solid var(--border);margin:14px 0">
          <p><button class="btn ghost" style="width:100%" id="androidOpenPdf">📁 打开电脑已下载的本地 PDF（离线缓存）</button></p>
          <div style="text-align:right;margin-top:12px"><button class="btn ghost" onclick="UI.close()">关闭</button></div>`);
        $('#androidOpenPdf').onclick = () => {
          UI.close();
          window.AndroidBridge.openPdf(semDir, fileName, Store.apiBase());
        };
        return;
      }
      UI.modal(`<h3>📖 打开电子课本（${semDir} · ${subName(learnState.sub)}）</h3>
        <p><a class="btn green" href="${C.officialLinks.platform}" target="_blank">🌐 在线免费看官方正版课本（免下载 · 推荐）</a></p>
        <p class="muted">国家中小学智慧教育平台：小学 → ${Course.gradeLabel()} → ${subName(learnState.sub)} → ${esc(subj.edition)}</p>
        <p style="margin-top:14px"><a class="btn ghost" href="${local}" target="_blank">📁 打开本地已下载 PDF</a> <span class="muted">textbooks/${semDir}/${fileName}</span></p>
        <div style="text-align:right"><button class="btn ghost" onclick="UI.close()">关闭</button></div>`);
    };
  };

  /* ================= 每日作战作业（先学校钉钉清单 + 拍照AI指导 → 再课外清单 → 软件同步题） ================= */
  routes.homework = v => {
    const day = Store.day(), rate = Points.completionRate(), plan = Store.plan();
    const schoolDone = plan.school.filter(x => x.done).length;
    const schoolAllDone = plan.school.length === 0 || schoolDone === plan.school.length;
    const tagFor = s => s === 'other' ? '<span class="pill">📌 综合</span>' : subTag(s);
    const fbBadge = fb => {
      if (/全对|全部正确|完全正确/.test(fb)) return { cls: 'green', label: '✅ 全对', color: '#15803d' };
      if (/部分错误|错题|有[1-9一二两三四五]道|需要修改|漏题/.test(fb)) return { cls: 'orange', label: '⚠️ 部分错误', color: '#c2410c' };
      return { cls: '', label: '📝 已批改', color: '#0369a1' };
    };
    const extractPraise = fb => {
      const m = String(fb || '').match(/(?:🌟\s*鼓励[:：]|鼓励[:：])\s*([^\n]+)/);
      if (m) return m[1].trim();
      const lines = String(fb || '').split(/\n+/).map(s => s.trim()).filter(Boolean);
      return lines[lines.length - 1] || fb;
    };
    const renderFbFold = (fb, title) => {
      if (!fb) return '';
      const b = fbBadge(fb);
      return `<details style="margin-top:8px">
        <summary style="cursor:pointer;font-weight:bold;color:${b.color};user-select:none">
          <span class="pill ${b.cls}">${b.label}</span> ${title}（点击展开/收起评语）
        </summary>
        <div class="explain" style="margin-top:6px">${esc(fb)}
          <div class="row" style="margin-top:8px;gap:8px">
            <button type="button" class="btn small green" data-read-fb="${esc(extractPraise(fb))}">🔊 听鼓励表扬</button>
            <button type="button" class="btn small ghost" data-read-fb="${esc(fb)}">🔊 听完整评语</button>
          </div>
        </div>
      </details>`;
    };

    const schoolCardHtml = plan.school.length ? `
      <div class="card" style="border-top:4px solid #0284c7;margin-bottom:16px">
        <div class="row space">
          <h2 style="margin:0">🏫 第一关：今日学校作业清单（${schoolDone}/${plan.school.length}）</h2>
          ${schoolAllDone ? '<span class="pill green">✅ 全部完成 +¥' + fmt(Points.val('schoolHwAll')) + '</span>' : '<span class="pill orange">必须优先全部完成（+¥' + fmt(Points.val('schoolHwAll')) + '）</span>'}
        </div>
        <div class="muted" style="margin:6px 0 12px">先认真完成学校老师在钉钉布置的作业。做完一项可点 <b>📸 拍照检查</b> 让 AI 教官批改并指导错题，或由家长验收通过！</div>
        ${plan.school.map((item, idx) => `<div style="padding:12px;border-radius:10px;background:${item.done ? '#f0fdf4' : '#f8fafc'};border:1px solid ${item.done ? '#86efac' : 'var(--border)'};margin-bottom:10px">
          <div class="row space">
            <div style="font-size:15.5px">${item.done ? '✅' : '⬜'} ${tagFor(item.subject)} <b>${idx + 1}. ${esc(item.text)}</b></div>
            <div class="row">
              <label class="btn small green">📸 拍照检查<input type="file" accept="image/*" capture="environment" class="hidden" data-photo-school="${item.id}"></label>
              <label class="btn small ghost">🖼️ 相册多选<input type="file" accept="image/*" multiple class="hidden" data-photo-school="${item.id}"></label>
              ${item.done ? '<span class="pill green">已通过</span>' : `<button class="btn small ghost" data-pass-school="${item.id}">✔ 家长验收</button>`}
            </div>
          </div>
          ${renderFbFold(item.feedback, 'AI 教官批改')}
        </div>`).join('')}
      </div>` : `<div class="card" style="background:#f8fafc;margin-bottom:16px">
        <div class="muted">💡 提示：家长在「家长管理后台」上传今天的钉钉作业截图后，这里会自动出现 <b>🏫 第一关：学校当天作业清单</b>（支持拍照 AI 批改错题）。</div>
      </div>`;

    const planHtml = `${schoolCardHtml}
      <div class="card" style="border-top:4px solid #8b5cf6;margin-bottom:18px;${schoolAllDone ? '' : 'opacity:.72'}">
        <div class="row space">
          <h2 style="margin:0">🚀 第二关：每日固定拓展清单（每项 +¥${fmt(Points.val('extraHwItem'))}，上限 ¥${fmt(Points.val('extraHwCap'))}）</h2>
          ${schoolAllDone ? '<span class="pill green">🔓 已解锁</span>' : '<span class="pill red">🔒 请先完成上方全部学校作业</span>'}
        </div>
        <div class="muted" style="margin:6px 0 12px">${schoolAllDone ? '每项均可直接拍照让 AI 教官检查指导（科学点「⚡ 去练习」随机答 5 题自动完成）！' : '完成学校当天全部作业后，这里会自动解锁，完成后可再赚额外零花钱！'}</div>
        ${plan.extra.map((item, idx) => {
          const validAct = (item.action === 'oral' && item.subject !== 'math') ? '' : (item.action === 'repeat' && item.subject !== 'english') ? '' : (item.action || '');
          return `<div style="padding:12px;border-radius:10px;background:${item.done ? '#f0fdf4' : '#f8fafc'};border:1px solid ${item.done ? '#86efac' : 'var(--border)'};margin-bottom:8px">
          <div class="row space">
            <div>${item.done ? '✅' : '⬜'} ${tagFor(item.subject)} ${idx + 1}. ${esc(item.text)}</div>
            <div class="row">
              ${validAct && schoolAllDone ? `<button class="btn small orange" data-go-act="${validAct}" data-go-sub="${esc(item.subject || '')}">⚡ 去练习</button>` : ''}
              ${schoolAllDone && !item.done ? `<label class="btn small green">📸 拍照检查<input type="file" accept="image/*" capture="environment" class="hidden" data-photo-extra="${item.id}"></label><label class="btn small ghost">🖼️ 相册选图<input type="file" accept="image/*" class="hidden" data-photo-extra="${item.id}"></label><button class="btn small ghost" data-pass-extra="${item.id}">✔ 验收领赏金</button>` : ''}
              ${item.done ? '<span class="pill green">已完成</span>' : ''}
            </div>
          </div>
          ${renderFbFold(item.feedback, 'AI 教官批改')}
        </div>`;
        }).join('') || '<div class="muted">今天没有额外课外拓展项</div>'}
      </div>`;

    v.innerHTML = `<h1>✏️ 每日作战作业</h1>
      ${planHtml}
      <h2>🎯 软件同步巩固题（每科 ${Store.state.settings.perSubject} 题）</h2>
      <div class="card" style="background:#fffbeb;border-left:5px solid #f59e0b;margin-bottom:12px;padding:12px 14px">
        <div style="font-weight:bold;color:#b45309;margin-bottom:4px">🔒 作战规则：必须<b>先完成【课本预习（5题）】</b>，才能解锁对应的同步巩固作战训练！</div>
        <div class="muted" style="font-size:13px">当前进度：${Course.enabledSubjects().map(sub => {
          const u = Course.currentUnit(sub), read = day.flags.lesson && day.flags.lesson[sub];
          return `<b>${subName(sub)}</b>《${esc(u.title)}》(${read ? '✅已预习解锁' : '🔒需先预习'})`;
        }).join(' ｜ ')}</div>
      </div>
      <div class="sub"><b>规则：当天作业完成率必须高于 95% 才有积分拿（+¥${fmt(Points.val('homeworkPass'))}，每科全对再 +¥${fmt(Points.val('perfectHomework'))}）；低于或等于 95% 为 0 分！</b></div>
      <div class="grid grid-2">${Course.enabledSubjects().map(sub => {
        const hw = day.homework[sub], u = Course.currentUnit(sub), read = day.flags.lesson && day.flags.lesson[sub];
        return `<div class="card b-${sub}">
          <div class="row space">${subTag(sub)}${hw && hw.submitted ? `<span class="pill green">已完成（对 ${hw.correct}/${hw.total}）</span>` : (read ? '<span class="pill green">✅ 已预习 · 已解锁</span>' : '<span class="pill red">🔒 未预习 · 暂锁定</span>')}</div>
          <h3 style="margin-top:10px">${esc(u.title)}</h3>
          <div class="row" style="margin-top:8px;gap:8px">
            ${!read ? `<button type="button" class="btn small green" data-pre-sub="${sub}">📖 1. 先去预习（5题）</button>` : ''}
            <button class="btn ${read ? '' : 'ghost'}" onclick="startHomework('${sub}')">${read ? (hw && hw.submitted ? '再练一次（不计分）' : '✏️ 2. 开始作战训练') : '🔒 预习后解锁做题'}</button>
          </div></div>`;
      }).join('')}</div>
      <div class="card" style="margin-top:16px">
        <div class="row space"><b>今日同步题完成率：${rate}%</b>${rate > 95 ? '<span class="pill green">✅ 已达标（>95%），赏金已发放！</span>' : '<span class="pill red">⚠ 未达 95%，暂未获得作业积分（做完所有科目即可达标）</span>'}</div>
        <div class="progress" style="margin-top:8px"><div style="width:${rate}%"></div></div>
      </div>`;

    // 拍照/多选照片 AI 批改与错题指导（学校作业 / 课外作业）
    const handlePhoto = async (files, item, isExtra) => {
      if (!files || !files.length) return;
      const arr = Array.from(files).slice(0, 4);
      UI.modal(`<h3>🤖 AI 教官正在仔细检查你的作业（${arr.length} 张照片）...</h3><div class="muted">正在识别照片并分析每道题的对错，大约需要 5~10 秒，请稍等...</div>`);
      try {
        const dataUrls = [];
        for (const f of arr) dataUrls.push(await AIHelper.compressImage(f, 1200, 0.82));
        const sLabel = (C.semesters.up.subjects[item.subject] && subName(item.subject)) || item.subject || '综合';
        const fb = await AIHelper.checkHomeworkPhoto(item.text, sLabel, dataUrls);
        item.feedback = fb;
        const allRight = /全对|全部正确|完全正确/.test(fb);
        if (allRight) {
          item.done = true;
          if (isExtra) Points.extraTaskDone(Store.today(), item.id, item.text);
          else Points.checkSchoolPlan(Store.today());
          if (window.SoundFX) SoundFX.success();
        }
        Store.save();
        UI.close();
        UI.toast(allRight ? '🎉 太棒了！全对通过！' : '📝 批改完成，已收起评语（可点击展开查看）');
        go('homework');
        setTimeout(() => Speech.speak(extractPraise(fb), 'zh-CN'), 150);
      } catch (err) {
        UI.close();
        UI.toast('❌ ' + err.message);
      }
    };
    v.querySelectorAll('[data-photo-school]').forEach(inp => inp.onchange = e => {
      const it = plan.school.find(x => x.id === inp.dataset.photoSchool);
      if (it) handlePhoto(e.target.files, it, false);
    });
    v.querySelectorAll('[data-photo-extra]').forEach(inp => inp.onchange = e => {
      const it = plan.extra.find(x => x.id === inp.dataset.photoExtra);
      if (it) handlePhoto(e.target.files, it, true);
    });
    v.querySelectorAll('[data-pass-school]').forEach(b => b.onclick = () => {
      const it = plan.school.find(x => x.id === b.dataset.passSchool);
      if (!it) return;
      askPin(() => { it.done = true; Store.save(); Points.checkSchoolPlan(Store.today()); go('homework'); });
    });
    v.querySelectorAll('[data-pass-extra]').forEach(b => b.onclick = () => {
      const it = plan.extra.find(x => x.id === b.dataset.passExtra);
      if (!it) return;
      askPin(() => { it.done = true; Store.save(); Points.extraTaskDone(Store.today(), it.id, it.text); go('homework'); });
    });
    v.querySelectorAll('[data-go-act]').forEach(b => b.onclick = () => {
      const act = b.dataset.goAct, sub = b.dataset.goSub;
      if (act === 'science5') {
        const u = Course.currentUnit('science');
        return startQuiz({ mode: 'practice', subject: 'science', title: `科学 · ${u.title} · 单元随机 5 题`, questions: QB.make('science', u.id, 5) });
      }
      if (act === 'learn' && sub && C.semesters.up.subjects[sub]) return go('learn', sub);
      if (act === 'homework' && sub && C.semesters.up.subjects[sub]) return startHomework(sub);
      go(act);
    });
    v.querySelectorAll('[data-pre-sub]').forEach(b => b.onclick = () => { learnState.sub = b.dataset.preSub; go('learn'); });
    v.querySelectorAll('[data-read-fb]').forEach(b => b.onclick = () => Speech.speak(b.dataset.readFb.replace(/[\n#]+/g, '。'), 'zh-CN'));
  };
  window.startHomework = sub => {
    const day = Store.day();
    const read = day.flags.lesson && day.flags.lesson[sub];
    if (!read) {
      UI.toast('🔒 必须先完成【' + subName(sub) + '】课本预习（5 题），才能开始作战训练！');
      learnState.sub = sub;
      return go('learn', sub);
    }
    const hw = day.homework[sub];
    const u = Course.currentUnit(sub);
    startQuiz({ mode: hw && hw.submitted ? 'practice' : 'homework', subject: sub, title: `${subName(sub)}作业 · ${u.title}`, questions: QB.homework(sub, Store.state.settings.perSubject) });
  };

  /* ================= 做题引擎 ================= */
  let session = null;
  function startQuiz(opts) {
    session = Object.assign({ answers: {}, idx: 0, start: Date.now() }, opts);
    if (!session.questions.length) { UI.toast('这个单元暂时没有题目'); return; }
    document.querySelectorAll('#nav a').forEach(a => a.classList.remove('active'));
    if (activeTimer) clearInterval(activeTimer);
    if (session.minutes) {
      session.deadline = Date.now() + session.minutes * 60000;
      activeTimer = setInterval(() => {
        const left = Math.max(0, session.deadline - Date.now());
        const el = $('#timer'); if (el) el.textContent = '⏱ ' + Math.floor(left / 60000) + ':' + String(Math.floor(left / 1000) % 60).padStart(2, '0');
        if (left <= 0) { clearInterval(activeTimer); activeTimer = null; UI.toast('时间到，自动交卷！'); submitQuiz(); }
      }, 500);
    }
    renderQuiz();
  }
  window.startQuiz = startQuiz;

  function renderQuiz() {
    const v = $('#view'), q = session.questions[session.idx], n = session.questions.length;
    const ans = session.answers[q.id];
    const modeName = { homework: '每日作战作业', preview: '课本预习闯关', practice: '靶场练习', exam: '实战考卷', mistake: '错题排雷' }[session.mode];
    v.innerHTML = `<div class="quiz-wrap">
      <div class="row space"><h2 style="margin:0">${esc(session.title)}</h2><div class="row"><span class="pill">${modeName}</span>${session.minutes ? '<span class="timer" id="timer"></span>' : ''}</div></div>
      <div class="dots">${session.questions.map((x, i) => `<div class="dot ${i === session.idx ? 'cur' : session.answers[x.id] !== undefined && session.answers[x.id] !== '' ? 'done' : ''}" data-i="${i}">${i + 1}</div>`).join('')}</div>
      <div class="q-card">
        <div class="q-head">${subTag(q.subject)}<span class="muted">第 ${session.idx + 1} / ${n} 题</span></div>
        <div class="q-stem">${esc(q.q)}</div>
        ${q.listen ? `<div class="row" style="margin-bottom:16px"><button type="button" class="btn green" id="listenBtn">🔊 听一听</button><button type="button" class="btn ghost small" id="listenSlow">🐢 慢速</button></div>` : ''}
        ${q.t === 'c' ? `<div class="q-options">${q.o.map((o, i) => `<div class="q-opt ${ans === o ? 'selected' : ''}" data-o="${i}">${'ABCDEF'[i]}. ${esc(o)}</div>`).join('')}</div>`
          : `<input class="q-input" id="qInput" placeholder="在这里输入答案" value="${esc(ans || '')}" autocomplete="off">
             <div class="muted" style="margin-top:8px">${q.subject === 'math' ? '只填数字（分数写成 3/8，小数写成 0.5）' : '输入后按回车进入下一题'}</div>`}
        <div class="q-nav">
          <button class="btn ghost" id="prevBtn" ${session.idx === 0 ? 'disabled' : ''}>⬅ 上一题</button>
          ${session.idx < n - 1 ? '<button class="btn" id="nextBtn">下一题 ➡</button>' : '<button class="btn green" id="submitBtn">✅ 交卷结算</button>'}
        </div>
      </div>
      ${session.idx < n - 1 ? '<div style="text-align:right;margin-top:12px"><button class="btn small ghost" id="submitEarly">提前交卷</button></div>' : ''}
    </div>`;
    if (q.listen) { $('#listenBtn').onclick = () => Speech.speak(q.listen, 'en-US', 1.0); $('#listenSlow').onclick = () => Speech.speak(q.listen, 'en-US', 0.5); }
    v.querySelectorAll('.q-opt').forEach(el => el.onclick = () => {
      const picked = q.o[Number(el.dataset.o)];
      session.answers[q.id] = picked;
      if (session.mode !== 'exam' && QB.check(q, picked) && window.SoundFX) SoundFX.success();
      renderQuiz();
      if (session.idx < n - 1) setTimeout(() => { session.idx++; renderQuiz(); }, 250);
    });
    const inp = $('#qInput');
    if (inp) {
      inp.focus();
      inp.oninput = () => { session.answers[q.id] = inp.value; };
      inp.onkeydown = e => {
        if (e.key === 'Enter') {
          session.answers[q.id] = inp.value;
          if (session.mode !== 'exam' && QB.check(q, inp.value) && window.SoundFX) SoundFX.success();
          if (session.idx < n - 1) { session.idx++; renderQuiz(); } else submitQuiz();
        }
      };
    }
    v.querySelectorAll('.dot').forEach(d => d.onclick = () => { session.idx = Number(d.dataset.i); renderQuiz(); });
    $('#prevBtn').onclick = () => { session.idx--; renderQuiz(); };
    if ($('#nextBtn')) $('#nextBtn').onclick = () => { session.idx++; renderQuiz(); };
    const trySubmit = () => {
      const left = session.questions.filter(x => session.answers[x.id] === undefined || session.answers[x.id] === '').length;
      if (left) UI.confirm(`还有 ${left} 道题没做（未做会影响完成率哦！），确定要交卷吗？`, submitQuiz); else submitQuiz();
    };
    if ($('#submitBtn')) $('#submitBtn').onclick = trySubmit;
    if ($('#submitEarly')) $('#submitEarly').onclick = trySubmit;
  }

  function addMistake(q, ans) {
    const list = Store.state.mistakes;
    if (list.some(m => m.q === q.q && QB.answerText(m) === QB.answerText(q))) return;
    list.unshift(Object.assign({}, q, { wrongAns: ans, date: Store.today(), mid: Store.uid() }));
    if (list.length > 300) list.length = 300;
  }

  function autoCompleteExtra(actType, sub) {
    const plan = Store.plan();
    if (!plan || !plan.extra || !plan.extra.length) return;
    const schoolAllDone = !plan.school.length || plan.school.every(x => x.done);
    if (!schoolAllDone) return;
    const completed = [];
    plan.extra.forEach(item => {
      if (item.done) return;
      let match = false;
      if (actType === 'oral' && (item.action === 'oral' || (item.subject === 'math' && /口算|速算/.test(item.text)))) match = true;
      else if (actType === 'repeat' && (item.action === 'repeat' || (item.subject === 'english' && /跟读|复读|单词|句子|朗读/.test(item.text)))) match = true;
      else if ((actType === 'quiz' || actType === 'learn' || actType === 'homework') && sub && item.subject === sub && (item.action === 'learn' || item.action === 'homework' || item.action === 'practice' || item.action === 'science5')) match = true;
      if (match) {
        item.done = true;
        Points.extraTaskDone(Store.today(), item.id, item.text);
        completed.push(item.text);
      }
    });
    if (completed.length) {
      Store.save();
      UI.toast('✅ 已自动完成第二关任务：' + completed[0].slice(0, 18));
    }
  }

  function submitQuiz() {
    if (activeTimer) { clearInterval(activeTimer); activeTimer = null; }
    const s = session; const qs = s.questions;
    const results = qs.map(q => ({ q, ans: s.answers[q.id], ok: QB.check(q, s.answers[q.id]) }));
    const correct = results.filter(r => r.ok).length;
    const answered = results.filter(r => r.ans !== undefined && r.ans !== '').length;
    results.filter(r => !r.ok).forEach(r => addMistake(r.q, r.ans));
    Store.save();
    let got = 0, scoreText = `${correct} / ${qs.length}`, score = Math.round(correct / qs.length * 100);
    let extraTip = '';
    if (s.mode === 'preview') {
      if (answered === qs.length) {
        got = Points.lessonRead(s.subject);
      } else {
        extraTip = `还有 ${qs.length - answered} 道预习题没做，必须全部做完才算预习完成哦！`;
      }
    }
    if (s.mode === 'homework') {
      got = Points.homeworkSubmitted(s.subject, correct, qs.length, answered);
      const rate = Points.completionRate();
      if (rate <= 95) extraTip = `当前今日作业完成率 ${rate}%（需 >95% 才发放今日作业赏金，快去完成其他科目吧！）`;
    }
    if (s.mode === 'exam') {
      got = Points.examSubmitted(s.paperId, s.subject, score, s.title);
      scoreText = score + ' 分';
      if (score <= 90) extraTip = '考卷需高于 90 分（91 分起）才有赏金，看看错题讲解，下次冲刺 95+ / 100 分！';
    }
    if (s.mode === 'mistake') {
      results.filter(r => r.ok).forEach(r => { Store.state.mistakes = Store.state.mistakes.filter(m => m.mid !== r.q.mid); got = Points.round2(got + Points.mistakeFixed()); });
      Store.save();
    }
    if ((s.mode === 'preview' || s.mode === 'homework' || s.mode === 'practice') && answered >= Math.min(qs.length, 3)) {
      autoCompleteExtra('quiz', s.subject);
    }
    if (s.mode === 'exam' && score === 100 && window.SoundFX) SoundFX.success();
    const av = curAvatar();
    const praise = score === 100 ? '🔥 ACE 满分！三角洲战神级发挥！' : score > 90 ? '🎯 干得漂亮！精准命中目标！' : score >= 70 ? '💪 任务完成，复盘错题再提升！' : '🛡️ 别灰心，看懂讲解就能反杀！';
    const v = $('#view');
    v.innerHTML = `<div class="quiz-wrap">
      <div class="result-banner">
        <img class="cf-hero-img" src="${av.img}" alt="${esc(av.name)}">
        <div>
          <div class="cf-tag">MISSION COMPLETE · 战果结算</div>
          <div>${esc(s.title)}</div>
          <div class="big">${scoreText}</div>
          <div>${praise}</div>
          <div style="margin-top:6px;color:#cbd5e1">${s.mode === 'practice' ? '靶场练习模式不计赏金' : '本次获得 <b style="color:#ffb800">+' + fmt(got) + ' 积分（¥' + fmt(got) + '）</b>'}　用时 ${Math.max(1, Math.round((Date.now() - s.start) / 60000))} 分钟</div>
          ${extraTip ? `<div style="margin-top:6px;color:#fde047;font-size:13.5px">📌 ${extraTip}</div>` : ''}
        </div>
      </div>
      <div class="row space"><h2>📚 战后复盘与讲解</h2><div class="row"><button class="btn small ghost" id="onlyWrong">只看错题</button><button class="btn small" onclick="go('home')">返回指挥部</button></div></div>
      <div id="reviewList">${results.map((r, i) => `
        <div class="review-item ${r.ok ? '' : 'bad'}" data-ok="${r.ok}">
          <div class="row space"><b>${i + 1}. ${r.ok ? '✅ 命中' : '❌ 脱靶'}</b>${subTag(r.q.subject)}</div>
          <div style="margin:8px 0;font-size:17px;white-space:pre-wrap">${esc(r.q.q)}${r.q.listen ? '　（听力：' + esc(r.q.listen) + '）' : ''}</div>
          <div>你的答案：<b style="color:${r.ok ? 'var(--green)' : 'var(--red)'}">${esc(r.ans === undefined || r.ans === '' ? '（未作答）' : r.ans)}</b>　正确答案：<b style="color:var(--green)">${esc(QB.answerText(r.q))}</b></div>
          <div class="explain">💡 讲解：${esc(r.q.e)}</div>
          <div class="row" style="margin-top:8px"><button class="btn small ghost" data-say="${i}">🔊 听教官讲</button>${r.q.tts ? `<button class="btn small ghost" data-en="${i}">🔤 读英语</button>` : ''}</div>
        </div>`).join('')}</div></div>`;
    v.querySelectorAll('[data-say]').forEach(b => b.onclick = () => { const r = results[b.dataset.say]; Speech.speak(`正确答案是：${QB.answerText(r.q)}。${r.q.e}`.replace(/[×]/g, '乘').replace(/÷/g, '除以').replace(/−/g, '减').replace(/\n/g, '。'), 'zh-CN'); });
    v.querySelectorAll('[data-en]').forEach(b => b.onclick = () => Speech.speak(results[b.dataset.en].q.tts, 'en-US'));
    let onlyWrong = false;
    $('#onlyWrong').onclick = () => { onlyWrong = !onlyWrong; v.querySelectorAll('.review-item').forEach(el => el.style.display = onlyWrong && el.dataset.ok === 'true' ? 'none' : ''); };
    session = null;
    refreshSide();
  }

  /* ================= 单元实战考卷 ================= */
  routes.exam = v => {
    const st = Store.state.settings, semKey = Course.semesterKey();
    const step = Points.val('examStep'), perf = Points.val('examPerfect');
    v.innerHTML = `<h1>📝 单元实战考卷</h1>
      <div class="sub">每张卷 ${st.examSize} 题，限时 ${st.examMinutes} 分钟，满分 100 分。<b>仅首次作答计分：≤90 分为 0 分；91~99 分每超 90 分 1 分奖 ¥${fmt(step)}（如 95 分=¥${fmt(5 * step)}，99 分=¥${fmt(9 * step)}）；100 分再额外奖 ¥${fmt(perf)}（共 ¥${fmt(10 * step + perf)}）！</b></div>
      ${Course.enabledSubjects().map(sub => {
        const subj = Course.subject(sub), cur = Course.unitIndex(sub);
        const papers = subj.units.map((u, i) => ({ id: `${semKey}-${u.id}`, title: `${subName(sub)} · ${u.title} 实战卷`, units: [u.id], lock: i > cur }));
        const half = Math.ceil(subj.units.length / 2);
        papers.push({ id: `${semKey}-${sub}-mid`, title: `${subName(sub)} · 期中综合实战卷`, units: subj.units.slice(0, half).map(u => u.id), lock: cur < half - 1 });
        papers.push({ id: `${semKey}-${sub}-final`, title: `${subName(sub)} · 期末综合实战卷`, units: subj.units.map(u => u.id), lock: cur < subj.units.length - 1 });
        return `<h2>${subTag(sub)}</h2><table><tr><th>试卷</th><th>首次得分</th><th>最高分</th><th>次数</th><th></th></tr>
          ${papers.map(p => { const r = Store.state.exams[p.id]; return `<tr><td>${esc(p.title)}</td><td>${r ? (r.first > 90 ? '<b style="color:var(--green)">' + r.first + ' 分</b>' : r.first + ' 分') : '-'}</td><td>${r ? r.best : '-'}</td><td>${r ? r.attempts : 0}</td>
          <td>${p.lock ? '<span class="muted">🔒 尚未解锁</span>' : `<button class="btn small ${r ? 'ghost' : ''}" data-paper='${esc(JSON.stringify({ id: p.id, title: p.title, units: p.units, sub }))}'>${r ? '再考一次' : '开始实战'}</button>`}</td></tr>`; }).join('')}</table>`;
      }).join('')}`;
    v.querySelectorAll('[data-paper]').forEach(b => b.onclick = () => {
      const p = JSON.parse(b.dataset.paper);
      UI.confirm(`准备好了吗？「${p.title}」共 ${st.examSize} 题，限时 ${st.examMinutes} 分钟。高于 90 分才计赏金，100 分有额外 ACE 大奖！`, () =>
        startQuiz({ mode: 'exam', subject: p.sub, paperId: p.id, title: p.title, minutes: st.examMinutes, questions: QB.exam(p.sub, p.units, st.examSize) }));
    });
  };

  /* ================= 英语无线电复读（随机顺序单词为主 + 句子结合 + 本地录音对比） ================= */
  let repeatState = { unitIdx: null, filter: 'all', i: 0, audioUrl: null, orderKey: '', list: [] };
  routes.repeat = v => {
    const subj = Course.subject('english');
    const cur = Course.unitIndex('english');
    if (repeatState.unitIdx === null) repeatState.unitIdx = cur;
    const u = subj.units[repeatState.unitIdx];
    const rawList = QB.englishRepeatItems(u.id, repeatState.filter);
    if (!rawList.length) { repeatState.filter = 'all'; repeatState.orderKey = ''; return go('repeat'); }
    const oKey = u.id + '|' + repeatState.filter;
    if (repeatState.orderKey !== oKey || repeatState.list.length !== rawList.length) {
      repeatState.orderKey = oKey;
      repeatState.list = shuffle(rawList);
      repeatState.i = 0;
    }
    const list = repeatState.list;
    if (repeatState.i >= list.length) repeatState.i = 0;
    const item = list[repeatState.i];
    const today = Store.today();
    const r = Store.state.repeatStats[today];
    const doneMap = (r && r.done) || {};
    const wordCount = QB.englishRepeatItems(u.id, 'word').length;
    const sentCount = QB.englishRepeatItems(u.id, 'sentence').length;
    v.innerHTML = `<h1>🎧 英语无线电复读</h1>
      <div class="sub">以<b>课本单词复读</b>为主，搭配核心句子。先听原音再大声跟读，准确率 90%+ 得 ¥0.05，75%+ 得 ¥0.03，60%+ 得 ¥0.01（每日上限 ¥${fmt(Points.val('repeatCap'))}）。今日已获 ¥${fmt(Points.todayPoints('repeat'))}。</div>
      <div class="row space" style="margin-bottom:10px">
        <div class="row">
          <select id="unitSel">${subj.units.map((x, i) => `<option value="${i}" ${i === repeatState.unitIdx ? 'selected' : ''}>${esc(x.title)}${i === cur ? '（当前）' : ''}</option>`).join('')}</select>
          <button class="btn small ${repeatState.filter === 'all' ? '' : 'ghost'}" data-flt="all">📦 单词+句子（${wordCount + sentCount}）</button>
          <button class="btn small ${repeatState.filter === 'word' ? '' : 'ghost'}" data-flt="word">🔤 只练单词（${wordCount}）</button>
          <button class="btn small ${repeatState.filter === 'sentence' ? '' : 'ghost'}" data-flt="sentence">💬 只练句子（${sentCount}）</button>
          <button class="btn small orange" id="reshuffleRepeat">🔀 随机换序</button>
        </div>
        <span class="muted">第 ${repeatState.i + 1} / ${list.length} 项　今日已跟读 ${r ? r.count : 0} 次</span>
      </div>
      <div class="card" style="text-align:center">
        <div style="text-align:left"><span class="pill ${item.kind === 'word' ? 'green' : 'orange'}">${item.kind === 'word' ? '🔤 单元单词' : '💬 单元句子'}</span>${doneMap[item.text] ? ' <span class="pill green">✅ 今日已得分</span>' : ''}</div>
        <div class="sentence-box" id="sentBox" style="${item.kind === 'word' ? 'font-size:44px;font-weight:bold;letter-spacing:1px' : ''}">${esc(item.text)}</div>
        <div class="sentence-cn">${esc(item.cn)}</div>
        <div class="row" style="justify-content:center;margin:20px 0;gap:10px">
          <button class="btn green" id="playN">🔊 听标准原音</button>
          <button class="btn ghost" id="playS">🐢 慢速跟读</button>
          <button class="btn ghost small" id="accentBtn" title="切换标准美音/英音">${Speech.getAccent() === 'uk' ? '🇬🇧 英音' : '🇺🇸 美音'}</button>
          ${Speech.canRecord ? `<button class="btn orange" id="recBtn">🎙 录音自听对比</button>
          <button class="btn ghost ${repeatState.audioUrl ? '' : 'hidden'}" id="playMine">▶️ 听我的录音</button>` : ''}
          ${Speech.canListen ? `<button class="btn purple small" id="aiMicBtn" title="尝试浏览器在线AI识别">🤖 在线AI识别</button>` : ''}
        </div>
        <div id="repeatResult" class="muted">${Speech.canRecord ? '推荐用法：先点 <b>🔊 听原音</b> → 点 <b>🎙 录音自听对比</b> 录下跟读 → 对比原音后点下方评分领赏金！' : '老款 iPad 听写测评法：点下方输入框 → 点键盘左下角 <b>🎙 麦克风</b> 读出英文 → 点 <b>✅ 评测发音</b>，机器会自动听懂并逐词打分！'}</div>
        <div class="row" style="justify-content:center;margin-top:12px;gap:8px">
          <input type="text" id="dictateIn" lang="en" autocomplete="off" autocorrect="off" autocapitalize="off" placeholder="点这里，再点键盘上的 🎙 麦克风读出来" style="max-width:300px;width:100%;text-align:center">
          <button type="button" class="btn small green" id="dictateBtn">✅ 评测发音</button>
        </div>
        <div id="parentScore" class="row" style="justify-content:center;margin-top:14px">
          <span class="muted">跟读评分：</span>
          <button class="btn small green" data-ps="95">🌟 读得很准(95% +¥0.05)</button>
          <button class="btn small" data-ps="80">👍 基本正确(80% +¥0.03)</button>
          <button class="btn small orange" data-ps="65">💪 还需练习(65% +¥0.01)</button>
        </div>
        <div class="row" style="justify-content:space-between;margin-top:20px">
          <button class="btn ghost" id="prevS">⬅ 上一个</button>
          <button class="btn" id="nextS">下一个 ➡</button>
        </div>
      </div>
      <div class="card" style="margin-top:14px">
        <div class="muted" style="margin-bottom:8px">快速点选本单元词汇与句子：</div>
        <div class="row" style="gap:6px">${list.map((x, idx) => `<button class="btn small ${idx === repeatState.i ? '' : 'ghost'}" data-jump="${idx}" style="${doneMap[x.text] && idx !== repeatState.i ? 'border:1px solid var(--green);color:var(--green)' : ''}">${doneMap[x.text] ? '✅ ' : (x.kind === 'word' ? '🔤 ' : '💬 ')}${esc(x.text.length > 18 ? x.text.slice(0, 16) + '…' : x.text)}</button>`).join('')}</div>
      </div>`;
    $('#unitSel').onchange = e => { repeatState = { unitIdx: Number(e.target.value), filter: repeatState.filter, i: 0, audioUrl: null }; go('repeat'); };
    v.querySelectorAll('[data-flt]').forEach(b => b.onclick = () => { repeatState.filter = b.dataset.flt; repeatState.orderKey = ''; repeatState.i = 0; repeatState.audioUrl = null; go('repeat'); });
    if ($('#reshuffleRepeat')) $('#reshuffleRepeat').onclick = () => { repeatState.orderKey = ''; repeatState.i = 0; repeatState.audioUrl = null; go('repeat'); UI.toast('🔀 已重新随机打乱单词顺序！'); };
    v.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => { repeatState.i = Number(b.dataset.jump); repeatState.audioUrl = null; go('repeat'); });
    $('#playN').onclick = () => Speech.speak(item.text, 'en-US', 1.0);
    $('#playS').onclick = () => Speech.speak(item.text, 'en-US', 0.6);
    $('#accentBtn').onclick = () => { Speech.setAccent(Speech.getAccent() === 'uk' ? 'us' : 'uk'); go('repeat'); Speech.speak(item.text, 'en-US', 1.0); };
    $('#prevS').onclick = () => { repeatState.i = (repeatState.i - 1 + list.length) % list.length; repeatState.audioUrl = null; go('repeat'); };
    $('#nextS').onclick = () => { repeatState.i = (repeatState.i + 1) % list.length; repeatState.audioUrl = null; go('repeat'); };
    const showScore = (acc, marks) => {
      if (acc === 100 && window.SoundFX) SoundFX.success();
      const pts = Points.repeatScored(item.text, acc);
      if (marks) $('#sentBox').innerHTML = marks.map(m => `<span class="${m.ok ? 'word-ok' : 'word-bad'}">${esc(m.w)}</span>`).join(' ');
      $('#repeatResult').innerHTML = `<div style="font-size:24px;font-weight:bold;color:${acc >= 90 ? 'var(--green)' : acc >= 60 ? 'var(--orange)' : 'var(--red)'}">准确率 ${acc}%</div>
        <div>${acc >= 90 ? '发音标准，精准传令！🌟' : acc >= 75 ? '很不错，再读一遍冲 90%！' : acc >= 60 ? '加油，再听一遍原音跟读～' : '再听一遍原音，慢慢读～'}${pts ? '　<b>+¥' + fmt(pts) + '</b>' : ''}</div>`;
      refreshSide();
      const repStat = Store.state.repeatStats[Store.today()];
      if (acc >= 60 && repStat && repStat.count >= 2) autoCompleteExtra('repeat', 'english');
    };
    v.querySelectorAll('[data-ps]').forEach(b => b.onclick = () => showScore(Number(b.dataset.ps)));
    const runDictateScore = () => {
      const spoken = ($('#dictateIn').value || '').trim();
      if (!spoken) return UI.toast('请先点输入框，再用键盘上的 🎙 麦克风读出英文');
      const sc = Speech.score(item.text, spoken);
      showScore(sc.acc, sc.marks);
      $('#repeatResult').insertAdjacentHTML('beforeend', `<div class="muted">机器听到的内容："${esc(spoken)}"</div>`);
    };
    if ($('#dictateBtn')) $('#dictateBtn').onclick = runDictateScore;
    if ($('#dictateIn')) $('#dictateIn').onkeydown = e => { if (e.key === 'Enter') runDictateScore(); };
    if ($('#playMine')) $('#playMine').onclick = () => { if (repeatState.audioUrl) new Audio(repeatState.audioUrl).play(); };
    if ($('#recBtn')) $('#recBtn').onclick = async () => {
      const btn = $('#recBtn');
      if (Speech.isRecording()) {
        Speech.stopRecord();
        btn.textContent = '🎙 录音自听对比';
        btn.classList.remove('red'); btn.classList.add('orange');
        return;
      }
      Speech.stop();
      const ok = await Speech.startRecord(url => {
        btn.textContent = '🎙 录音自听对比';
        btn.classList.remove('red'); btn.classList.add('orange');
        if (url) {
          repeatState.audioUrl = url;
          $('#playMine').classList.remove('hidden');
          $('#repeatResult').innerHTML = '✅ 录音完成！正在回放你的发音……听完后点击下方按钮评分吧！';
          new Audio(url).play();
        }
      }, err => { $('#repeatResult').textContent = '⚠ ' + err; });
      if (ok) {
        btn.textContent = '⏹ 停止录音';
        btn.classList.remove('orange'); btn.classList.add('red');
        $('#repeatResult').textContent = '🎙 正在本地录音……读完后点击【⏹ 停止录音】自动回放对比';
      }
    };
    if ($('#aiMicBtn')) $('#aiMicBtn').onclick = () => {
      const btn = $('#aiMicBtn'); Speech.stop();
      btn.textContent = '🎙 正在识别…';
      Speech.listen(alts => {
        let best = null;
        alts.forEach(a => { const sc = Speech.score(item.text, a); if (!best || sc.acc > best.acc) best = Object.assign(sc, { heard: a }); });
        showScore(best.acc, best.marks);
        $('#repeatResult').insertAdjacentHTML('beforeend', `<div class="muted">AI 识别结果："${esc(best.heard)}"</div>`);
      }, err => { $('#repeatResult').textContent = '⚠ ' + err; }, () => { btn.textContent = '🤖 在线AI识别'; });
    };
  };

  /* ================= 极速口算靶场 ================= */
  routes.oral = v => {
    v.innerHTML = `<h1>⚡ 极速口算靶场</h1>
      <div class="sub">60 秒连射口算（加减乘除）。答对 15/20/25 题分别奖 ¥0.05 / ¥0.10 / ¥0.15，打破个人纪录再 +¥${fmt(Points.val('oralRecord'))}。最高纪录：<b>${Store.state.oral.best || 0}</b> 题</div>
      <div class="card" style="text-align:center;max-width:600px;margin:0 auto"><button class="btn big orange" id="oralStart">🔥 开始连射挑战！</button></div>`;
    $('#oralStart').onclick = () => {
      let ok = 0, wrong = 0, q = BANK.mathOral(); const end = Date.now() + 60000;
      const card = v.querySelector('.card');
      const draw = () => {
        card.innerHTML = `<div class="row space"><span class="timer" id="oralT">⏱ 60</span><span>🎯 命中 ${ok}　❌ 脱靶 ${wrong}</span></div>
          <div style="font-size:56px;margin:30px 0;font-weight:bold">${q.q} = ?</div>
          <input class="q-input" id="oralIn" style="text-align:center" autocomplete="off"><div class="muted" style="margin-top:8px">输入答案后按回车</div>`;
        const inp = $('#oralIn'); inp.focus();
        inp.onkeydown = e => { if (e.key === 'Enter' && inp.value.trim() !== '') { if (Number(inp.value) === q.a) { ok++; if (window.SoundFX) SoundFX.success(); } else wrong++; q = BANK.mathOral(); draw(); } };
      };
      draw();
      activeTimer = setInterval(() => {
        const left = Math.ceil((end - Date.now()) / 1000); const t = $('#oralT'); if (t) t.textContent = '⏱ ' + Math.max(0, left);
        if (left <= 0) {
          clearInterval(activeTimer); activeTimer = null;
          const got = Points.oralDone(ok);
          Store.day().flags.oralPlayed = true;
          Store.save();
          if (ok >= 1) autoCompleteExtra('oral', 'math');
          card.innerHTML = `<h2>⏱ 时间到！</h2><div style="font-size:48px;font-weight:bold;color:var(--cf-gold)">命中 ${ok} 题</div><div class="muted">脱靶 ${wrong} 题　获得 ¥${fmt(got)} 赏金　最高纪录 ${Store.state.oral.best} 题</div><button class="btn" style="margin-top:20px" onclick="go('oral')">再来一局</button>`;
          refreshSide();
        }
      }, 250);
    };
  };

  /* ================= 错题排雷本 ================= */
  routes.mistakes = v => {
    const list = Store.state.mistakes;
    v.innerHTML = `<h1>💣 错题排雷本</h1>
      <div class="sub">做错的题会自动收录。重做答对即成功排雷并移出，每题 +¥${fmt(Points.val('mistakeFix'))}（每日上限 ¥${fmt(Points.val('mistakeFixCap'))}）。</div>
      ${list.length ? `<div class="row" style="margin-bottom:14px">${Course.enabledSubjects().map(s => { const n = list.filter(m => m.subject === s).length; return n ? `<button class="btn" data-redo="${s}">清除${subName(s)}错题（${n}）</button>` : ''; }).join('')}<button class="btn green" data-redo="all">一键排雷（最多 20 题）</button></div>
      ${list.map(m => `<div class="review-item bad"><div class="row space">${subTag(m.subject)}<span class="muted">${m.date}</span></div>
        <div style="margin:8px 0;white-space:pre-wrap">${esc(m.q)}</div><div class="muted">当时的答案：${esc(m.wrongAns === undefined || m.wrongAns === '' ? '未作答' : m.wrongAns)}</div></div>`).join('')}`
      : '<div class="card" style="text-align:center;font-size:20px">🎉 战场已清空，没有任何错题地雷！</div>'}`;
    v.querySelectorAll('[data-redo]').forEach(b => b.onclick = () => {
      const s = b.dataset.redo;
      const qs = list.filter(m => s === 'all' || m.subject === s).slice(0, 20).map(m => Object.assign({}, m, { id: Store.uid(), o: m.o ? shuffle(m.o) : m.o }));
      startQuiz({ mode: 'mistake', subject: s === 'all' ? qs[0].subject : s, title: '错题排雷行动', questions: qs });
    });
  };

  /* ================= 赏金与军衔（积分中心） ================= */
  routes.points = v => {
    const s = Store.state, lv = Points.level(), R = Points.RULES;
    const ruleRows = Object.keys(R).filter(k => !['parent', 'redeem'].includes(k)).map(k => {
      const r = R[k];
      const pts = r.tiers
        ? r.tiers.map(t => (k === 'streak' ? t[0] + '天' : k === 'oral' ? t[0] + '题' : t[0] + '%') + '→¥' + fmt(t[1])).join('，')
        : (k.endsWith('Cap') ? '每日上限 ¥' + fmt(Points.val(k)) : '+¥' + fmt(Points.val(k)));
      return `<tr><td><b>${r.name}</b></td><td style="color:#ea580c;font-weight:bold">${pts}</td><td class="muted">${r.desc}</td></tr>`;
    }).join('');
    v.innerHTML = `<h1>💰 赏金与军衔（1 积分 = ¥1.00 真钱）</h1>
      <div class="grid grid-3">
        <div class="card stat"><div class="num">¥${fmt(s.points.balance)}</div><div class="lbl">可用赏金积分（可提现零花钱）</div></div>
        <div class="card stat"><div class="num">¥${fmt(lv.seasonPts)}</div><div class="lbl">本学期战功（新学期清零，零花钱不清零）</div></div>
        <div class="card stat"><div class="num" style="font-size:22px;line-height:42px">${lv.name}</div><div class="lbl">当前特战军衔</div></div>
      </div>
      <h2>💵 赏金兑换商城（兑换真钱/奖励需家长密码）</h2>
      <div class="grid grid-4">${s.rewards.map(r => `<div class="card"><h3>${esc(r.name)}</h3><div class="row space"><b style="color:var(--cf-gold)">${fmt(r.cost)} 分（¥${fmt(r.cost)}）</b><button class="btn small" data-rw="${r.id}" ${s.points.balance < r.cost ? 'disabled' : ''}>兑换</button></div></div>`).join('')}</div>
      <h2>🎖️ 特战勋章墙</h2>
      <div class="card">${Points.BADGES.map(b => `<div class="badge ${s.badges[b.id] ? '' : 'locked'}"><span class="ico">${b.ico}</span>${b.name}${s.badges[b.id] ? '<span class="muted">' + s.badges[b.id] + '</span>' : ''}</div>`).join('')}</div>
      <h2>📏 赏金积分规则（控制约 ¥1.00/天）</h2><table><tr><th>项目</th><th>赏金</th><th>说明</th></tr>${ruleRows}</table>
      <h2>🎖️ 本学期军衔晋升表（新学期自动从零号列兵重新开始）</h2><div class="card">${Points.LEVELS.map(l => `<span class="pill" style="margin:3px">${l[1]}：${l[0]} 分</span>`).join('')}</div>
      <h2>🔫 三角洲军械库（战功自动解锁 · 点击装备主武器）</h2>
      <div class="armory-grid" id="armoryGrid">${(() => {
        const eq = curWeapon().id;
        return ARMORY.map(g => {
          const unlocked = lv.seasonPts >= g.min;
          return `<div class="gun-card ${unlocked ? (eq === g.id ? 'equipped' : 'clickable') : 'locked'}" data-gun="${g.id}" data-unlocked="${unlocked ? 1 : 0}">
            <img src="${g.img}" alt="${esc(g.name)}">
            <div class="gun-card-body">
              <div class="gun-name">${eq === g.id ? '✅ 已装备 · ' : (unlocked ? '🔓 ' : '🔒 ')}${esc(g.name)}</div>
              <div class="gun-meta">${esc(g.desc)}</div>
            </div></div>`;
        }).join('');
      })()}</div>
      <h2>🧾 赏金明细（最近 100 条）</h2>
      <table><tr><th>日期</th><th>项目</th><th>积分（元）</th></tr>${s.points.log.slice(0, 100).map(l => `<tr><td>${l.date}</td><td>${esc(l.note)}</td><td style="font-weight:bold;color:${l.pts > 0 ? 'var(--green)' : 'var(--red)'}">${l.pts > 0 ? '+' : ''}${fmt(l.pts)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">还没有赏金记录</td></tr>'}</table>`;
    v.querySelectorAll('[data-gun]').forEach(el => el.onclick = () => {
      if (el.dataset.unlocked !== '1') return UI.toast('🔒 战功达到要求后自动解锁这把武器！');
      Store.state.profile.weapon = el.dataset.gun; Store.save();
      if (window.SoundFX) SoundFX.success();
      UI.toast('🔫 已装备主武器：' + curWeapon().name);
      go('points');
    });
    v.querySelectorAll('[data-rw]').forEach(b => b.onclick = () => {
      const r = s.rewards.find(x => x.id === b.dataset.rw);
      askPin(() => { if (Points.redeem(r)) { UI.toast('💵 兑换成功：' + r.name); go('points'); } });
    });
  };

  function askPin(ok) {
    if (!Store.hasPin()) {
      UI.modal(`<h3>🔒 尚未设置家长密码</h3><p class="muted">为保证安全，请家长打开独立的<b>【家长管理后台】</b>设置专属密码后，再进行赏金兑换。</p><div style="text-align:right;margin-top:16px"><button class="btn" onclick="UI.close()">知道了</button></div>`);
      return;
    }
    UI.modal(`<h3>🔒 家长兑换确认</h3><div class="muted" style="margin-bottom:10px">请由家长输入专属密码确认兑换（连错 3 次将锁定 5 分钟）</div>
      <input type="password" id="pinIn" style="font-size:20px;width:240px" placeholder="请输入家长密码" autocomplete="off">
      <div id="pinErr" style="color:var(--red);font-size:13px;margin-top:8px"></div>
      <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn ghost" onclick="UI.close()">取消</button><button class="btn" id="pinOk">确定</button></div>`);
    const f = () => {
      const res = Store.verifyPin($('#pinIn').value);
      if (res.ok) { UI.close(); ok(); }
      else { $('#pinErr').textContent = res.msg; $('#pinIn').value = ''; $('#pinIn').focus(); }
    };
    $('#pinOk').onclick = f; $('#pinIn').onkeydown = e => { if (e.key === 'Enter') f(); }; $('#pinIn').focus();
  }

  /* ================= 启动 ================= */
  go('home');
  if (!Store.state.checkins.includes(Store.today())) setTimeout(() => UI.toast('🎯 特种兵欢迎归队！别忘了点击右上角战前签到领赏金'), 600);
})();
