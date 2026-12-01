// Yeni sürüm gelince kendiliğinden yenileme (web/PWA). iPhone ana ekran uygulaması eski sayfayı bellekte tutabilir;
// uygulama öne gelince yeni sürüm aranır, yazı yazılmıyor ve panel açık değilse sayfa yenilenir.

import { useEffect } from 'react';
import { Platform } from 'react-native';

const CHECK_MS = 30 * 60_000;
const LAST = 'zk-reload-at';

/** Yarım kalan bir şey var mı: odaklı yazı alanı ya da açık panel */
function busy(): boolean {
  const el = document.activeElement;
  if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return true;
  return !!document.querySelector('[aria-modal="true"], [role="dialog"]');
}

let wanted = false;
let timer = 0;
function reloadWhenIdle() {
  wanted = true;
  clearTimeout(timer);
  if (busy()) {
    timer = window.setTimeout(reloadWhenIdle, 4000);
    return;
  }
  // Art arda yenileme döngüsüne girmesin.
  try {
    if (Date.now() - Number(sessionStorage.getItem(LAST) ?? 0) < 60_000) return;
    sessionStorage.setItem(LAST, String(Date.now()));
  } catch {
    return;
  }
  window.location.reload();
}

const entryOf = (html: string) => /entry-([a-f0-9]{8,})\.js/.exec(html)?.[1] ?? null;
/** Çalışan derleme; geliştirmede null */
export const runningBuild = (): string | null => {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return null;
  for (const s of Array.from(document.scripts)) {
    const id = entryOf(s.src);
    if (id) return id;
  }
  return null;
};

async function checkPage() {
  const mine = runningBuild();
  if (!mine || !navigator.onLine) return;
  try {
    const res = await fetch('/', { cache: 'no-store' });
    const latest = res.ok ? entryOf(await res.text()) : null;
    if (latest && latest !== mine) reloadWhenIdle();
  } catch {
    /* çevrimdışı */
  }
}

export function useAutoUpdate() {
  useEffect(() => {
    if (Platform.OS !== 'web' || __DEV__ || typeof window === 'undefined') return;
    let reg: ServiceWorkerRegistration | undefined;
    const sw = navigator.serviceWorker as ServiceWorkerContainer | undefined;
    const had = !!sw?.controller;
    // İlk kurulumda sayfa zaten yenidir; yalnızca sürüm değişince yenilenir.
    const onController = () => {
      if (had) void checkPage();
    };
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      reg?.update().catch(() => {});
      if (wanted) reloadWhenIdle();
      else void checkPage();
    };
    sw?.addEventListener('controllerchange', onController);
    sw?.register('/sw.js', { updateViaCache: 'none' }).then((r) => (reg = r)).catch(() => {});
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    const id = window.setInterval(check, CHECK_MS);
    return () => {
      sw?.removeEventListener('controllerchange', onController);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
      clearInterval(id);
    };
  }, []);
}
