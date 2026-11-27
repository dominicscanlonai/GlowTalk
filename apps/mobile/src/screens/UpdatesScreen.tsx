import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {BottomTabNavigation} from '../components/BottomTabNavigation';
import {ScreenHeader} from '../components/ScreenHeader';
import {StatusBarMock} from '../components/StatusBarMock';
import {COLORS} from '../design/tokens';

const CHANNELS = ['OpenClaw News', 'GlowTalk Updates', 'Dev Announcements'];

export function UpdatesScreen() {
  return (
    <View style={styles.root}>
      <StatusBarMock />
      <ScreenHeader title="Updates" right={<Text style={styles.rightGlyph}>⌕   ◌</Text>} />
      <Text style={styles.section}>Status</Text>
      <View style={styles.statusRow}>
        {['My Status', 'Alice', 'Bob', 'Dev Team'].map(label => (
          <View key={label} style={styles.statusItem}>
            <View style={styles.statusCircle} />
            <Text style={styles.statusLabel}>{label}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.section}>Channels</Text>
      {CHANNELS.map(channel => (
        <View key={channel} style={styles.channelRow}>
          <View style={styles.channelDot} />
          <View style={styles.channelCopy}>
            <Text style={styles.channelName}>{channel}</Text>
            <Text style={styles.channelMeta}>New story available</Text>
          </View>
          <Text style={styles.channelTime}>10:52 AM</Text>
        </View>
      ))}
      <Text style={styles.section}>Find Channels</Text>
      <View style={styles.discoverCard}>
        <Text style={styles.discoverTitle}>Tech News</Text>
        <Text style={styles.discoverSub}>Curated encrypted updates.</Text>
      </View>
      <BottomTabNavigation active="updates" />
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
  section: {
    color: COLORS.TEXT_MUTED,
    fontSize: 9,
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 2,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  statusItem: {
    width: 52,
    alignItems: 'center',
  },
  statusCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2f6836',
    backgroundColor: '#16281d',
  },
  statusLabel: {
    color: COLORS.TEXT_SECONDARY,
    fontSize: 7,
    marginTop: 4,
    textAlign: 'center',
  },
  channelRow: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.BORDER_SOFT,
  },
  channelDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#1f3b21',
    borderWidth: 1,
    borderColor: '#2f6836',
    marginRight: 8,
  },
  channelCopy: {
    flex: 1,
  },
  channelName: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 10,
    fontWeight: '700',
  },
  channelMeta: {
    color: COLORS.TEXT_MUTED,
    fontSize: 8,
    marginTop: 1,
  },
  channelTime: {
    color: COLORS.TEXT_MUTED,
    fontSize: 7,
  },
  discoverCard: {
    borderRadius: 10,
    backgroundColor: '#11161b',
    borderWidth: 1,
    borderColor: '#252b32',
    paddingHorizontal: 9,
    paddingVertical: 8,
    marginTop: 3,
    marginBottom: 8,
  },
  discoverTitle: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 10,
    fontWeight: '700',
  },
  discoverSub: {
    color: COLORS.TEXT_MUTED,
    fontSize: 8,
    marginTop: 2,
  },
});
