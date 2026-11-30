-- Ders programı: weekly_blocks'a ders ayrıntıları.
-- Yalnızca sütun ekler; mevcut veriyi değiştirmez, tekrar çalıştırmak güvenlidir.

alter table weekly_blocks
  add column if not exists code    text,   -- ders kodu
  add column if not exists room    text,   -- salon
  add column if not exists teacher text;   -- dersi veren

create index if not exists weekly_blocks_user_synced on weekly_blocks (user_id, synced_at);
