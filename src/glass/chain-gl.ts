// Gerçek 3B metal zincir: mesafe alanı (SDF) ile ışın yürütme, ekran kartında. Her bakla gerçekten iç içe geçer.
// Kare kare çalışmaz: durum değişince bir kez çizilir, sonuç düz bir tuvale kopyalanır (WebGL bağlamı kaybolsa da ekranda kalır).

import type { ChainStatus } from '@/types/models';

export interface GlLink {
  /** Merkez (css px, sahnenin üstünden) */
  cy: number;
  /** Düz kenarın yarısı, yay yarıçapı, tel yarıçapı */
  le: number;
  r: number;
  w: number;
  /** Dikey eksen etrafında dönüş (rad) */
  angle: number;
  state: ChainStatus | 'none';
  /** 0..1 enerji */
  energy: number;
}

export interface ChainFrame {
  width: number;
  height: number;
  dpr: number;
  cx: number;
  links: GlLink[];
  ring: { cy: number; r: number; w: number; progress: number; status: ChainStatus };
  light: [number, number, number];
  skyTop: [number, number, number];
  skyLow: [number, number, number];
  night: boolean;
  /** Enerji çekirdeği: iki uç rengi */
  a: [number, number, number];
  b: [number, number, number];
}

const MAX = 10;
const STATE: Record<ChainStatus | 'none', number> = { none: 0, in_progress: 0, full: 1, saved: 2, frozen: 3, broken: 4 };

const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';

const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uDpr; uniform float uCx; uniform int uN;
uniform vec4 uGeo[${MAX}]; uniform vec4 uMat[${MAX}];
uniform vec4 uRing; uniform vec2 uRingState;
uniform vec3 uLight, uTop, uLow, uA, uB; uniform float uNight;

mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }

// Bakla yerel uzayı
vec3 toLocal(vec3 p, vec4 g, float ang){ p.y -= g.x; p.xz = rot(ang) * p.xz; return p; }
float sdLink(vec3 p, vec4 g, vec4 m){
  vec3 l = toLocal(p, g, m.x);
  vec2 c = vec2(l.x, max(abs(l.y) - g.y, 0.0));
  float d = length(vec2(length(c) - g.z, l.z)) - g.w;
  if (m.y > 3.5) { // kopuk: iki uçtan kesik
    float cut = min(length(l - vec3(g.z, -g.y * 0.25, 0.0)), length(l - vec3(-g.z, g.y * 0.5, 0.0)));
    d = max(d, g.w * 1.12 - cut);
  }
  return d;
}
float sdRing(vec3 p){ p.xy -= uRing.xy; return length(vec2(length(p.xy) - uRing.z, p.z)) - uRing.w; }

float hitId;
float map(vec3 p){
  float d = sdRing(p); hitId = 100.0;
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= uN) break;
    vec4 g = uGeo[i];
    if (abs(p.y - g.x) > g.y + g.z + g.w + 24.0) continue;
    vec3 q = p; q.x -= uCx;
    float e = sdLink(q, g, uMat[i]);
    if (e < d) { d = e; hitId = float(i); }
  }
  return d;
}
vec3 normalAt(vec3 p){
  vec2 e = vec2(0.35, -0.35);
  return normalize(e.xyy*map(p+e.xyy) + e.yyx*map(p+e.yyx) + e.yxy*map(p+e.yxy) + e.xxx*map(p+e.xxx));
}
float shadow(vec3 p, vec3 l){
  float s = 1.0, t = 3.0;
  for (int i = 0; i < 14; i++) { float h = map(p + l * t); s = min(s, 7.0 * h / t); t += clamp(h, 1.6, 14.0); if (s < 0.02) break; }
  return clamp(s, 0.0, 1.0);
}
// Stüdyo: gökyüzü + softbox'lar
vec3 studio(vec3 r, float rough){
  float up = -r.y;
  vec3 c = mix(uLow, uTop, smoothstep(-0.1, 0.9, up)) * mix(0.95, 1.5, uNight);
  c = mix(c, vec3(0.05, 0.06, 0.08), smoothstep(0.05, -0.55, up));
  c *= mix(0.22, 1.0, smoothstep(0.0, 0.34 + rough * 0.3, abs(up - 0.04)));
  float key = smoothstep(0.80 - rough * 0.5, 0.985, dot(r, uLight));
  float strip = smoothstep(0.45, 0.95, -r.x) * smoothstep(0.75, 0.1, abs(r.y + 0.1));
  float rim = smoothstep(0.62, 0.98, r.x) * smoothstep(0.6, 0.0, abs(r.y));
  return c + vec3(1.0, 0.97, 0.92) * key * 2.6 + vec3(0.86, 0.93, 1.0) * strip * 0.85 + vec3(0.75, 0.85, 1.0) * rim * 0.5;
}
vec3 energyAt(float y, float s){ return mix(uA, uB, 0.5 + 0.5 * sin(y * 0.045 + s)); }

