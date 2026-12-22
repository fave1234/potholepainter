// Generates the STAND-IN plates used until real reproductions and photographs
// are supplied. These are procedural surface studies, not works by the artist.
//
//   node scripts/make-plates.mjs            (all plates)
//   node scripts/make-plates.mjs crater     (one plate)
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const OUT = new URL('../src/assets/plates/', import.meta.url);

/* ---------- random + noise ---------- */
function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise(seed) {
  const r = mulberry32(seed);
  const perm = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const p = Uint8Array.from({ length: 512 }, (_, i) => perm[i & 255]);
  const gx = Float32Array.from({ length: 256 }, (_, i) => Math.cos((i / 256) * Math.PI * 2));
  const gy = Float32Array.from({ length: 256 }, (_, i) => Math.sin((i / 256) * Math.PI * 2));
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const noise = (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const X = xi & 255;
    const Y = yi & 255;
    const xf = x - xi;
    const yf = y - yi;
    const u = fade(xf);
    const v = fade(yf);
    const g = (h, dx, dy) => gx[h] * dx + gy[h] * dy;
    const a = g(p[p[X] + Y], xf, yf);
    const b = g(p[p[X + 1] + Y], xf - 1, yf);
    const c = g(p[p[X] + Y + 1], xf, yf - 1);
    const d = g(p[p[X + 1] + Y + 1], xf - 1, yf - 1);
    const top = a + u * (b - a);
    const bottom = c + u * (d - c);
    return (top + v * (bottom - top)) * 1.41;
  };
  const fbm = (x, y, oct = 4) => {
    let sum = 0;
    let amp = 0.5;
    let f = 1;
    for (let o = 0; o < oct; o++) {
      sum += amp * noise(x * f + o * 17.3, y * f + o * 9.1);
      amp *= 0.5;
      f *= 2;
    }
    return sum;
  };
  return { noise, fbm };
}

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/* ---------- palette ---------- */
const C = {
  ink: [23, 22, 21],
  bitumen: [36, 33, 31],
  asphalt: [62, 58, 54],
  stone: [128, 120, 108],
  pale: [178, 168, 150],
  linen: [190, 170, 139],
  paper: [238, 232, 219],
  cream: [229, 215, 184],
  laterite: [158, 71, 42],
  lateriteDeep: [104, 44, 29],
  ochre: [200, 157, 60],
  umber: [72, 48, 36],
  water: [58, 63, 64],
};

