import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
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

type SortOption =
  | 'recent'
  | 'title-asc'
  | 'title-desc'
  | 'artist'
  | 'shortest'
  | 'longest';

type FilterOption = 'all' | 'favorites';

const sortOptions: { label: string; value: SortOption }[] = [
  { label: 'Recently Added', value: 'recent' },
  { label: 'Title A–Z', value: 'title-asc' },
  { label: 'Title Z–A', value: 'title-desc' },
  { label: 'Artist', value: 'artist' },
  { label: 'Shortest', value: 'shortest' },
  { label: 'Longest', value: 'longest' },
];

const formatDuration = (seconds: number) => {
  const safeSeconds = Math.max(0, Math.floor(seconds || 0));
  const minutes = Math.floor(safeSeconds / 60);
  const remaining = safeSeconds % 60;
  return `${minutes}:${String(remaining).padStart(2, '0')}`;
};

const ROW_HEIGHT = 67;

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
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [filterBy, setFilterBy] = useState<FilterOption>('all');

  const filteredSongs = useMemo(() => {
    const query = search.trim().toLowerCase();

    let result = tracks.filter((song) => {
      const matchesSearch =
        !query ||
        `${song.title} ${song.artist} ${song.album} ${song.filename}`
          .toLowerCase()
          .includes(query);

      const matchesFilter =
        filterBy === 'all' || favorites.includes(song.id);

      return matchesSearch && matchesFilter;
    });

    if (sortBy !== 'recent') {
      result = [...result];

      switch (sortBy) {
        case 'title-asc':
          result.sort((a, b) =>
            a.title.localeCompare(b.title, undefined, {
              sensitivity: 'base',
              numeric: true,
            })
          );
          break;

        case 'title-desc':
          result.sort((a, b) =>
            b.title.localeCompare(a.title, undefined, {
              sensitivity: 'base',
              numeric: true,
            })
          );
          break;

        case 'artist':
          result.sort((a, b) =>
            (a.artist || 'Unknown Artist').localeCompare(
              b.artist || 'Unknown Artist',
              undefined,
              { sensitivity: 'base', numeric: true }
            )
          );
          break;

        case 'shortest':
          result.sort((a, b) => a.duration - b.duration);
          break;

        case 'longest':
          result.sort((a, b) => b.duration - a.duration);
          break;
      }
    }

    return result;
  }, [tracks, search, favorites, filterBy, sortBy]);

  /*
   * Memoized renderItem. Without this, FlatList receives a new
   * renderItem reference on every parent render and re-renders every
   * visible row, which is what makes sort taps feel slow.
   */
  const renderSong = useCallback(
    ({ item, index }: { item: MusicTrack; index: number }) => {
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
              {item.artist || 'Unknown Artist'} · {formatDuration(item.duration)}
            </Text>
          </View>

          <Pressable
            hitSlop={10}
            onPress={() => toggleFavorite(item.id)}
            style={styles.actionButton}
            accessibilityRole="button"
            accessibilityLabel={favorite ? 'Remove from favourites' : 'Add to favourites'}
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
            accessibilityRole="button"
            accessibilityLabel={active && isPlaying ? 'Pause song' : 'Play song'}
          >
            <Ionicons
              name={active && isPlaying ? 'pause' : 'play'}
              size={22}
              color="#FFFFFF"
            />
          </Pressable>
        </Pressable>
      );
    },
    [
      currentTrack?.id,
      isPlaying,
      favorites,
      playTrack,
      togglePlayback,
      toggleFavorite,
      filteredSongs,
    ]
  );

  const keyExtractor = useCallback((item: MusicTrack) => item.id, []);

  const getItemLayout = useCallback(
    (_data: ArrayLike<MusicTrack> | null | undefined, index: number) => ({
      length: ROW_HEIGHT,
      offset: ROW_HEIGHT * index,
      index,
    }),
    []
  );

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
            {isLoading ? 'Scanning music...' : `${filteredSongs.length} of ${tracks.length} songs`}
          </Text>
        </View>

        <View style={styles.filterSection}>
          <View style={styles.filterHeading}>
            <Text style={styles.controlLabel}>FILTER</Text>
            <Text style={styles.controlHint}>Choose your collection</Text>
          </View>

          <View style={styles.filterButtons}>
            <Pressable
              onPress={() => setFilterBy('all')}
              accessibilityRole="button"
              accessibilityState={{ selected: filterBy === 'all' }}
              style={[styles.filterButton, filterBy === 'all' && styles.filterButtonActive]}
            >
              <Ionicons
                name="musical-notes-outline"
                size={15}
                color={filterBy === 'all' ? '#080808' : '#999999'}
              />
              <Text style={[styles.filterText, filterBy === 'all' && styles.filterTextActive]}>
                All Songs
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setFilterBy('favorites')}
              accessibilityRole="button"
              accessibilityState={{ selected: filterBy === 'favorites' }}
              style={[styles.filterButton, filterBy === 'favorites' && styles.filterButtonActive]}
            >
              <Ionicons
                name="heart"
                size={15}
                color={filterBy === 'favorites' ? '#080808' : '#999999'}
              />
              <Text style={[styles.filterText, filterBy === 'favorites' && styles.filterTextActive]}>
                Favourites
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.sortSection}>
          <View style={styles.sortHeading}>
            <Text style={styles.controlLabel}>SORT BY</Text>
            <Text style={styles.activeSort}>
              {sortOptions.find((option) => option.value === sortBy)?.label}
            </Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sortOptions}
          >
            {sortOptions.map((option) => {
              const active = sortBy === option.value;

              return (
                <Pressable
                  key={option.value}
                  onPress={() => setSortBy(option.value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.sortChip, active && styles.sortChipActive]}
                >
                  {active && (
                    <Ionicons
                      name="checkmark-circle"
                      size={14}
                      color="#080808"
                    />
                  )}
                  <Text style={[styles.sortChipText, active && styles.sortChipTextActive]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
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
            keyExtractor={keyExtractor}
            renderItem={renderSong}
            getItemLayout={getItemLayout}
            initialNumToRender={12}
            maxToRenderPerBatch={12}
            windowSize={7}
            removeClippedSubviews
            showsVerticalScrollIndicator={false}
            contentContainerStyle={
              filteredSongs.length === 0 ? styles.emptyList : styles.listContent
            }
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Ionicons
                  name={filterBy === 'favorites' ? 'heart-outline' : 'musical-notes-outline'}
                  size={48}
                  color="#FF9900"
                />
                <Text style={styles.emptyTitle}>
                  {tracks.length === 0
                    ? 'No music found'
                    : filterBy === 'favorites' && favorites.length === 0
                      ? 'No favourites yet'
                      : 'No songs found'}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {tracks.length === 0
                    ? 'Add audio files to your device and scan again.'
                    : filterBy === 'favorites' && favorites.length === 0
                      ? 'Tap the heart beside a song to add it to your favourites.'
                      : 'Try another search or change your filters.'}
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
  libraryInfo: { paddingTop: 10, paddingBottom: 13 },
  libraryLabel: { color: '#777777', fontSize: 9, letterSpacing: 1.8, fontWeight: '800' },
  songCount: { color: '#AFAFAF', fontSize: 12, marginTop: 5 },
  filterSection: { paddingBottom: 13 },
  filterHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 },
  controlLabel: { color: '#888888', fontSize: 9, fontWeight: '900', letterSpacing: 1.5 },
  controlHint: { color: '#555555', fontSize: 9 },
  filterButtons: { flexDirection: 'row', gap: 9 },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 35,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#292929',
    backgroundColor: '#101010',
  },
  filterButtonActive: { backgroundColor: '#FF9900', borderColor: '#FF9900' },
  filterText: { color: '#AAAAAA', fontSize: 10, fontWeight: '700' },
  filterTextActive: { color: '#080808' },
  sortSection: { paddingBottom: 12 },
  sortHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 9 },
  activeSort: { color: '#FF9900', fontSize: 10, fontWeight: '800' },
  sortOptions: { gap: 8, paddingRight: 5 },
  sortChip: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#292929',
    backgroundColor: '#101010',
  },
  sortChipActive: { borderColor: '#FF9900', backgroundColor: '#FF9900' },
  sortChipText: { color: '#999999', fontSize: 9, fontWeight: '700' },
  sortChipTextActive: { color: '#080808', fontWeight: '900' },
  listContent: { paddingBottom: 15 },
  songRow: {
    minHeight: ROW_HEIGHT,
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
  emptyState: { alignItems: 'center', paddingHorizontal: 25, paddingVertical: 35 },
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