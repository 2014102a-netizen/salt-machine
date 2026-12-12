const T = {
  nacl: {
    name: 'техническая соль',
    sharp: 0.9,
    chem: 0.5,
    heat: 0,
    rate: 0.0006,
    col: [236, 233, 226],
    shape: 'crystal',
    r: 3,
  },
  cacl2: {
    name: 'хлорид кальция',
    sharp: 0.25,
    chem: 1,
    heat: 0.8,
    rate: 0.0016,
    col: [247, 236, 206],
    shape: 'pellet',
    r: 3.2,
  },
  mgcl2: {
    name: 'хлорид магния',
    sharp: 0.2,
    chem: 0.45,
    heat: 0.4,
    rate: 0.0012,
    col: [214, 226, 238],
    shape: 'flake',
    r: 3,
  },
  grit: {
    name: 'гранитная крошка',
    sharp: 0.7,
    chem: 0,
    heat: 0,
    rate: 0,
    col: [128, 124, 132],
    shape: 'stone',
    r: 3.6,
  },
  urea: {
    name: 'карбамид',
    sharp: 0.1,
    chem: 0.12,
    heat: 0,
    rate: 0.0014,
    col: [250, 250, 255],
    shape: 'bead',
    r: 2.6,
  },
};
const POL = {
  cheap: { nacl: 0.55, grit: 0.35, cacl2: 0.1 },
  strong: { cacl2: 0.55, nacl: 0.3, mgcl2: 0.15 },
  gentle: { urea: 0.5, mgcl2: 0.3, grit: 0.2 },
};
const PADS = [
  { n: 'первый палец', loc: 'первым пальцем', x: -27, y: -16, r: 10 },
  { n: 'второй палец', loc: 'вторым пальцем', x: -10, y: -31, r: 10 },
  { n: 'третий палец', loc: 'третьим пальцем', x: 10, y: -31, r: 10 },
  { n: 'четвёртый палец', loc: 'четвёртым пальцем', x: 27, y: -16, r: 10 },
  { n: 'мякиш', loc: 'мякишем', x: 0, y: 12, r: 20 },
];
const NUM = ['ни на чём', 'одной', 'двух', 'трёх', 'четырёх'];
const OUT_ON = 2.2,
  OUT_OFF = 0.8;
const TICKS_PER_SECOND = 60,
  SALT_INTERVAL = 25 * TICKS_PER_SECOND,
  DOSE = 60;

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Каждый запуск получает своё поле. Движение и контакты расходуют независимые потоки случайных чисел.
function isSnow(y, height) {
  return y < (height * 3) / 10 || y > (height * 7) / 10;
}