/* ---------- surface ---------- */
class Plate {
  constructor(w, h, seed, base) {
    this.w = w;
    this.h = h;
    this.rand = mulberry32(seed);
    this.n = makeNoise(seed * 7 + 3);
    this.rgb = new Float32Array(w * h * 3);
    this.z = new Float32Array(w * h);
    this.gloss = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) this.rgb.set(base, i * 3);
  }

  range(a, b) {
    return a + this.rand() * (b - a);
  }

  pick(list) {
    return list[Math.floor(this.rand() * list.length)];
  }

  blend(i, col, a) {
    const k = i * 3;
    this.rgb[k] += (col[0] - this.rgb[k]) * a;
    this.rgb[k + 1] += (col[1] - this.rgb[k + 1]) * a;
    this.rgb[k + 2] += (col[2] - this.rgb[k + 2]) * a;
  }

  each(fn, x0 = 0, y0 = 0, x1 = this.w, y1 = this.h) {
    x0 = Math.max(0, Math.floor(x0));
    y0 = Math.max(0, Math.floor(y0));
    x1 = Math.min(this.w, Math.ceil(x1));
    y1 = Math.min(this.h, Math.ceil(y1));
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) fn(x, y, y * this.w + x);
    }
  }

  mottle(scale, strength, oct = 4) {
    this.each((x, y, i) => {
      const v = this.n.fbm(x / scale, y / scale, oct) * strength;
      this.rgb[i * 3] *= 1 + v;
      this.rgb[i * 3 + 1] *= 1 + v;
      this.rgb[i * 3 + 2] *= 1 + v;
    });
  }

  // Irregular woven threads; a sinusoidal weave turns into moiré when resized.
  weave(period, strength) {
    const rows = Float32Array.from({ length: Math.ceil(this.h / period) + 2 }, () => this.rand() - 0.5);
    const cols = Float32Array.from({ length: Math.ceil(this.w / period) + 2 }, () => this.rand() - 0.5);
    this.each((x, y, i) => {
      const tx = x + this.n.noise(x / 50, y / 13) * period * 0.7;
      const ty = y + this.n.noise(x / 13, y / 50) * period * 0.7;
      const c = Math.max(0, Math.floor(tx / period));
      const r = Math.max(0, Math.floor(ty / period));
      const over = (c + r) & 1;
      const v = (over ? cols[c] : rows[r]) + this.n.noise(x / 2.6, y / 2.6) * 0.35;
      this.z[i] += v * strength * 0.9;
      const t = 1 + v * 0.075 * strength;
      this.rgb[i * 3] *= t;
      this.rgb[i * 3 + 1] *= t;
      this.rgb[i * 3 + 2] *= t;
    });
  }

  disc(cx, cy, rx, ry, col, alpha = 1, dz = 0, soft = 1.2) {
    this.each(
      (x, y, i) => {
        const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
        const cover = clamp((1 - d) * (Math.min(rx, ry) / soft));
        if (cover <= 0) return;
        this.blend(i, col, alpha * cover);
        this.z[i] += dz * cover * Math.sqrt(Math.max(0, 1 - d * d));
      },
      cx - rx - 2,
      cy - ry - 2,
      cx + rx + 2,
      cy + ry + 2,
    );
  }

  aggregate(count, radius, colours, alpha, lift, where = () => true) {
    for (let k = 0; k < count; k++) {
      const x = this.rand() * this.w;
      const y = this.rand() * this.h;
      if (!where(x, y)) continue;
      const r = radius[0] + Math.pow(this.rand(), 3) * (radius[1] - radius[0]);
      this.disc(x, y, r, r * this.range(0.55, 1), this.pick(colours), this.range(...alpha), r * lift);
    }
  }

  // Region bounded by a noise-ragged edge. `sdf` < 0 means inside.
  region(sdf, col, { alpha = 1, lift = 0, rag = 18, ragScale = 45, edge = 2, gloss = 0, box } = {}) {
    this.each(
      (x, y, i) => {
        const d = sdf(x, y) + this.n.fbm(x / ragScale, y / ragScale, 4) * rag * 2;
        const cover = clamp(0.5 - d / edge);
        if (cover <= 0) return;
        this.blend(i, typeof col === 'function' ? col(x, y) : col, alpha * cover);
        this.z[i] += lift * cover;
        if (gloss) this.gloss[i] = gloss * cover;
      },
      ...(box ?? []),
    );
  }

  // Jagged path by midpoint displacement.
  jag(a, b, rough = 0.22, depth = 7) {
    let pts = [a, b];
    for (let d = 0; d < depth; d++) {
      const next = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1];
        const [x1, y1] = pts[i];
        const len = Math.hypot(x1 - x0, y1 - y0);
        const off = (this.rand() - 0.5) * len * rough * 2;
        next.push([(x0 + x1) / 2 - ((y1 - y0) / (len || 1)) * off, (y0 + y1) / 2 + ((x1 - x0) / (len || 1)) * off]);
        next.push(pts[i]);
      }
      pts = next;
    }
    return pts;
  }

  // Coverage mask for a polyline with variable width.
  stroke(mask, pts, width) {
    const n = pts.length - 1;
    for (let s = 0; s < n; s++) {
      const [ax, ay] = pts[s];
      const [bx, by] = pts[s + 1];
      const t = s / n;
      const w = Math.max(0.8, width(t)) / 2;
      const dx = bx - ax;
      const dy = by - ay;
      const l2 = dx * dx + dy * dy || 1;
      this.each(
        (x, y, i) => {
          const u = clamp(((x - ax) * dx + (y - ay) * dy) / l2);
          const d = Math.hypot(x - ax - u * dx, y - ay - u * dy);
          const v = clamp((w - d) / Math.min(w, 3) + 0.5);
          if (v > mask[i]) mask[i] = v;
        },
        Math.min(ax, bx) - w - 3,
        Math.min(ay, by) - w - 3,
        Math.max(ax, bx) + w + 3,
        Math.max(ay, by) + w + 3,
      );
    }
  }

  applyMask(mask, col, { alpha = 1, lift = 0 } = {}) {
    this.each((x, y, i) => {
      const m = mask[i];
      if (m <= 0) return;
      this.blend(i, typeof col === 'function' ? col(x, y) : col, alpha * m);
      this.z[i] += lift * m;
    });
  }

  // A main fissure with branches. Returns the mask (plus its centre line) so
  // callers can layer colour along the same path.
  fissure(from, to, width, branches = 6) {
    const mask = new Float32Array(this.w * this.h);
    const main = this.jag(from, to, 0.2);
    const taper = (t) => width * (0.35 + 0.65 * Math.sin(Math.PI * clamp(t * 0.92 + 0.04))) * (0.75 + 0.5 * this.n.noise(t * 14, width));
    this.stroke(mask, main, taper);
    for (let b = 0; b < branches; b++) {
      const at = main[Math.floor(this.range(0.1, 0.9) * (main.length - 1))];
      const base = Math.atan2(to[1] - from[1], to[0] - from[0]);
      const ang = base + (this.rand() < 0.5 ? -1 : 1) * this.range(0.6, 1.4);
      const len = this.range(0.12, 0.38) * Math.hypot(to[0] - from[0], to[1] - from[1]);
      const end = [at[0] + Math.cos(ang) * len, at[1] + Math.sin(ang) * len];
      const w = width * this.range(0.18, 0.42);
      this.stroke(mask, this.jag(at, end, 0.25, 6), (t) => w * (1 - t) + 1);
    }
    mask.path = main;
    return mask;
  }

  // Crocodile (alligator) cracking: borders between jittered cells.
  crocodile(cell, mask, { line = 3, lift = -2.5, col = C.ink, alpha = 0.92 } = {}) {
    const cache = new Map();
    const seedAt = (i, j) => {
      const key = i * 4096 + j;
      let s = cache.get(key);
      if (!s) {
        s = [(i + 0.1 + this.rand() * 0.8) * cell, (j + 0.1 + this.rand() * 0.8) * cell];
        cache.set(key, s);
      }
      return s;
    };
    this.each((x, y, i) => {
      const m = mask(x, y);
      if (m <= 0.01) return;
      const wx = x + this.n.fbm(x / 38, y / 38, 3) * cell * 0.45;
      const wy = y + this.n.fbm(y / 38 + 31, x / 38, 3) * cell * 0.45;
      const ci = Math.floor(wx / cell);
      const cj = Math.floor(wy / cell);
      let f1 = 1e9;
      let f2 = 1e9;
      for (let a = -1; a <= 1; a++) {
        for (let b = -1; b <= 1; b++) {
          const s = seedAt(ci + a, cj + b);
          const d = Math.hypot(wx - s[0], wy - s[1]);
          if (d < f1) {
            f2 = f1;
            f1 = d;
          } else if (d < f2) f2 = d;
        }
      }
      const w = line * (0.4 + m);
      const v = clamp((w - (f2 - f1)) / 1.6 + 0.5) * clamp(m * 1.6);
      if (v <= 0) return;
      this.blend(i, col, alpha * v);
      this.z[i] += lift * v;
    });
  }

  shade({ k = 0.55, amb = 0.55, dif = 0.75, spec = 26, grain = 7 } = {}) {
    const { w, h, z } = this;
    const L = [-0.52, -0.6, 0.61];
    const flat = amb + dif * L[2];
    const H = [L[0], L[1], L[2] + 1];
    const hl = Math.hypot(...H);
    this.each((x, y, i) => {
      const dx = (z[y * w + Math.min(w - 1, x + 1)] - z[y * w + Math.max(0, x - 1)]) * k;
      const dy = (z[Math.min(h - 1, y + 1) * w + x] - z[Math.max(0, y - 1) * w + x]) * k;
      const len = Math.hypot(dx, dy, 1);
      const nl = Math.max(0, (-dx * L[0] - dy * L[1] + L[2]) / len);
      const light = (amb + dif * nl) / flat;
      let s = 0;
      if (this.gloss[i]) {
        const nh = Math.max(0, (-dx * H[0] - dy * H[1] + H[2]) / (len * hl));
        s = Math.pow(nh, spec) * this.gloss[i] * 90;
      }
      const g = (this.rand() - 0.5) * grain;
      this.rgb[i * 3] = this.rgb[i * 3] * light + s + g;
      this.rgb[i * 3 + 1] = this.rgb[i * 3 + 1] * light + s + g;
      this.rgb[i * 3 + 2] = this.rgb[i * 3 + 2] * light + s + g;
    });
  }

  async save(name) {
    const buf = Buffer.alloc(this.w * this.h * 3);
    for (let i = 0; i < buf.length; i++) buf[i] = clamp(this.rgb[i], 0, 255);
    await sharp(buf, { raw: { width: this.w, height: this.h, channels: 3 } })
      .jpeg({ quality: 82, mozjpeg: true })
      .toFile(new URL(`${name}.jpg`, OUT).pathname);
    console.log('plate', name, `${this.w}×${this.h}`);
  }
}

