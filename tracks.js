// Формы отпечатков общие для живого поля и сравнительной карты.
const tracks = (() => {
  const heelPad = new Path2D(
    'M-20 18 C-20 10 -11 4 -8 -2 Q0 -11 8 -2 C12 5 21 9 20 18 Q18 28 8 24 Q0 21 -8 24 Q-19 28 -20 18Z',
  );
  const sole = new Path2D(
    'M-18 -38 C-13 -50 9 -52 17 -42 C25 -32 23 -16 19 -3 C14 12 19 18 18 35 Q17 46 2 47 Q-16 48 -18 38 L-17 19 C-15 7 -26 -21 -18 -38Z',
  );
  const treads = new Path2D();
  for (const y of [-38, -28, -18, -8, 3, 23, 33]) {
    const edge = y > 0 ? 14 : 18;
    for (const side of [-1, 1]) {
      treads.moveTo(side * edge, y);
      treads.lineTo(side * 4, y + 5);
      treads.lineTo(side * 4, y + 10);
      treads.lineTo(side * edge, y + 5);
      treads.closePath();
    }
  }
  function padShape(i) {
    if (i === 4) return heelPad;
    const pad = PADS[i];
    const shape = new Path2D();
    shape.ellipse(pad.x, pad.y, 8.7, 12.5, [0.46, 0.14, -0.14, -0.46][i], 0, Math.PI * 2);
    return shape;
  }
  const shapes = PADS.map((_, i) => padShape(i));
  function stamp(ctx, x, y, angle, size, ink, down) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(size, size);
    ctx.fillStyle = ink;
    shapes.forEach((shape, i) => {
      if (down && !down[i]) return;
      ctx.fill(shape);
      if (i < 4) {
        const { x, y } = PADS[i];
        ctx.beginPath();
        ctx.ellipse(x * 0.88, y - 16, 1.55, 3.8, x > 0 ? -0.2 : 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.restore();
  }

  function paw(ctx, x, y, angle, size, pads) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(size, size);
    const raised = pads.filter((p) => p.out).length >= 3;
    shapes.forEach((shape, i) => {
      const pad = pads[i],
        pos = PADS[i];
      const up = raised || pad.out;
      ctx.save();
      if (up) {
        ctx.translate(pos.x * 0.18, pos.y * 0.18 + 3);
        ctx.scale(0.68, 0.68);
        ctx.setLineDash([3, 3]);
      }
      const heat = Math.min(1, pad.pain / OUT_ON);
      ctx.fillStyle = `rgb(${48 + 169 * heat},${68 + 5 * heat},${75 - 23 * heat})`;
      ctx.strokeStyle = up ? '#f4b859' : '#f1e7cf';
      ctx.lineWidth = 1.6 / size;
      ctx.fill(shape);
      ctx.stroke(shape);
      ctx.fillStyle = '#ffedbd';
      for (let j = 0; j < Math.min(pad.stuck, 4); j++) ctx.fillRect(pos.x - 5 + j * 3, pos.y, 2, 3);
      ctx.restore();
    });
    ctx.restore();
  }

  function boot(ctx, x, y, stain) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.08);
    ctx.fillStyle = '#241f1a';
    ctx.fill(sole);
    ctx.strokeStyle = '#e7c37a';
    ctx.lineWidth = 2;
    ctx.stroke(sole);
    ctx.clip(sole);
    ctx.fillStyle = '#bc9858';
    ctx.fill(treads);
    ctx.fillStyle = '#80643f';
    ctx.fillRect(-10, 14, 20, 4);
    if (stain > 0) {
      ctx.strokeStyle = '#fff7e2';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      const edge = 39 - stain * 0.75;
      ctx.moveTo(-22, edge);
      ctx.bezierCurveTo(-10, edge - 13, 6, edge + 8, 22, edge - 3);
      ctx.stroke();
    }
    ctx.restore();
  }

  function impression(ctx, print, lens, ticks) {
    const age = (ticks - print.born) / 1150;
    if (age >= 1 || !print.down.some(Boolean)) return;
    ctx.save();
    ctx.globalAlpha = 0.78 * Math.pow(1 - age, 1.5);
    const ink =
      lens === 'city' ? '#324950' : lens === 'boot' ? '#f5e5c7' : print.pain > 2 ? '#ee8b63' : '#b0c6c7';
    if (print.boot) {
      ctx.translate(print.x, print.y);
      ctx.rotate(-0.08);
      ctx.scale(0.78, 0.78);
      ctx.clip(sole);
      ctx.fillStyle = ink;
      ctx.fill(treads);
    } else {
      stamp(ctx, print.x, print.y, print.a, 0.48, ink, print.down);
    }
    ctx.restore();
  }

  function marker(ctx, sample, lens) {
    const { x, y, r } = sample.object;
    const size = Math.max(9, r + 3);
    const label = { grain: 'Гранула', puddle: 'Лужа', stain: 'След' }[sample.phase];
    ctx.save();
    ctx.strokeStyle = lens === 'city' ? '#513613' : '#e9c074';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (const dx of [-1, 1])
      for (const dy of [-1, 1]) {
        ctx.moveTo(x + dx * (size - 6), y + dy * size);
        ctx.lineTo(x + dx * size, y + dy * size);
        ctx.lineTo(x + dx * size, y + dy * (size - 6));
      }
    ctx.moveTo(x, y - size);
    ctx.lineTo(x, y - size - 17);
    ctx.stroke();
    ctx.font = '13px system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#49371b';
    ctx.fillRect(x - 40, y - size - 40, 80, 23);
    ctx.fillStyle = '#fff2d6';
    ctx.fillText(label, x, y - size - 24);
    ctx.restore();
  }
  return { paw, boot, stamp, impression, marker };
})();
