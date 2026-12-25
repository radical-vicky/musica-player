import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AudioContext,
  AudioBufferSourceNode,
  AudioManager,
  type AudioBuffer,
} from 'react-native-audio-api';
import { File } from 'expo-file-system';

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

async function readFileAsArrayBuffer(uri: string): Promise<ArrayBuffer> {
  const normalized = uri.startsWith('file://') ? uri : `file://${uri}`;
  return new File(normalized).arrayBuffer();
}

/* ---------------- component ---------------- */

export const AudioEngine = forwardRef<AudioEngineHandle, AudioEngineProps>(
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
    const preloadingRef = useRef<Set<string>>(new Set());
    const preloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      void AudioManager.setAudioSessionActivity(true).catch((error) => {
        console.warn('[RADICAL ENGINE] Audio session unavailable:', error);
      });
    }, []);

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
      async (uri: string): Promise<AudioBuffer> => {
        if (!uri) throw new Error('Empty audio source.');

        const cached = preloadCacheRef.current.get(uri);
        if (cached) return cached;

        const arrayBuffer = await readFileAsArrayBuffer(uri);
        const decoded = await audioContext.decodeAudioData(arrayBuffer);
        preloadCacheRef.current.set(uri, decoded);
        return decoded;
      },
      [audioContext]
    );

    /* ---------------- background preload ---------------- */

    const preloadNextSource = useCallback(
      async (uri: string | null) => {
        if (!uri || uri === source) return;
        if (preloadCacheRef.current.has(uri)) return;
        if (preloadingRef.current.has(uri)) return;

        // Keep at most the currently playing source and the next source in
        // memory. Decoding the whole queue eventually causes Android to kill
        // the process on devices with limited memory.
        for (const cachedUri of preloadCacheRef.current.keys()) {
        if (cachedUri !== source && cachedUri !== uri) {
            preloadCacheRef.current.delete(cachedUri);
          }
        }

        preloadingRef.current.add(uri);
        console.log('[RADICAL ENGINE] Preloading next source:', uri);

        try {
          await decodeUri(uri);
          console.log('[RADICAL ENGINE] Preload ready:', uri);
        } catch (error) {
          console.warn('[RADICAL ENGINE] Preload failed:', error);
        } finally {
          preloadingRef.current.delete(uri);
        }
      },
      [decodeUri, source]
    );

    const scheduleNextPreload = useCallback(() => {
      if (preloadTimerRef.current) {
        clearTimeout(preloadTimerRef.current);
      }

      // Give the selected track the audio thread and file I/O first. The
      // next track is only a convenience and must never delay first sound.
      preloadTimerRef.current = setTimeout(() => {
        preloadTimerRef.current = null;
        void preloadNextSource(nextSource);
      }, 750);
    }, [nextSource, preloadNextSource]);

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
        scheduleNextPreload();
      },
      [audioContext, disposeGraph, scheduleNextPreload, stopCurrentSource]
    );

    /* ---------------- load current source ---------------- */

    const loadSource = useCallback(
      async (uri: string) => {
        if (!uri) {
          // No source — nothing to load. Don't call into the file system.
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
          console.error('[RADICAL ENGINE] Load/decode failed:', error);
          callbacksRef.current.onError?.(
            error instanceof Error
              ? error
              : new Error('Unable to load this audio file.')
          );
        }
      },
      [audioContext, decodeUri]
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
      if (preloadTimerRef.current) {
        clearTimeout(preloadTimerRef.current);
        preloadTimerRef.current = null;
      }

      // Drop stale decoded buffers when the queue advances. Retaining only
      // the active track here prevents long-session memory growth; the next
      // track is decoded later, after playback has already started.
      for (const cachedUri of preloadCacheRef.current.keys()) {
        if (cachedUri !== source) {
          preloadCacheRef.current.delete(cachedUri);
        }
      }

      stopCurrentSource();
      disposeGraph();
      setReadySource(null);
      bufferRef.current = null;
      durationRef.current = 0;
      offsetAtStartRef.current = 0;
      playingRef.current = false;
      readyRef.current = false;

      if (!source) {
        // No source yet — do nothing. Don't call loadSource('') which
        // would try to read 'file:///' and crash.
        return;
      }

      console.log('[RADICAL ENGINE] Loading new audio source:', source);
      void loadSource(source);
    }, [source, trackId, loadSource, stopCurrentSource, disposeGraph]);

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
      const cache = preloadCacheRef.current;
      const preloading = preloadingRef.current;

      return () => {
        if (preloadTimerRef.current) {
          clearTimeout(preloadTimerRef.current);
          preloadTimerRef.current = null;
        }
        stopCurrentSource();
        disposeGraph();
        cache.clear();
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

AudioEngine.displayName = 'AudioEngine';
