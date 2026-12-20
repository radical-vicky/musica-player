import type { EqualizerSettings } from '../providers/EqualizerProvider';

type AudioNodeLike = {
  connect: (destination: any, output?: number, input?: number) => any;
  disconnect: () => void;
  channelCount?: number;
  channelCountMode?: string;
  channelInterpretation?: string;
};

type AudioContextLike = {
  destination: any;
  createBiquadFilter: () => any;
  createGain: () => any;
  createChannelSplitter: (numberOfOutputs?: number) => any;
  createChannelMerger: (numberOfInputs?: number) => any;
};

const FREQUENCIES = [60, 150, 400, 1000, 2400, 6000, 14000];

const clamp = (value: number, minimum: number, maximum: number) =>
  Math.min(maximum, Math.max(minimum, value));

const dbToLinear = (db: number) => Math.pow(10, db / 20);

export type EqualizerAudioGraph = {
  update: (settings: EqualizerSettings) => void;
  dispose: () => void;
};

export function createEqualizerAudioGraph(
  context: AudioContextLike,
  source: AudioNodeLike,
  initialSettings: EqualizerSettings
): EqualizerAudioGraph {
  // Seven-band tone control.
  const filters = FREQUENCIES.map((frequency, index) => {
    const filter = context.createBiquadFilter();

    filter.type =
      index === 0
        ? 'lowshelf'
        : index === FREQUENCIES.length - 1
          ? 'highshelf'
          : 'peaking';

    filter.frequency.value = frequency;
    filter.Q.value = index === 0 || index === 6 ? 0.75 : 0.9;

    return filter;
  });

  // Dedicated bass shaping filters.
  const subBass = context.createBiquadFilter();
  subBass.type = 'lowshelf';
  subBass.frequency.value = 55;
  subBass.gain.value = 0;
  subBass.Q.value = 0.7;

  const bassPunch = context.createBiquadFilter();
  bassPunch.type = 'peaking';
  bassPunch.frequency.value = 105;
  bassPunch.Q.value = 0.8;
  bassPunch.gain.value = 0;

  // Stereo mid/side processing.
  const splitter = context.createChannelSplitter(2);
  const merger = context.createChannelMerger(2);

  // Ensure mono sources are presented as dual-mono before splitting.
  splitter.channelCount = 2;
  splitter.channelCountMode = 'explicit';
  splitter.channelInterpretation = 'speakers';

  const midLeft = context.createGain();
  const midRight = context.createGain();
  const sideLeft = context.createGain();
  const sideRight = context.createGain();

  const output = context.createGain();

  // Audio path: source -> bass shaping -> seven-band EQ -> stereo processor.
  source.connect(subBass);
  subBass.connect(bassPunch);
  bassPunch.connect(filters[0]);

  for (let index = 0; index < filters.length - 1; index += 1) {
    filters[index].connect(filters[index + 1]);
  }

  filters[filters.length - 1].connect(splitter);

  // Mid = (L + R) / 2.
  // Side = (L - R) / 2.
  splitter.connect(midLeft, 0);
  splitter.connect(midRight, 1);
  splitter.connect(sideLeft, 0);
  splitter.connect(sideRight, 1);

  midLeft.gain.value = 0.5;
  midRight.gain.value = 0.5;
  sideLeft.gain.value = 0.5;
  sideRight.gain.value = -0.5;

  // Recombine: L = Mid + Side; R = Mid - Side.
  midLeft.connect(merger, 0, 0);
  sideLeft.connect(merger, 0, 0);
  midRight.connect(merger, 0, 1);
  sideRight.connect(merger, 0, 1);

  merger.connect(output);
  output.connect(context.destination);

  const update = (settings: EqualizerSettings) => {
    const active = settings.enabled;

    const bassAmount = clamp(
      Number(settings.bassBoostAmount ?? 55),
      0,
      100
    ) / 100;

    const clarityAmount = clamp(
      Number(settings.clarityAmount ?? 50),
      0,
      100
    ) / 100;

    const spatialAmount = clamp(
      Number(settings.spatialAmount ?? 45),
      0,
      100
    ) / 100;

    // Bass: sub-bass depth plus controlled punch.
    subBass.gain.value =
      active && settings.bassBoost ? bassAmount * 3.5 : 0;

    bassPunch.gain.value =
      active && settings.bassBoost ? bassAmount * 2.0 : 0;

    // Seven-band equalizer plus independent enhancements.
    const gains = filters.map((_, index) => {
      if (!active) return 0;

      let gain = Number(settings.bands[index] ?? 0);

      if (settings.bassBoost) {
        if (index === 0) gain += bassAmount * 1.5;
        if (index === 1) gain += bassAmount * 0.75;
        if (index === 2) gain -= bassAmount * 0.4;
      }

      if (settings.clarity) {
        if (index === 2) gain -= clarityAmount * 0.8;
        if (index === 4) gain += clarityAmount * 1.8;
        if (index === 5) gain += clarityAmount * 1.1;
        if (index === 6) gain += clarityAmount * 0.35;
      }

      return clamp(gain, -12, 12);
    });

    gains.forEach((gain, index) => {
      filters[index].gain.value = gain;
    });

    // Width is 100% at zero intensity and up to 150% at maximum.
    // Mid remains centred; side information is adjusted symmetrically.
    const width = active && settings.spatial
      ? 1 + spatialAmount * 0.5
      : 1;

    sideLeft.gain.value = 0.5 * width;
    sideRight.gain.value = -0.5 * width;

    // Conservative pre-gain compensation for EQ and enhancement boosts.
    const positiveGain = gains.reduce(
      (total, gain) => total + Math.max(0, gain),
      0
    );

    const enhancementGain =
      (active && settings.bassBoost ? bassAmount * 5.5 : 0) +
      (active && settings.clarity ? clarityAmount * 3.25 : 0);

    const estimatedBoost = positiveGain + enhancementGain;
    const headroomDb = active && estimatedBoost > 0
      ? Math.min(15, estimatedBoost * 0.65 + 1.5)
      : 0;

    output.gain.value = dbToLinear(-headroomDb);
  };

  update(initialSettings);

  let disposed = false;

  return {
    update,

    dispose: () => {
      if (disposed) return;
      disposed = true;

      const nodes = [
        source,
        subBass,
        bassPunch,
        ...filters,
        splitter,
        merger,
        midLeft,
        midRight,
        sideLeft,
        sideRight,
        output,
      ];

      nodes.forEach((node) => {
        try {
          node.disconnect();
        } catch {}
      });
    },
  };
}
