import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {BottomTabNavigation} from '../components/BottomTabNavigation';
import {ScreenHeader} from '../components/ScreenHeader';
import {SettingsRow} from '../components/SettingsRow';
import {StatusBarMock} from '../components/StatusBarMock';
import {COLORS} from '../design/tokens';

export function SettingsScreen() {
  return (
    <View style={styles.root}>
      <StatusBarMock />
      <ScreenHeader title="Settings" right={<Text style={styles.rightGlyph}>⌕</Text>} />
      <View style={styles.profileCard}>
        <View style={styles.profileAvatar} />
        <View>
          <Text style={styles.profileName}>OpenClaw</Text>
          <Text style={styles.profileHandle}>@joeblow</Text>
        </View>
      </View>
      <SettingsRow label="Account" />
      <SettingsRow label="Privacy & Security" />
      <SettingsRow label="Wallet" />
      <SettingsRow label="Storage & Data" />
      <SettingsRow label="Linked Devices" />
      <SettingsRow label="Notifications" />
      <SettingsRow label="Appearance" />
      <SettingsRow label="Language" value="English" />
      <BottomTabNavigation active="settings" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.BACKGROUND,
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  rightGlyph: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 11,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: '#12161b',
    borderWidth: 1,
    borderColor: '#252b32',
    paddingHorizontal: 9,
    paddingVertical: 8,
    marginBottom: 8,
  },
  profileAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#2f6836',
    marginRight: 8,
  },
  profileName: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 11,
    fontWeight: '700',
  },
  profileHandle: {
    color: COLORS.TEXT_MUTED,
    fontSize: 8,
    marginTop: 1,
  },
});
