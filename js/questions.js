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
    subject(sub) {
      const base = Course.semester().subjects[sub];
      if (!base) return base;
      const cc = Store.state && Store.state.customCurriculum;
      const key = Course.unitOverrideKey(sub);
      const custom = cc && cc[key];
      if (custom && Array.isArray(custom.units) && custom.units.length) {
        const mergedUnits = custom.units.map((u, idx) => {
          const defU = base.units[Math.min(idx, base.units.length - 1)] || base.units[0];
          return {
            id: defU ? defU.id : (sub + '_c_' + idx),
            title: String(u.title || (defU && defU.title) || ('第' + (idx + 1) + '单元')),
            weeks: Number(u.weeks) || (defU && defU.weeks) || 2,
            lessons: Array.isArray(u.lessons) && u.lessons.length ? u.lessons : (defU ? defU.lessons : []),
            keypoints: Array.isArray(u.keypoints) && u.keypoints.length ? u.keypoints : (defU ? defU.keypoints : ['结合课本原文掌握本单元核心知识点'])
          };
        });
        return Object.assign({}, base, {
          edition: custom.edition || (base.edition + ' · 实拍目录已校准'),
          verified: true,
          customCalibrated: true,
          note: '✅ 已根据家长拍摄的真实课本目录页校准（' + (custom.updatedAt ? new Date(custom.updatedAt).toLocaleDateString() : '已同步') + '）',
          units: mergedUnits
        });
      }
      return base;
    },
    /** 根据作业要求中的课号（如"21课/第21课"），从当前真实课本目录反查精确课文标题，防新旧教材错位误判 */
    resolveLessonHint(sub, taskText) {
      if (!sub || !taskText) return '';
      const m = String(taskText).match(/第?\s*(\d{1,2})\s*课/);
      if (!m) return '';
      const num = m[1];
      const subj = Course.subject(sub);
      if (!subj || !Array.isArray(subj.units)) return '';
      const re = new RegExp('^' + num + '(?:\\s|\\*|\\.|、|课)');
      for (let i = 0; i < subj.units.length; i++) {
        const u = subj.units[i];
        const hit = (u.lessons || []).find(l => re.test(String(l).trim()));
        if (hit) return '【真实课本目录映射】第' + num + '课 = 《' + hit + '》（所属单元：' + u.title + '）';
      }
      return '';
    },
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
    publisherFor(sub) {
      const defMap = { chinese: 'pep', math: 'pep', english: 'pep', science: 'es' };
      const st = Store.state.settings || {};
      const key = Course.unitOverrideKey(sub);
      const custom = Store.state.customCurriculum && Store.state.customCurriculum[key];
      let code = (custom && custom.publisherCode) || (st.publishers && st.publishers[sub]) || defMap[sub] || 'pep';
      const name = (window.MULTI_PUB_BANK && MULTI_PUB_BANK.pubShort) ? MULTI_PUB_BANK.pubShort(code) : '人教版';
      return { code: code, name: name };
    },
    findUnit(unitId) {
      const allG = C.grades ? Object.values(C.grades) : [{ semesters: C.semesters }];
      for (const gObj of allG) for (const sk of Object.keys(gObj.semesters)) for (const sub of C.subjectOrder) {
        const u = gObj.semesters[sk].subjects[sub].units.find(x => x.id === unitId);
        if (u) return { unit: u, subject: sub, semester: sk };
      }
      return null;
    }
  };

  /* ---------------- 3 层铁壁去重引擎（语义指纹 + 英语单次防撞词 + 跨轮次历史记忆） ---------------- */
  const RECENT_KEY = 'cf_recent_q_v1';
  function loadRecentList() {
    try {
      const arr = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function saveRecentKeys(keys) {
    try {
      const list = loadRecentList();
      keys.forEach(k => {
        if (!k) return;
        const idx = list.indexOf(k);
        if (idx >= 0) list.splice(idx, 1);
        list.push(k);
      });
      while (list.length > 200) list.shift();
      localStorage.setItem(RECENT_KEY, JSON.stringify(list));
    } catch (e) {}
  }
  function normStemKey(r) {
    if (!r) return '';
    const base = String(r.q || '')
      .replace(/^【[^】]{1,10}】\s*/, '')
      .replace(/^(古诗默写|补全诗句|名言默写|成语补全|按课文填空|写出反义词|量词填空|文言文填空)[：:]\s*/, '')
      .replace(/[“”"'‘’`·，。？！、：；（）()\[\]\s_—\-…]/g, '')
      .toLowerCase();
    const lsn = String(r.listen || '').replace(/\s+/g, '').toLowerCase();
    return base + (lsn ? ('|' + lsn) : '');
  }
  function coreTopicKey(r, subject) {
    if (!r) return '';
    // 英语同一套卷子内，同一个单词/句子（tts 或 listen）只考 1 次，绝不反复考同一单词！
    if (subject === 'english') {
      const t = String(r.tts || r.listen || '').trim().toLowerCase();
      if (t) return 'en:' + t;
    }
    // 语文/科学：去除标点后取前 14 个核心字（防止引号/“字”差异导致同题撞车）
    const s = normStemKey(r);
    if (s.length >= 10) return subject + ':' + s.slice(0, 14);
    return '';
  }

  /* ---------------- 题目生成 ---------------- */
  function finalize(raw, subject, unitId) {
    const q = Object.assign({ subject, unitId }, raw);
    q.id = Store.uid();
    if (q.t === 'j') { q.o = ['对 ✔', '错 ✘']; q.a = raw.a === true ? '对 ✔' : '错 ✘'; q.t = 'c'; }
    if (q.t === 'c') q.o = shuffle(Array.from(new Set(q.o.concat([q.a]))));
    return q;
  }

  function englishQuestion(unitId, usedTopics) {
    const bank = BANK.english;
    let data = bank[unitId];
    if (!data) return null;
    const srcIds = data.reviewOf || [unitId];
    const words = [].concat(...srcIds.map(id => (bank[id] && bank[id].words) || []));
    const sents = [].concat(...srcIds.map(id => (bank[id] && bank[id].sentences) || []));
    const dialogs = [].concat(...srcIds.map(id => (bank[id] && bank[id].dialogs) || []));
    const pool = words.length >= 4 ? words : words.concat(...Object.values(bank).map(x => (x && x.words) || []));
    const others = (w, idx) => shuffle(pool.filter(x => x[idx] !== w[idx])).slice(0, 3).map(x => x[idx]);
    // 优先抽取本套测验还没考过的单词，彻底杜绝 6 题里反复考同一个单词！
    const freshWords = usedTopics ? words.filter(w => !usedTopics.has('en:' + String(w[0] || '').trim().toLowerCase())) : words;
    const freshSents = usedTopics ? sents.filter(s => !usedTopics.has('en:' + String(s[0] || '').trim().toLowerCase())) : sents;
    const type = pick(['cn2en', 'en2cn', 'listen', 'sent', 'dialog', 'spell', 'judge_word']);
    const w = pick(freshWords.length ? freshWords : words);
    if (!w) return null;
    if (type === 'cn2en') return { t: 'c', q: `"${w[1]}" 用英语怎么说？`, o: others(w, 0), a: w[0], e: `"${w[1]}" 的英语是 ${w[0]}。跟读三遍：${w[0]}, ${w[0]}, ${w[0]}！`, tts: w[0] };
    if (type === 'en2cn') return { t: 'c', q: `${w[0]} 是什么意思？`, o: others(w, 1), a: w[1], e: `${w[0]} 的意思是"${w[1]}"。`, tts: w[0] };
    if (type === 'listen') return { t: 'c', listen: w[0], q: '🔊 点击喇叭听一听，选出你听到的单词', o: others(w, 0), a: w[0], e: `你听到的单词是 ${w[0]}，意思是"${w[1]}"。`, tts: w[0] };
    if (type === 'judge_word') {
      const right = Math.random() < 0.5;
      const shownCn = right ? w[1] : (others(w, 1)[0] || w[1]);
      return { t: 'j', q: `【判断】英语单词 "${w[0]}" 的中文意思是"${shownCn}"。`, a: shownCn === w[1], e: `${w[0]} 的正确意思是"${w[1]}"。`, tts: w[0] };
    }
    if (type === 'sent' && (freshSents.length ? freshSents : sents).length >= 2) {
      const s = pick(freshSents.length ? freshSents : sents);
      return { t: 'c', q: `"${s[0]}" 的中文意思是？`, o: shuffle(sents.filter(x => x !== s)).slice(0, 3).map(x => x[1]), a: s[1], e: `${s[0]} —— ${s[1]}`, tts: s[0] };
    }
    if (type === 'dialog' && dialogs.length) {
      const d = pick(dialogs);
      return { t: 'c', q: d[0], o: d[2], a: d[1], e: `正确答案：${d[1]}`, tts: /[a-z]/i.test(d[1]) ? d[1] : null };
    }
    const candSpell = (freshWords.length ? freshWords : words).filter(x => /^[a-z]+$/i.test(x[0]) && x[0].length >= 3);
    const sw = shuffle(candSpell)[0] || w;
    return { t: 'i', q: `【拼写填空】根据中文写出英语单词：${sw[1]}（首字母 ${sw[0][0]}，共 ${sw[0].length} 个字母）`, a: [sw[0]], e: `${sw[1]} = ${sw[0].split('').join(' - ')}，拼写：${sw[0]}`, tts: sw[0] };
  }

  function rawQuestion(subject, unitId, usedTopics) {
    if (subject === 'math') return BANK.math[unitId] ? BANK.math[unitId]() : null;
    if (subject === 'english') return englishQuestion(unitId, usedTopics);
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
    /** 生成某单元 n 道题（3 层铁壁防重：语义指纹去重 + 英语防同词 + 跨轮次历史记忆，绝不 6 题重复 3 题！） */
    make(subject, unitId, n, globalSeen) {
      const seen = globalSeen || new Set();
      const usedTopics = new Set();
      const recentList = loadRecentList();
      const recentSet = new Set(recentList);
      const pickedKeys = [];
      const out = [];
      const curGrade = Course.grade();
      const curPub = Course.publisherFor(subject);

      const tryPush = (r, uid, allowRecent) => {
        if (!r || !r.q) return false;
        const nk = normStemKey(r);
        if (!nk || seen.has(nk)) return false;
        const tk = coreTopicKey(r, subject);
        if (tk && usedTopics.has(tk)) return false;
        if (!allowRecent && recentSet.has(nk)) return false;
        seen.add(nk);
        if (tk) usedTopics.add(tk);
        pickedKeys.push(nk);
        out.push(finalize(r, subject, uid));
        return true;
      };

      // 从多出版社/黄冈/53大题库提取严格符合【当前年级】+【当前出版社/全国通用】的优质题池
      const pubExact = [];
      const pubGeneral = [];
      if (window.MULTI_PUB_BANK && MULTI_PUB_BANK.getPool) {
        const mp = MULTI_PUB_BANK.getPool(subject, curPub.code, curGrade);
        shuffle(mp.exact || []).forEach(r => pubExact.push({ raw: r, uid: unitId }));
        shuffle(mp.general || []).forEach(r => pubGeneral.push({ raw: r, uid: unitId }));
      }
      const pubPool = pubExact.concat(pubGeneral);

      // 静态题库（语文、科学）：先严格只抽“未做过的新题”，全刷完后才按最久远顺序复用！
      if (subject === 'chinese' || subject === 'science') {
        const curPool = shuffle((BANK[subject][unitId] || []).map(r => ({ raw: r, uid: unitId })));
        const units = Course.subject(subject).units;
        const curIdx = units.findIndex(u => u.id === unitId);
        const fallbackUnits = shuffle(units.filter((u, i) => u.id !== unitId && i <= Math.max(curIdx, 0)));
        const extraPool = [];
        pubPool.forEach(item => extraPool.push(item));
        fallbackUnits.forEach(u => (BANK[subject][u.id] || []).forEach(r => extraPool.push({ raw: r, uid: u.id })));
        if (subject === 'chinese' && curGrade >= 3 && curGrade <= 4) {
          (BANK.chineseCommon || []).forEach(r => extraPool.push({ raw: r, uid: unitId }));
        }
        units.forEach(u => { if (u.id !== unitId) (BANK[subject][u.id] || []).forEach(r => extraPool.push({ raw: r, uid: u.id })); });

        const unitQuota = Math.max(1, Math.ceil(n * 0.55));
        const combined = curPool.slice(0, unitQuota).concat(pubPool.slice(0, Math.max(2, n - unitQuota)), curPool.slice(unitQuota), shuffle(extraPool));
        // 第一轮：绝对优先全新未刷过的题
        for (const item of combined) {
          if (out.length >= n) break;
          tryPush(item.raw, item.uid, false);
        }
        // 第二轮（仅当全新题库全部刷空时）：放开历史记录，按最久远优先补齐，且本套卷内仍绝不重复！
        if (out.length < n) {
          const byAge = combined.slice().sort((a, b) => recentList.indexOf(normStemKey(a.raw)) - recentList.indexOf(normStemKey(b.raw)));
          for (const item of byAge) {
            if (out.length >= n) break;
            tryPush(item.raw, item.uid, true);
          }
        }
        saveRecentKeys(pickedKeys);
        return out;
      }

      // 动态题库（数学、英语）：约 40% 混入同年级同出版社的黄冈/53概念、填空、阅读、听力题，其余为动态同步题！
      const mpTarget = Math.min(pubPool.length, Math.max(1, Math.floor(n * 0.4)));
      for (let i = 0; i < pubPool.length && out.length < mpTarget; i++) {
        tryPush(pubPool[i].raw, unitId, false);
      }

      let tries = 0;
      const maxTries = Math.max(90, n * 30);
      while (out.length < n && tries < maxTries) {
        tries++;
        const r = rawQuestion(subject, unitId, usedTopics);
        if (!r) break;
        tryPush(r, unitId, tries > maxTries * 0.65);
      }
      // 数学若仍不足，用同年级定制动态应用题补足（永不重复）
      if (out.length < n && subject === 'math' && window.MULTI_PUB_BANK && MULTI_PUB_BANK.genDynamicMath) {
        for (let dt = 0; dt < 15 && out.length < n; dt++) {
          const dm = MULTI_PUB_BANK.genDynamicMath(curPub.code, curGrade);
          tryPush(dm, unitId, true);
        }
      }
      // 若仍不足 n 题，从剩余同年级多版本大题库补齐
      for (let j = 0; j < pubPool.length && out.length < n; j++) {
        tryPush(pubPool[j].raw, unitId, true);
      }
      saveRecentKeys(pickedKeys);
      return shuffle(out);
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
      // 填空题重复单位自动容错（例如题干为“刮的是（ ）风”或“（ ）厘米”，孩子多写了“西风”/“5厘米”仍判对！）
      const stripUnit = s => String(s || '').replace(/(厘米|分米|千米|毫米|千克|小时|分钟|风|米|元|角|分|个|只|块|本|辆|克|吨|秒|天|度|倍|人|棵|条)$/, '');
      const nNoUnit = stripUnit(n);
      const qHasUnit = /[（(]\s*[）)]\s*(厘米|分米|千米|毫米|千克|小时|分钟|风|米|元|角|分|个|只|块|本|辆|克|吨|秒|天|度|倍|人|棵|条)/.test(String(q.q || ''));
      return answers.some(a => {
        const na = QB.normalize(a);
        if (n === na) return true;
        if (qHasUnit && nNoUnit && nNoUnit === stripUnit(na)) return true;
        if (/^-?\d+(\.\d+)?$/.test(n) && /^-?\d+(\.\d+)?$/.test(na)) return Math.abs(Number(n) - Number(na)) < 1e-9;
        if (qHasUnit && /^-?\d+(\.\d+)?$/.test(nNoUnit) && /^-?\d+(\.\d+)?$/.test(na)) return Math.abs(Number(nNoUnit) - Number(na)) < 1e-9;
        return false;
      });
    },
    answerText(q) { return Array.isArray(q.a) ? q.a[0] : q.a; },
    monopolyQuestion(sub, seenSet) {
      seenSet = seenSet || {};
      const pub = Course.publisherFor(sub);
      const grade = Course.grade();
      const candidates = [];
      const pushUnique = (item, pubLabelOverride) => {
        if (!item || !item.q || !Array.isArray(item.o) || item.o.length < 2) return;
        if (item.passage || item.listen) return; // 大富翁仅用轻快单选题，长篇阅读/听力用于作业与考卷
        const k = String(item.q).trim();
        if (seenSet[k]) return;
        const ansVal = typeof item.a === 'number' ? item.a : (() => {
          const ansStr = QB.answerText(item);
          let idx = item.o.indexOf(ansStr);
          if (idx < 0) {
            const na = QB.normalize(ansStr);
            for (let i = 0; i < item.o.length; i++) {
              if (QB.normalize(item.o[i]) === na) { idx = i; break; }
            }
          }
          return idx >= 0 ? idx : 0;
        })();
        candidates.push({
          q: item.q,
          o: item.o.slice(),
          a: ansVal,
          e: item.e || item.exp || '掌握本单元核心知识点即可轻松拿下！',
          pubLabel: pubLabelOverride || item.pubLabel || pub.name
        });
      };

      // 1. 优先从本出版社多版本大题库取题
      if (window.MULTI_PUB_BANK && MULTI_PUB_BANK.getPool) {
        const mp = MULTI_PUB_BANK.getPool(sub, pub.code, grade);
        shuffle(mp.exact).forEach(x => pushUnique(x, x.pubLabel));
      }

      // 2. 合并本学期从第 1 单元到当前单元的全部同步题（大幅扩大题池！）
      try {
        const subj = Course.subject(sub);
        const curU = Course.unitIndex(sub);
        const maxU = Math.min(subj.units.length - 1, Math.max(curU, 3));
        const unitIdxs = [];
        for (let u = 0; u <= maxU; u++) unitIdxs.push(u);
        shuffle(unitIdxs).forEach(u => {
          const arr = QB.make(sub, subj.units[u].id, 6) || [];
          arr.forEach(x => { if (x && x.t === 'c' && !x.listen) pushUnique(x, pub.name); });
        });
      } catch (e) {}

      // 3. 若本出版社已出完，补充全国通用考纲题库（带明确标签）
      if (candidates.length < 3 && window.MULTI_PUB_BANK && MULTI_PUB_BANK.getPool) {
        const mp2 = MULTI_PUB_BANK.getPool(sub, pub.code, grade);
        shuffle(mp2.general).forEach(x => pushUnique(x, x.pubLabel));
        if (candidates.length < 2) shuffle(mp2.others).forEach(x => pushUnique(x, x.pubLabel));
      }

      // 4. 严格按当前年级的数学动态应用题保底（永不重复）
      if (candidates.length === 0 && sub === 'math' && window.MULTI_PUB_BANK && MULTI_PUB_BANK.genDynamicMath) {
        for (let tries = 0; tries < 5; tries++) {
          const dm = MULTI_PUB_BANK.genDynamicMath(pub.code, grade);
          if (!seenSet[dm.q]) { pushUnique(dm, pub.name); break; }
        }
      }

      if (candidates.length) {
        const chosen = candidates[Math.floor(Math.random() * Math.min(6, candidates.length))];
        seenSet[String(chosen.q).trim()] = true;
        return chosen;
      }
      return null;
    },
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

    /* ---------------- 4 大地图 × 机密/绝密 双层难度拓展副本 ---------------- */
    MAP_MISSIONS: {
      dam: {
        conf:   { name: '大坝基础巩固', count: 5, pass: 80, reward: 0.05, desc: '本单元语/数基础巩固（5题，≥80%通关）' },
        secret: { name: '大坝易错提速', count: 5, pass: 80, reward: 0.08, desc: '本单元语/数/英易错提速（5题，≥80%通关）' }
      },
      valley: {
        conf:   { name: '溪谷能力提升', count: 5, pass: 80, reward: 0.08, desc: '本单元语/数/英能力提升（5题，≥80%通关）' },
        secret: { name: '溪谷综合拉练', count: 5, pass: 80, reward: 0.12, desc: '本单元全科综合拉练（5题，≥80%通关）' }
      },
      bakkesh: {
        conf:   { name: '巴克什思维攻坚', count: 5, pass: 80, reward: 0.10, desc: '跨单元（当前+已学）混合攻坚（5题，≥80%通关）' },
        secret: { name: '尖塔数科突围', count: 5, pass: 80, reward: 0.15, desc: '数学+科学高阶应用突围（5题，≥80%通关）' }
      },
      space: {
        conf:   { name: '航天超前侦察', count: 2, pass: 100, reward: 0.15, desc: '下一单元超纲基础题 + 课本页码秘诀（2题，全对通关）' },
        secret: { name: '航天奥数试炼', count: 1, pass: 100, reward: 0.20, desc: '每日精选 1 道小学奥数思维题 + 黑板动画讲解（做对即奖 +0.20 分）' }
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
        addFrom('math', Course.unitIndex('math'), 2);
      } else if (mapId === 'dam' && mode === 'secret') {
        addFrom('chinese', Course.unitIndex('chinese'), 2);
        addFrom('math', Course.unitIndex('math'), 2);
        addFrom('english', Course.unitIndex('english'), 1);
      } else if (mapId === 'valley' && mode === 'conf') {
        addFrom('english', Course.unitIndex('english'), 2);
        addFrom('chinese', Course.unitIndex('chinese'), 2);
        addFrom('math', Course.unitIndex('math'), 1);
      } else if (mapId === 'valley' && mode === 'secret') {
        subs.forEach(sub => addFrom(sub, Course.unitIndex(sub), 1));
        addFrom('math', Course.unitIndex('math'), 1);
      } else if (mapId === 'bakkesh' && mode === 'conf') {
        subs.forEach(sub => {
          const cur = Course.unitIndex(sub);
          const pickIdx = cur > 0 ? Math.max(0, cur - 1) : 0;
          addFrom(sub, pickIdx, 1);
        });
        addFrom('math', Course.unitIndex('math'), 1);
      } else if (mapId === 'bakkesh' && mode === 'secret') {
        addFrom('math', Course.unitIndex('math'), 3);
        addFrom('science', Course.unitIndex('science'), 2);
      } else if (mapId === 'space' && mode === 'conf') {
        // 航天基地 · 机密行动：2 道下一单元超纲基础题（带课本页码通关秘诀）
        const pickedSubs = shuffle(subs.slice()).slice(0, 2);
        pickedSubs.forEach(sub => {
          const cur = Course.unitIndex(sub);
          const units = Course.subject(sub).units;
          const nextIdx = Math.min(units.length - 1, cur + 1);
          addFrom(sub, nextIdx, 1, (u, idx, total) => ({
            isAhead: true,
            hint: `📖 通关秘诀（超前侦察）：这是一道超纲预习题！翻开《${subCn(sub)}》课本 ${estPage(sub, idx, total)}《${u.title}》就能找到答案线索！`
          }));
        });
      } else if (mapId === 'space' && mode === 'secret') {
        // 航天基地 · 绝密行动：每日 1 道精选奥数思维题（带动态黑板动画讲解，做对即奖 +0.20 分）
        if (BANK.olympiad) {
          const oly = BANK.olympiad(1).map(r => finalize(r, 'math', 'olympiad'));
          qs = qs.concat(oly);
        }
      }

      // 精确补齐或裁剪至 cfg.count（防止小单元题库耗尽死循环）
      let guard = 0;
      while (qs.length < cfg.count && guard++ < 20) {
        const sub = pick(subs);
        addFrom(sub, Course.unitIndex(sub), 1);
      }
      return { cfg, questions: shuffle(qs).slice(0, cfg.count) };
    }
  };

  window.Course = Course;
  window.QB = QB;
  window.shuffle = shuffle;
})();
