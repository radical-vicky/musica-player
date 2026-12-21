import React, { useEffect } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  StatusBar,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { router } from 'expo-router';

const SPLASH_DURATION_MS = 2500;

const HEADPHONES_ART = require('../../assets/images/headphones.png');

export default function SplashScreen() {
  const { height } = useWindowDimensions();

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        router.replace('/onboarding');
      } catch {
        // Router may not be ready during the very first mount.
        // The next frame will retry via Expo Router's own lifecycle.
      }
    }, SPLASH_DURATION_MS);

    return () => clearTimeout(timer);
  }, []);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <View style={[styles.artworkContainer, { height: height * 0.57 }]}>
        <Image
          source={HEADPHONES_ART}
          style={styles.artwork}
          resizeMode="contain"
          fadeDuration={0}
        />
      </View>

      <View style={styles.brandContainer}>
        <Text style={styles.brand}>
          <Text style={styles.brandWhite}>Music </Text>
          <Text style={styles.brandOrange}>Player</Text>
        </Text>

        <Text style={styles.tagline}>Your Music. Anytime. Anywhere.</Text>
      </View>

      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#FF9900" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },

  artworkContainer: {
    width: '100%',
    maxWidth: 430,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },

  artwork: {
    width: '100%',
    height: '100%',
  },

  brandContainer: {
    alignItems: 'center',
    marginTop: 8,
    backgroundColor: '#000000',
  },

  brand: {
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: -1,
  },

  brandWhite: {
    color: '#FFFFFF',
  },

  brandOrange: {
    color: '#FF9900',
  },

  tagline: {
    color: '#E0E0E0',
    fontSize: 14,
    marginTop: 10,
    letterSpacing: 0.2,
  },

  loadingContainer: {
    marginTop: 38,
    height: 38,
    justifyContent: 'center',
  },
});