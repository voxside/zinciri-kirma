-- Sabah brifingi: Claude'un MCP uç noktası (/api/mcp) üzerinden yazdığı günlük özet.
-- İstemci yalnızca okur; yazma sadece sunucudaki secret anahtarla, kullanıcıya özel yapılır.

create table briefs (
  user_id    uuid not null references profiles on delete cascade,
  day        date not null,
  headline   text not null check (char_length(headline) <= 200),
  body       text not null check (char_length(body) <= 4000),
  source     text not null default 'claude',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table briefs enable row level security;
create policy own_briefs_read on briefs for select
  using (user_id = (select auth.uid()));
