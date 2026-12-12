'use strict';
/* Pages & Pages – PWA. Tüm veri telefonda (IndexedDB) saklanır. */
pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js';

/* ---------- yardımcılar ---------- */
const $ = s => document.querySelector(s);
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const k in (props || {})) {
    if (k === 'class') e.className = props[k];
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), props[k]);
    else e.setAttribute(k, props[k]);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
const ICON = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  mark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  marks: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  zin: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M11 8v6M8 11h6"/>',
  zout: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M8 11h6"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
  flame: '<path d="M12 12c2-2.96 0-7-1-8 0 3.04-1.77 4.74-3 6-1.23 1.26-2 3.24-2 5a6 6 0 1012 0c0-1.53-1.06-3.94-2-5-1.79 3-2.79 3-4 2z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.innerHTML = ICON[name];
  return s;
}
function setIcon(el, name) { el.textContent = ''; el.append(icon(name)); }
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const tick = () => new Promise(r => setTimeout(r, 0));

function fmtDur(sec) {
  sec = Math.round(sec);
  if (sec < 60) return sec + ' sn';
  const m = Math.floor(sec / 60);
  if (m < 60) return m + ' dk';
  return Math.floor(m / 60) + ' sa ' + (m % 60) + ' dk';
}
function fmtClock(ms) {
  const s = Math.floor(ms / 1000), hh = Math.floor(s / 3600), mm = Math.floor(s % 3600 / 60), ss = s % 60;
  const p = n => String(n).padStart(2, '0');
  return (hh ? hh + ':' : '') + p(mm) + ':' + p(ss);
}
function fmtAgo(t) {
  if (!t) return 'Henüz okunmadı';
  const d0 = new Date(); d0.setHours(0, 0, 0, 0);
  const days = Math.round((d0 - new Date(new Date(t).setHours(0, 0, 0, 0))) / 864e5);
  if (days <= 0) return 'Bugün';
  if (days === 1) return 'Dün';
  if (days < 7) return days + ' gün önce';
  return new Date(t).toLocaleDateString('tr-TR');
}
let toastT;
function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms);
}
function loading(msg) { $('#loadingText').textContent = msg || ''; $('#loading').hidden = !msg; }

/* iOS uyarı kutusu (2 düğme) ya da eylem sayfası (3+ düğme, giriş yok) */
function modal({ title, text, input, buttons }) {
  return new Promise(res => {
    const btns = buttons || [{ id: 'ok', label: 'Tamam', primary: true }];
    const ov = h('div', { class: 'overlay' });
    let inp = null;
    const done = (id) => { ov.style.transition = 'opacity .2s'; ov.style.opacity = '0'; setTimeout(() => ov.remove(), 200); res({ id, value: inp ? inp.value : null }); };
    if (!input && btns.length >= 3) {
      ov.classList.add('sheetmode');
      const cancel = btns.find(b => b.id === 'cancel');
      const grp = h('div', { class: 'grp' });
      if (title || text) grp.append(h('div', { class: 'hd' }, [title, text].filter(Boolean).join('\n')));
      btns.filter(b => b !== cancel).forEach(b => grp.append(h('button', { class: b.danger ? 'd' : '', onclick: () => done(b.id) }, b.label)));
      const box = h('div', { class: 'asheet' }, grp);
      if (cancel) box.append(h('button', { class: 'cancel', onclick: () => done('cancel') }, cancel.label));
      ov.append(box);
    } else {
      const box = h('div', { class: 'alert' });
      const body = h('div', { class: 'abody' });
      if (title) body.append(h('h3', {}, title));
      if (text) body.append(h('p', {}, text));
      if (input) { inp = h('input', Object.assign({ autocomplete: 'off' }, input)); body.append(inp); }
      box.append(body);
      const row = h('div', { class: 'abtns' + (btns.length > 2 ? ' col' : '') });
      btns.forEach(b => row.append(h('button', { class: (b.primary ? 'p ' : '') + (b.danger ? 'd' : ''), onclick: () => done(b.id) }, b.label)));
      box.append(row); ov.append(box);
    }
    ov.addEventListener('click', e => { if (e.target === ov && !input) done('cancel'); });
    document.body.append(ov);
    if (inp) setTimeout(() => inp.focus(), 80);
  });
}
/* iOS gibi sağdan giren sayfa: büyük başlık, kaydırınca cam çubukta küçük başlık */
function sheet(title, onClose) {
  const el = h('div', { class: 'sheet' });
  const back = h('button', { class: 'navback', 'aria-label': 'Geri' });
  const bi = h('span'); setIcon(bi, 'back'); back.append(bi, 'Geri');
  const nav = h('header', { class: 'nav' }, back, h('span', { class: 'navtitle' }, title), h('span', { style: 'width:70px' }));
  const scroll = h('div', { class: 'body' });
  const body = h('div');
  scroll.append(h('h1', { class: 'ltitle' }, title), body);
  scroll.addEventListener('scroll', () => nav.classList.toggle('solid', scroll.scrollTop > 28), { passive: true });
  const close = () => { el.classList.add('out'); setTimeout(() => { el.remove(); if (onClose) onClose(); }, 280); };
  back.addEventListener('click', close);
  el.append(scroll, nav); document.body.append(el);
  return { el, body, close };
}

/* ---------- veritabanı ---------- */
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('kitap-okuyucu', 2);
      r.onupgradeneeded = () => {
        const d = r.result, has = n => d.objectStoreNames.contains(n);
        if (!has('books')) d.createObjectStore('books', { keyPath: 'id' });
        if (!has('files')) d.createObjectStore('files', { keyPath: 'id' });
        if (!has('bookmarks')) d.createObjectStore('bookmarks', { keyPath: 'id', autoIncrement: true }).createIndex('bookId', 'bookId');
        if (!has('sessions')) d.createObjectStore('sessions', { keyPath: 'id', autoIncrement: true }).createIndex('bookId', 'bookId');
        if (!has('cache')) d.createObjectStore('cache', { keyPath: 'k' });
        if (!has('vocab')) d.createObjectStore('vocab', { keyPath: 'id' });
      };
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  req(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(store, mode);
      const rq = fn(t.objectStore(store));
      t.oncomplete = () => res(rq && rq.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  },
  get(s, k) { return this.req(s, 'readonly', o => o.get(k)); },
  put(s, v) { return this.req(s, 'readwrite', o => o.put(v)); },
  del(s, k) { return this.req(s, 'readwrite', o => o.delete(k)); },
  all(s) { return this.req(s, 'readonly', o => o.getAll()); },
  byBook(s, id) { return this.req(s, 'readonly', o => o.index('bookId').getAll(id)); },
};

/* ---------- durum ---------- */
const S = {
  books: [], cur: null, pdf: null, n: 0,
  sizes: [], tops: [], hs: [], ws: [], pageEls: [],
  zoom: lsGet('zoom', 1), pos: 0, atEnd: false,
  texts: null, wc: null, textsDone: false, textP: null, textProg: 0,
  bookmarks: [], askedEnd: false, token: 0,
};
const rendered = new Map();
let IO = null;

function applyTheme() {
  document.documentElement.dataset.theme = lsGet('theme', 'mavi');
}

/* ---------- KİTAPLIK ---------- */
async function loadBooks() { S.books = await DB.all('books'); }
function activeBooks() {
  return S.books.filter(b => !b.deletedAt).sort((a, b) => (b.lastRead || b.addedAt) - (a.lastRead || a.addedAt));
}
function pct(b) { return Math.round((b.finished ? 1 : (b.progress || 0)) * 100); }

/* hız / kalan süre */
S.sessions = []; S.libQuery = ''; S.bbox = []; S.fit = null; S.wpm = null;
const trLower = s => s.toLocaleLowerCase('tr');
function wpmOf(arr) {
  const a = arr.filter(s => s.words > 0 && s.seconds > 0);
  const w = a.reduce((x, s) => x + s.words, 0), t = a.reduce((x, s) => x + s.seconds, 0);
  return t ? w / (t / 60) : null;
}
function wpmFor(bookId) { return wpmOf(S.sessions.filter(s => s.bookId === bookId)) || wpmOf(S.sessions); }
function remainingSec(wc, pos, wpm) {
  if (!wc || !wpm) return null;
  const words = wordsBetween(wc, pos, wc.length);
  return words > 0 ? words / wpm * 60 : null;
}
async function loadSessions() { S.sessions = await DB.all('sessions'); S.wpm = S.cur ? wpmFor(S.cur.id) : null; }

/* günlük hedef / seri */
const dayKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
let DAILY = lsGet('daily', {});
let dailyDirty = false;
function today() { const k = dayKey(); return DAILY[k] || (DAILY[k] = { sec: 0, pg: 0 }); }
function saveDaily() {
  if (!dailyDirty) return;
  const keys = Object.keys(DAILY).sort();
  while (keys.length > 3000) delete DAILY[keys.shift()];
  lsSet('daily', DAILY); dailyDirty = false;
}
/* ---- seri, başarılar, günlük hedef (isteğe bağlı) ---- */
const MILESTONES = [1, 3, 5, 30, 100, 200, 300];
const dayHas = d => ((DAILY[dayKey(d)] || {}).sec || 0) >= 60;
function weekKey(d) { const m = new Date(d); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return dayKey(m); }
/* Seri: günde en az 1 dk okunan ardışık günler. Haftada bir gün atlama (dondurma) seriyi bozmaz. */
function calcStreak() {
  const keys = Object.keys(DAILY).filter(k => DAILY[k].sec >= 60).sort();
  const used = {};
  if (!keys.length) return { n: 0, used };
  const first = keys[0], d = new Date();
  let n = 0;
  if (!dayHas(d)) d.setDate(d.getDate() - 1);          // bugün henüz okunmadıysa dünden say
  while (dayKey(d) >= first) {
    if (dayHas(d)) n++;
    else { const wk = weekKey(d); if (!used[wk]) used[wk] = true; else break; }
    d.setDate(d.getDate() - 1);
  }
  return { n, used };
}
const getGoal = () => {
  const g = lsGet('goal', null);
  return g && g.on === true ? g : { type: (g && g.type) || 'sure', value: (g && g.value) || 30, on: false };
};
const getAch = () => lsGet('ach', { earned: {}, pending: [] });
function checkAchievements() {
  const { n } = calcStreak();
  if (n > lsGet('bestStreak', 0)) lsSet('bestStreak', n);
  const A = getAch(); let ch = false;
  for (const m of MILESTONES) if (n >= m && !A.earned[m]) { A.earned[m] = Date.now(); A.pending.push(m); ch = true; }
  if (ch) lsSet('ach', A);
  return n;
}
async function setGoalValue(type) {
  const def = type === 'sure' ? 30 : 20;
  const r = await modal({ title: type === 'sure' ? 'Günde kaç dakika?' : 'Günde kaç sayfa?', input: { type: 'number', inputmode: 'numeric', min: '1', value: String(def) },
    buttons: [{ id: 'ok', label: 'Kaydet', primary: true }, { id: 'cancel', label: 'Vazgeç' }] });
  const v = parseInt(r.value, 10);
  if (r.id !== 'ok' || !(v >= 1)) return false;
  lsSet('goal', { type, value: clamp(v, 1, 2000), on: true }); renderGoal(); return true;
}
async function openGoalMenu() {
  const g = getGoal();
  const pickType = async () => {
    const r = await modal({ title: 'Günlük hedef', text: 'Hedefini nasıl koyalım?', buttons: [
      { id: 'sure', label: 'Süre hedefi (dakika)' }, { id: 'sayfa', label: 'Sayfa hedefi' }, { id: 'cancel', label: 'Vazgeç' }] });
    if (r.id === 'sure' || r.id === 'sayfa') await setGoalValue(r.id);
  };
  if (!g.on) { await pickType(); return; }
  const r = await modal({ title: 'Günlük hedef', text: 'Şu an: günde ' + g.value + (g.type === 'sure' ? ' dakika' : ' sayfa'), buttons: [
    { id: 'chg', label: 'Hedefi değiştir' }, { id: 'off', label: 'Hedefi kapat', danger: true }, { id: 'cancel', label: 'Vazgeç' }] });
  if (r.id === 'chg') await pickType();
  if (r.id === 'off') { lsSet('goal', Object.assign({}, g, { on: false })); renderGoal(); toast('Günlük hedef kapatıldı', 1500); }
}
function renderGoal() {
  const box = $('#goalStrip');
  if (!activeBooks().length) { box.hidden = true; return; }
  const st = calcStreak(), n = st.n, best = Math.max(lsGet('bestStreak', 0), n);
  const A = getAch(), nextM = MILESTONES.find(m => m > n), prevM = [0].concat(MILESTONES).filter(m => m <= n).pop();
  box.textContent = '';
  const flame = icon('flame');
  const top = h('button', { class: 'sstop', onclick: showAchievementsPage, 'aria-label': 'Başarılar' },
    h('div', { class: 'ss1' },
      h('div', { class: 'ssn' + (n > 0 ? ' on' : '') }, flame, n > 0 ? n + ' günlük seri' : 'Seriyi başlat'),
      h('div', { class: 'ssb' }, 'En uzun: ' + best + ' gün ›')),
    h('div', { class: 'medrow' }, MILESTONES.map(m => h('span', { class: 'med ' + (A.earned[m] ? 'on' : 'off') }, String(m)))),
    h('div', { class: 'ssx' }, nextM ? (n > 0 ? 'Sıradaki: ' + nextM + ' günlük seri, ' + (nextM - n) + ' gün kaldı' : 'Bugün 1 dk oku, serin başlasın') : 'Tüm başarılar tamam'),
    nextM ? h('div', { class: 'gb s' }, h('i', { style: 'width:' + Math.round(clamp((n - prevM) / (nextM - prevM), 0, 1) * 100) + '%' })) : null);
  box.append(top);
  const g = getGoal();
  if (g.on) {
    const t = today(), cur = g.type === 'sure' ? Math.floor(t.sec / 60) : Math.floor(t.pg), frac = clamp(cur / g.value, 0, 1);
    box.append(h('div', { class: 'ssg' },
      h('div', { class: 'gl' }, h('span', {}, 'Bugün ' + cur + ' / ' + g.value + ' ' + (g.type === 'sure' ? 'dk' : 'sayfa') + (frac >= 1 ? ' ✓' : '')),
        h('button', { class: 'ssedit', onclick: openGoalMenu }, 'Düzenle')),
      h('div', { class: 'gb' }, h('i', { style: 'width:' + Math.round(frac * 100) + '%' }))));
  } else {
    const t = icon('target');
    box.append(h('button', { class: 'ssg add', onclick: openGoalMenu }, h('span', { class: 'sadd' }, t, 'Hedef ekle'), h('span', { class: 'shint' }, 'İstersen günlük hedef koy')));
  }
  box.hidden = false;
}

