// All sound is synthesised with WebAudio: no audio files, no network.
// A whistle, a kick thump, a goal cheer and a UI click, each built from
// oscillators and filtered noise. Nothing plays until the first key or click,
// and M mutes everything.

export function createAudio() {
  const audio = {
    context: null,
    master: null,
    muted: false,
    cheerNoise: null, // a reusable noise buffer, built lazily
  };

  /** Create the context on the first user gesture; safe to call any time. */
  function ensure() {
    if (audio.context) {
      if (audio.context.state === 'suspended') audio.context.resume();
      return true;
    }
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return false;
      audio.context = new Context();
      audio.master = audio.context.createGain();
      audio.master.gain.value = audio.muted ? 0 : 0.5;
      audio.master.connect(audio.context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function noiseBuffer() {
    if (audio.cheerNoise) return audio.cheerNoise;
    const length = audio.context.sampleRate * 1.2;
    const buffer = audio.context.createBuffer(1, length, audio.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    audio.cheerNoise = buffer;
    return buffer;
  }

  /** A referee's whistle: two short peeps. */
  function whistle(long) {
    if (!ensure()) return;
    const now = audio.context.currentTime;
    const peeps = long ? [0, 0.35] : [0];
    for (const start of peeps) {
      const osc = audio.context.createOscillator();
      const gain = audio.context.createGain();
      osc.type = 'square';
      osc.frequency.value = 2350;
      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(0.16, now + start + 0.03);
      gain.gain.setValueAtTime(0.16, now + start + (long ? 0.28 : 0.14));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + (long ? 0.32 : 0.18));
      osc.connect(gain);
      gain.connect(audio.master);
      osc.start(now + start);
      osc.stop(now + start + 0.35);
    }
  }

  /** A boot on the ball: a low thump, harder for a shot. */
  function kick(power) {
    if (!ensure()) return;
    const now = audio.context.currentTime;
    const osc = audio.context.createOscillator();
    const gain = audio.context.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.12);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.25 + power * 0.25, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  /** A crowd roar for a goal: filtered noise swelling up, plus a little fanfare. */
  function cheer() {
    if (!ensure()) return;
    const now = audio.context.currentTime;
    const source = audio.context.createBufferSource();
    source.buffer = noiseBuffer();
    const filter = audio.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = audio.context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.5, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(audio.master);
    source.start(now);
    source.stop(now + 2);
    // A short three-note fanfare over the roar.
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = audio.context.createOscillator();
      const noteGain = audio.context.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      noteGain.gain.setValueAtTime(0.0001, now + 0.1 + i * 0.12);
      noteGain.gain.exponentialRampToValueAtTime(0.14, now + 0.14 + i * 0.12);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5 + i * 0.12);
      osc.connect(noteGain);
      noteGain.connect(audio.master);
      osc.start(now + 0.1 + i * 0.12);
      osc.stop(now + 0.6 + i * 0.12);
    });
  }

  /** A soft click for buttons. */
  function click() {
    if (!ensure()) return;
    const now = audio.context.currentTime;
    const osc = audio.context.createOscillator();
    const gain = audio.context.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  function toggleMute() {
    audio.muted = !audio.muted;
    if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.5;
    return audio.muted;
  }

  return { ensure, whistle, kick, cheer, click, toggleMute };
}
