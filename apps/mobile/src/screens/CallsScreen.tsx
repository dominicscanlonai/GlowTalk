import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {ActionCard} from '../components/ActionCard';
import {BottomTabNavigation} from '../components/BottomTabNavigation';
import {ChatRow} from '../components/ChatRow';
import {ScreenHeader} from '../components/ScreenHeader';
import {StatusBarMock} from '../components/StatusBarMock';
import {COLORS} from '../design/tokens';

export function CallsScreen() {
  return (
    <View style={styles.root}>
      <StatusBarMock />
      <ScreenHeader title="Calls" right={<Text style={styles.rightGlyph}>⌕   +</Text>} />
      <View style={styles.quickRow}>
        <ActionCard icon="↗" label="New Call" />
        <ActionCard icon="◎" label="Group Call" />
        <ActionCard icon="◷" label="Call History" />
      </View>
      <Text style={styles.section}>Recent Calls</Text>
      <ChatRow name="Alice Johnson" preview="Today, 11:37 AM" meta="↗" accent="#78e35f" />
      <ChatRow name="Bob Smith" preview="Today, 10:19 AM" meta="↙" accent="#66d0ff" />
      <ChatRow name="Carol Williams" preview="Yesterday, 8:29 PM" meta="↗" accent="#f2bf5b" />
      <ChatRow name="David Brown" preview="Yesterday, 5:17 PM" meta="↗" accent="#d58bff" />
      <BottomTabNavigation active="calls" />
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
  quickRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  section: {
    color: COLORS.TEXT_MUTED,
    fontSize: 9,
    fontWeight: '700',
    marginBottom: 3,
  },
});
