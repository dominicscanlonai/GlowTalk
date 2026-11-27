import React, {useRef, useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';

import type {PlainMessage} from '../api';
import {MessageBubble} from '../components/MessageBubble';
import {StatusBarMock} from '../components/StatusBarMock';
import {SecureLockedBubble} from '../components/SecureLockedBubble';
import {SecureUnlockPanel} from '../components/SecureUnlockPanel';
import {VerifiedMessageBubble} from '../components/VerifiedMessageBubble';
import {COLORS, SPACING, TYPOGRAPHY} from '../design/tokens';

type ConversationMode = 'chat' | 'locked' | 'unlock' | 'verified';

type Props = {
  mode?: ConversationMode;
  live?: {
    displayName: string;
    userId: string;
    messages: PlainMessage[];
    status: string;
    onBack: () => void;
    onSend: (body: string) => Promise<void>;
  };
};

const MESSAGES = [
  {id: '1', side: 'left', text: ['Hey! How was your day?'], time: '10:30 AM'},
  {id: '2', side: 'right', text: ['Really good. Just finished', 'the build.'], time: '10:47 AM'},
  {id: '3', side: 'left', text: ['Nice! When are we', 'shipping the update?'], time: '11:03 AM'},
  {id: '4', side: 'right', text: ['Tomorrow morning'], time: '11:26 AM'},
];

export function ConversationScreen({mode = 'chat', live}: Props) {
  const scroll = useRef<ScrollView>(null);
  if (live) {
    return (
      <View style={styles.root}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to chats" hitSlop={12} onPress={live.onBack}>
            <Text style={styles.back}>‹</Text>
          </Pressable>
          <View style={styles.avatarMini}><Text style={styles.avatarLetter}>{live.displayName[0]}</Text></View>
          <View style={styles.headerCopy}>
            <Text style={styles.name}>{live.displayName}</Text>
            <Text style={styles.presence}>Ordinary messaging</Text>
          </View>
        </View>
        <ScrollView ref={scroll} style={styles.scroll} contentContainerStyle={styles.stack}
          onContentSizeChange={() => scroll.current?.scrollToEnd({animated: false})}>
          {live.messages.map(message => (
            <MessageBubble key={message.publicId} side={message.senderUserPublicId === live.userId ? 'right' : 'left'}
              lines={[message.body]} time={new Date(message.createdAt.includes(' ') ? message.createdAt.replace(' ', 'T') + 'Z' : message.createdAt).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})} />
          ))}
        </ScrollView>
        {live.status ? <Text accessibilityLiveRegion="polite" style={styles.placeholder}>{live.status}</Text> : null}
        <Composer onSend={live.onSend} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBarMock />
      <View style={styles.header}>
        <Text style={styles.back}>‹</Text>
        <View style={styles.avatarMini}>
          <Text style={styles.avatarLetter}>A</Text>
        </View>
        <View style={styles.headerCopy}>
          <Text style={styles.name}>Alice Johnson</Text>
          <Text style={styles.presence}>Online</Text>
        </View>
        <Text style={styles.actions}>✆   ⋮</Text>
      </View>

      {mode === 'chat' ? (
        <>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.stack} showsVerticalScrollIndicator={false}>
            {MESSAGES.map(message => (
              <MessageBubble key={message.id} side={message.side as 'left' | 'right'} lines={message.text} time={message.time} />
            ))}
            <MessageBubble
              side="right"
              time="11:31 AM"
              secure={{
                state: 'sent',
                plaintext: 'Meet me at 7 by the side entrance.',
                amountLabel: '0.0001 XLM',
                transactionBound: true,
                caption: 'Local encryption completed and ciphertext envelope stored.',
                statusLabel: 'Sent ✓',
              }}
            />
            <MessageBubble
              side="left"
              time="11:32 AM"
              secure={{
                state: 'locked',
                plaintext: 'Here is the secure launch info you requested.',
                amountLabel: '0.0001 XLM',
                transactionBound: true,
                statusLabel: 'Locked',
              }}
            />
          </ScrollView>
          <Composer />
        </>
      ) : null}

      {mode === 'locked' ? (
        <>
          <SecureLockedBubble />
          <Composer />
        </>
      ) : null}

      {mode === 'unlock' ? <SecureUnlockPanel state="transaction_verifying" /> : null}
      {mode === 'verified' ? <VerifiedMessageBubble /> : null}
    </View>
  );
}

