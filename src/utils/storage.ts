/** localStorage 読み書きユーティリティ (SPEC §8.3) */
import type { MissionConfig } from '../types/mission';
import type { ClearRecord, ProgressData } from '../types/progress';

export const PROGRESS_KEY = 'roboblock_progress_v1';
export const CUSTOM_STAGES_KEY = 'roboblock_custom_stages_v1';
/** 独自拡張: 表示設定（グリッド・音・実行速度・最後のミッション） */
export const SETTINGS_KEY = 'roboblock_settings_v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 容量超過・プライベートモード等は無視（アプリは動き続ける）
  }
}

export function loadProgress(): ProgressData {
  const p = readJson<Partial<ProgressData>>(PROGRESS_KEY, {});
  return {
    cleared: p.cleared && typeof p.cleared === 'object' ? p.cleared : {},
    savedWorkspaces: p.savedWorkspaces && typeof p.savedWorkspaces === 'object' ? p.savedWorkspaces : {},
  };
}

export function saveProgress(p: ProgressData) {
  writeJson(PROGRESS_KEY, p);
}

/** クリアを記録する（星・ブロック数はベスト値を残す） */
export function recordClear(missionId: string, stars: 1 | 2 | 3, blocks: number): ProgressData {
  const p = loadProgress();
  const prev = p.cleared[missionId];
  const next: ClearRecord = prev
    ? {
        stars: Math.max(prev.stars, stars) as 1 | 2 | 3,
        bestBlocks: Math.min(prev.bestBlocks, blocks),
      }
    : { stars, bestBlocks: blocks };
  p.cleared[missionId] = next;
  saveProgress(p);
  return p;
}

export function saveWorkspace(missionId: string, json: string) {
  const p = loadProgress();
  p.savedWorkspaces[missionId] = json;
  saveProgress(p);
}

export function loadWorkspace(missionId: string): string | null {
  return loadProgress().savedWorkspaces[missionId] ?? null;
}

export function clearWorkspace(missionId: string) {
  const p = loadProgress();
  delete p.savedWorkspaces[missionId];
  saveProgress(p);
}

export function loadCustomStages(): MissionConfig[] {
  const list = readJson<unknown>(CUSTOM_STAGES_KEY, []);
  return Array.isArray(list) ? (list as MissionConfig[]) : [];
}

export function saveCustomStages(stages: MissionConfig[]) {
  writeJson(CUSTOM_STAGES_KEY, stages);
}

export interface Settings {
  showGrid?: boolean;
  soundOn: boolean;
  timeScale: 'slow' | 'normal' | 'fast';
  lastMissionId: string;
}

export function loadSettings(): Settings {
  const s = readJson<Partial<Settings>>(SETTINGS_KEY, {});
  return {
    soundOn: s.soundOn ?? true,
    timeScale: s.timeScale ?? 'normal',
    lastMissionId: s.lastMissionId ?? 'step1_01',
  };
}

export function saveSettings(s: Settings) {
  writeJson(SETTINGS_KEY, s);
}
