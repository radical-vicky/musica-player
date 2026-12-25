import { Ionicons } from "@expo/vector-icons";
import Slider from "@react-native-community/slider";
import { router } from "expo-router";
import { useCallback, useEffect } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import BottomNavigation from "../components/BottomNavigation";
import { useMusic } from "../providers/MusicProvider";
import { goBack } from "../utils/navigation";
import { colors, layout } from "../theme";

const formatTime = (seconds: number) => {
  const safeSeconds = Math.max(0, Math.floor(seconds || 0));
  const minutes = Math.floor(safeSeconds / 60);
  const remaining = safeSeconds % 60;

  return `${minutes}:${String(remaining).padStart(2, "0")}`;
};

const HEADPHONES_ART = require("../../assets/images/headphones.png");

export default function NowPlayingScreen() {
  const { width, height } = useWindowDimensions();

  const {
    currentTrack,
    isPlaying,
    isLoading,
    currentTime,
    duration,
    shuffle,
    repeat,
    favorites,
    togglePlayback,
    playNext,
    playPrevious,
    seekTo,
    toggleShuffle,
    cycleRepeat,
    toggleFavorite,
  } = useMusic();

  const handleBack = useCallback(() => {
    goBack("/home");
  }, []);

  const handleOpenQueue = useCallback(() => {
    router.push("/queue");
  }, []);

  const handleOpenEqualizer = useCallback(() => {
    router.push("/equalizer");
  }, []);

  useEffect(() => {
    // Warm the two destinations while the user listens so the first tap is fast.
    router.prefetch("/queue");
    router.prefetch("/equalizer");
  }, []);

  const handleBrowse = useCallback(() => {
    router.push("/all-songs");
  }, []);

  const artworkSize = Math.min(
    Math.max(width - 56, 220),
    Math.max(height * 0.42, 220),
    360,
  );

  if (!currentTrack) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
        <StatusBar barStyle="light-content" />

        <View style={styles.empty}>
          <Pressable
            onPress={handleBack}
            style={styles.backButton}
            hitSlop={12}
            unstable_pressDelay={0}
          >
            <Ionicons name="arrow-back" size={25} color="#FFFFFF" />
          </Pressable>

          <Ionicons name="musical-notes-outline" size={55} color="#FF9900" />

          <Text style={styles.emptyTitle}>Nothing playing</Text>

          <Text style={styles.emptySubtitle}>
            Choose a song from your music library to start listening.
          </Text>

          <Pressable
            onPress={handleBrowse}
            style={styles.browseButton}
            unstable_pressDelay={0}
          >
            <Text style={styles.browseText}>Browse Music</Text>
          </Pressable>
        </View>
        <BottomNavigation />
      </SafeAreaView>
    );
  }

  const favorite = favorites.includes(currentTrack.id);
  const progressDuration = duration > 0 ? duration : currentTrack.duration;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <StatusBar barStyle="light-content" />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
        keyboardShouldPersistTaps="always"
      >
        <View style={styles.header}>
          <Pressable
            onPress={handleBack}
            hitSlop={12}
            style={styles.headerButton}
            unstable_pressDelay={0}
          >
            <Ionicons name="chevron-down" size={28} color="#FFFFFF" />
          </Pressable>

          <View style={styles.headerCenter} pointerEvents="none">
            <Text style={styles.headerEyebrow}>NOW PLAYING</Text>
            <Text style={styles.headerLabel}>RADICAL PLAYER</Text>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              onPress={handleOpenQueue}
              hitSlop={12}
              style={({ pressed }) => [
                styles.headerButton,
                pressed && styles.headerButtonPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Open Up Next queue"
              unstable_pressDelay={0}
            >
              <Ionicons name="list-outline" size={23} color="#FFFFFF" />
            </Pressable>

            <Pressable
              onPress={handleOpenEqualizer}
              hitSlop={12}
              style={({ pressed }) => [
                styles.headerButton,
                styles.eqButton,
                pressed && styles.headerButtonPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Open equalizer"
              unstable_pressDelay={0}
            >
              <Ionicons name="pulse-outline" size={24} color="#FF9900" />
            </Pressable>
          </View>
        </View>

        <View style={styles.artworkStage}>
          <View
            style={[
              styles.artwork,
              {
                width: artworkSize,
                height: artworkSize,
              },
            ]}
          >
            <Image
              source={HEADPHONES_ART}
              style={styles.artworkImage}
              resizeMode="contain"
              fadeDuration={0}
            />
          </View>
        </View>

        <View style={styles.trackDetails}>
          <View style={styles.trackText}>
            <Text numberOfLines={1} style={styles.trackTitle}>
              {currentTrack.title}
            </Text>

            <Text numberOfLines={1} style={styles.trackArtist}>
              {currentTrack.artist || "Unknown Artist"}
            </Text>
          </View>

          <Pressable
            onPress={() => toggleFavorite(currentTrack.id)}
            hitSlop={12}
            style={styles.favoriteButton}
            accessibilityRole="button"
            accessibilityLabel={
              favorite ? "Remove from favourites" : "Add to favourites"
            }
            unstable_pressDelay={0}
          >
            <Ionicons
              name={favorite ? "heart" : "heart-outline"}
              size={26}
              color={favorite ? "#FF9900" : "#999999"}
            />
          </Pressable>
        </View>

        <View style={styles.progressSection}>
          <Slider
            style={styles.slider}
            minimumValue={0}
            maximumValue={Math.max(progressDuration, 1)}
            value={Math.min(currentTime, progressDuration || 0)}
            onSlidingComplete={seekTo}
            minimumTrackTintColor="#FF9900"
            maximumTrackTintColor="#393939"
            thumbTintColor="#FF9900"
          />

          <View style={styles.timeRow}>
            <Text style={styles.timeText}>{formatTime(currentTime)}</Text>
            <Text style={styles.timeText}>{formatTime(progressDuration)}</Text>
          </View>
        </View>

        <View style={styles.controls}>
          <Pressable
            onPress={toggleShuffle}
            hitSlop={12}
            style={styles.sideControl}
            accessibilityRole="button"
            accessibilityLabel="Toggle shuffle"
            unstable_pressDelay={0}
          >
            <Ionicons
              name="shuffle"
              size={23}
              color={shuffle ? "#FF9900" : "#888888"}
            />
          </Pressable>

          <Pressable
            onPress={playPrevious}
            hitSlop={12}
            style={styles.skipControl}
            accessibilityRole="button"
            accessibilityLabel="Previous track"
            unstable_pressDelay={0}
          >
            <Ionicons name="play-skip-back" size={29} color="#FFFFFF" />
          </Pressable>

          <Pressable
            onPress={togglePlayback}
            style={styles.playButton}
            accessibilityRole="button"
            accessibilityLabel={isLoading ? "Loading track" : isPlaying ? "Pause" : "Play"}
            accessibilityState={{ busy: isLoading }}
            unstable_pressDelay={0}
          >
            <Ionicons
              name={isLoading ? "ellipse" : isPlaying ? "pause" : "play"}
              size={33}
              color="#080808"
            />
          </Pressable>

          <Pressable
            onPress={playNext}
            hitSlop={12}
            style={styles.skipControl}
            accessibilityRole="button"
            accessibilityLabel="Next track"
            unstable_pressDelay={0}
          >
            <Ionicons name="play-skip-forward" size={29} color="#FFFFFF" />
          </Pressable>

          <Pressable
            onPress={cycleRepeat}
            hitSlop={12}
            style={styles.sideControl}
            accessibilityRole="button"
            accessibilityLabel={`Repeat ${repeat}`}
            unstable_pressDelay={0}
          >
            <Ionicons
              name="repeat"
              size={23}
              color={repeat === "off" ? "#888888" : "#FF9900"}
            />

            {repeat === "one" && <Text style={styles.repeatOne}>1</Text>}
          </Pressable>
        </View>

        <View style={styles.bottomInfo}>
          <Ionicons name="phone-portrait-outline" size={15} color="#666666" />
          <Text style={styles.bottomInfoText}>Playing from your device</Text>
        </View>
      </ScrollView>
      <BottomNavigation />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingBottom: 12,
  },
  header: {
    height: 58,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  headerButton: {
    width: 38,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerButtonPressed: {
    opacity: 0.55,
    backgroundColor: colors.accentSoft,
    borderRadius: layout.radiusSmall,
  },
  eqButton: {
    marginLeft: 4,
  },
  headerCenter: {
    alignItems: "center",
  },
  headerEyebrow: {
    color: colors.accent,
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 2,
  },
  headerLabel: {
    color: colors.text,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.5,
    marginTop: 4,
  },
  artworkStage: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
  },
  artwork: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#050505",
  },
  artworkImage: {
    width: "100%",
    height: "100%",
  },
  trackDetails: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
  },
  trackText: {
    flex: 1,
    marginRight: 15,
  },
  trackTitle: {
    color: "#FFFFFF",
    fontSize: 21,
    fontWeight: "900",
  },
  trackArtist: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 7,
  },
  favoriteButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  progressSection: {
    marginTop: 20,
  },
  slider: {
    width: "100%",
    height: 34,
    marginHorizontal: 0,
  },
  timeRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 1,
  },
  timeText: {
    color: "#888888",
    fontSize: 10,
    fontVariant: ["tabular-nums"],
  },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 24,
    marginBottom: 13,
  },
  sideControl: {
    width: 34,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  skipControl: {
    width: 42,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  playButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  repeatOne: {
    position: "absolute",
    color: "#FF9900",
    fontSize: 8,
    fontWeight: "900",
    top: 22,
    right: 7,
  },
  bottomInfo: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 12,
  },
  bottomInfoText: {
    color: "#666666",
    fontSize: 10,
  },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 30,
    backgroundColor: "#050505",
  },
  backButton: {
    position: "absolute",
    top: 15,
    left: 20,
  },
  emptyTitle: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "900",
    marginTop: 18,
  },
  emptySubtitle: {
    color: "#888888",
    fontSize: 12,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 9,
  },
  browseButton: {
    backgroundColor: "#FF9900",
     borderRadius: layout.radius,
    paddingHorizontal: 25,
    paddingVertical: 13,
    marginTop: 22,
  },
  browseText: {
    color: "#080808",
    fontSize: 13,
    fontWeight: "900",
  },
});
