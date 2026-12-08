// Yalnızca web/PWA: kalıcı depolama isteği + temaya göre tarayıcı/durum çubuğu rengi.
//
// Veriler zaten kalıcı: zustand "persist" → AsyncStorage → web'de localStorage
// (anahtarlar: "zinciri-kirma/v1" görevler/rutinler/projeler/zincir, "zinciri-kirma/time" saat ayarları).
// Tema ayrıca saklanmaz; saatten hesaplanır.

import { useEffect } from 'react';
import { Platform } from 'react-native';

import type { Theme } from '@/constants/theme';

/** Yazı alanında değilse sayfayı en başa döndürür (iOS klavye kapanınca görünüm yukarı-sola kayık kalıyordu). */
export function resetPageScroll() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
  if (document.documentElement.scrollLeft || document.documentElement.scrollTop) document.documentElement.scrollTo(0, 0);
  if (document.body.scrollLeft || document.body.scrollTop) document.body.scrollTo(0, 0);
}

export function useWebPwa(t: Theme) {
  // iOS: klavye açılınca tarayıcı sayfayı kaydırır, kapanınca geri getirmez. Odak yazı alanından çıkınca ve görünür
  // alan eski boyuna dönünce sayfa başa alınır.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    let id: ReturnType<typeof setTimeout> | undefined;
    const later = () => {
      clearTimeout(id);
      id = setTimeout(resetPageScroll, 120);
    };
    const vv = window.visualViewport;
    document.addEventListener('focusout', later);
    vv?.addEventListener('resize', later);
    window.addEventListener('scroll', later, { passive: true });
    return () => {
      clearTimeout(id);
      document.removeEventListener('focusout', later);
      vv?.removeEventListener('resize', later);
      window.removeEventListener('scroll', later);
    };
  }, []);

  // Tarayıcıdan verileri "kalıcı" işaretlemesini iste (depolama baskısında silinmesin).
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined') return;
    navigator.storage?.persist?.().catch(() => {});
  }, []);

  // Gündüz/akşam değişince tarayıcı arayüz rengini ve sayfa zeminini güncelle.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', t.bg);
    document.documentElement.style.backgroundColor = t.bg;
    document.body.style.backgroundColor = t.bg;
    document.documentElement.style.setProperty('--focus', t.primary);
    document.documentElement.dataset.look = t.look;
  }, [t.bg, t.primary, t.look]);
}