/* ortalamalar: takvim günü başına ve okuduğun günlerde */
function readingStats() {
  const keys = Object.keys(DAILY).filter(k => DAILY[k].sec > 0 || DAILY[k].pg > 0).sort();
  const todayK = dayKey(), msDay = 864e5;
  const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00') - new Date(a + 'T00:00')) / msDay) + 1;
  const calc = (label, from) => {
    let sec = 0, pg = 0, act = 0;
    for (const k of keys) if (k >= from) { sec += DAILY[k].sec; pg += DAILY[k].pg; if (DAILY[k].sec >= 60) act++; }
    const span = Math.max(1, daysBetween(from, todayK));
    return { label, span, act, min: sec / 60 / span, pg: pg / span, actMin: act ? sec / 60 / act : 0, actPg: act ? pg / act : 0, totalMin: sec / 60 };
  };
  const ago = n => { const d = new Date(); d.setDate(d.getDate() - (n - 1)); return dayKey(d); };
  const first = keys[0] || todayK;
  return [calc('Son 7 gün', ago(7) < first && keys.length ? first : ago(7)), calc('Son 30 gün', ago(30) < first && keys.length ? first : ago(30)), calc('Tüm zaman', first)];
}

function showAchievementsPage() {
  const sh = sheet('Başarılar');
  const st = calcStreak(), n = st.n, best = Math.max(lsGet('bestStreak', 0), n), A = getAch();
  const freeze = st.used[weekKey(new Date())] ? 0 : 1;
  sh.body.append(h('div', { class: 'astats' },
    h('div', {}, h('b', { style: 'color:#ff9500' }, String(n)), h('span', {}, 'Güncel seri')),
    h('div', {}, h('b', {}, String(best)), h('span', {}, 'En uzun seri')),
    h('div', {}, h('b', { style: 'color:var(--green)' }, String(freeze)), h('span', {}, 'Dondurma hakkı'))));
  const rs = readingStats();
  sh.body.append(h('h4', { class: 'sec' }, 'Günlük ortalama'));
  const rows = h('div', { class: 'list' });
  rs.forEach(r => rows.append(h('div', { class: 'item' }, h('div', { class: 'grow' }, h('div', { class: 'l1' }, r.label),
    h('div', { class: 'l2' }, r.act ? 'Okuduğun ' + r.act + ' günde: ' + Math.round(r.actMin) + ' dk, ' + (Math.round(r.actPg * 10) / 10) + ' sayfa' : 'Henüz kayıt yok')),
    h('div', { style: 'text-align:right;font-variant-numeric:tabular-nums' }, h('div', { class: 'l1' }, Math.round(r.min) + ' dk'), h('div', { class: 'l2', style: 'margin:0' }, (Math.round(r.pg * 10) / 10) + ' sayfa')))));
  sh.body.append(rows, h('p', { class: 'muted' }, 'Büyük rakamlar takvim günü başınadır (okumadığın günler dahil). Sayfa sayısı kaydırdığın sayfalardan hesaplanır, yaklaşıktır.'));
  sh.body.append(h('h4', { class: 'sec' }, 'Başarılar'));
  const list = h('div', { class: 'list' });
  MILESTONES.forEach(m => {
    const e = A.earned[m];
    list.append(h('div', { class: 'item' }, h('span', { class: 'med ' + (e ? 'on' : 'off') }, String(m)),
      h('div', { class: 'grow' }, h('div', { class: 'l1' }, m + ' günlük seri')),
      h('span', { class: 'l2', style: 'margin:0' }, e ? new Date(e).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }) : (m - n) + ' gün kaldı')));
  });
  sh.body.append(list, h('p', { class: 'muted' }, 'Günde en az 1 dk okuyunca seri artar. Haftada bir gün atlarsan seri bozulmaz (dondurma hakkı).'));
}

/* ---- başarı kartı: dönen madalya, parıltı ve çan sesi ---- */
let AC = null;
function audioUnlock() {
  try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) {}
}
['pointerdown', 'touchend', 'click'].forEach(ev => document.addEventListener(ev, audioUnlock, { passive: true }));
function playChime() {
  if (!lsGet('achSound', true)) return;
  audioUnlock(); if (!AC) return;
  const t0 = AC.currentTime + 0.05;
  [[1046.5, 0], [1568, 0.17], [2093, 0.36]].forEach(([f, dt]) => {
    const t = t0 + dt, master = AC.createGain();
    master.gain.setValueAtTime(0.0001, t);
    master.gain.exponentialRampToValueAtTime(0.2, t + 0.01);
    master.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
    master.connect(AC.destination);
    [[1, 1], [2.76, 0.32], [5.4, 0.12]].forEach(([mul, g]) => {
      const o = AC.createOscillator(), gg = AC.createGain();
      o.type = 'sine'; o.frequency.value = f * mul; gg.gain.value = g;
      o.connect(gg); gg.connect(master); o.start(t); o.stop(t + 2);
    });
  });
}
function celebrate(m) {
  return new Promise(res => {
    const next = MILESTONES.find(x => x > m);
    const ov = h('div', { class: 'achv' });
    const stage = h('div', { class: 'astage' }, h('div', { class: 'ahalo' }),
      h('div', { class: 'amedal' }, h('div', { class: 'aface' }, icon('flame'), h('span', { class: 'anum' }, String(m))), h('i', { class: 'ashine' })));
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2, r = 70 + Math.random() * 70;
      stage.append(h('i', { class: 'asp', style: '--x:' + Math.round(Math.cos(a) * r) + 'px;--y:' + Math.round(Math.sin(a) * r - 40) + 'px;animation-delay:' + (0.5 + Math.random() * 1.6).toFixed(2) + 's;width:' + (4 + Math.random() * 5).toFixed(1) + 'px;height:' + (4 + Math.random() * 5).toFixed(1) + 'px' }));
    }
    const card = h('div', { class: 'acard' }, stage,
      h('div', { class: 'ak' }, 'Başarı kazanıldı'),
      h('div', { class: 'at' }, m + ' günlük seriyi tamamladın'),
      h('div', { class: 'ax' }, m === 1 ? 'İlk gününü okudun. Yarın da oku, seri büyüsün.' : m + ' gün üst üste okudun. ' + (next ? 'Sıradaki hedef: ' + next + ' günlük seri.' : 'Tüm başarıları tamamladın.')),
      h('button', { class: 'btn primary', onclick: () => { ov.style.transition = 'opacity .3s'; ov.style.opacity = '0'; setTimeout(() => { ov.remove(); res(); }, 300); } }, 'Devam'));
    ov.append(card); document.body.append(ov);
    setTimeout(playChime, 350);
  });
}
let achBusy = false;
async function maybeShowAchievement() {
  if (achBusy || TOUR.active || S.cur) return;
  achBusy = true;
  try {
    for (;;) {
      const A = getAch();
      if (!A.pending.length) break;
      const m = A.pending.shift(); lsSet('ach', A);
      await celebrate(m);
      renderGoal();
    }
  } finally { achBusy = false; }
}

function renderLibrary() {
  const grid = $('#grid'); grid.textContent = '';
  renderGoal();
  const all = activeBooks();
  const q = trLower(S.libQuery.trim());
  const list = q ? all.filter(b => trLower(b.name).includes(q)) : all;
  $('#empty').hidden = all.length > 0;
  if (all.length && !list.length) grid.append(h('p', { class: 'muted', style: 'grid-column:1/-1;text-align:center;padding:30px 0' }, 'Eşleşen kitap yok.'));
  for (const b of list) {
    const card = h('div', { class: 'card', role: 'button', tabindex: '0', style: q ? 'animation:none' : 'animation-delay:' + Math.min(list.indexOf(b), 8) * 45 + 'ms', onclick: () => { if (card._lp) { card._lp = false; return; } openBook(b.id); } });
    attachLongPress(card, () => bookMenu(b));
    card.append(h('img', { class: 'cover', src: b.cover || '', alt: '' }));
    if (b.finished) card.append(h('span', { class: 'badge' }, '✓ Bitti'));
    const more = h('button', { class: 'more', 'aria-label': 'Seçenekler', onclick: e => { e.stopPropagation(); bookMenu(b); } }, '⋯');
    card.append(more);
    const page = Math.min(b.pages, Math.floor(b.pos || 0) + 1);
    card.append(h('div', { class: 'info' },
      h('div', { class: 't' }, b.name),
      h('div', { class: 'prog' }, h('i', { style: 'width:' + pct(b) + '%' })),
      h('div', { class: 's' }, '%' + pct(b) + ' · ' + page + '/' + b.pages + ' sayfa'),
      h('div', { class: 's' }, 'Son okuma: ' + fmtAgo(b.lastRead)),
      h('div', { class: 's' }, 'Toplam süre: ' + (b.seconds ? fmtDur(b.seconds) : '—')),
      (() => { const r = b.finished ? null : remainingSec(b.wc, b.pos || 0, wpmFor(b.id)); return r ? h('div', { class: 's' }, '~' + fmtDur(r) + ' kaldı') : null; })()
    ));
    grid.append(card);
  }
}

/* kitap kartına basılı tutma (yarım saniye): menüyü açar, tıklamayı yutar */
function attachLongPress(card, fn) {
  let tm = 0, sx = 0, sy = 0;
  card.addEventListener('pointerdown', e => {
    if (e.target.closest('.more')) return;
    card._lp = false; sx = e.clientX; sy = e.clientY;
    clearTimeout(tm);
    tm = setTimeout(() => { card._lp = true; fn(); }, 520);
  });
  card.addEventListener('pointermove', e => { if (tm && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) { clearTimeout(tm); tm = 0; } });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => card.addEventListener(ev, () => { clearTimeout(tm); tm = 0; }));
  card.addEventListener('contextmenu', e => e.preventDefault());
}
async function renameBook(b) {
  const r = await modal({ title: 'Adı değiştir', text: 'Kitaplıkta görünen adı.', input: { type: 'text', value: b.name, placeholder: 'Kitap adı', maxlength: '120' },
    buttons: [{ id: 'ok', label: 'Kaydet', primary: true }, { id: 'cancel', label: 'Vazgeç' }] });
  const nn = (r.value || '').trim();
  if (r.id !== 'ok' || !nn || nn === b.name) return;
  if (!b.orig) b.orig = b.name;           // yedek eşleşmesi için özgün dosya adı korunur
  b.name = nn;
  await DB.put('books', b);
  for (const ss of S.sessions) if (ss.bookId === b.id) { ss.bookName = nn; await DB.put('sessions', ss); }
  renderLibrary(); toast('Ad değiştirildi', 1500);
}
async function bookMenu(b) {
  const r = await modal({
    title: b.name,
    buttons: [
      { id: 'fin', label: b.finished ? 'Bitti işaretini kaldır' : 'Bitti olarak işaretle' },
      { id: 'ren', label: 'Adı değiştir' },
      { id: 'det', label: 'Detaylar' },
      { id: 'del', label: 'Sil (Silinenler\'e taşı)', danger: true },
      { id: 'cancel', label: 'Vazgeç' },
    ].filter(x => !TOUR.active || x.id === 'det' || x.id === 'cancel')   // turda silme/işaretleme gizli
  });
  if (r.id === 'det') {
    const ses = S.sessions.filter(s => s.bookId === b.id);
    const own = wpmOf(ses), rem = b.finished ? null : remainingSec(b.wc, b.pos || 0, own || wpmOf(S.sessions));
    await modal({ title: 'Detaylar', text: b.name +
      '\n\nSayfa: ' + Math.min(b.pages, Math.floor(b.pos || 0) + 1) + ' / ' + b.pages +
      '\nİlerleme: %' + pct(b) +
      '\nToplam süre: ' + (b.seconds ? fmtDur(b.seconds) : '—') +
      '\nKronometre seansı: ' + ses.length +
      '\nOrtalama hız: ' + (own ? Math.round(own) + ' kelime/dk' : 'henüz kayıt yok') +
      '\nKalan tahmini: ' + (rem ? '~' + fmtDur(rem) : '—') +
      '\nEklenme: ' + new Date(b.addedAt).toLocaleDateString('tr-TR') });
  }
  tourNotify('menu');
  if (r.id === 'fin') { b.finished = !b.finished; await DB.put('books', b); renderLibrary(); toast(b.finished ? 'Bitti olarak işaretlendi' : 'Bitti işareti kaldırıldı', 1500); }
  if (r.id === 'ren') await renameBook(b);
  if (r.id === 'del') {
    b.deletedAt = Date.now(); await DB.put('books', b); renderLibrary();
    toast('Silinenler klasörüne taşındı');
  }
}

