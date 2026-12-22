// All sound is synthesised, so nothing has to download.
let ctx, noise, master, loops = {}; export let muted = false;
export function unlock() {
  if (ctx) { ctx.state !== 'running' && ctx.resume().catch(() => {}); return; }
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  try { ctx = new A; } catch { return; }
  master = ctx.createGain(); master.gain.value = muted ? 0 : .7; const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const mk = (id, parts) => { const g = ctx.createGain(); g.gain.value = 0; g.connect(master); for (const [type, f, q, v] of parts) { const k = ctx.createGain(); k.gain.value = v; k.connect(g); if (type === 'saw' || type === 'sine') { const o = ctx.createOscillator(); o.type = type === 'saw' ? 'sawtooth' : 'sine'; o.frequency.value = f; const l = ctx.createBiquadFilter(); l.frequency.value = q; o.connect(l); l.connect(k); o.start(); } else { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const l = ctx.createBiquadFilter(); l.type = type; l.frequency.value = f; l.Q.value = q; s.connect(l); l.connect(k); s.start(0, Math.random()); } } loops[id] = g; };
  mk('vacuum', [['saw', 88, 300, .16], ['bandpass', 900, .7, .16], ['highpass', 4200, .5, .03]]); mk('steam', [['highpass', 3200, .4, .16], ['bandpass', 700, .5, .05]]);
  mk('brush', [['bandpass', 2600, .8, .3]]); mk('ultra', [['sine', 5200, 9000, .02], ['highpass', 6500, .6, .12]]); mk('squish', [['bandpass', 420, 3, .5], ['bandpass', 1500, 5, .12]]);
  mk('toner', [['bandpass', 1500, .7, .16]]); mk('ice', [['bandpass', 3000, 6, .08]]); mk('peel', [['bandpass', 3400, 1.5, .5], ['highpass', 7000, .5, .15]]);
}
export function loop(id, v) { const g = loops[id]; if (g) g.gain.setTargetAtTime(v, ctx.currentTime, .05); }
export function quiet() { for (const k in loops) loop(k, 0); }
// iOS only unlocks audio on pointerup/click, and pauses it on calls or backgrounding
for (const n of ['pointerup', 'click', 'keydown']) addEventListener(n, unlock, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!ctx) return; document.hidden ? ctx.suspend().catch(() => {}) : ctx.resume().catch(() => {}); });
function burst(f0, f1, q, dur, vol, type = 'bandpass', delay = 0) { if (!ctx) return; const t = ctx.currentTime + delay, s = ctx.createBufferSource(), l = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; l.type = type; l.Q.value = q; l.frequency.setValueAtTime(f0, t); l.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(l); l.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur + .05); }
function blip(f0, f1, dur, vol, delay = 0) { if (!ctx) return; const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .02); }
export const pop = big => { const k = big ? .7 : 1.1 + Math.random() * .5; blip(300 * k, 1100 * k, .06, .3); burst(700 * k, 2200 * k, 4, big ? .16 : .08, big ? .9 : .5); if (big) burst(300, 900, 5, .2, .6, 'bandpass', .05); };
export const snap = () => { burst(2600, 900, 2, .07, .6); }; export const prick = () => { burst(4200, 1500, 3, .05, .5); blip(900, 300, .05, .15, .02); };
export const pat = () => burst(500, 200, 1, .12, .8); export const crackle = () => burst(2500 + Math.random() * 3000, 1800, 5, .03, .35); export const done = () => [523, 659, 784].forEach((f, i) => blip(f, f, .5, .12, i * .11));
export function mute(v) { muted = v; if (master) master.gain.value = v ? 0 : .7; }
