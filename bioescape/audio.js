let context;
let output;
let noise;
let nextStep = 0;

export function enableAudio(volume) {
  const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Audio) return;
  if (!context) {
    context = new Audio();
    output = context.createGain();
    output.connect(context.destination);
    noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const hum = context.createOscillator();
    const level = context.createGain();
    hum.type = 'sine';
    hum.frequency.value = 48;
    level.gain.value = 0.010;
    hum.connect(level).connect(output);
    hum.start();
  }
  nextStep = 0;
  setVolume(volume);
  context.resume().catch(() => {});
}

export function setVolume(volume) {
  if (output) output.gain.setTargetAtTime(volume, context.currentTime, 0.055);
}

function hiss(duration, gain, frequency, type = 'lowpass') {
  if (!context || output.gain.value < 0.003 || context.state !== 'running') return;
  const now = context.currentTime;
  const source = context.createBufferSource();
  source.buffer = noise;
  const filter = context.createBiquadFilter();
  filter.type = type; filter.frequency.value = frequency;
  const level = context.createGain();
  level.gain.setValueAtTime(gain, now);
  level.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  source.connect(filter).connect(level).connect(output);
  source.start(now, Math.random());
  source.stop(now + duration);
}

function ping(frequency, duration, amount, end = frequency) {
  if (!context || output.gain.value < 0.003 || context.state !== 'running') return;
  const now = context.currentTime;
  const osc = context.createOscillator(), level = context.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(frequency, now);
  osc.frequency.exponentialRampToValueAtTime(end, now + duration);
  level.gain.setValueAtTime(amount, now);
  level.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(level).connect(output);
  osc.start(now); osc.stop(now + duration);
}

export function sound(event) {
  switch (event.type) {
    case 'shot': hiss(0.21, 0.44, 680); hiss(0.077, 0.28, 4200, 'highpass'); ping(148, 0.11, 0.22, 55); break;
    case 'allyShot': hiss(0.13, 0.031, 950); break;
    case 'explosion': hiss(0.59, 0.54, 420); ping(102, 0.51, 0.35, 29); break;
    case 'reload': hiss(0.18, 0.12, 2600, 'bandpass'); break;
    case 'wall': ping(785, 0.27, 0.10, 214); break;
    case 'damage': hiss(0.17, 0.22, 330); ping(104, 0.22, 0.21, 50); break;
    case 'pickup': ping(365, 0.2, 0.066, 680); break;
    case 'checkpoint': ping(329, 0.49, 0.11, 659); break;
    case 'reinforcement': ping(162, 0.52, 0.06, 90); break;
    case 'trapArmed': ping(715, 0.3, 0.09, 350); break;
    case 'trapCaptured': ping(232, 0.37, 0.08, 172); break;
    case 'infected': hiss(0.38, 0.13, 480); ping(116, 0.42, 0.09, 54); break;
    case 'won': ping(440, 0.85, 0.14, 880); break;
  }
}

export function footstep(time, speed) {
  if (time < nextStep || speed < 1) return;
  nextStep = time + (speed > 6 ? 0.29 : 0.42);
  hiss(0.12, 0.095, 470);
}
