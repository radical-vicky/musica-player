import React, { useCallback } from 'react';
import {
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { goBack } from '../utils/navigation';
import { useMusic } from '../providers/MusicProvider';
import BottomNavigation from '../components/BottomNavigation';
import { colors, layout } from '../theme';

const formatDuration = (seconds: number) => {
  const safeSeconds = Math.max(0, Math.floor(seconds || 0));
  const minutes = Math.floor(safeSeconds / 60);
  const remaining = safeSeconds % 60;

  return `${minutes}:${String(remaining).padStart(2, '0')}`;
};

export default function QueueScreen() {
  const {
    queue,
    currentTrack,
    playTrack,
    shuffle,
    repeat,
  } = useMusic();

  const handleBack = useCallback(() => {
    goBack('/home');
  }, []);

  // The active queue includes the current track.
  // Unique track IDs keep duplicate songs as separate queue entries.
  const currentIndex = currentTrack
    ? queue.findIndex(track => track.id === currentTrack.id)
    : -1;

  const upcomingTracks =
    currentIndex >= 0
      ? queue.slice(currentIndex + 1)
      : queue;

  const handleSelectTrack = useCallback(
    (track: (typeof queue)[number]) => {
      void playTrack(track);
    },
    [playTrack]
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <Pressable
          onPress={handleBack}
          hitSlop={12}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          unstable_pressDelay={0}
        >
          <Ionicons name="chevron-back" size={27} color="#FFFFFF" />
        </Pressable>

        <View style={styles.headerTitle} pointerEvents="none">
          <Text style={styles.eyebrow}>RADICAL PLAYER</Text>
          <Text style={styles.title}>Up Next</Text>
        </View>

        <View style={styles.headerRight}>
          <Text style={styles.count}>{upcomingTracks.length}</Text>
          <Text style={styles.countLabel}>LEFT</Text>
        </View>
      </View>

      {currentTrack && (
        <View style={styles.currentSection}>
          <Text style={styles.sectionLabel}>NOW PLAYING</Text>

          <View style={styles.currentCard}>
            <View style={styles.currentIcon}>
              <Ionicons
                name="musical-notes"
                size={22}
                color="#FF9900"
              />
            </View>

            <View style={styles.trackInfo}>
              <Text numberOfLines={1} style={styles.currentTitle}>
                {currentTrack.title}
              </Text>

              <Text numberOfLines={1} style={styles.currentArtist}>
                {currentTrack.artist || 'Unknown Artist'}
              </Text>
            </View>

            <Ionicons
              name="volume-high"
              size={20}
              color="#FF9900"
            />
          </View>
        </View>
      )}

      <View style={styles.queueHeading}>
        <View>
          <Text style={styles.sectionLabel}>COMING UP</Text>
          <Text style={styles.queueSubtitle}>
            Songs in playback order
          </Text>
        </View>

        <View style={styles.modeIndicators}>
          {shuffle && (
            <View style={styles.modeItem}>
              <Ionicons name="shuffle" size={15} color="#FF9900" />
            </View>
          )}

          {repeat !== 'off' && (
            <View style={styles.modeItem}>
              <Ionicons name="repeat" size={15} color="#FF9900" />
              {repeat === 'one' && (
                <Text style={styles.repeatOne}>1</Text>
              )}
            </View>
          )}
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
      >
        {upcomingTracks.length > 0 ? (
          upcomingTracks.map((track, index) => (
            <Pressable
              key={track.id}
              onPress={() => handleSelectTrack(track)}
              style={({ pressed }) => [
                styles.trackRow,
                pressed && styles.trackRowPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Play ${track.title}`}
              unstable_pressDelay={0}
            >
              <Text style={styles.trackNumber}>
                {String(index + 1).padStart(2, '0')}
              </Text>

              <View style={styles.songIcon}>
                <Ionicons
                  name="musical-note"
                  size={18}
                  color="#999999"
                />
              </View>

              <View style={styles.trackInfo}>
                <Text numberOfLines={1} style={styles.trackTitle}>
                  {track.title}
                </Text>

                <Text numberOfLines={1} style={styles.trackArtist}>
                  {track.artist || 'Unknown Artist'}
                </Text>
              </View>

              <Text style={styles.duration}>
                {formatDuration(track.duration)}
              </Text>

              <Ionicons
                name="play"
                size={17}
                color="#FF9900"
                style={styles.playIcon}
              />
            </Pressable>
          ))
        ) : (
          <View style={styles.emptyQueue}>
            <Ionicons
              name="checkmark-circle-outline"
              size={42}
              color="#FF9900"
            />

            <Text style={styles.emptyTitle}>
              You{"'"}re at the end
            </Text>

            <Text style={styles.emptySubtitle}>
              There are no more songs after the current track.
            </Text>

            {repeat === 'all' && (
              <Text style={styles.repeatMessage}>
                Repeat All is on. Playback will return to the beginning
                when the queue finishes.
              </Text>
            )}
          </View>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Ionicons
          name="information-circle-outline"
          size={15}
          color="#666666"
        />
        <Text style={styles.footerText}>
          Select a song to play it next.
        </Text>
      </View>
    
      <BottomNavigation activeTab="songs" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    height: 68,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.backgroundElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: {
    width: 40,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    marginLeft: 12,
  },
  eyebrow: {
    color: '#FF9900',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 2,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '900',
    marginTop: 3,
  },
  headerRight: {
    alignItems: 'center',
    minWidth: 38,
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: layout.radiusSmall,
  },
  count: {
    color: '#FF9900',
    fontSize: 18,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  countLabel: {
    color: '#777777',
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 1,
  },
  currentSection: {
    paddingHorizontal: 18,
    paddingTop: 18,
  },
  sectionLabel: {
    color: '#FF9900',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.8,
  },
  currentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.glassStrong,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 3,
    borderLeftColor: colors.accent,
    borderRadius: layout.radius,
    padding: 13,
    marginTop: 12,
  },
  currentIcon: {
    width: 43,
    height: 43,
    borderRadius: layout.radiusSmall,
    backgroundColor: '#21180D',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  trackInfo: {
    flex: 1,
    minWidth: 0,
  },
  currentTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  currentArtist: {
    color: '#888888',
    fontSize: 11,
    marginTop: 5,
  },
  queueHeading: {
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  queueSubtitle: {
    color: '#777777',
    fontSize: 10,
    marginTop: 5,
  },
  modeIndicators: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modeItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  repeatOne: {
    color: '#FF9900',
    fontSize: 8,
    fontWeight: '900',
    marginLeft: -5,
    marginTop: 7,
  },
  scrollView: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 18,
    paddingBottom: 20,
  },
  trackRow: {
    minHeight: 69,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#171717',
    paddingVertical: 10,
  },
  trackRowPressed: {
    backgroundColor: colors.accentSoft,
    borderLeftWidth: 2,
    borderLeftColor: colors.accent,
  },
  trackNumber: {
    width: 27,
    color: '#666666',
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  songIcon: {
    width: 39,
    height: 39,
    borderRadius: layout.radiusSmall,
    backgroundColor: colors.glassStrong,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  trackTitle: {
    color: '#EEEEEE',
    fontSize: 12,
    fontWeight: '800',
  },
  trackArtist: {
    color: '#777777',
    fontSize: 10,
    marginTop: 5,
  },
  duration: {
    color: '#777777',
    fontSize: 10,
    fontVariant: ['tabular-nums'],
    marginLeft: 8,
  },
  playIcon: {
    marginLeft: 12,
    marginRight: 3,
  },
  emptyQueue: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 35,
    paddingTop: 75,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '900',
    marginTop: 16,
  },
  emptySubtitle: {
    color: '#888888',
    fontSize: 11,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 8,
  },
  repeatMessage: {
    color: '#FF9900',
    fontSize: 10,
    lineHeight: 17,
    textAlign: 'center',
    marginTop: 14,
  },
  footer: {
    minHeight: 45,
    borderTopWidth: 1,
    borderTopColor: '#171717',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 15,
    backgroundColor: colors.backgroundElevated,
  },
  footerText: {
    color: '#666666',
    fontSize: 10,
  },
});

