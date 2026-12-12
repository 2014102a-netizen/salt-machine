{
  const width = 1056,
    height = 360,
    passCount = 7;
  const slider = document.getElementById('route-pass');
  const canvas = document.getElementById('routes-map');
  const ctx = canvas.getContext('2d');
  let seed = 120426;
  let paths = [];

  function run(memory) {
    const passes = Array.from({ length: passCount }, () => []);
    const machine = createMachine({
      width,
      height,
      seed,
      memory,
      onRoute(x, y, pass) {
        passes[pass - 1].push({ x, y, snow: isSnow(y, height) });
      },
    });
    machine.auto = true;
    while (machine.state.dog.pass <= passCount) machine.advanceTicks(14);
    return passes;
  }

  function paint() {
    const pass = Number(slider.value);
    const current = paths.map((route) => route[pass - 1]);
    const counts = current.map((steps) => steps.filter((step) => step.snow).length);
    document.getElementById('route-number').textContent = pass + ' из ' + passCount;
    document.getElementById('route-seed').textContent = 'Раскладка ' + seed;
    document.getElementById('route-score').textContent =
      'На снегу с памятью — ' +
      counts[0] +
      ' из ' +
      current[0].length +
      ', без памяти — ' +
      counts[1] +
      ' из ' +
      current[1].length +
      '.';
    ctx.save();
    ctx.scale(2, 2);
    ctx.fillStyle = '#e1e9e9';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#9da8a9';
    ctx.fillRect(0, height * 0.3, width, height * 0.4);
    ctx.translate(18, 0);
    ctx.scale((width - 20) / width, 1);
    current.forEach((points, index) => {
      const ink = index ? '#263f4c' : '#a1361d';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.setLineDash(index ? [6, 6] : []);
      ctx.beginPath();
      points.forEach(({ x, y }) => ctx.lineTo(x, y));
      ctx.stroke();
      points.forEach(({ x, y }, i) => {
        const next = points[i + 1] || points[i];
        const heading = Math.atan2(next.y - y, next.x - x) + Math.PI / 2;
        if (!index) tracks.stamp(ctx, x, y, heading, 0.39, ink);
        else {
          ctx.beginPath();
          ctx.arc(x, y, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = ink;
          ctx.fill();
        }
      });
    });
    ctx.restore();
  }

  function compare() {
    paths = [run(true), run(false)];
    paint();
  }
  slider.addEventListener('input', paint);
  document.getElementById('next-seed').addEventListener('click', () => {
    seed++;
    compare();
  });
  document.getElementById('first-seed').addEventListener('click', () => {
    seed = 120426;
    slider.value = passCount;
    compare();
  });
  compare();
}
