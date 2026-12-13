/* 小学奥数启蒙动态题库（带分幕动态黑板动画脚本 + 同步语音讲解，兼容 iOS 10.3.4） */
(function () {
  const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const uniqOpts = (ans, cands) => {
    const s = new Set([String(ans)]);
    (cands || []).forEach(x => { if (Number(x) > 0) s.add(String(x)); });
    let d = 1;
    while (s.size < 4) { s.add(String(Number(ans) + d)); d++; }
    return Array.from(s).slice(0, 4);
  };
  const BANK = window.BANK = window.BANK || {};

  function genTree() {
    const mode = pick(['both', 'one', 'none']);
    const gaps = rand(4, 7);
    const dist = pick([3, 4, 5, 6]);
    const totalLen = gaps * dist;
    let ans, modeName, formula, rule;
    if (mode === 'both') {
      ans = gaps + 1; modeName = '两端都栽'; formula = `${totalLen} ÷ ${dist} + 1 = ${ans}（棵）`;
      rule = '两端都栽：棵数 = 段数 + 1';
    } else if (mode === 'one') {
      ans = gaps; modeName = '只栽一端'; formula = `${totalLen} ÷ ${dist} = ${ans}（棵）`;
      rule = '只栽一端：棵数 = 段数';
    } else {
      ans = gaps - 1; modeName = '两端都不栽'; formula = `${totalLen} ÷ ${dist} - 1 = ${ans}（棵）`;
      rule = '两端都不栽：棵数 = 段数 - 1';
    }
    const opts = uniqOpts(ans, [ans + 1, ans - 1, ans + 2, ans + 3]);
    return {
      t: 'c', subject: 'math', isOlympiad: true, tag: '🌳 奥数·植树问题',
      q: `【奥数·植树问题】一条长 ${totalLen} 米的小路一旁栽树，每隔 ${dist} 米栽 1 棵，如果${modeName}，一共需要栽多少棵树？`,
      o: opts, a: String(ans),
      e: `先算段数：${totalLen} ÷ ${dist} = ${gaps}（段）。因为${modeName}，所以 ${formula}。口诀：${rule}。`,
      anim: {
        title: '🌳 植树问题 · 画图秒懂',
        steps: [
          {
            visual: 'trees',
            data: { gaps, dist, mode, showTrees: false },
            caption: `第一步：先画一条 ${totalLen} 米的路，每 ${dist} 米分成 1 段，共有 ${totalLen} ÷ ${dist} = ${gaps} 段！`,
            say: `先画一条${totalLen}米的小路，每隔${dist}米分一段，用${totalLen}除以${dist}，正好分成${gaps}段。`
          },
          {
            visual: 'trees',
            data: { gaps, dist, mode, showTrees: true },
            caption: `第二步：按「${modeName}」把树种上去，数一数一共有 ${ans} 棵树！`,
            say: `题目要求${modeName}，我们把小树一棵一棵种到黑板上，数一数正好是${ans}棵树。`
          },
          {
            visual: 'formula',
            data: { lines: [`总段数：${totalLen} ÷ ${dist} = ${gaps}（段）`, `总棵数：${formula}`], rule: `💡 必背口诀：${rule}` },
            caption: `第三步：记住口诀「${rule}」，以后遇到植树问题 5 秒出答案！`,
            say: `列式计算，${formula}。记住口诀：${rule}，以后遇到这类题就能秒杀啦！`
          }
        ]
      }
    };
  }

  function genSumDiff() {
    const small = rand(8, 22);
    const diff = rand(4, 14);
    const big = small + diff;
    const sum = big + small;
    const askBig = Math.random() < 0.5;
    const ans = askBig ? big : small;
    const formula = askBig
      ? `(${sum} + ${diff}) ÷ 2 = ${big}`
      : `(${sum} - ${diff}) ÷ 2 = ${small}`;
    const opts = uniqOpts(ans, [askBig ? small : big, ans + 2, ans - 2, ans + 4]);
    return {
      t: 'c', subject: 'math', isOlympiad: true, tag: '📏 奥数·和差问题',
      q: `【奥数·和差问题】红狼和威龙一共有 ${sum} 枚勋章，红狼比威龙多 ${diff} 枚。请问${askBig ? '红狼' : '威龙'}有多少枚勋章？`,
      o: opts, a: String(ans),
      e: `用线段图思考：${formula}（枚）。口诀：大数 = (和 + 差) ÷ 2，小数 = (和 - 差) ÷ 2。`,
      anim: {
        title: '📏 和差问题 · 线段图大法',
        steps: [
          {
            visual: 'bars',
            data: { labelA: '红狼', labelB: '威龙', valA: big, valB: small, diff, sum, phase: 1 },
            caption: `第一步：画两条线段，红狼比威龙长出 ${diff} 枚，两条合起来一共 ${sum} 枚。`,
            say: `我们画两条线段，红狼比威龙多出来${diff}枚，两人的勋章合起来一共是${sum}枚。`
          },
          {
            visual: 'bars',
            data: { labelA: '红狼', labelB: '威龙', valA: big, valB: small, diff, sum, phase: 2, askBig },
            caption: askBig
              ? `第二步：给威龙补上 ${diff} 枚，两人就一样多！总数变成 ${sum} + ${diff} = ${sum + diff}。`
              : `第二步：把红狼多出的 ${diff} 枚先藏起来，两人就一样多！剩下 ${sum} - ${diff} = ${sum - diff}。`,
            say: askBig
              ? `给威龙补上${diff}枚，两人就一样多了，总数变成${sum + diff}枚，除以2就是红狼的数量！`
              : `把红狼多出的${diff}枚先藏起来，两人就一样多了，剩下${sum - diff}枚，除以2就是威龙的数量！`
          },
          {
            visual: 'formula',
            data: { lines: [`算式：${formula}（枚）`], rule: '💡 必背口诀：大数=(和+差)÷2，小数=(和-差)÷2' },
            caption: `答案是 ${ans} 枚！牢记和差口诀，一招通杀！`,
            say: `算出来答案是${ans}枚！记住口诀，大数等于和加差除以二，小数等于和减差除以二。`
          }
        ]
      }
    };
  }

  function genChickenRabbit() {
    const chickens = rand(2, 6);
    const rabbits = rand(2, 5);
    const heads = chickens + rabbits;
    const legs = chickens * 2 + rabbits * 4;
    const askRabbit = Math.random() < 0.5;
    const ans = askRabbit ? rabbits : chickens;
    const allChickenLegs = heads * 2;
    const extraLegs = legs - allChickenLegs;
    const opts = uniqOpts(ans, [askRabbit ? chickens : rabbits, ans + 1, ans - 1, ans + 2]);
    return {
      t: 'c', subject: 'math', isOlympiad: true, tag: '🐔 奥数·鸡兔同笼',
      q: `【奥数·鸡兔同笼】笼子里有鸡和兔共 ${heads} 只，数一数一共有 ${legs} 条腿。请问笼子里有几只${askRabbit ? '兔子' : '鸡'}？`,
      o: opts, a: String(ans),
      e: `假设全是鸡：${heads}×2=${allChickenLegs} 条腿，少了 ${legs}-${allChickenLegs}=${extraLegs} 条腿。每只兔比鸡多 2 条腿，所以兔有 ${extraLegs}÷2=${rabbits} 只，鸡有 ${heads}-${rabbits}=${chickens} 只。`,
      anim: {
        title: '🐔 鸡兔同笼 · 神奇假设法',
        steps: [
          {
            visual: 'chicken_rabbit',
            data: { heads, legs, allChickenLegs, extraLegs, rabbits, chickens, phase: 1 },
            caption: `第一步：吹声口哨，假设 ${heads} 只全都是鸡（每只 2 条腿），共有 ${heads} × 2 = ${allChickenLegs} 条腿。`,
            say: `我们用假设法！假设这${heads}只动物全都是鸡，每只两条腿，一共只有${allChickenLegs}条腿。`
          },
          {
            visual: 'chicken_rabbit',
            data: { heads, legs, allChickenLegs, extraLegs, rabbits, chickens, phase: 2 },
            caption: `第二步：实际有 ${legs} 条腿，多出 ${legs} - ${allChickenLegs} = ${extraLegs} 条腿！每把 1 只鸡换成兔就多 2 条腿。`,
            say: `可是题目说有${legs}条腿，比刚才多出了${extraLegs}条腿！因为每只兔子比鸡多2条腿。`
          },
          {
            visual: 'formula',
            data: {
              lines: [`兔子：${extraLegs} ÷ (4 - 2) = ${rabbits}（只）`, `小鸡：${heads} - ${rabbits} = ${chickens}（只）`],
              rule: '💡 假设法口诀：假设全是鸡，多腿除以二就是兔！'
            },
            caption: `所以有 ${rabbits} 只兔、${chickens} 只鸡，答案是 ${ans} 只！`,
            say: `用多出的${extraLegs}条腿除以2，立刻算出有${rabbits}只兔子，${chickens}只小鸡！记住口诀：假设全是鸡，多腿除以二就是兔！`
          }
        ]
      }
    };
  }

  function genCycle() {
    const colors = [
      { name: '红', hex: '#ef4444' },
      { name: '黄', hex: '#eab308' },
      { name: '蓝', hex: '#3b82f6' },
      { name: '绿', hex: '#22c55e' }
    ];
    const k = pick([3, 4]);
    const pattern = colors.slice(0, k);
    const pos = rand(14, 31);
    const groups = Math.floor(pos / k);
    const rem = pos % k;
    const ansObj = rem === 0 ? pattern[k - 1] : pattern[rem - 1];
    const pText = pattern.map(c => c.name).join('、');
    return {
      t: 'c', subject: 'math', isOlympiad: true, tag: '🔄 奥数·周期规律',
      q: `【奥数·周期问题】基地挂了一排彩旗，按「${pText}」的顺序循环排列，请问第 ${pos} 面彩旗是什么颜色？`,
      o: pattern.map(c => c.name + '色'), a: ansObj.name + '色',
      e: `每 ${k} 面为 1 组：${pos} ÷ ${k} = ${groups}（组）…… ${rem}（面）。${rem === 0 ? '正好整除，看每组最后 1 个，是' + ansObj.name + '色' : '余数是 ' + rem + '，看每组第 ' + rem + ' 个，是' + ansObj.name + '色'}！`,
      anim: {
        title: '🔄 周期规律 · 除法找余数',
        steps: [
          {
            visual: 'cycle',
            data: { pattern, pos, k, groups, rem, highlight: false },
            caption: `第一步：找循环周期！每 ${k} 面彩旗（${pText}）重复 1 次，所以周期 = ${k}。`,
            say: `先找出重复的规律，每${k}面彩旗为一组，依次是${pText}。`
          },
          {
            visual: 'cycle',
            data: { pattern, pos, k, groups, rem, highlight: true },
            caption: `第二步：用 ${pos} ÷ ${k} = ${groups} 组 …… 余 ${rem}。${rem === 0 ? '没有余数就看每组最后一个！' : '余数是 ' + rem + ' 就看每组第 ' + rem + ' 个！'}`,
            say: `用${pos}除以${k}，等于${groups}组余${rem}。${rem === 0 ? '正好整除没有余数，就看每组的最后一个' : '余数是' + rem + '，就看每组的第' + rem + '个'}，是${ansObj.name}色！`
          },
          {
            visual: 'formula',
            data: {
              lines: [`${pos} ÷ ${k} = ${groups}（组）…… ${rem}`, `答案：${ansObj.name}色`],
              rule: '💡 周期口诀：总数除以周期，有余看第几个，无余看最后一个！'
            },
            caption: `第 ${pos} 面彩旗是「${ansObj.name}色」！`,
            say: `记住口诀：总数除以周期，有余数看第几个，没余数看最后一个！`
          }
        ]
      }
    };
  }

  function genCleverCalc() {
    const a = pick([99, 199, 298, 98]);
    const b = rand(125, 365);
    const pad = a < 100 ? (100 - a) : (a < 200 ? (200 - a) : (300 - a));
    const roundA = a + pad;
    const ans = a + b;
    const opts = uniqOpts(ans, [ans + pad, ans - pad, ans + 10, ans - 10]);
    return {
      t: 'c', subject: 'math', isOlympiad: true, tag: '⚡ 奥数·巧算速算',
      q: `【奥数·巧算凑整】用最巧妙的方法口算：${a} + ${b} = ?`,
      o: opts, a: String(ans),
      e: `把 ${a} 看成整百数 ${roundA} - ${pad}，先算 ${roundA} + ${b} = ${roundA + b}，再减去多加的 ${pad}，得 ${ans}！`,
      anim: {
        title: '⚡ 巧算凑整 · 整百变身术',
        steps: [
          {
            visual: 'formula',
            data: { lines: [`原题：${a} + ${b}`, `发现：${a} 离整百数 ${roundA} 只差 ${pad}！`], rule: '凑整法：多加了多少，最后就要减回来' },
            caption: `第一步：观察发现 ${a} 非常接近整百数 ${roundA}（只差 ${pad}）。`,
            say: `硬算容易进位出错！你看${a}离整百数${roundA}只差${pad}。`
          },
          {
            visual: 'formula',
            data: { lines: [`先凑整：${roundA} + ${b} = ${roundA + b}`, `再还回去：${roundA + b} - ${pad} = ${ans}`], rule: `💡 答案 = ${ans}！多加必减，口算零失误！` },
            caption: `第二步：先算 ${roundA} + ${b} = ${roundA + b}，再减去多加的 ${pad}，秒出答案 ${ans}！`,
            say: `先把${a}变成${roundA}加上${b}等于${roundA + b}，再把刚才多加的${pad}减掉，答案就是${ans}！`
          }
        ]
      }
    };
  }

  function genReverse() {
    const start = rand(4, 12);
    const mul = pick([2, 3]);
    const add = rand(5, 15);
    const end = start * mul + add;
    const opts = uniqOpts(start, [start + 2, start - 2, start + 4, start + 1]);
    return {
      t: 'c', subject: 'math', isOlympiad: true, tag: '⏪ 奥数·倒推还原',
      q: `【奥数·还原问题】有一个神秘数字，先乘 ${mul}，再加上 ${add}，最后结果是 ${end}。这个神秘数字原来是多少？`,
      o: opts, a: String(start),
      e: `从结果倒着往回算：加变减、乘变除！先算 ${end} - ${add} = ${end - add}，再算 ${end - add} ÷ ${mul} = ${start}。`,
      anim: {
        title: '⏪ 还原问题 · 火车倒着开',
        steps: [
          {
            visual: 'flow',
            data: { start: '?', mul, add, mid: end - add, end, reverse: false },
            caption: `第一步：先按题目顺序画“正着开”的火车：？ → ×${mul} → +${add} → ${end}。`,
            say: `把题目画成一列小火车：神秘数字先乘${mul}，再加${add}，最后开到了${end}。`
          },
          {
            visual: 'flow',
            data: { start, mul, add, mid: end - add, end, reverse: true },
            caption: `第二步：让火车倒着开！加变减（${end} - ${add} = ${end - add}），乘变除（${end - add} ÷ ${mul} = ${start}）！`,
            say: `现在让小火车倒着开回来，加变减，乘变除！${end}减${add}等于${end - add}，再除以${mul}，答案就是${start}！`
          }
        ]
      }
    };
  }

  function genAge() {
    const kid = rand(7, 10);
    const diff = rand(24, 30);
    const dad = kid + diff;
    const years = rand(5, 12);
    const opts = uniqOpts(diff, [diff + years, diff - years, dad - years, diff + 2]);
    return {
      t: 'c', subject: 'math', isOlympiad: true, tag: '🎂 奥数·年龄问题',
      q: `【奥数·年龄问题】今年小羽 ${kid} 岁，爸爸 ${dad} 岁。请问 ${years} 年以后，爸爸比小羽大多少岁？`,
      o: opts, a: String(diff),
      e: `年龄差永远不变！今年爸爸比小羽大 ${dad} - ${kid} = ${diff} 岁，${years} 年后两人都长了 ${years} 岁，还是大 ${diff} 岁！`,
      anim: {
        title: '🎂 年龄问题 · 黄金铁律',
        steps: [
          {
            visual: 'bars',
            data: { labelA: '爸爸', labelB: '小羽', valA: dad, valB: kid, diff: '?', sum: dad + kid, phase: 1 },
            caption: `第一步：画两条线段表示今年爸爸 ${dad} 岁、小羽 ${kid} 岁，先想想两人今年相差几岁？`,
            say: `先画出线段图，今年爸爸${dad}岁，小羽${kid}岁。想一想，过了${years}年，爸爸和小羽是不是都同时长大了${years}岁？`
          },
          {
            visual: 'formula',
            data: {
              lines: [`${years} 年后：爸爸 ${dad + years} 岁，小羽 ${kid + years} 岁`, `还是相差：${dad + years} - ${kid + years} = ${diff}（岁）`],
              rule: '💡 黄金铁律：不管过多少年，两人的年龄差永远不变！'
            },
            caption: `不管过 ${years} 年还是 50 年，两人都同时长大，年龄差永远是 ${diff} 岁！`,
            say: `过了${years}年，爸爸和小羽都同时长了${years}岁，所以年龄差永远不变，还是大${diff}岁！`
          }
        ]
      }
    };
  }

  function genSegments() {
    const pts = pick([4, 5, 6]);
    const ans = pts * (pts - 1) / 2;
    const sumExpr = Array.from({ length: pts - 1 }, (_, i) => pts - 1 - i).join(' + ');
    const opts = uniqOpts(ans, [pts - 1, ans + 2, ans - 1, ans + 3]);
    return {
      t: 'c', subject: 'math', isOlympiad: true, tag: '📐 奥数·数线段',
      q: `【奥数·数图形】一条直线上依次标有 ${pts} 个点（A、B、C…），请问这条直线上最多可以数出多少条不同的线段？`,
      o: opts, a: String(ans),
      e: `打枪法数线段：从每个点往右连，共有 ${sumExpr} = ${ans}（条）！`,
      anim: {
        title: '📐 数线段 · 打枪法绝招',
        steps: [
          {
            visual: 'segments',
            data: { pts, showArcs: false },
            caption: `第一步：直线上共有 ${pts} 个点，共有 ${pts - 1} 段基本小线段。`,
            say: `直线上有${pts}个点，相邻两点之间共有${pts - 1}段基本小线段。`
          },
          {
            visual: 'segments',
            data: { pts, showArcs: true },
            caption: `第二步：用“打枪法”！从最左边的点依次往右打，连出 ${sumExpr} = ${ans} 条线段！`,
            say: `用打枪法从左往右数，第一枪打出${pts - 1}条，依次递减相加，${sumExpr}，一共是${ans}条线段！`
          },
          {
            visual: 'formula',
            data: { lines: [`算式：${sumExpr} = ${ans}（条）`], rule: '💡 绝招口诀：有 n 个点，就从 (n-1) 一直加到 1！' },
            caption: `答案是 ${ans} 条！不管是数线段、数角还是数三角形，全用这一招！`,
            say: `记住口诀：有几个点，就从比它少1的数一直加到1，答案是${ans}条！`
          }
        ]
      }
    };
  }

  const GENERATORS = [genTree, genSumDiff, genChickenRabbit, genCycle, genCleverCalc, genReverse, genAge, genSegments];

  BANK.olympiad = function (n) {
    const count = n || 6;
    const pool = GENERATORS.slice().sort(() => Math.random() - 0.5);
    const out = [];
    for (let i = 0; i < count; i++) {
      out.push(pool[i % pool.length]());
    }
    return out;
  };
})();
