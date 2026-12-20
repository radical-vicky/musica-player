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
] as const;

export type EqualizerPreset = (typeof EQUALIZER_PRESETS)[number];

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
};

const PRESET_VALUES: Record<EqualizerPreset, number[]> = {
  Normal: [0, 0, 0, 0, 0, 0, 0],
  'Bass Boost': [2, 1, 0, 0, 0, 0.5, 0.5],
  Rock: [4, 2, -1, 1, 2, 3, 3],
  Pop: [0, 2, 2, 3, 2, 1, 0],
  Classical: [2, 1, 0, 1, 1, 2, 2],
  Jazz: [2, 1, 0, 1, -1, 1, 2],
  Vocal: [-2, -1, 1, 3, 3, 2, 1],
  Dance: [4, 3, 1, 0, 2, 3, 3],
};

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));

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

  useEffect(() => {
    let mounted = true;

    const loadSettings = async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);

        if (stored && mounted) {
          const parsed = JSON.parse(stored) as Partial<EqualizerSettings>;

          setSettings({
            ...DEFAULT_SETTINGS,
            ...parsed,
            bands:
              Array.isArray(parsed.bands) && parsed.bands.length === 7
                ? parsed.bands.map((value) =>
                    clamp(Number(value), -12, 12)
                  )
                : DEFAULT_SETTINGS.bands,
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

    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings)).catch(
      (error) => console.warn('Could not save equalizer settings:', error)
    );
  }, [settings]);

  const setEnabled = useCallback((value: boolean) => {
    setSettings((previous) => ({ ...previous, enabled: value }));
  }, []);

  const setPreset = useCallback((preset: EqualizerPreset) => {
    setSettings((previous) => ({
      ...previous,
      preset,
      bands: [...PRESET_VALUES[preset]],
      bassBoost: preset === 'Bass Boost' ? true : previous.bassBoost,
    }));
  }, []);

  const setBandGain = useCallback((index: number, value: number) => {
    setSettings((previous) => {
      const bands = [...previous.bands];
      bands[index] = clamp(value, -12, 12);

      return {
        ...previous,
        bands,
        preset: 'Normal',
      };
    });
  }, []);

  const setBassBoost = useCallback((value: boolean) => {
    setSettings((previous) => ({ ...previous, bassBoost: value }));
  }, []);

  const setClarity = useCallback((value: boolean) => {
    setSettings((previous) => ({ ...previous, clarity: value }));
  }, []);

  const setSpatial = useCallback((value: boolean) => {
    setSettings((previous) => ({ ...previous, spatial: value }));
  }, []);

  const setBassBoostAmount = useCallback((value: number) => {
    setSettings((previous) => ({
      ...previous,
      bassBoostAmount: clamp(value, 0, 100),
    }));
  }, []);

  const setClarityAmount = useCallback((value: number) => {
    setSettings((previous) => ({
      ...previous,
      clarityAmount: clamp(value, 0, 100),
    }));
  }, []);

  const setSpatialAmount = useCallback((value: number) => {
    setSettings((previous) => ({
      ...previous,
      spatialAmount: clamp(value, 0, 100),
    }));
  }, []);

  const resetEqualizer = useCallback(() => {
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
