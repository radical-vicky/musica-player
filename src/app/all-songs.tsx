import { Ionicons } from "@expo/vector-icons";
import { useCallback, useMemo, useState } from "react";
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
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import BottomNavigation from "../components/BottomNavigation";
import MiniPlayer from "../components/MiniPlayer";
import { MusicTrack, useMusic } from "../providers/MusicProvider";
import { colors, layout } from "../theme";
import { goBack } from "../utils/navigation";

type SortOption =
  | "recent"
  | "title-asc"
  | "title-desc"
  | "artist"
  | "shortest"
  | "longest";

type FilterOption = "all" | "favorites";

const sortOptions: { label: string; value: SortOption }[] = [
  { label: "Recently Added", value: "recent" },
  { label: "Title A–Z", value: "title-asc" },
  { label: "Title Z–A", value: "title-desc" },
  { label: "Artist", value: "artist" },
  { label: "Shortest", value: "shortest" },
  { label: "Longest", value: "longest" },
];

const formatDuration = (seconds: number) => {
  const safeSeconds = Math.max(0, Math.floor(seconds || 0));
  const minutes = Math.floor(safeSeconds / 60);
  const remaining = safeSeconds % 60;
  return `${minutes}:${String(remaining).padStart(2, "0")}`;
};

const ROW_HEIGHT = 86;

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
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("recent");
  const [filterBy, setFilterBy] = useState<FilterOption>("all");

  const filteredSongs = useMemo(() => {
    const query = search.trim().toLowerCase();

    let result = tracks.filter((song) => {
      const matchesSearch =
        !query ||
        `${song.title} ${song.artist} ${song.album} ${song.filename}`
          .toLowerCase()
          .includes(query);

      const matchesFilter = filterBy === "all" || favorites.includes(song.id);

      return matchesSearch && matchesFilter;
    });

    if (sortBy !== "recent") {
      result = [...result];

      switch (sortBy) {
        case "title-asc":
          result.sort((a, b) =>
            a.title.localeCompare(b.title, undefined, {
              sensitivity: "base",
              numeric: true,
            }),
          );
          break;

        case "title-desc":
          result.sort((a, b) =>
            b.title.localeCompare(a.title, undefined, {
              sensitivity: "base",
              numeric: true,
            }),
          );
          break;

        case "artist":
          result.sort((a, b) =>
            (a.artist || "Unknown Artist").localeCompare(
              b.artist || "Unknown Artist",
              undefined,
              { sensitivity: "base", numeric: true },
            ),
          );
          break;

        case "shortest":
          result.sort((a, b) => a.duration - b.duration);
          break;

        case "longest":
          result.sort((a, b) => b.duration - a.duration);
          break;
      }
    }

    return result;
  }, [tracks, search, favorites, filterBy, sortBy]);

  const renderSong = useCallback(
    ({ item, index }: { item: MusicTrack; index: number }) => {
      const active = currentTrack?.id === item.id;
      const favorite = favorites.includes(item.id);

      return (
        <Pressable
          style={[styles.songRow, active && styles.songRowActive]}
          onPress={() => {
            void playTrack(item, filteredSongs);
          }}
          unstable_pressDelay={0}
          accessibilityRole="button"
          accessibilityLabel={`${item.title} by ${item.artist || "Unknown Artist"}`}
        >
          <View style={styles.artwork}>
            <Ionicons
              name="musical-note"
              size={23}
              color={
                active ? "#FF9900" : index % 2 === 0 ? "#FF9900" : "#C5C5C5"
              }
            />
          </View>

          <View style={styles.songInfo}>
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={[styles.songTitle, active && styles.activeTitle]}
            >
              {item.title}
            </Text>
            <Text numberOfLines={1} style={styles.songSubtitle}>
              {item.artist || "Unknown Artist"} ·{" "}
              {formatDuration(item.duration)}
            </Text>
          </View>

          <Pressable
            hitSlop={10}
            onPress={(event) => {
              event.stopPropagation();
              toggleFavorite(item.id);
            }}
            style={styles.actionButton}
            accessibilityRole="button"
            accessibilityLabel={
              favorite ? "Remove from favourites" : "Add to favourites"
            }
            unstable_pressDelay={0}
          >
            <Ionicons
              name={favorite ? "heart" : "heart-outline"}
              size={19}
              color={favorite ? "#FF9900" : "#888888"}
            />
          </Pressable>

          <Pressable
            hitSlop={10}
            onPress={(event) => {
              event.stopPropagation();
              if (active) togglePlayback();
              else void playTrack(item, filteredSongs);
            }}
            style={styles.actionButton}
            accessibilityRole="button"
            accessibilityLabel={
              active && isPlaying ? "Pause song" : "Play song"
            }
            unstable_pressDelay={0}
          >
            <Ionicons
              name={active && isPlaying ? "pause" : "play"}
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
    ],
  );

  const keyExtractor = useCallback(
    (item: MusicTrack, index: number) => `${item.id}:${index}`,
    [],
  );

  const getItemLayout = useCallback(
    (_data: ArrayLike<MusicTrack> | null | undefined, index: number) => ({
      length: ROW_HEIGHT,
      offset: ROW_HEIGHT * index,
      index,
    }),
    [],
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={["bottom"]}>
      <StatusBar barStyle="light-content" />

      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable
            onPress={() => goBack()}
            hitSlop={12}
            style={styles.backButton}
            unstable_pressDelay={0}
          >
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
              setSearch("");
            }}
            hitSlop={12}
            style={styles.searchButton}
            unstable_pressDelay={0}
          >
            <Ionicons
              name={searchVisible ? "close" : "search-outline"}
              size={23}
              color="#FFFFFF"
            />
          </Pressable>
        </View>

        <View style={styles.libraryInfo}>
          <Text style={styles.libraryLabel}>YOUR MUSIC COLLECTION</Text>
          <Text style={styles.songCount}>
            {isLoading
              ? "Scanning music..."
              : `${filteredSongs.length} of ${tracks.length} songs`}
          </Text>
        </View>

        <View style={styles.filterSection}>
          <View style={styles.filterHeading}>
            <Text style={styles.controlLabel}>FILTER</Text>
            <Text style={styles.controlHint}>Choose your collection</Text>
          </View>

          <View style={styles.filterButtons}>
            <Pressable
              onPress={() => setFilterBy("all")}
              accessibilityRole="button"
              accessibilityState={{ selected: filterBy === "all" }}
              style={[
                styles.filterButton,
                filterBy === "all" && styles.filterButtonActive,
              ]}
              unstable_pressDelay={0}
            >
              <Ionicons
                name="musical-notes-outline"
                size={15}
                color={filterBy === "all" ? "#080808" : "#999999"}
              />
              <Text
                style={[
                  styles.filterText,
                  filterBy === "all" && styles.filterTextActive,
                ]}
              >
                All Songs
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setFilterBy("favorites")}
              accessibilityRole="button"
              accessibilityState={{ selected: filterBy === "favorites" }}
              style={[
                styles.filterButton,
                filterBy === "favorites" && styles.filterButtonActive,
              ]}
              unstable_pressDelay={0}
            >
              <Ionicons
                name="heart"
                size={15}
                color={filterBy === "favorites" ? "#080808" : "#999999"}
              />
              <Text
                style={[
                  styles.filterText,
                  filterBy === "favorites" && styles.filterTextActive,
                ]}
              >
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
            bounces={false}
            overScrollMode="never"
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
                  unstable_pressDelay={0}
                >
                  {active && (
                    <Ionicons
                      name="checkmark-circle"
                      size={14}
                      color="#080808"
                    />
                  )}
                  <Text
                    style={[
                      styles.sortChipText,
                      active && styles.sortChipTextActive,
                    ]}
                  >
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
            <Pressable
              onPress={requestMusicPermission}
              style={styles.rescanButton}
              unstable_pressDelay={0}
            >
              <Text style={styles.rescanText}>Allow Music Access</Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            data={filteredSongs}
            style={styles.songList}
            keyExtractor={keyExtractor}
            renderItem={renderSong}
            getItemLayout={getItemLayout}
            removeClippedSubviews={false}
            initialNumToRender={12}
            maxToRenderPerBatch={12}
            windowSize={7}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={
              filteredSongs.length === 0 ? styles.emptyList : styles.listContent
            }
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Ionicons
                  name={
                    filterBy === "favorites"
                      ? "heart-outline"
                      : "musical-notes-outline"
                  }
                  size={48}
                  color="#FF9900"
                />
                <Text style={styles.emptyTitle}>
                  {tracks.length === 0
                    ? "No music found"
                    : filterBy === "favorites" && favorites.length === 0
                      ? "No favourites yet"
                      : "No songs found"}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {tracks.length === 0
                    ? "Add audio files to your device and scan again."
                    : filterBy === "favorites" && favorites.length === 0
                      ? "Tap the heart beside a song to add it to your favourites."
                      : "Try another search or change your filters."}
                </Text>

                {tracks.length === 0 && (
                  <Pressable
                    onPress={scanMusic}
                    style={styles.rescanButton}
                    unstable_pressDelay={0}
                  >
                    <Text style={styles.rescanText}>Scan Again</Text>
                  </Pressable>
                )}
              </View>
            }
          />
        )}

        <MiniPlayer />

        <BottomNavigation activeTab="songs" />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: layout.screenPadding,
  },
  header: { height: 58, flexDirection: "row", alignItems: "center" },
  backButton: { width: 39, alignItems: "flex-start", justifyContent: "center" },
  headerTitle: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800",
    marginLeft: 5,
  },
  headerSearch: { flex: 1, color: "#FFFFFF", fontSize: 14, marginLeft: 5 },
  searchButton: { width: 37, alignItems: "flex-end", justifyContent: "center" },
  libraryInfo: { paddingTop: 10, paddingBottom: 13 },
  libraryLabel: {
    color: "#777777",
    fontSize: 9,
    letterSpacing: 1.8,
    fontWeight: "800",
  },
  songCount: { color: "#AFAFAF", fontSize: 12, marginTop: 5 },
  filterSection: { paddingBottom: 13 },
  filterHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 9,
  },
  controlLabel: {
    color: "#888888",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
  controlHint: { color: "#555555", fontSize: 9 },
  filterButtons: { flexDirection: "row", gap: 9 },
  filterButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    minHeight: 35,
    paddingHorizontal: 14,
    borderRadius: layout.radius,
    borderWidth: 1,
    borderColor: "#292929",
    backgroundColor: "#101010",
  },
  filterButtonActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  filterText: { color: "#AAAAAA", fontSize: 10, fontWeight: "700" },
  filterTextActive: { color: "#080808" },
  sortSection: { paddingBottom: 12 },
  sortHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 9,
  },
  activeSort: { color: "#FF9900", fontSize: 10, fontWeight: "800" },
  sortOptions: { gap: 8, paddingRight: 5 },
  sortChip: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: layout.radius,
    borderWidth: 1,
    borderColor: "#292929",
    backgroundColor: "#101010",
  },
  sortChipActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  sortChipText: { color: "#999999", fontSize: 9, fontWeight: "700" },
  sortChipTextActive: { color: "#080808", fontWeight: "900" },
  listContent: { paddingBottom: 15 },
  songList: { flex: 1 },
  songRow: {
    height: ROW_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#202020",
    paddingHorizontal: 5,
    paddingVertical: 10,
  },
  songRowActive: {
    backgroundColor: "rgba(255,153,0,0.055)",
    borderBottomColor: "rgba(255,153,0,0.22)",
  },
  artwork: {
    width: 49,
    height: 49,
    borderRadius: layout.radiusSmall,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  songInfo: {
    flex: 1,
    flexBasis: 0,
    width: 0,
    minWidth: 0,
    paddingRight: 8,
    justifyContent: "center",
    overflow: "hidden",
  },
  songTitle: {
    color: "#FFFFFF",
    fontSize: 13,
    lineHeight: 18,
    includeFontPadding: false,
    fontWeight: "700",
    flexShrink: 1,
  },
  activeTitle: { color: "#FF9900" },
  songSubtitle: {
    color: "#929292",
    fontSize: 10,
    lineHeight: 15,
    includeFontPadding: false,
    marginTop: 5,
  },
  actionButton: {
    width: 39,
    height: 50,
    alignItems: "center",
    justifyContent: "center",
  },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 25,
  },
  stateText: { color: "#999999", fontSize: 13, marginTop: 14 },
  emptyList: { flexGrow: 1, justifyContent: "center" },
  emptyState: {
    alignItems: "center",
    paddingHorizontal: 25,
    paddingVertical: 35,
  },
  emptyTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800",
    marginTop: 18,
    textAlign: "center",
  },
  emptySubtitle: {
    color: "#888888",
    fontSize: 12,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 9,
  },
  rescanButton: {
    backgroundColor: colors.accent,
    borderRadius: layout.radius,
    paddingHorizontal: 25,
    paddingVertical: 12,
    marginTop: 20,
  },
  rescanText: { color: "#080808", fontSize: 13, fontWeight: "900" },
});

