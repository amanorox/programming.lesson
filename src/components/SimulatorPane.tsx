/** 右ペイン：Canvas、センサーHUD、実行コントロール */
import { useEffect, useRef } from 'react';
import { generateProgram } from '../blockly/generator';
import { FREE_MODE_ID } from '../missions';
import { setupHiDpiCanvas, renderStage } from '../renderer/stageRenderer';
import { engine, getWorkspace, useApp } from '../store';
import type { TimeScaleKey } from '../engine/constants';
import { playClick, playStart, playStop, unlockAudio } from '../utils/sound';
import FreeModeEditor from './FreeModeEditor';
import SensorHud from './SensorHud';

const SPEEDS: Array<[TimeScaleKey, string, string]> = [
  ['slow', '🐢', 'ゆっくり'],
  ['normal', '🚶', 'ふつう'],
  ['fast', '🐇', 'はやい'],
];

export default function SimulatorPane() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<((ctx: CanvasRenderingContext2D) => void) | null>(null);
  const showGrid = useApp((s) => s.showGrid);
  const status = useApp((s) => s.status);
  const message = useApp((s) => s.statusMessage);
  const timeScale = useApp((s) => s.timeScale);
  const isFree = useApp((s) => s.mission.id === FREE_MODE_ID);
  const showGridRef = useRef(showGrid);
  showGridRef.current = showGrid;

  // 描画ループ（エンジンのフレーム通知ごとに再描画）
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const draw = () => {
      const ctx = setupHiDpiCanvas(canvas);
      if (!ctx) return;
      renderStage(ctx, engine.mission, engine.robot, engine.sensors, {
        showGrid: showGridRef.current,
        time: engine.clock,
        visitedCheckpoints: engine.visitedCheckpoints,
        overlay: overlayRef.current ?? undefined,
      });
    };
    draw();
    engine.start();
    const unsub = engine.subscribe(draw);
    window.addEventListener('resize', draw);
    return () => {
      unsub();
      window.removeEventListener('resize', draw);
    };
  }, []);

  const running = status === 'running';

  const onStart = () => {
    unlockAudio();
    const ws = getWorkspace();
    if (!ws) return;
    const program = generateProgram(ws);
    if (!program) {
      useApp.getState().setMessage('「🚩 スタートが おされたとき」ブロックを おいてね！');
      return;
    }
    useApp.setState({ hintOpen: false });
    playStart();
    void engine.run(program.code, program.blockCount);
  };

  const onStop = () => {
    playStop();
    engine.stop();
  };

  const onReset = () => {
    playClick();
    engine.reset();
  };

  const bannerClass =
    status === 'error'
      ? 'bg-red-50 text-red-700 ring-red-200'
      : status === 'finished'
        ? 'bg-amber-50 text-amber-800 ring-amber-200'
        : 'bg-sky-50 text-sky-800 ring-sky-200';

  const statusText =
    message ??
    (running
      ? '🤖 うごいているよ…'
      : status === 'stopped'
        ? '■ とめたよ。「さいしょから」で もとの ばしょに もどれるよ'
        : status === 'cleared'
          ? '🎉 クリア！'
          : 'ブロックを くみたてて「スタート」を おしてね');

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-y-auto p-3">
      {isFree && <FreeModeEditor canvasRef={canvasRef} overlayRef={overlayRef} />}

      <div className="mx-auto w-full" style={{ maxWidth: 'min(100%, calc((100vh - 56px - 230px) * 1.5))' }}>
        <div className="relative aspect-[3/2] w-full overflow-hidden rounded-2xl bg-white shadow-md ring-1 ring-slate-300">
          <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full touch-none" />
        </div>
      </div>

      <SensorHud />

      <div className="flex flex-wrap items-center gap-2">
        {running ? (
          <button
            type="button"
            onClick={onStop}
            className="flex h-12 min-w-36 items-center justify-center gap-2 rounded-2xl bg-red-500 px-5 text-lg font-black text-white shadow-md ring-2 ring-red-600 hover:bg-red-600 active:translate-y-px"
          >
            ■ とめる
          </button>
        ) : (
          <button
            type="button"
            onClick={onStart}
            className="flex h-12 min-w-36 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 text-lg font-black text-white shadow-md ring-2 ring-emerald-600 hover:bg-emerald-600 active:translate-y-px"
          >
            ▶ スタート
          </button>
        )}
        <button
          type="button"
          onClick={onReset}
          className="flex h-12 items-center gap-1 rounded-2xl bg-white px-4 text-base font-black text-slate-600 shadow-sm ring-1 ring-slate-300 hover:bg-slate-50 active:translate-y-px"
        >
          ↺ さいしょから
        </button>
        <div className="ml-auto flex items-center rounded-2xl bg-slate-100 p-1 ring-1 ring-slate-200" role="radiogroup" aria-label="じっこう そくど">
          {SPEEDS.map(([key, icon, label]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={timeScale === key}
              onClick={() => useApp.getState().setTimeScale(key)}
              className={`rounded-xl px-2.5 py-1.5 text-sm font-bold transition ${
                timeScale === key ? 'bg-white text-slate-800 shadow ring-1 ring-slate-300' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <span aria-hidden>{icon}</span> {label}
            </button>
          ))}
        </div>
      </div>

      <div className={`rounded-xl px-3 py-2 text-sm font-bold ring-1 ${bannerClass}`} role="status">
        {statusText}
      </div>
    </div>
  );
}
