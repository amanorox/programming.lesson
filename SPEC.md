# RoboBlock Sim — 実装仕様書 (SPEC.md)

## 1. プロジェクト概要

小学校低〜中学年を対象とした、LEGO SPIKE風のWebベース・ロボットプログラミング学習シミュレーター。
ブロックプログラミング（Google Blockly）で2輪差動駆動ロボットを制御し、距離・カラー・タッチの3種センサーを使って課題（ミッション）をクリアしていくことで、順次処理・くりかえし・条件分岐・フィードバック制御（ライントレース）を直感的に学ぶ。

### 1.1 設計方針
* **完全フロントエンド完結:** サーバーレスの静的Webアプリとして動作し、進捗や自作ステージは `localStorage` に保存する。
* **低〜中学年向けの配慮:**
  * UIテキストは**ひらがな・カタカナ中心**（漢字は最小限）。
  * 背景に「タイヤ1回転＝10cm」の補助グリッドを表示し、距離を目測しやすくする。
  * 角度入力に**分度器型ビジュアルピッカー**（45° / 90° / 180° プリセット付き）を提供する。
  * 実行中のブロックをリアルタイムでハイライトし、ロボットの走行軌跡（タイヤのあと）を描画する。
  * 円形の当たり判定により、壁に斜めに当たっても引っかかりにくくする。

### 1.2 技術スタック
* **ビルド / 言語:** Vite + TypeScript
* **UIフレームワーク:** React + Tailwind CSS
* **ブロックエディタ:** `blockly` (Google Blockly)
* **シミュレーター描画:** HTML5 Canvas 2D API
* **状態管理:** React Context または Zustand（軽量構成）

---

## 2. ディレクトリ構成

```text
src/
├── main.tsx
├── App.tsx
├── types/
│   ├── mission.ts            # ミッション・ステージ要素の型定義
│   ├── robot.ts              # ロボット状態・センサー値の型定義
│   └── progress.ts           # クリア状況・保存データの型定義
├── blockly/
│   ├── blocks.ts             # カスタムブロック定義（JSON / JS）
│   ├── generator.ts          # JavaScriptコードジェネレーター（async API呼び出し生成）
│   ├── toolbox.ts            # ミッションごとの allowedBlocks に応じた動的ツールボックス生成
│   ├── theme.ts              # 低学年向けカラー・大きめフォントテーマ
│   └── fields/
│       └── FieldAnglePicker.ts # 分度器型カスタム角度ピッカー
├── engine/
│   ├── constants.ts          # 物理定数（px/cm換算、速度、ロボット半径等）
│   ├── physics.ts            # 移動計算・円vsAABB衝突判定・壁ずり処理
│   ├── sensors.ts            # 距離（レイキャスト）・カラー（オフスクリーン抽出）・タッチ判定
│   ├── floorSampler.ts       # カラーセンサー用オフスクリーンCanvas管理
│   └── runner.ts             # 非同期実行エンジン・固定タイムステップループ・中断制御
├── renderer/
│   └── stageRenderer.ts      # HTML5 Canvas レイヤー描画（グリッド・壁・軌跡・ロボット等）
├── missions/
│   ├── index.ts              # ミッション一覧レジストリ
│   └── data/                 # ステップ1〜4のミッションJSON群
│       ├── step1_01.json
│       ├── ...
│       └── step4_02.json
├── components/
│   ├── Header.tsx            # ミッション選択、目標テキスト、ヒント、音ON/OFF
│   ├── BlocklyPane.tsx       # 左ペイン：Blocklyワークスペースのラッパー
│   ├── SimulatorPane.tsx     # 右ペイン：Canvas、センサーHUD、実行コントロール
│   ├── SensorHud.tsx         # 距離・色・タッチのリアルタイム表示パネル
│   ├── MissionModal.tsx      # ミッション選択モーダル
│   ├── ClearModal.tsx        # クリア演出（星評価・紙吹雪・次へボタン）
│   └── FreeModeEditor.tsx    # じゆうモード用の壁・色・線配置ツールバー
└── utils/
    ├── sound.ts              # Web Audio API による簡易効果音（移動・衝突・クリア）
    └── storage.ts            # localStorage 読み書きユーティリティ
```

---

## 3. 画面レイアウト・UI/UX仕様

PCブラウザおよびタブレット横画面（推奨最小幅 `1024px`）を想定した2ペイン構成。

