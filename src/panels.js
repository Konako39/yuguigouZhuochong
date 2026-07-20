/** 可拖动的浮动面板系统 */

const openPanels = new Map();

function closePanel(id) {
  const p = openPanels.get(id);
  if (p) { p.remove(); openPanels.delete(id); }
}

function createPanel(id, title, bodyHTML, opts = {}) {
  closePanel(id);

  const el = document.createElement('div');
  el.className = 'panel';
  el.dataset.id = id;
  el.style.width = (opts.width || 320) + 'px';

  const pet = window.PET;
  const px = pet ? pet.x : window.innerWidth / 2;
  const py = pet ? pet.y : window.innerHeight / 2;
  let left = Math.min(px + 180, window.innerWidth - (opts.width || 320) - 20);
  let top = Math.max(20, Math.min(py - 120, window.innerHeight - 380));
  if (left < 20) left = 20;
  el.style.left = left + 'px';
  el.style.top = top + 'px';

  el.innerHTML = `
    <div class="panel-head">
      <span>${title}</span>
      <span class="panel-close">✕</span>
    </div>
    <div class="panel-body">${bodyHTML}</div>`;

  el.querySelector('.panel-close').onclick = () => {
    FX.sfx('click');
    if (opts.onClose) opts.onClose();
    closePanel(id);
  };

  // 拖动面板
  const head = el.querySelector('.panel-head');
  head.onmousedown = (e) => {
    if (e.target.classList.contains('panel-close')) return;
    const ox = e.clientX - el.offsetLeft;
    const oy = e.clientY - el.offsetTop;
    const move = (ev) => {
      el.style.left = Math.max(0, Math.min(ev.clientX - ox, window.innerWidth - el.offsetWidth)) + 'px';
      el.style.top = Math.max(0, Math.min(ev.clientY - oy, window.innerHeight - 60)) + 'px';
    };
    const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  };

  document.getElementById('panels').appendChild(el);
  openPanels.set(id, el);
  return el;
}

/* ============ 聊天面板 ============ */
function panelChat() {
  const el = createPanel('chat', '💬 和玉桂狗聊天', `
    <div class="chat-log" id="chatLog"></div>
    <div class="chat-input-row">
      <input class="field" id="chatInput" placeholder="说点什么吧…" autocomplete="off" />
      <button class="btn" id="chatSend">发送</button>
    </div>
    <div class="tip" id="chatTip"></div>
  `, { width: 340 });

  const log = el.querySelector('#chatLog');
  const input = el.querySelector('#chatInput');
  const tip = el.querySelector('#chatTip');

  // 恢复历史
  const hist = window.STORE.chatLog || [];
  hist.slice(-30).forEach(m => addMsg(m.role === 'user' ? 'me' : 'pet', m.text));
  if (!hist.length) addMsg('sys', '和我聊天吧～我会记住你说过的重要的事哦');

  if (!window.hasApiKey()) {
    tip.innerHTML = '⚠️ 还没设置 API Key，<a class="link" id="goSet">点这里设置</a>';
    tip.querySelector('#goSet').onclick = () => panelSettings();
  }

  function addMsg(who, text) {
    const d = document.createElement('div');
    d.className = 'chat-msg ' + who;
    d.textContent = text;
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
    return d;
  }

  async function send() {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    addMsg('me', text);
    FX.sfx('click');

    const thinking = addMsg('pet', '……');
    window.PET.think();

    const history = (window.STORE.chatLog || []).slice(-20).map(m => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: m.text
    }));

    const res = await window.pet.chat(text, history);
    thinking.remove();

    if (!res.ok) {
      if (res.error === 'NO_KEY') {
        addMsg('sys', '呜…我还没有连上大脑，先去设置里填 API Key 好不好？');
        panelSettings();
      } else {
        addMsg('sys', '出错了：' + res.error);
      }
      window.PET.setAnim('cry');
      setTimeout(() => window.PET.setAnim('idle'), 2000);
      return;
    }

    // 处理 AI 返回的动作
    let spoken = res.text;
    for (const a of res.actions || []) {
      if (a.kind === 'say' && a.text && !spoken) spoken = a.text;
      window.PET.applyAction(a);
    }

    if (spoken) {
      addMsg('pet', spoken);
      window.PET.say(spoken, 6000);
    }
    window.PET.gainAffection(1);

    window.STORE.chatLog.push({ role: 'user', text });
    if (spoken) window.STORE.chatLog.push({ role: 'assistant', text: spoken });
    if (window.STORE.chatLog.length > 100) window.STORE.chatLog.splice(0, 20);
    window.saveStore();
  }

  el.querySelector('#chatSend').onclick = send;
  input.onkeydown = (e) => { if (e.key === 'Enter') send(); };
  setTimeout(() => input.focus(), 60);
}

