/** 左ペイン：Blocklyワークスペースのラッパー */
import { useEffect, useRef } from 'react';
import * as Blockly from 'blockly/core';
import * as Ja from 'blockly/msg/ja';
import { defineBlocks } from '../blockly/blocks';
import { defineGenerators } from '../blockly/generator';
import { buildToolbox } from '../blockly/toolbox';
import { getRoboTheme } from '../blockly/theme';
import { setWorkspace, useApp } from '../store';
import { clearWorkspace, loadWorkspace, saveWorkspace } from '../utils/storage';

const DEFAULT_STATE = {
  blocks: {
    languageVersion: 0,
    blocks: [{ type: 'event_start', x: 40, y: 40, deletable: true }],
  },
};

function loadInto(ws: Blockly.WorkspaceSvg, missionId: string) {
  const saved = loadWorkspace(missionId);
  Blockly.Events.disable();
  try {
    ws.clear();
    let state: object = DEFAULT_STATE;
    if (saved) {
      try {
        state = JSON.parse(saved);
      } catch {
        state = DEFAULT_STATE;
      }
    }
    try {
      Blockly.serialization.workspaces.load(state, ws);
    } catch {
      ws.clear();
      Blockly.serialization.workspaces.load(DEFAULT_STATE, ws);
    }
    // スタートブロックが無ければ置いておく
    if (!ws.getTopBlocks(false).some((b) => b.type === 'event_start')) {
      Blockly.serialization.blocks.append({ type: 'event_start', x: 40, y: 40 }, ws);
    }
  } finally {
    Blockly.Events.enable();
  }
  ws.scrollCenter();
  // つながっていないブロックを灰色にする
  for (const b of ws.getTopBlocks(false)) {
    if (b.type !== 'event_start' && (b.outputConnection || b.previousConnection)) {
      b.setDisabledReason(true, 'ORPHANED_BLOCK');
    }
  }
}

export default function BlocklyPane() {
  const hostRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<Blockly.WorkspaceSvg | null>(null);
  const missionIdRef = useRef<string>('');
  const mission = useApp((s) => s.mission);
  const running = useApp((s) => s.status === 'running');

  // 初期化
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    Blockly.setLocale(Ja as unknown as Record<string, string>);
    defineBlocks();
    defineGenerators();
    const ws = Blockly.inject(host, {
      toolbox: buildToolbox(useApp.getState().mission.allowedBlocks),
      renderer: 'zelos',
      theme: getRoboTheme(),
      trashcan: true,
      sounds: false,
      maxInstances: { event_start: 1 },
      move: { scrollbars: true, drag: true, wheel: true },
      zoom: { controls: true, wheel: false, pinch: true, startScale: 0.85, maxScale: 2, minScale: 0.4, scaleSpeed: 1.15 },
      grid: { spacing: 32, length: 3, colour: '#E2E8F0', snap: false },
    });
    wsRef.current = ws;
    setWorkspace(ws);
    ws.addChangeListener(Blockly.Events.disableOrphans);

    let timer: number | undefined;
    ws.addChangeListener((e: Blockly.Events.Abstract) => {
      if (e.isUiEvent) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!missionIdRef.current) return;
        saveWorkspace(missionIdRef.current, JSON.stringify(Blockly.serialization.workspaces.save(ws)));
      }, 300);
    });

    const ro = new ResizeObserver(() => Blockly.svgResize(ws));
    ro.observe(host);
    return () => {
      window.clearTimeout(timer);
      if (missionIdRef.current) {
        saveWorkspace(missionIdRef.current, JSON.stringify(Blockly.serialization.workspaces.save(ws)));
      }
      // StrictMode の再マウント時にも読み込み直されるようにする
      missionIdRef.current = '';
      ro.disconnect();
      setWorkspace(null);
      ws.dispose();
      wsRef.current = null;
    };
  }, []);

  // ミッション切り替え: ツールボックス差し替え＋保存済みワークスペースの読み込み
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws) return;
    if (missionIdRef.current === mission.id) {
      ws.updateToolbox(buildToolbox(mission.allowedBlocks));
      return;
    }
    if (missionIdRef.current) {
      saveWorkspace(missionIdRef.current, JSON.stringify(Blockly.serialization.workspaces.save(ws)));
    }
    missionIdRef.current = mission.id;
    ws.updateToolbox(buildToolbox(mission.allowedBlocks));
    loadInto(ws, mission.id);
  }, [mission.id, mission.allowedBlocks]);

  const resetBlocks = () => {
    const ws = wsRef.current;
    if (!ws) return;
    if (!window.confirm('ブロックを ぜんぶ けして、さいしょの じょうたいに もどすよ。いい？')) return;
    clearWorkspace(mission.id);
    loadInto(ws, mission.id);
  };

  return (
    <div className="relative h-full w-full">
      <div ref={hostRef} className="absolute inset-0" />
      <button
        type="button"
        onClick={resetBlocks}
        disabled={running}
        className="absolute top-2 right-3 z-10 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-slate-500 shadow ring-1 ring-slate-200 hover:bg-white hover:text-slate-700 disabled:opacity-40"
        title="ブロックを さいしょの じょうたいに もどす"
      >
        🧹 ブロックを リセット
      </button>
    </div>
  );
}
