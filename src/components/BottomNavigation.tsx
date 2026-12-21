import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

export type MainTab = 'home' | 'songs' | 'playlists' | 'favourites' | 'settings';

type Props = {
  activeTab: MainTab;
};

const tabs = [
  {
    key: 'home',
    label: 'Home',
    icon: 'home-outline',
    activeIcon: 'home',
    route: '/home',
  },
  {
    key: 'songs',
    label: 'Songs',
    icon: 'musical-notes-outline',
    activeIcon: 'musical-notes',
    route: '/all-songs',
  },
  {
    key: 'playlists',
    label: 'Playlists',
    icon: 'list-outline',
    activeIcon: 'list',
    route: '/playlists',
  },
  {
    key: 'favourites',
    label: 'Favourites',
    icon: 'heart-outline',
    activeIcon: 'heart',
    route: '/favourites',
  },
  {
    key: 'settings',
    label: 'Settings',
    icon: 'settings-outline',
    activeIcon: 'settings',
    route: '/settings',
  },
] as const;

export default function BottomNavigation({ activeTab }: Props) {
  return (
    <View style={styles.container}>
      {tabs.map((tab) => {
        const active = activeTab === tab.key;

        return (
          <Pressable
            key={tab.key}
            style={styles.item}
            onPress={() => {
              if (!active) {
                router.replace(tab.route);
              }
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={tab.label}
          >
            <Ionicons
              name={active ? tab.activeIcon : tab.icon}
              size={21}
              color={active ? '#FF9900' : '#888888'}
            />
            <Text style={[styles.label, active && styles.activeLabel]}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 62,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    borderTopColor: '#222222',
    backgroundColor: '#050505',
  },
  item: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  label: {
    color: '#888888',
    fontSize: 9,
    fontWeight: '500',
  },
  activeLabel: {
    color: '#FF9900',
    fontWeight: '800',
  },
});
