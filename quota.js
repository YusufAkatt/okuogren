'use strict';
/* Yapay zeka günlük limit göstergesi. Asıl sayı Worker'dan gelir (KV varsa);
   yoksa bu cihazdaki sayaç kullanılır. Gün, Gemini gibi Pasifik saatine göre döner. */
const AIQ = (() => {
  const LIMIT = 500, KEY = 'aiQuota';
  let q = null, srv = false; const els = new Set();
  const ptDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
  function nextReset() {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date()).map(x => [x.type, x.value]));
    return Date.now() + ((24 - +p.hour) * 3600 - +p.minute * 60 - +p.second) * 1000;
  }
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.day === ptDay()) return s; } catch (e) {}
    return { day: ptDay(), used: 0, limit: LIMIT };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(q)); } catch (e) {} }
  q = load();
  function paint() { els.forEach(f => f()); }
  function cur() { if (q.day !== ptDay()) { q = { day: ptDay(), used: 0, limit: q.limit || LIMIT }; srv = false; save(); } return q; }
  return {
    server() { return srv; },
    set(s) { srv = true; q = { day: ptDay(), used: s.used, limit: s.limit, reset: s.reset }; save(); paint(); },
    bump() { cur(); q.used++; save(); paint(); },
    full() { cur(); q.used = Math.max(q.used, q.limit); save(); paint(); },
    left() { cur(); return Math.max(0, q.limit - q.used); },
    async refresh() {
      const ep = (typeof AI !== 'undefined') && AI.endpoint(); if (!ep) return;
      try { const r = await fetch(ep, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task: 'quota' }) }); const j = await r.json(); if (j && j._q) this.set(j._q); } catch (e) {}
    },
    /* compact: panelde tek satır; değilse ayarlarda geniş kart */
    bar(compact) {
      const el = document.createElement('div'); el.className = 'aiq' + (compact ? ' c' : '');
      const f = () => {
        if (!el.isConnected && el._seen) { els.delete(f); return; }
        cur(); const left = Math.max(0, q.limit - q.used), pct = Math.min(100, q.used / q.limit * 100);
        const t = new Date(q.reset || nextReset()).toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' });
        const empty = left === 0, low = left <= q.limit * 0.1;
        el.className = 'aiq' + (compact ? ' c' : '') + (empty ? ' empty' : low ? ' low' : '');
        el.innerHTML = '<div class="aiqT"><span>Bugün kalan yapay zeka: <b></b></span><span class="aiqS"></span></div><div class="aiqB"><i></i></div>' + (compact ? '' : '<div class="aiqN"></div>');
        el.querySelector('b').textContent = left + ' / ' + q.limit;
        el.querySelector('i').style.width = (100 - pct) + '%';
        el.querySelector('.aiqS').textContent = 'Yenilenme ' + t;
        const n = el.querySelector('.aiqN');
        if (n) n.textContent = (empty ? 'Limit doldu, ücretsiz genel çeviri kullanılıyor. ' : '') + 'Yenilenme saati: ' + t + ' (Türkiye saati)' + (srv ? '' : '. Sayı bu cihazdaki kullanıma göre tahmindir.');
        el._seen = true;
      };
      els.add(f); f(); this.refresh(); return el;
    },
  };
})();
