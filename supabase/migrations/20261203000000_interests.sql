-- İlgi alanları + AI Koç. Mevcut skill_hubs / skill_tasks tablolarını kullanır; veri silmez, tekrar çalıştırmak güvenlidir.

alter table skill_hubs
  add column if not exists category  text,
  add column if not exists start_day date,
  add column if not exists targets   jsonb not null default '[]'::jsonb;   -- [{from, min}] haftalık hedef geçmişi

alter table skill_tasks
  add column if not exists done_on date;                                   -- "Neler Yaptım" tarihi

create index if not exists skill_hubs_user_synced on skill_hubs (user_id, synced_at);
create index if not exists skill_tasks_user_synced on skill_tasks (user_id, synced_at);

-- Kayıtlı çalışma süreleri
create table if not exists skill_sessions (
  id         uuid primary key,
  hub_id     uuid not null references skill_hubs on delete cascade,
  user_id    uuid not null references profiles on delete cascade,
  day        date not null,
  minutes    smallint not null check (minutes between 1 and 720),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  synced_at  timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists skill_sessions_user_synced on skill_sessions (user_id, synced_at);
create or replace trigger skill_sessions_synced_at before insert or update on skill_sessions
  for each row execute function set_synced_at();
alter table skill_sessions enable row level security;
drop policy if exists own_rows on skill_sessions;
create policy own_rows on skill_sessions for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- AI Koç yanıtları (günlük kullanım sınırı da buradan sayılır). Yalnızca sunucu yazar, kullanıcı kendi yanıtını okur.
create table if not exists coach_reports (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles on delete cascade,
  mode        text not null check (mode in ('roadmap','trends','mentor','ask')),
  interest_id uuid references skill_hubs on delete set null,
  question    text check (char_length(question) <= 600),
  status      text not null default 'pending' check (status in ('pending','ok','failed')),
  body        text,
  sources     jsonb not null default '[]'::jsonb,
  usage       jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists coach_reports_user_time on coach_reports (user_id, created_at desc);
alter table coach_reports enable row level security;
drop policy if exists own_reports_read on coach_reports;
create policy own_reports_read on coach_reports for select using (user_id = (select auth.uid()));