/* ---------- compositions ---------- */

// Hero, 180 × 140 cm proportion.
async function fissures() {
  const p = new Plate(1400, 1800, 11, C.linen);
  p.mottle(260, 0.22);
  p.weave(9, 0.9);

  // bitumen field with a ragged border that leaves raw linen showing
  const field = (x, y) => Math.max(92 - x, x - 1322, 110 - y, y - 1668 + (x - 700) * 0.05);
  p.region(field, C.bitumen, { rag: 34, ragScale: 70, lift: 5, gloss: 0.35 });
  p.region(field, (x, y) => mix(C.asphalt, C.umber, clamp(p.n.fbm(x / 300, y / 300) + 0.5)), {
    alpha: 0.5,
    rag: 90,
    ragScale: 210,
  });
  const inside = (x, y) => field(x, y) < -8;
  p.aggregate(9000, [1, 8], [C.stone, C.asphalt, C.umber, C.ink, C.pale], [0.35, 0.9], 0.55, inside);

  // exposed laterite along the diagonal
  p.region(
    (x, y) => Math.abs((x - 180) * 0.8 + (y - 1560) * 0.6) - 120 - p.n.fbm(x / 160, y / 160) * 190,
    (x, y) => mix(C.lateriteDeep, C.laterite, clamp(p.n.fbm(x / 60, y / 60) * 1.6 + 0.6)),
    { rag: 45, ragScale: 60, lift: -5, alpha: 0.96 },
  );
  p.aggregate(3200, [1, 6], [C.laterite, C.lateriteDeep, C.ochre, C.umber], [0.5, 0.95], 0.8, (x, y) =>
    Math.abs((x - 180) * 0.8 + (y - 1560) * 0.6) < 130,
  );

  p.crocodile(96, (x, y) => (inside(x, y) ? smooth(0.0, 0.22, p.n.fbm(x / 330 + 4, y / 330) + (x + y < 1250 ? 0.22 : -0.08)) : 0), {
    line: 3.2,
    lift: -3,
  });

  // worn ochre carriageway line
  const lineY = (x) => 1302 - (x - 92) * 0.11;
  p.region((x, y) => Math.max(Math.abs(y - lineY(x)) - 26, 92 - x, x - 1322), C.ochre, {
    rag: 9,
    ragScale: 16,
    alpha: 0.9,
    lift: 2.5,
  });
  p.aggregate(2600, [1, 4], [C.bitumen, C.asphalt], [0.5, 0.95], -0.6, (x, y) => Math.abs(y - lineY(x)) < 34);

  // the main fissure: shadowed throat, laterite bed
  const main = p.fissure([1240, 120], [200, 1650], 74, 11);
  p.applyMask(main, C.ink, { lift: -12 });
  const bed = new Float32Array(p.w * p.h);
  p.stroke(bed, main.path.slice(4, -4), (t) => 14 * Math.sin(Math.PI * t) + 1);
  p.applyMask(bed, C.lateriteDeep, { alpha: 0.6, lift: 3 });
  const second = p.fissure([96, 640], [820, 980], 26, 5);
  p.applyMask(second, C.ink, { lift: -7 });

  // dot-line rhythms sweeping across the finished surface
  for (let r = 0; r < 11; r++) {
    const col = r % 4 === 0 ? C.ochre : C.cream;
    const thread = [];
    for (let x = 110; x < 1300; x += 13) {
      const y = 1600 - r * 23 - Math.pow((x - 110) / 1190, 2.1) * (760 + r * 12) + Math.sin(x / 120 + r * 0.5) * 22;
      if (!inside(x, y)) continue;
      thread.push([x, y]);
      const gate = p.n.noise(x / 190 + r * 3.1, r * 0.63);
      if (x > 520 && gate > -0.18) {
        const rr = 2.2 + Math.max(0, gate) * 5;
        p.disc(x + p.range(-3, 3), y + p.range(-3, 3), rr, rr, col, 0.8, 2);
      }
    }
    if (r % 3 === 1) {
      for (let k = 1; k < thread.length; k++) {
        const [ax, ay] = thread[k - 1];
        const [bx, by] = thread[k];
        for (let t = 0; t < 1; t += 0.12) p.disc(ax + (bx - ax) * t, ay + (by - ay) * t, 1.1, 1.1, C.cream, 0.45, 0.4, 0.8);
      }
    }
  }
  p.shade({ k: 0.5 });
  await p.save('fissures-in-governance');
}

