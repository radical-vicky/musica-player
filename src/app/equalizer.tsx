import React from 'react';
import BottomNavigation from '../components/BottomNavigation';
import MiniPlayer from '../components/MiniPlayer';
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  Pressable,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Slider from '@react-native-community/slider';
import { goBack } from '../utils/navigation';
import {
  EQUALIZER_FREQUENCIES,
  EQUALIZER_PRESETS,
  EqualizerPreset,
  useEqualizer,
} from '../providers/EqualizerProvider';
import { colors, layout } from '../theme';

const ORANGE = colors.accent;
const BACKGROUND = colors.background;
const PANEL = colors.glass;
const WHITE = colors.text;
const MUTED = colors.muted;

const ROOM_EFFECTS = [
  'Off',
  'Small Room',
  'Medium Room',
  'Large Room',
  'Small Hall',
  'Medium Hall',
  'Large Hall',
] as const;

function EnhancementRow({
  title,
  subtitle,
  value,
  amount,
  onValueChange,
  onAmountChange,
  amountLabel,
  icon,
}: {
  title: string;
  subtitle: string;
  value: boolean;
  amount: number;
  onValueChange: (value: boolean) => void;
  onAmountChange: (value: number) => void;
  amountLabel: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
}) {
  return (
    <View style={styles.enhancementRow}>
      <View style={styles.enhancementTop}>
        <View style={styles.enhancementIcon}>
          <Ionicons name={icon} size={19} color={ORANGE} />
        </View>
        <View style={styles.toggleCopy}>
          <Text style={styles.toggleTitle}>{title}</Text>
          <Text style={styles.toggleSubtitle}>{subtitle}</Text>
        </View>
        <Switch
          value={value}
          onValueChange={onValueChange}
          trackColor={{ false: '#333333', true: '#805000' }}
          thumbColor={value ? ORANGE : '#BDBDBD'}
        />
      </View>

      <View style={styles.intensityHeader}>
        <Text style={styles.intensityLabel}>INTENSITY</Text>
        <Text style={styles.intensityValue}>
          {Math.round(amount)}{amountLabel}
        </Text>
      </View>

      <Slider
        style={styles.intensitySlider}
        minimumValue={0}
        maximumValue={100}
        step={1}
        value={amount}
        onValueChange={onAmountChange}
        minimumTrackTintColor={ORANGE}
        maximumTrackTintColor="#383838"
        thumbTintColor={ORANGE}
        disabled={!value}
      />
    </View>
  );
}

