-- Akşam 20:00 zincir hatırlatması ayarı. Mevcut veriyi silmez/değiştirmez; tekrar çalıştırmak güvenlidir.
-- Erişim: profiles'ın mevcut RLS kuralı (own_profile: kişi yalnızca kendi satırını okur/günceller).
alter table profiles
  add column if not exists evening_reminder_enabled boolean not null default true,
  add column if not exists last_reminder_sent_date  date;
