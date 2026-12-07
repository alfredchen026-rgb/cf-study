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
    }
  };

  window.Course = Course;
  window.QB = QB;
  window.shuffle = shuffle;
})();
