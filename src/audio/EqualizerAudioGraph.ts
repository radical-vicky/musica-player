import type { EqualizerSettings } from '../providers/EqualizerProvider';

type AudioNodeLike = {
  connect: (destination: any, output?: number, input?: number) => any;
  disconnect: () => void;
  channelCount?: number;
  channelCountMode?: string;
  channelInterpretation?: string;
};

type AudioBufferLike = {
  getChannelData: (channel: number) => Float32Array;
};

type AudioContextLike = {
  destination: any;
  sampleRate: number;
  createBiquadFilter: () => any;
  createGain: () => any;
  createChannelSplitter: (numberOfOutputs?: number) => any;
  createChannelMerger: (numberOfInputs?: number) => any;
  createConvolver: () => any;
  createWaveShaper: () => any;
  createBuffer: (
    channels: number,
    length: number,
    sampleRate: number
  ) => AudioBufferLike;
};

const FREQUENCIES = [60, 150, 400, 1000, 2400, 6000, 14000];

const clamp = (value: number, minimum: number, maximum: number) =>
  Math.min(maximum, Math.max(minimum, value));

type RoomProfile = {
  decay: number;
  wet: number;
  damping: number;
  earlyReflection: number;
};

const ROOM_PROFILES: Record<string, RoomProfile> = {
  Off: { decay: 0, wet: 0, damping: 0, earlyReflection: 0 },
  'Small Room': { decay: 0.32, wet: 0.17, damping: 0.78, earlyReflection: 0.35 },
  'Medium Room': { decay: 0.65, wet: 0.21, damping: 0.65, earlyReflection: 0.3 },
  'Large Room': { decay: 1.05, wet: 0.25, damping: 0.55, earlyReflection: 0.25 },
  'Small Hall': { decay: 1.35, wet: 0.27, damping: 0.52, earlyReflection: 0.22 },
  'Medium Hall': { decay: 2.0, wet: 0.32, damping: 0.42, earlyReflection: 0.18 },
  'Large Hall': { decay: 2.8, wet: 0.38, damping: 0.34, earlyReflection: 0.14 },
};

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
      index === 0 ? 'lowshelf' :
      index === FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';

    filter.frequency.value = frequency;
    filter.Q.value = index === 0 || index === 6 ? 0.75 : 0.9;
    filter.gain.value = 0;

    return filter;
  });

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

  const dryGain = context.createGain();
  const convolver = context.createConvolver();
  const wetGain = context.createGain();

  dryGain.gain.value = 1;
  wetGain.gain.value = 0;
  convolver.normalize = true;

  const splitter = context.createChannelSplitter(2);
  const merger = context.createChannelMerger(2);

  splitter.channelCount = 2;
  splitter.channelCountMode = 'explicit';
  splitter.channelInterpretation = 'speakers';

  const leftToMid = context.createGain();
  const rightToMid = context.createGain();
  const leftToSide = context.createGain();
  const rightToSide = context.createGain();

  const midBus = context.createGain();
  const sideBus = context.createGain();
  const sideToLeft = context.createGain();
  const sideToRight = context.createGain();

  const output = context.createGain();
  const limiter = context.createWaveShaper();

  const limiterCurve = new Float32Array(1025);
  const limiterThreshold = 0.82;
  const limiterScale = Math.tanh(1.5);
  for (let index = 0; index < limiterCurve.length; index += 1) {
    const input = (index / (limiterCurve.length - 1)) * 2 - 1;
    const magnitude = Math.abs(input);
    const sign = input < 0 ? -1 : 1;
    const limitedMagnitude =
      magnitude <= limiterThreshold
        ? magnitude
        : limiterThreshold +
          (1 - limiterThreshold) *
            (Math.tanh(
              ((magnitude - limiterThreshold) / (1 - limiterThreshold)) * 1.5
            ) /
              limiterScale);
    limiterCurve[index] = limitedMagnitude * sign;
  }
  limiter.curve = limiterCurve;
  limiter.oversample = 'none';

  /* ---------------- static wiring ---------------- */

  source.connect(subBass);
  subBass.connect(bassPunch);
  bassPunch.connect(filters[0]);

  for (let index = 0; index < filters.length - 1; index += 1) {
    filters[index].connect(filters[index + 1]);
  }

  const lastFilter = filters[filters.length - 1];

  lastFilter.connect(dryGain);
  dryGain.connect(splitter);

  splitter.connect(leftToMid, 0);
  splitter.connect(rightToMid, 1);

  leftToMid.gain.value = 0.5;
  rightToMid.gain.value = 0.5;
  leftToMid.connect(midBus);
  rightToMid.connect(midBus);

  splitter.connect(leftToSide, 0);
  splitter.connect(rightToSide, 1);

  leftToSide.gain.value = 0.5;
  rightToSide.gain.value = -0.5;
  leftToSide.connect(sideBus);
  rightToSide.connect(sideBus);

  midBus.connect(merger, 0, 0);
  midBus.connect(merger, 0, 1);

  sideBus.connect(sideToLeft);
  sideBus.connect(sideToRight);

  sideToLeft.gain.value = 1;
  sideToRight.gain.value = -1;

  sideToLeft.connect(merger, 0, 0);
  sideToRight.connect(merger, 0, 1);

  merger.connect(limiter);
  limiter.connect(output);
  output.connect(context.destination);

  /* ---------------- reverb path (dynamic) ---------------- */

  // The convolver is wired in ONLY when a room effect is active.
  // The flag below tracks whether the path is currently connected.
  let roomPathConnected = false;

  const connectRoomPath = () => {
    if (roomPathConnected) return;
    lastFilter.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(splitter);
    roomPathConnected = true;
  };

  const disconnectRoomPath = () => {
    if (!roomPathConnected) return;
    try {
      lastFilter.disconnect(convolver);
    } catch {
      // Fall back to disconnecting from everything if the specific
      // destination overload is unsupported.
      try {
        lastFilter.disconnect();
        lastFilter.connect(dryGain);
      } catch {}
    }
    try {
      convolver.disconnect();
    } catch {}
    try {
      wetGain.disconnect();
    } catch {}
    roomPathConnected = false;
  };

  const impulseCache = new Map<string, AudioBufferLike>();

  const createImpulse = (roomName: string): AudioBufferLike | null => {
    const profile = ROOM_PROFILES[roomName];

    if (!profile || profile.decay <= 0) return null;

    const cached = impulseCache.get(roomName);
    if (cached) return cached;

    const sampleRate = context.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * profile.decay));
    const impulse = context.createBuffer(2, length, sampleRate);

    for (let channel = 0; channel < 2; channel += 1) {
      const data = impulse.getChannelData(channel);

      for (let index = 0; index < length; index += 1) {
        const progress = index / length;
        const envelope = Math.pow(
          1 - progress,
          2.2 + profile.damping * 3.2
        );

        const early =
          index < sampleRate * 0.055
            ? profile.earlyReflection *
              Math.exp(-progress * 55) *
              Math.sin(index * 0.035 + channel)
            : 0;

        data[index] = (Math.random() * 2 - 1) * envelope * 0.75 + early;
      }
    }

    impulseCache.set(roomName, impulse);
    return impulse;
  };

  let currentRoom = '';

  const update = (settings: EqualizerSettings) => {
    const active = settings.enabled;

    const bassAmount = clamp(
      Number(settings.bassBoostAmount ?? 55), 0, 100
    ) / 100;

    const clarityAmount = clamp(
      Number(settings.clarityAmount ?? 50), 0, 100
    ) / 100;

    const spatialAmount = clamp(
      Number(settings.spatialAmount ?? 45), 0, 100
    ) / 100;

    const roomAmount = clamp(
      Number(settings.roomAmount ?? 35), 0, 100
    ) / 100;

    const roomName = settings.roomEffect ?? 'Off';
    const roomProfile = ROOM_PROFILES[roomName] ?? ROOM_PROFILES.Off;

    subBass.gain.value =
      active && settings.bassBoost ? bassAmount * 3.5 : 0;

    bassPunch.gain.value =
      active && settings.bassBoost ? bassAmount * 2 : 0;

    const gains = filters.map((_, index) => {
      if (!active) return 0;

      let gain = Number(settings.bands[index] ?? 0);

      if (settings.bassBoost) {
        if (index === 0) gain += bassAmount * 1.5;
        if (index === 1) gain += bassAmount * 0.75;
        if (index === 2) gain -= bassAmount * 0.4;
      }

      if (settings.clarity) {
        if (index === 2) gain -= clarityAmount;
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

    const width =
      active && settings.spatial ? 1 + spatialAmount * 0.25 : 1;

    sideToLeft.gain.value = width;
    sideToRight.gain.value = -width;

    if (roomName !== currentRoom) {
      currentRoom = roomName;

      try {
        if (roomName !== 'Off') {
          convolver.buffer = createImpulse(roomName);
          connectRoomPath();
        } else {
          disconnectRoomPath();
          convolver.buffer = null;
        }
      } catch (error) {
        console.warn('[RADICAL REVERB] Could not create impulse:', error);
        convolver.buffer = null;
        disconnectRoomPath();
      }
    }

    const wetLevel =
      active && roomName !== 'Off'
        ? roomProfile.wet * roomAmount
        : 0;

    wetGain.gain.value = wetLevel;
    dryGain.gain.value = 1;
    output.gain.value = 1;
  };

  update(initialSettings);

  let disposed = false;

  return {
    update,

    dispose: () => {
      if (disposed) return;
      disposed = true;

      const nodes = [
        subBass,
        bassPunch,
        ...filters,
        dryGain,
        convolver,
        wetGain,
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
        limiter,
        output,
      ];

      nodes.forEach((node) => {
        try {
          node.disconnect();
        } catch {}
      });

      /*
       * The MediaElementAudioSourceNode is NOT disconnected here.
       * AudioEngine.native.tsx owns that node and disconnects it
       * itself at the correct moment (after the <Audio> element has
       * been paused). Calling source.disconnect() here was crashing
       * on Android when the old Audio element was being torn down
       * during a track switch.
       */

      try {
        convolver.buffer = null;
      } catch {}

      impulseCache.clear();
    },
  };
}