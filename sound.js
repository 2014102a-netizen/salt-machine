const stepSound = (() => {
  const button = document.getElementById('step-sound');
  const status = document.getElementById('sound-status');
  const voice = document.getElementById('howl');
  const inset = document.getElementById('voice-inset');
  const postcard = document.getElementById('postcard');
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  let context, bus, texture;
  let enabled = false,
    request = 0,
    lastStep = -Infinity;
  let lastVoice = -Infinity;
  const crunches = [];
  let stride = 0;

  // Два пика давления — пятка и перекат подошвы. Между ними ломаются отдельные кристаллы.
  function makeCrunch(seed) {
    const rate = context.sampleRate;
    const buffer = context.createBuffer(1, Math.ceil(rate * 0.32), rate);
    const data = buffer.getChannelData(0);
    const next = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 118; i++) {
      const heel = i < 41;
      const start = (heel ? 0 : 0.075) + Math.pow(next(), 1.6) * (heel ? 0.084 : 0.17);
      const duration = 0.005 + next() * 0.032;
      const frequency = 740 + next() * 3150;
      const phase = (2 * Math.PI * frequency) / rate;
      const strength = (0.04 + next() ** 3 * 0.25) * (1 - start * 2);
      const offset = Math.floor(start * rate);
      for (let j = 0; j < duration * rate; j++) {
        const decay = Math.exp((-5 * j) / (duration * rate));
        data[offset + j] += strength * decay * (0.58 * Math.sin(j * phase) + 0.42 * (next() * 2 - 1));
      }
    }
    const peak = data.reduce((max, value) => Math.max(max, Math.abs(value)), 0.01);
    for (let i = 0; i < data.length; i++) data[i] /= peak;
    return buffer;
  }

  function stopVoice() {
    if (!voice?.pause) return;
    voice.pause();
    inset.hidden = true;
  }

  function howl() {
    if (!enabled || !voice?.play || document.hidden) return;
    const now = performance.now();
    if (!voice.paused || !postcard.paused || now - lastVoice < 18000) return;
    postcard.pause();
    lastVoice = now;
    voice.currentTime = 0;
    voice.volume = 0.58;
    inset.hidden = false;
    voice.play().catch(() => {
      inset.hidden = true;
      status.textContent = 'Для воспроизведения голоса нажмите «Показать порог боли».';
      lastVoice = -Infinity;
    });
  }
  voice?.addEventListener?.('ended', () => {
    inset.hidden = true;
  });
  postcard?.addEventListener?.('play', stopVoice);

  function initialize() {
    context = new AudioContext();
    for (let i = 0; i < 5; i++) crunches.push(makeCrunch(8741 + i));
    bus = context.createGain();
    bus.gain.value = 0;
    bus.connect(context.destination);
    texture = context.createBuffer(1, Math.ceil(context.sampleRate * 0.25), context.sampleRate);
    const data = texture.getChannelData(0);
    let seed = 907;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = seed / 2147483648 - 1;
    }
  }

  async function toggle() {
    const revision = ++request;
    enabled = !enabled;
    button.setAttribute('aria-pressed', String(enabled));
    status.textContent = '';
    if (!enabled) {
      stopVoice();
      bus?.gain.setTargetAtTime(0, context.currentTime, 0.008);
      return;
    }
    try {
      if (!context) initialize();
      if (context.state !== 'running') await context.resume();
      if (revision !== request) return;
      bus.gain.setTargetAtTime(0.62, context.currentTime, 0.008);
      lastStep = -Infinity;
    } catch {
      if (revision !== request) return;
      enabled = false;
      button.setAttribute('aria-pressed', 'false');
      status.textContent = 'Звук недоступен. Можно повторить попытку.';
    }
  }

  function envelope(source, at, length, volume) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(gain);
    gain.connect(bus);
  }

  function noise(at, length, frequency, volume, offset = 0) {
    const source = context.createBufferSource();
    source.buffer = texture;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 0.75;
    source.connect(filter);
    envelope(filter, at, length, volume);
    source.start(at, offset, length);
  }

  function thud(at, length, from, to, volume) {
    const source = context.createOscillator();
    source.frequency.setValueAtTime(from, at);
    source.frequency.exponentialRampToValueAtTime(to, at + length);
    envelope(source, at, length, volume);
    source.start(at);
    source.stop(at + length);
  }

  function play(contact, lens, snow) {
    const boot = contact.who === 'hand' && lens === 'boot';
    if (!boot && !contact.up && contact.outN >= 3 && contact.newly.length) howl();
    if (!enabled || context?.state !== 'running' || contact.up || document.hidden) return;
    const now = context.currentTime;
    if (now - lastStep < 0.085) return;
    lastStep = now;
    const at = now + 0.004;
    const level = boot ? 1 : 0.66;
    const density = Math.min(1, contact.total / 7);
    thud(at, boot ? 0.14 : 0.075, boot ? 128 : 185, boot ? 48 : 92, level * 0.15);
    if (boot) {
      thud(at + 0.088, 0.105, 102, 57, 0.09);
      if (contact.dom || snow) {
        const source = context.createBufferSource();
        source.buffer = crunches[stride++ % crunches.length];
        source.playbackRate.value = snow ? 0.76 : 1;
        const gain = context.createGain();
        gain.gain.value = (snow ? 0.29 : 0.48) * (contact.puddle > 0.2 ? 0.5 : 1);
        source.connect(gain);
        gain.connect(bus);
        source.start(at);
      }
    }
    if (contact.puddle > 0.2) {
      const splashFrequency = 720 + Math.min(585, contact.puddle * 135);
      noise(at, 0.14, splashFrequency, 0.37 * level);
      noise(at + 0.037, 0.09, 1490, 0.19 * level, 0.11);
    } else if (contact.dom) {
      noise(at, 0.065, boot ? 2350 : 1700, level * (0.22 + 0.15 * density));
      noise(at + 0.027, 0.047, boot ? 3100 : 2430, level * (0.12 + 0.14 * density), 0.12);
      noise(at + 0.051, 0.058, boot ? 1850 : 1300, 0.11 * level, 0.16);
    } else {
      noise(at, snow ? 0.115 : 0.064, snow ? 1020 : 510, level * (snow ? 0.26 : 0.14));
    }
    if (!boot && contact.newly.length) thud(at + 0.052, 0.09, 490, 300, 0.055);
  }

  if (AudioContext) button.addEventListener('click', toggle);
  else {
    button.disabled = true;
    status.textContent = 'В этом браузере звук шагов недоступен.';
  }
  function armDemo() {
    if (!enabled) toggle();
    stopVoice();
    postcard.pause();
    lastVoice = -Infinity;
  }
  return { play, armDemo, stopVoice };
})();
