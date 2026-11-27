import React, {useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';

import type {Contact, ContactRequest} from '../api';
import type {BottomTabId} from '../components/BottomTabNavigation';
import {ActionCard} from '../components/ActionCard';
import {BottomTabNavigation} from '../components/BottomTabNavigation';
import {ChatRow} from '../components/ChatRow';
import {ScreenHeader} from '../components/ScreenHeader';
import {StatusBarMock} from '../components/StatusBarMock';
import {COLORS} from '../design/tokens';

type LiveProps = {
  contacts: Contact[];
  requests: ContactRequest[];
  status: string;
  onRequest: (username: string) => Promise<void>;
  onAccept: (id: number) => Promise<void>;
  onOpen: (contact: Contact) => Promise<void>;
  onTab: (tab: BottomTabId) => void;
};

export function ContactsScreen({live}: {live?: LiveProps}) {
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const run = async (action: () => Promise<void>, failure: string) => {
    if (busy) return;
    setBusy(true);
    setFeedback('');
    try {
      await action();
    } catch {
      setFeedback(failure);
    } finally {
      setBusy(false);
    }
  };

  if (live) {
    return (
      <View style={styles.root}>
        <ScreenHeader title="Contacts" />
        <ScrollView keyboardShouldPersistTaps="handled">
          <TextInput
            accessibilityLabel="Contact username" placeholder="Contact username"
            placeholderTextColor={COLORS.TEXT_MUTED} value={username}
            onChangeText={setUsername} autoCapitalize="none" autoCorrect={false}
            style={styles.contactInput} />
          <Pressable accessibilityRole="button" disabled={busy || !username.trim()}
            onPress={() => run(async () => {
              await live.onRequest(username.trim());
              setUsername('');
              setFeedback('Contact request sent.');
            }, 'Could not send the contact request.')}>
            <Text style={styles.actionText}>Send contact request</Text>
          </Pressable>
          {feedback || live.status ? <Text accessibilityLiveRegion="polite" style={styles.section}>{feedback || live.status}</Text> : null}
          {live.requests.map(request => (
            <ChatRow key={request.id} name={request.counterpartyProfile?.displayName ?? 'GlowTalk contact'}
              preview="Accept contact request" onPress={() => run(() => live.onAccept(request.id), 'Could not accept the request.')} />
          ))}
          {live.contacts.map(contact => (
            <ChatRow key={contact.id}
              name={contact.nickname ?? contact.profile?.displayName ?? 'GlowTalk contact'}
              preview="Open conversation" onPress={() => run(() => live.onOpen(contact), 'Could not open the conversation.')} />
          ))}
        </ScrollView>
        <BottomTabNavigation active="contacts" onSelect={live.onTab} />
      </View>
    );
  }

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
  contactInput: {
    color: COLORS.TEXT_PRIMARY,
    borderColor: COLORS.BORDER,
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 12,
  },
  actionText: {
    color: COLORS.GLOW_GREEN,
    paddingVertical: 14,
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
