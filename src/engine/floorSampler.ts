/**
 * カラーセンサー用オフスクリーンCanvas管理 (SPEC §4.4)
 *
 * ミッション読み込み時に 600x400 の非表示Canvasへ「背景（白）・色マット・ライン」だけを
 * 厳密な定義色で描画し、そのピクセルを読み取って色判定する。
 * ベジェ曲線・太線・重なったマットでも幾何計算なしで正確に判定できる。
 */
import type { MissionConfig } from '../types/mission';
import type { DetectableColor } from '../types/robot';
import { FLOOR_COLORS, STAGE_HEIGHT, STAGE_WIDTH } from './constants';
import { distanceToPolyline, flattenLine, traceLinePath } from './geometry';

export interface ColorSampler {
  sample(x: number, y: number): DetectableColor;
}

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const hexToRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const PALETTE = (Object.keys(FLOOR_COLORS) as DetectableColor[]).map((name) => ({
  name,
  rgb: hexToRgb(FLOOR_COLORS[name]),
}));

/** RGBユークリッド距離が最小の DetectableColor を返す */
export function nearestColor(r: number, g: number, b: number): DetectableColor {
  let best: DetectableColor = 'white';
  let bestD = Infinity;
  for (const p of PALETTE) {
    const d = (r - p.rgb[0]) ** 2 + (g - p.rgb[1]) ** 2 + (b - p.rgb[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = p.name;
    }
  }
  return best;
}

/** 床（白背景・マット・ライン）を定義色で描く */
export function drawFloorExact(ctx: Ctx2D, mission: MissionConfig) {
  ctx.fillStyle = FLOOR_COLORS.white;
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  for (const z of mission.zones) {
    ctx.fillStyle = FLOOR_COLORS[z.color];
    ctx.fillRect(z.x, z.y, z.width, z.height);
  }
  for (const line of mission.lines) {
    ctx.strokeStyle = FLOOR_COLORS[line.color];
    ctx.lineWidth = line.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    traceLinePath(ctx, line);
    ctx.stroke();
  }
}

/** オフスクリーンCanvasによるカラーサンプラー */
export class FloorSampler implements ColorSampler {
  private ctx: Ctx2D;
  private data: Uint8ClampedArray;

  constructor(mission: MissionConfig) {
    let ctx: Ctx2D | null = null;
    if (typeof OffscreenCanvas !== 'undefined') {
      ctx = new OffscreenCanvas(STAGE_WIDTH, STAGE_HEIGHT).getContext('2d', { willReadFrequently: true });
    }
    if (!ctx && typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = STAGE_WIDTH;
      c.height = STAGE_HEIGHT;
      ctx = c.getContext('2d', { willReadFrequently: true });
    }
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
    drawFloorExact(ctx, mission);
    // getImageData(sx, sy, 1, 1) を毎フレーム呼ぶ代わりに、床全体を一度だけ読み出してキャッシュする
    // （床はミッション読み込み時から変化しないため結果は同一で、より高速）
    this.data = ctx.getImageData(0, 0, STAGE_WIDTH, STAGE_HEIGHT).data;
  }

  sample(x: number, y: number): DetectableColor {
    const sx = Math.round(x);
    const sy = Math.round(y);
    if (sx < 0 || sy < 0 || sx >= STAGE_WIDTH || sy >= STAGE_HEIGHT) return 'white';
    const i = (sy * STAGE_WIDTH + sx) * 4;
    return nearestColor(this.data[i], this.data[i + 1], this.data[i + 2]);
  }

  /** デバッグ用: 床Canvasそのもの */
  get canvas() {
    return this.ctx.canvas;
  }
}

/** Canvas が使えない環境（テスト等）向けの幾何計算サンプラー */
export class GeometricFloorSampler implements ColorSampler {
  private lines: Array<{ pts: { x: number; y: number }[]; half: number }>;

  constructor(private mission: MissionConfig) {
    this.lines = mission.lines.map((l) => ({ pts: flattenLine(l), half: l.width / 2 }));
  }

  sample(x: number, y: number): DetectableColor {
    const p = { x: Math.round(x), y: Math.round(y) };
    for (let i = this.lines.length - 1; i >= 0; i--) {
      const l = this.lines[i];
      if (distanceToPolyline(p, l.pts) <= l.half) return 'black';
    }
    for (let i = this.mission.zones.length - 1; i >= 0; i--) {
      const z = this.mission.zones[i];
      if (p.x >= z.x && p.x < z.x + z.width && p.y >= z.y && p.y < z.y + z.height) return z.color;
    }
    return 'white';
  }
}

export function createFloorSampler(mission: MissionConfig): ColorSampler {
  try {
    return new FloorSampler(mission);
  } catch {
    return new GeometricFloorSampler(mission);
  }
}
