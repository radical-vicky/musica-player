import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { goBack } from '../utils/navigation';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMusic, type MusicTrack } from '../providers/MusicProvider';
import MiniPlayer from '../components/MiniPlayer';
import { colors, layout } from '../theme';

export default function RecentlyPlayedScreen() {
  const {
    tracks,
    recentlyPlayed,
    currentTrack,
    isPlaying,
    isLoading,
    hasPermission,
    permissionChecked,
    requestMusicPermission,
    playTrack,
    togglePlayback,
  } = useMusic();

  const recentSongs = useMemo(() => {
    const trackMap = new Map(tracks.map(track => [track.id, track]));

    return recentlyPlayed
      .map(id => trackMap.get(id))
      .filter((track): track is MusicTrack => Boolean(track));
  }, [tracks, recentlyPlayed]);

  const handlePlay = (track: MusicTrack) => {
    if (currentTrack?.id === track.id) {
      togglePlayback();
    } else {
      playTrack(track, recentSongs);
    }

  };

  const renderSong = ({ item, index }: { item: MusicTrack; index: number }) => {
    const active = currentTrack?.id === item.id;

    return (
      <Pressable
        style={styles.songRow}
        onPress={() => handlePlay(item)}
      >
        <Text style={styles.number}>
          {String(index + 1).padStart(2, '0')}
        </Text>

        <View style={styles.artwork}>
          <Ionicons name="musical-note" size={21} color="#FF9900" />
        </View>

        <View style={styles.songInfo}>
          <Text style={[styles.songTitle, active && styles.activeText]} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={styles.artist} numberOfLines={1}>
            {item.artist || 'Unknown Artist'}
          </Text>
        </View>

        <Pressable
          hitSlop={12}
          style={styles.playButton}
          onPress={() => handlePlay(item)}
        >
          <Ionicons
            name={active && isPlaying ? 'pause' : 'play'}
            size={21}
            color={active ? '#FF9900' : '#FFFFFF'}
          />
        </Pressable>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <Pressable onPress={() => goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </Pressable>

        <View style={styles.headerText}>
          <Text style={styles.heading}>Recently Played</Text>
          <Text style={styles.subtitle}>
            {recentSongs.length} {recentSongs.length === 1 ? 'song' : 'songs'}
          </Text>
        </View>

        <Ionicons name="time-outline" size={25} color="#FF9900" />
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#FF9900" />
          <Text style={styles.message}>Loading your music...</Text>
        </View>
      ) : !permissionChecked || !hasPermission ? (
        <View style={styles.center}>
          <Ionicons name="musical-notes-outline" size={48} color="#777777" />
          <Text style={styles.emptyTitle}>Music access needed</Text>
          <Text style={styles.message}>
            Allow access to your device music to view your listening history.
          </Text>
          <Pressable style={styles.actionButton} onPress={requestMusicPermission}>
            <Text style={styles.actionButtonText}>Allow Music Access</Text>
          </Pressable>
        </View>
      ) : recentSongs.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="time-outline" size={54} color="#555555" />
          <Text style={styles.emptyTitle}>Nothing played yet</Text>
          <Text style={styles.message}>
            Songs you play will appear here automatically.
          </Text>
          <Pressable
            style={styles.actionButton}
            onPress={() => router.push('/all-songs')}
          >
            <Text style={styles.actionButtonText}>Browse All Songs</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={recentSongs}
          keyExtractor={item => item.id}
          renderItem={renderSong}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
        />
      )}

      <MiniPlayer />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 22,
  },
  backButton: {
    width: 42,
    height: 42,
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    marginLeft: 10,
  },
  heading: {
    color: '#FFFFFF',
    fontSize: 23,
    fontWeight: '700',
  },
  subtitle: {
    color: '#888888',
    fontSize: 12,
    marginTop: 4,
  },
  list: {
    paddingHorizontal: 20,
    paddingBottom: 95,
  },
  songRow: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#252525',
  },
  number: {
    width: 30,
    color: '#777777',
    fontSize: 12,
  },
  artwork: {
    width: 48,
    height: 48,
    borderRadius: layout.radiusSmall,
    backgroundColor: colors.glass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  songInfo: {
    flex: 1,
    marginLeft: 13,
    marginRight: 10,
  },
  songTitle: {
    color: '#F5F5F5',
    fontSize: 14,
    fontWeight: '600',
  },
  activeText: {
    color: '#FF9900',
  },
  artist: {
    color: '#888888',
    fontSize: 12,
    marginTop: 5,
  },
  playButton: {
    width: 38,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 35,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    marginTop: 18,
  },
  message: {
    color: '#888888',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 9,
  },
  actionButton: {
    backgroundColor: '#FF9900',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: layout.radius,
    marginTop: 22,
  },
  actionButtonText: {
    color: '#050505',
    fontSize: 13,
    fontWeight: '700',
  },
});



