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
    filter.Q.value = index === 0 || index === 6 ? 0.8 : 1.1;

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
    filters.forEach((filter, index) => {
      let gain = settings.enabled
        ? settings.bands[index] ?? 0
        : 0;

      if (settings.enabled && settings.bassBoost && index === 0) {
        gain += 3;
      }

      if (settings.enabled && settings.bassBoost && index === 1) {
        gain += 2;
      }

      if (settings.enabled && settings.clarity && index === 4) {
        gain += 1.5;
      }

      if (settings.enabled && settings.clarity && index === 5) {
        gain += 1;
      }

      filter.gain.value = clamp(gain, -12, 12);
    });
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
