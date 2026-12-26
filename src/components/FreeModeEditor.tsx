/** じゆうモード用の壁・色・線配置ツールバー＆Canvas上のエディタ */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { FLOOR_COLORS, ROBOT_RADIUS, STAGE_HEIGHT, STAGE_WIDTH } from '../engine/constants';
import { distanceToPolyline, flattenLine } from '../engine/geometry';
import { createFreeStage } from '../missions';
import { drawRobot } from '../renderer/stageRenderer';
import { useApp } from '../store';
import type { MissionConfig, Point, ZoneColor } from '../types/mission';
import { playClick } from '../utils/sound';

type Tool = 'wall' | ZoneColor | 'line' | 'goal' | 'start' | 'erase';

const TOOLS: Array<{ id: Tool; label: string; icon: string; color?: string }> = [
  { id: 'wall', label: 'かべ', icon: '🧱' },
  { id: 'red', label: 'あか', icon: '', color: FLOOR_COLORS.red },
  { id: 'blue', label: 'あお', icon: '', color: FLOOR_COLORS.blue },
  { id: 'yellow', label: 'きいろ', icon: '', color: FLOOR_COLORS.yellow },
  { id: 'green', label: 'みどり', icon: '', color: FLOOR_COLORS.green },
  { id: 'line', label: 'せん', icon: '〰️' },
  { id: 'goal', label: 'ゴール', icon: '⭐' },
  { id: 'start', label: 'スタート', icon: '🤖' },
  { id: 'erase', label: 'けしゴム', icon: '🧽' },
];

