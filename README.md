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
npm test                # gün planı, ders, giriş kuralları + MCP uç noktası
```

## Bulut senkronu (isteğe bağlı)

1. supabase.com'da proje aç, `supabase/migrations/20261125000000_init.sql` dosyasını SQL Editor'de çalıştır.
2. Authentication → URL Configuration → **Site URL**'yi yayın adresine (örn. `https://zinciri-kirma.vercel.app`) ayarla;
   hesap onay e-postasındaki bağlantı oraya döner.
3. `.env.example` dosyasını `.env` olarak kopyala, Supabase adresini ve publishable anahtarını yaz.

Giriş e-posta + şifre ile yapılır (Ayarlar ya da kayıt penceresi). Bağlantılı giriş bilerek kullanılmıyor: iPhone'da
bağlantı Safari'de açılır ve Safari ile ana ekran uygulamasının verisi ayrıdır.

Bulut bağlıyken uygulama hesap ister: hesapsız kişi gezebilir ama bir şey ekleyemez, tamamlayamaz, satın alamaz;
denediğinde kayıt penceresi açılır (`src/lib/account-gate.ts`; depolardaki kilit tek noktada: `src/lib/guest-guard.ts`).
Hesap için e-posta ve şifre zorunlu, ad isteğe bağlı. E-posta onayı zorunlu: **Authentication → Sign In / Providers →
Email → Confirm email** açık olmalı. Onay e-postası uygulamadan yeniden istenebilir; onay bağlantısı siteye döner ve
kişi orada e-posta ve şifresiyle giriş yapar (bağlantıdaki oturum anahtarları kullanılmaz, adresten silinir).

### Şifremi unuttum (e-posta kodu)

Akış: e-posta → tek kullanımlık kod → yeni şifre. Kod 15 dakika geçerli, 60 saniyede bir yeniden istenebilir, 5 yanlış
denemeden sonra yenisi gerekir. Yeni şifre kaydedilince bütün cihazlardaki oturumlar kapanır. Adresin kayıtlı olup
olmadığı bilerek söylenmez (yabancılar kimin üye olduğunu öğrenemesin). Kod ve şifre cihazda saklanmaz.

Supabase'de bir kez yapılacaklar (kodun e-postada görünmesi için şart):

1. **Gmail uygulama şifresi:** Google hesabında 2 adımlı doğrulamayı aç → <https://myaccount.google.com/apppasswords> →
   yeni şifre oluştur. 16 haneli şifre yalnızca Supabase ekranına yazılır; koda, `.env`'e veya sohbete yazma.
2. **Supabase → Authentication → Emails → SMTP Settings → Enable custom SMTP:** Sender email = Gmail adresin, Sender name =
   `Zinciri Kırma`, Host = `smtp.gmail.com`, Port = `465`, Username = Gmail adresin, Password = 1. adımdaki şifre.
3. **Authentication → Emails → Templates → Reset password:** konu `Zinciri Kırma şifre kodun`, içerik:

   ```html
   <h2>Şifre sıfırlama</h2>
   <p>Kodun:</p>
   <p style="font-size:32px;font-weight:bold;letter-spacing:6px">{{ .Token }}</p>
   <p>15 dakika geçerli, tek kullanımlıktır. Sen istemediysen bu e-postayı yok say; kodu kimseyle paylaşma.</p>
   ```

   Şablona `{{ .ConfirmationURL }}` ekleme: bağlantı ve kod aynı tek kullanımlık anahtardır, e-posta tarayıcıları
   bağlantıyı açarsa kod boşa gider.
4. **Authentication → Sign In / Providers → Email:** *Email OTP Expiration* = `900`, *Email OTP Length* = `6`,
   *Minimum password length* = `8`, *Password requirements* = harf ve rakam.

Kişiselleştirme için `supabase/migrations/20261202000000_settings.sql`, not defteri için `20261201000000_notes_sync.sql`, ders programı için `20261130010000_class_schedule.sql` çalıştırılmalı.
Uygulama açıkken diğer cihazdaki değişiklikler 20 saniyede bir çekilir.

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

## İlgi alanları (Gelişim sekmesi)

Her alanın haftalık süre hedefi vardır (Pazartesi–Pazar). Çalışılmayan gün hiçbir zinciri kırmaz; hedef dolduğu anda haftanın
halkası turkuaz mühürlenir, hafta hedefin altında kapanırsa halka kırılır. Haftalık zincir günlük zincirden ayrıdır. Hafta
ortasında eklenen alanın ilk haftası hazırlık sayılır. Kurallar: `src/shared/interests.ts`.

Bulut için `supabase/migrations/20261203000000_interests.sql` SQL Editor'de çalıştırılmalı.

## Takvim ve özel günler

