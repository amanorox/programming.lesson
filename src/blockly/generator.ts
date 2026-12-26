/**
 * JavaScriptコードジェネレーター（async API呼び出し生成） (SPEC §5.2, §6.1)
 */
import * as Blockly from 'blockly/core';
import { javascriptGenerator, Order } from 'blockly/javascript';

const q = (s: string) => JSON.stringify(s);
const num = (v: unknown, fallback = 0) => {
  const n = Number(v);
  return String(Number.isFinite(n) ? n : fallback);
};

let defined = false;
export function defineGenerators() {
  if (defined) return;
  defined = true;
  const g = javascriptGenerator;
  const cond = (block: Blockly.Block, name = 'COND') =>
    g.valueToCode(block, name, Order.NONE) || 'false';
  const body = (block: Blockly.Block, name: string) => g.statementToCode(block, name);

  g.forBlock['event_start'] = () => '';

  g.forBlock['move_rotations'] = (b) =>
    `await api.moveRotations(${q(b.getFieldValue('DIR'))}, ${num(b.getFieldValue('ROT'))}, ${q(b.id)});\n`;
  g.forBlock['turn_angle'] = (b) =>
    `await api.turnAngle(${q(b.getFieldValue('DIR'))}, ${num(b.getFieldValue('DEG'))}, ${q(b.id)});\n`;
  g.forBlock['move_continuous'] = (b) => `await api.startMove(${q(b.getFieldValue('DIR'))}, ${q(b.id)});\n`;
  g.forBlock['move_curve'] = (b) => `await api.startCurve(${q(b.getFieldValue('DIR'))}, ${q(b.id)});\n`;
  g.forBlock['move_stop'] = (b) => `await api.stopMove(${q(b.id)});\n`;
  g.forBlock['set_speed'] = (b) => `await api.setSpeed(${q(b.getFieldValue('SPEED'))}, ${q(b.id)});\n`;

  g.forBlock['control_wait_seconds'] = (b) =>
    `await api.waitSeconds(${num(b.getFieldValue('SEC'))}, ${q(b.id)});\n`;
  g.forBlock['control_wait_until'] = (b) => `await api.waitUntil(() => (${cond(b)}), ${q(b.id)});\n`;
  g.forBlock['control_repeat'] = (b) => {
    const times = num(b.getFieldValue('TIMES'));
    // ネストしても衝突しないよう、ループ変数はブロックごとに一意な名前にする
    const v = g.nameDB_!.getDistinctName('count', Blockly.Names.NameType.VARIABLE);
    return `for (let ${v} = 0; ${v} < ${times}; ${v}++) {\n  await api.yield(${q(b.id)});\n${body(b, 'DO')}}\n`;
  };
  g.forBlock['control_forever'] = (b) =>
    `while (true) {\n  await api.yield(${q(b.id)});\n${body(b, 'DO')}}\n`;
  g.forBlock['control_if'] = (b) => `if (${cond(b)}) {\n${body(b, 'DO')}}\n`;
  g.forBlock['control_if_else'] = (b) =>
    `if (${cond(b)}) {\n${body(b, 'DO')}} else {\n${body(b, 'ELSE')}}\n`;
  g.forBlock['control_repeat_until'] = (b) =>
    `while (!(${cond(b)})) {\n  await api.yield(${q(b.id)});\n${body(b, 'DO')}}\n`;

  g.forBlock['sensor_distance_less'] = (b) => [
    `(api.getDistance() < ${num(b.getFieldValue('DIST'))})`,
    Order.ATOMIC,
  ];
  g.forBlock['sensor_color_is'] = (b) => [`(api.getColor() === ${q(b.getFieldValue('COLOR'))})`, Order.ATOMIC];
  g.forBlock['sensor_touch_pressed'] = () => ['(api.isTouchPressed())', Order.ATOMIC];
}

export function findStartBlock(workspace: Blockly.Workspace): Blockly.Block | null {
  return workspace.getTopBlocks(false).find((b) => b.type === 'event_start' && b.isEnabled()) ?? null;
}

/** スタートブロック配下で使われているブロック数（スタート自身・シャドウは除く） */
export function countProgramBlocks(start: Blockly.Block): number {
  return start.getDescendants(false).filter((b) => !b.isShadow() && b.type !== 'event_start' && b.isEnabled())
    .length;
}

/**
 * event_start に接続されたコードだけを生成する。
 * スタートブロックが無い場合は null。
 */
export function generateProgram(workspace: Blockly.Workspace): { code: string; blockCount: number } | null {
  const start = findStartBlock(workspace);
  if (!start) return null;
  defineGenerators();
  javascriptGenerator.init(workspace);
  const raw = javascriptGenerator.blockToCode(start);
  const code = typeof raw === 'string' ? raw : raw[0];
  return { code, blockCount: countProgramBlocks(start) };
}
