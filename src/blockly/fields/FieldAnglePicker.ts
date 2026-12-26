/**
 * 分度器型カスタム角度ピッカー (SPEC §5.3)
 *
 * Blockly.FieldNumber を継承し、クリック時に DropDownDiv へ
 * - 現在の角度を扇形で描く SVG 分度器（ドラッグで 15° 刻み）
 * - プリセットボタン 45°（ちょっと）/ 90°（まっすぐ）/ 180°（うしろ）
 * - 数値入力欄
 * を表示する。同じブロックの DIR フィールドが "left" のときは反時計回りに描く。
 */
import * as Blockly from 'blockly/core';

const SVG_NS = 'http://www.w3.org/2000/svg';
const SIZE = 180;
const C = SIZE / 2;
const R = 70;
const SNAP = 15;

const svgEl = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) => {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};

export class FieldAnglePicker extends Blockly.FieldNumber {
  private fanPath: SVGPathElement | null = null;
  private handle: SVGCircleElement | null = null;
  private label: SVGTextElement | null = null;
  private numberInput: HTMLInputElement | null = null;
  private dragging = false;

  static override fromJson(options: Blockly.FieldNumberFromJsonConfig): FieldAnglePicker {
    return new FieldAnglePicker(
      options.value ?? 90,
      options.min ?? 0,
      options.max ?? 360,
      options.precision ?? 1,
      undefined,
      options,
    );
  }

  /** 同じブロックの向き（みぎ=時計回り / ひだり=反時計回り） */
  private get clockwise(): boolean {
    const block = this.getSourceBlock();
    return block?.getFieldValue('DIR') !== 'left';
  }

  protected override showEditor_(_e?: Event) {
    Blockly.DropDownDiv.clearContent();
    const content = Blockly.DropDownDiv.getContentDiv();
    content.appendChild(this.createEditor());
    Blockly.DropDownDiv.setColour('#ffffff', '#cbd5e1');
    Blockly.DropDownDiv.showPositionedByField(this, () => this.disposeEditor());
    this.updateGraph();
  }

  private createEditor(): HTMLElement {
    const root = document.createElement('div');
    root.className = 'angle-picker';

    // --- SVG 分度器 ---
    const svg = svgEl('svg', { width: SIZE, height: SIZE, viewBox: `0 0 ${SIZE} ${SIZE}` });
    svg.style.touchAction = 'none';
    svg.style.cursor = 'pointer';
    svg.appendChild(svgEl('circle', { cx: C, cy: C, r: R, fill: '#F1F5F9', stroke: '#94A3B8', 'stroke-width': 2 }));
    for (let a = 0; a < 360; a += SNAP) {
      const major = a % 90 === 0;
      const rad = ((a - 90) * Math.PI) / 180;
      const r1 = major ? R - 12 : R - 6;
      svg.appendChild(
        svgEl('line', {
          x1: C + Math.cos(rad) * r1,
          y1: C + Math.sin(rad) * r1,
          x2: C + Math.cos(rad) * R,
          y2: C + Math.sin(rad) * R,
          stroke: major ? '#475569' : '#94A3B8',
          'stroke-width': major ? 2.5 : 1.5,
        }),
      );
    }
    this.fanPath = svgEl('path', { fill: 'rgba(255,102,128,0.35)', stroke: '#FF6680', 'stroke-width': 2 });
    svg.appendChild(this.fanPath);
    // ロボット（中央・上向き）
    svg.appendChild(svgEl('circle', { cx: C, cy: C, r: 16, fill: '#FACC15', stroke: '#A16207', 'stroke-width': 2 }));
    svg.appendChild(svgEl('path', { d: `M ${C - 6} ${C - 4} L ${C} ${C - 13} L ${C + 6} ${C - 4} Z`, fill: '#1F2937' }));
    this.handle = svgEl('circle', { r: 9, fill: '#FF6680', stroke: '#fff', 'stroke-width': 3 });
    svg.appendChild(this.handle);
    this.label = svgEl('text', {
      x: C,
      y: SIZE - 4,
      'text-anchor': 'middle',
      'font-size': 15,
      'font-weight': 'bold',
      fill: '#334155',
    });
    svg.appendChild(this.label);

    const onPointer = (ev: PointerEvent) => {
      const rect = svg.getBoundingClientRect();
      const x = ((ev.clientX - rect.left) / rect.width) * SIZE - C;
      const y = ((ev.clientY - rect.top) / rect.height) * SIZE - C;
      // 上方向を 0° とし、時計回り（ひだりの場合は反時計回り）に角度を測る
      let deg = (Math.atan2(y, x) * 180) / Math.PI + 90;
      if (!this.clockwise) deg = -deg;
      deg = ((deg % 360) + 360) % 360;
      let snapped = Math.round(deg / SNAP) * SNAP;
      if (snapped === 0 && deg > 180) snapped = 360;
      this.applyValue(snapped);
    };
    svg.addEventListener('pointerdown', (ev) => {
      this.dragging = true;
      svg.setPointerCapture(ev.pointerId);
      onPointer(ev);
      ev.preventDefault();
      ev.stopPropagation();
    });
    svg.addEventListener('pointermove', (ev) => {
      if (this.dragging) onPointer(ev);
    });
    const end = () => {
      this.dragging = false;
    };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
    root.appendChild(svg);

    // --- プリセット ---
    const presets = document.createElement('div');
    presets.className = 'angle-picker-presets';
    const items: Array<[number, string]> = [
      [45, '45°（ちょっと）'],
      [90, '90°（まっすぐ）'],
      [180, '180°（うしろ）'],
    ];
    for (const [deg, text] of items) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.addEventListener('click', () => {
        this.applyValue(deg);
        Blockly.DropDownDiv.hideIfOwner(this, true);
      });
      presets.appendChild(b);
    }
    root.appendChild(presets);

