/**
 * ミッションごとの allowedBlocks に応じた動的ツールボックス生成 (SPEC §5.1)
 */
import type * as Blockly from 'blockly/core';
import { CATEGORIES } from './categories';

export function buildToolbox(allowedBlocks: string[]): Blockly.utils.toolbox.ToolboxDefinition {
  const allowed = new Set(allowedBlocks);
  const contents = CATEGORIES.map((cat) => ({
    kind: 'category',
    name: cat.name,
    colour: cat.colour,
    contents: cat.blocks.filter((t) => allowed.has(t)).map((type) => ({ kind: 'block', type })),
  })).filter((c) => c.contents.length > 0);
  return { kind: 'categoryToolbox', contents };
}
