/** ミッション選択モーダル */
import { FREE_MODE_ID, MISSIONS, STEP_TITLES, missionLabel } from '../missions';
import { useApp } from '../store';
import { playClick } from '../utils/sound';

const STEP_COLORS: Record<number, string> = {
  1: 'from-rose-400 to-pink-500',
  2: 'from-sky-400 to-cyan-500',
  3: 'from-amber-400 to-orange-500',
  4: 'from-emerald-400 to-teal-500',
};

function Stars({ n }: { n: number }) {
  return (
    <span className="text-lg tracking-tight" aria-label={`ほし ${n}こ`}>
      {[1, 2, 3].map((i) => (
        <span key={i} className={i <= n ? 'text-amber-400' : 'text-slate-200'}>
          ★
        </span>
      ))}
    </span>
  );
}

export default function MissionModal() {
  const open = useApp((s) => s.missionModalOpen);
  const progress = useApp((s) => s.progress);
  const currentId = useApp((s) => s.mission.id);
  if (!open) return null;
  const { selectMission, setMissionModalOpen } = useApp.getState();
  const steps = [1, 2, 3, 4];
  const totalStars = Object.values(progress.cleared).reduce((a, c) => a + c.stars, 0);

  const choose = (id: string) => {
    playClick();
    selectMission(id);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      onClick={() => setMissionModalOpen(false)}
    >
      <div
        className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="ミッションを えらぶ"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-2xl font-black text-slate-800">📋 ミッションを えらぼう</h2>
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-black text-amber-600 ring-1 ring-amber-200">
              ★ {totalStars} / {MISSIONS.length * 3}
            </span>
            <button
              type="button"
              onClick={() => setMissionModalOpen(false)}
              className="h-9 w-9 rounded-full bg-slate-100 text-lg font-black text-slate-500 hover:bg-slate-200"
              aria-label="とじる"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="space-y-4">
          {steps.map((step) => (
            <section key={step}>
              <h3 className="mb-2 flex items-center gap-2 text-base font-black text-slate-700">
                <span
                  className={`inline-flex h-7 items-center rounded-full bg-gradient-to-r px-3 text-sm text-white ${STEP_COLORS[step]}`}
                >
                  ステップ {step}
                </span>
                {STEP_TITLES[step]}
              </h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {MISSIONS.filter((m) => m.step === step).map((m) => {
                  const rec = progress.cleared[m.id];
                  const current = m.id === currentId;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => choose(m.id)}
                      className={`flex flex-col items-start rounded-2xl p-3 text-left ring-2 transition hover:-translate-y-0.5 hover:shadow-md ${
                        current ? 'bg-sky-50 ring-sky-400' : rec ? 'bg-amber-50/50 ring-amber-200' : 'bg-white ring-slate-200'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="text-xs font-black text-slate-400">{missionLabel(m)}</span>
                        <Stars n={rec?.stars ?? 0} />
                      </div>
                      <div className="mt-1 text-base font-black text-slate-800">{m.title}</div>
                      <div className="mt-0.5 line-clamp-2 text-xs font-bold text-slate-500">{m.description}</div>
                      {rec && (
                        <div className="mt-1 text-[11px] font-bold text-emerald-600">
                          ✔ クリア（ベスト {rec.bestBlocks} ブロック）
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}

          <section>
            <h3 className="mb-2 flex items-center gap-2 text-base font-black text-slate-700">
              <span className="inline-flex h-7 items-center rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-500 px-3 text-sm text-white">
                じゆう
              </span>
              じぶんで コースを つくろう
            </h3>
            <button
              type="button"
              onClick={() => choose(FREE_MODE_ID)}
              className={`flex w-full items-center gap-3 rounded-2xl p-4 text-left ring-2 transition hover:-translate-y-0.5 hover:shadow-md ${
                currentId === FREE_MODE_ID ? 'bg-violet-50 ring-violet-400' : 'bg-white ring-slate-200'
              }`}
            >
              <span className="text-4xl" aria-hidden>
                🛠️
              </span>
              <div>
                <div className="text-base font-black text-slate-800">じゆうモード</div>
                <div className="text-xs font-bold text-slate-500">
                  ぜんぶの ブロックが つかえるよ。かべ・いろマット・せんを おいて、ほぞんも できるよ。
                </div>
              </div>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