### 3.1 レイアウト比率
* **ヘッダー（高さ `56px` 固定）:**
  * 左：ミッション一覧ボタン、現在のミッション名
  * 中央：ミッション目標（短いひらがな1文、例：`あかい マットの うえで とまろう！`）
  * 右：ヒントボタン、グリッド表示ON/OFF、効果音ON/OFF
* **左ペイン（幅 `55%`）：ブロック領域**
  * Blocklyワークスペース（大きめサイズ・タッチ操作対応）。
  * ズーム（拡大・縮小・リセット）とゴミ箱を表示。
* **右ペイン（幅 `45%`）：シミュレーター領域**
  * 上部：Canvasエリア（論理サイズ `600 x 400`、アスペクト比 `3:2` を維持してレスポンシブ縮小拡大）。
  * 中部：センサーHUD（距離 `XX cm`、カラー丸アイコン＋色名、タッチ `ON/OFF` を横並びで常時表示）。
  * 下部：コントロールバー
    * `▶ スタート` / `■ とめる`（実行中は赤色の「とめる」に切替）
    * `↺ さいしょから`（1タップでロボットと軌跡を初期位置へリセット）
    * 実行速度トグル（`ゆっくり` / `ふつう` / `はやい` ※シミュレーター全体の倍速ではなく、ロボットのデフォルト速度または早送り倍率として機能）

---

## 4. 物理演算・ロボットモデル設計

### 4.1 物理定数 (`src/engine/constants.ts`)

```ts
export const STAGE_WIDTH = 600;       // 60 cm
export const STAGE_HEIGHT = 400;      // 40 cm
export const PX_PER_CM = 10;          // 1 cm = 10 px
export const CM_PER_ROTATION = 10;    // タイヤ1回転 = 10 cm (100 px)
export const PX_PER_ROTATION = CM_PER_ROTATION * PX_PER_CM;

export const ROBOT_RADIUS = 30;       // 直径 6 cm (60 px)
export const COLOR_SENSOR_OFFSET = 26;// ロボット中心から前方 26 px の位置に配置
export const MAX_DISTANCE_CM = 100;   // 距離センサー最大計測値
export const FIXED_DT = 1 / 60;       // 物理更新の固定タイムステップ (秒)

export const SPEED_PRESETS = {
  slow:   { linear: 100, angular: 90  }, // 10 cm/s,  90 deg/s
  normal: { linear: 200, angular: 150 }, // 20 cm/s, 150 deg/s
  fast:   { linear: 350, angular: 240 }, // 35 cm/s, 240 deg/s
} as const;

// ゆるく曲がる（ライントレース用）の角速度係数
export const CURVE_ANGULAR_DEG_PER_SEC = 75;
export const CURVE_LINEAR_RATIO = 0.7; // 直進より少し減速してラインを外れにくくする
```

### 4.2 ロボット状態 (`src/types/robot.ts`)

```ts
export type SpeedLevel = 'slow' | 'normal' | 'fast';
export type DetectableColor = 'white' | 'black' | 'red' | 'blue' | 'yellow' | 'green';

export interface RobotState {
  x: number;                // 中心X (px)
  y: number;                // 中心Y (px)
  angle: number;            // 向き (deg, 0=右, 90=下, 180=左, 270=上)
  speedLevel: SpeedLevel;
  linearVelocity: number;   // 現在の直進速度 (px/s, 負は後退)
  angularVelocity: number;  // 現在の旋回速度 (deg/s, 正は右回り, 負は左回り)
  trail: Array<{ x: number; y: number }>; // 軌跡（一定距離ごとに追加）
}

export interface SensorReadings {
  distanceCm: number;       // 0 〜 100 (整数または小数1桁)
  distanceHitPoint: { x: number; y: number }; // レーザー描画用の衝突座標
  color: DetectableColor;
  touch: boolean;
}
```

### 4.3 移動更新と衝突判定 (`src/engine/physics.ts`)
1. **位置・角度の積分:**
   * `angle = (angle + angularVelocity * dt) % 360`
   * `rad = angle * Math.PI / 180`
   * `x += Math.cos(rad) * linearVelocity * dt`
   * `y += Math.sin(rad) * linearVelocity * dt`
2. **衝突判定（円 vs AABB）:**
   * ステージ外周（`[ROBOT_RADIUS, STAGE_WIDTH - ROBOT_RADIUS]` × `[ROBOT_RADIUS, STAGE_HEIGHT - ROBOT_RADIUS]`）および各 `walls` 矩形に対して最近接点を算出。
   * 円中心と最近接点の距離 `d < ROBOT_RADIUS` の場合、めり込み量 `ROBOT_RADIUS - d` だけ法線方向 `(nx, ny)` へ押し戻す（これにより斜め衝突時は自然に壁に沿って滑る）。
