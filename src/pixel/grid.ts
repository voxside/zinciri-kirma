// Küçük piksel tuvali: renkleri ızgaraya yazar, sonra renk başına tek SVG yoluna çevirir. Bağımlılıksız.

export interface PixelPath {
  color: string;
  d: string;
}

export class Grid {
  readonly w: number;
  readonly h: number;
  private cells: (string | undefined)[];

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.cells = new Array(w * h);
  }

  get(x: number, y: number) {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? undefined : this.cells[y * this.w + x];
  }

  set(x: number, y: number, color: string | undefined) {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.cells[y * this.w + x] = color;
  }

  /** Satır satır çizim; paletteki olmayan harf (nokta) boş bırakılır. */
  rows(rows: readonly string[], palette: Record<string, string>, x0 = 0, y0 = 0) {
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const c = palette[row[x]];
        if (c) this.set(x0 + x, y0 + y, c);
      }
    });
    return this;
  }

  points(list: readonly (readonly [number, number])[], color: string) {
    for (const [x, y] of list) this.set(x, y, color);
    return this;
  }

  /** Elips tel: `paint` pikselin rengini verir (dx, dy merkeze göre); undefined dönerse dokunmaz. */
  ring(cx: number, cy: number, rx: number, ry: number, t: number, paint: (dx: number, dy: number, edge: boolean) => string | undefined) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = x - cx;
        const dy = y - cy;
        const inside = (a: number, b: number) => a > 0 && b > 0 && (dx / a) ** 2 + (dy / b) ** 2 <= 1;
        if (!inside(rx, ry) || inside(rx - t, ry - t)) continue;
        const edge = !inside(rx - 1, ry - 1) || inside(rx - t + 1, ry - t + 1);
        const c = paint(dx, dy, edge);
        if (c) this.set(x, y, c);
      }
    }
    return this;
  }

  /** Aynı renkteki yatay komşular birleşir; renk başına tek yol. */
  paths(): PixelPath[] {
    const byColor = new Map<string, string>();
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; ) {
        const c = this.cells[y * this.w + x];
        let n = 1;
        while (x + n < this.w && this.cells[y * this.w + x + n] === c) n++;
        if (c) byColor.set(c, `${byColor.get(c) ?? ''}M${x} ${y}h${n}v1h-${n}z`);
        x += n;
      }
    }
    return [...byColor].map(([color, d]) => ({ color, d }));
  }
}
