// Su dünyası kuralları: saat davranışı (uyku, günaydın), su seviyesi ve canlıların yüzüşü. Bağımlılıksız.
// Çizim ve dokunma: src/components/aquarium.tsx. stepWorld her karede çalışır (web'de ana iş parçacığı, telefonda UI
// iş parçacığı); bu yüzden 'worklet' işaretlidir ve yalnızca sayı hesabı yapar. Testler: tests/aquarium.test.mjs
//
// Market, puan ve coin hesabına dokunmaz: yalnızca ekranda ne görüneceğini söyler.

export const SLEEP_HOUR = 23;
export const WAKE_HOUR = 8;

/** Uyku penceresi (saat, ondalıklı: 23.5 = 23:30). Kullanıcı ilk kurulumda ve Ayarlar'da seçer; varsayılan 23:00–08:00. */
export interface SleepWindow {
  sleep: number;
  wake: number;
}
export const DEFAULT_WINDOW: SleepWindow = { sleep: SLEEP_HOUR, wake: WAKE_HOUR };

/** "HH:MM" → ondalıklı saat; geçersizse null. */
export function parseHm(s: string | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s ?? '');
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h + min / 60 : null;
}

/** Seçilen saatlerden uyku penceresi; bozuk değer varsayılana döner. */
export function sleepWindow(sleep: string | undefined, wake: string | undefined): SleepWindow {
  return { sleep: parseHm(sleep) ?? SLEEP_HOUR, wake: parseHm(wake) ?? WAKE_HOUR };
}

/** Uyku saatinden uyanma saatine dek ana karakter ve bütün canlılar uyur (gece yarısını aşabilir). */
export const isSleepTime = (hour: number, w: SleepWindow = DEFAULT_WINDOW) =>
  w.sleep === w.wake ? false : w.sleep > w.wake ? hour >= w.sleep || hour < w.wake : hour >= w.sleep && hour < w.wake;

/**
 * Su seviyesi (0: hazne boş, 1: ağzına kadar dolu). Gün boyu canlılar rahatça yüzecek kadar su var; görev bittikçe
 * yükselir. Zincir tehlikedeyken su belirgin biçimde çekilir; o akşam görevler ilerledikçe biraz toparlanır, tehlike
 * geçince eski seviyesine dolar.
 */
export const WATER = { calm: 0.72, min: 0.64, max: 0.93, low: 0.24, lowTop: 0.42 } as const;

export function waterLevel(progress: number, hasTasks: boolean, risk: boolean): number {
  const p = Math.max(0, Math.min(1, progress));
  if (risk) return WATER.low + (WATER.lowTop - WATER.low) * Math.min(1, p / 0.5);
  if (!hasTasks) return WATER.calm;
  return WATER.min + (WATER.max - WATER.min) * p;
}

/** swim: serbest yüzüş · sleep: uyku (yavaş, yerinde süzülür) · rest: bitkin, tabanda yatar */
export type SwimMode = 'swim' | 'sleep' | 'rest';
export type MainMood = 'sad' | 'calm' | 'happy' | 'joy';
export type FishMood = 'joy' | 'happy' | 'calm' | 'worried' | 'asleep';
/** Yüzde ruh halinin önüne geçen durum: uyku ya da bitkinlik */
export type FaceOverride = 'sleep' | 'tired' | null;

export interface Behavior {
  mode: SwimMode;
  face: FaceOverride;
  /** Yüzüş hızı (1: mutlu) */
  speed: number;
}

/** Enerji ruh haline göre: coşkulu hızlı ve oyuncu, durgun yavaş. */
export const MAIN_SPEED: Record<MainMood, number> = { sad: 0.45, calm: 0.7, happy: 1, joy: 1.35 };
export const FISH_SPEED: Record<FishMood, number> = { joy: 1.4, happy: 1.05, calm: 0.78, worried: 0.5, asleep: 0.12 };
export const SLEEP_SPEED = 0.12;
export const REST_SPEED = 0.05;

