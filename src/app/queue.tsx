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
  AudioContext,
  AudioBufferSourceNode,
  type AudioBuffer,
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

/* ------------------------------------------------------------------ */
/* Shared AudioContext (rebuilt after close, to release native audio)  */
/* ------------------------------------------------------------------ */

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

/* ------------------------------------------------------------------ */
/* File → ArrayBuffer                                                  */
/* ------------------------------------------------------------------ */

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  // RN's global atob exists, but decode manually to avoid large-string
  // intermediate allocations and to support all RN versions.
  const binaryString =
    typeof atob === 'function'
      ? atob(base64)
      : (() => {
          // Fallback decoder (rarely needed on Android/iOS RN 0.7+)
          const chars =
            'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
          let output = '';
          let buffer = 0;
          let bits = 0;
          for (let i = 0; i < base64.length; i += 1) {
            const c = base64.charAt(i);
            if (c === '=') break;
            const idx = chars.indexOf(c);
            if (idx < 0) continue;
            buffer = (buffer << 6) | idx;
            bits += 6;
            if (bits >= 8) {
              bits -= 8;
              output += String.fromCharCode((buffer >> bits) & 0xff);
            }
          }
          return output;
        })();

  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  return bytes.buffer;
}

async function readFileAsArrayBuffer(uri: string): Promise<ArrayBuffer> {
  // Lazy require so this module can still be imported in web/test contexts.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const FileSystem = require('expo-file-system/legacy');

  const normalized = uri.startsWith('file://')
    ? uri
    : `file://${uri}`;

  const base64 = await FileSystem.readAsStringAsync(normalized, {
    encoding: FileSystem.EncodingType.Base64,
  });

  return base64ToArrayBuffer(base64);
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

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
  const graphRef = useRef<EqualizerAudioGraph | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);

  // Decoded buffer + playback state
  const bufferRef = useRef<AudioBuffer | null>(null);
  const offsetAtStartRef = useRef(0); // seconds into the track when current source started
  const startedAtRef = useRef(0); // performance.now() when current source started
  const playingRef = useRef(false);
  const durationRef = useRef(0);
  const sourceIdRef = useRef(0); // guards stale async operations

  const [audioContext, setAudioContext] = useState(
    () => getSharedAudioContext()
  );

  const [readySource, setReadySource] = useState<string | null>(null);

  const settingsRef = useRef(settings);
  const shouldPlayRef = useRef(shouldPlay);
  const sourceRef = useRef(source);
  const readySourceRef = useRef<string | null>(null);

  const previousSourceRef = useRef(source);
  const previousTrackIdRef = useRef(trackId);

  const mountedRef = useRef(false);
  const positionTimerRef = useRef<ReturnType<typeof setInterval> | null>(
    null
  );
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

  /* ---------------- graph + source release ---------------- */

  const stopPositionTimer = useCallback(() => {
    if (positionTimerRef.current !== null) {
      clearInterval(positionTimerRef.current);
      positionTimerRef.current = null;
    }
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

      try {
        node.disconnect();
      } catch {}
    }

    sourceNodeRef.current = null;
    stopPositionTimer();
  }, [stopPositionTimer]);

  const closeAudioContext = useCallback((context: AudioContext) => {
    if (String(context.state) === 'closed') {
      if (sharedAudioContext === context) sharedAudioContext = null;
      return;
    }

    void context.close().catch((error) => {
      console.warn('[RADICAL ENGINE] Context close warning:', error);
    });

    if (sharedAudioContext === context) sharedAudioContext = null;
  }, []);

  /* ---------------- playback helpers ---------------- */

  const currentPosition = useCallback(() => {
    if (!playingRef.current) return offsetAtStartRef.current;

    const elapsed = (Date.now() - startedAtRef.current) / 1000;
    const pos = offsetAtStartRef.current + elapsed;

    return Math.max(0, Math.min(pos, durationRef.current));
  }, []);

  const startPlaybackAt = useCallback(
    async (offsetSeconds: number) => {
      if (!mountedRef.current) return;

      const context = audioContext;

      if (String(context.state) === 'closed') {
        throw new Error('The audio context is closed.');
      }

      const buffer = bufferRef.current;
      if (!buffer) {
        throw new Error('Audio buffer is not ready.');
      }

      const graph = graphRef.current;
      if (!graph) {
        throw new Error('The equalizer graph is not ready.');
      }

      await context.resume();

      if (!mountedRef.current) return;

      // Stop any previous source node first
      stopCurrentSource();

      const safeOffset = Math.max(0, Math.min(offsetSeconds, buffer.duration));

      const node = context.createBufferSource();
      node.buffer = buffer;

      // Connect to the EQ graph's first input
      // (createEqualizerAudioGraph expects the source node to be connectable)
      // We don't have direct access to the graph internals, so we expose
      // a helper via the graph object: it was created with the sourceNode
      // at build-time. Instead, we rebuild the graph around the new source
      // node below.
      void node;

      throw new Error('unreachable');
    },
    [audioContext, stopCurrentSource]
  );

  /* ------------------------------------------------------------------ */
  /* NOTE: We cannot reuse a single createEqualizerAudioGraph across     */
  /* AudioBufferSourceNodes because the graph wires the source at        */
  /* creation time. Rebuild the graph per source node instead.           */
  /* ------------------------------------------------------------------ */

  const buildGraphForSource = useCallback(
    (sourceNode: any) => {
      disposeGraph();
      graphRef.current = createEqualizerAudioGraph(
        audioContext,
        sourceNode,
        settingsRef.current
      );
    },
    [audioContext, disposeGraph]
  );

  /* ---------------- load a track ---------------- */

  const loadSource = useCallback(
    async (uri: string) => {
      const mySourceId = ++sourceIdRef.current;

      try {
        callbacksRef.current.onWaiting?.();
        callbacksRef.current.onLoad?.();

        const context = audioContext;

        if (String(context.state) === 'closed') {
          throw new Error('The audio context has been closed.');
        }

        const arrayBuffer = await readFileAsArrayBuffer(uri);

        if (mySourceId !== sourceIdRef.current || !mountedRef.current) {
          return;
        }

        const decoded = await new Promise<AudioBuffer>((resolve, reject) => {
          try {
            context.decodeAudioData(arrayBuffer, resolve, reject);
          } catch (err) {
            reject(err);
          }
        });

        if (mySourceId !== sourceIdRef.current || !mountedRef.current) {
          return;
        }

        bufferRef.current = decoded;
        durationRef.current = decoded.duration || 0;
        offsetAtStartRef.current = 0;
        playingRef.current = false;

        setReadySource(uri);

        callbacksRef.current.onLoad?.();

        if (shouldPlayRef.current) {
          await startCurrentSource(0);
        }
      } catch (error) {
        if (mySourceId !== sourceIdRef.current || !mountedRef.current) {
          return;
        }

        console.error('[RADICAL ENGINE] Load/decode failed:', error);

        callbacksRef.current.onError?.(
          error instanceof Error
            ? error
            : new Error('Unable to load this audio file.')
        );
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [audioContext]
  );

  /* ---------------- start playback of current buffer ---------------- */

  const startCurrentSource = useCallback(
    async (offsetSeconds: number) => {
      const context = audioContext;

      if (String(context.state) === 'closed') {
        throw new Error('The audio context is closed.');
      }

      const buffer = bufferRef.current;

      if (!buffer) {
        throw new Error('Audio buffer is not ready.');
      }

      await context.resume();

      if (!mountedRef.current) return;

      stopCurrentSource();

      const safeOffset = Math.max(
        0,
        Math.min(offsetSeconds, Math.max(0, buffer.duration - 0.05))
      );

      const node = context.createBufferSource();
      node.buffer = buffer;

      buildGraphForSource(node);

      node.onended = () => {
        if (!mountedRef.current) return;
        if (sourceNodeRef.current !== node) return;

        playingRef.current = false;
        offsetAtStartRef.current = durationRef.current;
        stopPositionTimer();
        callbacksRef.current.onEnded?.();
      };

      node.start(0, safeOffset);

      sourceNodeRef.current = node;
      offsetAtStartRef.current = safeOffset;
      startedAtRef.current = Date.now();
      playingRef.current = true;

      callbacksRef.current.onPlay?.();
      callbacksRef.current.onPlaying?.();

      stopPositionTimer();
      positionTimerRef.current = setInterval(() => {
        if (!mountedRef.current) return;
        if (!playingRef.current) return;
        callbacksRef.current.onPositionChange?.(currentPosition());
      }, 250);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [audioContext, buildGraphForSource, currentPosition, stopCurrentSource, stopPositionTimer]
  );

  /* ------------------------------------------------------------------ */
  /* Source change: close old context, decode the new file              */
  /* ------------------------------------------------------------------ */

  useLayoutEffect(() => {
    playRequestRef.current += 1;

    const sourceChanged = previousSourceRef.current !== source;
    const entryChanged = previousTrackIdRef.current !== trackId;

    previousSourceRef.current = source;
    previousTrackIdRef.current = trackId;

    if (sourceChanged) {
      // Release old playback + graph + context
      stopCurrentSource();
      disposeGraph();

      setReadySource(null);

      console.log(
        '[RADICAL ENGINE] Closing audio context for source change. State:',
        String(audioContext.state)
      );

      closeAudioContext(audioContext);

      const freshContext = getSharedAudioContext();
      setAudioContext(freshContext);

      bufferRef.current = null;
      durationRef.current = 0;
      offsetAtStartRef.current = 0;
      playingRef.current = false;

      console.log('[RADICAL ENGINE] Loading new audio source:', source);

      void loadSource(source);
      return;
    }

    if (entryChanged && readySourceRef.current === source) {
      // Same source, different trackId → restart from 0
      console.log('[RADICAL ENGINE] Same-source entry reset:', trackId);

      void startCurrentSource(0).catch((err) => {
        console.warn('[RADICAL ENGINE] Same-source restart failed:', err);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, trackId, audioContext]);

  /* ------------------------------------------------------------------ */
  /* Mount / unmount cleanup                                            */
  /* ------------------------------------------------------------------ */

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

        stopCurrentSource();
        disposeGraph();
        closeAudioContext(audioContext);
      }, 250);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioContext]);

  /* ------------------------------------------------------------------ */
  /* Settings → graph update                                            */
  /* ------------------------------------------------------------------ */

  useEffect(() => {
    if (!graphRef.current) return;
    if (String(audioContext.state) === 'closed') return;

    try {
      graphRef.current.update(settings);
    } catch (error) {
      console.error('[RADICAL ENGINE] Equalizer update failed:', error);
    }
  }, [settings, audioContext]);

  /* ------------------------------------------------------------------ */
  /* Play / Pause driven by shouldPlay + readySource                    */
  /* ------------------------------------------------------------------ */

  useEffect(() => {
    if (readySource !== source) return;

    let cancelled = false;
    const requestId = ++playRequestRef.current;

    if (!shouldPlay) {
      const wasPlaying = playingRef.current;

      stopCurrentSource();

      if (wasPlaying) {
        offsetAtStartRef.current = currentPosition();
        playingRef.current = false;
        callbacksRef.current.onPause?.();
      }

      return () => {
        cancelled = true;
      };
    }

    const go = async () => {
      try {
        if (!mountedRef.current) return;
        if (cancelled || requestId !== playRequestRef.current) return;

        if (playingRef.current) {
          // Already playing — nothing to do.
          return;
        }

        const offset = offsetAtStartRef.current;

        await startCurrentSource(offset);

        if (cancelled || requestId !== playRequestRef.current) return;

        console.log('[RADICAL ENGINE] Playback started:', source);
      } catch (error) {
        if (cancelled || requestId !== playRequestRef.current) return;

        console.error('[RADICAL ENGINE] Playback start failed:', error);

        callbacksRef.current.onError?.(
          error instanceof Error
            ? error
            : new Error('Unable to start audio playback.')
        );
      }
    };

    void go();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldPlay, readySource, source, trackId, audioContext]);

  /* ------------------------------------------------------------------ */
  /* Imperative handle                                                  */
  /* ------------------------------------------------------------------ */

  useImperativeHandle(
    forwardedRef,
    () => ({
      play: () => {
        void (async () => {
          try {
            if (!mountedRef.current) return;

            if (playingRef.current) return;

            await startCurrentSource(offsetAtStartRef.current);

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
          const wasPlaying = playingRef.current;
          const position = currentPosition();

          stopCurrentSource();

          offsetAtStartRef.current = position;
          playingRef.current = false;

          if (wasPlaying) {
            callbacksRef.current.onPause?.();
          }
        } catch (error) {
          console.warn('[RADICAL ENGINE] Imperative pause failed:', error);
        }
      },

      seekTo: (seconds: number) => {
        try {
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
        } catch (error) {
          console.warn('[RADICAL ENGINE] Seek failed:', error);
        }
      },
    }),
    [currentPosition, startCurrentSource, stopCurrentSource]
  );

  return null;
});

AudioEngine.displayName = 'AudioEngine';