/** ヘッダー: ミッション選択、目標テキスト、ヒント、グリッド・音ON/OFF */
import { missionLabel } from '../missions';
import { useApp } from '../store';
import { playClick } from '../utils/sound';

function Toggle({ on, onClick, label, icon }: { on: boolean; onClick: () => void; label: string; icon: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`flex h-9 items-center gap-1 rounded-full px-3 text-sm font-bold transition ${
        on ? 'bg-sky-100 text-sky-700 ring-1 ring-sky-300' : 'bg-slate-100 text-slate-400 ring-1 ring-slate-200'
      }`}
    >
      <span aria-hidden>{icon}</span>
      {label}
    </button>
  );
}

export default function Header() {
  const mission = useApp((s) => s.mission);
  const showGrid = useApp((s) => s.showGrid);
  const soundOn = useApp((s) => s.soundOn);
  const hintOpen = useApp((s) => s.hintOpen);
  const record = useApp((s) => s.progress.cleared[mission.id]);
  const { setMissionModalOpen, setShowGrid, setSoundOn, setHintOpen } = useApp.getState();

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-3 shadow-sm">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={() => {
            playClick();
            setMissionModalOpen(true);
          }}
          className="flex h-10 items-center gap-1 rounded-xl bg-amber-400 px-3 text-sm font-black text-amber-950 shadow-sm hover:bg-amber-300 active:translate-y-px"
        >
          📋 ミッション
        </button>
        <div className="min-w-0 leading-tight">
          <div className="text-[11px] font-bold text-slate-400">
            {missionLabel(mission)}
            {record && <span className="ml-1 text-amber-500">{'★'.repeat(record.stars)}</span>}
          </div>
          <div className="truncate text-sm font-black text-slate-700">{mission.title}</div>
        </div>
      </div>

      <div className="flex min-w-0 flex-1 justify-center">
        <p className="truncate rounded-full bg-amber-50 px-4 py-1.5 text-center text-[15px] font-black text-amber-900 ring-1 ring-amber-200">
          🎯 {mission.description}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <div className="relative">
          <button
            type="button"
            onClick={() => setHintOpen(!hintOpen)}
            className="flex h-9 items-center gap-1 rounded-full bg-violet-100 px-3 text-sm font-bold text-violet-700 ring-1 ring-violet-300 hover:bg-violet-200"
          >
            💡 ヒント
          </button>
          {hintOpen && (
            <div className="absolute top-11 right-0 w-80 rounded-2xl bg-white p-4 text-sm leading-relaxed font-bold text-slate-700 shadow-xl ring-1 ring-violet-200">
              <div className="mb-1 text-violet-600">💡 ヒント</div>
              {mission.hint}
              <button
                type="button"
                onClick={() => setHintOpen(false)}
                className="mt-3 block w-full rounded-lg bg-violet-500 py-1.5 text-white hover:bg-violet-600"
              >
                わかった！
              </button>
            </div>
          )}
        </div>
        <Toggle on={showGrid} onClick={() => setShowGrid(!showGrid)} label="マスめ" icon="▦" />
        <Toggle on={soundOn} onClick={() => setSoundOn(!soundOn)} label="おと" icon={soundOn ? '🔊' : '🔇'} />
      </div>
    </header>
  );
}
