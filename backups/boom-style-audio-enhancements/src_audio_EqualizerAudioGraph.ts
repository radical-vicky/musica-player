import type { EqualizerSettings } from '../providers/EqualizerProvider';

type AudioNodeLike = {
  connect: (destination: any) => any;
  disconnect: () => void;
};

type AudioContextLike = {
  destination: any;
  createBiquadFilter: () => any;
  createGain: () => any;
};

const FREQUENCIES = [60, 150, 400, 1000, 2400, 6000, 14000];

const clamp = (value: number, minimum: number, maximum: number) =>
  Math.min(maximum, Math.max(minimum, value));

export type EqualizerAudioGraph = {
  update: (settings: EqualizerSettings) => void;
  dispose: () => void;
};

export function createEqualizerAudioGraph(
  context: AudioContextLike,
  source: AudioNodeLike,
  initialSettings: EqualizerSettings
): EqualizerAudioGraph {
  const filters = FREQUENCIES.map((frequency, index) => {
    const filter = context.createBiquadFilter();

    filter.type =
      index === 0
        ? 'lowshelf'
        : index === FREQUENCIES.length - 1
          ? 'highshelf'
          : 'peaking';

    filter.frequency.value = frequency;
    filter.Q.value = index === 0 || index === 6 ? 0.8 : 1.0;

    return filter;
  });

  const output = context.createGain();
  output.gain.value = 1;

  source.connect(filters[0]);

  for (let index = 0; index < filters.length - 1; index += 1) {
    filters[index].connect(filters[index + 1]);
  }

  filters[filters.length - 1].connect(output);
  output.connect(context.destination);

  const update = (settings: EqualizerSettings) => {
    const gains = filters.map((_, index) => {
      if (!settings.enabled) return 0;

      let gain = settings.bands[index] ?? 0;

      // The Bass Boost preset already contains its bass enhancement.
      // Do not add the separate enhancement a second time.
      if (
        settings.bassBoost &&
        settings.preset !== 'Bass Boost'
      ) {
        if (index === 0) gain += 2;
        if (index === 1) gain += 1;
      }

      if (settings.clarity) {
        if (index === 4) gain += 0.75;
        if (index === 5) gain += 0.5;
      }

      return clamp(gain, -12, 12);
    });

    gains.forEach((gain, index) => {
      filters[index].gain.value = gain;
    });

    // Estimate combined positive EQ gain and reserve digital headroom.
    // This reduces clipping when multiple bands are boosted together.
    const positiveGain = gains.reduce(
      (total, gain) => total + Math.max(0, gain),
      0
    );

    const headroomDb = settings.enabled
      ? Math.min(12, 2 + positiveGain * 0.45)
      : 0;

    output.gain.value = Math.pow(10, -headroomDb / 20);
  };

  update(initialSettings);

  let disposed = false;

  return {
    update,

    dispose: () => {
      if (disposed) return;
      disposed = true;

      try {
        source.disconnect();
      } catch {}

      filters.forEach((filter) => {
        try {
          filter.disconnect();
        } catch {}
      });

      try {
        output.disconnect();
      } catch {}
    },
  };
}