    // --- 数値入力 ---
    const row = document.createElement('label');
    row.className = 'angle-picker-input';
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '0';
    input.max = '360';
    input.step = '1';
    input.inputMode = 'numeric';
    input.addEventListener('input', () => {
      const n = Number(input.value);
      if (input.value !== '' && Number.isFinite(n)) this.applyValue(n, false);
    });
    input.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Enter') Blockly.DropDownDiv.hideIfOwner(this, true);
    });
    this.numberInput = input;
    row.appendChild(input);
    row.appendChild(document.createTextNode(' ど'));
    root.appendChild(row);

    return root;
  }

  private applyValue(deg: number, syncInput = true) {
    const clamped = Math.max(0, Math.min(360, Math.round(deg)));
    this.setValue(clamped);
    this.updateGraph(syncInput);
  }

  private updateGraph(syncInput = true) {
    if (!this.fanPath || !this.handle || !this.label) return;
    const deg = Number(this.getValue()) || 0;
    const sign = this.clockwise ? 1 : -1;
    const toXY = (a: number, r: number) => {
      const rad = ((sign * a - 90) * Math.PI) / 180;
      return [C + Math.cos(rad) * r, C + Math.sin(rad) * r];
    };
    const [ex, ey] = toXY(deg, R - 2);
    const [sx, sy] = toXY(0, R - 2);
    if (deg >= 360) {
      this.fanPath.setAttribute(
        'd',
        `M ${C} ${C - (R - 2)} A ${R - 2} ${R - 2} 0 1 1 ${C - 0.01} ${C - (R - 2)} Z`,
      );
    } else if (deg <= 0) {
      this.fanPath.setAttribute('d', `M ${C} ${C} L ${sx} ${sy}`);
    } else {
      const large = deg > 180 ? 1 : 0;
      const sweep = sign > 0 ? 1 : 0;
      this.fanPath.setAttribute('d', `M ${C} ${C} L ${sx} ${sy} A ${R - 2} ${R - 2} 0 ${large} ${sweep} ${ex} ${ey} Z`);
    }
    this.handle.setAttribute('cx', String(ex));
    this.handle.setAttribute('cy', String(ey));
    this.label.textContent = `${this.clockwise ? 'みぎ' : 'ひだり'}に ${deg}°`;
    if (syncInput && this.numberInput) this.numberInput.value = String(deg);
  }

  private disposeEditor() {
    this.fanPath = null;
    this.handle = null;
    this.label = null;
    this.numberInput = null;
    this.dragging = false;
  }
}

let registered = false;
export function registerAnglePicker() {
  if (registered) return;
  registered = true;
  Blockly.fieldRegistry.register('field_angle_picker', FieldAnglePicker);
}
