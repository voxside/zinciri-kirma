/**
 * Girdiden her cihazda aynı UUID biçimli kimliği üretir (cyrb128 karması).
 * Sabit kuralın günlük kopyası için kullanılır: iki cihaz aynı gün için aynı
 * kimliği üretir, senkronizasyonda çift kayıt oluşmaz.
 */
export function deterministicUuid(input: string): string {
  let h1 = 1779033703,
    h2 = 3144134277,
    h3 = 1013904242,
    h4 = 2773480762;
  for (let i = 0; i < input.length; i++) {
    const k = input.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  const hex = [h1 ^ h2 ^ h3 ^ h4, h2 ^ h1, h3 ^ h1, h4 ^ h1]
    .map((n) => (n >>> 0).toString(16).padStart(8, '0'))
    .join('');
  // 8-4-4-4-12, sürüm nibble'ı 5, varyant 8..b
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    '5' + hex.slice(13, 16),
    ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16) + hex.slice(17, 20),
    hex.slice(20, 32),
  ].join('-');
}

/** Dersin belirli gündeki kopyası — her cihazda aynı kimlik. */
export const classInstanceId = (blockId: string, day: string) => deterministicUuid(`class:${blockId}:${day}`);

export const ruleInstanceId = (ruleId: string, day: string) => deterministicUuid(`rule:${ruleId}:${day}`);
