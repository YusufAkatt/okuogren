# Sürüm numarası (önemli)

Sitede bir şey değiştirip yayınlamadan önce `sw.js` dosyasının en üstündeki
`const SURUM = '9';` satırındaki sayıyı 1 artır.

Neden: "Güncellemeyi denetle" düğmesi, sw.js dosyası değişmişse yeni sürüm var der.
Sayı artmazsa telefonlar yeni dosyaları geç görebilir ve düğme "Güncelsin" der.
Yeni dosya eklersen adını sw.js içindeki FILES listesine de ekle.
