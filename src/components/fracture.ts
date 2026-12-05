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

/** Kopup düşmüş cam boşlukları: bu ışınlarla bir sonrakinin arasındaki dilimler. */
const HOLES = [1, 2, 6, 9];
const holePolys = (rays: readonly (readonly Pt[])[]) =>
  HOLES.map((i) => {
    const p = rays[i];
    const q = rays[(i + 1) % rays.length];
    return [p[0], p[1], p[2], q[2], q[1]];
  });

/** Durağan kırık cam (SVG): ana çatlaklar ve kopup düşmüş boşluklar. */
export function crackPaths(R: number, seed: string): { lines: string; holes: string } {
  const { rays } = fracture(R, seed);
  const f = (p: Pt) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  const lines = rays.map((r) => `M${f(r[0])} L${f(r[1])} L${f(r[2])} L${f(r[3])}`).join(' ') + rays.map((r, i) => (i % 3 === 2 ? '' : ` M${f(r[1])} L${f(rays[(i + 1) % rays.length][1])} M${f(r[2])} L${f(rays[(i + 1) % rays.length][2])}`)).join('');
  const holes = holePolys(rays)
    .map((p) => `M${p.map(f).join(' L')} Z`)
    .join(' ');
  return { lines, holes };
}

// ── Piksel görünüm ──────────────────────────────────────────────────────────
// Aynı çatlak, halkanın piksel ızgarasına oturan opak karelerle çizilir (yumuşak cam çizgisi piksel sahneye uymuyor).
// Izgara halka kutusunun sol üst köşesinden başlar: `half` kutunun yarısı, `cell` bir sanat pikseli.

/** Izgara karesi (sol üst köşesi) ve çatlağın ilerleyişinde belirdiği an (k, 0…1; strokeCracks ile aynı sıra). */
export interface Cell extends Pt {
  k: number;
}

/** Çatlak çizgilerini ızgara karelerine döker. */
export function crackCells(rays: readonly (readonly Pt[])[], cell: number, half: number): Cell[] {
  const best = new Map<string, Cell>();
  const put = (x: number, y: number, k: number) => {
    const i = Math.floor((x + half) / cell);
    const j = Math.floor((y + half) / cell);
    const key = `${i},${j}`;
    const old = best.get(key);
    if (!old || k < old.k) best.set(key, { x: -half + i * cell, y: -half + j * cell, k });
  };
  const line = (a: Pt, b: Pt, k0: number, k1: number) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (cell * 0.5)));
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      put(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, k0 + (k1 - k0) * f);
    }
  };
  const n = rays[0].length - 1;
  for (const ray of rays) for (let i = 1; i < ray.length; i++) line(ray[i - 1], ray[i], (i - 1) / n, i / n);
  for (const m of [1, 2]) rays.forEach((ray, i) => line(ray[m], rays[(i + 1) % rays.length][m], (m + 0.4) / 3, (m + 1.4) / 3));
  return [...best.values()];
}

function inside(poly: readonly Pt[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** Kopup düşmüş boşlukları dolduran ızgara kareleri. */
export function holeCells(rays: readonly (readonly Pt[])[], cell: number, half: number): Pt[] {
  const seen = new Set<string>();
  const out: Pt[] = [];
  for (const poly of holePolys(rays)) {
    const xs = poly.map((p) => p.x);
    const ys = poly.map((p) => p.y);
    for (let i = Math.floor((Math.min(...xs) + half) / cell); -half + i * cell <= Math.max(...xs); i++)
      for (let j = Math.floor((Math.min(...ys) + half) / cell); -half + j * cell <= Math.max(...ys); j++) {
        const x = -half + i * cell;
        const y = -half + j * cell;
        if (seen.has(`${i},${j}`) || !inside(poly, x + cell / 2, y + cell / 2)) continue;
        seen.add(`${i},${j}`);
        out.push({ x, y });
      }
  }
  return out;
}

const squares = (cells: readonly Pt[], cell: number, dy = 0) =>
  cells.map((c) => `M${c.x.toFixed(2)} ${(c.y + dy).toFixed(2)}h${cell.toFixed(2)}v${cell.toFixed(2)}h-${cell.toFixed(2)}Z`).join('');

/** Durağan kırık cam, piksel (SVG): beyaz çatlak kareleri, bir kare aşağıda gölgesi ve koyu boşluklar. */
export function pixelCrackPaths(R: number, seed: string, cell: number, half: number): { lines: string; shadow: string; holes: string } {
  const { rays } = fracture(R, seed);
  const cracks = crackCells(rays, cell, half);
  return { lines: squares(cracks, cell), shadow: squares(cracks, cell, cell), holes: squares(holeCells(rays, cell, half), cell) };
}

/** Çatlak karelerinin `k` kadarını (0…1) tuvale çizer; onarımda 1'den 0'a geri çekilir. */
export function fillCracks(ctx: CanvasRenderingContext2D, cells: readonly Cell[], cell: number, k: number, alpha = 1) {
  ctx.fillStyle = `rgba(10,24,40,${0.4 * alpha})`;
  for (const c of cells) if (c.k <= k) ctx.fillRect(c.x, c.y + cell, cell, cell);
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  for (const c of cells) if (c.k <= k) ctx.fillRect(c.x, c.y, cell, cell);
}

/**
 * Düşen piksel parçası: `s` boyunda opak kare, bir kenarı parlak, karşı kenarı gölgeli. Dönüş çeyrek tur adımlarla
 * gösterilir (parlak kenar yer değiştirir); kare hiçbir zaman eğik çizilmez.
 */
export function drawChunk(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, cell: number, rot: number) {
  const px = Math.round(x / cell) * cell - s / 2;
  const py = Math.round(y / cell) * cell - s / 2;
  const q = ((Math.floor(rot / (Math.PI / 2)) % 4) + 4) % 4;
  ctx.fillStyle = '#CDEBFA';
  ctx.fillRect(px, py, s, s);
  const edge = (side: number, color: string) => {
    ctx.fillStyle = color;
    if (side === 0) ctx.fillRect(px, py, s, cell);
    else if (side === 1) ctx.fillRect(px + s - cell, py, cell, s);
    else if (side === 2) ctx.fillRect(px, py + s - cell, s, cell);
    else ctx.fillRect(px, py, cell, s);
  };
  edge(q, '#FFFFFF');
  edge((q + 2) % 4, '#5E93B3');
}