/* PDF ekleme */
async function makeCover(pdf) {
  const page = await pdf.getPage(1);
  const v1 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: 300 / v1.width });
  const cv = document.createElement('canvas');
  cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  const url = cv.toDataURL('image/jpeg', 0.72);
  cv.width = 0;
  return url;
}
async function addFiles(files) {
  let added = 0;
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const name = f.name.replace(/\.pdf$/i, '');
    const dup = S.books.find(b => (b.orig || b.name) === name && b.size === f.size);
    if (dup) {
      await modal({ title: 'Bu kitap zaten var', text: '"' + name + '" ' + (dup.deletedAt ? 'Silinenler klasöründe duruyor. Oradan geri alabilirsin.' : 'kitaplığında mevcut.') });
      continue;
    }
    loading('Ekleniyor ' + (i + 1) + '/' + files.length + '…');
    try {
      const data = new Uint8Array(await f.arrayBuffer());
      const pdf = await pdfjsLib.getDocument({ data: data.slice() }).promise;
      const cover = await makeCover(pdf);
      const book = {
        id: uid(), name, size: f.size, pages: pdf.numPages, addedAt: Date.now(), lastRead: 0,
        pos: 0, progress: 0, seconds: 0, finished: false, deletedAt: null, cover, wc: null,
      };
      await DB.put('files', { id: book.id, blob: new Blob([data], { type: 'application/pdf' }) });
      await DB.put('books', book);
      S.books.push(book); added++;
      pdf.destroy();
    } catch (e) {
      console.error(e);
      loading('');
      await modal({ title: 'Eklenemedi', text: '"' + name + '" açılamadı.\n' + String(e && (e.name + ': ' + e.message) || e) });
    }
  }
  loading('');
  renderLibrary();
  if (added) toast(added + ' kitap eklendi');
  if (added && !lsGet('tourOffered', false)) setTimeout(offerTour, 900);
}

/* ---------- OKUYUCU ---------- */
const sc = () => $('#scroller');
let barTimer = null;
function showBars(autoHide) {
  $('#topbar').classList.remove('hide'); $('#botbar').classList.remove('hide');
  $('#pageHap').classList.add('gone');
  clearTimeout(barTimer);
  if (autoHide) barTimer = setTimeout(hideBars, 3000);
}
function hideBars() {
  $('#topbar').classList.add('hide'); $('#botbar').classList.add('hide');
  $('#pageHap').classList.remove('gone');
  $('#timerPanel').hidden = true; $('#brightPanel').hidden = true;
}
function toggleBars() {
  if ($('#topbar').classList.contains('hide')) { showBars(false); tourNotify('bars'); } else hideBars();
}

async function openBook(id) {
  const book = S.books.find(b => b.id === id);
  if (!book) return;
  loading('Kitap açılıyor…');
  try {
    if (T && T.bookId !== id) await finishTimer({ silent: true });
    const f = await DB.get('files', id);
    if (!f) throw new Error('dosya yok');
    const data = new Uint8Array(await f.blob.arrayBuffer());
    const pdf = await pdfjsLib.getDocument({ data }).promise;

    $('#libView').hidden = true; $('#readerView').hidden = false;
    S.token++;
    const token = S.token;
    S.cur = book; S.pdf = pdf; S.n = pdf.numPages;
    S.texts = null; S.wc = book.wc || null; S.textsDone = false; S.textP = null; S.textProg = 0;
    S.askedEnd = false; S.atEnd = false; S.bbox = []; S.fit = null; lastPosD = null; S.openedAt = Date.now();
    S.wpm = wpmFor(id);
    S.bookmarks = await DB.byBook('bookmarks', id);
    $('#rTitle').textContent = book.name;

    // sayfa boyutları
    S.sizes = new Array(S.n); S.tops = []; S.hs = []; S.ws = [];
    for (let i = 0; i < S.n; i += 40) {
      const batch = [];
      for (let j = i; j < Math.min(S.n, i + 40); j++) {
        batch.push(pdf.getPage(j + 1).then(p => { const v = p.getViewport({ scale: 1 }); S.sizes[j] = { w: v.width, h: v.height }; }));
      }
      await Promise.all(batch);
      loading('Kitap açılıyor… %' + Math.round(Math.min(S.n, i + 40) / S.n * 100));
    }
    if (token !== S.token) return;
    buildPages();
    $('#slider').max = S.n; $('#slider').value = 1;

    // konumu geri yükle (senkron yedek daha yeniyse onu kullan)
    let pos = book.pos || 0;
    const bak = lsGet('pos_' + id, null);
    if (bak && bak.t >= (book.lastRead || 0) && typeof bak.pos === 'number') pos = bak.pos;
    S.pos = clamp(pos, 0, S.n - 0.0001);
    scrollToPos(S.pos);
    book.lastRead = Date.now(); DB.put('books', book);
    updateUI();
    hideBars();
    updateFab();
    wake();
    tourNotify('opened');
    setTimeout(() => { if (token === S.token) ensureText(); }, 1500);
    if (T && T.bookId === id && T.since) { /* devam eden kronometre */ }
  } catch (e) {
    console.error(e);
    $('#readerView').hidden = true; $('#libView').hidden = false;
    S.cur = null;
    await modal({ title: 'Kitap açılamadı', text: String(e && e.message || e) });
  } finally { loading(''); }
}

function buildPages() {
  const box = $('#pages'); box.textContent = ''; box.style.transform = ''; S.fitX = 0;
  rendered.clear();
  if (IO) IO.disconnect();
  IO = new IntersectionObserver(es => {
    for (const e of es) {
      const i = +e.target.dataset.i;
      if (e.isIntersecting) renderPage(i); else unrenderPage(i);
    }
  }, { root: sc(), rootMargin: '150% 0px 150% 0px' });
  S.pageEls = [];
  for (let i = 0; i < S.n; i++) {
    const d = h('div', { class: 'page', 'data-i': String(i) });
    S.pageEls.push(d); box.append(d);
  }
  layout();
}
/* kaydırma kipi: zoom yokken ya da çift dokunma (metne sığdır) zoomunda sadece dikey; elle yakınlaştırmada eksen kilitli iki yön */
function applyScrollMode() {
  const el = sc(), free = S.zoom > 1.01 && !S.fit;
  el.style.overflowX = free ? 'auto' : 'hidden';
  el.style.touchAction = free ? 'pan-x pan-y' : 'pan-y';
}
function layout() {
  const cw = sc().clientWidth;
  const base = (cw - 16) * S.zoom;
  S.tops.length = S.hs.length = S.ws.length = 0;
  // zoom yokken yatay kayma kapalı (sadece dikey), zoomluyken serbest ama eksen kilidiyle
  applyScrollMode();
  let y = 8;
  for (let i = 0; i < S.n; i++) {
    const w = base, hh = base * S.sizes[i].h / S.sizes[i].w;
    const d = S.pageEls[i];
    d.style.width = w + 'px'; d.style.height = hh + 'px';
    S.tops[i] = y; S.hs[i] = hh; S.ws[i] = w;
    y += hh + 8;
  }
  rendered.forEach((_, i) => unrenderPage(i));
  IO.disconnect();
  S.pageEls.forEach(d => IO.observe(d));
}
function relayout() {
  if (!S.cur) return;
  const p = S.pos;
  S.fit = null; S.fitX = 0; $('#pages').style.transform = '';
  layout();
  scrollToPos(p);
}

async function renderPage(i) {
  if (rendered.has(i)) return;
  const ent = { cancelled: false, task: null, cv: null };
  rendered.set(i, ent);
  try {
    const page = await S.pdf.getPage(i + 1);
    if (ent.cancelled) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let scale = S.ws[i] / S.sizes[i].w * dpr;
    const px = S.sizes[i].w * S.sizes[i].h * scale * scale;
    if (px > 9e6) scale *= Math.sqrt(9e6 / px);
    const vp = page.getViewport({ scale });
    const cv = document.createElement('canvas');
    cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
    ent.cv = cv;
    ent.task = page.render({ canvasContext: cv.getContext('2d'), viewport: vp });
    await ent.task.promise;
    if (ent.cancelled) { cv.width = 0; return; }
    S.pageEls[i].append(cv);
    if (typeof OO !== 'undefined') OO.textLayer(i, page, ent);
  } catch (e) { /* iptal edilmiş olabilir */ }
}
function unrenderPage(i) {
  const ent = rendered.get(i);
  if (!ent) return;
  ent.cancelled = true;
  try { ent.task && ent.task.cancel(); } catch (e) {}
  if (ent.cv) { ent.cv.width = 0; ent.cv.remove(); }
  if (ent.tl) ent.tl.remove();
  rendered.delete(i);
}

function getPos(t = sc().scrollTop) {
  let lo = 0, hi = S.n - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S.tops[m] <= t) lo = m; else hi = m - 1; }
  return lo + clamp((t - S.tops[lo]) / S.hs[lo], 0, 1);
}
function scrollToPos(p) {
  const i = clamp(Math.floor(p), 0, S.n - 1), f = p - i;
  sc().scrollTop = S.tops[i] + f * S.hs[i];
}
/* gerçekten son sayfada mı: hem sayfa konumu hem kaydırma sonu */
function reachedEnd() {
  const e = sc();
  if (!S.n || S.tops.length !== S.n || e.clientHeight < 100) return false;
  const li = S.n - 1, lastBottom = S.tops[li] + S.hs[li];
  // yerleşim tamam, en alta inildi ve son sayfanın en az %60'ı ekranda
  return e.scrollHeight >= lastBottom && e.scrollTop + e.clientHeight >= e.scrollHeight - 70
    && e.scrollTop + e.clientHeight >= S.tops[li] + S.hs[li] * 0.6;
}
function progressNow() {
  if (S.atEnd) return 1;
  return S.n > 1 ? clamp(S.pos / (S.n - 1), 0, 1) : 0;
}

let raf = 0, saveT = 0;
sc().addEventListener('scroll', () => {
  if (raf) return;
  raf = requestAnimationFrame(() => { raf = 0; onScroll(); });
}, { passive: true });

function onScroll() {
  if (!S.cur || S.tops.length !== S.n) return;
  S.pos = getPos();
  S.atEnd = reachedEnd();
  updateUI();
  trackPages(S.pos);
  lsSet('pos_' + S.cur.id, { pos: S.pos, t: Date.now() });
  clearTimeout(saveT); saveT = setTimeout(savePos, 600);
  trackTimerPos();
  // bitirme sorusu
  if (S.atEnd && !S.cur.finished && !S.askedEnd && Date.now() - (S.openedAt || 0) > 1500) {
    S.askedEnd = true; askFinished();
  } else if (S.pos < S.n - 2) S.askedEnd = false;
}
async function askFinished() {
  const b = S.cur;
  const r = await modal({ title: 'Kitabı bitirdin mi?', text: '"' + b.name + '" son sayfasına geldin.', buttons: [
    { id: 'yes', label: 'Evet, bitirdim', primary: true }, { id: 'no', label: 'Hayır, devam ediyorum' } ] });
  if (r.id === 'yes') { b.finished = true; await DB.put('books', b); toast('Kitap "Bitti" olarak işaretlendi'); }
}
function savePos() {
  const b = S.cur; if (!b) return;
  b.pos = S.pos; b.progress = progressNow(); b.lastRead = Date.now();
  DB.put('books', b).catch(() => {});
}
function updateUI() {
  const page = S.atEnd ? S.n : Math.floor(S.pos) + 1;
  S.pageLabel = page + ' / ' + S.n;
  $('#btnGoto').textContent = S.pageLabel;
  updatePill();
  $('#slider').value = page;
  const rem = S.wc && S.wpm && !S.cur.finished ? remainingSec(S.wc, S.atEnd ? S.n : S.pos, S.wpm) : null;
  $('#remain').textContent = rem ? '~' + fmtDur(rem) + ' kaldı' : '';
  const marked = S.bookmarks.some(m => m.page === Math.floor(S.pos));
  $('#btnMark').classList.toggle('on', marked);
}

async function closeBook() {
  if (!S.cur) return;
  clearTimeout(saveT);
  if (T && T.since) pauseTimer();
  savePos();
  S.token++; // arka plan işlerini iptal et
  rendered.forEach((_, i) => unrenderPage(i));
  if (IO) IO.disconnect();
  try { S.pdf.destroy(); } catch (e) {}
  S.cur = null; S.pdf = null;
  releaseWake();
  $('#timerPanel').hidden = true;
  $('#pages').textContent = '';
  $('#readerView').hidden = true; $('#libView').hidden = false;
  renderLibrary();
  tourNotify('back');
  maybeShowAchievement();
}

function gotoPage(i, jump = true) { // i: 0 tabanlı
  i = clamp(i, 0, S.n - 1);
  if (jump) timerJump(i);
  lastPosD = null;
  scrollToPos(i);
}

/* zoom */
const ZMIN = 1, ZMAX = 5;
/* nz: yeni zoom; cx,cy: ekranda sabit kalacak nokta (scroller'a göre) */
function zoomTo(nz, cx, cy) {
  nz = clamp(Math.round(nz * 1000) / 1000, ZMIN, ZMAX);
  const el = sc();
  const pages = $('#pages');
  const shift = S.fitX || 0;                  // metne sığdır kipinde sayfa CSS ile yatay kaydırılmış durumda
  pages.style.transform = ''; pages.style.willChange = '';
  if (nz === S.zoom) { if (S.fit) pages.style.transform = 'translateX(' + (-shift) + 'px)'; return; }
  S.fit = null; S.fitX = 0; lastPosD = null;
  const r = nz / S.zoom;
  const px = el.scrollLeft + cx + shift;
  const posC = getPos(el.scrollTop + cy);
  S.zoom = nz; lsSet('zoom', nz);
  layout();
  const i = clamp(Math.floor(posC), 0, S.n - 1), f = posC - i;
  el.scrollTop = S.tops[i] + f * S.hs[i] - cy;
  el.scrollLeft = px * r - cx;
  tourNotify('zoom');
}
function setZoom(z) {
  const el = sc();
  zoomTo(z, el.clientWidth / 2, el.clientHeight / 2);
  toast('Yakınlaştırma: %' + Math.round(S.zoom * 100), 900);
}
/* iki parmakla canlı yakınlaştırma: parmaklar hareket ederken sayfa anında ölçeklenir,
   parmaklar kalkınca net görüntü yeniden çizilir. */
