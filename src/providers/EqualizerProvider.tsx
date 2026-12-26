import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const EQUALIZER_FREQUENCIES = [
  { frequency: 60, label: '60 Hz', description: 'Sub Bass' },
  { frequency: 150, label: '150 Hz', description: 'Bass' },
  { frequency: 400, label: '400 Hz', description: 'Low Mid' },
  { frequency: 1000, label: '1 kHz', description: 'Midrange' },
  { frequency: 2400, label: '2.4 kHz', description: 'Upper Mid' },
  { frequency: 6000, label: '6 kHz', description: 'Presence' },
  { frequency: 14000, label: '14 kHz', description: 'Treble' },
] as const;

export const EQUALIZER_PRESETS = [
  'Normal',
  'Bass Boost',
  'Rock',
  'Pop',
  'Classical',
  'Jazz',
  'Vocal',
  'Dance',
  'Bass + Treble',
  'Treble',
  'Reggae',
  'Music',
  'Auto',
  'Hip Hop',
  'Metal',
] as const;

export type EqualizerPreset = (typeof EQUALIZER_PRESETS)[number] | 'Custom';

export const ROOM_EFFECTS = [
  'Off',
  'Small Room',
  'Medium Room',
  'Large Room',
  'Small Hall',
  'Medium Hall',
  'Large Hall',
] as const;

export type RoomEffect = (typeof ROOM_EFFECTS)[number];

export type EqualizerSettings = {
  enabled: boolean;
  preset: EqualizerPreset;
  bands: number[];
  bassBoost: boolean;
  clarity: boolean;
  spatial: boolean;
  bassBoostAmount: number;
  clarityAmount: number;
  spatialAmount: number;
  roomEffect: RoomEffect;
  roomAmount: number;
};

type EqualizerContextValue = EqualizerSettings & {
  setEnabled: (value: boolean) => void;
  setPreset: (preset: EqualizerPreset) => void;
  setBandGain: (index: number, value: number) => void;
  setBassBoost: (value: boolean) => void;
  setClarity: (value: boolean) => void;
  setSpatial: (value: boolean) => void;
  setBassBoostAmount: (value: number) => void;
  setClarityAmount: (value: number) => void;
  setSpatialAmount: (value: number) => void;
  setRoomEffect: (value: RoomEffect) => void;
  setRoomAmount: (value: number) => void;
  resetEqualizer: () => void;
};

const STORAGE_KEY = 'radical-player-equalizer-v1';

const DEFAULT_SETTINGS: EqualizerSettings = {
  enabled: true,
  preset: 'Normal',
  bands: [0, 0, 0, 0, 0, 0, 0],
  bassBoost: false,
  clarity: false,
  spatial: false,
  bassBoostAmount: 55,
  clarityAmount: 50,
  spatialAmount: 45,
  roomEffect: 'Off',
  roomAmount: 35,
};

const PRESET_VALUES: Record<EqualizerPreset, number[]> = {
  Normal: [0, 0, 0, 0, 0, 0, 0],
  Custom: [0, 0, 0, 0, 0, 0, 0],
  'Bass Boost': [2, 1, 0, 0, 0, 0.5, 0.5],
  Rock: [4, 2, -1, 1, 2, 3, 3],
  Pop: [0, 2, 2, 3, 2, 1, 0],
  Classical: [2, 1, 0, 1, 1, 2, 2],
  Jazz: [2, 1, 0, 1, -1, 1, 2],
  Vocal: [-2, -1, 1, 3, 3, 2, 1],
  Dance: [4, 3, 1, 0, 2, 3, 3],
  'Bass + Treble': [4, 1, 0, 0, 0, 2, 4],
  Treble: [-2, -1, -1, 0, 2, 4, 5],
  Reggae: [4, 2, 0, -1, 1, 2, 1],
  Music: [2, 1, 0, 1, 1, 1, 2],
  Auto: [1, 1, 0, 1, 1, 1, 1],
  'Hip Hop': [4, 3, 1, -1, 1, 2, 3],
  Metal: [4, 2, -1, 1, 3, 2, 4],
};

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));

const isPreset = (value: unknown): value is EqualizerPreset =>
  typeof value === 'string' &&
  (EQUALIZER_PRESETS as readonly string[]).includes(value);

const isRoomEffect = (value: unknown): value is RoomEffect =>
  typeof value === 'string' &&
  (ROOM_EFFECTS as readonly string[]).includes(value);

const EqualizerContext = createContext<EqualizerContextValue | undefined>(
  undefined
);

