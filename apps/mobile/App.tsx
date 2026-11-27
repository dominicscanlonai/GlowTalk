import React, {useEffect, useMemo, useRef, useState} from 'react';
import {NativeModules, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View} from 'react-native';

import {ChatsScreen} from './src/screens/ChatsScreen';
import {ContactsScreen} from './src/screens/ContactsScreen';
import {ConversationScreen} from './src/screens/ConversationScreen';
import {CallsScreen} from './src/screens/CallsScreen';
import {LockedSecureMessageScreen} from './src/screens/LockedSecureMessageScreen';
import {LoginScreen} from './src/screens/LoginScreen';
import {RegisterScreen} from './src/screens/RegisterScreen';
import {SecurityCenterScreen} from './src/screens/SecurityCenterScreen';
import {SettingsScreen} from './src/screens/SettingsScreen';
import {SplashScreen} from './src/screens/SplashScreen';
import {UnlockFlowScreen} from './src/screens/UnlockFlowScreen';
import {UpdatesScreen} from './src/screens/UpdatesScreen';
import {VerifiedMessageScreen} from './src/screens/VerifiedMessageScreen';
import {WalletScreen} from './src/screens/WalletScreen';
import {COLORS} from './src/design/tokens';
import {createMicroApi} from './src/api';
import {OrdinaryApp} from './src/OrdinaryApp';

type NativeMicroTransport = {
  origin: string;
  request: (url: string, method: string, headers: Record<string, string>, body: string | null) =>
    Promise<{status: number; body: string}>;
};
const transport = NativeModules.GlowTalkMicroTransport as NativeMicroTransport | undefined;
const micro = transport?.origin ? createMicroApi({
  origin: transport.origin,
  refreshOnUnauthorized: true,
  fetch: async (url, request) => {
    const response = await transport.request(url, request.method, request.headers, request.body ?? null);
    return {status: response.status, json: async () => JSON.parse(response.body)};
  },
}) : undefined;

const REVIEW_MODE = true;
const DEFAULT_CLEAN_MODE = true;

type ScreenKey =
  | 'splash'
  | 'login'
  | 'register'
  | 'chats'
  | 'conversation'
  | 'locked'
  | 'unlock'
  | 'verified'
  | 'contacts'
  | 'calls'
  | 'updates'
  | 'settings'
  | 'wallet'
  | 'security';

const SCREEN_OPTIONS: Array<{key: ScreenKey; label: string}> = [
  {key: 'splash', label: 'Splash'},
  {key: 'login', label: 'Login'},
  {key: 'register', label: 'Register'},
  {key: 'chats', label: 'Chats'},
  {key: 'conversation', label: 'Conversation'},
  {key: 'locked', label: 'Locked'},
  {key: 'unlock', label: 'Unlock'},
  {key: 'verified', label: 'Verified'},
  {key: 'contacts', label: 'Contacts'},
  {key: 'calls', label: 'Calls'},
  {key: 'updates', label: 'Updates'},
  {key: 'settings', label: 'Settings'},
  {key: 'wallet', label: 'Wallet'},
  {key: 'security', label: 'Security'},
];

function App() {
  return micro ? <OrdinaryApp api={micro} /> : <ReviewApp />;
}

function ReviewApp() {
  const [activeScreen, setActiveScreen] = useState<ScreenKey>('splash');
  const [cleanMode, setCleanMode] = useState(DEFAULT_CLEAN_MODE);
  const tapCountRef = useRef(0);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const registerHiddenTap = () => {
    tapCountRef.current += 1;
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
    }
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      setCleanMode(false);
      return;
    }
    resetTimerRef.current = setTimeout(() => {
      tapCountRef.current = 0;
    }, 1400);
  };

  const content = useMemo(() => {
    switch (activeScreen) {
      case 'splash':
        return <SplashScreen />;
      case 'login':
        return <LoginScreen />;
      case 'register':
        return <RegisterScreen />;
      case 'chats':
        return <ChatsScreen />;
      case 'conversation':
        return <ConversationScreen mode="chat" />;
      case 'locked':
        return <LockedSecureMessageScreen />;
      case 'unlock':
        return <UnlockFlowScreen />;
      case 'verified':
        return <VerifiedMessageScreen />;
      case 'contacts':
        return <ContactsScreen />;
      case 'calls':
        return <CallsScreen />;
      case 'updates':
        return <UpdatesScreen />;
      case 'settings':
        return <SettingsScreen />;
      case 'wallet':
        return <WalletScreen />;
      case 'security':
        return <SecurityCenterScreen />;
      default:
        return <ChatsScreen />;
    }
  }, [activeScreen]);

  return (
    <>
      <StatusBar
        barStyle="light-content"
        backgroundColor={COLORS.BACKGROUND}
        hidden={activeScreen === 'splash'}
      />
      <SafeAreaView style={styles.safeArea}>
        {REVIEW_MODE && !cleanMode ? (
          <View style={styles.selectorShell}>
            <View style={styles.selectorHeader}>
              <Text style={styles.selectorTitle}>GlowTalk demo · sample data</Text>
              <TouchableOpacity onPress={() => setCleanMode(true)} style={styles.cleanButton}>
                <Text style={styles.cleanButtonText}>Clean mode</Text>
              </TouchableOpacity>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.selectorRow}>
              {SCREEN_OPTIONS.map(option => {
                const active = option.key === activeScreen;
                return (
                  <TouchableOpacity
                    key={option.key}
                    style={[styles.selectorChip, active && styles.selectorChipActive]}
                    onPress={() => {
                      setActiveScreen(option.key);
                      setCleanMode(true);
                    }}>
                    <Text style={[styles.selectorChipText, active && styles.selectorChipTextActive]}>{option.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        ) : null}
        <View style={styles.screenContainer}>{content}</View>
        {REVIEW_MODE && cleanMode ? (
          <TouchableOpacity style={styles.hiddenHotspot} onPress={registerHiddenTap} activeOpacity={1} />
        ) : null}
      </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.BACKGROUND,
  },
  selectorShell: {
    paddingTop: 6,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.BORDER_SOFT,
    backgroundColor: '#070b0f',
  },
  selectorHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  selectorTitle: {
    color: COLORS.TEXT_SECONDARY,
    fontSize: 10,
    fontWeight: '700',
  },
  cleanButton: {
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2f6836',
    backgroundColor: '#13251a',
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  cleanButtonText: {
    color: COLORS.GLOW_GREEN_HOT,
    fontSize: 9,
    fontWeight: '700',
  },
  selectorRow: {
    paddingBottom: 6,
    paddingRight: 10,
  },
  selectorChip: {
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: COLORS.BORDER,
    backgroundColor: COLORS.SURFACE_RAISED,
    justifyContent: 'center',
    paddingHorizontal: 10,
    marginRight: 6,
  },
  selectorChipActive: {
    backgroundColor: '#13251a',
    borderColor: '#3e7144',
  },
  selectorChipText: {
    color: COLORS.TEXT_MUTED,
    fontSize: 9,
    fontWeight: '700',
  },
  selectorChipTextActive: {
    color: COLORS.GLOW_GREEN_HOT,
  },
  screenContainer: {
    flex: 1,
  },
  hiddenHotspot: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 140,
    height: 120,
    backgroundColor: 'transparent',
    zIndex: 999,
  },
});

export default App;