export default function EqualizerScreen() {
  const {
    enabled,
    preset,
    bands,
    bassBoost,
    clarity,
    spatial,
    bassBoostAmount,
    clarityAmount,
    spatialAmount,
    roomEffect,
    roomAmount,
    setRoomEffect,
    setRoomAmount,
    setEnabled,
    setPreset,
    setBandGain,
    setBassBoost,
    setClarity,
    setSpatial,
    setBassBoostAmount,
    setClarityAmount,
    setSpatialAmount,
    resetEqualizer,
  } = useEqualizer();

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <Pressable
          style={styles.backButton}
          onPress={() => goBack()}
          unstable_pressDelay={0}
        >
          <Ionicons name="arrow-back" size={23} color={WHITE} />
        </Pressable>

        <View style={styles.headerTitleWrap} pointerEvents="none">
          <Text style={styles.headerTitle}>Equalizer</Text>
          <Text style={styles.headerSubtitle}>Shape your sound</Text>
        </View>

        <Pressable
          style={styles.resetButton}
          onPress={resetEqualizer}
          unstable_pressDelay={0}
        >
          <Ionicons name="refresh-outline" size={19} color={ORANGE} />
          <Text style={styles.resetText}>Reset</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
      >
        <View style={styles.powerPanel}>
          <View style={styles.powerIcon}>
            <Ionicons name="pulse-outline" size={25} color={ORANGE} />
          </View>

          <View style={styles.powerCopy}>
            <Text style={styles.powerTitle}>Audio equalizer</Text>
            <Text style={styles.powerSubtitle}>
              {enabled ? 'Audio processing enabled' : 'Audio processing bypassed'}
            </Text>
          </View>

          <Switch
            value={enabled}
            onValueChange={setEnabled}
            trackColor={{ false: '#333333', true: '#805000' }}
            thumbColor={enabled ? ORANGE : '#BDBDBD'}
          />
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>PRESETS</Text>
          <Text style={styles.sectionHint}>{preset}</Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.presetList}
          bounces={false}
          overScrollMode="never"
        >
          {EQUALIZER_PRESETS.map((item) => {
            const selected = preset === item;

            return (
              <Pressable
                key={item}
                onPress={() => setPreset(item as EqualizerPreset)}
                unstable_pressDelay={0}
                style={({ pressed }) => [
                  styles.presetButton,
                  selected && styles.presetButtonActive,
                  pressed && styles.controlPressed,
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <Text
                  style={[
                    styles.presetText,
                    selected && styles.presetTextActive,
                  ]}
                >
                  {item}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.equalizerPanel}>
          <View style={styles.equalizerPanelHeader}>
            <View>
              <Text style={styles.panelTitle}>7-band equalizer</Text>
              <Text style={styles.panelSubtitle}>
                Adjust each frequency independently
              </Text>
            </View>
            <Text style={styles.rangeLabel}>±12 dB</Text>
          </View>

          <View style={styles.bandArea}>
            {EQUALIZER_FREQUENCIES.map((band, index) => (
              <View style={styles.bandColumn} key={band.frequency}>
                <Text style={styles.bandValue}>
                  {bands[index] > 0 ? '+' : ''}
                  {Math.round(bands[index])}
                </Text>

                <View style={styles.sliderWrap}>
                  <Slider
                    style={styles.slider}
                    minimumValue={-12}
                    maximumValue={12}
                    step={1}
                    value={bands[index]}
                    onValueChange={(value) => setBandGain(index, value)}
                    minimumTrackTintColor={ORANGE}
                    maximumTrackTintColor="#383838"
                    thumbTintColor={ORANGE}
                    disabled={!enabled}
                  />
                </View>

                <Text style={styles.bandFrequency}>{band.label}</Text>
                <Text style={styles.bandDescription}>
                  {band.description}
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.zeroLine}>
            <View style={styles.zeroLineInner} />
            <Text style={styles.zeroText}>0 dB reference</Text>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>SOUND ENHANCEMENTS</Text>
        </View>

        <View style={styles.enhancementPanel}>
          <EnhancementRow
            title="Bass Boost"
            icon="flame-outline"
            subtitle="Deeper sub-bass and stronger bass punch"
            value={bassBoost}
            amount={bassBoostAmount}
            onValueChange={setBassBoost}
            onAmountChange={setBassBoostAmount}
            amountLabel="%"
          />
          <View style={styles.separator} />

          <EnhancementRow
            title="Clarity"
            icon="sparkles-outline"
            subtitle="Cleaner vocals and more instrument presence"
            value={clarity}
            amount={clarityAmount}
            onValueChange={setClarity}
            onAmountChange={setClarityAmount}
            amountLabel="%"
          />
          <View style={styles.separator} />

          <EnhancementRow
            title="Spatial Audio"
            icon="expand-outline"
            subtitle="Expand the stereo image while keeping the centre"
            value={spatial}
            amount={spatialAmount}
            onValueChange={setSpatial}
            onAmountChange={setSpatialAmount}
            amountLabel="%"
          />
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>ROOM EFFECTS</Text>
          <Text style={styles.sectionHint}>{roomEffect}</Text>
        </View>

        <View style={styles.roomPanel}>
          <Text style={styles.roomDescription}>
            Add natural space and depth to your music.
          </Text>

          <View style={styles.roomOptions}>
            {ROOM_EFFECTS.map((effect) => {
              const selected = roomEffect === effect;

              return (
                <Pressable
                  key={effect}
                  onPress={() => setRoomEffect(effect as typeof roomEffect)}
                  unstable_pressDelay={0}
                style={({ pressed }) => [
                    styles.roomOption,
                    selected && styles.roomOptionActive,
                  pressed && styles.controlPressed,
                  ]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                >
                  <Text
                    style={[
                      styles.roomOptionText,
                      selected && styles.roomOptionTextActive,
                    ]}
                  >
                    {effect}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.intensityHeader}>
            <Text style={styles.intensityLabel}>REVERB INTENSITY</Text>
            <Text style={styles.intensityValue}>
              {Math.round(roomAmount)}%
            </Text>
          </View>

          <Slider
            style={styles.intensitySlider}
            minimumValue={0}
            maximumValue={100}
            step={1}
            value={roomAmount}
            onValueChange={setRoomAmount}
            minimumTrackTintColor={ORANGE}
            maximumTrackTintColor="#383838"
            thumbTintColor={ORANGE}
            disabled={roomEffect === 'Off'}
          />

          <Text style={styles.roomFootnote}>
            Intensity controls the amount of room ambience mixed into playback.
          </Text>
        </View>

        <View style={styles.footer}>
          <Ionicons name="save-outline" size={18} color={ORANGE} />
          <Text style={styles.footerText}>
            Effects and intensity settings are saved automatically.
          </Text>
        </View>
      </ScrollView>

      <MiniPlayer />
      <BottomNavigation activeTab="settings" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: BACKGROUND,
  },
  header: {
    height: 66,
    paddingHorizontal: 19,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: layout.radius,
    backgroundColor: '#151515',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: {
    flex: 1,
    marginLeft: 13,
  },
  headerTitle: {
    color: WHITE,
    fontSize: 20,
    fontWeight: '800',
  },
  headerSubtitle: {
    color: MUTED,
    fontSize: 11,
    marginTop: 2,
  },
  resetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    padding: 8,
  },
  resetText: {
    color: ORANGE,
    fontSize: 12,
    fontWeight: '700',
  },
  content: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: 10,
    paddingBottom: 120,
  },
  powerPanel: {
    minHeight: 78,
    borderRadius: layout.radius,
    backgroundColor: PANEL,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 27,
  },
  powerIcon: {
    width: 44,
    height: 44,
    borderRadius: layout.radiusSmall,
    backgroundColor: '#251A0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  enhancementIcon: {
    width: 34,
    height: 34,
    borderRadius: layout.radiusSmall,
    backgroundColor: '#251A0B',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  powerCopy: {
    flex: 1,
    marginLeft: 12,
  },
  powerTitle: {
    color: WHITE,
    fontSize: 14,
    fontWeight: '700',
  },
  powerSubtitle: {
    color: MUTED,
    fontSize: 11,
    marginTop: 4,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    color: '#A6A6A6',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  sectionHint: {
    color: ORANGE,
    fontSize: 11,
    fontWeight: '700',
  },
  presetList: {
    gap: 8,
    paddingBottom: 23,
  },
  presetButton: {
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: layout.radius,
    backgroundColor: '#151515',
    borderWidth: 1,
    borderColor: '#242424',
  },
  presetButtonActive: {
    backgroundColor: '#2B1D0B',
    borderColor: ORANGE,
  },
  controlPressed: {
    opacity: 0.65,
    transform: [{ scale: 0.98 }],
  },
  presetText: {
    color: '#A5A5A5',
    fontSize: 11,
    fontWeight: '600',
  },
  presetTextActive: {
    color: ORANGE,
  },
  equalizerPanel: {
    backgroundColor: PANEL,
    borderRadius: layout.radius,
    padding: 15,
    marginBottom: 27,
  },
  equalizerPanelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  panelTitle: {
    color: WHITE,
    fontSize: 14,
    fontWeight: '800',
  },
  panelSubtitle: {
    color: MUTED,
    fontSize: 10,
    marginTop: 4,
  },
  rangeLabel: {
    color: ORANGE,
    fontSize: 11,
    fontWeight: '700',
  },
  bandArea: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 205,
  },
  bandColumn: {
    flex: 1,
    alignItems: 'center',
  },
  bandValue: {
    color: ORANGE,
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 5,
  },
  sliderWrap: {
    height: 135,
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slider: {
    width: 135,
    height: 32,
    transform: [{ rotate: '-90deg' }],
  },
  bandFrequency: {
    color: WHITE,
    fontSize: 9,
    fontWeight: '800',
    marginTop: 7,
  },
  bandDescription: {
    color: MUTED,
    fontSize: 8,
    marginTop: 4,
  },
  zeroLine: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  zeroLineInner: {
    height: 1,
    flex: 1,
    backgroundColor: '#333333',
  },
  zeroText: {
    color: MUTED,
    fontSize: 9,
    marginLeft: 9,
  },
  enhancementPanel: {
    backgroundColor: PANEL,
    borderRadius: layout.radius,
    paddingHorizontal: 14,
  },
  enhancementRow: {
    paddingTop: 15,
    paddingBottom: 12,
  },
  enhancementTop: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
  },
  toggleCopy: {
    flex: 1,
    paddingRight: 10,
  },
  toggleTitle: {
    color: WHITE,
    fontSize: 13,
    fontWeight: '700',
  },
  toggleSubtitle: {
    color: MUTED,
    fontSize: 10,
    marginTop: 5,
  },
  intensityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  intensityLabel: {
    color: MUTED,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },
  intensityValue: {
    color: ORANGE,
    fontSize: 11,
    fontWeight: '800',
  },
  intensitySlider: {
    width: '100%',
    height: 30,
  },
  separator: {
    height: 1,
    backgroundColor: '#252525',
  },
  roomPanel: {
    backgroundColor: PANEL,
    borderRadius: layout.radius,
    padding: 15,
    marginBottom: 5,
  },
  roomDescription: {
    color: MUTED,
    fontSize: 11,
    marginBottom: 14,
  },
  roomOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  roomOption: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: layout.radius,
    backgroundColor: '#191919',
    borderWidth: 1,
    borderColor: '#303030',
  },
  roomOptionActive: {
    backgroundColor: '#2B1D0B',
    borderColor: ORANGE,
  },
  roomOptionText: {
    color: '#A5A5A5',
    fontSize: 10,
    fontWeight: '600',
  },
  roomOptionTextActive: {
    color: ORANGE,
  },
  roomFootnote: {
    color: MUTED,
    fontSize: 9,
    lineHeight: 14,
    marginTop: 5,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 22,
    gap: 8,
  },
  footerText: {
    color: MUTED,
    fontSize: 10,
  },
});