/** Ana karakter. Zincir tehlikesi akşam 20:00'den sonra olur; 23:00'ten sonra da sürüyorsa tabanda uyur. */
export function mainBehavior(mood: MainMood, hour: number, risk: boolean, w: SleepWindow = DEFAULT_WINDOW): Behavior {
  const night = isSleepTime(hour, w);
  if (risk) return { mode: 'rest', face: night ? 'sleep' : 'tired', speed: REST_SPEED };
  if (night) return { mode: 'sleep', face: 'sleep', speed: SLEEP_SPEED };
  return { mode: 'swim', face: null, speed: MAIN_SPEED[mood] };
}

/** İlgi alanı canlısı. Uzun süredir çalışılmayan alanın canlısı ("Uyuyor") gündüz de uyur. */
export function fishBehavior(mood: FishMood, hour: number, risk: boolean, w: SleepWindow = DEFAULT_WINDOW): Behavior {
  const night = isSleepTime(hour, w);
  if (risk) return { mode: 'rest', face: night || mood === 'asleep' ? 'sleep' : 'tired', speed: REST_SPEED };
  if (night || mood === 'asleep') return { mode: 'sleep', face: 'sleep', speed: SLEEP_SPEED };
  return { mode: 'swim', face: null, speed: FISH_SPEED[mood] };
}

// ── Günaydın ve İyi geceler ─────────────────────────────────────────────────
// Selamı yalnızca ana karakter verir, tek balonda. Her takvim gününde en çok bir Günaydın ve bir İyi geceler: balon
// gösterildiği anda gün kaydedilir (cihazda kalıcı), uygulama aynı gün yeniden açılınca çıkmaz.

export type GreetKind = 'morning' | 'night';
/** Her selamın son gösterildiği gün (YYYY-MM-DD) */
export type GreetLog = Partial<Record<GreetKind, string>>;
export const NO_GREETS: GreetLog = {};
/** Günaydın uyanma saatinden sonra en çok bu kadar saat (öğleden sonra "Günaydın" denmez) */
export const MORNING_SPAN = 5;
/** İyi geceler uyku saatinden bu kadar saat önce başlar… */
export const NIGHT_LEAD = 1;
/** …ve uyku saatinden bu kadar sonra biter (sabaha karşı "İyi geceler" denmez; uyanma saatini geçmez) */
export const NIGHT_TAIL = 4;

const wrap24 = (h: number) => ((h % 24) + 24) % 24;
const inSpan = (hour: number, from: number, to: number) => (from === to ? false : from < to ? hour >= from && hour < to : hour >= from || hour < to);

/**
 * Şu an gösterilecek selam ve ait olduğu gün; yoksa null. Gece yarısından sonraki saatler gecenin başladığı güne sayılır
 * (aynı gece iki kez "İyi geceler" denmez). Bitkin karakter (zincir tehlikede) selam vermez.
 */
export function greetingNow(
  b: Behavior,
  hour: number,
  today: string,
  yesterday: string,
  log: GreetLog,
  w: SleepWindow = DEFAULT_WINDOW,
): { kind: GreetKind; day: string } | null {
  if (b.mode === 'rest') return null;
  const nightFrom = wrap24(w.sleep - NIGHT_LEAD);
  const nightTo = wrap24(w.sleep + Math.min(NIGHT_TAIL, wrap24(w.wake - w.sleep)));
  if (inSpan(hour, nightFrom, nightTo)) {
    const day = nightFrom > nightTo && hour < nightTo ? yesterday : today;
    return log.night === day ? null : { kind: 'night', day };
  }
  if (b.mode !== 'swim' || isSleepTime(hour, w) || !inSpan(hour, w.wake, wrap24(w.wake + MORNING_SPAN))) return null;
  return log.morning === today ? null : { kind: 'morning', day: today };
}

export const markGreet = (log: GreetLog, kind: GreetKind, day: string): GreetLog => (log[kind] === day ? log : { ...log, [kind]: day });

