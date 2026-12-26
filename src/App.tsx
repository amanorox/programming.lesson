import BlocklyPane from './components/BlocklyPane';
import ClearModal from './components/ClearModal';
import Header from './components/Header';
import MissionModal from './components/MissionModal';
import SimulatorPane from './components/SimulatorPane';

export default function App() {
  return (
    <div className="flex h-screen min-w-[1024px] flex-col bg-slate-100 text-slate-800">
      <Header />
      <main className="flex min-h-0 flex-1">
        <section className="relative h-full w-[55%] border-r border-slate-200 bg-white" aria-label="ブロック">
          <BlocklyPane />
        </section>
        <section className="h-full w-[45%]" aria-label="シミュレーター">
          <SimulatorPane />
        </section>
      </main>
      <MissionModal />
      <ClearModal />
    </div>
  );
}
