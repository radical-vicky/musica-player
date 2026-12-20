import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as MediaLibrary from 'expo-media-library/legacy';

import { AudioEngine } from '../audio/AudioEngine';
import type { AudioEngineHandle } from '../audio/AudioEngine.native';

import { useEqualizer } from './EqualizerProvider';

export type MusicTrack = {
  id: string;
  uri: string;
  filename: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  creationTime: number;
};

export type MusicPlaylist = {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
};

type MusicContextValue = {
  tracks: MusicTrack[];
  queue: MusicTrack[];
  currentTrack: MusicTrack | null;
  isPlaying: boolean;
  isLoading: boolean;
  hasPermission: boolean;
  permissionChecked: boolean;
  currentTime: number;
  duration: number;
  favorites: string[];
  recentlyPlayed: string[];
  playlists: MusicPlaylist[];
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  scanMusic: () => Promise<void>;
  requestMusicPermission: () => Promise<void>;
  playTrack: (track: MusicTrack, list?: MusicTrack[]) => Promise<void>;
  togglePlayback: () => void;
  playNext: () => void;
  playPrevious: () => void;
  seekTo: (seconds: number) => void;
  toggleFavorite: (trackId: string) => void;
  isFavorite: (trackId: string) => boolean;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  createPlaylist: (name: string) => void;
  deletePlaylist: (playlistId: string) => void;
  addTrackToPlaylist: (playlistId: string, trackId: string) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  getPlaylistTracks: (playlistId: string) => MusicTrack[];
};

const FAVORITES_KEY = 'radical-player-favorites-v1';
const RECENT_KEY = 'radical-player-recent-v1';
const PLAYLISTS_KEY = 'radical-player-playlists-v1';

const MusicContext = createContext<MusicContextValue | undefined>(undefined);

function titleFromFilename(filename: string) {
  return filename
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim() || 'Unknown track';
}

