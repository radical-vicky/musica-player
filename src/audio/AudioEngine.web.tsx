import React, {
  createElement,
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';

import {
  createEqualizerAudioGraph,
  type EqualizerAudioGraph,
} from './EqualizerAudioGraph';

import type { EqualizerSettings } from '../providers/EqualizerProvider';

export type AudioEngineHandle = {
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
};

export type AudioEngineProps = {
  source: string;
  settings: EqualizerSettings;
  shouldPlay?: boolean;
  onPositionChange?: (seconds: number) => void;
  onEnded?: () => void;
  onLoad?: () => void;
  onPlay?: () => void;
  onPause?: () => void;
  onWaiting?: () => void;
  onPlaying?: () => void;
  onError?: (error: Error) => void;
};

export const AudioEngine = forwardRef<
  AudioEngineHandle,
  AudioEngineProps
>(function AudioEngine(
  {
    source,
    settings,
    shouldPlay = false,
    onPositionChange,
    onEnded,
    onLoad,
    onPlay,
    onPause,
    onWaiting,
    onPlaying,
    onError,
  },
  forwardedRef
) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const graphRef = useRef<EqualizerAudioGraph | null>(null);

  const [contextReady, setContextReady] = useState(false);
  const [ready, setReady] = useState(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const callbacksRef = useRef({
    onPositionChange,
    onEnded,
    onLoad,
    onPlay,
    onPause,
    onWaiting,
    onPlaying,
    onError,
  });

  callbacksRef.current = {
    onPositionChange,
    onEnded,
    onLoad,
    onPlay,
    onPause,
    onWaiting,
    onPlaying,
    onError,
  };

  useEffect(() => {
    const BrowserAudioContext =
      window.AudioContext ||
      (window as typeof window & {
        webkitAudioContext?: typeof AudioContext;
      }).webkitAudioContext;

    if (!BrowserAudioContext) {
      callbacksRef.current.onError?.(
        new Error('Web Audio API is not supported by this browser.')
      );
      return;
    }

    const context = new BrowserAudioContext();

    contextRef.current = context;
    setContextReady(true);

    return () => {
      graphRef.current?.dispose();
      graphRef.current = null;

      contextRef.current = null;
      void context.close();
    };
  }, []);

  const disposeGraph = useCallback(() => {
    graphRef.current?.dispose();
    graphRef.current = null;
  }, []);

  const handleLoad = useCallback(() => {
    const audio = audioRef.current;
    const context = contextRef.current;

    if (!audio || !context) return;

    try {
      if (!graphRef.current) {
        const sourceNode = context.createMediaElementSource(audio);

        graphRef.current = createEqualizerAudioGraph(
          context,
          sourceNode,
          settingsRef.current
        );
      } else {
        graphRef.current.update(settingsRef.current);
      }

      setReady(true);
      callbacksRef.current.onLoad?.();
    } catch (error) {
      setReady(false);

      callbacksRef.current.onError?.(
        error instanceof Error
          ? error
          : new Error('Unable to initialize the web equalizer.')
      );
    }
  }, []);

  useEffect(() => {
    const audio = audioRef.current;

    if (!contextReady || !audio || !source) return;

    setReady(false);
    audio.pause();
    audio.src = source;
    audio.load();
  }, [source, contextReady]);

  useEffect(() => {
    graphRef.current?.update(settings);
  }, [settings]);

  useEffect(() => {
    const audio = audioRef.current;
    const context = contextRef.current;

    if (!ready || !audio || !context) return;

    if (shouldPlay) {
      void context.resume();

      void audio.play().catch((error: unknown) => {
        callbacksRef.current.onError?.(
          error instanceof Error
            ? error
            : new Error('Browser could not start playback.')
        );
      });
    } else {
      audio.pause();
    }
  }, [shouldPlay, ready]);

  useImperativeHandle(
    forwardedRef,
    () => ({
      play: () => {
        const audio = audioRef.current;
        const context = contextRef.current;

        if (!audio || !context) return;

        void context.resume();

        void audio.play().catch((error: unknown) => {
          callbacksRef.current.onError?.(
            error instanceof Error
              ? error
              : new Error('Browser could not start playback.')
          );
        });
      },

      pause: () => {
        audioRef.current?.pause();
      },

      seekTo: (seconds: number) => {
        if (audioRef.current) {
          audioRef.current.currentTime = Math.max(0, seconds);
        }
      },
    }),
    []
  );

  useEffect(() => {
    return () => {
      disposeGraph();
    };
  }, [disposeGraph]);

  // Keep the engine mounted so its AudioContext survives track changes, but
  // do not render an empty media source before the first track is selected.
  if (!source) return null;

  return createElement('audio' as any, {
    ref: audioRef,
    src: source,
    preload: 'auto',
    controls: false,
    onLoadedMetadata: handleLoad,
    onTimeUpdate: (event: any) => {
      callbacksRef.current.onPositionChange?.(
        event.currentTarget.currentTime
      );
    },
    onEnded: () => callbacksRef.current.onEnded?.(),
    onPlay: () => callbacksRef.current.onPlay?.(),
    onPause: () => callbacksRef.current.onPause?.(),
    onWaiting: () => callbacksRef.current.onWaiting?.(),
    onPlaying: () => callbacksRef.current.onPlaying?.(),
    onError: () => {
      setReady(false);

      callbacksRef.current.onError?.(
        new Error('Unable to load this audio file in the browser.')
      );
    },
    style: {
      display: 'none',
    },
  });
});

AudioEngine.displayName = 'AudioEngine';
