-- Not defteri: memory_items cihazlar arası eşitlensin.
-- Yalnızca sütun/tetikleyici ekler; mevcut veriyi değiştirmez, tekrar çalıştırmak güvenlidir.

alter table memory_items
  add column if not exists synced_at  timestamptz not null default now(),
  add column if not exists deleted_at timestamptz;

create or replace trigger memory_items_synced_at before insert or update on memory_items
  for each row execute function set_synced_at();

create index if not exists memory_items_user_synced on memory_items (user_id, synced_at);
