/**
 * カスタムブロック定義 (SPEC §5)
 */
import * as Blockly from 'blockly/core';
import { registerAnglePicker } from './fields/FieldAnglePicker';

export { CATEGORIES, ALL_BLOCK_TYPES } from './categories';

const DIR_OPTIONS = [
  ['まえに', 'forward'],
  ['うしろに', 'backward'],
];
const TURN_OPTIONS = [
  ['みぎに', 'right'],
  ['ひだりに', 'left'],
];

const BLOCK_DEFS = [
  // ---- イベント ----
  {
    type: 'event_start',
    message0: '🚩 スタートが おされたとき',
    nextStatement: null,
    style: 'event_blocks',
    tooltip: 'スタートボタンを おすと、この したに つながった ブロックが うごくよ',
  },

  // ---- うごき ----
  {
    type: 'move_rotations',
    message0: '%1 %2 かいてん すすむ',
    args0: [
      { type: 'field_dropdown', name: 'DIR', options: DIR_OPTIONS },
      { type: 'field_number', name: 'ROT', value: 1, min: 0.1, max: 50, precision: 0.1 },
    ],
    previousStatement: null,
    nextStatement: null,
    style: 'motion_blocks',
    tooltip: 'タイヤ 1かいてん = 10cm すすむよ',
  },
  {
    type: 'turn_angle',
    message0: '%1 %2 ど まわる',
    args0: [
      { type: 'field_dropdown', name: 'DIR', options: TURN_OPTIONS },
      { type: 'field_angle_picker', name: 'DEG', value: 90, min: 0, max: 360, precision: 1 },
    ],
    previousStatement: null,
    nextStatement: null,
    style: 'motion_blocks',
    tooltip: 'その ばで くるっと まわるよ。かずを おすと ぶんどきが でるよ',
  },
  {
    type: 'move_continuous',
    message0: '%1 ずっと すすむ',
    args0: [{ type: 'field_dropdown', name: 'DIR', options: DIR_OPTIONS }],
    previousStatement: null,
    nextStatement: null,
    style: 'motion_blocks',
    tooltip: '「うごきを とめる」まで すすみつづけるよ',
  },
  {
    type: 'move_curve',
    message0: 'ゆるく %1 に まがりながら すすむ',
    args0: [
      {
        type: 'field_dropdown',
        name: 'DIR',
        options: [
          ['みぎ', 'right'],
          ['ひだり', 'left'],
        ],
      },
    ],
    previousStatement: null,
    nextStatement: null,
    style: 'motion_blocks',
    tooltip: 'すこし ずつ まがりながら すすみつづけるよ（ライントレースに つかおう）',
  },
  {
    type: 'move_stop',
    message0: 'うごきを とめる',
    previousStatement: null,
    nextStatement: null,
    style: 'motion_blocks',
    tooltip: 'ロボットを とめるよ',
  },
  {
    type: 'set_speed',
    message0: 'はやさを %1 にする',
    args0: [
      {
        type: 'field_dropdown',
        name: 'SPEED',
        options: [
          ['ふつう', 'normal'],
          ['ゆっくり', 'slow'],
          ['はやい', 'fast'],
        ],
      },
    ],
    previousStatement: null,
    nextStatement: null,
    style: 'motion_blocks',
    tooltip: 'ロボットの はやさを かえるよ',
  },

  // ---- せいぎょ ----
  {
    type: 'control_wait_seconds',
    message0: '%1 びょう まつ',
    args0: [{ type: 'field_number', name: 'SEC', value: 1, min: 0.1, max: 60, precision: 0.1 }],
    previousStatement: null,
    nextStatement: null,
    style: 'control_blocks',
    tooltip: 'しばらく まつよ',
  },
  {
    type: 'control_wait_until',
    message0: '%1 まで まつ',
    args0: [{ type: 'input_value', name: 'COND', check: 'Boolean' }],
    previousStatement: null,
    nextStatement: null,
    style: 'control_blocks',
    tooltip: 'じょうけんに なるまで まつよ',
  },
  {
    type: 'control_repeat',
    message0: '%1 かい くりかえす',
    args0: [{ type: 'field_number', name: 'TIMES', value: 3, min: 0, max: 100, precision: 1 }],
    message1: '%1',
    args1: [{ type: 'input_statement', name: 'DO' }],
    previousStatement: null,
    nextStatement: null,
    style: 'control_blocks',
    tooltip: 'なかの ブロックを なんかいも くりかえすよ',
  },
  {
    type: 'control_forever',
    message0: 'ずっと くりかえす',
    message1: '%1',
    args1: [{ type: 'input_statement', name: 'DO' }],
    previousStatement: null,
    style: 'control_blocks',
    tooltip: 'なかの ブロックを ずっと くりかえすよ',
  },
  {
    type: 'control_if',
    message0: 'もし %1 なら',
    args0: [{ type: 'input_value', name: 'COND', check: 'Boolean' }],
    message1: '%1',
    args1: [{ type: 'input_statement', name: 'DO' }],
    previousStatement: null,
    nextStatement: null,
    style: 'control_blocks',
    tooltip: 'じょうけんの ときだけ なかの ブロックを うごかすよ',
  },
  {
    type: 'control_if_else',
    message0: 'もし %1 なら',
    args0: [{ type: 'input_value', name: 'COND', check: 'Boolean' }],
    message1: '%1',
    args1: [{ type: 'input_statement', name: 'DO' }],
    message2: 'でなければ',
    message3: '%1',
    args3: [{ type: 'input_statement', name: 'ELSE' }],
    previousStatement: null,
    nextStatement: null,
    style: 'control_blocks',
    tooltip: 'じょうけんで やることを かえるよ',
  },
  {
    type: 'control_repeat_until',
    message0: '%1 まで くりかえす',
    args0: [{ type: 'input_value', name: 'COND', check: 'Boolean' }],
    message1: '%1',
    args1: [{ type: 'input_statement', name: 'DO' }],
    previousStatement: null,
    nextStatement: null,
    style: 'control_blocks',
    tooltip: 'じょうけんに なるまで くりかえすよ',
  },

  // ---- しらべる ----
  {
    type: 'sensor_distance_less',
    message0: 'きょりが %1 cm より ちかい',
    args0: [{ type: 'field_number', name: 'DIST', value: 10, min: 0, max: 100, precision: 1 }],
    output: 'Boolean',
    style: 'sensor_blocks',
    tooltip: 'きょりセンサーで まえの かべまでの きょりを しらべるよ',
  },
  {
    type: 'sensor_color_is',
    message0: 'いろが %1 である',
    args0: [
      {
        type: 'field_dropdown',
        name: 'COLOR',
        options: [
          ['🔴 あか', 'red'],
          ['🔵 あお', 'blue'],
          ['🟡 きいろ', 'yellow'],
          ['🟢 みどり', 'green'],
          ['⚫ くろ', 'black'],
          ['⚪ しろ', 'white'],
        ],
      },
    ],
    output: 'Boolean',
    style: 'sensor_blocks',
    tooltip: 'カラーセンサーで ゆかの いろを しらべるよ',
  },
  {
    type: 'sensor_touch_pressed',
    message0: 'タッチセンサーが おされている',
    output: 'Boolean',
    style: 'sensor_blocks',
    tooltip: 'まえの バンパーが なにかに あたっているか しらべるよ',
  },
];

let defined = false;
export function defineBlocks() {
  if (defined) return;
  defined = true;
  registerAnglePicker();
  Blockly.common.defineBlocks(Blockly.common.createBlockDefinitionsFromJsonArray(BLOCK_DEFS));
}