Takvim sekmesi ay/hafta görünümünde rutin, ders, teslim ve etkinlikleri rozetle, zincir durumunu çerçeveyle gösterir. Rutinler aralıklı
(1/3/7/14 gün) ya da haftanın günleri, ayın günleri, seçili tarihler olabilir. Hafta/ay günlerinde kaçan gün devretmez; seçili tarih
devreder. Tamamlanan proje ertesi gün silinmeden Arşiv'e geçer. `supabase/migrations/20261204000000_rule_days_coach.sql` yayından
ÖNCE çalıştırılmalı.

## Halka ekonomisi ve Market

Kazanç saklanmaz, zincir kayıtlarından hesaplanır (`src/shared/economy.ts`); satın alma ve takılı ürünler ayarlar kaydındadır (`buy:`, `equip:`).
Katalog: `src/shared/market.ts`. Para politikası sınırları (çarpan tavanı, azalan getiri, gelir simülasyonu) `tests/economy.test.mjs` ile korunur.

Kendi karakterin: saydam PNG/WebP dosyasını `public/characters/` içine koy, `manifest.json` listesine ekle:

```json
{ "characters": [
  { "id": "ejder", "name": "Ejder", "image": "ejder.png", "price": 260,
    "moods": { "sad": "ejder-uzgun.png", "joy": "ejder-sevinc.png" } },
  { "id": "baykusum", "name": "Baykuşum", "image": "baykus.png", "kind": "companion" }
] }
```

`id` küçük harf/rakam/tire; sonradan değiştirme (satın alma kaydı ona bağlıdır). `price`, `moods`, `kind` (character | companion), `need.streak`, `multiplier` (1–2) ve `interest` (kunduz tasarım, kus müzik, tilki yazılım, tavsan spor, baykus okuma, kurbaga dil, penguen mutfak, kaplumbaga doğa) isteğe bağlıdır.
Kare, en az 256×256, saydam zeminli görsel en iyi sonucu verir.

## Zincir kırılınca

Görevi olan bir gün kırık kapanırsa seviye, TP, Halka, figürler ve seri sıfırlanır. Hiçbiri saklanmadığı için silme yapılmaz: hesap,
son sıfırlama noktasından sonrasını sayar (`src/shared/loss.ts`). Zaman Testi bir kırılma üretirse gerçek güne `reset:` işareti yazılır ve buluta gider; panelden geri alınabilir.

Sonra zincir kırık ve boş durur; onarım bedeli (`src/shared/figures.ts`) ödenene kadar yeni figür takılamaz. Onarınca ücretsiz kadro yeniden seçilir.

## Sürüm ve çevrimdışı

`public/sw.js` derlemeden sonra `scripts/stamp-sw.mjs` ile damgalanır (Vercel bunu kendisi yapar). Yeni sürüm gelince uygulama, yazı yazılmıyorsa
ve panel açık değilse kendiliğinden yenilenir. Hafıza sekmesinin altında çalışan sürüm ve arka planın durumu yazar.

## Widget görseli

`/api/scene?w=364&h=382&px=3` saate göre boyanmış durağan piksel şelale karesi (PNG) verir; `saat=14` ile saat seçilebilir. Kişisel veri içermez.

## Takvim dosyası, kestirme, Yaratıcı Mod

`src/shared/ics.ts` (`buildICSContent`) ve `src/lib/ics.ts` (`downloadICSFile`) görev, rutin, proje, ders ve etkinlikten .ics üretir.

Kestirme adresleri: `/?quick=1` ve `/?view=today` sade hızlı görünüm, `/?view=takvim|listeler|gelisim|koc|notlar|ayarlar|kestirmeler` doğrudan sayfa (`src/shared/launch.ts`).

Yaratıcı Mod (`src/lib/creative.ts`): açıkken uygulama simülasyonda sayılır, buluta yazılmaz; çıkınca ya da sayfa yenilenince yedek geri yüklenir.

## AI Koç

`api/coach.ts` (Vercel fonksiyonu) kullanıcının oturumunu doğrular, verisini sunucuda okur ve en ucuz güncel Claude modeline
(`claude-haiku-5-5`) sorar. Anahtar istemciye gitmez. "Gündem" modu Claude'un web aramasını kullanır (ayrı ücretlidir; kapalıysa
aramasız yanıt verir). Yanıtlar `coach_reports` tablosunda saklanır.

Kurulum (Vercel → Settings → Environment Variables, sonra yeniden yayınla):
- `ANTHROPIC_API_KEY`: console.anthropic.com'dan. Yalnızca Vercel'e yaz; koda veya `.env`'e koyma. Console'da aylık harcama sınırı belirle.
- `COACH_ALLOWED_EMAILS`: uygulama sahibinin e-postaları (virgülle). Koç e-postası doğrulanmış her hesaba açıktır; bu liste yalnızca sınırı genişletir.
- `COACH_DAILY_LIMIT`: listedeki hesapların 24 saatlik sınırı (varsayılan 20).
- `COACH_PUBLIC_LIMIT`: diğer hesapların 24 saatlik sınırı (varsayılan 5). Faturayı sınırlamak için Console'daki aylık harcama sınırı yine şart.

