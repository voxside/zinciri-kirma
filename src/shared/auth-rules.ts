// Giriş ve şifre sıfırlama kuralları (bağımlılıksız). Testler: tests/auth.test.mjs

/** Kodun geçerlilik süresi. Supabase > Authentication > Sign In / Providers > Email > "Email OTP Expiration" ile aynı olmalı. */
export const CODE_TTL_S = 15 * 60;
/** Tekrar gönderme bekleme süresi (Supabase'in kişi başı en az aralığı 60 sn). */
export const RESEND_WAIT_S = 60;
/** Bu kadar yanlış denemeden sonra yeni kod istenir. */
export const MAX_ATTEMPTS = 5;
export const MIN_PASSWORD = 8;

export const normalizeEmail = (s: string) => s.trim().toLowerCase();
export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());

/** Boşluk, tire gibi ayraçları atar; yalnızca rakam kalır. */
export const normalizeCode = (s: string) => s.replace(/\D/g, '').slice(0, 10);
export const isCode = (s: string) => /^\d{6,10}$/.test(s);

/** Yeni şifre sorunu; yoksa null. */
export function passwordProblem(password: string, email = ''): string | null {
  if (password.length < MIN_PASSWORD) return `En az ${MIN_PASSWORD} karakter olmalı.`;
  if (new TextEncoder().encode(password).length > 72) return 'En fazla 72 bayt olabilir.';
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) return 'En az bir harf ve bir rakam içermeli.';
  const name = normalizeEmail(email).split('@')[0];
  if (name.length >= 4 && password.toLowerCase().includes(name)) return 'E-posta adını içermemeli.';
  return null;
}

/** Kalan saniye (0'ın altına inmez). */
export const secondsLeft = (sentAt: number, totalS: number, now: number) =>
  Math.max(0, Math.ceil((sentAt + totalS * 1000 - now) / 1000));

export const formatClock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export interface AuthErrorLike {
  message: string;
  code?: string;
  status?: number;
  name?: string;
}

// AuthRetryableFetchError sunucunun 5xx yanıtlarında da gelir; bağlantı hatası yalnızca durum kodu olmadığındadır.
const isNetwork = (e: AuthErrorLike) =>
  (e.name === 'AuthRetryableFetchError' && !e.status) ||
  e.status === 0 ||
  /failed to fetch|network request failed|load failed|networkerror/i.test(e.message);

const OFFLINE = 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.';

const BY_CODE: Record<string, string> = {
  invalid_credentials: 'E-posta veya şifre hatalı.',
  email_not_confirmed: 'E-postanı henüz onaylamadın. Gelen kutundaki onay bağlantısına tıkla, sonra giriş yap.',
  user_already_exists: 'Bu e-postayla zaten bir hesap var. “Giriş yap”ı seç.',
  email_address_invalid: 'Geçerli bir e-posta adresi yaz.',
  weak_password: 'Bu şifre çok zayıf ya da sızmış şifreler listesinde. Başka bir şifre seç.',
  same_password: 'Yeni şifre eskisiyle aynı olamaz.',
  over_email_send_rate_limit: 'Çok fazla e-posta istendi. Birkaç dakika sonra tekrar dene.',
  over_request_rate_limit: 'Çok fazla deneme yapıldı. Birkaç dakika sonra tekrar dene.',
  signup_disabled: 'Yeni hesap açma kapalı.',
};

const BY_TEXT: [RegExp, string][] = [
  [/invalid login credentials/i, BY_CODE.invalid_credentials],
  [/email not confirmed/i, BY_CODE.email_not_confirmed],
  [/already (been )?registered/i, BY_CODE.user_already_exists],
  [/different from the old password/i, BY_CODE.same_password],
  [/password should/i, `Şifre kurallara uymuyor: en az ${MIN_PASSWORD} karakter, harf ve rakam.`],
  [/rate limit|too many|only request this after/i, BY_CODE.over_request_rate_limit],
  [/invalid email|unable to validate email/i, BY_CODE.email_address_invalid],
  [/session missing|jwt expired/i, 'Oturum süresi doldu. Yeni bir kod iste.'],
];

/** Giriş, e-posta onaylanmadığı için olmadı (onay e-postasını yeniden gönderme düğmesi çıkar). */
export const NOT_CONFIRMED = BY_CODE.email_not_confirmed;

/**
 * E-posta onay bağlantısından dönüş (adresin # kısmı). Onay olduysa Supabase "type=signup", olmadıysa (süresi dolmuş ya
 * da kullanılmış bağlantı) "error" ekler. Oturum anahtarları kullanılmaz: kişi kendi şifresiyle giriş yapar.
 */
export function confirmLinkOutcome(hash: string): 'confirmed' | 'failed' | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  if (p.has('error') || p.has('error_code')) return 'failed';
  if (p.get('type') === 'signup' || p.get('type') === 'email') return 'confirmed';
  return null;
}

export function authMessage(e: AuthErrorLike): string {
  if (isNetwork(e)) return OFFLINE;
  if (e.code && BY_CODE[e.code]) return BY_CODE[e.code];
  return BY_TEXT.find(([re]) => re.test(e.message))?.[1] ?? 'Beklenmeyen bir hata oldu. Biraz sonra tekrar dene.';
}

/**
 * Kod isteme sonucu. Kayıtlı olmayan adres ile kayıtlı adres AYNI sonucu almalı: aksi hâlde kimin üye olduğu
 * anlaşılır. Kişi başı bekleme sınırı yalnızca kayıtlı adreste görülür, bu yüzden başarı gibi ele alınır.
 */
export function requestOutcome(e: AuthErrorLike | null): { ok: true } | { ok: false; message: string } {
  if (!e) return { ok: true };
  if (isNetwork(e)) return { ok: false, message: OFFLINE };
  if (e.code === 'over_email_send_rate_limit' || /only request this after/i.test(e.message)) return { ok: true };
  if (e.code === 'email_address_invalid') return { ok: false, message: BY_CODE.email_address_invalid };
  if (e.code === 'over_request_rate_limit' || e.status === 429) return { ok: false, message: BY_CODE.over_request_rate_limit };
  return { ok: false, message: 'E-posta şu an gönderilemedi. Biraz sonra tekrar dene.' };
}

/** Sunucu yanlış ve süresi dolmuş kodu ayırmaz (otp_expired); süreyi biz bildiğimiz için ayırırız. */
export function verifyMessage(e: AuthErrorLike, ctx: { expired: boolean; attemptsLeft: number }): string {
  if (isNetwork(e)) return OFFLINE;
  if (e.code === 'over_request_rate_limit' || e.status === 429) return BY_CODE.over_request_rate_limit;
  if ((e.status ?? 0) >= 500) return 'Sunucu şu an yanıt vermiyor. Biraz sonra tekrar dene.';
  if (ctx.expired) return 'Kodun süresi doldu. Yeni bir kod iste.';
  if (ctx.attemptsLeft <= 0) return 'Çok fazla yanlış deneme. Yeni bir kod iste.';
  return `Kod yanlış veya artık geçerli değil. ${ctx.attemptsLeft} deneme hakkın kaldı.`;
}

/** Yanlış deneme hakkından düşülmeyecek (kullanıcının hatası olmayan) durumlar. */
export const countsAsAttempt = (e: AuthErrorLike) =>
  !isNetwork(e) && e.code !== 'over_request_rate_limit' && e.status !== 429 && (e.status ?? 400) < 500;
