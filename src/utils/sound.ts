/** Web Audio API による簡易効果音（移動・衝突・クリア） */

let ctx: AudioContext | null = null;
let enabled = true;
let motorOsc: OscillatorNode | null = null;
let motorGain: GainNode | null = null;

function audio(): AudioContext | null {
  if (!enabled) return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function setSoundEnabled(on: boolean) {
  enabled = on;
  if (!on) setMotor(false);
}

/** ユーザー操作時に呼んで AudioContext を有効化する（自動再生制限対策） */
export function unlockAudio() {
  audio();
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.15) {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime + start;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function playStart() {
  tone(660, 0, 0.12, 'triangle');
  tone(880, 0.1, 0.15, 'triangle');
}

export function playStop() {
  tone(440, 0, 0.12, 'triangle');
  tone(330, 0.1, 0.15, 'triangle');
}

let lastBump = 0;
export function playBump() {
  const a = audio();
  if (!a) return;
  const now = performance.now();
  if (now - lastBump < 150) return;
  lastBump = now;
  tone(140, 0, 0.12, 'square', 0.12);
  tone(90, 0.03, 0.12, 'sine', 0.15);
}

export function playClear() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, i) => tone(f, i * 0.12, 0.25, 'triangle', 0.16));
  tone(1318.5, 0.5, 0.5, 'sine', 0.12);
}

export function playStar(index: number) {
  tone(880 + index * 220, 0, 0.18, 'sine', 0.14);
}

export function playClick() {
  tone(1200, 0, 0.05, 'sine', 0.06);
}

export function playFail() {
  tone(392, 0, 0.18, 'triangle', 0.12);
  tone(311, 0.16, 0.3, 'triangle', 0.12);
}

/** 移動中のモーター音（小さなうなり） */
export function setMotor(on: boolean) {
  const a = on ? audio() : ctx;
  if (!a) return;
  if (on && !motorOsc) {
    motorOsc = a.createOscillator();
    motorGain = a.createGain();
    motorOsc.type = 'sawtooth';
    motorOsc.frequency.value = 85;
    motorGain.gain.setValueAtTime(0, a.currentTime);
    motorGain.gain.linearRampToValueAtTime(0.025, a.currentTime + 0.05);
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 400;
    motorOsc.connect(lp).connect(motorGain).connect(a.destination);
    motorOsc.start();
  } else if (!on && motorOsc && motorGain) {
    const osc = motorOsc;
    motorGain.gain.linearRampToValueAtTime(0, a.currentTime + 0.05);
    osc.stop(a.currentTime + 0.08);
    motorOsc = null;
    motorGain = null;
  }
}
