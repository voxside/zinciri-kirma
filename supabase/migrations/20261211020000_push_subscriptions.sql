-- Web Push abonelikleri (dürtme ve akşam hatırlatması). Mevcut veriyi silmez/değiştirmez; tekrar çalıştırmak güvenlidir.
-- Gönderim sunucuda (api/send-nudge-push.ts, api/cron/evening-reminder.ts) gizli anahtarla yapılır; istemci yalnızca
-- kendi aboneliklerini görür.

create table if not exists push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references profiles on delete cascade,
  endpoint     text not null unique check (endpoint like 'https://%'),
  p256dh       text not null,
  auth         text not null,
  device_label text check (char_length(device_label) <= 40),
  created_at   timestamptz not null default now()
);
create index if not exists push_subscriptions_user on push_subscriptions (user_id);

alter table push_subscriptions enable row level security;

drop policy if exists push_own_select on push_subscriptions;
create policy push_own_select on push_subscriptions for select using (user_id = (select auth.uid()));
drop policy if exists push_own_insert on push_subscriptions;
create policy push_own_insert on push_subscriptions for insert with check (user_id = (select auth.uid()));
drop policy if exists push_own_delete on push_subscriptions;
create policy push_own_delete on push_subscriptions for delete using (user_id = (select auth.uid()));

-- Aynı cihaz (endpoint) başka hesapla kaydedilmişse o kayıt bu hesaba geçer: bildirim o an cihazda oturum açık olana gider.
-- (endpoint benzersiz ve öteki hesabın satırı RLS ile görünmediği için bunu istemci tek başına yapamaz.)
create or replace function save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_label text)
returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'oturum yok';
  end if;
  insert into push_subscriptions (user_id, endpoint, p256dh, auth, device_label)
  values (me, p_endpoint, p_p256dh, p_auth, left(p_label, 40))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        device_label = excluded.device_label, created_at = now();
end $$;

revoke all on function save_push_subscription(text, text, text, text) from public, anon;
grant execute on function save_push_subscription(text, text, text, text) to authenticated;
