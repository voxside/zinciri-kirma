-- Kişisel ayarlar (renk, ad, ana sayfa, zor gün modu) hesapta saklansın.
-- Yalnızca sütun ekler; mevcut veriyi değiştirmez, tekrar çalıştırmak güvenlidir. Erişim: profiles'ın mevcut RLS kuralı.

alter table profiles add column if not exists settings jsonb not null default '{}'::jsonb;
