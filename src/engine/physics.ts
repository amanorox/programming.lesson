/**
 * 移動計算・円 vs AABB 衝突判定・壁ずり処理 (SPEC §4.3)
 */
import type { WallRect } from '../types/mission';
import type { RobotState } from '../types/robot';
import {
  CONTACT_EPSILON,
  ROBOT_RADIUS,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  TOUCH_COS_THRESHOLD,
  TRAIL_MAX_POINTS,
  TRAIL_MIN_STEP,
} from './constants';

export interface PhysicsStepResult {
  /** このステップで押し戻しが発生したか */
  collided: boolean;
  /** 正面バンパーが押されているか */
  touch: boolean;
  /** このステップでの実移動量 (px) */
  actualMovedPx: number;
}

export const degToRad = (deg: number) => (deg * Math.PI) / 180;

export function normalizeAngle(deg: number): number {
  const a = deg % 360;
  return a < 0 ? a + 360 : a;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** 円中心から矩形への最近接点 */
export function closestPointOnRect(px: number, py: number, r: WallRect) {
  return {
    x: clamp(px, r.x, r.x + r.width),
    y: clamp(py, r.y, r.y + r.height),
  };
}

/**
 * 円を矩形から押し出す。押し戻した場合は接触点を返す。
 * 円中心が矩形内部に入り込んだ場合は、最も浅い辺の方向へ押し出す。
 */
function resolveCircleRect(robot: RobotState, r: WallRect): { x: number; y: number } | null {
  const inside =
    robot.x > r.x && robot.x < r.x + r.width && robot.y > r.y && robot.y < r.y + r.height;
  if (inside) {
    const dl = robot.x - r.x;
    const dr = r.x + r.width - robot.x;
    const dt = robot.y - r.y;
    const db = r.y + r.height - robot.y;
    const m = Math.min(dl, dr, dt, db);
    let contact: { x: number; y: number };
    if (m === dl) {
      contact = { x: r.x, y: robot.y };
      robot.x = r.x - ROBOT_RADIUS;
    } else if (m === dr) {
      contact = { x: r.x + r.width, y: robot.y };
      robot.x = r.x + r.width + ROBOT_RADIUS;
    } else if (m === dt) {
      contact = { x: robot.x, y: r.y };
      robot.y = r.y - ROBOT_RADIUS;
    } else {
      contact = { x: robot.x, y: r.y + r.height };
      robot.y = r.y + r.height + ROBOT_RADIUS;
    }
    return contact;
  }
  const c = closestPointOnRect(robot.x, robot.y, r);
  const dx = robot.x - c.x;
  const dy = robot.y - c.y;
  const d = Math.hypot(dx, dy);
  if (d >= ROBOT_RADIUS || d === 0) return null;
  const pen = ROBOT_RADIUS - d;
  // 法線方向へめり込み量だけ押し戻す → 斜め衝突時は自然に壁に沿って滑る
  robot.x += (dx / d) * pen;
  robot.y += (dy / d) * pen;
  return c;
}

/** ステージ外周に対するクランプ。接触点のリストを返す */
function resolveStageBounds(robot: RobotState): Array<{ x: number; y: number }> {
  const contacts: Array<{ x: number; y: number }> = [];
  if (robot.x < ROBOT_RADIUS) {
    robot.x = ROBOT_RADIUS;
    contacts.push({ x: 0, y: robot.y });
  } else if (robot.x > STAGE_WIDTH - ROBOT_RADIUS) {
    robot.x = STAGE_WIDTH - ROBOT_RADIUS;
    contacts.push({ x: STAGE_WIDTH, y: robot.y });
  }
  if (robot.y < ROBOT_RADIUS) {
    robot.y = ROBOT_RADIUS;
    contacts.push({ x: robot.x, y: 0 });
  } else if (robot.y > STAGE_HEIGHT - ROBOT_RADIUS) {
    robot.y = STAGE_HEIGHT - ROBOT_RADIUS;
    contacts.push({ x: robot.x, y: STAGE_HEIGHT });
  }
  return contacts;
}

/** 接触点がロボット正面（±60°）にあるか */
function isFrontContact(robot: RobotState, c: { x: number; y: number }): boolean {
  const vx = c.x - robot.x;
  const vy = c.y - robot.y;
  const len = Math.hypot(vx, vy);
  if (len === 0) return true;
  const rad = degToRad(robot.angle);
  const dot = (vx / len) * Math.cos(rad) + (vy / len) * Math.sin(rad);
  return dot >= TOUCH_COS_THRESHOLD;
}

/**
 * 現在位置で正面バンパーが何かに触れているかを判定する。
 * （止まって壁に押し当てたままの状態でも ON になるよう、押し戻しの有無とは独立に判定）
 */
export function detectTouch(robot: RobotState, walls: WallRect[]): boolean {
  const reach = ROBOT_RADIUS + CONTACT_EPSILON;
  for (const w of walls) {
    const c = closestPointOnRect(robot.x, robot.y, w);
    if (Math.hypot(robot.x - c.x, robot.y - c.y) <= reach && isFrontContact(robot, c)) return true;
  }
  const edges = [
    { x: 0, y: robot.y, d: robot.x },
    { x: STAGE_WIDTH, y: robot.y, d: STAGE_WIDTH - robot.x },
    { x: robot.x, y: 0, d: robot.y },
    { x: robot.x, y: STAGE_HEIGHT, d: STAGE_HEIGHT - robot.y },
  ];
  for (const e of edges) {
    if (e.d <= reach && isFrontContact(robot, e)) return true;
  }
  return false;
}

/** 位置・角度の積分と衝突解決を1ステップ分行う */
export function stepPhysics(robot: RobotState, walls: WallRect[], dt: number): PhysicsStepResult {
  const prevX = robot.x;
  const prevY = robot.y;

  // 1. 位置・角度の積分
  robot.angle = normalizeAngle(robot.angle + robot.angularVelocity * dt);
  const rad = degToRad(robot.angle);
  robot.x += Math.cos(rad) * robot.linearVelocity * dt;
  robot.y += Math.sin(rad) * robot.linearVelocity * dt;

  // 2. 衝突判定（円 vs AABB）。複数の壁の角で挟まれても安定するよう数回反復する
  let collided = false;
  for (let iter = 0; iter < 3; iter++) {
    let any = false;
    for (const w of walls) {
      if (resolveCircleRect(robot, w)) any = true;
    }
    if (resolveStageBounds(robot).length > 0) any = true;
    if (!any) break;
    collided = true;
  }

  // 3. タッチセンサー判定
  const touch = detectTouch(robot, walls);

  const actualMovedPx = Math.hypot(robot.x - prevX, robot.y - prevY);
  appendTrail(robot);
  return { collided, touch, actualMovedPx };
}

export function appendTrail(robot: RobotState) {
  const last = robot.trail[robot.trail.length - 1];
  if (!last || Math.hypot(robot.x - last.x, robot.y - last.y) >= TRAIL_MIN_STEP) {
    robot.trail.push({ x: robot.x, y: robot.y });
    if (robot.trail.length > TRAIL_MAX_POINTS) robot.trail.splice(0, robot.trail.length - TRAIL_MAX_POINTS);
  }
}