/* ============ 养成状态面板 ============ */
function panelStatus() {
  const s = window.STORE.stats;
  const days = Math.max(1, Math.floor((Date.now() - new Date(s.birthday)) / 86400000) + 1);
  const bar = (cls, label, val, max = 100) => `
    <div class="stat-row">
      <div class="stat-label"><span>${label}</span><span>${Math.round(val)}/${max}</span></div>
      <div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, val / max * 100))}%"></i></div>
    </div>`;

  const el = createPanel('status', '📊 玉桂狗的状态', `
    <div class="center" style="margin-bottom:14px">
      <div style="font-size:20px;font-weight:800;color:#6b8cba">Lv.${s.level} ${window.STORE.settings.petName}</div>
      <div class="tip">已经陪伴你 ${days} 天啦</div>
    </div>
    ${bar('affection', '💗 好感度', s.affection, s.level * 100)}
    ${bar('mood', '😊 心情', s.mood)}
    ${bar('energy', '⚡ 精力', s.energy)}
    ${bar('hunger', '🍪 饱食度', s.hunger)}
    <div class="tip" style="margin-top:12px">
      摸头 ${s.pets} 次　·　喂食 ${s.feeds} 次<br>
      经验 ${s.exp} / ${s.level * 100}
    </div>
    <div class="chat-input-row" style="margin-top:14px">
      <button class="btn" id="btnFeed">🍪 喂饼干</button>
      <button class="btn ghost" id="btnPlay">🎾 陪玩</button>
    </div>
  `, { width: 300 });

  el.querySelector('#btnFeed').onclick = () => { window.PET.feed(); closePanel('status'); };
  el.querySelector('#btnPlay').onclick = () => { window.PET.play(); closePanel('status'); };
}

/* ============ 待办清单 ============ */
function panelTodo() {
  const render = () => {
    const list = window.STORE.todos;
    const items = list.length
      ? list.map(t => `
        <div class="todo-item ${t.done ? 'done' : ''}" data-id="${t.id}">
          <span class="todo-check">${t.done ? '☑️' : '⬜'}</span>
          <span>${escapeHTML(t.text)}</span>
          <span class="todo-x">✕</span>
        </div>`).join('')
      : '<div class="tip center">还没有待办事项～<br>也可以直接在聊天里跟我说「记得帮我买牛奶」</div>';

    const el = createPanel('todo', '📝 待办清单', `
      <div id="todoList">${items}</div>
      <div class="chat-input-row">
        <input class="field" id="todoInput" placeholder="添加一件事…" />
        <button class="btn" id="todoAdd">＋</button>
      </div>
      <div class="tip">完成 ${list.filter(t => t.done).length} / ${list.length}</div>
    `);

    el.querySelectorAll('.todo-item').forEach(row => {
      const id = row.dataset.id;
      row.querySelector('.todo-check').onclick = () => {
        const t = window.STORE.todos.find(x => String(x.id) === id);
        t.done = !t.done;
        if (t.done) { FX.sfx('happy'); window.PET.cheer(); window.PET.gainAffection(2); }
        window.saveStore();
        render();
      };
      row.querySelector('.todo-x').onclick = () => {
        window.STORE.todos = window.STORE.todos.filter(x => String(x.id) !== id);
        window.saveStore();
        render();
      };
    });

    const input = el.querySelector('#todoInput');
    const add = () => {
      const v = input.value.trim();
      if (!v) return;
      window.STORE.todos.push({ id: Date.now(), text: v, done: false });
      window.saveStore();
      FX.sfx('pop');
      render();
    };
    el.querySelector('#todoAdd').onclick = add;
    input.onkeydown = e => { if (e.key === 'Enter') add(); };
  };
  render();
}

