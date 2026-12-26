/** ブロックのカテゴリ構成 (SPEC §5.1)。Blockly に依存しないので、どこからでも読み込める */

export const CATEGORIES = [
  {
    id: 'event',
    name: 'イベント',
    colour: '#FFBF00',
    style: 'event_blocks',
    blocks: ['event_start'],
  },
  {
    id: 'motion',
    name: 'うごき',
    colour: '#FF6680',
    style: 'motion_blocks',
    blocks: ['move_rotations', 'turn_angle', 'move_continuous', 'move_curve', 'move_stop', 'set_speed'],
  },
  {
    id: 'control',
    name: 'せいぎょ',
    colour: '#FFAB19',
    style: 'control_blocks',
    blocks: [
      'control_wait_seconds',
      'control_wait_until',
      'control_repeat',
      'control_forever',
      'control_if',
      'control_if_else',
      'control_repeat_until',
    ],
  },
  {
    id: 'sensor',
    name: 'しらべる',
    colour: '#5CB1D6',
    style: 'sensor_blocks',
    blocks: ['sensor_distance_less', 'sensor_color_is', 'sensor_touch_pressed'],
  },
] as const;

export const ALL_BLOCK_TYPES: string[] = CATEGORIES.flatMap((c) => [...c.blocks]);
