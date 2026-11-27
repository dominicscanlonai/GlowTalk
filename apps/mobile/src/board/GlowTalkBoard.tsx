import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import {COLORS} from '../design/tokens';

const BOARD = {
  width: 1280,
  height: 853,
  leftRailWidth: 118,
  phoneWidth: 147,
  phoneHeight: 344,
  phoneScreenWidth: 131,
  phoneScreenHeight: 318,
  phoneRadius: 16,
  phoneInnerRadius: 12,
  phoneStroke: 2,
  notchWidth: 43,
  notchHeight: 11,
  topLabelHeight: 24,
  topSectionTop: 12,
  rowGap: 26,
  phoneGutter: 14,
  footerHeight: 77,
} as const;

type ScreenId =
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

type MiniPhoneProps = {
  index: number;
  title: string;
  screen: ScreenId;
};

const TOP_ROW: MiniPhoneProps[] = [
  {index: 1, title: 'Splash Screen', screen: 'splash'},
  {index: 2, title: 'Login Screen', screen: 'login'},
  {index: 3, title: 'Register Screen', screen: 'register'},
  {index: 4, title: 'Chats List', screen: 'chats'},
  {index: 5, title: 'Active Conversation', screen: 'conversation'},
  {index: 6, title: 'Locked Secure Message', screen: 'locked'},
];

const BOTTOM_ROW: MiniPhoneProps[] = [
  {index: 7, title: 'Unlock Animation', screen: 'unlock'},
  {index: 8, title: 'Unlocked Verified Message', screen: 'verified'},
  {index: 9, title: 'Contacts Screen', screen: 'contacts'},
  {index: 10, title: 'Calls Screen', screen: 'calls'},
  {index: 11, title: 'Updates Screen', screen: 'updates'},
  {index: 12, title: 'Settings Screen', screen: 'settings'},
  {index: 13, title: 'Wallet Screen', screen: 'wallet'},
  {index: 14, title: 'Security Center', screen: 'security'},
];

const FEATURES = [
  ['Secure Messaging', 'End-to-end encrypted'],
  ['Transaction Bound', 'Payments secure delivery'],
  ['TTL & Disappearing', 'You control the time'],
  ['Self Custody', 'You own your keys'],
  ['Green Verified Flash', 'Proof without exposure'],
  ['Built Different.', 'Because privacy isn\'t optional.'],
] as const;