// Card 1, 150 × 120 cm proportion.
async function crater() {
  const p = new Plate(1200, 1500, 23, C.asphalt);
  p.mottle(230, 0.3);
  p.aggregate(12000, [1, 7], [C.stone, C.asphalt, C.umber, C.ink, C.pale], [0.35, 0.9], 0.55);

  const cx = 650;
  const cy = 800;
  const radial = (x, y, r) => {
    const a = Math.atan2(y - cy, x - cx);
    const wob = 1 + p.n.fbm(Math.cos(a) * 2.1 + 5, Math.sin(a) * 2.1) * 0.55;
    return Math.hypot((x - cx) / 1.0, (y - cy) / 1.14) - r * wob;
  };
  p.crocodile(84, (x, y) => smooth(330, 20, radial(x, y, 370)), { line: 3.6, lift: -3.5 });

  p.region((x, y) => radial(x, y, 385), C.bitumen, { rag: 16, lift: -9, gloss: 0.3 });
  p.region(
    (x, y) => radial(x + 16, y + 26, 326),
    (x, y) => mix(C.lateriteDeep, C.laterite, clamp(p.n.fbm(x / 75, y / 75) * 1.7 + 0.55)),
    { rag: 26, ragScale: 40, lift: -9 },
  );
  p.aggregate(3000, [2, 13], [C.stone, C.pale, C.laterite, C.ochre, C.umber], [0.6, 1], 0.8, (x, y) => radial(x + 16, y + 26, 300) < 0);
  p.region((x, y) => radial(x + 6, y - 6, 205), C.umber, { rag: 30, ragScale: 55, lift: -6, alpha: 0.85 });
  p.aggregate(520, [2, 11], [C.lateriteDeep, C.stone, C.umber], [0.6, 1], 0.8, (x, y) => radial(x + 6, y - 6, 180) < 0);

  // standing water
  const pool = (x, y) => Math.hypot((x - 690) / 1.55, y - 920) - 112;
  const before = p.z.slice();
  p.region(pool, (x, y) => mix(C.water, [128, 124, 114], smooth(880, 1040, y + p.n.noise(x / 130, y / 22) * 38)), {
    rag: 17,
    ragScale: 75,
    edge: 4,
    gloss: 0.5,
  });
  const level = before[920 * p.w + 690];
  p.each((x, y, i) => {
    const t = clamp(-pool(x, y) / 30);
    if (t > 0) p.z[i] = p.z[i] * (1 - t) + (level + p.n.noise(x / 90, y / 12) * 0.5) * t;
  });

  // broken lane marking running into the void
  const lx = (y) => 290 + (y - 750) * 0.09;
  for (const [y0, y1] of [[-30, 330], [520, 905], [1100, 1530]]) {
    p.region((x, y) => Math.max(Math.abs(x - lx(y)) - 25, y0 - y, y - y1), C.ochre, {
      rag: 9,
      ragScale: 15,
      alpha: 0.93,
      lift: 2.5,
    });
  }
  p.aggregate(2200, [1, 4], [C.asphalt, C.bitumen], [0.5, 0.9], -0.6, (x, y) => Math.abs(x - lx(y)) < 32);

  const rim = p.fissure([cx - 250, cy - 230], [60, 90], 28, 5);
  p.applyMask(rim, C.ink, { lift: -8 });
  const tail = p.fissure([cx + 250, cy + 270], [1180, 1440], 24, 4);
  p.applyMask(tail, C.ink, { lift: -8 });
  const up = p.fissure([cx + 180, cy - 330], [1150, 60], 18, 3);
  p.applyMask(up, C.ink, { lift: -6 });
  p.shade({ k: 0.55 });
  await p.save('crater-sagamu');
}