void main(){
  vec2 frag = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
  vec3 ro = vec3(frag, 90.0), rd = vec3(0.0, 0.0, -1.0);
  float t = 0.0, near = 1e5, glow = 0.0; vec3 glowCol = vec3(0.0); bool hit = false; vec3 p = ro;
  for (int i = 0; i < 72; i++) {
    p = ro + rd * t;
    float d = map(p);
    if (d < near) near = d;
    if (d < 0.06) { hit = true; break; }
    t += max(d * 0.86, 0.1);
    if (t > 190.0) break;
  }
  // Enerji halesi: yalnızca dolu baklalar ve dolan halka
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= uN) break;
    float en = uMat[i].w; if (en <= 0.0) continue;
    vec4 g = uGeo[i]; vec2 q = vec2((frag.x - uCx) / max(0.35, abs(cos(uMat[i].x))), max(abs(frag.y - g.x) - g.y, 0.0));
    float d2 = abs(length(q) - g.z);
    float k = en * exp(-max(d2 - g.w, 0.0) / 11.0) * 0.34;
    glowCol += energyAt(frag.y, uMat[i].z) * k; glow += k;
  }
  {
    float en = uRingState.x; vec2 q = frag - uRing.xy; float a = atan(q.x, -q.y); if (a < 0.0) a += 6.28318;
    float on = uRingState.y > 0.5 ? 1.0 : smoothstep(en * 6.28318 + 0.05, en * 6.28318 - 0.05, a);
    float k = on * step(0.004, en) * exp(-max(abs(length(q) - uRing.z) - uRing.w, 0.0) / 13.0) * (uRingState.y > 0.5 ? 0.5 : 0.3);
    glowCol += energyAt(frag.y, 0.0) * k; glow += k;
  }
  // Arka plana düşen yumuşak gölge
  float sh = 1e5;
  { vec3 so = vec3(frag - vec2(7.0, 13.0), 70.0); float st = 0.0;
    for (int i = 0; i < 22; i++) { float d = map(so + rd * st); sh = min(sh, d); if (d < 0.4) break; st += max(d, 2.0); if (st > 150.0) break; } }
  float shade = 0.42 * exp(-max(sh, 0.0) / 8.0);
  vec4 bg = vec4(glowCol, clamp(max(shade * (1.0 - clamp(glow, 0.0, 0.7)), glow * 0.75), 0.0, 1.0));
  bg.rgb = min(bg.rgb, vec3(1.0)) ;

  float cover = hit ? 1.0 : clamp(0.5 - near * uDpr * 0.7, 0.0, 1.0);
  if (!hit && cover <= 0.0) { gl_FragColor = bg; return; }

  map(p); float id = hitId;
  vec3 n = normalAt(p);
  bool isRing = id > 50.0;
  vec4 g = vec4(uRing.y, 0.0, uRing.z, uRing.w); vec4 m = vec4(0.0);
  vec3 l;
  if (isRing) { l = vec3(p.xy - uRing.xy, p.z); }
  else { for (int i = 0; i < ${MAX}; i++) { if (float(i) == id) { g = uGeo[i]; m = uMat[i]; } } vec3 q = p; q.x -= uCx; l = toLocal(q, g, m.x); }
  vec2 c = vec2(l.x, sign(l.y) * max(abs(l.y) - g.y, 0.0));
  float rad = length(c);
  vec2 dir = c / max(rad, 0.001);
  float phi = atan(l.z, rad - g.z);               // tel kesitindeki açı
  float along = isRing ? atan(l.x, -l.y) * g.z : l.y + atan(c.x, abs(c.y) + 0.001) * g.z;
  float state = isRing ? uRingState.y : m.y;

  // Fırçalanmış yüzey: telin boyunca ince çizgiler
  float brush = noise(vec2(along * 0.06, phi * 26.0)) * 0.6 + noise(vec2(along * 0.35, phi * 70.0)) * 0.4 - 0.5;
  float scratch = smoothstep(0.93, 1.0, noise(vec2(along * 0.12 + 9.0, phi * 15.0)));
  vec3 tang = isRing ? vec3(-dir.y, dir.x, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 across = normalize(cross(n, tang) + vec3(0.0001));
  vec3 nb = normalize(n + across * brush * 0.17);

  vec3 f0 = vec3(0.60, 0.615, 0.64); float rough = 0.34; vec3 diff = vec3(0.045);
  if (!isRing && state < 0.5) { f0 = vec3(0.30, 0.315, 0.34); rough = 0.5; }
  if (state > 1.5 && state < 2.5) { f0 = vec3(0.83, 0.85, 0.88); rough = 0.24; }
  if (state > 2.5 && state < 3.5) { f0 = vec3(0.52, 0.74, 0.84); diff = vec3(0.05, 0.10, 0.13); }
  if (state > 3.5) {
    float rust = smoothstep(0.3, 0.75, noise(l.xy * 0.22) * 0.7 + noise(l.xy * 0.9) * 0.4);
    f0 = mix(vec3(0.34, 0.33, 0.33), vec3(0.16, 0.09, 0.06), rust); diff = mix(vec3(0.03), vec3(0.20, 0.085, 0.04), rust); rough = 0.65;
  }
  f0 *= 1.0 + brush * 0.16 - scratch * 0.12;

  float ao = clamp(0.35 + 0.65 * clamp(map(p + n * 5.0) / 5.0, 0.0, 1.0), 0.0, 1.0) * clamp(0.5 + 0.5 * clamp(map(p + n * 13.0) / 13.0, 0.0, 1.0), 0.0, 1.0);
  float sd = shadow(p + n * 0.6, uLight);
  vec3 v = vec3(0.0, 0.0, 1.0); vec3 refl = reflect(-v, nb);
  float fres = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
  vec3 F = f0 + (1.0 - f0) * fres * 0.8;
  vec3 col = studio(refl, rough) * F * ao;
  float ndl = clamp(dot(nb, uLight), 0.0, 1.0);
  vec3 h = normalize(uLight + v);
  float ndh = clamp(dot(nb, h), 0.0, 1.0);
  col += diff * (ndl * sd * 2.2 + 0.35) * ao;
  col += F * (pow(ndh, 26.0) * 0.55 + pow(ndh, 140.0) * 1.5) * sd;
  col *= mix(0.55, 1.0, 0.35 + 0.65 * sd);

  // Oyuk kanal ve enerji çekirdeği (telin iki yüzünde)
  float face = abs(abs(phi) - 1.5708);
  float groove = smoothstep(0.34, 0.24, face), core = smoothstep(0.20, 0.06, face);
  float en = isRing ? 0.0 : m.w;
  if (isRing) { float a = atan(l.x, -l.y); if (a < 0.0) a += 6.28318; en = (state > 0.5 && state < 1.5) ? 1.0 : smoothstep(uRingState.x * 6.28318 + 0.03, uRingState.x * 6.28318 - 0.03, a) * step(0.004, uRingState.x); }
  if (isRing || state < 3.5) {
    float lip = smoothstep(0.42, 0.36, face) - smoothstep(0.36, 0.30, face);
    col = mix(col, col * 0.16, groove * (isRing || en > 0.0 ? 1.0 : 0.75));
    col += vec3(0.5) * lip * 0.35 * ao;
    vec3 e = energyAt(p.y, isRing ? 0.0 : m.z);
    if (state > 1.5 && state < 2.5) e = vec3(0.85, 0.94, 1.0);
    col += (e * 1.5 + vec3(0.65) * pow(core, 4.0)) * core * en + e * groove * en * 0.30;
    col += e * en * 0.05 * ao;
  } else {
    float cut = min(length(l - vec3(g.z, -g.y * 0.25, 0.0)), length(l - vec3(-g.z, g.y * 0.5, 0.0)));
    col += vec3(1.0, 0.36, 0.08) * exp(-max(cut - g.w * 1.1, 0.0) / 3.2) * 1.5;
  }
  col = col / (1.0 + max(col - 0.82, vec3(0.0)) * 0.75);
  col = pow(clamp(col, 0.0, 1.0), vec3(0.92));
  gl_FragColor = mix(bg, vec4(col, 1.0), cover);
}`;

interface Ctx {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  u: (name: string) => WebGLUniformLocation | null;
}
let ctx: Ctx | null | undefined;

function make(): Ctx | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  const compile = (type: number, src: string) => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn('zincir:', gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  };
  const vs = compile(gl.VERTEX_SHADER, VERT);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const cache = new Map<string, WebGLUniformLocation | null>();
  return {
    canvas,
    gl,
    u: (name) => {
      if (!cache.has(name)) cache.set(name, gl.getUniformLocation(prog, name));
      return cache.get(name) ?? null;
    },
  };
}

function get(): Ctx | null {
  // Bağlam düştüyse (iPhone arka plana atınca) yeniden kurulur.
  if (ctx?.gl.isContextLost()) ctx = undefined;
  if (ctx === undefined) ctx = make();
  return ctx;
}

export const chainSupported = () => !!get();

/** Sahneyi çizer ve hedef tuvale kopyalar. Desteklenmiyorsa false. */
export function renderChain(target: HTMLCanvasElement, f: ChainFrame): boolean {
  const c = get();
  if (!c) return false;
  const { gl, u } = c;
  // Büyük ekranda belleği korumak için üst sınır; telefonda tam Retina.
  const dpr = Math.min(f.dpr, 3, Math.sqrt(2_600_000 / (f.width * f.height)));
  const w = Math.round(f.width * dpr);
  const h = Math.round(f.height * dpr);
  if (c.canvas.width !== w || c.canvas.height !== h) {
    c.canvas.width = w;
    c.canvas.height = h;
  }
  gl.viewport(0, 0, w, h);
  const n = Math.min(MAX, f.links.length);
  const geo = new Float32Array(MAX * 4);
  const mat = new Float32Array(MAX * 4);
  for (let i = 0; i < n; i++) {
    const l = f.links[i];
    geo.set([l.cy, l.le, l.r, l.w], i * 4);
    mat.set([l.angle, STATE[l.state], i * 1.3, l.energy], i * 4);
  }
  gl.uniform2f(u('uRes'), w / dpr, h / dpr);
  gl.uniform1f(u('uDpr'), dpr);
  gl.uniform1f(u('uCx'), f.cx);
  gl.uniform1i(u('uN'), n);
  gl.uniform4fv(u('uGeo[0]'), geo);
  gl.uniform4fv(u('uMat[0]'), mat);
  gl.uniform4f(u('uRing'), f.cx, f.ring.cy, f.ring.r, f.ring.w);
  gl.uniform2f(u('uRingState'), f.ring.progress, f.ring.status === 'full' ? 1 : f.ring.status === 'saved' ? 2 : 0);
  const len = Math.hypot(...f.light);
  gl.uniform3f(u('uLight'), f.light[0] / len, f.light[1] / len, f.light[2] / len);
  gl.uniform3fv(u('uTop'), f.skyTop);
  gl.uniform3fv(u('uLow'), f.skyLow);
  gl.uniform3fv(u('uA'), f.a);
  gl.uniform3fv(u('uB'), f.b);
  gl.uniform1f(u('uNight'), f.night ? 1 : 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (target.width !== w || target.height !== h) {
    target.width = w;
    target.height = h;
  }
  const out = target.getContext('2d');
  if (!out) return false;
  out.clearRect(0, 0, w, h);
  out.drawImage(c.canvas, 0, 0);
  return true;
}

/** Büyük halkanın tepesine takılan, birbirine sıkıca geçmiş baklalar. */
export function layoutChain(ringTop: number, ringWire: number, scale: number, count: number): Omit<GlLink, 'state' | 'energy'>[] {
  const out: Omit<GlLink, 'state' | 'energy'>[] = [];
  let hook = ringTop; // alttaki telin merkez çizgisi
  let below = ringWire;
  for (let i = 0; i < count; i++) {
    const k = scale * 0.96 ** i;
    const w = 10.6 * k;
    const r = 25.5 * k;
    const le = 12 * k;
    // Bu baklanın alt teli, alttaki telin hemen altından geçer.
    const cy = hook + below + w - (le + r) - 0.4;
    out.push({ cy, le, r, w, angle: i % 2 === 0 ? 1.13 : -0.46 });
    if (cy + le + r < -30) break;
    hook = cy - (le + r);
    below = w;
  }
  return out;
}
