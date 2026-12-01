// Cam çatlağının geometrisi. Aynı tohum aynı çatlağı verir: kırılma, kırık duran zincir ve onarım birebir örtüşür.

export interface Pt {
  x: number;
  y: number;
}
export interface Shard {
  pts: Pt[];
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  lit: number;
}

const RAYS = 13;
const BANDS = [0, 0.3, 0.62, 1];

/** Tohumdan sayı üreten küçük üreteç */
export function seeded(text: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Darbe noktasından çıkan kırık ışınlar ve aralarındaki cam parçaları (merkez 0,0 · yarıçap R). */
export function fracture(R: number, seed: string) {
  const rnd = seeded(seed);
  const hit = { x: -R * 0.16, y: -R * 0.12 };
  const rays = Array.from({ length: RAYS }, (_, i) => {
    const a = ((i + (rnd() - 0.5) * 0.55) / RAYS) * Math.PI * 2;
    const b = hit.x * Math.cos(a) + hit.y * Math.sin(a);
    // Işının dairenin kenarına uzaklığı
    const far = -b + Math.sqrt(Math.max(0, b * b - (hit.x ** 2 + hit.y ** 2 - R * R)));
    return BANDS.map((k, n) => {
      const w = n === 0 || n === BANDS.length - 1 ? 0 : (rnd() - 0.5) * 0.16;
      return { x: hit.x + Math.cos(a + w) * far * k, y: hit.y + Math.sin(a + w) * far * k };
    });
  });
  const shards: Shard[] = [];
  for (let i = 0; i < RAYS; i++) {
    const p = rays[i];
    const q = rays[(i + 1) % RAYS];
    for (let n = 0; n < BANDS.length - 1; n++) {
      const all = n === 0 ? [[p[0], p[1], q[1]]] : [[p[n], p[n + 1], q[n + 1]], [p[n], q[n + 1], q[n]]];
      for (const pts of all) {
        const cx = (pts[0].x + pts[1].x + pts[2].x) / 3;
        const cy = (pts[0].y + pts[1].y + pts[2].y) / 3;
        const d = Math.hypot(cx - hit.x, cy - hit.y) || 1;
        const v = 90 + rnd() * 230;
        shards.push({
          pts: pts.map((s) => ({ x: s.x - cx, y: s.y - cy })),
          x: cx,
          y: cy,
          vx: ((cx - hit.x) / d) * v,
          vy: ((cy - hit.y) / d) * v - 120 - rnd() * 130,
          rot: 0,
          vr: (rnd() - 0.5) * 11,
          lit: rnd(),
        });
      }
    }
  }
  return { hit, rays, shards };
}

/** Çatlakların `k` kadarını (0…1) çizer; onarımda 1'den 0'a geri çekilir. */
export function strokeCracks(ctx: CanvasRenderingContext2D, rays: readonly (readonly Pt[])[], k: number, alpha = 1) {
  ctx.lineCap = 'round';
  for (const [width, color] of [[3.2, `rgba(10,24,40,${0.28 * alpha})`], [1.3, `rgba(255,255,255,${0.95 * alpha})`]] as const) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (const ray of rays) {
      ctx.moveTo(ray[0].x, ray[0].y);
      const reach = k * (ray.length - 1);
      for (let n = 1; n < ray.length; n++) {
        const part = Math.min(1, reach - (n - 1));
        if (part <= 0) break;
        ctx.lineTo(ray[n - 1].x + (ray[n].x - ray[n - 1].x) * part, ray[n - 1].y + (ray[n].y - ray[n - 1].y) * part);
      }
    }
    // Işınlar arası halkalar, çatlak oraya varınca
    for (const n of [1, 2]) {
      const part = Math.min(1, k * 3 - n - 0.4);
      if (part <= 0) continue;
      rays.forEach((ray, i) => {
        const to = rays[(i + 1) % rays.length][n];
        ctx.moveTo(ray[n].x, ray[n].y);
        ctx.lineTo(ray[n].x + (to.x - ray[n].x) * part, ray[n].y + (to.y - ray[n].y) * part);
      });
    }
    ctx.stroke();
  }
}

/** Durağan kırık cam (SVG): ana çatlaklar ve kopup düşmüş boşluklar. */
export function crackPaths(R: number, seed: string): { lines: string; holes: string } {
  const { rays } = fracture(R, seed);
  const f = (p: Pt) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  const lines = rays.map((r) => `M${f(r[0])} L${f(r[1])} L${f(r[2])} L${f(r[3])}`).join(' ') + rays.map((r, i) => (i % 3 === 2 ? '' : ` M${f(r[1])} L${f(rays[(i + 1) % rays.length][1])} M${f(r[2])} L${f(rays[(i + 1) % rays.length][2])}`)).join('');
  const holes = [1, 2, 6, 9]
    .map((i) => {
      const p = rays[i];
      const q = rays[(i + 1) % rays.length];
      return `M${f(p[0])} L${f(p[1])} L${f(p[2])} L${f(q[2])} L${f(q[1])} Z`;
    })
    .join(' ');
  return { lines, holes };
}
