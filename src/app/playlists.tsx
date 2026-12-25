import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { goBack } from '../utils/navigation';
import { MusicPlaylist, useMusic } from '../providers/MusicProvider';
import MiniPlayer from '../components/MiniPlayer';
import BottomNavigation from '../components/BottomNavigation';
import { colors, layout } from '../theme';

export default function PlaylistsScreen() {
  const {
    playlists,
    createPlaylist,
    deletePlaylist,
    getPlaylistTracks,
    playTrack,
  } = useMusic();

  const [modalVisible, setModalVisible] = useState(false);
  const [playlistName, setPlaylistName] = useState('');

  const submitPlaylist = () => {
    const name = playlistName.trim();

    if (!name) {
      Alert.alert('Name required', 'Enter a name for your playlist.');
      return;
    }

    createPlaylist(name);
    setPlaylistName('');
    setModalVisible(false);
  };

  const confirmDelete = (playlist: MusicPlaylist) => {
    Alert.alert(
      'Delete playlist?',
      `Delete "${playlist.name}"? This will not delete any music files.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deletePlaylist(playlist.id) },
      ]
    );
  };

  const openPlaylist = (playlist: MusicPlaylist) => {
    const songs = getPlaylistTracks(playlist.id);

    if (!songs.length) {
      Alert.alert(
        playlist.name,
        'This playlist is empty. You can add songs from the All Songs screen.'
      );
      return;
    }

    Alert.alert(
      playlist.name,
      `${songs.length} songs`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Play playlist',
          onPress: () => void playTrack(songs[0], songs),
        },
      ]
    );
  };

  const renderPlaylist = ({ item }: { item: MusicPlaylist }) => {
    const songCount = getPlaylistTracks(item.id).length;

    return (
      <Pressable style={styles.playlistRow} onPress={() => openPlaylist(item)}>
        <View style={styles.artwork}>
          <Ionicons name="musical-notes" size={25} color="#FF9900" />
        </View>
        <View style={styles.details}>
          <Text numberOfLines={1} style={styles.playlistName}>{item.name}</Text>
          <Text style={styles.subtitle}>
            {songCount} {songCount === 1 ? 'song' : 'songs'}
          </Text>
        </View>
        <Pressable onPress={() => confirmDelete(item)} hitSlop={12}>
          <Ionicons name="ellipsis-vertical" size={21} color="#888888" />
        </Pressable>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <Pressable onPress={() => goBack()} hitSlop={12}>
          <Ionicons name="arrow-back" size={25} color="#FFFFFF" />
        </Pressable>
        <Text style={styles.heading}>Playlists</Text>
        <Pressable onPress={() => setModalVisible(true)} hitSlop={12}>
          <Ionicons name="add" size={29} color="#FF9900" />
        </Pressable>
      </View>

      <View style={styles.intro}>
        <Text style={styles.introTitle}>Your collections</Text>
        <Text style={styles.introSubtitle}>Create playlists for every mood.</Text>
      </View>

      <Pressable style={styles.createButton} onPress={() => setModalVisible(true)}>
        <Ionicons name="add-circle-outline" size={20} color="#080808" />
        <Text style={styles.createText}>Create Playlist</Text>
      </Pressable>

      {playlists.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="albums-outline" size={53} color="#555555" />
          <Text style={styles.emptyTitle}>No playlists yet</Text>
          <Text style={styles.emptySubtitle}>Your playlists will appear here after you create one.</Text>
        </View>
      ) : (
        <FlatList
          data={playlists}
          keyExtractor={(item) => item.id}
          renderItem={renderPlaylist}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
        />
      )}

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Create playlist</Text>
            <Text style={styles.modalSubtitle}>Give your new playlist a name.</Text>
            <TextInput
              value={playlistName}
              onChangeText={setPlaylistName}
              placeholder="Playlist name"
              placeholderTextColor="#666666"
              autoFocus
              maxLength={40}
              style={styles.input}
              returnKeyType="done"
              onSubmitEditing={submitPlaylist}
            />
            <View style={styles.modalActions}>
              <Pressable onPress={() => setModalVisible(false)} style={styles.cancelButton}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable onPress={submitPlaylist} style={styles.saveButton}>
                <Text style={styles.saveText}>Create</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <MiniPlayer />
      <BottomNavigation activeTab="playlists" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { height: 62, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { color: '#FFFFFF', fontSize: 21, fontWeight: '900' },
  intro: { paddingHorizontal: 23, marginTop: 17 },
  introTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '900' },
  introSubtitle: { color: '#888888', fontSize: 12, marginTop: 6 },
  createButton: { height: 49, marginHorizontal: 22, marginTop: 20, borderRadius: 3, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  createText: { color: '#080808', fontWeight: '900', fontSize: 13 },
  list: { paddingHorizontal: 20, paddingTop: 15, paddingBottom: 95 },
  playlistRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#191919' },
  artwork: { width: 57, height: 57, borderRadius: layout.radiusSmall, backgroundColor: '#171717', alignItems: 'center', justifyContent: 'center' },
  details: { flex: 1, marginLeft: 14 },
  playlistName: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  subtitle: { color: '#888888', fontSize: 11, marginTop: 5 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 35 },
  emptyTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '900', marginTop: 17 },
  emptySubtitle: { color: '#888888', fontSize: 12, lineHeight: 19, textAlign: 'center', marginTop: 8 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.78)', alignItems: 'center', justifyContent: 'center', padding: 25 },
  modalCard: { width: '100%', backgroundColor: colors.backgroundElevated, borderRadius: layout.radius, padding: 22, borderWidth: 1, borderColor: colors.border },
  modalTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '900' },
  modalSubtitle: { color: '#888888', fontSize: 12, marginTop: 7 },
  input: { height: 49, borderWidth: 1, borderColor: '#373737', borderRadius: layout.radiusSmall, color: '#FFFFFF', paddingHorizontal: 13, marginTop: 20, fontSize: 14 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 22 },
  cancelButton: { paddingHorizontal: 17, paddingVertical: 12 },
  cancelText: { color: '#AAAAAA', fontWeight: '700' },
  saveButton: { backgroundColor: colors.accent, borderRadius: 3, paddingHorizontal: 22, paddingVertical: 12 },
  saveText: { color: '#080808', fontWeight: '900' },
});



