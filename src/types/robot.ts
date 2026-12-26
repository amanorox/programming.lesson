/** ロボット状態・センサー値の型定義 (SPEC §4.2) */

export type SpeedLevel = 'slow' | 'normal' | 'fast';
export type DetectableColor = 'white' | 'black' | 'red' | 'blue' | 'yellow' | 'green';
export type Direction = 'forward' | 'backward';
export type TurnDirection = 'right' | 'left';

export interface RobotState {
  x: number; // 中心X (px)
  y: number; // 中心Y (px)
  angle: number; // 向き (deg, 0=右, 90=下, 180=左, 270=上)
  speedLevel: SpeedLevel;
  linearVelocity: number; // 現在の直進速度 (px/s, 負は後退)
  angularVelocity: number; // 現在の旋回速度 (deg/s, 正は右回り, 負は左回り)
  trail: Array<{ x: number; y: number }>; // 軌跡（一定距離ごとに追加）
}

export interface SensorReadings {
  distanceCm: number; // 0 〜 100 (小数1桁)
  distanceHitPoint: { x: number; y: number }; // レーザー描画用の衝突座標
  color: DetectableColor;
  touch: boolean;
}
