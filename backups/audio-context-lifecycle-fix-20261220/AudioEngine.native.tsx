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
  trackId: string;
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
    trackId,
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

  const [audioContext] = useState(
    () => new AudioContext({
      latencyHint: 'playback',
      androidOutputProfile: 'media',
    })
  );

  const [readySource, setReadySource] = useState<string | null>(null);

  const settingsRef = useRef(settings);
  const shouldPlayRef = useRef(shouldPlay);
  const sourceRef = useRef(source);

  const previousSourceRef = useRef(source);
  const previousTrackIdRef = useRef(trackId);
  const readySourceRef = useRef<string | null>(null);

  const mountedRef = useRef(false);

  const cleanupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const playRequestRef = useRef(0);

  settingsRef.current = settings;
  shouldPlayRef.current = shouldPlay;
  sourceRef.current = source;
  readySourceRef.current = readySource;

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

  // Keep one AudioContext and one media-element source node
  // for the lifetime of this mounted Audio component.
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

  // Called whenever the Audio component successfully loads a track.
  // IMPORTANT: createMediaElementSource must only be called once
  // for this AudioTagHandle. Reuse the existing graph for later tracks.
  const handleLoad = useCallback(() => {
    if (!mountedRef.current) return;

    if (audioContext.state === 'closed') {
      callbacksRef.current.onError?.(
        new Error('The audio context has already been closed.')
      );
      return;
    }

    const loadedSource = sourceRef.current;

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

      console.log('[RADICAL SOURCE DIAGNOSTIC] Track loaded:', {
        source: loadedSource,
        hasNativeNode: nativeSource !== null,
        duration: nativeSource?.duration,
        currentTime: nativeSource?.currentTime,
        routedThroughMediaElement:
          nativeSource?.routedThroughMediaElement,
        graphAlreadyExists: graphRef.current !== null,
      });

      if (!graphRef.current) {
        console.log(
          '[RADICAL ENGINE] Creating the one-time media source node.'
        );

        const sourceNode =
          audioContext.createMediaElementSource(audioHandle);

        console.log(
          '[RADICAL ENGINE] Creating the persistent equalizer graph.'
        );

        graphRef.current = createEqualizerAudioGraph(
          audioContext,
          sourceNode,
          settingsRef.current
        );

        console.log(
          '[RADICAL ENGINE] Persistent equalizer graph created.'
        );
      } else {
        console.log(
          '[RADICAL ENGINE] Reusing existing media source and equalizer graph:',
          loadedSource
        );

        graphRef.current.update(settingsRef.current);
      }

      setReadySource(loadedSource);
      callbacksRef.current.onLoad?.();
    } catch (error) {
      console.error('[RADICAL ENGINE] Load/graph error:', error);

      setReadySource(null);

      callbacksRef.current.onError?.(
        error instanceof Error
          ? error
          : new Error('Unable to initialize audio playback.')
      );
    }
  }, [audioContext]);

  // Detect both a changed audio source and a changed queue entry.
  // Different queue entries may intentionally reference the same URI.
  // Keep the Audio component and equalizer graph mounted.
  useLayoutEffect(() => {
    playRequestRef.current += 1;

    const sourceChanged = previousSourceRef.current !== source;
    const entryChanged = previousTrackIdRef.current !== trackId;

    previousSourceRef.current = source;
    previousTrackIdRef.current = trackId;

    const audioHandle = audioRef.current;

    audioHandle?.pause();

    if (sourceChanged) {
      setReadySource(null);

      console.log(
        '[RADICAL ENGINE] New audio source selected; waiting for load:',
        source
      );

      return;
    }

    if (entryChanged) {
      console.log('[RADICAL ENGINE] New queue entry selected:', {
        trackId,
        source,
        sourceAlreadyReady: readySourceRef.current === source,
      });

      if (readySourceRef.current === source && audioHandle) {
        try {
          audioHandle.seekToTime(0);

          console.log(
            '[RADICAL ENGINE] Same-source queue transition reset to 0:00:',
            trackId
          );
        } catch (error) {
          console.error(
            '[RADICAL ENGINE] Same-source seek failed:',
            error
          );

          callbacksRef.current.onError?.(
            error instanceof Error
              ? error
              : new Error('Unable to restart the selected track.')
          );
        }
      }
    }
  }, [source, trackId]);

  // Apply EQ changes immediately without rebuilding the graph.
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

  // Start playback only after the currently selected source has loaded.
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
          throw new Error('The audio context is closed.');
        }

        console.log(
          '[RADICAL ENGINE] Resuming audio context for:',
          source
        );

        await audioContext.resume();

        if (
          cancelled ||
          !mountedRef.current ||
          requestId !== playRequestRef.current
        ) {
          return;
        }

        if (String(audioContext.state) === 'closed') return;
        if (!shouldPlayRef.current) return;

        const audioHandle = audioRef.current;

        if (!audioHandle) {
          throw new Error('Audio element is unavailable.');
        }

        if (!graphRef.current) {
          throw new Error('The equalizer graph is not ready.');
        }

        console.log(
          '[RADICAL ENGINE] Starting selected track:',
          source
        );

        await (
          audioHandle as unknown as {
            play: () => Promise<void>;
          }
        ).play();

        if (
          cancelled ||
          !mountedRef.current ||
          requestId !== playRequestRef.current
        ) {
          return;
        }

        console.log(
          '[RADICAL ENGINE] Native play operation completed:',
          source
        );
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
  }, [shouldPlay, readySource, source, trackId, audioContext]);

  useImperativeHandle(
    forwardedRef,
    () => ({
      play: () => {
        void (async () => {
          try {
            if (!mountedRef.current) return;

            if (audioContext.state === 'closed') {
              throw new Error('The audio context is closed.');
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

