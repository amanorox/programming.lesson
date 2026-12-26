/** クリア演出（星評価・紙吹雪・次へボタン） */
import { useEffect, useMemo, useState } from 'react';
import { FREE_MODE_ID, getMission, getNextMission } from '../missions';
import { engine, useApp } from '../store';
import { playClick, playStar } from '../utils/sound';

const CONFETTI_COLORS = ['#EF4444', '#3B82F6', '#FACC15', '#22C55E', '#F472B6', '#A78BFA', '#FB923C'];

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.8,
        duration: 2.2 + Math.random() * 1.8,
        size: 6 + Math.random() * 8,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        rotate: Math.random() * 360,
        round: Math.random() < 0.3,
      })),
    [],
  );
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.round ? p.size : p.size * 0.5,
            background: p.color,
            borderRadius: p.round ? '50%' : 2,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
            transform: `rotate(${p.rotate}deg)`,
          }}
        />
      ))}
    </div>
  );
}

export default function ClearModal() {
  const result = useApp((s) => s.clearResult);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (!result) return;
    setShown(0);
    const timers = [1, 2, 3].map((i) =>
      window.setTimeout(() => {
        if (i <= result.stars) {
          setShown(i);
          playStar(i);
        }
      }, 450 + i * 380),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [result]);

  if (!result) return null;
  const isFree = result.missionId === FREE_MODE_ID;
  const mission = getMission(result.missionId);
  const next = isFree ? undefined : getNextMission(result.missionId);
  const { closeClear, selectMission, setMissionModalOpen } = useApp.getState();

  const retry = () => {
    playClick();
    closeClear();
    engine.reset();
  };

  const messages: Record<number, string> = {
    3: 'パーフェクト！ さいこうの プログラムだね！',
    2: 'すごい！ もっと すくない ブロックでも できるかな？',
    1: 'クリア！ ブロックを へらして ★3を めざそう！',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
      <Confetti />
      <div className="clear-pop relative w-full max-w-md rounded-3xl bg-white p-6 text-center shadow-2xl ring-4 ring-amber-300">
        <div className="text-5xl" aria-hidden>
          🎉
        </div>
        <h2 className="mt-1 text-3xl font-black text-amber-500">{isFree ? 'ゴール！' : 'ミッション クリア！'}</h2>
        {mission && <div className="mt-1 text-sm font-bold text-slate-500">{mission.title}</div>}

        {!isFree && (
          <>
            <div className="my-4 flex justify-center gap-2">
              {[1, 2, 3].map((i) => (
                <span
                  key={i}
                  className={`text-6xl transition-all duration-300 ${
                    i <= shown ? 'star-pop scale-100 text-amber-400 drop-shadow' : 'scale-75 text-slate-200'
                  }`}
                >
                  ★
                </span>
              ))}
            </div>
            <p className="text-base font-black text-slate-700">{messages[result.stars]}</p>
            <p className="mt-1 text-sm font-bold text-slate-500">
              つかった ブロック: <span className="text-sky-600">{result.blocks} こ</span>（★3 は {mission?.parBlocks} こ いか）
            </p>
          </>
        )}
        {isFree && <p className="my-4 text-base font-black text-slate-700">じぶんの コースを クリアしたね！</p>}

        <div className="mt-5 flex flex-col gap-2">
          {next && (
            <button
              type="button"
              onClick={() => {
                playClick();
                selectMission(next.id);
              }}
              className="h-12 rounded-2xl bg-emerald-500 text-lg font-black text-white shadow ring-2 ring-emerald-600 hover:bg-emerald-600"
            >
              つぎの ミッションへ ▶
            </button>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={retry}
              className="h-11 flex-1 rounded-2xl bg-white text-base font-black text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50"
            >
              ↺ もういちど
            </button>
            {!isFree && (
              <button
                type="button"
                onClick={() => {
                  playClick();
                  closeClear();
                  setMissionModalOpen(true);
                }}
                className="h-11 flex-1 rounded-2xl bg-white text-base font-black text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50"
              >
                📋 いちらん
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
