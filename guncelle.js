/* "Güncellemeyi denetle" düğmesi: Ayarlar ekranına eklenir.
   Çalışma: service worker'ın yeni sürümünü ister; varsa indirir ve sayfayı yeniler. */
(function () {
  const swOk = 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost');

  function surumSor(sw) {
    if (!sw) return Promise.resolve(null);
    return new Promise(res => {
      const ch = new MessageChannel();
      ch.port1.onmessage = e => res(e.data);
      sw.postMessage('surum', [ch.port2]);
      setTimeout(() => res(null), 1500);
    });
  }

  async function denetle(durum) {
    if (!swOk) { durum('Bu açılışta güncelleme denetimi yok (sadece yayındaki sitede çalışır).'); return; }
    durum('Denetleniyor…');
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) { durum('Henüz hazır değil, birkaç saniye sonra tekrar dene.'); return; }
      const eski = await surumSor(navigator.serviceWorker.controller);
      await reg.update();
      const yeni = reg.installing || reg.waiting;
      if (!yeni) { durum('Güncelsin. Sürüm ' + (eski || '?')); return; }
      durum('Yeni sürüm indiriliyor…');
      await new Promise(res => {
        if (yeni.state === 'activated') return res();
        yeni.addEventListener('statechange', () => { if (yeni.state === 'activated') res(); });
        setTimeout(res, 20000);
      });
      durum('Yeni sürüm hazır, yenileniyor…');
      setTimeout(() => location.reload(), 600);
    } catch (e) {
      durum('Denetlenemedi. İnternetini kontrol et.');
    }
  }

  function ekle() {
    const sheets = document.querySelectorAll('.sheet');
    const sh = sheets[sheets.length - 1];
    const body = sh && sh.querySelector('.body > div');
    if (!body || body.querySelector('[data-guncelle]')) return;
    const l1 = document.createElement('div'); l1.className = 'l1'; l1.textContent = 'Güncellemeyi denetle';
    const l2 = document.createElement('div'); l2.className = 'l2'; l2.textContent = 'Sürüm: …';
    const g = document.createElement('div'); g.className = 'grow'; g.append(l1, l2);
    const btn = document.createElement('button'); btn.className = 'item'; btn.append(g);
    const kutu = document.createElement('div'); kutu.setAttribute('data-guncelle', '1');
    const baslik = document.createElement('h4'); baslik.className = 'sec'; baslik.textContent = 'Uygulama';
    const liste = document.createElement('div'); liste.className = 'list'; liste.style.marginTop = '8px'; liste.append(btn);
    kutu.append(baslik, liste);
    body.append(kutu);
    surumSor(navigator.serviceWorker && navigator.serviceWorker.controller).then(v => { l2.textContent = v ? 'Sürüm ' + v : 'Sürüm bilinmiyor'; });
    btn.addEventListener('click', () => denetle(t => { l2.textContent = t; }));
  }

  const orj = window.showSettings;
  if (typeof orj === 'function') {
    window.showSettings = function () { const r = orj.apply(this, arguments); try { ekle(); } catch (e) {} return r; };
  }
})();
