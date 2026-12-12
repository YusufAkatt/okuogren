'use strict';
/* Pages & Pages: kelime anlamı paneli, kelime defteri ve aralıklı tekrar kartları.
   Veri şimdilik cihazda (IndexedDB 'vocab'). okuogren.js'den sonra, app.js'den önce yüklenir;
   app.js'deki h(), S, sc(), DB, sheet(), toast(), setIcon() vb. çağrı anında hazırdır. */
const KW = (() => {
  const POS_TR = { noun: 'isim', verb: 'fiil', adjective: 'sıfat', adverb: 'zarf', pronoun: 'zamir', preposition: 'edat',
    conjunction: 'bağlaç', interjection: 'ünlem', exclamation: 'ünlem', article: 'tanımlık', determiner: 'belirteç', numeral: 'sayı' };
  const DAY = 864e5;
  let cache = [];                      // defterdeki kelimeler
  let loaded = false;

  /* ---------- veri ---------- */
  const keyOf = w => w.toLowerCase().replace(/[’]/g, "'");
  async function load() {
    try { cache = await DB.all('vocab'); } catch (e) { cache = []; }
    loaded = true; renderStrip();
  }
  const find = w => cache.find(x => x.id === keyOf(w));
  const dueList = () => cache.filter(x => x.due <= Date.now()).sort((a, b) => a.due - b.due);
  async function save(rec) {
    const i = cache.findIndex(x => x.id === rec.id);
    if (i >= 0) cache[i] = rec; else cache.push(rec);
    try { await DB.put('vocab', rec); } catch (e) { toast('Kaydedilemedi'); }
    renderStrip();
  }
  async function remove(id) {
    cache = cache.filter(x => x.id !== id);
    try { await DB.del('vocab', id); } catch (e) {}
    renderStrip();
  }

  /* ---------- anlam kaynakları ---------- */
  async function fetchJson(url) {
    const r = await fetch(url); if (!r.ok) throw new Error('http-' + r.status);
    return r.json();
  }
  /* ücretsiz sözlük: okunuş, tür, İngilizce tanım, örnek */
  async function dictLookup(word) {
    const w = word.toLowerCase();
    const tries = [w];
    if (/ies$/.test(w)) tries.push(w.slice(0, -3) + 'y');
    if (/(es|s)$/.test(w)) tries.push(w.replace(/es$/, ''), w.replace(/s$/, ''));
    if (/ed$/.test(w)) tries.push(w.slice(0, -2), w.slice(0, -1));
    if (/ing$/.test(w)) tries.push(w.slice(0, -3), w.slice(0, -3) + 'e');
    if (/ly$/.test(w)) tries.push(w.slice(0, -2));
    for (const t of [...new Set(tries)]) {
      if (t.length < 2) continue;
      try {
        const j = await fetchJson('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(t));
        const e = j[0]; if (!e) continue;
        const ph = (e.phonetic || (e.phonetics || []).map(p => p.text).find(Boolean) || '');
        const m = (e.meanings || [])[0] || {};
        const d = (m.definitions || [])[0] || {};
        let ex = d.example || '';
        if (!ex) for (const mm of e.meanings || []) { const x = (mm.definitions || []).find(z => z.example); if (x) { ex = x.example; break; } }
        return { okunus: ph, tur: POS_TR[m.partOfSpeech] || m.partOfSpeech || '', tanim: d.definition || '', ornek: ex, kok: t };
      } catch (e) {}
    }
    return null;
  }
  /* ücretsiz çeviri: ana anlam + diğer anlamlar */
  async function freeWord(word) {
    const j = await fetchJson('https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=tr&dt=t&dt=bd&q=' + encodeURIComponent(word));
    const anlam = (j[0] || []).map(x => x[0]).join('');
    const alt = [];
    for (const g of j[1] || []) for (const a of g[1] || []) if (a && a.toLowerCase() !== anlam.toLowerCase() && !alt.includes(a)) alt.push(a);
    const tur = j[1] && j[1][0] ? POS_TR[j[1][0][0]] || '' : '';
    return { anlam, alt: alt.slice(0, 5), tur };
  }
  async function exampleTr(text) { try { return (await AI.translate(text)).tr; } catch (e) { return ''; } }

  /* ---------- kelime paneli ---------- */
  function tidy(w) { return w.replace(/^[’']+|[’']+$/g, ''); }

  async function openWord(word, sentence, ctx) {
    word = tidy(word); if (!word) return;
    let rect = null;
    if (ctx && ctx.layer && ctx.hit) {
      const rg = document.createRange();
      rg.setStart(ctx.hit.node, ctx.hit.start); rg.setEnd(ctx.hit.node, ctx.hit.end);
      rect = OO.highlight(ctx.layer, rg);
    }
    const P = OO.openPanel('Kelime', rect);
    const myPanel = P.el;
    const alive = () => OO.isOpen(myPanel);
    const st = { root: '', rootP: null, word, anlam: '', alt: [], tur: '', okunus: '', ornek: '', ornekTr: '', tanim: '', ctxAi: false, done: false };
    const wordEl = h('span', { class: 'kwWord' }, word);
    const ipaEl = h('span', { class: 'kwIpa' });
    const listen = h('button', { class: 'kwSpk', 'aria-label': 'Dinle', onclick: () => OO.speak(word, 0.8) });
    setIcon(listen, 'speak');
    const top = h('div', { class: 'kwTop' }, wordEl, ipaEl, listen);
    const tur = h('span', { class: 'kwChip', hidden: '' });
    const meaning = h('div', { class: 'ooTr loading' }, 'Bakılıyor…');
    const alt = h('div', { class: 'kwAlt' });
    const rootEl = h('div', { class: 'kwRoot', hidden: '' });
    const note = h('div', { class: 'kwNote' });
    const ex = h('div', { class: 'kwEx' });
    const dfn = h('div', { class: 'kwEx' });
    const bSave = h('button', { class: 'ooBtn kwSave' });
    const bSpeak = h('button', { class: 'ooBtn', onclick: () => OO.speak(word, 0.8) }, 'Dinle');
    P.body.append(top, rootEl, tur, meaning, alt, note, ex, dfn, h('div', { class: 'ooRow' }, bSave, bSpeak));
    requestAnimationFrame(P.keepVisible);

    const base = () => st.root || word;                // deftere eksiz hali kaydedilir
    const findRec = () => find(base()) || find(word);
    const paintSave = () => { const f = findRec(); bSave.textContent = f ? 'Defterde ✓ (çıkar)' : (st.root ? 'Deftere ekle (' + st.root + ')' : 'Deftere ekle'); bSave.classList.toggle('on', !!f); };
    paintSave();
    bSave.onclick = async () => {
      const f = findRec();
      if (f) { await remove(f.id); toast('Defterden çıkarıldı', 1400); }
      else {
        if (st.rootP) await st.rootP;
        const b = base(), r = !!st.root;
        const old = find(b);
        const rec = { id: keyOf(b), word: b, anlam: r ? (st.kAnlam || st.anlam) : st.anlam, alt: r ? (st.kAlt || []) : st.alt, tur: r ? (st.kTur || st.tur) : st.tur,
          okunus: r ? (st.kOkunus || '') : st.okunus, ornek: (r && st.kOrnek) || st.ornek, ornekTr: (r && st.kOrnek) ? '' : st.ornekTr,
          tanim: r ? (st.kTanim || st.tanim) : st.tanim, formlar: r && keyOf(word) !== b ? [word] : [], cumle: sentence || '',
          kitap: (typeof S !== 'undefined' && S.cur && S.cur.name) || '', kitapId: (typeof S !== 'undefined' && S.cur && S.cur.id) || '',
          added: Date.now(), due: Date.now(), interval: 0, ease: 2.3, reps: 0, lapses: 0 };
        await save(old ? Object.assign(old, { formlar: [...new Set([...(old.formlar || []), ...rec.formlar])] }) : rec);
        toast('Kelime defterine eklendi' + (r ? ' (' + b + ')' : ''), 1600);
      }
      paintSave();
    };

    const paint = () => {
      if (!alive()) return;
      ipaEl.textContent = st.okunus || '';
      rootEl.hidden = !st.root; rootEl.textContent = '';
      if (st.root) {
        const sp = h('button', { class: 'kwSpk', 'aria-label': 'Kökü dinle', onclick: () => OO.speak(st.root, 0.8) }); setIcon(sp, 'speak');
        rootEl.append(h('div', { class: 'kwRootHead' }, h('span', { class: 'ooLabel' }, 'Eksiz hali'), ' ', h('b', {}, st.root), st.kOkunus ? h('span', { class: 'kwIpaS' }, ' ' + st.kOkunus) : null, st.kTur ? h('span', { class: 'kwChip' }, st.kTur) : null, sp),
          st.kAnlam ? h('div', { class: 'l2' }, st.kAnlam) : null);
      }
      paintSave();
      tur.hidden = !st.tur; tur.textContent = st.tur;
      if (st.anlam) { meaning.classList.remove('loading'); meaning.textContent = st.anlam; }
      alt.textContent = st.alt.length ? 'Diğer anlamlar: ' + st.alt.join(', ') : '';
      note.textContent = st.anlam && !st.ctxAi ? (AI.endpoint() ? '' : 'Genel anlam gösteriliyor. Cümledeki özel anlam için yapay zeka bağlantısı gerekir.') : '';
      ex.textContent = '';
      if (st.ornek) ex.append(h('div', { class: 'ooLabel' }, 'Örnek cümle'), h('div', { class: 'ooSimple' }, st.ornek), st.ornekTr ? h('div', { class: 'kwTrEx' }, st.ornekTr) : null);
      dfn.textContent = '';
      if (st.tanim) dfn.append(h('div', { class: 'ooLabel' }, 'İngilizce tanım'), h('div', { class: 'ooSimple' }, st.tanim));
      P.keepVisible();
    };

    const key = 'kw2:' + keyOf(word) + '|' + (sentence || '');
    const hit = await AI.cached(key);
    if (hit) { Object.assign(st, hit); paint(); return; }

    const jobs = [];
    // 0) eksiz (kök) hali: running → run
    st.rootP = KOK.lemmatize(word, sentence).then(async r => {
      if (!r || !alive()) return;
      st.root = r.root; paint();
      const [fw, de] = await Promise.all([freeWord(r.root).catch(() => null), r.entry || KOK.dictEntry(r.root)]);
      if (fw) { st.kAnlam = fw.anlam; st.kAlt = fw.alt; st.kTur = fw.tur; }
      if (de) { st.kOkunus = de.okunus; st.kTur = st.kTur || de.tur; st.kTanim = de.tanim; st.kOrnek = de.ornek; }
      paint();
    }).catch(() => {});
    jobs.push(st.rootP);
    // 1) bağlama göre anlam (yapay zeka varsa)
    if (AI.endpoint()) jobs.push(AI.word(word, sentence).then(r => {
      if (r && r.anlam) { st.anlam = r.anlam; st.ctxAi = true; }
      st.tur = r.tur || st.tur; st.okunus = r.okunus || st.okunus;
      if (r.ornek) { st.ornek = r.ornek; st.ornekTr = r.ornekTr || ''; st.exAi = true; }
      paint();
    }).catch(() => {}));
    // 2) ücretsiz çeviri: ana anlam yedeği + diğer anlamlar
    jobs.push(freeWord(word).then(r => {
      if (!st.ctxAi && r.anlam) st.anlam = r.anlam;
      st.alt = r.alt; if (!st.tur) st.tur = r.tur;
      paint();
    }).catch(() => {}));
    // 3) ücretsiz sözlük: okunuş, tanım, örnek
    jobs.push(dictLookup(word).then(async r => {
      if (!r) return;
      if (!st.okunus) st.okunus = r.okunus;
      if (!st.tur) st.tur = r.tur;
      st.tanim = r.tanim;
      if (!st.exAi && r.ornek) { st.ornek = r.ornek; paint(); st.ornekTr = await exampleTr(r.ornek); }
      paint();
    }).catch(() => {}));
    await Promise.all(jobs);
    paint();
    if (!st.anlam) { meaning.classList.remove('loading'); meaning.textContent = 'Anlam alınamadı. İnternet bağlantını kontrol et.'; return; }
    paint();
    AI.store(key, { anlam: st.anlam, alt: st.alt, tur: st.tur, okunus: st.okunus, ornek: st.ornek, ornekTr: st.ornekTr, tanim: st.tanim, ctxAi: st.ctxAi, exAi: st.exAi,
      root: st.root, kAnlam: st.kAnlam, kAlt: st.kAlt, kTur: st.kTur, kOkunus: st.kOkunus, kTanim: st.kTanim, kOrnek: st.kOrnek });
    const f = find(st.root || word) || find(word);   // kayıtlıysa eksik alanlar tamamlansın
    if (f && !f.anlam && st.anlam) save(Object.assign(f, { anlam: st.anlam, alt: st.alt, tur: st.tur, okunus: st.okunus, ornek: st.ornek, ornekTr: st.ornekTr, tanim: st.tanim }));
  }

  /* cümle metnini dokunulabilir kelimelere böl (cümle çevirisi panelinde kullanılır) */
  function wordify(text) {
    const box = h('div', { class: 'ooOrig' });
    const re = /[\p{L}\p{M}]+(?:['’][\p{L}]+)*(?:-[\p{L}]+)*/gu;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) box.append(text.slice(last, m.index));
      const w = m[0];
      box.append(h('span', { class: 'kwTap', onclick: e => { e.stopPropagation(); openWord(w, text); } }, w));
      last = m.index + w.length;
    }
    if (last < text.length) box.append(text.slice(last));
    return box;
  }

  /* ---------- kitaplık şeridi ve düğme ---------- */
  function renderStrip() {
    const strip = document.getElementById('kwStrip'); if (!strip) return;
    const n = cache.length, d = dueList().length;
    strip.hidden = n === 0;
    strip.textContent = '';
    strip.append(h('div', { class: 'grow' }, h('div', { class: 'l1' }, 'Kelime defteri'),
      h('div', { class: 'l2' }, n + ' kelime' + (d ? ' · ' + d + ' tekrar bekliyor' : ' · bugün tekrar yok'))),
      d ? h('span', { class: 'kwBadge' }, d) : null, '›');
  }
  function mountUi() {
    const nav = document.getElementById('libNav'), settings = document.getElementById('btnSettings');
    if (nav && settings && !document.getElementById('btnVocab')) {
      const b = h('button', { class: 'ib', id: 'btnVocab', 'aria-label': 'Kelime defteri', onclick: showNotebook });
      setIcon(b, 'vocab'); nav.insertBefore(b, settings);
    }
    const goal = document.getElementById('goalStrip');
    if (goal && !document.getElementById('kwStrip')) {
      const s = h('button', { id: 'kwStrip', hidden: '', onclick: showNotebook }); goal.after(s); renderStrip();
    }
  }

  /* ---------- kelime defteri ---------- */
  function dueText(x) {
    if (!x.reps && !x.interval) return 'Yeni';
    const d = Math.ceil((x.due - Date.now()) / DAY);
    return x.due <= Date.now() ? 'Tekrar zamanı' : d <= 1 ? 'Yarın' : d + ' gün sonra';
  }
  function showNotebook() {
    const sh = sheet('Kelime defteri', renderStrip);
    const b = sh.body;
    const top = h('div'), search = h('input', { class: 'kwSearch', type: 'search', placeholder: 'Kelime ara', autocomplete: 'off' }), list = h('div', { class: 'list' });
    b.append(top, search, list);
    let q = '';
    const draw = () => {
      top.textContent = ''; list.textContent = '';
      const due = dueList().length;
      top.append(h('div', { class: 'kwHero' },
        h('div', {}, h('div', { class: 'l1' }, due ? due + ' kelime tekrar bekliyor' : 'Bugünlük tekrar yok'), h('div', { class: 'l2' }, cache.length + ' kelime kayıtlı')),
        h('button', { class: 'btn primary', onclick: () => showReview(draw) }, 'Tekrar et')));
      if (!due) top.querySelector('.btn').disabled = true;
      const items = cache.filter(x => !q || x.word.toLowerCase().includes(q) || (x.anlam || '').toLowerCase().includes(q)).sort((a, b) => b.added - a.added);
      if (!items.length) {
        list.append(h('div', { class: 'item' }, h('div', { class: 'grow' }, h('div', { class: 'l2' }, cache.length ? 'Sonuç yok.' : 'Defter boş. Kitapta bir kelimeye dokun, açılan panelden “Deftere ekle”ye bas.'))));
        return;
      }
      for (const x of items) {
        const det = h('div', { class: 'kwDet', hidden: '' });
        const row = h('button', { class: 'item', onclick: () => { det.hidden = !det.hidden; } },
          h('div', { class: 'grow' }, h('div', { class: 'l1' }, x.word, x.okunus ? h('span', { class: 'kwIpaS' }, ' ' + x.okunus) : null), h('div', { class: 'l2' }, x.anlam || '…')),
          h('span', { class: 'kwDue' + (x.due <= Date.now() ? ' now' : '') }, dueText(x)));
        if (x.alt && x.alt.length) det.append(h('div', { class: 'l2' }, 'Diğer: ' + x.alt.join(', ')));
        if (x.ornek) det.append(h('div', { class: 'kwDl' }, x.ornek), x.ornekTr ? h('div', { class: 'l2' }, x.ornekTr) : null);
        if (x.formlar && x.formlar.length) det.append(h('div', { class: 'l2' }, 'Metinde geçen: ' + x.formlar.join(', ')));
        if (x.cumle) det.append(h('div', { class: 'ooLabel' }, 'Kitaptan' + (x.kitap ? ' · ' + x.kitap : '')), h('div', { class: 'kwDl' }, x.cumle));
        det.append(h('div', { class: 'ooRow', style: 'margin-top:10px' },
          h('button', { class: 'ooBtn', onclick: () => OO.speak(x.word, 0.8) }, 'Dinle'),
          h('button', { class: 'ooBtn kwDel', onclick: async () => { await remove(x.id); draw(); } }, 'Sil')));
        list.append(h('div', { class: 'kwRow' }, row, det));
      }
    };
    search.addEventListener('input', () => { q = search.value.trim().toLowerCase(); draw(); });
    draw();
  }

  /* ---------- tekrar kartları (basit aralıklı tekrar) ---------- */
  function grade(x, g) {                       // g: 0 bilemedim, 1 zor, 2 bildim
    const now = Date.now();
    if (g === 0) { x.reps = 0; x.interval = 0; x.lapses++; x.ease = Math.max(1.5, x.ease - 0.2); x.due = now + 5 * 60e3; return; }
    if (g === 1) { x.interval = Math.max(1, Math.round((x.interval || 1) * 1.2)); x.ease = Math.max(1.5, x.ease - 0.1); }
    else { x.interval = x.reps === 0 ? 1 : x.reps === 1 ? 3 : Math.round(x.interval * x.ease); x.ease = Math.min(3, x.ease + 0.05); }
    x.reps++; x.due = now + x.interval * DAY;
  }
  function showReview(onDone) {
    const sh = sheet('Tekrar', onDone);
    let queue = dueList().slice(0, 30), total = queue.length, n = 0, again = 0;
    const box = h('div', { class: 'kwCard' });
    sh.body.append(box);
    const finish = () => {
      box.textContent = '';
      box.append(h('div', { class: 'kwBig' }, 'Bugünlük bitti'), h('div', { class: 'muted', style: 'text-align:center' }, total + ' kelime tekrar edildi.'),
        h('button', { class: 'btn primary', style: 'margin-top:18px;width:100%', onclick: sh.close }, 'Tamam'));
    };
    const next = () => {
      const x = queue[0]; if (!x) return finish();
      box.textContent = '';
      const back = h('div', { class: 'kwBack', hidden: '' },
        h('div', { class: 'kwMean' }, x.anlam || '…'),
        x.alt && x.alt.length ? h('div', { class: 'l2' }, x.alt.join(', ')) : null,
        x.ornek ? h('div', { class: 'kwDl' }, x.ornek) : null, x.ornekTr ? h('div', { class: 'l2' }, x.ornekTr) : null);
      const show = h('button', { class: 'btn primary', style: 'width:100%', onclick: () => { back.hidden = false; show.hidden = true; ans.hidden = false; } }, 'Cevabı göster');
      const mk = (label, g, cls) => h('button', { class: 'btn ' + (cls || ''), onclick: async () => {
        queue.shift(); grade(x, g); await save(x);
        if (g === 0) { queue.push(x); again++; } else n++;
        next();
      } }, label);
      const ans = h('div', { class: 'kwAns', hidden: '' }, mk('Bilemedim', 0, 'danger'), mk('Zor', 1), mk('Bildim', 2, 'primary'));
      const spk = h('button', { class: 'kwSpk', 'aria-label': 'Dinle', onclick: () => OO.speak(x.word, 0.8) }); setIcon(spk, 'speak');
      box.append(h('div', { class: 'kwProg' }, (n + 1 > total ? total : n + 1) + ' / ' + total),
        h('div', { class: 'kwFront' }, h('div', { class: 'kwBig' }, x.word), x.okunus ? h('div', { class: 'kwIpa' }, x.okunus) : null, spk),
        back, show, ans);
      OO.speak(x.word, 0.8);
    };
    if (!queue.length) finish(); else next();
  }

  /* ---------- kitapta kelimeye dokunma ---------- */
  function init() {
    const el = sc(); if (!el) return;
    el.addEventListener('click', e => {
      if (OO.isOpen()) return;                       // açık panel varsa okuogren.js kapatır
      const layer = e.target.closest && e.target.closest('.textLayer'); if (!layer) return;
      const hit = OO.findWord(layer, e.clientX, e.clientY);
      if (!hit || hit.d > 4) return;                 // sadece tam kelimenin üstüne dokunuş
      e.stopImmediatePropagation(); e.preventDefault();
      const sen = OO.sentenceAt(layer, hit);
      openWord(hit.word, sen ? sen.text : '', { layer, hit });
    }, true);
  }

  function boot() {
    const ln = document.createElement('link'); ln.rel = 'stylesheet'; ln.href = 'kelime.css'; document.head.append(ln);
    if (typeof ICON !== 'undefined') {
      ICON.speak = '<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13"/>';
      ICON.vocab = '<path d="M4 4.5A2.5 2.5 0 016.5 2H20v17H6.5A2.5 2.5 0 004 21.5z"/><path d="M4 21.5V4.5M9 7h7M9 11h5"/>';
    }
    mountUi();
    const go = () => load();
    if (typeof DB !== 'undefined' && DB.db) go(); else { let t = 0; const iv = setInterval(() => { if ((typeof DB !== 'undefined' && DB.db) || ++t > 60) { clearInterval(iv); go(); } }, 250); }
    setTimeout(init, 50);
  }
  document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 0));
  if (document.readyState !== 'loading') setTimeout(boot, 0);

  return { openWord, wordify, showNotebook };
})();
