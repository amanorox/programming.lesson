/**
 * HTML5 Canvas レイヤー描画 (SPEC §7)
 * 奥 → 手前: 背景 / グリッド / カラーマット / ライン / ゴール / 壁 / 軌跡 / レーザー / ロボット
 */
import {
  COLOR_SENSOR_OFFSET,
  FLOOR_COLORS,
  PX_PER_ROTATION,
  ROBOT_RADIUS,
  STAGE_HEIGHT,
  STAGE_WIDTH,
} from '../engine/constants';
import { traceLinePath } from '../engine/geometry';
import { degToRad } from '../engine/physics';
import type { MissionConfig, WallRect } from '../types/mission';
import type { RobotState, SensorReadings } from '../types/robot';

export interface RenderOptions {
  showGrid: boolean;
  /** 経過秒（点滅アニメーション用） */
  time: number;
  visitedCheckpoints?: boolean[];
  /** 最前面に重ねる描画（じゆうモードのエディタ等） */
  overlay?: (ctx: CanvasRenderingContext2D) => void;
}

/** 高DPI対応: 論理サイズ 600x400 のまま devicePixelRatio 倍の解像度で描く */
export function setupHiDpiCanvas(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  const w = Math.round(STAGE_WIDTH * dpr);
  const h = Math.round(STAGE_HEIGHT * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawGrid(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 6]);
  for (let x = PX_PER_ROTATION; x < STAGE_WIDTH; x += PX_PER_ROTATION) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, STAGE_HEIGHT);
    ctx.stroke();
  }
  for (let y = PX_PER_ROTATION; y < STAGE_HEIGHT; y += PX_PER_ROTATION) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(STAGE_WIDTH, y + 0.5);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(100,116,139,0.75)';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';
  for (let i = 1; i * PX_PER_ROTATION < STAGE_WIDTH; i++) ctx.fillText(String(i), i * PX_PER_ROTATION, 3);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let i = 1; i * PX_PER_ROTATION < STAGE_HEIGHT; i++) ctx.fillText(String(i), 4, i * PX_PER_ROTATION);
  ctx.restore();
}

