# Zinciri Kırma

Günlük planlamayı senin yerine yapan, oyunlaştırılmış kişisel koç. Her gün bir halka;
görevleri bitirdikçe halka dolar, tamamlanan günler geriye uzanan bir zincir oluşturur.

**Teknoloji:** Expo SDK 58 (React Native + Expo Router), react-native-svg + Reanimated,
Zustand (yerel kalıcı veri), Supabase (isteğe bağlı bulut senkronu). Web'de PWA olarak çalışır.

## Özellikler

- **Ana ekran:** yazısız metal halka + birbirine kenetli geçmiş zinciri, seriyle güçlenen alev, dokununca ön/arka yüz çevirme,
  geçmiş halkaya dokununca o günün özeti
- **Rutin · Projeler · Alınacaklar · Aranacaklar** listeleri
- **Yapacağım saat** ile öngörülebilir sıralama (saatli görevler saat sırasıyla, diğerleri önceliğe göre)
- Sabit (tekrarlı) görevler: her gün / 3 günde / haftada / 2 haftada
- Zor gün modu (yalnızca ⭐ kritik görevlerle halkayı kurtarma)
- Turkuaz–turuncu gündüz/akşam teması, Zaman Test Paneli (Hafıza sekmesinden açılır)

## Geliştirme

```bash
npm install
npx expo start          # telefonda Expo Go ile QR kodu okut
npx expo start --web    # tarayıcıda
npx tsc --noEmit        # tip kontrolü
npm run lint            # lint (src + api)
npm test                # gün planı kuralları + MCP uç noktası
```

## Bulut senkronu (isteğe bağlı)

1. supabase.com'da proje aç, `supabase/migrations/20261125000000_init.sql` dosyasını SQL Editor'de çalıştır.
2. Authentication → URL Configuration → **Site URL**'yi yayın adresine (örn. `https://zinciri-kirma.vercel.app`) ayarla;
   hesap onay e-postasındaki bağlantı oraya döner.
3. `.env.example` dosyasını `.env` olarak kopyala, Supabase adresini ve publishable anahtarını yaz.

Giriş e-posta + şifre ile yapılır (Hafıza sekmesi). Bağlantılı giriş bilerek kullanılmıyor: iPhone'da bağlantı
Safari'de açılır ve Safari ile ana ekran uygulamasının verisi ayrıdır.

`.env` git'e gönderilmez. Vercel'de aynı iki değişkeni **Project Settings → Environment Variables** altına ekle.

## Vercel'de PWA olarak yayınlama

Ayarlar `vercel.json` içinde (derleme: `npx expo export --platform web`, çıktı: `dist`, SPA yönlendirmesi).

- **CLI:** `npx vercel --prod`
- **GitHub:** depoyu GitHub'a gönder → Vercel → *Add New Project* → depoyu seç → *Deploy*

iPhone'da yayın adresini **Safari** ile aç → **Paylaş → Ana Ekrana Ekle**. Uygulama tam ekran açılır.
Not: Safari sekmesi ile ana ekran uygulamasının verileri ayrıdır; uygulamayı ana ekrandan kullan.

## Klasör yapısı

```
src/app/          ekranlar (Expo Router)
src/components/   halka, zincir sahnesi, listeler, paneller
src/lib/          zaman, sıralama, zincir hesapları, senkron
src/store/        kalıcı uygulama verisi (Zustand)
supabase/         veritabanı şeması
public/           PWA şablonu, manifest, ikonlar
```

## Ders programı

Listeler → Rutin → **Ders programı**. Dersler haftalık tekrar eder; her ders günü bir görev kopyası oluşur ve zincire
sayılır. Katıldım / Bugün ders yok işaretlenir; kaçırılan ders ertesi güne devretmez, “ders yok” zinciri etkilemez.
Tüm hafta **Metinden aktar** ile yapıştırılabilir (`Gün Saat-Saat KOD Ders adı | Salon | Hoca`).

Bulut yedeği için `supabase/migrations/20261130010000_class_schedule.sql` SQL Editor'de çalıştırılmalı; çalıştırılana
kadar dersler yalnızca cihazda saklanır, diğer senkron etkilenmez.

## Claude bağlayıcısı (sabah brifingi)

`api/mcp.ts`, Claude'un sabah brifingi için dar kapsamlı bir MCP uç noktasıdır. Üç araç sunar:
`bugunu_oku` (salt okuma; uygulama o gün açılmamış olsa bile devreden ve sabit görevler dahil), `takvim_etkinlikleri_yaz` (Google Takvim → `calendar_events`) ve
`brifing_yaz` (→ `briefs`, ana ekranda kart olarak görünür).

Kurulum:
1. `supabase/migrations/20261130000000_briefs.sql` dosyasını Supabase SQL Editor'de çalıştır.
2. Vercel > Settings > Environment Variables: `SUPABASE_SECRET_KEY` ekle (Supabase > Project Settings > API > secret anahtar). Yeniden yayınla.
3. `node scripts/create-mcp-key.mjs <e-postan>` → çıkan SQL'i çalıştır, adresi kopyala.
4. claude.ai > Settings > Connectors > Add custom connector → adresi yapıştır.

Takvimde iptal edilen etkinliklerin uygulamadan da kalkması için `takvim_etkinlikleri_yaz` çağrısında `aralik`
(baslangic, bitis) gönderilmeli; aralıktaki tüm etkinlikler listede olmalı.

Anahtar adresin içinde taşınır (Claude bağlayıcısı özel başlık desteklemediği için) ve sunucu kayıtlarında görünebilir.
Şüphe durumunda iptal edip yenisini üret.

Anahtarı iptal: `update ingest_keys set revoked_at = now() where key_prefix = 'zk_…';`