// ── Yüzüş ───────────────────────────────────────────────────────────────────
// Koordinatlar haznenin merkezine göre ve hazne yarıçapı biriminde (aşağı +). Her canlının yeri her karede saf bir
// işlevle bulunur; durum değişince (uyku, bitkinlik, hız) hedefler yumuşakça karışır, hiçbir zaman sıçramaz.

/** 0: ana karakter, 1–4: ilgi alanı canlıları */
export const SLOTS = 5;

export interface SwimTarget {
  on: boolean;
  /** 0: yüz · 1: uyu · 2: tabanda yat */
  mode: number;
  speed: number;
  /** Kimlikten türeyen, her açılışta aynı kalan iz sabitleri */
  th0: number;
  dir: number;
  wa: number;
  wf: number;
  p1: number;
  p2: number;
  p3: number;
}

export const OFF_TARGET: SwimTarget = { on: false, mode: 0, speed: 0, th0: 0, dir: 1, wa: 0, wf: 0, p1: 0, p2: 0, p3: 0 };

export function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function swimTarget(id: string, slot: number, b: Behavior): SwimTarget {
  const h = hashId(id);
  const f = (k: number) => ((h >>> k) & 1023) / 1023;
  return {
    on: true,
    mode: b.mode === 'swim' ? 0 : b.mode === 'sleep' ? 1 : 2,
    speed: b.speed,
    // Canlılar halkanın dört yanından başlar; bazısı yön değiştirir (dalgalanma tabandan hızlıysa)
    th0: ((slot - 1) * Math.PI) / 2 + f(0) * 0.8,
    dir: f(10) < 0.5 ? -1 : 1,
    wa: 0.6 + f(20) * 0.9,
    wf: 0.35 + f(3) * 0.25,
    p1: f(7) * 6.283,
    p2: f(13) * 6.283,
    p3: f(17) * 6.283,
  };
}

export interface Geo {
  /** Haznenin merkezi ve yarıçapı (piksel) */
  cx: number;
  cy: number;
  R: number;
  /** Ana karakterin ve küçük canlıların çizim boyu (piksel) */
  main: number;
  fish: number;
}

export interface Sim {
  on: boolean;
  phase: number;
  speed: number;
  sleep: number;
  rest: number;
  x: number;
  y: number;
  face: number;
  tilt: number;
}

export interface Pose {
  /** Merkez (piksel, halka kutusunda) */
  x: number;
  y: number;
  rot: number;
  sx: number;
  sy: number;
  z: number;
}

/** Canlının üstündeki balon ("Günaydın"): boyu ve canlının merkezinden ne kadar yukarıda durduğu (piksel). */
export interface TagSpec {
  on: boolean;
  w: number;
  h: number;
  /** Merkezden balonun alt kenarına uzaklık */
  lift: number;
}

/** Balonun sol üst köşesi (piksel, halka kutusunda) */
export interface Tag {
  on: boolean;
  x: number;
  y: number;
}

export interface World {
  t: number;
  level: number;
  sims: Sim[];
  poses: Pose[];
  tags: Tag[];
}

export interface WorldInput {
  targets: SwimTarget[];
  geo: Geo;
  level: number;
  /** Yuva başına balon; yoksa balon yok */
  tags?: TagSpec[];
}

export const OFF_TAG_SPEC: TagSpec = { on: false, w: 0, h: 0, lift: 0 };
const OFF_TAG: Tag = { on: false, x: 0, y: 0 };
/** Balonlar arası en az boşluk (piksel) ve balonun en büyük hızı (piksel/saniye) */
const TAG_GAP = 3;
const TAG_SPEED = 360;
/** Ana karakterin yüzü (merkezine göre, çizim boyunun oranı): balonlar buraya binmez */
export const FACE_BOX = { side: 0.34, up: 0.3, down: 0.22 } as const;

