import React from 'react';
import { StatusBar } from 'react-native';
import { Stack } from 'expo-router';
import { NavigationBar } from 'expo-navigation-bar';
import * as SystemUI from 'expo-system-ui';
import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';

import { MusicProvider } from '../providers/MusicProvider';
import { EqualizerProvider } from '../providers/EqualizerProvider';

SystemUI.setBackgroundColorAsync('#050505').catch(() => {});

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <EqualizerProvider>
        <MusicProvider>
          <SafeAreaView
            edges={['top']}
            style={{
              flex: 1,
              backgroundColor: '#050505',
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
                  backgroundColor: '#050505',
                },
                animation: 'fade',
              }}
            />
          </SafeAreaView>
        </MusicProvider>
      </EqualizerProvider>
    </SafeAreaProvider>
  );
}

