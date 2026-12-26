/**
 * アプリ全体の状態（Zustand）とシミュレーションエンジンの単一インスタンス
 */
import { create } from 'zustand';
import type * as Blockly from 'blockly/core';
import { SimulationEngine, type ClearResult, type RunStatus } from './engine/runner';
import { TIME_SCALES, type TimeScaleKey } from './engine/constants';
import { FREE_MODE_ID, MISSIONS, createFreeStage, getMission } from './missions';
import type { MissionConfig } from './types/mission';
import type { ProgressData } from './types/progress';
import {
  loadCustomStages,
  loadProgress,
  loadSettings,
  recordClear,
  saveCustomStages,
  saveSettings,
} from './utils/storage';
import * as sound from './utils/sound';

const settings = loadSettings();
const initialMission =
  settings.lastMissionId === FREE_MODE_ID ? createFreeStage() : (getMission(settings.lastMissionId) ?? MISSIONS[0]);

interface AppState {
  mission: MissionConfig;
  /** じゆうモードで編集中のステージ */
  freeStage: MissionConfig;
  /** じゆうモードで読み込み中の保存ステージID（上書き保存用） */
  currentCustomId: string | null;
  customStages: MissionConfig[];
  showGrid: boolean;
  soundOn: boolean;
  timeScale: TimeScaleKey;
  status: RunStatus;
  statusMessage: string | null;
  progress: ProgressData;
  clearResult: ClearResult | null;
  missionModalOpen: boolean;
  hintOpen: boolean;

  selectMission: (id: string) => void;
  setShowGrid: (v: boolean) => void;
  setSoundOn: (v: boolean) => void;
  setTimeScale: (v: TimeScaleKey) => void;
  setMissionModalOpen: (v: boolean) => void;
  setHintOpen: (v: boolean) => void;
  closeClear: () => void;
  updateFreeStage: (fn: (s: MissionConfig) => MissionConfig) => void;
  saveFreeStage: (title: string, asNew: boolean) => void;
  loadCustomStage: (id: string) => void;
  deleteCustomStage: (id: string) => void;
  setMessage: (msg: string | null) => void;
}

const persistSettings = (s: Pick<AppState, 'soundOn' | 'timeScale' | 'mission'>) =>
  saveSettings({ soundOn: s.soundOn, timeScale: s.timeScale, lastMissionId: s.mission.id });

export const useApp = create<AppState>((set, get) => ({
  mission: initialMission,
  freeStage: initialMission.id === FREE_MODE_ID ? initialMission : createFreeStage(),
  currentCustomId: null,
  customStages: loadCustomStages(),
  showGrid: initialMission.showGridDefault,
  soundOn: settings.soundOn,
  timeScale: settings.timeScale,
  status: 'idle',
  statusMessage: null,
  progress: loadProgress(),
  clearResult: null,
  missionModalOpen: false,
  hintOpen: false,

  selectMission: (id) => {
    const mission = id === FREE_MODE_ID ? get().freeStage : getMission(id);
    if (!mission) return;
    engine.setMission(mission);
    set({ mission, showGrid: mission.showGridDefault, clearResult: null, missionModalOpen: false, hintOpen: false, statusMessage: null });
    persistSettings(get());
  },
  setShowGrid: (showGrid) => set({ showGrid }),
  setSoundOn: (soundOn) => {
    sound.setSoundEnabled(soundOn);
    set({ soundOn });
    persistSettings(get());
  },
  setTimeScale: (timeScale) => {
    engine.timeScale = TIME_SCALES[timeScale];
    set({ timeScale });
    persistSettings(get());
  },
  setMissionModalOpen: (missionModalOpen) => set({ missionModalOpen }),
  setHintOpen: (hintOpen) => set({ hintOpen }),
  closeClear: () => set({ clearResult: null }),
  setMessage: (statusMessage) => set({ statusMessage }),

  updateFreeStage: (fn) => {
    const next = { ...fn(get().freeStage), id: FREE_MODE_ID };
    set({ freeStage: next });
    if (get().mission.id === FREE_MODE_ID) {
      set({ mission: next });
      engine.setMission(next);
    }
  },
  saveFreeStage: (title, asNew) => {
    const { freeStage, currentCustomId, customStages } = get();
    const id = !asNew && currentCustomId ? currentCustomId : `custom_${Date.now()}`;
    const stage: MissionConfig = { ...freeStage, id, title: title.trim() || 'じぶんの コース' };
    const list = customStages.some((s) => s.id === id)
      ? customStages.map((s) => (s.id === id ? stage : s))
      : [...customStages, stage];
    saveCustomStages(list);
    set({ customStages: list, currentCustomId: id, statusMessage: `「${stage.title}」を ほぞんしたよ！` });
  },
  loadCustomStage: (id) => {
    const stage = get().customStages.find((s) => s.id === id);
    if (!stage) return;
    set({ currentCustomId: id });
    get().updateFreeStage(() => ({ ...stage, allowedBlocks: createFreeStage().allowedBlocks }));
  },
  deleteCustomStage: (id) => {
    const list = get().customStages.filter((s) => s.id !== id);
    saveCustomStages(list);
    set({ customStages: list, currentCustomId: get().currentCustomId === id ? null : get().currentCustomId });
  },
}));

// ---------------------------------------------------------------------------
// Blockly ワークスペース参照（BlocklyPane が登録）
// ---------------------------------------------------------------------------
let workspaceRef: Blockly.WorkspaceSvg | null = null;
export const setWorkspace = (ws: Blockly.WorkspaceSvg | null) => {
  workspaceRef = ws;
};
export const getWorkspace = () => workspaceRef;

// ---------------------------------------------------------------------------
// シミュレーションエンジン（単一インスタンス）
// ---------------------------------------------------------------------------
export const engine = new SimulationEngine(initialMission, {
  onHighlight: (id) => {
    try {
      workspaceRef?.highlightBlock(id);
    } catch {
      // ブロックが削除済みの場合など
    }
  },
  onStatus: (status, message) => {
    useApp.setState({ status, statusMessage: message ?? null });
    if (status === 'finished' || status === 'error') sound.playFail();
  },
  onClear: (result) => {
    const isFree = result.missionId === FREE_MODE_ID;
    const progress = isFree ? useApp.getState().progress : recordClear(result.missionId, result.stars, result.blocks);
    useApp.setState({ clearResult: result, progress });
    sound.playClear();
  },
  onBump: () => sound.playBump(),
  onMotor: (moving) => sound.setMotor(moving),
});
engine.timeScale = TIME_SCALES[settings.timeScale];
sound.setSoundEnabled(settings.soundOn);
