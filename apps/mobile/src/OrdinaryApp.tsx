import React, {useEffect, useState} from 'react';
import {BackHandler, Pressable, SafeAreaView, StatusBar, StyleSheet, Text, View} from 'react-native';

import type {Contact, ContactRequest, DirectConversation, MicroApi, PlainMessage, User} from './api';
import type {BottomTabId} from './components/BottomTabNavigation';
import {BottomTabNavigation} from './components/BottomTabNavigation';
import {ScreenHeader} from './components/ScreenHeader';
import {COLORS} from './design/tokens';
import {ChatsScreen} from './screens/ChatsScreen';
import {ContactsScreen} from './screens/ContactsScreen';
import {ConversationScreen} from './screens/ConversationScreen';
import {LoginScreen} from './screens/LoginScreen';
import {RegisterScreen} from './screens/RegisterScreen';
import {SplashScreen} from './screens/SplashScreen';

type Screen = BottomTabId | 'splash' | 'login' | 'register' | 'conversation';

export function OrdinaryApp({api}: {api: MicroApi}) {
  const [screen, setScreen] = useState<Screen>('splash');
  const [user, setUser] = useState<User>();
  const [conversation, setConversation] = useState<DirectConversation>();
  const [conversations, setConversations] = useState<DirectConversation[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [requests, setRequests] = useState<ContactRequest[]>([]);
  const [status, setStatus] = useState('');
  const [logoutNotice, setLogoutNotice] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setScreen('login'), 900);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (screen !== 'conversation') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setScreen('chats');
      return true;
    });
    return () => subscription.remove();
  }, [screen]);

  useEffect(() => {
    if (!user || (screen !== 'chats' && screen !== 'contacts')) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const update = async () => {
      try {
        if (screen === 'chats') {
          const rows = await api.listDirectConversations();
          if (!active) return;
          setConversations(rows);
          setStatus(rows.length ? '' : 'Open Contacts to start a conversation.');
        } else {
          const [nextContacts, nextRequests] = await Promise.all([
            api.listContacts(), api.listContactRequests('incoming'),
          ]);
          if (!active) return;
          setContacts(nextContacts);
          setRequests(nextRequests.filter(request => request.status === 'pending'));
          setStatus('');
        }
      } catch {
        if (active) setStatus('Could not sync. Retrying when connected.');
      } finally {
        if (active) timer = setTimeout(update, 3000);
      }
    };
    setStatus('Loading…');
    update();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [api, screen, user]);

  const signIn = (identity: User) => {
    setLogoutNotice('');
    setUser(identity);
    setScreen('chats');
  };
  const logout = async () => {
    setUser(undefined);
    setConversation(undefined);
    setConversations([]);
    setContacts([]);
    setRequests([]);
    const result = api.logout();
    setScreen('login');
    try {
      await result;
    } catch {
      setLogoutNotice('Signed out on this device. The server did not confirm sign-out.');
    }
  };
  const open = (item: DirectConversation) => {
    setConversation(item);
    setScreen('conversation');
  };

  let content;
  if (screen === 'splash') {
    content = <SplashScreen />;
  } else if (!user) {
    content = screen === 'register'
      ? <RegisterScreen live={{onSubmit: async input => signIn(await api.register(input)), onSwitch: () => setScreen('login')}} />
      : <LoginScreen live={{onSubmit: async input => signIn(await api.login(input)), onSwitch: () => setScreen('register')}} />;
  } else if (screen === 'chats') {
    content = <ChatsScreen live={{conversations, status, onOpen: open, onTab: setScreen}} />;
  } else if (screen === 'contacts') {
    content = <ContactsScreen live={{
      contacts, requests, status, onTab: setScreen,
      onRequest: async username => { await api.requestContact({recipientUsername: username}); },
      onAccept: async id => {
        await api.acceptContactRequest(id);
        setRequests(current => current.filter(request => request.id !== id));
        setContacts(await api.listContacts());
      },
      onOpen: async contact => {
        const peerId = contact.contactUserPublicId;
        open({
          publicId: await api.openDirectConversation(peerId),
          peerId,
          displayName: contact.nickname ?? contact.profile?.displayName ?? 'GlowTalk contact',
        });
      },
    }} />;
  } else if (screen === 'conversation' && conversation) {
    content = <OrdinaryConversation key={conversation.publicId} api={api} user={user}
      conversation={conversation} onBack={() => setScreen('chats')} />;
  } else if (screen === 'settings' || screen === 'calls' || screen === 'updates') {
    const title = {settings: 'Settings', calls: 'Calls', updates: 'Updates'}[screen];
    content = (
      <View style={styles.panel}>
        <ScreenHeader title={title} />
        {screen === 'settings' ? <Pressable accessibilityRole="button" onPress={logout}>
          <Text style={styles.text}>Sign out</Text>
        </Pressable> : <Text style={styles.text}>{title} are unavailable.</Text>}
        <View style={styles.space} />
        <BottomTabNavigation active={screen} onSelect={setScreen} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="light-content" hidden={screen === 'splash'} />
      {logoutNotice && !user ? <Text accessibilityRole="alert" style={styles.text}>{logoutNotice}</Text> : null}
      {content}
    </SafeAreaView>
  );
}

function OrdinaryConversation({api, user, conversation, onBack}: {
  api: MicroApi; user: User; conversation: DirectConversation; onBack: () => void;
}) {
  const [messages, setMessages] = useState<PlainMessage[]>([]);
  const [status, setStatus] = useState('Loading messages…');

  useEffect(() => {
    let active = true;
    let cursor = 0;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      let interval = 1500;
      try {
        const page = await api.listConversationMessages(conversation.publicId, {sinceId: cursor});
        if (!active) return;
        if (page.nextSinceId !== cursor) {
          cursor = page.nextSinceId;
          setMessages(current => [...current, ...page.messages]);
          if (page.messages.length === 50) interval = 0;
        }
        setStatus('');
      } catch {
        if (active) setStatus('Could not sync messages. Retrying when connected.');
      } finally {
        if (active) timer = setTimeout(poll, interval);
      }
    };
    poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [api, conversation.publicId]);

  return <ConversationScreen live={{
    displayName: conversation.displayName, userId: user.publicId, messages, status, onBack,
    onSend: async body => {
      await api.sendMessage({conversationId: conversation.publicId, recipientUserPublicId: conversation.peerId, body});
    },
  }} />;
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: COLORS.BACKGROUND},
  panel: {flex: 1, padding: 14},
  space: {flex: 1},
  text: {color: COLORS.TEXT_PRIMARY, paddingVertical: 12},
});
