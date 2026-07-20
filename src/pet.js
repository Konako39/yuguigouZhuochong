/** 玉桂狗桌宠核心：状态机、物理、交互 */

const petEl = document.getElementById('pet');
const spriteEl = document.getElementById('sprite');
const shadowEl = document.getElementById('shadow');
const bubbleEl = document.getElementById('bubble');
const bubbleText = document.getElementById('bubbleText');
const ctxMenu = document.getElementById('ctxMenu');

const W = 192, H = 208;          // 单帧原始尺寸
const GRAVITY = 2100;            // px/s²
const BOUNCE = 0.42;

window.STORE = null;
window.__soundOn = true;

const Pet = {
  x: 0, y: 0, vx: 0, vy: 0,
  scale: 1,
  facing: 1,                     // 1 = 朝右
  onGround: false,
  state: 'idle',
  dragging: false,
  followMouse: false,
  sleeping: false,
  target: null,
  stateTimer: 0,
  lastInteract: Date.now(),
  bubbleTimer: null,
  anim: null,

  /* ---------- 初始化 ---------- */
  async init() {
    window.STORE = await window.pet.getStore();
    this.applySettings(window.STORE.settings);

    const info = await window.pet.screenInfo();
    this.screen = info.workArea;

    this.x = this.screen.width * 0.75;
    this.y = this.floorY();
    this.anim = new SpriteAnimator(spriteEl);

    this.recoverOfflineState();
    this.bindEvents();
    this.loop();
    this.startTimers();

    setTimeout(() => {
      this.setAnim('wave');
      this.say(this.greetWord(), 5000);
      FX.sfx('happy');
      FX.burst('hearts', this.x + W / 2 * this.scale, this.y + 40, 5);
    }, 700);
  },

  floorY() {
    return this.screen.height - H * this.scale - 4;
  },

  greetWord() {
    const h = new Date().getHours();
    const name = window.STORE.settings.petName;
    if (h < 5) return '这么晚还没睡呀…';
    if (h < 11) return '早安！今天也要加油哦～';
    if (h < 14) return '中午好～吃饭了吗？';
    if (h < 18) return '下午好呀！';
    if (h < 23) return '晚上好～我在这里陪你';
    return '夜深了，注意休息哦';
  },

  /** 根据离线时长恢复饥饿/精力 */
  recoverOfflineState() {
    const s = window.STORE.stats;
    const hours = (Date.now() - new Date(s.lastSeen)) / 3600000;
    if (hours > 0.2) {
      s.hunger = Math.max(0, s.hunger - hours * 4);
      s.energy = Math.min(100, s.energy + hours * 8);
      s.mood = hours > 24 ? Math.max(20, s.mood - 15) : s.mood;
    }
    s.lastSeen = new Date().toISOString();
  },

  applySettings(s) {
    this.scale = s.scale;
    window.__soundOn = s.soundOn;
    petEl.style.opacity = s.opacity;
    spriteEl.className = 'sprite theme-' + s.theme;
    petEl.style.transform = `scale(${this.scale})`;
    petEl.style.transformOrigin = '0 0';
    if (this.screen) this.y = Math.min(this.y, this.floorY());
    if (s.theme === 'sakura') FX.ambient('sakura', 9000);
    if (s.theme === 'night') FX.ambient('snow', 9000);
  },

  /* ---------- 动画封装 ---------- */
  setAnim(name, opts) {
    if (this.sleeping && name !== 'sleep' && name !== 'wave') return;
    this.state = name;
    this.anim.play(name, opts);
  },

  once(name, next = 'idle') {
    this.state = name;
    this.anim.play(name, { force: true, onEnd: () => { this.state = next; this.anim.play(next); } });
  },

  /* ---------- 说话 ---------- */
  say(text, ms = 4000, thinking = false) {
    if (!text) return;
    clearTimeout(this.bubbleTimer);
    bubbleText.textContent = text;
    bubbleEl.classList.toggle('thinking', thinking);
    bubbleEl.classList.remove('hidden');
    this.positionBubble();
    this.bubbleTimer = setTimeout(() => bubbleEl.classList.add('hidden'), ms);
  },

  think() { this.say('思考中…', 30000, true); this.setAnim('think'); },

  positionBubble() {
    if (bubbleEl.classList.contains('hidden')) return;
    const bw = bubbleEl.offsetWidth || 200;
    const bh = bubbleEl.offsetHeight || 50;
    let bx = this.x + (W * this.scale) / 2 - 34;
    let by = this.y - bh - 8;
    bx = Math.max(8, Math.min(bx, window.innerWidth - bw - 8));
    if (by < 8) by = this.y + H * this.scale + 8;
    bubbleEl.style.left = bx + 'px';
    bubbleEl.style.top = by + 'px';
  },

  /* ---------- 养成数值 ---------- */
  gainAffection(n) {
    const s = window.STORE.stats;
    s.affection += n;
    s.exp += n;
    while (s.exp >= s.level * 100) {
      s.exp -= s.level * 100;
      s.level++;
      this.say(`🎉 升到 Lv.${s.level} 啦！`, 6000);
      FX.burst('stars', this.x + 96 * this.scale, this.y + 30, 14);
      FX.sfx('win');
      this.cheer();
    }
    window.saveStore();
  },

  cheer() {
    this.setAnim('happy');
    FX.burst('hearts', this.x + 96 * this.scale, this.y + 50 * this.scale, 6);
    clearTimeout(this._cheerT);
    this._cheerT = setTimeout(() => { if (!this.sleeping) this.setAnim('idle'); }, 2600);
  },

  jumpUp() {
    if (!this.onGround) return;
    this.vy = -800;
    this.onGround = false;
    this.once('jump', 'idle');
    FX.sfx('jump');
  },

  feed() {
    const s = window.STORE.stats;
    s.hunger = Math.min(100, s.hunger + 25);
    s.mood = Math.min(100, s.mood + 10);
    s.feeds++;
    this.gainAffection(3);
    this.setAnim('happy');
    FX.burst('food', this.x + 96 * this.scale, this.y + 90 * this.scale, 5);
    FX.sfx('eat');
    this.say(['好好吃！谢谢你～', '呜哇是肉桂卷！', '还想再吃一个…', '嘿嘿，最喜欢你了'][Math.floor(Math.random() * 4)], 4000);
    setTimeout(() => { if (!this.sleeping) this.setAnim('idle'); }, 3000);
  },

  play() {
    const s = window.STORE.stats;
    if (s.energy < 15) {
      this.setAnim('cry');
      this.say('呜…我好累，让我休息一下嘛', 4000);
      setTimeout(() => this.setAnim('idle'), 2500);
      return;
    }
    s.energy = Math.max(0, s.energy - 12);
    s.mood = Math.min(100, s.mood + 15);
    this.gainAffection(3);
    this.setAnim('dance');
    FX.burst('note', this.x + 96 * this.scale, this.y + 40, 6);
    FX.sfx('happy');
    this.say('好耶！一起玩～', 4000);
    setTimeout(() => { if (!this.sleeping) this.setAnim('idle'); }, 4500);
  },

  sleep() {
    this.sleeping = true;
    this.vx = 0;
    this.target = null;
    this.state = 'sleep';
    this.anim.play('sleep');
    this.say('晚安…zzZ', 4000);
    FX.burst('sleep', this.x + 96 * this.scale, this.y + 20, 3);
    this._sleepFx = setInterval(() => {
      if (!this.sleeping) return clearInterval(this._sleepFx);
      FX.burst('sleep', this.x + 120 * this.scale, this.y + 20, 1);
    }, 3500);
  },

  wake() {
    if (!this.sleeping) return;
    this.sleeping = false;
    clearInterval(this._sleepFx);
    window.STORE.stats.energy = Math.min(100, window.STORE.stats.energy + 30);
    this.once('wave', 'idle');
    this.say('唔…早安～', 3500);
  },

  /* ---------- AI 动作执行 ---------- */
  applyAction(a) {
    if (a.kind === 'act') {
      if (a.animation === 'sleep') this.sleep();
      else {
        this.wake();
        const looping = ANIMS[a.animation]?.loop;
        if (looping) {
          this.setAnim(a.animation);
          setTimeout(() => { if (!this.sleeping) this.setAnim('idle'); }, 3500);
        } else {
          this.once(a.animation, 'idle');
        }
      }
      if (a.effect && a.effect !== 'none') {
        FX.burst(a.effect, this.x + 96 * this.scale, this.y + 50 * this.scale, 6);
      }
      if (typeof a.moodDelta === 'number') {
        const s = window.STORE.stats;
        s.mood = Math.max(0, Math.min(100, s.mood + a.moodDelta));
      }
    } else if (a.kind === 'reminder') {
      window.Features.addReminder(a.text, a.minutes);
    } else if (a.kind === 'pomodoro') {
      window.Panels.panelPomodoro(a.minutes);
    } else if (a.kind === 'refresh' && a.what === 'todo') {
      window.pet.getStore().then(s => { window.STORE.todos = s.todos; });
    }
  },

  /* ---------- 交互 ---------- */
  bindEvents() {
    let patCount = 0, lastPatX = 0, patTimer = null;

    // 鼠标穿透管理：只有指针在可交互元素上时才接收点击
    document.addEventListener('mousemove', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      const over = this.hitTest(e.clientX, e.clientY);
      if (over !== this._lastOver) {
        this._lastOver = over;
        window.pet.setIgnoreMouse(!over);
      }

      // 摸头：在头部区域来回移动
      if (!this.dragging && this.overHead(e.clientX, e.clientY)) {
        if (Math.abs(e.clientX - lastPatX) > 6) {
          patCount++;
          lastPatX = e.clientX;
          clearTimeout(patTimer);
          patTimer = setTimeout(() => { patCount = 0; }, 700);
          if (patCount >= 5) {
            patCount = 0;
            this.headPat();
          }
        }
      }

      if (this.dragging) {
        this.x = e.clientX - this.dragDX;
        this.y = e.clientY - this.dragDY;
        this.vx = (this.x - this.lastDragX) * 12;
        this.vy = (this.y - this.lastDragY) * 12;
        this.lastDragX = this.x;
        this.lastDragY = this.y;
      }
    });

    petEl.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      this.lastInteract = Date.now();
      this.wake();
      this.dragging = true;
      this.onGround = false;
      this.target = null;
      this.dragDX = e.clientX - this.x;
      this.dragDY = e.clientY - this.y;
      this.lastDragX = this.x;
      this.lastDragY = this.y;
      spriteEl.classList.add('dragging');
      this.setAnim('react');
      FX.sfx('pop');
      e.preventDefault();
    });

    document.addEventListener('mouseup', () => {
      if (!this.dragging) return;
      this.dragging = false;
      spriteEl.classList.remove('dragging');
      // 限制抛出速度
      this.vx = Math.max(-1600, Math.min(1600, this.vx));
      this.vy = Math.max(-1600, Math.min(1600, this.vy));
      if (Math.abs(this.vx) > 400 || Math.abs(this.vy) > 400) {
        this.once('jump', 'idle');
        this.say('呜哇——！', 2000);
      } else {
        this.setAnim('idle');
      }
    });

    // 双击 = 开心
    petEl.addEventListener('dblclick', () => {
      this.lastInteract = Date.now();
      this.cheer();
      FX.sfx('happy');
      this.gainAffection(1);
      this.say(['嘿嘿～', '你戳我干嘛呀', '好开心！', '再来一次！'][Math.floor(Math.random() * 4)], 2500);
    });

    // 右键菜单
    petEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.showMenu(e.clientX, e.clientY);
    });

    document.addEventListener('mousedown', (e) => {
      if (!ctxMenu.contains(e.target)) ctxMenu.classList.add('hidden');
    });

    // 滚轮调整大小
    petEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      const s = window.STORE.settings;
      s.scale = Math.max(0.5, Math.min(2.2, s.scale + (e.deltaY < 0 ? 0.1 : -0.1)));
      this.applySettings(s);
      window.saveStore();
    }, { passive: false });

    // 主进程命令
    window.pet.onCommand(p => this.handleCommand(p));
    window.pet.onSettings(s => { window.STORE.settings = s; this.applySettings(s); });
    window.pet.onTrayPoke(() => { this.wake(); this.cheer(); this.say('我在这儿～', 3000); });

    // 快捷键
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.altKey) {
        if (e.key === 'c') window.Panels.panelChat();
        if (e.key === 'h') { petEl.classList.toggle('hidden'); }
      }
      if (e.key === 'Escape') {
        ctxMenu.classList.add('hidden');
        [...window.Panels.openPanels.keys()].forEach(k => window.Panels.closePanel(k));
      }
    });

    window.addEventListener('resize', async () => {
      const info = await window.pet.screenInfo();
      this.screen = info.workArea;
    });
  },

  headPat() {
    this.lastInteract = Date.now();
    const s = window.STORE.stats;
    s.pets++;
    s.mood = Math.min(100, s.mood + 4);
    this.gainAffection(1);
    this.setAnim('happy');
    FX.burst('hearts', this.mouseX, this.mouseY - 10, 4);
    FX.sfx('pet');
    if (s.pets % 10 === 0) {
      this.say(['好舒服～再摸摸', '嘿嘿嘿…', '最喜欢被摸头了！', '呜…好幸福'][Math.floor(Math.random() * 4)], 3000);
    }
    clearTimeout(this._patT);
    this._patT = setTimeout(() => { if (!this.sleeping) this.setAnim('idle'); }, 2200);
  },

  /** 判断某点是否落在可交互区域（决定是否穿透） */
  hitTest(x, y) {
    if (!petEl.classList.contains('hidden')) {
      const r = petEl.getBoundingClientRect();
      // 精灵四周留一点空白，缩小实际判定框
      const pad = 26 * this.scale;
      if (x > r.left + pad && x < r.right - pad && y > r.top + pad * 0.6 && y < r.bottom) return true;
    }
    if (!ctxMenu.classList.contains('hidden') && inRect(ctxMenu, x, y)) return true;
    for (const p of window.Panels.openPanels.values()) if (inRect(p, x, y)) return true;
    return false;
  },

  overHead(x, y) {
    const r = petEl.getBoundingClientRect();
    return x > r.left + 30 * this.scale && x < r.right - 30 * this.scale &&
           y > r.top + 10 * this.scale && y < r.top + 80 * this.scale;
  },

  /* ---------- 右键菜单 ---------- */
  showMenu(x, y) {
    const F = window.Features, P = window.Panels;
    const items = [
      ['💬', '聊天', () => P.panelChat()],
      ['🍪', '喂饼干', () => this.feed()],
      ['🎾', '陪我玩', () => this.play()],
      ['👋', '打招呼', () => { this.once('wave', 'idle'); this.say(this.greetWord(), 4000); FX.sfx('happy'); }],
      null,
      ['🔢', '猜数字', () => F.gameGuess()],
      ['✊', '石头剪刀布', () => F.gameRPS()],
      ['🍪', '接饼干', () => F.gameCatch()],
      null,
      ['🍅', '番茄钟', () => P.panelPomodoro()],
      ['📝', '待办清单', () => P.panelTodo()],
      ['🔮', '今日运势', () => F.showFortune()],
      ['📊', '状态', () => P.panelStatus()],
      null,
      [this.followMouse ? '🛑' : '🐾', this.followMouse ? '别跟着我' : '跟着鼠标', () => {
        this.followMouse = !this.followMouse;
        this.say(this.followMouse ? '好！我跟着你～' : '好吧…', 3000);
      }],
      [this.sleeping ? '☀️' : '😴', this.sleeping ? '起床' : '去睡觉', () => this.sleeping ? this.wake() : this.sleep()],
      ['⚙️', '设置', () => P.panelSettings()]
    ];

    ctxMenu.innerHTML = items.map(it => it
      ? `<div class="ctx-item"><span>${it[0]} ${it[1]}</span></div>`
      : '<div class="ctx-sep"></div>').join('');

    let i = 0;
    ctxMenu.querySelectorAll('.ctx-item').forEach(node => {
      while (!items[i]) i++;
      const fn = items[i][2];
      i++;
      node.onclick = () => { ctxMenu.classList.add('hidden'); FX.sfx('click'); fn(); };
    });

    ctxMenu.classList.remove('hidden');
    ctxMenu.style.left = Math.min(x, window.innerWidth - ctxMenu.offsetWidth - 10) + 'px';
    ctxMenu.style.top = Math.min(y, window.innerHeight - ctxMenu.offsetHeight - 10) + 'px';
  },

  handleCommand(p) {
    const F = window.Features, P = window.Panels;
    switch (p.type) {
      case 'greet': this.wake(); this.once('wave', 'idle'); this.say(this.greetWord(), 5000); FX.sfx('happy'); break;
      case 'chat': P.panelChat(); break;
      case 'feed': this.feed(); break;
      case 'dance': this.play(); break;
      case 'sleep': this.sleep(); break;
      case 'fortune': F.showFortune(); break;
      case 'game':
        if (p.game === 'guess') F.gameGuess();
        if (p.game === 'rps') F.gameRPS();
        if (p.game === 'catch') F.gameCatch();
        break;
      case 'panel':
        if (p.panel === 'pomodoro') P.panelPomodoro();
        if (p.panel === 'todo') P.panelTodo();
        if (p.panel === 'status') P.panelStatus();
        if (p.panel === 'settings') P.panelSettings();
        break;
    }
  },

  /* ---------- 自主行为 ---------- */
  decide(dt) {
    if (this.dragging || this.sleeping || !this.onGround) return;

    this.stateTimer -= dt;

    if (this.followMouse) {
      const tx = this.mouseX - W * this.scale / 2;
      const dx = tx - this.x;
      if (Math.abs(dx) > 60) {
        this.facing = dx > 0 ? 1 : -1;
        this.vx = this.facing * (Math.abs(dx) > 400 ? 260 : 150);
        if (this.state !== (Math.abs(dx) > 400 ? 'run' : 'walk')) {
          this.setAnim(Math.abs(dx) > 400 ? 'run' : 'walk');
        }
      } else {
        this.vx = 0;
        if (this.state === 'walk' || this.state === 'run') this.setAnim('idle');
      }
      return;
    }

    if (this.stateTimer > 0) return;

    const roll = Math.random();
    const s = window.STORE.stats;

    if (s.energy < 18 && roll < 0.5) {
      this.sleep();
      this.stateTimer = 30;
    } else if (roll < 0.32) {
      // 走去某个地方
      const tx = 40 + Math.random() * (this.screen.width - W * this.scale - 80);
      this.target = tx;
      this.facing = tx > this.x ? 1 : -1;
      const fast = Math.random() < 0.25;
      this.vx = this.facing * (fast ? 250 : 130);
      this.setAnim(fast ? 'run' : 'walk');
      this.stateTimer = 2 + Math.random() * 3;
    } else if (roll < 0.42) {
      this.vx = 0; this.setAnim('dance'); this.stateTimer = 3 + Math.random() * 2;
      FX.burst('note', this.x + 96 * this.scale, this.y + 40, 3);
    } else if (roll < 0.5) {
      this.vx = 0; this.jumpUp(); this.stateTimer = 2;
    } else if (roll < 0.56) {
      this.vx = 0; this.once('wave', 'idle'); this.stateTimer = 3;
    } else if (roll < 0.62) {
      this.vx = 0; this.setAnim('happy'); this.stateTimer = 2.5;
    } else if (roll < 0.66 && s.mood < 40) {
      this.vx = 0; this.setAnim('cry'); this.stateTimer = 3;
      FX.burst('sweat', this.x + 130 * this.scale, this.y + 40, 2);
    } else {
      this.vx = 0;
      this.target = null;
      this.setAnim('idle');
      this.stateTimer = 2 + Math.random() * 4;
    }
  },

  /* ---------- 物理 ---------- */
  physics(dt) {
    if (this.dragging) { this.onGround = false; return; }

    const floor = this.floorY();
    const maxX = this.screen.width - W * this.scale;

    if (!this.onGround) {
      this.vy += GRAVITY * dt;
      this.vx *= 0.995;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // 到达目标点
    if (this.target !== null && this.onGround) {
      if ((this.facing > 0 && this.x >= this.target) || (this.facing < 0 && this.x <= this.target)) {
        this.target = null;
        this.vx = 0;
        this.setAnim('idle');
        this.stateTimer = 1 + Math.random() * 3;
      }
    }

    // 左右边界反弹
    if (this.x < 0) { this.x = 0; this.vx = Math.abs(this.vx) * (this.onGround ? 1 : BOUNCE); this.facing = 1; this.target = null; }
    if (this.x > maxX) { this.x = maxX; this.vx = -Math.abs(this.vx) * (this.onGround ? 1 : BOUNCE); this.facing = -1; this.target = null; }

    // 落地
    if (this.y >= floor) {
      const was = !this.onGround;
      this.y = floor;
      if (was && Math.abs(this.vy) > 250) {
        this.vy = -this.vy * BOUNCE;
        this.vx *= 0.6;
        FX.sfx('pop');
        FX.burst('sparkle', this.x + 96 * this.scale, this.y + 190 * this.scale, 3);
        if (Math.abs(this.vy) < 220) { this.vy = 0; this.onGround = true; }
      } else {
        this.vy = 0;
        if (was) { this.onGround = true; if (!this.sleeping) this.setAnim('idle'); }
        this.onGround = true;
      }
    } else if (this.y < floor - 2) {
      this.onGround = false;
    }

    if (this.y < 0) { this.y = 0; this.vy = Math.abs(this.vy) * BOUNCE; }

    // 空中且非拖拽时保持跳跃姿势
    if (!this.onGround && !this.dragging && this.state !== 'jump' && this.state !== 'react') {
      this.anim.play('jump');
      this.state = 'jump';
    }

    if (this.onGround && Math.abs(this.vx) < 5 && this.target === null &&
        (this.state === 'walk' || this.state === 'run')) {
      this.setAnim('idle');
    }
  },

  render() {
    petEl.style.transform = `translate(${Math.round(this.x)}px, ${Math.round(this.y)}px) scale(${this.scale})`;
    // 侧身动画才需要翻转
    // 素材原图朝右，所以向左走时才需要翻转
    const sideAnim = this.state === 'walk' || this.state === 'run';
    this.anim.setFlip(sideAnim && this.facing < 0);
    const h = this.floorY() - this.y;
    shadowEl.style.opacity = Math.max(0.05, 0.25 - h / 900);
    shadowEl.style.transform = `scaleX(${Math.max(0.4, 1 - h / 800)})`;
    this.positionBubble();
  },

  loop() {
    let last = performance.now();
    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.decide(dt);
      this.physics(dt);
      this.anim.tick(now);
      this.render();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  },

  /* ---------- 定时任务 ---------- */
  startTimers() {
    // 每秒：番茄钟 / 提醒
    setInterval(() => {
      window.Panels.pomodoroTick();
      window.Features.checkReminders();
    }, 1000);

    // 每 30 秒：数值衰减 + 时间检查
    setInterval(() => {
      const s = window.STORE.stats;
      s.hunger = Math.max(0, s.hunger - 0.35);
      s.energy = this.sleeping ? Math.min(100, s.energy + 1.2) : Math.max(0, s.energy - 0.25);
      if (s.hunger < 20) s.mood = Math.max(0, s.mood - 0.4);
      else if (s.hunger > 60 && s.energy > 50) s.mood = Math.min(100, s.mood + 0.2);
      s.lastSeen = new Date().toISOString();

      window.Features.checkTime();

      // 饿了会主动要吃的
      if (s.hunger < 15 && Math.random() < 0.25) {
        this.say('肚子饿了…想吃肉桂卷', 6000);
        FX.burst('food', this.x + 96 * this.scale, this.y + 60, 2);
      }

      // 夜间自动睡觉
      const h = new Date().getHours();
      if (window.STORE.settings.sleepAtNight && (h >= 1 && h < 6) && !this.sleeping) this.sleep();
      if (this.sleeping && h >= 7 && h < 23 && s.energy > 85) this.wake();

      window.saveStore();
    }, 30000);

    // 每 90 秒：随机碎碎念 / AI 主动搭话
    setInterval(async () => {
      if (this.sleeping || this.dragging) return;
      const idleMin = (Date.now() - this.lastInteract) / 60000;
      if (idleMin < 2) return;

      // 有 API Key 时，让 AI 生成更自然的自言自语
      if (window.hasApiKey() && Math.random() < 0.45) {
        const h = new Date().getHours();
        const timeOfDay = h < 6 ? '深夜' : h < 11 ? '早上' : h < 14 ? '中午' : h < 18 ? '下午' : h < 23 ? '晚上' : '深夜';
        const r = await window.pet.idleThought({ idleMinutes: Math.round(idleMin), timeOfDay });
        if (r.ok && r.text) {
          this.say(r.text, 6000);
          this.setAnim('react');
          setTimeout(() => { if (!this.sleeping) this.setAnim('idle'); }, 2500);
          return;
        }
      }
      if (Math.random() < 0.5) window.Features.randomTalk();
    }, 90000);
  }
};

/* ---------- 工具 ---------- */
function inRect(el, x, y) {
  const r = el.getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

window.saveStore = () => window.pet.setStore(window.STORE);

/** 当前服务商是否已配置 key（环境变量的情况在主进程判断，这里只看已保存的） */
window.hasApiKey = () => {
  const s = window.STORE?.settings;
  return !!(s && s.keys && s.keys[s.provider || 'deepseek']);
};
window.PET = Pet;

Pet.init();
