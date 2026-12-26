/** ミッション・ステージ要素の型定義 (SPEC §8.1) */

export type ZoneColor = 'red' | 'blue' | 'yellow' | 'green';

export interface Point {
  x: number;
  y: number;
}

export interface WallRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ColorZone extends WallRect {
  color: ZoneColor;
}

export interface FloorLine {
  color: 'black';
  /** 推奨: 24 px 程度（太めでトレースしやすく） */
  width: number;
  points: Point[];
  /**
   * 独自拡張: true のとき points を通るなめらかな曲線（2次ベジェ）として描く。
   * 省略時は折れ線。
   */
  smooth?: boolean;
}

export interface GoalArea {
  x: number;
  y: number;
  radius: number;
  requireStop: boolean;
}

/** 独自拡張: ゴール判定の前に通過が必要なチェックポイント（例: 四角コース1周） */
export interface Checkpoint {
  x: number;
  y: number;
  radius: number;
}

export interface MissionConfig {
  id: string; // 例: "step1_01"
  /** 0 は じゆうモード（自作ステージ）用の独自拡張 */
  step: 0 | 1 | 2 | 3 | 4;
  order: number;
  title: string; // 例: "まっすぐ すすもう"
  description: string; // ヘッダーに表示する1文目標
  hint: string; // ヒントボタンで表示するテキスト
  parBlocks: number; // 星3評価の基準ブロック数
  showGridDefault: boolean; // 補助グリッドの初期表示
  allowedBlocks: string[]; // このミッションでツールボックスに出すブロックID一覧
  start: { x: number; y: number; angle: number };
  goal: GoalArea;
  walls: WallRect[];
  zones: ColorZone[];
  lines: FloorLine[];
  checkpoints?: Checkpoint[];
}