3. **タッチセンサー判定:**
   * 押し戻しが発生した衝突点について、ロボット中心から衝突点へのベクトルとロボット正面ベクトル `(cos(rad), sin(rad))` の内積を計算。
   * 角度差が `60°` 以内（`cos(60°) = 0.5` 以上）であれば、正面バンパーが押されたとみなし `touch = true` とする。

### 4.4 センサー計算 (`src/engine/sensors.ts`, `src/engine/floorSampler.ts`)
* **距離センサー（レイキャスト）:**
  * 始点：`origin = (x + cos(rad) * ROBOT_RADIUS, y + sin(rad) * ROBOT_RADIUS)`
  * 方向：`dir = (cos(rad), sin(rad))`
  * ステージ外枠の4辺および全 `walls` のAABBに対してスラブ法（Slab method）で最小交差距離 `t_min` を求める。
  * `distanceCm = Math.min(MAX_DISTANCE_CM, Math.max(0, t_min / PX_PER_CM))`
* **カラーセンサー（オフスクリーンCanvasサンプリング）:**
  * ミッション読み込み時に、`600 x 400` の非表示オフスクリーンCanvas（`floorCanvas`）を生成し、背景（白）・`zones`（色マット）・`lines`（黒線等）のみを厳密な定義色で描画する（グリッド・壁・ロボットは描かない）。
  * 毎フレーム、センサー座標 `sx = Math.round(x + cos(rad) * COLOR_SENSOR_OFFSET)`, `sy = Math.round(y + sin(rad) * COLOR_SENSOR_OFFSET)` の1ピクセルを `getImageData(sx, sy, 1, 1)` で取得し、最も近い `DetectableColor`（RGBユークリッド距離最小）にマッピングする。
  * *利点:* ベジェ曲線や太い線、重なり合ったカラーマットでも幾何計算なしで正確に色判定できる。

---

## 5. Blockly カスタムブロック定義

### 5.1 カテゴリ構成（4カテゴリ）

| カテゴリ名 | 色（HEX） | 含まれるブロックID |
| --- | --- | --- |
| イベント | `#FFBF00` | `event_start` |
| うごき | `#FF6680` | `move_rotations`, `turn_angle`, `move_continuous`, `move_curve`, `move_stop`, `set_speed` |
| せいぎょ | `#FFAB19` | `control_wait_seconds`, `control_wait_until`, `control_repeat`, `control_forever`, `control_if`, `control_if_else`, `control_repeat_until` |
| しらべる | `#5CB1D6` | `sensor_distance_less`, `sensor_color_is`, `sensor_touch_pressed` |

### 5.2 ブロック詳細仕様

| ブロックID | 表示テキスト（ひらがな） | フィールド / 入力 | 生成コード（async API呼び出し） |
| --- | --- | --- | --- |
| `event_start` | `スタートが おされたとき` | なし（ハット型・1つのみ） | エントリポイント（この下につながったブロックのみ実行） |
| `move_rotations` | `[まえに / うしろに] [1] かいてん すすむ` | `DIR` (dropdown), `ROT` (number, min: 0.1, step: 0.5) | `await api.moveRotations(DIR, ROT, id);` |
| `turn_angle` | `[みぎに / ひだりに] [90] ど まわる` | `DIR` (dropdown), `DEG` (`FieldAnglePicker`) | `await api.turnAngle(DIR, DEG, id);` |
| `move_continuous` | `[まえに / うしろに] ずっと すすむ` | `DIR` (dropdown) | `await api.startMove(DIR, id);` |
| `move_curve` | `ゆるく [みぎ / ひだり] に まがりながら すすむ` | `DIR` (dropdown) | `await api.startCurve(DIR, id);` |
| `move_stop` | `うごきを とめる` | なし | `await api.stopMove(id);` |
| `set_speed` | `はやさを [ゆっくり / ふつう / はやい] にする` | `SPEED` (dropdown) | `await api.setSpeed(SPEED, id);` |
| `control_wait_seconds` | `[1] びょう まつ` | `SEC` (number, min: 0.1) | `await api.waitSeconds(SEC, id);` |
| `control_wait_until` | `[条件] まで まつ` | `COND` (Boolean input) | `await api.waitUntil(() => (COND), id);` |
| `control_repeat` | `[3] かい くりかえす` | `TIMES` (number), `DO` (statement) | `for (let i=0; i<TIMES; i++) { await api.yield(id); DO }` |
| `control_forever` | `ずっと くりかえす` | `DO` (statement) | `while (true) { await api.yield(id); DO }` |
| `control_if` | `もし [条件] なら` | `COND` (Boolean), `DO` (statement) | `if (COND) { DO }` |
| `control_if_else` | `もし [条件] なら ～ でなければ ～` | `COND`, `DO`, `ELSE` | `if (COND) { DO } else { ELSE }` |
| `control_repeat_until` | `[条件] まで くりかえす` | `COND`, `DO` | `while (!(COND)) { await api.yield(id); DO }` |
| `sensor_distance_less` | `きょりが [10] cm より ちかい` | `DIST` (number) | `(api.getDistance() < DIST)` |
| `sensor_color_is` | `いろが [あか/あお/きいろ/みどり/くろ/しろ] である` | `COLOR` (dropdown) | `(api.getColor() === 'COLOR')` |
| `sensor_touch_pressed` | `タッチセンサーが おされている` | なし | `(api.isTouchPressed())` |

