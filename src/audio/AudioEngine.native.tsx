import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import {
  AudioContext,
  AudioManager,
  type AudioTagHandle,
  Audio,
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

const needsAudioProcessing = (settings: EqualizerSettings) =>
  settings.enabled &&
  (settings.bassBoost ||
    settings.clarity ||
    settings.spatial ||
    settings.roomEffect !== 'Off' ||
    settings.bands.some((gain) => Math.abs(Number(gain) || 0) > 0.01));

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
      onWaiting,
      onPlaying,
      onError,
    },
    forwardedRef
  ) {
    const audioRef = useRef<AudioTagHandle | null>(null);
    const graphRef = useRef<EqualizerAudioGraph | null>(null);
    const mediaSourceRef = useRef<any>(null);
    const processingRef = useRef(false);
    const onErrorRef = useRef(onError);
    const currentTrackIdRef = useRef(trackId);
    const settingsRef = useRef(settings);
    onErrorRef.current = onError;
    currentTrackIdRef.current = trackId;
    settingsRef.current = settings;

    const audioContext = useMemo(
      () =>
        new AudioContext({
          // A music stream should use the platform's stable media path rather
          // than the low-latency interactive path, which is more prone to
          // underruns and crackles during UI work or app switching.
          latencyHint: 'playback',
          androidOutputProfile: 'media',
        }),
      []
    );

    useEffect(() => {
      // Configure one native audio session. Mixing this with expo-audio's
      // session setter can cause route resets and audible clicks on Android,
      // especially when the charger or Bluetooth route changes.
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

      return () => {
        void AudioManager.setAudioSessionActivity(false).catch(() => {});
      };
    }, []);

    useEffect(() => {
      const mediaSource = mediaSourceRef.current;
      const shouldProcess = needsAudioProcessing(settings);

      if (!mediaSource) return;

      if (shouldProcess !== processingRef.current) {
        try {
          graphRef.current?.dispose();
          graphRef.current = null;
          mediaSource.disconnect();

          if (shouldProcess) {
            graphRef.current = createEqualizerAudioGraph(
              audioContext,
              mediaSource,
              settings
            );
          } else {
            // Neutral EQ uses the shortest, cleanest native path.
            mediaSource.connect(audioContext.destination);
          }

          processingRef.current = shouldProcess;
        } catch (error) {
          onErrorRef.current?.(
            error instanceof Error
              ? error
              : new Error('Could not update the audio processing path.')
          );
        }
        return;
      }

      graphRef.current?.update(settings);
    }, [audioContext, settings]);

    useEffect(() => {
      const audioAtEffectSetup = audioRef.current;

      return () => {
        audioAtEffectSetup?.pause();
        graphRef.current?.dispose();
        graphRef.current = null;
        void audioContext.close();
      };
    }, [audioContext]);

    useEffect(() => {
      // The keyed Audio element is replaced during a track change. Pause the
      // old element during cleanup so it cannot play one more buffer while the
      // next track is mounting.
      const previousAudio = audioRef.current;

      return () => {
        previousAudio?.pause();
      };
    }, [source, trackId]);

    const connectEqualizer = () => {
      if (!audioRef.current) {
        onError?.(new Error('Audio source was not ready for equalizer processing.'));
        return;
      }

      try {
        graphRef.current?.dispose();
        const mediaSource = audioContext.createMediaElementSource(audioRef.current);
        mediaSourceRef.current = mediaSource;
        processingRef.current = needsAudioProcessing(settingsRef.current);

        if (processingRef.current) {
          graphRef.current = createEqualizerAudioGraph(
            audioContext,
            mediaSource,
            settingsRef.current
          );
        } else {
          mediaSource.connect(audioContext.destination);
        }

        void audioContext.resume();
        onLoad?.();
      } catch (error) {
        onError?.(
          error instanceof Error
            ? error
            : new Error('Could not connect the equalizer.')
        );
      }
    };

    useImperativeHandle(
      forwardedRef,
      () => ({
        play: () => audioRef.current?.play(),
        pause: () => audioRef.current?.pause(),
        seekTo: (seconds: number) => {
          audioRef.current?.seekToTime(Math.max(0, seconds));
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
        preload="auto"
        forceDownload={false}
        onLoad={connectEqualizer}
        onPositionChange={onPositionChange}
        onEnded={() => {
          if (currentTrackIdRef.current !== trackId) return;

          // Native end events can arrive just before the keyed element is
          // removed. Explicitly pause before asking the queue to advance.
          audioRef.current?.pause();
          onEnded?.();
        }}
        onPlay={onPlay}
        onPause={onPause}
        onWaiting={onWaiting}
        onPlaying={onPlaying}
        onError={onError}
      />
    );
  }
);

AudioEngine.displayName = 'AudioEngine';
