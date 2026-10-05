import type { SoundId } from './sounds';

// Синтезированные звуки (WebAudio, без файлов): тихие, короткие, в духе
// латуни и дерева. AudioContext создаётся лениво — браузер разрешает звук
// только после жеста пользователя, к моменту первого хода он уже был.

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(ac: AudioContext, freq: number, at: number, dur: number, type: OscillatorType, peak: number): void {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

export function playSound(id: SoundId): void {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.02;
  switch (id) {
    case 'move': // деревянный «тук» жетона о стол
      tone(ac, 190, t, 0.09, 'triangle', 0.18);
      tone(ac, 120, t + 0.01, 0.12, 'sine', 0.12);
      break;
    case 'myTurn': // латунный колокольчик
      tone(ac, 880, t, 0.6, 'sine', 0.12);
      tone(ac, 1320, t + 0.08, 0.5, 'sine', 0.06);
      break;
    case 'era': // восходящее арпеджио
      [523, 659, 784, 1047].forEach((f, i) => tone(ac, f, t + i * 0.12, 0.5, 'triangle', 0.1));
      break;
    case 'gameEnd': // аккорд
      [392, 523, 659, 784].forEach((f) => tone(ac, f, t, 1.6, 'triangle', 0.08));
      break;
  }
}

const KEY = 'brass:sound';

/** Звук включён (по умолчанию да); хранится в браузере. */
export function soundEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundEnabled(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // без localStorage настройка просто не запомнится
  }
}