function drawZones(ctx: CanvasRenderingContext2D, mission: MissionConfig) {
  for (const z of mission.zones) {
    ctx.fillStyle = FLOOR_COLORS[z.color];
    roundRect(ctx, z.x, z.y, z.width, z.height, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function drawLines(ctx: CanvasRenderingContext2D, mission: MissionConfig) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const line of mission.lines) {
    ctx.strokeStyle = FLOOR_COLORS[line.color];
    ctx.lineWidth = line.width;
    traceLinePath(ctx, line);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, outer: number, inner: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawGoal(ctx: CanvasRenderingContext2D, mission: MissionConfig, time: number, visited: boolean[]) {
  // チェックポイント（旗）
  (mission.checkpoints ?? []).forEach((cp, i) => {
    const done = visited[i];
    ctx.save();
    ctx.beginPath();
    ctx.arc(cp.x, cp.y, cp.radius, 0, Math.PI * 2);
    ctx.fillStyle = done ? 'rgba(34,197,94,0.18)' : 'rgba(148,163,184,0.12)';
    ctx.fill();
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = done ? '#16A34A' : '#94A3B8';
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = done ? '#16A34A' : '#64748B';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(done ? '✔' : '🚩', cp.x, cp.y);
    ctx.restore();
  });

  const g = mission.goal;
  ctx.save();
  // チェッカー柄の円
  ctx.beginPath();
  ctx.arc(g.x, g.y, g.radius, 0, Math.PI * 2);
  ctx.clip();
  const cell = Math.max(8, Math.round(g.radius / 3));
  for (let y = g.y - g.radius; y < g.y + g.radius; y += cell) {
    for (let x = g.x - g.radius; x < g.x + g.radius; x += cell) {
      const ix = Math.floor((x - (g.x - g.radius)) / cell);
      const iy = Math.floor((y - (g.y - g.radius)) / cell);
      ctx.fillStyle = (ix + iy) % 2 === 0 ? 'rgba(15,23,42,0.28)' : 'rgba(255,255,255,0.45)';
      ctx.fillRect(x, y, cell, cell);
    }
  }
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(g.x, g.y, g.radius, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#F59E0B';
  ctx.stroke();
  // 点滅する星
  const pulse = 0.75 + 0.25 * Math.sin(time * 4);
  ctx.globalAlpha = 0.65 + 0.35 * Math.sin(time * 4);
  drawStar(ctx, g.x, g.y, 11 * pulse + 3, 5 * pulse + 1.5);
  ctx.fillStyle = '#FBBF24';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#B45309';
  ctx.stroke();
  ctx.restore();
}

function drawWall(ctx: CanvasRenderingContext2D, w: WallRect) {
  ctx.save();
  // 影
  ctx.fillStyle = 'rgba(15,23,42,0.22)';
  roundRect(ctx, w.x + 4, w.y + 5, w.width, w.height, 5);
  ctx.fill();
  // 本体
  const grad = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.height);
  grad.addColorStop(0, '#F87171');
  grad.addColorStop(1, '#DC2626');
  ctx.fillStyle = grad;
  roundRect(ctx, w.x, w.y, w.width, w.height, 5);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#991B1B';
  ctx.stroke();
  // ブロックのポッチ
  ctx.beginPath();
  roundRect(ctx, w.x, w.y, w.width, w.height, 5);
  ctx.clip();
  const pitch = 20;
  for (let y = w.y + pitch / 2; y < w.y + w.height; y += pitch) {
    for (let x = w.x + pitch / 2; x < w.x + w.width; x += pitch) {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + 1, y + 1.5, 5, 0, Math.PI);
      ctx.strokeStyle = 'rgba(127,29,29,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTrail(ctx: CanvasRenderingContext2D, robot: RobotState) {
  if (robot.trail.length < 2) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(100,116,139,0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([2, 6]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  robot.trail.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.lineTo(robot.x, robot.y);
  ctx.stroke();
  ctx.restore();
}

function drawLaser(ctx: CanvasRenderingContext2D, robot: RobotState, sensors: SensorReadings) {
  const rad = degToRad(robot.angle);
  const ox = robot.x + Math.cos(rad) * ROBOT_RADIUS;
  const oy = robot.y + Math.sin(rad) * ROBOT_RADIUS;
  const { x, y } = sensors.distanceHitPoint;
  ctx.save();
  ctx.strokeStyle = 'rgba(56,189,248,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ox, oy);
  ctx.lineTo(x, y);
  ctx.stroke();
  ctx.fillStyle = 'rgba(14,165,233,0.9)';
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawRobot(
  ctx: CanvasRenderingContext2D,
  robot: { x: number; y: number; angle: number },
  sensors: Pick<SensorReadings, 'color' | 'touch'>,
  alpha = 1,
) {
  const R = ROBOT_RADIUS;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(robot.x, robot.y);
  ctx.rotate(degToRad(robot.angle));

  // 影
  ctx.fillStyle = 'rgba(15,23,42,0.18)';
  ctx.beginPath();
  ctx.arc(3, 4, R, 0, Math.PI * 2);
  ctx.fill();

  // 左右のタイヤ
  ctx.fillStyle = '#1F2937';
  for (const side of [-1, 1]) {
    roundRect(ctx, -14, side > 0 ? R - 8 : -R - 2, 28, 10, 3);
    ctx.fill();
  }
  ctx.strokeStyle = '#4B5563';
  ctx.lineWidth = 1;
  for (const side of [-1, 1]) {
    for (let i = -10; i <= 10; i += 5) {
      ctx.beginPath();
      const y0 = side > 0 ? R - 8 : -R - 2;
      ctx.moveTo(i, y0 + 1);
      ctx.lineTo(i, y0 + 9);
      ctx.stroke();
    }
  }

  // 円形ボディ（白 × 黄色の SPIKE 風）
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, R - 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(-3, 0, R - 10, 0, Math.PI * 2);
  ctx.fill();
  // ハブのボタン
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(-8, 0, 5, 0, Math.PI * 2);
  ctx.fill();

  // 正面の目（向きインジケーター）
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#1F2937';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(9, side * 8, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1F2937';
    ctx.beginPath();
    ctx.arc(11, side * 8, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // カラーセンサーLED（検知中の色に点灯）
  const led = FLOOR_COLORS[sensors.color];
  ctx.save();
  ctx.shadowColor = led;
  ctx.shadowBlur = 8;
  ctx.fillStyle = led;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(COLOR_SENSOR_OFFSET - 3, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 先端バンパー（タッチON時は凹み＋赤ハイライト）
  const dent = sensors.touch ? 3 : 0;
  ctx.strokeStyle = sensors.touch ? '#EF4444' : '#64748B';
  ctx.lineWidth = sensors.touch ? 6 : 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-dent, 0, R + 1, -Math.PI / 3.2, Math.PI / 3.2);
  ctx.stroke();
  if (sensors.touch) {
    ctx.strokeStyle = 'rgba(239,68,68,0.35)';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(-dent, 0, R + 1, -Math.PI / 3.2, Math.PI / 3.2);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderStage(
  ctx: CanvasRenderingContext2D,
  mission: MissionConfig,
  robot: RobotState,
  sensors: SensorReadings,
  opts: RenderOptions,
) {
  // 1. 背景
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  // 2. 補助グリッド
  if (opts.showGrid) drawGrid(ctx);
  // 3. カラーマット
  drawZones(ctx, mission);
  // 4. ライン
  drawLines(ctx, mission);
  // 5. ゴール
  drawGoal(ctx, mission, opts.time, opts.visitedCheckpoints ?? []);
  // 6. 壁・障害物
  mission.walls.forEach((w) => drawWall(ctx, w));
  // 7. 走行軌跡
  drawTrail(ctx, robot);
  // 8. 距離センサーレーザー
  drawLaser(ctx, robot, sensors);
  // 9. ロボット本体
  drawRobot(ctx, robot, sensors);
  // 外枠
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, STAGE_WIDTH - 2, STAGE_HEIGHT - 2);

  opts.overlay?.(ctx);
}