(function pinch() {
  const el = sc(), pages = $('#pages');
  let d0 = 0, z0 = 1, ratio = 1, c0 = null, px = 0, py = 0, active = false;
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const center = t => {
    const r = el.getBoundingClientRect();
    return { x: (t[0].clientX + t[1].clientX) / 2 - r.left, y: (t[0].clientY + t[1].clientY) / 2 - r.top };
  };
  el.addEventListener('touchstart', e => {
    if (e.touches.length === 2) {
      d0 = dist(e.touches); z0 = S.zoom; ratio = 1; active = true;
      c0 = center(e.touches);
      px = el.scrollLeft + c0.x; py = el.scrollTop + c0.y;
      pages.style.transformOrigin = px + 'px ' + py + 'px';
      pages.style.willChange = 'transform';
    }
  }, { passive: true });
  el.addEventListener('touchmove', e => {
    if (e.touches.length === 2 && active) {
      e.preventDefault();
      ratio = clamp(dist(e.touches) / d0, ZMIN / z0, ZMAX / z0);
      const c = center(e.touches);
      // parmaklar kayarsa sayfa da onlarla kayar
      pages.style.transform = 'translate(' + (c.x - c0.x) + 'px,' + (c.y - c0.y) + 'px) scale(' + ratio + ')';
      lastC = c;
    }
  }, { passive: false });
  let lastC = null;
  const commit = () => {
    if (!active) return;
    active = false;
    const c = lastC || c0;
    // ölçek: ratio; sayfa ekranda (c0 -> c) kadar kaymış durumda. Son merkez c'ye göre sabitle.
    const r = ratio;
    pages.style.transform = ''; pages.style.willChange = '';
    lastC = null;
    if (Math.abs(r - 1) < 0.005) return;
    // c0 altındaki içerik noktası artık c'de görünüyor: zoomTo c0'ı sabitler, sonra c0-c farkını kaydırırız.
    zoomTo(z0 * r, c0.x, c0.y);
    el.scrollTop -= (c.y - c0.y);
    el.scrollLeft -= (c.x - c0.x);
  };
  el.addEventListener('touchend', e => { if (e.touches.length < 2) commit(); }, { passive: true });
  el.addEventListener('touchcancel', commit, { passive: true });
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('gesturechange', e => e.preventDefault());
})();

/* eksen kilidi: zoomluyken parmağın ilk hareketine göre sadece dikey ya da yatay kayar.
   Dikeye eğilimli: yatay sayılması için yatay hareket dikeyin 2 katı olmalı. */
(function axisLock() {
  const el = sc(); let st = null, mom = 0;
  el.addEventListener('touchstart', e => {
    cancelAnimationFrame(mom);
    if (e.touches.length !== 1 || S.zoom <= 1.01 || S.fit) { st = null; return; }   // fit kipinde tarayıcının dikey kaydırması yeter
    const t = e.touches[0];
    st = { x: t.clientX, y: t.clientY, sl: el.scrollLeft, stp: el.scrollTop, axis: null, hist: [] };
  }, { passive: true });
  el.addEventListener('touchmove', e => {
    if (!st) return;
    if (e.touches.length !== 1) { st = null; return; }
    const t = e.touches[0], dx = t.clientX - st.x, dy = t.clientY - st.y;
    if (!st.axis) {
      if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
      st.axis = Math.abs(dx) > Math.abs(dy) * 2 ? 'x' : 'y';
    }
    e.preventDefault();
    if (st.axis === 'y') el.scrollTop = st.stp - dy; else el.scrollLeft = st.sl - dx;
    st.hist.push([performance.now(), st.axis === 'y' ? t.clientY : t.clientX]);
    if (st.hist.length > 5) st.hist.shift();
  }, { passive: false });
  const end = () => {
    if (!st || !st.axis) { st = null; return; }
    const hh = st.hist, axis = st.axis; st = null;
    let v = 0;
    if (hh.length >= 2) { const a = hh[0], b = hh[hh.length - 1]; if (b[0] - a[0] > 0) v = (b[1] - a[1]) / (b[0] - a[0]); }
    let vel = -v * 16;                                  // px / kare, parmağın tersi yönünde
    const step = () => {
      if (Math.abs(vel) < 0.3) return;
      if (axis === 'y') el.scrollTop += vel; else el.scrollLeft += vel;
      vel *= 0.95; mom = requestAnimationFrame(step);
    };
    if (Math.abs(vel) >= 1) mom = requestAnimationFrame(step);
  };
  el.addEventListener('touchend', end, { passive: true });
  el.addEventListener('touchcancel', () => { st = null; }, { passive: true });
})();

/* sayfa takibi (günlük sayfa hedefi) */
let lastPosD = null;
function trackPages(p) {
  if (TOUR.active) { lastPosD = null; return; }   // tur sırasında hedef sayılmaz
  if (lastPosD != null) { const d = p - lastPosD; if (d > 0 && d < 3) { today().pg += d; dailyDirty = true; } }
  lastPosD = p;
}

/* otomatik okuma süresi: kitap açık, ekran görünür, son 2,5 dk içinde dokunma/kaydırma var */
let lastAct = Date.now(), dTick = 0;
['scroll', 'touchstart', 'touchmove', 'click'].forEach(ev => sc().addEventListener(ev, () => { lastAct = Date.now(); }, { passive: true }));
setInterval(() => {
  if (!S.cur || document.visibilityState !== 'visible' || TOUR.active) return;
  if (Date.now() - lastAct < 150000 || (T && T.since)) { today().sec += 1; dailyDirty = true; if (today().sec === 60) checkAchievements(); }
  if (++dTick % 10 === 0) saveDaily();
}, 1000);

/* parlaklık + sıcak ton */
function applyBright() {
  const b = lsGet('bright', 100), w = lsGet('warm', 0);
  $('#dimmer').style.background = 'rgba(0,0,0,' + ((100 - b) / 100 * 0.85).toFixed(3) + ')';
  const warm = $('#warm');
  warm.style.display = w > 0 ? 'block' : 'none';
  warm.style.background = 'rgb(255,' + Math.round(255 - w * 0.9) + ',' + Math.round(255 - w * 1.7) + ')';
  $('#brightVal').textContent = '%' + b; $('#warmVal').textContent = '%' + w;
  $('#brightSlider').value = b; $('#warmSlider').value = w;
}

/* sayfadaki metnin yatay sınırları (0..1) */
async function pageBBox(i) {
  if (S.bbox[i]) return S.bbox[i];
  let l = 0.05, r = 0.95;
  try {
    const page = await S.pdf.getPage(i + 1);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const L = [], R = [];
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      const a = vp.convertToViewportPoint(it.transform[4], it.transform[5])[0];
      const b = vp.convertToViewportPoint(it.transform[4] + it.width, it.transform[5])[0];
      L.push(Math.min(a, b)); R.push(Math.max(a, b));
    }
    if (L.length >= 3) {
      L.sort((x, y) => x - y); R.sort((x, y) => x - y);
      l = L[Math.floor(L.length * 0.03)] / vp.width - 0.015;
      r = R[Math.ceil(R.length * 0.97) - 1] / vp.width + 0.015;
    }
  } catch (e) {}
  l = clamp(l, 0, 1); r = clamp(r, 0, 1);
  if (r - l < 0.3) { l = 0.05; r = 0.95; }
  return (S.bbox[i] = { l, r });
}
/* çift dokunma: metne sığdır / geri dön */
async function fitToggle(cx, cy) {
  const el = sc();
  if (S.fit) { const z = S.fit.prev; zoomTo(z, cx, cy); tourNotify('fit'); return; }
  if (S.zoom > 1.06) { zoomTo(1, cx, cy); tourNotify('fit'); return; }
  const i = clamp(Math.floor(getPos(el.scrollTop + cy)), 0, S.n - 1);
  const bb = await pageBBox(i);
  const nz = clamp(1 / ((bb.r - bb.l) * 1.02), 1, ZMAX);
  if (nz < 1.06) { toast('Metin zaten sayfayı dolduruyor', 1500); tourNotify('fit'); return; }
  const prev = S.zoom;
  zoomTo(nz, cx, cy);
  S.fit = { prev };
  applyScrollMode();   // yatay kaydırma tamamen kapanır
  // metni ortalamak için scrollLeft kullanma (iOS dikey kaydırmada sıfırlıyor): sayfayı CSS ile kaydır
  const maxX = Math.max(0, el.scrollWidth - el.clientWidth);
  S.fitX = clamp(8 + (bb.l + bb.r) / 2 * S.ws[i] - el.clientWidth / 2, 0, maxX);
  el.scrollLeft = 0;
  $('#pages').style.transform = 'translateX(' + (-S.fitX) + 'px)';
  tourNotify('fit');
}
/* dokununca çubuk aç/kapat; çift dokununca sığdır */
let lastTap = 0, lastX = 0, lastY = 0, tapT = 0;
sc().addEventListener('click', e => {
  const bp = $('#brightPanel'); if (!bp.hidden) { bp.hidden = true; return; }
  const now = Date.now(), r = sc().getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  if (now - lastTap < 320 && Math.hypot(x - lastX, y - lastY) < 30) {
    clearTimeout(tapT); lastTap = 0; fitToggle(x, y); return;
  }
  lastTap = now; lastX = x; lastY = y;
  clearTimeout(tapT); tapT = setTimeout(toggleBars, 300);
});

/* ---------- metin / kelime sayımı ---------- */
function ensureText() {
  if (S.textP) return S.textP;
  const pdf = S.pdf, book = S.cur, token = S.token, n = S.n;
  S.textP = (async () => {
    const texts = new Array(n), wc = new Array(n);
    for (let i = 0; i < n; i++) {
      if (token !== S.token) return;
      const page = await pdf.getPage(i + 1);
      const tc = await page.getTextContent();
      const txt = tc.items.map(x => x.str).join(' ');
      texts[i] = txt;
      const m = txt.match(/\S+/g);
      wc[i] = m ? m.length : 0;
      page.cleanup();
      S.textProg = (i + 1) / n;
      if (i % 15 === 0) await tick();
    }
    if (token !== S.token) return;
    S.texts = texts; S.wc = wc; S.textsDone = true;
    book.wc = wc; DB.put('books', book).catch(() => {});
  })().catch(e => { console.error(e); S.textP = null; });
  return S.textP;
}
function wordsBetween(wc, a, b) {
  let w = 0;
  for (let i = Math.floor(a); i <= Math.min(wc.length - 1, Math.floor(b)); i++) {
    const ov = Math.min(b, i + 1) - Math.max(a, i);
    if (ov > 0) w += wc[i] * ov;
  }
  return w;
}

/* ---------- KRONOMETRE ---------- */
let T = lsGet('timer', null);   // {bookId, acc, since, startPos, maxPos, segs:[[a,b]]}
let tInt = null;
const persistT = () => lsSet('timer', T);
const elapsed = () => T ? T.acc + (T.since ? Date.now() - T.since : 0) : 0;

function effPos() { return S.atEnd ? S.n : S.pos; }
function startTimer() {
  const p = effPos();
  if (!T) T = { bookId: S.cur.id, acc: 0, since: Date.now(), startPos: p, maxPos: p, segs: [] };
  else { T.since = Date.now(); T.startPos = p; T.maxPos = p; }
  persistT(); updateFab(); startTick();
  if (TOUR.active) TOUR.timerTouched = true;
  tourNotify('timerstart');
}
function pauseTimer() {
  if (!T || !T.since) return;
  T.acc += Date.now() - T.since; T.since = null;
  T.segs.push([T.startPos, T.maxPos]);
  T.startPos = T.maxPos = effPos();
  persistT(); updateFab();
}
function trackTimerPos() {
  if (!T || !T.since || !S.cur || T.bookId !== S.cur.id) return;
  const p = effPos();
  if (p > T.maxPos) T.maxPos = p;
  else if (p < T.maxPos - 3) { // geriye büyük atlama
    T.segs.push([T.startPos, T.maxPos]); T.startPos = T.maxPos = p;
  }
  persistT();
}
function timerJump(newIdx) {
  if (!T || !T.since) return;
  T.segs.push([T.startPos, T.maxPos]); T.startPos = T.maxPos = newIdx;
  persistT();
}
function startTick() {
  clearInterval(tInt);
  tInt = setInterval(() => { updateFab(); if (!$('#timerPanel').hidden) renderPanel(); }, 1000);
}
function updateFab() {
  const f = $('#btnTimer');
  const mine = T && S.cur && T.bookId === S.cur.id;
  f.textContent = ''; f.append(icon('timer'));
  f.classList.toggle('run', !!(mine && T.since));
  if (mine) f.append(h('span', {}, fmtClock(elapsed())));
  updatePill();
}
function updatePill() {
  const mine = T && S.cur && T.bookId === S.cur.id && T.since;
  $('#pageHap').textContent = (S.pageLabel || '') + (mine ? '  ·  ' + fmtClock(elapsed()) : '');
}
function estWords() {
  if (!T || !S.wc) return null;
  const segs = T.segs.concat(T.since ? [[T.startPos, T.maxPos]] : []);
  return Math.round(segs.reduce((s, [a, b]) => s + wordsBetween(S.wc, a, b), 0));
}
function renderPanel() {
  const mine = T && S.cur && T.bookId === S.cur.id;
  $('#tpTime').textContent = fmtClock(mine ? elapsed() : 0);
  const w = mine ? estWords() : null;
  $('#tpInfo').textContent = !mine ? 'Okumaya başlayınca bas' : (w == null ? 'Kelime sayılıyor…' : '≈ ' + w + ' kelime');
  const b = $('#tpBtns'); b.textContent = '';
  if (!mine) b.append(h('button', { class: 'btn primary', onclick: () => { startTimer(); renderPanel(); } }, 'Başlat'));
  else {
    if (T.since) b.append(h('button', { class: 'btn', onclick: () => { pauseTimer(); renderPanel(); } }, 'Duraklat'));
    else b.append(h('button', { class: 'btn primary', onclick: () => { startTimer(); renderPanel(); } }, 'Devam'));
    b.append(h('button', { class: 'btn danger', onclick: () => { $('#timerPanel').hidden = true; finishTimer({}); } }, 'Bitir'));
  }
}
$('#btnTimer').addEventListener('click', e => {
  e.stopPropagation();
  $('#brightPanel').hidden = true;
  const p = $('#timerPanel'); p.hidden = !p.hidden;
  if (!p.hidden) { renderPanel(); tourNotify('timerpanel'); }
});

