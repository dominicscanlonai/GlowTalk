import React from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';

import type {DirectConversation} from '../api';
import type {BottomTabId} from '../components/BottomTabNavigation';
import {BottomTabNavigation} from '../components/BottomTabNavigation';
import {ChatRow} from '../components/ChatRow';
import {StatusBarMock} from '../components/StatusBarMock';
import {COLORS} from '../design/tokens';

const FILTERS = ['All', 'Unread', 'Groups', 'Secure'];
const CHATS = [
  {name: 'Alice Johnson', preview: 'Hey, was it all working?', time: '11:53 AM', badge: '', accent: '#78e35f'},
  {name: 'Dev Team', preview: 'Build 0.2.1 deployed', time: '10:48 AM', badge: '2', accent: '#66d0ff'},
  {name: 'Family Group', preview: 'Mum: Dinner at 7pm', time: '9:47 AM', badge: '', accent: '#f2bf5b'},
  {name: 'Bob Smith', preview: 'Ready when you are', time: '8:47 AM', badge: '', accent: '#9bff78'},
  {name: 'Project Aurora', preview: 'Secure draft ready', time: 'Yesterday', badge: '1', accent: '#ffb36d'},
  {name: 'Crypto Crew', preview: 'Mint window open', time: 'Yesterday', badge: '', accent: '#d58bff'},
];

type LiveProps = {
  conversations: DirectConversation[];
  status: string;
  onOpen: (conversation: DirectConversation) => void;
  onTab: (tab: BottomTabId) => void;
};
export function ChatsScreen({live}: {live?: LiveProps}) {
  return (
    <View style={styles.root}>
      {live ? null : <StatusBarMock />}
      <View style={styles.headerRow}>
        <Text style={styles.title}>Chats</Text>
        {live ? null : <Text style={styles.actions}>⌕   ⋮</Text>}
      </View>
      {live ? null : <View style={styles.filterRow}>
        {FILTERS.map((label, index) => {
          const isActive = index === 0;
          return (
            <View key={label} style={[styles.filterPill, isActive && styles.filterPillActive]}>
              <Text style={[styles.filterText, isActive && styles.filterTextActive]}>{label}</Text>
            </View>
          );
        })}
      </View>}
      <ScrollView style={styles.list} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
        {live ? <>
          {live.status ? <Text accessibilityLiveRegion="polite" style={styles.filterText}>{live.status}</Text> : null}
          {live.conversations.map(conversation => (
            <ChatRow key={conversation.publicId} name={conversation.displayName}
              preview={conversation.preview ?? 'Open conversation'} onPress={() => live.onOpen(conversation)} />
          ))}
        </> : CHATS.map(chat => (
          <ChatRow
            key={chat.name}
            name={chat.name}
            preview={chat.preview}
            meta={chat.time}
            unreadCount={chat.badge || undefined}
            accent={chat.accent}
          />
        ))}
      </ScrollView>
      <BottomTabNavigation active="chats" onSelect={live?.onTab} />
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
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  title: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.45,
  },
  actions: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 12,
    marginTop: 4,
    opacity: 0.92,
  },
  filterRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  filterPill: {
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.SURFACE_RAISED,
    borderWidth: 1,
    borderColor: COLORS.BORDER,
    paddingHorizontal: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  filterPillActive: {
    backgroundColor: '#102314',
    borderColor: '#315e39',
  },
  filterText: {
    color: COLORS.TEXT_MUTED,
    fontSize: 8,
    fontWeight: '700',
  },
  filterTextActive: {
    color: COLORS.GLOW_GREEN_HOT,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 4,
  },
});
