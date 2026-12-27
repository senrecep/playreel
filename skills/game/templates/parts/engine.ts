// The sound of an engine from maths: no file. It follows two numbers, the speed of the engine and how hard it pulls. Web Audio only.
export interface Engine { set(rpm: number, pull: number): void; stop(): void }

export function createEngine(ctx: BaseAudioContext, to: AudioNode, cylinders = 6): Engine {
  const rough = new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 257 }, (_, i) => Math.tanh(((i - 128) / 128) * 2.4)), oversample: '2x' });
  const body = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 500, Q: 1.5 }), out = new GainNode(ctx, { gain: 0 }), hiss = new GainNode(ctx, { gain: 0 }), breath = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 900, Q: 0.7 });
  // A cylinder fires every second turn. The halves below it are what makes an engine rough and not a flute.
  const voices = [[1, 0.5, 'sawtooth'], [0.5, 0.42, 'triangle'], [1.503, 0.16, 'sawtooth'], [0.25, 0.22, 'square'], [2, 0.12, 'sawtooth']].map(([ratio, gain, type]) => {
    const wave = new OscillatorNode(ctx, { type: type as OscillatorType, frequency: 40 }), level = new GainNode(ctx, { gain: gain as number });
    wave.connect(level).connect(rough); wave.start();
    return { wave, ratio: ratio as number };
  });
  const noise = new AudioBufferSourceNode(ctx, { buffer: ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), loop: true }), data = noise.buffer!.getChannelData(0);
  for (let i = 0, a = 1; i < data.length; i++) { a = (Math.imul(a, 1103515245) + 12345) >>> 0; data[i] = a / 2 ** 31 - 1; }
  noise.connect(breath).connect(hiss).connect(out); noise.start();
  rough.connect(body).connect(out).connect(to);
  return {
    set(rpm, pull) {
      const t = ctx.currentTime, fire = (rpm / 60) * (cylinders / 2);
      for (const { wave, ratio } of voices) wave.frequency.setTargetAtTime(fire * ratio, t, 0.03);
      body.frequency.setTargetAtTime(260 + fire * (1.5 + pull * 5), t, 0.05);
      breath.frequency.setTargetAtTime(500 + fire * 4, t, 0.05);
      hiss.gain.setTargetAtTime(0.05 + pull * 0.16, t, 0.05);
      out.gain.setTargetAtTime(0.16 + pull * 0.2, t, 0.05);
    },
    stop() { for (const { wave } of voices) wave.stop(); noise.stop(); out.disconnect(); },
  };
}
