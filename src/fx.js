/** 粒子特效 + 合成音效（不依赖任何音频素材） */

const FX_SETS = {
  hearts:   ['💗', '💕', '💖', '♡'],
  stars:    ['⭐', '✨', '🌟'],
  sparkle:  ['✨', '·', '˚', '✧'],
  note:     ['♪', '♫', '♬'],
  sweat:    ['💧'],
  anger:    ['💢'],
  question: ['?', '？'],
  food:     ['🍪', '🥐', '🥛'],
  sleep:    ['💤'],
  sakura:   ['🌸', '🌷'],
  snow:     ['❄']
};

const fxLayer = () => document.getElementById('fx');

function burst(kind, x, y, count = 6) {
  const set = FX_SETS[kind];
  if (!set) return;
  const layer = fxLayer();
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    p.textContent = set[Math.floor(Math.random() * set.length)];
    p.style.left = (x + (Math.random() - 0.5) * 70) + 'px';
    p.style.top = (y + (Math.random() - 0.5) * 30) + 'px';
    p.style.setProperty('--dx', ((Math.random() - 0.5) * 60).toFixed(0) + 'px');
    p.style.setProperty('--rot', ((Math.random() - 0.5) * 90).toFixed(0) + 'deg');
    p.style.animationDelay = (i * 0.06) + 's';
    p.style.fontSize = (14 + Math.random() * 12) + 'px';
    layer.appendChild(p);
    setTimeout(() => p.remove(), 1600 + i * 60);
  }
}

/** 屏幕范围的飘落效果（樱花 / 下雪），持续 duration 毫秒 */
let ambientTimer = null;
function ambient(kind, duration = 12000) {
  if (ambientTimer) clearInterval(ambientTimer);
  const set = FX_SETS[kind];
  if (!set) return;
  const layer = fxLayer();
  const spawn = () => {
    const p = document.createElement('div');
    p.className = 'falling';
    p.textContent = set[Math.floor(Math.random() * set.length)];
    p.style.left = Math.random() * 100 + 'vw';
    const dur = 6 + Math.random() * 6;
    p.style.animationDuration = dur + 's';
    p.style.fontSize = (12 + Math.random() * 12) + 'px';
    p.style.opacity = 0.5 + Math.random() * 0.4;
    layer.appendChild(p);
    setTimeout(() => p.remove(), dur * 1000 + 200);
  };
  for (let i = 0; i < 8; i++) setTimeout(spawn, i * 300);
  ambientTimer = setInterval(spawn, 500);
  setTimeout(() => { clearInterval(ambientTimer); ambientTimer = null; }, duration);
}

/* ---------------- 音效（Web Audio 合成） ---------------- */
let actx = null;
function ctx() {
  if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
  return actx;
}

function tone(freq, dur = 0.12, type = 'sine', gain = 0.05, delay = 0) {
  if (!window.__soundOn) return;
  try {
    const c = ctx();
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, c.currentTime + delay);
    g.gain.setValueAtTime(0, c.currentTime + delay);
    g.gain.linearRampToValueAtTime(gain, c.currentTime + delay + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + delay + dur);
    o.connect(g).connect(c.destination);
    o.start(c.currentTime + delay);
    o.stop(c.currentTime + delay + dur + 0.02);
  } catch { /* 忽略音频错误 */ }
}

const SOUNDS = {
  happy:  () => { tone(659, .1, 'sine', .05, 0); tone(784, .1, 'sine', .05, .08); tone(988, .16, 'sine', .05, .16); },
  pet:    () => { tone(880, .08, 'sine', .04); tone(1046, .1, 'sine', .035, .07); },
  pop:    () => tone(1200, .06, 'triangle', .035),
  sad:    () => { tone(440, .16, 'sine', .045); tone(330, .22, 'sine', .045, .14); },
  eat:    () => { tone(300, .05, 'square', .03); tone(260, .05, 'square', .03, .08); tone(220, .06, 'square', .03, .16); },
  jump:   () => { tone(500, .07, 'sine', .04); tone(760, .09, 'sine', .04, .06); },
  alarm:  () => { for (let i = 0; i < 3; i++) { tone(880, .12, 'sine', .06, i * .22); tone(660, .12, 'sine', .06, i * .22 + .11); } },
  click:  () => tone(700, .04, 'sine', .025),
  win:    () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, .13, 'sine', .05, i * .1)); },
  lose:   () => { [400, 340, 280].forEach((f, i) => tone(f, .16, 'triangle', .04, i * .12)); },
  chime:  () => { tone(1046, .3, 'sine', .04); tone(1318, .35, 'sine', .03, .1); }
};

function sfx(name) { (SOUNDS[name] || SOUNDS.pop)(); }

window.FX = { burst, ambient, sfx, FX_SETS };
