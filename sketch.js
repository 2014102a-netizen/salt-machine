{
  let sim,
    cnv,
    partialTick = 0,
    paused = false,
    lastStep = null,
    logs = [];
  const $ = (id) => document.getElementById(id);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  function resetWorld(seed) {
    const previous = sim?.state;
    sim = createMachine({
      width: $('stage').clientWidth,
      height: $('stage').clientHeight,
      seed,
      policy: $('policy').value,
      onStep: handleContact,
      onCycle: renderController,
    });
    sim.control = $('control').value;
    sim.lens = previous?.lens || 'paw';
    sim.auto = previous?.auto || false;
    partialTick = 0;
    logs = [];
    lastStep = null;
    renderLog();
    renderController();
    renderSample();
    hud();
  }

  function handleContact(event, x) {
    const { stats, W, lens } = sim.state;
    if (event.who === 'hand' || (!paused && x >= 0 && x <= W)) {
      stepSound.play(event, lens, event.snow);
    }
    if (event.who === 'hand' || event.newly.length || event.up || stats.steps % 6 === 0) logEv(event);
    renderController();
  }

  function renderController() {
    const { lastDecision, lastPacket, pendingPacket } = sim.state;
    $('packet').textContent = lastPacket
      ? `${lastPacket.wire} → ${lastPacket.outN} из 5`
      : 'PAW/1 · ожидает шага';
    const decision = lastDecision
      ? `Цикл ${lastDecision.read === null ? 'без пакета' : `прочитал #${lastDecision.read}`}. ${lastDecision.hold ? 'Доза удержана.' : `Добавлено гранул: ${lastDecision.added}.`}`
      : 'Следующая посыпка ожидает цикла.';
    const queue = pendingPacket ? ` В очереди #${pendingPacket.seq}, поджато ${pendingPacket.outN}.` : '';
    $('decision').textContent = decision + queue;
  }

  function renderSample() {
    const { phase, object } = sim.state.sample;
    const descriptions = {
      grain: `Гранула · растворено ${Math.min(99, Math.floor(object.dis * 100))}%`,
      puddle: `Лужа · концентрация ${Math.ceil(object.conc * 100)}% от начальной`,
      stain: 'Белый след · виден в оптике «Ботинок»',
    };
    for (const name of Object.keys(descriptions)) {
      const node = $('phase-' + name);
      if (name === phase) node.setAttribute('aria-current', 'step');
      else node.removeAttribute('aria-current');
    }
    if ($('sample').textContent !== descriptions[phase]) $('sample').textContent = descriptions[phase];
  }

  function setPaused(value) {
    paused = value;
    $('resume').hidden = !value;
  }

  function resetInteractive() {
    stepSound.stopVoice();
    setPaused(false);
    resetWorld();
  }

  function runTrial(mode) {
    $('control').value = mode;
    $('policy').value = 'cheap';
    if (sim.auto) toggleAuto();
    setLens('paw');
    setPaused(true);
    resetWorld(120426);
    const { x, y } = sim.prepareTrial();
    handStep(x, y);
    const result = sim.serviceCycle();
    $('trial-' + mode + '-pads').textContent = result.outN;
    $('trial-' + mode + '-dose').textContent = result.added;
    hud();
  }

  function cityV(e) {
    if (e.who === 'dog' && e.snow) return 'Собака на снежной обочине.';
    if (e.who === 'dog' && e.outN >= 3) return 'Собака подняла лапу. Причина не установлена.';
    if (e.dom)
      return pick([
        `Участок обработан. На покрытии — ${T[e.dom].name}.`,
        'Обработка участка отмечена.',
        'Покрытие принято после посыпки.',
      ]);
    return pick(['Участок требует обработки.', 'Наледь не выявлена.', 'Снег на газоне. Вывоз по графику.']);
  }
  const PAW = {
    nacl: ['колется между пальцами.', 'острое под {p}.', 'камень, который тает.'],
    cacl2: ['жжёт под {p}.', 'горячо в мокром.', 'под {p} печёт, хотя кругом снег.'],
    mgcl2: ['щиплет, но терпимо.', 'липко под {p}.'],
    grit: ['камешек под {p}.', 'твёрдое, острое, не тает.'],
    urea: ['почти ничего.', 'чуть липнет.'],
  };
  function pawV(e) {
    if (e.up) return `лапка поджата. иду на ${NUM[3]}.`;
    const out = [];
    if (e.dom) out.push(pick(PAW[e.dom]).replace('{p}', PADS[Math.max(0, e.hot)].loc));
    else if (e.puddle <= 0.3) out.push(e.snow ? 'снег. просто снег.' : 'ровно под лапой.');
    if (e.puddle > 0.3) out.push('мокрая каша щиплет.');
    if (e.stuckNew) out.push('что-то застряло между подушечек.');
    e.newly.forEach((n) => out.push(n + ' поджат.'));
    if (e.outN >= 3) out.push(`дальше иду на ${NUM[3]}.`);
    return out.join(' ');
  }
  function bootV(e) {
    if (e.puddle > 0.2)
      return pick(['белая кайма на носке.', 'разводы поднялись выше шва.', 'кожа стянулась у сгиба.']);
    if (e.dom) return pick(['хруст под подошвой.', 'мелочь в протекторе.', 'скрип.']);
    return pick(['сухо.', 'чистый шаг.']);
  }
  function logEv(e) {
    logs.unshift({ c: cityV(e), p: pawV(e), b: bootV(e), w: e.who });
    if (logs.length > 7) logs.pop();
    renderLog();
  }
  function renderLog() {
    const ul = $('log');
    ul.textContent = '';
    if (!logs.length) {
      const li = document.createElement('li');
      li.textContent = 'Сделайте шаг по полю.';
      ul.append(li);
      return;
    }
    for (const l of logs) {
      const li = document.createElement('li');
      [
        ['Город', 'c', l.c],
        ['Лапка', 'p', l.p],
        ['Ботинок', 'b', l.b],
      ].forEach(([k, cl, t]) => {
        const d = document.createElement('div'),
          a = document.createElement('span'),
          b = document.createElement('span');
        a.className = 'k';
        a.textContent = k + (l.w === 'dog' && k === 'Лапка' ? ' ·с' : '');
        b.className = cl;
        b.textContent = t;
        d.append(a, b);
        li.append(d);
      });
      ul.append(li);
    }
  }

  function painCol(v) {
    const k = Math.min(1, v / OUT_ON);
    return lerpColor(color(58, 69, 75), color(208, 69, 58), k);
  }
  function drawGrain(g, scale, lens) {
    const t = T[g.t],
      a = 255 * (1 - g.dis),
      r = g.r * scale;
    if (lens === 'paw' && t.heat) {
      noStroke();
      fill(199, 162, 78, 70 * t.heat * (1 - g.dis));
      circle(g.x, g.y, r * 6);
    }
    push();
    translate(g.x, g.y);
    rotate(g.a);
    noStroke();
    fill(t.col[0], t.col[1], t.col[2], a);
    if (t.shape === 'crystal') {
      beginShape();
      for (let k = 0; k < 6; k++) {
        const rr = k % 2 ? r * 0.45 : r * 1.25;
        vertex(cos(k * 1.047) * rr, sin(k * 1.047) * rr);
      }
      endShape(CLOSE);
    } else if (t.shape === 'flake') ellipse(0, 0, r * 2.4, r * 0.8);
    else if (t.shape === 'stone') {
      beginShape();
      for (let k = 0; k < 5; k++) {
        const rr = r * (0.8 + ((k * 37) % 5) / 10);
        vertex(cos(k * 1.256) * rr, sin(k * 1.256) * rr);
      }
      endShape(CLOSE);
    } else circle(0, 0, r * 2);
    pop();
  }
  window.setup = function () {
    const st = $('stage');
    const W = st.clientWidth,
      H = st.clientHeight;
    cnv = createCanvas(W, H);
    cnv.parent(st);
    pixelDensity(Math.min(2, displayDensity()));
    cnv.elt.setAttribute('aria-hidden', 'true');
    resetWorld();
    $('types').textContent = '';
    for (const k in T) {
      const t = T[k],
        tr = document.createElement('tr');
      [t.name, t.sharp, t.chem, t.heat, t.rate ? Math.round(1 / t.rate / 60) + ' с' : 'нет'].forEach(
        (v, i) => {
          const td = document.createElement('td');
          td.textContent = String(v);
          if (i) td.className = 'n';
          tr.append(td);
        },
      );
      $('types').append(tr);
    }
  };
  window.windowResized = function () {
    const st = $('stage'),
      nw = st.clientWidth,
      nh = st.clientHeight;
    if (!nw || !nh || !sim) return;
    const { W, H } = sim.state;
    if (lastStep) {
      lastStep.x *= nw / W;
      lastStep.y *= nh / H;
    }
    sim.resize(nw, nh);
    resizeCanvas(nw, nh);
  };
  window.draw = function () {
    if (!paused) {
      partialTick += (Math.min(deltaTime, 250) * TICKS_PER_SECOND) / 1000;
      const count = Math.floor(partialTick);
      sim.advanceTicks(count);
      partialTick -= count;
    }
    const {
      W,
      H,
      grains,
      puddles,
      stains,
      prints,
      specks,
      dog,
      dogPads,
      pads,
      stats,
      auto,
      lens,
      sample,
      ticks,
    } = sim.state;
    const pt = (H * 3) / 10,
      pb = (H * 7) / 10;
    if (lens === 'city') {
      background(232, 236, 239);
      noStroke();
      fill(141, 150, 155);
      rect(0, pt, W, pb - pt);
    } else if (lens === 'paw') {
      background(17, 23, 26);
      noStroke();
      fill(26, 34, 38);
      rect(0, pt, W, pb - pt);
      fill(230, 226, 216, 22);
      for (const s of specks) if (s.y * H < pt || s.y * H > pb) circle(s.x * W, s.y * H, s.s);
    } else {
      background(46, 42, 39);
      noStroke();
      fill(62, 57, 53);
      rect(0, pt, W, pb - pt);
    }
    // лужи и разводы
    for (const q of puddles) {
      if (lens === 'city') {
        noStroke();
        fill(120, 128, 133, 40 * q.conc);
        circle(q.x, q.y, q.r * 2);
      } else if (lens === 'paw') {
        noStroke();
        fill(199, 120, 70, 55 * q.conc * T[q.t].chem + 8);
        circle(q.x, q.y, q.r * 2);
      } else {
        noFill();
        stroke(240, 240, 236, 180 * q.conc);
        strokeWeight(1.5);
        circle(q.x, q.y, q.r * 2);
      }
    }
    if (lens === 'boot') {
      noFill();
      stroke(240, 240, 236, 70);
      strokeWeight(1);
      for (const s of stains) circle(s.x, s.y, s.r * 2);
    }
    for (const print of prints) tracks.impression(drawingContext, print, lens, ticks);
    // гранулы
    for (const g of grains) {
      if (lens === 'city') {
        noStroke();
        fill(170, 176, 180, 200 * (1 - g.dis));
        circle(g.x, g.y, 1.6);
      } else if (lens === 'paw') drawGrain(g, 1.8, lens);
      else {
        noStroke();
        fill(240, 240, 236, 160 * (1 - g.dis));
        circle(g.x, g.y, 2.2);
      }
    }
    if ($('show-sample').checked) tracks.marker(drawingContext, sample, lens);
    if (auto) tracks.paw(drawingContext, dog.x, dog.y, Math.PI / 2, 0.8, dogPads);
    // курсор-тело
    const inside = mouseX >= 0 && mouseX <= W && mouseY >= 0 && mouseY <= H;
    const cursor = inside ? { x: mouseX, y: mouseY } : lastStep;
    if (cursor) {
      if (lens === 'paw') tracks.paw(drawingContext, cursor.x, cursor.y, 0, 1, pads);
      else if (lens === 'boot') tracks.boot(drawingContext, cursor.x, cursor.y, stats.stain);
      else {
        noFill();
        stroke(17, 23, 26);
        strokeWeight(1);
        circle(cursor.x, cursor.y, 26);
        line(cursor.x - 18, cursor.y, cursor.x + 18, cursor.y);
        line(cursor.x, cursor.y - 18, cursor.x, cursor.y + 18);
      }
    }
    if (frameCount % 10 === 0 && !paused) {
      hud();
      renderSample();
    }
  };
  function hud() {
    const { stats, pads, dogPads, auto, dog, grains, dissolved, ticks } = sim.state;
    const pain = pads.reduce((s, p) => s + p.pain, 0),
      out = pads.filter((p) => p.out).length,
      stuck = pads.reduce((s, p) => s + p.stuck, 0);
    const items = [
      ['время', Math.floor(ticks / TICKS_PER_SECOND) + ' с'],
      ['шагов', stats.steps],
      ['боль лапки', pain.toFixed(1)],
      ['поджато', out + ' из 5'],
      ['застряло', stuck],
      ['лежит гранул', grains.length],
      ['растворилось', dissolved],
      ['разводы', Math.round(stats.stain) + '%'],
    ];
    if (auto)
      items.push(
        ['проход собаки', dog.pass],
        ['боль собаки', dogPads.reduce((s, p) => s + p.pain, 0).toFixed(1)],
      );
    const el = $('stats');
    el.textContent = '';
    for (const [k, v] of items) {
      const s = document.createElement('span');
      s.append(k + ': ');
      const b = document.createElement('b');
      b.textContent = String(v);
      s.append(b);
      el.append(s);
    }
  }
  function inside() {
    return mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height;
  }
  function handStep(x = mouseX, y = mouseY) {
    sim.step(x, y, 0, 'hand');
    lastStep = { x, y };
    hud();
    renderSample();
  }
  window.mousePressed = function (event) {
    if (event.target === cnv?.elt && inside()) {
      handStep();
      return false;
    }
  };
  window.mouseDragged = function (event) {
    if (event.target === cnv?.elt && inside()) {
      if (!lastStep || dist(mouseX, mouseY, lastStep.x, lastStep.y) > 40) handStep();
      return false;
    }
  };

  function setLens(l) {
    sim.lens = l;
    document
      .querySelectorAll('[data-lens]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lens === l)));
  }
  function toggleAuto() {
    sim.auto = !sim.auto;
    $('auto').setAttribute('aria-pressed', String(sim.auto));
    if (sim.auto) setPaused(false);
    hud();
  }
  function addSalt() {
    sim.spawn(80);
    hud();
  }
  function wipe() {
    const { pads, dogPads } = sim.state;
    pads.concat(dogPads).forEach((p) => {
      p.stuck = 0;
      p.pain *= 0.3;
      p.out = false;
    });
    logs.unshift({
      c: 'Запись о посыпке без изменений.',
      p: 'тёплая тряпка. отпустило.',
      b: 'ботинки оставлены у двери.',
      w: 'hand',
    });
    logs = logs.slice(0, 7);
    renderLog();
    hud();
  }
  document
    .querySelectorAll('[data-lens]')
    .forEach((b) => b.addEventListener('click', () => setLens(b.dataset.lens)));
  $('policy').addEventListener('change', (e) => {
    sim.policy = e.target.value;
  });
  $('control').addEventListener('change', (e) => {
    sim.control = e.target.value;
  });
  $('auto').addEventListener('click', toggleAuto);
  $('salt').addEventListener('click', addSalt);
  $('wipe').addEventListener('click', wipe);
  $('reset').addEventListener('click', resetInteractive);
  $('resume').addEventListener('click', () => {
    setPaused(false);
  });
  $('trial-schedule').addEventListener('click', () => runTrial('schedule'));
  $('trial-feedback').addEventListener('click', () => runTrial('feedback'));
  $('voice-demo').addEventListener('click', () => {
    stepSound.armDemo();
    runTrial('feedback');
    $('machine').scrollIntoView({ block: 'start' });
  });
  $('advance').addEventListener('click', () => {
    setPaused(true);
    sim.advanceTicks(10 * TICKS_PER_SECOND);
    hud();
    renderSample();
  });
  $('stage').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handStep(width / 2, height / 2);
    }
  });
  window.__state = () => {
    const {
      lens,
      auto,
      policy,
      control,
      ticks,
      W,
      H,
      dog,
      pads,
      dogPads,
      grains,
      puddles,
      stains,
      dissolved,
      stats,
      sample,
      lastPacket,
      lastDecision,
      prints,
    } = sim.state;
    return {
      lens,
      auto,
      policy,
      control,
      ticks,
      paused,
      W,
      H,
      pTop: (H * 3) / 10,
      pBot: (H * 7) / 10,
      dog: { ...dog },
      pads: pads.map((p) => ({ ...p })),
      dogPads: dogPads.map((p) => ({ ...p })),
      grains: grains.length,
      puddles: puddles.length,
      stains: stains.length,
      dissolved,
      stats: { ...stats },
      sample: sample.phase,
      packet: lastPacket,
      decision: lastDecision,
      dogPrints: prints
        .filter((p) => p.who === 'dog')
        .map((p) => ({ x: Math.round(p.x), y: Math.round(p.y), pain: +p.pain.toFixed(2) })),
    };
  };
  window.keyPressed = function () {
    if (!sim || document.activeElement?.matches('button,select,a')) return;
    const k = (key || '').toLowerCase();
    if (k === '1') setLens('city');
    else if (k === '2') setLens('paw');
    else if (k === '3') setLens('boot');
    else if (k === 'a' || k === 'ф') toggleAuto();
    else if (k === 's' || k === 'ы') addSalt();
    else if (k === 'w' || k === 'ц') wipe();
    else if (k === 'r' || k === 'к') resetInteractive();
  };
}
