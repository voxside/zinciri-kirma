-- Sesli görev kayıtları (ingest_logs) günlük kotayı sayar. Kullanıcı kendi satırlarını silebiliyor ya da durumunu
-- değiştirebiliyordu; böylece kota sıfırlanabiliyordu. Artık istemci yalnızca okur; yazmayı sunucu yapar
-- (service anahtarı RLS'e takılmaz). coach_reports ile aynı düzen. Veriyi silmez; tekrar çalıştırmak güvenlidir.

alter table ingest_logs enable row level security;
drop policy if exists own_rows on ingest_logs;
drop policy if exists own_logs_read on ingest_logs;
create policy own_logs_read on ingest_logs for select using (user_id = (select auth.uid()));
