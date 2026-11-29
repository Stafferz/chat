import { state } from './state.js';

export function enableSound() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    if (!state.audioContext) state.audioContext = new Audio();
    if (state.audioContext.state === 'suspended') state.audioContext.resume().catch(() => {});
  } catch { /* Chat works without audio output. */ }
}

function note(ctx, start, duration, type, pitch, endPitch, volume) {
  const tone = ctx.createOscillator();
  const envelope = ctx.createGain();
  tone.type = type;
  tone.frequency.setValueAtTime(pitch, start);
  tone.frequency.exponentialRampToValueAtTime(endPitch, start + duration);
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(volume * 1.7, start + 0.008);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  tone.connect(envelope);
  envelope.connect(ctx.destination);
  tone.onended = () => { tone.disconnect(); envelope.disconnect(); };
  tone.start(start);
  tone.stop(start + duration);
}

export function playSelfSendSound() {
  const ctx = state.audioContext;
  if (ctx?.state !== 'running') return;
  note(ctx, ctx.currentTime, 0.11, 'sine', 370, 760, 0.13);
}

export function playActiveChatSound() {
  const ctx = state.audioContext;
  if (ctx?.state !== 'running') return;
  const start = ctx.currentTime;
  note(ctx, start, 0.13, 'triangle', 659, 650, 0.13);
  note(ctx, start + 0.10, 0.17, 'triangle', 494, 488, 0.11);
}

export function playNotificationSound() {
  const ctx = state.audioContext;
  if (ctx?.state !== 'running') return;
  const start = ctx.currentTime;
  [587, 740, 880].forEach((pitch, index) => {
    const at = start + index * 0.105;
    note(ctx, at, index === 2 ? 0.34 : 0.16, 'sine', pitch, pitch, 0.16);
    note(ctx, at, 0.075, 'sine', pitch * 2.01, pitch * 2.01, 0.035);
  });
}
