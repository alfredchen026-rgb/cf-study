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
    { id: 'm4a1',   name: 'M4A1 战术突击步枪',   min: 0,   img: 'assets/delta/gun_m4a1.jpg',       desc: '零号列兵标配 · 全能突击主武器', skill: '🔫 均衡补给：每日签到额外 +1 🔮能量球', fire: 76, acc: 80, mob: 84 },
    { id: 'vector', name: 'Vector 维克托冲锋枪', min: 3,   img: 'assets/delta/gun_vector.jpg?v=2', desc: '突击下士解锁 (3分) · 超高射速', skill: '⚡ 极速连射：口算/英语复读额外 +1 🔮能量球', fire: 72, acc: 74, mob: 96 },
    { id: 'm7',     name: 'M7 全威力战斗步枪',   min: 20,  img: 'assets/delta/gun_m7.jpg?v=2',     desc: '侦察上士解锁 (20分) · 6.8mm重火力', skill: '🛡️ 精准排雷：错题排雷每清 3 题额外 +1 🔮能量球', fire: 90, acc: 86, mob: 76 },
    { id: 'awm',    name: 'AWM 战术狙击步枪',    min: 35,  img: 'assets/delta/gun_awm.jpg?v=2',    desc: '行动少尉解锁 (35分) · .338一枪定乾坤', skill: '🎯 狙击提示镜：每日 1 次免费思路点拨 + 满分额外 +2 🔮', fire: 99, acc: 98, mob: 62 },
    { id: 'pkm',    name: 'PKM 通用机枪 · 典藏', min: 110, img: 'assets/delta/gun_pkm.jpg?v=2',    desc: '指挥少校解锁 (110分) · 巅峰火力压制', skill: '🔥 巅峰火力：4 图全通撤离额外狂掉 +5 🔮能量球', fire: 96, acc: 82, mob: 58 }
  ];
  const DELTA_MAPS = [
    { id: 'dam',     stars: '⭐',     name: '零号大坝', img: 'assets/delta/maps/map_dam.jpg',     desc: 'Lv.1 入门基础区 · 巩固本单元核心考点' },
    { id: 'valley',  stars: '⭐⭐',   name: '长弓溪谷', img: 'assets/delta/maps/map_valley.jpg',  desc: 'Lv.2 能力提升区 · 语数英进阶综合拉练' },
    { id: 'bakkesh', stars: '⭐⭐⭐', name: '巴克什',   img: 'assets/delta/maps/map_bakkesh.jpg', desc: 'Lv.3 思维攻坚区 · 跨单元数科突围挑战' },
    { id: 'space',   stars: '⭐⭐⭐⭐', name: '航天基地', img: 'assets/delta/maps/map_space.jpg',   desc: 'Lv.4 巅峰战神区 · 超纲侦察 & 奥数试炼' }
  ];
  function getCurMap() {
    const id = localStorage.getItem('df_active_map') || 'dam';
    return DELTA_MAPS.find(m => m.id === id) || DELTA_MAPS[0];
  }
  function setCurMap(id) { try { localStorage.setItem('df_active_map', id); } catch (e) {} }
  function getCurMapMode() { return localStorage.getItem('df_active_map_mode') === 'secret' ? 'secret' : 'conf'; }
  function setCurMapMode(m) { try { localStorage.setItem('df_active_map_mode', m === 'secret' ? 'secret' : 'conf'); } catch (e) {} }
  function curAvatar() {
    const p = Store.state.profile;
    if (p.avatar === 'custom' && p.customAvatar) return { id: 'custom', name: p.customAvatarName || '自定义特战干员', img: p.customAvatar, desc: '自定义三角洲干员造型' };
    return AVATARS.find(a => a.id === p.avatar) || AVATARS[0];
  }
  function isWeaponUnlocked(g) {
    const p = Store.state.profile || {};
    const saved = Array.isArray(p.unlockedWeapons) ? p.unlockedWeapons : [];
    if (saved.includes(g.id)) return true;
    if (Points.seasonPoints() >= g.min) {
      if (!Array.isArray(p.unlockedWeapons)) p.unlockedWeapons = [];
      if (!p.unlockedWeapons.includes(g.id)) p.unlockedWeapons.push(g.id);
      return true;
    }
    return false;
  }
  function curWeapon() {
    const unlocked = ARMORY.filter(g => isWeaponUnlocked(g));
    const wid = Store.state.profile.weapon;
    return unlocked.find(g => g.id === wid) || unlocked[unlocked.length - 1] || ARMORY[0];
  }
  window.getEquippedWeaponId = () => curWeapon().id;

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
          const unlocked = isWeaponUnlocked(g);
          return `<div class="gun-card ${unlocked ? (eq === g.id ? 'equipped' : 'clickable') : 'locked'}" data-pickgun="${g.id}" data-unlocked="${unlocked ? 1 : 0}">
            <img src="${g.img}" alt="${esc(g.name)}">
            <div class="gun-card-body">
              <div class="gun-name">${eq === g.id ? '✅ 已装备 · ' : (unlocked ? '🔓 点击装备 · ' : '🔒 ')}${esc(g.name)}</div>
              <div class="gun-meta">${esc(g.desc)}</div>
              <div style="font-size:11.5px;color:#059669;font-weight:800;margin-top:4px">${esc(g.skill || '')}</div>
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
          <div style="font-size:14px;color:#e2e8f0;margin-bottom:16px">今日作战任务全部圆满完成，共带出赏金 <b style="color:#fbbf24;font-size:18px">${fmt(todayPts)} 分</b>！</div>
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
    },
    closeChalk() {
      if (window.MAIC) return MAIC.close();
      if (UI._chalkTimer) { clearTimeout(UI._chalkTimer); UI._chalkTimer = null; }
      Speech.stopAudio();
      const ov = $('#chalkOverlay');
      if (ov) { ov.classList.add('hidden'); ov.innerHTML = ''; }
    },
    playChalkboard(q, hintOnly) {
      if (window.MAIC) return MAIC.openQuestion(q, { hintOnly: !!hintOnly });
      if (!q) return;
      const ansText = QB.answerText(q);
      const anim = q.anim || {
        title: '🧑‍🏫 教官黑板分步精讲',
        steps: [
          { visual: 'formula', data: { lines: ['📌 审题：', String(q.q || '').slice(0, 72)], rule: q.hint || '先抓住题目里的关键信息！' }, caption: '第一步：仔细读题，圈出关键数字与条件。', say: '我们先仔细审题。' + String(q.q || '').replace(/【[^】]+】/g, '') },
          { visual: 'formula', data: { lines: ['✅ 正确答案：' + ansText, '💡 思路：' + String(q.e || '')], rule: '理解过程比背答案更重要！' }, caption: '第二步：对照讲解理清解题思路！', say: '正确答案是：' + ansText + '。' + String(q.e || '') }
        ]
      };
      const rawSteps = anim.steps || [];
      if (!rawSteps.length) return;
      const steps = hintOnly
        ? [
            rawSteps[0],
            {
              visual: 'formula',
              data: {
                lines: ['🧠 教官黑板思路已画好！', '✏️ 现在轮到特种兵自己动脑算一算最终答案啦～'],
                rule: '💡 提示：交卷后点击「🎬 看黑板动画讲解」，还能看完整分步算式与必背口诀！'
              },
              caption: '思路提示完毕！关掉黑板去选出你的答案吧，交卷后可看完整答案动画～',
              say: '思路已经画在黑板上了，现在轮到特种兵自己算一算，去选出正确答案吧！交卷后还可以看完整算式讲解哦。'
            }
          ]
        : rawSteps;
      let ov = $('#chalkOverlay');
      if (!ov) {
        ov = document.createElement('div');
        ov.id = 'chalkOverlay';
        ov.addEventListener('click', e => { if (e.target === ov) UI.closeChalk(); });
        document.body.appendChild(ov);
      }
      ov.classList.remove('hidden');

      const renderVisual = (st) => {
        const d = st.data || {};
        if (st.visual === 'trees') {
          const n = d.gaps || 5;
          const stepX = 300 / n;
          let svg = `<svg viewBox="0 0 360 120" style="width:100%;max-width:360px;height:125px">
            <line x1="30" y1="88" x2="330" y2="88" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>`;
          for (let i = 0; i < n; i++) {
            const x1 = 30 + i * stepX, x2 = x1 + stepX;
            svg += `<line x1="${x1}" y1="82" x2="${x1}" y2="94" stroke="#94a3b8" stroke-width="2"/>
              <text x="${(x1 + x2) / 2}" y="108" fill="#a7f3d0" font-size="11" text-anchor="middle">${d.dist}m</text>`;
          }
          svg += `<line x1="330" y1="82" x2="330" y2="94" stroke="#94a3b8" stroke-width="2"/>`;
          if (d.showTrees) {
            const startI = d.mode === 'none' ? 1 : 0;
            const endI = d.mode === 'both' ? n : (d.mode === 'one' ? n - 1 : n - 1);
            for (let i = startI; i <= endI; i++) {
              const tx = 30 + i * stepX;
              svg += `<text x="${tx}" y="68" font-size="24" text-anchor="middle">🌳</text>`;
            }
          }
          return svg + `</svg>`;
        }
        if (st.visual === 'bars') {
          const wA = 220, wB = Math.max(70, Math.round(220 * (d.valB / Math.max(1, d.valA))));
          return `<svg viewBox="0 0 360 130" style="width:100%;max-width:360px;height:130px">
            <text x="14" y="42" fill="#fde047" font-size="14" font-weight="bold">${esc(d.labelA)}</text>
            <rect x="65" y="24" width="${wB}" height="24" rx="6" fill="#34d399"/>
            <rect x="${65 + wB}" y="24" width="${wA - wB}" height="24" rx="6" fill="${d.phase === 2 && !d.askBig ? '#ef4444' : '#f59e0b'}"/>
            <text x="${65 + wB + (wA - wB) / 2}" y="40" fill="#0f172a" font-size="11" font-weight="bold" text-anchor="middle">+${d.diff}</text>
            <text x="14" y="92" fill="#93c5fd" font-size="14" font-weight="bold">${esc(d.labelB)}</text>
            <rect x="65" y="74" width="${wB}" height="24" rx="6" fill="#38bdf8"/>
            ${d.phase === 2 && d.askBig ? `<rect x="${65 + wB}" y="74" width="${wA - wB}" height="24" rx="6" fill="none" stroke="#fde047" stroke-width="2" stroke-dasharray="4,3"/><text x="${65 + wB + (wA - wB) / 2}" y="90" fill="#fde047" font-size="11" text-anchor="middle">补${d.diff}</text>` : ''}
            <text x="300" y="64" fill="#fef08a" font-size="13" font-weight="bold">共 ${d.sum}</text>
          </svg>`;
        }
        if (st.visual === 'chicken_rabbit') {
          let row = '';
          const cnt = Math.min(10, d.heads || 6);
          for (let i = 0; i < cnt; i++) {
            const isRab = d.phase === 2 && i < (d.rabbits || 0);
            row += `<div style="display:inline-block;margin:4px 6px;text-align:center"><div style="font-size:28px">${isRab ? '🐰' : '🐔'}</div><div style="font-size:11px;color:${isRab ? '#fde047' : '#a7f3d0'}">${isRab ? '4条腿(+2)' : '2条腿'}</div></div>`;
          }
          return `<div style="text-align:center">${row}<div style="margin-top:8px;font-size:13px;color:#fde047;font-weight:bold">${d.phase === 1 ? `全当成鸡：${d.heads}×2 = ${d.allChickenLegs} 条腿` : `多出 ${d.extraLegs} 条腿 → 换出 ${d.rabbits} 只兔子！`}</div></div>`;
        }
        if (st.visual === 'cycle') {
          const pat = d.pattern || [];
          const targetIdx = d.rem === 0 ? pat.length - 1 : d.rem - 1;
          const balls = pat.map((c, idx) => `<div style="display:inline-flex;flex-direction:column;align-items:center;margin:0 8px">
            <div style="width:42px;height:42px;border-radius:50%;background:${c.hex};border:${d.highlight && idx === targetIdx ? '4px solid #fde047' : '2px solid #fff'};display:flex;align-items:center;justify-content:center;font-weight:900;color:#fff;font-size:15px">${c.name}</div>
            <div style="font-size:11px;color:#cbd5e1;margin-top:4px">第${idx + 1}个</div>
          </div>`).join('');
          return `<div style="text-align:center"><div style="font-size:12px;color:#a7f3d0;margin-bottom:10px">循环周期 = ${d.k}（每 ${d.k} 个为一组）</div><div>${balls}</div>${d.highlight ? `<div style="margin-top:10px;font-size:14px;color:#fde047;font-weight:bold">${d.pos} ÷ ${d.k} = ${d.groups} 组 …… 余 ${d.rem}</div>` : ''}</div>`;
        }
        if (st.visual === 'flow') {
          const arrow = d.reverse ? '⬅' : '➡';
          return `<div style="text-align:center;font-size:15px;font-weight:bold;line-height:2.2">
            <div style="color:${d.reverse ? '#fde047' : '#a7f3d0'}">${d.reverse ? '⏪ 火车倒着开（加变减，乘变除）' : '⏩ 按题意正着画'}</div>
            <div style="font-size:18px;margin-top:6px">
              <span style="padding:5px 12px;border-radius:8px;background:#1e3a2f;border:1px solid #34d399">${d.start}</span>
              <span style="margin:0 6px;color:#fde047">${arrow} ${d.reverse ? '÷' + d.mul : '×' + d.mul}</span>
              <span style="padding:5px 12px;border-radius:8px;background:#1e3a2f;border:1px solid #34d399">${d.reverse ? d.mid : '?'}</span>
              <span style="margin:0 6px;color:#fde047">${arrow} ${d.reverse ? '-' + d.add : '+' + d.add}</span>
              <span style="padding:5px 12px;border-radius:8px;background:#3b2414;border:1px solid #fbbf24;color:#fde047">${d.end}</span>
            </div>
          </div>`;
        }
        if (st.visual === 'segments') {
          const n = d.pts || 4, gap = 280 / (n - 1);
          const names = 'ABCDEFG';
          let svg = `<svg viewBox="0 0 340 120" style="width:100%;max-width:340px;height:125px">
            <line x1="30" y1="88" x2="310" y2="88" stroke="#fde047" stroke-width="3"/>`;
          if (d.showArcs) {
            for (let i = 0; i < n; i++) {
              for (let j = i + 1; j < n; j++) {
                const x1 = 30 + i * gap, x2 = 30 + j * gap, h = 16 + (j - i) * 14;
                svg += `<path d="M ${x1} 86 Q ${(x1 + x2) / 2} ${86 - h} ${x2} 86" fill="none" stroke="${i === 0 ? '#34d399' : '#38bdf8'}" stroke-width="1.8" opacity="0.85"/>`;
              }
            }
          }
          for (let i = 0; i < n; i++) {
            const x = 30 + i * gap;
            svg += `<circle cx="${x}" cy="88" r="5" fill="#fff"/><text x="${x}" y="108" fill="#fde047" font-size="13" font-weight="bold" text-anchor="middle">${names[i]}</text>`;
          }
          return svg + `</svg>`;
        }
        // formula / default
        return `<div style="width:100%;text-align:left;padding:6px 10px">
          ${(d.lines || []).map(l => `<div style="font-size:17px;font-weight:800;color:#fef08a;margin:8px 0;line-height:1.5">${esc(l)}</div>`).join('')}
          ${d.rule ? `<div style="margin-top:12px;padding:8px 12px;border-radius:9px;background:rgba(52,211,153,0.18);border:1px solid #34d399;color:#a7f3d0;font-size:13.5px;font-weight:bold">${esc(d.rule)}</div>` : ''}
        </div>`;
      };

      let idx = 0, autoPlay = true;
      const drawStep = () => {
        if (UI._chalkTimer) { clearTimeout(UI._chalkTimer); UI._chalkTimer = null; }
        const st = steps[idx];
        const pct = Math.round(((idx + 1) / steps.length) * 100);
        ov.innerHTML = `<div class="chalk-box">
          <div class="chalk-head">
            <div class="chalk-title">${esc(anim.title)}（第 ${idx + 1}/${steps.length} 幕）</div>
            <button type="button" class="btn small ghost" id="chalkClose" style="background:#334155;color:#fff;border:none">✖ 关闭</button>
          </div>
          <div class="chalk-prog"><div style="width:${pct}%"></div></div>
          <div class="chalk-stage">${renderVisual(st)}</div>
          <div class="chalk-caption">${esc(st.caption)}</div>
          <div class="chalk-ctrl">
            <div>
              <button type="button" class="btn small ghost" id="chalkPrev" style="background:#334155;color:#fff;border:none" ${idx === 0 ? 'disabled' : ''}>⏮ 上一幕</button>
              <button type="button" class="btn small green" id="chalkReplay">🔊 重听本幕</button>
              <button type="button" class="btn small orange" id="chalkNext">${idx < steps.length - 1 ? '下一幕 ⏭' : '🔁 重新播放'}</button>
            </div>
            <span style="font-size:12px;color:#94a3b8">${autoPlay && idx < steps.length - 1 ? '▶ 自动播放中…' : '已到最后一幕'}</span>
          </div>
        </div>`;
        $('#chalkClose').onclick = () => UI.closeChalk();
        $('#chalkPrev').onclick = () => { autoPlay = false; if (idx > 0) { idx--; drawStep(); } };
        $('#chalkReplay').onclick = () => { if (st.say) Speech.speak(st.say, 'zh-CN'); };
        $('#chalkNext').onclick = () => {
          autoPlay = false;
          if (idx < steps.length - 1) { idx++; drawStep(); }
          else { idx = 0; autoPlay = true; drawStep(); }
        };
        if (st.say) Speech.speak(st.say, 'zh-CN');
        if (autoPlay && idx < steps.length - 1) {
          const waitMs = Math.max(4800, Math.min(9500, (st.say ? st.say.length : 20) * 230));
          UI._chalkTimer = setTimeout(() => {
            if (!ov.classList.contains('hidden') && idx < steps.length - 1) { idx++; drawStep(); }
          }, waitMs);
        }
      };
      drawStep();
    }
  };
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') UI.close(); });
  $('#avatarSwitch').onclick = () => UI.chooseAvatar();

  function syncBadgeHtml() {
    const st = Store.syncStatus, fc = Store.getFamilyCode();
    const txt = st === 'cloud' ? '☁️ 家庭已同步' : st === 'synced' ? '🟢 已与电脑同步' : st === 'syncing' ? '🟡 同步中...' : (fc ? '⚪ 家庭离线' : '📷 扫码绑定家庭');
    const cls = st === 'cloud' ? 'synced' : st;
    return `<button type="button" class="sync-pill ${cls}" id="syncBtn" title="点击扫码绑定家庭或立即同步">${txt}</button>`;
  }
  function refreshSide() {
    const s = Store.state, lv = Points.level(), av = curAvatar(), wp = curWeapon();
    document.title = `三角洲特训营 · 小学${Course.gradeLabel()}同步特训`;
    const avEl = $('#sideAvatar');
    if (avEl && avEl.dataset.avImg !== av.img) { avEl.dataset.avImg = av.img; avEl.src = av.img; }
    $('#brandSub').textContent = `${s.profile.name} · ${Course.semester().label}`;
    $('#sideRank').textContent = lv.name;
    const sw = $('#sideWeapon');
    if (sw && sw.dataset.wpId !== wp.id) {
      sw.dataset.wpId = wp.id;
      sw.innerHTML = `<img src="${wp.img}" alt="${esc(wp.name)}"><div class="side-weapon-name">🔫 ${esc(wp.name)} · 换枪</div>`;
      sw.onclick = () => UI.chooseWeapon();
    }
    $('#sidePoints').innerHTML = `特战积分<br><b>${fmt(s.points.balance)} 分</b><br>连续报到 ${Points.streak()} 天${syncBadgeHtml()}`;
    if (window.Pet && Pet.mount) Pet.mount();
    const sb = $('#syncBtn');
    if (sb) sb.onclick = () => {
      const fc = Store.getFamilyCode();
      UI.modal(`<h3>🏠 家庭云同步</h3>
        <div class="muted" style="margin-bottom:12px">扫描爸爸妈妈家长端顶部的<b>家庭二维码</b>，即可自动绑定并同步年级、作业清单、积分和军衔！</div>
        <div class="card" style="background:#f0fdf4;border-color:#86efac;margin-bottom:12px;text-align:center">
          <div style="font-size:13.5px;font-weight:700;color:#15803d;margin-bottom:10px">${fc ? '✅ 当前已绑定家庭' : '📷 尚未绑定家庭'}</div>
          <div class="row" style="justify-content:center;flex-wrap:wrap">
            <button class="btn green" id="scanBindFamilyBtn" style="margin:4px">📷 ${fc ? '重新扫码绑定家庭' : '扫家长二维码绑定'}</button>
            ${fc ? '<button class="btn ghost" id="syncNowBtn" style="margin:4px">🔄 立即同步</button>' : ''}
          </div>
        </div>
        ${Store.getChildren().length > 1 ? `<div class="card" style="background:#eff6ff;border-color:#93c5fd;margin-bottom:12px">
          <div style="font-weight:bold;color:#1d4ed8;margin-bottom:8px">👶 切换当前使用这台设备的孩子</div>
          <div class="row" style="flex-wrap:wrap">${Store.getChildren().map(ch => `<button type="button" class="btn small ${ch.id === Store.getChildId() ? 'orange' : 'ghost'}" style="margin:3px" data-mod-child="${ch.id}">${ch.id === Store.getChildId() ? '✅ ' : '👤 '}${esc(ch.name)}（${ch.grade}年级）</button>`).join('')}</div>
        </div>` : ''}
        <div style="text-align:right"><button class="btn ghost" onclick="UI.close()">关闭</button></div>`);
      document.querySelectorAll('[data-mod-child]').forEach(b => b.onclick = async () => {
        UI.close();
        UI.toast('🔄 正在切换孩子档案...');
        await Store.switchChild(b.dataset.modChild);
        go('home');
      });
      if ($('#scanBindFamilyBtn')) $('#scanBindFamilyBtn').onclick = () => {
        if (!window.QRScan) return UI.toast('扫码模块未加载');
        QRScan.open(async c => {
          Store.setFamilyCode(c);
          UI.toast('☁️ 已扫描家庭二维码，正在同步…');
          const r = await Store.pullFromCloudForce();
          if (r.ok) { UI.toast('✅ 家庭绑定成功，已同步家长设置与作业！'); go('home'); }
          else { await Store.sync(false); UI.toast('✅ 已绑定家庭'); refreshSide(); go('home'); }
        }, '扫家长二维码绑定');
      };
      if ($('#syncNowBtn')) $('#syncNowBtn').onclick = () => Store.sync(false).then(ok => { UI.toast(ok ? '☁️ 已与腾讯云同步完成！' : '⚪ 当前网络不佳，离线照常学习'); if (ok) UI.close(); });
    };
    renderDailyDock();
  }

  function renderDailyDock() {
    const el = $('#dailyDock');
    if (!el) return;
    const c = Points.campaignProgress();
    const sp = Points.specialProgress ? Points.specialProgress() : { done: 0, total: 8, rate: 0 };
    const baseDone = c.rate >= 100;
    const specDone = sp.rate >= 100;
    el.innerHTML = `
      <button type="button" class="dd-item dd-base ${baseDone ? 'dd-done' : ''}" id="ddBaseBtn" title="点击查看当日基础主线任务">
        <div class="dd-top">
          <span>${baseDone ? '✅ 今日作业已完成' : '📋 今日作业'} <span style="opacity:.78;font-weight:600">(${c.doneCount}/${c.totalCount})</span></span>
          <span class="dd-pct">${c.rate}%</span>
        </div>
        <div class="dd-bar"><i style="width:${c.rate}%"></i></div>
      </button>
      <button type="button" class="dd-item dd-spec ${specDone ? 'dd-done' : ''}" id="ddSpecBtn" title="点击去专项特训赚超高积分！">
        <div class="dd-top">
          <span>${specDone ? '👑 专项全满' : '🏆 专项作业'}<span class="dd-hot">🔥高积分</span></span>
          <span class="dd-pct">${sp.rate}%</span>
        </div>
        <div class="dd-bar"><i style="width:${sp.rate}%"></i></div>
      </button>`;
    const b1 = $('#ddBaseBtn');
    const b2 = $('#ddSpecBtn');
    if (b1) b1.onclick = () => go(c.rate < 100 && c.activeStep && (c.activeStep.id === 'school' || c.activeStep.id === 'extra' || c.activeStep.id === 'sync') ? 'homework' : 'home');
    if (b2) b2.onclick = () => go('special');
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
      const ae = document.activeElement;
      const aeTag = ae && ae.tagName ? ae.tagName.toUpperCase() : '';
      const typing = aeTag === 'INPUT' || aeTag === 'TEXTAREA' || aeTag === 'SELECT';
      const modalEl = document.getElementById('modal');
      const modalOpen = modalEl && !modalEl.classList.contains('hidden');
      if (typing || modalOpen) return;
      const active = document.querySelector('#nav a.active');
      if (active && !session) go(active.dataset.route);
    }
  });

  /* ================= 路由 ================= */
  const routes = {};
  function go(route, arg) {
    if (activeTimer) { clearInterval(activeTimer); activeTimer = null; }
    if (window.AudioStudy && AudioStudy.stopAll) AudioStudy.stopAll();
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
    const lv = Points.level();
    const pct = lv.next ? Math.min(100, Math.round((lv.seasonPts - lv.min) / (lv.next[0] - lv.min) * 100)) : 100;
    const camp = Points.campaignProgress();
    const rate = camp.rate;
    const hour = new Date().getHours();
    const hello = hour < 12 ? '早上好' : hour < 18 ? '下午好' : '晚上好';
    // 默认自动定位到当前正在闯关的那张地图
    let activeViewMapId = camp.activeMapId;
    v.innerHTML = `
      ${!Store.getFamilyCode() ? `<div class="card" id="inlineBindCard" style="margin-bottom:14px;background:#f0fdf4;border:2px solid #22c55e">
        <div class="row space" style="flex-wrap:wrap">
          <div style="margin:4px 0">
            <b style="font-size:16px;color:#15803d">🏠 扫码绑定家庭（自动同步家长作业与积分）</b>
            <div class="muted" style="font-size:13px;margin-top:2px">打开家长端顶部的「家庭配对二维码」，点击右侧按钮扫一扫即可</div>
          </div>
          <div class="row" style="margin:4px 0">
            <button type="button" class="btn green" id="inlineScanBindBtn">📷 扫家长二维码</button>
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
            <h1>${hello}，${esc(s.profile.name)}！按地图顺序闯关领赏金！</h1>
            <div class="sub">${today}${camp.isWeekend ? '（周末特训）' : ''} · ${Course.semester().label} · 主线进度 ${camp.doneCount}/${camp.totalCount} 步（作业完成率 ${rate}%）</div>
          </div>
        </div>
        <div class="cf-banner-right">
          <div style="text-align:right;font-size:12.5px;color:#fde68a;font-weight:700;background:rgba(15,23,42,0.55);padding:6px 10px;border-radius:10px;border:1px solid rgba(251,191,36,0.35)">
            ${rate === 100 ? '🏆 今日全图通关！' : `🎯 下一步：${camp.activeStep.num} ${esc(camp.activeStep.name)}`}
          </div>
          <img class="cf-hero-img" id="heroSwitch" src="${av.img}" alt="${esc(av.name)}" title="点击更换三角洲特战干员">
        </div>
      </div>
      <div id="tacticalMapBox"></div>
      <div class="home-stats-compact">
        <div class="card stat"><div class="num">${fmt(s.points.balance)} 分</div><div class="lbl">可用积分</div></div>
        <div class="card stat"><div class="num">${fmt(Points.todayPoints())} 分</div><div class="lbl">今日已赚赏金</div></div>
        <div class="card stat"><div class="num" style="color:${rate === 100 ? 'var(--green)' : 'var(--orange)'}">${rate}%</div><div class="lbl">今日作业完成率</div></div>
        <div class="card stat"><div class="num">${Points.streak()} 天</div><div class="lbl">连续报到天数</div></div>
      </div>
      <div class="card" style="margin-top:12px">
        <div class="row space"><b>🎖️ ${Course.semester().label}军衔：${lv.name}（本学期战功 ${fmt(lv.seasonPts)} 分）</b><span class="muted">${lv.next ? '距离晋升 ' + lv.next[1] + ' 还差 ' + fmt(lv.next[0] - lv.seasonPts) + ' 分' : '已晋升本学期最高军衔！'}</span></div>
        <div class="progress" style="margin-top:8px"><div style="width:${pct}%"></div></div>
      </div>
      ${window.WeekendMonopoly ? WeekendMonopoly.renderBannerHtml() : ''}
      ${window.AudioStudy ? AudioStudy.renderBannerHtml() : ''}`;
    v.querySelectorAll('[data-pick-child]').forEach(b => b.onclick = async () => {
      UI.toast('🔄 正在切换孩子档案...');
      await Store.switchChild(b.dataset.pickChild);
      go('home');
    });
    if ($('#inlineScanBindBtn')) {
      $('#inlineScanBindBtn').onclick = () => {
        if (!window.QRScan) return UI.toast('扫码模块未加载');
        QRScan.open(async c => {
          Store.setFamilyCode(c);
          UI.toast('☁️ 已扫描家庭二维码，正在同步…');
          const r = await Store.pullFromCloudForce();
          if (r.ok) { UI.toast('✅ 家庭绑定成功，已同步家长设置与作业！'); go('home'); }
          else { await Store.sync(false); UI.toast('✅ 已绑定家庭'); go('home'); }
        }, '扫家长二维码绑定');
      };
    }
    if ($('#openWeekendMonoBtn')) $('#openWeekendMonoBtn').onclick = () => go('monopoly');
    if ($('#openDictationBtn')) $('#openDictationBtn').onclick = () => go('dictation');
    if ($('#openBedtimeBtn')) $('#openBedtimeBtn').onclick = () => go('bedtime');
    $('#heroSwitch').onclick = () => UI.chooseAvatar();

    const pinMeta = {
      checkin:  { cls: 'preview', ico: '🎯', run: () => { Points.checkin(); go('home'); } },
      preview:  { cls: 'preview', ico: '📖', run: () => {
        const subs = Course.enabledSubjects();
        const nextUnprev = subs.find(sub => !(day.flags.lesson && day.flags.lesson[sub])) || subs[0];
        go('learn', nextUnprev);
      } },
      school:   { cls: 'school',  ico: '🏫', run: () => go('homework', 'school') },
      extra:    { cls: 'sync',    ico: '🚀', run: () => go('homework', 'extra') },
      sync:     { cls: 'sync',    ico: '⚔️', run: () => go('homework', 'sync') },
      oral:     { cls: 'special', ico: '⚡', run: () => go('oral') },
      repeat:   { cls: 'special', ico: '🎧', run: () => go('repeat') },
      exam:     { cls: 'school',  ico: '📝', run: () => go('exam') },
      mistakes: { cls: 'special', ico: '💣', run: () => go('mistakes') },
      extract:  { cls: 'extract', ico: '🚁', run: () => {
        const firstExtract = !Store.day().flags.extracted;
        Store.day().flags.extracted = true;
        Store.save();
        if (firstExtract) Points.extractDone();
        if (firstExtract && curWeapon().id === 'pkm' && window.Pet && Pet.addOrbs) {
          Pet.addOrbs(5, '🔥 PKM 巅峰火力全图撤离奖励');
        }
        UI.celebrateExtract('全战区 4 大地图', Points.todayPoints());
        go('home');
      } }
    };

    const renderTacticalMap = () => {
      const box = $('#tacticalMapBox');
      if (!box) return;
      const c = Points.campaignProgress();
      const mp = DELTA_MAPS.find(m => m.id === activeViewMapId) || DELTA_MAPS[0];
      const mSteps = c.steps.filter(st => st.map === mp.id);
      const coords = mSteps.length === 2
        ? [{ x: 28, y: 54 }, { x: 72, y: 46 }]
        : [{ x: 20, y: 58 }, { x: 50, y: 38 }, { x: 80, y: 56 }];
      const pins = mSteps.map((st, idx) => {
        const meta = pinMeta[st.id] || { cls: 'special', ico: '🎯', run: () => {} };
        const pos = coords[idx] || { x: 50, y: 50 };
        const isExtractReady = st.id === 'extract' && st.unlocked && !st.done;
        return {
          id: st.id, x: pos.x, y: pos.y,
          cls: meta.cls + (st.done ? ' done' : (isExtractReady ? ' ready' : '')),
          ico: st.done ? '✅' : (!st.unlocked ? '🔒' : meta.ico),
          label: st.label,
          st,
          act: () => {
            if (!st.unlocked && st.lockedBy) {
              UI.toast(`🔒 请先完成上一步：【${st.lockedBy.num} ${st.lockedBy.name}】！`);
              activeViewMapId = st.lockedBy.map;
              renderTacticalMap();
              return;
            }
            meta.run();
          }
        };
      });
      const polyPts = pins.map(p => `${p.x},${p.y}`).join(' ');
      const ms = c.mapStatus[mp.id] || { cleared: 0, total: pins.length, done: false, unlocked: false };

      const mode = getCurMapMode();
      const mapOps = (day.flags && day.flags.mapOps) || {};
      const mCfg = (QB.MAP_MISSIONS[mp.id] && QB.MAP_MISSIONS[mp.id][mode]) || QB.MAP_MISSIONS.dam.conf;
      const mKey = mp.id + '_' + mode;
      const mDone = !!mapOps[mKey];
      const confDone = !!mapOps[mp.id + '_conf'];
      const secDone = !!mapOps[mp.id + '_secret'];

      box.innerHTML = `<div class="tmap-card">
        <div class="tmap-head">
          <div>
            <div class="tmap-title">🗺️ 三角洲闯关导航 · ${mp.stars} ${esc(mp.name)}</div>
            <div style="font-size:12px;color:#94a3b8;margin-top:2px">全图主线总进度：<b>${c.doneCount}/${c.totalCount} 步（${c.rate}%）</b>${c.isWeekend ? ' · 含周末必练考卷' : ''} · 按顺序做完上一步解锁下一步</div>
          </div>
          <div class="tmap-tabs">
            ${DELTA_MAPS.map(m => {
              const stM = c.mapStatus[m.id] || { cleared: 0, total: 1 };
              const mPct = stM.total ? Math.round(stM.cleared / stM.total * 100) : 0;
              const badge = stM.done ? ' 100% ✅' : (stM.unlocked ? (' ' + mPct + '%') : ' 🔒');
              return `<button type="button" class="tmap-tab ${m.id === mp.id ? 'active' : ''}" data-mapid="${m.id}">${m.stars} ${esc(m.name)}${badge}</button>`;
            }).join('')}
          </div>
        </div>
        <div class="tmap-mode-bar">
          <div class="tmap-modes">
            <button type="button" class="tmap-mode-btn ${mode === 'conf' ? 'on-conf' : ''}" data-mapmode="conf">🟠 机密行动${confDone ? ' ✅' : ''}</button>
            <button type="button" class="tmap-mode-btn ${mode === 'secret' ? 'on-secret' : ''}" data-mapmode="secret">🔴 绝密行动${secDone ? ' ✅' : ''}</button>
          </div>
          <span style="font-size:11.5px;color:#94a3b8">选修副本：${(confDone ? 1 : 0) + (secDone ? 1 : 0)}/2 通关</span>
        </div>
        <div class="tmap-stage" style="background-image:url('${mp.img}')">
          <div class="tmap-hud">📡 本图进度：${ms.cleared}/${ms.total} 步（${ms.total ? Math.round(ms.cleared / ms.total * 100) : 0}%） · ${ms.done ? '🟢 本图已通关，前往下一战区' : (ms.unlocked ? '🟡 当前作战中 · 点击亮起据点出发' : '🔒 请先通关前序战区')}</div>
          <svg class="tmap-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
            <polyline points="${polyPts}" fill="none" stroke="rgba(52,211,153,0.78)" stroke-width="0.9" stroke-dasharray="2.4,1.8"/>
          </svg>
          ${pins.map(p => `<button type="button" class="tmap-pin ${p.cls}" data-pin="${p.id}" style="left:${p.x}%;top:${p.y}%;${!p.st.unlocked && !p.st.done ? 'opacity:0.72;' : ''}">
            <span class="tmap-dot">${p.ico}</span>
            <span class="tmap-label">${esc(p.label)}</span>
          </button>`).join('')}
          <div class="tmap-live-prog">
            <div class="tmap-live-top">
              <span>🎯 今日基础主线推进：${c.doneCount}/${c.totalCount} 步</span>
              <span style="color:${c.rate >= 100 ? '#4ade80' : '#fbbf24'};font-size:14px">${c.rate}%</span>
            </div>
            <div class="tmap-live-bar"><i style="width:${c.rate}%"></i></div>
          </div>
        </div>
        <div class="tmap-op-strip ${mode === 'secret' ? 'secret-mode' : ''}">
          <div class="tmap-op-info">
            <div class="tmap-op-name">${mode === 'secret' ? '🔴 绝密选修副本' : '🟠 机密选修副本'} · ${esc(mCfg.name)}（+${fmt(mCfg.reward)} 分）</div>
            <div class="tmap-op-desc">${esc(mCfg.desc)}</div>
          </div>
          <button type="button" class="btn small ${mDone ? 'green' : (mode === 'secret' ? 'red' : 'orange')}" id="startMapOpBtn">${mDone ? '✅ 今日已清剿 · 再练' : '🚀 立即出击'}</button>
        </div>
        <div class="tmap-foot">
          <span>🏆 专项完成率 <b style="color:#fbbf24">${(Points.specialProgress ? Points.specialProgress().rate : 0)}%</b>（积分超高🔥 <a href="javascript:void(0)" onclick="go('special')" style="color:#fde047;text-decoration:underline;font-weight:800">立即去赚高分 ➡</a>）</span>
          <span style="color:#fbbf24;font-weight:bold">今日已带出：${fmt(Points.todayPoints())} 分</span>
        </div>
      </div>`;
      box.querySelectorAll('[data-mapid]').forEach(btn => btn.onclick = () => {
        activeViewMapId = btn.dataset.mapid;
        setCurMap(activeViewMapId);
        renderTacticalMap();
      });
      box.querySelectorAll('[data-mapmode]').forEach(btn => btn.onclick = () => {
        setCurMapMode(btn.dataset.mapmode);
        renderTacticalMap();
      });
      if ($('#startMapOpBtn')) $('#startMapOpBtn').onclick = () => {
        const res = QB.mapMission(mp.id, mode);
        startQuiz({
          mode: 'mapop',
          subject: 'math',
          mapId: mp.id,
          mapMode: mode,
          missionKey: mKey,
          passScore: res.cfg.pass,
          reward: res.cfg.reward,
          title: `${mp.name}·${mode === 'secret' ? '绝密' : '机密'}｜${res.cfg.name}`,
          questions: res.questions
        });
      };
      box.querySelectorAll('[data-pin]').forEach(btn => btn.onclick = () => {
        const p = pins.find(x => x.id === btn.dataset.pin);
        if (p && p.act) p.act();
      });
    };
    renderTacticalMap();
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
        <div class="card b-${learnState.sub}" id="learnDetailCard">
          <div class="row space" style="align-items:center">
            <h2 style="margin:0;font-size:20px">${esc(u.title)}</h2>
            <div class="row" style="flex-wrap:wrap">
              <button class="btn small purple" id="maicLessonBtn" style="margin:0 6px 6px 0">🎬 小队动画微课</button>
              <label class="btn small orange" style="margin:0 6px 6px 0" title="对着孩子手里真实课本拍 1~2 页，100%按真课本讲 6 幕微课">📸 拍课本页讲微课<input type="file" id="maicPhotoIn" accept="image/*" multiple capture="environment" class="hidden"></label>
              <button class="btn small ghost" id="readKp" style="margin:0 6px 6px 0">🔊 读给我听</button>
              ${learnState.sub === 'english' ? `<button class="btn small purple" onclick="go('repeat')" style="margin:0 6px 6px 0">🎧 英语复读</button>` : ''}
              <button class="btn small ghost" id="bookBtn" style="margin:0 0 6px 0">🌐 智慧教材</button>
            </div>
          </div>

          <div style="margin-top:16px">
            <div style="font-size:15px;font-weight:900;color:#1e293b;margin-bottom:8px">📚 本单元课文 / 专题 <span class="muted" style="font-size:12px;font-weight:600">（点任意一篇直接进入名师动画精讲）</span></div>
            <div class="row" style="flex-wrap:wrap">
              ${u.lessons.map((l, li) => `<button type="button" class="btn small ghost" data-lesson-idx="${li}" style="font-size:15px;font-weight:800;padding:8px 14px;background:#fff;border:1.5px solid #cbd5e1;color:#0f172a;margin:0 8px 8px 0">📖 ${esc(l)}</button>`).join('')}
            </div>
          </div>

          <div style="margin-top:14px;padding:12px 14px;background:rgba(255,255,255,0.65);border:1px solid #e2e8f0;border-radius:12px">
            <div style="font-size:14.5px;font-weight:900;color:#334155;margin-bottom:8px">💡 本单元核心知识目标</div>
            <ol class="kp" style="margin:0;padding-left:20px;font-size:14.5px;line-height:1.7;color:#1e293b">${u.keypoints.map(k => `<li style="margin-bottom:4px">${esc(k)}</li>`).join('')}</ol>
          </div>

          <div id="xylPanel" style="margin-top:16px;padding:14px;background:#fff7ed;border:1.5px solid #fdba74;border-radius:14px">
            <div class="row space" style="margin-bottom:10px;align-items:center">
              <div style="font-size:15.5px;font-weight:900;color:#c2410c">📘 同步分层特训（${Course.semester().label} · ${subName(learnState.sub)}）</div>
              ${uIdx === curIdx ? (read
                ? `<span class="pill green" style="font-size:12.5px">✅ 今日预复习已达标</span>`
                : `<span class="pill orange" style="font-size:12.5px">🎁 完成任意一关即领 +${fmt(Points.val('lessonRead'))} 分</span>`) : ''}
            </div>
            <div class="row" style="flex-wrap:wrap">
              <button type="button" class="btn green" id="xylBase" style="margin:0 8px 8px 0">① 基础过关（6题 · +${fmt(Points.val('lessonRead'))} 分）</button>
              <button type="button" class="btn" id="xylMid" style="margin:0 8px 8px 0">② 能力提升（8题 · +0.08 分）</button>
              <button type="button" class="btn purple" id="xylHard" style="margin:0 8px 8px 0">③ 思维拓展（6题 · +0.10 分）</button>
              <label class="btn orange" style="margin:0 0 8px 0">📸 拍纸质练习册 AI 批改<input type="file" id="xylPhotoIn" accept="image/*" multiple capture="environment" class="hidden"></label>
            </div>
            <div class="muted" style="font-size:12.5px;margin-top:4px">📌 完成「① 基础过关」即算本科目今日课本预复习通关（解锁下一步作战任务）；②/③ 关正确率 ≥80% 额外再领分层赏金！</div>
            <div id="xylFbBox" class="hidden" style="margin-top:10px"></div>
          </div>
        </div>
      </div>`;
    v.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => { learnState = { sub: b.dataset.sub, unit: null }; go('learn'); });
    v.querySelectorAll('[data-u]').forEach(li => li.onclick = () => {
      learnState.unit = Number(li.dataset.u);
      go('learn');
      setTimeout(() => { const dc = $('#learnDetailCard'); if (dc && dc.scrollIntoView) dc.scrollIntoView(true); }, 60);
    });
    $('#readKp').onclick = () => Speech.speak(u.title.replace(/·/g, '，') + '。' + u.keypoints.join('。'), 'zh-CN');
    if ($('#maicLessonBtn')) $('#maicLessonBtn').onclick = () => window.MAIC && MAIC.openLesson(learnState.sub, subName(learnState.sub), u);
    if ($('#maicPhotoIn')) $('#maicPhotoIn').onchange = e => {
      const files = e.target.files;
      if (files && files.length && window.MAIC && MAIC.openFromPhoto) {
        MAIC.openFromPhoto(files, learnState.sub, subName(learnState.sub), u);
      }
      e.target.value = '';
    };
    v.querySelectorAll('[data-lesson-idx]').forEach(btn => btn.onclick = () => {
      const li = Number(btn.dataset.lessonIdx);
      const lName = u.lessons[li] || '';
      if (window.MAIC) MAIC.openLesson(learnState.sub, subName(learnState.sub), u, false, lName);
    });
    if ($('#xylBase')) $('#xylBase').onclick = () => startQuiz({ mode: 'preview', subject: learnState.sub, title: `同步分层练·基础过关 · ${subName(learnState.sub)} · ${u.title}`, questions: QB.make(learnState.sub, u.id, 6) });
    if ($('#xylMid')) $('#xylMid').onclick = () => startQuiz({ mode: 'mapop', subject: learnState.sub, missionKey: 'xyl_mid_' + learnState.sub + '_' + u.id, reward: 0.08, passScore: 80, markPreview: true, title: `同步分层练·能力提升 · ${subName(learnState.sub)} · ${u.title}`, questions: QB.make(learnState.sub, u.id, 8) });
    if ($('#xylHard')) $('#xylHard').onclick = () => startQuiz({ mode: 'mapop', subject: learnState.sub, missionKey: 'xyl_hard_' + learnState.sub + '_' + u.id, reward: 0.10, passScore: 80, markPreview: true, title: `同步分层练·思维拓展 · ${subName(learnState.sub)} · ${u.title}`, questions: QB.homework(learnState.sub, 6) });
    if ($('#xylPhotoIn')) $('#xylPhotoIn').onchange = async e => {
      const files = e.target.files; if (!files || !files.length) return;
      const box = $('#xylFbBox');
      box.classList.remove('hidden');
      box.innerHTML = `<div class="muted">🤖 AI 教官正在批改你的纸质练习册，请稍等 5~10 秒...</div>`;
      try {
        const urls = [];
        for (const f of Array.from(files).slice(0, 4)) urls.push(await AIHelper.compressImage(f, 1200, 0.82));
        const fb = (window.AIHelper && AIHelper.cleanMathText) ? AIHelper.cleanMathText(await AIHelper.checkHomeworkPhoto(`${u.title} 纸质同步练习`, subName(learnState.sub), urls)) : await AIHelper.checkHomeworkPhoto(`${u.title} 纸质同步练习`, subName(learnState.sub), urls);
        const gotPrev = Points.lessonRead(learnState.sub);
        box.innerHTML = `<div class="explain" style="max-height:45vh;overflow-y:auto">${esc(fb)}</div>${gotPrev > 0 ? `<div style="margin-top:6px;color:var(--green);font-weight:800">🎉 纸质练习批改完成，已同步点亮今日预复习并奖励 +${fmt(gotPrev)} 分！</div>` : ''}`;
      } catch (err) {
        box.innerHTML = `<div style="color:var(--red)">❌ ${esc(err.message)}</div>`;
      }
    };
    $('#bookBtn').onclick = () => {
      const semDir = Course.semester().label;
      const fileName = subName(learnState.sub) + '.pdf';
      const local = `../textbooks/${semDir}/${fileName}`;
      if (window.AndroidBridge && window.AndroidBridge.openPdf) {
        UI.modal(`<h3>🌐 国家中小学智慧教育平台（${semDir} · ${subName(learnState.sub)}）</h3>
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

  /* ================= 专项训练（语数英科期末压轴大题） ================= */
  routes.special = (v, sub) => {
    if (window.SpecialTrain) SpecialTrain.render(v, sub);
  };

  /* ================= 每日作战作业（先完成签到与课本预复习 → 学校作业 → 拓展作业 → 同步巩固） ================= */
  const hwPhotoQueue = {}; // itemId -> [dataUrl, ...] 多图连拍暂存队列（支持试卷正反面/多页/附课本页拍完后一键审核）
  const hwLastAuditPhotos = {}; // itemId -> [dataUrl, ...] 最近一次 AI 批改用过的照片（方便 AI 误判时一键转发给家长复核）
  routes.homework = (v, section) => {
    Points.updateCompletion();
    const day = Store.day(), rate = Points.syncQuizRate(), plan = Store.plan();
    const camp = Points.campaignProgress();
    const prereqBlock = !camp.byId.school.unlocked ? camp.byId.school.lockedBy : null;
    const schoolDone = plan.school.filter(x => x.done).length;
    const schoolAllDone = plan.school.length === 0 || schoolDone === plan.school.length;
    const syncUnlocked = !!(camp.byId.sync && camp.byId.sync.unlocked);
    const syncLockBy = !syncUnlocked ? (camp.byId.sync && camp.byId.sync.lockedBy) : null;
    const tagFor = s => s === 'other' ? '<span class="pill">📌 综合</span>' : subTag(s);
    const fbBadge = fb => {
      if (/照片不符|科目不符|内容不符|传错|不是.{0,6}作业|空白|未完成/.test(fb)) return { cls: 'red', label: '🚫 照片不符', color: '#dc2626' };
      const firstLine = String(fb || '').split(/\n/)[0] || '';
      if (/全对|全部正确|完全正确/.test(firstLine)) return { cls: 'green', label: '✅ 全对', color: '#15803d' };
      if (/部分错误|错题|有[1-9一二两三四五]道|需要修改|漏题/.test(fb)) return { cls: 'orange', label: '⚠️ 部分错误', color: '#c2410c' };
      return { cls: '', label: '📝 已批改', color: '#0369a1' };
    };
    const extractPraise = fb => {
      const m = String(fb || '').match(/(?:🌟\s*鼓励[:：]|鼓励[:：])\s*([^\n]+)/);
      if (m) return m[1].trim();
      const lines = String(fb || '').split(/\n+/).map(s => s.trim()).filter(Boolean);
      return lines[lines.length - 1] || fb;
    };
    const renderFbFold = (fb, title, itemObj) => {
      if (!fb) return '';
      fb = (window.AIHelper && AIHelper.cleanMathText) ? AIHelper.cleanMathText(fb) : fb;
      const b = fbBadge(fb);
      const isMismatch = b.cls === 'red';
      const hasErrors = b.cls === 'orange' || /错题较多/.test(fb);
      return `<details style="margin-top:8px"${isMismatch ? ' open' : ''}>
        <summary style="cursor:pointer;font-weight:bold;color:${b.color};user-select:none">
          <span class="pill ${b.cls}">${b.label}</span> ${title}（点击展开/收起评语）
        </summary>
        <div class="explain" style="margin-top:6px">${esc(fb)}
          <div class="row" style="margin-top:8px;gap:8px">
            <button type="button" class="btn small ghost" data-read-fb="${esc(extractPraise(fb))}" style="margin:0 6px 6px 0">📻 听指挥部表扬</button>
            <button type="button" class="btn small ghost" data-read-fb="${esc(fb)}" style="margin:0 6px 6px 0">📻 听指挥部评语</button>
            ${hasErrors && itemObj ? `<button type="button" class="btn small" data-maic-hw="${esc(itemObj.id)}" style="margin:0 0 6px 0">🎬 召唤小队白板讲错题</button>` : ''}
          </div>
        </div>
      </details>`;
    };

    const renderParentReviewBar = (item) => {
      const pr = item && item.parentReview;
      if (!pr || !pr.status) return '';
      if (pr.status === 'pending') {
        return `<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#fffbeb;border:1px solid #fcd34d;font-size:13px;color:#92400e">
          <b>⏳ 已提交家长复核</b>（已附 ${pr.photoCount || 0} 张照片${pr.aiFeedback ? ' + AI 批改记录' : ''}），请等待爸爸/妈妈在家长端审核…
        </div>`;
      }
      if (pr.status === 'approved') {
        return `<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#ecfdf5;border:1px solid #6ee7b7;font-size:13px;color:#065f46">
          <b>✅ 家长复核已判正确：</b>${esc(pr.parentNote || '确认全对，已记分！')}
        </div>`;
      }
      if (pr.status === 'rejected') {
        return `<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#fef2f2;border:1px solid #fca5a5;font-size:13px;color:#991b1b">
          <b>↩️ 家长已打回订正：</b>${esc(pr.parentNote || '请对照错题修改后重新拍照提交！')}
        </div>`;
      }
      return '';
    };

    const isDesktopCam = !/Android|iPhone|iPad|iPod|HarmonyOS/i.test(navigator.userAgent || '') && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    const renderQueueBox = (itemId, isExtra) => {
      const q = hwPhotoQueue[itemId];
      if (!q || !q.length) return '';
      return `<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#fffbeb;border:1.5px solid #f59e0b">
        <div class="row space" style="flex-wrap:wrap;margin-bottom:6px">
          <span style="font-size:12.5px;font-weight:800;color:#92400e">📸 已拍 <b>${q.length}</b> 张（若照片歪了点下方「↻ 扶正」，AI 批改更准！）</span>
          <button type="button" class="btn small green" data-audit-id="${esc(itemId)}" data-audit-extra="${isExtra ? '1' : '0'}">✅ 拍完了，一键审核（共 ${q.length} 张）</button>
        </div>
        <div class="row" style="flex-wrap:wrap">
          ${q.map((u, qi) => `<div style="position:relative;display:inline-flex;flex-direction:column;align-items:center;margin:0 10px 6px 0;gap:4px">
            <img src="${u}" alt="已拍${qi + 1}" style="width:68px;height:68px;object-fit:cover;border-radius:8px;border:1.5px solid #cbd5e1;display:block">
            <button type="button" data-rot-q="${esc(itemId)}" data-rot-qi="${qi}" style="border:none;border-radius:6px;background:#2563eb;color:#fff;font-size:11px;font-weight:700;padding:2px 7px;cursor:pointer">↻ 扶正</button>
            <button type="button" data-del-q="${esc(itemId)}" data-del-qi="${qi}" style="position:absolute;top:-5px;right:-5px;width:19px;height:19px;border-radius:50%;border:none;background:#dc2626;color:#fff;font-size:11px;font-weight:900;line-height:19px;padding:0;cursor:pointer">×</button>
          </div>`).join('')}
        </div>
      </div>`;
    };

    const schoolCardHtml = plan.school.length ? `
      <div class="card" id="hwSecSchool" style="border-top:4px solid #0284c7;margin-bottom:16px">
        <div class="row space">
          <h2 style="margin:0">🏫 第一关：今日学校作业清单（${schoolDone}/${plan.school.length}）</h2>
          ${schoolAllDone ? '<span class="pill green">✅ 全部完成（每项 +' + fmt(Points.val('schoolHwItem')) + ' + 全清 +' + fmt(Points.val('schoolHwAll')) + '）</span>' : '<span class="pill orange">每做 1 项 +' + fmt(Points.val('schoolHwItem')) + '，全清再 +' + fmt(Points.val('schoolHwAll')) + '</span>'}
        </div>
        <div class="muted" style="margin:6px 0 12px">支持<b>连拍多张</b>（如试卷正反面、多页作业、或附拍课本原页对照），全部拍完后再点<b>「✅ 拍完了，一键审核」</b>统一批改！</div>
        ${plan.school.map((item, idx) => `<div style="padding:12px;border-radius:10px;background:${item.done ? '#f0fdf4' : '#f8fafc'};border:1px solid ${item.done ? '#86efac' : 'var(--border)'};margin-bottom:10px">
          <div class="row space" style="flex-wrap:wrap">
            <div style="font-size:15.5px;margin-bottom:4px">${item.done ? '✅' : '⬜'} ${tagFor(item.subject)} ${item.fromDate ? `<span class="pill orange" style="margin-right:4px">📌 补做 ${esc(item.fromDate.slice(5))}</span>` : ''}<b>${idx + 1}. ${esc(item.text)}</b></div>
            <div class="row" style="flex-wrap:wrap">
              ${isDesktopCam
                ? `<button type="button" class="btn small green" style="margin:0 6px 4px 0" data-cam-school="${item.id}">📸 摄像头拍一张</button>`
                : `<label class="btn small green" style="margin:0 6px 4px 0">📸 拍一张<input type="file" accept="image/*" capture="environment" class="hidden" data-photo-school="${item.id}"></label>`}
              <label class="btn small ghost" style="margin:0 6px 4px 0">🖼️ ${isDesktopCam ? '本地选图' : '相册多选'}<input type="file" accept="image/*" multiple class="hidden" data-photo-school="${item.id}"></label>
              ${item.done ? '<span class="pill green">已通过</span>' : `<button type="button" class="btn small orange" data-submit-parent-school="${item.id}" style="margin:0 6px 4px 0">${(item.parentReview && item.parentReview.status === 'pending') ? '⏳ 家长审核中' : '👨‍👩‍👧 提交家长'}</button><button class="btn small ghost" data-pass-school="${item.id}" style="margin:0 0 4px 0">✔ 家长验收</button>`}
            </div>
          </div>
          ${renderParentReviewBar(item)}
          ${renderQueueBox(item.id, false)}
          ${renderFbFold(item.feedback, 'AI 教官批改', item)}
        </div>`).join('')}
      </div>` : `<div class="card" style="background:#f8fafc;margin-bottom:16px">
        <div class="muted">💡 提示：家长在「家长管理后台」上传今天的钉钉作业截图后，这里会自动出现 <b>🏫 第一关：学校当天作业清单</b>（支持连拍正反面一键 AI 批改）。</div>
      </div>`;

    const planHtml = `${schoolCardHtml}
      <div class="card" style="border-top:4px solid #8b5cf6;margin-bottom:18px;${schoolAllDone ? '' : 'opacity:.72'}">
        <div class="row space">
          <h2 style="margin:0">🚀 第二关：每日固定拓展清单（每项 +${fmt(Points.val('extraHwItem'))} 分，不封顶做得多拿得多）</h2>
          ${schoolAllDone ? '<span class="pill green">🔓 已解锁</span>' : '<span class="pill red">🔒 请先完成上方全部学校作业</span>'}
        </div>
        <div class="muted" style="margin:6px 0 12px">${schoolAllDone ? '每项均可连拍多页后点「✅ 拍完了，一键审核」（科学点「⚡ 去练习」随机答 5 题自动完成）！' : '完成学校当天全部作业后，这里会自动解锁，完成后可再赚额外积分！'}</div>
        ${plan.extra.map((item, idx) => {
          const validAct = (item.action === 'oral' && item.subject !== 'math') ? '' : (item.action === 'repeat' && item.subject !== 'english') ? '' : (item.action || '');
          return `<div style="padding:12px;border-radius:10px;background:${item.done ? '#f0fdf4' : '#f8fafc'};border:1px solid ${item.done ? '#86efac' : 'var(--border)'};margin-bottom:8px">
          <div class="row space" style="flex-wrap:wrap">
            <div style="margin-bottom:4px">${item.done ? '✅' : '⬜'} ${tagFor(item.subject)} ${idx + 1}. ${esc(item.text)}</div>
            <div class="row" style="flex-wrap:wrap">
              ${validAct && schoolAllDone ? `<button class="btn small orange" data-go-act="${validAct}" data-go-sub="${esc(item.subject || '')}" style="margin:0 6px 4px 0">⚡ 去练习</button>` : ''}
              ${schoolAllDone && !item.done ? `${isDesktopCam
                ? `<button type="button" class="btn small green" style="margin:0 6px 4px 0" data-cam-extra="${item.id}">📸 摄像头拍一张</button>`
                : `<label class="btn small green" style="margin:0 6px 4px 0">📸 拍一张<input type="file" accept="image/*" capture="environment" class="hidden" data-photo-extra="${item.id}"></label>`}<label class="btn small ghost" style="margin:0 6px 4px 0">🖼️ ${isDesktopCam ? '本地选图' : '相册选图'}<input type="file" accept="image/*" multiple class="hidden" data-photo-extra="${item.id}"></label><button type="button" class="btn small orange" data-submit-parent-extra="${item.id}" style="margin:0 6px 4px 0">${(item.parentReview && item.parentReview.status === 'pending') ? '⏳ 家长审核中' : '👨‍👩‍👧 提交家长'}</button><button class="btn small ghost" data-pass-extra="${item.id}" style="margin:0 0 4px 0">✔ 验收领赏金</button>` : ''}
              ${item.done ? '<span class="pill green">已完成</span>' : ''}
            </div>
          </div>
          ${renderParentReviewBar(item)}
          ${renderQueueBox(item.id, true)}
          ${renderFbFold(item.feedback, 'AI 教官批改', item)}
        </div>`;
        }).join('') || '<div class="muted">今天没有额外课外拓展项</div>'}
      </div>`;

    v.innerHTML = `<h1>✏️ 每日作战作业</h1>
      <div class="card" style="margin-bottom:14px;padding:12px 14px">
        <div class="row space"><b>🗺️ 今日全图作业完成率：${camp.rate}%（${camp.doneCount}/${camp.totalCount} 步）</b><span class="pill ${camp.rate === 100 ? 'green' : 'orange'}">${camp.rate === 100 ? '✅ 全部通关' : '当前：' + camp.activeStep.num + ' ' + esc(camp.activeStep.name)}</span></div>
        <div class="progress" style="margin-top:8px"><div style="width:${camp.rate}%"></div></div>
      </div>
      ${prereqBlock ? `<div class="card" style="margin-bottom:16px;background:#fef2f2;border:2px solid #f87171">
        <div class="row space" style="gap:10px;flex-wrap:wrap">
          <div>
            <b style="font-size:16px;color:#b91c1c">🔒 请先完成上一步：【${prereqBlock.num} ${esc(prereqBlock.name)}】！</b>
            <div class="muted" style="font-size:13px;margin-top:4px">必须按地图顺序先完成战前签到与课本预复习，后面的学校作业、拓展作业与同步巩固才会解锁哦。</div>
          </div>
          <button type="button" class="btn orange" id="goPrereqBtn">🚀 立刻去做【${prereqBlock.num} ${esc(prereqBlock.name)}】</button>
        </div>
      </div>` : ''}
      <div style="${prereqBlock ? 'opacity:0.45;pointer-events:none;user-select:none;' : ''}">
      ${planHtml}
      <h2 id="hwSecSync">🎯 第三关：同步巩固（每科 ${Store.state.settings.perSubject} 题） ${syncUnlocked ? '<span class="pill green" style="font-size:12px">🔓 已解锁</span>' : '<span class="pill red" style="font-size:12px">🔒 需先完成上一关</span>'}</h2>
      ${!syncUnlocked && syncLockBy ? `<div class="card" style="background:#fef2f2;border:1.5px solid #f87171;margin-bottom:12px;padding:12px 14px">
        <div style="font-weight:bold;color:#b91c1c">🔒 暂未解锁：请先按顺序完成【${syncLockBy.num} ${esc(syncLockBy.name)}】，完成后自动解锁同步巩固！</div>
      </div>` : ''}
      <div style="${syncUnlocked ? '' : 'opacity:0.52;'}">
      <div class="card" style="background:#fffbeb;border-left:5px solid #f59e0b;margin-bottom:12px;padding:12px 14px">
        <div style="font-weight:bold;color:#b45309;margin-bottom:4px">🔒 作战规则：必须按顺序完成<b>【战前签到 → 课本预复习 → 学校作业 → 拓展作业】</b>，才能解锁同步巩固！</div>
        <div class="muted" style="font-size:13px">当前进度：${Course.enabledSubjects().map(sub => {
          const u = Course.currentUnit(sub), read = day.flags.lesson && day.flags.lesson[sub];
          return `<b>${subName(sub)}</b>《${esc(u.title)}》(${read ? '✅已预习' : '🔒需先预习'})`;
        }).join(' ｜ ')}</div>
      </div>
      <div class="sub"><b>规则：同步巩固完成率达到 95% 及以上额外发放达标赏金（+${fmt(Points.val('homeworkPass'))} 分，每科全对再 +${fmt(Points.val('perfectHomework'))} 分）；全部完成才算完成本步主线！</b></div>
      <div class="grid grid-2">${Course.enabledSubjects().map(sub => {
        const hw = day.homework[sub], u = Course.currentUnit(sub), read = day.flags.lesson && day.flags.lesson[sub];
        const canDo = syncUnlocked && read;
        return `<div class="card b-${sub}">
          <div class="row space">${subTag(sub)}${hw && hw.submitted ? `<span class="pill green">已完成（对 ${hw.correct}/${hw.total}）</span>` : (canDo ? '<span class="pill green">✅ 已解锁</span>' : '<span class="pill red">🔒 暂锁定</span>')}</div>
          <h3 style="margin-top:10px">${esc(u.title)}</h3>
          <div class="row" style="margin-top:8px;gap:8px">
            ${!read ? `<button type="button" class="btn small green" data-pre-sub="${sub}">📖 1. 先去预习（5题）</button>` : ''}
            <button class="btn ${canDo ? '' : 'ghost'}" onclick="startHomework('${sub}')">${canDo ? (hw && hw.submitted ? '再练一次（不计分）' : '✏️ 开始同步巩固') : (syncLockBy ? '🔒 先完成' + esc(syncLockBy.name) : '🔒 预习后解锁做题')}</button>
          </div></div>`;
      }).join('')}</div>
      <div class="card" style="margin-top:16px">
        <div class="row space"><b>同步巩固进度：${rate}%</b>${rate >= 95 ? '<span class="pill green">✅ 已达标（≥95%），赏金已发放！</span>' : '<span class="pill red">⚠ 未达 95%，做完所有科目即可达标领赏金</span>'}</div>
        <div class="progress" style="margin-top:8px"><div style="width:${rate}%"></div></div>
      </div>
      </div>
      </div>`;
    if ($('#goPrereqBtn')) $('#goPrereqBtn').onclick = () => {
      if (prereqBlock.id === 'checkin') go('home');
      else {
        const subs = Course.enabledSubjects();
        const nextUnprev = subs.find(sub => !(day.flags.lesson && day.flags.lesson[sub])) || subs[0];
        go('learn', nextUnprev);
      }
    };
    if (!prereqBlock && section) {
      const targetEl = section === 'sync' ? $('#hwSecSync') : (section === 'school' ? $('#hwSecSchool') : null);
      if (targetEl && targetEl.scrollIntoView) setTimeout(() => targetEl.scrollIntoView(true), 60);
    }

    // 连拍/多选照片先暂存到队列（不立刻审核），拍完所有页（如试卷正反面）后点「一键审核」统一送审！
    const stagePhotos = async (files, item) => {
      if (!files || !files.length) return;
      const cur = hwPhotoQueue[item.id] || (hwPhotoQueue[item.id] = []);
      const room = Math.max(0, 9 - cur.length);
      if (!room) { UI.toast('最多同时提交 9 张照片，请先点「✅ 拍完了，一键审核」'); return; }
      const arr = Array.from(files).slice(0, room);
      try {
        for (const f of arr) cur.push(await AIHelper.compressImage(f, 1200, 0.82));
        UI.toast('📸 已添加 ' + arr.length + ' 张（共 ' + cur.length + ' 张），拍完正反面后点「✅ 拍完了，一键审核」！');
        go('homework');
      } catch (err) {
        UI.toast('❌ 图片读取失败：' + err.message);
      }
    };
    const runBatchAudit = async (item, isExtra) => {
      const dataUrls = (hwPhotoQueue[item.id] || []).slice();
      if (!dataUrls.length) { UI.toast('请先拍至少 1 张照片再审核哦！'); return; }
      UI.modal(`<h3>🤖 AI 教官正在统一审核你的作业（共 ${dataUrls.length} 张照片）...</h3><div class="muted">正在合并检查正反面/全部页面并逐题核对，大约需要 6~12 秒，请稍等...</div>`);
      try {
        const sLabel = (C.semesters.up.subjects[item.subject] && subName(item.subject)) || item.subject || '综合';
        const fb = await AIHelper.checkHomeworkPhoto(item.text, sLabel, dataUrls, item.subject);
        hwLastAuditPhotos[item.id] = dataUrls.slice();
        item.feedback = fb;
        delete hwPhotoQueue[item.id];
        const mismatch = /照片不符|科目不符|内容不符|传错|不是.{0,6}作业|空白|未完成|未作答/.test(fb);
        const firstLine = String(fb || '').split(/\n/)[0] || '';
        const allRight = !mismatch && /全对|全部正确|完全正确/.test(firstLine);
        const hasErr = !mismatch && !allRight && /部分错误|错题|有[1-9一二两三四五]道|需要修改|漏题/.test(fb);
        item.verdict = mismatch ? 'mismatch' : (allRight ? 'all_right' : (hasErr ? 'needs_correction' : 'submitted'));
        item.updatedAt = Date.now();
        if (allRight) {
          item.done = true;
          if (isExtra) Points.extraTaskDone(Store.today(), item.id, item.text);
          else Points.checkSchoolPlan(Store.today());
          if (window.SoundFX) SoundFX.success();
        }
        Store.save();
        UI.close();
        UI.toast(mismatch ? '🚫 照片与本项作业不符，未通过！请重拍正确科目作业' : (allRight ? '🎉 太棒了！全部页面审核全对通过！' : '📝 全部页面批改完成，已收起评语（可点击展开查看）'));
        go('homework');
        setTimeout(() => Speech.speak(extractPraise(fb), 'zh-CN', 1.0, 'gti_radio'), 150);
      } catch (err) {
        UI.close();
        UI.toast('❌ ' + err.message);
      }
    };
    v.querySelectorAll('[data-photo-school]').forEach(inp => inp.onchange = e => {
      const it = plan.school.find(x => x.id === inp.dataset.photoSchool);
      if (it) stagePhotos(e.target.files, it);
      e.target.value = '';
    });
    v.querySelectorAll('[data-photo-extra]').forEach(inp => inp.onchange = e => {
      const it = plan.extra.find(x => x.id === inp.dataset.photoExtra);
      if (it) stagePhotos(e.target.files, it);
      e.target.value = '';
    });
    const stageDataUrl = (dataUrl, item) => {
      if (!dataUrl || !item) return;
      const cur = hwPhotoQueue[item.id] || (hwPhotoQueue[item.id] = []);
      if (cur.length >= 9) { UI.toast('最多同时提交 9 张照片，请先点「✅ 拍完了，一键审核」'); return; }
      cur.push(dataUrl);
      go('homework');
    };
    const compressForAppeal = (dataUrl) => new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        try {
          const maxSide = 1280;
          let w = img.width, h = img.height;
          if (w > maxSide || h > maxSide) {
            const r = maxSide / Math.max(w, h);
            w = Math.round(w * r); h = Math.round(h * r);
          }
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          let q = 0.78, out = c.toDataURL('image/jpeg', q);
          while (out.length > 88000 && q > 0.35) { q -= 0.08; out = c.toDataURL('image/jpeg', q); }
          resolve(out);
        } catch (e) { resolve(dataUrl); }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });

    const submitToParentReview = async (item, isExtra) => {
      if (!item) return;
      const fcode = Store.cloudDocCode ? Store.cloudDocCode() : Store.getFamilyCode();
      if (!fcode) { UI.toast('请先扫码绑定家庭，才能提交给家长端审核哦！'); return; }
      const rawPhotos = (hwPhotoQueue[item.id] && hwPhotoQueue[item.id].length)
        ? hwPhotoQueue[item.id].slice()
        : (hwLastAuditPhotos[item.id] ? hwLastAuditPhotos[item.id].slice() : []);
      if (!rawPhotos.length && !item.feedback) {
        UI.toast('请先拍至少 1 张作业照片，再点击「👨‍👩‍👧 提交家长」哦！');
        return;
      }
      UI.modal(`<h3>📤 正在提交给家长端审核…</h3><div class="muted">正在上传 ${rawPhotos.length} 张作业照片与 AI 批改记录，请稍候…</div>`);
      try {
        const appealId = Store.uid();
        const syncUrl = Store.cloudSyncUrl ? Store.cloudSyncUrl() : 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/cf-sync';
        let uploaded = 0;
        for (let i = 0; i < Math.min(9, rawPhotos.length); i++) {
          const small = await compressForAppeal(rawPhotos[i]);
          const r = await fetch(syncUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'appeal_photo', code: fcode, appealId, idx: uploaded, img: small })
          });
          if (r.ok) uploaded++;
        }
        item.parentReview = {
          status: 'pending',
          appealId,
          photoCount: uploaded,
          aiFeedback: item.feedback || '',
          submittedAt: Date.now(),
          parentNote: '',
          reviewedAt: 0,
          isExtra: !!isExtra
        };
        delete hwPhotoQueue[item.id];
        Store.save();
        UI.close();
        UI.toast('✅ 已发给家长端！家长审核通过后会立刻同步给你并记分');
        go('homework');
      } catch (err) {
        UI.close();
        UI.toast('❌ 提交失败：' + (err && err.message ? err.message : err));
      }
    };
    v.querySelectorAll('[data-submit-parent-school]').forEach(b => b.onclick = () => {
      const it = plan.school.find(x => x.id === b.dataset.submitParentSchool);
      submitToParentReview(it, false);
    });
    v.querySelectorAll('[data-submit-parent-extra]').forEach(b => b.onclick = () => {
      const it = plan.extra.find(x => x.id === b.dataset.submitParentExtra);
      submitToParentReview(it, true);
    });

    v.querySelectorAll('[data-cam-school]').forEach(b => b.onclick = () => {
      const item = plan.school.find(x => x.id === b.dataset.camSchool);
      if (item && window.QRScan && QRScan.capturePhoto) QRScan.capturePhoto(url => stageDataUrl(url, item), '电脑摄像头拍作业：' + item.text.slice(0, 16));
    });
    v.querySelectorAll('[data-cam-extra]').forEach(b => b.onclick = () => {
      const item = plan.extra.find(x => x.id === b.dataset.camExtra);
      if (item && window.QRScan && QRScan.capturePhoto) QRScan.capturePhoto(url => stageDataUrl(url, item), '电脑摄像头拍作业：' + item.text.slice(0, 16));
    });
    const rotateDataUrl90 = (dataUrl) => new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = img.height; c.height = img.width;
          const ctx = c.getContext('2d');
          ctx.translate(c.width / 2, c.height / 2);
          ctx.rotate(Math.PI / 2);
          ctx.drawImage(img, -img.width / 2, -img.height / 2);
          resolve(c.toDataURL('image/jpeg', 0.85));
        } catch (e) { resolve(dataUrl); }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
    v.querySelectorAll('[data-rot-q]').forEach(b => b.onclick = async () => {
      const q = hwPhotoQueue[b.dataset.rotQ];
      const qi = Number(b.dataset.rotQi);
      if (!q || !q[qi]) return;
      q[qi] = await rotateDataUrl90(q[qi]);
      go('homework');
    });
    v.querySelectorAll('[data-del-q]').forEach(b => b.onclick = () => {
      const id = b.dataset.delQ, qi = Number(b.dataset.delQi);
      if (hwPhotoQueue[id]) { hwPhotoQueue[id].splice(qi, 1); if (!hwPhotoQueue[id].length) delete hwPhotoQueue[id]; }
      go('homework');
    });
    v.querySelectorAll('[data-audit-id]').forEach(b => b.onclick = () => {
      const id = b.dataset.auditId, isEx = b.dataset.auditExtra === '1';
      const it = isEx ? plan.extra.find(x => x.id === id) : plan.school.find(x => x.id === id);
      if (it) runBatchAudit(it, isEx);
    });
    v.querySelectorAll('[data-pass-school]').forEach(b => b.onclick = () => {
      const it = plan.school.find(x => x.id === b.dataset.passSchool);
      if (!it) return;
      askPin(() => { it.done = true; it.verdict = 'parent_confirmed'; it.updatedAt = Date.now(); Store.save(); Points.checkSchoolPlan(Store.today()); go('homework'); });
    });
    v.querySelectorAll('[data-pass-extra]').forEach(b => b.onclick = () => {
      const it = plan.extra.find(x => x.id === b.dataset.passExtra);
      if (!it) return;
      askPin(() => { it.done = true; it.verdict = 'parent_confirmed'; it.updatedAt = Date.now(); Store.save(); Points.extraTaskDone(Store.today(), it.id, it.text); go('homework'); });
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
    v.querySelectorAll('[data-read-fb]').forEach(b => b.onclick = () => Speech.speak(b.dataset.readFb.replace(/[\n#]+/g, '。'), 'zh-CN', 1.0, 'gti_radio'));
    v.querySelectorAll('[data-maic-hw]').forEach(b => b.onclick = () => {
      const id = b.dataset.maicHw;
      const it = plan.school.find(x => x.id === id) || plan.extra.find(x => x.id === id);
      if (it && window.MAIC) MAIC.openHomeworkMistake(it.text, (C.semesters.up.subjects[it.subject] && subName(it.subject)) || '综合', it.feedback);
    });
  };
  window.startHomework = sub => {
    const camp = Points.campaignProgress();
    if (!camp.byId.sync || !camp.byId.sync.unlocked) {
      const lk = camp.byId.sync && camp.byId.sync.lockedBy;
      UI.toast('🔒 必须按顺序先完成【' + (lk ? (lk.num + ' ' + lk.name) : '前面关卡') + '】，才能解锁同步巩固！');
      return;
    }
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
    const modeName = { homework: '每日作战作业', preview: '课本预习闯关', practice: '靶场练习', exam: '实战考卷', mistake: '错题排雷', mapop: '战区拓展副本' }[session.mode] || '特训任务';
    v.innerHTML = `<div class="quiz-wrap">
      <div class="row space"><h2 style="margin:0">${esc(session.title)}</h2><div class="row"><span class="pill">${modeName}</span>${session.minutes ? '<span class="timer" id="timer"></span>' : ''}</div></div>
      <div class="dots">${session.questions.map((x, i) => `<div class="dot ${i === session.idx ? 'cur' : session.answers[x.id] !== undefined && session.answers[x.id] !== '' ? 'done' : ''}" data-i="${i}">${i + 1}</div>`).join('')}</div>
      <div class="q-card">
        <div class="q-head"><span>${subTag(q.subject)}${q.isOlympiad ? '<span class="pill orange" style="margin-left:4px">🧠 奥数思维</span>' : (q.isAhead ? '<span class="pill" style="margin-left:4px">🚀 超前侦察</span>' : '')}</span><span class="muted">第 ${session.idx + 1} / ${n} 题</span></div>
        ${q.hint ? `<div class="q-hint-box">${esc(q.hint)}</div>` : ''}
        ${q.passage ? `<div class="q-passage" style="background:#f8fafc;border-left:4px solid #2563eb;border-radius:10px;padding:12px 14px;margin-bottom:14px;font-size:15px;line-height:1.8;color:#1e293b;white-space:pre-wrap"><b>📖 阅读短文：</b>\n${esc(q.passage)}</div>` : ''}
        <div class="q-stem">${esc(q.q)}</div>
        ${q.isOlympiad ? `<div class="row" style="margin-bottom:14px"><button type="button" class="btn small purple" id="qChalkHint">💡 不会做？看教官黑板思路提示</button></div>` : (curWeapon().id === 'awm' && !Store.day().flags.awmHintUsed ? `<div class="row" style="margin-bottom:14px"><button type="button" class="btn small orange" id="qAwmHint">🎯 AWM 狙击提示（今日剩 1 次）</button></div>` : '')}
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
    if (q.listen) { const lg = q.listenLang || 'en-US'; $('#listenBtn').onclick = () => Speech.speak(q.listen, lg, 1.0); $('#listenSlow').onclick = () => Speech.speak(q.listen, lg, 0.55); }
    if ($('#qChalkHint')) $('#qChalkHint').onclick = () => UI.playChalkboard(q, true);
    if ($('#qAwmHint')) $('#qAwmHint').onclick = () => {
      Store.day().flags.awmHintUsed = true;
      Store.save();
      const raw = String(q.hint || q.e || '仔细读题，圈出题目里的关键词和已知条件，一步一步验算！');
      const tip = raw.replace(/答案[是为：:]\s*[^\s，。！；]+/g, '（自己算一算答案吧！）');
      UI.modal(`<h3>🎯 AWM 狙击提示镜 · 教官思路点拨</h3>
        <div class="card" style="background:#fefce8;border-color:#facc15;font-size:15px;line-height:1.7;margin:12px 0">${esc(tip)}</div>
        <div class="muted" style="font-size:12px">提示：今日 AWM 免费狙击点拨已使用（明天自动刷新），试着根据思路自己选出正确答案吧！</div>
        <div style="text-align:right;margin-top:14px"><button class="btn green" onclick="UI.close()">明白了，继续答题</button></div>`);
      const b = $('#qAwmHint'); if (b) b.remove();
    };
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
      const rate = Points.syncQuizRate();
      if (rate < 95) extraTip = `当前今日同步题完成率 ${rate}%（需 ≥95% 才发放今日同步题赏金，快去完成其他科目吧！）`;
    }
    if (s.mode === 'exam') {
      got = Points.examSubmitted(s.paperId, s.subject, score, s.title);
      scoreText = score + ' 分';
      if (score >= 80 && score <= 90) extraTip = '👏 认真作答已领努力奖 +' + fmt(Points.val('examEffort')) + ' 分！继续冲刺 91+ / 100 分赏金更高哦！';
      else if (score < 80) extraTip = '看看错题讲解，下次冲刺 80+ 拿努力奖、91+ 拿高额阶梯赏金！';
    }
    if (s.mode === 'mistake') {
      let fixedNow = 0;
      results.filter(r => r.ok).forEach(r => { Store.state.mistakes = Store.state.mistakes.filter(m => m.mid !== r.q.mid); got = Points.round2(got + Points.mistakeFixed()); fixedNow++; });
      if (fixedNow > 0 && Store.state.mistakes.length === 0) got = Points.round2(got + Points.checkMistakesCleared());
      else if (Store.state.mistakes.length === 0) Store.day().flags.mistakesCleared = true;
      Store.save();
    }
    if (s.mode === 'mapop') {
      if (s.markPreview && answered === qs.length) Points.lessonRead(s.subject);
      const passNeed = s.passScore || 80;
      if (score >= passNeed) {
        got = Points.mapMissionDone(s.missionKey, s.title, s.reward, true);
        if (window.SoundFX && SoundFX.extractWin) SoundFX.extractWin();
        extraTip = `🎉 战区副本通关成功（正确率 ${score}% ≥ ${passNeed}%）！`;
      } else {
        extraTip = `当前正确率 ${score}%（需 ≥${passNeed}% 通关拿赏金），点下方「🎬 看黑板动画讲解」弄懂后再战！`;
      }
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
          <div style="margin-top:6px;color:#cbd5e1">${s.mode === 'practice' ? '靶场练习模式不计赏金' : '本次获得 <b style="color:#ffb800">+' + fmt(got) + ' 积分（' + fmt(got) + '）</b>'}　用时 ${Math.max(1, Math.round((Date.now() - s.start) / 60000))} 分钟</div>
          ${extraTip ? `<div style="margin-top:6px;color:#fde047;font-size:13.5px">📌 ${extraTip}</div>` : ''}
        </div>
      </div>
      <div class="row space"><h2>📚 战后复盘与讲解</h2><div class="row"><button class="btn small ghost" id="onlyWrong">只看错题</button><button class="btn small" onclick="go('home')">返回指挥部</button></div></div>
      <div id="reviewList">${results.map((r, i) => `
        <div class="review-item ${r.ok ? '' : 'bad'}" data-ok="${r.ok}">
          <div class="row space"><b>${i + 1}. ${r.ok ? '✅ 命中' : '❌ 脱靶'}</b>${subTag(r.q.subject)}</div>
          ${r.q.passage ? `<div style="margin:6px 0;padding:8px 10px;border-radius:8px;background:#f8fafc;border-left:3px solid #2563eb;font-size:13px;line-height:1.6;color:#334155;white-space:pre-wrap">📖 ${esc(r.q.passage)}</div>` : ''}
          <div style="margin:8px 0;font-size:17px;white-space:pre-wrap">${esc(r.q.q)}${r.q.listen ? '　（听力原文：' + esc(r.q.listen) + '）' : ''}</div>
          <div>你的答案：<b style="color:${r.ok ? 'var(--green)' : 'var(--red)'}">${esc(r.ans === undefined || r.ans === '' ? '（未作答）' : r.ans)}</b>　正确答案：<b style="color:var(--green)">${esc(QB.answerText(r.q))}</b></div>
          <div class="explain">💡 讲解：${esc(r.q.e)}</div>
          <div class="row" style="margin-top:8px"><button class="btn small purple" data-chalk="${i}">🎬 召唤小队互动课堂</button><button class="btn small ghost" data-say="${i}">🔊 听教官讲</button>${r.q.tts ? `<button class="btn small ghost" data-en="${i}">🔤 读英语</button>` : ''}${!r.ok ? `<button class="btn small ghost" data-override="${i}" style="color:#d97706">🛠️ 判错了？家长改判</button>` : ''}</div>
        </div>`).join('')}</div></div>`;
    v.querySelectorAll('[data-chalk]').forEach(b => b.onclick = () => UI.playChalkboard(results[b.dataset.chalk].q));
    v.querySelectorAll('[data-say]').forEach(b => b.onclick = () => { const r = results[b.dataset.say]; Speech.speak(`正确答案是：${QB.answerText(r.q)}。${r.q.e}`.replace(/[×]/g, '乘').replace(/÷/g, '除以').replace(/−/g, '减').replace(/\n/g, '。'), 'zh-CN'); });
    v.querySelectorAll('[data-en]').forEach(b => b.onclick = () => Speech.speak(results[b.dataset.en].q.tts, 'en-US'));
    v.querySelectorAll('[data-override]').forEach(b => b.onclick = () => {
      const r = results[Number(b.dataset.override)];
      parentOverrideCorrect({
        subject: r.q.subject || '',
        question: r.q.q || '',
        childAns: r.ans === undefined ? '' : String(r.ans),
        expected: String(QB.answerText(r.q) || ''),
        source: 'quiz_review',
        onDone: () => {
          b.disabled = true;
          b.textContent = '✅ 家长已改判为对';
        }
      });
    });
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
      <div class="sub">每张卷 ${st.examSize} 题，限时 ${st.examMinutes} 分钟，满分 100 分。<b>仅首次作答计分：≤90 分为 0 分；91~99 分每超 90 分 1 分奖 ${fmt(step)} 分（如 95 分=${fmt(5 * step)} 分，99 分=${fmt(9 * step)} 分）；100 分再额外奖 ${fmt(perf)} 分（共 ${fmt(10 * step + perf)} 分）！</b></div>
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
    const curList = QB.englishRepeatItems(u.id, repeatState.filter);
    if (!curList.length) { repeatState.filter = 'all'; repeatState.orderKey = ''; return go('repeat'); }
    const oKey = u.id + '|' + repeatState.filter;
    if (repeatState.orderKey !== oKey || !repeatState.list.length) {
      repeatState.orderKey = oKey;
      // 以当前单元为主，适当混入以前已学单元的单词/句子温故防遗忘（约占 20%-25%，2~5 项）
      let reviewItems = [];
      if (repeatState.unitIdx > 0) {
        const curTexts = new Set(curList.map(x => String(x.text || '').toLowerCase()));
        const prevPool = [];
        for (let pi = 0; pi < repeatState.unitIdx; pi++) {
          const pu = subj.units[pi];
          const shortTag = (pu.title || ('U' + (pi + 1))).split(/\s+/)[0] || ('Unit ' + (pi + 1));
          QB.englishRepeatItems(pu.id, repeatState.filter).forEach(it => {
            const k = String(it.text || '').toLowerCase();
            if (!curTexts.has(k)) {
              curTexts.add(k);
              prevPool.push(Object.assign({}, it, { isReview: true, unitTag: shortTag }));
            }
          });
        }
        const revCount = Math.min(prevPool.length, Math.max(2, Math.min(5, Math.round(curList.length * 0.25))));
        reviewItems = shuffle(prevPool).slice(0, revCount);
      }
      repeatState.reviewCount = reviewItems.length;
      repeatState.list = shuffle(curList.concat(reviewItems));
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
    const revBadge = repeatState.reviewCount ? ` · 含 ${repeatState.reviewCount} 项温故` : '';
    v.innerHTML = `<div class="rep-shell">
      <div class="rep-top-bar">
        <select id="unitSel">${subj.units.map((x, i) => `<option value="${i}" ${i === repeatState.unitIdx ? 'selected' : ''}>${esc(x.title)}${i === cur ? '（当前）' : ''}</option>`).join('')}</select>
        <button type="button" class="btn small ghost" id="reshuffleRepeat" style="height:38px;white-space:nowrap">🔀 随机</button>
      </div>
      <div class="rep-seg">
        <button type="button" class="${repeatState.filter === 'all' ? 'on' : ''}" data-flt="all">全部 ${wordCount + sentCount}</button>
        <button type="button" class="${repeatState.filter === 'word' ? 'on' : ''}" data-flt="word">单词 ${wordCount}</button>
        <button type="button" class="${repeatState.filter === 'sentence' ? 'on' : ''}" data-flt="sentence">句子 ${sentCount}</button>
      </div>
      <div class="rep-card">
        <div class="rep-meta">
          <span><span class="pill ${item.kind === 'word' ? 'green' : 'orange'}">${item.kind === 'word' ? '🔤 单词' : '💬 句子'}</span>${item.isReview ? ` <span class="pill" style="background:#eef2ff;color:#4338ca;border:1px solid #c7d2fe">🔁 温故·${esc(item.unitTag)}</span>` : ''}${doneMap[item.text] ? ' <span class="pill green">✅ 已得分</span>' : ''}</span>
          <span>第 <b>${repeatState.i + 1}</b> / ${list.length}${revBadge} · 今日 ${fmt(Points.todayPoints('repeat'))} 分</span>
        </div>
        <div class="rep-word-box">
          <div class="rep-word-txt ${item.kind === 'word' ? '' : 'sent'}" id="sentBox">${esc(item.text)}</div>
          <div class="rep-word-cn">${esc(item.cn)}</div>
        </div>
        <div class="rep-play-grid">
          <button type="button" class="btn green" id="playN">🔊 听原音</button>
          <button type="button" class="btn ghost" id="playS">🐢 慢速</button>
          <button type="button" class="btn ghost" id="accentBtn" title="切换标准美音/英音">${Speech.getAccent() === 'uk' ? '🇬🇧 英音' : '🇺🇸 美音'}</button>
        </div>
        <div class="rep-dict-row">
          <input type="text" id="dictateIn" lang="en" autocomplete="off" autocorrect="off" autocapitalize="off" placeholder="点此用键盘 🎙 读出英文评测">
          <button type="button" class="btn small green" id="dictateBtn" style="height:38px;white-space:nowrap">✅ 测发音</button>
          ${Speech.canRecord ? `<button type="button" class="btn small orange" id="recBtn" style="height:38px;white-space:nowrap">🎙 录音</button><button type="button" class="btn small ghost ${repeatState.audioUrl ? '' : 'hidden'}" id="playMine" style="height:38px">▶️</button>` : ''}
        </div>
        <div id="repeatResult" style="text-align:center;font-size:12.5px;color:#64748b;min-height:18px">先听原音再跟读，点下方评分或听写自动领赏金</div>
        <div id="parentScore" class="rep-score-grid">
          <button type="button" class="rep-score-btn" data-ps="95">🌟 很准<small>+0.05 分</small></button>
          <button type="button" class="rep-score-btn" data-ps="80">👍 基本对<small>+0.03 分</small></button>
          <button type="button" class="rep-score-btn" data-ps="65">💪 再练练<small>+0.01 分</small></button>
        </div>
        <div class="rep-nav-grid">
          <button type="button" class="btn ghost" id="prevS">⬅ 上一个</button>
          <button type="button" class="btn orange" id="nextS">下一个 ➡</button>
        </div>
      </div>
      <details style="margin-top:4px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:8px 12px">
        <summary style="cursor:pointer;font-size:12.5px;font-weight:700;color:#475569;user-select:none">📋 展开本单元全部 ${list.length} 项快速点选</summary>
        <div class="row" style="gap:6px;margin-top:8px">${list.map((x, idx) => `<button class="btn small ${idx === repeatState.i ? '' : 'ghost'}" data-jump="${idx}" style="${doneMap[x.text] && idx !== repeatState.i ? 'border:1px solid var(--green);color:var(--green)' : ''}">${doneMap[x.text] ? '✅ ' : (x.kind === 'word' ? '🔤 ' : '💬 ')}${esc(x.text.length > 18 ? x.text.slice(0, 16) + '…' : x.text)}</button>`).join('')}</div>
      </details>
    </div>`;
    $('#unitSel').onchange = e => { repeatState = { unitIdx: Number(e.target.value), filter: repeatState.filter, i: 0, audioUrl: null, orderKey: '', list: [], reviewCount: 0 }; go('repeat'); };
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
        <div>${acc >= 90 ? '发音标准，精准传令！🌟' : acc >= 75 ? '很不错，再读一遍冲 90%！' : acc >= 60 ? '加油，再听一遍原音跟读～' : '再听一遍原音，慢慢读～'}${pts ? '　<b>+' + fmt(pts) + '</b>' : ''}</div>`;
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
      <div class="sub">60 秒连射口算（加减乘除）。答对 <b>5 / 10 / 15 题</b>分别奖 0.05 分 / 0.10 分 / 0.15 分，打破个人纪录再 +${fmt(Points.val('oralRecord'))} 分。最高纪录：<b>${Store.state.oral.best || 0}</b> 题</div>
      <div class="card" style="text-align:center;max-width:600px;margin:0 auto"><button class="btn big orange" id="oralStart">🔥 开始连射挑战！</button></div>`;
    $('#oralStart').onclick = () => {
      let ok = 0, wrong = 0, q = BANK.mathOral(); const end = Date.now() + 60000;
      const card = v.querySelector('.card');
      const draw = () => {
        card.innerHTML = `<div class="row space"><span class="timer" id="oralT">⏱ 60</span><span>🎯 命中 ${ok}　❌ 脱靶 ${wrong}</span></div>
          <div style="font-size:56px;margin:26px 0;font-weight:bold">${q.q} = ?</div>
          <div class="row" style="justify-content:center;gap:10px;max-width:340px;margin:0 auto">
            <input class="q-input" id="oralIn" type="number" inputmode="numeric" pattern="[0-9]*" style="text-align:center;flex:1;max-width:200px" autocomplete="off" placeholder="输入得数">
            <button type="button" class="btn green" id="oralSubmit" style="height:48px;padding:0 20px">✅ 下一题</button>
          </div>
          <div class="muted" style="margin-top:8px">输入数字后按回车或点【✅ 下一题】</div>`;
        const inp = $('#oralIn'); inp.focus();
        const checkAndNext = () => {
          if (inp.value.trim() === '') return;
          if (Number(inp.value) === q.a) { ok++; if (window.SoundFX) SoundFX.success(); } else wrong++;
          q = BANK.mathOral(); draw();
        };
        inp.onkeydown = e => { if (e.key === 'Enter') checkAndNext(); };
        $('#oralSubmit').onclick = checkAndNext;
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
          card.innerHTML = `<h2>⏱ 时间到！</h2><div style="font-size:48px;font-weight:bold;color:var(--cf-gold)">命中 ${ok} 题</div><div class="muted">脱靶 ${wrong} 题　获得 ${fmt(got)} 分 赏金　最高纪录 ${Store.state.oral.best} 题</div><button class="btn" style="margin-top:20px" onclick="go('oral')">再来一局</button>`;
          refreshSide();
        }
      }, 250);
    };
  };

  /* ================= 家长一键改判为对 + 上报云端纠错库 ================= */
  function parentOverrideCorrect(info) {
    const needPin = String((Store.state.settings && Store.state.settings.parentPin) || '1234');
    const pin = prompt('🛠️ 家长改判确认：请输入家长密码（默认 1234）以将此题改判为正确、移出错题本并上报云端纠错库：', '');
    if (pin === null) return;
    if (String(pin).trim() !== needPin) return UI.toast('❌ 家长密码不对，未改判');
    const note = prompt('（可选）简单写一句正确原因（如“红旗向东飘应为西风”），直接点确定可跳过：', '') || '';
    // 1. 若在错题排雷本中，立刻移出
    if (info.mid) {
      Store.state.mistakes = Store.state.mistakes.filter(m => m.mid !== info.mid);
    } else if (info.question) {
      Store.state.mistakes = Store.state.mistakes.filter(m => m.q !== info.question);
    }
    if (Store.state.mistakes.length === 0) Store.day().flags.mistakesCleared = true;
    Store.save();
    // 2. 补发积分与能量球
    Points.award('mistakeFix', Points.val('mistakeFix'), '家长改判纠错补分');
    // 3. 静默上报腾讯云 _feedback_log 纠错库，持续优化题库与 AI 批改准确率
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', 'https://xiaozhushou-d0g1s4hkm6957151d-1461930884.ap-shanghai.app.tcloudbase.com/cf-sync', true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.send(JSON.stringify({
        action: 'feedback_save',
        item: {
          familyCode: Store.getFamilyCode() || 'local',
          subject: info.subject || '',
          question: info.question || '',
          childAns: info.childAns || '',
          expected: info.expected || '',
          source: info.source || 'mistakes',
          note: note
        }
      }));
    } catch (e) {}
    UI.toast('✅ 已改判为对（移出错题并补分+能量球），并已上报云端纠错库！', 'points');
    if (info.onDone) info.onDone();
  }

  /* ================= 错题排雷本 ================= */
  routes.mistakes = v => {
    const list = Store.state.mistakes;
    v.innerHTML = `<h1>💣 错题排雷本</h1>
      <div class="sub">做错的题会自动收录。重做答对即成功排雷并移出，每题 +${fmt(Points.val('mistakeFix'))} 分（不封顶），全部清零再奖 +${fmt(Points.val('mistakeClear'))} 分！</div>
      ${list.length ? `<div class="row" style="margin-bottom:14px">${Course.enabledSubjects().map(s => { const n = list.filter(m => m.subject === s).length; return n ? `<button class="btn" data-redo="${s}">清除${subName(s)}错题（${n}）</button>` : ''; }).join('')}<button class="btn green" data-redo="all">一键全量排雷（共 ${list.length} 题）</button></div>
      ${list.map((m, mi) => `<div class="review-item bad"><div class="row space">${subTag(m.subject)}<div class="row"><button class="btn small purple" data-maic-m="${mi}">🎬 小队讲这题</button><button class="btn small ghost" data-fix-m="${mi}" style="color:#d97706">🛠️ 判错了？家长改判</button><span class="muted">${m.date}</span></div></div>
        <div style="margin:8px 0;white-space:pre-wrap">${esc(m.q)}</div><div class="muted">当时的答案：${esc(m.wrongAns === undefined || m.wrongAns === '' ? '未作答' : m.wrongAns)}</div></div>`).join('')}`
      : '<div class="card" style="text-align:center;font-size:20px">🎉 战场已清空，没有任何错题地雷！</div>'}`;
    v.querySelectorAll('[data-maic-m]').forEach(b => b.onclick = () => UI.playChalkboard(list[Number(b.dataset.maicM)], false));
    v.querySelectorAll('[data-fix-m]').forEach(b => b.onclick = () => {
      const m = list[Number(b.dataset.fixM)];
      if (!m) return;
      parentOverrideCorrect({
        mid: m.mid,
        subject: m.subject || '',
        question: m.q || '',
        childAns: m.wrongAns === undefined ? '' : String(m.wrongAns),
        expected: String(QB.answerText(m) || ''),
        source: 'mistakes_book',
        onDone: () => go('mistakes')
      });
    });
    v.querySelectorAll('[data-redo]').forEach(b => b.onclick = () => {
      const s = b.dataset.redo;
      const qs = list.filter(m => s === 'all' || m.subject === s).map(m => Object.assign({}, m, { id: Store.uid(), o: m.o ? shuffle(m.o) : m.o }));
      startQuiz({ mode: 'mistake', subject: s === 'all' ? qs[0].subject : s, title: '错题排雷行动', questions: qs });
    });
  };

  routes.monopoly = v => {
    if (window.WeekendMonopoly) WeekendMonopoly.render(v);
    else v.innerHTML = '<div class="card">周末大富翁副本加载中…</div>';
  };

  routes.dictation = v => {
    if (window.AudioStudy) AudioStudy.renderDictation(v);
    else v.innerHTML = '<div class="card">AI 自动报听写模块加载中…</div>';
  };

  routes.bedtime = v => {
    if (window.AudioStudy) AudioStudy.renderBedtime(v);
    else v.innerHTML = '<div class="card">睡前磨耳朵模块加载中…</div>';
  };

  /* ================= 赏金与军衔（积分中心） ================= */
  routes.points = v => {
    Points.checkBadges();
    const s = Store.state, lv = Points.level(), R = Points.RULES;
    const ruleRows = Object.keys(R).filter(k => !['parent', 'redeem'].includes(k)).map(k => {
      const r = R[k];
      const pts = r.tiers
        ? r.tiers.map(t => (k === 'streak' ? t[0] + '天' : k === 'oral' ? t[0] + '题' : t[0] + '%') + '→' + fmt(t[1])).join('，')
        : (k.endsWith('Cap') ? (Points.val(k) >= 50 ? '不封顶' : '每日上限 ' + fmt(Points.val(k))) : '+' + fmt(Points.val(k)));
      return `<tr><td><b>${r.name}</b></td><td style="color:#ea580c;font-weight:bold">${pts}</td><td class="muted">${r.desc}</td></tr>`;
    }).join('');
    v.innerHTML = `<h1>💰 积分与军衔</h1>
      <div class="grid grid-3">
        <div class="card stat"><div class="num">${fmt(s.points.balance)} 分</div><div class="lbl">可用积分</div></div>
        <div class="card stat"><div class="num">${fmt(lv.seasonPts)} 分</div><div class="lbl">本学期战功（新学期清零，积分不清零）</div></div>
        <div class="card stat"><div class="num" style="font-size:22px;line-height:42px">${lv.name}</div><div class="lbl">当前特战军衔</div></div>
      </div>
      <h2>💵 积分兑换商城（兑换奖励需家长密码）</h2>
      <div class="grid grid-4">${s.rewards.map(r => `<div class="card"><h3>${esc(r.name)}</h3><div class="row space"><b style="color:var(--cf-gold)">${fmt(r.cost)} 积分</b><button class="btn small" data-rw="${r.id}" ${s.points.balance < r.cost ? 'disabled' : ''}>兑换</button></div></div>`).join('')}
        <div class="card custom-redeem-card">
          <h3>✏️ 自定义任意积分兑换</h3>
          <div class="muted" style="font-size:12px;margin-bottom:8px">一次换完不用反复点 · 当前可用 <b>${fmt(s.points.balance)}</b> 积分</div>
          <div class="custom-redeem-row">
            <input type="number" id="customRedeemVal" min="0.01" max="${fmt(s.points.balance)}" step="0.01" inputmode="decimal" placeholder="输入积分如 25">
            <button class="btn ghost small" id="customRedeemAll" ${s.points.balance <= 0 ? 'disabled' : ''}>全部</button>
            <button class="btn small" id="customRedeemBtn" ${s.points.balance <= 0 ? 'disabled' : ''}>兑换</button>
          </div>
        </div>
      </div>
      <h2>🎖️ 特战勋章墙 <span class="muted" style="font-size:13px;font-weight:normal">（已点亮 ${Points.BADGES.filter(b => !!s.badges[b.id]).length}/${Points.BADGES.length} · 点击勋章查看达成条件）</span></h2>
      <div class="card">
        <div class="badge-tabs" id="badgeFilterTabs">
          <button type="button" class="badge-tab active" data-bf="all">全部 (${Points.BADGES.length})</button>
          <button type="button" class="badge-tab" data-bf="done">已点亮 (${Points.BADGES.filter(b => !!s.badges[b.id]).length})</button>
          <button type="button" class="badge-tab" data-bf="lock">未解锁 (${Points.BADGES.filter(b => !s.badges[b.id]).length})</button>
        </div>
        <div class="badge-wall" id="badgeWallGrid">${Points.BADGES.map(b => {
          const done = !!s.badges[b.id];
          const pg = b.progress ? b.progress(s) : null;
          const pct = pg ? Math.max(0, Math.min(100, Math.round((Math.min(pg.cur, pg.target) / (pg.target || 1)) * 100))) : 0;
          const pgTxt = pg ? (Math.min(pg.cur, pg.target) + '/' + pg.target + pg.unit) : '未解锁';
          return `<div class="badge-cell" data-bstate="${done ? 'done' : 'lock'}">
            <div class="badge ${done ? '' : 'locked'}" data-badge="${b.id}" title="${esc(b.desc || '')}">
              <div class="badge-ring"><span class="ico">${b.ico}</span></div>
              <div class="bname">${b.name}</div>
              ${done
                ? '<div class="badge-date">' + s.badges[b.id] + '</div>'
                : '<div style="width:100%"><div class="badge-bar"><div class="badge-bar-fill" style="width:' + pct + '%"></div></div><div class="badge-prog">' + pgTxt + '</div></div>'}
            </div>
          </div>`;
        }).join('')}</div>
      </div>
      <h2>📏 积分获取规则（约 1.00 分/天）</h2><table><tr><th>项目</th><th>赏金</th><th>说明</th></tr>${ruleRows}</table>
      <h2>🎖️ 本学期军衔晋升表（新学期自动从零号列兵重新开始）</h2><div class="card">${Points.LEVELS.map(l => `<span class="pill" style="margin:3px">${l[1]}：${l[0]} 分</span>`).join('')}</div>
      <h2>🔫 三角洲军械库（战功自动解锁 · 点击装备主武器）</h2>
      <div class="armory-grid" id="armoryGrid">${(() => {
        const eq = curWeapon().id;
        return ARMORY.map(g => {
          const unlocked = isWeaponUnlocked(g);
          return `<div class="gun-card ${unlocked ? (eq === g.id ? 'equipped' : 'clickable') : 'locked'}" data-gun="${g.id}" data-unlocked="${unlocked ? 1 : 0}">
            <img src="${g.img}" alt="${esc(g.name)}">
            <div class="gun-card-body">
              <div class="gun-name">${eq === g.id ? '✅ 已装备 · ' : (unlocked ? '🔓 ' : '🔒 ')}${esc(g.name)}</div>
              <div class="gun-meta">${esc(g.desc)}</div>
            </div></div>`;
        }).join('');
      })()}</div>
      <h2>🧾 赏金明细（最近 100 条）</h2>
      <table><tr><th>日期</th><th>项目</th><th>积分（元）</th></tr>${s.points.log.slice(0, 100).map(l => `<tr><td>${l.date}</td><td>${esc(l.note)}</td><td style="font-weight:bold;color:${l.pts > 0 ? 'var(--green)' : 'var(--red)'}">${l.pts > 0 ? '+' : ''}${fmt(l.pts)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">还没有赏金记录</td></tr>'}</table>
      ${(window.AndroidBridge && AndroidBridge.isUnifiedApp && AndroidBridge.isUnifiedApp()) ? `<div style="text-align:center;margin:22px 0 8px"><button type="button" class="btn ghost small" id="switchParentBtn" style="font-size:12px;opacity:.72">🔒 家长入口（切换至家长端）</button></div>` : ''}`;
    v.querySelectorAll('[data-gun]').forEach(el => el.onclick = () => {
      if (el.dataset.unlocked !== '1') return UI.toast('🔒 战功达到要求后自动解锁这把武器！');
      Store.state.profile.weapon = el.dataset.gun; Store.save();
      if (window.SoundFX) SoundFX.success();
      UI.toast('🔫 已装备主武器：' + curWeapon().name);
      go('points');
    });
    v.querySelectorAll('[data-rw]').forEach(b => b.onclick = () => {
      const r = s.rewards.find(x => x.id === b.dataset.rw);
      if (!r) return;
      askPin(() => { if (Points.redeem(r)) { UI.toast('💵 兑换成功：' + r.name); go('points'); } }, '即将兑换：<b>' + esc(r.name) + '</b>（扣除 <b>' + fmt(r.cost) + '</b> 积分）');
    });
    const cIn = $('#customRedeemVal'), cAll = $('#customRedeemAll'), cBtn = $('#customRedeemBtn');
    if (cAll && cIn) {
      cAll.onclick = () => {
        const bal = Points.round2(s.points.balance || 0);
        if (bal <= 0) return UI.toast('当前没有可用积分哦');
        cIn.value = fmt(bal);
      };
    }
    if (cBtn && cIn) {
      const doCustomRedeem = () => {
        const amt = Points.round2(parseFloat(cIn.value));
        const bal = Points.round2(s.points.balance || 0);
        if (!amt || isNaN(amt) || amt <= 0) return UI.toast('请输入大于 0 的兑换积分数字');
        if (amt > bal) return UI.toast('可用积分不足，当前最多可兑换 ' + fmt(bal) + ' 积分');
        const rw = { id: 'custom_' + Date.now(), name: '兑换 ¥' + fmt(amt) + ' 零花钱', cost: amt };
        askPin(() => {
          if (Points.redeem(rw)) { UI.toast('💵 兑换成功：' + rw.name); go('points'); }
          else { UI.toast('可用积分不足，请刷新后重试'); }
        }, '即将自定义兑换：<b>' + esc(rw.name) + '</b>（扣除 <b>' + fmt(amt) + '</b> 积分）');
      };
      cBtn.onclick = doCustomRedeem;
      cIn.onkeydown = e => { if (e.key === 'Enter') doCustomRedeem(); };
    }
    v.querySelectorAll('[data-bf]').forEach(tab => tab.onclick = () => {
      const f = tab.dataset.bf;
      v.querySelectorAll('[data-bf]').forEach(x => x.classList.toggle('active', x === tab));
      v.querySelectorAll('.badge-cell').forEach(cell => {
        cell.style.display = (f === 'all' || cell.dataset.bstate === f) ? '' : 'none';
      });
    });
    v.querySelectorAll('[data-badge]').forEach(el => el.onclick = () => {
      const b = Points.BADGES.find(x => x.id === el.dataset.badge);
      if (!b) return;
      const doneDate = s.badges[b.id];
      const pg = b.progress ? b.progress(s) : { cur: doneDate ? 1 : 0, target: 1, unit: '次' };
      const curVal = doneDate ? Math.max(pg.cur, pg.target) : pg.cur;
      const pct = Math.max(0, Math.min(100, Math.round((curVal / (pg.target || 1)) * 100)));
      const left = Points.round2(Math.max(0, pg.target - pg.cur));
      UI.modal(`
        <div style="text-align:center;margin-bottom:10px">
          <div style="font-size:48px;line-height:1.2">${b.ico}</div>
          <h3 style="margin:6px 0 4px">${esc(b.name)}</h3>
          <span class="pill" style="background:${doneDate ? 'rgba(34,197,94,.16);color:#16a34a' : 'rgba(148,163,184,.18);color:#64748b'}">${doneDate ? '✅ 已于 ' + doneDate + ' 点亮' : '🔒 尚未解锁'}</span>
        </div>
        <div style="background:var(--inset);border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:12px">
          <div style="font-size:13px;color:var(--muted);margin-bottom:4px">🎯 达成条件</div>
          <div style="font-size:15px;font-weight:700;line-height:1.5">${esc(b.desc || '完成对应学习挑战即可点亮')}</div>
        </div>
        <div style="margin-bottom:14px">
          <div class="row space" style="font-size:13px;margin-bottom:6px">
            <span>📊 当前进度：<b>${curVal} / ${pg.target} ${pg.unit}</b></span>
            <span style="color:${doneDate ? '#16a34a' : '#ea580c'};font-weight:700">${doneDate ? '已完成 100%' : '还差 ' + left + ' ' + pg.unit}</span>
          </div>
          <div style="height:10px;border-radius:999px;background:var(--inset);overflow:hidden;border:1px solid var(--border)">
            <div style="height:100%;width:${pct}%;background:${doneDate ? 'linear-gradient(90deg,#22c55e,#16a34a)' : 'linear-gradient(90deg,#f59e0b,#ea580c)'};border-radius:999px"></div>
          </div>
        </div>
        <div style="text-align:right"><button class="btn" onclick="UI.close()">知道了</button></div>
      `);
    });
    const spBtn = $('#switchParentBtn');
    if (spBtn) {
      spBtn.onclick = () => {
        if (!Store.hasPin()) {
          AndroidBridge.openRole('parent');
          return;
        }
        askPin(() => { AndroidBridge.openRole('parent'); }, '输入家长密码后将切换至<b>家长指挥官</b>');
      };
    }
  };

  function askPin(ok, summary) {
    if (!Store.hasPin()) {
      UI.modal(`<h3>🔒 尚未设置家长密码</h3><p class="muted">为保证安全，请家长打开独立的<b>【家长管理后台】</b>设置专属密码后，再进行赏金兑换。</p><div style="text-align:right;margin-top:16px"><button class="btn" onclick="UI.close()">知道了</button></div>`);
      return;
    }
    UI.modal(`<h3>🔒 家长兑换确认</h3>${summary ? '<div style="margin-bottom:10px;padding:8px 10px;border-radius:8px;background:var(--inset);font-size:14px">' + summary + '</div>' : ''}<div class="muted" style="margin-bottom:10px">请由家长输入专属密码确认兑换（连错 3 次将锁定 5 分钟）</div>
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
})();
