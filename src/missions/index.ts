/** ミッション一覧レジストリ */
import type { MissionConfig } from '../types/mission';
import { ALL_BLOCK_TYPES } from '../blockly/categories';
import step1_01 from './data/step1_01.json';
import step1_02 from './data/step1_02.json';
import step1_03 from './data/step1_03.json';
import step2_01 from './data/step2_01.json';
import step2_02 from './data/step2_02.json';
import step2_03 from './data/step2_03.json';
import step3_01 from './data/step3_01.json';
import step3_02 from './data/step3_02.json';
import step4_01 from './data/step4_01.json';
import step4_02 from './data/step4_02.json';

export const MISSIONS: MissionConfig[] = (
  [step1_01, step1_02, step1_03, step2_01, step2_02, step2_03, step3_01, step3_02, step4_01, step4_02] as MissionConfig[]
).sort((a, b) => a.step - b.step || a.order - b.order);

export const STEP_TITLES: Record<number, string> = {
  1: 'うごかしてみよう',
  2: 'センサーで とまろう',
  3: 'くりかえしと はんだん',
  4: 'ライントレース',
};

export const FREE_MODE_ID = 'free';

export function getMission(id: string): MissionConfig | undefined {
  return MISSIONS.find((m) => m.id === id);
}

export function getNextMission(id: string): MissionConfig | undefined {
  const i = MISSIONS.findIndex((m) => m.id === id);
  return i >= 0 ? MISSIONS[i + 1] : undefined;
}

/** ステップ番号つきのラベル（例: "1-2"） */
export function missionLabel(m: MissionConfig): string {
  return m.step === 0 ? 'じゆう' : `${m.step}-${m.order}`;
}

/** じゆうモードの初期ステージ */
export function createFreeStage(): MissionConfig {
  return {
    id: FREE_MODE_ID,
    step: 0,
    order: 0,
    title: 'じゆうモード',
    description: 'かべ・マット・せんを おいて、じぶんだけの コースを つくろう！',
    hint: 'うえの どうぐを えらんで、ステージの うえを ドラッグしてね。「せん」は クリックで てんを おいて、ダブルクリックで おわり。「けしゴム」で クリックした ものを けせるよ。',
    parBlocks: 99,
    showGridDefault: true,
    allowedBlocks: ALL_BLOCK_TYPES,
    start: { x: 80, y: 200, angle: 0 },
    goal: { x: 520, y: 200, radius: 35, requireStop: true },
    walls: [],
    zones: [],
    lines: [],
  };
}
