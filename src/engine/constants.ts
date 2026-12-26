/** 物理定数 (SPEC §4.1) */

export const STAGE_WIDTH = 600; // 60 cm
export const STAGE_HEIGHT = 400; // 40 cm
export const PX_PER_CM = 10; // 1 cm = 10 px
export const CM_PER_ROTATION = 10; // タイヤ1回転 = 10 cm (100 px)
export const PX_PER_ROTATION = CM_PER_ROTATION * PX_PER_CM;

export const ROBOT_RADIUS = 30; // 直径 6 cm (60 px)
export const COLOR_SENSOR_OFFSET = 26; // ロボット中心から前方 26 px の位置に配置
export const MAX_DISTANCE_CM = 100; // 距離センサー最大計測値
export const FIXED_DT = 1 / 60; // 物理更新の固定タイムステップ (秒)

export const SPEED_PRESETS = {
  slow: { linear: 100, angular: 90 }, // 10 cm/s,  90 deg/s
  normal: { linear: 200, angular: 150 }, // 20 cm/s, 150 deg/s
  fast: { linear: 350, angular: 240 }, // 35 cm/s, 240 deg/s
} as const;

// ゆるく曲がる（ライントレース用）の角速度係数
export const CURVE_ANGULAR_DEG_PER_SEC = 75;
export const CURVE_LINEAR_RATIO = 0.7; // 直進より少し減速してラインを外れにくくする

// ---- 以下は実装上の補助定数 ----

/** タッチ判定: 正面ベクトルとの角度差 60° 以内 */
export const TOUCH_COS_THRESHOLD = 0.5;
/** 接触とみなす距離の余裕 (px) */
export const CONTACT_EPSILON = 0.75;
/** 軌跡を追加する最小移動距離 (px) */
export const TRAIL_MIN_STEP = 4;
export const TRAIL_MAX_POINTS = 6000;
/** 1フレームで処理する物理ステップの上限（タブ復帰時の暴走防止） */
export const MAX_STEPS_PER_FRAME = 12;

/** 実行速度トグル（早送り倍率） */
export const TIME_SCALES = {
  slow: 0.5,
  normal: 1,
  fast: 2,
} as const;
export type TimeScaleKey = keyof typeof TIME_SCALES;

/**
 * 床の定義色。カラーセンサー用オフスクリーンCanvasはこの色で厳密に描画し、
 * 画面描画でも同じ色を使う。
 */
export const FLOOR_COLORS = {
  white: '#FFFFFF',
  black: '#1F2937',
  red: '#EF4444',
  blue: '#3B82F6',
  yellow: '#FACC15',
  green: '#22C55E',
} as const;