async function finishTimer({ silent }) {
  if (!T) return;
  pauseTimer();
  const t = T; T = null; persistT(); clearInterval(tInt); updateFab();
  if (TOUR.active) { toast('Deneme: süre kaydedilmedi', 1800); tourNotify('timerend'); return; }
  const seconds = Math.round(t.acc / 1000);
  let book = S.books.find(b => b.id === t.bookId);
  if (seconds < 10) { if (!silent) toast('Süre çok kısa, kaydedilmedi'); return; }
  let wc = book && book.wc;
  if (!wc && S.cur && S.cur.id === t.bookId) {
    loading('Kelimeler sayılıyor…');
    await ensureText(); loading('');
    wc = S.wc;
  }
  let words = null;
  if (wc) words = Math.round(t.segs.reduce((s, [a, b]) => s + wordsBetween(wc, a, b), 0));
  const wpm = words != null ? Math.round(words / (seconds / 60)) : null;
  const rec = { bookId: t.bookId, bookName: book ? book.name : '?', bookSize: book ? book.size : 0, date: Date.now(), seconds, words, wpm };
  rec.id = await DB.put('sessions', rec);
  S.sessions.push(rec); if (S.cur) S.wpm = wpmFor(S.cur.id);
  if (book) { book.seconds = (book.seconds || 0) + seconds; await DB.put('books', book); }
  if (!silent) {
    await modal({
      title: 'Okuma bitti',
      text: 'Süre: ' + fmtDur(seconds) + '\nKelime: ' + (words != null ? words : 'hesaplanamadı') +
        '\nHız: ' + (wpm != null ? wpm + ' kelime/dk' : '—') +
        (words === 0 ? '\n\nBu PDF\'de metin bulunamadı (taranmış olabilir).' : '')
    });
  }
}

/* ekran açık kalsın */
let wl = null;
async function wake() {
  try {
    if (!lsGet('wake', true) || !S.cur || document.visibilityState !== 'visible' || wl) return;
    if ('wakeLock' in navigator) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => { wl = null; }); }
  } catch (e) { wl = null; }
}
function releaseWake() { try { wl && wl.release(); } catch (e) {} wl = null; }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    saveDaily();
    if (S.cur) { clearTimeout(saveT); savePos(); }
    if (T && T.since) { pauseTimer(); lsSet('timerNote', true); }
  } else {
    wake();
    if (lsGet('timerNote', false)) { lsSet('timerNote', false); if (S.cur) toast('Kronometre duraklatıldı'); }
  }
});
window.addEventListener('pagehide', () => { if (S.cur) savePos(); });
let rz;
window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(relayout, 200); });

/* ---------- yer imi ---------- */
async function toggleMark() {
  const page = Math.floor(S.pos);
  const ex = S.bookmarks.find(m => m.page === page);
  if (ex) { await DB.del('bookmarks', ex.id); S.bookmarks = S.bookmarks.filter(m => m !== ex); toast('Yer imi kaldırıldı', 1200); }
  else {
    const m = { bookId: S.cur.id, page, date: Date.now() };
    m.id = await DB.put('bookmarks', m); S.bookmarks.push(m);
    toast('Sayfa ' + (page + 1) + ' işaretlendi', 1200);
    if (TOUR.active) TOUR.marks.push(m.id);
    tourNotify('mark');
  }
  updateUI();
}
function showMarks() {
  const sh = sheet('Yer imleri');
  const draw = () => {
    sh.body.textContent = '';
    const list = h('div', { class: 'list' });
    const arr = S.bookmarks.slice().sort((a, b) => a.page - b.page);
    if (!arr.length) sh.body.append(h('p', { class: 'muted' }, 'Henüz yer imi yok. Üstteki yer imi simgesine dokun.'));
    arr.forEach(m => {
      list.append(h('div', { class: 'item' },
        h('button', { class: 'grow', style: 'text-align:left', onclick: () => { sh.close(); gotoPage(m.page); } },
          h('div', { class: 'l1' }, 'Sayfa ' + (m.page + 1)),
          h('div', { class: 'l2' }, new Date(m.date).toLocaleDateString('tr-TR'))),
        h('button', { class: 'btn danger', onclick: async () => { await DB.del('bookmarks', m.id); S.bookmarks = S.bookmarks.filter(x => x !== m); draw(); updateUI(); } }, 'Sil')));
    });
    sh.body.append(list);
  };
  draw();
}

/* ---------- arama ---------- */
function showSearch() {
  const sh = sheet('Kitapta ara');
  const inp = h('input', { type: 'search', placeholder: 'Kelime ya da ifade', autocomplete: 'off' });
  const btn = h('button', { class: 'btn primary' }, 'Ara');
  const res = h('div', { class: 'list' });
  const info = h('p', { class: 'muted' });
  sh.body.append(h('div', { class: 'searchbox' }, inp, btn), info, res);
  const lower = s => s.toLocaleLowerCase('tr');
  async function run() {
    const q = lower(inp.value.trim());
    res.textContent = ''; info.textContent = '';
    if (q.length < 2) { info.textContent = 'En az 2 harf yaz.'; return; }
    if (!S.textsDone) {
      const p = ensureText();
      const iv = setInterval(() => { info.textContent = 'Metin hazırlanıyor… %' + Math.round(S.textProg * 100); }, 300);
      await p; clearInterval(iv); info.textContent = '';
      if (!S.textsDone) { info.textContent = 'Metin okunamadı.'; return; }
    }
    let count = 0;
    for (let i = 0; i < S.n && count < 150; i++) {
      const orig = S.texts[i], low = lower(orig);
      let from = 0, idx;
      while ((idx = low.indexOf(q, from)) !== -1 && count < 150) {
        const a = Math.max(0, idx - 35), b = Math.min(orig.length, idx + q.length + 45);
        const snip = h('div', { class: 'l2' }, (a > 0 ? '…' : ''), orig.slice(a, idx), h('mark', {}, orig.slice(idx, idx + q.length)), orig.slice(idx + q.length, b), (b < orig.length ? '…' : ''));
        const pg = i;
        res.append(h('button', { class: 'item', onclick: () => { sh.close(); gotoPage(pg); } }, h('div', { class: 'grow' }, h('div', { class: 'l1' }, 'Sayfa ' + (i + 1)), snip)));
        count++; from = idx + q.length;
        if (count % 40 === 0) await tick();
      }
    }
    info.textContent = count ? count + (count >= 150 ? '+' : '') + ' sonuç' : 'Sonuç yok. (Taranmış PDF\'lerde aranamaz.)';
  }
  btn.addEventListener('click', run);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') run(); });
  setTimeout(() => inp.focus(), 100);
}

