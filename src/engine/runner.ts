/**
 * 非同期実行エンジン・固定タイムステップループ・中断制御 (SPEC §6)
 *
 * Blockly から生成された async JavaScript と固定タイムステップの物理ループを連携させる。
 * - すべての api.* は実行前に中断チェックを行い、停止時は ExecutionCancelledError で安全に抜ける。
 * - 物理は requestAnimationFrame 内でアキュムレータ方式により FIXED_DT ごとに進める。
 * - 各物理ステップの直後にマイクロタスクを掃き出し、プログラムの続き（次の命令）が
 *   次の物理ステップより前に必ず反映されるようにする（フレームレートに依存しない決定的な挙動）。
 */
import type { MissionConfig } from '../types/mission';
import type {
  Direction,
  RobotState,
  SensorReadings,
  SpeedLevel,
  TurnDirection,
} from '../types/robot';
import {
  CURVE_ANGULAR_DEG_PER_SEC,
  CURVE_LINEAR_RATIO,
  FIXED_DT,
  MAX_STEPS_PER_FRAME,
  PX_PER_ROTATION,
  SPEED_PRESETS,
} from './constants';
import { createFloorSampler, type ColorSampler } from './floorSampler';
import { normalizeAngle, stepPhysics } from './physics';
import { updateSensors } from './sensors';

export class ExecutionCancelledError extends Error {
  constructor() {
    super('execution cancelled');
    this.name = 'ExecutionCancelledError';
  }
}

export type RunStatus = 'idle' | 'running' | 'stopped' | 'finished' | 'cleared' | 'error';

export interface ClearResult {
  missionId: string;
  blocks: number;
  stars: 1 | 2 | 3;
}

export interface EngineHooks {
  onHighlight?: (blockId: string | null) => void;
  onStatus?: (status: RunStatus, message?: string) => void;
  onClear?: (result: ClearResult) => void;
  onBump?: () => void;
  onMotor?: (moving: boolean) => void;
}

/** 生成コードから呼ばれるロボットAPI */
export interface RobotApi {
  moveRotations(dir: Direction, rot: number, id?: string): Promise<void>;
  turnAngle(dir: TurnDirection, deg: number, id?: string): Promise<void>;
  startMove(dir: Direction, id?: string): Promise<void>;
  startCurve(dir: TurnDirection, id?: string): Promise<void>;
  stopMove(id?: string): Promise<void>;
  setSpeed(level: SpeedLevel, id?: string): Promise<void>;
  waitSeconds(sec: number, id?: string): Promise<void>;
  waitUntil(predicate: () => boolean, id?: string): Promise<void>;
  yield(id?: string): Promise<void>;
  getDistance(): number;
  getColor(): string;
  isTouchPressed(): boolean;
}

type Motor =
  | { kind: 'idle' }
  | { kind: 'continuous'; sign: 1 | -1 }
  | { kind: 'curve'; turnSign: 1 | -1 }
  | {
      kind: 'move';
      sign: 1 | -1;
      targetPx: number;
      movedPx: number;
      elapsed: number;
      timeout: number;
      resolve: () => void;
      reject: (e: unknown) => void;
    }
  | {
      kind: 'turn';
      sign: 1 | -1;
      targetDeg: number;
      turnedDeg: number;
      startAngle: number;
      resolve: () => void;
      reject: (e: unknown) => void;
    };

type Waiter =
  | { kind: 'yield'; resolve: () => void; reject: (e: unknown) => void }
  | { kind: 'time'; remaining: number; resolve: () => void; reject: (e: unknown) => void }
  | {
      kind: 'until';
      predicate: () => boolean;
      resolve: () => void;
      reject: (e: unknown) => void;
    };

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type WaiterSpec = DistributiveOmit<Waiter, 'resolve' | 'reject'>;

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
  ...args: string[]
) => (api: RobotApi) => Promise<void>;

/** プログラムの続きが次の物理ステップ前に走るよう、マイクロタスクを掃き出す */
export async function drainMicrotasks(rounds = 48) {
  for (let i = 0; i < rounds; i++) await Promise.resolve();
}

export function computeStars(blocks: number, par: number): 1 | 2 | 3 {
  if (blocks <= par) return 3;
  if (blocks <= par + 3) return 2;
  return 1;
}

export function createInitialRobot(mission: MissionConfig): RobotState {
  return {
    x: mission.start.x,
    y: mission.start.y,
    angle: normalizeAngle(mission.start.angle),
    speedLevel: 'normal',
    linearVelocity: 0,
    angularVelocity: 0,
    trail: [{ x: mission.start.x, y: mission.start.y }],
  };
}

