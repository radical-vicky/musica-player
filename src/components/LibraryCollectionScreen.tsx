import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { goBack } from '../utils/navigation';
import { MusicTrack, useMusic } from '../providers/MusicProvider';
import MiniPlayer from './MiniPlayer';
import BottomNavigation from './BottomNavigation';
import { colors, layout } from '../theme';

type CollectionType = 'artists' | 'albums' | 'folders' | 'favourites';

type Props = {
  type: CollectionType;
};

type MusicCollection = {
  id: string;
  name: string;
  songs: MusicTrack[];
};

export default function LibraryCollectionScreen({ type }: Props) {
  const {
    tracks,
    favorites,
    isLoading,
    playTrack,
    togglePlayback,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    requestMusicPermission,
  } = useMusic();

  const [selectedCollection, setSelectedCollection] = useState<string | null>(null);

  const title = {
    artists: 'Artists',
    albums: 'Albums',
    folders: 'Folders',
    favourites: 'Favourites',
  }[type];

  const favouriteTracks = useMemo(
    () => tracks.filter((track) => favorites.includes(track.id)),
    [tracks, favorites]
  );

  const collections = useMemo<MusicCollection[]>(() => {
    if (type === 'favourites') return [];

    const groups = new Map<string, MusicTrack[]>();

    tracks.forEach((track) => {
      let name = 'Unknown';

      if (type === 'artists') {
        name = track.artist || 'Unknown artist';
      } else if (type === 'albums') {
        name = track.album || 'Unknown album';
      } else {
        const normalized = track.uri.replace(/\\/g, '/');
        const parts = normalized.split('/');
        name = parts.length > 2 ? parts[parts.length - 2] : 'Device music';
      }

      if (!groups.has(name)) groups.set(name, []);
      groups.get(name)!.push(track);
    });

    return Array.from(groups.entries())
      .map(([name, songs]) => ({
        id: name,
        name,
        songs,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [tracks, type]);

  const selectedGroup = collections.find(
    (item) => item.id === selectedCollection
  );

  const visibleTracks = type === 'favourites'
    ? favouriteTracks
    : selectedGroup?.songs ?? [];

  const isShowingTracks = type === 'favourites' || selectedCollection !== null;

  const formatTime = (seconds: number) => {
    const safeSeconds = Math.max(0, Math.floor(seconds || 0));
    return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, '0')}`;
  };

  const renderTrack = ({ item }: { item: MusicTrack }) => {
    const active = currentTrack?.id === item.id;
    const itemDuration = active && duration > 0 ? duration : item.duration;
    const progress = active && itemDuration > 0
      ? Math.min(100, (currentTime / itemDuration) * 100)
      : 0;

    return (
      <Pressable
        style={({ pressed }) => [
          styles.trackRow,
          active && styles.trackRowActive,
          pressed && styles.trackRowPressed,
        ]}
        onPress={() => {
          if (active) togglePlayback();
          else void playTrack(item, visibleTracks);
        }}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        accessibilityLabel={`${active && isPlaying ? 'Pause' : 'Play'} ${item.title} by ${item.artist || 'Unknown Artist'}`}
      >
        <View style={[styles.trackArtwork, active && styles.trackArtworkActive]}>
          <Ionicons
            name={active && isPlaying ? 'volume-high' : 'musical-note'}
            size={19}
            color={active ? colors.accent : '#FF9900'}
          />
        </View>

        <View style={styles.trackInfo}>
          <Text numberOfLines={1} style={[styles.trackTitle, active && styles.trackTitleActive]}>
            {item.title}
          </Text>
          <Text numberOfLines={1} style={styles.trackArtist}>
            {active ? `${formatTime(currentTime)} / ${formatTime(itemDuration)}` : item.artist || 'Unknown Artist'}
          </Text>
        </View>

        <Ionicons
          name={active && isPlaying ? 'pause-circle' : active ? 'play-circle' : 'play-circle-outline'}
          size={25}
          color={active ? colors.accent : '#FF9900'}
        />
        {active && <View style={[styles.trackProgress, { width: `${progress}%` }]} />}
      </Pressable>
    );
  };

  const renderCollection = ({ item }: { item: MusicCollection }) => (
    <Pressable
      style={styles.collectionRow}
      onPress={() => setSelectedCollection(item.id)}
    >
      <View style={styles.collectionArtwork}>
        <Ionicons
          name={
            type === 'artists'
              ? 'person'
              : type === 'albums'
                ? 'albums'
                : 'folder'
          }
          size={23}
          color="#FF9900"
        />
      </View>

      <View style={styles.trackInfo}>
        <Text numberOfLines={1} style={styles.trackTitle}>
          {item.name}
        </Text>
        <Text style={styles.trackArtist}>
          {item.songs.length} {item.songs.length === 1 ? 'song' : 'songs'}
        </Text>
      </View>

      <Ionicons name="chevron-forward" size={19} color="#777777" />
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <Pressable
          onPress={() => {
            if (selectedCollection !== null) {
              setSelectedCollection(null);
            } else {
              goBack('/home');
            }
          }}
          hitSlop={12}
        >
          <Ionicons name="arrow-back" size={25} color="#FFFFFF" />
        </Pressable>

        <Text style={styles.heading}>
          {selectedGroup?.name ?? title}
        </Text>

        <View style={{ width: 25 }} />
      </View>

      <View style={styles.content}>
        {isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator color="#FF9900" size="large" />
            <Text style={styles.emptyText}>Scanning your music...</Text>
          </View>
        ) : !tracks.length ? (
          <View style={styles.center}>
            <Ionicons name="musical-notes-outline" size={52} color="#555555" />
            <Text style={styles.emptyTitle}>Your library is empty</Text>
            <Text style={styles.emptyText}>
              Allow access to audio files to see your music here.
            </Text>

            <Pressable
              style={styles.actionButton}
              onPress={() => void requestMusicPermission()}
            >
              <Text style={styles.actionText}>Allow music access</Text>
            </Pressable>
          </View>
        ) : isShowingTracks ? (
          visibleTracks.length === 0 ? (
            <View style={styles.center}>
              <Ionicons
                name="heart-outline"
                size={52}
                color="#555555"
              />
              <Text style={styles.emptyTitle}>
                {type === 'favourites' ? 'No favourites yet' : 'No songs here'}
              </Text>
              <Text style={styles.emptyText}>
                {type === 'favourites'
                  ? 'Save songs using the heart button to find them here.'
                  : 'There are no songs in this collection.'}
              </Text>
            </View>
          ) : (
            <FlatList<MusicTrack>
              data={visibleTracks}
              keyExtractor={(item) => item.id}
              renderItem={renderTrack}
              contentContainerStyle={styles.list}
              showsVerticalScrollIndicator={false}
            />
          )
        ) : collections.length === 0 ? (
          <View style={styles.center}>
            <Ionicons name="musical-notes-outline" size={52} color="#555555" />
            <Text style={styles.emptyTitle}>Nothing here yet</Text>
            <Text style={styles.emptyText}>
              No music collections are available yet.
            </Text>
          </View>
        ) : (
          <FlatList<MusicCollection>
            data={collections}
            keyExtractor={(item) => item.id}
            renderItem={renderCollection}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
          />
        )}
      </View>

      <MiniPlayer />
      <BottomNavigation activeTab="favourites" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    height: 62,
    paddingHorizontal: layout.screenPadding,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heading: { color: '#FFFFFF', fontSize: 21, fontWeight: '900' },
  content: { flex: 1 },
  list: { paddingHorizontal: 19, paddingBottom: 35 },
  trackRow: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  trackRowActive: {
    backgroundColor: colors.accentSoft,
    borderLeftWidth: 3,
    borderLeftColor: colors.accent,
    paddingLeft: 9,
  },
  trackRowPressed: { backgroundColor: colors.glassPressed },
  collectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  trackArtwork: {
    width: 47,
    height: 47,
    borderRadius: layout.radiusSmall,
    backgroundColor: colors.glass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackArtworkActive: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  collectionArtwork: {
    width: 53,
    height: 53,
    borderRadius: layout.radiusSmall,
    backgroundColor: colors.glass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackInfo: { flex: 1, marginLeft: 13, marginRight: 10 },
  trackTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  trackTitleActive: { color: colors.accent },
  trackArtist: { color: colors.muted, fontSize: 11, marginTop: 5 },
  trackProgress: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    height: 2,
    backgroundColor: colors.accent,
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
    fontWeight: '900',
    marginTop: 18,
  },
  emptyText: {
    color: '#858585',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 9,
  },
  actionButton: {
    backgroundColor: colors.accent,
    borderRadius: layout.radius,
    paddingHorizontal: 22,
    paddingVertical: 13,
    marginTop: 22,
  },
  actionText: { color: '#080808', fontWeight: '900', fontSize: 12 },
});