### 5.3 カスタム角度ピッカー (`FieldAnglePicker.ts`)
* `Blockly.FieldNumber` を継承し、クリック時にポップアップDOM（DropDownDiv）を表示する。
* ポップアップ内容：
  * 現在の角度を扇形で描画するSVG分度器（ドラッグで15°刻み変更可能）。
  * プリセットボタン：`45°（ちょっと）` / `90°（まっすぐ）` / `180°（うしろ）`
  * 数値入力欄（手入力も可能）。

---

## 6. 実行エンジン設計 (`src/engine/runner.ts`)

Blocklyから生成された非同期JavaScriptコードと、固定タイムステップの物理ループを安全に連携させる。

### 6.1 実行フローと中断制御
1. ユーザーが「スタート」を押すと、新しい `runId`（または `AbortController`）を発行し、ロボットを初期位置へリセットする。
2. `event_start` ブロックに接続されたコードのみを `javascriptGenerator.blockToCode()` で生成し、`new AsyncFunction('api', code)` として実行する。
3. すべての `api.*` メソッドは実行前に `if (signal.aborted) throw new ExecutionCancelledError()` をチェックし、停止ボタンやリセット時に即座かつ安全に終了させる。
4. 実行中のブロックIDを受け取り、`workspace.highlightBlock(blockId)` を呼び出して現在位置を可視化する。

### 6.2 物理ステップとアクションの同期
* `requestAnimationFrame` ループ内で経過時間をアキュムレータに溜め、`FIXED_DT (1/60s)` ごとに `stepPhysics()` と `updateSensors()` を実行する。
* `moveRotations(dir, rot)`:
  * 目標移動距離 `targetPx = rot * PX_PER_ROTATION` を算出。
  * 毎物理ステップで移動量 `Math.abs(linearVelocity) * FIXED_DT` を加算（壁に衝突して押し戻された場合は実移動量またはタイムアウトで安全停止）し、`movedPx >= targetPx` でPromiseをresolveして速度を0に戻す。
* `turnAngle(dir, deg)`:
  * 目標回転角 `deg` に達するまで `angularVelocity` を設定し、到達時に正確な角度へスナップしてresolveする。
* `waitUntil(predicate)`:
  * 毎物理ステップで `predicate()` を評価し、`true` になったフレームでresolveする。
* `yield(blockId)`:
  * 次の物理ステップ（1フレーム後）まで待機する。これにより `ずっと くりかえす` 内に移動や待機ブロックが無くてもブラウザがフリーズせず、常に「とめる」ボタンが効く。

### 6.3 ゴール判定
* 毎物理ステップでロボット中心 `(x, y)` と `mission.goal` 中心との距離を計算し、`dist <= goal.radius` をチェックする。
* `goal.requireStop === true` の場合：ゴール範囲内でロボットの速度が0（またはプログラム終了時）になった瞬間にクリア。
* `goal.requireStop === false` の場合：ゴール範囲に入った瞬間にクリア。
* クリア時はプログラムを停止し、使用ブロック数に応じて星評価（例：目標ブロック数以内＝★★★、＋3個以内＝★★、クリア＝★）を算出して `ClearModal` を表示する。

---

## 7. Canvas 描画設計 (`src/renderer/stageRenderer.ts`)

高DPIディスプレイ（Retina・タブレット）で滲まないよう、`canvas.width = STAGE_WIDTH * dpr` とし `ctx.scale(dpr, dpr)` を適用する。