// Card 2, 200 × 160 cm proportion.
async function laterite() {
  const p = new Plate(1200, 1500, 37, C.laterite);
  const bands = [
    [-100, C.umber],
    [330, C.laterite],
    [610, [176, 98, 54]],
    [770, C.lateriteDeep],
    [990, C.laterite],
    [1190, [150, 108, 62]],
    [1330, C.umber],
  ];
  p.each((x, y, i) => {
    const wy = y + p.n.fbm(x / 260, y / 340) * 150 + (x - 600) * 0.07;
    let col = bands[0][1];
    for (const [from, c] of bands) col = mix(col, c, smooth(from - 14, from + 14, wy));
    p.rgb.set(col, i * 3);
    p.z[i] += p.n.fbm(x / 38, wy / 14, 4) * 5;
  });
  p.mottle(140, 0.34, 5);
  p.aggregate(10000, [1, 8], [C.laterite, C.lateriteDeep, C.ochre, C.umber, C.pale], [0.35, 0.9], 0.6);
  p.aggregate(220, [6, 24], [C.umber, C.lateriteDeep, C.stone], [0.7, 1], 0.55, (x, y) => y > 700 && y < 1080);

  // remaining asphalt slabs
  const slab = (x, y) => y - 395 - (x < 520 ? (520 - x) * 0.34 : (x - 520) * -0.12);
  p.region(slab, C.bitumen, { rag: 34, ragScale: 58, lift: 11, gloss: 0.25 });
  p.aggregate(3600, [1, 7], [C.stone, C.asphalt, C.ink], [0.4, 0.9], 0.6, (x, y) => slab(x, y) < -14);
  p.crocodile(105, (x, y) => (slab(x, y) < -10 ? smooth(-330, -20, slab(x, y)) : 0), { line: 2.8 });
  p.region((x, y) => Math.hypot((x - 990) * 0.8, y - 1330) - 190, C.bitumen, { rag: 40, ragScale: 52, lift: 9, gloss: 0.25 });
  p.aggregate(900, [1, 6], [C.stone, C.asphalt, C.ink], [0.4, 0.9], 0.6, (x, y) => Math.hypot((x - 990) * 0.8, y - 1330) < 170);

  // rhythmic linear dots
  for (let r = 0; r < 24; r++) {
    const col = r % 5 === 0 ? C.ochre : C.cream;
    const step = r % 3 === 0 ? 15 : 22;
    for (let x = 40; x < 1170; x += step) {
      const y = 520 + r * 29 + Math.sin(x / 155 + r * 0.21) * 62 + Math.sin(x / 47) * 7;
      const gate = p.n.noise(x / 210 + r, r * 0.7);
      if (gate < -0.12 || y > 1440) continue;
      const rr = 3 + Math.max(0, gate) * 4;
      p.disc(x + p.range(-2, 2), y + p.range(-2, 2), rr, rr, col, 0.86, 2.4);
    }
  }
  const a = p.fissure([760, 350], [330, 1500], 34, 6);
  p.applyMask(a, C.ink, { alpha: 0.95, lift: -9 });
  p.shade({ k: 0.55 });
  await p.save('laterite-memory');
}

