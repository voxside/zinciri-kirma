// Cihazdan resim seç ve tarayıcıda sıkıştır (canvas → JPEG). Sunucuya hiçbir şey gönderilmez.
// Yalnızca web (PWA); yerel uygulamada null döner.

import { Platform } from 'react-native';

import { fitSize, IMAGE_EDGE, IMAGE_QUALITY } from '@/shared/note-images';

function pickFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';
    let settled = false;
    const done = (f: File | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(f);
    };
    input.addEventListener('change', () => done(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => done(null));
    document.body.appendChild(input);
    input.click();
  });
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image'));
    };
    img.src = url;
  });
}

/** Sıkıştırılmış JPEG data URL; vazgeçilirse ya da okunamazsa null. */
export async function pickCompressedImage(): Promise<string | null> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return null;
  const file = await pickFile();
  if (!file || !file.type.startsWith('image/')) return null;
  try {
    const img = await loadImage(file);
    const { w, h } = fitSize(img.naturalWidth, img.naturalHeight, IMAGE_EDGE);
    if (!w || !h) return null;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    // Saydam PNG siyaha dönmesin
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', IMAGE_QUALITY);
  } catch {
    return null;
  }
}
