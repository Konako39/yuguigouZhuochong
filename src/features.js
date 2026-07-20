/** 小游戏、运势、提醒、报时等趣味功能
 *  createPanel / closePanel / escapeHTML 由 panels.js 定义为全局函数，直接使用。 */

/* ============ 猜数字 ============ */
function gameGuess() {
  const answer = 1 + Math.floor(Math.random() * 100);
  let tries = 0;

  const el = createPanel('game', '🔢 猜数字', `
    <div class="game-area">
      <div id="gTip">我想了一个 1~100 的数字，猜猜看！</div>
      <div class="chat-input-row" style="margin-top:14px">
        <input class="field" id="gInput" type="number" min="1" max="100" placeholder="输入数字" />
        <button class="btn" id="gGo">猜</button>
      </div>
      <div class="tip" id="gCount"></div>
    </div>
  `, { width: 280 });

  const tip = el.querySelector('#gTip');
  const input = el.querySelector('#gInput');

  const guess = () => {
    const v = parseInt(input.value);
    if (!v || v < 1 || v > 100) return;
    tries++;
    el.querySelector('#gCount').textContent = `已经猜了 ${tries} 次`;
    input.value = '';
    input.focus();

    if (v === answer) {
      tip.textContent = `🎉 就是 ${answer}！你只用了 ${tries} 次，好厉害！`;
      FX.sfx('win');
      window.PET.cheer();
      window.PET.gainAffection(5);
    } else if (v < answer) {
      tip.textContent = '太小啦～再大一点！';
      FX.sfx('pop');
      window.PET.setAnim('react');
    } else {
      tip.textContent = '太大啦～再小一点！';
      FX.sfx('pop');
      window.PET.setAnim('react');
    }
  };

  el.querySelector('#gGo').onclick = guess;
  input.onkeydown = e => { if (e.key === 'Enter') guess(); };
  setTimeout(() => input.focus(), 60);
}

/* ============ 石头剪刀布 ============ */
function gameRPS() {
  let win = 0, lose = 0, draw = 0;
  const NAMES = { rock: '✊ 石头', scissors: '✌️ 剪刀', paper: '✋ 布' };
  const BEATS = { rock: 'scissors', scissors: 'paper', paper: 'rock' };

  const el = createPanel('game', '✊ 石头剪刀布', `
    <div class="game-area">
      <div id="rTip">出拳吧！我可是很会猜的哦～</div>
      <div class="rps-btns">
        <div class="rps-btn" data-v="rock">✊</div>
        <div class="rps-btn" data-v="scissors">✌️</div>
        <div class="rps-btn" data-v="paper">✋</div>
      </div>
      <div class="tip" id="rScore">0 胜 0 负 0 平</div>
    </div>
  `, { width: 280 });

  const tip = el.querySelector('#rTip');

  el.querySelectorAll('.rps-btn').forEach(btn => {
    btn.onclick = () => {
      const me = btn.dataset.v;
      const keys = Object.keys(NAMES);
      const it = keys[Math.floor(Math.random() * 3)];

      if (me === it) {
        draw++;
        tip.textContent = `我也出${NAMES[it]}，平手！`;
        window.PET.setAnim('react');
        FX.sfx('pop');
      } else if (BEATS[me] === it) {
        win++;
        tip.textContent = `我出${NAMES[it]}…你赢了！呜～`;
        window.PET.setAnim('cry');
        setTimeout(() => window.PET.setAnim('idle'), 1600);
        FX.sfx('win');
        window.PET.gainAffection(2);
      } else {
        lose++;
        tip.textContent = `我出${NAMES[it]}，我赢啦！嘿嘿～`;
        window.PET.cheer();
        FX.sfx('lose');
      }
      el.querySelector('#rScore').textContent = `${win} 胜 ${lose} 负 ${draw} 平`;
    };
  });
}