## Kestirmeler (Siri, sabah özeti)

Her kullanıcı kendi anahtarını uygulamada üretir: **Ayarlar → Kestirmeler ve Claude** (`src/app/shortcuts.tsx`). Anahtar (`zk_…`)
yalnızca üretildiği an gösterilir; veritabanına SHA-256 özeti yazılır (`ingest_keys`). İptal edilen anahtar hemen çalışmaz olur.
Aynı anahtar üç yerde geçer (`api/_keys.ts`): `x-api-key` başlığı, `Authorization: Bearer` ya da adresin sonunda `?key=`.

- `GET /api/morning?format=text`: sabah metni: tarih, günlük akış, güne özel işler ve brifingin haber bölümleri (selam kestirmenin kendisinde). Brifing henüz yazılmadıysa dünkünün haberleri okunur. Yapay zekâ kullanmaz, sınırsız.
- `POST /api/siri-task` `{ "text": "…" }`: cümleyi Claude ayrıştırır, görev/alarm ekler. `COACH_ALLOWED_EMAILS` dışındaki hesaplar
  24 saatte `SIRI_PUBLIC_LIMIT` (varsayılan 10) istek yapabilir; sayım `ingest_logs` tablosunda (cümle yazılmaz).
- `/api/mcp?key=…`: Claude bağlayıcısı (aşağıda).

Geçiş: `SIRI_SECRET_KEY` Vercel'de durduğu sürece eski ortak anahtar da çalışır. Kestirmelerdeki anahtarı yenisiyle değiştirdikten
sonra `SIRI_SECRET_KEY` ve `SIRI_USER_EMAIL` değişkenlerini Vercel'den sil; eski yol kendiliğinden kapanır.

Hazır iCloud kestirmeleri (isteğe bağlı, bir kez): iPhone'da sabah ve görev kestirmesini uygulamadaki adımlarla kur, anahtar yerine
"İçe Aktarma Sorusu" ekle (Kestirme ayrıntıları → Kurulum → anahtar alanı), sonra Paylaş → iCloud Bağlantısını Kopyala.
Bağlantıları Vercel'e `EXPO_PUBLIC_SHORTCUT_MORNING_URL` ve `EXPO_PUBLIC_SHORTCUT_TASK_URL` olarak yaz (gizli değildir, anahtar
içermez); yeniden yayınlayınca Kestirmeler sayfasında "Hazır kestirmeyi ekle" düğmesi çıkar.

JSONBin özeti kaldırıldı; `JSONBIN_MASTER_KEY` Vercel'den silinebilir.

## Claude bağlayıcısı (sabah brifingi)

`api/mcp.ts`, Claude'un sabah brifingi için dar kapsamlı bir MCP uç noktasıdır. Üç araç sunar:
`bugunu_oku` (salt okuma; uygulama o gün açılmamış olsa bile devreden ve sabit görevler dahil), `takvim_etkinlikleri_yaz` (Google Takvim → `calendar_events`) ve
`brifing_yaz` (→ `briefs`, ana ekranda kart olarak görünür). Sabah kestirmesi brifingten yalnızca haber bölümlerini okur (başlığında haber, gündem, moda, tekstil, yarışma ya da defile geçen bölümler). Bu yüzden brifingi yazan rutin, görev özetini değil, haberleri "Bölüm adı:" satırı ve altında "- " maddeleriyle yazmalı.

Kurulum:
1. `supabase/migrations/20261130000000_briefs.sql` dosyasını Supabase SQL Editor'de çalıştır.
2. Vercel > Settings > Environment Variables: `SUPABASE_SECRET_KEY` ekle (Supabase > Project Settings > API > secret anahtar). Yeniden yayınla.
3. Uygulamada **Ayarlar → Kestirmeler ve Claude** → anahtar üret; "Claude bağlayıcısı" bölümündeki hazır adresi kopyala.
   (Eski yol: `node scripts/create-mcp-key.mjs <e-postan>` → çıkan SQL'i çalıştır.)
4. claude.ai > Settings > Connectors > Add custom connector → adresi yapıştır.

Takvimde iptal edilen etkinliklerin uygulamadan da kalkması için `takvim_etkinlikleri_yaz` çağrısında `aralik`
(baslangic, bitis) gönderilmeli; aralıktaki tüm etkinlikler listede olmalı.

Anahtar adresin içinde taşınır (Claude bağlayıcısı özel başlık desteklemediği için) ve sunucu kayıtlarında görünebilir.
Şüphe durumunda iptal edip yenisini üret.

Anahtarı iptal: Kestirmeler sayfasında "İptal et" (ya da `update ingest_keys set revoked_at = now() where key_prefix = 'zk_…';`).
