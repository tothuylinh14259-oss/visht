(function () {
  'use strict';

  const els = {
    grid: document.getElementById('grid'),
    log: document.getElementById('log'),
    status: document.getElementById('status'),
    startBtn: document.getElementById('startBtn'),
    pauseBtn: document.getElementById('pauseBtn'),
    resetBtn: document.getElementById('resetBtn'),
    exportBtn: document.getElementById('exportBtn'),
    gridSize: document.getElementById('gridSize'),
    agentCount: document.getElementById('agentCount'),
    tickMs: document.getElementById('tickMs'),
    showTrails: document.getElementById('showTrails'),
    aboutLink: document.getElementById('aboutLink'),
    aboutDialog: document.getElementById('aboutDialog'),
  };

  const DEFAULTS = {
    gridSize: 12,
    agentCount: 12,
    tickMs: 1200,
    showTrails: true,
  };

  const ROLE_DEFS = {
    farmer: {
      name: '农夫', emoji: '🌾',
      vocab: ['小麦', '稻谷', '灌溉', '土壤', '收成', '丰年', '饥馑', '肥料', '耕地', '畜牧'],
      intents: ['播种', '收割', '交换粮食', '帮忙灌溉', '分享种子', '求助除虫'],
    },
    builder: {
      name: '工匠', emoji: '🏗️',
      vocab: ['木材', '石料', '砖瓦', '工具', '蓝图', '脚手架', '房梁', '磨坊', '水井', '道路'],
      intents: ['修建', '加固', '扩建', '交易材料', '借工具', '修路'],
    },
    scholar: {
      name: '学者', emoji: '📚',
      vocab: ['星象', '草药', '算术', '记录', '地图', '学堂', '传说', '风向', '度量衡', '日晷'],
      intents: ['讲解', '记录', '求证', '授课', '推演', '翻译古卷'],
    },
    trader: {
      name: '商人', emoji: '💰',
      vocab: ['盐', '茶叶', '布匹', '陶器', '货架', '驿站', '账本', '秤砣', '买卖', '行情'],
      intents: ['换货', '议价', '跑商', '寄售', '批发', '赊账'],
    },
    scout: {
      name: '斥候', emoji: '🧭',
      vocab: ['山谷', '河道', '雾', '营地', '足迹', '兽群', '天色', '边界', '密林', '峡口'],
      intents: ['打探', '巡视', '引路', '传递消息', '侦查', '画图'],
    },
  };
  const ROLE_KEYS = Object.keys(ROLE_DEFS);

  const NAME_PART_A = ['阿', '贝', '卡', '德', '伊', '弗', '格', '赫', '伊', '杰', '凯', '艾拉', '米', '娜', '欧', '帕', '奇', '瑞', '索', '塔', '优', '维', '温', '希', '亚', '泽'];
  const NAME_PART_B = ['森', '文', '达', '林', '可', '雅', '诺', '塔', '拉', '斯', '琪', '朵', '米', '特', '安', '卡', '芙', '尔', '琪', '拉', '洛', '思', '迦', '露', '娅', '可'];

  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const choice = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function makeName(i) {
    return choice(NAME_PART_A) + choice(NAME_PART_B) + (i < 26 ? '' : String.fromCharCode(65 + (i % 26)));
  }

  function ts() {
    const d = new Date();
    return [
      d.getHours().toString().padStart(2, '0'),
      d.getMinutes().toString().padStart(2, '0'),
      d.getSeconds().toString().padStart(2, '0')
    ].join(':');
  }

  class Agent {
    constructor(id, name, roleKey, pos) {
      this.id = id;
      this.name = name;
      this.roleKey = roleKey;
      this.pos = { x: pos.x, y: pos.y };
      this.mood = (Math.random() * 2 - 1); // [-1,1]
      this.memory = [];
      this.dom = null; // assigned later
      this.lastPos = { x: pos.x, y: pos.y };
    }

    asLabel() { return `${ROLE_DEFS[this.roleKey].emoji} ${this.name}·${ROLE_DEFS[this.roleKey].name}`; }

    remember(text) {
      this.memory.push(text);
      if (this.memory.length > 14) this.memory.shift();
    }

    maybeMove(world) {
      // 70% 概率移动一步
      if (Math.random() < 0.7) {
        const dx = randInt(-1, 1);
        const dy = randInt(-1, 1);
        if (dx !== 0 || dy !== 0) {
          const nx = clamp(this.pos.x + dx, 0, world.size - 1);
          const ny = clamp(this.pos.y + dy, 0, world.size - 1);
          this.lastPos = { x: this.pos.x, y: this.pos.y };
          this.pos.x = nx; this.pos.y = ny;
          if (world.onMove) world.onMove(this, this.lastPos);
        }
      }
    }

    maybeTalk(world) {
      // 55% 概率发起对话
      if (Math.random() < 0.55) {
        const near = world.getNeighbors(this, 1);
        let peer = near.length ? choice(near) : world.randomOther(this);
        if (!peer) return null;
        const text = this.composeMessage(peer, world);
        this.remember(text);
        peer.remember(`${this.name} 对你说：${text}`);
        return { from: this, to: peer, text };
      }
      return null;
    }

    composeMessage(peer, world) {
      const role = ROLE_DEFS[this.roleKey];
      const peerRole = ROLE_DEFS[peer.roleKey];
      const feelings = this.mood > 0.4 ? ['很顺利', '心情不错', '天气真好']
        : this.mood < -0.4 ? ['不太妙', '有点担心', '情况紧张']
        : ['一般般', '还行', '差强人意'];
      const intent = choice(role.intents);
      const thing = choice(role.vocab);
      const where = choice(['北边', '南边', '东边', '西边', '河道旁', '谷地里', '林子边']);

      const lastPeerMemory = peer.memory.length ? peer.memory[peer.memory.length - 1] : '';
      const refer = lastPeerMemory ? choice(['关于你刚才说的', '承接上次的话题', '顺着你的思路']) + '，' : '';

      const patterns = [
        `${refer}我想在${where}${intent}${thing}，你这边能抽空帮把手吗？`,
        `${refer}${where}那边看起来${choice(feelings)}，若是一起${intent}，或许更快。`,
        `${refer}刚在${where}看到线索：${thing}，你作为${peerRole.name}怎么看？`,
        `${refer}${thing}的事我已记下，准备${intent}。有什么建议？`,
        `${refer}如果能换到一些${thing}，我们就能${intent}了。`,
      ];

      return choice(patterns);
    }
  }

  class World {
    constructor(size) {
      this.size = size;
      this.agents = [];
      this.onMove = null;
    }

    addAgent(agent) { this.agents.push(agent); }

    getNeighbors(agent, r = 1) {
      const res = [];
      for (const a of this.agents) {
        if (a.id === agent.id) continue;
        const d = Math.abs(a.pos.x - agent.pos.x) + Math.abs(a.pos.y - agent.pos.y);
        if (d <= r) res.push(a);
      }
      return res;
    }

    randomOther(agent) {
      const others = this.agents.filter(a => a.id !== agent.id);
      return others.length ? choice(others) : null;
    }

    shuffleAgents() {
      // Fisher–Yates
      for (let i = this.agents.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.agents[i], this.agents[j]] = [this.agents[j], this.agents[i]];
      }
    }
  }

  function buildGrid(size) {
    els.grid.style.setProperty('--n', String(size));
    els.grid.innerHTML = '';
    // 背景格子
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const c = document.createElement('div');
        c.className = 'cell';
        c.style.gridColumn = String(x + 1);
        c.style.gridRow = String(y + 1);
        els.grid.appendChild(c);
      }
    }
  }

  function makeAgentDom(agent) {
    const wrap = document.createElement('div');
    wrap.className = `agent r-${agent.roleKey}`;
    wrap.style.gridColumn = String(agent.pos.x + 1);
    wrap.style.gridRow = String(agent.pos.y + 1);

    const emoji = document.createElement('div');
    emoji.className = 'emoji';
    emoji.textContent = ROLE_DEFS[agent.roleKey].emoji;

    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = agent.name;

    const role = document.createElement('div');
    role.className = 'role';
    role.textContent = ROLE_DEFS[agent.roleKey].name;

    wrap.appendChild(emoji);
    wrap.appendChild(name);
    wrap.appendChild(role);

    agent.dom = wrap;
    return wrap;
  }

  function placeAgent(agent) {
    if (!agent.dom) return;
    agent.dom.style.gridColumn = String(agent.pos.x + 1);
    agent.dom.style.gridRow = String(agent.pos.y + 1);
  }

  function addTrail(prev, lifetimeMs = 1200) {
    if (!state.showTrails) return;
    const dot = document.createElement('div');
    dot.className = 'trail-dot';
    dot.style.gridColumn = String(prev.x + 1);
    dot.style.gridRow = String(prev.y + 1);
    els.grid.appendChild(dot);
    setTimeout(() => {
      dot.classList.add('fade');
      setTimeout(() => dot.remove(), 600);
    }, lifetimeMs - 600);
  }

  function logEvent(text, meta) {
    const item = document.createElement('div');
    item.className = 'log-item';
    const metaEl = document.createElement('div');
    metaEl.className = 'meta';
    metaEl.textContent = `[${ts()}] ${meta}`;
    const msg = document.createElement('div');
    msg.className = 'msg';
    msg.textContent = text;
    item.appendChild(metaEl);
    item.appendChild(msg);
    els.log.appendChild(item);
    // 只保留最近 200 条
    const tooMany = els.log.children.length - 200;
    for (let i = 0; i < tooMany; i++) els.log.removeChild(els.log.firstChild);
    els.log.scrollTop = els.log.scrollHeight;
  }

  function updateStatus(text) {
    els.status.textContent = text;
  }

  function makeWorld(size, agentCount) {
    const world = new World(size);
    world.onMove = (agent, prev) => addTrail(prev);

    const used = new Set();
    for (let i = 0; i < agentCount; i++) {
      const roleKey = ROLE_KEYS[i % ROLE_KEYS.length];
      // 避免初始重叠概率：尝试几次随机
      let x, y, key;
      for (let t = 0; t < 8; t++) {
        x = randInt(0, size - 1);
        y = randInt(0, size - 1);
        key = `${x},${y}`;
        if (!used.has(key)) break;
      }
      used.add(`${x},${y}`);
      const a = new Agent(i + 1, makeName(i), roleKey, { x, y });
      world.addAgent(a);
    }
    return world;
  }

  function renderWorld(world) {
    els.grid.querySelectorAll('.agent').forEach(el => el.remove());
    for (const a of world.agents) {
      els.grid.appendChild(makeAgentDom(a));
    }
  }

  function tick() {
    if (!state.running) return;
    state.world.shuffleAgents();

    for (const a of state.world.agents) {
      a.maybeMove(state.world);
      placeAgent(a);
      const ev = a.maybeTalk(state.world);
      if (ev) logEvent(ev.text, `${ev.from.asLabel()} → ${ev.to.asLabel()}`);
    }

    state.ticks++;
    updateStatus(`运行中 · Tick=${state.ticks}`);
  }

  function start() {
    if (state.running) return;
    state.running = true;
    els.startBtn.disabled = true;
    els.pauseBtn.disabled = false;
    els.resetBtn.disabled = false;
    state.timer = setInterval(tick, state.tickMs);
    updateStatus('运行中…');
  }

  function pause() {
    if (!state.running) return;
    clearInterval(state.timer);
    state.timer = null;
    state.running = false;
    els.startBtn.disabled = false;
    els.pauseBtn.disabled = true;
    updateStatus(`已暂停 · Tick=${state.ticks}`);
  }

  function reset() {
    pause();
    // 读取配置
    const size = clamp(parseInt(els.gridSize.value || DEFAULTS.gridSize, 10), 6, 32);
    const count = clamp(parseInt(els.agentCount.value || DEFAULTS.agentCount, 10), 2, 64);
    const tickMs = clamp(parseInt(els.tickMs.value || DEFAULTS.tickMs, 10), 200, 5000);

    state.tickMs = tickMs;
    state.showTrails = !!els.showTrails.checked;

    buildGrid(size);
    state.world = makeWorld(size, count);
    renderWorld(state.world);

    els.log.innerHTML = '';
    state.ticks = 0;
    updateStatus('已重置');
  }

  function exportLog() {
    const items = Array.from(els.log.querySelectorAll('.log-item')).map(item => {
      const meta = item.querySelector('.meta')?.textContent || '';
      const msg = item.querySelector('.msg')?.textContent || '';
      return { meta, msg };
    });
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), items }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aivilization-log-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // State
  const state = {
    world: null,
    running: false,
    timer: null,
    tickMs: DEFAULTS.tickMs,
    ticks: 0,
    showTrails: DEFAULTS.showTrails,
  };

  // Wire UI
  els.startBtn.addEventListener('click', start);
  els.pauseBtn.addEventListener('click', pause);
  els.resetBtn.addEventListener('click', reset);
  els.exportBtn.addEventListener('click', exportLog);

  els.aboutLink.addEventListener('click', (e) => {
    e.preventDefault();
    if (typeof els.aboutDialog.showModal === 'function') {
      els.aboutDialog.showModal();
    } else {
      alert('这是一个关于对话框，浏览器不支持 <dialog>。');
    }
  });

  // Init
  (function init() {
    // 初次构建
    els.gridSize.value = DEFAULTS.gridSize;
    els.agentCount.value = DEFAULTS.agentCount;
    els.tickMs.value = DEFAULTS.tickMs;
    els.showTrails.checked = DEFAULTS.showTrails;

    buildGrid(DEFAULTS.gridSize);
    state.world = makeWorld(DEFAULTS.gridSize, DEFAULTS.agentCount);
    renderWorld(state.world);
    updateStatus('准备就绪');
  })();
})();
