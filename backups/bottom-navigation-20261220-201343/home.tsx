import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMusic } from '../providers/MusicProvider';
import MiniPlayer from '../components/MiniPlayer';

const formatDuration = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  const remaining = Math.floor(seconds % 60);
  return `${minutes}:${String(remaining).padStart(2, '0')}`;
};

export default function HomeScreen() {
  const {
    tracks,
    currentTrack,
    isPlaying,
    isLoading,
    hasPermission,
    permissionChecked,
    recentlyPlayed,
    favorites,
    requestMusicPermission,
    scanMusic,
    playTrack,
  } = useMusic();

  const [menuVisible, setMenuVisible] = useState(false);

  const recentSongs = useMemo(() => {
    return recentlyPlayed
      .map((id) => tracks.find((track) => track.id === id))
      .filter((track) => track !== undefined)
      .slice(0, 4);
  }, [recentlyPlayed, tracks]);

  const quickAccess = [
    { title: 'All Songs', icon: 'musical-notes' as const, route: '/all-songs' as const },
    { title: 'Artists', icon: 'people' as const, route: '/artists' as const },
    { title: 'Albums', icon: 'disc' as const, route: '/albums' as const },
    { title: 'Folders', icon: 'folder' as const, route: '/folders' as const },
  ];

  const openMenuRoute = (route: '/all-songs' | '/playlists' | '/favourites' | '/settings') => {
    setMenuVisible(false);
    router.push(route);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" />

      <View style={styles.screen}>
        <View style={styles.header}>
          <Pressable
            onPress={() => setMenuVisible(true)}
            style={styles.headerButton}
            hitSlop={10}
          >
            <Ionicons name="menu" size={27} color="#FFFFFF" />
          </Pressable>

          <Text style={styles.headerTitle}>
            Music <Text style={styles.orange}>Player</Text>
          </Text>

          <Pressable
            onPress={() => router.push('/all-songs')}
            style={styles.headerButton}
            hitSlop={10}
          >
            <Ionicons name="search-outline" size={25} color="#FFFFFF" />
          </Pressable>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <Pressable
            style={styles.hero}
            onPress={() => {
              if (currentTrack) router.push('/now-playing');
              else router.push('/all-songs');
            }}
          >
            <Image
              source={require('../../assets/images/headphones.png')}
              style={styles.heroImage}
              resizeMode="contain"
            />
            {currentTrack && (
              <View style={styles.heroNowPlaying}>
                <View style={styles.heroNowPlayingText}>
                  <Text style={styles.heroEyebrow}>NOW PLAYING</Text>
                  <Text numberOfLines={1} style={styles.heroTrackTitle}>
                    {currentTrack.title}
                  </Text>
                </View>
                <Ionicons name="play-circle" size={34} color="#FF9900" />
              </View>
            )}
          </Pressable>

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Quick Access</Text>
          </View>

          <View style={styles.quickGrid}>
            {quickAccess.map((item) => (
              <Pressable
                key={item.title}
                onPress={() => router.push(item.route)}
                style={({ pressed }) => [
                  styles.quickTile,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name={item.icon} size={29} color="#FF9900" />
                <Text style={styles.quickTitle}>{item.title}</Text>
              </Pressable>
            ))}
          </View>

          <View style={[styles.sectionHeader, styles.recentHeader]}>
            <Text style={styles.sectionTitle}>Recently Played</Text>
            <Pressable
              onPress={() => router.push('/recently-played')}
              hitSlop={10}
            >
              <Text style={styles.seeAll}>
                See All <Text style={styles.orange}>›</Text>
              </Text>
            </Pressable>
          </View>

          {isLoading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator color="#FF9900" size="small" />
              <Text style={styles.loadingText}>Finding your music...</Text>
            </View>
          ) : !permissionChecked ? (
            <View style={styles.emptyRecent}>
              <ActivityIndicator color="#FF9900" />
              <Text style={styles.emptyText}>Preparing your music library...</Text>
            </View>
          ) : !hasPermission ? (
            <View style={styles.emptyRecent}>
              <Ionicons name="musical-notes-outline" size={28} color="#FF9900" />
              <Text style={styles.emptyText}>Allow access to your device audio to start listening.</Text>
              <Pressable onPress={requestMusicPermission}>
                <Text style={styles.scanText}>Allow Music Access</Text>
              </Pressable>
            </View>
          ) : recentSongs.length > 0 ? (
            recentSongs.map((song) => (
              <Pressable
                key={song.id}
                style={styles.songRow}
                onPress={() => {
                  void playTrack(song, tracks);
                  router.push('/now-playing');
                }}
              >
                <View style={styles.songArtwork}>
                  <Ionicons name="musical-note" size={21} color="#FF9900" />
                </View>

                <View style={styles.songInfo}>
                  <Text numberOfLines={1} style={styles.songTitle}>
                    {song.title}
                  </Text>
                  <Text style={styles.songSubtitle}>
                    {song.artist} · {formatDuration(song.duration)}
                  </Text>
                </View>

                <Ionicons
                  name={currentTrack?.id === song.id && isPlaying ? 'volume-high' : 'play'}
                  size={20}
                  color={currentTrack?.id === song.id ? '#FF9900' : '#CCCCCC'}
                />
              </Pressable>
            ))
          ) : (
            <View style={styles.emptyRecent}>
              <Ionicons name="time-outline" size={27} color="#FF9900" />
              <Text style={styles.emptyText}>
                {tracks.length > 0
                  ? 'Play a song and it will appear here.'
                  : 'No music found in your device library yet.'}
              </Text>
              <Pressable onPress={tracks.length > 0 ? () => router.push('/all-songs') : scanMusic}>
                <Text style={styles.scanText}>
                  {tracks.length > 0 ? 'Browse Songs' : 'Scan Again'}
                </Text>
              </Pressable>
            </View>
          )}

          <View style={{ height: 20 }} />
        </ScrollView>

        <MiniPlayer />

        <View style={styles.bottomNavigation}>
          <Pressable style={styles.navItem}>
            <Ionicons name="home" size={21} color="#FF9900" />
            <Text style={styles.navActive}>Home</Text>
          </Pressable>

          <Pressable style={styles.navItem} onPress={() => router.push('/playlists')}>
            <Ionicons name="musical-notes-outline" size={21} color="#888888" />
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

      <Modal
        visible={menuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuVisible(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setMenuVisible(false)}>
          <Pressable style={styles.drawer} onPress={() => {}}>
            <View style={styles.drawerHeader}>
              <Text style={styles.drawerTitle}>RADICAL <Text style={styles.orange}>PLAYER</Text></Text>
              <Pressable onPress={() => setMenuVisible(false)} hitSlop={12}>
                <Ionicons name="close" size={25} color="#FFFFFF" />
              </Pressable>
            </View>

            <Text style={styles.drawerCaption}>YOUR MUSIC</Text>

            {[
              { label: 'All Songs', icon: 'musical-notes-outline' as const, route: '/all-songs' as const },
              { label: 'Playlists', icon: 'list-outline' as const, route: '/playlists' as const },
              { label: 'Favourites', icon: 'heart-outline' as const, route: '/favourites' as const },
              { label: 'Settings', icon: 'settings-outline' as const, route: '/settings' as const },
            ].map((item) => (
              <Pressable
                key={item.label}
                style={styles.drawerItem}
                onPress={() => openMenuRoute(item.route)}
              >
                <Ionicons name={item.icon} size={21} color="#FF9900" />
                <Text style={styles.drawerItemText}>{item.label}</Text>
                <Ionicons name="chevron-forward" size={17} color="#777777" />
              </Pressable>
            ))}

            <View style={styles.drawerStats}>
              <Text style={styles.drawerStat}>{tracks.length} songs in library</Text>
              <Text style={styles.drawerStat}>{favorites.length} favourites</Text>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#000000' },
  screen: { flex: 1, backgroundColor: '#000000', paddingHorizontal: 16 },
  header: { height: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerButton: { width: 35, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '900', letterSpacing: -0.5 },
  orange: { color: '#FF9900' },
  scrollContent: { paddingBottom: 10 },
  hero: { height: 205, width: '100%', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: '#000000' },
  heroImage: { width: '100%', height: '100%' },
  heroNowPlaying: { position: 'absolute', bottom: 8, left: 8, right: 8, backgroundColor: 'rgba(10,10,10,0.88)', borderRadius: 10, padding: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroNowPlayingText: { flex: 1, marginRight: 10 },
  heroEyebrow: { color: '#FF9900', fontSize: 8, fontWeight: '900', letterSpacing: 1.5 },
  heroTrackTitle: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', marginTop: 3 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 13, marginBottom: 12 },
  sectionTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  seeAll: { color: '#E0E0E0', fontSize: 11, fontWeight: '600' },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 9 },
  quickTile: { width: '48.5%', height: 76, borderRadius: 12, backgroundColor: '#191919', alignItems: 'center', justifyContent: 'center', gap: 5 },
  quickTitle: { color: '#FFFFFF', fontSize: 11, fontWeight: '600' },
  pressed: { opacity: 0.75 },
  recentHeader: { marginTop: 23, marginBottom: 8 },
  songRow: { minHeight: 57, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#171717', paddingVertical: 6 },
  songArtwork: { width: 43, height: 43, borderRadius: 8, marginRight: 10, backgroundColor: '#191919', alignItems: 'center', justifyContent: 'center' },
  songInfo: { flex: 1, paddingRight: 8 },
  songTitle: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  songSubtitle: { color: '#A0A0A0', fontSize: 10, marginTop: 4 },
  loadingRow: { height: 65, flexDirection: 'row', alignItems: 'center', gap: 10 },
  loadingText: { color: '#999999', fontSize: 11 },
  emptyRecent: { alignItems: 'center', paddingVertical: 20, gap: 9 },
  emptyText: { color: '#999999', fontSize: 11, textAlign: 'center', lineHeight: 18 },
  scanText: { color: '#FF9900', fontSize: 12, fontWeight: '700' },

  bottomNavigation: { height: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', borderTopWidth: 1, borderTopColor: '#222222', marginHorizontal: -16, backgroundColor: '#050505' },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  navText: { color: '#888888', fontSize: 9 },
  navActive: { color: '#FF9900', fontSize: 9, fontWeight: '800' },
  modalBackdrop: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.72)' },
  drawer: { width: '82%', maxWidth: 330, backgroundColor: '#101010', paddingTop: 60, paddingHorizontal: 20, borderRightWidth: 1, borderRightColor: '#292929' },
  drawerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 30 },
  drawerTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '900', letterSpacing: 1 },
  drawerCaption: { color: '#777777', fontSize: 9, letterSpacing: 2, fontWeight: '800', marginBottom: 13 },
  drawerItem: { height: 55, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#242424', gap: 13 },
  drawerItemText: { flex: 1, color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  drawerStats: { marginTop: 30, gap: 8 },
  drawerStat: { color: '#888888', fontSize: 11 },
});