### 描画レイヤー順（奥 → 手前）
1. **背景:** 薄いオフホワイト (`#F8FAFC`)。
2. **補助グリッド（表示ON時）:** `100 px`（1回転＝10cm）間隔の薄い破線 (`#CBD5E1`)。端の目盛りに `1`, `2`, `3`... の回転数ラベルを薄く表示。
3. **カラーマット (`zones`):** 角丸矩形で描画。
4. **ライン (`lines`):** `lineCap = 'round'`, `lineJoin = 'round'` で折れ線／ベジェ曲線を描画。
5. **ゴール領域 (`goal`):** チェッカー柄または点滅する星マーク付きの円形エリア。
6. **壁・障害物 (`walls`):** 立体感のあるブロック調の矩形（影付き）。
7. **走行軌跡 (`robot.trail`):** 薄い青灰色の点線。
8. **距離センサーレーザー:** ロボット先端から `distanceHitPoint` までの半透明水色ラインと先端ドット。
9. **ロボット本体:**
   * 左右のタイヤ（矩形）
   * 円形ボディ（黄色×白のSPIKE風配色）
   * 正面の目／向きインジケーター（進行方向が一目でわかるデザイン）
   * 先端バンパー（タッチON時は凹み＋赤ハイライト）
   * カラーセンサーLED（現在検知中の色に点灯）

---

## 8. ミッション・データ構造と永続化

### 8.1 ミッションJSONスキーマ (`src/types/mission.ts`)

```ts
export interface MissionConfig {
  id: string;                     // 例: "step1_01"
  step: 1 | 2 | 3 | 4;
  order: number;
  title: string;                  // 例: "まっすぐ すすもう"
  description: string;            // ヘッダーに表示する1文目標
  hint: string;                   // ヒントボタンで表示するテキスト
  parBlocks: number;              // 星3評価の基準ブロック数
  showGridDefault: boolean;       // 補助グリッドの初期表示
  allowedBlocks: string[];        // このミッションでツールボックスに出すブロックID一覧
  start: { x: number; y: number; angle: number };
  goal: { x: number; y: number; radius: number; requireStop: boolean };
  walls: Array<{ x: number; y: number; width: number; height: number }>;
  zones: Array<{
    x: number; y: number; width: number; height: number;
    color: 'red' | 'blue' | 'yellow' | 'green';
  }>;
  lines: Array<{
    color: 'black';
    width: number;                // 推奨: 24 px 程度（太めでトレースしやすく）
    points: Array<{ x: number; y: number }>;
  }>;
}
```

### 8.2 カリキュラム構成
* **ステップ1（うごかしてみよう）:** まっすぐ3回転 / L字（90°） / 斜め（45°）
* **ステップ2（センサーでとまろう）:** 壁の手前10cmで停止 / 赤マットで停止 / 壁タッチでバック
* **ステップ3（くりかえしとはんだん）:** 四角コース1周 / 色タイル（赤＝右、青＝左）で迷路突破
* **ステップ4（ライントレース）:** 緩やかなカーブ / S字コースの自動走行
* **じゆうモード:** 全ブロック解放＋壁・色マット・線をマウスドラッグで配置・保存できるエディタ

### 8.3 データ永続化 (`localStorage`)
* キー `roboblock_progress_v1`:

```json
  {
    "cleared": {
      "step1_01": { "stars": 3, "bestBlocks": 2 }
    },
    "savedWorkspaces": {
      "step1_01": "<Blockly JSON serialization>"
    }
  }
  
```

* キー `roboblock_custom_stages_v1`: じゆうモードで作成した `MissionConfig[]` の配列。

---

## 9. 実装マイルストーン

1. **Phase 1: コアMVP（動く最小構成）**
   * Vite + React + Blockly + Canvas の2ペイン画面構築。
   * `event_start`, `move_rotations`, `turn_angle` の3ブロックと物理エンジン・衝突判定・軌跡描画を実装。
   * ステップ1のテストミッション1問がクリアできる状態にする。
2. **Phase 2: センサー＆制御エンジン**
   * オフスクリーンCanvasによるカラーセンサー、レイキャスト距離センサー、タッチセンサーとSensorHUDを実装。
   * 制御系ブロック（`wait_until`, `repeat`, `forever`, `if/else`）と `move_curve`、`FieldAnglePicker` を追加。
3. **Phase 3: カリキュラム・演出**
   * ステップ1〜4の全10ミッションJSONを作成。
   * ミッション選択モーダル、ヒント、クリア演出（星評価・効果音）、`localStorage` 保存を実装。
4. **Phase 4: じゆうモード**
   * Canvas上での壁・色マット・線の配置／削除エディタとステージ保存機能を実装。
