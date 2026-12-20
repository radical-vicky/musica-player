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
import { PlaybackNotificationManager } from 'react-native-audio-api';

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

  const queueRef = useRef<MusicTrack[]>([]);
  const currentTrackRef = useRef<MusicTrack | null>(null);

  const [hasPermission, setHasPermission] = useState(false);
  const [permissionChecked, setPermissionChecked] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  // Requested playback and confirmed playback are deliberately separate.
  const [playbackRequested, setPlaybackRequested] = useState(false);
  const playbackRequestedRef = useRef(false);

  const setPlaybackRequest = useCallback((value: boolean) => {
    playbackRequestedRef.current = value;
    setPlaybackRequested(value);
  }, []);

  const [currentTime, setCurrentTime] = useState(0);

  const [favorites, setFavorites] = useState<string[]>([]);
  const [recentlyPlayed, setRecentlyPlayed] = useState<string[]>([]);
  const [playlists, setPlaylists] = useState<MusicPlaylist[]>([]);

  // Shuffle is intentionally disabled. Playback follows the active list.
  const shuffle = false;

  const [repeat, setRepeat] = useState<'off' | 'all' | 'one'>('off');

  const transitionLock = useRef(false);
  const finishArmed = useRef(false);
  const notificationStoppedRef = useRef(false);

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
    // Every playback source uses the complete All Songs library.
    // The originating screen's filtered list must never replace the queue.
    const requestedQueue = tracks;
    void list;

    // Ensure the selected track belongs to its queue.
    // If a filtered list omitted it, put it first rather than allowing
    // Next to resolve to the same track through an index of -1.
    const nextQueue = requestedQueue.some(
      (item) => item.id === track.id
    )
      ? requestedQueue
      : [track, ...requestedQueue];

    const sameAudioSource =
      currentTrackRef.current?.uri === track.uri;

    transitionLock.current = !sameAudioSource;
    finishArmed.current = sameAudioSource;

    if (sameAudioSource) {
      console.log(
        '[RADICAL PLAYBACK] Same-URI queue transition: load lock bypassed.',
        track.id
      );
    }

    notificationStoppedRef.current = false;
    queueRef.current = nextQueue;
    currentTrackRef.current = track;

    setQueue(nextQueue);
    setCurrentTrack(track);

    setCurrentTime(0);
    setIsPlaying(false);
    setIsLoading(true);
    setPlaybackRequest(true);

    console.log('[RADICAL PLAYBACK] Track selected:', {
      title: track.title,
      uri: track.uri,
      queuePosition: nextQueue.findIndex(
        (item) => item.id === track.id
      ) + 1,
      queueLength: nextQueue.length,
    });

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
  }, [tracks, setPlaybackRequest]);

  const playNext = useCallback(() => {
    const activeQueue = queueRef.current;
    const activeTrack = currentTrackRef.current;

    if (activeQueue.length === 0 || !activeTrack) return;

    const currentIndex = activeQueue.findIndex(
      (track) => track.id === activeTrack.id
    );

    // Never silently fall back to index zero.
    if (currentIndex < 0) {
      console.warn(
        '[RADICAL PLAYBACK] Current track is missing from the active queue.',
        activeTrack.id
      );
      return;
    }

    let nextIndex = currentIndex + 1;

    if (nextIndex >= activeQueue.length) {
      if (repeat === 'all') {
        nextIndex = 0;
      } else {
        finishArmed.current = false;
        setPlaybackRequest(false);
        setIsPlaying(false);
        setIsLoading(false);

        console.log('[RADICAL PLAYBACK] End of queue reached.');
        return;
      }
    }

    const nextTrack = activeQueue[nextIndex];

    if (!nextTrack || nextTrack.id === activeTrack.id) {
      console.warn('[RADICAL PLAYBACK] Invalid next-track selection.');
      return;
    }

    console.log('[RADICAL PLAYBACK] Next track:', {
      from: activeTrack.title,
      to: nextTrack.title,
      index: nextIndex,
    });

    void playTrack(nextTrack, activeQueue);
  }, [repeat, playTrack, setPlaybackRequest]);

  const handleEnded = useCallback(() => {
    if (
      !finishArmed.current ||
      transitionLock.current ||
      !currentTrackRef.current
    ) {
      return;
    }

    finishArmed.current = false;

    if (repeat === 'one') {
      setCurrentTime(0);
      setIsPlaying(false);
      setIsLoading(true);
      setPlaybackRequest(true);

      engineRef.current?.seekTo(0);
      engineRef.current?.play();
      return;
    }

    playNext();
  }, [repeat, playNext, setPlaybackRequest]);

  const handleEngineLoad = useCallback(() => {
    transitionLock.current = false;
    finishArmed.current = true;

    // Loading remains active until the engine confirms playback.
    setIsLoading(playbackRequestedRef.current);

    console.log('[RADICAL PLAYBACK] Selected audio source loaded.');
  }, []);

  const handleEngineError = useCallback((error: Error) => {
    transitionLock.current = false;
    finishArmed.current = false;

    setPlaybackRequest(false);
    setIsLoading(false);
    setIsPlaying(false);

    console.warn('[RADICAL PLAYBACK] Audio engine error:', error);

    Alert.alert(
      'Unable to play track',
      error.message || 'This audio file may be unavailable or unsupported.'
    );
  }, [setPlaybackRequest]);

  const handleEnginePlay = useCallback(() => {
    // onPlay only means that a play request was issued.
    // Actual playback is confirmed by onPlaying or position updates.
    console.log('[RADICAL PLAYBACK] Play request issued.');
  }, []);

  const handleEnginePlaying = useCallback(() => {
    if (!playbackRequestedRef.current) return;

    setIsPlaying(true);
    setIsLoading(false);

    console.log('[RADICAL PLAYBACK] Playback confirmed.');
  }, []);

  const handleEngineWaiting = useCallback(() => {
    setIsLoading(true);

    console.log('[RADICAL PLAYBACK] Audio is buffering.');
  }, []);

  const handleEnginePause = useCallback(() => {
    if (playbackRequestedRef.current) {
      console.log(
        '[RADICAL PLAYBACK] Ignoring pause event while playback is requested.'
      );
      setIsLoading(true);
      return;
    }

    setIsPlaying(false);
    setIsLoading(false);
  }, []);

  const handlePositionChange = useCallback((seconds: number) => {
    setCurrentTime(seconds);

    if (seconds > 0 && playbackRequestedRef.current) {
      setIsPlaying(true);
      setIsLoading(false);
    }
  }, []);

  const togglePlayback = useCallback(() => {
    if (!currentTrackRef.current) {
      if (tracks.length > 0) {
        void playTrack(tracks[0], tracks);
      }
      return;
    }

    const requestAlreadyActive = playbackRequestedRef.current;

    if (requestAlreadyActive && isPlaying) {
      setPlaybackRequest(false);
      setIsPlaying(false);
      setIsLoading(false);

      console.log('[RADICAL PLAYBACK] Pause requested.');
      return;
    }

    setPlaybackRequest(true);
    setIsLoading(true);

    if (requestAlreadyActive) {
      console.log(
        '[RADICAL PLAYBACK] Retrying native playback for selected track.'
      );

      engineRef.current?.play();
    } else {
      console.log('[RADICAL PLAYBACK] Resume requested.');
    }
  }, [tracks, playTrack, setPlaybackRequest, isPlaying]);

  const playPrevious = useCallback(() => {
    const activeQueue = queueRef.current;
    const activeTrack = currentTrackRef.current;

    if (activeQueue.length === 0 || !activeTrack) return;

    if (currentTime > 3) {
      engineRef.current?.seekTo(0);
      setCurrentTime(0);

      if (!playbackRequestedRef.current) {
        setPlaybackRequest(true);
        setIsLoading(true);
      }

      return;
    }

    const currentIndex = activeQueue.findIndex(
      (track) => track.id === activeTrack.id
    );

    if (currentIndex < 0) {
      console.warn(
        '[RADICAL PLAYBACK] Cannot find current track in queue for Previous.'
      );
      return;
    }

    let previousIndex = currentIndex - 1;

    if (previousIndex < 0) {
      previousIndex = repeat === 'all' ? activeQueue.length - 1 : 0;
    }

    const previousTrack = activeQueue[previousIndex];

    if (!previousTrack) return;

    console.log('[RADICAL PLAYBACK] Previous track:', {
      from: activeTrack.title,
      to: previousTrack.title,
      index: previousIndex,
    });

    void playTrack(previousTrack, activeQueue);
  }, [
    currentTime,
    repeat,
    playTrack,
    setPlaybackRequest,
  ]);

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
    console.log('[RADICAL PLAYBACK] Shuffle is disabled.');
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

  // Stop playback from the Android notification or system media controls.
  const stopFromNotification = useCallback(() => {
    notificationStoppedRef.current = true;

    setPlaybackRequest(false);
    setIsPlaying(false);
    setIsLoading(false);

    engineRef.current?.pause();
    engineRef.current?.seekTo(0);
    setCurrentTime(0);

    PlaybackNotificationManager.hide().catch((error) => {
      console.warn('[RADICAL NOTIFICATION] Could not hide notification:', error);
    });
  }, [setPlaybackRequest]);

  // Keep the latest callbacks available without repeatedly recreating
  // native media-control event subscriptions.
  const notificationHandlersRef = useRef({
    togglePlayback,
    setPlaybackRequest,
    playNext,
    playPrevious,
    seekTo,
    stopFromNotification,
    currentTime,
  });

  notificationHandlersRef.current = {
    togglePlayback,
    setPlaybackRequest,
    playNext,
    playPrevious,
    seekTo,
    stopFromNotification,
    currentTime,
  };

  // Register Android media controls once for the lifetime of this provider.
  useEffect(() => {
    let mounted = true;

    Promise.all([
      PlaybackNotificationManager.enableControl('play', true),
      PlaybackNotificationManager.enableControl('pause', true),
      PlaybackNotificationManager.enableControl('stop', true),
      PlaybackNotificationManager.enableControl('nextTrack', true),
      PlaybackNotificationManager.enableControl('previousTrack', true),
      PlaybackNotificationManager.enableControl('seekTo', true),
      PlaybackNotificationManager.enableControl('skipForward', true),
      PlaybackNotificationManager.enableControl('skipBackward', true),
    ]).catch((error) => {
      if (mounted) {
        console.warn(
          '[RADICAL NOTIFICATION] Could not enable controls:',
          error
        );
      }
    });

    const subscriptions = [
      PlaybackNotificationManager.addEventListener(
        'playbackNotificationPlay',
        () => {
          notificationHandlersRef.current.togglePlayback();
        }
      ),

      PlaybackNotificationManager.addEventListener(
        'playbackNotificationPause',
        () => {
          notificationHandlersRef.current.setPlaybackRequest(false);
        }
      ),

      PlaybackNotificationManager.addEventListener(
        'playbackNotificationStop',
        () => {
          notificationHandlersRef.current.stopFromNotification();
        }
      ),

      PlaybackNotificationManager.addEventListener(
        'playbackNotificationNextTrack',
        () => {
          notificationHandlersRef.current.playNext();
        }
      ),

      PlaybackNotificationManager.addEventListener(
        'playbackNotificationPreviousTrack',
        () => {
          notificationHandlersRef.current.playPrevious();
        }
      ),

      PlaybackNotificationManager.addEventListener(
        'playbackNotificationSeekTo',
        (event) => {
          notificationHandlersRef.current.seekTo(
            Number((event as { value: number }).value)
          );
        }
      ),

      PlaybackNotificationManager.addEventListener(
        'playbackNotificationSkipForward',
        (event) => {
          const handlers = notificationHandlersRef.current;
          const seconds = Number((event as { value: number }).value);

          handlers.seekTo(handlers.currentTime + seconds);
        }
      ),

      PlaybackNotificationManager.addEventListener(
        'playbackNotificationSkipBackward',
        (event) => {
          const handlers = notificationHandlersRef.current;
          const seconds = Number((event as { value: number }).value);

          handlers.seekTo(
            Math.max(0, handlers.currentTime - seconds)
          );
        }
      ),
    ];

    return () => {
      mounted = false;

      subscriptions.forEach((subscription) => {
        subscription?.remove();
      });
    };
  }, []);
  // Update the media notification when the track or playback state changes.
  // Position updates are sent in five-second intervals to avoid excessive
  // native notification updates.
  const notificationTimeBucket = Math.floor(currentTime / 5) * 5;

  useEffect(() => {
    if (!currentTrack || notificationStoppedRef.current) {
      PlaybackNotificationManager.hide().catch(() => {});
      return;
    }

    PlaybackNotificationManager.show({
      title: currentTrack.title,
      artist: currentTrack.artist || 'Unknown artist',
      album: currentTrack.album || '',
      duration: currentTrack.duration,
      elapsedTime: notificationTimeBucket,
      speed: isPlaying ? 1 : 0,
      state: isPlaying ? 'playing' : 'paused',
      skipInterval: 15,
    }).catch((error) => {
      console.warn('[RADICAL NOTIFICATION] Could not update notification:', error);
    });
  }, [
    currentTrack,
    isPlaying,
    notificationTimeBucket,
  ]);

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
          trackId={currentTrack.id}
          settings={equalizer}
          shouldPlay={playbackRequested}
          onLoad={handleEngineLoad}
          onError={handleEngineError}
          onPositionChange={handlePositionChange}
          onEnded={handleEnded}
          onPlay={handleEnginePlay}
          onPause={handleEnginePause}
          onWaiting={handleEngineWaiting}
          onPlaying={handleEnginePlaying}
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





