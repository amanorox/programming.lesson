import { describe, expect, it } from 'vitest';
import * as Blockly from 'blockly/core';
import { defineBlocks } from '../src/blockly/blocks';
import { generateProgram } from '../src/blockly/generator';
import { buildToolbox } from '../src/blockly/toolbox';
import { getMission } from '../src/missions';
import { GeometricFloorSampler } from '../src/engine/floorSampler';
import { SimulationEngine, drainMicrotasks } from '../src/engine/runner';

defineBlocks();

type BlockJson = { type: string; fields?: Record<string, unknown>; inputs?: Record<string, { block: BlockJson }>; next?: { block: BlockJson } };

/** ブロックの配列を next で連結する */
const chain = (...blocks: BlockJson[]): BlockJson => {
  for (let i = blocks.length - 2; i >= 0; i--) blocks[i].next = { block: blocks[i + 1] };
  return blocks[0];
};

function workspaceWith(program: BlockJson[], extraTop: BlockJson[] = []) {
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load(
    {
      blocks: {
        languageVersion: 0,
        blocks: [{ type: 'event_start', x: 0, y: 0, next: program.length ? { block: chain(...program) } : undefined }, ...extraTop],
      },
    },
    ws,
  );
  return ws;
}

async function runOn(missionId: string, code: string, blocks: number) {
  let stars = 0;
  const engine = new SimulationEngine(getMission(missionId)!, { onClear: (r) => (stars = r.stars) }, (m) => new GeometricFloorSampler(m));
  const done = engine.run(code, blocks);
  for (let i = 0; i < 60 * 60 && engine.status === 'running'; i++) {
    engine.step();
    await drainMicrotasks();
  }
  engine.stop();
  await done;
  return { engine, stars };
}

describe('blockly generator', () => {
  it('generates awaited api calls only for blocks under event_start', () => {
    const ws = workspaceWith(
      [{ type: 'move_rotations', fields: { DIR: 'forward', ROT: 3 } }],
      [{ type: 'move_stop' }], // つながっていないブロックは実行されない
    );
    const p = generateProgram(ws)!;
    expect(p.code).toContain('await api.moveRotations("forward", 3,');
    expect(p.code).not.toContain('stopMove');
    expect(p.blockCount).toBe(1);
  });

  it('returns null without a start block', () => {
    const ws = new Blockly.Workspace();
    expect(generateProgram(ws)).toBeNull();
  });

  it('nested repeat loops use distinct variables and yield each iteration', () => {
    const inner: BlockJson = { type: 'control_repeat', fields: { TIMES: 2 }, inputs: { DO: { block: { type: 'move_stop' } } } };
    const outer: BlockJson = { type: 'control_repeat', fields: { TIMES: 3 }, inputs: { DO: { block: inner } } };
    const p = generateProgram(workspaceWith([outer]))!;
    expect(p.code.match(/await api\.yield/g)).toHaveLength(2);
    const vars = [...p.code.matchAll(/for \(let (\w+)/g)].map((m) => m[1]);
    expect(new Set(vars).size).toBe(2);
    expect(() => new Function(`return async (api) => {${p.code}}`)).not.toThrow();
  });

  it('empty conditions default to false', () => {
    const p = generateProgram(workspaceWith([{ type: 'control_if', inputs: { DO: { block: { type: 'move_stop' } } } }]))!;
    expect(p.code).toContain('if (false)');
  });

  it('square course program built from blocks clears with 3 stars', async () => {
    const body = chain(
      { type: 'move_rotations', fields: { DIR: 'forward', ROT: 2 } },
      { type: 'turn_angle', fields: { DIR: 'left', DEG: 90 } },
    );
    const p = generateProgram(workspaceWith([{ type: 'control_repeat', fields: { TIMES: 4 }, inputs: { DO: { block: body } } }]))!;
    expect(p.blockCount).toBe(3);
    const { stars } = await runOn('step3_01', p.code, p.blockCount);
    expect(stars).toBe(3);
  });

  it('line trace program built from blocks clears the S course', async () => {
    const ifElse: BlockJson = {
      type: 'control_if_else',
      inputs: {
        COND: { block: { type: 'sensor_color_is', fields: { COLOR: 'black' } } },
        DO: { block: { type: 'move_curve', fields: { DIR: 'right' } } },
        ELSE: { block: { type: 'move_curve', fields: { DIR: 'left' } } },
      },
    };
    const p = generateProgram(workspaceWith([{ type: 'control_forever', inputs: { DO: { block: ifElse } } }]))!;
    expect(p.blockCount).toBe(5);
    const { stars } = await runOn('step4_02', p.code, p.blockCount);
    expect(stars).toBe(3);
  });

  it('toolbox only contains allowed blocks and hides empty categories', () => {
    const tb = buildToolbox(['event_start', 'move_rotations']) as { contents: Array<{ name: string; contents: unknown[] }> };
    expect(tb.contents.map((c) => c.name)).toEqual(['イベント', 'うごき']);
    expect(tb.contents[1].contents).toHaveLength(1);
  });
});
