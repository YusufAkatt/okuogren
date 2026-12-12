'use strict';
/* Yapay zeka ve çeviri servisi.
   Asıl yol: ücretsiz sunucusuz katmandaki (Cloudflare Worker) küçük aracı; anahtar orada saklanır.
   Aracı kurulana kadar çeviri için internetteki ücretsiz çeviri uçları denenir. */
const AI_ENDPOINT = 'https://shiny-wildflower-210b.yusufakat563.workers.dev';

const AI = {
  endpoint() { return (localStorage.getItem('aiEndpoint') || AI_ENDPOINT || '').replace(/\/$/, ''); },

  async cached(k) { try { const r = await DB.get('cache', k); return r ? r.v : null; } catch (e) { return null; } },
  async store(k, v) { try { await DB.put('cache', { k, v, t: Date.now() }); } catch (e) {} },

  async worker(task, body) {
    const ep = this.endpoint(); if (!ep) throw new Error('no-endpoint');
    const r = await fetch(ep, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ task }, body)) });
    let j = null; try { j = await r.json(); } catch (e) {}
    if (j && j._q) AIQ.set(j._q);
    if (!r.ok) { if (r.status === 429) AIQ.full(); throw new Error('worker-' + r.status); }
    if (!AIQ.server()) AIQ.bump();
    if (j) delete j._q;
    return j;
  },

  /* cümle çevirisi: İngilizce -> Türkçe */
  async translate(text, context) {
    const k = 'tr:' + text;
    const c = await this.cached(k); if (c) return c;
    let out = null;
    try { if (this.endpoint()) out = await this.worker('translate', { text, context }); } catch (e) {}
    if (!out) out = await this.freeTranslate(text);
    await this.store(k, out);
    return out;
  },
  async freeTranslate(text) {
    try {
      const r = await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=tr&dt=t&q=' + encodeURIComponent(text));
      if (r.ok) { const j = await r.json(); const tr = j[0].map(x => x[0]).join(''); if (tr) return { tr, src: 'free' }; }
    } catch (e) {}
    const r = await fetch('https://api.mymemory.translated.net/get?langpair=en|tr&q=' + encodeURIComponent(text.slice(0, 450)));
    const j = await r.json();
    const tr = j && j.responseData && j.responseData.translatedText;
    if (!tr) throw new Error('translate-failed');
    return { tr, src: 'free' };
  },

  /* cümleyi basitçe açıkla: {simple: basit İngilizce, aciklama: Türkçe kısa açıklama} */
  async simplify(text) {
    const k = 'sm:' + text;
    const c = await this.cached(k); if (c) return c;
    const out = await this.worker('simplify', { text });
    await this.store(k, out);
    return out;
  },

  /* kelime: {anlam, okunus, tur, ornek, ornekTr} */
  async word(word, sentence) {
    const k = 'wd:' + word.toLowerCase() + '|' + (sentence || '');
    const c = await this.cached(k); if (c) return c;
    const out = await this.worker('word', { word, text: sentence });
    await this.store(k, out);
    return out;
  },
};
