'use strict';
/* Pages & Pages – Google ile giriş + bulut senkronu (Firebase Auth + Firestore, ücretsiz) */
(function () {
  const cfg = window.FB_CONFIG;
  if (!cfg) return;
  const V = '10.12.2', base = 'https://www.gstatic.com/firebasejs/' + V + '/';
  const KEYS = ['goal', 'daily', 'bestStreak', 'ach', 'achSound', 'theme', 'zoom', 'timer', 'timerNote', 'bright', 'warm', 'wake'];
  const row = document.createElement('div'); row.id = 'cloudRow';
  const scroll = document.getElementById('libScroll');
  scroll.insertBefore(row, document.getElementById('goalStrip'));
  const bk = b => (b.orig || b.name) + '|' + b.size;
  let auth, db, user = null, ref = null, lastHash = '', t = 0, ready = false;

  function load(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); }); }
  function draw(msg) {
    row.textContent = '';
    if (user) {
      row.append(h('div', { class: 'cloudWho' }, (msg || 'Senkron açık') + ' · ' + (user.displayName || user.email)),
        h('button', { class: 'cloudBtn', onclick: () => { auth.signOut(); } }, 'Çıkış'));
    } else {
      row.append(h('button', { class: 'cloudBtn', onclick: signIn }, 'Google ile giriş yap'),
        h('div', { class: 'cloudWho' }, 'İlerlemen bulutta saklansın'));
    }
  }
  async function signIn() {
    try { await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()); }
    catch (e) { if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') auth.signInWithRedirect(new firebase.auth.GoogleAuthProvider()); else if (e.code !== 'auth/popup-closed-by-user') toast('Giriş yapılamadı'); }
  }
  async function local() {
    const ls = {}; for (const k of KEYS) { const v = localStorage.getItem(k); if (v != null) ls[k] = v; }
    const books = {}; for (const b of S.books) books[bk(b)] = { pos: b.pos || 0, progress: b.progress || 0, seconds: b.seconds || 0, finished: !!b.finished, lastRead: b.lastRead || 0, deletedAt: b.deletedAt || null, name: b.orig || b.name, size: b.size, pages: b.pages };
    let vocab = []; try { vocab = await DB.all('vocab'); } catch (e) {}
    return { ls, books, vocab };
  }
  async function pull() {
    const snap = await ref.get(); const d = snap.exists ? snap.data() : null;
    if (d) {
      if (d.ls) for (const k in d.ls) if (!localStorage.getItem(k) || (d.updated || 0) > +(localStorage.getItem('cloudTs') || 0)) localStorage.setItem(k, d.ls[k]);
      let ch = false;
      for (const b of S.books) {
        const c = d.books && d.books[bk(b)];
        if (c && (c.lastRead || 0) > (b.lastRead || 0)) { b.pos = c.pos; b.progress = c.progress; b.finished = c.finished; b.lastRead = c.lastRead; b.seconds = Math.max(b.seconds || 0, c.seconds || 0); await DB.put('books', b); ch = true; }
      }
      let vadd = 0;
      if (d.vocab && d.vocab.length) {
        const have = new Set(((await DB.all('vocab').catch(() => [])) || []).map(x => x.id));
        for (const r of d.vocab) if (r && r.id && !have.has(r.id)) { await DB.put('vocab', r); vadd++; }
      }
      localStorage.setItem('cloudTs', String(d.updated || 0));
      if (ch) renderLibrary();
      if (vadd) { await push(true); location.reload(); return; }
    }
    await push(true);
  }
  async function push(force) {
    if (!user || !ref) return;
    const data = await local(), hs = JSON.stringify(data);
    if (!force && hs === lastHash) return;
    lastHash = hs;
    const updated = Date.now();
    try { await ref.set({ ...data, updated }); localStorage.setItem('cloudTs', String(updated)); draw('Senkron açık'); }
    catch (e) { draw('Senkron hatası'); }
  }
  (async () => {
    try {
      await load(base + 'firebase-app-compat.js'); await load(base + 'firebase-auth-compat.js'); await load(base + 'firebase-firestore-compat.js');
      firebase.initializeApp(cfg); auth = firebase.auth(); db = firebase.firestore();
      draw();
      auth.onAuthStateChanged(async u => {
        user = u; ref = u ? db.collection('users').doc(u.uid) : null; draw(u ? 'Eşitleniyor…' : '');
        if (u) { try { await pull(); } catch (e) { draw('Senkron hatası'); } }
      });
      setInterval(() => push(false), 20000);
      document.addEventListener('visibilitychange', () => { if (document.hidden) push(false); });
    } catch (e) { row.remove(); }
  })();
})();