// Card 3, 76 × 56 cm proportion: ink on cotton paper.
async function dotline() {
  const p = new Plate(1120, 1520, 41, C.paper);
  p.mottle(320, 0.05);
  p.each((x, y, i) => {
    p.z[i] += p.n.fbm(x / 3.4, y / 3.4, 2) * 1.3;
  });
  const M = 110;
  const within = (x, y) => x > M && x < p.w - M && y > M && y < p.h - M - 40;
  const dot = (x, y, r, col, a = 0.92) => within(x, y) && p.disc(x, y, r, r, col, a, 0, 0.9);

  // flowing hatch lines
  for (let s = 0; s < 330; s++) {
    let x = M + p.rand() * (p.w - 2 * M);
    let y = M + p.rand() * (p.h - 2 * M);
    const col = p.pick([C.ink, C.ink, C.ink, C.umber, C.laterite]);
    const mask = [];
    for (let k = 0; k < p.range(30, 120); k++) {
      const a = p.n.fbm(x / 520, y / 520, 3) * 5.2;
      x += Math.cos(a) * 4;
      y += Math.sin(a) * 4;
      if (within(x, y)) mask.push([x, y]);
      else break;
    }
    for (let k = 0; k < mask.length; k++) p.disc(mask[k][0], mask[k][1], 1.65, 1.65, col, 0.82, 0, 0.8);
  }

  // urban blocks in dotted outline with parallel strokes
  for (let k = 0; k < 17; k++) {
    const w = p.range(80, 230);
    const h = p.range(70, 250);
    const x0 = p.range(M + 20, p.w - M - 20 - w);
    const y0 = p.range(M + 20, p.h - M - 70 - h);
    const ang = p.pick([0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]);
    const col = p.pick([C.ink, C.ink, C.laterite, C.umber]);
    p.region((x, y) => Math.max(x0 - x, x - x0 - w, y0 - y, y - y0 - h), C.paper, {
      alpha: 0.82,
      rag: 2,
      box: [x0 - 6, y0 - 6, x0 + w + 6, y0 + h + 6],
    });
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const R = Math.hypot(w, h) / 2;
    for (let v = -R; v < R; v += 11) {
      for (let u = -R; u < R; u += 2) {
        const x = x0 + w / 2 + u * cos - v * sin;
        const y = y0 + h / 2 + u * sin + v * cos;
        if (x > x0 + 7 && x < x0 + w - 7 && y > y0 + 7 && y < y0 + h - 7) dot(x, y, 1.4, col, 0.86);
      }
    }
    for (let u = 0; u <= w; u += 12) {
      dot(x0 + u, y0, 2.8, C.ink);
      dot(x0 + u, y0 + h, 2.8, C.ink);
    }
    for (let u = 12; u < h; u += 12) {
      dot(x0, y0 + u, 2.8, C.ink);
      dot(x0 + w, y0 + u, 2.8, C.ink);
    }
  }

  // second, lighter route crossing the first
  for (let k = 0; k < 1900; k++) {
    const t = p.rand();
    const x = 150 + t * 820 + (p.rand() - 0.5) * 34;
    const y = 250 + t * t * 980 + (p.rand() - 0.5) * 34;
    dot(x, y, p.range(1.2, 2.8), p.pick([C.laterite, C.laterite, C.umber]), 0.92);
  }

  // diagonal carriageway of dense points
  for (let k = 0; k < 5200; k++) {
    const t = p.rand();
    const off = (p.rand() - 0.5) * (p.rand() + 0.25) * 150;
    const x = 40 + t * 1040 + off * 0.8;
    const y = 1340 - t * 1150 + off * 0.7 + Math.sin(t * 9) * 46;
    dot(x, y, p.range(1.1, 3.1), p.pick([C.ink, C.ink, C.ink, C.umber]), 0.9);
  }
  for (let t = 0; t < 1; t += 0.014) {
    const x = 40 + t * 1040;
    const y = 1340 - t * 1150 + Math.sin(t * 9) * 46;
    dot(x, y, 7.5, C.ochre, 1);
  }
  for (let k = 0; k < 9; k++) {
    const x = p.range(M + 60, p.w - M - 60);
    const y = p.range(M + 60, p.h - M - 100);
    const col = p.pick([C.laterite, C.ochre]);
    for (let r = 10; r < p.range(28, 62); r += 9) {
      for (let a = 0; a < Math.PI * 2; a += 7 / r) dot(x + Math.cos(a) * r, y + Math.sin(a) * r, 2.2, col, 0.95);
    }
  }
  p.shade({ k: 0.25, grain: 5 });
  await p.save('dotlinearism-study');
}

