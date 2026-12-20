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

/*
 * One native AudioContext for the lifetime of the JS runtime.
 * React Strict Mode and component remounts can call the getter
 * repeatedly without constructing additional native contexts.
 */
let sharedAudioContext: AudioContext | null = null;

function getSharedAudioContext(): AudioContext {
  if (
    !sharedAudioContext ||
    String(sharedAudioContext.state) === 'closed'
  ) {
    sharedAudioContext = new AudioContext({
      latencyHint: 'playback',
      androidOutputProfile: 'media',
    });
  }

  return sharedAudioContext;
}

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
  const sourceNodeRef = useRef<any>(null);

  // The getter returns the same context across component remounts.
  const [audioContext] = useState(() => getSharedAudioContext());

  const [readySource, setReadySource] = useState<string | null>(null);

  const settingsRef = useRef(settings);
  const shouldPlayRef = useRef(shouldPlay);
  const sourceRef = useRef(source);
  const readySourceRef = useRef<string | null>(null);

  const previousSourceRef = useRef(source);
  const previousTrackIdRef = useRef(trackId);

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
      console.warn('[RADICAL ENGINE] Graph disposal warning:', error);
    } finally {
      graphRef.current = null;
    }

    /*
     * The MediaElementAudioSourceNode is bound to the native <Audio>
     * element. Disconnecting and dropping the reference is required to
     * let the native element be released when the source changes.
     */
    try {
      sourceNodeRef.current?.disconnect?.();
    } catch {}

    sourceNodeRef.current = null;
  }, []);

  /*
   * Do not close the shared AudioContext during component cleanup.
   * A short deferred cleanup also protects React Strict Mode's
   * development-only effect teardown/remount cycle.
   */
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

        console.log('[RADICAL ENGINE] Releasing inactive audio graph.');

        try {
          audioRef.current?.pause();
        } catch (error) {
          console.warn('[RADICAL ENGINE] Pause during cleanup failed:', error);
        }

        disposeGraph();

        /*
         * Close instead of suspend so native audio resources and
         * buffers are actually freed. A fresh context is created on
         * the next mount through getSharedAudioContext().
         */
        if (String(audioContext.state) !== 'closed') {
          void audioContext.close().catch((error) => {
            console.warn(
              '[RADICAL ENGINE] Context close warning:',
              error
            );
          });
        }

        if (sharedAudioContext === audioContext) {
          sharedAudioContext = null;
        }
      }, 250);
    };
  }, [audioContext, disposeGraph]);

  const handleLoad = useCallback(() => {
    if (!mountedRef.current) return;

    if (String(audioContext.state) === 'closed') {
      callbacksRef.current.onError?.(
        new Error('The audio context has been closed.')
      );
      return;
    }

    const loadedSource = sourceRef.current;

    try {
      const audioHandle = audioRef.current;

      if (!audioHandle) {
        throw new Error('Audio source is not ready.');
      }

      if (!graphRef.current) {
        console.log('[RADICAL ENGINE] Creating persistent EQ graph.');

        const sourceNode =
          audioContext.createMediaElementSource(audioHandle);

        sourceNodeRef.current = sourceNode;

        graphRef.current = createEqualizerAudioGraph(
          audioContext,
          sourceNode,
          settingsRef.current
        );

        console.log('[RADICAL ENGINE] EQ graph initialized.');
      } else {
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

  /*
   * Keep the Audio component mounted while changing tracks.
   * This avoids repeatedly allocating native audio contexts.
   */
  useLayoutEffect(() => {
    playRequestRef.current += 1;

    const sourceChanged = previousSourceRef.current !== source;
    const entryChanged = previousTrackIdRef.current !== trackId;

    previousSourceRef.current = source;
    previousTrackIdRef.current = trackId;

    const audioHandle = audioRef.current;

    try {
      audioHandle?.pause();
    } catch (error) {
      console.warn('[RADICAL ENGINE] Track transition pause failed:', error);
    }

    if (sourceChanged) {
      /*
       * Release the previous graph and source node before loading the
       * next source. Without this, native decoder and EQ nodes are only
       * ever added and never freed.
       */
      disposeGraph();

      setReadySource(null);

      console.log('[RADICAL ENGINE] Loading new audio source:', source);
      return;
    }

    if (entryChanged && readySourceRef.current === source && audioHandle) {
      try {
        audioHandle.seekToTime(0);
        console.log('[RADICAL ENGINE] Same-source entry reset:', trackId);
      } catch (error) {
        console.error('[RADICAL ENGINE] Same-source seek failed:', error);

        callbacksRef.current.onError?.(
          error instanceof Error
            ? error
            : new Error('Unable to restart the selected track.')
        );
      }
    }
  }, [source, trackId, disposeGraph]);

  useEffect(() => {
    if (!graphRef.current) return;
    if (String(audioContext.state) === 'closed') return;

    try {
      graphRef.current.update(settings);
    } catch (error) {
      console.error('[RADICAL ENGINE] Equalizer update failed:', error);
    }
  }, [settings, audioContext]);

  /*
   * One guarded playback request at a time.
   * Stale asynchronous requests cannot start an old track.
   */
  useEffect(() => {
    if (readySource !== source) return;

    let cancelled = false;
    const requestId = ++playRequestRef.current;

    if (!shouldPlay) {
      try {
        audioRef.current?.pause();
      } catch (error) {
        console.warn('[RADICAL ENGINE] Pause request failed:', error);
      }

      return () => {
        cancelled = true;
      };
    }

    const startPlayback = async () => {
      try {
        if (!mountedRef.current) return;

        if (String(audioContext.state) === 'closed') {
          throw new Error('The audio context is closed.');
        }

        await audioContext.resume();

        if (
          cancelled ||
          !mountedRef.current ||
          requestId !== playRequestRef.current
        ) {
          return;
        }

        if (!shouldPlayRef.current) return;

        const audioHandle = audioRef.current;

        if (!audioHandle) {
          throw new Error('Audio element is unavailable.');
        }

        if (!graphRef.current) {
          throw new Error('The equalizer graph is not ready.');
        }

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

        console.log('[RADICAL ENGINE] Playback started:', source);
      } catch (error) {
        if (
          cancelled ||
          !mountedRef.current ||
          requestId !== playRequestRef.current
        ) {
          return;
        }

        console.error('[RADICAL ENGINE] Playback start failed:', error);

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

            if (String(audioContext.state) === 'closed') {
              throw new Error('The audio context is closed.');
            }

            await audioContext.resume();

            if (!mountedRef.current || !shouldPlayRef.current) return;

            const audioHandle = audioRef.current;

            if (!audioHandle) {
              throw new Error('Audio element is unavailable.');
            }

            await (
              audioHandle as unknown as {
                play: () => Promise<void>;
              }
            ).play();

            console.log('[RADICAL ENGINE] Imperative playback started.');
          } catch (error) {
            console.error('[RADICAL ENGINE] Imperative playback failed:', error);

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
        try {
          audioRef.current?.pause();
        } catch (error) {
          console.warn('[RADICAL ENGINE] Imperative pause failed:', error);
        }
      },

      seekTo: (seconds: number) => {
        try {
          audioRef.current?.seekToTime(Math.max(0, seconds));
        } catch (error) {
          console.warn('[RADICAL ENGINE] Seek failed:', error);
        }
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
        callbacksRef.current.onPlaying?.();
      }}
    />
  );
});

AudioEngine.displayName = 'AudioEngine';