/* ============ 番茄钟 ============ */
let pomoState = null;

function panelPomodoro(autoMinutes) {
  const el = createPanel('pomodoro', '🍅 番茄钟', `
    <div class="pomo">
      <div class="pomo-time" id="pomoTime">25:00</div>
      <div class="pomo-state" id="pomoState">准备开始专注</div>
      <div class="pomo-btns">
        <button class="btn" id="pomoStart">开始</button>
        <button class="btn ghost" id="pomoReset">重置</button>
      </div>
      <div class="chat-input-row" style="margin-top:14px">
        <input class="field" id="pomoMin" type="number" min="1" max="120" value="25" />
        <span style="align-self:center;color:#9fb2c8">分钟</span>
      </div>
      <div class="tip">专注期间我会安静地陪着你，结束时叫你休息～</div>
    </div>
  `, { width: 280, onClose: () => { /* 计时继续在后台跑 */ } });

  const timeEl = el.querySelector('#pomoTime');
  const stateEl = el.querySelector('#pomoState');
  const minEl = el.querySelector('#pomoMin');

  const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  function paint() {
    if (!pomoState) return;
    timeEl.textContent = fmt(Math.max(0, pomoState.left));
    stateEl.textContent = pomoState.phase === 'work'
      ? (pomoState.running ? '专注中…加油！' : '已暂停')
      : '休息一下吧～';
    el.querySelector('#pomoStart').textContent = pomoState.running ? '暂停' : '开始';
  }

  function start(mins) {
    pomoState = { left: mins * 60, total: mins * 60, phase: 'work', running: true };
    window.PET.setAnim('idle');
    window.PET.say('好！我陪你专注 ' + mins + ' 分钟～', 3000);
    FX.sfx('chime');
    paint();
  }

  el.querySelector('#pomoStart').onclick = () => {
    FX.sfx('click');
    if (!pomoState || pomoState.left <= 0) start(parseInt(minEl.value) || 25);
    else pomoState.running = !pomoState.running;
    paint();
  };
  el.querySelector('#pomoReset').onclick = () => { pomoState = null; timeEl.textContent = '25:00'; stateEl.textContent = '准备开始专注'; el.querySelector('#pomoStart').textContent = '开始'; };

  if (pomoState) paint();
  if (autoMinutes) { minEl.value = autoMinutes; start(autoMinutes); }

  // 面板打开期间刷新显示
  const iv = setInterval(() => {
    if (!openPanels.has('pomodoro')) { clearInterval(iv); return; }
    paint();
  }, 500);
}

/** 由主循环每秒调用，保证面板关闭后计时仍继续 */
function pomodoroTick() {
  if (!pomoState || !pomoState.running) return;
  pomoState.left--;
  if (pomoState.left > 0) return;

  if (pomoState.phase === 'work') {
    pomoState.phase = 'break';
    pomoState.left = 5 * 60;
    window.PET.say('叮！专注结束啦，站起来动一动吧～', 8000);
    window.PET.cheer();
    FX.sfx('alarm');
    window.PET.gainAffection(5);
  } else {
    pomoState = null;
    window.PET.say('休息好了～要再来一轮吗？', 6000);
    FX.sfx('chime');
  }
}

