/** 距離・色・タッチのリアルタイム表示パネル */
import { useEffect, useState } from 'react';
import { FLOOR_COLORS } from '../engine/constants';
import { engine } from '../store';
import type { DetectableColor } from '../types/robot';

const COLOR_NAMES: Record<DetectableColor, string> = {
  white: 'しろ',
  black: 'くろ',
  red: 'あか',
  blue: 'あお',
  yellow: 'きいろ',
  green: 'みどり',
};

export default function SensorHud() {
  const [s, setS] = useState(() => ({ ...engine.sensors }));

  useEffect(
    () =>
      engine.subscribe(() => {
        const n = engine.sensors;
        setS((prev) =>
          prev.distanceCm === n.distanceCm && prev.color === n.color && prev.touch === n.touch ? prev : { ...n },
        );
      }),
    [],
  );

  const cm = Math.round(s.distanceCm);
  return (
    <div className="grid grid-cols-3 gap-2">
      <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 shadow-sm ring-1 ring-slate-200">
        <span className="text-xl" aria-hidden>
          📏
        </span>
        <div className="leading-tight">
          <div className="text-[11px] font-bold text-slate-400">きょり</div>
          <div className="text-lg font-black text-sky-600 tabular-nums">
            {cm >= 100 ? '100+' : cm} <span className="text-sm">cm</span>
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 shadow-sm ring-1 ring-slate-200">
        <span
          className="inline-block h-7 w-7 shrink-0 rounded-full ring-2 ring-slate-300"
          style={{ background: FLOOR_COLORS[s.color] }}
          aria-hidden
        />
        <div className="leading-tight">
          <div className="text-[11px] font-bold text-slate-400">いろ</div>
          <div className="text-lg font-black text-slate-700">{COLOR_NAMES[s.color]}</div>
        </div>
      </div>
      <div
        className={`flex items-center gap-2 rounded-xl px-3 py-2 shadow-sm ring-1 transition-colors ${
          s.touch ? 'bg-red-50 ring-red-300' : 'bg-white ring-slate-200'
        }`}
      >
        <span className="text-xl" aria-hidden>
          {s.touch ? '💥' : '👆'}
        </span>
        <div className="leading-tight">
          <div className="text-[11px] font-bold text-slate-400">タッチ</div>
          <div className={`text-lg font-black ${s.touch ? 'text-red-500' : 'text-slate-400'}`}>
            {s.touch ? 'ON' : 'OFF'}
          </div>
        </div>
      </div>
    </div>
  );
}
