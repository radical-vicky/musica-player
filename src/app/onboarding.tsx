import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  StatusBar,
  Animated,
  PanResponder,
  Pressable,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { colors } from '../theme';

const HEADPHONES_ART = require('../../assets/images/headphones.png');

const PAGES = [
  {
    title: 'Enjoy Your',
    accent: 'Music',
    description: 'Play all the songs\nin your device with ease.',
    image: HEADPHONES_ART,
  },
  {
    title: 'Organize Your',
    accent: 'Music',
    description: 'Browse by artist, album,\nor folder.',
    image: HEADPHONES_ART,
  },
  {
    title: 'Play',
    accent: 'Anywhere',
    description: 'Control your music,\nwith a beautiful player.',
    image: HEADPHONES_ART,
  },
];

export default function OnboardingScreen() {
  const [page, setPage] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const { width, height } = useWindowDimensions();

  const [slideX] = useState(() => new Animated.Value(0));

  const goHome = React.useCallback(() => {
    router.replace('/home');
  }, []);

  const changePage = React.useCallback((nextPage: number) => {
    if (isAnimating) return;

    if (nextPage >= PAGES.length) {
      goHome();
      return;
    }

    if (nextPage < 0 || nextPage === page) return;

    setIsAnimating(true);

    const direction = nextPage > page ? 1 : -1;

    Animated.timing(slideX, {
      toValue: -direction * width,
      duration: 180,
      useNativeDriver: true,
    }).start(() => {
      setPage(nextPage);
      slideX.setValue(direction * width);

      Animated.spring(slideX, {
        toValue: 0,
        speed: 18,
        bounciness: 3,
        useNativeDriver: true,
      }).start(() => {
        setIsAnimating(false);
      });
    });
  }, [goHome, isAnimating, page, setIsAnimating, slideX, width]);

  const panResponder = React.useMemo(
    () => PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 18 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.2,

      onPanResponderRelease: (_, gesture) => {
        if (gesture.dx < -55) {
          changePage(page + 1);
        } else if (gesture.dx > 55) {
          changePage(page - 1);
        }
      },
    }),
    [changePage, page]
  );

  const artworkWidth = Math.min(width * 0.94, 410);
  const artworkHeight = Math.min(height * 0.53, 440);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar barStyle="light-content" />

      <View style={styles.container}>
        <View style={styles.topBar}>
          <Text style={styles.brandSmall}>
            RADICAL <Text style={styles.brandAccent}>PLAYER</Text>
          </Text>

          <Pressable
            onPress={goHome}
            hitSlop={12}
            style={styles.skipButton}
            unstable_pressDelay={0}
          >
            <Text style={styles.skipText}>Skip</Text>
          </Pressable>
        </View>

        <Animated.View
          {...panResponder.panHandlers}
          style={[
            styles.pageContent,
            { transform: [{ translateX: slideX }] },
          ]}
        >
          <View style={styles.artworkArea}>
            <Image
              source={PAGES[page].image}
              style={{
                width: artworkWidth,
                height: artworkHeight,
              }}
              resizeMode="contain"
              fadeDuration={0}
            />
          </View>

          <View style={styles.textArea}>
            <Text style={styles.heading}>
              {PAGES[page].title}{' '}
              <Text style={styles.headingAccent}>
                {PAGES[page].accent}
              </Text>
            </Text>

            <Text style={styles.description}>
              {PAGES[page].description}
            </Text>
          </View>
        </Animated.View>

        <View style={styles.bottomArea}>
          <View style={styles.pagination}>
            {PAGES.map((_, index) => (
              <Pressable
                key={index}
                onPress={() => changePage(index)}
                hitSlop={12}
                unstable_pressDelay={0}
                style={[
                  styles.dot,
                  page === index && styles.activeDot,
                ]}
              />
            ))}
          </View>

          {page === PAGES.length - 1 && (
            <Pressable
              onPress={goHome}
              style={({ pressed }) => [
                styles.getStartedButton,
                pressed && styles.buttonPressed,
              ]}
              unstable_pressDelay={0}
            >
              <Text style={styles.getStartedText}>Get Started</Text>
            </Pressable>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: 22,
    paddingTop: 8,
    paddingBottom: 18,
    overflow: 'hidden',
  },
  topBar: {
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandSmall: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  brandAccent: {
    color: '#FF9900',
  },
  skipButton: {
    paddingVertical: 8,
    paddingHorizontal: 5,
  },
  skipText: {
    color: '#BDBDBD',
    fontSize: 14,
    fontWeight: '600',
  },
  pageContent: {
    flex: 1,
  },
  artworkArea: {
    flex: 1,
    minHeight: 250,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000000',
  },
  textArea: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 22,
  },
  heading: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '900',
    letterSpacing: -0.7,
    textAlign: 'center',
  },
  headingAccent: {
    color: '#FF9900',
  },
  description: {
    color: '#D0D0D0',
    fontSize: 14,
    lineHeight: 23,
    textAlign: 'center',
    marginTop: 12,
  },
  bottomArea: {
    minHeight: 90,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 15,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 3,
    backgroundColor: '#555555',
  },
  activeDot: {
    width: 24,
    backgroundColor: colors.accent,
  },
  getStartedButton: {
    width: '100%',
    height: 54,
    borderRadius: 3,
    backgroundColor: '#FF9900',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 5,
  },
  getStartedText: {
    color: '#080808',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  buttonPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.98 }],
  },
});