// Card 4, 140 × 110 cm proportion: a road in perspective.
async function highway() {
  const p = new Plate(1100, 1400, 53, C.ochre);
  const horizon = 520;
  p.each((x, y, i) => {
    const t = clamp((y + p.n.fbm(x / 210, y / 46) * 90) / horizon);
    const sky = t < 0.55 ? mix([92, 54, 45], C.laterite, t / 0.55) : mix(C.laterite, [217, 172, 92], (t - 0.55) / 0.45);
    p.rgb.set(sky, i * 3);
    p.z[i] += p.n.fbm(x / 130, y / 17, 4) * 6;
  });
  p.disc(790, 270, 112, 112, [226, 196, 128], 0.95, 4, 2);

  // far treeline
  p.region((x, y) => Math.max(horizon - 34 - y - Math.abs(p.n.fbm(x / 46, 3)) * 90, y - horizon - 8), C.umber, {
    rag: 8,
    ragScale: 14,
  });
  // laterite verges
  p.region((x, y) => horizon - y, (x, y) => mix(C.lateriteDeep, C.laterite, clamp(p.n.fbm(x / 90, y / 40) * 1.8 + 0.5)), {
    rag: 4,
    lift: 2,
  });
  p.aggregate(5200, [1, 6], [C.ochre, C.lateriteDeep, C.umber, C.stone], [0.3, 0.8], 0.6, (x, y) => y > horizon + 10);

  const vx = 500;
  const depth = (y) => clamp((y - horizon) / (p.h - horizon));
  const half = (y) => 14 + Math.pow(depth(y), 1.06) * 610;
  const centre = (y) => vx + Math.sin(depth(y) * 3.6) * 70 * (1 - depth(y));
  const road = (x, y) => Math.max(Math.abs(x - centre(y)) - half(y), horizon - y);
  p.region(road, C.bitumen, { rag: 13, ragScale: 28, lift: 4, gloss: 0.2 });
  p.aggregate(6500, [1, 6], [C.stone, C.asphalt, C.umber, C.ink], [0.3, 0.85], 0.55, (x, y) => road(x, y) < -6);
  p.crocodile(62, (x, y) => (road(x, y) < -8 ? smooth(0.04, 0.3, p.n.fbm(x / 210, y / 210)) : 0), { line: 2.6 });

  for (const [a, b] of [[0.04, 0.075], [0.11, 0.17], [0.23, 0.33], [0.42, 0.57], [0.72, 1.05]]) {
    const y0 = horizon + a * (p.h - horizon);
    const y1 = horizon + b * (p.h - horizon);
    p.region((x, y) => Math.max(Math.abs(x - centre(y)) - 2 - depth(y) * 25, y0 - y, y - y1), C.ochre, {
      rag: 4,
      ragScale: 14,
      lift: 2,
    });
  }

  const hole = (cx, cy, rx, ry) => {
    const sdf = (x, y) => (Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * ry;
    p.region(sdf, C.ink, { rag: ry * 0.16, ragScale: 26, lift: -10 });
    p.region((x, y) => sdf(x - rx * 0.06, y - ry * 0.24) + ry * 0.2, C.laterite, { rag: ry * 0.2, ragScale: 22, lift: -3 });
    p.aggregate(3600, [2, 8], [C.stone, C.umber, C.ochre], [0.6, 1], 0.8, (x, y) => sdf(x, y - ry * 0.25) < -ry * 0.34);
  };
  hole(330, 1150, 190, 76);
  hole(770, 990, 118, 42);
  hole(468, 816, 66, 20);
  hole(800, 1330, 168, 70);
  hole(536, 682, 30, 9);

  // leaning utility poles and their slack wires
  const pole = new Float32Array(p.w * p.h);
  const poles = [
    [[118, 1010], [150, 190]],
    [[270, 735], [278, 330]],
    [[372, 610], [372, 420]],
    [[1010, 930], [968, 250]],
    [[780, 668], [776, 392]],
  ];
  for (const [foot, top] of poles) {
    const s = (foot[1] - horizon) / 40 + 4;
    p.stroke(pole, [foot, top], (t) => s * (1 - t * 0.45));
    p.stroke(pole, [[top[0] - s * 3, top[1] + s * 1.6], [top[0] + s * 3, top[1] + s * 1.2]], () => s * 0.55);
  }
  const wire = (a, b, sag) => {
    const pts = [];
    for (let t = 0; t <= 1.001; t += 0.05) pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + Math.sin(Math.PI * t) * sag]);
    p.stroke(pole, pts, () => 2.4);
  };
  wire([150, 190], [278, 330], 46);
  wire([278, 330], [372, 420], 24);
  wire([968, 250], [776, 392], 60);
  wire([-20, 120], [150, 190], 30);
  p.applyMask(pole, C.ink, { alpha: 0.96, lift: 3 });

  p.shade({ k: 0.5 });
  await p.save('odutokun-echo');
}