export function GlowTalkBoard() {
  const {width} = useWindowDimensions();
  const horizontalPadding = 12;
  const scale = Math.min((width - horizontalPadding * 2) / BOARD.width, 1);
  const scaledWidth = BOARD.width * scale;
  const scaledHeight = BOARD.height * scale;

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
      <View style={[styles.scaledFrame, {width: scaledWidth, height: scaledHeight}]}>
        <View
          style={[
            styles.board,
            {
              width: BOARD.width,
              height: BOARD.height,
              transform: [{scale}],
            },
          ]}>
          <View style={styles.boardBackground} />
          <View style={styles.boardGlowTop} />
          <View style={styles.boardGlowBottom} />

          <View style={styles.leftRail}>
            <BrandMark />
            <Text style={styles.brandTitle}>GlowTalk</Text>
            <Text style={styles.brandSub}>Secure. Private. Yours.</Text>
            <Text style={styles.railCopy}>
              Transaction-bound secure messaging powered by Stellar and built for privacy.
            </Text>
            {[
              'Zero-Knowledge\nBacked by default',
              'Payment-Bound\nSecure messaging',
              'TTL Controls\nDisappearing messages',
              'Device Verified\nGreen verified flash',
              'You Own Your Data\nSelf-custody always',
            ].map(item => (
              <View key={item} style={styles.railBulletRow}>
                <View style={styles.railBulletDot} />
                <Text style={styles.railBulletText}>{item}</Text>
              </View>
            ))}
            <Text style={styles.railFoot}>Mockup Design Pack{`\n`}Android (Pixel 8 Pro){`\n`}Dark Theme</Text>
          </View>

          <View style={styles.topRow}>
            {TOP_ROW.map(item => (
              <MiniPhone key={item.index} {...item} />
            ))}
          </View>

          <View style={styles.bottomRow}>
            {BOTTOM_ROW.map(item => (
              <MiniPhone key={item.index} {...item} />
            ))}
          </View>

          <View style={styles.footerStrip}>
            {FEATURES.map(feature => (
              <View key={feature[0]} style={styles.footerFeature}>
                <View style={styles.footerIcon}>
                  <Text style={styles.footerIconText}>⌘</Text>
                </View>
                <View style={styles.footerCopy}>
                  <Text style={styles.footerTitle}>{feature[0]}</Text>
                  <Text style={styles.footerSub}>{feature[1]}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

function MiniPhone({index, title, screen}: MiniPhoneProps) {
  return (
    <View style={styles.phoneModule}>
      <Text style={styles.phoneLabel}>
        <Text style={styles.phoneIndex}>{index}</Text> {title}
      </Text>
      <View style={styles.phoneShell}>
        <View style={styles.notch} />
        <View style={styles.phoneScreen}>{renderScreen(screen)}</View>
      </View>
    </View>
  );
}

function renderScreen(screen: ScreenId) {
  switch (screen) {
    case 'splash':
      return <SplashMiniScreen />;
    case 'login':
      return <AuthMiniScreen mode="login" />;
    case 'register':
      return <AuthMiniScreen mode="register" />;
    case 'chats':
      return <ChatsMiniScreen />;
    case 'conversation':
      return <ConversationMiniScreen mode="conversation" />;
    case 'locked':
      return <ConversationMiniScreen mode="locked" />;
    case 'unlock':
      return <ConversationMiniScreen mode="unlock" />;
    case 'verified':
      return <ConversationMiniScreen mode="verified" />;
    case 'contacts':
      return <ContactsMiniScreen />;
    case 'calls':
      return <CallsMiniScreen />;
    case 'updates':
      return <UpdatesMiniScreen />;
    case 'settings':
      return <SettingsMiniScreen />;
    case 'wallet':
      return <WalletMiniScreen />;
    case 'security':
      return <SecurityMiniScreen />;
    default:
      return null;
  }
}

function BrandMark() {
  return (
    <View style={styles.brandMarkWrap}>
      <View style={styles.brandMarkGlow} />
      <View style={styles.brandMarkOuter}>
        <View style={styles.brandMarkBubble}>
          <View style={styles.brandMarkTail} />
          <Text style={styles.brandMarkLock}>⌂</Text>
        </View>
      </View>
    </View>
  );
}

function MiniStatusBar() {
  return (
    <View style={styles.miniStatusBar}>
      <Text style={styles.miniStatusText}>9:23</Text>
      <View style={styles.miniStatusRight}>
        <Text style={styles.miniStatusText}>5G</Text>
        <Text style={styles.miniStatusText}>◔</Text>
        <Text style={styles.miniStatusText}>▰</Text>
      </View>
    </View>
  );
}

function ScreenHeader({title, subtitle, right = '⌕   ⋮'}: {title: string; subtitle?: string; right?: string}) {
  return (
    <View style={styles.screenHeader}>
      <View>
        <Text style={styles.screenHeaderTitle}>{title}</Text>
        {subtitle ? <Text style={styles.screenHeaderSubtitle}>{subtitle}</Text> : null}
      </View>
      <Text style={styles.screenHeaderRight}>{right}</Text>
    </View>
  );
}

function BottomTabs({active}: {active: string}) {
  const tabs = ['Updates', 'Calls', 'Contacts', 'Chats', 'Settings'];
  return (
    <View style={styles.bottomTabs}>
      {tabs.map(tab => {
        const isActive = tab === active;
        return (
          <View key={tab} style={styles.bottomTabItem}>
            <Text style={[styles.bottomTabIcon, isActive && styles.bottomTabActive]}>◉</Text>
            <Text style={[styles.bottomTabLabel, isActive && styles.bottomTabActive]}>{tab}</Text>
          </View>
        );
      })}
    </View>
  );
}

function SplashMiniScreen() {
  return (
    <View style={styles.splashScreen}>
      <View style={styles.splashOrb} />
      <View style={styles.splashLowerGlow} />
      <View style={styles.splashStars}>
        {Array.from({length: 14}).map((_, index) => (
          <View
            key={index}
            style={[
              styles.star,
              {
                left: 10 + (index * 7) % 104,
                top: 6 + ((index * 19) % 118),
                opacity: 0.3 + (index % 4) * 0.12,
              },
            ]}
          />
        ))}
      </View>
      <View style={styles.splashCenter}>
        <BrandMark />
        <Text style={styles.splashTitle}>GlowTalk</Text>
        <Text style={styles.splashSub}>Secure. Private. Yours.</Text>
      </View>
      <Text style={styles.splashFooter}>Powered by OpenClaw</Text>
    </View>
  );
}

function AuthMiniScreen({mode}: {mode: 'login' | 'register'}) {
  const login = mode === 'login';
  return (
    <View style={styles.screenBase}>
      <MiniStatusBar />
      <View style={styles.authTopLogo}>
        <Text style={styles.authWordmark}>GlowTalk</Text>
        <Text style={styles.authTag}>Secure. Private. Yours.</Text>
      </View>
      <Text style={styles.authHeading}>{login ? 'Welcome Back' : 'Create Your GlowTalk\nAccount'}</Text>
      <Text style={styles.authFine}>{login ? 'Secure. Private. Yours.' : 'Your keys. Your files. Your control.'}</Text>
      <View style={styles.authFields}>
        {(login
          ? ['Email or Username', 'Password']
          : ['Display Name', 'OpenClaw', 'Email', 'Password', 'Confirm Password']
        ).map(label => (
          <View key={label} style={styles.authInput}>
            <Text style={styles.authInputText}>{label}</Text>
          </View>
        ))}
      </View>
      {login ? (
        <Text style={styles.authHelper}>Forgot?</Text>
      ) : (
        <View style={styles.authCheckRow}>
          <View style={styles.authCheckBox} />
          <Text style={styles.authCheckText}>I agree to the Terms & Privacy Policy</Text>
        </View>
      )}
      <View style={styles.authButton}>
        <Text style={styles.authButtonText}>{login ? 'Log In' : 'Create Account'}</Text>
      </View>
      <Text style={styles.authDivider}>or continue with</Text>
      <View style={styles.socialRow}>
        {['G', '', '◎'].map(icon => (
          <View key={icon} style={styles.socialIcon}>
            <Text style={styles.socialIconText}>{icon}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.authFooter}>{login ? "Don't have an account? Register" : 'Already have an account? Log in'}</Text>
    </View>
  );
}

function ChatsMiniScreen() {
  const rows = [
    ['Alice Johnson', 'Hey, was it all working?', '11:53 PM', true],
    ['Dev Team', 'Build 0.2.1 deployed', '10:48 AM', true],
    ['Family Group', 'Mum: Dinner at 7pm', '9:47 AM', false],
    ['Bob Smith', 'Ready whenever', '8:47 AM', false],
    ['Project Aurora', 'Secure draft ready', 'Yesterday', false],
    ['Carol Williams', 'Review scheduled', 'Yesterday', false],
    ['Crypto Crew', 'Mint window open', 'Mon', false],
  ] as const;
  return (
    <View style={styles.screenBaseTabs}>
      <MiniStatusBar />
      <ScreenHeader title="Chats" />
      <View style={styles.filterRow}>
        {['All', 'Unread', 'Groups', 'Secure'].map((item, index) => (
          <View key={item} style={[styles.filterPill, index === 0 && styles.filterPillActive]}>
            <Text style={[styles.filterPillText, index === 0 && styles.filterPillTextActive]}>{item}</Text>
          </View>
        ))}
      </View>
      <View style={styles.listStack}>
        {rows.map(row => (
          <View key={row[0]} style={styles.chatRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{row[0][0]}</Text>
            </View>
            <View style={styles.chatMain}>
              <Text style={styles.chatName}>{row[0]}</Text>
              <Text style={styles.chatPreview}>{row[1]}</Text>
            </View>
            <View style={styles.chatSide}>
              <Text style={styles.chatTime}>{row[2]}</Text>
              {row[3] ? <View style={styles.unreadBadge} /> : <View style={styles.unreadPlaceholder} />}
            </View>
          </View>
        ))}
      </View>
      <BottomTabs active="Chats" />
    </View>
  );
}

function ConversationMiniScreen({mode}: {mode: 'conversation' | 'locked' | 'unlock' | 'verified'}) {
  return (
    <View style={styles.screenBase}>
      <MiniStatusBar />
      <View style={styles.conversationHeader}>
        <Text style={styles.backGlyph}>‹</Text>
        <View style={styles.avatarMini}>
          <Text style={styles.avatarText}>A</Text>
        </View>
        <View style={styles.conversationCopy}>
          <Text style={styles.conversationName}>Alice Johnson</Text>
          <Text style={styles.conversationState}>Online</Text>
        </View>
        <Text style={styles.conversationActions}>✆   ⋮</Text>
      </View>
      {mode === 'conversation' ? (
        <>
          <View style={styles.messageArea}>
            <Bubble side="left" lines={['Hey! How was your day?']} time="10:30 AM" />
            <Bubble side="right" lines={['Really good. Just finished', 'the build.']} time="10:47 AM" />
            <Bubble side="left" lines={['Nice! When are we', 'shipping the update?']} time="11:03 AM" />
            <Bubble side="right" lines={['Tomorrow morning']} time="11:26 AM" />
            <View style={styles.secureBubble}>
              <Text style={styles.secureBubbleIcon}>⌁</Text>
              <View style={styles.secureBubbleCopy}>
                <Text style={styles.secureBubbleTitle}>Secure Message</Text>
                <Text style={styles.secureBubbleMeta}>Encrypted content</Text>
              </View>
              <Text style={styles.secureBubbleTime}>11:32 AM</Text>
            </View>
          </View>
          <ComposerMini />
        </>
      ) : null}
      {mode === 'locked' ? (
        <>
          <LockedCard />
          <ComposerMini />
        </>
      ) : null}
      {mode === 'unlock' ? <UnlockCard /> : null}
      {mode === 'verified' ? <VerifiedCard /> : null}
    </View>
  );
}

function Bubble({side, lines, time}: {side: 'left' | 'right'; lines: string[]; time: string}) {
  const right = side === 'right';
  return (
    <View style={[styles.bubble, right ? styles.bubbleRight : styles.bubbleLeft]}>
      {lines.map(line => (
        <Text key={line} style={[styles.bubbleText, right && styles.bubbleTextRight]}>
          {line}
        </Text>
      ))}
      <Text style={styles.bubbleTime}>{time}</Text>
    </View>
  );
}

function LockedCard() {
  return (
    <View style={styles.centeredPanel}>
      <View style={styles.lockedCardGlow} />
      <View style={styles.lockedCard}>
        <Text style={styles.lockedCardLock}>⌂</Text>
        <Text style={styles.lockedCardTitle}>Secure Message</Text>
        <Text style={styles.lockedCardSub}>Locked</Text>
        <Text style={styles.lockedCardBody}>This message is encrypted and hidden.</Text>
        <Text style={styles.lockedCardFee}>Decrypt to view this message.</Text>
        <Text style={styles.lockedCardAmount}>0.0001 XLM</Text>
        <View style={styles.lockedCardButton}>
          <Text style={styles.lockedCardButtonText}>Decrypt</Text>
        </View>
      </View>
    </View>
  );
}

function UnlockCard() {
  return (
    <View style={styles.centeredPanel}>
      <View style={styles.unlockGlow} />
      <View style={styles.unlockRingOuter}>
        <View style={styles.unlockRingMid}>
          <View style={styles.unlockRingInner}>
            <Text style={styles.unlockLock}>⌂</Text>
          </View>
        </View>
      </View>
      <Text style={styles.unlockText}>Decrypting secure message</Text>
      <Text style={styles.unlockAmount}>0.0001 XLM</Text>
      <View style={styles.unlockProgress}>
        <View style={styles.unlockProgressFill} />
      </View>
      <View style={styles.unlockTicks}>
        <View style={styles.unlockTickActive} />
        <View style={styles.unlockTickActive} />
        <View style={styles.unlockTickMuted} />
      </View>
      <Text style={styles.unlockHelper}>Verifying payment…</Text>
      <Text style={styles.unlockCancel}>Cancel</Text>
    </View>
  );
}

function VerifiedCard() {
  return (
    <View style={styles.centeredPanel}>
      <View style={styles.verifiedGlow} />
      <View style={styles.verifiedCard}>
        <View style={styles.verifiedShield}>
          <Text style={styles.verifiedShieldText}>✓</Text>
        </View>
        <Text style={styles.verifiedTitle}>Verified</Text>
        <Text style={styles.verifiedSub}>Secure message unlocked</Text>
        <Text style={styles.verifiedMeta}>0.0001 XLM{`\n`}Transaction verified</Text>
      </View>
      <View style={styles.verifiedMessageBubble}>
        <Text style={styles.verifiedMessageText}>Here is the secure launch info you requested.</Text>
      </View>
    </View>
  );
}

function ComposerMini() {
  return (
    <View style={styles.composer}>
      <View style={styles.composerField}>
        <Text style={styles.composerPlaceholder}>Type a message…</Text>
        <Text style={styles.composerAttach}>⌁</Text>
      </View>
      <View style={styles.composerMic}>
        <Text style={styles.composerMicText}>◉</Text>
      </View>
    </View>
  );
}

function ContactsMiniScreen() {
  const quick = ['New Chat', 'New Group', 'Add Friend'];
  const recent = ['Alice Johnson', 'Bob Smith', 'Carol Williams', 'David Brown'];
  const groups = ['Dev Team', 'Family Group'];
  return (
    <View style={styles.screenBaseTabs}>
      <MiniStatusBar />
      <ScreenHeader title="Contacts" right="⌕   +" />
      <View style={styles.quickCardRow}>
        {quick.map(item => (
          <QuickAction key={item} label={item} />
        ))}
      </View>
      <SectionTitle label="Favorites" />
      {recent.slice(0, 2).map(name => (
        <ContactRow key={name} name={name} />
      ))}
      <SectionTitle label="Recent" />
      {recent.slice(2).map(name => (
        <ContactRow key={name} name={name} />
      ))}
      <SectionTitle label="Groups" />
      {groups.map(name => (
        <ContactRow key={name} name={name} group />
      ))}
      <BottomTabs active="Contacts" />
    </View>
  );
}

function CallsMiniScreen() {
  const rows = [
    ['Alice Johnson', 'Today, 11:37 AM', '↗'],
    ['Bob Smith', 'Today, 10:19 AM', '↙'],
    ['Carol Williams', 'Yesterday, 8:29 PM', '↗'],
    ['David Brown', 'Yesterday, 5:17 PM', '↗'],
  ] as const;
  return (
    <View style={styles.screenBaseTabs}>
      <MiniStatusBar />
      <ScreenHeader title="Calls" right="⌕   +" />
      <View style={styles.quickCardRow}>
        {['New Call', 'Group Call', 'Call History'].map(item => (
          <QuickAction key={item} label={item} />
        ))}
      </View>
      <SectionTitle label="Recent Calls" />
      {rows.map(row => (
        <View key={row[0]} style={styles.callRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{row[0][0]}</Text>
          </View>
          <View style={styles.chatMain}>
            <Text style={styles.chatName}>{row[0]}</Text>
            <Text style={styles.chatPreview}>{row[1]}</Text>
          </View>
          <Text style={styles.callGlyph}>{row[2]}</Text>
        </View>
      ))}
      <BottomTabs active="Calls" />
    </View>
  );
}

function UpdatesMiniScreen() {
  const channels = ['OpenClaw News', 'GlowTalk Updates', 'Dev Announcements'];
  return (
    <View style={styles.screenBaseTabs}>
      <MiniStatusBar />
      <ScreenHeader title="Updates" right="⌕   ◌" />
      <Text style={styles.sectionPill}>Status</Text>
      <View style={styles.statusRow}>
        {['My Status', 'Alice', 'Bob', 'Dev Team'].map(label => (
          <View key={label} style={styles.statusItem}>
            <View style={styles.statusCircle} />
            <Text style={styles.statusLabel}>{label}</Text>
          </View>
        ))}
      </View>
      <SectionTitle label="Channels" />
      {channels.map(channel => (
        <View key={channel} style={styles.channelRow}>
          <View style={styles.channelDot} />
          <View style={styles.chatMain}>
            <Text style={styles.chatName}>{channel}</Text>
            <Text style={styles.chatPreview}>New story available</Text>
          </View>
          <Text style={styles.chatTime}>10:52 AM</Text>
        </View>
      ))}
      <SectionTitle label="Find Channels" />
      <View style={styles.discoverCard}>
        <Text style={styles.discoverTitle}>Tech News</Text>
        <Text style={styles.discoverSub}>Curated encrypted updates.</Text>
      </View>
      <BottomTabs active="Updates" />
    </View>
  );
}

function SettingsMiniScreen() {
  const rows = ['Account', 'Privacy & Security', 'Wallet', 'Storage & Data', 'Linked Devices', 'Notifications', 'Appearance', 'Language'];
  return (
    <View style={styles.screenBaseTabs}>
      <MiniStatusBar />
      <ScreenHeader title="Settings" right="⌕" />
      <View style={styles.profileCard}>
        <View style={styles.profileAvatar} />
        <View>
          <Text style={styles.chatName}>OpenClaw</Text>
          <Text style={styles.chatPreview}>@joeblow</Text>
        </View>
      </View>
      {rows.map(row => (
        <View key={row} style={styles.settingsRow}>
          <Text style={styles.settingsText}>{row}</Text>
          <Text style={styles.settingsChevron}>›</Text>
        </View>
      ))}
      <BottomTabs active="Settings" />
    </View>
  );
}

function WalletMiniScreen() {
  const tx = [
    ['Secure Send', '-0.00031 XLM'],
    ['Secure Unlock', '-0.00001 XLM'],
    ['Top Up', '+10.00 XLM'],
    ['Secure Send', '-0.00031 XLM'],
  ] as const;
  return (
    <View style={styles.screenBaseTabs}>
      <MiniStatusBar />
      <ScreenHeader title="Wallet" right="⌕" />
      <View style={styles.walletCardGlow} />
      <View style={styles.walletCard}>
        <Text style={styles.walletCardLabel}>Total Balance</Text>
        <Text style={styles.walletBalance}>1,248.94 XLM</Text>
        <Text style={styles.walletUsd}>≈ $329.89 USD</Text>
        <View style={styles.walletActionsRow}>
          {['Send', 'Receive', 'History'].map(label => (
            <View key={label} style={styles.walletActionPill}>
              <Text style={styles.walletActionText}>{label}</Text>
            </View>
          ))}
        </View>
      </View>
      <SectionTitle label="Recent Transactions" />
      {tx.map(item => (
        <View key={item[0] + item[1]} style={styles.walletRow}>
          <View>
            <Text style={styles.chatName}>{item[0]}</Text>
            <Text style={styles.chatPreview}>Today 11:42 PM</Text>
          </View>
          <Text style={styles.walletAmount}>{item[1]}</Text>
        </View>
      ))}
      <BottomTabs active="Settings" />
    </View>
  );
}

function SecurityMiniScreen() {
  const rows = [
    ['Device Verification', 'Verified'],
    ['Secure Session', 'Active'],
    ['Payment Binding', 'Guarded'],
    ['Key Management', 'Healthy'],
    ['Advanced Security', 'On'],
  ] as const;
  return (
    <View style={styles.screenBaseTabs}>
      <MiniStatusBar />
      <ScreenHeader title="Security Center" right="⌕" />
      <View style={styles.securityGlow} />
      <View style={styles.securityHeroCard}>
        <View style={styles.securityShield}>
          <Text style={styles.securityShieldText}>⌂</Text>
        </View>
        <Text style={styles.securityHeroTitle}>AI Secure</Text>
        <Text style={styles.securityHeroSub}>Your account is protected</Text>
      </View>
      {rows.map(row => (
        <View key={row[0]} style={styles.securityRow}>
          <Text style={styles.settingsText}>{row[0]}</Text>
          <Text style={styles.securityStatus}>{row[1]}</Text>
        </View>
      ))}
      <Text style={styles.securityFoot}>Your keys are hidden for your protection. Advanced options are available in Security Center.</Text>
      <BottomTabs active="Settings" />
    </View>
  );
}

function QuickAction({label}: {label: string}) {
  return (
    <View style={styles.quickAction}>
      <View style={styles.quickActionIcon}>
        <Text style={styles.quickActionIconText}>◎</Text>
      </View>
      <Text style={styles.quickActionText}>{label}</Text>
    </View>
  );
}

function SectionTitle({label}: {label: string}) {
  return <Text style={styles.sectionTitle}>{label}</Text>;
}

function ContactRow({name, group}: {name: string; group?: boolean}) {
  return (
    <View style={styles.contactRow}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{name[0]}</Text>
      </View>
      <View style={styles.chatMain}>
        <Text style={styles.chatName}>{name}</Text>
        <Text style={styles.chatPreview}>{group ? 'Encrypted group' : 'Tap to message securely'}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: COLORS.BACKGROUND,
  },
  scrollContent: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  scaledFrame: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  board: {
    backgroundColor: '#030506',
    borderRadius: 22,
    overflow: 'hidden',
  },
  boardBackground: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#040607',
  },
  boardGlowTop: {
    position: 'absolute',
    top: 60,
    left: 320,
    width: 380,
    height: 250,
    backgroundColor: 'rgba(24, 43, 68, 0.18)',
    borderRadius: 200,
  },
  boardGlowBottom: {
    position: 'absolute',
    bottom: 120,
    right: 120,
    width: 420,
    height: 240,
    backgroundColor: 'rgba(11, 24, 17, 0.28)',
    borderRadius: 200,
  },
  leftRail: {
    position: 'absolute',
    left: 18,
    top: 32,
    width: BOARD.leftRailWidth,
  },
  brandMarkWrap: {
    width: 74,
    height: 74,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  brandMarkGlow: {
    position: 'absolute',
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: 'rgba(102, 222, 71, 0.18)',
  },
  brandMarkOuter: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: COLORS.GLOW_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandMarkBubble: {
    width: 28,
    height: 24,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.GLOW_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  brandMarkTail: {
    position: 'absolute',
    bottom: -6,
    left: 8,
    width: 8,
    height: 8,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    borderColor: COLORS.GLOW_GREEN,
    transform: [{rotate: '45deg'}],
    backgroundColor: '#040607',
  },
  brandMarkLock: {
    color: COLORS.GLOW_GREEN_HOT,
    fontSize: 11,
    fontWeight: '800',
  },
  brandTitle: {
    color: '#f1f4f7',
    fontSize: 18,
    fontWeight: '700',
    marginTop: 6,
  },
  brandSub: {
    color: COLORS.GLOW_GREEN_HOT,
    fontSize: 10,
    marginTop: 4,
  },
  railCopy: {
    color: '#d7dee5',
    fontSize: 8,
    lineHeight: 12,
    marginTop: 18,
  },
  railBulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 14,
  },
  railBulletDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: COLORS.GLOW_GREEN_HOT,
    marginTop: 4,
    marginRight: 6,
  },
  railBulletText: {
    flex: 1,
    color: '#d3dae1',
    fontSize: 7,
    lineHeight: 10,
  },
  railFoot: {
    color: '#8d969e',
    fontSize: 7,
    lineHeight: 10,
    marginTop: 18,
  },
  topRow: {
    position: 'absolute',
    left: 142,
    top: BOARD.topSectionTop,
    flexDirection: 'row',
    gap: BOARD.phoneGutter,
  },
  bottomRow: {
    position: 'absolute',
    left: 22,
    top: BOARD.topSectionTop + BOARD.topLabelHeight + BOARD.phoneHeight + BOARD.rowGap,
    flexDirection: 'row',
    gap: BOARD.phoneGutter,
  },
  phoneModule: {
    width: BOARD.phoneWidth,
  },
  phoneLabel: {
    height: BOARD.topLabelHeight,
    color: '#f0f5f6',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  phoneIndex: {
    color: COLORS.GLOW_GREEN_HOT,
    fontWeight: '800',
  },
  phoneShell: {
    width: BOARD.phoneWidth,
    height: BOARD.phoneHeight,
    borderRadius: BOARD.phoneRadius,
    borderWidth: BOARD.phoneStroke,
    borderColor: '#aeb7c2',
    backgroundColor: '#080b0f',
    paddingHorizontal: 8,
    paddingTop: 13,
    paddingBottom: 8,
    overflow: 'hidden',
  },
  notch: {
    position: 'absolute',
    top: 8,
    left: '50%',
    marginLeft: -BOARD.notchWidth / 2,
    width: BOARD.notchWidth,
    height: BOARD.notchHeight,
    borderRadius: 10,
    backgroundColor: '#020304',
    zIndex: 5,
  },
  phoneScreen: {
    width: BOARD.phoneScreenWidth,
    height: BOARD.phoneScreenHeight,
    marginTop: 13,
    borderRadius: BOARD.phoneInnerRadius,
    overflow: 'hidden',
    backgroundColor: '#070a0d',
  },
  screenBase: {
    flex: 1,
    backgroundColor: '#070a0d',
    paddingHorizontal: 10,
    paddingTop: 8,
  },
  screenBaseTabs: {
    flex: 1,
    backgroundColor: '#070a0d',
    paddingHorizontal: 10,
    paddingTop: 8,
    justifyContent: 'space-between',
  },
  miniStatusBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  miniStatusText: {
    color: '#edf3f6',
    fontSize: 6,
    fontWeight: '700',
  },
  miniStatusRight: {
    flexDirection: 'row',
    gap: 4,
  },
  screenHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  screenHeaderTitle: {
    color: '#f3f7f7',
    fontSize: 11,
    fontWeight: '700',
  },
  screenHeaderSubtitle: {
    color: '#8d969e',
    fontSize: 6,
    marginTop: 1,
  },
  screenHeaderRight: {
    color: '#f3f7f7',
    fontSize: 7,
    marginTop: 2,
  },
  splashScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#070a0d',
  },
  splashOrb: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: 'rgba(102, 222, 71, 0.18)',
    top: 80,
  },
  splashLowerGlow: {
    position: 'absolute',
    width: 140,
    height: 90,
    borderRadius: 50,
    backgroundColor: 'rgba(21, 78, 48, 0.22)',
    bottom: 32,
  },
  splashStars: {
    ...StyleSheet.absoluteFill,
  },
  star: {
    position: 'absolute',
    width: 2,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#c8d0d7',
  },
  splashCenter: {
    alignItems: 'center',
    marginTop: 10,
  },
  splashTitle: {
    color: '#f4f7f8',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 8,
  },
  splashSub: {
    color: COLORS.GLOW_GREEN_HOT,
    fontSize: 5.4,
    marginTop: 2,
  },
  splashFooter: {
    position: 'absolute',
    bottom: 16,
    color: '#a4adb5',
    fontSize: 5.4,
  },
  authTopLogo: {
    marginTop: 4,
    alignItems: 'center',
  },
  authWordmark: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '700',
  },
  authTag: {
    color: COLORS.GLOW_GREEN_HOT,
    fontSize: 4.8,
    marginTop: 2,
  },
  authHeading: {
    color: '#f3f6f7',
    fontSize: 11,
    lineHeight: 13,
    fontWeight: '700',
    marginTop: 16,
  },
  authFine: {
    color: '#8d969e',
    fontSize: 5.5,
    marginTop: 4,
  },
  authFields: {
    marginTop: 10,
    gap: 6,
  },
  authInput: {
    width: 110,
    height: 22,
    borderRadius: 7,
    backgroundColor: '#13181e',
    borderWidth: 1,
    borderColor: '#262c34',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  authInputText: {
    color: '#7f8892',
    fontSize: 5.6,
  },
  authHelper: {
    color: COLORS.GLOW_GREEN_HOT,
    fontSize: 5.4,
    alignSelf: 'flex-end',
    marginTop: 5,
  },
  authCheckRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
    marginTop: 6,
  },
  authCheckBox: {
    width: 7,
    height: 7,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: '#4b535d',
    marginTop: 1,
  },
  authCheckText: {
    flex: 1,
    color: '#7f8892',
    fontSize: 4.8,
    lineHeight: 6,
  },
  authButton: {
    width: 76,
    height: 18,
    borderRadius: 7,
    backgroundColor: COLORS.GLOW_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginTop: 11,
  },
  authButtonText: {
    color: '#081008',
    fontSize: 5.8,
    fontWeight: '800',
  },
  authDivider: {
    color: '#7f8892',
    fontSize: 4.8,
    alignSelf: 'center',
    marginTop: 10,
  },
  socialRow: {
    flexDirection: 'row',
    alignSelf: 'center',
    gap: 10,
    marginTop: 7,
  },
  socialIcon: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#12161b',
    borderWidth: 1,
    borderColor: '#252b32',
    alignItems: 'center',
    justifyContent: 'center',
  },
  socialIconText: {
    color: '#e8edf0',
    fontSize: 6,
    fontWeight: '700',
  },
  authFooter: {
    color: '#7f8892',
    fontSize: 4.8,
    alignSelf: 'center',
    marginTop: 14,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 4,
    marginBottom: 4,
  },
  filterPill: {
    height: 14,
    borderRadius: 7,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: '#252b32',
    backgroundColor: '#12161b',
    justifyContent: 'center',
  },
  filterPillActive: {
    backgroundColor: '#13251a',
    borderColor: '#3e7144',
  },
  filterPillText: {
    color: '#8d969e',
    fontSize: 4.8,
    fontWeight: '700',
  },
  filterPillTextActive: {
    color: COLORS.GLOW_GREEN_HOT,
  },
  listStack: {
    flex: 1,
  },
  chatRow: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#11161b',
  },
  avatar: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#30413a',
    backgroundColor: '#102116',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 7,
  },
  avatarText: {
    color: COLORS.GLOW_GREEN_HOT,
    fontSize: 6,
    fontWeight: '800',
  },
  chatMain: {
    flex: 1,
  },
  chatName: {
    color: '#f2f6f6',
    fontSize: 6.4,
    fontWeight: '700',
  },
  chatPreview: {
    color: '#8d969e',
    fontSize: 5.2,
    marginTop: 2,
  },
  chatSide: {
    width: 30,
    alignItems: 'flex-end',
  },
  chatTime: {
    color: '#8d969e',
    fontSize: 4.8,
  },
  unreadBadge: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: COLORS.GLOW_GREEN,
    marginTop: 4,
  },
  unreadPlaceholder: {
    height: 11,
    marginTop: 4,
  },
  bottomTabs: {
    height: 30,
    borderTopWidth: 1,
    borderTopColor: '#11161b',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingTop: 4,
    paddingBottom: 2,
  },
  bottomTabItem: {
    flex: 1,
    alignItems: 'center',
  },
  bottomTabIcon: {
    color: '#73808a',
    fontSize: 6,
  },
  bottomTabLabel: {
    color: '#73808a',
    fontSize: 4.8,
    marginTop: 1,
  },
  bottomTabActive: {
    color: COLORS.GLOW_GREEN_HOT,
  },
  conversationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#11161b',
  },
  backGlyph: {
    color: '#f2f6f6',
    fontSize: 12,
    marginRight: 5,
  },
  avatarMini: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#2b333a',
    backgroundColor: '#172026',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  conversationCopy: {
    flex: 1,
  },
  conversationName: {
    color: '#f3f6f6',
    fontSize: 6.4,
    fontWeight: '700',
  },
  conversationState: {
    color: '#8d969e',
    fontSize: 4.8,
    marginTop: 1,
  },
  conversationActions: {
    color: '#f3f6f6',
    fontSize: 6,
  },
  messageArea: {
    flex: 1,
    paddingTop: 8,
    gap: 6,
  },
  bubble: {
    maxWidth: 77,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  bubbleLeft: {
    alignSelf: 'flex-start',
    backgroundColor: '#12171d',
  },
  bubbleRight: {
    alignSelf: 'flex-end',
    backgroundColor: '#1d3d22',
  },
  bubbleText: {
    color: '#edf2f5',
    fontSize: 5.8,
    lineHeight: 7.4,
  },
  bubbleTextRight: {
    color: '#f4fff4',
  },
  bubbleTime: {
    color: '#8d969e',
    fontSize: 4.6,
    marginTop: 3,
    textAlign: 'right',
  },
  secureBubble: {
    width: 80,
    minHeight: 28,
    borderRadius: 10,
    backgroundColor: '#481619',
    borderWidth: 1,
    borderColor: '#6f2e34',
    paddingHorizontal: 7,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  secureBubbleIcon: {
    color: '#ff6c77',
    fontSize: 7,
  },
  secureBubbleCopy: {
    flex: 1,
  },
  secureBubbleTitle: {
    color: '#ff8d96',
    fontSize: 5.4,
    fontWeight: '700',
  },
  secureBubbleMeta: {
    color: '#d39aa0',
    fontSize: 4.6,
  },
  secureBubbleTime: {
    color: '#b68488',
    fontSize: 4.4,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingBottom: 4,
  },
  composerField: {
    flex: 1,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#12161b',
    borderWidth: 1,
    borderColor: '#252b32',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 7,
  },
  composerPlaceholder: {
    color: '#7f8892',
    fontSize: 5,
  },
  composerAttach: {
    color: '#9ba5ac',
    fontSize: 6,
  },
  composerMic: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.GLOW_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerMicText: {
    color: '#081008',
    fontSize: 6,
    fontWeight: '800',
  },
  centeredPanel: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockedCardGlow: {
    position: 'absolute',
    width: 90,
    height: 150,
    borderRadius: 18,
    backgroundColor: 'rgba(232, 75, 79, 0.18)',
  },
  lockedCard: {
    width: 79,
    height: 145,
    borderRadius: 10,
    backgroundColor: '#4c171a',
    borderWidth: 1,
    borderColor: '#6e2a30',
    alignItems: 'center',
    paddingTop: 16,
    paddingHorizontal: 8,
  },
  lockedCardLock: {
    color: '#ff7681',
    fontSize: 20,
    fontWeight: '800',
  },
  lockedCardTitle: {
    color: '#ffd5d8',
    fontSize: 7,
    fontWeight: '700',
    marginTop: 10,
  },
  lockedCardSub: {
    color: '#ff9097',
    fontSize: 6,
    marginTop: 4,
  },
  lockedCardBody: {
    color: '#dfb0b5',
    fontSize: 5,
    lineHeight: 6.4,
    textAlign: 'center',
    marginTop: 10,
  },
  lockedCardFee: {
    color: '#dfb0b5',
    fontSize: 5,
    lineHeight: 6.4,
    textAlign: 'center',
    marginTop: 8,
  },
  lockedCardAmount: {
    color: '#fff4f4',
    fontSize: 10,
    fontWeight: '800',
    marginTop: 10,
  },
  lockedCardButton: {
    marginTop: 11,
    width: 52,
    height: 17,
    borderRadius: 5,
    backgroundColor: '#ff5661',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockedCardButtonText: {
    color: '#fff5f6',
    fontSize: 5.4,
    fontWeight: '800',
  },
  unlockGlow: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(232, 75, 79, 0.16)',
    top: 88,
  },
  unlockRingOuter: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 1,
    borderColor: 'rgba(232, 75, 79, 0.36)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unlockRingMid: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 1,
    borderColor: 'rgba(232, 75, 79, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unlockRingInner: {
    width: 31,
    height: 31,
    borderRadius: 15.5,
    backgroundColor: '#2b0e11',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unlockLock: {
    color: '#ff6b76',
    fontSize: 11,
    fontWeight: '800',
  },
  unlockText: {
    color: '#ffd5d8',
    fontSize: 6.4,
    fontWeight: '700',
    marginTop: 14,
  },
  unlockAmount: {
    color: '#fff1f2',
    fontSize: 10,
    fontWeight: '800',
    marginTop: 8,
  },
  unlockProgress: {
    width: 82,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#43161a',
    marginTop: 14,
    overflow: 'hidden',
  },
  unlockProgressFill: {
    width: 54,
    height: 5,
    backgroundColor: '#ff5b65',
  },
  unlockTicks: {
    flexDirection: 'row',
    gap: 5,
    marginTop: 9,
  },
  unlockTickActive: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#ff747d',
  },
  unlockTickMuted: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#532126',
  },
  unlockHelper: {
    color: '#9d8488',
    fontSize: 5.2,
    marginTop: 9,
  },
  unlockCancel: {
    color: '#d3dbe2',
    fontSize: 5.4,
    marginTop: 10,
  },
  verifiedGlow: {
    position: 'absolute',
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: 'rgba(102, 222, 71, 0.18)',
    top: 86,
  },
  verifiedCard: {
    width: 84,
    height: 88,
    borderRadius: 10,
    backgroundColor: '#13251a',
    borderWidth: 1,
    borderColor: '#2f6836',
    alignItems: 'center',
    paddingTop: 14,
  },
  verifiedShield: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#18331f',
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedShieldText: {
    color: COLORS.GLOW_GREEN_HOT,
    fontSize: 10,
    fontWeight: '800',
  },
  verifiedTitle: {
    color: '#f2fff2',
    fontSize: 7,
    fontWeight: '800',
    marginTop: 8,
  },
  verifiedSub: {
    color: '#b2d0b7',
    fontSize: 5.2,
    marginTop: 4,
  },
  verifiedMeta: {
    color: '#d5ffd9',
    fontSize: 5,
    marginTop: 10,
    textAlign: 'center',
  },
  verifiedMessageBubble: {
    alignSelf: 'flex-start',
    marginLeft: 8,
    marginTop: 12,
    maxWidth: 72,
    borderRadius: 10,
    backgroundColor: '#1d3521',
    borderWidth: 1,
    borderColor: '#2a5b32',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  verifiedMessageText: {
    color: '#f4fff4',
    fontSize: 5.4,
    lineHeight: 6.8,
  },
  quickCardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
    marginBottom: 6,
  },
  quickAction: {
    width: 36,
    alignItems: 'center',
  },
  quickActionIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: '#12161b',
    borderWidth: 1,
    borderColor: '#252b32',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickActionIconText: {
    color: COLORS.GLOW_GREEN_HOT,
    fontSize: 8,
  },
  quickActionText: {
    color: '#cad3d9',
    fontSize: 4.8,
    textAlign: 'center',
    marginTop: 3,
  },
  sectionTitle: {
    color: '#8d969e',
    fontSize: 5.2,
    fontWeight: '700',
    marginBottom: 3,
    marginTop: 3,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 22,
  },
  callRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 24,
  },
  callGlyph: {
    color: COLORS.GLOW_GREEN_HOT,
    fontSize: 8,
  },
  sectionPill: {
    color: '#8d969e',
    fontSize: 5.2,
    fontWeight: '700',
    marginBottom: 4,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  statusItem: {
    alignItems: 'center',
    width: 24,
  },
  statusCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#2f6836',
    backgroundColor: '#16281d',
  },
  statusLabel: {
    color: '#cad3d9',
    fontSize: 4.8,
    marginTop: 3,
    textAlign: 'center',
  },
  channelRow: {
    minHeight: 22,
    flexDirection: 'row',
    alignItems: 'center',
  },
  channelDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#1f3b21',
    borderWidth: 1,
    borderColor: '#2f6836',
    marginRight: 6,
  },
  discoverCard: {
    borderRadius: 8,
    backgroundColor: '#11161b',
    borderWidth: 1,
    borderColor: '#252b32',
    paddingHorizontal: 7,
    paddingVertical: 6,
    marginTop: 2,
  },
  discoverTitle: {
    color: '#f2f6f6',
    fontSize: 6,
    fontWeight: '700',
  },
  discoverSub: {
    color: '#8d969e',
    fontSize: 4.8,
    marginTop: 2,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: '#12161b',
    borderWidth: 1,
    borderColor: '#252b32',
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginBottom: 6,
  },
  profileAvatar: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#2f6836',
    marginRight: 7,
  },
  settingsRow: {
    minHeight: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  settingsText: {
    color: '#edf2f5',
    fontSize: 5.8,
  },
  settingsChevron: {
    color: '#7e8790',
    fontSize: 7,
  },
  walletCardGlow: {
    position: 'absolute',
    top: 44,
    left: 18,
    width: 100,
    height: 90,
    backgroundColor: 'rgba(102, 222, 71, 0.16)',
    borderRadius: 20,
  },
  walletCard: {
    width: 111,
    height: 85,
    borderRadius: 11,
    paddingHorizontal: 9,
    paddingTop: 9,
    backgroundColor: '#183c22',
    borderWidth: 1,
    borderColor: '#2f6836',
    marginBottom: 6,
  },
  walletCardLabel: {
    color: '#c3e3c9',
    fontSize: 4.8,
  },
  walletBalance: {
    color: '#f4fff4',
    fontSize: 11,
    fontWeight: '800',
    marginTop: 5,
  },
  walletUsd: {
    color: '#d0f2d5',
    fontSize: 4.8,
    marginTop: 3,
  },
  walletActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  walletActionPill: {
    width: 30,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(7, 10, 13, 0.34)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletActionText: {
    color: '#ecf8ee',
    fontSize: 4.8,
    fontWeight: '700',
  },
  walletRow: {
    minHeight: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  walletAmount: {
    color: '#dbffe0',
    fontSize: 5.4,
    fontWeight: '700',
  },
  securityGlow: {
    position: 'absolute',
    top: 48,
    left: 17,
    width: 100,
    height: 72,
    borderRadius: 18,
    backgroundColor: 'rgba(102, 222, 71, 0.14)',
  },
  securityHeroCard: {
    width: 112,
    height: 65,
    borderRadius: 11,
    backgroundColor: '#121d15',
    borderWidth: 1,
    borderColor: '#254e2c',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 5,
  },
  securityShield: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#2f6836',
    alignItems: 'center',
    justifyContent: 'center',
  },
  securityShieldText: {
    color: COLORS.GLOW_GREEN_HOT,
    fontSize: 9,
    fontWeight: '800',
  },
  securityHeroTitle: {
    color: '#eef7ef',
    fontSize: 6.8,
    fontWeight: '700',
    marginTop: 6,
  },
  securityHeroSub: {
    color: '#b9d5bd',
    fontSize: 4.8,
    marginTop: 2,
  },
  securityRow: {
    minHeight: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  securityStatus: {
    color: COLORS.GLOW_GREEN_HOT,
    fontSize: 5,
    fontWeight: '700',
  },
  securityFoot: {
    color: '#8d969e',
    fontSize: 4.8,
    lineHeight: 6,
    marginTop: 4,
  },
  footerStrip: {
    position: 'absolute',
    left: 160,
    right: 20,
    bottom: 12,
    height: BOARD.footerHeight - 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#20272d',
    backgroundColor: '#0a0e12',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  footerFeature: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 170,
  },
  footerIcon: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2b6731',
    backgroundColor: '#112016',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  footerIconText: {
    color: COLORS.GLOW_GREEN_HOT,
    fontSize: 9,
    fontWeight: '700',
  },
  footerCopy: {
    flex: 1,
  },
  footerTitle: {
    color: '#eef5f6',
    fontSize: 8,
    fontWeight: '700',
  },
  footerSub: {
    color: '#8d969e',
    fontSize: 6,
    marginTop: 2,
  },
});
