// Luli's math games (6th grade): exercise generators with hints. No UI here – app.js draws the screens.
// LULI_MATH[game].kinds[kind].make() returns one exercise:
//   q     the exercise (html)            opts  4 options [{ k: key, h: html }], in random order
//   a     key of the right option        hints [rule, first step with this exercise's numbers]
//   sol   the full worked solution       sig   text that identifies the exercise (no repeats in a round)
// All values are computed with whole numbers, never with floating point.
(function () {
  'use strict';
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = a => a[rnd(0, a.length - 1)];
  const chance = p => Math.random() < p;
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
  const mx = s => `<span class="mx" dir="ltr">${s}</span>`; // a piece of math inside Hebrew text
  const MINUS = '−';
  // the right answer and the first 3 wrong ones that are different from it and from each other
  function options(ans, wrong, key, html, ok) {
    const seen = new Set([key(ans)]), out = [ans];
    for (const w of wrong) {
      if (out.length === 4) break;
      if (!ok(w) || seen.has(key(w))) continue;
      seen.add(key(w)); out.push(w);
    }
    return out.length === 4 ? shuffle(out.map(x => ({ k: key(x), h: mx(html(x)) }))) : null;
  }
  // make() may return null when the numbers don't fit; then try again
  const retry = make => () => { for (let i = 0; i < 500; i++) { const q = make(); if (q && q.opts) return q; } throw new Error('luli-math: no exercise'); };

  // ---------- 1. fractions and mixed numbers ----------
  const red = f => { const g = gcd(f.n, f.d) || 1; return { n: f.n / g, d: f.d / g }; };
  const bar = (n, d) => `<span class="fr"><b>${n}</b><b>${d}</b></span>`;
  // a whole / simple / mixed number
  const frac = f => {
    if (f.d === 1) return String(f.n);
    const w = Math.floor(f.n / f.d), r = f.n % f.d;
    return !r ? String(w) : w ? `<span class="mixed">${w}${bar(r, f.d)}</span>` : bar(r, f.d);
  };
  const isMixed = f => f.d > 1 && f.n > f.d;
  const fKey = f => { const r = red(f); return r.n + '/' + r.d; };
  // mostly simple fractions: about 1 exercise in 6 has a mixed number (Roy's request)
  const MIXED = 0.08;
  function randFrac(dens, mixed, whole) {
    if (whole && chance(whole)) return { n: rnd(2, 6), d: 1 };
    const d = pick(dens);
    let n; do { n = rnd(1, d - 1); } while (gcd(n, d) > 1);
    return { n: n + (chance(mixed) ? rnd(1, 3) * d : 0), d };
  }
  const fracOpts = (ans, wrong) => options(ans, [...wrong,
    { n: ans.n + 1, d: ans.d }, { n: ans.n - 1, d: ans.d }, { n: ans.n + ans.d, d: ans.d }, { n: ans.n, d: ans.d + 1 }, { n: ans.n + 2, d: ans.d }],
  fKey, f => frac(red(f)), f => f.n > 0 && f.d > 0 && Number.isInteger(f.n) && red(f).d <= 120);
  // "first turn mixed numbers into fractions"
  const improperStep = (a, b) => [a, b].filter(isMixed).map(f => mx(`${frac(f)} = ${bar(f.n, f.d)}`)).join(' , ');

  function fracAddSub() {
    const dens = [2, 3, 4, 5, 6, 8, 9, 10, 12];
    let a = randFrac(dens, MIXED), b = randFrac(dens, MIXED);
    const plus = chance(0.5);
    if (!plus && a.n * b.d < b.n * a.d) [a, b] = [b, a];
    const L = a.d * b.d / gcd(a.d, b.d), op = plus ? '+' : MINUS;
    if (L > 36 || (a.d === b.d && chance(0.7))) return null;
    const x = a.n * L / a.d, y = b.n * L / b.d, r = plus ? x + y : x - y;
    if (r <= 0) return null;
    const ans = red({ n: r, d: L }), mixed = isMixed(a) || isMixed(b);
    const same = a.d === b.d, verb = plus ? 'מחברים' : 'מחסרים';
    const conv = [a, b].filter(f => f.d !== L).map(f => mx(`${bar(f.n, f.d)} = ${bar(f.n * L / f.d, L)}`)).join(' , ');
    return {
      q: `${frac(a)} ${op} ${frac(b)}`, a: fKey(ans), sig: `${fKey(a)}${op}${fKey(b)}`,
      opts: fracOpts(ans, shuffle([
        { n: plus ? a.n + b.n : Math.abs(a.n - b.n), d: plus ? a.d + b.d : Math.abs(a.d - b.d) }, // top with top, bottom with bottom
        { n: plus ? a.n + b.n : Math.abs(a.n - b.n), d: L },                                      // forgot to expand the tops
        { n: r + (chance(0.5) ? 1 : -1), d: L }, { n: r + L, d: L },
      ])),
      hints: [
        (mixed ? 'קודם הופכים כל מספר מעורב לשבר. ' : '') + (same
          ? `<b>המכנים כבר שווים</b>, אז ${verb} רק את המונים והמכנה נשאר.`
          : `מוצאים <b>מכנה משותף</b>, ואז ${verb} רק את המונים. המכנה נשאר אותו דבר.`),
        (mixed ? improperStep(a, b) + '<br>' : '') + (same ? `המכנה הוא ${L}. ${verb} את המונים: ${mx(`${x} ${op} ${y}`)}`
          : `המכנה המשותף של ${a.d} ו-${b.d} הוא <b>${L}</b>:<br>${conv}`),
      ],
      sol: mx(`${bar(x, L)} ${op} ${bar(y, L)} = ${bar(r, L)}`) + (ans.d !== L || isMixed(ans) ? ' ומפשטים: ' + mx(`${bar(r, L)} = ${frac(ans)}`) : ''),
    };
  }
  const oneNote = (a, b) => a.d === 1 || b.d === 1 ? 'מספר שלם כותבים כשבר עם מכנה 1. ' : '';
  function fracMul() {
    const dens = [2, 3, 4, 5, 6, 7, 8, 9], a = randFrac(dens, MIXED), b = randFrac(dens, MIXED, 0.1);
    const n = a.n * b.n, d = a.d * b.d, ans = red({ n, d }), mixed = isMixed(a) || isMixed(b);
    if (ans.d > 40 || n > 200) return null;
    const wa = Math.floor(a.n / a.d), wb = Math.floor(b.n / b.d);
    return {
      q: `${frac(a)} × ${frac(b)}`, a: fKey(ans), sig: `${fKey(a)}×${fKey(b)}`,
      opts: fracOpts(ans, shuffle([
        { n: a.n * b.d, d: a.d * b.n },                                     // multiplied by the reciprocal
        { n: a.n * b.n, d: a.d + b.d },                                     // added the bottoms
        ...(wa && wb ? [{ n: wa * wb * d + (a.n % a.d) * (b.n % b.d), d }] : []), // wholes and fractions separately
        { n: n + (chance(0.5) ? 1 : -1), d }, { n: a.n + b.n, d },
      ])),
      hints: [
        (mixed ? 'קודם הופכים כל מספר מעורב לשבר. ' : '') + oneNote(a, b) + '<b>מונה כפול מונה, מכנה כפול מכנה.</b>',
        (mixed ? improperStep(a, b) + '<br>' : '') + mx(`${bar(a.n, a.d)} × ${bar(b.n, b.d)} = ${bar(`${a.n} × ${b.n}`, `${a.d} × ${b.d}`)}`),
      ],
      sol: mx(`${bar(a.n, a.d)} × ${bar(b.n, b.d)} = ${bar(n, d)}`) + (ans.d !== d || isMixed(ans) ? ' ומפשטים: ' + mx(`${bar(n, d)} = ${frac(ans)}`) : ''),
    };
  }
  function fracDiv() {
    const dens = [2, 3, 4, 5, 6, 7, 8, 9], a = randFrac(dens, MIXED, 0.1), b = randFrac(dens, MIXED, 0.1);
    if (a.d === 1 && b.d === 1) return null;
    const n = a.n * b.d, d = a.d * b.n, ans = red({ n, d }), mixed = isMixed(a) || isMixed(b);
    if (ans.d > 40 || n > 200 || n === d) return null;
    return {
      q: `${frac(a)} : ${frac(b)}`, a: fKey(ans), sig: `${fKey(a)}:${fKey(b)}`,
      opts: fracOpts(ans, shuffle([
        { n: a.n * b.n, d: a.d * b.d }, // multiplied without flipping
        { n: d, d: n },                 // flipped the wrong fraction
        { n: n + (chance(0.5) ? 1 : -1), d }, { n: n + d, d },
      ])),
      hints: [
        (mixed ? 'קודם הופכים כל מספר מעורב לשבר. ' : '') + oneNote(a, b) + '<b>כפל בהופכי:</b> השבר הראשון נשאר, החילוק הופך לכפל, והשבר השני מתהפך.',
        (mixed ? improperStep(a, b) + '<br>' : '') + `ההופכי של ${mx(bar(b.n, b.d))} הוא ${mx(bar(b.d, b.n))}, לכן:<br>` + mx(`${bar(a.n, a.d)} : ${bar(b.n, b.d)} = ${bar(a.n, a.d)} × ${bar(b.d, b.n)}`),
      ],
      sol: mx(`${bar(a.n, a.d)} × ${bar(b.d, b.n)} = ${bar(n, d)}`) + (ans.d !== d || isMixed(ans) ? ' ומפשטים: ' + mx(`${bar(n, d)} = ${frac(ans)}`) : ''),
    };
  }

  // ---------- 2. decimals: { v, p } means v / 10^p ----------
  const fixed = (v, p) => { if (!p) return String(v); const s = String(v).padStart(p + 1, '0'); return s.slice(0, -p) + '.' + s.slice(-p); };
  const trim = (v, p) => { while (p > 0 && v % 10 === 0) { v /= 10; p--; } return { v, p }; };
  const dec = (v, p) => { const t = trim(v, p); return fixed(t.v, t.p); };
  const noZero = (a, b) => { let v; do { v = rnd(a, b); } while (v % 10 === 0); return v; };
  const places = n => n === 1 ? 'מקום אחד' : n === 2 ? 'שני מקומות' : n === 3 ? 'שלושה מקומות' : n + ' מקומות';
  const digits = n => n === 1 ? 'ספרה אחת' : n === 2 ? 'שתי ספרות' : n === 3 ? 'שלוש ספרות' : n + ' ספרות';
  const decOpts = (ans, wrong) => options(ans, wrong, x => dec(x.v, x.p), x => dec(x.v, x.p), x => x.v > 0 && Number.isInteger(x.v) && trim(x.v, x.p).p <= 5);
  // two numbers one under the other, point under point
  const column = (a, b, op) => `<span class="col" dir="ltr"><span>${a}</span><span><i>${op}</i>${b}</span></span>`;

  function decAddSub() {
    const plus = chance(0.5), op = plus ? '+' : MINUS;
    const one = p => ({ v: p === 0 ? rnd(2, 30) : p === 1 ? noZero(11, 299) : noZero(101, 1499), p });
    const [p1, p2] = pick([[1, 2], [2, 1], [1, 2], [2, 1], [1, 1], [2, 2], [0, 2], [0, 1], [2, 0]]);
    let a = one(p1), b = one(p2);
    const P = Math.max(p1, p2), up = x => x.v * 10 ** (P - x.p);
    if (!plus && up(a) < up(b)) [a, b] = [b, a];
    const x = up(a), y = up(b), r = plus ? x + y : x - y;
    if (r <= 0) return null;
    const pad = [a, b].filter(z => z.p < P).map(z => mx(`${dec(z.v, z.p)} = ${fixed(up(z), P)}`)).join(' , ');
    const u = 10 ** (P - 1);
    return {
      q: `${dec(a.v, a.p)} ${op} ${dec(b.v, b.p)}`, a: dec(r, P), sig: `${dec(a.v, a.p)}${op}${dec(b.v, b.p)}`,
      opts: decOpts({ v: r, p: P }, shuffle([
        { v: plus ? a.v + b.v : Math.abs(a.v - b.v), p: P }, // lined up the last digits instead of the points
        { v: r + (chance(0.5) ? 1 : -1) * 10 * u, p: P }, { v: r + (chance(0.5) ? 1 : -1) * u, p: P },
      ]).concat([{ v: r + 2 * u, p: P }, { v: r + 20 * u, p: P }, { v: r + 3 * u, p: P }])),
      hints: [
        '<b>נקודה מתחת לנקודה:</b> כותבים את המספרים זה מתחת לזה כך שהנקודות העשרוניות נמצאות באותו טור' + (a.p !== b.p ? ', ומשלימים אפסים בסוף המספר הקצר.' : '.'),
        (pad ? `משלימים אפסים: ${pad}` : 'כותבים במאונך:') + column(fixed(x, P), fixed(y, P), op),
      ],
      sol: mx(`${fixed(x, P)} ${op} ${fixed(y, P)} = ${fixed(r, P)}`) + (dec(r, P) !== fixed(r, P) ? ` (${mx(`= ${dec(r, P)}`)})` : ''),
    };
  }
  function decMul() {
    if (chance(0.25)) {
      const k = rnd(1, 3), p = rnd(1, 3), v = noZero(11, 999), t = 10 ** k, ans = { v: v * t, p };
      return {
        q: `${dec(v, p)} × ${t}`, a: dec(ans.v, p), sig: `${dec(v, p)}×${t}`,
        opts: decOpts(ans, [{ v: v * t * 10, p }, { v: v * t, p: p + 1 }, { v, p: p + k }, { v: v * t * 100, p }]),
        hints: [`<b>כפל ב-10, 100 או 1000:</b> מזיזים את הנקודה <b>ימינה</b> לפי מספר האפסים. אם נגמרות הספרות מוסיפים 0.`,
          `ב-${t} יש ${k === 1 ? 'אפס אחד' : k === 2 ? 'שני אפסים' : 'שלושה אפסים'}, אז מזיזים את הנקודה של ${mx(dec(v, p))} ימינה ${places(k)}.`],
        sol: mx(`${dec(v, p)} × ${t} = ${dec(ans.v, p)}`) + ` – הנקודה זזה ${places(k)} ימינה.`,
      };
    }
    const p1 = rnd(1, 2), p2 = pick([0, 1, 1]), a = noZero(2, 65), b = p2 ? noZero(2, 25) : rnd(2, 9), c = p1 + p2, r = a * b;
    return {
      q: `${dec(a, p1)} × ${dec(b, p2)}`, a: dec(r, c), sig: `${dec(a, p1)}×${dec(b, p2)}`,
      opts: decOpts({ v: r, p: c }, shuffle([{ v: r * 10, p: c }, { v: r, p: c + 1 }, { v: r + (chance(0.5) ? b : -b), p: c }]).concat([{ v: r * 100, p: c }, { v: r + 2 * b, p: c }])),
      hints: [
        'כופלים <b>בלי הנקודה</b>, כאילו אלה מספרים שלמים. בסוף סופרים כמה ספרות יש אחרי הנקודה בשני המספרים <b>ביחד</b>, וזה מספר הספרות אחרי הנקודה בתוצאה.',
        `בלי הנקודה: ${mx(`${a} × ${b}`)}.<br>אחרי הנקודה יש ב-${mx(dec(a, p1))} ${digits(p1)}` + (p2 ? ` וב-${mx(dec(b, p2))} ${digits(p2)}` : '') + `, אז בתוצאה מזיזים את הנקודה <b>שמאלה ${places(c)}</b>.`,
      ],
      sol: mx(`${a} × ${b} = ${r}`) + `, מזיזים את הנקודה ${places(c)} שמאלה: ` + mx(fixed(r, c) + (dec(r, c) !== fixed(r, c) ? ` = ${dec(r, c)}` : '')),
    };
  }
  function decDiv() {
    const type = Math.random();
    if (type < 0.25) {
      const k = rnd(1, 3), p = rnd(0, 2), v = noZero(11, 999), t = 10 ** k;
      return {
        q: `${dec(v, p)} : ${t}`, a: dec(v, p + k), sig: `${dec(v, p)}:${t}`,
        opts: decOpts({ v, p: p + k }, [{ v, p: p + k + 1 }, { v: v * 10, p: p + k }, { v: v * t, p }, { v: v * 100, p: p + k }]),
        hints: ['<b>חילוק ב-10, 100 או 1000:</b> מזיזים את הנקודה <b>שמאלה</b> לפי מספר האפסים. אם נגמרות הספרות מוסיפים 0 משמאל.',
          `ב-${t} יש ${k === 1 ? 'אפס אחד' : k === 2 ? 'שני אפסים' : 'שלושה אפסים'}, אז מזיזים את הנקודה של ${mx(dec(v, p))} שמאלה ${places(k)}.` + (p ? '' : ' (במספר שלם הנקודה נמצאת בסוף המספר.)')],
        sol: mx(`${dec(v, p)} : ${t} = ${dec(v, p + k)}`) + ` – הנקודה זזה ${places(k)} שמאלה.`,
      };
    }
    if (type < 0.55) { // a decimal divided by a whole number
      const qp = rnd(1, 2), q = noZero(11, 99), d = rnd(2, 9), v = q * d;
      if (v % 10 === 0) return null;
      return {
        q: `${dec(v, qp)} : ${d}`, a: dec(q, qp), sig: `${dec(v, qp)}:${d}`,
        opts: decOpts({ v: q, p: qp }, shuffle([{ v: q * 10, p: qp }, { v: q, p: qp + 1 }, { v: q + (chance(0.5) ? 1 : -1), p: qp }]).concat([{ v: q + 10, p: qp }])),
        hints: ['המחלק הוא מספר שלם, אז <b>מחלקים בלי הנקודה</b>, ובתוצאה יש אותו מספר ספרות אחרי הנקודה כמו במספר שמחלקים.',
          `בלי הנקודה: ${mx(`${v} : ${d}`)}. ב-${mx(dec(v, qp))} יש ${digits(qp)} אחרי הנקודה, וכך גם בתוצאה.`],
        sol: mx(`${v} : ${d} = ${q}`) + `, ועם ${digits(qp)} אחרי הנקודה: ` + mx(dec(q, qp)),
      };
    }
    const dp = pick([1, 1, 2]), dv = noZero(2, 25), qp = pick([0, 0, 1]), q = qp ? noZero(11, 49) : rnd(2, 30);
    const v = q * dv, p = qp + dp, t = 10 ** dp, moved = dec(v, qp);
    if (v > 999) return null;
    return {
      q: `${dec(v, p)} : ${dec(dv, dp)}`, a: dec(q, qp), sig: `${dec(v, p)}:${dec(dv, dp)}`,
      opts: decOpts({ v: q, p: qp }, shuffle([{ v: q * 10, p: qp }, { v: q, p: qp + 1 }, { v: q + (chance(0.5) ? 1 : -1), p: qp }]).concat([{ v: q * 100, p: qp }, { v: q + 2, p: qp }])),
      hints: ['הופכים את המחלק למספר שלם: <b>מזיזים את הנקודה ימינה אותו מספר מקומות בשני המספרים</b>. התוצאה לא משתנה.',
        `מזיזים את הנקודה ${places(dp)} ימינה בשני המספרים (כפול ${t}):<br>` + mx(`${dec(v, p)} : ${dec(dv, dp)} = ${moved} : ${dv}`)],
      sol: mx(`${dec(v, p)} : ${dec(dv, dp)} = ${moved} : ${dv} = ${dec(q, qp)}`),
    };
  }

  // ---------- 3. negative numbers ----------
  const num = n => n < 0 ? MINUS + -n : String(n);
  const par = n => n < 0 ? `(${num(n)})` : String(n); // a negative number after an operation sign gets brackets
  const intOpts = (ans, wrong) => options(ans, [...wrong, ans + 1, ans - 1, ans + 2, ans - 2, ans + 10], String, num, x => Number.isInteger(x));
  const nonZero = m => { let n; do { n = rnd(-m, m); } while (!n); return n; };

  function negAddSub() {
    const a = nonZero(20), b = nonZero(20), plus = chance(0.5), op = plus ? '+' : MINUS;
    const c = plus ? b : -b, r = a + c; // the exercise is always a + c
    if (!r || (a > 0 && b > 0 && r > 0)) return null;
    const simple = `${num(a)} ${c > 0 ? '+' : MINUS} ${Math.abs(c)}`, A = Math.abs(a), C = Math.abs(c), far = A > C ? a : c;
    const rule = a > 0 && c > 0 ? `עכשיו מחברים כרגיל: ${mx(`${A} + ${C}`)}.`
      : a < 0 && c < 0 ? `מתחילים במספר שלילי ויורדים עוד: מחברים ${mx(`${A} + ${C}`)} ושמים <b>מינוס</b> לפני התוצאה.`
        : `הסימנים שונים: מחסרים את הקטן מהגדול, ${mx(`${Math.max(A, C)} ${MINUS} ${Math.min(A, C)}`)}, והתוצאה היא <b>${far < 0 ? 'שלילית' : 'חיובית'}</b>, כי ${mx(String(Math.abs(far)))} גדול יותר ו${far < 0 ? 'לפניו יש מינוס' : 'לפניו יש פלוס'}.`;
    const h1 = b < 0 ? (plus ? `<b>פלוס ומינוס צמודים הופכים למינוס:</b> להוסיף מספר שלילי זה כמו לחסר.` : `<b>שני מינוסים צמודים הופכים לפלוס:</b> לחסר מספר שלילי זה כמו לחבר.`)
      : `חושבים על <b>ציר המספרים</b>: מתחילים במספר ${mx(num(a))} וזזים ${b === 1 ? 'צעד אחד' : b + ' צעדים'} ${plus ? 'ימינה (פלוס)' : 'שמאלה (מינוס)'}.`;
    return {
      q: `${num(a)} ${op} ${par(b)}`, a: String(r), sig: `${a}${op}${b}`,
      opts: intOpts(r, shuffle([-r, a - c, c - a])),
      hints: [h1, (b < 0 ? mx(`${num(a)} ${op} ${par(b)} = ${simple}`) + '<br>' : '') + rule],
      sol: mx(`${num(a)} ${op} ${par(b)} ${b < 0 ? `= ${simple} ` : ''}= ${num(r)}`),
    };
  }
  function negMulDiv() {
    const x = rnd(2, 12), y = rnd(2, 12), [s, t] = pick([[1, -1], [-1, 1], [-1, -1]]), mul = chance(0.5);
    const a = mul ? s * x : s * x * y, b = t * y, r = mul ? a * b : a / b, op = mul ? '×' : ':';
    const same = s === t, A = Math.abs(a), B = Math.abs(b);
    return {
      q: `${num(a)} ${op} ${par(b)}`, a: String(r), sig: `${a}${op}${b}`,
      opts: intOpts(r, [-r, ...shuffle(mul ? [r + a, r - a, -(r + a)] : [r + 1, r - 1, -r + 1, a - b])]),
      hints: ['<b>סימנים שווים – התוצאה חיובית. סימנים שונים – התוצאה שלילית.</b> זה נכון גם בכפל וגם בחילוק.',
        `קודם מחשבים בלי הסימנים: ${mx(`${A} ${op} ${B}`)}.<br>עכשיו הסימן: ${same ? 'שני המספרים שליליים (סימנים שווים), אז התוצאה <b>חיובית</b>' : 'מספר אחד שלילי ואחד חיובי (סימנים שונים), אז התוצאה <b>שלילית</b>'}.`],
      sol: mx(`${A} ${op} ${B} = ${Math.abs(r)}`) + `, ${same ? 'סימנים שווים' : 'סימנים שונים'}: ` + mx(`${num(a)} ${op} ${par(b)} = ${num(r)}`),
    };
  }

  // ---------- 4. equations ----------
  const X = '<i class="xv">X</i>';
  const sides = 'משני האגפים';
  // eq = the exercise, steps = the equations after each step, check = the left side with the answer in it
  const equation = (eq, x, wrong, hints, steps, check) => ({
    q: eq, a: String(x), sig: eq, opts: options(x, [...shuffle(wrong), x + 1, x - 1, x + 2, x + 3], String, n => `${X} = ${num(n)}`, n => Number.isInteger(n) && n > 0),
    hints, sol: steps.map(mx).join(' ⬅️ ') + `<br>בדיקה: ${mx(check)} ✓`,
  });
  const EQ_ONE = [
    () => { const x = rnd(2, 30), a = rnd(2, 30), b = x + a; return equation(`${X} + ${a} = ${b}`, x, [b + a, a, b],
      [`ליד ${X} יש <b>חיבור</b>. הפעולה ההפוכה היא <b>חיסור</b>, ועושים אותה בשני האגפים.`, `מחסרים ${a} ${sides}: ${mx(`${X} = ${b} ${MINUS} ${a}`)}`],
      [`${X} = ${b} ${MINUS} ${a}`, `${X} = ${x}`], `${x} + ${a} = ${b}`); },
    () => { const x = rnd(6, 40), a = rnd(2, x - 1), b = x - a; return equation(`${X} ${MINUS} ${a} = ${b}`, x, [Math.abs(b - a), b, x - 10],
      [`ליד ${X} יש <b>חיסור</b>. הפעולה ההפוכה היא <b>חיבור</b>, ועושים אותה בשני האגפים.`, `מוסיפים ${a} לשני האגפים: ${mx(`${X} = ${b} + ${a}`)}`],
      [`${X} = ${b} + ${a}`, `${X} = ${x}`], `${x} ${MINUS} ${a} = ${b}`); },
    () => { const x = rnd(2, 20), b = rnd(2, 20), a = x + b; return equation(`${a} ${MINUS} ${X} = ${b}`, x, [a + b, b, a],
      [`כאן מחסרים את ${X} עצמו. כדי להיפטר מהמינוס <b>מוסיפים ${X} לשני האגפים</b>.`, `מקבלים ${mx(`${a} = ${b} + ${X}`)}. עכשיו מחסרים ${b} ${sides}: ${mx(`${X} = ${a} ${MINUS} ${b}`)}`],
      [`${a} = ${b} + ${X}`, `${X} = ${a} ${MINUS} ${b}`, `${X} = ${x}`], `${a} ${MINUS} ${x} = ${b}`); },
    () => { const x = rnd(2, 12), a = rnd(2, 12), b = a * x; return equation(`${a}${X} = ${b}`, x, [b - a, a * b, a],
      [`${mx(`${a}${X}`)} פירושו ${a} <b>כפול</b> ${X}. הפעולה ההפוכה לכפל היא <b>חילוק</b>.`, `מחלקים את שני האגפים ב-${a}: ${mx(`${X} = ${b} : ${a}`)}`],
      [`${X} = ${b} : ${a}`, `${X} = ${x}`], `${a} × ${x} = ${b}`); },
    () => { const b = rnd(2, 12), a = rnd(2, 10), x = a * b; return equation(`${X} : ${a} = ${b}`, x, [a + b, b, x + a, x - a],
      [`${X} <b>מחולק</b> ב-${a}. הפעולה ההפוכה לחילוק היא <b>כפל</b>.`, `כופלים את שני האגפים ב-${a}: ${mx(`${X} = ${b} × ${a}`)}`],
      [`${X} = ${b} × ${a}`, `${X} = ${x}`], `${x} : ${a} = ${b}`); },
  ];
  const EQ_TWO = [
    () => { const x = rnd(2, 12), a = rnd(2, 9), b = rnd(1, 20), c = a * x + b; return equation(`${a}${X} + ${b} = ${c}`, x, [(c + b) / a, c - b, c - b - a, x + a],
      [`קודם נפרדים מהמספר שרחוק יותר מ-${X}: <b>מחסרים ${b} ${sides}</b>. רק אחר כך מטפלים במספר שכופל את ${X}.`, `${mx(`${a}${X} = ${c} ${MINUS} ${b} = ${c - b}`)}<br>עכשיו <b>מחלקים</b> את שני האגפים ב-${a}.`],
      [`${a}${X} = ${c - b}`, `${X} = ${c - b} : ${a}`, `${X} = ${x}`], `${a} × ${x} + ${b} = ${c}`); },
    () => { const x = rnd(2, 12), a = rnd(2, 9), b = rnd(1, Math.min(20, a * x - 1)), c = a * x - b; return equation(`${a}${X} ${MINUS} ${b} = ${c}`, x, [(c - b) / a, c + b, c + b - a, x + a],
      [`קודם נפרדים מהמספר שרחוק יותר מ-${X}: <b>מוסיפים ${b} לשני האגפים</b>. רק אחר כך מטפלים במספר שכופל את ${X}.`, `${mx(`${a}${X} = ${c} + ${b} = ${c + b}`)}<br>עכשיו <b>מחלקים</b> את שני האגפים ב-${a}.`],
      [`${a}${X} = ${c + b}`, `${X} = ${c + b} : ${a}`, `${X} = ${x}`], `${a} × ${x} ${MINUS} ${b} = ${c}`); },
    () => { const k = rnd(2, 10), a = rnd(2, 6), x = a * k, b = rnd(1, 15), c = k + b; return equation(`${X} : ${a} + ${b} = ${c}`, x, [(c + b) * a, k, c * a, x + a],
      [`קודם נפרדים מהמספר ${b} שמחברים: <b>מחסרים ${b} ${sides}</b>. אחר כך מבטלים את החילוק בעזרת כפל.`, `${mx(`${X} : ${a} = ${c} ${MINUS} ${b} = ${k}`)}<br>עכשיו <b>כופלים</b> את שני האגפים ב-${a}.`],
      [`${X} : ${a} = ${k}`, `${X} = ${k} × ${a}`, `${X} = ${x}`], `${x} : ${a} + ${b} = ${c}`); },
    () => { const k = rnd(3, 12), a = rnd(2, 6), x = a * k, b = rnd(1, k - 1), c = k - b; return equation(`${X} : ${a} ${MINUS} ${b} = ${c}`, x, [Math.abs(c - b) * a, k, c * a, x + a],
      [`קודם נפרדים מהמספר ${b} שמחסרים: <b>מוסיפים ${b} לשני האגפים</b>. אחר כך מבטלים את החילוק בעזרת כפל.`, `${mx(`${X} : ${a} = ${c} + ${b} = ${k}`)}<br>עכשיו <b>כופלים</b> את שני האגפים ב-${a}.`],
      [`${X} : ${a} = ${k}`, `${X} = ${k} × ${a}`, `${X} = ${x}`], `${x} : ${a} ${MINUS} ${b} = ${c}`); },
    () => { const x = rnd(2, 10), a = rnd(2, 6), c = rnd(1, 20), b = c + a * x; return equation(`${b} ${MINUS} ${a}${X} = ${c}`, x, [(b + c) / a, b - c, x + a, b - c - a],
      [`כדי להיפטר מהמינוס <b>מוסיפים ${mx(`${a}${X}`)} לשני האגפים</b>, וכך ${X} נהיה חיובי.`, `${mx(`${b} = ${c} + ${a}${X}`)}<br>מחסרים ${c} ${sides}: ${mx(`${a}${X} = ${b - c}`)}, ואז <b>מחלקים</b> ב-${a}.`],
      [`${b} = ${c} + ${a}${X}`, `${a}${X} = ${b - c}`, `${X} = ${x}`], `${b} ${MINUS} ${a} × ${x} = ${c}`); },
  ];
  const EQ_BOTH = [
    () => { const x = rnd(2, 10), c = rnd(2, 5), k = rnd(2, 5), a = c + k, b = nonZero(12), d = k * x + b; if (d <= 0) return null;
      const s = b > 0 ? '+' : MINUS, B = Math.abs(b);
      return equation(`${a}${X} ${s} ${B} = ${c}${X} + ${d}`, x, [(d + b) / k, d - b, (d - b) / (a + c), x + c],
        [`יש ${X} בשני האגפים. קודם אוספים את כל ה-${X} לצד אחד: <b>מחסרים ${mx(`${c}${X}`)} ${sides}</b>.`, `${mx(`${k}${X} ${s} ${B} = ${d}`)}<br>עכשיו ${b > 0 ? `מחסרים ${B} ${sides}` : `מוסיפים ${B} לשני האגפים`}, ואז מחלקים ב-${k}.`],
        [`${k}${X} ${s} ${B} = ${d}`, `${k}${X} = ${d - b}`, `${X} = ${x}`], `${a} × ${x} ${s} ${B} = ${c} × ${x} + ${d} = ${a * x + b}`); },
    () => { const x = rnd(3, 12), a = rnd(2, 8), plus = chance(0.5), b = plus ? rnd(1, 10) : rnd(1, x - 1), s = plus ? '+' : MINUS, inside = plus ? x + b : x - b, c = a * inside;
      return equation(`${a}(${X} ${s} ${b}) = ${c}`, x, [inside, plus ? inside + b : Math.abs(inside - b), c - a, plus ? c / a + a : x + a],
        [`${a} כופל את כל הסוגריים. קודם <b>מחלקים את שני האגפים ב-${a}</b>, וכך נשאר רק מה שבתוך הסוגריים.`, `${mx(`${X} ${s} ${b} = ${c} : ${a} = ${inside}`)}<br>עכשיו ${plus ? `מחסרים ${b} ${sides}` : `מוסיפים ${b} לשני האגפים`}.`],
        [`${X} ${s} ${b} = ${inside}`, `${X} = ${inside} ${plus ? MINUS : '+'} ${b}`, `${X} = ${x}`], `${a} × (${x} ${s} ${b}) = ${c}`); },
    () => { const x = rnd(2, 12), a = rnd(3, 8), c = rnd(2, 6), plus = a <= c || chance(0.5), k = plus ? a + c : a - c, d = k * x; if (k < 2) return null;
      const s = plus ? '+' : MINUS;
      return equation(`${a}${X} ${s} ${c}${X} = ${d}`, x, [d / a, d / c, d / (a * c), d - k, x + k],
        [`קודם <b>מחברים את האיברים הדומים</b>: כמה ${X} יש ביחד?`, `${mx(`${a}${X} ${s} ${c}${X} = ${k}${X}`)}, כלומר ${mx(`${k}${X} = ${d}`)}<br>עכשיו <b>מחלקים</b> את שני האגפים ב-${k}.`],
        [`${k}${X} = ${d}`, `${X} = ${d} : ${k}`, `${X} = ${x}`], `${a} × ${x} ${s} ${c} × ${x} = ${d}`); },
  ];

  const kind = (label, make) => ({ label, make: retry(make) });
  window.LULI_MATH = {
    luFrac: { title: 'שברים', emoji: '🍕', tile: 'tile-orange', sub: 'חיבור, חיסור, כפל וחילוק', ask: 'כמה זה? (התשובות מצומצמות)',
      kinds: { add: kind('➕➖ חיבור וחיסור', fracAddSub), mul: kind('✖️ כפל', fracMul), div: kind('➗ חילוק', fracDiv) } },
    luDec: { title: 'שברים עשרוניים', emoji: '🔟', tile: 'tile-blue', sub: 'לאן זזה הנקודה?', ask: 'כמה זה?',
      kinds: { add: kind('➕➖ חיבור וחיסור', decAddSub), mul: kind('✖️ כפל', decMul), div: kind('➗ חילוק', decDiv) } },
    luNeg: { title: 'מספרים שליליים', emoji: '🌡️', tile: 'tile-indigo', sub: 'מתחת לאפס: פלוס ומינוס', ask: 'כמה זה?',
      kinds: { add: kind('➕➖ חיבור וחיסור', negAddSub), mul: kind('✖️➗ כפל וחילוק', negMulDiv) } },
    luEq: { title: 'משוואות', emoji: '⚖️', tile: 'tile-green', sub: 'מוצאים את X', ask: `מצאו את הערך של ${X}:`,
      kinds: { one: kind('😊 צעד אחד', () => pick(EQ_ONE)()), two: kind('😎 שני צעדים', () => pick(EQ_TWO)()), both: kind('🤯 X בשני האגפים וסוגריים', () => pick(EQ_BOTH)()) } },
  };
})();
