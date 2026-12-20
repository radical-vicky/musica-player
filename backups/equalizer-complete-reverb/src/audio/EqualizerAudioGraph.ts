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
  // Seven-band equalizer.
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
    filter.gain.value = 0;

    return filter;
  });

  // Dedicated bass enhancement filters.
  const subBass = context.createBiquadFilter();
  subBass.type = 'lowshelf';
  subBass.frequency.value = 55;
  subBass.Q.value = 0.7;
  subBass.gain.value = 0;

  const bassPunch = context.createBiquadFilter();
  bassPunch.type = 'peaking';
  bassPunch.frequency.value = 105;
  bassPunch.Q.value = 0.8;
  bassPunch.gain.value = 0;

  // Stereo mid/side processing.
  const splitter = context.createChannelSplitter(2);
  const merger = context.createChannelMerger(2);

  splitter.channelCount = 2;
  splitter.channelCountMode = 'explicit';
  splitter.channelInterpretation = 'speakers';

  // Correct stereo matrix:
  // Mid = (Left + Right) / 2
  // Side = (Left - Right) / 2
  const leftToMid = context.createGain();
  const rightToMid = context.createGain();

  const leftToSide = context.createGain();
  const rightToSide = context.createGain();

  const midBus = context.createGain();
  const sideBus = context.createGain();

  const sideToLeft = context.createGain();
  const sideToRight = context.createGain();

  const output = context.createGain();

  // Main audio path.
  source.connect(subBass);
  subBass.connect(bassPunch);
  bassPunch.connect(filters[0]);

  for (let index = 0; index < filters.length - 1; index += 1) {
    filters[index].connect(filters[index + 1]);
  }

  filters[filters.length - 1].connect(splitter);

  // Build the mid signal from BOTH input channels.
  splitter.connect(leftToMid, 0);
  splitter.connect(rightToMid, 1);

  leftToMid.gain.value = 0.5;
  rightToMid.gain.value = 0.5;

  leftToMid.connect(midBus);
  rightToMid.connect(midBus);

  // Build the side signal from BOTH input channels.
  splitter.connect(leftToSide, 0);
  splitter.connect(rightToSide, 1);

  leftToSide.gain.value = 0.5;
  rightToSide.gain.value = -0.5;

  leftToSide.connect(sideBus);
  rightToSide.connect(sideBus);

  // Reconstruct stereo:
  // Left  = Mid + Side
  // Right = Mid - Side
  midBus.connect(merger, 0, 0);
  midBus.connect(merger, 0, 1);

  sideBus.connect(sideToLeft);
  sideBus.connect(sideToRight);

  sideToLeft.gain.value = 1;
  sideToRight.gain.value = -1;

  sideToLeft.connect(merger, 0, 0);
  sideToRight.connect(merger, 0, 1);

  merger.connect(output);
  output.connect(context.destination);

  const update = (settings: EqualizerSettings) => {
    const active = settings.enabled;

    const bassAmount =
      clamp(Number(settings.bassBoostAmount ?? 55), 0, 100) / 100;

    const clarityAmount =
      clamp(Number(settings.clarityAmount ?? 50), 0, 100) / 100;

    const spatialAmount =
      clamp(Number(settings.spatialAmount ?? 45), 0, 100) / 100;

    // Clean low-frequency depth and punch.
    subBass.gain.value =
      active && settings.bassBoost ? bassAmount * 3.5 : 0;

    bassPunch.gain.value =
      active && settings.bassBoost ? bassAmount * 2.0 : 0;

    // Seven-band EQ and enhancement interaction.
    const gains = filters.map((_, index) => {
      if (!active) return 0;

      let gain = Number(settings.bands[index] ?? 0);

      if (settings.bassBoost) {
        if (index === 0) gain += bassAmount * 1.5;
        if (index === 1) gain += bassAmount * 0.75;
        if (index === 2) gain -= bassAmount * 0.4;
      }

      if (settings.clarity) {
        if (index === 2) gain -= clarityAmount * 1.0;
        if (index === 3) gain += clarityAmount * 0.5;
        if (index === 4) gain += clarityAmount * 1.8;
        if (index === 5) gain += clarityAmount * 1.1;
        if (index === 6) gain += clarityAmount * 0.35;
      }

      return clamp(gain, -12, 12);
    });

    gains.forEach((gain, index) => {
      filters[index].gain.value = gain;
    });

    // Stereo width: 100% at minimum, up to 125% at maximum.
    // Both channels retain their original centre information.
    const width =
      active && settings.spatial
        ? 1 + spatialAmount * 0.25
        : 1;

    sideToLeft.gain.value = width;
    sideToRight.gain.value = -width;

    // Moderate headroom compensation.
    // Avoid unnecessarily reducing normal playback volume.
    const maximumBandBoost = Math.max(
      0,
      ...gains
    );

    const enhancementBoost =
      (active && settings.bassBoost ? bassAmount * 3.5 : 0) +
      (active && settings.clarity ? clarityAmount * 2.0 : 0);

    const estimatedBoost = maximumBandBoost + enhancementBoost;

    const headroomDb =
      active && estimatedBoost > 2
        ? Math.min(8, (estimatedBoost - 2) * 0.45)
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
        leftToMid,
        rightToMid,
        leftToSide,
        rightToSide,
        midBus,
        sideBus,
        sideToLeft,
        sideToRight,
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
