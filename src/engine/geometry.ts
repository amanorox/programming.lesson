/** 床ラインの幾何ユーティリティ（描画・カラーセンサーで共通利用） */
import type { FloorLine, Point } from '../types/mission';

const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/**
 * ラインを描画用の折れ線点列に展開する。
 * smooth=true の場合は「各点を制御点、隣接点の中点を端点」とする2次ベジェで補間する。
 */
export function flattenLine(line: FloorLine, segmentsPerCurve = 12): Point[] {
  const pts = line.points;
  if (!line.smooth || pts.length < 3) return pts.slice();
  const out: Point[] = [pts[0]];
  let start = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const ctrl = pts[i];
    const end = i === pts.length - 2 ? pts[i + 1] : mid(pts[i], pts[i + 1]);
    for (let s = 1; s <= segmentsPerCurve; s++) {
      const t = s / segmentsPerCurve;
      const u = 1 - t;
      out.push({
        x: u * u * start.x + 2 * u * t * ctrl.x + t * t * end.x,
        y: u * u * start.y + 2 * u * t * ctrl.y + t * t * end.y,
      });
    }
    start = end;
  }
  return out;
}

/** 点と線分の距離 */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len2 = abx * abx + aby * aby;
  let t = len2 === 0 ? 0 : ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t));
}

export function distanceToPolyline(p: Point, pts: Point[]): number {
  if (pts.length === 1) return Math.hypot(p.x - pts[0].x, p.y - pts[0].y);
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    best = Math.min(best, distanceToSegment(p, pts[i], pts[i + 1]));
  }
  return best;
}

/** ctx にラインのパスを作る（stroke は呼び出し側） */
export function traceLinePath(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, line: FloorLine) {
  const pts = flattenLine(line);
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
}
