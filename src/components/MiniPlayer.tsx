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

export default function MiniPlayer() {
  const {
    currentTrack,
    isPlaying,
    togglePlayback,
  } = useMusic();

  if (!currentTrack) {
    return null;
  }

  return (
    <View style={styles.container}>
      <Pressable
        style={styles.trackArea}
        onPress={() => router.push('/now-playing')}
      >
        <View style={styles.artwork}>
          <Ionicons
            name="musical-note"
            size={22}
            color="#FF9900"
          />
        </View>

        <View style={styles.trackInfo}>
          <Text
            numberOfLines={1}
            style={styles.title}
          >
            {currentTrack.title}
          </Text>

          <Text
            numberOfLines={1}
            style={styles.artist}
          >
            {currentTrack.artist || 'Unknown Artist'}
          </Text>
        </View>
      </Pressable>

      <Pressable
        onPress={togglePlayback}
        hitSlop={12}
        style={styles.control}
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? 'Pause music' : 'Play music'}
      >
        <Ionicons
          name={isPlaying ? 'pause' : 'play'}
          size={26}
          color="#FFFFFF"
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 62,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#171717',
    borderTopWidth: 1,
    borderTopColor: '#333333',
    paddingHorizontal: 10,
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
    borderRadius: 7,
    backgroundColor: '#252525',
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
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  artist: {
    color: '#999999',
    fontSize: 10,
    marginTop: 4,
  },
  control: {
    width: 44,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