export class SimulationEngine {
  mission: MissionConfig;
  robot: RobotState;
  sensors: SensorReadings;
  status: RunStatus = 'idle';
  /** 実行速度トグル（早送り倍率） */
  timeScale = 1;
  visitedCheckpoints: boolean[] = [];
  /** 描画用の経過時間（ゴールの点滅等） */
  clock = 0;

  private sampler: ColorSampler;
  private motor: Motor = { kind: 'idle' };
  private waiters: Waiter[] = [];
  private controller: AbortController | null = null;
  private blockCount = 0;
  private hasMoved = false;
  private wasCollided = false;
  private wasMoving = false;
  private rafId: number | null = null;
  private lastTime: number | null = null;
  private accumulator = 0;
  private frameBusy = false;
  private listeners = new Set<() => void>();
  private samplerFactory: (m: MissionConfig) => ColorSampler;

  constructor(
    mission: MissionConfig,
    public hooks: EngineHooks = {},
    samplerFactory: (m: MissionConfig) => ColorSampler = createFloorSampler,
  ) {
    this.samplerFactory = samplerFactory;
    this.mission = mission;
    this.sampler = samplerFactory(mission);
    this.robot = createInitialRobot(mission);
    this.sensors = updateSensors(this.robot, mission.walls, this.sampler);
    this.visitedCheckpoints = (mission.checkpoints ?? []).map(() => false);
  }

  // ------------------------------------------------------------------
  // ライフサイクル
  // ------------------------------------------------------------------

  /** ミッションを読み込み（床Canvasを作り直し）、初期位置へリセットする */
  setMission(mission: MissionConfig) {
    this.cancelProgram();
    this.mission = mission;
    this.sampler = this.samplerFactory(mission);
    this.reset();
  }

  /** ロボットと軌跡を初期位置へ戻す */
  reset() {
    this.cancelProgram();
    this.robot = createInitialRobot(this.mission);
    this.motor = { kind: 'idle' };
    this.hasMoved = false;
    this.wasCollided = false;
    this.visitedCheckpoints = (this.mission.checkpoints ?? []).map(() => false);
    this.sensors = updateSensors(this.robot, this.mission.walls, this.sampler);
    this.setMoving(false);
    this.setStatus('idle');
    this.emit();
  }

  start() {
    if (this.rafId !== null || typeof requestAnimationFrame === 'undefined') return;
    this.lastTime = null;
    this.rafId = requestAnimationFrame(this.frame);
  }