/* ---------- ayarlar ---------- */
function showSettings() {
  const sh = sheet('Ayarlar');
  const b = sh.body;
  b.append(h('h4', { class: 'sec' }, 'Tema'));
  const themes = [['mavi', 'Koyu mavi', '#1f3f7a'], ['kahve', 'Kahve / krem', '#8a5a2b'], ['siyah', 'Siyah-beyaz', '#111']];
  const tw = h('div', { class: 'themes' });
  const drawT = () => {
    tw.textContent = '';
    themes.forEach(([k, label, col]) => tw.append(h('button', { class: lsGet('theme', 'mavi') === k ? 'sel' : '', onclick: () => { lsSet('theme', k); applyTheme(); drawT(); } },
      h('i', { style: 'background:' + col }), label)));
  };
  drawT(); b.append(tw);
  b.append(h('p', { class: 'muted' }, 'Karanlık mod iPhone ayarını takip eder.'));

  b.append(h('h4', { class: 'sec' }, 'Okuma'));
  const sw = h('div', { class: 'switch' + (lsGet('wake', true) ? ' on' : '') }, h('i'));
  const wrow = h('button', { class: 'item', onclick: () => { const v = !lsGet('wake', true); lsSet('wake', v); sw.classList.toggle('on', v); if (!v) releaseWake(); } },
    h('div', { class: 'grow' }, h('div', { class: 'l1' }, 'Ekran açık kalsın')), sw);
  b.append(h('div', { class: 'list' }, wrow));

  b.append(h('h4', { class: 'sec' }, 'Seri ve hedef'));
  const gstat = h('div', { class: 'l2' });
  const drawGS = () => { const g = getGoal(); gstat.textContent = g.on ? 'Günde ' + g.value + (g.type === 'sure' ? ' dakika' : ' sayfa') : 'Kapalı. İstersen aç.'; };
  drawGS();
  const asw2 = h('div', { class: 'switch' + (lsGet('achSound', true) ? ' on' : '') }, h('i'));
  b.append(h('div', { class: 'list' },
    h('button', { class: 'item', onclick: showAchievementsPage }, h('div', { class: 'grow l1' }, 'Başarılar ve istatistikler'), '›'),
    h('button', { class: 'item', onclick: async () => { await openGoalMenu(); drawGS(); } }, h('div', { class: 'grow' }, h('div', { class: 'l1' }, 'Günlük hedef'), gstat), '›'),
    h('button', { class: 'item', onclick: () => { const v = !lsGet('achSound', true); lsSet('achSound', v); asw2.classList.toggle('on', v); if (v) playChime(); } },
      h('div', { class: 'grow' }, h('div', { class: 'l1' }, 'Başarı sesi'), h('div', { class: 'l2' }, 'iPhone sessiz moddaysa ses çalmaz.')), asw2)));
  b.append(h('p', { class: 'muted' }, 'Kitap açıkken ve ekrana dokunuyorken süre kendiliğinden sayılır. Günde en az 1 dk okuyunca seri artar.'));

  b.append(h('h4', { class: 'sec' }, 'Yapay zeka limiti'));
  b.append(AIQ.bar(false));
  b.append(h('p', { class: 'muted' }, 'Çeviri ve kelime anlamı için günlük ücretsiz hakkın. Dolunca ücretsiz genel çeviri kullanılır.'));

  b.append(h('h4', { class: 'sec' }, 'Yardım'));
  b.append(h('div', { class: 'list' },
    h('button', { class: 'item', onclick: () => { document.querySelectorAll('.sheet').forEach(s => s.remove()); tourStart(); } },
      h('div', { class: 'grow' }, h('div', { class: 'l1' }, 'Uygulama tanıtımı'), h('div', { class: 'l2' }, 'Tüm özellikleri adım adım gösteren kısa tur.')), '›')));

  b.append(h('h4', { class: 'sec' }, 'Kayıtlar'));
  const list = h('div', { class: 'list' });
  list.append(h('button', { class: 'item', onclick: showHistory }, h('div', { class: 'grow l1' }, 'Okuma geçmişi ve ortalama'), '›'));
  list.append(h('button', { class: 'item', onclick: showTrash }, h('div', { class: 'grow l1' }, 'Silinenler'), '›'));
  b.append(list);

  b.append(h('h4', { class: 'sec' }, 'Yedek'));
  const l2 = h('div', { class: 'list' });
  l2.append(h('button', { class: 'item', onclick: doBackup }, h('div', { class: 'grow' }, h('div', { class: 'l1' }, 'Yedekle'), h('div', { class: 'l2' }, 'Sayfa konumları, yer imleri ve okuma geçmişi. PDF\'ler dahil değil. Paylaş menüsünden Drive\'a kaydedebilirsin.'))));
  l2.append(h('button', { class: 'item', onclick: () => $('#restoreInput').click() }, h('div', { class: 'grow' }, h('div', { class: 'l1' }, 'Yedeği geri yükle'), h('div', { class: 'l2' }, 'Önce PDF\'leri tekrar ekle, sonra yedeği yükle. Eşleşme dosya adı ve boyutuna göre yapılır.'))));
  b.append(l2);

  b.append(h('h4', { class: 'sec' }, 'Yedek hatırlatması'));
  const fseg = h('div', { class: 'seg' });
  const drawF = () => {
    fseg.textContent = '';
    [['hafta', 'Haftalık'], ['ay', 'Aylık'], ['kapali', 'Kapalı']].forEach(([k, l]) => fseg.append(h('button', { class: lsGet('backupFreq', 'hafta') === k ? 'sel' : '', onclick: () => { lsSet('backupFreq', k); drawF(); } }, l)));
  };
  drawF(); b.append(fseg);
  const lb = lsGet('lastBackup', 0);
  b.append(h('p', { class: 'muted' }, 'Son yedek: ' + (lb ? new Date(lb).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' }) : 'henüz yok')));

  b.append(h('h4', { class: 'sec' }, 'Google Drive yedeği'));
  b.append(h('p', { class: 'muted' }, 'Yedek, Drive\'da "Okuyucu Yedek" klasörüne gider: kitapların PDF\'leri, okuma konumu, yer imleri, seri, hedef ve okuma hızın. Yeni kurulumda "Drive\'dan geri yükle" ile hepsi geri gelir. PDF\'ler büyük olabilir, Wi-Fi\'deyken yedekle.'));
  const dstat = h('p', { class: 'muted' }, lsGet('driveStatus', 'Bağlı değil.'));
  const asw = h('div', { class: 'switch' + (driveAutoOn() ? ' on' : '') }, h('i'));
  const refresh = () => { dstat.textContent = lsGet('driveStatus', ''); };
  b.append(h('div', { class: 'list', style: 'margin-top:8px' },
    h('button', { class: 'item', onclick: async () => { dstat.textContent = 'Yedekleniyor…'; await driveBackupUI(true); refresh(); } },
      h('div', { class: 'grow' }, h('div', { class: 'l1' }, 'Şimdi yedekle'), h('div', { class: 'l2' }, 'PDF\'ler dahil, Drive\'a bağlanır. Wi-Fi\'deyken yap.'))),
    h('button', { class: 'item', onclick: async () => { dstat.textContent = 'Yedekleniyor…'; await driveBackupUI(false); refresh(); } },
      h('div', { class: 'grow' }, h('div', { class: 'l1' }, 'Sadece bilgileri yedekle'), h('div', { class: 'l2' }, 'Küçük, birkaç KB. PDF yüklemez.'))),
    h('button', { class: 'item', onclick: async () => { await driveRestore(); refresh(); } },
      h('div', { class: 'grow' }, h('div', { class: 'l1' }, 'Drive\'dan geri yükle'), h('div', { class: 'l2' }, 'Kitapları, konumları, seriyi ve ayarları geri getirir.'))),
    h('button', { class: 'item', onclick: () => { const v = !driveAutoOn(); lsSet('driveAuto', v); asw.classList.toggle('on', v); } },
      h('div', { class: 'grow' }, h('div', { class: 'l1' }, 'Günde bir kez yedek sor'), h('div', { class: 'l2' }, 'Uygulamayı ilk açtığında günde bir kez.')), asw)),
    dstat);
}

async function showHistory() {
  const sh = sheet('Okuma geçmişi');
  const ses = (await DB.all('sessions')).sort((a, b) => b.date - a.date);
  const withW = ses.filter(s => s.words != null && s.words > 0);
  const tw = withW.reduce((s, x) => s + x.words, 0), tsec = withW.reduce((s, x) => s + x.seconds, 0);
  const avg = tsec ? Math.round(tw / (tsec / 60)) : null;
  sh.body.append(h('div', { class: 'stat' },
    h('b', {}, avg != null ? avg : '—'), ' kelime/dk (genel ortalama)', h('br'),
    ses.length + ' okuma · toplam ' + fmtDur(ses.reduce((s, x) => s + x.seconds, 0))));
  const list = h('div', { class: 'list', style: 'margin-top:12px' });
  if (!ses.length) list.append(h('p', { class: 'muted' }, 'Henüz kayıt yok. Okurken yuvarlak kronometre butonunu kullan.'));
  ses.forEach(s => list.append(h('div', { class: 'item' }, h('div', { class: 'grow' },
    h('div', { class: 'l1' }, s.bookName),
    h('div', { class: 'l2' }, new Date(s.date).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' }) + ' · ' + fmtDur(s.seconds) + ' · ' + (s.words != null ? s.words + ' kelime' : 'kelime yok') + (s.wpm != null ? ' · ' + s.wpm + ' kelime/dk' : ''))),
    h('button', { class: 'btn danger', onclick: async e => { await DB.del('sessions', s.id); S.sessions = S.sessions.filter(x => x.id !== s.id); sh.close(); showHistory(); } }, 'Sil'))));
  sh.body.append(list);
}

function showTrash() {
  const sh = sheet('Silinenler');
  const draw = () => {
    sh.body.textContent = '';
    const arr = S.books.filter(b => b.deletedAt).sort((a, b) => b.deletedAt - a.deletedAt);
    if (!arr.length) sh.body.append(h('p', { class: 'muted' }, 'Silinen kitap yok.'));
    const list = h('div', { class: 'list' });
    arr.forEach(bk => list.append(h('div', { class: 'item' },
      h('div', { class: 'grow' }, h('div', { class: 'l1' }, bk.name), h('div', { class: 'l2' }, 'Silindi: ' + fmtAgo(bk.deletedAt))),
      h('button', { class: 'btn', onclick: async () => { bk.deletedAt = null; await DB.put('books', bk); renderLibrary(); draw(); } }, 'Geri al'),
      h('button', { class: 'btn danger', onclick: async () => {
        const r = await modal({ title: 'Kalıcı olarak silinsin mi?', text: '"' + bk.name + '" ve yer imleri tamamen silinir. Bu geri alınamaz.', buttons: [{ id: 'y', label: 'Kalıcı sil', danger: true }, { id: 'n', label: 'Vazgeç' }] });
        if (r.id !== 'y') return;
        await DB.del('books', bk.id); await DB.del('files', bk.id);
        for (const m of await DB.byBook('bookmarks', bk.id)) await DB.del('bookmarks', m.id);
        S.books = S.books.filter(x => x !== bk); draw();
      } }, 'Sil'))));
    sh.body.append(list);
  };
  draw();
}

/* yedek */
async function buildBackup() {
  const books = [];
  for (const b of S.books) {
    const bm = await DB.byBook('bookmarks', b.id);
    books.push({ name: b.orig || b.name, title: b.name, driveId: b.driveId || null, size: b.size, pages: b.pages, pos: b.pos, progress: b.progress, lastRead: b.lastRead, seconds: b.seconds, finished: b.finished, deleted: !!b.deletedAt, deletedAt: b.deletedAt || null, bookmarks: bm.map(m => ({ page: m.page, date: m.date })) });
  }
  const sessions = (await DB.all('sessions')).map(s => ({ bookName: s.bookName, bookSize: s.bookSize, date: s.date, seconds: s.seconds, words: s.words, wpm: s.wpm }));
  saveDaily();
  return JSON.stringify({ app: 'kitap-okuyucu', version: 3, date: Date.now(), books, sessions, daily: DAILY, goal: getGoal(),
    ach: { earned: getAch().earned }, bestStreak: lsGet('bestStreak', 0),
    prefs: { theme: lsGet('theme', 'mavi'), bright: lsGet('bright', 100), warm: lsGet('warm', 0), achSound: lsGet('achSound', true), wake: lsGet('wake', true), backupFreq: lsGet('backupFreq', 'hafta'), zoom: lsGet('zoom', 1), tourDone: lsGet('tourDone', false), tourOffered: lsGet('tourOffered', false), driveAuto: driveAutoOn() } });
}
async function doBackup() {
  const json = await buildBackup();
  const fname = 'okuyucu-yedek-' + new Date().toISOString().slice(0, 10) + '.json';
  const file = new File([json], fname, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: fname });
      lsSet('lastBackup', Date.now()); return;
    }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = h('a', { href: URL.createObjectURL(file), download: fname });
  document.body.append(a); a.click(); a.remove();
  lsSet('lastBackup', Date.now());
}
/* hatırlatma */
async function maybeBackupReminder() {
  const f = lsGet('backupFreq', 'hafta');
  if (f === 'kapali' || !S.books.length) return;
  const period = (f === 'ay' ? 30 : 7) * 864e5;
  const last = lsGet('lastBackup', 0) || lsGet('firstRun', Date.now());
  if (Date.now() - last < period || Date.now() < lsGet('backupSnooze', 0)) return;
  const r = await modal({ title: 'Yedek zamanı', text: 'Son yedeğinden bu yana ' + Math.floor((Date.now() - last) / 864e5) + ' gün geçti. Yedeği Drive\'a kaydetmek ister misin?',
    buttons: [{ id: 'now', label: 'Şimdi yedekle', primary: true }, { id: 'later', label: 'Yarın hatırlat' }] });
  if (r.id === 'now') doBackup(); else lsSet('backupSnooze', Date.now() + 864e5);
}

/* Google Drive (deneysel) */
const DRIVE_CID = '1057961440597-vpejh576rq30v6opsci46bpadr4k380d.apps.googleusercontent.com';   // herkese açık istemci kimliği (gizli değil)
const driveCid = () => lsGet('driveClientId', '') || DRIVE_CID;
let gsiP = null, gTok = null;
function loadGsi() {
  if (gsiP) return gsiP;
  gsiP = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = res; s.onerror = () => { gsiP = null; rej(new Error('Google giriş betiği yüklenemedi (internet?)')); };
    document.head.append(s);
  });
  return gsiP;
}
function driveToken(interactive) {
  return new Promise(async (res, rej) => {
    if (gTok && gTok.exp > Date.now() + 60000) return res(gTok.t);
    const cid = driveCid();
    if (!cid) return rej(new Error('İstemci kimliği girilmemiş'));
    try { await loadGsi(); } catch (e) { return rej(e); }
    const to = setTimeout(() => rej(new Error('Giriş zaman aşımı')), 60000);
    const tc = google.accounts.oauth2.initTokenClient({
      client_id: cid, scope: 'https://www.googleapis.com/auth/drive.file',
      callback: r => { clearTimeout(to); if (r.error) rej(new Error(r.error)); else { gTok = { t: r.access_token, exp: Date.now() + (r.expires_in || 3600) * 1000 }; res(gTok.t); } },
      error_callback: e => { clearTimeout(to); rej(new Error((e && e.type) || 'giriş iptal edildi')); },
    });
    tc.requestAccessToken({ prompt: interactive ? '' : 'none' });
  });
}
/* Drive: klasör, yükleme, indirme */
const DAPI = 'https://www.googleapis.com/drive/v3/files';
const DAUTH = tok => ({ Authorization: 'Bearer ' + tok });
async function dJson(r, what) {
  if (!r.ok) { let t = ''; try { t = (await r.text()).slice(0, 140); } catch (e) {} throw new Error(what + ' hatası ' + r.status + (t ? ' · ' + t : '')); }
  return r.json();
}
async function driveFind(tok, name, parent) {
  const q = "name='" + name.replace(/'/g, "\\'") + "' and trashed=false" + (parent ? " and '" + parent + "' in parents" : '');
  const d = await dJson(await fetch(DAPI + '?q=' + encodeURIComponent(q) + '&fields=files(id,size)', { headers: DAUTH(tok) }), 'Drive arama');
  return (d.files || [])[0] || null;
}
async function driveFolder(tok, create) {
  const q = "name='Okuyucu Yedek' and mimeType='application/vnd.google-apps.folder' and trashed=false";
  const d = await dJson(await fetch(DAPI + '?q=' + encodeURIComponent(q) + '&fields=files(id)', { headers: DAUTH(tok) }), 'Drive klasör arama');
  if (d.files && d.files[0]) return d.files[0].id;
  if (!create) return null;
  const c = await dJson(await fetch(DAPI + '?fields=id', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, DAUTH(tok)),
    body: JSON.stringify({ name: 'Okuyucu Yedek', mimeType: 'application/vnd.google-apps.folder' }) }), 'Drive klasör oluşturma');
  return c.id;
}
/* küçük dosya: tek istek; büyük dosya: devam ettirilebilir yükleme */
async function driveUpload(tok, { name, parent, blob, mime, id }) {
  const meta = id ? { name } : { name, parents: [parent] };
  const base = 'https://www.googleapis.com/upload/drive/v3/files' + (id ? '/' + id : '');
  if (blob.size <= 4 * 1024 * 1024) {
    const bd = 'okuyucu' + uid();
    const body = new Blob(['--' + bd + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + bd + '\r\nContent-Type: ' + mime + '\r\n\r\n', blob, '\r\n--' + bd + '--']);
    return dJson(await fetch(base + '?uploadType=multipart&fields=id,size', { method: id ? 'PATCH' : 'POST', headers: Object.assign({ 'Content-Type': 'multipart/related; boundary=' + bd }, DAUTH(tok)), body }), 'Drive yükleme');
  }
  const init = await fetch(base + '?uploadType=resumable&fields=id,size', { method: id ? 'PATCH' : 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': mime, 'X-Upload-Content-Length': String(blob.size) }, DAUTH(tok)), body: JSON.stringify(meta) });
  if (!init.ok) throw new Error('Drive yükleme oturumu hatası ' + init.status);
  const loc = init.headers.get('Location');
  if (!loc) throw new Error('Büyük dosya için yükleme adresi alınamadı');
  return dJson(await fetch(loc, { method: 'PUT', headers: { 'Content-Type': mime }, body: blob }), 'Drive yükleme');
}
const fmtNow = t => new Date(t).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });
/* withPdfs: yüklenmemiş PDF'leri de yükle. Sonuç: {ok, up, failed, err} */
async function driveBackup(interactive, withPdfs, showProg) {
  let up = 0, failed = 0, err = '';
  try {
    const tok = await driveToken(interactive);
    const folder = await driveFolder(tok, true);
    if (withPdfs) {
      const todo = S.books.filter(b => !b.driveId);
      for (let i = 0; i < todo.length; i++) {
        const bk = todo[i];
        if (showProg) loading('PDF yükleniyor ' + (i + 1) + '/' + todo.length + ' · ' + bk.name);
        try {
          const f = await DB.get('files', bk.id);
          if (!f) continue;
          const res = await driveUpload(tok, { name: 'kitap-' + bk.id + '.pdf', parent: folder, blob: f.blob, mime: 'application/pdf' });
          bk.driveId = res.id; await DB.put('books', bk); up++;
        } catch (e) { failed++; err = e.message || String(e); console.error(e); }
      }
    }
    if (showProg) loading('Bilgiler yükleniyor…');
    const json = await buildBackup();
    const old = await driveFind(tok, 'okuyucu-yedek.json', folder);
    await driveUpload(tok, { name: 'okuyucu-yedek.json', parent: folder, blob: new Blob([json], { type: 'application/json' }), mime: 'application/json', id: old && old.id });
    const now = Date.now();
    lsSet('lastBackup', now); lsSet('lastDrive', now);
    lsSet('driveStatus', 'Son Drive yedeği: ' + fmtNow(now) + (failed ? ' · ' + failed + ' PDF yüklenemedi' : ''));
    return { ok: true, up, failed, err };
  } catch (e) {
    err = e.message || String(e);
    lsSet('driveStatus', 'Drive yedeği başarısız: ' + err + (interactive ? '' : ' (Ayarlar\'dan elle bağlan.)'));
    return { ok: false, up, failed, err };
  } finally { if (showProg) loading(''); }
}
async function driveBackupUI(withPdfs) {
  const r = await driveBackup(true, withPdfs, true);
  renderLibrary();
  if (r.ok) await modal({ title: 'Drive yedeği tamam', text: 'Konum, yer imi, seri ve okuma hızın yedeklendi.' + (withPdfs ? '\n' + r.up + ' PDF yüklendi' + (r.failed ? ', ' + r.failed + ' PDF yüklenemedi (' + r.err + ')' : '') + '.' : '') });
  else await modal({ title: 'Yedeklenemedi', text: r.err });
  return r;
}
const driveAutoOn = () => lsGet('driveAuto', !!lsGet('lastDrive', 0));
/* günde bir kez: PDF yükleme gerekiyorsa Wi-Fi'de misin diye sorar, gerekmiyorsa sessizce küçük yedek alır */
async function maybeDriveDaily() {
  if (!driveAutoOn() || !driveCid() || !S.books.length || TOUR.active) return;
  const day = dayKey();
  if (lsGet('driveAskDay', '') === day) return;
  lsSet('driveAskDay', day);
  const pending = S.books.filter(b => !b.driveId).length;
  if (!pending) { driveBackup(false, false, false); return; }
  const r = await modal({ title: 'Günlük yedek', text: 'Konum, seri, okuma hızı ve yer imlerini Drive\'a yedekleyelim mi?\n\n' + pending + ' kitabın PDF\'i de yüklenecek. Dosyalar büyük olabilir, Wi-Fi\'de misin?',
    buttons: [{ id: 'all', label: 'Evet, Wi-Fi\'deyim', primary: true }, { id: 'small', label: 'Sadece küçük bilgiler' }, { id: 'no', label: 'Şimdi değil' }] });
  if (r.id === 'all') await driveBackupUI(true);
  else if (r.id === 'small') await driveBackupUI(false);
}

