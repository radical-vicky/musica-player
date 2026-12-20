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
};

type EqualizerContextValue = EqualizerSettings & {
  setEnabled: (value: boolean) => void;
  setPreset: (preset: EqualizerPreset) => void;
  setBandGain: (index: number, value: number) => void;
  setBassBoost: (value: boolean) => void;
  setClarity: (value: boolean) => void;
  setSpatial: (value: boolean) => void;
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
};

const PRESET_VALUES: Record<EqualizerPreset, number[]> = {
  Normal: [0, 0, 0, 0, 0, 0, 0],
  'Bass Boost': [8, 6, 3, 0, 0, 1, 2],
  Rock: [5, 3, -1, 2, 4, 5, 6],
  Pop: [-1, 2, 4, 5, 3, 1, -1],
  Classical: [4, 3, 1, 1, 2, 3, 4],
  Jazz: [4, 2, 1, 2, -1, 2, 4],
  Vocal: [-3, -1, 2, 5, 5, 3, 1],
  Dance: [6, 5, 2, 0, 3, 5, 6],
};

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
                    Math.max(-12, Math.min(12, Number(value) || 0))
                  )
                : DEFAULT_SETTINGS.bands,
          });
        }
      } catch (error) {
        console.warn('Could not load equalizer settings:', error);
      } finally {
        loaded.current = true;
      }
    };

    loadSettings();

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
      bands[index] = Math.max(-12, Math.min(12, value));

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

  const resetEqualizer = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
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