const OFF_SIM: Sim = { on: false, phase: 0, speed: 0, sleep: 0, rest: 0, x: 0, y: 0, face: 1, tilt: 0 };
const OFF_POSE: Pose = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, z: 0 };
/** Uyurken ve yatarken küçük canlıların yerleri (x, ana karaktere göre y) */
const SLEEP_SPOTS = [
  [-0.56, 0.2],
  [0.56, 0.24],
  [-0.3, 0.46],
  [0.32, 0.42],
];
const REST_X = [-0.6, 0.6, -0.33, 0.33];

export const emptyWorld = (level: number): World => ({ t: 0, level, sims: [], poses: [], tags: [] });

function clamp(v: number, lo: number, hi: number) {
  'worklet';
  return v < lo ? lo : v > hi ? hi : v;
}
function mix(a: number, b: number, k: number) {
  'worklet';
  return a + (b - a) * k;
}

// Not: worklet dönüşümü, stepWorld tanımlanırken kullandığı işlevleri o anda yakalar; bu yüzden yardımcılar ondan önce gelir.

/**
 * Balonlar canlının başının üstünde durur; canlılar yan yana gelince birbirini iter (üst üste binmez) ve halkanın
 * çevresinden taşmaz. Her balon önceki karedeki yerinden canlısına doğru kayar, sonra çakışanlar en kısa yönde ayrılır.
 * Önceki kare zaten çakışmasız olduğundan her karedeki düzeltme küçüktür: balonlar sıçramaz, birbirinin yanından kayar.
 * Ana karakterin yüzü hep açık kalır: küçük canlıların balonları onun üstüne binmez, kenarından kayar.
 */
function placeTags(old: Tag[] | undefined, input: WorldInput, poses: Pose[], R: number, k: number, maxStep: number, instant: boolean): Tag[] {
  'worklet';
  const spec = input.tags;
  const tags: Tag[] = [];
  if (!spec) {
    for (let i = 0; i < SLOTS; i++) tags.push(OFF_TAG);
    return tags;
  }
  const geo = input.geo;
  const lo = geo.cx - R * 1.2;
  const hi = geo.cx + R * 1.2;
  const top = geo.cy - R * 1.3;
  const bottom = geo.cy + R * 0.9;
  const on: boolean[] = [];
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < SLOTS; i++) {
    const s = spec[i];
    const live = !!s && s.on && !!input.targets[i] && input.targets[i].on;
    on.push(live);
    if (!live) {
      xs.push(0);
      ys.push(0);
      continue;
    }
    const p = poses[i];
    const nx = p.x - s.w / 2;
    const ny = p.y - s.lift - s.h;
    const was = old ? old[i] : undefined;
    const snap = instant || !was || !was.on;
    xs.push(clamp(snap ? nx : mix(was.x, nx, k), lo, hi - s.w));
    ys.push(clamp(snap ? ny : mix(was.y, ny, k), top, bottom - s.h));
  }
  const hero = !!input.targets[0] && input.targets[0].on;
  const fcx = poses[0] ? poses[0].x : 0;
  const fcy = poses[0] ? poses[0].y : 0;
  const fx0 = fcx - geo.main * FACE_BOX.side;
  const fx1 = fcx + geo.main * FACE_BOX.side;
  const fy0 = fcy - geo.main * FACE_BOX.up;
  const fy1 = fcy + geo.main * FACE_BOX.down;
  const passes = instant ? 40 : 8;
  for (let pass = 0; pass < passes; pass++) {
    // Önce yüzden uzaklaş, sonra balonlar birbirinden ayrılsın (tur sonunda çakışma kalmasın)
    for (let i = 1; i < SLOTS && hero; i++) {
      if (!on[i]) continue;
      const s = spec[i];
      const ox = Math.min(xs[i] + s.w, fx1) - Math.max(xs[i], fx0) + TAG_GAP;
      const oy = Math.min(ys[i] + s.h, fy1) - Math.max(ys[i], fy0) + TAG_GAP;
      if (ox <= 0 || oy <= 0) continue;
      if (ox < oy) xs[i] += xs[i] + s.w / 2 <= fcx ? -ox : ox;
      else ys[i] += ys[i] + s.h / 2 <= fcy ? -oy : oy;
    }
    for (let a = 0; a < SLOTS; a++) {
      if (!on[a]) continue;
      for (let b = a + 1; b < SLOTS; b++) {
        if (!on[b]) continue;
        const A = spec[a];
        const B = spec[b];
        const ox = Math.min(xs[a] + A.w, xs[b] + B.w) - Math.max(xs[a], xs[b]) + TAG_GAP;
        const oy = Math.min(ys[a] + A.h, ys[b] + B.h) - Math.max(ys[a], ys[b]) + TAG_GAP;
        if (ox <= 0 || oy <= 0) continue;
        if (ox < oy) {
          const d = xs[a] + A.w / 2 <= xs[b] + B.w / 2 ? -1 : 1;
          xs[a] += (d * ox) / 2;
          xs[b] -= (d * ox) / 2;
        } else {
          const d = ys[a] + A.h / 2 <= ys[b] + B.h / 2 ? -1 : 1;
          ys[a] += (d * oy) / 2;
          ys[b] -= (d * oy) / 2;
        }
      }
    }
    for (let i = 0; i < SLOTS; i++) {
      if (!on[i]) continue;
      xs[i] = clamp(xs[i], lo, hi - spec[i].w);
      ys[i] = clamp(ys[i], top, bottom - spec[i].h);
    }
  }
  // Bir karede en çok bu kadar yol: büyük bir düzeltme de sıçrama değil akıcı bir kayma olur
  for (let i = 0; i < SLOTS; i++) {
    const was = old ? old[i] : undefined;
    if (!on[i]) {
      tags.push(OFF_TAG);
      continue;
    }
    if (instant || !was || !was.on) {
      tags.push({ on: true, x: xs[i], y: ys[i] });
      continue;
    }
    const mx = xs[i] - was.x;
    const my = ys[i] - was.y;
    const d = Math.hypot(mx, my);
    const f = d > maxStep ? maxStep / d : 1;
    tags.push({ on: true, x: was.x + mx * f, y: was.y + my * f });
  }
  return tags;
}

