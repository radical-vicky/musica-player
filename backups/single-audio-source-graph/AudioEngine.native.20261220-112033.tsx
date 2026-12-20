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
  const [readySource, setReadySource] = useState<string | null>(null);

  const settingsRef = useRef(settings);
  const shouldPlayRef = useRef(shouldPlay);
  const sourceRef = useRef(source);
  const mountedRef = useRef(false);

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
    try {
      graphRef.current?.dispose();
    } catch (error) {
      console.warn(
        '[RADICAL ENGINE] Graph disposal warning:',
        error
      );
    } finally {
      graphRef.current = null;
    }
  }, []);

  // Keep the context alive across React Strict Mode's
  // development cleanup/setup cycle.
  useLayoutEffect(() => {
    mountedRef.current = true;

    if (cleanupTimerRef.current !== null) {
      clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }

    return () => {
      mountedRef.current = false;
      playRequestRef.current += 1;

      cleanupTimerRef.current = setTimeout(() => {
        cleanupTimerRef.current = null;

        // A Strict Mode re-setup or a new mount may have
        // cancelled this cleanup before it executes.
        if (mountedRef.current) return;

        console.log('[RADICAL ENGINE] Disposing audio engine.');

        disposeGraph();

        try {
          if (audioContext.state !== 'closed') {
            void audioContext.close().catch((error) => {
              console.warn(
                '[RADICAL ENGINE] Audio context close warning:',
                error
              );
            });
          }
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
    if (!mountedRef.current) return;

    if (audioContext.state === 'closed') {
      console.warn(
        '[RADICAL ENGINE] Ignoring load event: audio context is closed.'
      );
      return;
    }

    try {
      const audioHandle = audioRef.current;

      if (!audioHandle) {
        throw new Error('Audio source is not ready.');
      }

      const nativeSource = (
          audioHandle as AudioTagHandle & {
            getFileSourceNode: () => {
              duration: number;
              currentTime: number;
              routedThroughMediaElement: boolean;
            } | null;
          }
        ).getFileSourceNode();

      console.log('[RADICAL SOURCE DIAGNOSTIC] After load:', {
        source: sourceRef.current,
        hasNode: nativeSource !== null,
        duration: nativeSource?.duration,
        currentTime: nativeSource?.currentTime,
        routedThroughMediaElement:
          nativeSource?.routedThroughMediaElement,
      });

      // The Audio component creates a new native file-source node
      // whenever its source URI changes. Never retain a graph that
      // is connected to the previous track's native source.
      console.log(
        '[RADICAL ENGINE] Rebuilding equalizer graph for:',
        sourceRef.current
      );

      disposeGraph();

      console.log('[RADICAL ENGINE] Creating media source node.');

      const sourceNode =
        audioContext.createMediaElementSource(audioHandle);

      console.log('[RADICAL ENGINE] Creating equalizer graph.');

      graphRef.current = createEqualizerAudioGraph(
        audioContext,
        sourceNode,
        settingsRef.current
      );

      console.log(
        '[RADICAL ENGINE] Audio graph ready for:',
        sourceRef.current
      );

      setReadySource(source);
      callbacksRef.current.onLoad?.();
    } catch (error) {
      console.error('[RADICAL ENGINE] Load/graph error:', error);

      setReadySource(null);

      callbacksRef.current.onError?.(
        error instanceof Error
          ? error
          : new Error('Unable to initialize the native equalizer.')
      );
    }
  }, [audioContext, source]);

  // Reset playback readiness whenever the selected track changes.
  useLayoutEffect(() => {
    playRequestRef.current += 1;

    setReadySource(null);

    audioRef.current?.pause();

    console.log(
      '[RADICAL ENGINE] Source changed; playback request reset:',
      source
    );
  }, [source]);

  // Apply EQ changes immediately without restarting playback.
  useEffect(() => {
    if (!graphRef.current) return;
    if (String(audioContext.state) === 'closed') return;

    try {
      graphRef.current.update(settings);

      console.log('[RADICAL ENGINE] Equalizer settings applied:', {
        enabled: settings.enabled,
        preset: settings.preset,
        bands: settings.bands,
        bassBoost: settings.bassBoost,
        clarity: settings.clarity,
        spatial: settings.spatial,
        roomEffect: settings.roomEffect,
        roomAmount: settings.roomAmount,
      });
    } catch (error) {
      console.error(
        '[RADICAL ENGINE] Equalizer update failed:',
        error
      );
    }
  }, [settings, audioContext]);

  // There is one automatic playback-start mechanism.
  // It runs after the newly selected track is ready.
  useEffect(() => {
    if (readySource !== source) return;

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
        if (!mountedRef.current) return;

        if (audioContext.state === 'closed') {
          console.warn(
            '[RADICAL ENGINE] Playback skipped: audio context is closed.'
          );
          return;
        }

        console.log('[RADICAL ENGINE] Resuming audio context.');

        await audioContext.resume();

        if (
          cancelled ||
          !mountedRef.current ||
          requestId !== playRequestRef.current
        ) {
          console.log(
            '[RADICAL ENGINE] Ignoring outdated playback request.'
          );
          return;
        }

        if (String(audioContext.state) === 'closed') return;
        if (!shouldPlayRef.current) return;

        const audioHandle = audioRef.current;

        if (!audioHandle) {
          throw new Error('Audio element is unavailable.');
        }

        console.log(
          '[RADICAL ENGINE] Audio context resumed; starting playback.'
        );

        const nativeSource = (
          audioHandle as AudioTagHandle & {
            getFileSourceNode: () => {
              duration: number;
              currentTime: number;
              routedThroughMediaElement: boolean;
            } | null;
          }
        ).getFileSourceNode();

        console.log('[RADICAL SOURCE DIAGNOSTIC] Before play:', {
          source: sourceRef.current,
          hasNode: nativeSource !== null,
          duration: nativeSource?.duration,
          currentTime: nativeSource?.currentTime,
          routedThroughMediaElement:
            nativeSource?.routedThroughMediaElement,
        });

        audioHandle.play();
      } catch (error) {
        if (
          cancelled ||
          !mountedRef.current ||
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
  }, [shouldPlay, readySource, source, audioContext]);

  useImperativeHandle(
    forwardedRef,
    () => ({
      play: () => {
        void (async () => {
          try {
            if (!mountedRef.current) return;

            if (audioContext.state === 'closed') {
              console.warn(
                '[RADICAL ENGINE] Imperative play ignored: context is closed.'
              );
              return;
            }

            await audioContext.resume();

            if (!mountedRef.current) return;
            if (String(audioContext.state) === 'closed') return;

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

            if (!mountedRef.current) return;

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
        if (!mountedRef.current) return;

        console.error('[RADICAL ENGINE] Audio component error:', error);

        setReadySource(null);

        callbacksRef.current.onError?.(error);
      }}
      onPositionChange={(seconds) => {
        if (!mountedRef.current) return;
        callbacksRef.current.onPositionChange?.(seconds);
      }}
      onEnded={() => {
        if (!mountedRef.current) return;
        callbacksRef.current.onEnded?.();
      }}
      onPlay={() => {
        if (!mountedRef.current) return;

        console.log('[RADICAL ENGINE] Audio play event');

        callbacksRef.current.onPlay?.();
      }}
      onPause={() => {
        if (!mountedRef.current) return;
        callbacksRef.current.onPause?.();
      }}
      onWaiting={() => {
        if (!mountedRef.current) return;
        callbacksRef.current.onWaiting?.();
      }}
      onPlaying={() => {
        if (!mountedRef.current) return;

        console.log('[RADICAL ENGINE] Audio playing event');

        callbacksRef.current.onPlaying?.();
      }}
    />
  );
});

AudioEngine.displayName = 'AudioEngine';

