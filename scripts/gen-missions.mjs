// ミッションJSONの生成スクリプト（円弧ラインの点列を計算するため）
// 実行: node scripts/gen-missions.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'missions', 'data');
mkdirSync(out, { recursive: true });

const r1 = (v) => Math.round(v * 10) / 10;

/** 円弧ライン: 現在位置・向きから radius で sweepDeg 曲がる（正=右回り/負=左回り） */
function arcPoints(pos, headingDeg, radius, sweepDeg, stepDeg = 6) {
  const pts = [];
  const sign = Math.sign(sweepDeg);
  const h = (headingDeg * Math.PI) / 180;
  // 中心は進行方向の右(+90°)または左(-90°)
  const cAng = h + sign * (Math.PI / 2);
  const cx = pos.x + Math.cos(cAng) * radius;
  const cy = pos.y + Math.sin(cAng) * radius;
  const startAng = Math.atan2(pos.y - cy, pos.x - cx);
  const n = Math.max(1, Math.ceil(Math.abs(sweepDeg) / stepDeg));
  for (let i = 1; i <= n; i++) {
    const a = startAng + sign * ((Math.abs(sweepDeg) * i) / n) * (Math.PI / 180);
    pts.push({ x: r1(cx + Math.cos(a) * radius), y: r1(cy + Math.sin(a) * radius) });
  }
  return { pts, heading: headingDeg + sweepDeg, end: pts[pts.length - 1] };
}

function path(start, heading, segments) {
  const pts = [{ ...start }];
  let pos = { ...start };
  let h = heading;
  for (const s of segments) {
    if (s.straight) {
      const rad = (h * Math.PI) / 180;
      pos = { x: r1(pos.x + Math.cos(rad) * s.straight), y: r1(pos.y + Math.sin(rad) * s.straight) };
      pts.push(pos);
    } else {
      const a = arcPoints(pos, h, s.radius, s.sweep);
      pts.push(...a.pts);
      pos = a.end;
      h = a.heading;
    }
  }
  return pts;
}

const MOVE_BASIC = ['event_start', 'move_rotations', 'turn_angle'];