// Chronicle stand-ins (4:3).
async function fieldwork() {
  const p = new Plate(1200, 900, 61, C.asphalt);
  p.mottle(200, 0.3);
  p.aggregate(11000, [1, 9], [C.stone, C.asphalt, C.umber, C.ink, C.pale], [0.35, 0.95], 0.55);
  p.crocodile(118, (x, y) => smooth(-0.1, 0.25, p.n.fbm(x / 300, y / 300)), { line: 2.6 });
  const c = p.fissure([-30, 610], [1230, 230], 52, 8);
  p.applyMask(c, C.ink, { lift: -12 });
  const bed = new Float32Array(p.w * p.h);
  p.stroke(bed, c.path, (t) => 9 * Math.sin(Math.PI * t) + 1);
  p.applyMask(bed, C.lateriteDeep, { alpha: 0.75 });
  // field scale bar
  for (let k = 0; k < 10; k++) {
    const x0 = 690 + k * 42;
    p.region((x, y) => Math.max(x0 - x, x - x0 - 42, 742 - y, y - 772), k % 2 ? C.ink : C.cream, {
      rag: 0,
      lift: 3,
      box: [x0 - 2, 738, x0 + 46, 778],
    });
  }
  p.shade({ k: 0.55 });
  await p.save('chronicle-fieldwork');
}

async function symposium() {
  const p = new Plate(1200, 900, 67, [214, 208, 196]);
  p.each((x, y, i) => {
    const light = 1.07 - Math.hypot((x - 420) / 1300, (y - 130) / 760) * 0.34;
    p.rgb.set([214 * light, 208 * light, 196 * light], i * 3);
  });
  p.mottle(4, 0.035, 2);
  p.region((x, y) => 706 - y, (x, y) => mix([92, 74, 58], [58, 46, 37], clamp((y - 706) / 190 + p.n.noise(x / 160, y / 7) * 0.3)), {
    rag: 0,
  });
  const work = (x0, y0, w, h, ground, accent) => {
    p.region((x, y) => Math.max(x0 + 14 - x, x - x0 - w - 14, y0 + 20 - y, y - y0 - h - 20), C.ink, {
      alpha: 0.16,
      rag: 3,
      edge: 24,
    });
    const box = (pad) => (x, y) => Math.max(x0 - pad - x, x - x0 - w - pad, y0 - pad - y, y - y0 - h - pad);
    p.region(box(9), C.umber, { rag: 0, lift: 6 });
    p.region(box(0), ground, { rag: 0, lift: -3 });
    p.region((x, y) => Math.max(box(-20)(x, y), p.n.fbm(x / 70 + x0, y / 70) * -130 + 8), accent, {
      rag: 6,
      ragScale: 16,
      lift: 2,
    });
    for (let k = 0; k < 3; k++) {
      const m = new Float32Array(p.w * p.h);
      const a = [x0 + 6, y0 + p.range(20, h - 20)];
      const b = [x0 + w - 6, y0 + p.range(20, h - 20)];
      p.stroke(m, p.jag(a, b, 0.14, 5), () => 3.4);
      p.applyMask(m, k ? C.ink : C.cream, { alpha: 0.85 });
    }
  };
  work(116, 196, 236, 300, C.bitumen, C.laterite);
  work(430, 140, 330, 416, C.laterite, C.bitumen);
  work(842, 232, 252, 204, C.asphalt, C.ochre);
  for (const x0 of [178, 547, 920]) {
    p.region((x, y) => Math.max(x0 - x, x - x0 - 62, 598 - y, y - 624), C.paper, { rag: 0, lift: 2 });
  }
  p.shade({ k: 0.45, grain: 9 });
  await p.save('chronicle-symposium');
}

async function studio() {
  const p = new Plate(1200, 900, 71, C.linen);
  p.mottle(240, 0.18);
  p.weave(8, 0.9);
  p.region((x, y) => Math.max(70 - x, x - 1130, 66 - y, y - 834), C.cream, { alpha: 0.72, rag: 22, ragScale: 90 });
  const sketch = new Float32Array(p.w * p.h);
  for (let k = 0; k < 15; k++) {
    const a = [p.range(110, 760), p.range(110, 790)];
    const b = [a[0] + p.range(-330, 330), a[1] + p.range(-260, 260)];
    p.stroke(sketch, p.jag(a, b, 0.2, 6), (t) => 5.5 * (1 - t) + 1.2);
  }
  p.applyMask(sketch, C.bitumen, { alpha: 0.82 });
  p.crocodile(78, (x, y) => (x < 800 ? smooth(0.08, 0.32, p.n.fbm(x / 220, y / 220)) : 0), {
    line: 1.3,
    lift: 0,
    alpha: 0.6,
    col: C.umber,
  });
  for (const [i, col] of [C.laterite, C.ochre, C.bitumen, C.lateriteDeep, C.stone].entries()) {
    const y0 = 122 + i * 138;
    p.region((x, y) => Math.max(862 - x, x - 1076 - p.n.noise(i, y / 30) * 24, y0 - y, y - y0 - 96), col, {
      rag: 13,
      ragScale: 30,
      lift: 4,
    });
  }
  p.shade({ k: 0.5 });
  await p.save('chronicle-studio');
}

const plates = { fissures, crater, laterite, dotline, highway, fieldwork, symposium, studio };
await mkdir(OUT, { recursive: true });
const wanted = process.argv.slice(2);
for (const [name, make] of Object.entries(plates)) {
  if (!wanted.length || wanted.includes(name)) await make();
}