export function MusicProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const equalizer = useEqualizer();
  const engineRef = useRef<AudioEngineHandle | null>(null);

  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [queue, setQueue] = useState<MusicTrack[]>([]);
  const [currentTrack, setCurrentTrack] = useState<MusicTrack | null>(null);

  const [hasPermission, setHasPermission] = useState(false);
  const [permissionChecked, setPermissionChecked] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  const [favorites, setFavorites] = useState<string[]>([]);
  const [recentlyPlayed, setRecentlyPlayed] = useState<string[]>([]);
  const [playlists, setPlaylists] = useState<MusicPlaylist[]>([]);

  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<'off' | 'all' | 'one'>('off');

  const transitionLock = useRef(false);
  const finishArmed = useRef(false);

  const persistPlaylists = useCallback((updated: MusicPlaylist[]) => {
    setPlaylists(updated);

    AsyncStorage.setItem(
      PLAYLISTS_KEY,
      JSON.stringify(updated)
    ).catch(() => {
      Alert.alert('Storage error', 'Your playlists could not be saved.');
    });
  }, []);

  const scanMusic = useCallback(async () => {
    setIsLoading(true);

    try {
      const permission = await MediaLibrary.getPermissionsAsync(
        false,
        ['audio']
      );

      if (!permission.granted) {
        setHasPermission(false);
        setPermissionChecked(true);
        return;
      }

      setHasPermission(true);
      setPermissionChecked(true);

      const result = await MediaLibrary.getAssetsAsync({
        mediaType: MediaLibrary.MediaType.audio,
        first: 1000,
        sortBy: [MediaLibrary.SortBy.modificationTime],
      });

      const mappedTracks: MusicTrack[] = result.assets.map((asset) => ({
        id: asset.id,
        uri: asset.uri,
        filename: asset.filename,
        title: titleFromFilename(asset.filename),
        artist: 'Unknown artist',
        album: 'Unknown album',
        duration: asset.duration || 0,
        creationTime: asset.creationTime || 0,
      }));

      setTracks(mappedTracks);
    } catch (error) {
      console.warn('Unable to scan music library:', error);

      Alert.alert(
        'Music library unavailable',
        'Radical Player could not read music files on this device. Check media permission and try again.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  const requestMusicPermission = useCallback(async () => {
    try {
      const permission = await MediaLibrary.requestPermissionsAsync(
        false,
        ['audio']
      );

      setHasPermission(permission.granted);
      setPermissionChecked(true);

      if (permission.granted) {
        await scanMusic();
      } else {
        Alert.alert(
          'Permission required',
          'Allow Radical Player to access audio files so it can build your music library.'
        );
      }
    } catch (error) {
      console.warn('Permission request failed:', error);

      Alert.alert(
        'Permission error',
        'Unable to request music library access.'
      );
    }
  }, [scanMusic]);

  useEffect(() => {
    let mounted = true;

    async function initialize() {
      try {
        const [
          savedFavorites,
          savedRecent,
          savedPlaylists,
        ] = await Promise.all([
          AsyncStorage.getItem(FAVORITES_KEY),
          AsyncStorage.getItem(RECENT_KEY),
          AsyncStorage.getItem(PLAYLISTS_KEY),
        ]);

        if (!mounted) return;

        if (savedFavorites) {
          const parsed = JSON.parse(savedFavorites);
          if (Array.isArray(parsed)) setFavorites(parsed);
        }

        if (savedRecent) {
          const parsed = JSON.parse(savedRecent);
          if (Array.isArray(parsed)) setRecentlyPlayed(parsed);
        }

        if (savedPlaylists) {
          const parsed = JSON.parse(savedPlaylists);
          if (Array.isArray(parsed)) setPlaylists(parsed);
        }

        const permission = await MediaLibrary.getPermissionsAsync(
          false,
          ['audio']
        );

        if (!mounted) return;

        setHasPermission(permission.granted);
        setPermissionChecked(true);

        if (permission.granted) {
          await scanMusic();
        }
      } catch (error) {
        console.warn('Music initialization failed:', error);

        if (mounted) {
          setPermissionChecked(true);
        }
      }
    }

    void initialize();

    return () => {
      mounted = false;
    };
  }, [scanMusic]);

  const playTrack = useCallback(async (
    track: MusicTrack,
    list?: MusicTrack[]
  ) => {
    const nextQueue = list && list.length > 0 ? list : tracks;

    transitionLock.current = true;
    finishArmed.current = false;

    setQueue(nextQueue);
    console.log("[RADICAL AUDIO URI]", {
  title: track.title,
  uri: track.uri,
  uriScheme: track.uri?.split(":")[0],
});
setCurrentTrack(track);
    setCurrentTime(0);
    setIsPlaying(true);
    setIsLoading(true);
    
    setRecentlyPlayed((previous) => {
      const updated = [
        track.id,
        ...previous.filter((id) => id !== track.id),
      ].slice(0, 50);

      AsyncStorage.setItem(
        RECENT_KEY,
        JSON.stringify(updated)
      ).catch(() => {});

      return updated;
    });
  }, [tracks]);

  const playNext = useCallback(() => {
    if (queue.length === 0) return;

    const currentIndex = queue.findIndex(
      (track) => track.id === currentTrack?.id
    );

    let nextIndex: number;

    if (shuffle && queue.length > 1) {
      const choices = queue
        .map((_, index) => index)
        .filter((index) => index !== currentIndex);

      nextIndex = choices[
        Math.floor(Math.random() * choices.length)
      ];
    } else {
      nextIndex = currentIndex + 1;

      if (nextIndex >= queue.length) {
        if (repeat === 'all') {
          nextIndex = 0;
        } else {
          finishArmed.current = false;
          setIsPlaying(false);
          return;
        }
      }
    }

    if (nextIndex >= 0 && nextIndex < queue.length) {
      void playTrack(queue[nextIndex], queue);
    }
  }, [queue, currentTrack, shuffle, repeat, playTrack]);

  const handleEnded = useCallback(() => {
    if (
      !finishArmed.current ||
      transitionLock.current ||
      !currentTrack
    ) {
      return;
    }

    finishArmed.current = false;

    if (repeat === 'one') {
      setCurrentTime(0);
      setIsPlaying(true);
      engineRef.current?.seekTo(0);
      engineRef.current?.play();
      return;
    }

    playNext();
  }, [currentTrack, repeat, playNext]);

  const handleEngineLoad = useCallback(() => {
    transitionLock.current = false;
    finishArmed.current = true;

    setIsLoading(false);
    setCurrentTime(0);

    // Keep the playback state requested by the user.
}, []);

  const handleEngineError = useCallback((error: Error) => {
    transitionLock.current = false;
    finishArmed.current = false;

    setIsLoading(false);
    setIsPlaying(false);

    console.warn('Audio engine error:', error);

    Alert.alert(
      'Unable to play track',
      error.message || 'This audio file may be unavailable or unsupported.'
    );
  }, []);

  const togglePlayback = useCallback(() => {
    if (!currentTrack) {
      if (tracks.length > 0) {
        void playTrack(tracks[0], tracks);
      }
      return;
    }

    setIsPlaying((previous) => !previous);
  }, [currentTrack, tracks, playTrack]);

  const playPrevious = useCallback(() => {
    if (queue.length === 0) return;

    if (currentTime > 3) {
      engineRef.current?.seekTo(0);
      setCurrentTime(0);
      setIsPlaying(true);
      return;
    }

    const currentIndex = queue.findIndex(
      (track) => track.id === currentTrack?.id
    );

    let previousIndex = currentIndex - 1;

    if (previousIndex < 0) {
      previousIndex = repeat === 'all' ? queue.length - 1 : 0;
    }

    const previousTrack = queue[previousIndex];

    if (previousTrack) {
      void playTrack(previousTrack, queue);
    }
  }, [queue, currentTrack, currentTime, repeat, playTrack]);

  const seekTo = useCallback((seconds: number) => {
    const safeSeconds = Math.max(0, seconds);

    engineRef.current?.seekTo(safeSeconds);
    setCurrentTime(safeSeconds);
  }, []);

  const toggleFavorite = useCallback((trackId: string) => {
    setFavorites((previous) => {
      const updated = previous.includes(trackId)
        ? previous.filter((id) => id !== trackId)
        : [...previous, trackId];

      AsyncStorage.setItem(
        FAVORITES_KEY,
        JSON.stringify(updated)
      ).catch(() => {});

      return updated;
    });
  }, []);

  const isFavorite = useCallback(
    (trackId: string) => favorites.includes(trackId),
    [favorites]
  );

  const toggleShuffle = useCallback(() => {
    setShuffle((previous) => !previous);
  }, []);

  const cycleRepeat = useCallback(() => {
    setRepeat((previous) => {
      if (previous === 'off') return 'all';
      if (previous === 'all') return 'one';
      return 'off';
    });
  }, []);

  const createPlaylist = useCallback((name: string) => {
    const cleanName = name.trim();

    if (!cleanName) {
      Alert.alert(
        'Playlist name required',
        'Enter a name for your playlist.'
      );
      return;
    }

    const duplicate = playlists.some(
      (playlist) =>
        playlist.name.toLowerCase() === cleanName.toLowerCase()
    );

    if (duplicate) {
      Alert.alert(
        'Playlist already exists',
        'Choose a different playlist name.'
      );
      return;
    }

    const playlist: MusicPlaylist = {
      id: `playlist-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: cleanName,
      trackIds: [],
      createdAt: Date.now(),
    };

    persistPlaylists([playlist, ...playlists]);
  }, [playlists, persistPlaylists]);

  const deletePlaylist = useCallback((playlistId: string) => {
    persistPlaylists(
      playlists.filter((playlist) => playlist.id !== playlistId)
    );
  }, [playlists, persistPlaylists]);

  const addTrackToPlaylist = useCallback((
    playlistId: string,
    trackId: string
  ) => {
    const updated = playlists.map((playlist) => {
      if (
        playlist.id !== playlistId ||
        playlist.trackIds.includes(trackId)
      ) {
        return playlist;
      }

      return {
        ...playlist,
        trackIds: [...playlist.trackIds, trackId],
      };
    });

    persistPlaylists(updated);
  }, [playlists, persistPlaylists]);

  const removeTrackFromPlaylist = useCallback((
    playlistId: string,
    trackId: string
  ) => {
    const updated = playlists.map((playlist) => {
      if (playlist.id !== playlistId) return playlist;

      return {
        ...playlist,
        trackIds: playlist.trackIds.filter((id) => id !== trackId),
      };
    });

    persistPlaylists(updated);
  }, [playlists, persistPlaylists]);

  const getPlaylistTracks = useCallback((playlistId: string) => {
    const playlist = playlists.find(
      (item) => item.id === playlistId
    );

    if (!playlist) return [];

    return playlist.trackIds
      .map((id) => tracks.find((track) => track.id === id))
      .filter((track): track is MusicTrack => !!track);
  }, [playlists, tracks]);

  const value = useMemo<MusicContextValue>(() => ({
    tracks,
    queue,
    currentTrack,
    isPlaying,
    isLoading,
    hasPermission,
    permissionChecked,
    currentTime,
    duration: currentTrack?.duration || 0,
    favorites,
    recentlyPlayed,
    playlists,
    shuffle,
    repeat,
    scanMusic,
    requestMusicPermission,
    playTrack,
    togglePlayback,
    playNext,
    playPrevious,
    seekTo,
    toggleFavorite,
    isFavorite,
    toggleShuffle,
    cycleRepeat,
    createPlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    getPlaylistTracks,
  }), [
    tracks,
    queue,
    currentTrack,
    isPlaying,
    isLoading,
    hasPermission,
    permissionChecked,
    currentTime,
    favorites,
    recentlyPlayed,
    playlists,
    shuffle,
    repeat,
    scanMusic,
    requestMusicPermission,
    playTrack,
    togglePlayback,
    playNext,
    playPrevious,
    seekTo,
    toggleFavorite,
    isFavorite,
    toggleShuffle,
    cycleRepeat,
    createPlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    getPlaylistTracks,
  ]);

  return (
    <MusicContext.Provider value={value}>
      {currentTrack ? (
        <AudioEngine
          ref={engineRef}
          source={currentTrack.uri}
          settings={equalizer}
          shouldPlay={isPlaying}
          onLoad={handleEngineLoad}
          onError={handleEngineError}
          onPositionChange={setCurrentTime}
          onEnded={handleEnded}
          onPlay={() => setIsPlaying(true)}
          // Track-change pauses must not override the requested playback state.
        />
      ) : null}

      {children}
    </MusicContext.Provider>
  );
}

export function useMusic() {
  const context = useContext(MusicContext);

  if (!context) {
    throw new Error('useMusic must be used inside MusicProvider');
  }

  return context;
}


