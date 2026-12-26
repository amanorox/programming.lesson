import { describe, expect, it } from 'vitest';
import { MISSIONS, getMission } from '../src/missions';
import { GeometricFloorSampler } from '../src/engine/floorSampler';
import { SimulationEngine, drainMicrotasks, computeStars, type ClearResult } from '../src/engine/runner';
import { rayAabb, computeDistance } from '../src/engine/sensors';
import { stepPhysics } from '../src/engine/physics';
import type { MissionConfig } from '../src/types/mission';
import type { RobotState } from '../src/types/robot';

async function simulate(mission: MissionConfig, code: string, maxSeconds = 90, speed?: 'slow' | 'fast') {
  let cleared: ClearResult | null = null;
  let message: string | undefined;
  const engine = new SimulationEngine(
    mission,
    {
      onClear: (r) => (cleared = r),
      onStatus: (_s, m) => (message = m ?? message),
    },
    (m) => new GeometricFloorSampler(m),
  );
  const prefix = speed ? `await api.setSpeed("${speed}", "s");\n` : '';
  const done = engine.run(prefix + code, 3);
  for (let i = 0; i < maxSeconds * 60 && engine.status === 'running'; i++) {
    engine.step();
    await drainMicrotasks();
  }
  if (engine.status === 'running') engine.stop();
  await done;
  return { engine, cleared: cleared as ClearResult | null, message };
}

const m = (id: string) => getMission(id)!;

const LINE_TRACE = `while (true) {
  await api.yield("f");
  if ((api.getColor() === "black")) {
    await api.startCurve("right", "r");
  } else {
    await api.startCurve("left", "l");
  }
}`;

const SOLUTIONS: Record<string, string> = {
  step1_01: `await api.moveRotations("forward", 3, "a");`,
  step1_02: `await api.moveRotations("forward", 3, "a");
await api.turnAngle("left", 90, "b");
await api.moveRotations("forward", 2, "c");`,
  step1_03: `await api.turnAngle("left", 45, "a");
await api.moveRotations("forward", 3, "b");`,
  step2_01: `await api.startMove("forward", "a");
await api.waitUntil(() => ((api.getDistance() < 10)), "b");
await api.stopMove("c");`,
  step2_02: `await api.startMove("forward", "a");
await api.waitUntil(() => ((api.getColor() === "red")), "b");
await api.stopMove("c");`,
  step2_03: `await api.startMove("forward", "a");
await api.waitUntil(() => ((api.isTouchPressed())), "b");
await api.moveRotations("backward", 2, "c");`,
  step3_01: `for (let count = 0; count < 4; count++) {
  await api.yield("r");
  await api.moveRotations("forward", 2, "a");
  await api.turnAngle("left", 90, "b");
}`,
  step3_02: `while (true) {
  await api.yield("f");
  await api.startMove("forward", "a");
  if ((api.getColor() === "red")) {
    await api.turnAngle("right", 90, "b");
  }
  if ((api.getColor() === "blue")) {
    await api.turnAngle("left", 90, "c");
  }
}`,
  step4_01: LINE_TRACE,
  step4_02: LINE_TRACE,
};

describe('missions', () => {
  it('has 10 curriculum missions with unique ids', () => {
    expect(MISSIONS).toHaveLength(10);
    expect(new Set(MISSIONS.map((x) => x.id)).size).toBe(10);
  });

  for (const mission of MISSIONS) {
    it(`${mission.id} can be cleared by the intended program`, async () => {
      const { cleared, engine, message } = await simulate(mission, SOLUTIONS[mission.id]);
      expect(cleared, `${mission.id}: status=${engine.status} ${message ?? ''} robot=(${engine.robot.x.toFixed(1)}, ${engine.robot.y.toFixed(1)})`).not.toBeNull();
    });
  }

  // Sじコースは「はやい」だと曲がりきれない（ヒントで「ゆっくり」を促す）想定
  const speedCases: Array<[string, 'slow' | 'fast']> = [
    ['step3_02', 'slow'],
    ['step3_02', 'fast'],
    ['step4_01', 'slow'],
    ['step4_01', 'fast'],
    ['step4_02', 'slow'],
  ];
  for (const [id, speed] of speedCases) {
    {
      it(`${id} also clears at ${speed} speed`, async () => {
        const { cleared } = await simulate(m(id), SOLUTIONS[id], 90, speed);
        expect(cleared).not.toBeNull();
      });
    }
  }

  it('does not clear when stopping short of the goal', async () => {
    const { cleared, engine } = await simulate(m('step1_01'), `await api.moveRotations("forward", 2, "a");`);
    expect(cleared).toBeNull();
    expect(engine.status).toBe('finished');
    expect(engine.robot.x).toBeCloseTo(300, 5);
  });

  it('requires checkpoints on the square course', async () => {
    const { cleared } = await simulate(
      m('step3_01'),
      `await api.moveRotations("forward", 1, "a");
await api.moveRotations("backward", 1, "b");`,
    );
    expect(cleared).toBeNull();
  });

  it('does not clear requireStop goals while driving through', async () => {
    // かべに当たるまで進むだけ → ゴールを通過しても止まらないのでクリアしない
    const { cleared } = await simulate(
      m('step2_03'),
      `await api.startMove("forward", "a");
await api.waitUntil(() => api.isTouchPressed(), "b");`,
    );
    expect(cleared).toBeNull();
  });
});

