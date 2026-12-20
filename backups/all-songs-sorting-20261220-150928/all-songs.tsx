import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { MusicTrack, useMusic } from '../providers/MusicProvider';
import MiniPlayer from '../components/MiniPlayer';

const formatDuration = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  const remaining = Math.floor(seconds % 60);
  return `${minutes}:${String(remaining).padStart(2, '0')}`;
};

export default function AllSongsScreen() {
  const {
    tracks,
    isLoading,
    hasPermission,
    permissionChecked,
    currentTrack,
    isPlaying,
    favorites,
    requestMusicPermission,
    scanMusic,
    playTrack,
    togglePlayback,
    toggleFavorite,
  } = useMusic();

  const [searchVisible, setSearchVisible] = useState(false);
  const [search, setSearch] = useState('');

  const filteredSongs = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return tracks;

    return tracks.filter((song) =>
      `${song.title} ${song.artist} ${song.album} ${song.filename}`
        .toLowerCase()
        .includes(query)
    );
  }, [tracks, search]);

  const renderSong = ({ item, index }: { item: MusicTrack; index: number }) => {
    const active = currentTrack?.id === item.id;
    const favorite = favorites.includes(item.id);

    return (
      <Pressable
        style={styles.songRow}
        onPress={() => {
          void playTrack(item, filteredSongs);
          router.push('/now-playing');
        }}
      >
        <View style={styles.artwork}>
          <Ionicons
            name="musical-note"
            size={23}
            color={active ? '#FF9900' : index % 2 === 0 ? '#FF9900' : '#C5C5C5'}
          />
        </View>

        <View style={styles.songInfo}>
          <Text numberOfLines={1} style={[styles.songTitle, active && styles.activeTitle]}>
            {item.title}
          </Text>
          <Text numberOfLines={1} style={styles.songSubtitle}>
            {item.artist} · {formatDuration(item.duration)}
          </Text>
        </View>

        <Pressable
          hitSlop={10}
          onPress={() => toggleFavorite(item.id)}
          style={styles.actionButton}
        >
          <Ionicons
            name={favorite ? 'heart' : 'heart-outline'}
            size={19}
            color={favorite ? '#FF9900' : '#888888'}
          />
        </Pressable>

        <Pressable
          hitSlop={10}
          onPress={() => {
            if (active) togglePlayback();
            else void playTrack(item, filteredSongs);
          }}
          style={styles.actionButton}
        >
          <Ionicons
            name={active && isPlaying ? 'pause' : 'play'}
            size={22}
            color="#FFFFFF"
          />
        </Pressable>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" />

      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          </Pressable>

          {searchVisible ? (
            <TextInput
              autoFocus
              value={search}
              onChangeText={setSearch}
              placeholder="Search songs, artists or albums"
              placeholderTextColor="#777777"
              style={styles.headerSearch}
              returnKeyType="search"
            />
          ) : (
            <Text style={styles.headerTitle}>All Songs</Text>
          )}

          <Pressable
            onPress={() => {
              setSearchVisible(!searchVisible);
              setSearch('');
            }}
            hitSlop={12}
            style={styles.searchButton}
          >
            <Ionicons
              name={searchVisible ? 'close' : 'search-outline'}
              size={23}
              color="#FFFFFF"
            />
          </Pressable>
        </View>

        <View style={styles.libraryInfo}>
          <Text style={styles.libraryLabel}>YOUR MUSIC COLLECTION</Text>
          <Text style={styles.songCount}>
            {isLoading ? 'Scanning music...' : `${filteredSongs.length} songs`}
          </Text>
        </View>

        {!permissionChecked || isLoading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color="#FF9900" />
            <Text style={styles.stateText}>Loading your music...</Text>
          </View>
        ) : !hasPermission ? (
          <View style={styles.centerState}>
            <Ionicons name="musical-notes-outline" size={48} color="#FF9900" />
            <Text style={styles.emptyTitle}>Music access required</Text>
            <Text style={styles.emptySubtitle}>
              Allow Radical Player to read audio files on your device.
            </Text>
            <Pressable onPress={requestMusicPermission} style={styles.rescanButton}>
              <Text style={styles.rescanText}>Allow Music Access</Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            data={filteredSongs}
            keyExtractor={(item) => item.id}
            renderItem={renderSong}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={
              filteredSongs.length === 0 ? styles.emptyList : styles.listContent
            }
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Ionicons name="musical-notes-outline" size={48} color="#FF9900" />
                <Text style={styles.emptyTitle}>
                  {tracks.length === 0 ? 'No music found' : 'No songs found'}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {tracks.length === 0
                    ? 'Add audio files to your device and scan again.'
                    : 'Try another search.'}
                </Text>

                {tracks.length === 0 && (
                  <Pressable onPress={scanMusic} style={styles.rescanButton}>
                    <Text style={styles.rescanText}>Scan Again</Text>
                  </Pressable>
                )}
              </View>
            }
          />
        )}

        <MiniPlayer />

        <View style={styles.bottomNavigation}>
          <Pressable style={styles.navItem} onPress={() => router.replace('/home')}>
            <Ionicons name="home-outline" size={21} color="#888888" />
            <Text style={styles.navText}>Home</Text>
          </Pressable>

          <Pressable style={styles.navItem}>
            <Ionicons name="musical-notes" size={21} color="#FF9900" />
            <Text style={styles.navActiveText}>Songs</Text>
          </Pressable>

          <Pressable style={styles.navItem} onPress={() => router.push('/playlists')}>
            <Ionicons name="list-outline" size={21} color="#888888" />
            <Text style={styles.navText}>Playlists</Text>
          </Pressable>

          <Pressable style={styles.navItem} onPress={() => router.push('/favourites')}>
            <Ionicons name="heart-outline" size={21} color="#888888" />
            <Text style={styles.navText}>Favourites</Text>
          </Pressable>

          <Pressable style={styles.navItem} onPress={() => router.push('/settings')}>
            <Ionicons name="settings-outline" size={21} color="#888888" />
            <Text style={styles.navText}>Settings</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#000000' },
  container: { flex: 1, backgroundColor: '#000000', paddingHorizontal: 17 },
  header: { height: 58, flexDirection: 'row', alignItems: 'center' },
  backButton: { width: 39, alignItems: 'flex-start', justifyContent: 'center' },
  headerTitle: { flex: 1, color: '#FFFFFF', fontSize: 18, fontWeight: '800', marginLeft: 5 },
  headerSearch: { flex: 1, color: '#FFFFFF', fontSize: 14, marginLeft: 5 },
  searchButton: { width: 37, alignItems: 'flex-end', justifyContent: 'center' },
  libraryInfo: { paddingTop: 10, paddingBottom: 15 },
  libraryLabel: { color: '#777777', fontSize: 9, letterSpacing: 1.8, fontWeight: '800' },
  songCount: { color: '#AFAFAF', fontSize: 12, marginTop: 5 },
  listContent: { paddingBottom: 15 },
  songRow: {
    minHeight: 67,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#1D1D1D',
    paddingVertical: 8,
  },
  artwork: {
    width: 49,
    height: 49,
    borderRadius: 9,
    backgroundColor: '#191919',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  songInfo: { flex: 1, paddingRight: 8 },
  songTitle: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  activeTitle: { color: '#FF9900' },
  songSubtitle: { color: '#929292', fontSize: 10, marginTop: 5 },
  actionButton: { width: 35, height: 42, alignItems: 'center', justifyContent: 'center' },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 25 },
  stateText: { color: '#999999', fontSize: 13, marginTop: 14 },
  emptyList: { flexGrow: 1, justifyContent: 'center' },
  emptyState: { alignItems: 'center', paddingHorizontal: 25 },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 18,
    textAlign: 'center',
  },
  emptySubtitle: {
    color: '#888888',
    fontSize: 12,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 9,
  },
  rescanButton: {
    backgroundColor: '#FF9900',
    borderRadius: 24,
    paddingHorizontal: 25,
    paddingVertical: 12,
    marginTop: 20,
  },
  rescanText: { color: '#080808', fontSize: 13, fontWeight: '900' },
  bottomNavigation: {
    height: 62,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    borderTopColor: '#222222',
    marginHorizontal: -17,
    paddingHorizontal: 3,
    backgroundColor: '#050505',
  },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  navText: { color: '#888888', fontSize: 9 },
  navActiveText: { color: '#FF9900', fontSize: 9, fontWeight: '800' },
});