  dispose() {
    this.cancelProgram();
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.listeners.clear();
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit() {
    this.listeners.forEach((fn) => fn());
  }

  private setStatus(status: RunStatus, message?: string) {
    this.status = status;
    this.hooks.onStatus?.(status, message);
  }

  private setMoving(moving: boolean) {
    if (moving !== this.wasMoving) {
      this.wasMoving = moving;
      this.hooks.onMotor?.(moving);
    }
  }

  private frame = async (now: number) => {
    if (this.frameBusy) return;
    this.frameBusy = true;
    try {
      if (this.lastTime === null) this.lastTime = now;
      const elapsed = Math.min(0.25, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.clock += elapsed;
      if (this.status === 'running') {
        this.accumulator += elapsed * this.timeScale;
        let steps = 0;
        while (this.accumulator >= FIXED_DT && steps < MAX_STEPS_PER_FRAME) {
          this.accumulator -= FIXED_DT;
          steps++;
          this.step();
          await drainMicrotasks();
          if (this.status !== 'running') break;
        }
        if (steps >= MAX_STEPS_PER_FRAME) this.accumulator = 0;
      } else {
        this.accumulator = 0;
      }
      this.emit();
    } finally {
      this.frameBusy = false;
      if (this.rafId !== null) this.rafId = requestAnimationFrame(this.frame);
    }
  };

  // ------------------------------------------------------------------
  // プログラム実行
  // ------------------------------------------------------------------

  /**
   * 生成済みコードを実行する。ロボットは初期位置へリセットされる。
   * @param code event_start 配下から生成した async JavaScript 本体
   * @param blockCount 星評価に使う使用ブロック数
   */
  run(code: string, blockCount: number): Promise<void> {
    this.reset();
    this.blockCount = blockCount;
    const controller = new AbortController();
    this.controller = controller;
    this.setStatus('running');
    this.accumulator = 0;

    let fn: (api: RobotApi) => Promise<void>;
    try {
      fn = new AsyncFunction('api', code);
    } catch (e) {
      this.controller = null;
      this.setStatus('error', `プログラムを よみこめなかったよ (${(e as Error).message})`);
      return Promise.resolve();
    }

    const api = this.createApi(controller.signal);
    return fn(api).then(
      () => {
        if (controller.signal.aborted) return;
        this.onProgramFinished();
      },
      (e: unknown) => {
        if (e instanceof ExecutionCancelledError || controller.signal.aborted) return;
        this.cancelProgram();
        this.setStatus('error', `エラーが おきたよ: ${(e as Error)?.message ?? e}`);
      },
    );
  }

  /** 「とめる」: プログラムを止め、ロボットはその場で停止する */
  stop() {
    if (this.status !== 'running') return;
    this.cancelProgram();
    this.setStatus('stopped');
    this.emit();
  }

  /** 実行中プログラムを中断し、待機中のPromiseをすべて ExecutionCancelledError で失敗させる */
  private cancelProgram() {
    if (this.controller) {
      this.controller.abort();
      this.controller = null;
    }
    const err = new ExecutionCancelledError();
    const m = this.motor;
    if (m.kind === 'move' || m.kind === 'turn') m.reject(err);
    this.motor = { kind: 'idle' };
    this.robot.linearVelocity = 0;
    this.robot.angularVelocity = 0;
    const ws = this.waiters;
    this.waiters = [];
    ws.forEach((w) => w.reject(err));
    this.setMoving(false);
    this.hooks.onHighlight?.(null);
  }

  private onProgramFinished() {
    // プログラム終了時はモーターを止める
    this.cancelProgram();
    if (this.isInGoal() && this.hasMoved) {
      this.handleClear();
    } else {
      this.setStatus('finished', 'ゴールに とどかなかったね。もういちど やってみよう！');
    }
    this.emit();
  }

  private handleClear() {
    this.cancelProgram();
    const stars = computeStars(this.blockCount, this.mission.parBlocks);
    this.setStatus('cleared');
    this.hooks.onClear?.({ missionId: this.mission.id, blocks: this.blockCount, stars });
  }

  private createApi(signal: AbortSignal): RobotApi {
    const check = () => {
      if (signal.aborted) throw new ExecutionCancelledError();
    };
    const highlight = (id?: string) => {
      if (id) this.hooks.onHighlight?.(id);
    };
    const preset = () => SPEED_PRESETS[this.robot.speedLevel];
    const waitFor = (w: WaiterSpec) =>
      new Promise<void>((resolve, reject) => {
        this.waiters.push({ ...w, resolve, reject } as Waiter);
      });
    const toNumber = (v: unknown, fallback: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : fallback;
    };

    return {
      moveRotations: async (dir, rot, id) => {
        check();
        highlight(id);
        const rotations = toNumber(rot, 0);
        if (rotations <= 0) return waitFor({ kind: 'yield' });
        const targetPx = rotations * PX_PER_ROTATION;
        await new Promise<void>((resolve, reject) => {
          this.motor = {
            kind: 'move',
            sign: dir === 'backward' ? -1 : 1,
            targetPx,
            movedPx: 0,
            elapsed: 0,
            // 壁に押し付けられ続けても必ず終わるよう、安全のためのタイムアウト
            timeout: (targetPx / preset().linear) * 2 + 2,
            resolve,
            reject,
          };
        });
        check();
      },
      turnAngle: async (dir, deg, id) => {
        check();
        highlight(id);
        const target = Math.abs(toNumber(deg, 0));
        if (target <= 0) return waitFor({ kind: 'yield' });
        await new Promise<void>((resolve, reject) => {
          this.motor = {
            kind: 'turn',
            sign: dir === 'left' ? -1 : 1,
            targetDeg: target,
            turnedDeg: 0,
            startAngle: this.robot.angle,
            resolve,
            reject,
          };
        });
        check();
      },
      startMove: async (dir, id) => {
        check();
        highlight(id);
        this.motor = { kind: 'continuous', sign: dir === 'backward' ? -1 : 1 };
      },
      startCurve: async (dir, id) => {
        check();
        highlight(id);
        this.motor = { kind: 'curve', turnSign: dir === 'left' ? -1 : 1 };
      },
      stopMove: async (id) => {
        check();
        highlight(id);
        this.motor = { kind: 'idle' };
        this.robot.linearVelocity = 0;
        this.robot.angularVelocity = 0;
      },
      setSpeed: async (level, id) => {
        check();
        highlight(id);
        if (level in SPEED_PRESETS) this.robot.speedLevel = level;
      },
      waitSeconds: async (sec, id) => {
        check();
        highlight(id);
        await waitFor({ kind: 'time', remaining: Math.max(0, toNumber(sec, 0)) });
        check();
      },
      waitUntil: async (predicate, id) => {
        check();
        highlight(id);
        await waitFor({ kind: 'until', predicate });
        check();
      },
      yield: async (id) => {
        check();
        highlight(id);
        await waitFor({ kind: 'yield' });
        check();
      },
      getDistance: () => {
        check();
        return this.sensors.distanceCm;
      },
      getColor: () => {
        check();
        return this.sensors.color;
      },
      isTouchPressed: () => {
        check();
        return this.sensors.touch;
      },
    };
  }

  // ------------------------------------------------------------------
  // 物理ステップ
  // ------------------------------------------------------------------

  /** FIXED_DT 1ステップ分を進める（テストからも直接呼べる） */
  step() {
    const r = this.robot;
    const preset = SPEED_PRESETS[r.speedLevel];
    const m = this.motor;

    // 1. モーター状態 → 速度
    switch (m.kind) {
      case 'idle':
        r.linearVelocity = 0;
        r.angularVelocity = 0;
        break;
      case 'continuous':
        r.linearVelocity = m.sign * preset.linear;
        r.angularVelocity = 0;
        break;
      case 'curve':
        r.linearVelocity = preset.linear * CURVE_LINEAR_RATIO;
        r.angularVelocity = m.turnSign * CURVE_ANGULAR_DEG_PER_SEC;
        break;
      case 'move': {
        const remaining = m.targetPx - m.movedPx;
        r.linearVelocity = m.sign * Math.min(preset.linear, remaining / FIXED_DT);
        r.angularVelocity = 0;
        break;
      }
      case 'turn': {
        const remaining = m.targetDeg - m.turnedDeg;
        r.linearVelocity = 0;
        r.angularVelocity = m.sign * Math.min(preset.angular, remaining / FIXED_DT);
        break;
      }
    }
    const moving = r.linearVelocity !== 0 || r.angularVelocity !== 0;
    if (moving) this.hasMoved = true;
    this.setMoving(moving);

    // 2. 物理
    const res = stepPhysics(r, this.mission.walls, FIXED_DT);
    if (res.collided && !this.wasCollided) this.hooks.onBump?.();
    this.wasCollided = res.collided;

    // 3. 有限アクションの進捗
    if (m.kind === 'move' && this.motor === m) {
      m.movedPx += Math.abs(r.linearVelocity) * FIXED_DT;
      m.elapsed += FIXED_DT;
      if (m.movedPx >= m.targetPx - 1e-6 || m.elapsed >= m.timeout) {
        this.motor = { kind: 'idle' };
        r.linearVelocity = 0;
        m.resolve();
      }
    } else if (m.kind === 'turn' && this.motor === m) {
      m.turnedDeg += Math.abs(r.angularVelocity) * FIXED_DT;
      if (m.turnedDeg >= m.targetDeg - 1e-6) {
        // 到達時に正確な角度へスナップ
        r.angle = normalizeAngle(m.startAngle + m.sign * m.targetDeg);
        this.motor = { kind: 'idle' };
        r.angularVelocity = 0;
        m.resolve();
      }
    }

    // 4. センサー
    this.sensors = updateSensors(r, this.mission.walls, this.sampler, res.touch);

    // 5. ゴール判定
    this.updateCheckpoints();
    if (this.status === 'running' && this.hasMoved && this.isInGoal()) {
      const stopped = r.linearVelocity === 0 && r.angularVelocity === 0;
      if (!this.mission.goal.requireStop || stopped) {
        this.handleClear();
        return;
      }
    }

    // 6. 待機中の命令
    const ws = this.waiters;
    this.waiters = [];
    for (const w of ws) {
      if (w.kind === 'yield') {
        w.resolve();
      } else if (w.kind === 'time') {
        w.remaining -= FIXED_DT;
        if (w.remaining <= 1e-9) w.resolve();
        else this.waiters.push(w);
      } else {
        let ok = false;
        try {
          ok = !!w.predicate();
        } catch (e) {
          w.reject(e);
          continue;
        }
        if (ok) w.resolve();
        else this.waiters.push(w);
      }
    }
  }

  private updateCheckpoints() {
    const cps = this.mission.checkpoints ?? [];
    cps.forEach((cp, i) => {
      if (!this.visitedCheckpoints[i] && Math.hypot(this.robot.x - cp.x, this.robot.y - cp.y) <= cp.radius) {
        this.visitedCheckpoints[i] = true;
      }
    });
  }

  private isInGoal() {
    const g = this.mission.goal;
    const inside = Math.hypot(this.robot.x - g.x, this.robot.y - g.y) <= g.radius;
    return inside && this.visitedCheckpoints.every(Boolean);
  }
}
