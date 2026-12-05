import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  authMessage,
  confirmLinkOutcome,
  countsAsAttempt,
  formatClock,
  isCode,
  isEmail,
  normalizeCode,
  NOT_CONFIRMED,
  normalizeEmail,
  passwordProblem,
  requestOutcome,
  secondsLeft,
  verifyMessage,
} from '../src/shared/auth-rules.ts';

test('e-posta ve kod temizliği', () => {
  assert.equal(normalizeEmail('  Ad@Ornek.TEST '), 'ad@ornek.test');
  assert.equal(isEmail('ad@ornek.test'), true);
  for (const bad of ['', 'ad', 'ad@', 'ad@ornek', 'a d@ornek.test']) assert.equal(isEmail(bad), false, bad);
  assert.equal(normalizeCode(' 123-456 '), '123456');
  assert.equal(isCode('12345'), false);
  assert.equal(isCode('12345678'), true);
});

test('şifre kuralları', () => {
  assert.match(passwordProblem('abc1'), /8 karakter/);
  assert.match(passwordProblem('abcdefgh'), /rakam/);
  assert.match(passwordProblem('12345678'), /harf/);
  assert.match(passwordProblem('kerempass1', 'kerem@ornek.test'), /E-posta adını/);
  assert.match(passwordProblem('ş'.repeat(40) + '1'), /72 bayt/);
  assert.equal(passwordProblem('güçlüşifre9', 'kerem@ornek.test'), null);
});

test('sayaç', () => {
  assert.equal(secondsLeft(0, 60, 500), 60);
  assert.equal(secondsLeft(0, 60, 59_001), 1);
  assert.equal(secondsLeft(0, 60, 99_000), 0);
  assert.equal(formatClock(905), '15:05');
});

test('kod isteme: kayıtlı ve kayıtsız adres ayırt edilemez', () => {
  const unknown = requestOutcome(null);
  const perUserLimit = requestOutcome({ message: 'For security purposes, you can only request this after 42 seconds.', status: 429, code: 'over_email_send_rate_limit' });
  assert.deepEqual(perUserLimit, unknown);
  assert.equal(requestOutcome({ message: 'Failed to fetch', name: 'AuthRetryableFetchError', status: 0 }).ok, false);
  for (const name of ['AuthApiError', 'AuthRetryableFetchError'])
    assert.match(requestOutcome({ name, message: 'Error sending recovery email', status: 500 }).message, /gönderilemedi/);
});

test('kod doğrulama: yanlış, süresi dolmuş, hak bitmiş, bağlantı', () => {
  const bad = { message: 'Token has expired or is invalid', status: 403, code: 'otp_expired' };
  assert.match(verifyMessage(bad, { expired: false, attemptsLeft: 3 }), /3 deneme/);
  assert.match(verifyMessage(bad, { expired: true, attemptsLeft: 3 }), /süresi doldu/);
  assert.match(verifyMessage(bad, { expired: false, attemptsLeft: 0 }), /fazla yanlış/);
  const off = { message: 'Failed to fetch', name: 'AuthRetryableFetchError', status: 0 };
  assert.match(verifyMessage(off, { expired: false, attemptsLeft: 3 }), /Bağlantı/);
  assert.equal(countsAsAttempt(bad), true);
  assert.equal(countsAsAttempt(off), false);
  assert.equal(countsAsAttempt({ message: 'x', status: 502 }), false);
});

test('hata metinleri Türkçe; bilinmeyen sunucu metni kullanıcıya sızmaz', () => {
  assert.match(authMessage({ message: 'Invalid login credentials' }), /hatalı/);
  assert.match(authMessage({ message: 'x', code: 'same_password' }), /aynı olamaz/);
  assert.match(authMessage({ message: 'pq: internal detail' }), /Beklenmeyen/);
});

test('onay bağlantısından dönüş: onaylandı / olmadı / ilgisiz adres', () => {
  assert.equal(confirmLinkOutcome('#access_token=x&refresh_token=y&expires_in=3600&token_type=bearer&type=signup'), 'confirmed');
  assert.equal(confirmLinkOutcome('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'), 'failed');
  assert.equal(confirmLinkOutcome(''), null);
  assert.equal(confirmLinkOutcome('#quick=1'), null);
  // Onaylanmamış hesapla giriş: yeniden gönderme düğmesi bu metne bakar
  assert.equal(authMessage({ message: 'Email not confirmed', code: 'email_not_confirmed', status: 400 }), NOT_CONFIRMED);
  assert.equal(authMessage({ message: 'Email not confirmed', status: 400 }), NOT_CONFIRMED);
});
