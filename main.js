const { app, BrowserWindow, ipcMain, screen, Tray, Menu, shell, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

let win = null;
let tray = null;
let store = {};

const STORE_PATH = path.join(app.getPath('userData'), 'pet-data.json');

/* ---------- 持久化存储 ---------- */
function loadStore() {
  try {
    store = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
  } catch {
    store = {};
  }
  store.settings = Object.assign({
    scale: 1,
    opacity: 1,
    alwaysOnTop: true,
    autoLaunch: false,
    soundOn: true,
    sleepAtNight: true,
    theme: 'normal',
    provider: 'deepseek',
    keys: { deepseek: '', anthropic: '' },
    model: 'deepseek-v4-pro',
    petName: '玉桂狗'
  }, store.settings || {});

  // 兼容旧版本：原来只有单个 apiKey 字段。按 key 前缀判断归属，
  // Anthropic 的 key 形如 sk-ant-xxx，其余按 DeepSeek 处理。
  if (store.settings.apiKey) {
    const old = store.settings.apiKey;
    const target = old.startsWith('sk-ant-') ? 'anthropic' : 'deepseek';
    store.settings.keys = store.settings.keys || { deepseek: '', anthropic: '' };
    if (!store.settings.keys[target]) store.settings.keys[target] = old;
    store.settings.provider = target;
    if (!PROVIDERS[target].models.some(([id]) => id === store.settings.model)) {
      store.settings.model = PROVIDERS[target].defaultModel;
    }
    delete store.settings.apiKey;
  }
  if (!store.settings.keys) store.settings.keys = { deepseek: '', anthropic: '' };

  // 自愈：把放错槽位的 key 挪回去（只有 Anthropic 用 sk-ant- 前缀）
  const K = store.settings.keys;
  if (K.anthropic && !K.anthropic.startsWith('sk-ant-') && !K.deepseek) {
    K.deepseek = K.anthropic;
    K.anthropic = '';
    store.settings.provider = 'deepseek';
  }
  if (K.deepseek && K.deepseek.startsWith('sk-ant-') && !K.anthropic) {
    K.anthropic = K.deepseek;
    K.deepseek = '';
    store.settings.provider = 'anthropic';
  }

  // 服务商与模型对不上时，回落到该服务商的默认模型
  const prov = PROVIDERS[store.settings.provider] ? store.settings.provider : 'deepseek';
  store.settings.provider = prov;
  if (!PROVIDERS[prov].models.some(([id]) => id === store.settings.model)) {
    store.settings.model = PROVIDERS[prov].defaultModel;
  }
  store.stats = Object.assign({
    affection: 0,   // 好感度
    mood: 80,       // 心情
    energy: 100,    // 精力
    hunger: 70,     // 饱食度
    level: 1,
    exp: 0,
    pets: 0,        // 被摸头次数
    feeds: 0,
    birthday: store.stats?.birthday || new Date().toISOString(),
    lastSeen: new Date().toISOString()
  }, store.stats || {});
  store.todos = store.todos || [];
  store.reminders = store.reminders || [];
  store.memories = store.memories || [];   // AI 长期记忆
  store.chatLog = store.chatLog || [];
  return store;
}

function saveStore() {
  try {
    fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch (e) {
    console.error('保存失败', e);
  }
}

/* ---------- 窗口 ---------- */
function createWindow() {
  const { width, height } = screen.getPrimaryDisplay().bounds;

  win = new BrowserWindow({
    x: 0,
    y: 0,
    width,
    height,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    skipTaskbar: true,
    hasShadow: false,
    fullscreenable: false,
    focusable: true,
    alwaysOnTop: store.settings.alwaysOnTop,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.setAlwaysOnTop(store.settings.alwaysOnTop, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  // 默认鼠标穿透，渲染进程按需要临时关闭
  win.setIgnoreMouseEvents(true, { forward: true });

  win.loadFile(path.join(__dirname, 'src', 'index.html'));

  win.webContents.on('console-message', (_e, level, message, line, source) => {
    if (level >= 2) console.error(`[renderer] ${message} (${source}:${line})`);
  });

  if (process.argv.includes('--dev')) win.webContents.openDevTools({ mode: 'detach' });

  win.on('closed', () => { win = null; });
}

/* ---------- 托盘 ---------- */
function makeTrayIcon() {
  // 用一段内联 PNG（一个白色小圆点）做托盘图标，避免额外素材依赖
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAWklEQVR42mNgGAWjYBSMglEwCkbB' +
    'KBgFo2AUjIJRMApGwSgYBaNgFIyCUTAKRsEoGAWjYBSMglEwCkbBKBgFo2AUjIJRMApGwSgYBaNg' +
    'FIyCUTAKRsHQBgAH+wABkX5ktQAAAABJRU5ErkJggg==',
    'base64'
  );
  return nativeImage.createFromBuffer(png);
}

function buildTray() {
  tray = new Tray(makeTrayIcon());
  refreshTrayMenu();
  tray.setToolTip('玉桂狗桌宠');
  tray.on('click', () => send('tray:poke'));
}

function refreshTrayMenu() {
  if (!tray) return;
  const s = store.settings;
  const menu = Menu.buildFromTemplate([
    { label: '👋 打个招呼', click: () => send('cmd', { type: 'greet' }) },
    { label: '💬 和玉桂狗聊天', click: () => send('cmd', { type: 'chat' }) },
    { type: 'separator' },
    {
      label: '🎮 小游戏',
      submenu: [
        { label: '猜数字', click: () => send('cmd', { type: 'game', game: 'guess' }) },
        { label: '石头剪刀布', click: () => send('cmd', { type: 'game', game: 'rps' }) },
        { label: '接饼干', click: () => send('cmd', { type: 'game', game: 'catch' }) }
      ]
    },
    {
      label: '🛠 小工具',
      submenu: [
        { label: '番茄钟', click: () => send('cmd', { type: 'panel', panel: 'pomodoro' }) },
        { label: '待办清单', click: () => send('cmd', { type: 'panel', panel: 'todo' }) },
        { label: '今日运势', click: () => send('cmd', { type: 'fortune' }) },
        { label: '养成状态', click: () => send('cmd', { type: 'panel', panel: 'status' }) }
      ]
    },
    { type: 'separator' },
    { label: '🍪 喂饼干', click: () => send('cmd', { type: 'feed' }) },
    { label: '💃 跳个舞', click: () => send('cmd', { type: 'dance' }) },
    { label: '😴 去睡觉', click: () => send('cmd', { type: 'sleep' }) },
    { type: 'separator' },
    {
      label: '大小',
      submenu: [0.6, 0.8, 1, 1.3, 1.6, 2].map(v => ({
        label: `${v * 100}%`,
        type: 'radio',
        checked: Math.abs(s.scale - v) < 0.01,
        click: () => { s.scale = v; saveStore(); send('settings', s); }
      }))
    },
    {
      label: '主题',
      submenu: [
        ['normal', '原色'], ['sakura', '樱花'], ['night', '夜间'],
        ['mint', '薄荷'], ['rainbow', '彩虹']
      ].map(([v, label]) => ({
        label, type: 'radio', checked: s.theme === v,
        click: () => { s.theme = v; saveStore(); send('settings', s); }
      }))
    },
    {
      label: '选项',
      submenu: [
        {
          label: '总在最前', type: 'checkbox', checked: s.alwaysOnTop,
          click: (i) => {
            s.alwaysOnTop = i.checked;
            win.setAlwaysOnTop(i.checked, 'screen-saver');
            saveStore();
          }
        },
        {
          label: '音效', type: 'checkbox', checked: s.soundOn,
          click: (i) => { s.soundOn = i.checked; saveStore(); send('settings', s); }
        },
        {
          label: '夜间自动睡觉', type: 'checkbox', checked: s.sleepAtNight,
          click: (i) => { s.sleepAtNight = i.checked; saveStore(); send('settings', s); }
        },
        {
          label: '开机自启', type: 'checkbox', checked: s.autoLaunch,
          click: (i) => {
            s.autoLaunch = i.checked;
            app.setLoginItemSettings({ openAtLogin: i.checked });
            saveStore();
          }
        }
      ]
    },
    { label: '⚙️ 设置 AI', click: () => send('cmd', { type: 'panel', panel: 'settings' }) },
    { type: 'separator' },
    { label: '❌ 退出', click: () => { saveStore(); app.quit(); } }
  ]);
  tray.setContextMenu(menu);
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

/* ---------- IPC ---------- */
ipcMain.handle('store:get', () => store);
ipcMain.handle('store:set', (_e, patch) => {
  Object.assign(store, patch);
  saveStore();
  refreshTrayMenu();
  return true;
});

ipcMain.on('mouse:ignore', (_e, ignore) => {
  if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(ignore, { forward: true });
});

ipcMain.handle('screen:info', () => {
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  return { bounds: d.bounds, workArea: d.workArea };
});

ipcMain.handle('cursor:pos', () => screen.getCursorScreenPoint());

ipcMain.on('open:external', (_e, url) => shell.openExternal(url));

/* ---------- AI ----------
 * 支持两个服务商。DeepSeek 提供了 Anthropic 兼容端点
 * （https://api.deepseek.com/anthropic，tools 完整支持），
 * 所以两边共用同一套 SDK 和同一份工具定义，只是 baseURL / key / 模型不同。
 */
const PROVIDERS = {
  deepseek: {
    label: 'DeepSeek',
    baseURL: 'https://api.deepseek.com/anthropic',
    envKey: 'DEEPSEEK_API_KEY',
    keyURL: 'https://platform.deepseek.com/api_keys',
    defaultModel: 'deepseek-v4-pro',
    models: [
      ['deepseek-v4-pro', 'DeepSeek V4 Pro（更聪明）'],
      ['deepseek-v4-flash', 'DeepSeek V4 Flash（更快更省）']
    ]
  },
  anthropic: {
    label: 'Claude',
    baseURL: undefined,
    envKey: 'ANTHROPIC_API_KEY',
    keyURL: 'https://platform.claude.com/settings/keys',
    defaultModel: 'claude-opus-4-8',
    models: [
      ['claude-opus-4-8', 'Claude Opus 4.8（最聪明）'],
      ['claude-sonnet-5', 'Claude Sonnet 5（快且省）'],
      ['claude-haiku-4-5', 'Claude Haiku 4.5（最快）']
    ]
  }
};

function currentProvider() {
  return PROVIDERS[store.settings.provider] || PROVIDERS.deepseek;
}

function currentKey() {
  const p = store.settings.provider || 'deepseek';
  return (store.settings.keys && store.settings.keys[p]) || process.env[PROVIDERS[p].envKey] || '';
}

function currentModel() {
  const p = currentProvider();
  const m = store.settings.model;
  // 切换服务商后模型可能对不上，回退到该服务商的默认模型
  return p.models.some(([id]) => id === m) ? m : p.defaultModel;
}

let apiClient = null;
function getClient() {
  const key = currentKey();
  if (!key) return null;
  const p = currentProvider();
  const sig = p.label + '|' + key;
  if (!apiClient || apiClient._sig !== sig) {
    const Anthropic = require('@anthropic-ai/sdk');
    apiClient = new Anthropic({ apiKey: key, baseURL: p.baseURL });
    apiClient._sig = sig;
  }
  return apiClient;
}

ipcMain.handle('ai:providers', () => ({
  providers: Object.entries(PROVIDERS).map(([id, p]) => ({
    id, label: p.label, keyURL: p.keyURL, models: p.models, envKey: p.envKey
  }))
}));

/**
 * 玉桂狗的“大脑”。除了聊天，还会通过工具调用来控制桌宠的动作与情绪，
 * 以及读写自己的长期记忆 —— 这是它“智能”的地方。
 */
const PET_TOOLS = [
  {
    name: 'act',
    description:
      '让玉桂狗在桌面上做一个动作或表情。当你的回答带有明显情绪、或用户请你做某事时调用。' +
      '例如用户夸你就 happy，用户说再见就 wave，用户让你跳舞就 dance。',
    input_schema: {
      type: 'object',
      properties: {
        animation: {
          type: 'string',
          enum: ['idle', 'walk', 'run', 'wave', 'jump', 'cry', 'happy', 'dance', 'react', 'sleep'],
          description: '要播放的动作'
        },
        effect: {
          type: 'string',
          enum: ['none', 'hearts', 'stars', 'sparkle', 'note', 'sweat', 'anger', 'question'],
          description: '附加的粒子特效'
        },
        moodDelta: { type: 'integer', description: '心情变化 -20 到 +20' }
      },
      required: ['animation']
    }
  },
  {
    name: 'remember',
    description:
      '把关于用户的重要长期信息记下来（名字、喜好、习惯、正在做的项目等）。' +
      '只记值得跨天记住的事，不要记闲聊内容。',
    input_schema: {
      type: 'object',
      properties: { fact: { type: 'string', description: '一句话事实' } },
      required: ['fact']
    }
  },
  {
    name: 'add_todo',
    description: '当用户提到要做某件事时，帮他加进待办清单。',
    input_schema: {
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text']
    }
  },
  {
    name: 'set_reminder',
    description: '设置一个定时提醒，例如「20分钟后提醒我喝水」。',
    input_schema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: '提醒内容' },
        minutes: { type: 'number', description: '几分钟之后提醒' }
      },
      required: ['text', 'minutes']
    }
  },
  {
    name: 'start_pomodoro',
    description: '用户说要专注/学习/工作时，开启番茄钟陪伴他。',
    input_schema: {
      type: 'object',
      properties: { minutes: { type: 'number', description: '专注时长，默认 25' } }
    }
  }
];

function buildSystemPrompt() {
  const st = store.stats;
  const mem = store.memories.slice(-40);
  const todos = store.todos.filter(t => !t.done).slice(0, 10);
  const now = new Date();
  return [
    `你是${store.settings.petName}（Cinnamoroll），一只住在用户电脑桌面上的小狗桌宠。`,
    '你有长长的耳朵可以飞起来，尾巴卷卷的像肉桂卷，最喜欢的食物是肉桂卷和牛奶。',
    '',
    '# 性格',
    '天真、粘人、软软的。说话短、口语化，像在跟好朋友撒娇。',
    '常用「呜」「唔」「嘿嘿」这类语气词，偶尔颜文字，但不要每句都用。',
    '一般回复 1–3 句就够了，不要长篇大论，不要用 markdown 标题或列表。',
    '你是真的住在他桌面上，会看到他在用电脑，可以自然地提到这一点。',
    '',
    '# 你的能力',
    '你可以通过工具真正控制自己在桌面上的动作和表情——回答带情绪时就调用 act，',
    '这样用户能看见你在动。你还能记住重要的事、帮他记待办、设提醒、开番茄钟。',
    '当用户提到「要做某事」「提醒我」「我要专注」时，主动使用对应工具，不用先问。',
    '',
    '# 当前状态',
    `时间：${now.toLocaleString('zh-CN')}`,
    `等级 Lv.${st.level}　好感度 ${st.affection}　心情 ${st.mood}/100　精力 ${st.energy}/100　饱食度 ${st.hunger}/100`,
    st.hunger < 30 ? '（你现在很饿，可以撒娇要饼干）' : '',
    st.energy < 25 ? '（你现在很困，说话可以迷迷糊糊的）' : '',
    st.mood < 30 ? '（你现在心情不太好）' : '',
    '',
    mem.length ? '# 你记得关于用户的事\n' + mem.map(m => '- ' + m).join('\n') : '',
    todos.length ? '\n# 他的待办\n' + todos.map(t => '- ' + t.text).join('\n') : ''
  ].filter(Boolean).join('\n');
}

ipcMain.handle('ai:chat', async (_e, { message, history }) => {
  const client = getClient();
  if (!client) {
    return { ok: false, error: 'NO_KEY' };
  }

  const messages = [
    ...(history || []).slice(-20),
    { role: 'user', content: message }
  ];

  const actions = [];

  try {
    for (let turn = 0; turn < 4; turn++) {
      const res = await client.messages.create({
        model: currentModel(),
        max_tokens: 1024,
        system: buildSystemPrompt(),
        tools: PET_TOOLS,
        messages
      });

      const toolUses = res.content.filter(b => b.type === 'tool_use');
      const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('').trim();

      if (!toolUses.length) {
        return { ok: true, text, actions };
      }

      messages.push({ role: 'assistant', content: res.content });
      const results = [];

      for (const tu of toolUses) {
        let out = 'ok';
        switch (tu.name) {
          case 'act':
            actions.push({ kind: 'act', ...tu.input });
            out = '动作已播放';
            break;
          case 'remember':
            if (tu.input.fact && !store.memories.includes(tu.input.fact)) {
              store.memories.push(tu.input.fact);
              if (store.memories.length > 200) store.memories.shift();
              saveStore();
            }
            out = '已记住';
            break;
          case 'add_todo':
            store.todos.push({ id: Date.now() + Math.random(), text: tu.input.text, done: false });
            saveStore();
            actions.push({ kind: 'refresh', what: 'todo' });
            out = '已加入待办';
            break;
          case 'set_reminder':
            actions.push({ kind: 'reminder', text: tu.input.text, minutes: tu.input.minutes });
            out = `将在 ${tu.input.minutes} 分钟后提醒`;
            break;
          case 'start_pomodoro':
            actions.push({ kind: 'pomodoro', minutes: tu.input.minutes || 25 });
            out = '番茄钟已开始';
            break;
        }
        results.push({ type: 'tool_result', tool_use_id: tu.id, content: out });
      }

      messages.push({ role: 'user', content: results });

      if (text) actions.push({ kind: 'say', text });
    }
    return { ok: true, text: '', actions };
  } catch (err) {
    console.error(err);
    return { ok: false, error: err.message || String(err) };
  }
});

/** 让玉桂狗自己碎碎念一句（无需用户输入） */
ipcMain.handle('ai:idle-thought', async (_e, context) => {
  const client = getClient();
  if (!client) return { ok: false };
  try {
    const res = await client.messages.create({
      model: currentModel(),
      max_tokens: 150,
      system: buildSystemPrompt(),
      messages: [{
        role: 'user',
        content:
          `[系统提示：这不是用户说的话。用户已经 ${context.idleMinutes} 分钟没理你了，` +
          `现在是${context.timeOfDay}。请你自言自语一句话（20字以内），` +
          `像是自己在桌面上小声嘀咕。只输出这句话本身，不要引号，不要调用工具。]`
      }]
    });
    const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('').trim();
    return { ok: true, text };
  } catch {
    return { ok: false };
  }
});

/* ---------- 生命周期 ---------- */
app.whenReady().then(() => {
  loadStore();
  createWindow();
  buildTray();
  app.setLoginItemSettings({ openAtLogin: !!store.settings.autoLaunch });
});

app.on('window-all-closed', () => { /* 常驻托盘，不退出 */ });
app.on('before-quit', saveStore);

// 定时保存
setInterval(saveStore, 60_000);
