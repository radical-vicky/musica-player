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



  const handleLoad = useCallback(() => {
    try {
      const audioHandle = audioRef.current;

      if (!audioHandle) {
        throw new Error('Audio source is not ready.');
      }

      // A media element can only be connected to one source node.
      // Keep the graph and update its filters when another track loads.
      if (!graphRef.current) {
        console.log("[RADICAL ENGINE] Creating media source node");
        const sourceNode =
          audioContext.createMediaElementSource(audioHandle);

        console.log("[RADICAL ENGINE] Creating equalizer graph");

        graphRef.current = createEqualizerAudioGraph(
          audioContext,
          sourceNode,
          settingsRef.current
        );
      } else {
        graphRef.current.update(settingsRef.current);
      }

      console.log("[RADICAL ENGINE] Audio graph ready");

      setReady(true);
      callbacksRef.current.onLoad?.();

      // Explicitly start the newly loaded track when playback was requested.
      if (shouldPlayRef.current) {
        const loadedSource = source;

        void (async () => {
          try {
            await audioContext.resume();

            // Ignore this request if another track was selected while resuming.
            if (
              sourceRef.current !== loadedSource ||
              !shouldPlayRef.current
            ) {
              return;
            }

            console.log("[RADICAL ENGINE] Starting newly loaded track.");
            audioHandle.play();
          } catch (error) {
            console.error(
              "[RADICAL ENGINE] Play after load failed:",
              error
            );

            callbacksRef.current.onError?.(
              error instanceof Error
                ? error
                : new Error("Unable to start the newly loaded track.")
            );
          }
        })();
      }
    } catch (error) {
      console.error("[RADICAL ENGINE] Load/graph error:", error);
      setReady(false);

      callbacksRef.current.onError?.(
        error instanceof Error
          ? error
          : new Error('Unable to initialize the native equalizer.')
      );
    }
  }, [audioContext]);

  const playRequestRef = useRef(0);

  useLayoutEffect(() => {
    playRequestRef.current += 1;
    setReady(false);
    audioRef.current?.pause();

    console.log("[RADICAL ENGINE] Source changed; playback request reset:", source);
  }, [source]);

  useEffect(() => {
    graphRef.current?.update(settings);
  }, [settings]);

  useEffect(() => {
    if (!ready) return;

    let cancelled = false;
    const requestId = ++playRequestRef.current;

    if (shouldPlay) {
      const startPlayback = async () => {
        try {
          console.log("[RADICAL ENGINE] Resuming audio context...");

          await audioContext.resume();

          if (cancelled || requestId !== playRequestRef.current) {
            console.log("[RADICAL ENGINE] Ignoring outdated playback request.");
            return;
          }

          const audioHandle = audioRef.current;

          if (!audioHandle) {
            throw new Error("Audio element is unavailable.");
          }

          console.log("[RADICAL ENGINE] Audio context resumed; requesting play.");

          audioHandle.play();

          console.log("[RADICAL ENGINE] Play request sent.");
        } catch (error) {
          if (cancelled || requestId !== playRequestRef.current) {
            return;
          }

          console.error("[RADICAL ENGINE] Playback start failed:", error);

          callbacksRef.current.onError?.(
            error instanceof Error
              ? error
              : new Error("Unable to start audio playback.")
          );
        }
      };

      void startPlayback();
    } else {
      audioRef.current?.pause();
    }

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
              throw new Error("Audio element is unavailable.");
            }

            audioHandle.play();

            console.log("[RADICAL ENGINE] Imperative play request sent.");
          } catch (error) {
            console.error("[RADICAL ENGINE] Imperative playback failed:", error);

            callbacksRef.current.onError?.(
              error instanceof Error
                ? error
                : new Error("Unable to start audio playback.")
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

  useEffect(() => {
    return () => {
      disposeGraph();
      void audioContext.close();
    };
  }, [audioContext, disposeGraph]);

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
        console.error("[RADICAL ENGINE] Audio component error:", error);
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
        console.log("[RADICAL ENGINE] Audio play event");
        callbacksRef.current.onPlay?.();
      }}
      onPause={() => {
        callbacksRef.current.onPause?.();
      }}
      onWaiting={() => {
        callbacksRef.current.onWaiting?.();
      }}
      onPlaying={() => {
        console.log("[RADICAL ENGINE] Audio playing event");
        callbacksRef.current.onPlaying?.();
      }}
    />
  );
});

AudioEngine.displayName = 'AudioEngine';




