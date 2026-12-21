import React, { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { goBack } from '../utils/navigation';
import { useMusic } from '../providers/MusicProvider';
import BottomNavigation from '../components/BottomNavigation';

const SETTINGS_KEY = 'radical-player-settings-v1';

export default function SettingsScreen() {
  const { scanMusic, isLoading, tracks } = useMusic();
  const [notifications, setNotifications] = useState(false);
  const [rememberPlayback, setRememberPlayback] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem(SETTINGS_KEY).then((saved) => {
      if (!saved) return;

      try {
        const value = JSON.parse(saved);
        setNotifications(!!value.notifications);
        setRememberPlayback(value.rememberPlayback !== false);
      } catch {
        // Ignore invalid saved settings and use defaults.
      }
    }).catch(() => {});
  }, []);

  const saveSettings = (nextNotifications: boolean, nextRemember: boolean) => {
    AsyncStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        notifications: nextNotifications,
        rememberPlayback: nextRemember,
      })
    ).catch(() => {
      Alert.alert('Unable to save', 'Your settings could not be saved.');
    });
  };

  const toggleNotifications = (value: boolean) => {
    setNotifications(value);
    saveSettings(value, rememberPlayback);
  };

  const toggleRemember = (value: boolean) => {
    setRememberPlayback(value);
    saveSettings(notifications, value);
  };

  const showAbout = () => {
    Alert.alert(
      'Radical Player',
      'A music player for listening to music stored on your device.\n\nVersion 1.0.0'
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <Pressable
          onPress={() => goBack()}
          hitSlop={12}
          unstable_pressDelay={0}
        >
          <Ionicons name="arrow-back" size={25} color="#FFFFFF" />
        </Pressable>
        <Text style={styles.heading}>Settings</Text>
        <View style={{ width: 25 }} />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>MUSIC LIBRARY</Text>

        <Pressable
          style={styles.settingRow}
          onPress={() => void scanMusic()}
          unstable_pressDelay={0}
        >
          <View style={styles.settingIcon}>
            <Ionicons name="refresh" size={20} color="#FF9900" />
          </View>
          <View style={styles.settingText}>
            <Text style={styles.settingTitle}>Rescan music</Text>
            <Text style={styles.settingSubtitle}>
              {isLoading ? 'Scanning your device...' : `${tracks.length} tracks found`}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#777777" />
        </Pressable>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>SOUND</Text>

        <Pressable
          style={styles.settingRow}
          onPress={() => router.push('/equalizer')}
          unstable_pressDelay={0}
        >
          <View style={styles.settingIcon}>
            <Ionicons name="options-outline" size={21} color="#FF9900" />
          </View>

          <View style={styles.settingText}>
            <Text style={styles.settingTitle}>Equalizer</Text>
            <Text style={styles.settingSubtitle}>
              Customize your sound with seven-band controls and presets
            </Text>
          </View>

          <Ionicons name="chevron-forward" size={18} color="#777777" />
        </Pressable>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>PLAYBACK</Text>

        <View style={styles.settingRow}>
          <View style={styles.settingIcon}>
            <Ionicons name="play-circle-outline" size={20} color="#FF9900" />
          </View>
          <View style={styles.settingText}>
            <Text style={styles.settingTitle}>Remember playback preference</Text>
            <Text style={styles.settingSubtitle}>Save this preference on this device</Text>
          </View>
          <Switch
            value={rememberPlayback}
            onValueChange={toggleRemember}
            trackColor={{ false: '#353535', true: '#9B5D00' }}
            thumbColor={rememberPlayback ? '#FF9900' : '#AAAAAA'}
          />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>APP</Text>

        <View style={styles.settingRow}>
          <View style={styles.settingIcon}>
            <Ionicons name="notifications-outline" size={20} color="#FF9900" />
          </View>
          <View style={styles.settingText}>
            <Text style={styles.settingTitle}>Notifications</Text>
            <Text style={styles.settingSubtitle}>Notification preference</Text>
          </View>
          <Switch
            value={notifications}
            onValueChange={toggleNotifications}
            trackColor={{ false: '#353535', true: '#9B5D00' }}
            thumbColor={notifications ? '#FF9900' : '#AAAAAA'}
          />
        </View>

        <Pressable
          style={styles.settingRow}
          onPress={showAbout}
          unstable_pressDelay={0}
        >
          <View style={styles.settingIcon}>
            <Ionicons name="information-circle-outline" size={20} color="#FF9900" />
          </View>
          <View style={styles.settingText}>
            <Text style={styles.settingTitle}>About Radical Player</Text>
            <Text style={styles.settingSubtitle}>Version and app information</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#777777" />
        </Pressable>
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerTitle}>RADICAL PLAYER</Text>
        <Text style={styles.footerSubtitle}>Your music. Your space.</Text>
      </View>

      <BottomNavigation activeTab="settings" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#050505' },
  header: {
    height: 62,
    paddingHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heading: { color: '#FFFFFF', fontSize: 21, fontWeight: '900' },
  section: { marginTop: 27, paddingHorizontal: 21 },
  sectionTitle: {
    color: '#FF9900',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.8,
    marginBottom: 9,
  },
  settingRow: {
    minHeight: 69,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#1B1B1B',
  },
  settingIcon: {
    width: 39,
    height: 39,
    borderRadius: 11,
    backgroundColor: '#171717',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingText: { flex: 1, marginLeft: 12, marginRight: 8 },
  settingTitle: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  settingSubtitle: { color: '#858585', fontSize: 10, marginTop: 5 },
  footer: { alignItems: 'center', marginTop: 'auto', paddingVertical: 35 },
  footerTitle: {
    color: '#777777',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 2,
  },
  footerSubtitle: { color: '#555555', fontSize: 10, marginTop: 6 },
});