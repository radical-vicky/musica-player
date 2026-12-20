import { useLayoutEffect } from 'react';

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';

import {
  Audio,
  AudioContext,
  type AudioTagHandle,
} from 'react-native-audio-api';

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
  const audioRef = useRef<AudioTagHandle>(null);
  const graphRef = useRef<EqualizerAudioGraph | null>(null);

  const [audioContext] = useState(() => new AudioContext());
  const [ready, setReady] = useState(false);

  const settingsRef = useRef(settings);
  const shouldPlayRef = useRef(shouldPlay);
  const sourceRef = useRef(source);

  const cleanupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const playRequestRef = useRef(0);

  settingsRef.current = settings;
  shouldPlayRef.current = shouldPlay;
  sourceRef.current = source;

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

  const disposeGraph = useCallback(() => {
    graphRef.current?.dispose();
    graphRef.current = null;
  }, []);

  // Keep the context and graph alive across React's development
  // Strict Mode effect cleanup/setup cycle.
  //
  // Actual unmount cleanup is deferred until the next event-loop turn.
  // A Strict Mode re-setup cancels this pending disposal.
  useEffect(() => {
    if (cleanupTimerRef.current !== null) {
      clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }

    return () => {
      cleanupTimerRef.current = setTimeout(() => {
        cleanupTimerRef.current = null;

        console.log('[RADICAL ENGINE] Disposing audio engine.');

        disposeGraph();

        try {
          void audioContext.close().catch((error) => {
            console.warn(
              '[RADICAL ENGINE] Audio context close warning:',
              error
            );
          });
        } catch (error) {
          console.warn(
            '[RADICAL ENGINE] Audio context cleanup warning:',
            error
          );
        }
      }, 0);
    };
  }, [audioContext, disposeGraph]);

  // Handle each successfully loaded track.
  // The media source node and graph are retained across track changes.
  const handleLoad = useCallback(() => {
    try {
      const audioHandle = audioRef.current;

      if (!audioHandle) {
        throw new Error('Audio source is not ready.');
      }

      if (!graphRef.current) {
        console.log('[RADICAL ENGINE] Creating media source node.');

        const sourceNode =
          audioContext.createMediaElementSource(audioHandle);

        console.log('[RADICAL ENGINE] Creating equalizer graph.');

        graphRef.current = createEqualizerAudioGraph(
          audioContext,
          sourceNode,
          settingsRef.current
        );
      } else {
        graphRef.current.update(settingsRef.current);
      }

      console.log(
        '[RADICAL ENGINE] Audio graph ready for:',
        sourceRef.current
      );

      setReady(true);
      callbacksRef.current.onLoad?.();
    } catch (error) {
      console.error('[RADICAL ENGINE] Load/graph error:', error);

      setReady(false);

      callbacksRef.current.onError?.(
        error instanceof Error
          ? error
          : new Error('Unable to initialize the native equalizer.')
      );
    }
  }, [audioContext]);

  // Reset playback readiness whenever the selected track changes.
  useLayoutEffect(() => {
    playRequestRef.current += 1;

    setReady(false);

    audioRef.current?.pause();

    console.log(
      '[RADICAL ENGINE] Source changed; playback request reset:',
      source
    );
  }, [source]);

  // Apply EQ changes immediately without restarting playback.
  useEffect(() => {
    if (!graphRef.current) return;

    try {
      graphRef.current.update(settings);

      console.log('[RADICAL ENGINE] Equalizer settings applied:', {
        enabled: settings.enabled,
        preset: settings.preset,
        bands: settings.bands,
        bassBoost: settings.bassBoost,
        clarity: settings.clarity,
        spatial: settings.spatial,
      });
    } catch (error) {
      console.error(
        '[RADICAL ENGINE] Equalizer update failed:',
        error
      );
    }
  }, [settings]);

  // There is one playback-start mechanism.
  // It runs after the newly selected track is ready.
  useEffect(() => {
    if (!ready) return;

    let cancelled = false;

    const requestId = ++playRequestRef.current;

    if (!shouldPlay) {
      audioRef.current?.pause();

      return () => {
        cancelled = true;
      };
    }

    const startPlayback = async () => {
      try {
        console.log('[RADICAL ENGINE] Resuming audio context.');

        await audioContext.resume();

        if (
          cancelled ||
          requestId !== playRequestRef.current
        ) {
          console.log(
            '[RADICAL ENGINE] Ignoring outdated playback request.'
          );
          return;
        }

        if (!shouldPlayRef.current) {
          return;
        }

        const audioHandle = audioRef.current;

        if (!audioHandle) {
          throw new Error('Audio element is unavailable.');
        }

        console.log(
          '[RADICAL ENGINE] Audio context resumed; starting playback.'
        );

        audioHandle.play();
      } catch (error) {
        if (
          cancelled ||
          requestId !== playRequestRef.current
        ) {
          return;
        }

        console.error(
          '[RADICAL ENGINE] Playback start failed:',
          error
        );

        callbacksRef.current.onError?.(
          error instanceof Error
            ? error
            : new Error('Unable to start audio playback.')
        );
      }
    };

    void startPlayback();

    return () => {
      cancelled = true;
    };
  }, [shouldPlay, ready, audioContext]);

  useImperativeHandle(
    forwardedRef,
    () => ({
      play: () => {
        void (async () => {
          try {
            await audioContext.resume();

            const audioHandle = audioRef.current;

            if (!audioHandle) {
              throw new Error('Audio element is unavailable.');
            }

            audioHandle.play();

            console.log(
              '[RADICAL ENGINE] Imperative play request sent.'
            );
          } catch (error) {
            console.error(
              '[RADICAL ENGINE] Imperative playback failed:',
              error
            );

            callbacksRef.current.onError?.(
              error instanceof Error
                ? error
                : new Error('Unable to start audio playback.')
            );
          }
        })();
      },

      pause: () => {
        audioRef.current?.pause();
      },

      seekTo: (seconds: number) => {
        audioRef.current?.seekToTime(Math.max(0, seconds));
      },
    }),
    [audioContext]
  );

  return (
    <Audio
      ref={audioRef}
      source={source}
      context={audioContext}
      autoPlay={false}
      controls={false}
      preload="auto"
      onLoad={handleLoad}
      onError={(error) => {
        console.error('[RADICAL ENGINE] Audio component error:', error);

        setReady(false);

        callbacksRef.current.onError?.(error);
      }}
      onPositionChange={(seconds) => {
        callbacksRef.current.onPositionChange?.(seconds);
      }}
      onEnded={() => {
        callbacksRef.current.onEnded?.();
      }}
      onPlay={() => {
        console.log('[RADICAL ENGINE] Audio play event');

        callbacksRef.current.onPlay?.();
      }}
      onPause={() => {
        callbacksRef.current.onPause?.();
      }}
      onWaiting={() => {
        callbacksRef.current.onWaiting?.();
      }}
      onPlaying={() => {
        console.log('[RADICAL ENGINE] Audio playing event');

        callbacksRef.current.onPlaying?.();
      }}
    />
  );
});

AudioEngine.displayName = 'AudioEngine';