/* yedeği uygula (dosyadan ya da Drive'dan) */
async function applyBackup(data) {
  if (!data || data.app !== 'kitap-okuyucu') throw new Error('Bu bir Okuyucu yedeği değil.');
  let matched = 0, missing = 0;
  for (const bb of data.books) {
    const b = S.books.find(x => (x.orig || x.name) === bb.name && x.size === bb.size);
    if (!b) { missing++; continue; }
    if (bb.title && bb.title !== b.name) { if (!b.orig) b.orig = b.name; b.name = bb.title; }
    if (bb.driveId && !b.driveId) b.driveId = bb.driveId;
    if (bb.deleted && !b.deletedAt) b.deletedAt = bb.deletedAt || Date.now();
    b.pos = bb.pos; b.progress = bb.progress; b.lastRead = bb.lastRead; b.seconds = Math.max(b.seconds || 0, bb.seconds || 0); b.finished = bb.finished;
    await DB.put('books', b);
    for (const m of await DB.byBook('bookmarks', b.id)) await DB.del('bookmarks', m.id);
    for (const m of bb.bookmarks) await DB.put('bookmarks', { bookId: b.id, page: m.page, date: m.date });
    lsSet('pos_' + b.id, { pos: b.pos, t: Date.now() });
    matched++;
  }
  const have = new Set((await DB.all('sessions')).map(s => s.date + '|' + s.bookName));
  let ns = 0;
  for (const s of data.sessions || []) {
    if (have.has(s.date + '|' + s.bookName)) continue;
    const b = S.books.find(x => (x.orig || x.name) === s.bookName && x.size === s.bookSize) || S.books.find(x => x.name === s.bookName && x.size === s.bookSize);
    await DB.put('sessions', Object.assign({}, s, { bookId: b ? b.id : null })); ns++;
  }
  for (const k in (data.daily || {})) {
    const d = data.daily[k], c = DAILY[k] || (DAILY[k] = { sec: 0, pg: 0 });
    c.sec = Math.max(c.sec, d.sec || 0); c.pg = Math.max(c.pg, d.pg || 0); dailyDirty = true;
  }
  if (data.goal && data.goal.value) lsSet('goal', data.goal);
  if (data.ach && data.ach.earned) { const A = getAch(); for (const m in data.ach.earned) if (!A.earned[m]) A.earned[m] = data.ach.earned[m]; lsSet('ach', A); }
  if (data.bestStreak > lsGet('bestStreak', 0)) lsSet('bestStreak', data.bestStreak);
  if (data.prefs) { for (const k of ['theme', 'bright', 'warm', 'achSound', 'wake', 'backupFreq', 'zoom', 'tourDone', 'tourOffered', 'driveAuto']) if (data.prefs[k] !== undefined) lsSet(k, data.prefs[k]); S.zoom = lsGet('zoom', 1); applyTheme(); applyBright(); }
  saveDaily(); await loadSessions();
  renderLibrary();
  return { matched, missing, ns };
}
async function doRestore(file) {
  try {
    const r = await applyBackup(JSON.parse(await file.text()));
    await modal({ title: 'Yedek yüklendi', text: r.matched + ' kitap eşleşti, ' + r.ns + ' okuma kaydı eklendi.' + (r.missing ? '\n' + r.missing + ' kitap kitaplıkta yok. O PDF\'leri ekleyip yedeği tekrar yükle.' : '') });
  } catch (e) { await modal({ title: 'Yedek yüklenemedi', text: String(e.message || e) }); }
}
/* Drive'dan tam geri yükleme: eksik kitapların PDF'lerini indirir, sonra konum, seri, hız vb. uygular */
async function driveRestore() {
  try {
    loading('Drive\'a bağlanılıyor…');
    const tok = await driveToken(true);
    const folder = await driveFolder(tok, false);
    let f = folder ? await driveFind(tok, 'okuyucu-yedek.json', folder) : null;
    if (!f) f = await driveFind(tok, 'okuyucu-yedek.json', null);   // eski sürüm yedeği
    if (!f) { loading(''); await modal({ title: 'Yedek bulunamadı', text: 'Drive\'da Okuyucu yedeği yok. Daha önce yedek aldığın Google hesabıyla bağlandığından emin ol.' }); return; }
    loading('Yedek okunuyor…');
    const rr = await fetch(DAPI + '/' + f.id + '?alt=media', { headers: DAUTH(tok) });
    if (!rr.ok) throw new Error('Yedek indirilemedi (' + rr.status + ')');
    const data = JSON.parse(await rr.text());
    if (data.app !== 'kitap-okuyucu') throw new Error('Bu bir Okuyucu yedeği değil.');
    const need = data.books.filter(bb => bb.driveId && !S.books.find(x => (x.orig || x.name) === bb.name && x.size === bb.size));
    lsSet('tourOffered', true);
    let got = 0, fail = 0;
    for (let i = 0; i < need.length; i++) {
      const bb = need[i];
      loading('Kitap indiriliyor ' + (i + 1) + '/' + need.length + ' · ' + (bb.title || bb.name));
      try {
        const r = await fetch(DAPI + '/' + bb.driveId + '?alt=media', { headers: DAUTH(tok) });
        if (!r.ok) throw new Error('indirme ' + r.status);
        const blob = await r.blob();
        await addFiles([new File([blob], bb.name + '.pdf', { type: 'application/pdf' })]);
        got++;
      } catch (e) { fail++; console.error(e); }
    }
    loading('Bilgiler uygulanıyor…');
    const r = await applyBackup(data);
    loading('');
    await modal({ title: 'Drive\'dan geri yüklendi', text: got + ' kitap indirildi' + (fail ? ', ' + fail + ' kitap indirilemedi' : '') + '.\n' + r.matched + ' kitabın konumu ve yer imleri geri geldi, ' + r.ns + ' okuma kaydı eklendi.' + (r.missing ? '\n' + r.missing + ' kitabın PDF\'i Drive\'da yoktu.' : '') });
    lsSet('driveAuto', true);
  } catch (e) {
    loading('');
    await modal({ title: 'Geri yüklenemedi', text: String(e.message || e) });
  }
}

/* ---------- bağlantılar ---------- */
function wire() {
  setIcon($('#btnAdd'), 'plus'); setIcon($('#btnSettings'), 'gear');
  setIcon($('#btnSearch'), 'search'); setIcon($('#btnMark'), 'mark');
  setIcon($('#btnMarks'), 'marks'); setIcon($('#btnBright'), 'sun'); setIcon($('#btnLibSearch'), 'search');
  $('#backIcon').append(icon('back')); updateFab();
  $('#btnLibSearch').addEventListener('click', () => { $('#libScroll').scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(() => $('#libSearch').focus(), 250); });
  $('#libSearch').addEventListener('input', e => { S.libQuery = e.target.value; renderLibrary(); if (e.target.value.length >= 1) tourNotify('libsearch'); });
  $('#libScroll').addEventListener('scroll', e => $('#libNav').classList.toggle('solid', e.target.scrollTop > 40), { passive: true });
  $('#btnBright').addEventListener('click', e => { e.stopPropagation(); $('#timerPanel').hidden = true; const p = $('#brightPanel'); p.hidden = !p.hidden; clearTimeout(barTimer); if (!p.hidden) tourNotify('bright'); });
  $('#brightSlider').addEventListener('input', e => { lsSet('bright', +e.target.value); applyBright(); });
  $('#warmSlider').addEventListener('input', e => { lsSet('warm', +e.target.value); applyBright(); });
  const pick = () => $('#fileInput').click();
  $('#btnAdd').addEventListener('click', pick);
  $('#btnAdd2').addEventListener('click', pick);
  $('#btnSettings').addEventListener('click', showSettings);
  $('#fileInput').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) addFiles(f); });
  $('#restoreInput').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) doRestore(f); });
  $('#btnBack').addEventListener('click', closeBook);
  $('#btnSearch').addEventListener('click', showSearch);
  $('#btnMark').addEventListener('click', toggleMark);
  $('#btnMarks').addEventListener('click', showMarks);
  $('#btnGoto').addEventListener('click', async () => {
    const r = await modal({ title: 'Sayfaya git', text: '1 – ' + S.n, input: { type: 'number', inputmode: 'numeric', min: '1', max: String(S.n), placeholder: 'Sayfa numarası' },
      buttons: [{ id: 'go', label: 'Git', primary: true }, { id: 'cancel', label: 'Vazgeç' }] });
    const v = parseInt(r.value, 10);
    if (r.id === 'go' && v >= 1) gotoPage(v - 1);
  });
  const sl = $('#slider');
  sl.addEventListener('input', () => { $('#btnGoto').textContent = sl.value + ' / ' + S.n; clearTimeout(barTimer); });
  sl.addEventListener('change', () => { gotoPage(+sl.value - 1); tourNotify('slider'); });
  document.addEventListener('click', e => {
    const p = $('#timerPanel');
    if (!p.hidden && e.target.isConnected && !p.contains(e.target) && !$('#btnTimer').contains(e.target)) p.hidden = true;
  });
}

