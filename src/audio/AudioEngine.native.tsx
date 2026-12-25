import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import {
  Audio,
  AudioContext,
  AudioManager,
  type AudioTagHandle,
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

export const AudioEngine = forwardRef<AudioEngineHandle, AudioEngineProps>(
  function AudioEngine(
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
      onPlaying,
      onError,
    },
    forwardedRef
  ) {
    const audioRef = useRef<AudioTagHandle | null>(null);
    const graphRef = useRef<EqualizerAudioGraph | null>(null);
    const loadedSourceRef = useRef<string | null>(null);
    const currentTrackIdRef = useRef(trackId);
    const shouldPlayRef = useRef(shouldPlay);
    const playingRef = useRef(false);
    const durationRef = useRef(0);

    const settingsRef = useRef(settings);
    const callbacksRef = useRef({
      onPositionChange,
      onEnded,
      onLoad,
      onPlay,
      onPause,
      onPlaying,
      onError,
    });

    currentTrackIdRef.current = trackId;
    shouldPlayRef.current = shouldPlay;
    settingsRef.current = settings;
    callbacksRef.current = {
      onPositionChange,
      onEnded,
      onLoad,
      onPlay,
      onPause,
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

    const connectEqualizer = useCallback(() => {
      const audio = audioRef.current;
      if (!audio) return;

      try {
        disposeGraph();
        const mediaSource = audioContext.createMediaElementSource(audio);
        graphRef.current = createEqualizerAudioGraph(
          audioContext,
          mediaSource,
          settingsRef.current
        );
      } catch (error) {
        console.error('[RADICAL ENGINE] Equalizer connection failed:', error);
        callbacksRef.current.onError?.(
          error instanceof Error
            ? error
            : new Error('Could not connect the audio output.')
        );
      }
    }, [audioContext, disposeGraph]);

    const handleLoad = useCallback(() => {
      const audio = audioRef.current as (AudioTagHandle & {
        getFileSourceNode?: () => { duration?: number } | null;
      }) | null;

      loadedSourceRef.current = source;
      durationRef.current = audio?.getFileSourceNode?.()?.duration || 0;
      callbacksRef.current.onLoad?.();

      if (shouldPlayRef.current) {
        audioRef.current?.play();
      }

      // Let the native file player receive the play request first. Creating
      // the processing graph is secondary work and must not delay first sound.
      connectEqualizer();
    }, [connectEqualizer, source]);

    const handlePlay = useCallback(() => {
      playingRef.current = true;
      callbacksRef.current.onPlay?.();
      callbacksRef.current.onPlaying?.();
    }, []);

    const handlePause = useCallback(() => {
      playingRef.current = false;
      callbacksRef.current.onPause?.();
    }, []);

    const handlePositionChange = useCallback((seconds: number) => {
      callbacksRef.current.onPositionChange?.(seconds);
    }, []);

    const handleEnded = useCallback(() => {
      if (currentTrackIdRef.current !== trackId) return;
      playingRef.current = false;
      callbacksRef.current.onEnded?.();
    }, [trackId]);

    const handleError = useCallback(
      (error: Error) => callbacksRef.current.onError?.(error),
      []
    );

    useEffect(() => {
      if (!source || loadedSourceRef.current !== source) return;
      if (shouldPlay) {
        audioRef.current?.play();
      } else if (playingRef.current) {
        audioRef.current?.pause();
      }
    }, [source, shouldPlay]);

    useEffect(() => {
      if (!graphRef.current || String(audioContext.state) === 'closed') return;
      try {
        graphRef.current.update(settings);
      } catch (error) {
        console.error('[RADICAL ENGINE] Equalizer update failed:', error);
      }
    }, [audioContext, settings]);

    useEffect(() => {
      const audio = audioRef.current;
      return () => {
        audio?.pause();
        disposeGraph();
        if (String(audioContext.state) !== 'closed') {
          void audioContext.close().catch(() => {});
        }
      };
    }, [audioContext, disposeGraph]);

    useImperativeHandle(
      forwardedRef,
      () => ({
        play: () => audioRef.current?.play(),
        pause: () => audioRef.current?.pause(),
        seekTo: (seconds: number) => {
          audioRef.current?.seekToTime(Math.max(0, seconds));
          callbacksRef.current.onPositionChange?.(Math.max(0, seconds));
        },
      }),
      []
    );

    if (!source) return null;

    return (
      <Audio
        key={`${trackId}:${source}`}
        ref={audioRef}
        source={source}
        context={audioContext}
        autoPlay={shouldPlay}
        controls={false}
        preload="auto"
        forceDownload={false}
        onLoad={handleLoad}
        onPositionChange={handlePositionChange}
        onEnded={handleEnded}
        onPlay={handlePlay}
        onPause={handlePause}
        onPlaying={callbacksRef.current.onPlaying}
        onError={handleError}
      />
    );
  }
);

AudioEngine.displayName = 'AudioEngine';