function Composer({onSend}: {onSend?: (body: string) => Promise<void>}) {
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const send = async () => {
    if (!onSend || sending || !body.trim()) return;
    setSending(true);
    setError('');
    try {
      await onSend(body.trim());
      setBody('');
    } catch {
      setError('Send could not be confirmed. Check the conversation before retrying.');
    } finally {
      setSending(false);
    }
  };
  if (onSend) {
    return (
      <View>
        {error ? <Text accessibilityRole="alert" style={styles.placeholder}>{error}</Text> : null}
        <View style={styles.composerRow}>
          <TextInput accessibilityLabel="Message" placeholder="Type a message…"
            placeholderTextColor={COLORS.TEXT_MUTED} value={body} onChangeText={setBody}
            editable={!sending} maxLength={4000}
            style={[styles.inputShell, styles.placeholder, {color: COLORS.TEXT_PRIMARY}]} />
          <Pressable accessibilityRole="button" accessibilityLabel="Send message" hitSlop={4}
            disabled={sending || !body.trim()} onPress={send} style={styles.sendButton}>
            <Text style={styles.sendArrow}>➜</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.composerRow}>
      <View style={styles.attachmentButton}>
        <Text style={styles.attachmentGlyph}>＋</Text>
      </View>
      <View style={styles.inputShell}>
        <Text style={styles.placeholder}>Type a message…</Text>
      </View>
      <View style={styles.sendButton}>
        <Text style={styles.sendArrow}>➜</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.BACKGROUND,
    paddingHorizontal: SPACING[16],
    paddingTop: SPACING[8],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: SPACING[16],
    borderBottomWidth: 1,
    borderBottomColor: COLORS.BORDER_SOFT,
  },
  back: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 24,
    marginRight: SPACING[8],
    opacity: 0.96,
  },
  avatarMini: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1a232c',
    borderWidth: 1,
    borderColor: '#26303a',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING[8],
  },
  avatarLetter: {
    color: COLORS.GLOW_GREEN_HOT,
    fontSize: 12,
    fontWeight: '800',
  },
  headerCopy: {
    flex: 1,
  },
  name: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: TYPOGRAPHY.BODY.fontSize,
    fontWeight: '700',
  },
  presence: {
    color: COLORS.TEXT_MUTED,
    fontSize: TYPOGRAPHY.MICRO.fontSize,
    marginTop: SPACING[4],
  },
  actions: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 12,
    opacity: 0.9,
  },
  scroll: {
    flex: 1,
  },
  stack: {
    paddingVertical: SPACING[16],
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: SPACING[8],
    paddingBottom: SPACING[8],
  },
  attachmentButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.SURFACE_RAISED,
    borderWidth: 1,
    borderColor: COLORS.BORDER,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING[8],
  },
  attachmentGlyph: {
    color: COLORS.TEXT_SECONDARY,
    fontSize: 16,
    fontWeight: '600',
  },
  inputShell: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.SURFACE_RAISED,
    borderWidth: 1,
    borderColor: COLORS.BORDER,
    justifyContent: 'center',
    paddingHorizontal: SPACING[16],
    marginRight: SPACING[8],
  },
  placeholder: {
    color: COLORS.TEXT_MUTED,
    fontSize: TYPOGRAPHY.CAPTION.fontSize,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.SUCCESS_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#3f8a46',
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: {width: 0, height: 0},
    elevation: 3,
  },
  sendArrow: {
    color: '#071008',
    fontSize: 15,
    fontWeight: '800',
  },
});