/* ============ 接饼干小游戏 ============ */
function gameCatch() {
  const el = createPanel('game', '🍪 接饼干', `
    <div class="game-area">
      <canvas class="catch-canvas" id="catchCv" width="290" height="240"></canvas>
      <div class="tip" id="cScore">用鼠标左右移动接住饼干！躲开炸弹💣</div>
    </div>
  `, { width: 320 });

  const cv = el.querySelector('#catchCv');
  const g = cv.getContext('2d');
  const scoreEl = el.querySelector('#cScore');

  let px = 145, score = 0, lives = 3, items = [], t = 0, over = false;

  cv.onmousemove = (e) => {
    const r = cv.getBoundingClientRect();
    px = (e.clientX - r.left) * (cv.width / r.width);
  };

  const loop = () => {
    if (!window.Panels.openPanels.has('game')) return;
    requestAnimationFrame(loop);
    if (over) return;

    t++;
    if (t % 32 === 0) {
      items.push({
        x: 20 + Math.random() * (cv.width - 40),
        y: -20,
        vy: 1.4 + Math.random() * 1.6 + score * 0.012,
        bomb: Math.random() < 0.22
      });
    }

    g.clearRect(0, 0, cv.width, cv.height);

    // 玉桂狗（简笔）
    g.font = '30px serif';
    g.textAlign = 'center';
    g.fillText('🐶', px, cv.height - 10);

    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.y += it.vy;
      g.font = '22px serif';
      g.fillText(it.bomb ? '💣' : '🍪', it.x, it.y);

      if (it.y > cv.height - 34 && it.y < cv.height && Math.abs(it.x - px) < 24) {
        items.splice(i, 1);
        if (it.bomb) {
          lives--;
          FX.sfx('lose');
          window.PET.setAnim('cry');
          setTimeout(() => window.PET.setAnim('idle'), 900);
          if (lives <= 0) {
            over = true;
            scoreEl.textContent = `游戏结束！得分 ${score} 分`;
            window.PET.say(`我接到了 ${score} 块饼干！`, 5000);
            window.PET.gainAffection(Math.min(10, Math.floor(score / 3)));
          }
        } else {
          score++;
          FX.sfx('eat');
          window.PET.setAnim('happy');
        }
      } else if (it.y > cv.height + 20) {
        items.splice(i, 1);
      }
    }

    if (!over) scoreEl.textContent = `得分 ${score}　❤️ x${lives}`;
  };
  loop();
}

/* ============ 今日运势 ============ */
const FORTUNES = [
  { level: '大吉', emoji: '🌟', tips: ['今天做什么都会很顺利！', '适合大胆一点～', '会有好消息找上门哦'] },
  { level: '中吉', emoji: '✨', tips: ['稳稳当当的一天', '和朋友聊聊天会很开心', '适合把拖着的事做完'] },
  { level: '小吉', emoji: '🍀', tips: ['小小的幸运在等你', '喝杯热的东西会更好', '记得看看窗外'] },
  { level: '平', emoji: '☁️', tips: ['平平淡淡也很好呀', '按自己的节奏来就好', '不用太勉强自己'] },
  { level: '小凶', emoji: '🌂', tips: ['今天早点休息比较好', '出门记得带伞', '别急，慢慢来'] }
];

function showFortune() {
  // 同一天结果固定
  const today = new Date().toDateString();
  let seed = 0;
  for (const c of today + (window.STORE.stats.birthday || '')) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  const f = FORTUNES[seed % FORTUNES.length];
  const tip = f.tips[(seed >> 5) % f.tips.length];
  const luckyNum = (seed >> 9) % 100;
  const colors = ['奶油白', '天空蓝', '樱花粉', '薄荷绿', '柠檬黄', '薰衣草紫'];
  const luckyColor = colors[(seed >> 13) % colors.length];

  createPanel('fortune', '🔮 今日运势', `
    <div class="center">
      <div style="font-size:52px">${f.emoji}</div>
      <div style="font-size:26px;font-weight:800;color:#6b8cba;margin:6px 0">${f.level}</div>
      <div style="margin:12px 0;line-height:1.8">${tip}</div>
      <div class="tip">幸运数字：${luckyNum}　·　幸运色：${luckyColor}</div>
    </div>
  `, { width: 260 });

  FX.sfx('chime');
  FX.burst('stars', window.PET.x + 96, window.PET.y + 40, 10);
  window.PET.setAnim('happy');
  setTimeout(() => window.PET.setAnim('idle'), 2500);
}

