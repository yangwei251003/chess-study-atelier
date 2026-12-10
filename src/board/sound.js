// Original procedural wood and felt-piano sounds. Sources are scheduled at contact.
export function pieceSounds() {
  let context,
    bus,
    on = true,
    variant = 0;
  const active = new Set();
  function prime() {
    if (!on) return;
    try {
      if (!context) {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!Context) return;
        context = new Context();
        bus = context.createGain();
        bus.gain.value = 0.68;
        bus.connect(context.destination);
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch {
      /* Silent devices retain visual feedback. */
    }
  }
  function tone(when, hz, length, volume, type = 'sine', bend = 0.94) {
    const node = context.createOscillator(),
      amp = context.createGain();
    node.type = type;
    node.frequency.setValueAtTime(hz, when);
    node.frequency.exponentialRampToValueAtTime(hz * bend, when + length);
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.exponentialRampToValueAtTime(volume, when + 0.005);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + length);
    node.connect(amp);
    amp.connect(bus);
    active.add(node);
    node.onended = () => {
      node.disconnect();
      amp.disconnect();
      active.delete(node);
    };
    node.start(when);
    node.stop(when + length + 0.008);
  }
  function knock(when, heavy) {
    const variation = [1, 1.035, 0.977, 1.012][variant++ % 4],
      hz = (heavy ? 408 : 528) * variation;
    tone(when, hz, 0.092, 0.18, 'sine', 0.82);
    tone(when, hz * 2.91, 0.045, 0.083, 'triangle', 0.83);
    tone(when + 0.012, hz * 0.46, 0.108, heavy ? 0.08 : 0.036);
    const length = Math.ceil(context.sampleRate * 0.035),
      buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.11));
    const src = context.createBufferSource(),
      filter = context.createBiquadFilter(),
      gain = context.createGain();
    src.buffer = buffer;
    filter.type = 'bandpass';
    filter.frequency.value = heavy ? 1490 : 2350;
    filter.Q.value = 0.75;
    gain.gain.value = heavy ? 0.25 : 0.16;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    active.add(src);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
      active.delete(src);
    };
    src.start(when);
    if (heavy) tone(when + 0.055, hz * 1.66, 0.09, 0.065);
  }
  function play(capture, check, mate, draw) {
    if (!on || !context || context.state !== 'running') return;
    const now = context.currentTime + 0.004;
    knock(now, !!capture);
    if (mate) {
      [293.66, 369.99, 440, 587.33].forEach((hz, i) =>
        tone(now + 0.095 + i * 0.066, hz, 0.82 - i * 0.07, 0.077, 'sine', 1)
      );
    } else if (check && !draw) {
      tone(now + 0.09, 659.25, 0.22, 0.066, 'sine', 1);
      tone(now + 0.17, 880, 0.28, 0.042, 'sine', 1);
    }
  }
  function cancel() {
    for (const node of active) {
      try {
        node.stop();
      } catch {}
    }
  }
  return {
    prime,
    play,
    cancel,
    enable(value) {
      on = value;
      if (!value) cancel();
    },
    dispose() {
      cancel();
      if (context) context.close().catch(() => {});
    }
  };
}
