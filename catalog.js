'use strict';
/* Pages & Pages – Hazır kitaplar (telifsiz, Project Gutenberg metinlerinden PDF) */
(function () {
  const BOOKS = [
    { f: 'alice', t: "Alice's Adventures in Wonderland", a: 'Lewis Carroll', l: 'kolay' },
    { f: 'oz', t: 'The Wonderful Wizard of Oz', a: 'L. Frank Baum', l: 'kolay' },
    { f: 'peterpan', t: 'Peter Pan', a: 'J. M. Barrie', l: 'kolay' },
    { f: 'heidi', t: 'Heidi', a: 'Johanna Spyri', l: 'orta' },
    { f: 'jungle', t: 'The Jungle Book', a: 'Rudyard Kipling', l: 'orta' },
    { f: 'call', t: 'The Call of the Wild', a: 'Jack London', l: 'orta' },
    { f: 'tom', t: 'The Adventures of Tom Sawyer', a: 'Mark Twain', l: 'orta' },
    { f: 'sherlock', t: 'The Adventures of Sherlock Holmes', a: 'Arthur Conan Doyle', l: 'zor' },
    { f: 'pride', t: 'Pride and Prejudice', a: 'Jane Austen', l: 'zor' },
    { f: 'frank', t: 'Frankenstein', a: 'Mary Shelley', l: 'zor' },
  ];
  const LV = { kolay: ['Kolay', '#34c759'], orta: ['Orta', '#ff9500'], zor: ['Zor', '#ff3b30'] };
  let filter = 'hepsi', open = lsGet('catOpen', true), busy = false;
  const box = document.createElement('section');
  box.id = 'catalog';
  const grid = document.getElementById('grid');
  grid.parentNode.insertBefore(box, grid);

  const has = b => (typeof S !== 'undefined') && S.books.some(x => !x.deletedAt && (x.orig || x.name) === b.t);
  async function get(b, btn) {
    if (busy) return; busy = true; btn.disabled = true; btn.textContent = 'İndiriliyor…';
    try {
      const r = await fetch('kitaplar/' + b.f + '.pdf');
      if (!r.ok) throw new Error(r.status);
      const blob = await r.blob();
      await addFiles([new File([blob], b.t + '.pdf', { type: 'application/pdf' })]);
      const nb = S.books.find(x => !x.deletedAt && (x.orig || x.name) === b.t);
      if (nb) { busy = false; render(); openBook(nb.id); return; }
    } catch (e) { toast('İndirilemedi. İnternetini kontrol et.'); }
    busy = false; render();
  }
  function render() {
    box.textContent = '';
    const head = h('div', { class: 'catHead', onclick: () => { open = !open; lsSet('catOpen', open); render(); } },
      h('span', { class: 'catT' }, 'Hazır kitaplar'), h('span', { class: 'catC' }, open ? '▾' : '▸'));
    box.append(head);
    if (!open) return;
    const bar = h('div', { class: 'catBar' });
    for (const k of ['hepsi', 'kolay', 'orta', 'zor'])
      bar.append(h('button', { class: 'catF' + (filter === k ? ' on' : ''), onclick: () => { filter = k; render(); } }, k === 'hepsi' ? 'Hepsi' : LV[k][0]));
    box.append(bar);
    const list = h('div', { class: 'catList' });
    for (const b of BOOKS.filter(x => filter === 'hepsi' || x.l === filter)) {
      const btn = h('button', { class: 'catGet' }, has(b) ? 'Kitaplıkta ✓' : 'İndir ve aç');
      if (has(b)) btn.disabled = true;
      btn.addEventListener('click', () => get(b, btn));
      list.append(h('div', { class: 'catItem' },
        h('div', { class: 'catInfo' }, h('div', { class: 'catName' }, b.t), h('div', { class: 'catAu' }, b.a)),
        h('span', { class: 'catLv', style: 'background:' + LV[b.l][1] }, LV[b.l][0]), btn));
    }
    box.append(list);
    box.append(h('p', { class: 'muted catNote' }, 'Telifsiz kitaplar (Project Gutenberg). İndirince kitaplığına eklenir.'));
  }
  const old = window.renderLibrary;
  window.renderLibrary = function () { old.apply(this, arguments); render(); };
  render();
  fetch('kitaplar-masal.json').then(r => r.json()).then(x => { BOOKS.push(...x); render(); }).catch(() => {});
  fetch('kitaplar-hikaye.json').then(r => r.json()).then(x => { BOOKS.push(...x); render(); }).catch(() => {});
})();
