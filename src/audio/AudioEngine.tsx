import React, { forwardRef } from 'react';
import { Platform } from 'react-native';

import {
  AudioEngine as NativeAudioEngine,
  type AudioEngineHandle,
  type AudioEngineProps,
} from './AudioEngine.native';

import { AudioEngine as WebAudioEngine } from './AudioEngine.web';

export type { AudioEngineHandle, AudioEngineProps };

export const AudioEngine = forwardRef<AudioEngineHandle, AudioEngineProps>(
  function AudioEngine(props, ref) {
    if (Platform.OS === 'web') {
      return <WebAudioEngine {...props} ref={ref} />;
    }

    return <NativeAudioEngine {...props} ref={ref} />;
  }
);

AudioEngine.displayName = 'AudioEngine';