/* ---------- TANITIM TURU ---------- */
const TOUR = { active: false, i: 0, bookId: null, orig: null, marks: [], timerTouched: false, notifyT: 0, placeT: 0 };
let tourEl = null;
function tourNotify(kind) {
  if (!TOUR.active) return;
  const st = TOUR_STEPS[TOUR.i];
  if (st && st.wait === kind) {
    clearTimeout(TOUR.notifyT);
    const at = TOUR.i;
    TOUR.notifyT = setTimeout(() => { if (TOUR.active && TOUR.i === at) tourGo(at + 1); }, 700);
  }
}
const centerRect = () => ({ left: 22, top: window.innerHeight * 0.2, width: window.innerWidth - 44, height: window.innerHeight * 0.42 });
const TOUR_STEPS = [
  { view: 'lib', title: 'Hoş geldin', text: 'Kısa bir turla bütün özellikleri birlikte deneyelim. Her adımda İleri\'ye basabilir ya da gösterileni gerçekten deneyebilirsin.', tip: 'İstediğin an sağ üstten Geç diyebilirsin.' },
  { view: 'lib', target: () => $('.card'), title: 'Kitaplığın', text: 'Eklediğin kitaplar burada. Kartta ilerleme, son okuma ve kalan süre görünür.', tip: 'Aşağı kaydırdıkça üstteki başlık küçülür.' },
  { view: 'lib', target: () => $('.card .more'), wait: 'menu', title: 'Kitap menüsü', text: '⋯ düğmesine dokun. Detaylar\'da ortalama okuma hızını görürsün.', tip: 'Normalde buradan kitabı silebilir ya da "Bitti" işaretleyebilirsin. Turda gizli.' },
  { view: 'lib', target: () => $('#libSearchRow'), wait: 'libsearch', exit: () => { S.libQuery = ''; $('#libSearch').value = ''; renderLibrary(); }, title: 'Kitap arama', text: 'Kitap adından arayabilirsin. Birkaç harf yaz.', tip: 'Üstteki büyüteç simgesi seni buraya getirir.' },
  { view: 'lib', target: () => $('#btnAdd'), title: 'Kitap ekle', text: '+ düğmesiyle Dosyalar uygulamasından yeni PDF seçersin.', tip: 'Aynı anda birden fazla PDF seçebilirsin.' },
  { view: 'lib', target: () => $('#goalStrip'), title: 'Seri ve başarılar', text: 'Kaç gündür arka arkaya okuduğun ve kazandığın madalyalar burada.', tip: 'Şeride dokununca Başarılar sayfası açılır. İstersen oradan günlük hedef de ekleyebilirsin.' },
  { view: 'lib', target: () => $('#btnSettings'), title: 'Ayarlar', text: 'Tema, ekran, günlük hedef, yedek ve bu tanıtım burada.', tip: 'Yedeği ara sıra Drive\'a kaydetmeyi unutma.' },
  { view: 'lib', target: () => $('.card'), wait: 'opened', title: 'Kitabı aç', text: 'Kitaba dokun. Kaldığın sayfadan devam eder.', tip: 'Kapatınca konumun kendiliğinden kaydedilir.' },
  { view: 'reader', bars: false, target: () => $('#pageHap'), title: 'Sayfa göstergesi', text: 'Okurken ekranda sadece bu küçük gösterge durur.', tip: 'Kronometre çalışırken süre de yanında görünür.' },
  { view: 'reader', bars: false, target: centerRect, wait: 'bars', title: 'Araçları aç', text: 'Sayfaya bir kez dokun, çubuklar açılsın.', tip: 'Tekrar dokununca gizlenir.' },
  { view: 'reader', bars: true, target: () => $('#botbar .row'), wait: 'slider', title: 'Sayfaya atla', text: 'Kaydırıcıyı sürükle.', tip: 'Soldaki sayıya dokunursan sayfa numarası yazarsın.' },
  { view: 'reader', bars: false, target: centerRect, wait: 'zoom', title: 'Yakınlaştır', text: 'İki parmağınla sayfayı aç ya da kapa. Parmakların hareket ederken sayfa büyür.', tip: 'Yakınlaşınca tek parmakla yana kaydırabilirsin.' },
  { view: 'reader', bars: false, target: centerRect, wait: 'fit', title: 'Çift dokunma', text: 'Sayfaya hızlıca iki kez dokun: metne sığar. Tekrar dokununca geri döner.', tip: 'Kenar boşlukları kırpılır, yazı büyür. Bu kipte sayfa sadece yukarı aşağı kayar.' },
  { view: 'reader', bars: true, target: () => $('#btnBright'), wait: 'bright', title: 'Parlaklık ve sıcak ton', text: 'Güneş simgesine dokun. Gece için parlaklığı azalt, sıcak ton ekle.', tip: 'Sadece sayfayı etkiler, telefonun ayarına dokunmaz.' },
  { view: 'reader', bars: true, target: () => $('#btnMark'), wait: 'mark', title: 'Yer imi', text: 'Bulunduğun sayfaya yer imi koy.', tip: 'Tur bitince bu deneme yer imi silinir.' },
  { view: 'reader', bars: true, target: () => $('#btnMarks'), title: 'Yer imleri', text: 'Tüm yer imlerini listeler. Birine dokununca o sayfaya gidersin.' },
  { view: 'reader', bars: true, target: () => $('#btnSearch'), title: 'Kitapta arama', text: 'Kitap içinde kelime ara. Sonuca dokununca o sayfaya gidersin.', tip: 'Taranmış (fotoğraf) PDF\'lerde çalışmaz.' },
  { view: 'reader', bars: true, target: () => $('#btnTimer'), wait: 'timerpanel', title: 'Kronometre', text: 'Saat simgesine dokun.', tip: 'Okurken ekran kapanmaz.' },
  { view: 'reader', bars: true, target: () => $('#timerPanel'), wait: 'timerstart', pre: () => { renderPanel(); $('#timerPanel').hidden = false; }, title: 'Başlat', text: 'Başlat\'a basıp okumaya başlarsın.', tip: 'Uygulamadan çıkınca kendiliğinden duraklar.' },
  { view: 'reader', bars: true, target: () => $('#timerPanel'), wait: 'timerend', pre: () => { renderPanel(); $('#timerPanel').hidden = false; }, title: 'Duraklat ya da bitir', text: 'Bitir\'e basınca süren, okuduğun kelime ve dakikadaki hızın hesaplanır.', tip: 'Turda bu deneme kaydedilmez.' },
  { view: 'reader', bars: true, target: () => $('#remain'), pre: () => { tourClearTimer(); }, title: 'Kalan süre', text: () => S.wpm ? 'Hızına göre kitabı bitirmene kalan süre burada görünür.' : 'Kronometreyle hızını ölçünce, kitabı bitirmene kalan süre burada görünür.', tip: 'Kitap kartında da aynı tahmin vardır.' },
  { view: 'reader', bars: true, target: () => $('#btnBack'), wait: 'back', title: 'Kitaplığa dön', text: 'Kitaplık\'a dokun.', tip: 'Konumun zaten kayıtlı.' },
  { view: 'lib', end: true, title: 'Hepsi bu', text: 'Artık hazırsın. Bu turu Ayarlar > Uygulama tanıtımı bölümünden istediğin zaman tekrar izleyebilirsin.' },
];

async function offerTour() {
  if (TOUR.active || lsGet('tourOffered', false)) return;
  lsSet('tourOffered', true);
  const r = await modal({ title: 'Uygulamayı tanıtalım mı?', text: 'Kısa bir turla tüm özellikleri gösterelim. İstediğin an Geç diyebilirsin. Ayarlar\'dan tekrar izleyebilirsin.',
    buttons: [{ id: 'go', label: 'Başlat', primary: true }, { id: 'no', label: 'Şimdi değil' }] });
  if (r.id === 'go') tourStart();
}
async function tourStart() {
  if (TOUR.active) return;
  const bk = activeBooks()[0];
  if (!bk) { await modal({ title: 'Önce bir kitap ekle', text: 'Tur, eklediğin bir kitap üzerinde yapılır. + ile bir PDF ekle, sonra tekrar dene.' }); return; }
  if (S.cur) await closeBook();
  Object.assign(TOUR, { active: true, i: -1, bookId: bk.id, marks: [], timerTouched: false,
    orig: { pos: bk.pos || 0, progress: bk.progress || 0, lastRead: bk.lastRead || 0, zoom: S.zoom, bright: lsGet('bright', 100), warm: lsGet('warm', 0) } });
  tourEl = h('div', { id: 'tour' });
  tourEl.addEventListener('click', e => e.stopPropagation());
  document.body.append(tourEl);
  tourGo(0);
}
function tourClearTimer() {
  if (TOUR.timerTouched && T) { T = null; persistT(); clearInterval(tInt); updateFab(); }
  TOUR.timerTouched = false;
  $('#timerPanel').hidden = true;
}
async function tourGo(i) {
  if (!TOUR.active) return;
  clearTimeout(TOUR.notifyT); clearTimeout(TOUR.placeT);
  const prev = TOUR_STEPS[TOUR.i];
  if (prev && prev.exit) prev.exit();
  if (i < 0) i = 0;
  if (i >= TOUR_STEPS.length) { tourEnd(); return; }
  const st = TOUR_STEPS[i];
  TOUR.i = i;
  tourRender(st, false);   // kartı hemen göster, çerçeveyi sonra yerleştir
  if (st.view === 'reader' && !S.cur) await openBook(TOUR.bookId);
  if (st.view === 'lib' && S.cur) await closeBook();
  if (!TOUR.active || TOUR.i !== i) return;
  if (st.view === 'reader') { if (st.bars === true) showBars(false); else if (st.bars === false) hideBars(); }
  if (st.view === 'lib') $('#libScroll').scrollTop = 0;
  if (!st.pre) { $('#timerPanel').hidden = true; if (!(st.target && st.wait === 'bright')) $('#brightPanel').hidden = true; }
  if (st.pre) st.pre();
  TOUR.placeT = setTimeout(() => tourPlace(st), 520);
}
function tourRender(st, placed) {
  const n = TOUR_STEPS.length, last = TOUR.i === n - 1;
  tourEl.textContent = '';
  const hole = h('div', { class: 'th' });
  const bls = [0, 1, 2, 3, 4].map(() => h('div', { class: 'bl' }));
  const card = h('div', { class: 'tc' },
    h('div', { class: 'tn' }, h('span', {}, st.end ? '' : (TOUR.i + 1) + ' / ' + (n - 1)), last ? null : h('button', { class: 'tskip', onclick: () => tourEnd() }, 'Geç')),
    h('div', { class: 'tt' }, st.title),
    h('div', { class: 'tx' }, typeof st.text === 'function' ? st.text() : st.text),
    st.tip ? h('div', { class: 'ti' }, 'İpucu: ' + st.tip) : null,
    st.wait ? h('div', { class: 'td' }, 'Dene, ya da İleri\'ye bas') : null,
    h('div', { class: 'tb' },
      TOUR.i > 0 && !last ? h('button', { class: 'btn', onclick: () => tourGo(TOUR.i - 1) }, 'Geri') : null,
      h('button', { class: 'btn primary', onclick: () => last ? tourEnd() : tourGo(TOUR.i + 1) }, last ? 'Bitir' : 'İleri')));
  tourEl.append(...bls, hole, card);
  tourEl._hole = hole; tourEl._bls = bls; tourEl._card = card;
  // başlangıçta çerçeve yok: tüm ekran kararır
  hole.style.cssText = 'display:none';
  bls[0].style.cssText = 'left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.66)';
  card.style.cssText = 'top:50%;margin-top:-120px';
}
function tourPlace(st) {
  if (!TOUR.active || !tourEl || TOUR_STEPS[TOUR.i] !== st) return;
  const hole = tourEl._hole, bls = tourEl._bls, card = tourEl._card;
  const W = window.innerWidth, H = window.innerHeight;
  let r = null;
  if (st.target) {
    const el = st.target();
    if (el) { r = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : el; if (!r.width && !r.height) r = null; }
  }
  bls.forEach(b => { b.style.cssText = ''; });
  if (!r) {
    hole.style.cssText = 'display:none';
    bls[0].style.cssText = 'left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.66)';
    card.style.cssText = 'top:50%;margin-top:-120px';
    return;
  }
  const pad = st.target && r.left === 22 && r.width === W - 44 ? 0 : 7;
  const x0 = Math.max(0, r.left - pad), y0 = Math.max(0, r.top - pad), x1 = Math.min(W, r.left + r.width + pad), y1 = Math.min(H, r.top + r.height + pad);
  hole.style.cssText = 'left:' + x0 + 'px;top:' + y0 + 'px;width:' + (x1 - x0) + 'px;height:' + (y1 - y0) + 'px';
  // dört engel: delik dışı tıklamaları yutar; etkileşimli adımda delik açık kalır
  bls[0].style.cssText = 'left:0;top:0;right:0;height:' + y0 + 'px';
  bls[1].style.cssText = 'left:0;top:' + y1 + 'px;right:0;bottom:0';
  bls[2].style.cssText = 'left:0;top:' + y0 + 'px;width:' + x0 + 'px;height:' + (y1 - y0) + 'px';
  bls[3].style.cssText = 'left:' + x1 + 'px;top:' + y0 + 'px;right:0;height:' + (y1 - y0) + 'px';
  if (!st.wait) bls[4].style.cssText = 'left:' + x0 + 'px;top:' + y0 + 'px;width:' + (x1 - x0) + 'px;height:' + (y1 - y0) + 'px';
  const mid = (y0 + y1) / 2;
  card.style.cssText = mid > H / 2 ? 'top:calc(env(safe-area-inset-top) + 12px)' : 'bottom:calc(env(safe-area-inset-bottom) + 12px)';
}
window.addEventListener('resize', () => { if (TOUR.active) { const st = TOUR_STEPS[TOUR.i]; setTimeout(() => tourPlace(st), 300); } });
function tourEnd() {
  if (!TOUR.active) return;
  clearTimeout(TOUR.notifyT); clearTimeout(TOUR.placeT);
  const prev = TOUR_STEPS[TOUR.i]; if (prev && prev.exit) prev.exit();
  const o = TOUR.orig, id = TOUR.bookId;
  TOUR.active = false;
  tourClearTimer();
  // denemeleri geri al: yer imi, zoom, parlaklık, konum
  (async () => {
    for (const mid of TOUR.marks) { try { await DB.del('bookmarks', mid); } catch (e) {} }
    if (S.cur) S.bookmarks = S.bookmarks.filter(m => !TOUR.marks.includes(m.id));
    TOUR.marks = [];
    lsSet('bright', o.bright); lsSet('warm', o.warm); applyBright();
    if (S.cur) { const el = sc(); zoomTo(o.zoom, el.clientWidth / 2, el.clientHeight / 2); } else { S.zoom = o.zoom; lsSet('zoom', o.zoom); }
    S.fit = null;
    const bk = S.books.find(b => b.id === id);
    if (bk) {
      bk.pos = o.pos; bk.progress = o.progress; bk.lastRead = o.lastRead;
      lsSet('pos_' + id, { pos: o.pos, t: Date.now() });
      await DB.put('books', bk);
      if (S.cur && S.cur.id === id) { scrollToPos(o.pos); S.pos = o.pos; updateUI(); }
    }
    S.libQuery = ''; $('#libSearch').value = '';
    if (!S.cur) renderLibrary(); else updateUI();
    if (S.cur) updateFab();
  })();
  lsSet('tourDone', true);
  if (tourEl) { const el = tourEl; tourEl = null; el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }
}

async function init() {
  applyTheme();
  wire();
  try { await DB.open(); } catch (e) {
    await modal({ title: 'Depolama açılamadı', text: 'Bu tarayıcı veri saklamayı engelliyor (özel gezinme olabilir).' });
    return;
  }
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
  await loadBooks();
  await loadSessions();
  if (!lsGet('firstRun', 0)) lsSet('firstRun', Date.now());
  applyBright();
  renderLibrary();
  checkAchievements();
  setTimeout(maybeShowAchievement, 900);
  setTimeout(() => { if (achBusy) return; if (driveAutoOn()) maybeDriveDaily(); else maybeBackupReminder(); }, 1800);
  if (T) { if (T.since) { T.acc += Date.now() - T.since; T.since = null; T.segs.push([T.startPos, T.maxPos]); persistT(); } }
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
init();