/* ============ 提醒系统 ============ */
function addReminder(text, minutes) {
  const at = Date.now() + minutes * 60000;
  window.STORE.reminders.push({ id: Date.now(), text, at });
  window.saveStore();
  window.PET.say(`好～${minutes} 分钟后提醒你「${text}」`, 5000);
  FX.sfx('chime');
}

function checkReminders() {
  const now = Date.now();
  const due = window.STORE.reminders.filter(r => r.at <= now);
  if (!due.length) return;
  window.STORE.reminders = window.STORE.reminders.filter(r => r.at > now);
  window.saveStore();
  for (const r of due) {
    window.PET.say('⏰ ' + r.text, 12000);
    window.PET.jumpUp();
    FX.sfx('alarm');
    FX.burst('stars', window.PET.x + 96, window.PET.y + 20, 8);
  }
}

/* ============ 整点报时 & 健康提醒 ============ */
let lastHour = new Date().getHours();
let lastHealthTip = Date.now();

const HOUR_WORDS = {
  0: '已经零点啦…该睡觉咯',
  1: '凌晨一点了，身体要紧呀',
  2: '两点了…真的该睡了',
  6: '早上六点，早起的人真棒！',
  7: '七点啦，吃早饭了吗？',
  8: '八点了，新的一天开始～',
  9: '九点啦，加油哦！',
  12: '十二点！该吃午饭啦',
  13: '一点了，小睡一会儿也不错',
  15: '下午三点，来点小零食？',
  18: '六点啦，晚饭时间到～',
  21: '九点了，今天辛苦啦',
  22: '十点了，准备休息了吗？',
  23: '十一点…早点睡对身体好'
};

const HEALTH_TIPS = [
  '坐了好久啦，起来走两步吧～',
  '记得喝水哦！💧',
  '看看远处，让眼睛休息一下～',
  '伸个懒腰吧，我陪你！',
  '肩膀酸不酸呀？转一转～'
];

function checkTime() {
  const h = new Date().getHours();
  if (h !== lastHour) {
    lastHour = h;
    const word = HOUR_WORDS[h];
    if (word) {
      window.PET.say(word, 8000);
      FX.sfx('chime');
      window.PET.setAnim('wave');
    }
  }

  // 每 45 分钟一次健康提醒
  if (Date.now() - lastHealthTip > 45 * 60000) {
    lastHealthTip = Date.now();
    window.PET.say(HEALTH_TIPS[Math.floor(Math.random() * HEALTH_TIPS.length)], 8000);
    window.PET.jumpUp();
  }
}

/* ============ 随机碎碎念 ============ */
const IDLE_TALK = [
  '呼…好安静呀', '在忙什么呢？', '我陪着你哦～', '想吃肉桂卷…',
  '今天天气怎么样呀', '耳朵有点痒…', '嘿嘿', '你在看什么呢？',
  '要不要摸摸我呀', '有点困了…', '你打字好快！', '不要太累哦',
  '我们认识多久啦？', '窗外是什么样子的呢'
];

function randomTalk() {
  window.PET.say(IDLE_TALK[Math.floor(Math.random() * IDLE_TALK.length)], 4000);
}

window.Features = {
  gameGuess, gameRPS, gameCatch,
  showFortune, addReminder, checkReminders, checkTime, randomTalk
};
