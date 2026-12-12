'use strict';
/* Pages & Pages: metin katmanı, cümleye uzun basınca çeviri, kelime paneli. app.js'den sonra değil, önce yüklenir;
   app.js'deki h(), S, sc(), DB vb. çağrı anında hazır olur. */
const OO = (() => {
  const WORD_RE = /[\p{L}\p{M}]+(?:['’][\p{L}]+)*(?:-[\p{L}]+)*/gu;
  const ABBR = new Set(['mr', 'mrs', 'ms', 'dr', 'st', 'jr', 'sr', 'vs', 'etc', 'prof', 'mt', 'no', 'gen', 'col', 'capt', 'lt', 'sgt', 'rev', 'hon', 'inc', 'ltd', 'co']);
  let panel = null, lpFlag = 0;

  /* ---------- metin katmanı ---------- */
  async function textLayer(i, page, ent) {
    const scale = S.ws[i] / S.sizes[i].w;
    const vp = page.getViewport({ scale });
    const tc = await page.getTextContent();
    if (ent.cancelled) return;
    const div = document.createElement('div');
    div.className = 'textLayer';
    div.style.setProperty('--scale-factor', scale);
    S.pageEls[i].append(div); ent.tl = div;
    try { await pdfjsLib.renderTextLayer({ textContentSource: tc, container: div, viewport: vp }).promise; } catch (e) {}
  }

  /* ---------- noktadan kelime / cümle bulma ---------- */
  const spanText = sp => (sp.firstChild && sp.firstChild.nodeType === 3 ? sp.firstChild : null);
  function distTo(r, x, y) {
    const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
    const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    return Math.hypot(dx, dy);
  }
  function findWord(layer, x, y) {
    let best = null;
    for (const sp of layer.querySelectorAll('span')) {
      const node = spanText(sp); if (!node) continue;
      const sr = sp.getBoundingClientRect();
      if (distTo(sr, x, y) > 16) continue;
      const rg = document.createRange();
      WORD_RE.lastIndex = 0;
      let m;
      while ((m = WORD_RE.exec(node.data))) {
        rg.setStart(node, m.index); rg.setEnd(node, m.index + m[0].length);
        for (const r of rg.getClientRects()) {
          const d = distTo(r, x, y);
          if (!best || d < best.d) best = { d, sp, node, start: m.index, end: m.index + m[0].length, word: m[0] };
        }
      }
    }
    return best && best.d <= 16 ? best : null;
  }
  function flatten(layer) {
    let flat = ''; const map = []; let prev = null;
    for (const sp of layer.querySelectorAll('span')) {
      const node = spanText(sp); if (!node) continue;
      const t = node.data, r = sp.getBoundingClientRect();
      if (flat) {
        // paragraf/sütun/başlık aralığı: satır boşluğundan büyük dikey fark ya da yukarı sıçrama
        const brk = prev && (r.top - prev.bottom > r.height * 0.8 || r.top < prev.top - r.height);
        if (brk) flat = flat.replace(/\s+$/, '') + '\n';
        else if (!/\s$/.test(flat) && !/^\s/.test(t)) flat += ' ';
      }
      prev = r;
      map.push({ node, sp, start: flat.length, len: t.length });
      flat += t;
    }
    return { flat, map };
  }
  function isBoundary(flat, i) {            // flat[i] cümle sonu işareti mi
    const c = flat[i];
    if (c !== '.' && c !== '!' && c !== '?') return false;
    let j = i + 1;
    while (j < flat.length && /['"”’)\]]/.test(flat[j])) j++;
    if (j < flat.length && !/\s/.test(flat[j])) return false;
    if (c === '.') {
      const tok = (flat.slice(Math.max(0, i - 8), i).match(/([\p{L}]+)$/u) || [])[1];
      if (tok && (ABBR.has(tok.toLowerCase()) || (tok.length === 1 && tok === tok.toUpperCase()))) return false;
    }
    return true;
  }
  function sentenceAt(layer, hit) {
    const { flat, map } = flatten(layer);
    const ent = map.find(e => e.node === hit.node); if (!ent) return null;
    const p0 = ent.start + hit.start, p1 = ent.start + hit.end;
    let s = 0, e = flat.length;
    for (let i = p0 - 1; i >= 0 && p0 - i < 700; i--) if (flat[i] === '\n' || isBoundary(flat, i)) { s = i + 1; break; }
    for (let i = p1; i < flat.length && i - p1 < 700; i++) if (flat[i] === '\n') { e = i; break; } else if (isBoundary(flat, i)) { e = i + 1; while (e < flat.length && /['"”’)\]]/.test(flat[e])) e++; break; }
    while (s < e && /\s/.test(flat[s])) s++;
    const text = flat.slice(s, e).replace(/\s+/g, ' ').trim();
    const at = o => map.find(m => o >= m.start && o <= m.start + m.len) || map.find(m => m.start >= o) || map[map.length - 1];
    const a = at(s), b = at(e - 1);
    const rg = document.createRange();
    rg.setStart(a.node, clamp(s - a.start, 0, a.len));
    rg.setEnd(b.node, clamp(e - b.start, 0, b.len));
    return { text, range: rg };
  }

  /* ---------- vurgu ---------- */
  function highlight(layer, range) {
    clearHl();
    const lr = layer.getBoundingClientRect();
    const box = document.createElement('div'); box.className = 'ooHl';
    for (const r of range.getClientRects()) {
      if (r.width < 1) continue;
      const d = document.createElement('div');
      d.style.cssText = `left:${r.left - lr.left}px;top:${r.top - lr.top}px;width:${r.width}px;height:${r.height}px`;
      box.append(d);
    }
    layer.append(box);
    return range.getBoundingClientRect();
  }
  function clearHl() { document.querySelectorAll('.ooHl').forEach(e => e.remove()); }

  /* ---------- sesli okuma ---------- */
  function speak(text, rate) {
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US'; u.rate = rate || 0.9;
      const v = speechSynthesis.getVoices().filter(v => /^en[-_]/i.test(v.lang));
      const pick = v.find(x => /en[-_]US/i.test(x.lang) && /samantha|google|aria|jenny|natural/i.test(x.name)) || v.find(x => /en[-_]US/i.test(x.lang)) || v[0];
      if (pick) u.voice = pick;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) { toast('Bu tarayıcı sesli okumayı desteklemiyor'); }
  }

  /* ---------- alt panel ---------- */
  function closePanel() {
    if (!panel) return;
    const p = panel; panel = null;
    p.classList.add('out'); setTimeout(() => p.remove(), 300);
    clearHl();
    try { speechSynthesis.cancel(); } catch (e) {}
  }
  function openPanel(title, rect) {
    closePanel();
    const el = h('div', { class: 'ooPanel glass' });
    const head = h('div', { class: 'ooHead' }, h('span', { class: 'ooTitle' }, title),
      h('button', { class: 'ooX', 'aria-label': 'Kapat', onclick: closePanel }, '×'));
    const body = h('div', { class: 'ooBody' });
    el.append(head, AIQ.bar(true), body);
    document.body.append(el);
    panel = el;
    const keepVisible = () => {                       // vurgulanan cümle panelin altında kalmasın
      if (!rect) return;
      const limit = innerHeight - el.offsetHeight - 14;
      const r = rect.getBoundingClientRect ? rect.getBoundingClientRect() : rect;
      if (r.bottom > limit) sc().scrollTop += r.bottom - limit + 10;
    };
    return { el, body, keepVisible };
  }

  /* ---------- cümle çevirisi ---------- */
  async function showSentence(layer, hit) {
    const sen = sentenceAt(layer, hit);
    if (!sen || sen.text.length < 2) return;
    const rect = highlight(layer, sen.range);
    const P = openPanel('Cümle çevirisi', rect);
    const orig = (typeof KW !== 'undefined' && KW.wordify) ? KW.wordify(sen.text) : h('div', { class: 'ooOrig' }, sen.text);
    const tr = h('div', { class: 'ooTr loading' }, 'Çevriliyor…');
    const extra = h('div', { class: 'ooExtra' });
    const bSimple = h('button', { class: 'ooBtn' }, 'Basitçe anlat');
    const bListen = h('button', { class: 'ooBtn', onclick: () => speak(sen.text) }, 'Dinle');
    P.body.append(orig, tr, h('div', { class: 'ooRow' }, bSimple, bListen), extra);
    requestAnimationFrame(P.keepVisible);
    const myPanel = P.el;
    try {
      const r = await AI.translate(sen.text);
      if (panel !== myPanel) return;
      tr.classList.remove('loading'); tr.textContent = r.tr;
    } catch (e) {
      if (panel !== myPanel) return;
      tr.classList.remove('loading'); tr.textContent = 'Çeviri alınamadı. İnternet bağlantını kontrol et.';
    }
    P.keepVisible();
    bSimple.onclick = async () => {
      bSimple.disabled = true; extra.textContent = ''; extra.append(h('div', { class: 'ooTr loading' }, 'Hazırlanıyor…'));
      try {
        const r = await AI.simplify(sen.text);
        if (panel !== myPanel) return;
        extra.textContent = '';
        extra.append(h('div', { class: 'ooLabel' }, 'Basit İngilizce'), h('div', { class: 'ooSimple' }, r.simple),
          h('div', { class: 'ooLabel' }, 'Açıklama'), h('div', { class: 'ooSimple' }, r.aciklama));
      } catch (e) {
        extra.textContent = '';
        extra.append(h('div', { class: 'ooSimple' }, AI.endpoint() ? 'Yapay zeka şu an yanıt vermedi. Biraz sonra tekrar dene.' : 'Yapay zeka bağlantısı henüz kurulmadı.'));
      }
      bSimple.disabled = false; P.keepVisible();
    };
  }

  /* ---------- uzun basma ---------- */
  function init() {
    const el = sc();
    let lp = null;
    const cancel = () => { if (lp) { clearTimeout(lp.t); lp = null; } };
    el.addEventListener('pointerdown', e => {
      if (!e.isPrimary) { cancel(); return; }
      const layer = e.target.closest && e.target.closest('.textLayer');
      if (!layer) return;
      const x = e.clientX, y = e.clientY;
      lp = { x, y, t: setTimeout(() => {
        lp = null;
        const hit = findWord(layer, x, y);
        if (!hit) return;
        lpFlag = Date.now();
        if (navigator.vibrate) navigator.vibrate(12);
        showSentence(layer, hit);
      }, 480) };
    });
    el.addEventListener('pointermove', e => { if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 10) cancel(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => el.addEventListener(t, cancel));
    el.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('.textLayer')) e.preventDefault(); });
    // uzun basmadan sonra gelen tıklamayı yut; panel açıkken boş dokunuş paneli kapatır
    el.addEventListener('click', e => {
      if (Date.now() - lpFlag < 700) { e.stopImmediatePropagation(); e.preventDefault(); return; }
      if (panel) { e.stopImmediatePropagation(); closePanel(); }
    }, true);
  }
  document.addEventListener('DOMContentLoaded', () => setTimeout(init, 0));
  if (document.readyState !== 'loading') setTimeout(init, 0);

  const isOpen = el => !!panel && (!el || panel === el);
  return { textLayer, speak, closePanel, openPanel, findWord, sentenceAt, highlight, isOpen };
})();
