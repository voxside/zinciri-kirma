-- Kilitli "sistem kuralı" (Anne ve babanı ara) uygulamadan kalktı: eski aile rutini sıradan, düzenlenebilir ve
-- kaldırılabilir bir rutin oldu. Sunucudaki koruma kalmıştı ve rutinin yeni hâlini "Sistem kuralı kaldırılamaz."
-- diye reddediyordu; uygulama önce kuralları gönderdiği için görevler ve zincir günleri de buluta gidemiyordu.
-- Veriyi silmez; tekrar çalıştırmak güvenlidir.

drop trigger if exists recurring_rules_guard on recurring_rules;
drop trigger if exists tasks_guard on tasks;
drop function if exists guard_locked();
update recurring_rules set system_key = null, is_locked = false where system_key is not null or is_locked;
