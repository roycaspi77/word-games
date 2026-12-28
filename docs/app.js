/* שפריצר (Shpritzer) – משחקי לימוד לילדים. Vanilla JS, no build step. */
(function () {
  'use strict';

  // ---------- words ----------
  const WORDS = [];
  (window.WORDS_RAW || '').split('\n').forEach(line => {
    const i = line.indexOf('|');
    if (i < 0) return;
    const term = line.slice(0, i).trim();
    const def = line.slice(i + 1).trim();
    if (!term || !def) return;
    let id = term;
    while (WORDS.some(w => w.id === id)) id += '*';
    WORDS.push({ id, term, def, letter: firstLetter(term) });
  });

  function strip(s) { return s.replace(/[֑-ׇ]/g, ''); } // remove niqqud
  function firstLetter(s) { return strip(s).replace(/[^א-ת]/g, '').charAt(0); }
  const LETTERS = [...new Set(WORDS.map(w => w.letter))];

  // ---------- who is playing ----------
  // A personal link (…/word-games/?u=<token>) picks the player. Each player has their own
  // progress on the device, so brothers and sisters can share a tablet.
  // the keys keep the app's first name (wordgames): changing them would lose the saved progress
  const CUR = 'wordgames.current', PROFILES = 'wordgames.profiles';
  const ls = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  };
  (function takeTokenFromUrl() {
    const q = new URLSearchParams(location.search);
    const u = q.get('u');
    if (!u) return;
    ls.set(CUR, u);
    q.delete('u'); // keep the link out of the address bar (and out of screenshots)
    const rest = q.toString();
    try { history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash); } catch (e) { /* ignore */ }
  })();
  const TOKEN = ls.get(CUR) || '';
  const API_URL = window.WORD_GAMES_API || '';
  const ONLINE = !!TOKEN && !!(API_URL || window.MOCK_API);

  // ---------- saved progress (on this device) ----------
  const KEY = TOKEN ? 'wordgames.v1:' + TOKEN : 'wordgames.v1';
  const DEFAULT = {
    name: '', sound: true, stars: 0,
    mastery: {},          // id -> { ok, bad, streak }
    fav: [],              // ids
    badges: [],           // ids
    days: [],             // 'YYYY-MM-DD' played
    stats: {
      games: 0, memoryGames: 0, triviaGames: 0, flashSeen: 0, correct: 0, bestStreak: 0, perfectTrivia: 0, memoryBest: {},
      memoryThreeStars: 0, reverseGames: 0, wordsearchGames: 0, wordsFound: 0, searchHard: 0, searchNoHint: 0, early: 0, night: 0,
      duvGames: 0, duvBuilt: 0, duvMissing: 0, duvPerfect: 0, duvWritten: 0, duvEnRight: 0,
      engGames: 0, engPerfect: 0, engSpelled: 0, engTenseRight: 0,
      tenGames: 0, tenPerfect: 0, tenGrammarRight: 0, tenWritten: 0, tenDictRight: 0,
    },
  };
  let S = load();
  function load() {
    try {
      let text = ls.get(KEY);
      // the first player who opens a personal link on this device takes over the progress made before links
      if (!text && TOKEN && !ls.get('wordgames.v1.claimed')) {
        text = ls.get('wordgames.v1');
        if (text) ls.set('wordgames.v1.claimed', TOKEN);
      }
      const raw = JSON.parse(text || '{}');
      return Object.assign({}, DEFAULT, raw, { stats: Object.assign({}, DEFAULT.stats, raw.stats || {}) });
    } catch (e) { return JSON.parse(JSON.stringify(DEFAULT)); }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } }

  function m(id) { return S.mastery[id] || (S.mastery[id] = { ok: 0, bad: 0, streak: 0 }); }
  function isMastered(id) { const x = S.mastery[id]; return !!x && x.streak >= 3; }
  function isHard(id) { const x = S.mastery[id]; return !!x && x.bad > 0 && x.streak < 2; }
  function record(id, ok) {
    const x = m(id);
    if (!S.wordSeq) S.wordSeq = {};
    S.wordSeq[id] = S.deckN = (S.deckN || 0) + 1;
    if (ok) { x.ok++; x.streak++; S.stats.correct++; } else { x.bad++; x.streak = 0; }
  }
  // every finished game calls this: it adds the stars here and queues one progress row for the server
  function addStars(n, right, total, note) {
    S.stars += n; updateStars();
    const daily = dailyComplete(); // marks today's challenge item, if this game is one
    if (!ONLINE) { save(); return; }
    const game = (location.hash || '#home').slice(1);
    S.outbox = S.outbox || [];
    S.outbox.push({ id: uid(), time: Date.now(), area: areaOf(game.split('?')[0]), game, right, total, stars: n,
      note: (daily ? 'daily:' + daily + ' | ' : '') + (note || '') });
    save(); later0(syncNow, 200);
  }
  // stars that are not a game (the daily-challenge bonus)
  function addBonusStars(n, area, label) {
    S.stars += n; updateStars();
    if (!ONLINE) { save(); return; }
    S.outbox = S.outbox || [];
    S.outbox.push({ id: uid(), type: 'bonus', time: Date.now(), area, game: label, stars: n, note: '' });
    save(); later0(syncNow, 200);
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  function later0(fn, ms) { setTimeout(fn, ms); } // not cleared on navigation, unlike later()
  function areaOf(name) {
    return name.startsWith('duv') ? 'duv' : name.startsWith('ten') ? 'ten'
      : (name === 'english' || name.startsWith('eng')) ? 'eng' : 'luli';
  }

  // ---------- server (Google Apps Script) ----------
  async function api(fn, ...args) {
    if (window.MOCK_API) return window.MOCK_API(fn, args);
    const res = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ fn, args }) });
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || 'שגיאה בשרת');
    return json.data;
  }
  const pendingStars = () => (S.outbox || []).reduce((s, e) => s + (e.stars || 0), 0);
  function setBalance(b) { S.stars = b + pendingStars(); updateStars(); save(); }
  let syncing = false;
  async function syncNow() {
    if (!ONLINE || syncing || !(S.outbox || []).length) return;
    syncing = true;
    const batch = S.outbox.slice(0, 50);
    try {
      const r = await api('sync', TOKEN, batch);
      const sent = new Set(batch.map(e => e.id));
      S.outbox = S.outbox.filter(e => !sent.has(e.id));
      setBalance(r.balance);
    } catch (e) { /* offline – try again later */ }
    syncing = false;
    if ((S.outbox || []).length) later0(syncNow, 5000);
  }
  async function helloNow() {
    if (!ONLINE) return;
    try {
      const r = await api('hello', TOKEN);
      S.me = r.me; S.people = r.people;
      // stars earned before the personal link go to the server once, into an empty history
      if (!r.hasEvents && !S.imported && S.stars > pendingStars()) {
        S.outbox = S.outbox || [];
        S.outbox.unshift({ id: 'import-' + uid(), type: 'import', time: Date.now(), area: '', game: 'import', stars: S.stars - pendingStars() });
      }
      S.imported = true;
      const profiles = JSON.parse(ls.get(PROFILES) || '{}');
      profiles[TOKEN] = r.me.name; ls.set(PROFILES, JSON.stringify(profiles));
      setBalance(r.balance);
      await syncNow();
      // today's daily challenge may have been played on another device: take what the server knows
      try {
        const pr = await api('progress', TOKEN);
        const meP = (pr.people || []).find(p => p.name === r.me.name);
        // Luli's plan marks made on another device
        if (meP && meP.tasks) {
          S.plan = S.plan || {};
          Object.entries(meP.tasks).forEach(([id, d]) => { if (!S.plan[id] || d < S.plan[id]) S.plan[id] = d; });
          save();
        }
        if (meP && meP.daily && meP.dailyDate === today()) {
          const st = dailyState();
          Object.entries(meP.daily).forEach(([a, keys]) => {
            const list = st.areas[a] || (st.areas[a] = []);
            keys.forEach(k => { if (!list.includes(k)) list.push(k); });
          });
          save();
        }
      } catch (e) { /* older server or offline */ }
      if (location.hash === '' || location.hash === '#home' || ['#hebrew', '#duvduv', '#english', '#tenth'].includes(location.hash)) route();
    } catch (e) { /* offline */ }
  }
  window.addEventListener('online', () => { helloNow(); });
  function today() { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function markPlayed() {
    const t = today();
    if (!S.days.includes(t)) S.days.push(t);
    if (S.days.length > 400) S.days = S.days.slice(-400);
    S.stats.games++;
    const hr = new Date().getHours();
    if (hr < 7 && hr >= 4) S.stats.early++;
    if (hr >= 21) S.stats.night++;
  }
  function dayStreak() {
    const set = new Set(S.days);
    let n = 0; const d = new Date();
    if (!set.has(today())) d.setDate(d.getDate() - 1); // yesterday still counts until you play today
    for (;;) {
      const k = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
      if (!set.has(k)) break;
      n++; d.setDate(d.getDate() - 1);
    }
    return n;
  }
  function masteredCount() { return WORDS.filter(w => isMastered(w.id)).length; }

  // ---------- helpers ----------
  const $app = document.getElementById('app');
  function h(html) {
    $app.innerHTML = html; $app.firstElementChild && $app.firstElementChild.classList.add('fade-in');
    decorateDaily(); // gold frames on today's challenge games, and the "done" ribbon on a result screen
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function updateStars() { document.getElementById('starsCount').textContent = S.stars; }

  // words that share a meaningful word in their definitions are "too close" to sit together
  const STOP = new Set(['של', 'את', 'על', 'עם', 'אחר', 'דבר', 'משהו', 'מאוד', 'בדרך', 'כלל', 'לא', 'אדם', 'מי', 'שלא', 'בעיקר', 'כדי', 'לרוב', 'מסוים', 'מסוימת', 'יותר', 'מדי', 'זה', 'לזה', 'שבו', 'אותו']);
  const keyWords = s => strip(s).replace(/[^א-ת ]/g, ' ').split(/\s+/).filter(x => x.length >= 3 && !STOP.has(x));
  WORDS.forEach(w => { w.keys = new Set(keyWords(w.def)); w.plain = strip(w.term).replace(/\s*\(.*?\)/g, '').trim(); });
  function tooClose(a, b) {
    if (a.plain === b.plain) return true;
    for (const k of a.keys) if (b.keys.has(k)) return true;
    return false;
  }

  // ----- question rotation: a question comes back only after the others in its game were asked -----
  // S.decks[game][question] = [how many times it was asked, when]. A wrong answer is not counted, so it returns sooner,
  // but questions from the last round always go to the end of the line.
  const drawn = new Map(); // question -> { id, key, base }, for mark()
  function drawOrder(id, pool) {
    const deck = (S.decks || {})[id] || {};
    const items = pool.map(q => { const key = (hash(JSON.stringify(q)) >>> 0).toString(36), x = deck[key]; return { q, key, n: x ? x[0] : -1, at: x ? x[1] : 0 }; });
    const seen = items.filter(x => x.at);
    // a question added later joins the others where they are now, instead of coming back again and again to catch up
    const base = seen.length ? Math.min(...seen.map(x => x.n)) : 0;
    const recent = new Set(seen.sort((a, b) => b.at - a.at).slice(0, Math.min(12, Math.floor(pool.length * 0.45))));
    items.forEach(x => drawn.set(x.q, { id, key: x.key, base }));
    return shuffle(items).sort((a, b) => (recent.has(a) - recent.has(b)) || (a.n - b.n)).map(x => x.q);
  }
  const draw = (id, pool, n) => shuffle(drawOrder(id, pool).slice(0, n));
  // call it when a question was answered; returns ok, so it fits inside results.push(...)
  function mark(q, ok) {
    const d = drawn.get(q);
    if (d) {
      S.decks = S.decks || {};
      const deck = S.decks[d.id] || (S.decks[d.id] = {}), x = deck[d.key];
      S.deckN = (S.deckN || 0) + 1;
      deck[d.key] = [Math.max((x ? x[0] : 0) + (ok ? 1 : 0), d.base), S.deckN];
      save();
    }
    return ok;
  }

  // choose n words from the pool, preferring ones the child doesn't know yet and that were not played lately
  function choose(pool, n, accept) {
    const seq = S.wordSeq || {};
    const lately = pool.filter(w => seq[w.id]).sort((a, b) => seq[b.id] - seq[a.id]).slice(0, Math.min(150, Math.floor(pool.length * 0.6)));
    const wait = new Map(lately.map((w, k) => [w, 1 + 1.5 * (1 - k / lately.length)]));
    const weighted = shuffle(pool).map(w => {
      const x = S.mastery[w.id];
      let score = Math.random();
      if (!x) score += 0.6; else if (isHard(w.id)) score += 1; else if (isMastered(w.id)) score -= 0.6;
      score -= wait.get(w) || 0;
      return { w, score };
    }).sort((a, b) => b.score - a.score).map(o => o.w);
    const out = [];
    for (const w of weighted) {
      if (out.length >= n) break;
      if (accept && !accept(w)) continue;
      if (out.some(o => tooClose(o, w))) continue;
      out.push(w);
    }
    return out;
  }

  // ---------- word pools ----------
  const POOLS = {
    all:   { label: 'כל המילים', get: () => WORDS },
    fresh: { label: '🆕 מילים חדשות', get: () => WORDS.filter(w => !S.mastery[w.id]) },
    hard:  { label: '💪 מילים קשות', get: () => WORDS.filter(w => isHard(w.id)) },
    fav:   { label: '⭐ המועדפים שלי', get: () => WORDS.filter(w => S.fav.includes(w.id)) },
    letter:{ label: '🔤 לפי אות', get: (L) => WORDS.filter(w => w.letter === L) },
  };
  let pool = { kind: 'all', letter: LETTERS[0] };
  function poolWords() { return POOLS[pool.kind].get(pool.letter); }

  function poolPicker(min) {
    const chips = Object.entries(POOLS).map(([k, p]) => {
      const n = k === 'letter' ? null : p.get().length;
      const dis = n !== null && n < min;
      return `<button class="chip ${pool.kind === k ? 'on' : ''}" data-pool="${k}" ${dis ? 'disabled' : ''}>${p.label}${n !== null ? ' (' + n + ')' : ''}</button>`;
    }).join('');
    const letters = `<select class="letters" id="letterSel" ${pool.kind === 'letter' ? '' : 'hidden'}>` +
      LETTERS.map(L => `<option ${L === pool.letter ? 'selected' : ''} value="${L}">${L} (${POOLS.letter.get(L).length})</option>`).join('') + '</select>';
    return `<div class="label">על אילו מילים משחקים?</div><div class="chips">${chips}${letters}</div>`;
  }
  function bindPoolPicker(rerender) {
    $app.querySelectorAll('[data-pool]').forEach(b => b.onclick = () => { pool.kind = b.dataset.pool; sfx('tap'); rerender(); });
    const sel = document.getElementById('letterSel');
    if (sel) sel.onchange = () => { pool.letter = sel.value; rerender(); };
  }
  function ensurePool(min) {
    if (poolWords().length >= min) return true;
    toast(`צריך לפחות ${min} מילים בקבוצה הזאת – בחרו קבוצה אחרת`);
    return false;
  }

  // ---------- sound (Web Audio, no files) ----------
  let actx = null;
  function tone(freq, start, dur, type, vol) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.18, actx.currentTime + start);
    g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + start + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(actx.currentTime + start); o.stop(actx.currentTime + start + dur + 0.02);
  }
  function sfx(kind) {
    if (!S.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      if (kind === 'tap') tone(660, 0, 0.06, 'triangle', 0.1);
      else if (kind === 'flip') tone(520, 0, 0.08, 'triangle', 0.12);
      else if (kind === 'good') { tone(660, 0, 0.12); tone(880, 0.1, 0.18); }
      else if (kind === 'bad') { tone(220, 0, 0.18, 'square', 0.08); tone(170, 0.15, 0.25, 'square', 0.08); }
      else if (kind === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.25));
      else if (kind === 'badge') [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.09, 0.2, 'triangle'));
    } catch (e) { /* no audio */ }
  }

  // speech (only if the device has a Hebrew voice)
  function heVoice() { return (window.speechSynthesis && speechSynthesis.getVoices().find(v => /^he|^iw/i.test(v.lang))) || null; }
  function say(text, keepNiqqud) {
    const v = heVoice(); if (!v) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(keepNiqqud ? text : strip(text)); u.voice = v; u.lang = v.lang; u.rate = 0.9;
    speechSynthesis.speak(u);
  }
  if (window.speechSynthesis) speechSynthesis.onvoiceschanged = () => { if (location.hash === '#words' || location.hash === '#flash') route(); };

  // ---------- toast + confetti ----------
  let toastT;
  function toast(msg) {
    const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600);
  }
  const cv = document.getElementById('confetti'), cx = cv.getContext('2d');
  let parts = [], raf = 0;
  function confetti(n) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio;
    const colors = ['#7c3aed', '#ec4899', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#14b8a6'];
    for (let i = 0; i < (n || 140); i++) parts.push({
      x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * 0.4,
      vx: (Math.random() - 0.5) * 6, vy: 3 + Math.random() * 6, r: 5 + Math.random() * 7,
      a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3, c: pick(colors),
    });
    if (!raf) raf = requestAnimationFrame(step);
  }
  function step() {
    cx.clearRect(0, 0, cv.width, cv.height);
    parts.forEach(p => {
      p.x += p.vx; p.y += p.vy; p.vy += 0.08; p.a += p.va;
      cx.save(); cx.translate(p.x, p.y); cx.rotate(p.a); cx.fillStyle = p.c;
      cx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); cx.restore();
    });
    parts = parts.filter(p => p.y < cv.height + 30);
    raf = parts.length ? requestAnimationFrame(step) : 0;
    if (!raf) cx.clearRect(0, 0, cv.width, cv.height);
  }

  // ---------- badges ----------
  // each badge: v() = current value, goal = value needed (progress bar on the achievements screen)
  const st = () => S.stats;
  const BADGES = [
    // getting started
    { id: 'first',    e: '🎈', t: 'התחלה טובה',        d: 'שיחקת משחק ראשון',              v: () => st().games, goal: 1 },
    { id: 'allGames', e: '🌈', t: 'טועם מכל הבא ליד',  d: 'שיחקת בכל המשחקים',             v: () => [st().memoryGames, st().triviaGames, st().wordsearchGames, st().flashSeen].filter(Boolean).length, goal: 4 },
    { id: 'games25',  e: '🎮', t: 'שחקן מושבע',        d: 'שיחקת 25 משחקים',               v: () => st().games, goal: 25 },
    { id: 'games100', e: '🕹️', t: 'מכור למילים',       d: 'שיחקת 100 משחקים',              v: () => st().games, goal: 100 },
    // memory
    { id: 'mem1',     e: '🧠', t: 'זיכרון של פיל',     d: 'סיימת משחק זיכרון',             v: () => st().memoryGames, goal: 1 },
    { id: 'mem3',     e: '✨', t: 'זיכרון צילומי',     d: '3 כוכבים במשחק זיכרון',         v: () => st().memoryThreeStars, goal: 1 },
    { id: 'mem32',    e: '🦁', t: 'לב של אריה',        d: 'סיימת זיכרון מאתגר (16 זוגות)', v: () => st().memoryBest[16] ? 1 : 0, goal: 1 },
    { id: 'memPro',   e: '🐘', t: 'אלוף הזיכרון',      d: '16 זוגות ב-26 תורות או פחות',   v: () => st().memoryBest[16] && st().memoryBest[16] <= 26 ? 1 : 0, goal: 1 },
    { id: 'mem10',    e: '🎴', t: 'מהפך קלפים',        d: 'סיימת 10 משחקי זיכרון',         v: () => st().memoryGames, goal: 10 },
    // trivia
    { id: 'triv1',    e: '❓', t: 'יודע תשובות',       d: 'סיימת סבב טריוויה',             v: () => st().triviaGames, goal: 1 },
    { id: 'reverse',  e: '🔄', t: 'הפוך על הפוך',      d: 'סיימת טריוויה במצב "איזו מילה מתאימה"', v: () => st().reverseGames, goal: 1 },
    { id: 'perfect',  e: '💯', t: 'מושלם!',             d: '10 מתוך 10 בטריוויה',           v: () => st().perfectTrivia, goal: 1 },
    { id: 'perfect5', e: '🎯', t: 'צלף',                d: '5 סבבים מושלמים בטריוויה',      v: () => st().perfectTrivia, goal: 5 },
    { id: 'triv10',   e: '🎓', t: 'פרופסור',            d: 'סיימת 10 סבבי טריוויה',         v: () => st().triviaGames, goal: 10 },
    { id: 'streak5',  e: '🔥', t: 'על הגל',             d: '5 תשובות נכונות ברצף',          v: () => st().bestStreak, goal: 5 },
    { id: 'streak15', e: '🚀', t: 'בלתי ניתן לעצירה',  d: '15 תשובות נכונות ברצף',         v: () => st().bestStreak, goal: 15 },
    { id: 'streak30', e: '☄️', t: 'כוכב שביט',          d: '30 תשובות נכונות ברצף',         v: () => st().bestStreak, goal: 30 },
    { id: 'correct100', e: '💡', t: 'מאה תשובות',       d: '100 תשובות נכונות בסך הכול',    v: () => st().correct, goal: 100 },
    { id: 'correct500', e: '🧙', t: 'קוסם המילים',      d: '500 תשובות נכונות בסך הכול',    v: () => st().correct, goal: 500 },
    // word search
    { id: 'search1',  e: '🔎', t: 'בלש מילים',          d: 'סיימת תפזורת',                  v: () => st().wordsearchGames, goal: 1 },
    { id: 'searchEagle', e: '🦅', t: 'עין של נשר',      d: 'סיימת תפזורת בלי רמזים',        v: () => st().searchNoHint, goal: 1 },
    { id: 'searchHard', e: '🕵️', t: 'בלש על',          d: 'סיימת תפזורת קשה',              v: () => st().searchHard, goal: 1 },
    { id: 'search50', e: '🧩', t: 'מוצא הכול',          d: 'מצאת 50 מילים בתפזורות',        v: () => st().wordsFound, goal: 50 },
    // learning
    { id: 'flash',    e: '🃏', t: 'לומד חרוץ',          d: 'עברת על 30 כרטיסיות',           v: () => st().flashSeen, goal: 30 },
    { id: 'flash100', e: '📝', t: 'שקדן',                d: 'עברת על 100 כרטיסיות',          v: () => st().flashSeen, goal: 100 },
    { id: 'fav10',    e: '❤️', t: 'יש לי מועדפות',      d: 'סימנת 10 מילים מועדפות',        v: () => S.fav.length, goal: 10 },
    { id: 'words10',  e: '🌱', t: 'נבט של ידע',         d: 'שלטת ב-10 מילים',               v: masteredCount, goal: 10 },
    { id: 'words25',  e: '📗', t: 'אספן מילים',         d: 'שלטת ב-25 מילים',               v: masteredCount, goal: 25 },
    { id: 'words100', e: '📚', t: 'תולעת ספרים',        d: 'שלטת ב-100 מילים',              v: masteredCount, goal: 100 },
    { id: 'words200', e: '🏰', t: 'מגדל של מילים',      d: 'שלטת ב-200 מילים',              v: masteredCount, goal: 200 },
    { id: 'wordsAll', e: '👑', t: 'מלך המילים',          d: 'שלטת בכל המילים!',              v: masteredCount, goal: WORDS.length },
    // Nushnush 8th grade
    { id: 'engGram50', e: '🧠', t: 'Grammar Star',      d: '50 תשובות נכונות בדקדוק של נושנוש', v: () => st().engGrammarRight || 0, goal: 50 },
    { id: 'engReader', e: '📰', t: 'Reader',             d: 'פתרת את כל קטעי הקריאה של נושנוש', v: () => Object.keys(S.engRead || {}).length, goal: (window.EN_READING || []).length },
    // Luli's English
    { id: 'le1',      e: '🗣️', t: 'Hi Luli!',            d: 'שיחקת באנגלית של לולי',          v: () => st().leGames || 0, goal: 1 },
    { id: 'lePerfect', e: '🌟', t: 'A+',                 d: 'סבב מושלם באנגלית של לולי',      v: () => st().lePerfect || 0, goal: 1 },
    { id: 'leBuild20', e: '🔀', t: 'בונה משפטים',        d: 'בנית 20 משפטים באנגלית',         v: () => st().leBuilt || 0, goal: 20 },
    { id: 'leRead',   e: '📖', t: 'Bookworm',            d: 'פתרת את כל קטעי הקריאה של לולי', v: () => Object.keys(S.leRead || {}).length, goal: (window.LE_READING || []).length },
    // Luli's math
    { id: 'luMath1',  e: '🧮', t: 'ראש מתמטי',           d: 'סיימת משחק חשבון של לולי',       v: () => st().luMathGames || 0, goal: 1 },
    { id: 'luMath50', e: '⚖️', t: 'פותרת המשוואות',      d: '50 תשובות נכונות בחשבון של לולי', v: () => st().luMathRight || 0, goal: 50 },
    { id: 'luMathPerfect', e: '🏅', t: 'דיוק מוחלט',     d: '10 מתוך 10 בחשבון של לולי',      v: () => st().luMathPerfect || 0, goal: 1 },
    // Duvduv's area
    { id: 'duv1',     e: '🍒', t: 'חבר של דובדוב',      d: 'שיחקת באיזור של דובדוב',        v: () => st().duvGames, goal: 1 },
    { id: 'duvPerfect', e: '🌟', t: 'כוכב כיתה א\'',     d: 'הכול נכון במשחק של דובדוב',     v: () => st().duvPerfect, goal: 1 },
    { id: 'duvMissing30', e: '🕵️', t: 'בלש אותיות',       d: 'מצאת 30 אותיות חסרות',          v: () => st().duvMissing, goal: 30 },
    { id: 'duvWriter', e: '✍️', t: 'כותב צעיר',          d: 'כתבת 20 מילים',                 v: () => st().duvWritten || 0, goal: 20 },
    { id: 'duvEnglish', e: '🗣️', t: 'Hello!',            d: '30 תשובות נכונות במילים באנגלית', v: () => st().duvEnRight || 0, goal: 30 },
    { id: 'duvReader', e: '📗', t: 'קורא אלוף',          d: 'פתרת 20 חידות מי אני',            v: () => st().duvRiddles || 0, goal: 20 },
    { id: 'duv20',    e: '🧺', t: 'סל דובדבנים',         d: '20 משחקים באיזור של דובדוב',    v: () => st().duvGames, goal: 20 },
    { id: 'duvStory5', e: '📖', t: 'תולעת סיפורים',      d: 'קראת 5 סיפורים של דובדוב',      v: () => Object.keys(S.duvStories || {}).length, goal: 5 },
    { id: 'duvStoryAll', e: '📚', t: 'אלוף הסיפורים',    d: 'קראת את כל הסיפורים של דובדוב', v: () => Object.keys(S.duvStories || {}).length, goal: (window.KIDS_STORIES || []).length },
    // Noshnosh's area (English)
    { id: 'eng1',     e: '🍝', t: 'Hello World',          d: 'שיחקת באיזור של נושנוש',        v: () => st().engGames, goal: 1 },
    { id: 'engPerfect', e: '✅', t: 'Perfect!',            d: 'סבב מושלם באנגלית',             v: () => st().engPerfect, goal: 1 },
    { id: 'engTense50', e: '⏱️', t: 'אדון הזמנים',        d: '50 תשובות נכונות ב-Simple / Progressive', v: () => st().engTenseRight, goal: 50 },
    { id: 'engSpell20', e: '🔡', t: 'Spelling Bee',       d: 'איית נכון 20 מילים באנגלית',    v: () => st().engSpelled, goal: 20 },
    { id: 'eng20',    e: '🗽', t: 'דובר אנגלית',          d: '20 משחקים באיזור של נושנוש',    v: () => st().engGames, goal: 20 },
    // 10th-grade English area
    { id: 'ten1',      e: '🏀', t: 'Slam Dunk',          d: 'שיחקת באיזור של יובלולו',       v: () => st().tenGames, goal: 1 },
    { id: 'tenGram50', e: '🧩', t: 'Grammar Pro',        d: '50 תשובות נכונות בדקדוק',        v: () => st().tenGrammarRight, goal: 50 },
    { id: 'tenReader', e: '📖', t: 'קורא מצטיין',        d: 'פתרת את כל קטעי הקריאה',        v: () => Object.keys(S.tenRead || {}).length, goal: (window.TEN_READING || []).length },
    { id: 'tenWriter', e: '✍️', t: 'סופר צעיר',          d: 'כתבת חיבור שעומד בכל הדרישות',   v: () => st().tenWritten, goal: 1 },
    { id: 'tenListen', e: '🎧', t: 'אוזן קשבת',          d: 'האזנת לכל הקטעים',               v: () => Object.keys(S.tenClips || {}).length, goal: (window.TEN_LISTENING || []).length },
    { id: 'tenDict20', e: '📝', t: 'כתבן מהיר',          d: '20 משפטי הכתבה בלי טעויות',      v: () => st().tenDictRight, goal: 20 },
    { id: 'ten20',     e: '🏆', t: 'MVP',                d: '20 משחקים באיזור של יובלולו',   v: () => st().tenGames, goal: 20 },
    // sharing
    { id: 'giver',    e: '💝', t: 'לב זהב',              d: 'שלחת כוכבים למישהו אחר',        v: () => st().sent || 0, goal: 1 },
    { id: 'giver50',  e: '🎁', t: 'נדיב במיוחד',         d: 'שלחת 50 כוכבים בסך הכול',        v: () => st().sent || 0, goal: 50 },
    // daily challenge
    { id: 'daily1',   e: '🎯', t: 'יעד הושג',             d: 'סיימת אתגר יומי שלם',           v: () => st().dailyDays || 0, goal: 1 },
    { id: 'daily7',   e: '📆', t: 'שבוע של אתגרים',       d: 'סיימת 7 אתגרים יומיים',          v: () => st().dailyDays || 0, goal: 7 },
    // habits and stars
    { id: 'days3',    e: '📅', t: 'מתמיד',               d: 'שיחקת 3 ימים ברצף',             v: dayStreak, goal: 3 },
    { id: 'days7',    e: '🏅', t: 'שבוע של מילים',       d: 'שיחקת 7 ימים ברצף',             v: dayStreak, goal: 7 },
    { id: 'days14',   e: '🥈', t: 'שבועיים בלי הפסקה',   d: 'שיחקת 14 ימים ברצף',            v: dayStreak, goal: 14 },
    { id: 'days30',   e: '🥇', t: 'חודש של אלופים',      d: 'שיחקת 30 ימים ברצף',            v: dayStreak, goal: 30 },
    { id: 'early',    e: '🐓', t: 'משכים קום',           d: 'שיחקת לפני 7 בבוקר',            v: () => st().early, goal: 1 },
    { id: 'night',    e: '🦉', t: 'ינשוף לילה',          d: 'שיחקת אחרי 9 בערב',             v: () => st().night, goal: 1 },
    { id: 'stars100', e: '🌟', t: 'מאה כוכבים',          d: 'אספת 100 כוכבים',               v: () => S.stars, goal: 100 },
    { id: 'stars500', e: '💫', t: 'גלקסיה',              d: 'אספת 500 כוכבים',               v: () => S.stars, goal: 500 },
    { id: 'stars1000',e: '🪐', t: 'אלף כוכבים',          d: 'אספת 1000 כוכבים',              v: () => S.stars, goal: 1000 },
  ];
  BADGES.forEach(b => { b.test = () => b.v() >= b.goal; });
  function checkBadges() {
    const got = BADGES.filter(b => !S.badges.includes(b.id) && b.test());
    got.forEach(b => S.badges.push(b.id));
    save();
    got.forEach((b, i) => setTimeout(() => { sfx('badge'); toast(`${b.e} קיבלת תג חדש: ${b.t}!`); }, 900 + i * 2800));
  }

  // ---------- games registry (add new games here) ----------
  const GAMES = [
    { id: 'memory', emoji: '🧠', title: 'משחק הזיכרון', sub: 'מצאו זוגות של מילה ופירוש', tile: 'tile-purple' },
    { id: 'trivia', emoji: '❓', title: 'טריוויה',       sub: 'מה פירוש המילה? 3 אפשרויות', tile: 'tile-pink' },
    { id: 'wordsearch', emoji: '🔎', title: 'תפזורת',     sub: 'מוצאים מילים לפי הפירוש',   tile: 'tile-green' },
    { id: 'flash',  emoji: '🃏', title: 'כרטיסיות',      sub: 'לומדים מילים חדשות',        tile: 'tile-orange' },
  ];

  // ---------- screens ----------
  const SCREENS = { home, stars, progress, luliPlan, luFrac, luDec, luNeg, luEq, hebrew, leEnglish, leVocab, leGrammar, lePast, leBuild, leReading, memory, trivia, wordsearch, flash, words, badges, settings, duvduv, duvFirst, duvRead, duvBuild, duvMissing, duvWrite, duvSound, duvRhyme, duvSentence, duvSearch, duvEnglish, duvMath, duvStory, english, engVocab, engSpell, engTense, engSignal, engRules, engGrammar8, engForms, engJoin, engReading, tenth, tenVocab, tenGrammar, tenReading, tenWriting, tenListening };
  let backTo = '#home';
  function route() {
    const name = (location.hash || '#home').slice(1).split('?')[0];
    const fn = SCREENS[name] || home;
    stopTimers();
    document.body.classList.toggle('duv', name.startsWith('duv'));
    document.body.classList.toggle('eng', name === 'english' || name.startsWith('eng'));
    backTo = name.startsWith('duv') && name !== 'duvduv' ? '#duvduv'
      : name.startsWith('eng') && name !== 'english' ? '#english'
      : name.startsWith('ten') && name !== 'tenth' ? '#tenth'
      : name.startsWith('le') && name !== 'leEnglish' ? '#leEnglish'
      : (LULI_SCREENS.includes(name) || name === 'leEnglish') && name !== 'hebrew' ? '#hebrew' : '#home';
    if (location.hash.includes('?')) backTo = '#' + name; // sub-pages (a passage, a clip, a task) go back to their list
    if (window.speechSynthesis) speechSynthesis.cancel();
    document.body.classList.toggle('ten', name.startsWith('ten'));
    document.getElementById('backBtn').hidden = fn === home;
    fn();
    scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  document.getElementById('backBtn').onclick = () => { location.hash = backTo; };

  let timers = [];
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function every(fn, ms) { timers.push(setInterval(fn, ms)); }
  function stopTimers() { timers.forEach(t => { clearTimeout(t); clearInterval(t); }); timers = []; }

  // home: one tile per area, plus achievements and settings
  function home() {
    const ds = dayStreak();
    const nm = S.name || (S.me && S.me.name) || '';
    const greet = nm ? `שלום ${esc(nm)}!` : 'שלום!';
    h(`<section>
      <div class="app-banner"><span class="drops" aria-hidden="true">🧠💦</span><div class="app-banner-text"><b>שפריצר</b> - שפריצים של ידע למוח</div></div>
      <div class="panel hello">
        <div class="owl">🦉</div>
        <div style="flex:1">
          <h1>${greet}</h1>
          <div class="muted">לאיזה איזור נכנסים היום?${ds ? ` · <span class="streak">🔥 ${ds} ימים ברצף</span>` : ''}</div>
        </div>
      </div>
      <div class="game-grid areas">
        <button class="game-tile tile-cherry" data-go="duvduv"><span class="emoji">🍒</span><span class="title">האיזור של דובדוב</span></button>
        <button class="game-tile tile-luli" data-go="hebrew"><span class="emoji">${LULI_ICON}</span><span class="title">האיזור של לולי</span></button>
        <button class="game-tile tile-indigo" data-go="english"><span class="emoji">${ENG_ICON}</span><span class="title">האיזור של נושנוש</span></button>
        <button class="game-tile tile-ball" data-go="tenth"><span class="emoji">${TEN_ICON}</span><span class="title">האיזור של יובלולו</span></button>
        ${ONLINE ? `<button class="game-tile tile-teal" data-go="progress"><span class="emoji">📊</span><span class="title">${S.me && S.me.role === 'admin' ? 'ההתקדמות של כולם' : 'ההתקדמות שלי'}</span><span class="sub">משחקים, הצלחה וכוכבים</span></button>` : ''}
        <button class="game-tile tile-blue" data-go="badges"><span class="emoji">🏆</span><span class="title">הישגים</span><span class="sub">${S.badges.length} מתוך ${BADGES.length} תגים</span></button>
      </div>
      <div class="row center" style="margin-top:18px"><button class="btn ghost small" data-go="settings">⚙️ הגדרות</button></div>
    </section>`);
    bindGo();
  }

  // ===== Luli's area (האיזור של לולי): the vocabulary games for 6th grade =====
  const LULI_ICON = '🍭';
  const LULI_MATH = window.LULI_MATH || {};
  const LU_GAMES = Object.entries(LULI_MATH).map(([id, g]) => ({ id, emoji: g.emoji, title: g.title, sub: g.sub, tile: g.tile }));
  const LULI_SCREENS = ['hebrew', 'memory', 'trivia', 'wordsearch', 'flash', 'words', 'luliPlan', 'luFrac', 'luDec', 'luNeg', 'luEq'];
  function hebrew() {
    const w = WORDS[Math.abs(hash(today())) % WORDS.length];
    const mc = masteredCount(), pct = Math.round(mc * 100 / WORDS.length);
    h(`<section>
      <div class="panel luli-hero">
        <div class="eng-mascot">${LULI_ICON}</div>
        <div style="flex:1">
          <h1>האיזור של לולי</h1>
          <div class="muted">שלטת ב-<b>${mc}</b> מתוך ${WORDS.length} מילים</div>
          <div class="progress"><div style="width:${Math.max(pct, mc ? 2 : 0)}%"></div></div>
        </div>
      </div>
      ${dailyBanner('luli')}
      <div class="game-grid">
        ${[...GAMES, ...LU_GAMES].map(g => `<button class="game-tile ${g.tile}" data-go="${g.id}"><span class="emoji">${g.emoji}</span><span class="title">${g.title}</span><span class="sub">${g.sub}</span></button>`).join('')}
        <button class="game-tile tile-indigo" data-go="leEnglish"><span class="emoji">🗣️</span><span class="title">אנגלית</span><span class="sub">משחקים באנגלית לכיתה ו'</span></button>
        <button class="game-tile tile-teal" data-go="words"><span class="emoji">📖</span><span class="title">המילון שלי</span><span class="sub">חיפוש, מועדפים ומילים קשות</span></button>
      </div>
      <div class="panel wotd" style="margin-top:18px">
        <div class="label">✨ המילה של היום</div>
        <div class="row"><span class="term">${esc(w.term)}</span>${heVoice() ? `<button class="icon-btn" id="sayW" aria-label="השמעה">🔊</button>` : ''}</div>
        <div style="font-size:19px;margin-top:4px">${esc(w.def)}</div>
      </div>
    </section>`);
    bindGo(); bindDailyBanner('luli');
    const sb = document.getElementById('sayW'); if (sb) sb.onclick = () => say(w.term);
  }
  function hash(s) { let x = 0; for (const c of s) x = (x * 31 + c.charCodeAt(0)) | 0; return x; }
  function bindGo() { $app.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { sfx('tap'); location.hash = '#' + b.dataset.go; }); }

  // ===== Memory game =====
  const MEM_LEVELS = [[8, '😊 קל – 8 זוגות'], [16, '😎 מאתגר – 16 זוגות']];
  let memPairs = 8;
  function memory() {
    h(`<section class="panel">
      <h2>🧠 משחק הזיכרון</h2>
      <p>הפכו שני קלפים בכל תור. מצאו את <b>המילה</b> ואת <b>הפירוש</b> שלה!</p>
      <div class="label">כמה זוגות?</div>
      <div class="chips">
        ${MEM_LEVELS.map(([n, l]) => `<button class="chip ${memPairs === n ? 'on' : ''}" data-n="${n}">${l}</button>`).join('')}
      </div>
      ${poolPicker(8)}
      <button class="btn" id="go">יאללה, מתחילים! 🎉</button>
    </section>`);
    $app.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { memPairs = +b.dataset.n; sfx('tap'); memory(); });
    bindPoolPicker(memory);
    document.getElementById('go').onclick = () => { if (ensurePool(memPairs)) memoryPlay(); };
  }

  function memoryPlay() {
    const src = poolWords();
    let chosen = choose(src, memPairs, w => w.def.length <= (memPairs >= 16 ? 40 : 48));
    if (chosen.length < memPairs) chosen = choose(src, memPairs); // small pools: allow long definitions
    const n = chosen.length;
    const cards = shuffle(chosen.flatMap(w => [{ w, kind: 'term' }, { w, kind: 'def' }]));
    let open = [], matched = 0, moves = 0, secs = 0, lock = false;
    h(`<section>
      <div class="hud"><span>🔄 תורות: <b id="mv">0</b></span><span>✅ זוגות: <b id="pr">0</b>/${n}</span><span>⏱️ <b id="tm">0:00</b></span></div>
      <div class="legend"><span><i style="background:#ede9fe"></i>מילה</span><span><i style="background:#ffedd5"></i>פירוש</span></div>
      <div class="mem-grid ${n >= 16 ? 'lg' : ''}" id="grid">
        ${cards.map((c, i) => `<button class="mcard" data-i="${i}" aria-label="קלף ${i + 1}"><div class="inner">
          <div class="face back">?</div>
          <div class="face front ${c.kind}">${esc(c.kind === 'term' ? c.w.term : c.w.def)}</div></div></button>`).join('')}
      </div>
      <div class="row center" style="margin-top:16px"><button class="btn ghost small" id="again">🔁 משחק חדש</button></div>
    </section>`);
    const els = [...$app.querySelectorAll('.mcard')];
    const fmt = s => Math.floor(s / 60) + ':' + pad(s % 60);
    every(() => { secs++; document.getElementById('tm').textContent = fmt(secs); }, 1000);
    document.getElementById('again').onclick = memoryPlay;

    els.forEach(el => el.onclick = () => {
      const i = +el.dataset.i;
      if (lock || el.classList.contains('open') || el.classList.contains('done')) return;
      sfx('flip'); el.classList.add('open'); open.push(i);
      if (open.length < 2) return;
      moves++; document.getElementById('mv').textContent = moves;
      const [a, b] = open.map(k => cards[k]);
      const [ea, eb] = open.map(k => els[k]);
      open = [];
      if (a.w === b.w && a.kind !== b.kind) {
        record(a.w.id, true);
        later(() => { ea.classList.add('done'); eb.classList.add('done'); sfx('good'); }, 350);
        matched++; document.getElementById('pr').textContent = matched;
        if (matched === n) later(() => memoryWin(n, moves, secs, chosen), 900);
      } else {
        lock = true;
        later(() => { ea.classList.add('shake'); eb.classList.add('shake'); }, 600);
        later(() => { ea.classList.remove('open', 'shake'); eb.classList.remove('open', 'shake'); lock = false; }, 1250);
      }
    });
  }

  function memoryWin(n, moves, secs, chosen) {
    stopTimers();
    const stars = moves <= Math.ceil(n * 1.6) ? 3 : moves <= n * 2.5 ? 2 : 1;
    const earned = stars * 2 + n;
    addStars(earned, n, n, moves + ' תורות');
    S.stats.memoryGames++;
    if (stars === 3) S.stats.memoryThreeStars++;
    const best = S.stats.memoryBest[n];
    const newBest = !best || moves < best;
    if (newBest) S.stats.memoryBest[n] = moves;
    markPlayed(); save();
    sfx('win'); confetti();
    h(`<section class="panel center">
      <h1>כל הכבוד! 🎉</h1>
      <div class="result-stars">${[1, 2, 3].map(k => `<span class="${k <= stars ? '' : 'off'}">⭐</span>`).join('')}</div>
      <p>מצאת ${n} זוגות ב-<b>${moves}</b> תורות ובזמן ${Math.floor(secs / 60)}:${pad(secs % 60)}.<br>
      ${newBest ? '🏆 שיא חדש!' : `השיא שלך: ${best} תורות`} · הרווחת <b>${earned}</b> כוכבים</p>
      <details ${n <= 8 ? 'open' : ''} style="text-align:right"><summary class="label">המילים מהמשחק (${n})</summary>
      <ul class="mistakes">${chosen.map(w => `<li style="background:#f0fdf4"><b>${esc(w.term)}</b> – ${esc(w.def)}</li>`).join('')}</ul></details>
      <div class="row center" style="margin-top:14px">
        <button class="btn" id="again">🔁 עוד פעם</button>
        <button class="btn ghost" data-go="hebrew">${LULI_ICON} לאיזור של לולי</button>
      </div>
    </section>`);
    document.getElementById('again').onclick = memoryPlay; bindGo();
    checkBadges();
  }

  // ===== Trivia =====
  let trMode = 'word'; // word: show word, choose meaning · def: show meaning, choose word
  const TR_LEN = 10;
  function trivia() {
    h(`<section class="panel">
      <h2>❓ טריוויה</h2>
      <p>${TR_LEN} שאלות. לכל שאלה 3 תשובות – רק אחת נכונה!</p>
      <div class="label">איך משחקים?</div>
      <div class="chips">
        <button class="chip ${trMode === 'word' ? 'on' : ''}" data-m="word">📝 מה פירוש המילה?</button>
        <button class="chip ${trMode === 'def' ? 'on' : ''}" data-m="def">🔍 איזו מילה מתאימה?</button>
      </div>
      ${poolPicker(3)}
      <button class="btn pink" id="go">יאללה, מתחילים! 🎉</button>
    </section>`);
    $app.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { trMode = b.dataset.m; sfx('tap'); trivia(); });
    bindPoolPicker(trivia);
    document.getElementById('go').onclick = () => { if (ensurePool(3)) triviaPlay(); };
  }

  function triviaPlay() {
    const src = poolWords();
    const qs = pickQuestions(src);
    const results = []; let qi = 0, streak = 0, starsGot = 0;

    function pickQuestions(s) {
      // questions may repeat-neighbour; distractors come from the whole list so small pools still work
      const list = choose(s, Math.min(TR_LEN, s.length));
      while (list.length < TR_LEN && s.length) list.push(pick(s));
      return list;
    }
    function distractors(w) {
      const cands = shuffle(WORDS).filter(o => o !== w && !tooClose(o, w));
      const out = [];
      for (const o of cands) { if (out.length === 2) break; if (!out.some(x => tooClose(x, o))) out.push(o); }
      return out;
    }
    function show() {
      const w = qs[qi];
      const opts = shuffle([w, ...distractors(w)]);
      const askWord = trMode === 'word';
      let hinted = false;
      h(`<section>
        <div class="panel q-card">
          <div class="q-progress">${qs.map((_, k) => `<i class="${k < qi ? (results[k] ? 'ok' : 'bad') : k === qi ? 'now' : ''}"></i>`).join('')}</div>
          <div class="hud"><span>שאלה ${qi + 1}/${qs.length}</span>${streak >= 2 ? `<span>🔥 ${streak} ברצף</span>` : ''}</div>
          <div class="q-ask">${askWord ? 'מה פירוש המילה' : 'איזו מילה מתאימה לפירוש'}</div>
          <div class="q-word ${askWord ? '' : 'long'}">${esc(askWord ? w.term : w.def)}</div>
          <div class="answers">${opts.map((o, k) => `<button class="answer" data-k="${k}">${esc(askWord ? o.def : o.term)}</button>`).join('')}</div>
          <button class="btn ghost small hint-btn" id="hint">💡 רמז (50/50)</button>
          <div class="feedback" id="fb"></div>
        </div>
      </section>`);
      const btns = [...$app.querySelectorAll('.answer')];
      document.getElementById('hint').onclick = (e) => {
        if (hinted) return; hinted = true; e.target.disabled = true; sfx('tap');
        const wrong = btns.filter((b, k) => opts[k] !== w);
        pick(wrong).style.visibility = 'hidden';
      };
      btns.forEach((b, k) => b.onclick = () => {
        btns.forEach(x => x.disabled = true);
        document.getElementById('hint').disabled = true;
        const ok = opts[k] === w;
        record(w.id, ok); results.push(ok);
        const fb = document.getElementById('fb');
        if (ok) {
          streak++; S.stats.bestStreak = Math.max(S.stats.bestStreak, streak);
          const pts = hinted ? 1 : 2; starsGot += pts;
          b.classList.add('right'); sfx('good');
          fb.textContent = pick(['מעולה! 🎉', 'נכון! 👏', 'יפה מאוד! 🌟', 'אלוף! 🏆', 'בדיוק! ✨']) + (streak >= 3 ? ` (${streak} ברצף 🔥)` : '');
          if (streak > 0 && streak % 5 === 0) confetti(70);
        } else {
          streak = 0;
          b.classList.add('wrong'); btns[opts.indexOf(w)].classList.add('right'); sfx('bad');
          fb.textContent = 'לא נורא, עכשיו כבר יודעים! 💪';
        }
        save();
        later(() => { qi++; qi < qs.length ? show() : finish(); }, ok ? 1100 : 2300);
      });
    }
    function finish() {
      const right = results.filter(Boolean).length;
      const stars = right >= 9 ? 3 : right >= 6 ? 2 : right >= 3 ? 1 : 0;
      const bonus = right === qs.length ? 5 : 0;
      addStars(starsGot + bonus, right, qs.length, qs.filter((_, k) => !results[k]).map(w => w.term).join(', '));
      S.stats.triviaGames++; if (right === qs.length && qs.length >= TR_LEN) S.stats.perfectTrivia++;
      if (trMode === 'def') S.stats.reverseGames++;
      markPlayed(); save();
      sfx(stars >= 2 ? 'win' : 'good'); if (stars >= 2) confetti();
      const wrong = qs.filter((_, k) => !results[k]);
      const msg = stars === 3 ? 'מדהים! 🤩' : stars === 2 ? 'כל הכבוד! 🎉' : stars === 1 ? 'יפה! ממשיכים להתאמן 💪' : 'כל התחלה קשה – נסו שוב! 🌱';
      h(`<section class="panel center">
        <h1>${msg}</h1>
        <div class="result-stars">${[1, 2, 3].map(k => `<span class="${k <= stars ? '' : 'off'}">⭐</span>`).join('')}</div>
        <p>ענית נכון על <b>${right}</b> מתוך ${qs.length} שאלות · הרווחת <b>${starsGot + bonus}</b> כוכבים${bonus ? ' (כולל בונוס 💯)' : ''}</p>
        ${wrong.length ? `<div class="label" style="text-align:right">מילים לחזור עליהן:</div><ul class="mistakes">${wrong.map(w => `<li><b>${esc(w.term)}</b> – ${esc(w.def)}</li>`).join('')}</ul>` : ''}
        <div class="row center" style="margin-top:14px">
          <button class="btn pink" id="again">🔁 עוד סבב</button>
          <button class="btn ghost" data-go="hebrew">${LULI_ICON} לאיזור של לולי</button>
        </div>
      </section>`);
      document.getElementById('again').onclick = triviaPlay; bindGo();
      checkBadges();
    }
    show();
  }

  // ===== Word search (תפזורת) =====
  // dirs are [row step, column step]; column 0 is on the right (RTL), so [0,1] reads like normal Hebrew
  // every level hides words across, down, diagonally and backwards; the levels differ in size and word count
  const WS_DIRS = [[0, 1], [1, 0], [1, 1], [0, -1], [-1, 0], [1, -1], [-1, -1], [-1, 1]];
  const WS_LEVELS = {
    easy:   { label: '😊 קל',    size: 8,  n: 5 },
    medium: { label: '😎 בינוני', size: 10, n: 7 },
    hard:   { label: '🤯 קשה',   size: 12, n: 10 },
  };
  let wsLevel = 'easy';
  const FILL = 'אבגדהוזחטיכלמנסעפצקרשתאויהלמר'; // common letters appear more often
  const wsNorm = t => strip(t).replace(/\(.*?\)/g, '').replace(/[^א-ת]/g, '');

  function wordsearch() {
    const L = WS_LEVELS[wsLevel];
    h(`<section class="panel">
      <h2>🔎 תפזורת</h2>
      <p>המילים מתחבאות בלוח – לאורך, לרוחב, באלכסון וגם הפוך! הפירושים שלהן כתובים מתחת ללוח. מצאו כל מילה וסמנו אותה: גוררים את האצבע מהאות הראשונה עד האחרונה, או לוחצים על האות הראשונה ואז על האחרונה.</p>
      <div class="label">רמת קושי</div>
      <div class="chips">
        ${Object.entries(WS_LEVELS).map(([k, l]) => `<button class="chip ${wsLevel === k ? 'on' : ''}" data-l="${k}">${l.label} – ${l.size}×${l.size}, ${l.n} מילים</button>`).join('')}
      </div>
      ${poolPicker(L.n)}
      <button class="btn teal" id="go">יאללה, מחפשים! 🔍</button>
    </section>`);
    $app.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { wsLevel = b.dataset.l; sfx('tap'); wordsearch(); });
    bindPoolPicker(wordsearch);
    document.getElementById('go').onclick = () => { if (ensurePool(L.n)) wordsearchPlay(); };
  }

  // kind of a direction: across / down / diagonal, and whether it reads backwards (column 0 is on the right)
  const wsKinds = ([dr, dc]) => [dr === 0 ? 'across' : dc === 0 ? 'down' : 'diag', ...(dc === -1 || (dc === 0 && dr === -1) ? ['reverse'] : [])];

  // places s in the first direction of `dirs` that has room, at a random free spot
  function wsPlace(g, s, dirs) {
    const N = g.length;
    for (const [dr, dc] of dirs) {
      const spots = [];
      for (let r0 = 0; r0 < N; r0++) for (let c0 = 0; c0 < N; c0++) {
        const r1 = r0 + dr * (s.length - 1), c1 = c0 + dc * (s.length - 1);
        if (r1 < 0 || r1 >= N || c1 < 0 || c1 >= N) continue;
        let fit = true;
        for (let i = 0; i < s.length && fit; i++) { const v = g[r0 + dr * i][c0 + dc * i]; if (v && v !== s[i]) fit = false; }
        if (fit) spots.push([r0, c0]);
      }
      if (!spots.length) continue;
      const [r0, c0] = pick(spots);
      const cells = [];
      for (let i = 0; i < s.length; i++) { const r = r0 + dr * i, c = c0 + dc * i; g[r][c] = s[i]; cells.push([r, c]); }
      return { cells, dir: [dr, dc] };
    }
    return null;
  }

  function wsBuild(L, src) {
    const ok = src.filter(w => { const s = wsNorm(w.term); return s.length >= 2 && s.length <= L.size; });
    const cands = choose(ok, Math.min(ok.length, L.n * 3));
    let best = null;
    for (let attempt = 0; attempt < 40; attempt++) {
      const g = Array.from({ length: L.size }, () => Array(L.size).fill(''));
      const placed = [];
      const kinds = new Set();
      // the first four words go across, down, diagonal and backwards, so every board has all four; the rest go any way
      const must = shuffle([[[0, 1]], [[1, 0]], shuffle([[1, 1], [1, -1], [-1, 1], [-1, -1]]), shuffle([[0, -1], [-1, 0]])]);
      // longest words first – they are the hardest to fit
      for (const w of cands.slice().sort((a, b) => wsNorm(b.term).length - wsNorm(a.term).length)) {
        if (placed.length >= L.n) break;
        const s = wsNorm(w.term);
        if (placed.some(p => p.s.includes(s) || s.includes(p.s))) continue; // no word hidden inside another
        const dirs = placed.length < must.length ? must[placed.length] : shuffle(WS_DIRS);
        const res = wsPlace(g, s, dirs);
        if (!res) continue; // try the next word for this direction
        placed.push({ w, s, cells: res.cells, found: false });
        wsKinds(res.dir).forEach(k => kinds.add(k));
      }
      const score = placed.length * 10 + kinds.size;
      if (!best || score > best.score) best = { g, placed, score };
      if (placed.length >= L.n && kinds.size === 4) break;
    }
    best.g.forEach(row => row.forEach((v, c) => { if (!v) row[c] = pick(FILL); }));
    return best;
  }

  function wordsearchPlay() {
    const L = WS_LEVELS[wsLevel];
    const { g, placed } = wsBuild(L, poolWords());
    wsGame({
      g, placed, again: wordsearchPlay,
      clueLabel: 'בנק הפירושים – לכל פירוש מסתתרת מילה בלוח:',
      clue: p => `<span class="def">${esc(p.w.def)}</span>`,
      answer: p => esc(p.w.term),
      onFound: p => record(p.w.id, true),
      onWin: ({ n, hints, secs, fmt }) => {
        const stars = hints === 0 ? 3 : hints <= 2 ? 2 : 1;
        const earned = n + stars * 2;
        addStars(earned, n, n, hints + ' רמזים');
        S.stats.wordsearchGames++; S.stats.wordsFound += n;
        if (wsLevel === 'hard') S.stats.searchHard++;
        if (hints === 0) S.stats.searchNoHint++;
        markPlayed(); save();
        sfx('win'); confetti();
        h(`<section class="panel center">
          <h1>מצאת את כל המילים! 🎉</h1>
          <div class="result-stars">${[1, 2, 3].map(k => `<span class="${k <= stars ? '' : 'off'}">⭐</span>`).join('')}</div>
          <p>${n} מילים בזמן ${fmt(secs)}${hints ? `, עם ${hints} רמזים` : ', בלי אף רמז! 🦅'} · הרווחת <b>${earned}</b> כוכבים</p>
          <ul class="mistakes">${placed.map(p => `<li style="background:#f0fdf4"><b>${esc(p.w.term)}</b> – ${esc(p.w.def)}</li>`).join('')}</ul>
          <div class="row center" style="margin-top:14px">
            <button class="btn teal" id="again">🔁 עוד תפזורת</button>
            <button class="btn ghost" data-go="hebrew">${LULI_ICON} לאיזור של לולי</button>
          </div>
        </section>`);
        document.getElementById('again').onclick = wordsearchPlay; bindGo();
        checkBadges();
      },
    });
  }

  // the word-search board itself, shared by Luli's (definitions) and Duvduv's (pictures) games.
  // cfg: g (letter grid), placed [{s, cells, found}], clueLabel, clue(p), answer(p), onFound(p), onWin({n, hints, secs, fmt}), again
  function wsGame(cfg) {
    const { g, placed } = cfg;
    const N = g.length, n = placed.length;
    const bank = shuffle(placed);
    let found = 0, secs = 0, hints = 0, color = 0;
    h(`<section>
      <div class="hud"><span>✅ נמצאו: <b id="fd">0</b>/${n}</span><span>💡 רמזים: <b id="hn">0</b></span><span>⏱️ <b id="tm">0:00</b></span></div>
      <div class="ws-layout">
        <div class="ws-board">
          <div class="ws-grid ${cfg.big ? 'big' : ''}" id="wsg" style="--n:${N}">
            ${g.map((row, r) => row.map((ch, c) => `<div class="ws-cell" data-r="${r}" data-c="${c}">${ch}</div>`).join('')).join('')}
          </div>
          <div class="row center" style="margin:14px 0">
            <button class="btn ghost small" id="hint">💡 רמז</button>
            <button class="btn ghost small" id="again">🔁 לוח חדש</button>
          </div>
        </div>
        <div class="panel ws-clues">
          <div class="label">${cfg.clueLabel}</div>
          <ol class="ws-bank ${cfg.bankClass || ''}">${bank.map(p => `<li data-s="${p.s}">${cfg.clue(p)}<span class="ans"></span></li>`).join('')}</ol>
        </div>
      </div>
    </section>`);
    const gridEl = document.getElementById('wsg');
    const cellEls = [...gridEl.querySelectorAll('.ws-cell')];
    const cellOf = (r, c) => cellEls[r * N + c];
    const fmt = s => Math.floor(s / 60) + ':' + pad(s % 60);
    every(() => { secs++; document.getElementById('tm').textContent = fmt(secs); }, 1000);
    document.getElementById('again').onclick = cfg.again;
    if (cfg.onClueClick) $app.querySelectorAll('.ws-bank li').forEach(li => li.onclick = () => cfg.onClueClick(placed.find(p => p.s === li.dataset.s)));

    function lineCells(a, b) {
      const r0 = +a.dataset.r, c0 = +a.dataset.c, r1 = +b.dataset.r, c1 = +b.dataset.c;
      if (!(r0 === r1 || c0 === c1 || Math.abs(r1 - r0) === Math.abs(c1 - c0))) return null;
      const dr = Math.sign(r1 - r0), dc = Math.sign(c1 - c0), len = Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0));
      const out = [];
      for (let i = 0; i <= len; i++) out.push(cellOf(r0 + dr * i, c0 + dc * i));
      return out;
    }
    function paint(cells) {
      cellEls.forEach(e => e.classList.remove('sel'));
      (cells || []).forEach(e => e.classList.add('sel'));
    }
    function check(cells) {
      if (cells.length < 2) return;
      const s = cells.map(e => e.textContent).join('');
      const rev = [...s].reverse().join('');
      const p = placed.find(x => !x.found && (x.s === s || x.s === rev));
      if (!p) { sfx('bad'); gridEl.classList.add('nope'); later(() => gridEl.classList.remove('nope'), 400); return; }
      p.found = true; found++;
      const k = color++ % 8;
      cells.forEach(e => { e.className = e.className.replace(/\bf\d\b/g, '').trim() + ' found f' + k; });
      const li = $app.querySelector(`.ws-bank li[data-s="${p.s}"]`);
      li.classList.add('done', 'f' + k);
      li.querySelector('.ans').innerHTML = cfg.answer(p);
      if (cfg.onFound) cfg.onFound(p);
      save();
      document.getElementById('fd').textContent = found;
      sfx('good'); confetti(30);
      if (found === n) later(() => { stopTimers(); cfg.onWin({ n, hints, secs, fmt }); }, 900);
    }

    // drag from first to last letter, or tap first then last
    let start = null, cur = null, pending = null, dragging = false;
    const cellAt = (x, y) => { const el = document.elementFromPoint(x, y); return el && el.classList.contains('ws-cell') ? el : null; };
    gridEl.addEventListener('pointerdown', e => {
      const c = cellAt(e.clientX, e.clientY); if (!c) return;
      e.preventDefault();
      try { gridEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      dragging = true; start = pending || c; cur = c;
      paint(lineCells(start, cur) || [start]);
    });
    gridEl.addEventListener('pointermove', e => {
      if (!dragging) return;
      const c = cellAt(e.clientX, e.clientY);
      if (!c || c === cur) return;
      cur = c;
      const l = lineCells(start, cur); if (l) paint(l);
    });
    gridEl.addEventListener('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      if (cur === start && !pending) { pending = start; paint([start]); sfx('tap'); return; }
      const l = lineCells(start, cur);
      pending = null; paint(null);
      if (l) check(l);
    });
    gridEl.addEventListener('pointercancel', () => { dragging = false; pending = null; paint(null); });

    document.getElementById('hint').onclick = () => {
      const left = placed.filter(p => !p.found);
      if (!left.length) return;
      hints++; document.getElementById('hn').textContent = hints; sfx('tap');
      const p = pick(left);
      const [r, c] = p.cells[0];
      const el = cellOf(r, c);
      el.classList.remove('hint'); void el.offsetWidth; el.classList.add('hint');
      const li = $app.querySelector(`.ws-bank li[data-s="${p.s}"]`);
      li.classList.remove('hint'); void li.offsetWidth; li.classList.add('hint');
    };
  }


  // ===== Flash cards =====
  function flash() {
    h(`<section class="panel">
      <h2>🃏 כרטיסיות</h2>
      <p>לוחצים על הכרטיס כדי לראות את הפירוש, ואז מסמנים אם ידעתם.</p>
      ${poolPicker(1)}
      <button class="btn orange" id="go">מתחילים ללמוד 📚</button>
    </section>`);
    bindPoolPicker(flash);
    document.getElementById('go').onclick = () => { if (ensurePool(1)) flashPlay(); };
  }
  function flashPlay() {
    const deck = choose(poolWords(), 10);
    let i = 0, knew = 0;
    function show() {
      const w = deck[i];
      h(`<section>
        <div class="hud"><span>כרטיס ${i + 1}/${deck.length}</span><span>✅ ידעתי: ${knew}</span></div>
        <button class="flash" id="card"><div class="inner">
          <div class="face f1">${esc(w.term)}<small>לחצו כדי להפוך</small></div>
          <div class="face f2">${esc(w.def)}</div></div></button>
        <div class="row center" style="margin-top:20px" id="actions" hidden>
          <button class="btn green" id="yes">😀 ידעתי!</button>
          <button class="btn orange" id="no">🤔 עוד לא</button>
        </div>
        <div class="row center" style="margin-top:12px">
          ${heVoice() ? '<button class="btn ghost small" id="say">🔊 השמעה</button>' : ''}
          <button class="btn ghost small" id="favB">${S.fav.includes(w.id) ? '⭐ במועדפים' : '☆ למועדפים'}</button>
        </div>
      </section>`);
      const card = document.getElementById('card');
      card.onclick = () => { sfx('flip'); card.classList.toggle('open'); document.getElementById('actions').hidden = false; };
      const sb = document.getElementById('say'); if (sb) sb.onclick = () => say(w.term);
      document.getElementById('favB').onclick = (e) => { toggleFav(w.id); e.target.textContent = S.fav.includes(w.id) ? '⭐ במועדפים' : '☆ למועדפים'; };
      const next = (ok) => {
        record(w.id, ok); if (ok) knew++; S.stats.flashSeen++; save();
        sfx(ok ? 'good' : 'tap');
        i++; i < deck.length ? show() : done();
      };
      document.getElementById('yes').onclick = () => next(true);
      document.getElementById('no').onclick = () => next(false);
    }
    function done() {
      addStars(knew, knew, deck.length); markPlayed(); save(); sfx('win'); confetti(80);
      h(`<section class="panel center">
        <h1>סיימת את החבילה! 🎉</h1>
        <p>ידעת <b>${knew}</b> מתוך ${deck.length} מילים והרווחת <b>${knew}</b> כוכבים.</p>
        <div class="row center"><button class="btn orange" id="again">🔁 חבילה נוספת</button>
        <button class="btn pink" data-go="trivia">❓ לטריוויה</button></div>
      </section>`);
      document.getElementById('again').onclick = flashPlay; bindGo();
      checkBadges();
    }
    show();
  }

  // ===== Dictionary =====
  let wFilter = 'all', wQuery = '';
  function toggleFav(id) {
    const k = S.fav.indexOf(id);
    if (k >= 0) S.fav.splice(k, 1); else S.fav.push(id);
    save(); sfx('tap');
  }
  function words() {
    h(`<section>
      <div class="panel">
        <h2>📖 המילון שלי</h2>
        <input class="search" id="q" type="search" placeholder="🔎 חפשו מילה או פירוש..." value="${esc(wQuery)}">
        <div class="chips" style="margin-top:12px">
          ${[['all', 'הכול'], ['fav', '⭐ מועדפים'], ['hard', '💪 קשות'], ['mastered', '✅ שלטתי']].map(([k, l]) =>
            `<button class="chip ${wFilter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}
        </div>
        <div class="muted" id="count"></div>
      </div>
      <ul class="word-list" id="list"></ul>
    </section>`);
    const q = document.getElementById('q');
    q.oninput = () => { wQuery = q.value; renderList(); };
    $app.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { wFilter = b.dataset.f; sfx('tap'); words(); });
    renderList();
  }
  function renderList() {
    const qq = strip(wQuery.trim());
    const voice = !!heVoice();
    const list = WORDS.filter(w =>
      (wFilter === 'all' || (wFilter === 'fav' && S.fav.includes(w.id)) || (wFilter === 'hard' && isHard(w.id)) || (wFilter === 'mastered' && isMastered(w.id))) &&
      (!qq || strip(w.term).includes(qq) || strip(w.def).includes(qq)));
    document.getElementById('count').textContent = `${list.length} מילים`;
    const ul = document.getElementById('list');
    ul.innerHTML = list.map(w => `<li class="word-item">
      <div class="grow"><div class="t">${esc(w.term)}${isMastered(w.id) ? '<span class="badge-m">שלטתי ✓</span>' : isHard(w.id) ? '<span class="badge-h">לתרגל</span>' : ''}</div>
      <div class="d">${esc(w.def)}</div></div>
      ${voice ? `<button data-say="${esc(w.id)}" aria-label="השמעה">🔊</button>` : ''}
      <button data-fav="${esc(w.id)}" aria-label="מועדפים">${S.fav.includes(w.id) ? '⭐' : '☆'}</button></li>`).join('') ||
      '<li class="panel center">לא נמצאו מילים 🙈</li>';
    ul.querySelectorAll('[data-fav]').forEach(b => b.onclick = () => { toggleFav(b.dataset.fav); b.textContent = S.fav.includes(b.dataset.fav) ? '⭐' : '☆'; });
    ul.querySelectorAll('[data-say]').forEach(b => b.onclick = () => say(WORDS.find(w => w.id === b.dataset.say).term));
  }

  // ===== Duvduv's area (האיזור של דובדוב): Hebrew games for 1st graders =====
  const KIDS = [];
  (window.KIDS_RAW || '').split('\n').forEach(line => {
    const i = line.indexOf('|'); if (i < 0) return;
    const e = line.slice(0, i).trim(), w = line.slice(i + 1).trim();
    if (e && w) KIDS.push({ e, w, letter: firstLetter(w), parts: w.match(/[א-ת][֑-ׇ]*/g) || [] });
  });
  const KID_LETTERS = [...new Set(KIDS.map(k => k.letter))];
  const LETTER_NAMES = window.LETTER_NAMES || {};
  const DUV_GAMES = [
    { id: 'duvStory',    emoji: '📖', title: 'קוראים סיפור',      sub: 'סיפור קצר ו-3 שאלות',           tile: 'tile-cherry' },
    { id: 'duvSearch',   emoji: '🔎', title: 'תפזורת',            sub: 'מוצאים בלוח את המילים של התמונות', tile: 'tile-pink' },
    { id: 'duvMissing',  emoji: '🕵️', title: 'האות החסרה',        sub: 'איזו אות חסרה במילה? (מאתגר!)', tile: 'tile-blue' },
    { id: 'duvWrite',    emoji: '✍️', title: 'כותבים מילה',       sub: 'רואים תמונה וכותבים את כל המילה', tile: 'tile-purple' },
    { id: 'duvSentence', emoji: '🧩', title: 'מי אני?',           sub: 'קוראים משפט ומוצאים תמונה',     tile: 'tile-teal' },
    { id: 'duvSound',    emoji: '🔉', title: 'הצליל הראשון',      sub: 'אות וניקוד – באיזה צליל מתחילה?', tile: 'tile-green' },
    { id: 'duvEnglish',  emoji: '🗣️', title: 'מילים באנגלית',     sub: 'צבעים, משפחה, חיות, פירות וירקות', tile: 'tile-indigo' },
    { id: 'duvMath',     emoji: '🔢', title: 'חשבון',             sub: 'חיבור, חיסור, כפל וחילוק',      tile: 'tile-orange' },
  ];
  const DUV_PRAISE = ['כל הכבוד! 🍒', 'נכון! 👏', 'יופי! 🌟', 'מעולה! 🎉', 'אלוף! 🏆'];
  const voiceOn = () => !!heVoice();

  function duvduv() {
    const kidName = S.name ? ` ${esc(S.name)}` : '';
    h(`<section>
      <div class="panel duv-hero">
        <div class="duv-mascot">🍒</div>
        <div>
          <h1>היי${kidName}! אני דובדוב</h1>
          <div>בואו נשחק ונלמד ביחד!</div>
        </div>
      </div>
      ${dailyBanner('duv')}
      <div class="game-grid">
        ${DUV_GAMES.map(g => `<button class="game-tile ${g.tile}" data-go="${g.id}"><span class="emoji">${g.emoji}</span><span class="title">${g.title}</span><span class="sub">${g.sub}</span></button>`).join('')}
      </div>
    </section>`);
    bindGo(); bindDailyBanner('duv');
  }

  function duvDots(results, i, total) {
    return `<div class="q-progress">${Array.from({ length: total }, (_, k) => `<i class="${k < i ? (results[k] ? 'ok' : 'bad') : k === i ? 'now' : ''}"></i>`).join('')}</div>`;
  }

  function duvResult(right, total, again, againLabel) {
    const stars = right >= total * 0.9 ? 3 : right >= total * 0.6 ? 2 : right > 0 ? 1 : 0;
    addStars(right, right, total);
    S.stats.duvGames++;
    if (right === total && total >= 8) S.stats.duvPerfect++;
    markPlayed(); save();
    sfx(stars >= 2 ? 'win' : 'good'); if (stars >= 2) confetti();
    const msg = right === total ? 'וואו, מושלם! 🤩' : stars === 3 ? 'מדהים! 🤩' : stars === 2 ? 'כל הכבוד! 🎉' : 'יופי של התחלה! 🌱';
    h(`<section class="panel center">
      <div class="duv-mascot">🍒</div>
      <h1>${msg}</h1>
      <div class="result-stars">${[1, 2, 3].map(k => `<span class="${k <= stars ? '' : 'off'}">⭐</span>`).join('')}</div>
      <p style="font-size:22px">הצלחת <b>${right}</b> מתוך ${total} · קיבלת <b>${right}</b> כוכבים</p>
      <div class="row center">
        <button class="btn cherry" id="again">${againLabel || '🔁 עוד פעם'}</button>
        <button class="btn ghost" data-go="duvduv">🍒 לאיזור של דובדוב</button>
      </div>
    </section>`);
    say(msg.replace(/[^א-ת ,!]/g, ''));
    document.getElementById('again').onclick = again; bindGo();
    checkBadges();
  }

  // 1. which letter does the picture start with?
  function duvFirst() {
    const qs = draw('duvFirst', KIDS, 10), results = [];
    let i = 0;
    function show() {
      const w = qs[i];
      const opts = shuffle([w.letter, ...shuffle(KID_LETTERS.filter(x => x !== w.letter)).slice(0, 2)]);
      const v = voiceOn();
      h(`<section><div class="panel center duv-card">
        ${duvDots(results, i, qs.length)}
        <div class="duv-ask">באיזו אות מתחילה המילה?</div>
        <div class="duv-pic">${w.e}</div>
        <div class="duv-word ${v ? 'hide' : ''}" id="dw">${w.w}</div>
        ${v ? `<div class="row center"><button class="btn ghost small" id="sayB">🔊 שמעו</button><button class="btn ghost small" id="showW">👀 הראו את המילה</button></div>` : ''}
        <div class="duv-opts">${opts.map(o => `<button class="duv-letter" data-o="${o}">${o}</button>`).join('')}</div>
        <div class="feedback" id="fb"></div>
      </div></section>`);
      if (v) {
        later(() => say(w.w, true), 250);
        document.getElementById('sayB').onclick = () => say(w.w, true);
        document.getElementById('showW').onclick = () => document.getElementById('dw').classList.remove('hide');
      }
      const btns = [...$app.querySelectorAll('.duv-letter')];
      btns.forEach(b => b.onclick = () => {
        btns.forEach(x => x.disabled = true);
        const ok = b.dataset.o === w.letter;
        results.push(mark(qs[i], ok));
        document.getElementById('dw').classList.remove('hide');
        if (ok) { b.classList.add('right'); sfx('good'); document.getElementById('fb').textContent = pick(DUV_PRAISE); }
        else {
          b.classList.add('wrong'); sfx('bad');
          btns.find(x => x.dataset.o === w.letter).classList.add('right');
          document.getElementById('fb').textContent = `המילה ${strip(w.w)} מתחילה באות ${w.letter}`;
        }
        say(`${w.w}, ${LETTER_NAMES[w.letter] || w.letter}`, true);
        later(() => { i++; i < qs.length ? show() : duvResult(results.filter(Boolean).length, qs.length, duvFirst); }, ok ? 1500 : 2800);
      });
    }
    show();
  }

  // 2. read the word and choose its picture
  function duvRead() {
    const qs = draw('duvRead', KIDS, 10), results = [];
    let i = 0;
    function show() {
      const w = qs[i];
      const opts = shuffle([w, ...shuffle(KIDS.filter(x => x !== w && x.letter !== w.letter)).slice(0, 2)]);
      h(`<section><div class="panel center duv-card">
        ${duvDots(results, i, qs.length)}
        <div class="duv-ask">קראו את המילה ובחרו את התמונה המתאימה</div>
        <div class="duv-word big">${w.w}</div>
        ${voiceOn() ? '<button class="btn ghost small" id="sayB">🔊 עזרה: שמעו את המילה</button>' : ''}
        <div class="duv-opts">${opts.map((o, k) => `<button class="duv-pic-btn" data-k="${k}" aria-label="תמונה ${k + 1}">${o.e}</button>`).join('')}</div>
        <div class="feedback" id="fb"></div>
      </div></section>`);
      const sb = document.getElementById('sayB'); if (sb) sb.onclick = () => say(w.w, true);
      const btns = [...$app.querySelectorAll('.duv-pic-btn')];
      btns.forEach(b => b.onclick = () => {
        btns.forEach(x => x.disabled = true);
        const ok = opts[+b.dataset.k] === w;
        results.push(mark(qs[i], ok));
        if (ok) { b.classList.add('right'); sfx('good'); document.getElementById('fb').textContent = pick(DUV_PRAISE); }
        else { b.classList.add('wrong'); sfx('bad'); btns[opts.indexOf(w)].classList.add('right'); document.getElementById('fb').textContent = 'כמעט! זאת התמונה הנכונה 👆'; }
        say(w.w, true);
        later(() => { i++; i < qs.length ? show() : duvResult(results.filter(Boolean).length, qs.length, duvRead); }, ok ? 1400 : 2600);
      });
    }
    show();
  }

  // 3. build the word from its letters (each letter keeps its niqqud)
  function duvBuild() {
    const qs = draw('duvBuild', KIDS.filter(k => k.parts.length >= 2 && k.parts.length <= 5), 8), results = [];
    let i = 0;
    function show() {
      const w = qs[i], parts = w.parts;
      let tiles = shuffle(parts.map((p, k) => ({ p, k })));
      if (tiles.every((t, k) => t.k === k)) tiles = tiles.reverse(); // never already in order
      let pos = 0, mistakes = 0;
      h(`<section><div class="panel center duv-card">
        ${duvDots(results, i, qs.length)}
        <div class="duv-ask">סדרו את האותיות ובנו את המילה</div>
        <div class="duv-pic">${w.e}</div>
        <div class="duv-slots">${parts.map((_, k) => `<div class="duv-slot" data-s="${k}"></div>`).join('')}</div>
        <div class="duv-opts">${tiles.map((t, k) => `<button class="duv-letter tile" data-t="${k}">${t.p}</button>`).join('')}</div>
        <div class="row center">${voiceOn() ? '<button class="btn ghost small" id="sayB">🔊 שמעו את המילה</button>' : ''}<button class="btn ghost small" id="hintB">💡 רמז</button></div>
        <div class="feedback" id="fb"></div>
      </div></section>`);
      const sb = document.getElementById('sayB'); if (sb) sb.onclick = () => say(w.w, true);
      const slots = [...$app.querySelectorAll('.duv-slot')];
      const btns = [...$app.querySelectorAll('.duv-letter.tile')];
      document.getElementById('hintB').onclick = () => {
        const b = btns.find(x => !x.disabled && tiles[+x.dataset.t].p === parts[pos]);
        if (b) { mistakes++; b.classList.remove('hint'); void b.offsetWidth; b.classList.add('hint'); sfx('tap'); }
      };
      btns.forEach(b => b.onclick = () => {
        const t = tiles[+b.dataset.t];
        if (t.p !== parts[pos]) { // same letter with the same niqqud counts too
          mistakes++; sfx('bad'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); return;
        }
        sfx('tap'); b.disabled = true; b.classList.add('used');
        slots[pos].textContent = t.p; slots[pos].classList.add('filled'); pos++;
        if (pos === parts.length) {
          const ok = mistakes === 0; results.push(mark(qs[i], ok));
          S.stats.duvBuilt++; save();
          sfx('good'); confetti(40); say(w.w, true);
          document.getElementById('fb').textContent = pick(DUV_PRAISE);
          btns.forEach(x => x.disabled = true);
          later(() => { i++; i < qs.length ? show() : duvResult(results.filter(Boolean).length, qs.length, duvBuild); }, 1800);
        }
      });
    }
    show();
  }

  // 4. the missing letter: a letter is hidden anywhere in the word (not only the first),
  //    and the wrong options are letters that look or sound alike – the harder game of the area
  const CONFUSABLE = {
    'א': 'עה', 'ב': 'כפו', 'ג': 'זנ', 'ד': 'רת', 'ה': 'חא', 'ו': 'זיב', 'ז': 'וג', 'ח': 'הכת', 'ט': 'תמ', 'י': 'ו',
    'כ': 'בקח', 'ל': 'ר', 'מ': 'נט', 'נ': 'מג', 'ס': 'שצ', 'ע': 'אצ', 'פ': 'בכ', 'צ': 'סע', 'ק': 'כ', 'ר': 'דל', 'ש': 'ס', 'ת': 'טד',
  };
  const FINALS = 'ךםןףץ';
  function duvMissing() {
    const qs = draw('duvMissing', KIDS.filter(k => k.parts.length >= 3), 10), results = [];
    let i = 0;
    function show() {
      const w = qs[i];
      // never hide a final letter (ך ם ן ף ץ); prefer a letter that is not the first one
      const spots = w.parts.map((_, k) => k).filter(k => !FINALS.includes(w.parts[k][0]));
      const later2 = spots.filter(k => k > 0);
      const k = pick(later2.length ? later2 : spots);
      const L = w.parts[k][0];
      const alike = shuffle([...(CONFUSABLE[L] || '')].filter(x => x !== L)).slice(0, 2);
      const others = shuffle(KID_LETTERS.filter(x => x !== L && !alike.includes(x))).slice(0, 3 - alike.length);
      const opts = shuffle([L, ...alike, ...others]);
      const wordWithGap = w.parts.map((p, j) => j === k ? '<span class="duv-gap">?</span>' : p).join('');
      h(`<section><div class="panel center duv-card">
        ${duvDots(results, i, qs.length)}
        <div class="duv-ask">איזו אות חסרה במילה?</div>
        <div class="duv-pic">${w.e}</div>
        <div class="duv-word big" id="dw">${wordWithGap}</div>
        ${voiceOn() ? '<button class="btn ghost small" id="sayB">🔊 שמעו את המילה</button>' : ''}
        <div class="duv-opts">${opts.map(o => `<button class="duv-letter" data-o="${o}">${o}</button>`).join('')}</div>
        <div class="feedback" id="fb"></div>
      </div></section>`);
      const sb = document.getElementById('sayB'); if (sb) sb.onclick = () => say(w.w, true);
      const btns = [...$app.querySelectorAll('.duv-letter')];
      btns.forEach(b => b.onclick = () => {
        btns.forEach(x => x.disabled = true);
        const ok = b.dataset.o === L;
        results.push(mark(qs[i], ok));
        if (ok) S.stats.duvMissing++;
        save();
        document.getElementById('dw').innerHTML = w.parts.map((p, j) => j === k ? `<span class="duv-found ${ok ? '' : 'fix'}">${p}</span>` : p).join('');
        if (ok) { b.classList.add('right'); sfx('good'); document.getElementById('fb').textContent = pick(DUV_PRAISE); }
        else {
          b.classList.add('wrong'); sfx('bad');
          btns.find(x => x.dataset.o === L).classList.add('right');
          document.getElementById('fb').textContent = `חסרה האות ${L} (${strip(LETTER_NAMES[L] || L)})`;
        }
        say(w.w, true);
        later(() => { i++; i < qs.length ? show() : duvResult(results.filter(Boolean).length, qs.length, duvMissing); }, ok ? 1600 : 3000);
      });
    }
    show();
  }

  // 5. writing: see a picture and write the whole word (on-screen letters or the keyboard)
  const HEB_KEYS = 'אבגדהוזחטיכלמנסעפצקרשת';
  const FINAL_OF = { 'כ': 'ך', 'מ': 'ם', 'נ': 'ן', 'פ': 'ף', 'צ': 'ץ' };
  const REGULAR_OF = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
  let duvKeyHandler = null;
  document.addEventListener('keydown', e => { if (duvKeyHandler && location.hash === '#duvWrite') duvKeyHandler(e); });
  function duvWrite() {
    const qs = draw('duvWrite', KIDS.filter(k => { const n = strip(k.w).replace(/[^א-ת]/g, '').length; return n >= 2 && n <= 6; }), 8), results = [];
    let i = 0;
    function show() {
      const w = qs[i], target = [...strip(w.w).replace(/[^א-ת]/g, '')];
      const typed = Array(target.length).fill(''), locked = Array(target.length).fill(false);
      let tries = 0, hints = 0, busy = false;
      h(`<section><div class="panel center duv-card">
        ${duvDots(results, i, qs.length)}
        <div class="duv-ask">כתבו את המילה</div>
        <div class="duv-pic">${w.e}</div>
        <div class="duv-slots" id="slots">${target.map((_, k) => `<div class="duv-slot" data-s="${k}"></div>`).join('')}</div>
        <div class="row center">${voiceOn() ? '<button class="btn ghost small" id="sayB">🔊 שמעו</button>' : ''}<button class="btn ghost small" id="hintB">💡 אות</button></div>
        <div class="feedback" id="fb"></div>
        <div class="heb-kbd">
          <div class="kbd-row">${[...HEB_KEYS].map(c => `<button class="kbd-key" data-k="${c}">${c}</button>`).join('')}</div>
          <div class="kbd-row">${Object.values(FINAL_OF).map(c => `<button class="kbd-key final" data-k="${c}">${c}</button>`).join('')}
            <button class="kbd-key wide" data-k="del">⌫ מחק</button><button class="kbd-key wide ok" data-k="check">בדיקה ✔️</button></div>
        </div>
      </div></section>`);
      const slots = [...$app.querySelectorAll('.duv-slot')], fb = document.getElementById('fb');
      const sb = document.getElementById('sayB'); if (sb) sb.onclick = () => say(w.w, true);
      if (voiceOn()) later(() => say(w.w, true), 300);
      const paint = () => slots.forEach((s, k) => { s.textContent = typed[k]; s.classList.toggle('filled', !!typed[k]); s.classList.toggle('locked', locked[k]); });
      const put = c => {
        if (busy) return;
        const k = typed.findIndex((t, j) => !t && !locked[j]);
        if (k < 0) return;
        typed[k] = c; sfx('tap'); paint();
      };
      const del = () => {
        if (busy) return;
        for (let k = typed.length - 1; k >= 0; k--) if (typed[k] && !locked[k]) { typed[k] = ''; break; }
        paint();
      };
      const check = () => {
        if (busy) return;
        if (typed.some(t => !t)) { fb.textContent = 'עוד לא סיימתם לכתוב 🙂'; return; }
        tries++;
        let tip = '';
        target.forEach((c, k) => {
          if (typed[k] === c) { locked[k] = true; return; }
          if (REGULAR_OF[c] && typed[k] === REGULAR_OF[c]) tip = `בסוף מילה כותבים ${c} (${c} סופית)`;
          if (REGULAR_OF[typed[k]] && REGULAR_OF[typed[k]] === c) tip = `${typed[k]} סופית כותבים רק בסוף מילה`;
          slots[k].classList.add('wrong');
        });
        const ok = locked.every(Boolean);
        if (ok) {
          busy = true;
          results.push(mark(qs[i], tries === 1 && hints === 0));
          S.stats.duvWritten = (S.stats.duvWritten || 0) + 1; save();
          sfx('good'); confetti(40);
          fb.innerHTML = `${pick(DUV_PRAISE)} <span class="duv-word-small">${w.w}</span>`;
          say(w.w, true);
          paint();
          later(() => { i++; i < qs.length ? show() : duvResult(results.filter(Boolean).length, qs.length, duvWrite); }, 1900);
          return;
        }
        sfx('bad');
        fb.textContent = tip || 'כמעט! האותיות האדומות לא נכונות – נסו שוב';
        busy = true;
        later(() => {
          slots.forEach(s => s.classList.remove('wrong'));
          target.forEach((_, k) => { if (!locked[k]) typed[k] = ''; });
          busy = false; paint();
          if (tries >= 3) { // after three tries, show the word and move on
            busy = true; results.push(mark(qs[i], false));
            target.forEach((c, k) => { typed[k] = c; locked[k] = true; });
            paint(); fb.innerHTML = `ככה כותבים: <span class="duv-word-small">${w.w}</span>`; say(w.w, true);
            later(() => { i++; i < qs.length ? show() : duvResult(results.filter(Boolean).length, qs.length, duvWrite); }, 2600);
          }
        }, 1200);
      };
      document.getElementById('hintB').onclick = () => {
        if (busy) return;
        const k = target.findIndex((c, j) => !locked[j] && typed[j] !== c);
        if (k < 0) return;
        hints++; typed[k] = target[k]; locked[k] = true; sfx('tap'); paint();
      };
      $app.querySelectorAll('.kbd-key').forEach(b => b.onclick = () => {
        const k = b.dataset.k;
        if (k === 'del') del(); else if (k === 'check') check(); else put(k);
      });
      duvKeyHandler = e => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (/^[א-ת]$/.test(e.key)) { e.preventDefault(); put(e.key); }
        else if (e.key === 'Backspace') { e.preventDefault(); del(); }
        else if (e.key === 'Enter') { e.preventDefault(); check(); }
      };
    }
    show();
  }

  // 6. the first sound: which letter + vowel does the word start with? (niqqud)
  const VOWEL_SIGNS = { a: 'ָ', e: 'ֵ', i: 'ִ', o: 'וֹ', u: 'וּ' };
  function firstSound(w) {
    const p0 = w.parts[0] || '', marks = p0.slice(1);
    let g = null;
    if (/[ֲַָ]/.test(marks)) g = 'a';
    else if (/[ֱֵֶ]/.test(marks)) g = 'e';
    else if (/ִ/.test(marks)) g = 'i';
    else if (/[ֳֹ]/.test(marks)) g = 'o';
    else if (/ֻ/.test(marks)) g = 'u';
    else if (!/ְ/.test(marks) && w.parts[1]) { // no vowel on the first letter: וֹ / וּ after it
      if (w.parts[1] === 'וֹ') g = 'o';
      else if (w.parts[1] === 'וּ') g = 'u';
    }
    if (!g) return null;
    const cons = p0[0] + marks.replace(/[^ּׁׂ]/g, ''); // keep dagesh and the shin dot
    // the word's own vowel mark (patach / kamatz, tsere / segol...), so the right option looks like the word
    const own = (marks.match(/[ֱֲֳִֵֶַָֹֻ]/) || [])[0];
    return { g, cons, sign: own || VOWEL_SIGNS[g] };
  }
  const syllable = (fs, g) => fs.cons + (g === fs.g ? fs.sign : VOWEL_SIGNS[g]);
  function duvSound() {
    const pool = KIDS.filter(k => firstSound(k));
    const qs = draw('duvSound', pool, 10), results = [];
    let i = 0;
    function show() {
      const w = qs[i], fs = firstSound(w);
      const groups = shuffle([fs.g, ...shuffle(Object.keys(VOWEL_SIGNS).filter(g => g !== fs.g)).slice(0, 2)]);
      const v = voiceOn();
      h(`<section><div class="panel center duv-card">
        ${duvDots(results, i, qs.length)}
        <div class="duv-ask">באיזה צליל מתחילה המילה?</div>
        <div class="duv-pic">${w.e}</div>
        <div class="duv-word ${v ? 'hide' : ''}" id="dw">${w.w}</div>
        ${v ? '<button class="btn ghost small" id="sayB">🔊 שמעו את המילה</button>' : ''}
        <div class="duv-opts">${groups.map(g => `<button class="duv-letter syl" data-g="${g}">${syllable(fs, g)}</button>`).join('')}</div>
        <div class="feedback" id="fb"></div>
      </div></section>`);
      if (v) { later(() => say(w.w, true), 250); document.getElementById('sayB').onclick = () => say(w.w, true); }
      const btns = [...$app.querySelectorAll('.duv-letter')];
      btns.forEach(b => b.onclick = () => {
        btns.forEach(x => x.disabled = true);
        const ok = b.dataset.g === fs.g;
        results.push(mark(qs[i], ok));
        document.getElementById('dw').classList.remove('hide');
        b.classList.add(ok ? 'right' : 'wrong');
        if (!ok) btns.find(x => x.dataset.g === fs.g).classList.add('right');
        sfx(ok ? 'good' : 'bad');
        document.getElementById('fb').textContent = ok ? pick(DUV_PRAISE) : `המילה מתחילה ב-${syllable(fs, fs.g)}`;
        say(w.w, true);
        later(() => { i++; i < qs.length ? show() : duvResult(results.filter(Boolean).length, qs.length, duvSound); }, ok ? 1500 : 2800);
      });
    }
    show();
  }

  // 8. rhymes: which picture rhymes with this word?
  const KIDS_RHYMES = (window.KIDS_RHYMES || []).map(([end, words]) => ({ end, words: words.map(([e, w]) => ({ e, w })) }));
  function duvRhyme() {
    const all = KIDS_RHYMES.flatMap((g, gi) => g.words.map(x => ({ ...x, gi })));
    const qs = draw('duvRhyme', all, 10), results = [];
    let i = 0;
    function show() {
      const x = qs[i], g = KIDS_RHYMES[x.gi];
      const right = pick(g.words.filter(y => y.w !== x.w));
      const others = shuffle(all.filter(y => y.gi !== x.gi && y.e !== x.e && y.e !== right.e));
      const wrong = [];
      for (const y of others) { if (wrong.length === 2) break; if (!wrong.some(z => z.gi === y.gi)) wrong.push(y); }
      const opts = shuffle([right, ...wrong]);
      h(`<section><div class="panel center duv-card">
        ${duvDots(results, i, qs.length)}
        <div class="duv-ask">איזו מילה מתחרזת עם</div>
        <div class="rhyme-target"><span class="duv-pic small">${x.e}</span><span class="duv-word">${x.w}</span></div>
        ${voiceOn() ? '<button class="btn ghost small" id="sayB">🔊 שמעו</button>' : ''}
        <div class="duv-opts">${opts.map((o, k) => `<button class="duv-pic-btn rhyme" data-k="${k}"><span>${o.e}</span><small>${o.w}</small></button>`).join('')}</div>
        <div class="feedback" id="fb"></div>
      </div></section>`);
      if (voiceOn()) { later(() => say(x.w, true), 250); document.getElementById('sayB').onclick = () => say(x.w, true); }
      const btns = [...$app.querySelectorAll('.duv-pic-btn')];
      btns.forEach(b => b.onclick = () => {
        btns.forEach(y => y.disabled = true);
        const ok = opts[+b.dataset.k] === right;
        results.push(mark(qs[i], ok));
        b.classList.add(ok ? 'right' : 'wrong');
        if (!ok) btns[opts.indexOf(right)].classList.add('right');
        sfx(ok ? 'good' : 'bad');
        document.getElementById('fb').innerHTML = `${ok ? pick(DUV_PRAISE) + ' ' : ''}<span class="duv-word-small">${x.w} – ${right.w}</span> מִתְחָרְזוֹת 🎵`;
        say(`${x.w}, ${right.w}`, true);
        later(() => { i++; i < qs.length ? show() : duvResult(results.filter(Boolean).length, qs.length, duvRhyme); }, ok ? 1900 : 3000);
      });
    }
    show();
  }

  // 9. reading sentences: read a riddle and find the picture
  const KIDS_RIDDLES = (window.KIDS_RIDDLES || []).map(([e, w, s, g]) => ({ e, w, s, g }));
  function duvSentence() {
    const qs = draw('duvSentence', KIDS_RIDDLES, 8), results = [];
    let i = 0;
    function show() {
      const r = qs[i];
      const opts = shuffle([r, ...shuffle(KIDS_RIDDLES.filter(y => y !== r && !(r.g && y.g === r.g))).slice(0, 2)]);
      h(`<section><div class="panel center duv-card">
        ${duvDots(results, i, qs.length)}
        <div class="duv-ask">קִרְאוּ: מִי אֲנִי?</div>
        <div class="riddle">${r.s}</div>
        ${voiceOn() ? '<button class="btn ghost small" id="sayB">🔊 עזרה: הקריאו לי</button>' : ''}
        <div class="duv-opts">${opts.map((o, k) => `<button class="duv-pic-btn" data-k="${k}">${o.e}</button>`).join('')}</div>
        <div class="feedback" id="fb"></div>
      </div></section>`);
      const sb = document.getElementById('sayB'); if (sb) sb.onclick = () => say(r.s, true);
      const btns = [...$app.querySelectorAll('.duv-pic-btn')];
      btns.forEach(b => b.onclick = () => {
        btns.forEach(y => y.disabled = true);
        const ok = opts[+b.dataset.k] === r;
        results.push(mark(qs[i], ok)); if (ok) S.stats.duvRiddles = (S.stats.duvRiddles || 0) + 1;
        b.classList.add(ok ? 'right' : 'wrong');
        if (!ok) btns[opts.indexOf(r)].classList.add('right');
        sfx(ok ? 'good' : 'bad');
        document.getElementById('fb').innerHTML = `${ok ? pick(DUV_PRAISE) + ' ' : ''}אֲנִי <span class="duv-word-small">${r.w}</span>`;
        say(r.w, true);
        later(() => { i++; i < qs.length ? show() : duvResult(results.filter(Boolean).length, qs.length, duvSentence); }, ok ? 1800 : 3000);
      });
    }
    show();
  }

  // 12. reading: a short story with niqqud, then 3 questions with the story still on the screen (docs/kids-stories.js)
  const KIDS_STORIES = window.KIDS_STORIES || [];
  function duvStory() {
    const done = S.duvStories || {};
    const n = Object.keys(done).length;
    h(`<section>
      <div class="panel center">
        <h2>📖 קוראים סיפור</h2>
        <p class="muted">קוראים סיפור קצר ועונים על 3 שאלות. קראת ${n} מתוך ${KIDS_STORIES.length} סיפורים.</p>
        <button class="btn cherry" id="go">🚀 סיפור חדש</button>
      </div>
      <div class="story-list">${KIDS_STORIES.map((x, k) => `<button class="story-pick" data-k="${k}">
        <span class="e">${x.e}</span><span class="n">${x.t}</span>${done[k] !== undefined ? `<span class="s">${'⭐'.repeat(done[k]) || '📖'}</span>` : ''}
      </button>`).join('')}</div>
    </section>`);
    $app.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { sfx('tap'); duvStoryPlay(+b.dataset.k); });
    document.getElementById('go').onclick = () => { sfx('tap'); duvStoryNext(); };
  }
  // a story that wasn't read yet; when all were read, any other story
  function duvStoryNext(last) {
    const all = KIDS_STORIES.map((_, k) => k).filter(k => k !== last), fresh = all.filter(k => (S.duvStories || {})[k] === undefined);
    const k = fresh.length ? pick(fresh) : draw('duvStory', all, 1)[0];
    mark(k, true); duvStoryPlay(k);
  }
  function duvStoryPlay(k) {
    const x = KIDS_STORIES[k], results = [];
    const text = `<div class="story">${x.s.map((s, j) => `<span data-s="${j}">${s}</span>`).join(' ')}</div>`;
    const bindSay = (id, t) => { const b = document.getElementById(id); if (b) b.onclick = () => say(t, true); };
    h(`<section><div class="panel center duv-card">
      <div class="duv-pic small">${x.e}</div>
      <h2 class="story-title">${x.t}</h2>
      ${text}
      <div class="row center">
        ${voiceOn() ? '<button class="btn ghost small" id="sayB">🔊 עזרה: הקריאו לי</button>' : ''}
        <button class="btn cherry" id="read">✅ קראתי! לשאלות</button>
      </div>
    </div></section>`);
    scrollTo(0, 0);
    bindSay('sayB', x.s.join(' '));
    document.getElementById('read').onclick = () => { sfx('tap'); if (window.speechSynthesis) speechSynthesis.cancel(); show(0); };
    function show(i) {
      const [q, a, w1, w2, at] = x.qs[i], opts = shuffle([a, w1, w2]);
      h(`<section><div class="panel center duv-card">
        ${duvDots(results, i, x.qs.length)}
        ${text}
        <div class="story-q">${q}${voiceOn() ? ' <button class="icon-btn" id="sayQ" aria-label="השמעה">🔊</button>' : ''}</div>
        <div class="story-opts">${opts.map((o, j) => `<button class="story-opt" data-j="${j}">${o}</button>`).join('')}</div>
        <div class="feedback" id="fb"></div>
        <button class="btn cherry" id="next" hidden>${i + 1 < x.qs.length ? 'לשאלה הבאה ⬅️' : 'סיימתי! 🎉'}</button>
      </div></section>`);
      bindSay('sayQ', q);
      const btns = [...$app.querySelectorAll('.story-opt')];
      btns.forEach(b => b.onclick = () => {
        btns.forEach(y => y.disabled = true);
        const ok = opts[+b.dataset.j] === a;
        results.push(ok);
        b.classList.add(ok ? 'right' : 'wrong');
        if (!ok) btns[opts.indexOf(a)].classList.add('right');
        $app.querySelector(`[data-s="${at}"]`).classList.add('found'); // where the answer is in the story
        sfx(ok ? 'good' : 'bad');
        document.getElementById('fb').textContent = ok ? pick(DUV_PRAISE) : 'התשובה מסומנת בסיפור 👆';
        const next = document.getElementById('next'); next.hidden = false; next.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        next.onclick = () => {
          if (i + 1 < x.qs.length) return show(i + 1);
          const right = results.filter(Boolean).length;
          S.duvStories = S.duvStories || {}; S.duvStories[k] = Math.max(S.duvStories[k] || 0, right);
          duvResult(right, x.qs.length, () => duvStoryNext(k), '📖 עוד סיפור');
        };
      });
    }
  }

  // 11. math: + and − up to 50, × and : with numbers up to 20 (answers are whole numbers, never negative)
  const DUV_MATH = { addsub: '➕➖ חיבור וחיסור (עד 50)', muldiv: '✖️➗ כפל וחילוק (עד 20)' };
  let duvMathKind = 'addsub';
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  function mathQuestion(kind) {
    if (kind === 'addsub') {
      if (Math.random() < 0.5) { const a = rnd(1, 45), b = rnd(1, 50 - a); return { a, b, op: '+', ans: a + b }; }
      const a = rnd(5, 50), b = rnd(1, a); return { a, b, op: '-', ans: a - b };
    }
    // × and : – every number in the question and answer is at most 20; ×1 and :1 are rare
    const pairs = [];
    for (let x = 1; x <= 10; x++) for (let y = 1; y <= 10; y++) if (x * y <= 20 && x * y > 1 && (x > 1 && y > 1 || Math.random() < 0.06)) pairs.push([x, y]);
    const [x, y] = pick(pairs);
    return Math.random() < 0.5 ? { a: x, b: y, op: '×', ans: x * y } : { a: x * y, b: x, op: ':', ans: y };
  }
  function mathOptions(q) {
    const near = q.op === '+' || q.op === '-' ? [1, 2, 10, 3, 5] : [1, 2, 3, 4];
    const out = new Set([q.ans]);
    if (q.op === '×') out.add(q.a + q.b); // a common mix-up: adding instead of multiplying
    for (const d of shuffle(near.flatMap(n => [n, -n]))) { if (out.size >= 4) break; const v = q.ans + d; if (v >= 0 && v <= (q.op === '+' || q.op === '-' ? 50 : 20)) out.add(v); }
    while (out.size < 4) out.add(rnd(0, 20));
    return shuffle([...out].slice(0, 4));
  }
  function duvMath() {
    h(`<section>
      <div class="panel center">
        <h2>🔢 חשבון</h2>
        <div class="chips" style="justify-content:center">${Object.entries(DUV_MATH).map(([k, l]) => `<button class="chip ${duvMathKind === k ? 'on' : ''}" data-k="${k}">${l}</button>`).join('')}</div>
        <p class="muted">10 תרגילים. בוחרים את התשובה הנכונה!</p>
        <button class="btn cherry" id="go">🚀 מתחילים</button>
      </div>
    </section>`);
    $app.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { duvMathKind = b.dataset.k; sfx('tap'); duvMath(); });
    document.getElementById('go').onclick = duvMathPlay;
  }
  function duvMathPlay() {
    const qs = [], seen = new Set();
    while (qs.length < 10) { const q = mathQuestion(duvMathKind), k = q.a + q.op + q.b; if (!seen.has(k)) { seen.add(k); qs.push(q); } }
    const results = [];
    let i = 0;
    function show() {
      const q = qs[i], opts = mathOptions(q);
      const help = q.op === '×' ? `${q.a === 1 ? 'קבוצה אחת' : q.a + ' קבוצות'} של ${q.b}` : q.op === ':' ? `מחלקים ${q.a} ל-${q.b} קבוצות שוות` : '';
      const dots = q.op === '×' ? Array.from({ length: q.a }, () => `<span class="math-group">${'🍒'.repeat(q.b)}</span>`).join('')
        : q.op === ':' ? `<span class="math-group">${'🍒'.repeat(q.a)}</span>` : '';
      h(`<section><div class="panel center duv-card">
        ${duvDots(results, i, qs.length)}
        <div class="duv-ask">כמה זה?</div>
        <div class="math-q" dir="ltr">${q.a} ${q.op === '-' ? '−' : q.op} ${q.b} = <span class="math-ans" id="ans">?</span></div>
        ${help ? `<button class="btn ghost small" id="helpB">💡 עזרה</button><div class="math-help" id="help" hidden><div>${help}</div><div class="math-dots">${dots}</div></div>` : ''}
        <div class="duv-opts">${opts.map((o, k) => `<button class="duv-pic-btn math-opt" data-k="${k}">${o}</button>`).join('')}</div>
        <div class="feedback" id="fb"></div>
      </div></section>`);
      const hb = document.getElementById('helpB');
      if (hb) hb.onclick = () => { document.getElementById('help').hidden = false; hb.remove(); sfx('tap'); };
      const btns = [...$app.querySelectorAll('.math-opt')];
      btns.forEach(b => b.onclick = () => {
        btns.forEach(y => y.disabled = true);
        const ok = opts[+b.dataset.k] === q.ans;
        results.push(ok);
        b.classList.add(ok ? 'right' : 'wrong');
        if (!ok) btns[opts.indexOf(q.ans)].classList.add('right');
        document.getElementById('ans').textContent = q.ans;
        sfx(ok ? 'good' : 'bad');
        document.getElementById('fb').innerHTML = ok ? pick(DUV_PRAISE) : `התשובה היא <b>${q.ans}</b>`;
        later(() => { i++; i < qs.length ? show() : duvResult(results.filter(Boolean).length, qs.length, duvMathPlay); }, ok ? 1300 : 2600);
      });
    }
    show();
  }

  // 10. word search with pictures: small board, words go across (right to left) or down
  function duvSearch() {
    const N = 9, want = 10; // 10 pictures on a 9x9 board
    const words = drawOrder('duvSearch', KIDS).map(k => ({ k, s: strip(k.w).replace(/[^א-ת]/g, '') })).filter(x => x.s.length >= 2 && x.s.length <= 6);
    let best = null;
    for (let attempt = 0; attempt < 60 && !(best && best.placed.length >= want); attempt++) {
      const g = Array.from({ length: N }, () => Array(N).fill(''));
      const placed = [];
      for (const x of words) {
        if (placed.length >= want) break;
        if (placed.some(p => p.s.includes(x.s) || x.s.includes(p.s) || p.w.e === x.k.e)) continue;
        const res = wsPlace(g, x.s, shuffle([[0, 1], [1, 0]]));
        if (res) placed.push({ w: x.k, s: x.s, cells: res.cells, found: false });
      }
      if (!best || placed.length > best.placed.length) best = { g, placed };
    }
    best.placed.forEach(p => mark(p.w, true));
    best.g.forEach(row => row.forEach((v, c) => { if (!v) row[c] = pick(FILL); }));
    wsGame({
      g: best.g, placed: best.placed, again: duvSearch, big: true, bankClass: 'pics',
      clueLabel: 'מצאו בלוח את המילים של התמונות (לאורך או לרוחב):',
      clue: p => `<span class="ws-pic">${p.w.e}</span>`,
      answer: p => `<span class="duv-word-small">${p.w.w}</span>`,
      onFound: p => say(p.w.w, true),
      onClueClick: p => { if (voiceOn()) say(p.w.w, true); },
      onWin: ({ n, hints }) => duvResult(Math.max(n - hints, 0), n, duvSearch),
    });
  }

  // 7. first English words: colors, family, animals, fruit and vegetables
  const KIDS_EN = window.KIDS_EN || {};
  let duvEnCat = 'colors';
  const enPic = (x, big) => x[3].startsWith('#') ? `<span class="swatch ${big ? 'big' : ''}" style="background:${x[3]}"></span>` : `<span class="en-pic ${big ? 'big' : ''}">${x[3]}</span>`;
  function duvEnglish() {
    const cat = KIDS_EN[duvEnCat];
    h(`<section>
      <div class="panel">
        <h2>🗣️ מילים ראשונות באנגלית</h2>
        <div class="chips">${Object.entries(KIDS_EN).map(([k, c]) => `<button class="chip ${duvEnCat === k ? 'on' : ''}" data-c="${k}">${c.title}</button>`).join('')}</div>
        <p class="muted">לוחצים על כרטיס כדי לשמוע איך אומרים באנגלית. כשמוכנים – למשחק!</p>
        <button class="btn cherry" id="go">🎧 למשחק: שומעים ובוחרים</button>
        ${enVoice() ? '' : '<p class="why">⚠️ אין במכשיר קול באנגלית, אז במשחק תופיע המילה כתובה.</p>'}
      </div>
      <div class="en-cards">${cat.words.map((x, k) => `<button class="en-card" data-i="${k}">
        ${enPic(x)}<b class="en">${x[0]}</b><span class="translit">${x[1]}</span><small>${x[2]}</small></button>`).join('')}</div>
    </section>`);
    $app.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { duvEnCat = b.dataset.c; sfx('tap'); duvEnglish(); });
    $app.querySelectorAll('.en-card').forEach(b => b.onclick = () => {
      const x = cat.words[+b.dataset.i];
      sayEn(x[0]); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    });
    document.getElementById('go').onclick = duvEnglishPlay;
  }
  function duvEnglishPlay() {
    const words = KIDS_EN[duvEnCat].words;
    const qs = draw('duvEnglish', words, 8), results = [];
    let i = 0;
    function show() {
      const x = qs[i];
      const opts = shuffle([x, ...shuffle(words.filter(y => y !== x && y[2] !== x[2])).slice(0, 3)]);
      const v = !!enVoice();
      h(`<section><div class="panel center duv-card">
        ${duvDots(results, i, qs.length)}
        <div class="duv-ask">${v ? 'הקשיבו ובחרו את התמונה הנכונה' : 'איזו תמונה מתאימה למילה?'}</div>
        ${v ? '<button class="btn cherry big-play" id="sayB">🔊 שמעו שוב</button>' : `<div class="q-word en">${x[0]}</div><div class="translit">${x[1]}</div>`}
        <div class="en-opts">${opts.map((o, k) => `<button class="en-opt" data-k="${k}">${enPic(o, true)}</button>`).join('')}</div>
        <div class="feedback" id="fb"></div>
      </div></section>`);
      if (v) { later(() => sayEn(x[0]), 300); document.getElementById('sayB').onclick = () => sayEn(x[0]); }
      const btns = [...$app.querySelectorAll('.en-opt')];
      btns.forEach(b => b.onclick = () => {
        btns.forEach(y => y.disabled = true);
        const ok = opts[+b.dataset.k] === x;
        results.push(mark(qs[i], ok)); if (ok) S.stats.duvEnRight = (S.stats.duvEnRight || 0) + 1;
        b.classList.add(ok ? 'right' : 'wrong');
        if (!ok) btns[opts.indexOf(x)].classList.add('right');
        sfx(ok ? 'good' : 'bad');
        document.getElementById('fb').innerHTML = `${ok ? pick(DUV_PRAISE) + ' ' : ''}<b class="en">${x[0]}</b> = ${x[2]} <span class="translit">(${x[1]})</span>`;
        sayEn(x[0]);
        later(() => { i++; i < qs.length ? show() : duvResult(results.filter(Boolean).length, qs.length, duvEnglishPlay); }, ok ? 1700 : 2800);
      });
    }
    show();
  }

  // ===== Nushnush's area (האיזור של נושנוש): English for 8th grade =====
  // vocabulary comes in lists (list 1 = the first words, list 2 = added later); a word appears once
  const EN_WORDS = [];
  [[window.EN_WORDS_RAW, 1], [window.EN_WORDS_RAW_2, 2], [window.EN_WORDS_RAW_3, 3]].forEach(([raw, list]) => (raw || '').split('\n').forEach(line => {
    const i = line.indexOf('|'); if (i < 0) return;
    const en = line.slice(0, i).trim(), he = line.slice(i + 1).trim();
    const base = en.replace(/^to\s+/i, '').toLowerCase();
    if (!en || !he || EN_WORDS.some(w => w.base === base)) return;
    // the Hebrew meanings as separate words, to spot two English words that mean the same (Perhaps / Possibly)
    const heKeys = new Set(he.replace(/\(.*?\)/g, '').replace(/[־]/g, '').split(/[,/]+/).map(s => s.trim()).filter(Boolean));
    EN_WORDS.push({ en, he, base, list, heKeys });
  }));
  const enSameMeaning = (a, b) => { for (const k of a.heKeys) if (b.heKeys.has(k)) return true; return false; };
  const EN_LISTS = [...new Set(EN_WORDS.map(w => w.list))];
  let enList = 'all';
  const enPool = () => enList === 'all' ? EN_WORDS : EN_WORDS.filter(w => String(w.list) === enList);
  function enListPicker() {
    return `<div class="label">על אילו מילים משחקים?</div><div class="chips">
      <button class="chip ${enList === 'all' ? 'on' : ''}" data-list="all">כל המילים (${EN_WORDS.length})</button>
      ${EN_LISTS.map(l => `<button class="chip ${enList === String(l) ? 'on' : ''}" data-list="${l}">${esc((window.EN_LIST_NAMES || {})[l] || 'רשימה ' + l)}${l === EN_LISTS[EN_LISTS.length - 1] && l > 1 ? ' 🆕' : ''} (${EN_WORDS.filter(w => w.list === l).length})</button>`).join('')}
    </div>`;
  }
  function bindEnListPicker(rerender) {
    $app.querySelectorAll('[data-list]').forEach(b => b.onclick = () => { enList = b.dataset.list; sfx('tap'); rerender(); });
  }
  // two wrong options: no word that means the same as the right one (or as each other)
  function enDistractors(w) {
    const out = [];
    for (const x of shuffle(EN_WORDS)) {
      if (out.length === 2) break;
      if (x === w || enSameMeaning(x, w) || out.some(o => enSameMeaning(o, x))) continue;
      out.push(x);
    }
    return out;
  }
  const EN_TENSE = [];
  (window.EN_TENSE_RAW || '').split('\n').forEach(line => {
    const f = line.split('|').map(x => x.trim());
    if (f.length < 5) return;
    EN_TENSE.push({ s: f[0], answers: f[1].split('/').map(x => x.trim()), wrong: f[2].split(';').map(x => x.trim()), t: f[3], why: f[4] });
  });
  const EN_SIGNALS = window.EN_SIGNALS || { S: [], P: [] };
  const ENG_ICON = '🍝';
  const TENSE_NAME = { S: 'Present Simple', P: 'Present Progressive' };
  const TENSE_HE = { S: 'הווה פשוט', P: 'הווה מתמשך' };
  const EN_GAMES = [
    { id: 'engVocab',  emoji: '📝', title: 'אוצר מילים',        sub: 'מה פירוש המילה באנגלית?',          tile: 'tile-blue' },
    { id: 'engSpell',  emoji: '⌨️', title: 'איות',              sub: 'מקלידים את המילה באנגלית',        tile: 'tile-teal' },
    { id: 'engTense',  emoji: '⏱️', title: 'הווה פשוט או מתמשך?', sub: 'Present Simple / Progressive', tile: 'tile-purple' },
    { id: 'engSignal', emoji: '🚦', title: 'מילות זמן',          sub: 'לאיזה זמן שייכת המילה?',          tile: 'tile-orange' },
    { id: 'engRules',  emoji: '📘', title: 'תזכורת כללים',       sub: 'כל מה שצריך לדעת על שני הזמנים',  tile: 'tile-green' },
    { id: 'engGrammar8', emoji: '🧩', title: "דקדוק כיתה ח'",      sub: 'Present Perfect, Modals, If...',    tile: 'tile-indigo' },
    { id: 'engForms',  emoji: '🔁', title: 'V1 · V2 · V3',        sub: 'go – went – gone',                  tile: 'tile-cherry' },
    { id: 'engJoin',   emoji: '🔗', title: 'מחברים משפטים',      sub: 'because, although, unless...',      tile: 'tile-pink' },
    { id: 'engReading', emoji: '📖', title: 'הבנת הנקרא',        sub: 'בלוג, טקסט מידע וראיון',            tile: 'tile-teal' },
  ];
  const EN_PRAISE = ['Great job! 🎉', 'Correct! 👏', 'Excellent! 🌟', 'Well done! 🏆', 'Perfect! ✨'];
  const normEn = s => s.toLowerCase().replace(/[’`]/g, "'").replace(/[?.!,]/g, '').replace(/\s+/g, ' ').trim();
  function enVoice() { return (window.speechSynthesis && (speechSynthesis.getVoices().find(v => /^en[-_]US/i.test(v.lang)) || speechSynthesis.getVoices().find(v => /^en/i.test(v.lang)))) || null; }
  function sayEn(text) {
    const v = enVoice(); if (!v) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = 0.9;
    speechSynthesis.speak(u);
  }
  const enSpeakBtn = (id, label) => enVoice() ? `<button class="btn ghost small" id="${id}">🔊 ${label || 'שמעו'}</button>` : '';

  function english() {
    h(`<section>
      <div class="panel eng-hero">
        <div class="eng-mascot">${ENG_ICON}</div>
        <div>
          <h1>האיזור של נושנוש</h1>
          <div>אנגלית לכיתה ח': אוצר מילים, ו-Present Simple מול Present Progressive</div>
        </div>
      </div>
      ${dailyBanner('eng')}
      <div class="game-grid">
        ${EN_GAMES.map(g => `<button class="game-tile ${g.tile}" data-go="${g.id}"><span class="emoji">${g.emoji}</span><span class="title">${g.title}</span><span class="sub">${g.sub}</span></button>`).join('')}
      </div>
    </section>`);
    bindGo(); bindDailyBanner('eng');
  }

  function engResult(right, total, again) {
    const stars = right >= total * 0.9 ? 3 : right >= total * 0.6 ? 2 : right > 0 ? 1 : 0;
    addStars(right, right, total);
    S.stats.engGames++;
    if (right === total && total >= 10) S.stats.engPerfect++;
    markPlayed(); save();
    sfx(stars >= 2 ? 'win' : 'good'); if (stars >= 2) confetti();
    const msg = right === total ? 'Perfect! מושלם 🤩' : stars === 3 ? 'Excellent! מצוין 🎉' : stars === 2 ? 'Well done! כל הכבוד 👏' : 'Keep practicing! ממשיכים להתאמן 💪';
    h(`<section class="panel center">
      <div class="eng-mascot">${ENG_ICON}</div>
      <h1>${msg}</h1>
      <div class="result-stars">${[1, 2, 3].map(k => `<span class="${k <= stars ? '' : 'off'}">⭐</span>`).join('')}</div>
      <p style="font-size:20px">הצלחת <b>${right}</b> מתוך ${total} · קיבלת <b>${right}</b> כוכבים</p>
      <div id="review"></div>
      <div class="row center" style="margin-top:12px">
        <button class="btn blue" id="again">🔁 עוד סבב</button>
        <button class="btn ghost" data-go="english">${ENG_ICON} לאיזור של נושנוש</button>
      </div>
    </section>`);
    document.getElementById('again').onclick = again; bindGo();
    checkBadges();
  }
  function engReview(items) { // items: [{en, he}] shown under the result
    const el = document.getElementById('review');
    if (el && items.length) el.innerHTML = `<div class="label" style="text-align:right">לחזור על:</div><ul class="mistakes">${items.map(x => `<li><b class="en">${esc(x.en)}</b> – ${esc(x.he)}</li>`).join('')}</ul>`;
  }

  // 1. vocabulary quiz (both directions)
  let enVocabMode = 'en';
  function engVocab() {
    h(`<section class="panel">
      <h2>📝 אוצר מילים</h2>
      <p>10 שאלות, 3 תשובות לכל שאלה.</p>
      <div class="chips">
        <button class="chip ${enVocabMode === 'en' ? 'on' : ''}" data-m="en"><span class="en">English</span> ← עברית</button>
        <button class="chip ${enVocabMode === 'he' ? 'on' : ''}" data-m="he">עברית ← <span class="en">English</span></button>
      </div>
      ${enListPicker()}
      <button class="btn blue" id="go">Let's go! 🚀</button>
    </section>`);
    $app.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { enVocabMode = b.dataset.m; sfx('tap'); engVocab(); });
    bindEnListPicker(engVocab);
    document.getElementById('go').onclick = engVocabPlay;
  }
  function engVocabPlay() {
    const qs = draw('engVocab:' + enVocabMode, enPool(), 10), results = [], wrong = [];
    const fromEn = enVocabMode === 'en';
    let i = 0;
    function show() {
      const w = qs[i];
      const opts = shuffle([w, ...enDistractors(w)]);
      h(`<section><div class="panel q-card">
        ${duvDots(results, i, qs.length)}
        <div class="q-ask">${fromEn ? 'מה פירוש המילה?' : 'איך אומרים באנגלית?'}</div>
        <div class="q-word ${fromEn ? 'en' : ''}">${esc(fromEn ? w.en : w.he)}</div>
        ${fromEn ? enSpeakBtn('sayB') : ''}
        <div class="answers">${opts.map((o, k) => `<button class="answer ${fromEn ? '' : 'en'}" data-k="${k}">${esc(fromEn ? o.he : o.en)}</button>`).join('')}</div>
        <div class="feedback" id="fb"></div>
      </div></section>`);
      const sb = document.getElementById('sayB'); if (sb) sb.onclick = () => sayEn(w.en);
      if (fromEn) later(() => sayEn(w.en), 250);
      const btns = [...$app.querySelectorAll('.answer')];
      btns.forEach(b => b.onclick = () => {
        btns.forEach(x => x.disabled = true);
        const ok = opts[+b.dataset.k] === w;
        results.push(mark(qs[i], ok));
        if (ok) { b.classList.add('right'); sfx('good'); document.getElementById('fb').textContent = pick(EN_PRAISE); }
        else { wrong.push(w); b.classList.add('wrong'); btns[opts.indexOf(w)].classList.add('right'); sfx('bad'); document.getElementById('fb').innerHTML = `<span class="en">${esc(w.en)}</span> = ${esc(w.he)}`; }
        if (!fromEn) sayEn(w.en);
        later(() => { i++; i < qs.length ? show() : (engResult(results.filter(Boolean).length, qs.length, engVocabPlay), engReview(wrong)); }, ok ? 1200 : 2400);
      });
    }
    show();
  }

  // 2. spelling: see the Hebrew meaning (and hear the word), type it in English
  function engSpell() {
    h(`<section class="panel">
      <h2>⌨️ איות</h2>
      <p>רואים את הפירוש בעברית (ואפשר לשמוע את המילה) וכותבים אותה באנגלית. 10 מילים.</p>
      ${enListPicker()}
      <button class="btn teal" id="go">Let's go! 🚀</button>
    </section>`);
    bindEnListPicker(engSpell);
    document.getElementById('go').onclick = engSpellPlay;
  }
  function engSpellPlay() {
    const qs = draw('engSpell', enPool(), 10), results = [], wrong = [];
    let i = 0;
    function show() {
      const w = qs[i];
      let tries = 0, hints = 0;
      h(`<section><div class="panel q-card">
        ${duvDots(results, i, qs.length)}
        <div class="q-ask">כתבו באנגלית:</div>
        <div class="q-word">${esc(w.he)}</div>
        <div class="row center">${enSpeakBtn('sayB', 'שמעו באנגלית')}<button class="btn ghost small" id="hintB">💡 אות</button></div>
        <input class="search en spell-input" id="ans" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="type here..." dir="ltr">
        <div class="row center" style="margin-top:12px"><button class="btn teal" id="check">בדיקה ✔️</button><button class="btn ghost small" id="skip">דלג ⏭️</button></div>
        <div class="feedback" id="fb"></div>
      </div></section>`);
      const input = document.getElementById('ans'), fb = document.getElementById('fb');
      input.focus();
      const sb = document.getElementById('sayB'); if (sb) sb.onclick = () => { sayEn(w.en); input.focus(); };
      const done = (ok) => {
        results.push(mark(qs[i], ok)); if (!ok) wrong.push(w);
        if (ok) S.stats.engSpelled++;
        save();
        input.disabled = true; ['check', 'skip', 'hintB'].forEach(id => { document.getElementById(id).disabled = true; });
        sayEn(w.en);
        later(() => { i++; i < qs.length ? show() : (engResult(results.filter(Boolean).length, qs.length, engSpellPlay), engReview(wrong)); }, ok ? 1300 : 2600);
      };
      const check = () => {
        const v = normEn(input.value);
        if (!v) return;
        // a word with the same meaning also counts (for "עדיין" both still and yet are right)
        const good = EN_WORDS.filter(x => x === w || enSameMeaning(x, w)).flatMap(x => [normEn(x.en), x.base, 'to ' + x.base]);
        if (good.includes(v)) {
          input.classList.add('ok'); sfx('good');
          fb.textContent = hints || tries ? 'Correct! 👍' : pick(EN_PRAISE);
          done(tries === 0 && hints === 0);
        } else {
          tries++; sfx('bad'); input.classList.remove('bad'); void input.offsetWidth; input.classList.add('bad');
          if (tries >= 2) { fb.innerHTML = `התשובה: <b class="en">${esc(w.en)}</b>`; done(false); }
          else fb.textContent = 'Not quite – נסו שוב 🙂';
        }
      };
      document.getElementById('check').onclick = check;
      input.onkeydown = e => { if (e.key === 'Enter') check(); };
      document.getElementById('skip').onclick = () => { fb.innerHTML = `התשובה: <b class="en">${esc(w.en)}</b>`; sfx('tap'); done(false); };
      document.getElementById('hintB').onclick = () => {
        const target = w.base;
        let k = 0; const cur = input.value.toLowerCase();
        while (k < cur.length && cur[k] === target[k]) k++;
        if (k >= target.length) return;
        hints++; input.value = target.slice(0, k + 1); input.focus(); sfx('tap');
      };
    }
    show();
  }

  // 3. Present Simple vs Present Progressive – complete the sentence
  let enTenseMode = 'choose';
  function engTense() {
    h(`<section class="panel">
      <h2>⏱️ Present Simple או Present Progressive?</h2>
      <p>משלימים את הפועל בסוגריים בזמן הנכון. אחרי כל תשובה מופיע ההסבר למה.</p>
      <div class="chips">
        <button class="chip ${enTenseMode === 'choose' ? 'on' : ''}" data-m="choose">👆 בוחרים מ-3 תשובות</button>
        <button class="chip ${enTenseMode === 'type' ? 'on' : ''}" data-m="type">⌨️ מקלידים לבד (יותר קשה)</button>
      </div>
      <button class="btn purple" id="go">Let's go! 🚀</button>
      <button class="btn ghost small" data-go="engRules" style="margin-inline-start:8px">📘 תזכורת כללים</button>
    </section>`);
    $app.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { enTenseMode = b.dataset.m; sfx('tap'); engTense(); });
    document.getElementById('go').onclick = engTensePlay; bindGo();
  }
  function engTensePlay() {
    // a balanced round: 5 Simple + 5 Progressive
    const qs = shuffle([...draw('engTense', EN_TENSE.filter(q => q.t === 'S'), 5), ...draw('engTense', EN_TENSE.filter(q => q.t === 'P'), 5)]);
    const results = [], wrong = [];
    const typing = enTenseMode === 'type';
    let i = 0;
    // before answering the blank keeps its "(verb)" hint; after answering the hint is replaced by the right form
    const blank = (q, fill, cls) => fill
      ? esc(q.s.replace(/___\s*\([^)]*\)/, '@@')).replace('@@', `<span class="blank ${cls || ''}">${esc(fill)}</span>`)
      : esc(q.s).replace('___', `<span class="blank">${'&nbsp;'.repeat(10)}</span>`);
    const filled = q => q.s.replace(/___\s*\([^)]*\)/, q.answers[0]);
    function show() {
      const q = qs[i];
      const opts = shuffle([q.answers[0], ...q.wrong]);
      h(`<section><div class="panel q-card">
        ${duvDots(results, i, qs.length)}
        <div class="q-ask">השלימו בזמן הנכון:</div>
        <div class="sentence en" id="sent">${blank(q)}</div>
        ${typing
          ? `<input class="search en spell-input" id="ans" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="type the verb..." dir="ltr">
             <div class="row center" style="margin-top:12px"><button class="btn purple" id="check">בדיקה ✔️</button></div>`
          : `<div class="answers">${opts.map((o, k) => `<button class="answer en" data-k="${k}">${esc(o)}</button>`).join('')}</div>`}
        <div class="feedback" id="fb"></div>
        <div class="why" id="why" hidden></div>
        <button class="btn purple" id="next" hidden>הבא ⬅️</button>
      </div></section>`);
      const fb = document.getElementById('fb');
      const finish = (ok, chosenBtn) => {
        results.push(mark(qs[i], ok)); if (!ok) wrong.push({ en: filled(q), he: TENSE_HE[q.t] });
        if (ok) S.stats.engTenseRight++;
        save();
        document.getElementById('sent').innerHTML = blank(q, q.answers[0], ok ? 'ok' : 'fix');
        fb.innerHTML = ok ? pick(EN_PRAISE) : 'Not this time 🙂';
        const why = document.getElementById('why');
        why.hidden = false;
        why.innerHTML = `<span class="tense-tag t${q.t}">${TENSE_NAME[q.t]}</span> ${esc(q.why)}`;
        sfx(ok ? 'good' : 'bad');
        const next = document.getElementById('next'); next.hidden = false; next.focus();
        next.onclick = () => { i++; i < qs.length ? show() : (engResult(results.filter(Boolean).length, qs.length, engTensePlay), engReview(wrong)); };
      };
      if (typing) {
        const input = document.getElementById('ans'); input.focus();
        const check = () => {
          const v = normEn(input.value); if (!v) return;
          input.disabled = true; document.getElementById('check').disabled = true;
          const ok = q.answers.some(a => normEn(a) === v);
          input.classList.add(ok ? 'ok' : 'bad');
          finish(ok);
        };
        document.getElementById('check').onclick = check;
        input.onkeydown = e => { if (e.key === 'Enter' && !input.disabled) check(); };
      } else {
        const btns = [...$app.querySelectorAll('.answer')];
        btns.forEach(b => b.onclick = () => {
          btns.forEach(x => x.disabled = true);
          const ok = opts[+b.dataset.k] === q.answers[0];
          b.classList.add(ok ? 'right' : 'wrong');
          if (!ok) btns[opts.indexOf(q.answers[0])].classList.add('right');
          finish(ok);
        });
      }
    }
    show();
  }

  // 4. time expressions: which tense do they go with?
  function engSignal() {
    const all = [...EN_SIGNALS.S.map(w => ({ w, t: 'S' })), ...EN_SIGNALS.P.map(w => ({ w, t: 'P' }))];
    const qs = draw('engSignal', all, 12), results = [], wrong = [];
    let i = 0;
    function show() {
      const q = qs[i];
      h(`<section><div class="panel q-card">
        ${duvDots(results, i, qs.length)}
        <div class="q-ask">עם איזה זמן הולכת מילת הזמן הזאת?</div>
        <div class="q-word en signal">${esc(q.w)}</div>
        <div class="answers two">
          <button class="answer en" data-t="S">Present Simple<small>הווה פשוט – הרגל, עובדה</small></button>
          <button class="answer en" data-t="P">Present Progressive<small>הווה מתמשך – עכשיו, זמני</small></button>
        </div>
        <div class="feedback" id="fb"></div>
      </div></section>`);
      const btns = [...$app.querySelectorAll('.answer')];
      btns.forEach(b => b.onclick = () => {
        btns.forEach(x => x.disabled = true);
        const ok = b.dataset.t === q.t;
        results.push(mark(qs[i], ok)); if (!ok) wrong.push({ en: q.w, he: TENSE_NAME[q.t] });
        b.classList.add(ok ? 'right' : 'wrong');
        if (!ok) btns.find(x => x.dataset.t === q.t).classList.add('right');
        sfx(ok ? 'good' : 'bad');
        document.getElementById('fb').textContent = ok ? pick(EN_PRAISE) : `"${q.w}" → ${TENSE_NAME[q.t]}`;
        later(() => { i++; i < qs.length ? show() : (engResult(results.filter(Boolean).length, qs.length, engSignal), engReview(wrong)); }, ok ? 900 : 2000);
      });
    }
    show();
  }

  // 5. rules card
  function engRules() {
    const sig = t => EN_SIGNALS[t].map(w => `<span class="chip en static">${esc(w)}</span>`).join('');
    h(`<section>
      <div class="rules-grid">
        <div class="panel rule rS">
          <h2><span class="en">Present Simple</span> – הווה פשוט</h2>
          <div class="label">מתי משתמשים?</div>
          <ul>
            <li>הרגלים ודברים שחוזרים על עצמם <span class="en ex">I play football every Monday.</span></li>
            <li>עובדות ודברים שתמיד נכונים <span class="en ex">Water boils at 100°C.</span></li>
            <li>לוחות זמנים <span class="en ex">The train leaves at 8:15.</span></li>
            <li>פעלי מצב (גם כשיש now!) <span class="en ex">I know the answer now.</span></li>
          </ul>
          <div class="label">איך בונים?</div>
          <ul>
            <li><span class="en">I / you / we / they + <b>play</b></span></li>
            <li><span class="en">he / she / it + <b>plays</b></span> (מוסיפים s)</li>
            <li>שלילה: <span class="en">I <b>don't</b> play · She <b>doesn't</b> play</span></li>
            <li>שאלה: <span class="en"><b>Do</b> you play? · <b>Does</b> he play?</span></li>
          </ul>
          <div class="label">איות עם he / she / it</div>
          <ul>
            <li>אחרי <span class="en">s, sh, ch, x, o</span> מוסיפים <span class="en">es</span>: <span class="en">watch → watches, go → goes</span></li>
            <li>עיצור + <span class="en">y</span> → <span class="en">ies</span>: <span class="en">try → tries, cry → cries</span></li>
          </ul>
          <div class="label">מילות זמן</div>
          <div class="chips">${sig('S')}</div>
        </div>
        <div class="panel rule rP">
          <h2><span class="en">Present Progressive</span> – הווה מתמשך</h2>
          <div class="label">מתי משתמשים?</div>
          <ul>
            <li>משהו שקורה עכשיו, ברגע זה <span class="en ex">Look! It is raining.</span></li>
            <li>מצב זמני בתקופה הזאת <span class="en ex">This week we are decorating the class.</span></li>
          </ul>
          <div class="label">איך בונים?</div>
          <ul>
            <li><span class="en">I <b>am</b> + verb<b>-ing</b></span></li>
            <li><span class="en">he / she / it <b>is</b> + verb<b>-ing</b></span></li>
            <li><span class="en">you / we / they <b>are</b> + verb<b>-ing</b></span></li>
            <li>שלילה: <span class="en">I'm not playing · She <b>isn't</b> playing · They <b>aren't</b> playing</span></li>
            <li>שאלה: <span class="en"><b>Is</b> she playing? · <b>Are</b> you playing?</span></li>
          </ul>
          <div class="label">איות של ing</div>
          <ul>
            <li>מורידים <span class="en">e</span> בסוף: <span class="en">make → making, dance → dancing</span></li>
            <li>עיצור-תנועה-עיצור בהברה מוטעמת → מכפילים: <span class="en">swim → swimming, sit → sitting</span></li>
            <li><span class="en">ie → ying</span>: <span class="en">lie → lying, die → dying</span></li>
          </ul>
          <div class="label">מילות זמן</div>
          <div class="chips">${sig('P')}</div>
        </div>
      </div>
      <div class="panel rule">
        <h2>⚠️ פעלי מצב – בדרך כלל בלי ing</h2>
        <p>פעלים שמתארים מצב, רגש, מחשבה או בעלות ולא פעולה:</p>
        <div class="chips">${['like', 'love', 'hate', 'want', 'need', 'prefer', 'know', 'understand', 'believe', 'remember', 'belong', 'have (= יש)'].map(w => `<span class="chip en static">${w}</span>`).join('')}</div>
        <p class="en" style="text-align:left">✅ I <b>want</b> a pizza now. &nbsp; ❌ I am wanting a pizza now.</p>
        <p>אבל <span class="en">have</span> במובן "לאכול / לעשות" כן בא עם ing: <span class="en">We are having dinner.</span></p>
      </div>
      <div class="row center"><button class="btn purple" data-go="engTense">⏱️ לתרגל עכשיו</button></div>
    </section>`);
    bindGo();
  }

  // ===== 10th-grade English area (האיזור של יובלולו) =====
  // Built on the Israeli curriculum: Band III vocabulary, Bagrut Module C reading/writing, COBE-style listening.
  const TEN_ICON = '🏀';
  // Band III: Core I (4-point Bagrut, lvl 4) and Core II (5-point Bagrut, lvl 5)
  const heKeysOf = he => new Set(he.replace(/\(.*?\)/g, '').split(/[,;/]+/).map(s => s.trim()).filter(Boolean));
  const TEN_VOCAB = [
    ...(window.TEN_VOCAB || []).map(([en, pos, he, ex]) => ({ en, pos, he, ex, lvl: 4, heKeys: heKeysOf(he) })),
    ...(window.TEN_VOCAB_5 || []).map(([en, pos, he, ex]) => ({ en, pos, he, ex, lvl: 5, heKeys: heKeysOf(he) })),
  ];
  const TEN_CHUNKS = (window.TEN_CHUNKS || []).map(([en, he, ex]) => ({ en, he, ex }));
  const TEN_GRAMMAR = (window.TEN_GRAMMAR || []).map(([topic, s, a, wrong, why]) => ({ topic, s, a, wrong, why }));
  const TEN_TOPICS = window.TEN_TOPICS || {};
  const TEN_LINKERS = (window.TEN_LINKERS || []).map(([s, a, wrong, why]) => ({ s, a, wrong, why }));
  const TEN_READING = window.TEN_READING || [];
  const TEN_LISTENING = window.TEN_LISTENING || [];
  const TEN_DICTATION = window.TEN_DICTATION || [];
  const TEN_WRITING = window.TEN_WRITING || [];
  const TEN_PHRASES = window.TEN_PHRASES || {};
  const TEN_LINKING = window.TEN_LINKING_WORDS || [];
  const TEN_GAMES = [
    { id: 'tenVocab',     emoji: '📚', title: 'אוצר מילים',   sub: 'Band III – ובמיוחד 5 יח"ל',      tile: 'tile-blue' },
    { id: 'tenGrammar',   emoji: '🧩', title: 'דקדוק',        sub: 'זמנים, סביל, תנאי, דיבור עקיף ועוד', tile: 'tile-purple' },
    { id: 'tenReading',   emoji: '📖', title: 'הבנת הנקרא',   sub: 'קטעים ושאלות בסגנון מודול C',       tile: 'tile-green' },
    { id: 'tenWriting',   emoji: '✍️', title: 'כתיבה',        sub: 'חיבור של 70–90 מילים ומילות קישור',  tile: 'tile-pink' },
    { id: 'tenListening', emoji: '🎧', title: 'הבנת הנשמע',   sub: 'מקשיבים ועונים, וגם הכתבה',          tile: 'tile-teal' },
  ];
  const qp = k => new URLSearchParams(location.hash.split('?')[1] || '').get(k);
  const S2 = () => { ['tenRead', 'tenClips', 'tenDone', 'tenDrafts'].forEach(k => { if (!S[k] || typeof S[k] !== 'object') S[k] = {}; }); return S; };

  // long texts are spoken sentence by sentence (browsers cut off long utterances)
  function speakLong(text, rate, onend) {
    const v = enVoice(); if (!v) return false;
    speechSynthesis.cancel();
    const parts = text.match(/[^.!?]+[.!?]+["']?\s*/g) || [text];
    parts.forEach((p, k) => {
      const u = new SpeechSynthesisUtterance(p.trim()); u.voice = v; u.lang = v.lang; u.rate = rate;
      if (k === parts.length - 1 && onend) u.onend = onend;
      speechSynthesis.speak(u);
    });
    return true;
  }

  function tenth() {
    h(`<section>
      <div class="panel ten-hero">
        <div class="eng-mascot">${TEN_ICON}</div>
        <div>
          <h1>האיזור של יובלולו</h1>
          <div>אנגלית לכיתה י' – לפי רשימת המילים Band III (ובמיוחד Core II של 5 יח"ל) ומבנה הבגרות</div>
        </div>
      </div>
      ${dailyBanner('ten')}
      <div class="game-grid">
        ${TEN_GAMES.map(g => `<button class="game-tile ${g.tile}" data-go="${g.id}"><span class="emoji">${g.emoji}</span><span class="title">${g.title}</span><span class="sub">${g.sub}</span></button>`).join('')}
      </div>
    </section>`);
    bindGo(); bindDailyBanner('ten');
  }

  function tenResult(right, total, again, review, extraHtml) {
    const stars = right >= total * 0.9 ? 3 : right >= total * 0.6 ? 2 : right > 0 ? 1 : 0;
    addStars(right, right, total);
    S.stats.tenGames++;
    if (right === total && total >= 4) S.stats.tenPerfect++;
    markPlayed(); save();
    sfx(stars >= 2 ? 'win' : 'good'); if (stars >= 2) confetti();
    const msg = right === total ? 'Perfect! מושלם 🤩' : stars === 3 ? 'Excellent! מצוין 🎉' : stars === 2 ? 'Well done! כל הכבוד 👏' : 'Keep practicing! ממשיכים להתאמן 💪';
    h(`<section class="panel center">
      <div class="eng-mascot">${TEN_ICON}</div>
      <h1>${msg}</h1>
      <div class="result-stars">${[1, 2, 3].map(k => `<span class="${k <= stars ? '' : 'off'}">⭐</span>`).join('')}</div>
      <p style="font-size:20px">הצלחת <b>${right}</b> מתוך ${total} · קיבלת <b>${right}</b> כוכבים</p>
      ${review && review.length ? `<div class="label" style="text-align:right">לחזור על:</div><ul class="mistakes">${review.map(x => `<li><span class="en">${esc(x.en)}</span>${x.he ? ` – <b class="en">${esc(x.he)}</b>` : ''}</li>`).join('')}</ul>` : ''}
      ${extraHtml || ''}
      <div class="row center" style="margin-top:12px">
        <button class="btn ball" id="again">🔁 עוד פעם</button>
        <button class="btn ghost" data-go="tenth">${TEN_ICON} לאיזור של יובלולו</button>
      </div>
    </section>`);
    document.getElementById('again').onclick = again; bindGo();
    checkBadges();
  }

  // a multiple-choice question with an explanation and a "next" button (grammar, linking words)
  function tenMcRound(items, makeQ, onDone) {
    const results = [], review = [];
    let i = 0;
    function show() {
      const q = makeQ(items[i]);
      const opts = shuffle([q.a, ...q.wrong]);
      h(`<section><div class="panel q-card">
        ${duvDots(results, i, items.length)}
        ${q.tag ? `<div class="q-ask"><span class="tense-tag tS">${esc(q.tag)}</span></div>` : ''}
        <div class="q-ask">בחרו את התשובה הנכונה:</div>
        <div class="sentence en" id="sent">${esc(q.s).replace('___', '<span class="blank">' + '&nbsp;'.repeat(10) + '</span>')}</div>
        <div class="answers">${opts.map((o, k) => `<button class="answer en" data-k="${k}">${esc(o)}</button>`).join('')}</div>
        <div class="feedback" id="fb"></div>
        <div class="why" id="why" hidden></div>
        <button class="btn ball" id="next" hidden>הבא ⬅️</button>
      </div></section>`);
      const btns = [...$app.querySelectorAll('.answer')];
      btns.forEach(b => b.onclick = () => {
        btns.forEach(x => x.disabled = true);
        const ok = opts[+b.dataset.k] === q.a;
        results.push(mark(items[i], ok));
        if (!ok) review.push({ en: q.s.replace('___', q.a), he: '' });
        b.classList.add(ok ? 'right' : 'wrong');
        if (!ok) btns[opts.indexOf(q.a)].classList.add('right');
        sfx(ok ? 'good' : 'bad');
        document.getElementById('sent').innerHTML = esc(q.s).replace('___', `<span class="blank ${ok ? 'ok' : 'fix'}">${esc(q.a)}</span>`);
        document.getElementById('fb').textContent = ok ? pick(EN_PRAISE) : 'Not this time 🙂';
        const why = document.getElementById('why'); why.hidden = false; why.textContent = '💡 ' + q.why;
        const next = document.getElementById('next'); next.hidden = false; next.focus();
        next.onclick = () => { i++; i < items.length ? show() : onDone(results.filter(Boolean).length, items.length, review); };
      });
    }
    show();
  }

  // 1. vocabulary: Band III Core I (4-point Bagrut) and Core II (5-point Bagrut)
  let tenVocabMode = 'meaning', tenLevel = '5';
  const tenPool = () => tenLevel === 'all' ? TEN_VOCAB : TEN_VOCAB.filter(w => String(w.lvl) === tenLevel);
  function tenVocab() {
    const n5 = TEN_VOCAB.filter(w => w.lvl === 5).length, n4 = TEN_VOCAB.length - n5;
    h(`<section class="panel">
      <h2>📚 אוצר מילים – Band III</h2>
      <p>המילים מרשימת Band III של משרד החינוך: <b>Core II</b> – המילים של בגרות 5 יח"ל, ו-<b>Core I</b> – של 4 יח"ל. 10 שאלות.</p>
      <div class="label">איזו רשימה?</div>
      <div class="chips">
        <button class="chip ${tenLevel === '5' ? 'on' : ''}" data-l="5">5 יח"ל – Core II (${n5}) ⭐</button>
        <button class="chip ${tenLevel === '4' ? 'on' : ''}" data-l="4">4 יח"ל – Core I (${n4})</button>
        <button class="chip ${tenLevel === 'all' ? 'on' : ''}" data-l="all">הכול (${TEN_VOCAB.length})</button>
      </div>
      <div class="label">איך משחקים?</div>
      <div class="chips">
        <button class="chip ${tenVocabMode === 'meaning' ? 'on' : ''}" data-m="meaning">🔤 מה הפירוש?</button>
        <button class="chip ${tenVocabMode === 'context' ? 'on' : ''}" data-m="context">📝 השלמת משפט</button>
        <button class="chip ${tenVocabMode === 'spell' ? 'on' : ''}" data-m="spell">⌨️ כותבים באנגלית (מאתגר)</button>
        <button class="chip ${tenVocabMode === 'chunks' ? 'on' : ''}" data-m="chunks">💬 ביטויים של 5 יח"ל (${TEN_CHUNKS.length})</button>
      </div>
      <button class="btn ball" id="go">Let's go! 🏀</button>
    </section>`);
    $app.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { tenVocabMode = b.dataset.m; sfx('tap'); tenVocab(); });
    $app.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { tenLevel = b.dataset.l; sfx('tap'); tenVocab(); });
    document.getElementById('go').onclick = () => tenVocabMode === 'spell' ? tenSpellPlay() : tenVocabMode === 'chunks' ? tenChunksPlay() : tenVocabPlay();
  }
  // wrong options never mean the same in Hebrew as the right one (or as each other)
  function tenDistractors(w, pool, n, cond) {
    const out = [];
    for (const x of shuffle(pool)) {
      if (out.length === n) break;
      if (x === w || (cond && !cond(x)) || enSameMeaning(x, w) || out.some(o => enSameMeaning(o, x))) continue;
      out.push(x);
    }
    return out;
  }
  function tenSpellPlay() {
    const qs = draw('tenSpell', tenPool(), 10), results = [], review = [];
    let i = 0;
    function show() {
      const w = qs[i];
      let tries = 0, hints = 0;
      h(`<section><div class="panel q-card">
        ${duvDots(results, i, qs.length)}
        <div class="q-ask">כתבו באנגלית:</div>
        <div class="q-word">${esc(w.he)}</div>
        <div class="row center">${enSpeakBtn('sayB', 'שמעו באנגלית')}<button class="btn ghost small" id="hintB">💡 אות</button></div>
        <input class="search en spell-input" id="ans" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="type here..." dir="ltr">
        <div class="row center" style="margin-top:12px"><button class="btn ball" id="check">בדיקה ✔️</button><button class="btn ghost small" id="skip">דלג ⏭️</button></div>
        <div class="feedback" id="fb"></div>
      </div></section>`);
      const input = document.getElementById('ans'), fb = document.getElementById('fb');
      input.focus();
      const sb = document.getElementById('sayB'); if (sb) sb.onclick = () => { sayEn(w.en); input.focus(); };
      const good = TEN_VOCAB.filter(x => x === w || enSameMeaning(x, w)).map(x => normEn(x.en));
      const done = ok => {
        results.push(mark(qs[i], ok)); if (!ok) review.push({ en: w.en, he: w.he });
        input.disabled = true; ['check', 'skip', 'hintB'].forEach(id => { document.getElementById(id).disabled = true; });
        sayEn(w.en);
        later(() => { i++; i < qs.length ? show() : tenResult(results.filter(Boolean).length, qs.length, tenSpellPlay, review); }, ok ? 1300 : 2600);
      };
      const check = () => {
        const v = normEn(input.value); if (!v) return;
        if (good.includes(v)) { input.classList.add('ok'); sfx('good'); fb.textContent = hints || tries ? 'Correct! 👍' : pick(EN_PRAISE); done(tries === 0 && hints === 0); }
        else {
          tries++; sfx('bad'); input.classList.remove('bad'); void input.offsetWidth; input.classList.add('bad');
          if (tries >= 2) { fb.innerHTML = `התשובה: <b class="en">${esc(w.en)}</b>`; done(false); } else fb.textContent = 'Not quite – נסו שוב 🙂';
        }
      };
      document.getElementById('check').onclick = check;
      input.onkeydown = e => { if (e.key === 'Enter') check(); };
      document.getElementById('skip').onclick = () => { fb.innerHTML = `התשובה: <b class="en">${esc(w.en)}</b>`; sfx('tap'); done(false); };
      document.getElementById('hintB').onclick = () => {
        const target = w.en.toLowerCase(); let k = 0; const cur = input.value.toLowerCase();
        while (k < cur.length && cur[k] === target[k]) k++;
        if (k >= target.length) return;
        hints++; input.value = w.en.slice(0, k + 1); input.focus(); sfx('tap');
      };
    }
    show();
  }
  function tenChunksPlay() {
    const qs = draw('tenChunks', TEN_CHUNKS, 10), results = [], review = [];
    let i = 0;
    function show() {
      const c = qs[i];
      const opts = shuffle([c, ...shuffle(TEN_CHUNKS.filter(x => x !== c)).slice(0, 3)]);
      h(`<section><div class="panel q-card">
        ${duvDots(results, i, qs.length)}
        <div class="q-ask">מה פירוש הביטוי?</div>
        <div class="q-word en long">${esc(c.en)}</div>
        <div class="muted en" style="direction:ltr;font-size:17px">"${esc(c.ex)}"</div>
        ${enSpeakBtn('sayB')}
        <div class="answers">${opts.map((o, k) => `<button class="answer" data-k="${k}">${esc(o.he)}</button>`).join('')}</div>
        <div class="feedback" id="fb"></div>
      </div></section>`);
      const sb = document.getElementById('sayB'); if (sb) sb.onclick = () => sayEn(c.ex);
      const btns = [...$app.querySelectorAll('.answer')];
      btns.forEach(b => b.onclick = () => {
        btns.forEach(x => x.disabled = true);
        const ok = opts[+b.dataset.k] === c;
        results.push(mark(qs[i], ok)); if (!ok) review.push({ en: c.en, he: c.he });
        b.classList.add(ok ? 'right' : 'wrong'); if (!ok) btns[opts.indexOf(c)].classList.add('right');
        sfx(ok ? 'good' : 'bad'); sayEn(c.ex);
        document.getElementById('fb').textContent = ok ? pick(EN_PRAISE) : 'Not this time 🙂';
        later(() => { i++; i < qs.length ? show() : tenResult(results.filter(Boolean).length, qs.length, tenChunksPlay, review); }, ok ? 1500 : 2800);
      });
    }
    show();
  }
  function tenVocabPlay() {
    const pool = tenPool();
    const qs = draw('tenVocab:' + tenVocabMode, pool, 10), results = [], review = [];
    const ctx = tenVocabMode === 'context';
    let i = 0;
    function show() {
      const w = qs[i];
      // in context mode the distractors are other parts of speech, so only one option can fit the sentence
      // (same-type words such as feature / characteristic or significant / considerable would both fit)
      const opts = shuffle([w, ...(ctx ? tenDistractors(w, pool, 3, x => x.pos !== w.pos) : tenDistractors(w, pool, 3))]);
      h(`<section><div class="panel q-card">
        ${duvDots(results, i, qs.length)}
        <div class="q-ask">${ctx ? 'איזו מילה משלימה את המשפט?' : 'מה פירוש המילה?'}</div>
        ${ctx ? `<div class="sentence en" id="sent">${esc(w.ex).replace('___', '<span class="blank">' + '&nbsp;'.repeat(10) + '</span>')}</div>`
              : `<div class="q-word en">${esc(w.en)}</div>${enSpeakBtn('sayB')}`}
        <div class="answers">${opts.map((o, k) => `<button class="answer ${ctx ? 'en' : ''}" data-k="${k}">${esc(ctx ? o.en : o.he)}</button>`).join('')}</div>
        <div class="feedback" id="fb"></div>
      </div></section>`);
      const sb = document.getElementById('sayB'); if (sb) sb.onclick = () => sayEn(w.en);
      if (!ctx) later(() => sayEn(w.en), 250);
      const btns = [...$app.querySelectorAll('.answer')];
      btns.forEach(b => b.onclick = () => {
        btns.forEach(x => x.disabled = true);
        const ok = opts[+b.dataset.k] === w;
        results.push(mark(qs[i], ok)); if (!ok) review.push({ en: w.en, he: w.he });
        b.classList.add(ok ? 'right' : 'wrong'); if (!ok) btns[opts.indexOf(w)].classList.add('right');
        sfx(ok ? 'good' : 'bad');
        if (ctx) document.getElementById('sent').innerHTML = esc(w.ex).replace('___', `<span class="blank ${ok ? 'ok' : 'fix'}">${esc(w.en)}</span>`);
        document.getElementById('fb').innerHTML = `<span class="en">${esc(w.en)}</span> = ${esc(w.he)}`;
        later(() => { i++; i < qs.length ? show() : tenResult(results.filter(Boolean).length, qs.length, tenVocabPlay, review); }, ok ? 1500 : 2800);
      });
    }
    show();
  }

  // 2. grammar
  let tenTopic = 'mix';
  function tenGrammar() {
    h(`<section class="panel">
      <h2>🧩 דקדוק</h2>
      <p>הנושאים שלומדים לקראת הבגרות. אחרי כל תשובה מופיע הסבר.</p>
      <div class="chips">
        <button class="chip ${tenTopic === 'mix' ? 'on' : ''}" data-t="mix">🎲 מעורבב</button>
        ${Object.entries(TEN_TOPICS).map(([k, l]) => `<button class="chip en ${tenTopic === k ? 'on' : ''}" data-t="${k}">${esc(l)}</button>`).join('')}
      </div>
      <button class="btn ball" id="go">Let's go! 🏀</button>
    </section>`);
    $app.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tenTopic = b.dataset.t; sfx('tap'); tenGrammar(); });
    document.getElementById('go').onclick = tenGrammarPlay;
  }
  function tenGrammarPlay() {
    const pool = tenTopic === 'mix' ? TEN_GRAMMAR : TEN_GRAMMAR.filter(g => g.topic === tenTopic);
    const items = draw('tenGrammar', pool, 10);
    tenMcRound(items, g => ({ s: g.s, a: g.a, wrong: g.wrong, why: g.why, tag: tenTopic === 'mix' ? TEN_TOPICS[g.topic] : '' }),
      (right, total, review) => { S.stats.tenGrammarRight += right; tenResult(right, total, tenGrammarPlay, review); });
  }

  // 3. reading comprehension
  function tenReading() {
    const idx = qp('p');
    if (idx !== null && TEN_READING[+idx]) return tenReadPlay(+idx);
    const done = S2().tenRead;
    h(`<section>
      <div class="panel">
        <h2>📖 הבנת הנקרא</h2>
        <p>קטע באורך של עד 300 מילים ו-7 שאלות, כמו במודול C: בחירה מרובה, השלמת משפט, הפניה (למה מתייחסת מילה) ומציאת מילה בטקסט.</p>
      </div>
      ${TEN_READING.map((r, k) => `<button class="panel pick-row" data-p="${k}">
        <span class="en pick-title">${esc(r.title)}</span>
        <span class="muted en">${esc(r.type)}</span>
        ${done[k] !== undefined ? `<span class="badge-m">${done[k]}/${r.qs.length}</span>` : ''}
      </button>`).join('')}
    </section>`);
    $app.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { sfx('tap'); location.hash = '#tenReading?p=' + b.dataset.p; });
  }
  function tenReadPlay(idx) {
    readPlay(TEN_READING[idx], (right, total, review) => {
      S2().tenRead[idx] = Math.max(S.tenRead[idx] || 0, right);
      tenResult(right, total, () => tenReadPlay(idx), review);
    });
  }
  // a reading passage with numbered paragraphs and its questions, one at a time (shared by several areas)
  function readPlay(r, onDone) {
    const results = [], review = [];
    let i = 0;
    h(`<section>
      <div class="read-layout">
        <div class="panel read-text en" id="txt">
          <h2>${esc(r.title)}</h2>
          ${r.paras.map((p, k) => `<p class="para" data-n="${k + 1}"><span class="pnum">${k + 1}</span>${esc(p)}</p>`).join('')}
        </div>
        <div id="qbox"></div>
      </div>
    </section>`);
    const qbox = document.getElementById('qbox');
    const paras = [...$app.querySelectorAll('.para')];
    function show() {
      const q = r.qs[i];
      paras.forEach(p => p.classList.remove('hl'));
      const opts = q.t === 'mc' ? shuffle(q.o) : null;
      qbox.innerHTML = `<div class="panel q-card read-q">
        ${duvDots(results, i, r.qs.length)}
        <div class="sentence en small">${esc(q.q)}</div>
        ${q.t === 'mc'
          ? `<div class="answers">${opts.map((o, k) => `<button class="answer en" data-k="${k}">${esc(o)}</button>`).join('')}</div>`
          : `<input class="search en spell-input" id="ans" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="type the word..." dir="ltr">
             <div class="row center" style="margin-top:12px"><button class="btn ball" id="check">בדיקה ✔️</button></div>`}
        <div class="feedback" id="fb"></div>
        <button class="btn ball" id="next" hidden>הבא ⬅️</button>
      </div>`;
      const fb = document.getElementById('fb');
      const finish = (ok, correctText) => {
        results.push(ok); if (!ok) review.push({ en: q.q, he: correctText });
        sfx(ok ? 'good' : 'bad');
        fb.innerHTML = ok ? pick(EN_PRAISE) : `התשובה: <b class="en">${esc(correctText)}</b>`;
        if (q.p) { const p = paras[q.p - 1]; p.classList.add('hl'); p.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
        const next = document.getElementById('next'); next.hidden = false;
        next.onclick = () => {
          i++;
          if (i < r.qs.length) return show();
          onDone(results.filter(Boolean).length, r.qs.length, review);
        };
      };
      if (q.t === 'mc') {
        const btns = [...qbox.querySelectorAll('.answer')];
        btns.forEach(b => b.onclick = () => {
          btns.forEach(x => x.disabled = true);
          const ok = opts[+b.dataset.k] === q.o[0];
          b.classList.add(ok ? 'right' : 'wrong'); if (!ok) btns[opts.indexOf(q.o[0])].classList.add('right');
          finish(ok, q.o[0]);
        });
      } else {
        const input = document.getElementById('ans');
        const check = () => {
          const v = normEn(input.value); if (!v) return;
          input.disabled = true; document.getElementById('check').disabled = true;
          const ok = q.a.some(a => normEn(a) === v);
          input.classList.add(ok ? 'ok' : 'bad');
          finish(ok, q.a[0]);
        };
        document.getElementById('check').onclick = check;
        input.onkeydown = e => { if (e.key === 'Enter' && !input.disabled) check(); };
      }
    }
    show();
  }

  // 4. writing
  function tenWriting() {
    const w = qp('w');
    if (w !== null && TEN_WRITING[+w]) return tenWriteTask(+w);
    if (qp('l')) return tenLinkersPlay();
    const done = S2().tenDone;
    const kindHe = { opinion: 'הבעת דעה', description: 'תיאור', letter: 'מכתב / מייל' };
    h(`<section>
      <div class="panel">
        <h2>✍️ כתיבה</h2>
        <p>כמו במודול C: כותבים 70–90 מילים – הבעת דעה, תיאור או מכתב אישי. המאמן בודק את הדברים שנבדקים במחוון: אורך, ארגון, מילות קישור, אוצר מילים ושימוש נכון בשפה.</p>
        <button class="btn ball" id="link">🔗 תרגול מילות קישור</button>
      </div>
      ${TEN_WRITING.map((t, k) => `<button class="panel pick-row" data-w="${k}">
        <span class="tense-tag tP">${kindHe[t.kind]}</span>
        <span class="en pick-title">${esc(t.title)}</span>
        ${done[k] ? '<span class="badge-m">✓ הושלם</span>' : (S.tenDrafts[k] ? '<span class="badge-h">טיוטה</span>' : '')}
      </button>`).join('')}
    </section>`);
    document.getElementById('link').onclick = () => { sfx('tap'); location.hash = '#tenWriting?l=1'; };
    $app.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { sfx('tap'); location.hash = '#tenWriting?w=' + b.dataset.w; });
  }
  function tenLinkersPlay() {
    tenMcRound(draw('tenLinkers', TEN_LINKERS, 10), l => l, (right, total, review) => tenResult(right, total, tenLinkersPlay, review));
  }
  function tenWriteChecks(t, text) {
    const words = text.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) || [];
    const sentences = text.split(/[.!?]+/).map(s => s.trim()).filter(s => /[A-Za-z]/.test(s));
    const lower = ' ' + text.toLowerCase().replace(/[^a-z' ]+/g, ' ') + ' ';
    const linkers = [...new Set(TEN_LINKING.filter(l => lower.includes(' ' + l + ' ')))];
    const band = TEN_VOCAB.filter(v => lower.includes(' ' + v.en.toLowerCase() + ' ') || lower.includes(' ' + v.en.toLowerCase() + 's ') || lower.includes(' ' + v.en.toLowerCase() + 'd '));
    const capsOk = sentences.length > 0 && sentences.every(s => /^["'(]?[A-Z0-9]/.test(s));
    const checks = [
      { ok: words.length >= 70 && words.length <= 90, label: `אורך: 70–90 מילים (עכשיו ${words.length})`, core: true },
      { ok: sentences.length >= 5, label: `לפחות 5 משפטים (עכשיו ${sentences.length})`, core: true },
      { ok: linkers.length >= 3, label: `לפחות 3 מילות קישור שונות (${linkers.length}${linkers.length ? ': ' + linkers.slice(0, 5).join(', ') : ''})`, core: true },
      { ok: capsOk, label: 'כל משפט מתחיל באות גדולה', core: true },
      { ok: words.length > 0 && !/(^|[^A-Za-z'])i([^A-Za-z']|$)/.test(text), label: 'כותבים I באות גדולה', core: true },
    ];
    if (t.kind === 'letter') {
      checks.push({ ok: /^\s*(dear|hi|hello|hey)\b/i.test(text), label: 'פתיחה של מכתב (Dear / Hi ...)', core: true });
      const lastLines = text.trim().split('\n').filter(l => l.trim()).slice(-2).join(' ');
      checks.push({ ok: /\b(best wishes|love|see you|yours|bye|take care|regards|best|cheers|talk soon)\b/i.test(lastLines), label: 'סיום של מכתב (Best wishes / See you ...)', core: true });
    }
    if (t.kind === 'opinion') checks.push({ ok: /\b(i think|i believe|in my opinion|i feel|personally|i agree|i disagree)\b/i.test(text), label: 'מביעים דעה (In my opinion / I believe ...)', core: true });
    if (t.kind === 'description') checks.push({ ok: /\b(felt|feel|was|were|remember)\b/i.test(text), label: 'מתארים מה קרה ואיך הרגשתם', core: true });
    checks.push({ ok: band.length >= 2, label: `בונוס: לפחות 2 מילים מ-Band III (${band.map(b => b.en).slice(0, 4).join(', ') || 'אין עדיין'})`, core: false });
    return checks;
  }
  function tenWriteTask(k) {
    const t = TEN_WRITING[k];
    const kindHe = { opinion: 'הבעת דעה', description: 'תיאור', letter: 'מכתב / מייל' };
    h(`<section>
      <div class="read-layout">
        <div class="panel">
          <span class="tense-tag tP">${kindHe[t.kind]}</span>
          <h2 class="en" style="margin-top:8px">${esc(t.title)}</h2>
          <p class="en task">${esc(t.task)}</p>
          <div class="label">ביטויים שימושיים (לחיצה מוסיפה לטקסט):</div>
          <div class="chips">${(TEN_PHRASES[t.kind] || []).map(p => `<button class="chip en" data-ph="${esc(p)}">${esc(p)}</button>`).join('')}</div>
          <textarea id="essay" class="essay en" dir="ltr" spellcheck="true" placeholder="Start writing here...">${esc(S2().tenDrafts[k] || '')}</textarea>
          <div class="row" style="margin-top:10px">
            <button class="btn ball" id="done">סיימתי ✔️</button>
            <button class="btn ghost small" id="copy">📋 העתקה</button>
          </div>
          <div class="feedback" id="fb"></div>
        </div>
        <div class="panel checks-panel">
          <div class="label">✅ בדיקה לפי המחוון</div>
          <ul class="checks" id="checks"></ul>
          <p class="muted" style="font-size:14px">המחוון בבגרות בודק: תוכן וארגון, אוצר מילים ושימוש בשפה. כדאי לבנות פתיחה, גוף וסיום.</p>
        </div>
      </div>
    </section>`);
    const ta = document.getElementById('essay');
    const render = () => {
      const checks = tenWriteChecks(t, ta.value);
      document.getElementById('checks').innerHTML = checks.map(c => `<li class="${c.ok ? 'ok' : ''} ${c.core ? '' : 'bonus'}">${c.ok ? '✅' : '⬜'} ${esc(c.label)}</li>`).join('');
      return checks;
    };
    let saveT;
    ta.oninput = () => { render(); clearTimeout(saveT); saveT = setTimeout(() => { S2().tenDrafts[k] = ta.value; save(); }, 600); };
    render();
    $app.querySelectorAll('[data-ph]').forEach(b => b.onclick = () => {
      const s = ta.selectionStart ?? ta.value.length, e = ta.selectionEnd ?? ta.value.length;
      const before = ta.value.slice(0, s), ins = (before && !/\s$/.test(before) ? ' ' : '') + b.dataset.ph + ' ';
      ta.value = before + ins + ta.value.slice(e);
      ta.focus(); ta.selectionStart = ta.selectionEnd = s + ins.length; ta.oninput(); sfx('tap');
    });
    document.getElementById('copy').onclick = async () => {
      try { await navigator.clipboard.writeText(ta.value); toast('הטקסט הועתק 📋'); } catch (e) { ta.select(); toast('סמנו והעתיקו ידנית'); }
    };
    document.getElementById('done').onclick = () => {
      const checks = render();
      const missing = checks.filter(c => c.core && !c.ok);
      S2().tenDrafts[k] = ta.value;
      const fb = document.getElementById('fb');
      if (missing.length) { sfx('bad'); fb.textContent = `עוד ${missing.length} דברים לתקן ברשימה 🙂`; save(); return; }
      const bonus = checks.find(c => !c.core).ok;
      const first = !S.tenDone[k];
      S.tenDone[k] = true;
      if (first) { S.stats.tenWritten++; addStars(bonus ? 8 : 5, 1, 1, TEN_WRITING[k].title); markPlayed(); }
      save(); sfx('win'); confetti();
      fb.textContent = first ? `מצוין! הטקסט עומד בכל הדרישות – קיבלת ${bonus ? 8 : 5} כוכבים 🎉` : 'מצוין! הטקסט עומד בכל הדרישות 🎉';
      checkBadges();
    };
  }

  // 5. listening
  let tenSlow = false;
  function tenListening() {
    const c = qp('c');
    if (c !== null && TEN_LISTENING[+c]) return tenClip(+c);
    if (qp('d')) return tenDictation();
    const done = S2().tenClips;
    const voice = !!enVoice();
    h(`<section>
      <div class="panel">
        <h2>🎧 הבנת הנשמע</h2>
        <p>כמו בחלק ההאזנה בבגרות בעל-פה: מקשיבים לקטע ועונים על שאלות. אפשר להקשיב כמה פעמים שרוצים, וגם לאט.</p>
        ${voice ? '' : '<p class="why">⚠️ במכשיר הזה אין קול באנגלית, ולכן אי אפשר להשמיע את הקטעים. נסו בטלפון או בדפדפן Chrome / Edge.</p>'}
        <button class="btn ball" id="dict">📝 הכתבה – שומעים משפט וכותבים אותו</button>
      </div>
      ${TEN_LISTENING.map((l, k) => `<button class="panel pick-row" data-c="${k}">
        <span class="pick-icon">${l.icon}</span><span class="en pick-title">${esc(l.title)}</span>
        ${done[k] !== undefined ? `<span class="badge-m">${done[k]}/${l.qs.length}</span>` : ''}
      </button>`).join('')}
    </section>`);
    document.getElementById('dict').onclick = () => { sfx('tap'); location.hash = '#tenListening?d=1'; };
    $app.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { sfx('tap'); location.hash = '#tenListening?c=' + b.dataset.c; });
  }
  function playerHtml() {
    return `<div class="player">
      <button class="btn ball big-play" id="play">▶️ השמעה</button>
      <button class="btn ghost small" id="stop">⏹️ עצירה</button>
      <label class="switch" style="margin:0"><input type="checkbox" id="slow" ${tenSlow ? 'checked' : ''}> 🐢 לאט</label>
      <span class="muted" id="plays"></span>
    </div>`;
  }
  function bindPlayer(getText, onFirst) {
    let plays = 0;
    document.getElementById('slow').onchange = e => { tenSlow = e.target.checked; };
    document.getElementById('stop').onclick = () => window.speechSynthesis && speechSynthesis.cancel();
    document.getElementById('play').onclick = () => {
      if (!speakLong(getText(), tenSlow ? 0.7 : 0.95)) { toast('אין קול באנגלית במכשיר הזה'); return; }
      plays++; document.getElementById('plays').textContent = `השמעות: ${plays}`;
      if (plays === 1 && onFirst) onFirst();
    };
  }
  function tenClip(idx) {
    const clip = TEN_LISTENING[idx], results = [], review = [];
    let i = 0;
    h(`<section>
      <div class="panel center">
        <div class="pick-icon big">${clip.icon}</div>
        <h2 class="en">${esc(clip.title)}</h2>
        ${playerHtml()}
        <p class="muted">הקשיבו לקטע ואז ענו על השאלות. אפשר להשמיע שוב בכל רגע.</p>
      </div>
      <div id="qbox"><div class="panel center muted">לחצו על ▶️ כדי להתחיל</div></div>
    </section>`);
    const qbox = document.getElementById('qbox');
    function show() {
      const q = clip.qs[i];
      const opts = shuffle(q.o);
      qbox.innerHTML = `<div class="panel q-card">
        ${duvDots(results, i, clip.qs.length)}
        <div class="sentence en small">${esc(q.q)}</div>
        <div class="answers">${opts.map((o, k) => `<button class="answer en" data-k="${k}">${esc(o)}</button>`).join('')}</div>
        <div class="feedback" id="fb"></div>
      </div>`;
      const btns = [...qbox.querySelectorAll('.answer')];
      btns.forEach(b => b.onclick = () => {
        btns.forEach(x => x.disabled = true);
        const ok = opts[+b.dataset.k] === q.o[0];
        results.push(ok); if (!ok) review.push({ en: q.q, he: q.o[0] });
        b.classList.add(ok ? 'right' : 'wrong'); if (!ok) btns[opts.indexOf(q.o[0])].classList.add('right');
        sfx(ok ? 'good' : 'bad');
        document.getElementById('fb').textContent = ok ? pick(EN_PRAISE) : 'Not this time 🙂';
        later(() => {
          i++;
          if (i < clip.qs.length) return show();
          if (window.speechSynthesis) speechSynthesis.cancel();
          const right = results.filter(Boolean).length;
          S2().tenClips[idx] = Math.max(S.tenClips[idx] || 0, right);
          tenResult(right, clip.qs.length, () => tenClip(idx), review,
            `<details class="transcript"><summary class="label">📜 התמליל של הקטע</summary><p class="en">${esc(clip.text)}</p></details>`);
        }, ok ? 1200 : 2400);
      });
    }
    bindPlayer(() => clip.text, show);
  }
  function tenDictation() {
    const qs = draw('tenDictation', TEN_DICTATION, 6), results = [];
    let i = 0;
    const words = s => normEn(s).split(' ').filter(Boolean);
    function show() {
      const s = qs[i];
      h(`<section><div class="panel q-card">
        ${duvDots(results, i, qs.length)}
        <div class="q-ask">📝 הקשיבו וכתבו את המשפט באנגלית</div>
        ${playerHtml()}
        <textarea id="ans" class="essay en small" dir="ltr" autocapitalize="sentences" spellcheck="false" placeholder="Type what you hear..."></textarea>
        <div class="row center" style="margin-top:12px"><button class="btn ball" id="check">בדיקה ✔️</button></div>
        <div class="dict-result en" id="res"></div>
        <div class="feedback" id="fb"></div>
        <button class="btn ball" id="next" hidden>הבא ⬅️</button>
      </div></section>`);
      bindPlayer(() => s);
      later(() => document.getElementById('play').click(), 300);
      const input = document.getElementById('ans');
      document.getElementById('check').onclick = () => {
        if (!input.value.trim()) return;
        const want = words(s), got = words(input.value);
        // align the two sentences word by word (longest common subsequence), so one missing word
        // does not mark everything after it as wrong
        const L = Array.from({ length: want.length + 1 }, () => Array(got.length + 1).fill(0));
        for (let a = want.length - 1; a >= 0; a--) for (let b = got.length - 1; b >= 0; b--)
          L[a][b] = want[a] === got[b] ? L[a + 1][b + 1] + 1 : Math.max(L[a + 1][b], L[a][b + 1]);
        const hit = new Set();
        for (let a = 0, b = 0; a < want.length && b < got.length;) {
          if (want[a] === got[b]) { hit.add(a); a++; b++; } else if (L[a + 1][b] >= L[a][b + 1]) a++; else b++;
        }
        const marked = s.split(' ').map((w, k) => `<span class="${hit.has(k) ? 'w-ok' : 'w-bad'}">${esc(w)}</span>`).join(' ');
        const ok = want.length === got.length && want.every((w, k) => w === got[k]);
        results.push(mark(qs[i], ok)); if (ok) S.stats.tenDictRight++;
        save();
        input.disabled = true; document.getElementById('check').disabled = true;
        document.getElementById('res').innerHTML = marked;
        document.getElementById('fb').textContent = ok ? pick(EN_PRAISE) : 'כמעט! המילים באדום הן המקומות לתקן';
        sfx(ok ? 'good' : 'bad');
        const next = document.getElementById('next'); next.hidden = false;
        next.onclick = () => { i++; i < qs.length ? show() : tenResult(results.filter(Boolean).length, qs.length, tenDictation, []); };
      };
    }
    show();
  }

  // ===== Stars: send stars to someone else =====
  const AREA_NAMES = { luli: '🍭 לולי', duv: '🍒 דובדוב', eng: '🍝 נושנוש', ten: '🏀 יובלולו' };
  function gameTitle(game) {
    const name = String(game || '').split('?')[0];
    const all = [...GAMES, ...DUV_GAMES, ...EN_GAMES, ...TEN_GAMES, ...LE_GAMES, ...LU_GAMES, { id: 'leEnglish', title: 'אנגלית' }];
    const g = all.find(x => x.id === name);
    return g ? g.title.replace(/<[^>]*>/g, '') : ({ import: 'כוכבים מלפני הקישור' })[name] || name;
  }
  function ago(ms) {
    if (!ms) return 'עוד לא שיחק';
    const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 864e5);
    return d <= 0 ? 'היום' : d === 1 ? 'אתמול' : `לפני ${d} ימים`;
  }
  function needLink() {
    return `<div class="panel center">
      <div class="eng-mascot">🔗</div>
      <h2>צריך קישור אישי</h2>
      <p>כדי לשלוח כוכבים ולראות התקדמות, פותחים את האפליקציה מהקישור האישי שקיבלתם מההורים.</p>
    </div>`;
  }
  let sendTo = null, sendAmount = 5;
  function stars() {
    if (!ONLINE) { h(`<section>${needLink()}</section>`); return; }
    const people = S.people || [];
    h(`<section>
      <div class="panel center">
        <div class="eng-mascot">⭐</div>
        <h1>יש לך ${S.stars} כוכבים</h1>
        <p class="muted">${S.me ? esc(S.me.name) : ''}</p>
      </div>
      <div class="panel">
        <h2>🎁 שליחת כוכבים</h2>
        ${people.length ? `
          <div class="label">למי שולחים?</div>
          <div class="chips">${people.map(p => `<button class="chip ${sendTo === p.id ? 'on' : ''}" data-to="${p.id}">${esc(p.name)}</button>`).join('')}</div>
          <div class="label">כמה כוכבים?</div>
          <div class="chips">
            ${[1, 5, 10, 25, 50].map(n => `<button class="chip ${sendAmount === n ? 'on' : ''}" data-n="${n}">⭐ ${n}</button>`).join('')}
            <input type="number" id="amt" class="amount" min="1" max="500" value="${sendAmount}" inputmode="numeric">
          </div>
          <label class="field">הודעה (לא חובה)<input type="text" id="note" maxlength="100" placeholder="למשל: כל הכבוד על המבחן!"></label>
          <button class="btn" id="send">🎁 שליחה</button>
          ${S.me && S.me.role === 'admin' ? '<p class="muted" style="font-size:14px">הורים יכולים לשלוח גם יותר כוכבים ממה שיש להם – זו מתנה.</p>' : ''}`
        : '<p class="muted">טוען את רשימת האנשים...</p>'}
      </div>
      <div class="panel"><h2>📜 היסטוריה</h2><ul class="mistakes" id="hist"><li class="muted">טוען...</li></ul></div>
    </section>`);
    $app.querySelectorAll('[data-to]').forEach(b => b.onclick = () => { sendTo = b.dataset.to; sfx('tap'); stars(); });
    $app.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { sendAmount = +b.dataset.n; sfx('tap'); stars(); });
    const amt = document.getElementById('amt');
    if (amt) amt.oninput = () => { sendAmount = Math.round(+amt.value) || 0; };
    const btn = document.getElementById('send');
    if (btn) btn.onclick = async () => {
      const to = people.find(p => p.id === sendTo);
      const n = Math.round(+document.getElementById('amt').value);
      if (!to) return toast('בחרו למי לשלוח');
      if (!(n >= 1 && n <= 500)) return toast('בוחרים בין 1 ל-500 כוכבים');
      if (!confirm(`לשלוח ${n} כוכבים ל${to.name}?`)) return;
      btn.disabled = true;
      try {
        await syncNow();
        const r = await api('transfer', TOKEN, to.id, n, document.getElementById('note').value, uid());
        setBalance(r.balance);
        sfx('badge'); confetti(60);
        toast(r.gift ? `🎁 שלחת ${n} כוכבים במתנה ל${to.name}!` : `⭐ שלחת ${n} כוכבים ל${to.name}!`);
        S.stats.sent = (S.stats.sent || 0) + n; save(); checkBadges();
        stars();
      } catch (e) { toast(e.message.includes('Failed to fetch') ? 'אין חיבור לאינטרנט – נסו שוב' : e.message); btn.disabled = false; }
    };
    // my history of sent / received stars
    api('progress', TOKEN).then(r => {
      const mine = r.people.find(p => p.name === (S.me && S.me.name)) || r.people[0];
      const moves = (mine ? mine.recent : []).filter(e => e.type === 'send' || e.type === 'receive' || e.type === 'gift');
      const el = document.getElementById('hist'); if (!el) return;
      el.innerHTML = moves.length ? moves.map(e => `<li style="background:${e.stars < 0 ? '#fef2f2' : '#f0fdf4'}">
        ${e.stars < 0 ? `📤 שלחת ${-e.stars} ⭐ ל${esc(e.other)}` : `📥 ${esc(e.other)} שלח/ה לך ${e.stars} ⭐${e.type === 'gift' ? ' (מתנה)' : ''}`}
        ${e.note ? `<div class="muted">"${esc(e.note)}"</div>` : ''}<div class="muted" style="font-size:13px">${ago(e.time)}</div></li>`).join('')
        : '<li class="muted">עוד לא נשלחו או התקבלו כוכבים</li>';
    }).catch(() => { const el = document.getElementById('hist'); if (el) el.innerHTML = '<li class="muted">אין חיבור לאינטרנט</li>'; });
  }

  // today's daily challenge of one person: their own area (by name) and any area they played today
  const AREA_OWNER = { luli: 'לולי', duv: 'דובדוב', eng: 'נושנוש', ten: 'יובלולו' };
  function dailyStatusHtml(p) {
    if (!p.daily) return '';
    const areas = Object.keys(AREA_NAMES).filter(a => (p.name || '').includes(AREA_OWNER[a]) || (p.daily[a] || []).length);
    if (!areas.length) return '';
    return '<div class="daily-status">' + areas.map(a => {
      const total = Math.min(DAILY_SIZE, dailyCatalog(a).length), n = Math.min((p.daily[a] || []).length, total);
      const cls = n >= total ? 'all' : n ? 'some' : 'none';
      return `<div class="daily-row ${cls}"><span>🎯 אתגר יומי – ${AREA_NAMES[a]}</span><b>${n >= total ? '🏆 ' : ''}${n}/${total}</b></div>`;
    }).join('') + '</div>';
  }
  // ===== Progress: parents see everyone, a player sees themself =====
  function progress() {
    if (!ONLINE) { h(`<section>${needLink()}</section>`); return; }
    h(`<section><div class="panel center"><div class="eng-mascot">📊</div><h2>טוען את ההתקדמות...</h2></div></section>`);
    syncNow().finally(() => api('progress', TOKEN).then(r => {
      if (location.hash !== '#progress') return;
      const cards = r.people.filter(p => r.admin ? p.role !== 'admin' || p.games : true);
      h(`<section>
        <div class="panel"><h2>📊 ${r.admin ? 'ההתקדמות של כולם' : 'ההתקדמות שלי'}</h2>
          <p class="muted">משחקים שהסתיימו, לפי איזור. "השבוע" = 7 הימים האחרונים.</p>
          ${r.people.length && r.people[0].daily === undefined ? '<p class="why">כדי לראות כאן את האתגר היומי צריך לעדכן את השרת (Code.gs – גרסה 2).</p>' : ''}</div>
        <div class="progress-grid">${cards.map(p => `
          <div class="panel person">
            <div class="person-head">
              <h2>${esc(p.name)}</h2>
              <span class="star-pill">⭐ ${p.balance}</span>
            </div>
            <div class="stats">
              <div class="stat"><b>${p.games}</b>משחקים</div>
              <div class="stat"><b>${p.week}</b>השבוע</div>
              <div class="stat"><b>${p.days}</b>ימי משחק</div>
            </div>
            <div class="muted" style="margin:10px 0">שיחק לאחרונה: <b>${ago(p.last)}</b></div>
            ${PLAN && (p.name || '').includes('לולי') ? '<a class="btn small plan-btn" href="#luliPlan">📋 התוכנית של לולי</a>' : ''}
            ${dailyStatusHtml(p)}
            ${Object.keys(p.areas).length ? `<table class="area-table">
              <tr><th>איזור</th><th>משחקים</th><th>השבוע</th><th>הצלחה</th></tr>
              ${Object.entries(p.areas).map(([a, x]) => {
                const pct = x.total ? Math.round(x.right * 100 / x.total) : 0;
                return `<tr><td>${AREA_NAMES[a] || esc(a)}</td><td>${x.games}</td><td>${x.week}</td>
                  <td><div class="progress small"><div style="width:${pct}%"></div></div>${pct}%</td></tr>`;
              }).join('')}
            </table>` : ''}
            <details><summary class="label">פעילות אחרונה</summary>
              <ul class="recent">${p.recent.map(e => `<li>
                <span>${e.type === 'game' ? `${AREA_NAMES[e.area] ? AREA_NAMES[e.area].split(' ')[0] : ''} ${esc(gameTitle(e.game))} – ${e.right}/${e.total}`
                  : e.type === 'import' ? '⭐ כוכבים מלפני הקישור'
                  : e.type === 'task' ? `📚 משימה: ${esc(String(e.note || '').replace(/^[^|]*\|\s*/, ''))}`
                  : e.type === 'bonus' ? '🏆 בונוס אתגר יומי'
                  : e.stars < 0 ? `📤 נשלחו ל${esc(e.other)}` : `📥 התקבלו מ${esc(e.other)}${e.type === 'gift' ? ' (מתנה)' : ''}`}</span>
                <span class="muted">${e.stars > 0 ? '+' : ''}${e.stars}⭐ · ${ago(e.time)}</span>
                ${e.note && e.type === 'game' ? `<div class="muted small-note">${esc(e.note)}</div>` : ''}
              </li>`).join('') || '<li class="muted">אין עדיין</li>'}</ul>
            </details>
          </div>`).join('')}
        </div>
      </section>`);
    }).catch(e => h(`<section><div class="panel center"><h2>😕 לא הצלחתי לטעון</h2><p>${esc(e.message)}</p></div></section>`)));
  }

  // ===== Nushnush: 8th-grade games (A2 / Band II) =====
  const EN_GRAMMAR8 = (window.EN_GRAMMAR8 || []).map(([topic, s, a, wrong, why]) => ({ topic, s, a, wrong, why }));
  const EN_TOPICS8 = window.EN_TOPICS8 || {};
  const EN_JOIN = (window.EN_JOIN || []).map(([s, a, wrong, why]) => ({ s, a, wrong, why }));
  const EN_FORMS = (window.EN_FORMS || []).map(([v1, v2, v3]) => ({ v1, v2: v2.split('/'), v3: v3.split('/') }));
  const EN_READING = window.EN_READING || [];
  const engRound = (items, makeQ, again) => tenMcRound(items, makeQ, (right, total, review) => {
    S.stats.engGrammarRight = (S.stats.engGrammarRight || 0) + right;
    engResult(right, total, again); engReview(review);
  });

  // grammar for 8th grade
  let engTopic8 = 'mix';
  function engGrammar8() {
    h(`<section class="panel">
      <h2>🧩 דקדוק – כיתה ח'</h2>
      <p>הנושאים של רמה A2 בתוכנית הלימודים. אחרי כל תשובה מופיע הסבר.</p>
      <div class="chips">
        <button class="chip ${engTopic8 === 'mix' ? 'on' : ''}" data-t="mix">🎲 מעורבב</button>
        ${Object.entries(EN_TOPICS8).map(([k, l]) => `<button class="chip en ${engTopic8 === k ? 'on' : ''}" data-t="${k}">${esc(l)}</button>`).join('')}
      </div>
      <button class="btn blue" id="go">Let's go! 🚀</button>
    </section>`);
    $app.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { engTopic8 = b.dataset.t; sfx('tap'); engGrammar8(); });
    document.getElementById('go').onclick = engGrammar8Play;
  }
  function engGrammar8Play() {
    const pool = engTopic8 === 'mix' ? EN_GRAMMAR8 : EN_GRAMMAR8.filter(g => g.topic === engTopic8);
    engRound(draw('engGrammar8', pool, 10), g => ({ s: g.s, a: g.a, wrong: g.wrong, why: g.why, tag: engTopic8 === 'mix' ? EN_TOPICS8[g.topic] : '' }), engGrammar8Play);
  }

  // joining sentences with conjunctions (the exam's "complex sentences" task)
  function engJoin() {
    engRound(draw('engJoin', EN_JOIN, 10), j => j, engJoin);
  }

  // verb forms: V2 (past) or V3 (past participle)
  let engFormsMode = 'choose';
  function engForms() {
    h(`<section class="panel">
      <h2>🔁 V1 · V2 · V3</h2>
      <p>שלוש הצורות של פעלים לא רגילים: <span class="en">go – went – gone</span>. את V2 צריך ל-Past Simple, ואת V3 ל-Present Perfect ולסביל.</p>
      <div class="chips">
        <button class="chip ${engFormsMode === 'choose' ? 'on' : ''}" data-m="choose">👆 בוחרים</button>
        <button class="chip ${engFormsMode === 'type' ? 'on' : ''}" data-m="type">⌨️ מקלידים (יותר קשה)</button>
      </div>
      <button class="btn cherry" id="go">Let's go! 🚀</button>
    </section>`);
    $app.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { engFormsMode = b.dataset.m; sfx('tap'); engForms(); });
    document.getElementById('go').onclick = engFormsPlay;
  }
  function engFormsPlay() {
    const qs = draw('engForms', EN_FORMS, 10).map(v => ({ v, which: Math.random() < 0.5 ? 2 : 3 })), results = [], review = [];
    const typing = engFormsMode === 'type';
    let i = 0;
    function show() {
      const { v, which } = qs[i];
      const right = which === 2 ? v.v2 : v.v3;
      // wrong options: the other form (went vs gone) when it differs, plus the "regular" mistake (goed)
      const pool = [...new Set([...(which === 2 ? v.v3 : v.v2), v.v1.replace(/e$/, '') + 'ed', v.v1])].filter(x => !right.includes(x));
      const opts = shuffle([right[0], ...shuffle(pool).slice(0, 2)]);
      const slot = k => k === which ? '<b class="form-ask">?</b>' : esc(k === 1 ? v.v1 : k === 2 ? v.v2[0] : v.v3[0]);
      h(`<section><div class="panel q-card">
        ${duvDots(results, i, qs.length)}
        <div class="q-ask">${which === 2 ? 'מה צורת העבר (V2)?' : 'מה צורת ה-V3?'}</div>
        <div class="forms-row en"><span>${slot(1)}</span><span>${slot(2)}</span><span>${slot(3)}</span></div>
        <div class="muted en" style="direction:ltr">${which === 2 ? 'Yesterday I ___ …' : 'I have ___ …'}</div>
        ${typing
          ? `<input class="search en spell-input" id="ans" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="type it..." dir="ltr">
             <div class="row center" style="margin-top:12px"><button class="btn cherry" id="check">בדיקה ✔️</button></div>`
          : `<div class="answers">${opts.map((o, k) => `<button class="answer en" data-k="${k}">${esc(o)}</button>`).join('')}</div>`}
        <div class="feedback" id="fb"></div>
      </div></section>`);
      const finish = ok => {
        results.push(mark(qs[i].v, ok)); if (!ok) review.push({ en: `${v.v1} – ${v.v2[0]} – ${v.v3[0]}`, he: '' });
        $app.querySelector('.forms-row').innerHTML = `<span>${esc(v.v1)}</span><span class="${which === 2 ? (ok ? 'ok-word' : 'fix-word') : ''}">${esc(v.v2.join('/'))}</span><span class="${which === 3 ? (ok ? 'ok-word' : 'fix-word') : ''}">${esc(v.v3.join('/'))}</span>`;
        sfx(ok ? 'good' : 'bad'); sayEn(`${v.v1}, ${v.v2[0]}, ${v.v3[0]}`);
        document.getElementById('fb').textContent = ok ? pick(EN_PRAISE) : 'Not this time 🙂';
        later(() => { i++; i < qs.length ? show() : (engResult(results.filter(Boolean).length, qs.length, engFormsPlay), engReview(review)); }, ok ? 1500 : 2800);
      };
      if (typing) {
        const input = document.getElementById('ans'); input.focus();
        const check = () => {
          const val = normEn(input.value); if (!val) return;
          input.disabled = true; document.getElementById('check').disabled = true;
          const ok = right.includes(val);
          input.classList.add(ok ? 'ok' : 'bad'); finish(ok);
        };
        document.getElementById('check').onclick = check;
        input.onkeydown = e => { if (e.key === 'Enter' && !input.disabled) check(); };
      } else {
        const btns = [...$app.querySelectorAll('.answer')];
        btns.forEach(b => b.onclick = () => {
          btns.forEach(x => x.disabled = true);
          const ok = right.includes(opts[+b.dataset.k]);
          b.classList.add(ok ? 'right' : 'wrong'); if (!ok) btns[opts.indexOf(right[0])].classList.add('right');
          finish(ok);
        });
      }
    }
    show();
  }

  // reading: a blog post, an informative text and an interview
  function engReadPlay(k) {
    readPlay(EN_READING[k], (right, total, review) => {
      S.engRead = S.engRead || {}; S.engRead[k] = Math.max(S.engRead[k] || 0, right);
      engResult(right, total, () => engReadPlay(k)); engReview(review);
    });
  }
  function engReading() {
    const idx = qp('p');
    if (idx !== null && EN_READING[+idx]) return engReadPlay(+idx);
    const done = S.engRead || {};
    h(`<section>
      <div class="panel">
        <h2>📖 הבנת הנקרא</h2>
        <p>טקסטים ברמה A2, כמו במבחן הארצי: שאלות על מה שכתוב, על מה שמבינים מהטקסט ועל מילים בהקשר.</p>
      </div>
      ${EN_READING.map((r, k) => `<button class="panel pick-row" data-p="${k}">
        <span class="en pick-title">${esc(r.title)}</span>
        <span class="muted en">${esc(r.type)}</span>
        ${done[k] !== undefined ? `<span class="badge-m">${done[k]}/${r.qs.length}</span>` : ''}
      </button>`).join('')}
    </section>`);
    $app.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { sfx('tap'); location.hash = '#engReading?p=' + b.dataset.p; });
  }

  // ===== Luli's English (6th grade): A1 / Band I, like the national 6th-grade English exam =====
  const LE_VOCAB = (window.LE_VOCAB || []).map(([type, prompt, answer, wrong]) => ({ type, prompt, answer, wrong }));
  const LE_VOCAB_HE = window.LE_VOCAB_HE || {};
  const LE_GRAMMAR = (window.LE_GRAMMAR || []).map(([topic, s, a, wrong, why]) => ({ topic, s, a, wrong, why }));
  const LE_TOPICS = window.LE_TOPICS || {};
  const LE_SENTENCES = (window.LE_SENTENCES || []).map(([he, en]) => ({ he, en }));
  const LE_READING = window.LE_READING || [];
  const LE_PAST = [...(window.LE_IRREGULAR || []).map(([b, p]) => ({ b, p, irr: true })), ...(window.LE_REGULAR || []).map(([b, p]) => ({ b, p, irr: false }))];
  const LE_GAMES = [
    { id: 'leVocab',   emoji: '📚', title: 'אוצר מילים',      sub: 'תמונה, הגדרה, הפכים והשלמה',   tile: 'tile-blue' },
    { id: 'leGrammar', emoji: '🧩', title: 'דקדוק',           sub: 'There is, was/were, השוואות...', tile: 'tile-purple' },
    { id: 'lePast',    emoji: '⏪', title: 'Past Simple',      sub: 'go → went: פעלים בעבר',         tile: 'tile-orange' },
    { id: 'leBuild',   emoji: '🔀', title: 'בונים משפט',       sub: 'מסדרים מילים למשפט באנגלית',    tile: 'tile-pink' },
    { id: 'leReading', emoji: '📖', title: 'הבנת הנקרא',       sub: 'מייל, מודעה וסיפור',            tile: 'tile-green' },
  ];

  function leEnglish() {
    h(`<section>
      <div class="panel luli-hero">
        <div class="eng-mascot">🗣️</div>
        <div><h1>אנגלית – כיתה ו'</h1>
          <div class="muted">לפי תוכנית הלימודים (רמה A1, Band I) וסוגי השאלות במבחן הארצי של כיתה ו'</div></div>
      </div>
      <div class="game-grid">
        ${LE_GAMES.map(g => `<button class="game-tile ${g.tile}" data-go="${g.id}"><span class="emoji">${g.emoji}</span><span class="title">${g.title}</span><span class="sub">${g.sub}</span></button>`).join('')}
      </div>
    </section>`);
    bindGo();
  }

  function leResult(right, total, again, review) {
    const stars = right >= total * 0.9 ? 3 : right >= total * 0.6 ? 2 : right > 0 ? 1 : 0;
    addStars(right, right, total);
    S.stats.leGames = (S.stats.leGames || 0) + 1;
    if (right === total && total >= 5) S.stats.lePerfect = (S.stats.lePerfect || 0) + 1;
    markPlayed(); save();
    sfx(stars >= 2 ? 'win' : 'good'); if (stars >= 2) confetti();
    const msg = right === total ? 'Perfect! מושלם 🤩' : stars === 3 ? 'Excellent! מצוין 🎉' : stars === 2 ? 'Well done! כל הכבוד 👏' : 'Keep practicing! ממשיכים להתאמן 💪';
    h(`<section class="panel center">
      <div class="eng-mascot">${LULI_ICON}</div>
      <h1>${msg}</h1>
      <div class="result-stars">${[1, 2, 3].map(k => `<span class="${k <= stars ? '' : 'off'}">⭐</span>`).join('')}</div>
      <p style="font-size:20px">הצלחת <b>${right}</b> מתוך ${total} · קיבלת <b>${right}</b> כוכבים</p>
      ${review && review.length ? `<div class="label" style="text-align:right">לחזור על:</div><ul class="mistakes">${review.map(x => `<li><span class="en">${esc(x.en)}</span>${x.he ? ` – <b class="en">${esc(x.he)}</b>` : ''}</li>`).join('')}</ul>` : ''}
      <div class="row center" style="margin-top:12px">
        <button class="btn" id="again">🔁 עוד פעם</button>
        <button class="btn ghost" data-go="leEnglish">🗣️ לאנגלית של לולי</button>
      </div>
    </section>`);
    document.getElementById('again').onclick = again; bindGo();
    checkBadges();
  }

  // 1. vocabulary, mixing the exam's question types
  let leVocabType = 'mix';
  function leVocab() {
    h(`<section class="panel">
      <h2>📚 אוצר מילים – Band I</h2>
      <p>כמו בחלק של אוצר המילים במבחן: מילה לתמונה, מילה להגדרה, הפכים והשלמת משפט. 10 שאלות.</p>
      <div class="chips">
        <button class="chip ${leVocabType === 'mix' ? 'on' : ''}" data-t="mix">🎲 הכול</button>
        ${[['pic', '🖼️ תמונה'], ['def', '📝 הגדרה'], ['opp', '↔️ הפכים'], ['fill', '✏️ השלמה']].map(([k, l]) => `<button class="chip ${leVocabType === k ? 'on' : ''}" data-t="${k}">${l}</button>`).join('')}
      </div>
      <button class="btn blue" id="go">Let's go! 🚀</button>
    </section>`);
    $app.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { leVocabType = b.dataset.t; sfx('tap'); leVocab(); });
    document.getElementById('go').onclick = leVocabPlay;
  }
  function leVocabPlay() {
    const pool = leVocabType === 'mix' ? LE_VOCAB : LE_VOCAB.filter(v => v.type === leVocabType);
    const qs = draw('leVocab', pool, 10), results = [], review = [];
    let i = 0;
    function show() {
      const v = qs[i];
      const wrong = v.wrong || shuffle(LE_VOCAB.filter(x => x.type === v.type && x.answer !== v.answer)).slice(0, 2).map(x => x.answer);
      const opts = shuffle([v.answer, ...wrong]);
      const prompt = v.type === 'pic' ? `<div class="duv-pic">${v.prompt}</div>`
        : v.type === 'fill' ? `<div class="sentence en">${esc(v.prompt).replace('___', '<span class="blank">' + '&nbsp;'.repeat(10) + '</span>')}</div>`
        : `<div class="q-word en ${v.type === 'def' ? 'long' : ''}">${esc(v.prompt)}</div>`;
      h(`<section><div class="panel q-card">
        ${duvDots(results, i, qs.length)}
        <div class="q-ask">${LE_VOCAB_HE[v.type]}</div>
        ${prompt}
        <div class="answers">${opts.map((o, k) => `<button class="answer en" data-k="${k}">${esc(o)}</button>`).join('')}</div>
        <div class="feedback" id="fb"></div>
      </div></section>`);
      const btns = [...$app.querySelectorAll('.answer')];
      btns.forEach(b => b.onclick = () => {
        btns.forEach(x => x.disabled = true);
        const ok = opts[+b.dataset.k] === v.answer;
        results.push(mark(qs[i], ok)); if (!ok) review.push({ en: v.type === 'pic' ? v.prompt : v.prompt.replace('___', '…'), he: v.answer });
        b.classList.add(ok ? 'right' : 'wrong'); if (!ok) btns[opts.indexOf(v.answer)].classList.add('right');
        sfx(ok ? 'good' : 'bad'); sayEn(v.answer);
        document.getElementById('fb').textContent = ok ? pick(EN_PRAISE) : 'Not this time 🙂';
        later(() => { i++; i < qs.length ? show() : leResult(results.filter(Boolean).length, qs.length, leVocabPlay, review); }, ok ? 1200 : 2400);
      });
    }
    show();
  }

  // 2. grammar (A1)
  let leTopic = 'mix';
  function leGrammar() {
    h(`<section class="panel">
      <h2>🧩 דקדוק</h2>
      <p>הנושאים של כיתה ו'. אחרי כל תשובה מופיע הסבר.</p>
      <div class="chips">
        <button class="chip ${leTopic === 'mix' ? 'on' : ''}" data-t="mix">🎲 מעורבב</button>
        ${Object.entries(LE_TOPICS).map(([k, l]) => `<button class="chip en ${leTopic === k ? 'on' : ''}" data-t="${k}">${esc(l)}</button>`).join('')}
      </div>
      <button class="btn" id="go">Let's go! 🚀</button>
    </section>`);
    $app.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { leTopic = b.dataset.t; sfx('tap'); leGrammar(); });
    document.getElementById('go').onclick = leGrammarPlay;
  }
  function leGrammarPlay() {
    const pool = leTopic === 'mix' ? LE_GRAMMAR : LE_GRAMMAR.filter(g => g.topic === leTopic);
    tenMcRound(draw('leGrammar', pool, 10), g => ({ s: g.s, a: g.a, wrong: g.wrong, why: g.why, tag: leTopic === 'mix' ? LE_TOPICS[g.topic] : '' }),
      (right, total, review) => leResult(right, total, leGrammarPlay, review));
  }

  // 3. Past Simple: irregular and regular verbs, choose or type
  let lePastMode = 'choose', lePastKind = 'irr';
  function lePast() {
    h(`<section class="panel">
      <h2>⏪ Past Simple – פעלים בעבר</h2>
      <p>רואים פועל (go) וכותבים או בוחרים את צורת העבר (went).</p>
      <div class="label">אילו פעלים?</div>
      <div class="chips">
        <button class="chip ${lePastKind === 'irr' ? 'on' : ''}" data-k="irr">פעלים לא רגילים (go → went)</button>
        <button class="chip ${lePastKind === 'reg' ? 'on' : ''}" data-k="reg">רגילים עם ed (play → played)</button>
        <button class="chip ${lePastKind === 'all' ? 'on' : ''}" data-k="all">הכול</button>
      </div>
      <div class="label">איך משחקים?</div>
      <div class="chips">
        <button class="chip ${lePastMode === 'choose' ? 'on' : ''}" data-m="choose">👆 בוחרים</button>
        <button class="chip ${lePastMode === 'type' ? 'on' : ''}" data-m="type">⌨️ מקלידים (יותר קשה)</button>
      </div>
      <p class="muted" style="font-size:15px">טיפ: ed רגיל → played · y אחרי עיצור → ied (study → studied) · עיצור-תנועה-עיצור → מכפילים (stop → stopped)</p>
      <button class="btn orange" id="go">Let's go! 🚀</button>
    </section>`);
    $app.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { lePastKind = b.dataset.k; sfx('tap'); lePast(); });
    $app.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { lePastMode = b.dataset.m; sfx('tap'); lePast(); });
    document.getElementById('go').onclick = lePastPlay;
  }
  // a believable wrong past form: base+ed for irregular verbs, a spelling slip for regular ones
  function lePastWrong(v) {
    const out = new Set();
    if (v.irr) out.add(v.b.replace(/e$/, '') + 'ed');
    else {
      out.add(v.b + 'ed');                      // studyed / stoped-type slips
      out.add(v.b.replace(/y$/, 'i') + 'ed');
      out.add(v.b.replace(/e$/, '') + 'ed');
      out.add(v.b + v.b.slice(-1) + 'ed');
    }
    out.add(v.b);
    out.add(v.b + 's');
    out.delete(v.p);
    return shuffle([...out]).slice(0, 2);
  }
  function lePastPlay() {
    const pool = LE_PAST.filter(v => lePastKind === 'all' || (lePastKind === 'irr') === v.irr);
    const qs = draw('lePast', pool, 10), results = [], review = [];
    const typing = lePastMode === 'type';
    let i = 0;
    function show() {
      const v = qs[i];
      const opts = shuffle([v.p, ...lePastWrong(v)]);
      h(`<section><div class="panel q-card">
        ${duvDots(results, i, qs.length)}
        <div class="q-ask">מה צורת העבר?</div>
        <div class="past-pair en"><span class="q-word en">${esc(v.b)}</span><span class="arrow">→</span><span class="q-word en" id="pp">?</span></div>
        <div class="muted en" style="direction:ltr">Yesterday I ___ …</div>
        ${typing
          ? `<input class="search en spell-input" id="ans" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="past form..." dir="ltr">
             <div class="row center" style="margin-top:12px"><button class="btn orange" id="check">בדיקה ✔️</button></div>`
          : `<div class="answers">${opts.map((o, k) => `<button class="answer en" data-k="${k}">${esc(o)}</button>`).join('')}</div>`}
        <div class="feedback" id="fb"></div>
      </div></section>`);
      const finish = ok => {
        results.push(mark(qs[i], ok)); if (!ok) review.push({ en: v.b, he: v.p });
        document.getElementById('pp').textContent = v.p;
        document.getElementById('pp').classList.add(ok ? 'ok-word' : 'fix-word');
        sfx(ok ? 'good' : 'bad'); sayEn(`${v.b}, ${v.p}`);
        document.getElementById('fb').textContent = ok ? pick(EN_PRAISE) : `${v.b} → ${v.p}`;
        later(() => { i++; i < qs.length ? show() : leResult(results.filter(Boolean).length, qs.length, lePastPlay, review); }, ok ? 1300 : 2600);
      };
      if (typing) {
        const input = document.getElementById('ans'); input.focus();
        const check = () => {
          const val = normEn(input.value); if (!val) return;
          input.disabled = true; document.getElementById('check').disabled = true;
          const ok = val === v.p;
          input.classList.add(ok ? 'ok' : 'bad'); finish(ok);
        };
        document.getElementById('check').onclick = check;
        input.onkeydown = e => { if (e.key === 'Enter' && !input.disabled) check(); };
      } else {
        const btns = [...$app.querySelectorAll('.answer')];
        btns.forEach(b => b.onclick = () => {
          btns.forEach(x => x.disabled = true);
          const ok = opts[+b.dataset.k] === v.p;
          b.classList.add(ok ? 'right' : 'wrong'); if (!ok) btns[opts.indexOf(v.p)].classList.add('right');
          finish(ok);
        });
      }
    }
    show();
  }

  // 4. sentence builder: tap the English words in the right order
  function leBuild() {
    const qs = draw('leBuild', LE_SENTENCES, 8), results = [];
    let i = 0;
    function show() {
      const s = qs[i];
      const end = (s.en.match(/[.?!]$/) || [''])[0];
      const words = s.en.replace(/[.?!]$/, '').split(' ');
      let tiles = shuffle(words.map((w, k) => ({ w, k })));
      if (tiles.every((t, k) => t.k === k)) tiles = tiles.reverse();
      let pos = 0, mistakes = 0;
      h(`<section><div class="panel q-card">
        ${duvDots(results, i, qs.length)}
        <div class="q-ask">סדרו את המילים למשפט באנגלית:</div>
        <div class="he-sentence">${esc(s.he)}</div>
        <div class="built en" id="built"><span class="built-ph">…</span></div>
        <div class="word-tiles en">${tiles.map((t, k) => `<button class="word-tile" data-t="${k}">${esc(t.w)}</button>`).join('')}</div>
        <div class="row center"><button class="btn ghost small" id="hintB">💡 המילה הבאה</button></div>
        <div class="feedback" id="fb"></div>
      </div></section>`);
      const built = document.getElementById('built'), btns = [...$app.querySelectorAll('.word-tile')];
      const place = b => {
        b.disabled = true; b.classList.add('used');
        if (pos === 0) built.innerHTML = '';
        built.insertAdjacentHTML('beforeend', `<span class="built-w">${esc(b.textContent)}</span>`);
        pos++;
        if (pos === words.length) {
          built.insertAdjacentHTML('beforeend', `<span class="built-end">${end}</span>`);
          const ok = mistakes === 0; results.push(mark(qs[i], ok));
          S.stats.leBuilt = (S.stats.leBuilt || 0) + 1; save();
          sfx('good'); confetti(30); sayEn(s.en);
          document.getElementById('fb').textContent = ok ? pick(EN_PRAISE) : 'Done! 👍';
          btns.forEach(x => x.disabled = true);
          later(() => { i++; i < qs.length ? show() : leResult(results.filter(Boolean).length, qs.length, leBuild, []); }, 1900);
        } else sfx('tap');
      };
      btns.forEach(b => b.onclick = () => {
        if (b.textContent !== words[pos]) { // the same word twice counts either way
          mistakes++; sfx('bad'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); return;
        }
        place(b);
      });
      document.getElementById('hintB').onclick = () => {
        const b = btns.find(x => !x.disabled && x.textContent === words[pos]);
        if (b) { mistakes++; place(b); }
      };
    }
    show();
  }

  // 5. reading: an email, an advertisement and a story
  function leReadPlay(k) {
    readPlay(LE_READING[k], (right, total, review) => {
      S.leRead = S.leRead || {}; S.leRead[k] = Math.max(S.leRead[k] || 0, right);
      leResult(right, total, () => leReadPlay(k), review);
    });
  }
  function leReading() {
    const idx = qp('p');
    if (idx !== null && LE_READING[+idx]) return leReadPlay(+idx);
    const done = S.leRead || {};
    h(`<section>
      <div class="panel">
        <h2>📖 הבנת הנקרא</h2>
        <p>כמו במבחן של כיתה ו': סוגים שונים של טקסטים, ושאלות על מה שכתוב ועל מה שמבינים מהטקסט.</p>
      </div>
      ${LE_READING.map((r, k) => `<button class="panel pick-row" data-p="${k}">
        <span class="en pick-title">${esc(r.title)}</span>
        <span class="muted en">${esc(r.type)}</span>
        ${done[k] !== undefined ? `<span class="badge-m">${done[k]}/${r.qs.length}</span>` : ''}
      </button>`).join('')}
    </section>`);
    $app.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { sfx('tap'); location.hash = '#leReading?p=' + b.dataset.p; });
  }

  // ===== Luli's math games: fractions, decimals, negative numbers, equations (docs/luli-math.js) =====
  const luKind = {}; // game id -> chosen kind ('mix' by default)
  const luKindOf = id => luKind[id] || 'mix';
  function luFrac() { luSetup('luFrac'); }
  function luDec() { luSetup('luDec'); }
  function luNeg() { luSetup('luNeg'); }
  function luEq() { luSetup('luEq'); }
  function luSetup(id) {
    const G = LULI_MATH[id], on = luKindOf(id);
    h(`<section class="panel">
      <h2>${G.emoji} ${G.title}</h2>
      <p>10 תרגילים, 4 תשובות לכל תרגיל. נתקעת? יש <b>💡 רמזים</b>, ואחרי כל תשובה רואים את הדרך המלאה. כדאי להצטייד בדף ועיפרון ✏️</p>
      <div class="chips">
        <button class="chip ${on === 'mix' ? 'on' : ''}" data-t="mix">🎲 מעורבב</button>
        ${Object.entries(G.kinds).map(([k, x]) => `<button class="chip ${on === k ? 'on' : ''}" data-t="${k}">${x.label}</button>`).join('')}
      </div>
      <button class="btn" id="go">יאללה, מתחילים! 🚀</button>
    </section>`);
    $app.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { luKind[id] = b.dataset.t; sfx('tap'); luSetup(id); });
    document.getElementById('go').onclick = () => luPlay(id);
  }
  function luPlay(id) {
    const G = LULI_MATH[id], kinds = Object.keys(G.kinds), on = luKindOf(id);
    const qs = [], seen = new Set();
    while (qs.length < 10) {
      const q = G.kinds[on === 'mix' ? kinds[qs.length % kinds.length] : on].make();
      if (!seen.has(q.sig)) { seen.add(q.sig); qs.push(q); }
    }
    const round = on === 'mix' ? shuffle(qs) : qs, results = [], review = [];
    let i = 0, hinted = 0;
    function show() {
      const q = round[i];
      let used = 0;
      h(`<section><div class="panel q-card math-card">
        ${duvDots(results, i, round.length)}
        <div class="q-ask">${G.ask}</div>
        <div class="lu-q" dir="ltr">${q.q}${id === 'luEq' ? '' : ' = <span class="math-ans">?</span>'}</div>
        <button class="btn ghost small" id="hintB">💡 רמז</button>
        <div class="lu-hints" id="hints"></div>
        <div class="lu-opts">${q.opts.map((o, k) => `<button class="answer lu-opt" data-k="${k}">${o.h}</button>`).join('')}</div>
        <div class="feedback" id="fb"></div>
        <div class="why" id="why" hidden></div>
        <button class="btn" id="next" hidden>הבא ⬅️</button>
      </div></section>`);
      const hintB = document.getElementById('hintB');
      hintB.onclick = () => {
        sfx('tap');
        document.getElementById('hints').insertAdjacentHTML('beforeend', `<div class="lu-hint">💡 ${q.hints[used]}</div>`);
        used++;
        if (used < q.hints.length) hintB.textContent = '💡 עוד רמז'; else hintB.remove();
      };
      const btns = [...$app.querySelectorAll('.lu-opt')];
      btns.forEach(b => b.onclick = () => {
        btns.forEach(x => x.disabled = true); hintB.remove();
        const ok = q.opts[+b.dataset.k].k === q.a;
        results.push(ok); if (used) hinted++;
        if (!ok) review.push(q);
        b.classList.add(ok ? 'right' : 'wrong');
        if (!ok) btns[q.opts.findIndex(o => o.k === q.a)].classList.add('right');
        sfx(ok ? 'good' : 'bad');
        document.getElementById('fb').textContent = ok ? pick(['נכון! 👏', 'מעולה! 🎉', 'בול! 🎯', 'יפה מאוד! 🌟']) : 'לא הפעם 🙂 כך פותרים:';
        const why = document.getElementById('why'); why.hidden = false; why.innerHTML = '✏️ ' + q.sol;
        const next = document.getElementById('next'); next.hidden = false; next.focus();
        next.onclick = () => { i++; i < round.length ? show() : luResult(id, results.filter(Boolean).length, round.length, review, hinted); };
      });
    }
    show();
  }
  function luResult(id, right, total, review, hinted) {
    const stars = right >= total * 0.9 ? 3 : right >= total * 0.6 ? 2 : right > 0 ? 1 : 0;
    addStars(right, right, total, hinted ? `רמזים ב-${hinted} תרגילים` : '');
    S.stats.luMathGames = (S.stats.luMathGames || 0) + 1;
    S.stats.luMathRight = (S.stats.luMathRight || 0) + right;
    if (right === total) S.stats.luMathPerfect = (S.stats.luMathPerfect || 0) + 1;
    markPlayed(); save();
    sfx(stars >= 2 ? 'win' : 'good'); if (stars >= 2) confetti();
    const msg = right === total ? 'וואו, מושלם! 🤩' : stars === 3 ? 'מצוין! 🎉' : stars === 2 ? 'כל הכבוד! 👏' : 'ממשיכים להתאמן 💪';
    h(`<section class="panel center">
      <div class="eng-mascot">${LULI_MATH[id].emoji}</div>
      <h1>${msg}</h1>
      <div class="result-stars">${[1, 2, 3].map(k => `<span class="${k <= stars ? '' : 'off'}">⭐</span>`).join('')}</div>
      <p style="font-size:20px">הצלחת <b>${right}</b> מתוך ${total} · קיבלת <b>${right}</b> כוכבים</p>
      ${review.length ? `<div class="label" style="text-align:right">לחזור על:</div><ul class="mistakes lu-review">${review.map(q => `<li><span class="mx" dir="ltr"><b>${q.q}</b></span><div>${q.sol}</div></li>`).join('')}</ul>` : ''}
      <div class="row center" style="margin-top:12px">
        <button class="btn" id="again">🔁 עוד פעם</button>
        <button class="btn ghost" data-go="hebrew">${LULI_ICON} לאיזור של לולי</button>
      </div>
    </section>`);
    document.getElementById('again').onclick = () => luPlay(id); bindGo();
    checkBadges();
  }

  // ===== Daily challenge: each day, 10 game variants per area =====
  // An item: key (what is played, e.g. "tenGrammar:mod"), t (title), route (where "go" opens),
  // screen + chips (where to draw the gold frame), set() (choose the settings before opening).
  const DAILY_SIZE = 10;
  function dailyCatalog(area) {
    const it = (key, t, route, set, chips, screen) => ({ key, t, route, set: set || (() => {}), chips: chips || [], screen: screen || route.split('?')[0] });
    if (area === 'luli') return [
      it('memory:8', 'משחק הזיכרון – 8 זוגות', 'memory', () => { memPairs = 8; }, ['[data-n="8"]']),
      it('memory:16', 'משחק הזיכרון – 16 זוגות', 'memory', () => { memPairs = 16; }, ['[data-n="16"]']),
      it('trivia:word', 'טריוויה – מה פירוש המילה?', 'trivia', () => { trMode = 'word'; }, ['[data-m="word"]']),
      it('trivia:def', 'טריוויה – איזו מילה מתאימה?', 'trivia', () => { trMode = 'def'; }, ['[data-m="def"]']),
      ...['easy', 'medium', 'hard'].map(l => it('wordsearch:' + l, 'תפזורת – ' + { easy: 'קל', medium: 'בינוני', hard: 'קשה' }[l], 'wordsearch', () => { wsLevel = l; }, [`[data-l="${l}"]`])),
      it('flash', 'כרטיסיות', 'flash'),
      ...[['pic', 'תמונה'], ['def', 'הגדרה'], ['opp', 'הפכים'], ['fill', 'השלמה']].map(([k, l]) => it('leVocab:' + k, 'אנגלית – אוצר מילים: ' + l, 'leVocab', () => { leVocabType = k; }, [`[data-t="${k}"]`])),
      ...Object.entries(LE_TOPICS).map(([k, l]) => it('leGrammar:' + k, 'אנגלית – דקדוק: ' + l, 'leGrammar', () => { leTopic = k; }, [`[data-t="${k}"]`])),
      it('lePast:irr', 'אנגלית – Past Simple: פעלים לא רגילים', 'lePast', () => { lePastKind = 'irr'; }, ['[data-k="irr"]']),
      it('lePast:reg', 'אנגלית – Past Simple: פעלים רגילים', 'lePast', () => { lePastKind = 'reg'; }, ['[data-k="reg"]']),
      it('leBuild', 'אנגלית – בונים משפט', 'leBuild'),
      ...LE_READING.map((r, k) => it('leReading:' + k, 'אנגלית – קריאה: ' + r.title, 'leReading?p=' + k, null, [`[data-p="${k}"]`], 'leReading')),
      // math joined on Dec 25; it enters the draw a day later, so that day's list did not change in the middle
      ...(today() >= '2026-12-26' ? Object.entries(LULI_MATH).flatMap(([id, g]) => Object.entries(g.kinds).map(([k, x]) => it(id + ':' + k, g.title + ' – ' + x.label.replace(/^\S+\s/, ''), id, () => { luKind[id] = k; }, [`[data-t="${k}"]`]))) : []),
    ];
    if (area === 'duv') return [
      it('duvSearch', 'תפזורת', 'duvSearch'), it('duvMissing', 'האות החסרה', 'duvMissing'), it('duvWrite', 'כותבים מילה', 'duvWrite'),
      it('duvSentence', 'מי אני?', 'duvSentence'), it('duvSound', 'הצליל הראשון', 'duvSound'),
      ...Object.entries(DUV_MATH).map(([k, l]) => it('duvMath:' + k, 'חשבון – ' + l.replace(/^\S+\s/, ''), 'duvMath', () => { duvMathKind = k; }, [`[data-k="${k}"]`])),
      ...Object.entries(KIDS_EN).map(([k, c]) => it('duvEnglish:' + k, 'אנגלית – ' + c.title.replace(/^\S+\s/, ''), 'duvEnglish', () => { duvEnCat = k; }, [`[data-c="${k}"]`])),
      ...(today() >= '2026-12-26' ? [it('duvStory', 'קוראים סיפור', 'duvStory')] : []), // added on Dec 25, in the draw from the next day
    ];
    if (area === 'eng') return [
      ...['en', 'he'].flatMap(m => EN_LISTS.map(l => it(`engVocab:${m}:${l}`, `אוצר מילים – ${m === 'en' ? 'English ← עברית' : 'עברית ← English'} (${(window.EN_LIST_NAMES || {})[l] || 'רשימה ' + l})`, 'engVocab', () => { enVocabMode = m; enList = String(l); }, [`[data-m="${m}"]`, `[data-list="${l}"]`]))),
      ...EN_LISTS.map(l => it('engSpell:' + l, `איות (${(window.EN_LIST_NAMES || {})[l] || 'רשימה ' + l})`, 'engSpell', () => { enList = String(l); }, [`[data-list="${l}"]`])),
      it('engTense:choose', 'הווה פשוט או מתמשך – בחירה', 'engTense', () => { enTenseMode = 'choose'; }, ['[data-m="choose"]']),
      it('engTense:type', 'הווה פשוט או מתמשך – הקלדה', 'engTense', () => { enTenseMode = 'type'; }, ['[data-m="type"]']),
      it('engSignal', 'מילות זמן', 'engSignal'),
      ...Object.entries(EN_TOPICS8).map(([k, l]) => it('engGrammar8:' + k, "דקדוק כיתה ח' – " + l, 'engGrammar8', () => { engTopic8 = k; }, [`[data-t="${k}"]`])),
      it('engForms:choose', 'V1 · V2 · V3 – בחירה', 'engForms', () => { engFormsMode = 'choose'; }, ['[data-m="choose"]']),
      it('engForms:type', 'V1 · V2 · V3 – הקלדה', 'engForms', () => { engFormsMode = 'type'; }, ['[data-m="type"]']),
      it('engJoin', 'מחברים משפטים', 'engJoin'),
      ...EN_READING.map((r, k) => it('engReading:' + k, 'קריאה: ' + r.title, 'engReading?p=' + k, null, [`[data-p="${k}"]`], 'engReading')),
    ];
    if (area === 'ten') return [
      ...['meaning', 'context', 'spell'].flatMap(m => ['5', '4'].map(l => it(`tenVocab:${m}:${l}`, `אוצר מילים – ${{ meaning: 'מה הפירוש?', context: 'השלמת משפטים', spell: 'כותבים באנגלית' }[m]} (${l} יח"ל)`, 'tenVocab', () => { tenVocabMode = m; tenLevel = l; }, [`[data-m="${m}"]`, `[data-l="${l}"]`]))),
      it('tenVocab:chunks', 'אוצר מילים – ביטויים של 5 יח"ל', 'tenVocab', () => { tenVocabMode = 'chunks'; }, ['[data-m="chunks"]']),
      ...Object.entries(TEN_TOPICS).map(([k, l]) => it('tenGrammar:' + k, 'דקדוק – ' + l, 'tenGrammar', () => { tenTopic = k; }, [`[data-t="${k}"]`])),
      ...TEN_READING.map((r, k) => it('tenReading:' + k, 'הבנת הנקרא – ' + r.title, 'tenReading?p=' + k, null, [`[data-p="${k}"]`], 'tenReading')),
      it('tenLinkers', 'כתיבה – מילות קישור', 'tenWriting?l=1', null, ['#link'], 'tenWriting'),
      ...TEN_LISTENING.map((c, k) => it('tenClip:' + k, 'הבנת הנשמע – ' + c.title, 'tenListening?c=' + k, null, [`[data-c="${k}"]`], 'tenListening')),
      it('tenDict', 'הבנת הנשמע – הכתבה', 'tenListening?d=1', null, ['#dict'], 'tenListening'),
    ];
    return [];
  }
  // which game variant is being played right now (same keys as the catalog)
  function currentDailyKey() {
    const name = (location.hash || '#home').slice(1).split('?')[0];
    const p = qp('p');
    switch (name) {
      case 'memory': return 'memory:' + memPairs;
      case 'trivia': return 'trivia:' + trMode;
      case 'wordsearch': return 'wordsearch:' + wsLevel;
      case 'luFrac': case 'luDec': case 'luNeg': case 'luEq': return name + ':' + luKindOf(name);
      case 'leVocab': return 'leVocab:' + leVocabType;
      case 'leGrammar': return 'leGrammar:' + leTopic;
      case 'lePast': return 'lePast:' + lePastKind;
      case 'leReading': return 'leReading:' + p;
      case 'duvEnglish': return 'duvEnglish:' + duvEnCat;
      case 'duvMath': return 'duvMath:' + duvMathKind;
      case 'engVocab': return `engVocab:${enVocabMode}:${enList}`;
      case 'engSpell': return 'engSpell:' + enList;
      case 'engTense': return 'engTense:' + enTenseMode;
      case 'engGrammar8': return 'engGrammar8:' + engTopic8;
      case 'engForms': return 'engForms:' + engFormsMode;
      case 'engReading': return 'engReading:' + p;
      case 'tenVocab': return tenVocabMode === 'chunks' ? 'tenVocab:chunks' : `tenVocab:${tenVocabMode}:${tenLevel}`;
      case 'tenGrammar': return 'tenGrammar:' + tenTopic;
      case 'tenReading': return 'tenReading:' + p;
      case 'tenWriting': return qp('l') ? 'tenLinkers' : null;
      case 'tenListening': return qp('d') ? 'tenDict' : 'tenClip:' + qp('c');
      default: return name;
    }
  }
  // a small seeded random generator, so a player gets the same 10 games on every device
  function seeded(seedText) {
    let x = hash(seedText) >>> 0 || 1;
    return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  }
  function dailyState() {
    const d = today();
    if (!S.daily || S.daily.date !== d) S.daily = { date: d, areas: {} };
    return S.daily;
  }
  // today's items of an area, in a fixed order
  function dailyItems(area) {
    const all = dailyCatalog(area), byKey = new Map(all.map(x => [x.key, x]));
    return dailyKeys(area, all.map(x => x.key)).map(k => byKey.get(k));
  }
  // From Dec 29 the games of yesterday (and, less strictly, of the day before) wait, so the same small topic does not
  // come up two days in a row. Every day's list follows from the days before it, so all devices still get the same list.
  const DAILY_ROTATE = '2026-12-29';
  // added on Dec 28; they enter the draw a day later, so that day's list did not change in the middle
  const DAILY_NEW = k => /^duvEnglish:(numbers|home|body|outside)$/.test(k) || /^(le|eng)Reading:[3-9]/.test(k) || /^tenReading:[4-9]/.test(k);
  const dailyCache = {};
  function dailyKeys(area, keys) {
    const now = today(), id = area + '|' + now;
    if (dailyCache[id]) return dailyCache[id];
    const roll = (day, list, wait) => {
      const rnd = seeded(day + '|' + (TOKEN || 'local') + '|' + area);
      return list.map(k => ({ k, r: rnd() + (wait ? wait(k) : 0) })).sort((a, b) => a.r - b.r).slice(0, DAILY_SIZE).map(o => o.k);
    };
    const old = keys.filter(k => !DAILY_NEW(k));
    if (now < DAILY_ROTATE) return dailyCache[id] = roll(now, old);
    const [y, mo, d] = DAILY_ROTATE.split('-').map(Number);
    let before = [], last = roll('2026-12-28', old);
    for (let k = 0; k < 3000; k++) {
      const t = new Date(y, mo - 1, d + k), day = t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate());
      const list = roll(day, keys, x => last.includes(x) ? 2 : before.includes(x) ? 1 : 0);
      before = last; last = list;
      if (day >= now) break;
    }
    return dailyCache[id] = last;
  }
  const dailyDone = area => (dailyState().areas[area] || []);
  function dailyComplete() {
    const name = (location.hash || '#home').slice(1).split('?')[0];
    const area = areaOf(name), key = currentDailyKey();
    if (!key) return null;
    const items = dailyItems(area);
    if (!items.some(x => x.key === key)) return null;
    const st = dailyState(), done = st.areas[area] || (st.areas[area] = []);
    if (done.includes(key)) return null;
    done.push(key);
    pendingRibbon = { n: done.length, total: items.length };
    if (done.length === items.length) {
      S.stats.dailyDays = (S.stats.dailyDays || 0) + 1;
      later0(() => { addBonusStars(10, area, 'dailyBonus'); sfx('badge'); confetti(); toast('🏆 סיימת את כל האתגר היומי! +10 כוכבים'); checkBadges(); }, 1500);
    } else later0(() => toast(`🎯 אתגר יומי: ${done.length}/${items.length}`), 1200);
    return key;
  }
  let pendingRibbon = null;

  // the banner at the top of an area's main screen
  function dailyBanner(area) {
    const items = dailyItems(area);
    if (!items.length) return '';
    const done = dailyDone(area);
    const n = items.filter(x => done.includes(x.key)).length;
    const all = n === items.length;
    const open = !(S.dailyFolded || {})[area];
    const plan = area === 'luli' ? planToday() : null;
    const planN = plan ? plan.ids.filter(id => (S.plan || {})[id]).length : 0;
    return `<details class="panel daily-banner ${all ? 'complete' : ''}" id="dailyBox" ${open ? 'open' : ''}>
      <summary class="daily-head">
        <span class="daily-title">🎯 האתגר היומי <small>${open ? '▲' : '▼'}</small></span>
        <span>${plan ? `<span class="daily-count plan-count">📚 ${planN}/${plan.ids.length}</span> ` : ''}<span class="daily-count">${n}/${items.length}</span></span>
      </summary>
      ${plan ? planBoxHtml(plan) : ''}
      <div class="progress small"><div style="width:${Math.round(n * 100 / items.length)}%"></div></div>
      ${all ? '<div class="daily-all">🏆 כל הכבוד! סיימת את כל המשחקים של היום</div>' : ''}
      <div class="daily-items">${items.map((x, k) => `<button class="daily-item ${done.includes(x.key) ? 'done' : ''}" data-daily="${k}">${done.includes(x.key) ? '✅' : '⬜'} ${esc(x.t)}</button>`).join('')}</div>
    </details>`;
  }
  function bindDailyBanner(area) {
    const box = document.getElementById('dailyBox');
    if (box) box.addEventListener('toggle', () => {
      S.dailyFolded = S.dailyFolded || {}; S.dailyFolded[area] = !box.open; save();
      const s = box.querySelector('.daily-title small'); if (s) s.textContent = box.open ? '▲' : '▼';
    });
    if (area === 'luli') bindPlanBox();
    const items = dailyItems(area);
    $app.querySelectorAll('[data-daily]').forEach(b => b.onclick = () => {
      const x = items[+b.dataset.daily];
      sfx('tap'); x.set();
      const target = '#' + x.route;
      if (location.hash === target) route(); else location.hash = target;
    });
  }
  // gold frames: tiles of an area (or of Luli's English) and chips / rows of a game's setup screen
  function decorateDaily() {
    const name = (location.hash || '#home').slice(1).split('?')[0];
    const area = areaOf(name);
    if (name === 'home' || name === 'badges' || name === 'settings' || name === 'stars' || name === 'progress') return;
    const items = dailyItems(area), done = dailyDone(area);
    if (!items.length) return;
    const base = x => x.route.split('?')[0];
    // game tiles
    $app.querySelectorAll('.game-tile[data-go]').forEach(tile => {
      const go = tile.dataset.go;
      const mine = items.filter(x => base(x) === go || (go === 'leEnglish' && base(x).startsWith('le')));
      if (!mine.length) return;
      const n = mine.filter(x => done.includes(x.key)).length;
      tile.classList.add('daily'); if (n === mine.length) tile.classList.add('daily-done');
      tile.insertAdjacentHTML('beforeend', `<span class="daily-tag">🎯 ${n}/${mine.length}</span>`);
    });
    // chips and rows on this game's own screen (only when no question is showing)
    if (!$app.querySelector('.q-card, .ws-grid, .read-layout, .duv-card, .en-cards') || $app.querySelector('.en-cards')) {
      items.filter(x => x.screen === name && x.chips.length).forEach(x => {
        x.chips.forEach(sel => $app.querySelectorAll(sel).forEach(el => {
          el.classList.add('daily');
          if (done.includes(x.key)) el.classList.add('daily-done');
        }));
      });
    }
    // the ribbon on the result screen right after a challenge game was finished
    if (pendingRibbon && $app.querySelector('.result-stars')) {
      const r = pendingRibbon; pendingRibbon = null;
      $app.firstElementChild.insertAdjacentHTML('afterbegin', `<div class="daily-ribbon">🎯 המשחק הזה היה חלק מהאתגר היומי – בוצע! (${r.n}/${r.total})</div>`);
    }
  }

  // ===== Luli's study plan (docs/luli-plan.js): tasks inside her daily challenge =====
  const PLAN = window.LULI_PLAN || null;
  const PLAN_ITEMS = PLAN ? [...PLAN.tasks.map(([id, t]) => ({ id, t, test: false })), ...PLAN.tests.map(([id, t]) => ({ id, t, test: true }))] : [];
  const planItem = id => PLAN_ITEMS.find(x => x.id === id) || { id, t: id, test: false };
  const isLuli = () => ((S.me && S.me.name) || S.name || '').includes('לולי');
  function addDays(date, n) { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  const shortDate = d => +d.slice(8) + '/' + +d.slice(5, 7);
  // the plan day by day. Past days use the real marks (done: id -> date). Today and later days are a
  // forecast that assumes every item shown gets done on its day. The draw of a day depends only on the
  // date and on what was done before that day, so every device (and Dad's table) gets the same list.
  function planSchedule(done) {
    if (!PLAN) return [];
    const now = today(), sim = Object.assign({}, done);
    const before = (id, date) => !!sim[id] && sim[id] < date;
    const tasks = PLAN.tasks.map(x => x[0]), tests = PLAN.tests.map(x => x[0]);
    const total = PLAN.days + tests.length, out = [];
    let prev = [];
    for (let d = 0; d < 400; d++) {
      const date = addDays(PLAN.start, d);
      const remT = tasks.filter(id => !before(id, date)), remX = tests.filter(id => !before(id, date));
      // after the last planned day, keep going only up to today and only while something is left
      if (d >= total && (date > now || !(remT.length + remX.length))) break;
      let ids;
      if (d < PLAN.days) {
        const pinned = PLAN.pinned || {};
        const n = Math.min(remT.length, Math.max(3, Math.ceil(remT.length / (PLAN.days - d))));
        const fixed = remT.filter(id => pinned[id] === date);
        // tasks with a later fixed day are not drawn before it
        const pool = remT.filter(id => !fixed.includes(id) && !(pinned[id] && pinned[id] > date));
        // from Dec 24 every task has its own random number for the day, so marking one task ahead of time
        // moves the other days as little as possible (earlier days keep the draw Luli already saw)
        const dayRnd = seeded('luliPlan|' + date);
        const own = id => { const r = seeded('luliPlan|' + date + '|' + id); for (let k = 0; k < 8; k++) r(); return r(); };
        const rnd = id => date < '2026-12-24' ? dayRnd() : own(id);
        // tasks shown yesterday (and not done) wait for another day when possible
        ids = [...fixed, ...pool.map(id => ({ id, r: rnd(id) + (prev.includes(id) ? 1 : 0) })).sort((a, b) => a.r - b.r).slice(0, Math.max(0, n - fixed.length)).map(o => o.id)];
      } else {
        // test days: what is left from the practice days, plus the next test (after the end: everything left)
        ids = [...remT, ...remX.slice(0, d >= total ? remX.length : 1)];
      }
      out.push({ day: d + 1, date, test: d >= PLAN.days, extra: d >= total, ids });
      prev = ids;
      if (date >= now) ids.forEach(id => { if (!sim[id]) sim[id] = date; });
    }
    return out;
  }
  const planToday = () => (isLuli() && PLAN ? planSchedule(S.plan || {}).find(x => x.date === today() && x.ids.length) : null) || null;
  function planBoxHtml(day) {
    const done = S.plan || {}, n = day.ids.filter(id => done[id]).length;
    const total = PLAN.days + PLAN.tests.length;
    return `<div class="plan-box ${n === day.ids.length ? 'complete' : ''}">
      <div class="plan-head"><span>📚 ${day.test ? 'יום מבחן' : 'המשימות של היום'} <small>יום ${day.extra ? 'נוסף' : day.day + ' מתוך ' + total}</small></span><b>${n}/${day.ids.length}</b></div>
      ${n === day.ids.length ? '<div class="daily-all">🌟 סיימת את כל המשימות של היום!</div>' : ''}
      ${day.ids.map(id => { const x = planItem(id); return `<div class="plan-item ${done[id] ? 'done' : ''} ${x.test ? 'test' : ''}">
        <span>${done[id] ? '✅' : x.test ? '📝' : '📘'} ${esc(x.t)}</span>
        ${done[id] ? '<small>בוצע</small>' : `<button class="btn small plan-done" data-plan="${id}">✔ סיימתי</button>`}</div>`; }).join('')}
      <a class="plan-link" href="#luliPlan">📋 כל התוכנית – אפשר לסמן גם משימות מימים אחרים</a>
    </div>`;
  }
  function bindPlanBox() {
    $app.querySelectorAll('[data-plan]').forEach(b => b.onclick = () => {
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'בטוח? לחצי שוב ✔'; b.classList.add('sure'); sfx('tap'); return; }
      markPlan(b.dataset.plan);
    });
  }
  function markPlan(id) {
    S.plan = S.plan || {};
    if (S.plan[id]) return;
    const d = today(), x = planItem(id), n = x.test ? PLAN.starsTest : PLAN.starsTask;
    S.plan[id] = d;
    S.stars += n; updateStars();
    if (ONLINE) {
      S.outbox = S.outbox || [];
      S.outbox.push({ id: uid(), type: 'task', time: Date.now(), area: 'luli', game: 'luliPlan', stars: n, note: `task:${id}@${d} | ${x.t}` });
      later0(syncNow, 200);
    }
    save();
    const day = planToday(), all = day && day.ids.includes(id) && day.ids.every(k => S.plan[k]);
    sfx(all ? 'badge' : 'good'); confetti(all ? 120 : 40);
    toast(all ? `🏆 סיימת את כל המשימות של היום! +${n} כוכבים` : `✅ כל הכבוד! +${n} כוכבים`);
    const y = scrollY;
    route();
    if (location.hash === '#luliPlan') scrollTo(0, y); // stay at the same place in the table
  }
  // the table: Luli sees her own marks; parents load Luli's marks from the server
  function luliPlan() {
    if (!PLAN) { h('<section><div class="panel">אין תוכנית</div></section>'); return; }
    if (isLuli() || !ONLINE) { planTable(S.plan || {}, 'לולי'); return; }
    h(`<section><div class="panel center"><div class="eng-mascot">📋</div><h2>טוען את התוכנית של לולי...</h2></div></section>`);
    api('progress', TOKEN).then(r => {
      if (location.hash !== '#luliPlan') return;
      const p = (r.people || []).find(x => (x.name || '').includes('לולי'));
      if (!p) { h(`<section><div class="panel center"><h2>😕 אין גישה</h2><p>רק לולי וההורים יכולים לראות את התוכנית.</p></div></section>`); return; }
      if (!p.tasks) { h(`<section><div class="panel center"><h2>צריך לעדכן את השרת</h2><p>כדי לראות כאן את הסימונים של לולי צריך לעדכן את Code.gs לגרסה 3.</p></div></section>`); return; }
      planTable(p.tasks, p.name);
    }).catch(e => h(`<section><div class="panel center"><h2>😕 לא הצלחתי לטעון</h2><p>${esc(e.message)}</p></div></section>`));
  }
  function planTable(done, name) {
    const sched = planSchedule(done), now = today();
    const doneT = PLAN.tasks.filter(x => done[x[0]]).length, doneX = PLAN.tests.filter(x => done[x[0]]).length;
    const canMark = isLuli(); // Luli can mark any open task here: missed on a past day, today's, or of a later day
    const left = PLAN_ITEMS.filter(x => !done[x.id]);
    const pctT = Math.round(doneT * 100 / PLAN.tasks.length);
    h(`<section>
      <div class="panel">
        <h2>📋 התוכנית של ${esc(name)}</h2>
        <p class="muted">${PLAN.days} ימי תרגול מ-${shortDate(PLAN.start)} ועוד ${PLAN.tests.length} ימי מבחן. משימה שלא סומנה חוזרת להגרלה ביום אחר.</p>
        <div class="stats">
          <div class="stat"><b>${doneT}/${PLAN.tasks.length}</b>משימות</div>
          <div class="stat"><b>${doneX}/${PLAN.tests.length}</b>מבחנים</div>
          <div class="stat"><b>${left.length}</b>נשארו</div>
        </div>
        <div class="progress"><div style="width:${pctT}%"></div></div>
        <p class="plan-legend">✅ בוצע · ↪️ בוצע ביום אחר · ❌ לא בוצע (חוזר להגרלה) · ⬜ היום · ⏩ בוצע מראש / בנוסף · 🔹 תחזית (יכולה להשתנות)</p>
        ${canMark && left.length ? '<p class="plan-tip">💡 אפשר לסמן כאן גם משימות שפספסת וגם משימות של הימים הבאים!</p>' : ''}
      </div>
      <div class="panel plan-table-wrap"><table class="plan-table">
        <tr><th>יום</th><th>תאריך</th><th>משימות</th><th>בוצע</th></tr>
        ${sched.map(d => {
          const when = d.date < now ? 'past' : d.date === now ? 'now' : 'future';
          const extra = PLAN_ITEMS.filter(x => done[x.id] === d.date && !d.ids.includes(x.id)); // done this day, but not from its list
          const cells = d.ids.map(id => {
            const x = planItem(id), dd = done[id];
            const mark = dd === d.date ? '✅' : dd && dd > d.date ? '↪️' : dd ? '✅' : when === 'past' ? '❌' : when === 'now' ? '⬜' : '🔹';
            return `<div class="plan-cell ${x.test ? 'test' : ''}"><span>${mark} ${esc(x.t)}${dd && dd !== d.date ? ` <small>(${shortDate(dd)})</small>` : ''}</span>${canMark && !dd ? `<button class="btn small plan-done" data-plan="${id}">✔ סיימתי</button>` : ''}</div>`;
          }).join('') + extra.map(x => `<div class="plan-cell ${x.test ? 'test' : ''}"><span>⏩ ${esc(x.t)}</span></div>`).join('');
          const n = d.ids.filter(id => done[id] === d.date).length;
          return `<tr class="${when} ${d.test ? 'test-day' : ''}"><td>${d.extra ? '+' : d.day}${d.test ? ' 📝' : ''}</td><td>${shortDate(d.date)}${when === 'now' ? '<br> <b>היום</b>' : ''}</td><td>${cells || '🎉 יום חופשי'}</td><td>${when === 'future' ? '' : n + '/' + d.ids.length + (extra.length ? ' +' + extra.length : '')}</td></tr>`;
        }).join('')}
      </table></div>
      ${left.length ? `<div class="panel"><h3>עוד לא בוצעו (${left.length})</h3><ul class="plan-left">${left.map(x => `<li>${x.test ? '📝' : '📘'} ${esc(x.t)}</li>`).join('')}</ul></div>` : '<div class="panel center"><h2>🏆 כל התוכנית בוצעה!</h2></div>'}
    </section>`);
    if (canMark) bindPlanBox();
  }

  // ===== Achievements =====
  function badges() {
    const st = S.stats;
    h(`<section>
      <div class="panel">
        <h2>🏆 ההישגים שלי</h2>
        <div class="stats">
          <div class="stat"><b>${S.stars}</b>כוכבים</div>
          <div class="stat"><b>${masteredCount()}</b>מילים שלטתי</div>
          <div class="stat"><b>${st.games}</b>משחקים</div>
          <div class="stat"><b>${st.bestStreak}</b>שיא רצף</div>
          <div class="stat"><b>${dayStreak()}</b>ימים ברצף</div>
        </div>
      </div>
      <div class="badges">${BADGES.map(b => {
        const has = S.badges.includes(b.id);
        const cur = Math.min(b.v(), b.goal);
        const bar = !has && b.goal > 1 ? `<div class="progress small"><div style="width:${Math.round(cur * 100 / b.goal)}%"></div></div><small>${cur}/${b.goal}</small>` : '';
        return `<div class="badge ${has ? '' : 'locked'}"><span class="e">${b.e}</span><b>${b.t}</b><small>${b.d}</small>${bar}</div>`;
      }).join('')}</div>
    </section>`);
  }

  // ===== Settings =====
  function settings() {
    h(`<section class="panel">
      <h2>⚙️ הגדרות</h2>
      <label class="field">איך קוראים לך?<input type="text" id="nm" maxlength="20" value="${esc(S.name)}" placeholder="השם שלי"></label>
      <label class="switch"><input type="checkbox" id="snd" ${S.sound ? 'checked' : ''}> 🔊 צלילים</label>
      <div class="row" style="margin-top:10px">
        <button class="btn green" id="sv">שמירה</button>
        <button class="btn ghost small" id="install" hidden>📲 התקנת האפליקציה</button>
      </div>
      <hr style="margin:22px 0;border:0;border-top:2px dashed #e5e7eb">
      ${ONLINE
        ? `<p>🔗 מחובר כ<b>${esc(S.me ? S.me.name : '...')}</b>. הכוכבים והמשחקים נשמרים גם אצל ההורים.${(S.outbox || []).length ? ` (${S.outbox.length} משחקים מחכים לחיבור לאינטרנט)` : ''}</p>`
        : `<p class="muted">ההתקדמות נשמרת במכשיר הזה בלבד. כדי שההורים יראו אותה ושאפשר יהיה לשלוח כוכבים, פותחים את האפליקציה מהקישור האישי.</p>`}
      ${profileSwitcher()}
      <button class="btn ghost small" id="reset">🗑️ איפוס ההתקדמות במכשיר</button>
    </section>`);
    $app.querySelectorAll('[data-prof]').forEach(b => b.onclick = () => {
      ls.set(CUR, b.dataset.prof); location.hash = '#home'; location.reload();
    });
    const ib = document.getElementById('install');
    if (deferredInstall) { ib.hidden = false; ib.onclick = async () => { deferredInstall.prompt(); deferredInstall = null; ib.hidden = true; }; }
    document.getElementById('sv').onclick = () => {
      S.name = document.getElementById('nm').value.trim(); S.sound = document.getElementById('snd').checked;
      save(); sfx('good'); toast('נשמר! 👍'); location.hash = '#home';
    };
    document.getElementById('reset').onclick = () => {
      if (!confirm(ONLINE ? 'למחוק את ההתקדמות וההישגים במכשיר הזה? הכוכבים וההיסטוריה אצל ההורים נשארים.' : 'למחוק את כל הכוכבים, ההתקדמות וההישגים? אי אפשר לבטל את זה.')) return;
      // with a personal link the stars live on the server, so they (and unsent games) are kept
      const keep = ONLINE ? { name: S.name, sound: S.sound, stars: S.stars, outbox: S.outbox, me: S.me, people: S.people, imported: true } : { name: S.name, sound: S.sound };
      S = Object.assign(JSON.parse(JSON.stringify(DEFAULT)), keep); save(); updateStars(); toast('ההתקדמות אופסה');
    };
  }
  // players who opened their personal link on this device
  function profileSwitcher() {
    let profiles = {};
    try { profiles = JSON.parse(ls.get(PROFILES) || '{}'); } catch (e) { /* ignore */ }
    const others = Object.entries(profiles).filter(([t]) => t !== TOKEN);
    if (!others.length) return '';
    return `<div class="label">החלפת שחקן במכשיר הזה:</div>
      <div class="chips">${others.map(([t, n]) => `<button class="chip" data-prof="${esc(t)}">👤 ${esc(n)}</button>`).join('')}</div>`;
  }

  // ---------- install (PWA) ----------
  let deferredInstall = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // test hook
  window.WordGames = { draw, mark, dailyKeys, dailyCatalog, WORDS, state: () => S, tooClose, dailyItems: a => dailyItems(a).map(x => x.key), planSchedule };

  document.getElementById('starsPill').onclick = () => { sfx('tap'); location.hash = '#stars'; };
  updateStars();
  route();
  helloNow();
})();
