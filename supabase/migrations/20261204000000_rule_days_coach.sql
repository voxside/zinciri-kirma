-- Rutinler için özel günler + koç seviye testi. Mevcut veriyi değiştirmez, tekrar çalıştırmak güvenlidir.

alter table recurring_rules add column if not exists schedule jsonb;  -- {kind: week|month|dates, ...}; boş = interval_days

alter table coach_reports add column if not exists payload jsonb;     -- seviye testi soruları / planı
alter table coach_reports drop constraint if exists coach_reports_mode_check;
alter table coach_reports add constraint coach_reports_mode_check
  check (mode in ('roadmap','trends','mentor','ask','assess','plan'));
