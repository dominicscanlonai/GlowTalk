import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {ActionCard} from '../components/ActionCard';
import {BottomTabNavigation} from '../components/BottomTabNavigation';
import {ChatRow} from '../components/ChatRow';
import {ScreenHeader} from '../components/ScreenHeader';
import {StatusBarMock} from '../components/StatusBarMock';
import {COLORS} from '../design/tokens';

export function ContactsScreen() {
  return (
    <View style={styles.root}>
      <StatusBarMock />
      <ScreenHeader title="Contacts" right={<Text style={styles.rightGlyph}>⌕   +</Text>} />
      <View style={styles.quickRow}>
        <ActionCard icon="◎" label="New Chat" />
        <ActionCard icon="◌" label="New Group" />
        <ActionCard icon="＋" label="Add Friend" />
      </View>
      <Text style={styles.section}>Favorites</Text>
      <ChatRow name="Alice Johnson" preview="Tap to message securely" accent="#78e35f" />
      <ChatRow name="Bob Smith" preview="Tap to message securely" accent="#66d0ff" />
      <Text style={styles.section}>Groups</Text>
      <ChatRow name="Dev Team" preview="Encrypted group" accent="#f2bf5b" />
      <ChatRow name="Family Group" preview="Encrypted group" accent="#d58bff" />
      <BottomTabNavigation active="contacts" />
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
    marginTop: 4,
  },
});
