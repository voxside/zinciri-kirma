// Claude bağlayıcısı için bir erişim anahtarı üretir.
// Kullanım:  node scripts/create-mcp-key.mjs sen@ornek.com
// Çıktıdaki SQL'i Supabase > SQL Editor'de çalıştır, anahtarı bir kez kopyala.
// Anahtar veritabanında saklanmaz; yalnızca SHA-256 özeti yazılır.
import { createHash, randomBytes } from 'node:crypto';

const email = process.argv[2];
if (!email || !email.includes('@')) {
  console.error('Kullanım: node scripts/create-mcp-key.mjs <uygulamadaki e-postan>');
  process.exit(1);
}
const key = 'zk_' + randomBytes(32).toString('base64url');
const hash = createHash('sha256').update(key).digest('hex');
const prefix = key.slice(0, 8);
const safeEmail = email.replace(/'/g, "''");

console.log('\n1) Supabase SQL Editor\'de çalıştır:\n');
console.log(
  `insert into ingest_keys (user_id, key_hash, key_prefix, label)\n` +
    `select id, '${hash}', '${prefix}', 'Claude sabah brifingi'\n` +
    `from auth.users where email = '${safeEmail}';\n`,
);
console.log('2) Claude bağlayıcı adresi (GİZLİ — kimseyle paylaşma):\n');
console.log(`https://zinciri-kirma-jade.vercel.app/api/mcp?key=${key}\n`);
console.log('İptal etmek için: update ingest_keys set revoked_at = now() where key_prefix = \'' + prefix + "';\n");