export function EqualizerProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [settings, setSettings] =
    useState<EqualizerSettings>(DEFAULT_SETTINGS);

  const loaded = useRef(false);
  const changedBeforeLoad = useRef(false);

  useEffect(() => {
    let mounted = true;

    const loadSettings = async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);

        if (stored && mounted && !changedBeforeLoad.current) {
          const parsed = JSON.parse(stored) as Partial<EqualizerSettings>;

          setSettings({
            ...DEFAULT_SETTINGS,
            ...parsed,
            preset: isPreset(parsed.preset)
              ? parsed.preset
              : DEFAULT_SETTINGS.preset,
            bands:
              Array.isArray(parsed.bands) && parsed.bands.length === 7
                ? parsed.bands.map((value) => clamp(Number(value), -12, 12))
                : [...DEFAULT_SETTINGS.bands],
            bassBoostAmount: clamp(
              Number(parsed.bassBoostAmount ?? DEFAULT_SETTINGS.bassBoostAmount),
              0,
              100
            ),
            clarityAmount: clamp(
              Number(parsed.clarityAmount ?? DEFAULT_SETTINGS.clarityAmount),
              0,
              100
            ),
            spatialAmount: clamp(
              Number(parsed.spatialAmount ?? DEFAULT_SETTINGS.spatialAmount),
              0,
              100
            ),
            roomEffect: isRoomEffect(parsed.roomEffect)
              ? parsed.roomEffect
              : 'Off',
            roomAmount: clamp(
              Number(parsed.roomAmount ?? DEFAULT_SETTINGS.roomAmount),
              0,
              100
            ),
          });
        }
      } catch (error) {
        console.warn('Could not load equalizer settings:', error);
      } finally {
        loaded.current = true;
      }
    };

    void loadSettings();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!loaded.current) return;

    const saveTimer = setTimeout(() => {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings)).catch(
        (error) => console.warn('Could not save equalizer settings:', error)
      );
    }, 180);

    return () => clearTimeout(saveTimer);
  }, [settings]);

  const setEnabled = useCallback((value: boolean) => {
    changedBeforeLoad.current = true;
    setSettings((previous) => ({ ...previous, enabled: value }));
  }, []);

  const setPreset = useCallback((preset: EqualizerPreset) => {
    changedBeforeLoad.current = true;
    if (preset === 'Custom') {
      // Custom is a status for manual edits, not a selectable preset.
      return;
    }

    setSettings((previous) => ({
      ...previous,
      preset,
      bands: [...PRESET_VALUES[preset]],
      bassBoost: preset === 'Bass Boost',
    }));
  }, []);

  const setBandGain = useCallback((index: number, value: number) => {
    if (index < 0 || index > 6) return;
    changedBeforeLoad.current = true;

    setSettings((previous) => {
      const bands = [...previous.bands];
      bands[index] = clamp(value, -12, 12);

      return { ...previous, bands, preset: 'Custom' };
    });
  }, []);

  const setBassBoost = useCallback((value: boolean) => {
    changedBeforeLoad.current = true;
    setSettings((previous) => ({ ...previous, bassBoost: value, preset: 'Custom' }));
  }, []);

  const setClarity = useCallback((value: boolean) => {
    changedBeforeLoad.current = true;
    setSettings((previous) => ({ ...previous, clarity: value, preset: 'Custom' }));
  }, []);

  const setSpatial = useCallback((value: boolean) => {
    changedBeforeLoad.current = true;
    setSettings((previous) => ({ ...previous, spatial: value, preset: 'Custom' }));
  }, []);

  const setBassBoostAmount = useCallback((value: number) => {
    changedBeforeLoad.current = true;
    setSettings((previous) => ({
      ...previous,
      bassBoostAmount: clamp(value, 0, 100),
      preset: 'Custom',
    }));
  }, []);

  const setClarityAmount = useCallback((value: number) => {
    changedBeforeLoad.current = true;
    setSettings((previous) => ({
      ...previous,
      clarityAmount: clamp(value, 0, 100),
      preset: 'Custom',
    }));
  }, []);

  const setSpatialAmount = useCallback((value: number) => {
    changedBeforeLoad.current = true;
    setSettings((previous) => ({
      ...previous,
      spatialAmount: clamp(value, 0, 100),
      preset: 'Custom',
    }));
  }, []);

  const setRoomEffect = useCallback((value: RoomEffect) => {
    changedBeforeLoad.current = true;
    setSettings((previous) => ({ ...previous, roomEffect: value, preset: 'Custom' }));
  }, []);

  const setRoomAmount = useCallback((value: number) => {
    changedBeforeLoad.current = true;
    setSettings((previous) => ({
      ...previous,
      roomAmount: clamp(value, 0, 100),
      preset: 'Custom',
    }));
  }, []);

  const resetEqualizer = useCallback(() => {
    changedBeforeLoad.current = true;
    setSettings({ ...DEFAULT_SETTINGS });
  }, []);

  const value = useMemo<EqualizerContextValue>(
    () => ({
      ...settings,
      setEnabled,
      setPreset,
      setBandGain,
      setBassBoost,
      setClarity,
      setSpatial,
      setBassBoostAmount,
      setClarityAmount,
      setSpatialAmount,
      setRoomEffect,
      setRoomAmount,
      resetEqualizer,
    }),
    [
      settings,
      setEnabled,
      setPreset,
      setBandGain,
      setBassBoost,
      setClarity,
      setSpatial,
      setBassBoostAmount,
      setClarityAmount,
      setSpatialAmount,
      setRoomEffect,
      setRoomAmount,
      resetEqualizer,
    ]
  );

  return (
    <EqualizerContext.Provider value={value}>
      {children}
    </EqualizerContext.Provider>
  );
}

export function useEqualizer() {
  const context = useContext(EqualizerContext);

  if (!context) {
    throw new Error('useEqualizer must be used inside EqualizerProvider');
  }

  return context;
}