const missions = [
  {
    id: 'step1_01',
    step: 1,
    order: 1,
    title: 'まっすぐ すすもう',
    description: 'ロボットを ゴールまで まっすぐ すすめて とめよう！',
    hint: 'マスめ 1つが タイヤ 1かいてん（10cm）だよ。ゴールまで マスめが いくつ あるか かぞえてみよう。「まえに 3 かいてん すすむ」を つかうよ。',
    parBlocks: 1,
    showGridDefault: true,
    allowedBlocks: ['event_start', 'move_rotations'],
    start: { x: 100, y: 200, angle: 0 },
    goal: { x: 400, y: 200, radius: 25, requireStop: true },
    walls: [],
    zones: [],
    lines: [],
  },
  {
    id: 'step1_02',
    step: 1,
    order: 2,
    title: 'かどを まがろう',
    description: 'かべを よけて、Lの かたちに すすんで ゴールしよう！',
    hint: 'まず まえに 3かいてん。つぎに「ひだりに 90ど まわる」で うえを むいて、さいごに 2かいてん すすもう。',
    parBlocks: 3,
    showGridDefault: true,
    allowedBlocks: MOVE_BASIC,
    start: { x: 100, y: 300, angle: 0 },
    goal: { x: 400, y: 100, radius: 25, requireStop: true },
    walls: [{ x: 120, y: 40, width: 200, height: 180 }],
    zones: [],
    lines: [],
  },
  {
    id: 'step1_03',
    step: 1,
    order: 3,
    title: 'ななめに すすもう',
    description: 'かべの あいだを ななめに とおって ゴールしよう！',
    hint: '90どの はんぶんは 45ど。「ひだりに 45ど まわる」で ななめを むいてから、3かいてん すすんでみよう。',
    parBlocks: 2,
    showGridDefault: true,
    allowedBlocks: MOVE_BASIC,
    start: { x: 100, y: 320, angle: 0 },
    goal: { x: 312, y: 108, radius: 25, requireStop: true },
    walls: [
      { x: 40, y: 40, width: 140, height: 140 },
      { x: 260, y: 230, width: 120, height: 170 },
    ],
    zones: [],
    lines: [],
  },
  {
    id: 'step2_01',
    step: 2,
    order: 1,
    title: 'かべの てまえで とまろう',
    description: 'きょりセンサーで、かべの 10cm てまえで とまろう！',
    hint: '「まえに ずっと すすむ」→「きょりが 10cm より ちかい まで まつ」→「うごきを とめる」の じゅんばんに ならべよう。',
    parBlocks: 4,
    showGridDefault: false,
    allowedBlocks: ['event_start', 'move_continuous', 'move_stop', 'control_wait_until', 'sensor_distance_less'],
    start: { x: 80, y: 200, angle: 0 },
    goal: { x: 352, y: 200, radius: 25, requireStop: true },
    walls: [{ x: 480, y: 80, width: 40, height: 240 }],
    zones: [],
    lines: [],
  },
  {
    id: 'step2_02',
    step: 2,
    order: 2,
    title: 'あかい マットで とまろう',
    description: 'あかい マットの うえで とまろう！',
    hint: 'カラーセンサーを つかうよ。「いろが あか である まで まつ」で、あおい マットは とおりすぎよう。',
    parBlocks: 4,
    showGridDefault: false,
    allowedBlocks: ['event_start', 'move_continuous', 'move_stop', 'control_wait_until', 'sensor_color_is'],
    start: { x: 80, y: 200, angle: 0 },
    goal: { x: 395, y: 200, radius: 45, requireStop: true },
    walls: [],
    zones: [
      { x: 200, y: 150, width: 80, height: 100, color: 'blue' },
      { x: 380, y: 150, width: 100, height: 100, color: 'red' },
    ],
    lines: [],
  },
  {
    id: 'step2_03',
    step: 2,
    order: 3,
    title: 'タッチして バック',
    description: 'かべに タッチしたら、うしろに さがって ゴールしよう！',
    hint: '「タッチセンサーが おされている まで まつ」で かべに あたるのを まとう。そのあと「うしろに 2 かいてん すすむ」だよ。',
    parBlocks: 4,
    showGridDefault: true,
    allowedBlocks: [
      'event_start',
      'move_continuous',
      'move_rotations',
      'move_stop',
      'control_wait_until',
      'sensor_touch_pressed',
    ],
    start: { x: 80, y: 200, angle: 0 },
    goal: { x: 270, y: 200, radius: 25, requireStop: true },
    walls: [{ x: 500, y: 60, width: 40, height: 280 }],
    zones: [],
    lines: [],
  },
  {
    id: 'step3_01',
    step: 3,
    order: 1,
    title: 'しかくコースを 1しゅう',
    description: '🚩を ぜんぶ とおって、しかくい コースを 1しゅう しよう！',
    hint: '「まえに 2かいてん」と「ひだりに 90ど」を 4かい くりかえすと しかくに なるよ。「くりかえす」ブロックを つかってみよう。',
    parBlocks: 3,
    showGridDefault: true,
    allowedBlocks: ['event_start', 'move_rotations', 'turn_angle', 'control_repeat'],
    start: { x: 150, y: 300, angle: 0 },
    goal: { x: 150, y: 300, radius: 25, requireStop: true },
    walls: [{ x: 200, y: 150, width: 100, height: 100 }],
    zones: [],
    lines: [],
    checkpoints: [
      { x: 350, y: 300, radius: 25 },
      { x: 350, y: 100, radius: 25 },
      { x: 150, y: 100, radius: 25 },
    ],
  },
  {
    id: 'step3_02',
    step: 3,
    order: 2,
    title: 'いろタイルの めいろ',
    description: 'あか＝みぎ、あお＝ひだり！ いろで まがって めいろを ぬけよう！',
    hint: '「ずっと くりかえす」の なかで「まえに ずっと すすむ」。「もし いろが あか なら みぎに 90ど」「もし いろが あお なら ひだりに 90ど」を いれよう。',
    parBlocks: 8,
    showGridDefault: false,
    allowedBlocks: [
      'event_start',
      'move_continuous',
      'turn_angle',
      'move_stop',
      'control_forever',
      'control_if',
      'control_if_else',
      'control_wait_until',
      'sensor_color_is',
    ],
    start: { x: 70, y: 330, angle: 0 },
    goal: { x: 414, y: 320, radius: 35, requireStop: false },
    walls: [
      { x: 300, y: 260, width: 30, height: 140 },
      { x: 245, y: 200, width: 120, height: 50 },
      { x: 150, y: 0, width: 100, height: 30 },
      { x: 520, y: 80, width: 30, height: 140 },
    ],
    zones: [
      { x: 220, y: 300, width: 60, height: 60, color: 'blue' },
      { x: 165, y: 60, width: 60, height: 60, color: 'red' },
      { x: 440, y: 115, width: 60, height: 60, color: 'red' },
    ],
    lines: [],
  },
  {
    id: 'step4_01',
    step: 4,
    order: 1,
    title: 'ゆるやかな カーブ',
    description: 'くろい せんに そって はしり、ゴールまで いこう！',
    hint: '「ずっと くりかえす」の なかに「もし いろが くろ なら ゆるく みぎ、でなければ ゆるく ひだり」を いれると、せんの ふちを たどれるよ。',
    parBlocks: 5,
    showGridDefault: false,
    allowedBlocks: [
      'event_start',
      'move_curve',
      'move_continuous',
      'move_stop',
      'set_speed',
      'control_forever',
      'control_if',
      'control_if_else',
      'control_repeat_until',
      'control_wait_until',
      'sensor_color_is',
    ],
    start: { x: 60, y: 330, angle: 0 },
    goal: { x: 382, y: 95, radius: 45, requireStop: false },
    walls: [],
    zones: [],
    lines: [
      {
        color: 'black',
        width: 24,
        smooth: true,
        points: path({ x: 30, y: 330 }, 0, [{ straight: 120 }, { radius: 220, sweep: -90 }, { straight: 110 }]),
      },
    ],
  },
  {
    id: 'step4_02',
    step: 4,
    order: 2,
    title: 'Sじコースを はしろう',
    description: 'くねくね まがる Sじの せんを たどって ゴールしよう！',
    hint: 'ステップ4-1と おなじ プログラムで はしれるかな？ はずれる ときは「はやさを ゆっくり にする」を さいしょに いれてみよう。',
    parBlocks: 5,
    showGridDefault: false,
    allowedBlocks: [
      'event_start',
      'move_curve',
      'move_continuous',
      'move_stop',
      'set_speed',
      'control_forever',
      'control_if',
      'control_if_else',
      'control_repeat_until',
      'control_wait_until',
      'sensor_color_is',
    ],
    start: { x: 60, y: 330, angle: 0 },
    goal: { x: 520, y: 80, radius: 45, requireStop: false },
    walls: [],
    zones: [],
    lines: [
      {
        color: 'black',
        width: 24,
        smooth: true,
        points: path({ x: 30, y: 330 }, 0, [
          { straight: 100 },
          { radius: 130, sweep: -90 },
          { radius: 130, sweep: 90 },
          { straight: 200 },
        ]),
      },
    ],
  },
];

for (const m of missions) {
  writeFileSync(join(out, `${m.id}.json`), JSON.stringify(m, null, 2) + '\n');
}
console.log(`wrote ${missions.length} missions to ${out}`);
