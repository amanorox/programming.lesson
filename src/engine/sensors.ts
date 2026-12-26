/**
 * 距離（レイキャスト）・カラー（オフスクリーン抽出）・タッチ判定 (SPEC §4.4)
 */
import type { WallRect } from '../types/mission';
import type { RobotState, SensorReadings } from '../types/robot';
import {
  COLOR_SENSOR_OFFSET,
  MAX_DISTANCE_CM,
  PX_PER_CM,
  ROBOT_RADIUS,
  STAGE_HEIGHT,
  STAGE_WIDTH,
} from './constants';
import type { ColorSampler } from './floorSampler';
import { degToRad, detectTouch } from './physics';

/**
 * スラブ法によるレイ vs AABB の交差距離。
 * 交差しない場合は null。始点が箱の内部にある場合は 0。
 */
export function rayAabb(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  r: WallRect,
): number | null {
  let tmin = -Infinity;
  let tmax = Infinity;
  const axes: Array<[number, number, number, number]> = [
    [ox, dx, r.x, r.x + r.width],
    [oy, dy, r.y, r.y + r.height],
  ];
  for (const [o, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-12) {
      if (o < lo || o > hi) return null;
    } else {
      let t1 = (lo - o) / d;
      let t2 = (hi - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  if (tmax < 0) return null;
  return Math.max(0, tmin);
}

/** ステージ内側から外枠までの距離 */
function rayStageExit(ox: number, oy: number, dx: number, dy: number): number {
  let t = Infinity;
  if (dx > 1e-12) t = Math.min(t, (STAGE_WIDTH - ox) / dx);
  if (dx < -1e-12) t = Math.min(t, (0 - ox) / dx);
  if (dy > 1e-12) t = Math.min(t, (STAGE_HEIGHT - oy) / dy);
  if (dy < -1e-12) t = Math.min(t, (0 - oy) / dy);
  return Math.max(0, t);
}

export function computeDistance(robot: RobotState, walls: WallRect[]) {
  const rad = degToRad(robot.angle);
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const ox = robot.x + dx * ROBOT_RADIUS;
  const oy = robot.y + dy * ROBOT_RADIUS;
  let tMin = rayStageExit(ox, oy, dx, dy);
  for (const w of walls) {
    const t = rayAabb(ox, oy, dx, dy, w);
    if (t !== null && t < tMin) tMin = t;
  }
  const maxPx = MAX_DISTANCE_CM * PX_PER_CM;
  const shownT = Math.min(tMin, maxPx);
  const distanceCm = Math.min(MAX_DISTANCE_CM, Math.max(0, tMin / PX_PER_CM));
  return {
    distanceCm: Math.round(distanceCm * 10) / 10,
    distanceHitPoint: { x: ox + dx * shownT, y: oy + dy * shownT },
  };
}

export function colorSensorPosition(robot: RobotState) {
  const rad = degToRad(robot.angle);
  return {
    x: robot.x + Math.cos(rad) * COLOR_SENSOR_OFFSET,
    y: robot.y + Math.sin(rad) * COLOR_SENSOR_OFFSET,
  };
}

export function updateSensors(
  robot: RobotState,
  walls: WallRect[],
  sampler: ColorSampler,
  touch?: boolean,
): SensorReadings {
  const { distanceCm, distanceHitPoint } = computeDistance(robot, walls);
  const s = colorSensorPosition(robot);
  return {
    distanceCm,
    distanceHitPoint,
    color: sampler.sample(s.x, s.y),
    touch: touch ?? detectTouch(robot, walls),
  };
}
