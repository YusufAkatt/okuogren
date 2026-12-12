/* Pages & Pages yapay zeka aracısı (Cloudflare Worker, ücretsiz katman).
   Gemini anahtarı sitede değil burada, "GEMINI_KEY" gizli değişkeninde saklanır.
   İsteğe bağlı: ALLOWED_ORIGIN (ek izinli adresler, virgülle), GEMINI_MODEL, DAILY_LIMIT (varsayılan 500).
   Günlük sayaç için isteğe bağlı KV bağlantısı: değişken adı "USAGE". Yoksa sayaç yalnızca cihazda tutulur. */
const PT = 'America/Los_Angeles';   // Gemini günlük kotası Pasifik saatine göre gece yarısı sıfırlanır
function ptInfo() {
  const now = new Date();
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: PT, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(now).map(x => [x.type, x.value]));
  const secLeft = (24 - +parts.hour) * 3600 - +parts.minute * 60 - +parts.second;
  return { day: parts.year + '-' + parts.month + '-' + parts.day, reset: now.getTime() + secLeft * 1000 };
}
async function quota(env, add) {
  const limit = +env.DAILY_LIMIT || 500, p = ptInfo();
  if (!env.USAGE) return null;
  const key = 'u:' + p.day;
  let used = +(await env.USAGE.get(key)) || 0;
  if (add) { used += 1; await env.USAGE.put(key, String(used), { expirationTtl: 172800 }); }
  return { used, limit, reset: p.reset };
}
const PROMPTS = {
  translate: (b) => `Translate the English sentence into natural Turkish. Use the context only to pick the right meaning. Reply with JSON {"tr": "..."} only.\nSentence: ${b.text}`,
  simplify: (b) => `Explain this English sentence for a Turkish learner of English (A2-B1). Reply with JSON {"simple": "the sentence rewritten in simple English", "aciklama": "short Turkish explanation of the meaning, 1-2 sentences"} only.\nSentence: ${b.text}`,
  word: (b) => `English word: "${b.word}". Sentence it appears in: "${b.text || ''}". Give the meaning of the word AS USED in that sentence. Reply with JSON only: {"anlam": "Turkish meaning in this sentence (short)", "tur": "part of speech in Turkish (isim, fiil, sıfat...)", "okunus": "IPA pronunciation", "ornek": "a new simple English example sentence", "ornekTr": "Turkish translation of the example"}.`,
};

const ALLOWED = ['https://pagesandpages.vercel.app', 'https://okuogren.vercel.app', 'https://yusufakatt.github.io'];
const hits = new Map();   // IP başına dakikalık sınır (her Worker örneğinde, ücretsiz, kabaca koruma)
function tooMany(ip) {
  const now = Date.now(), arr = (hits.get(ip) || []).filter(t => now - t < 60000);
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 2000) for (const [k, v] of hits) if (now - v[v.length - 1] > 60000) hits.delete(k);
  return arr.length > 20;
}

export default {
  async fetch(req, env) {
    const reqOrigin = req.headers.get('Origin') || '';
    const extra = (env.ALLOWED_ORIGIN || '').split(',').map(x => x.trim()).filter(Boolean);
    const okOrigin = ALLOWED.concat(extra).includes(reqOrigin);
    const cors = { 'Access-Control-Allow-Origin': okOrigin ? reqOrigin : ALLOWED[0], 'Vary': 'Origin', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const JH = Object.assign({ 'Content-Type': 'application/json' }, cors);
    if (req.method !== 'POST') return new Response('Pages & Pages', { headers: cors });
    if (!okOrigin) return new Response('forbidden', { status: 403, headers: cors });
    if (tooMany(req.headers.get('CF-Connecting-IP') || 'x')) return new Response(JSON.stringify({ error: 'rate' }), { status: 429, headers: JH });
    if (+req.headers.get('Content-Length') > 8000) return new Response('long', { status: 413, headers: cors });
    let b; try { b = await req.json(); } catch (e) { return new Response('bad', { status: 400, headers: cors }); }
    if (b.task === 'quota') return new Response(JSON.stringify({ _q: await quota(env, false) }), { headers: JH });
    const make = PROMPTS[b.task];
    if (!make || !b.text && !b.word) return new Response('bad', { status: 400, headers: cors });
    if (String(b.word || '').length > 80 || String(b.text || '').length > 1500) return new Response('long', { status: 413, headers: cors });
    const q0 = await quota(env, false);
    if (q0 && q0.used >= q0.limit) return new Response(JSON.stringify({ error: 'limit', _q: q0 }), { status: 429, headers: JH });
    const q = await quota(env, true);
    const model = env.GEMINI_MODEL || 'gemini-flash-latest';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: make(b) }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      }),
    });
    if (!r.ok) return new Response(JSON.stringify({ error: 'upstream ' + r.status, _q: q }), { status: r.status === 429 ? 429 : 502, headers: JH });
    const j = await r.json();
    const t = j.candidates && j.candidates[0] && j.candidates[0].content.parts.map(p => p.text).join('') || '{}';
    let out; try { out = JSON.parse(t); } catch (e) { out = {}; }
    if (q) out._q = q;
    return new Response(JSON.stringify(out), { headers: JH });
  },
};
