import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Platform } from 'react-native';
import {
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
} from 'expo-audio';
import {
  AudioContext,
  AudioBufferSourceNode,
  AudioManager,
  type AudioBuffer,
} from 'react-native-audio-api';

import type { EqualizerSettings } from '../providers/EqualizerProvider';
import {
  createEqualizerAudioGraph,
  type EqualizerAudioGraph,
} from './EqualizerAudioGraph';

export type AudioEngineHandle = {
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
};

export type AudioEngineProps = {
  source: string;
  trackId: string;
  nextSource?: string | null;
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

/* ---------------- component ---------------- */

const AudioGraphEngine = forwardRef<AudioEngineHandle, AudioEngineProps>(
  function AudioEngine(
    {
      source,
      trackId,
      nextSource = null,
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
    const graphRef = useRef<EqualizerAudioGraph | null>(null);
    const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
    const bufferRef = useRef<AudioBuffer | null>(null);

    const preloadCacheRef = useRef<Map<string, AudioBuffer>>(new Map());
    const inflightDecodeRef = useRef<Map<string, Promise<AudioBuffer>>>(
      new Map()
    );
    const preloadingRef = useRef<Set<string>>(new Set());

    const offsetAtStartRef = useRef(0);
    const startedAtRef = useRef(0);
    const playingRef = useRef(false);
    const durationRef = useRef(0);
    const sourceIdRef = useRef(0);
    const readyRef = useRef(false);

    const [readySource, setReadySource] = useState<string | null>(null);

    const settingsRef = useRef(settings);
    const shouldPlayRef = useRef(shouldPlay);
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
    settingsRef.current = settings;
    shouldPlayRef.current = shouldPlay;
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

    const audioContext = useMemo(
      () =>
        new AudioContext({
          latencyHint: 'playback',
          androidOutputProfile: 'media',
        }),
      []
    );

    useEffect(() => {
      AudioManager.setSystemOptions({
        ios: {
          category: 'playback',
          mode: 'default',
          options: ['allowAirPlay', 'allowBluetoothA2DP'],
        },
      });

      // Keep normal media focus while the app is backgrounded. Aggressive
      // session reclaiming can repeatedly interrupt the audio stream when
      // Android switches between apps.
      AudioManager.observeAudioInterruptions('gain');

      void AudioManager.setAudioSessionActivity(true).catch((error) => {
        console.warn('[RADICAL ENGINE] Audio session unavailable:', error);
      });

      const appStateSubscription = AppState.addEventListener(
        'change',
        (nextState) => {
          if (!playingRef.current) return;

          if (
            nextState === 'active' &&
            String(audioContext.state) === 'suspended'
          ) {
            void AudioManager.setAudioSessionActivity(true).catch((error) => {
              console.warn(
                '[RADICAL ENGINE] Could not restore audio session:',
                error
              );
            });
            void audioContext.resume().catch((error) => {
              console.warn(
                '[RADICAL ENGINE] Could not resume audio context:',
                error
              );
            });
          }
        }
      );

      return () => {
        appStateSubscription.remove();
        AudioManager.observeAudioInterruptions(false);
        void AudioManager.setAudioSessionActivity(false).catch(() => {});
      };
    }, [audioContext]);

    const disposeGraph = useCallback(() => {
      try {
        graphRef.current?.dispose();
      } catch (error) {
        console.warn('[RADICAL ENGINE] Graph disposal warning:', error);
      } finally {
        graphRef.current = null;
      }
    }, []);

    const stopCurrentSource = useCallback(() => {
      const node = sourceNodeRef.current;
      if (node) {
        try {
          node.onended = null;
        } catch {}
        try {
          node.stop();
        } catch {}
      }
      sourceNodeRef.current = null;
    }, []);

    const currentPosition = useCallback(() => {
      if (!playingRef.current) return offsetAtStartRef.current;
      const elapsed = (Date.now() - startedAtRef.current) / 1000;
      const pos = offsetAtStartRef.current + elapsed;
      return Math.max(0, Math.min(pos, durationRef.current));
    }, []);

    /* ---------------- decode helper ---------------- */

    const decodeUri = useCallback(
      (uri: string): Promise<AudioBuffer> => {
        if (!uri) {
          return Promise.reject(new Error('Empty audio source.'));
        }

        const cached = preloadCacheRef.current.get(uri);

        if (cached) {
          preloadCacheRef.current.delete(uri);
          preloadCacheRef.current.set(uri, cached);
          return Promise.resolve(cached);
        }

        const existing = inflightDecodeRef.current.get(uri);
        if (existing) return existing;

        const task = (async () => {
          const startedAt = Date.now();

          const normalized = /^(file|content):\/\//i.test(uri)
            ? uri
            : `file://${uri}`;

          const decoded = await audioContext.decodeAudioData(normalized);

          preloadCacheRef.current.delete(uri);
          preloadCacheRef.current.set(uri, decoded);

          while (preloadCacheRef.current.size > 3) {
            const oldest = preloadCacheRef.current.keys().next().value;
            if (oldest === undefined) break;
            preloadCacheRef.current.delete(oldest);
          }

          console.log(
            '[RADICAL ENGINE] Decode completed:',
            Math.round(Date.now() - startedAt),
            'ms'
          );

          return decoded;
        })();

        inflightDecodeRef.current.set(uri, task);

        void task.then(
          () => {
            if (inflightDecodeRef.current.get(uri) === task) {
              inflightDecodeRef.current.delete(uri);
            }
          },
          () => {
            if (inflightDecodeRef.current.get(uri) === task) {
              inflightDecodeRef.current.delete(uri);
            }
          }
        );

        return task;
      },
      [audioContext]
    );

    /* ---------------- background preload ---------------- */

    useEffect(() => {
      // Never compete with the current track's decode. Concurrent native
      // .m4a decodes can take minutes on some Android devices and cause
      // audible dropouts when the app is backgrounded.
      if (readySource !== source) return;
      if (!shouldPlay) return;
      if (!nextSource) return;
      if (nextSource === source) return;
      if (preloadCacheRef.current.has(nextSource)) return;
      if (preloadingRef.current.size > 0) return;

      preloadingRef.current.add(nextSource);
      console.log('[RADICAL ENGINE] Preloading next source:', nextSource);

      void decodeUri(nextSource)
        .then(() => {
          preloadingRef.current.delete(nextSource);
          console.log('[RADICAL ENGINE] Preload ready:', nextSource);
        })
        .catch((error) => {
          preloadingRef.current.delete(nextSource);
          console.warn('[RADICAL ENGINE] Preload failed:', error);
        });
    }, [nextSource, source, readySource, shouldPlay, decodeUri]);

    /* ---------------- playback ---------------- */

    const startCurrentSource = useCallback(
      async (offsetSeconds: number) => {
        if (String(audioContext.state) === 'closed') {
          throw new Error('The audio context is closed.');
        }
        const buffer = bufferRef.current;
        if (!buffer) {
          throw new Error('Audio buffer is not ready.');
        }

        await audioContext.resume();
        stopCurrentSource();

        const safeOffset = Math.max(
          0,
          Math.min(offsetSeconds, Math.max(0, buffer.duration - 0.05))
        );

        const node = audioContext.createBufferSource();
        node.buffer = buffer;

        disposeGraph();
        graphRef.current = createEqualizerAudioGraph(
          audioContext,
          node,
          settingsRef.current
        );

        node.onended = () => {
          if (sourceNodeRef.current !== node) return;
          playingRef.current = false;
          offsetAtStartRef.current = durationRef.current;
          callbacksRef.current.onEnded?.();
        };

        node.start(0, safeOffset);

        sourceNodeRef.current = node;
        offsetAtStartRef.current = safeOffset;
        startedAtRef.current = Date.now();
        playingRef.current = true;
        readyRef.current = true;

        callbacksRef.current.onPlay?.();
        callbacksRef.current.onPlaying?.();
      },
      [audioContext, disposeGraph, stopCurrentSource]
    );

    /* ---------------- load current source ---------------- */

    const loadSource = useCallback(
      async (uri: string) => {
        if (!uri) {
          readyRef.current = false;
          bufferRef.current = null;
          durationRef.current = 0;
          offsetAtStartRef.current = 0;
          playingRef.current = false;
          return;
        }

        const mySourceId = ++sourceIdRef.current;

        try {
          readyRef.current = false;

          const cached = preloadCacheRef.current.get(uri);
          if (cached) {
            bufferRef.current = cached;
            durationRef.current = cached.duration || 0;
            offsetAtStartRef.current = 0;
            playingRef.current = false;
            setReadySource(uri);
            callbacksRef.current.onLoad?.();
            return;
          }

          callbacksRef.current.onWaiting?.();

          if (String(audioContext.state) === 'closed') {
            throw new Error('The audio context has been closed.');
          }

          const decoded = await decodeUri(uri);
          if (mySourceId !== sourceIdRef.current) return;

          bufferRef.current = decoded;
          durationRef.current = decoded.duration || 0;
          offsetAtStartRef.current = 0;
          playingRef.current = false;

          setReadySource(uri);
          callbacksRef.current.onLoad?.();
        } catch (error) {
          if (mySourceId !== sourceIdRef.current) return;
          stopCurrentSource();
          disposeGraph();
          bufferRef.current = null;
          playingRef.current = false;
          console.error('[RADICAL ENGINE] Load/decode failed:', error);
          callbacksRef.current.onError?.(
            error instanceof Error
              ? error
              : new Error('Unable to load this audio file.')
          );
        }
      },
      [audioContext, decodeUri, disposeGraph, stopCurrentSource]
    );

    /* ---------------- position timer ---------------- */

    useEffect(() => {
      const timer = setInterval(() => {
        if (!playingRef.current) return;
        callbacksRef.current.onPositionChange?.(currentPosition());
      }, 250);
      return () => clearInterval(timer);
    }, [currentPosition]);

    /* ---------------- source change ---------------- */

    useEffect(() => {
      setReadySource(null);
      readyRef.current = false;

      if (!source) {
        stopCurrentSource();
        disposeGraph();
        bufferRef.current = null;
        durationRef.current = 0;
        offsetAtStartRef.current = 0;
        playingRef.current = false;
        return;
      }

      // Keep the current node alive while the next file decodes. Once the
      // new buffer is ready, startCurrentSource() swaps the graph atomically
      // enough to avoid a gap or audible click between songs.
      console.log('[RADICAL ENGINE] Loading new audio source:', source);
      void loadSource(source);
    }, [source, loadSource, stopCurrentSource, disposeGraph]);

    /* ---------------- shouldPlay ---------------- */

    useEffect(() => {
      if (readySource !== source) return;
      if (!source) return;

      if (!shouldPlay) {
        if (playingRef.current) {
          offsetAtStartRef.current = currentPosition();
          stopCurrentSource();
          playingRef.current = false;
          callbacksRef.current.onPause?.();
        }
        return;
      }

      if (playingRef.current) return;

      const go = async () => {
        try {
          if (!bufferRef.current) return;
          await startCurrentSource(offsetAtStartRef.current);
          console.log('[RADICAL ENGINE] Playback started:', source);
        } catch (error) {
          console.error('[RADICAL ENGINE] Playback start failed:', error);
          callbacksRef.current.onError?.(
            error instanceof Error
              ? error
              : new Error('Unable to start audio playback.')
          );
        }
      };

      void go();
    }, [
      shouldPlay,
      readySource,
      source,
      currentPosition,
      startCurrentSource,
      stopCurrentSource,
    ]);

    /* ---------------- settings → graph ---------------- */

    useEffect(() => {
      if (!graphRef.current) return;
      if (String(audioContext.state) === 'closed') return;
      try {
        graphRef.current.update(settings);
      } catch (error) {
        console.error('[RADICAL ENGINE] Equalizer update failed:', error);
      }
    }, [settings, audioContext]);

    /* ---------------- unmount ---------------- */

    useEffect(() => {
      const preloadCache = preloadCacheRef.current;
      const preloading = preloadingRef.current;

      return () => {
        stopCurrentSource();
        disposeGraph();
        preloadCache.clear();
        preloading.clear();
        if (String(audioContext.state) !== 'closed') {
          void audioContext.close().catch(() => {});
        }
      };
    }, [audioContext, disposeGraph, stopCurrentSource]);

    /* ---------------- imperative handle ---------------- */

    useImperativeHandle(
      forwardedRef,
      () => ({
        play: () => {
          if (!bufferRef.current) return;
          void startCurrentSource(offsetAtStartRef.current).catch((error) => {
            callbacksRef.current.onError?.(
              error instanceof Error
                ? error
                : new Error('Unable to start audio playback.')
            );
          });
        },
        pause: () => {
          if (!playingRef.current) return;
          offsetAtStartRef.current = currentPosition();
          stopCurrentSource();
          playingRef.current = false;
          callbacksRef.current.onPause?.();
        },
        seekTo: (seconds: number) => {
          if (!bufferRef.current) return;
          const safe = Math.max(
            0,
            Math.min(seconds, Math.max(0, durationRef.current - 0.05))
          );
          const wasPlaying = playingRef.current;
          stopCurrentSource();
          offsetAtStartRef.current = safe;
          playingRef.current = false;
          callbacksRef.current.onPositionChange?.(safe);
          if (wasPlaying || shouldPlayRef.current) {
            void startCurrentSource(safe);
          }
        },
      }),
      [currentPosition, startCurrentSource, stopCurrentSource]
    );

    return null;
  }
);

AudioGraphEngine.displayName = 'AudioGraphEngine';

/**
 * Android uses Expo's native player so compressed files stream through the
 * platform media decoder instead of waiting for AudioBuffer decoding.
 */
const AndroidAudioEngine = forwardRef<AudioEngineHandle, AudioEngineProps>(
  function AndroidAudioEngine(
    {
      source,
      settings: _settings,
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
    const player = useAudioPlayer(source || null, {
      updateInterval: 250,
      keepAudioSessionActive: true,
      preferredForwardBufferDuration: 2,
    });
    const status = useAudioPlayerStatus(player);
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
    const loadedSourceRef = useRef<string | null>(null);
    const playingStateRef = useRef(false);
    const bufferingStateRef = useRef(false);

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
      void setAudioModeAsync({
        shouldPlayInBackground: true,
        playsInSilentMode: true,
        interruptionMode: 'doNotMix',
      }).catch((error) => {
        console.warn('[RADICAL ENGINE] Expo audio mode unavailable:', error);
      });
    }, []);

    useEffect(() => {
      loadedSourceRef.current = null;
      playingStateRef.current = false;
      bufferingStateRef.current = false;
    }, [source]);

    useEffect(() => {
      callbacksRef.current.onPositionChange?.(status.currentTime);

      if (status.isBuffering && !bufferingStateRef.current) {
        callbacksRef.current.onWaiting?.();
      }
      bufferingStateRef.current = status.isBuffering;

      if (status.didJustFinish) {
        callbacksRef.current.onEnded?.();
      }

      if (
        status.isLoaded &&
        source &&
        loadedSourceRef.current !== source
      ) {
        loadedSourceRef.current = source;
        callbacksRef.current.onLoad?.();
      }

      if (status.playing && !playingStateRef.current) {
        callbacksRef.current.onPlaying?.();
      }
      playingStateRef.current = status.playing;
    }, [status, source]);

    useEffect(() => {
      if (!source) {
        player.pause();
        return;
      }

      if (shouldPlay && status.isLoaded) {
        player.play();
        callbacksRef.current.onPlay?.();
      } else if (!shouldPlay && status.playing) {
        player.pause();
        callbacksRef.current.onPause?.();
      }
    }, [player, source, shouldPlay, status.isLoaded, status.playing]);

    useImperativeHandle(
      forwardedRef,
      () => ({
        play: () => {
          player.play();
        },
        pause: () => {
          player.pause();
        },
        seekTo: (seconds: number) => {
          void player.seekTo(Math.max(0, seconds));
        },
      }),
      [player]
    );

    return null;
  }
);

AndroidAudioEngine.displayName = 'AndroidAudioEngine';

export const AudioEngine = forwardRef<AudioEngineHandle, AudioEngineProps>(
  function AudioEngine(props, ref) {
    if (Platform.OS === 'android') {
      return <AndroidAudioEngine {...props} ref={ref} />;
    }

    return <AudioGraphEngine {...props} ref={ref} />;
  }
);

AudioEngine.displayName = 'AudioEngine';