const SNAP = 10;
const snap = (v: number) => Math.round(v / SNAP) * SNAP;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function normRect(a: Point, b: Point) {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

const inRect = (p: Point, r: { x: number; y: number; width: number; height: number }) =>
  p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;

interface Props {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  overlayRef: { current: ((ctx: CanvasRenderingContext2D) => void) | null };
}

export default function FreeModeEditor({ canvasRef, overlayRef }: Props) {
  const [tool, setTool] = useState<Tool>('wall');
  const [smooth, setSmooth] = useState(true);
  const [name, setName] = useState('');
  const running = useApp((s) => s.status === 'running');
  const customStages = useApp((s) => s.customStages);
  const currentCustomId = useApp((s) => s.currentCustomId);
  const stage = useApp((s) => s.freeStage);

  // エディタの一時状態（再レンダー不要なので ref で持つ）
  const drag = useRef<{ from: Point; to: Point } | null>(null);
  const linePts = useRef<Point[]>([]);
  const hover = useRef<Point | null>(null);
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const smoothRef = useRef(smooth);
  smoothRef.current = smooth;
  const runningRef = useRef(running);
  runningRef.current = running;

  useEffect(() => {
    const cur = customStages.find((s) => s.id === currentCustomId);
    setName(cur?.title ?? '');
  }, [currentCustomId, customStages]);

  const update = (fn: (s: MissionConfig) => MissionConfig) => useApp.getState().updateFreeStage(fn);

  const finishLine = () => {
    const pts = linePts.current;
    linePts.current = [];
    if (pts.length >= 2) {
      update((s) => ({ ...s, lines: [...s.lines, { color: 'black', width: 24, points: pts, smooth: smoothRef.current }] }));
    }
  };

  // 道具を変えたら描きかけの線は確定
  useEffect(() => {
    if (tool !== 'line') finishLine();
    drag.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool]);

  // Canvas のポインター操作
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const toStage = (e: PointerEvent | MouseEvent): Point => {
      const r = canvas.getBoundingClientRect();
      return {
        x: clamp(((e.clientX - r.left) / r.width) * STAGE_WIDTH, 0, STAGE_WIDTH),
        y: clamp(((e.clientY - r.top) / r.height) * STAGE_HEIGHT, 0, STAGE_HEIGHT),
      };
    };

    const onDown = (e: PointerEvent) => {
      if (runningRef.current) return;
      const raw = toStage(e);
      const p = { x: snap(raw.x), y: snap(raw.y) };
      const t = toolRef.current;
      if (t === 'wall' || t === 'red' || t === 'blue' || t === 'yellow' || t === 'green') {
        drag.current = { from: p, to: p };
        canvas.setPointerCapture(e.pointerId);
      } else if (t === 'line') {
        const last = linePts.current[linePts.current.length - 1];
        if (!last || last.x !== p.x || last.y !== p.y) linePts.current.push(p);
      } else if (t === 'goal') {
        update((s) => ({ ...s, goal: { ...s.goal, x: p.x, y: p.y } }));
      } else if (t === 'start') {
        update((s) => ({
          ...s,
          start: {
            ...s.start,
            x: clamp(p.x, ROBOT_RADIUS, STAGE_WIDTH - ROBOT_RADIUS),
            y: clamp(p.y, ROBOT_RADIUS, STAGE_HEIGHT - ROBOT_RADIUS),
          },
        }));
      } else if (t === 'erase') {
        eraseAt(raw);
      }
    };
    const onMove = (e: PointerEvent) => {
      const raw = toStage(e);
      hover.current = { x: snap(raw.x), y: snap(raw.y) };
      if (drag.current) drag.current.to = hover.current;
    };
    const onUp = () => {
      const d = drag.current;
      drag.current = null;
      if (!d) return;
      const r = normRect(d.from, d.to);
      if (r.width < SNAP || r.height < SNAP) return;
      const t = toolRef.current;
      if (t === 'wall') update((s) => ({ ...s, walls: [...s.walls, r] }));
      else if (t === 'red' || t === 'blue' || t === 'yellow' || t === 'green')
        update((s) => ({ ...s, zones: [...s.zones, { ...r, color: t }] }));
    };
    const onLeave = () => {
      hover.current = null;
    };
    const onDbl = () => {
      if (toolRef.current === 'line') finishLine();
    };
    const onKey = (e: KeyboardEvent) => {
      if (toolRef.current !== 'line') return;
      if (e.key === 'Enter') finishLine();
      if (e.key === 'Escape') linePts.current = [];
    };

    const eraseAt = (p: Point) => {
      const s = useApp.getState().freeStage;
      // 手前に描かれているものから順に探す: かべ → せん → マット
      for (let i = s.walls.length - 1; i >= 0; i--) {
        if (inRect(p, s.walls[i])) {
          update((st) => ({ ...st, walls: st.walls.filter((_, j) => j !== i) }));
          return;
        }
      }
      for (let i = s.lines.length - 1; i >= 0; i--) {
        if (distanceToPolyline(p, flattenLine(s.lines[i])) <= s.lines[i].width / 2 + 4) {
          update((st) => ({ ...st, lines: st.lines.filter((_, j) => j !== i) }));
          return;
        }
      }
      for (let i = s.zones.length - 1; i >= 0; i--) {
        if (inRect(p, s.zones[i])) {
          update((st) => ({ ...st, zones: st.zones.filter((_, j) => j !== i) }));
          return;
        }
      }
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('dblclick', onDbl);
    window.addEventListener('keydown', onKey);

    // プレビュー描画（SimulatorPane の描画ループから呼ばれる）
    overlayRef.current = (ctx) => {
      if (runningRef.current) return;
      const t = toolRef.current;
      ctx.save();
      const d = drag.current;
      if (d) {
        const r = normRect(d.from, d.to);
        ctx.globalAlpha = 0.6;
        ctx.fillStyle = t === 'wall' ? '#DC2626' : FLOOR_COLORS[t as ZoneColor] ?? '#94A3B8';
        ctx.fillRect(r.x, r.y, r.width, r.height);
        ctx.globalAlpha = 1;
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(r.x, r.y, r.width, r.height);
        ctx.setLineDash([]);
        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.fillText(`${r.width / 10}cm × ${r.height / 10}cm`, r.x + 4, r.y - 6 < 10 ? r.y + 14 : r.y - 6);
      }
      if (t === 'line' && linePts.current.length > 0) {
        const pts = [...linePts.current, ...(hover.current ? [hover.current] : [])];
        const preview = flattenLine({ color: 'black', width: 24, points: pts, smooth: smoothRef.current });
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = FLOOR_COLORS.black;
        ctx.lineWidth = 24;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        preview.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#F59E0B';
        for (const p of linePts.current) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const h = hover.current;
      if (h && !d) {
        if (t === 'start') {
          drawRobot(ctx, { x: h.x, y: h.y, angle: useApp.getState().freeStage.start.angle }, { color: 'white', touch: false }, 0.4);
        } else if (t === 'goal') {
          ctx.globalAlpha = 0.5;
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(h.x, h.y, useApp.getState().freeStage.goal.radius, 0, Math.PI * 2);
          ctx.stroke();
        } else if (t !== 'erase') {
          ctx.fillStyle = 'rgba(15,23,42,0.5)';
          ctx.beginPath();
          ctx.arc(h.x, h.y, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    };

    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('dblclick', onDbl);
      window.removeEventListener('keydown', onKey);
      overlayRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvasRef, overlayRef]);

  const rotateStart = (delta: number) => {
    playClick();
    update((s) => ({ ...s, start: { ...s.start, angle: (((s.start.angle + delta) % 360) + 360) % 360 } }));
  };

  const btn = 'flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-bold ring-1 transition disabled:opacity-40';

  return (
    <div className={`rounded-2xl bg-white p-2 shadow-sm ring-1 ring-slate-200 ${running ? 'opacity-60' : ''}`}>
      <div className="flex flex-wrap items-center gap-1">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            disabled={running}
            onClick={() => {
              playClick();
              setTool(t.id);
            }}
            className={`${btn} ${tool === t.id ? 'bg-sky-100 text-sky-800 ring-sky-400' : 'bg-slate-50 text-slate-600 ring-slate-200 hover:bg-slate-100'}`}
            aria-pressed={tool === t.id}
          >
            {t.color ? (
              <span className="inline-block h-3.5 w-3.5 rounded" style={{ background: t.color }} aria-hidden />
            ) : (
              <span aria-hidden>{t.icon}</span>
            )}
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-1 text-xs font-bold text-slate-500">
        {tool === 'line' && (
          <>
            <label className="flex items-center gap-1 rounded-lg bg-slate-50 px-2 py-1 ring-1 ring-slate-200">
              <input type="checkbox" checked={smooth} onChange={(e) => setSmooth(e.target.checked)} /> なめらか
            </label>
            <span>クリックで てんを おいて、ダブルクリックで おわり</span>
          </>
        )}
        {(tool === 'wall' || tool === 'red' || tool === 'blue' || tool === 'yellow' || tool === 'green') && (
          <span>ステージの うえを ドラッグして しかくを かこう</span>
        )}
        {tool === 'erase' && <span>けしたい ものを クリックしてね</span>}
        {tool === 'goal' && <span>クリックした ところに ゴールを おくよ</span>}
        {tool === 'start' && (
          <>
            <span>クリックで ばしょを えらんで、むきを かえよう:</span>
            <button type="button" disabled={running} onClick={() => rotateStart(-45)} className={`${btn} bg-slate-50 ring-slate-200`}>
              ⟲ ひだり 45°
            </button>
            <button type="button" disabled={running} onClick={() => rotateStart(45)} className={`${btn} bg-slate-50 ring-slate-200`}>
              ⟳ みぎ 45°
            </button>
          </>
        )}
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-1 border-t border-slate-100 pt-1.5">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="コースの なまえ"
          maxLength={20}
          className="h-8 w-36 rounded-lg px-2 text-xs font-bold ring-1 ring-slate-300 outline-none focus:ring-sky-400"
        />
        <button
          type="button"
          disabled={running}
          onClick={() => useApp.getState().saveFreeStage(name, false)}
          className={`${btn} bg-emerald-500 text-white ring-emerald-600 hover:bg-emerald-600`}
        >
          💾 {currentCustomId ? 'うわがき' : 'ほぞん'}
        </button>
        {currentCustomId && (
          <button
            type="button"
            disabled={running}
            onClick={() => useApp.getState().saveFreeStage(name, true)}
            className={`${btn} bg-white text-emerald-700 ring-emerald-400 hover:bg-emerald-50`}
          >
            ＋ べつに ほぞん
          </button>
        )}
        <select
          value=""
          disabled={running || customStages.length === 0}
          onChange={(e) => e.target.value && useApp.getState().loadCustomStage(e.target.value)}
          className="h-8 rounded-lg bg-white px-1 text-xs font-bold ring-1 ring-slate-300"
        >
          <option value="">📂 よみこむ（{customStages.length}）</option>
          {customStages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
        {currentCustomId && (
          <button
            type="button"
            disabled={running}
            onClick={() => {
              if (window.confirm('この コースを けすよ。いい？')) useApp.getState().deleteCustomStage(currentCustomId);
            }}
            className={`${btn} bg-white text-red-600 ring-red-300 hover:bg-red-50`}
          >
            🗑 コースを けす
          </button>
        )}
        <button
          type="button"
          disabled={running}
          onClick={() => {
            if (!window.confirm('ステージを まっさらに するよ。いい？')) return;
            linePts.current = [];
            useApp.setState({ currentCustomId: null });
            update(() => createFreeStage());
          }}
          className={`${btn} ml-auto bg-white text-slate-500 ring-slate-300 hover:bg-slate-50`}
        >
          ✨ まっさらに
        </button>
        <span className="text-[11px] text-slate-400">
          かべ {stage.walls.length}・マット {stage.zones.length}・せん {stage.lines.length}
        </span>
      </div>
    </div>
  );
}