/* ============ 设置 ============ */
async function panelSettings() {
  const s = window.STORE.settings;
  const { providers } = await window.pet.providers();

  const el = createPanel('settings', '⚙️ 设置', `
    <div style="margin-bottom:12px">
      <div style="margin-bottom:6px">AI 服务商</div>
      <select class="field" id="setProvider" style="width:100%">
        ${providers.map(p => `<option value="${p.id}">${p.label}</option>`).join('')}
      </select>
    </div>
    <div style="margin-bottom:12px">
      <div style="margin-bottom:6px" id="setKeyLabel">API Key</div>
      <input class="field" id="setKey" type="password" style="width:100%" placeholder="" />
      <div class="tip" id="setKeyTip"></div>
    </div>
    <div style="margin-bottom:12px">
      <div style="margin-bottom:6px">模型</div>
      <select class="field" id="setModel" style="width:100%"></select>
    </div>
    <div style="margin-bottom:12px">
      <div style="margin-bottom:6px">它的名字</div>
      <input class="field" id="setName" style="width:100%" value="${escapeAttr(s.petName)}" />
    </div>
    <div class="chat-input-row">
      <button class="btn" id="setSave">保存</button>
      <button class="btn ghost" id="setForget">清空记忆</button>
    </div>
    <div class="tip" id="setMsg"></div>
  `, { width: 330 });

  const provSel = el.querySelector('#setProvider');
  const keyIn = el.querySelector('#setKey');
  const modelSel = el.querySelector('#setModel');

  // 每个服务商的 key 分开存，切换时不会互相覆盖
  const draftKeys = Object.assign({ deepseek: '', anthropic: '' }, s.keys || {});
  let curProv = s.provider || 'deepseek';
  provSel.value = curProv;

  function renderProvider(keepModel) {
    const p = providers.find(x => x.id === curProv);
    el.querySelector('#setKeyLabel').textContent = `${p.label} API Key`;
    keyIn.value = draftKeys[curProv] || '';
    keyIn.placeholder = curProv === 'deepseek' ? 'sk-...' : 'sk-ant-...';
    el.querySelector('#setKeyTip').innerHTML =
      `在 <a class="link" data-url="${p.keyURL}">${new URL(p.keyURL).host}</a> 获取，` +
      `也可以改用环境变量 <code>${p.envKey}</code>。`;
    el.querySelector('#setKeyTip a').onclick = (e) => window.pet.openExternal(e.target.dataset.url);

    modelSel.innerHTML = p.models.map(([id, label]) => `<option value="${id}">${label}</option>`).join('');
    if (keepModel && p.models.some(([id]) => id === s.model)) modelSel.value = s.model;
    else modelSel.value = p.models[0][0];
  }
  renderProvider(true);

  provSel.onchange = () => {
    draftKeys[curProv] = keyIn.value.trim();   // 先存住当前输入
    curProv = provSel.value;
    renderProvider(false);
  };

  el.querySelector('#setSave').onclick = () => {
    draftKeys[curProv] = keyIn.value.trim();
    s.provider = curProv;
    s.keys = draftKeys;
    s.model = modelSel.value;
    s.petName = el.querySelector('#setName').value.trim() || '玉桂狗';
    window.saveStore();
    const p = providers.find(x => x.id === curProv);
    el.querySelector('#setMsg').textContent =
      `✅ 已保存！现在用的是 ${p.label} · ${s.model}`;
    FX.sfx('happy');
    window.PET.cheer();
  };

  el.querySelector('#setForget').onclick = () => {
    window.STORE.memories = [];
    window.STORE.chatLog = [];
    window.saveStore();
    el.querySelector('#setMsg').textContent = '记忆已清空…（呜）';
    window.PET.setAnim('cry');
    setTimeout(() => window.PET.setAnim('idle'), 2500);
  };
}

/* ---------- 工具 ---------- */
function escapeHTML(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function escapeAttr(s) { return escapeHTML(s); }

window.Panels = {
  createPanel, closePanel, openPanels,
  panelChat, panelStatus, panelTodo, panelPomodoro, panelSettings,
  pomodoroTick, escapeHTML
};
