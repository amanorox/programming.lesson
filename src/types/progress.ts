/** クリア状況・保存データの型定義 (SPEC §8.3) */

export interface ClearRecord {
  stars: 1 | 2 | 3;
  bestBlocks: number;
}

export interface ProgressData {
  cleared: Record<string, ClearRecord>;
  /** ミッションID → Blockly JSON シリアライズ文字列 */
  savedWorkspaces: Record<string, string>;
}