function createMachine({
  width,
  height,
  seed,
  policy = 'cheap',
  memory = true,
  onStep = () => {},
  onCycle = () => {},
  onRoute,
}) {
  const rng = (stream) => (seed === undefined ? Math.random : seededRandom(seed + stream * 1000003));
  let W = width,
    H = height,
    lens = 'paw',
    auto = false;
  let grains = [],
    mem = new Map();
  const puddles = [],
    stains = [],
    prints = [];
  let dissolved = 0,
    lastSpawn = 0;
  let ticks = 0;
  const random = rng(0);
  let sample,
    pendingPacket = null,
    lastPacket = null,
    lastDecision = null,
    packetNumber = 0,
    control = 'schedule';

  const motion = rng(1),
    touch = rng(2);
  const pTop = () => (H * 3) / 10,
    pBot = () => (H * 7) / 10;
  function rType() {
    const w = POL[policy];
    let r = random(),
      acc = 0;
    for (const k in w) {
      acc += w[k];
      if (r <= acc) return k;
    }
    return Object.keys(w)[0];
  }
  function spawn(n, onPath = true) {
    const before = grains.length;
    for (let i = 0; i < n && grains.length < 900; i++) {
      const t = rType();
      let y;
      if (onPath) y = pTop() + random() * (pBot() - pTop());
      else y = random() < 0.5 ? pTop() - random() * H * 0.12 : pBot() + random() * H * 0.12;
      grains.push({ x: random() * W, y, t, dis: 0, a: random() * 6.28, r: T[t].r * (0.8 + random() * 0.5) });
    }
    return grains.length - before;
  }
  const newPad = () => ({ pain: 0, out: false, stuck: 0 });
  const pads = PADS.map(newPad),
    dogPads = PADS.map(newPad);
  const stats = { steps: 0, stain: 0 },
    dog = { x: -40, y: H / 2, t: 0, pass: 1 };
  spawn(260);
  spawn(40, false);
  const grain = { x: W * 0.73, y: H * 0.57, t: 'cacl2', dis: 0, a: 0, r: T.cacl2.r };
  grains.push(grain);
  sample = { phase: 'grain', object: grain };
  const specks = Array.from({ length: 500 }, () => ({ x: random(), y: random(), s: random() * 1.6 + 0.4 }));

  function lifted(ps = pads) {
    return ps.filter((p) => p.out).length >= 3;
  }
  function step(x, y, ang, who) {
    const ps = who === 'dog' ? dogPads : pads;
    const c = Math.cos(ang),
      s = Math.sin(ang),
      up = lifted(ps);
    let total = 0,
      by = {},
      puddle = 0,
      stuckNew = 0,
      hot = -1,
      hotV = 0;
    const before = ps.map((p) => p.out);
    PADS.forEach((P, i) => {
      const pd = ps[i];
      let add = 0;
      if (!pd.out && !up) {
        const px = x + P.x * c - P.y * s,
          py = y + P.x * s + P.y * c;
        for (const g of grains) {
          if (Math.abs(g.x - px) > P.r + 6 || Math.abs(g.y - py) > P.r + 6) continue;
          if (Math.hypot(g.x - px, g.y - py) < P.r + g.r) {
            const t = T[g.t],
              v = (1 - g.dis * 0.7) * (t.sharp * 0.7 + t.chem * 0.6 + t.heat * 0.6);
            add += v;
            by[g.t] = (by[g.t] || 0) + v;
            g.dis = Math.min(0.99, g.dis + 0.15);
            if (g.t !== 'urea' && touch() < 0.08) {
              pd.stuck++;
              stuckNew++;
            }
          }
        }
        for (const q of puddles) {
          if (Math.hypot(q.x - px, q.y - py) < q.r + P.r * 0.5) {
            const v = q.conc * T[q.t].chem;
            add += v * 0.5;
            puddle += v;
          }
        }
      }
      add += pd.stuck * 0.25;
      if (pd.stuck && touch() < 0.1) pd.stuck--;
      pd.pain = pd.pain * 0.8 + add;
      total += add;
      if (add > hotV) {
        hotV = add;
        hot = i;
      }
    });
    ps.forEach((p) => {
      if (!p.out && p.pain > OUT_ON) p.out = true;
      else if (p.out && p.pain < OUT_OFF) p.out = false;
    });
    const newly = ps.map((p, i) => (p.out && !before[i] ? PADS[i].n : null)).filter(Boolean);
    if (puddle > 0 && who === 'hand' && lens === 'boot')
      stats.stain = Math.min(100, stats.stain + puddle * 4);
    stats.steps++;
    prints.push({
      x,
      y,
      a: ang,
      pain: total,
      born: ticks,
      who,
      boot: who === 'hand' && lens === 'boot',
      down: before.map((out) => !up && !out),
    });
    if (prints.length > 160) prints.shift();
    let dom = null,
      dv = 0;
    for (const k in by)
      if (by[k] > dv) {
        dv = by[k];
        dom = k;
      }
    const contact = {
      by,
      dom,
      total,
      puddle,
      stuckNew,
      newly,
      hot,
      who,
      up,
      snow: isSnow(y, H),
      outN: ps.filter((p) => p.out).length,
    };
    publishPacket(contact, ps);
    onStep(contact, x, y);
    return contact;
  }

  function publishPacket(contact, body) {
    const mask = body.map((p) => (p.out ? '1' : '0')).join('');
    const wire = `PAW/1|${++packetNumber}|${contact.who}|${mask}`;
    const reading = readPacket(wire);
    lastPacket = { ...reading, wire };
    if (!pendingPacket || reading.outN >= pendingPacket.outN) pendingPacket = lastPacket;
  }

  function readPacket(wire) {
    const [, seq, source, mask] = wire.match(/^PAW\/1\|(\d+)\|(dog|hand)\|([01]{5})$/);
    return { seq: Number(seq), source, outN: mask.split('1').length - 1 };
  }

  function serviceCycle() {
    const reading = pendingPacket;
    const hold = control === 'feedback' && reading?.outN >= 3;
    lastDecision = {
      control,
      read: reading?.seq ?? null,
      outN: reading?.outN ?? 0,
      hold,
      added: hold ? 0 : spawn(DOSE),
    };
    pendingPacket = null;
    lastSpawn = ticks;
    onCycle();
    return lastDecision;
  }

  function dogTick() {
    if (!auto) return;
    dog.t++;
    if (dog.t % 14) return;
    const nextX = dog.x + 44;
    let bestY = dog.y;
    let lowestCost = Infinity;
    for (const dy of [-72, -48, -24, 0, 24, 48, 72]) {
      const nextY = Math.min(H - 24, Math.max(24, dog.y + dy));
      const cellX = Math.floor(nextX / 24);
      const cellY = Math.floor(nextY / 24);
      let rememberedCost = 0;
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
          const value = mem.get(`${cellX + i},${cellY + j}`) || 0;
          rememberedCost = Math.max(rememberedCost, value * (i || j ? 0.6 : 1));
        }
      }
      const snowCost = isSnow(nextY, H) ? 0.35 : 0;
      const cost = rememberedCost + snowCost + Math.abs(dy) * 0.002 + motion() * 0.3;
      if (cost < lowestCost) {
        lowestCost = cost;
        bestY = nextY;
      }
    }
    dog.x = nextX;
    dog.y = bestY;
    const e = step(dog.x, dog.y, Math.PI / 2, 'dog');
    if (onRoute && dog.x >= 0 && dog.x <= W) onRoute(dog.x, dog.y, dog.pass);
    const k = Math.floor(dog.x / 24) + ',' + Math.floor(dog.y / 24);
    if (memory) mem.set(k, (mem.get(k) || 0) * 0.5 + e.total);

    if (dog.x > W + 40) {
      dog.x = -40;
      dog.y = H / 2;
      dog.pass++;
      for (const [k, v] of mem) mem.set(k, v * 0.9);
    }
  }

  function world() {
    ticks++;
    if (ticks - lastSpawn >= SALT_INTERVAL) serviceCycle();
    for (let i = grains.length - 1; i >= 0; i--) {
      const g = grains[i],
        t = T[g.t];
      if (!t.rate) continue;
      g.dis += t.rate;
      if (g.dis >= 1) {
        grains.splice(i, 1);
        dissolved++;
        const puddle = { x: g.x, y: g.y, r: 4, conc: 1, t: g.t };
        puddles.push(puddle);
        if (sample.object === g) sample = { phase: 'puddle', object: puddle };
      }
    }
    for (let i = puddles.length - 1; i >= 0; i--) {
      const q = puddles[i];
      q.r += (22 - q.r) * 0.02;
      q.conc -= 0.0012;
      if (q.conc <= 0) {
        puddles.splice(i, 1);
        const stain = { x: q.x, y: q.y, r: q.r };
        stains.push(stain);
        if (sample.object === q) sample = { phase: 'stain', object: stain };
        if (stains.length > 400) stains.splice(stains[0] === sample.object ? 1 : 0, 1);
      }
    }
    for (const p of pads.concat(dogPads)) {
      p.pain *= 0.997;
      if (p.out && p.pain < OUT_OFF) p.out = false;
    }
  }

  function advanceTicks(count) {
    for (let i = 0; i < count; i++) {
      world();
      dogTick();
    }
  }

  function resize(nw, nh) {
    const sx = nw / W,
      sy = nh / H;
    for (const arr of [grains, puddles, stains, prints])
      for (const o of arr) {
        o.x *= sx;
        o.y *= sy;
      }
    const scaledMemory = new Map();
    for (const [cell, value] of mem) {
      const [x, y] = cell.split(',').map(Number);
      const scaled = `${Math.floor((x + 0.5) * sx)},${Math.floor((y + 0.5) * sy)}`;
      scaledMemory.set(scaled, Math.max(value, scaledMemory.get(scaled) || 0));
    }
    mem = scaledMemory;
    dog.x *= sx;
    dog.y *= sy;
    W = nw;
    H = nh;
  }

  function prepareTrial() {
    const x = W * 0.45,
      y = H * 0.55;
    grains = grains.filter((grain) => grain === sample.object || Math.hypot(grain.x - x, grain.y - y) > 65);
    for (const pad of PADS.slice(0, 3)) {
      for (const offset of [-2, 0, 2]) {
        grains.push({ x: x + pad.x + offset, y: y + pad.y, t: 'cacl2', dis: 0, a: 0, r: T.cacl2.r });
      }
    }
    return { x, y };
  }

  return {
    step,
    spawn,
    advanceTicks,
    resize,
    serviceCycle,
    prepareTrial,
    get lens() {
      return lens;
    },
    set lens(value) {
      lens = value;
    },
    get auto() {
      return auto;
    },
    set auto(value) {
      auto = value;
    },
    get policy() {
      return policy;
    },
    set policy(value) {
      policy = value;
    },
    get control() {
      return control;
    },
    set control(value) {
      control = value;
    },
    get state() {
      return {
        W,
        H,
        lens,
        auto,
        policy,
        control,
        grains,
        puddles,
        stains,
        prints,
        specks,
        pads,
        dogPads,
        dog,
        stats,
        dissolved,
        ticks,
        sample,
        pendingPacket,
        lastPacket,
        lastDecision,
      };
    },
  };
}
