import React, { useEffect } from 'react';
import { StatusBar } from 'react-native';
import { router, Stack } from 'expo-router';
import { NavigationBar } from 'expo-navigation-bar';
import * as SystemUI from 'expo-system-ui';
import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';

import { MusicProvider } from '../providers/MusicProvider';
import { EqualizerProvider } from '../providers/EqualizerProvider';
import { colors } from '../theme';

SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});

export default function RootLayout() {
  useEffect(() => {
    // Warm bottom navigation destinations before the first tap.
    router.prefetch('/home');
    router.prefetch('/all-songs');
    router.prefetch('/playlists');
    router.prefetch('/favourites');
    router.prefetch('/settings');
    router.prefetch('/queue');
    router.prefetch('/equalizer');
  }, []);

  return (
    <SafeAreaProvider>
      <EqualizerProvider>
        <MusicProvider>
          <SafeAreaView
            edges={['top']}
            style={{
              flex: 1,
              backgroundColor: colors.background,
            }}
          >
            <StatusBar
              barStyle="light-content"
            />

            <NavigationBar hidden style="dark" />

            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: {
                  backgroundColor: colors.background,
                },
                animation: 'none',
              }}
            />
          </SafeAreaView>
        </MusicProvider>
      </EqualizerProvider>
    </SafeAreaProvider>
  );
}

