# TikTok Otomatik Bilgi Yarışması (Milyoner Konseptli)

Selam arkadaşlar, TikTok yayınlarında etkileşimi artırmak için hazırladığım dikey formatlı (9:16) bilgi yarışması otomasyonunu paylaşıyorum. Tasarım tarafında modern bir görünüm (glassmorphism) kullandım, yayınlarda oldukça şık duruyor.

## Projenin Bazı Özellikleri
*   **Tamamen Otomatik:** Biri doğru cevabı bildiği an bir kaç saniye bekler ve yeni soruya geçer.
*   **Takipçi ve Kazanan Bildirimleri:** Birisi takip ettiğinde veya soruyu bildiğinde profil fotoğrafıyla beraber ekrana "pop-up" olarak düşer.
*   **Kayan Yazı (Ticker):** Üst kısımda istediğiniz duyuruları geçebileceğiniz bir haber bandı var, ayarlar kısmından metni değiştirebilirsiniz.
*   **OBS Uyumlu:** Dikey formatta olduğu için direkt tarayıcı kaynağı olarak ekleyip yayına verebilirsiniz.
*   **Soru Havuzu:** İçinde hazır genel kültür soruları var ama siz istediğiniz kadar soru ekleyebilirsiniz.

## Soru Ekleme / Düzenleme
Sorular projenin içindeki `src/data/baseQuestions.json` dosyasında tutuluyor. Bu dosyayı açıp kendi sorularınızı, şıklarınızı ve doğru cevabı kolayca ekleyebilir veya mevcutları değiştirebilirsiniz. JSON formatında olduğu için istediğiniz kadar soruyla havuzu genişletebilirsiniz.

## Kurulum ve Çalıştırma
1.  Node.js bilgisayarınızda yüklü olmalı.
2.  Klasör içinde terminal açıp `npm install` yazarak paketleri kurun.
3.  `.env.example` dosyasının adını `.env` yapın ve içindeki `TIKTOK_SESSION_ID` kısmını doldurun.

**TikTok Session ID Nasıl Alınır?**
*   Chrome'dan TikTok'a girin, F12'ye basın.
*   **Application** -> **Cookies** kısmından `sessionid` değerini kopyalayıp `.env` dosyasına yapıştırın.

4.  `npm start` yazarak başlatın.
5.  Tarayıcıdan `localhost:3000` adresine girin, kullanıcı adınızı yazıp yayına bağlanın.


Kendi yayınına göre geliştirmek isteyen arkadaşlar kodları dilediği gibi kurcalayabilir. Sorunuz olursa konu altından yazın, yardımcı olmaya çalışırım. İyi yayınlar.
