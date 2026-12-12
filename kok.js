'use strict';
/* Pages & Pages: kelimenin eksiz (kök) halini bulur. running → run, books → book, happily → happy.
   Kural tabanlı + düzensiz kelime listesi; kuralla bulunan kök, ücretsiz sözlükte doğrulanır (yanlış kök riskini azaltır). */
const KOK = (() => {
  const IRR = {};
  const add = (base, forms) => forms.split(' ').forEach(f => { IRR[f] = base; });
  // düzensiz fiiller
  add('be', 'am is are was were been being');
  add('have', 'has had having'); add('do', 'does did done doing'); add('go', 'goes went gone going');
  add('say', 'said'); add('make', 'made'); add('take', 'took taken'); add('come', 'came'); add('see', 'saw seen');
  add('know', 'knew known'); add('get', 'got gotten'); add('give', 'gave given'); add('find', 'found');
  add('think', 'thought'); add('tell', 'told'); add('become', 'became'); add('leave', 'left'); add('feel', 'felt');
  add('bring', 'brought'); add('begin', 'began begun'); add('keep', 'kept'); add('hold', 'held'); add('write', 'wrote written');
  add('stand', 'stood'); add('hear', 'heard'); add('let', 'lets'); add('mean', 'meant'); add('set', 'sets');
  add('meet', 'met'); add('run', 'ran'); add('pay', 'paid'); add('sit', 'sat'); add('speak', 'spoke spoken');
  add('lie', 'lay lain'); add('lead', 'led'); add('read', 'reads'); add('grow', 'grew grown'); add('lose', 'lost');
  add('fall', 'fell fallen'); add('send', 'sent'); add('build', 'built'); add('understand', 'understood');
  add('draw', 'drew drawn'); add('break', 'broke broken'); add('spend', 'spent'); add('cut', 'cuts');
  add('rise', 'rose risen'); add('drive', 'drove driven'); add('buy', 'bought'); add('wear', 'wore worn');
  add('choose', 'chose chosen'); add('eat', 'ate eaten'); add('sell', 'sold'); add('seek', 'sought');
  add('throw', 'threw thrown'); add('fly', 'flew flown'); add('forget', 'forgot forgotten'); add('lay', 'laid');
  add('hide', 'hid hidden'); add('shake', 'shook shaken'); add('sing', 'sang sung'); add('swim', 'swam swum');
  add('drink', 'drank drunk'); add('ring', 'rang rung'); add('sleep', 'slept'); add('catch', 'caught');
  add('teach', 'taught'); add('fight', 'fought'); add('win', 'won'); add('hang', 'hung'); add('strike', 'struck');
  add('wake', 'woke woken'); add('bear', 'bore borne'); add('steal', 'stole stolen'); add('freeze', 'froze frozen');
  add('shoot', 'shot'); add('sweep', 'swept'); add('weep', 'wept'); add('creep', 'crept'); add('bend', 'bent');
  add('lend', 'lent'); add('forgive', 'forgave forgiven'); add('ride', 'rode ridden'); add('rise', 'rose');
  add('dig', 'dug'); add('feed', 'fed'); add('bleed', 'bled'); add('flee', 'fled'); add('cling', 'clung');
  add('swing', 'swung'); add('spring', 'sprang sprung'); add('sink', 'sank sunk'); add('stick', 'stuck');
  add('tear', 'tore torn'); add('swear', 'swore sworn'); add('beat', 'beaten'); add('bite', 'bit bitten');
  add('blow', 'blew blown'); add('deal', 'dealt'); add('dream', 'dreamt'); add('learn', 'learnt');
  // düzensiz çoğullar ve karşılaştırmalar
  add('man', 'men'); add('woman', 'women'); add('child', 'children'); add('person', 'people'); add('foot', 'feet');
  add('tooth', 'teeth'); add('mouse', 'mice'); add('goose', 'geese'); add('life', 'lives'); add('wife', 'wives');
  add('knife', 'knives'); add('wolf', 'wolves'); add('half', 'halves'); add('self', 'selves'); add('thief', 'thieves');
  add('shelf', 'shelves'); add('ox', 'oxen');
  add('good', 'better best'); add('bad', 'worse worst'); add('far', 'further furthest');
  delete IRR.reads; delete IRR.lets; delete IRR.sets; delete IRR.cuts;   // normal kurala bırak

  // ek almış gibi görünen ama almamış kelimeler
  const NO = new Set(('this his its us yes bus gas plus thus always perhaps news series species means lens across upon ' +
    'during morning evening ceiling nothing something anything everything king ring wing spring string thing sing bring sting swing ' +
    'hundred indeed sacred naked wicked rugged beloved else whose hers ours yours theirs towards besides sometimes ' +
    'early family only lovely friendly lonely likely lively daily ugly silly holy belly jelly apply reply supply july italy ally bully jolly curly ' +
    'after other another never ever over under water paper mother father brother sister number member letter matter power tower flower ' +
    'silver order border corner dinner summer winter either neither rather whether together whatever however whenever wherever ' +
    'interest forest honest modest request harvest protest contest guest best west east test rest nest chest ' +
    'bed red need seed speed breed weed shed lied died tied').split(' '));

  const memo = new Map();
  /* sözlük kaydı (ücretsiz): okunuş, türler, tanım, örnek. Yok ise null. */
  const POS_TR = { noun: 'isim', verb: 'fiil', adjective: 'sıfat', adverb: 'zarf', pronoun: 'zamir', preposition: 'edat',
    conjunction: 'bağlaç', interjection: 'ünlem', exclamation: 'ünlem', article: 'tanımlık', determiner: 'belirteç', numeral: 'sayı' };
  function dictEntry(w) {
    if (memo.has(w)) return memo.get(w);
    const p = (async () => {
      try {
        const r = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(w));
        if (r.status === 404) return null;
        if (!r.ok) throw new Error('http-' + r.status);
        const e = (await r.json())[0]; if (!e) return null;
        const ph = e.phonetic || (e.phonetics || []).map(x => x.text).find(Boolean) || '';
        const pos = new Set((e.meanings || []).map(m => m.partOfSpeech));
        const m = (e.meanings || [])[0] || {}, d = (m.definitions || [])[0] || {};
        let ex = d.example || '';
        if (!ex) for (const mm of e.meanings || []) { const x = (mm.definitions || []).find(z => z.example); if (x) { ex = x.example; break; } }
        return { okunus: ph, pos, tur: POS_TR[m.partOfSpeech] || m.partOfSpeech || '', tanim: d.definition || '', ornek: ex };
      } catch (err) { memo.delete(w); return null; }
    })();
    memo.set(w, p); return p;
  }

  const CVC = /[^aeiou][aeiou][^aeiouwxy]$/;
  const dd = s => (/([^aeiou])\1$/.test(s) ? s.slice(0, -1) : '');
  async function pick(cands, okPos) {            // aday listesinden sözlükte doğrulananı seç
    const list = [...new Set(cands.filter(c => c && c.length >= 3))];
    const es = await Promise.all(list.map(dictEntry));
    const good = {};
    list.forEach((c, i) => { if (es[i] && okPos.some(p => es[i].pos.has(p))) good[c] = es[i]; });
    return good;
  }

  /* word: dokunulan kelime, sentence: içinde geçtiği cümle. Dönüş: { root, entry? } ya da null */
  async function lemmatize(word, sentence) {
    const w = (word || '').toLowerCase().replace(/’/g, "'");
    if (!/^[a-z]+$/.test(w)) return null;
    if (IRR[w] && IRR[w] !== w) return { root: IRR[w] };
    if (w.length < 4 || NO.has(w)) return null;
    // cümle ortasında büyük harfle yazılmış kelime özel isim olabilir
    if (/^[A-Z]/.test(word) && sentence && sentence.trim().indexOf(word) > 0) return null;
    let good = {}, order = [];
    if (/ing$/.test(w) && w.length >= 6) {
      const b = w.slice(0, -3); const plain = b, e = b + 'e', d = dd(b);
      good = await pick([plain, e, d], ['verb']);
      if (good[plain] && good[e]) order = [CVC.test(b) ? e : plain];
      else order = [plain, e, d];
    } else if (/ied$/.test(w) && w.length >= 5) {
      order = [w.slice(0, -3) + 'y']; good = await pick(order, ['verb']);
    } else if (/ed$/.test(w) && w.length >= 5) {
      const b = w.slice(0, -2); const plain = b, e = b + 'e', d = dd(b);
      good = await pick([plain, e, d], ['verb']);
      if (good[plain] && good[e]) order = [CVC.test(b) ? e : plain];
      else order = [plain, e, d];
    } else if (/ly$/.test(w) && w.length >= 5) {
      const c = [];
      if (/ily$/.test(w)) c.push(w.slice(0, -3) + 'y');
      if (/bly$/.test(w)) c.push(w.slice(0, -1) + 'e');
      c.push(w.slice(0, -2)); order = c; good = await pick(c, ['adjective']);
    } else if (/(er|est)$/.test(w) && w.length >= 5) {
      const n = /est$/.test(w) ? 3 : 2, b = w.slice(0, -n);
      const c = [b, w.slice(0, -n + 1), dd(b)];
      if (/ie$/.test(b)) c.push(b.slice(0, -2) + 'y');
      order = c; good = await pick(c, ['adjective']);
    } else if (/s$/.test(w) && !/(ss|us|is|ics)$/.test(w)) {
      const c = [];
      if (/ies$/.test(w)) c.push(w.slice(0, -3) + 'y');
      if (/(ch|sh|ss|x|z|o)es$/.test(w)) c.push(w.slice(0, -2));
      c.push(w.slice(0, -1)); order = c; good = await pick(c, ['noun', 'verb']);
    } else return null;
    const root = order.find(c => good[c]);
    return root ? { root, entry: good[root] } : null;
  }

  return { lemmatize, dictEntry };
})();