/**
 * Bir kare ilerletir. `instant`: hedeflere hemen otur (hareket azaltıldıysa ve ilk çizimde). Girdi değişmez, yeni dünya
 * döner.
 */
export function stepWorld(w: World, input: WorldInput, dt: number, instant = false): World {
  'worklet';
  const geo = input.geo;
  const R = Math.max(1, geo.R);
  const ease = (rate: number) => (instant ? 1 : 1 - Math.exp(-dt * rate));
  const level = mix(w.level, input.level, ease(0.7));
  const t = w.t + dt;
  const surface = 1 - 2 * level;
  const mainR = geo.main / R;
  const fishR = geo.fish / R;
  // Ana karakter suyun içinde, su yükseldikçe yukarı çıkar
  const anchor = clamp(surface + 0.56, -0.12, 0.24);
  const sims: Sim[] = [];
  const poses: Pose[] = [];

  for (let i = 0; i < SLOTS; i++) {
    const g = input.targets[i];
    const old = w.sims[i];
    if (!g || !g.on) {
      sims.push(OFF_SIM);
      poses.push(OFF_POSE);
      continue;
    }
    const fresh = !old || !old.on;
    const snap = fresh || instant;
    const k = (rate: number) => (snap ? 1 : ease(rate));
    const speed = mix(fresh ? g.speed : old.speed, g.speed, k(1.2));
    const sleep = mix(fresh ? 0 : old.sleep, g.mode === 1 ? 1 : 0, k(0.6));
    const rest = mix(fresh ? 0 : old.rest, g.mode === 2 ? 1 : 0, k(0.9));
    const phase = (fresh ? 0 : old.phase) + dt * speed;
    const calm = Math.max(sleep, rest);
    const breath = Math.sin(t * 1.5 + g.p3);

    let x: number;
    let y: number;
    let rot: number;
    let face = fresh ? 1 : old.face;
    let tilt = fresh ? 0 : old.tilt;
    let scale = 1;
    let z = 2;

    if (i === 0) {
      const swimX = 0.08 * Math.sin(0.41 * phase + g.p1) + 0.035 * Math.sin(1.13 * phase + g.p2);
      const swimY = anchor + 0.05 * Math.sin(0.67 * phase + g.p3) + 0.02 * Math.sin(1.7 * phase);
      const restY = 1 - mainR * 0.42;
      x = mix(mix(swimX, 0, sleep), 0, rest);
      y = mix(mix(swimY, anchor + 0.1, sleep), restY, rest) + 0.012 * calm * breath;
      rot = mix(mix(5 * Math.sin(0.41 * phase + g.p1 + 1.2), -6, sleep), -12, rest);
      face = 1;
    } else {
      const th = g.th0 + g.dir * 0.55 * phase + g.wa * Math.sin(g.wf * phase + g.p1);
      const rr = 1 + 0.1 * Math.sin(0.8 * phase + g.p2);
      const sn = Math.sin(th);
      const up = clamp(anchor - (surface + 0.18 + fishR * 0.3), 0.06, 0.44) * rr;
      const down = clamp(0.72 - anchor, 0.06, 0.44) * rr;
      let swimX = 0.6 * rr * Math.cos(th);
      let swimY = anchor + (sn < 0 ? up : down) * sn + 0.03 * Math.sin(2.1 * phase + g.p3);
      const maxD = 1 - fishR * 0.55;
      const d = Math.hypot(swimX, swimY);
      if (d > maxD) {
        swimX *= maxD / d;
        swimY *= maxD / d;
      }
      const spot = SLEEP_SPOTS[(i - 1) % 4];
      const floor = (px: number) => Math.sqrt(Math.max(0, 1 - px * px));
      const sleepX = spot[0] + 0.03 * Math.sin(0.5 * phase + g.p1);
      const sleepY = Math.min(anchor + spot[1], floor(sleepX) - fishR * 0.5);
      const restX = REST_X[(i - 1) % 4];
      const restY = floor(restX) - fishR * 0.36;
      // Tabanın eğimine yaslanır, biraz da yan yatar
      const lie = (Math.atan2(-restX, floor(restX)) * 180) / Math.PI + (restX < 0 ? -10 : 10);
      x = mix(mix(swimX, sleepX, sleep), restX, rest);
      y = mix(mix(swimY, sleepY, sleep), restY, rest) + 0.012 * calm * breath;

      if (dt > 0 && !fresh) {
        const vx = (x - old.x) / dt;
        const vy = (y - old.y) / dt;
        const want = Math.abs(vx) > 0.03 ? (vx > 0 ? 1 : -1) : face >= 0 ? 1 : -1;
        face = mix(face, want, k(5));
        tilt = mix(tilt, clamp(vy * 30, -16, 16), k(4));
      }
      const dir = face >= 0 ? 1 : -1;
      const wiggle = 3.5 * Math.sin(phase * 5 + g.p2) * Math.min(1, speed);
      // Dönüş çevirmeden sonra uygulanır: burnun yönü bakış yönüne bağlı, taban eğimi değil
      rot = mix((tilt + wiggle) * dir * (1 - calm), lie, rest);
      scale = 1 + 0.06 * sn * (1 - calm);
      z = rest > 0.5 || sn > 0 ? 3 : 1;
    }

    const mag = Math.max(0.18, Math.abs(face));
    sims.push({ on: true, phase, speed, sleep, rest, x, y, face, tilt });
    poses.push({
      x: geo.cx + x * R,
      y: geo.cy + y * R,
      rot,
      sx: (face >= 0 ? mag : -mag) * scale,
      sy: scale * (1 + 0.025 * calm * breath),
      z,
    });
  }
  return { t, level, sims, poses, tags: placeTags(w.tags, input, poses, R, ease(7), TAG_SPEED * dt, instant) };
}
