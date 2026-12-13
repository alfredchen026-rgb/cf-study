/* 出题引擎 + 教材进度计算 */
(function () {
  const C = window.CURRICULUM;
  const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  /* ---------------- 教材进度（支持小学 1~6 年级全阶段） ---------------- */
  const GRADE_NAMES = { 1: '一年级', 2: '二年级', 3: '三年级', 4: '四年级', 5: '五年级', 6: '六年级' };
  const Course = {
    grade() {
      const g = Number(Store.state.profile && Store.state.profile.grade) || 3;
      return (C.grades && C.grades[g]) ? g : 3;
    },
    gradeLabel() { return GRADE_NAMES[Course.grade()] || '三年级'; },
    gradeObj() { return (C.grades && C.grades[Course.grade()]) || { grade: 3, semesters: C.semesters }; },
    semesterKey() {
      const s = Store.state.settings;
      if (s.semester === 'up' || s.semester === 'down') return s.semester;
      return Store.today() >= s.downStart ? 'down' : 'up';
    },
    semesterId() {
      const s = Store.state.settings, k = Course.semesterKey();
      return 'g' + Course.grade() + '-' + k + '-' + (k === 'up' ? s.upStart : s.downStart);
    },
    semester() { return Course.gradeObj().semesters[Course.semesterKey()]; },
    subject(sub) { return Course.semester().subjects[sub]; },
    enabledSubjects() { return C.subjectOrder.filter(s => Store.state.settings.subjectsOn[s] !== false); },
    weekNo() {
      const s = Store.state.settings;
      const start = new Date((Course.semesterKey() === 'up' ? s.upStart : s.downStart) + 'T00:00:00');
      const diff = Math.floor((new Date(Store.today() + 'T00:00:00') - start) / 86400000);
      return Math.max(1, Math.floor(diff / 7) + 1);
    },
    unitOverrideKey(sub) { return 'g' + Course.grade() + '-' + Course.semesterKey() + '-' + sub; },
    /** 当前单元序号：家长手动指定优先，否则按开学周数和每单元周数推算 */
    unitIndex(sub) {
      const ovMap = Store.state.settings.unitOverride || {};
      const key = Course.unitOverrideKey(sub);
      const ov = ovMap[key] !== undefined ? ovMap[key] : (Course.grade() === 3 ? ovMap[Course.semesterKey() + '-' + sub] : undefined);
      const units = Course.subject(sub).units;
      if (ov !== undefined && ov !== null && ov !== '') return Math.min(units.length - 1, Math.max(0, Number(ov)));
      let w = Course.weekNo(), acc = 0;
      for (let i = 0; i < units.length; i++) { acc += units[i].weeks || 2; if (w <= acc) return i; }
      return units.length - 1;
    },
    currentUnit(sub) { return Course.subject(sub).units[Course.unitIndex(sub)]; },
    findUnit(unitId) {
      const allG = C.grades ? Object.values(C.grades) : [{ semesters: C.semesters }];
      for (const gObj of allG) for (const sk of Object.keys(gObj.semesters)) for (const sub of C.subjectOrder) {
        const u = gObj.semesters[sk].subjects[sub].units.find(x => x.id === unitId);
        if (u) return { unit: u, subject: sub, semester: sk };
      }
      return null;
    }
  };

  /* ---------------- 题目生成 ---------------- */
  function finalize(raw, subject, unitId) {
    const q = Object.assign({ subject, unitId }, raw);
    q.id = Store.uid();
    if (q.t === 'j') { q.o = ['对 ✔', '错 ✘']; q.a = raw.a === true ? '对 ✔' : '错 ✘'; q.t = 'c'; }
    if (q.t === 'c') q.o = shuffle(Array.from(new Set(q.o.concat([q.a]))));
    return q;
  }

  function englishQuestion(unitId) {
    const bank = BANK.english;
    let data = bank[unitId];
    const srcIds = data.reviewOf || [unitId];
    const words = [].concat(...srcIds.map(id => bank[id].words));
    const sents = [].concat(...srcIds.map(id => bank[id].sentences));
    const dialogs = [].concat(...srcIds.map(id => bank[id].dialogs || []));
    const pool = words.length >= 4 ? words : words.concat(...Object.values(bank).map(x => x.words));
    const others = (w, idx) => shuffle(pool.filter(x => x[idx] !== w[idx])).slice(0, 3).map(x => x[idx]);
    const type = pick(['cn2en', 'en2cn', 'listen', 'sent', 'dialog', 'spell', 'spell', 'judge_word']);
    const w = pick(words);
    if (type === 'cn2en') return { t: 'c', q: `"${w[1]}" 用英语怎么说？`, o: others(w, 0), a: w[0], e: `"${w[1]}" 的英语是 ${w[0]}。跟读三遍：${w[0]}, ${w[0]}, ${w[0]}！`, tts: w[0] };
    if (type === 'en2cn') return { t: 'c', q: `${w[0]} 是什么意思？`, o: others(w, 1), a: w[1], e: `${w[0]} 的意思是"${w[1]}"。`, tts: w[0] };
    if (type === 'listen') return { t: 'c', listen: w[0], q: '🔊 点击喇叭听一听，选出你听到的单词', o: others(w, 0), a: w[0], e: `你听到的单词是 ${w[0]}，意思是"${w[1]}"。`, tts: w[0] };
    if (type === 'judge_word') {
      const right = Math.random() < 0.5;
      const shownCn = right ? w[1] : (others(w, 1)[0] || w[1]);
      return { t: 'j', q: `【判断】英语单词 "${w[0]}" 的中文意思是"${shownCn}"。`, a: shownCn === w[1], e: `${w[0]} 的正确意思是"${w[1]}"。`, tts: w[0] };
    }
    if (type === 'sent' && sents.length >= 2) {
      const s = pick(sents);
      return { t: 'c', q: `"${s[0]}" 的中文意思是？`, o: shuffle(sents.filter(x => x !== s)).slice(0, 3).map(x => x[1]), a: s[1], e: `${s[0]} —— ${s[1]}`, tts: s[0] };
    }
    if (type === 'dialog' && dialogs.length) {
      const d = pick(dialogs);
      return { t: 'c', q: d[0], o: d[2], a: d[1], e: `正确答案：${d[1]}`, tts: /[a-z]/i.test(d[1]) ? d[1] : null };
    }
    const sw = shuffle(words.filter(x => /^[a-z]+$/i.test(x[0]) && x[0].length >= 3))[0] || w;
    return { t: 'i', q: `【拼写填空】根据中文写出英语单词：${sw[1]}（首字母 ${sw[0][0]}，共 ${sw[0].length} 个字母）`, a: [sw[0]], e: `${sw[1]} = ${sw[0].split('').join(' - ')}，拼写：${sw[0]}`, tts: sw[0] };
  }

  function rawQuestion(subject, unitId) {
    if (subject === 'math') return BANK.math[unitId]();
    if (subject === 'english') return englishQuestion(unitId);
    if (subject === 'chinese') {
      const arr = BANK.chinese[unitId] || [];
      return (arr.length && Math.random() < 0.8) ? pick(arr) : pick(BANK.chineseCommon);
    }
    if (subject === 'science') return pick(BANK.science[unitId]);
  }

  /** 收集指定学科和单元列表的静态题池（无重复） */
  function collectStaticPool(subject, unitIds) {
    const out = [];
    const seen = new Set();
    const pushAll = (arr, uid) => {
      (arr || []).forEach(r => {
        const key = r.q + '|' + (r.listen || '');
        if (!seen.has(key)) { seen.add(key); out.push({ raw: r, uid }); }
      });
    };
    unitIds.forEach(uid => pushAll(BANK[subject][uid], uid));
    return { out, seen, pushAll };
  }

  const QB = {
    /** 生成某单元 n 道题（严格不重复！） */
    make(subject, unitId, n, globalSeen) {
      const seen = globalSeen || new Set();
      const out = [];

      // 静态题库（语文、科学）：先从本单元不重复抽取，不足时从同学期其他已学单元及公共经典题库补足，绝不重复！
      if (subject === 'chinese' || subject === 'science') {
        const curPool = shuffle((BANK[subject][unitId] || []).map(r => ({ raw: r, uid: unitId })));
        const units = Course.subject(subject).units;
        const curIdx = units.findIndex(u => u.id === unitId);
        const fallbackUnits = shuffle(units.filter((u, i) => u.id !== unitId && i <= Math.max(curIdx, 0)));
        const extraPool = [];
        fallbackUnits.forEach(u => (BANK[subject][u.id] || []).forEach(r => extraPool.push({ raw: r, uid: u.id })));
        if (subject === 'chinese') (BANK.chineseCommon || []).forEach(r => extraPool.push({ raw: r, uid: unitId }));
        // 如果还不够，从全册其余单元及同科综合题库补足，确保考卷题量充足不重复
        units.forEach(u => { if (u.id !== unitId) (BANK[subject][u.id] || []).forEach(r => extraPool.push({ raw: r, uid: u.id })); });
        if (subject === 'science') {
          Object.keys(BANK.science).forEach(k => { if (k !== unitId) (BANK.science[k] || []).forEach(r => extraPool.push({ raw: r, uid: k })); });
        }

        const combined = curPool.concat(shuffle(extraPool));
        for (const item of combined) {
          if (out.length >= n) break;
          const key = item.raw.q + '|' + (item.raw.listen || '');
          if (seen.has(key)) continue;
          seen.add(key);
          out.push(finalize(item.raw, subject, item.uid));
        }
        return out;
      }

      // 动态题库（数学、英语）：严格去重，绝不强行塞入重复题
      let tries = 0;
      const maxTries = Math.max(80, n * 25);
      while (out.length < n && tries < maxTries) {
        tries++;
        const r = rawQuestion(subject, unitId);
        if (!r) break;
        const key = r.q + '|' + (r.listen || '');
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(finalize(r, subject, unitId));
      }
      return out;
    },
    /** 每日作业：当前单元为主，约 1/5 复习之前单元，严格不重复 */
    homework(subject, n) {
      const units = Course.subject(subject).units, idx = Course.unitIndex(subject);
      const seen = new Set();
      const review = idx > 0 ? Math.floor(n / 5) : 0;
      let qs = QB.make(subject, units[idx].id, n - review, seen);
      for (let i = 0; i < review; i++) qs = qs.concat(QB.make(subject, units[Math.floor(Math.random() * idx)].id, 1, seen));
      return qs;
    },
    /** 考卷：指定单元列表，跨单元全局严格去重，一张卷子绝无重复题 */
    exam(subject, unitIds, n) {
      const seen = new Set();
      let qs = [];
      unitIds.forEach((id, i) => {
        const k = Math.floor(n / unitIds.length) + (i < n % unitIds.length ? 1 : 0);
        qs = qs.concat(QB.make(subject, id, k, seen));
      });
      // 若仍不足 n 题，从同科其余已学单元补齐唯一题目
      if (qs.length < n) {
        const allIds = Course.subject(subject).units.map(u => u.id);
        for (const uid of shuffle(allIds)) {
          if (qs.length >= n) break;
          qs = qs.concat(QB.make(subject, uid, n - qs.length, seen));
        }
      }
      return shuffle(qs);
    },
    normalize(s) {
      return String(s == null ? '' : s).trim()
        .replace(/[\uff01-\uff5e]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
        .replace(/\s+/g, '').replace(/[。．]/g, '.').toLowerCase();
    },
    check(q, ans) {
      if (ans === undefined || ans === null || ans === '') return false;
      const answers = Array.isArray(q.a) ? q.a : [q.a];
      const n = QB.normalize(ans);
      return answers.some(a => {
        const na = QB.normalize(a);
        if (n === na) return true;
        if (/^-?\d+(\.\d+)?$/.test(n) && /^-?\d+(\.\d+)?$/.test(na)) return Math.abs(Number(n) - Number(na)) < 1e-9;
        return false;
      });
    },
    answerText(q) { return Array.isArray(q.a) ? q.a[0] : q.a; },
    englishSentences(unitId) {
      return QB.englishRepeatItems(unitId, 'all').map(x => [x.text, x.cn]);
    },
    englishRepeatItems(unitId, filter) {
      const bank = BANK.english, d = bank[unitId];
      const ids = d.reviewOf || [unitId];
      const words = [].concat(...ids.map(id => bank[id].words.filter(w => /^[a-z ]+$/i.test(w[0]))))
        .map(w => ({ text: w[0], cn: w[1], kind: 'word' }));
      const sents = [].concat(...ids.map(id => bank[id].sentences))
        .map(s => ({ text: s[0], cn: s[1], kind: 'sentence' }));
      if (filter === 'word') return words;
      if (filter === 'sentence') return sents;
      return words.concat(sents); // 单词为主，单词排在前面，句子排在后面
    },

    /* ---------------- 4 大地图 × 机密/绝密 双层难度拓展副本（统一 6-8 题） ---------------- */
    MAP_MISSIONS: {
      dam: {
        conf:   { name: '大坝基础巩固', count: 6, pass: 80, reward: 0.05, desc: '本单元语/数基础巩固（6题，≥80%通关）' },
        secret: { name: '大坝易错提速', count: 6, pass: 85, reward: 0.08, desc: '本单元语/数/英易错变式（6题，≥85%通关）' }
      },
      valley: {
        conf:   { name: '溪谷能力提升', count: 7, pass: 80, reward: 0.08, desc: '语/数/英同步能力提升（7题，≥80%通关）' },
        secret: { name: '溪谷综合拉练', count: 7, pass: 85, reward: 0.12, desc: '已学多单元综合拉练（7题，≥85%通关）' }
      },
      bakkesh: {
        conf:   { name: '巴克什思维攻坚', count: 7, pass: 85, reward: 0.10, desc: '跨单元综合攻坚训练（7题，≥85%通关）' },
        secret: { name: '尖塔数科突围', count: 7, pass: 90, reward: 0.15, desc: '数学应用 + 科学探究突围（7题，≥90%通关）' }
      },
      space: {
        conf:   { name: '航天超前侦察', count: 8, pass: 85, reward: 0.15, desc: '含下一单元超纲基础题 + 课本页码秘诀（8题，≥85%通关）' },
        secret: { name: '航天奥数试炼', count: 8, pass: 85, reward: 0.20, desc: '小学经典奥数思维题 + 教官黑板动画讲解（8题，≥85%通关）' }
      }
    },

    /** 根据战区与难度（conf 机密 / secret 绝密）生成 6-8 道梯度拓展题 */
    mapMission(mapId, mode) {
      const cfg = (QB.MAP_MISSIONS[mapId] && QB.MAP_MISSIONS[mapId][mode]) || QB.MAP_MISSIONS.dam.conf;
      const subs = Course.enabledSubjects();
      const hasSub = s => subs.includes(s);
      const seen = new Set();
      let qs = [];

      const addFrom = (sub, unitIdx, n, extraMeta) => {
        if (!hasSub(sub) || n <= 0) return;
        const units = Course.subject(sub).units;
        const safeIdx = Math.min(units.length - 1, Math.max(0, unitIdx));
        const u = units[safeIdx];
        const batch = QB.make(sub, u.id, n, seen);
        if (extraMeta) batch.forEach(q => Object.assign(q, extraMeta(u, safeIdx, units.length)));
        qs = qs.concat(batch);
      };

      const estPage = (sub, idx, total) => {
        const bookPages = { chinese: 108, math: 104, english: 72, science: 64 };
        const maxP = bookPages[sub] || 88;
        const p1 = Math.max(2, Math.round((idx / Math.max(1, total)) * maxP) + 2);
        const p2 = Math.min(maxP, p1 + 10);
        return `第 ${p1}~${p2} 页`;
      };
      const subCn = s => ({ chinese: '语文', math: '数学', english: '英语', science: '科学' }[s] || s);

      if (mapId === 'dam' && mode === 'conf') {
        addFrom('chinese', Course.unitIndex('chinese'), 3);
        addFrom('math', Course.unitIndex('math'), 3);
      } else if (mapId === 'dam' && mode === 'secret') {
        addFrom('chinese', Course.unitIndex('chinese'), 2);
        addFrom('math', Course.unitIndex('math'), 2);
        addFrom('english', Course.unitIndex('english'), 2);
      } else if (mapId === 'valley' && mode === 'conf') {
        addFrom('english', Course.unitIndex('english'), 3);
        addFrom('chinese', Course.unitIndex('chinese'), 2);
        addFrom('math', Course.unitIndex('math'), 2);
      } else if (mapId === 'valley' && mode === 'secret') {
        subs.forEach(sub => {
          const cur = Course.unitIndex(sub);
          const pickIdx = cur > 0 ? Math.floor(Math.random() * (cur + 1)) : 0;
          addFrom(sub, pickIdx, 2);
        });
      } else if (mapId === 'bakkesh' && mode === 'conf') {
        subs.forEach(sub => {
          const cur = Course.unitIndex(sub);
          const prevIdx = Math.max(0, cur - 1);
          addFrom(sub, cur, 1);
          addFrom(sub, prevIdx, 1);
        });
      } else if (mapId === 'bakkesh' && mode === 'secret') {
        addFrom('math', Course.unitIndex('math'), 4);
        addFrom('science', Course.unitIndex('science'), 3);
      } else if (mapId === 'space' && mode === 'conf') {
        // 航天基地 · 机密行动：4 道下一单元超纲基础题（带课本页码通关秘诀） + 4 道当前综合题
        subs.forEach(sub => {
          const cur = Course.unitIndex(sub);
          const units = Course.subject(sub).units;
          const nextIdx = Math.min(units.length - 1, cur + 1);
          addFrom(sub, nextIdx, 1, (u, idx, total) => ({
            isAhead: true,
            hint: `📖 通关秘诀（超前侦察）：这是一道超纲预习题！翻开《${subCn(sub)}》课本 ${estPage(sub, idx, total)}《${u.title}》就能找到答案线索！`
          }));
        });
        subs.forEach(sub => addFrom(sub, Course.unitIndex(sub), 1));
      } else if (mapId === 'space' && mode === 'secret') {
        // 航天基地 · 绝密行动：6 道小学奥数启蒙题（带动态黑板动画脚本） + 2 道高难数科题
        if (BANK.olympiad) {
          const oly = BANK.olympiad(6).map(r => finalize(r, 'math', 'olympiad'));
          qs = qs.concat(oly);
        }
        addFrom('math', Course.unitIndex('math'), 1);
        addFrom('science', Course.unitIndex('science'), 1);
      }

      // 精确补齐或裁剪至 cfg.count（6-8 题）
      while (qs.length < cfg.count) {
        const sub = pick(subs);
        addFrom(sub, Course.unitIndex(sub), 1);
        if (qs.length >= cfg.count) break;
      }
      return { cfg, questions: shuffle(qs).slice(0, cfg.count) };
    }
  };

  window.Course = Course;
  window.QB = QB;
  window.shuffle = shuffle;
})();