describe('engine', () => {
  it('turns snap to exact angles', async () => {
    const { engine } = await simulate(m('step1_01'), `await api.turnAngle("right", 37, "a"); await api.turnAngle("left", 127, "b");`);
    expect(engine.robot.angle).toBeCloseTo(270, 6);
  });

  it('stop cancels a forever loop', async () => {
    const engine = new SimulationEngine(m('step1_01'), {}, (x) => new GeometricFloorSampler(x));
    const done = engine.run(`while (true) { await api.yield("a"); }`, 1);
    for (let i = 0; i < 10; i++) {
      engine.step();
      await drainMicrotasks();
    }
    engine.stop();
    await done;
    expect(engine.status).toBe('stopped');
  });

  it('reports runtime errors', async () => {
    const { engine } = await simulate(m('step1_01'), `throw new Error("boom");`);
    expect(engine.status).toBe('error');
  });

  it('computes stars from block counts', () => {
    expect(computeStars(3, 3)).toBe(3);
    expect(computeStars(6, 3)).toBe(2);
    expect(computeStars(7, 3)).toBe(1);
  });
});

describe('physics & sensors', () => {
  const robot = (x: number, y: number, angle: number, v = 0): RobotState => ({
    x,
    y,
    angle,
    speedLevel: 'normal',
    linearVelocity: v,
    angularVelocity: 0,
    trail: [],
  });

  it('slab raycast hits the near face', () => {
    expect(rayAabb(0, 50, 1, 0, { x: 100, y: 0, width: 10, height: 100 })).toBeCloseTo(100);
    expect(rayAabb(0, 150, 1, 0, { x: 100, y: 0, width: 10, height: 100 })).toBeNull();
    expect(rayAabb(105, 50, 1, 0, { x: 100, y: 0, width: 10, height: 100 })).toBe(0);
  });

  it('distance sensor measures from the robot front, capped at 100cm', () => {
    const r = robot(100, 200, 0);
    expect(computeDistance(r, [{ x: 330, y: 0, width: 10, height: 400 }]).distanceCm).toBeCloseTo(20);
    expect(computeDistance(r, []).distanceCm).toBe(47);
    expect(computeDistance(robot(30, 30, 0), []).distanceCm).toBe(54);
    const far = computeDistance(robot(30, 200, 0), [{ x: 1000, y: 0, width: 1, height: 1 }]);
    expect(far.distanceCm).toBeLessThanOrEqual(100);
  });

  it('pushes the robot out of walls and slides along them when hitting diagonally', () => {
    const walls = [{ x: 300, y: 0, width: 50, height: 400 }];
    const r = robot(260, 200, 45, 200);
    for (let i = 0; i < 30; i++) stepPhysics(r, walls, 1 / 60);
    expect(r.x).toBeCloseTo(270, 5); // 壁から半径ぶん離れている
    expect(r.y).toBeGreaterThan(240); // 壁に沿って下へ滑っている
  });

  it('touch is only pressed by front contacts', () => {
    const walls = [{ x: 300, y: 0, width: 50, height: 400 }];
    const front = robot(269, 200, 0, 100);
    expect(stepPhysics(front, walls, 1 / 60).touch).toBe(true);
    const side = robot(265, 200, 90, 0);
    expect(stepPhysics(side, walls, 1 / 60).touch).toBe(false);
    const back = robot(265, 200, 180, 0);
    expect(stepPhysics(back, walls, 1 / 60).touch).toBe(false);
  });

  it('color sampler sees zones and lines', () => {
    const s = new GeometricFloorSampler(m('step2_02'));
    expect(s.sample(420, 200)).toBe('red');
    expect(s.sample(240, 200)).toBe('blue');
    expect(s.sample(100, 100)).toBe('white');
    const l = new GeometricFloorSampler(m('step4_01'));
    expect(l.sample(100, 330)).toBe('black');
  });
});
