/**
 * 精灵图动画引擎
 * spritesheet.webp = 1536 x 1872，网格 192 x 208，8 列 x 9 行。
 * 每行是一组动画，实际帧数见下表（行尾空格子不使用）。
 */
const SHEET = { cw: 192, ch: 208, cols: 8, rows: 9 };

const ANIMS = {
  idle:  { row: 0, frames: 6, fps: 5,  loop: true  },  // 站立 / 眨眼
  walk:  { row: 1, frames: 8, fps: 10, loop: true  },  // 走路（侧身）
  run:   { row: 2, frames: 8, fps: 14, loop: true  },  // 奔跑
  wave:  { row: 3, frames: 4, fps: 6,  loop: false },  // 打招呼
  jump:  { row: 4, frames: 5, fps: 9,  loop: false },  // 跳跃
  cry:   { row: 5, frames: 8, fps: 5,  loop: true  },  // 难过 / 哭
  happy: { row: 6, frames: 6, fps: 7,  loop: true  },  // 开心
  dance: { row: 7, frames: 6, fps: 9,  loop: true  },  // 跳舞
  react: { row: 8, frames: 6, fps: 5,  loop: false },  // 各种反应表情
  // 复用现有帧做出的“派生动画”
  sleep: { row: 5, frames: 2, fps: 1.2, loop: true, offset: 3 }, // 趴着睡
  blink: { row: 0, frames: 2, fps: 3,  loop: true, offset: 2 },
  shy:   { row: 8, frames: 2, fps: 3,  loop: true, offset: 1 },
  think: { row: 8, frames: 2, fps: 2,  loop: true, offset: 3 }
};

class SpriteAnimator {
  constructor(el) {
    this.el = el;
    this.name = null;
    this.frame = 0;
    this.acc = 0;
    this.last = performance.now();
    this.onEnd = null;
    this.play('idle');
  }

  play(name, { force = false, onEnd = null } = {}) {
    if (!ANIMS[name]) name = 'idle';
    if (this.name === name && !force) {
      if (onEnd) this.onEnd = onEnd;
      return;
    }
    this.name = name;
    this.def = ANIMS[name];
    this.frame = 0;
    this.acc = 0;
    this.finished = false;
    this.onEnd = onEnd;
    this.draw();
  }

  /** 播一次非循环动画，结束后回到 idle（或指定动画） */
  playOnce(name, next = 'idle') {
    this.play(name, { force: true, onEnd: () => this.play(next) });
  }

  tick(now) {
    const dt = (now - this.last) / 1000;
    this.last = now;
    if (!this.def) return;

    this.acc += dt;
    const step = 1 / this.def.fps;
    while (this.acc >= step) {
      this.acc -= step;
      this.frame++;
      if (this.frame >= this.def.frames) {
        if (this.def.loop) {
          this.frame = 0;
        } else {
          this.frame = this.def.frames - 1;
          if (!this.finished) {
            this.finished = true;
            const cb = this.onEnd;
            this.onEnd = null;
            if (cb) cb();
          }
          return;
        }
      }
      this.draw();
    }
  }

  draw() {
    const col = (this.def.offset || 0) + this.frame;
    const x = -col * SHEET.cw;
    const y = -this.def.row * SHEET.ch;
    this.el.style.backgroundPosition = `${x}px ${y}px`;
  }

  setFlip(flip) {
    this.el.classList.toggle('flip', !!flip);
  }
}

window.SpriteAnimator = SpriteAnimator;
window.ANIMS = ANIMS;
window.SHEET = SHEET;
