/* Pages & Pages yapay zeka aracısı (Cloudflare Worker, ücretsiz katman).
   Gemini anahtarı sitede değil burada, "GEMINI_KEY" gizli değişkeninde saklanır.
   İsteğe bağlı: ALLOWED_ORIGIN (sitenin adresi), GEMINI_MODEL. */
const PROMPTS = {
  translate: (b) => `Translate the English sentence into natural Turkish. Use the context only to pick the right meaning. Reply with JSON {"tr": "..."} only.\nSentence: ${b.text}`,
  simplify: (b) => `Explain this English sentence for a Turkish learner of English (A2-B1). Reply with JSON {"simple": "the sentence rewritten in simple English", "aciklama": "short Turkish explanation of the meaning, 1-2 sentences"} only.\nSentence: ${b.text}`,
  word: (b) => `English word: "${b.word}". Sentence it appears in: "${b.text || ''}". Give the meaning of the word AS USED in that sentence. Reply with JSON only: {"anlam": "Turkish meaning in this sentence (short)", "tur": "part of speech in Turkish (isim, fiil, sıfat...)", "okunus": "IPA pronunciation", "ornek": "a new simple English example sentence", "ornekTr": "Turkish translation of the example"}.`,
};

export default {
  async fetch(req, env) {
    const origin = env.ALLOWED_ORIGIN || '*';
    const cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (req.method !== 'POST') return new Response('Pages & Pages', { headers: cors });
    let b; try { b = await req.json(); } catch (e) { return new Response('bad', { status: 400, headers: cors }); }
    const make = PROMPTS[b.task];
    if (!make || !b.text && !b.word) return new Response('bad', { status: 400, headers: cors });
    if (String(b.text || '').length > 1500) return new Response('long', { status: 413, headers: cors });
    const model = env.GEMINI_MODEL || 'gemini-flash-latest';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: make(b) }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      }),
    });
    if (!r.ok) return new Response('upstream ' + r.status, { status: 502, headers: cors });
    const j = await r.json();
    const t = j.candidates && j.candidates[0] && j.candidates[0].content.parts.map(p => p.text).join('') || '{}';
    return new Response(t, { headers: Object.assign({ 'Content-Type': 'application/json' }, cors) });
  },
};
