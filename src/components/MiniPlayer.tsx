import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMusic } from '../providers/MusicProvider';
import { colors, layout } from '../theme';

export default function MiniPlayer() {
  const {
    currentTrack,
    isPlaying,
    isLoading,
    currentTime,
    duration,
    togglePlayback,
    playNext,
    playPrevious,
  } = useMusic();

  if (!currentTrack) {
    return null;
  }

  const shortTitle = currentTrack.title.length > 32
    ? `${currentTrack.title.slice(0, 29).trimEnd()}...`
    : currentTrack.title;

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.progress,
          { width: `${duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0}%` },
        ]}
      />
      <Pressable
        style={styles.trackArea}
        onPress={() => router.push('/now-playing')}
      >
        <View style={styles.artwork}>
          <Ionicons
            name="musical-note"
            size={22}
           color={colors.accent}
          />
        </View>

        <View style={styles.trackInfo}>
          <Text
            numberOfLines={1}
            style={styles.title}
          >
            {shortTitle}
          </Text>

          <Text
            numberOfLines={1}
            style={styles.artist}
          >
            {currentTrack.artist || 'Unknown Artist'}
          </Text>
        </View>
      </Pressable>

      <View style={styles.controls}>
        <Pressable
          onPress={playPrevious}
          hitSlop={8}
          style={({ pressed }) => [styles.control, pressed && styles.controlPressed]}
          accessibilityRole="button"
          accessibilityLabel="Previous song"
        >
          <Ionicons name="play-skip-back" size={19} color={colors.text} />
        </Pressable>

        <Pressable
        onPress={togglePlayback}
        hitSlop={12}
        style={({ pressed }) => [styles.control, styles.primaryControl, pressed && styles.controlPressed]}
        accessibilityRole="button"
         accessibilityLabel={isLoading ? 'Loading music' : isPlaying ? 'Pause music' : 'Play music'}
        accessibilityState={{ busy: isLoading }}
        >
          <Ionicons
            name={isLoading ? 'ellipse' : isPlaying ? 'pause' : 'play'}
            size={24}
            color={colors.text}
          />
        </Pressable>

        <Pressable
          onPress={playNext}
          hitSlop={8}
          style={({ pressed }) => [styles.control, pressed && styles.controlPressed]}
          accessibilityRole="button"
          accessibilityLabel="Next song"
        >
          <Ionicons name="play-skip-forward" size={19} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 70,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.backgroundElevated,
    borderTopWidth: 1,
    borderTopColor: colors.borderStrong,
    paddingHorizontal: 10,
  },
  progress: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: 2,
    backgroundColor: colors.accent,
  },
  trackArea: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  artwork: {
    width: 42,
    height: 42,
    borderRadius: layout.radiusSmall,
    backgroundColor: colors.glassStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackInfo: {
    flex: 1,
    minWidth: 0,
    marginLeft: 11,
    marginRight: 8,
  },
  title: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
  artist: {
    color: colors.muted,
    fontSize: 10,
    marginTop: 4,
  },
  control: {
    width: 36,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  primaryControl: {
    width: 42,
    backgroundColor: colors.accentSoft,
    borderRadius: layout.radiusSmall,
  },
  controlPressed: {
    opacity: 0.55,
    backgroundColor: colors.accent,
  },
});
