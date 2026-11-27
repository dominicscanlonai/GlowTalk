import React, {useEffect, useMemo, useRef, useState} from 'react';
import {AccessibilityInfo, Animated, Easing, StyleSheet, Text, View} from 'react-native';

import {COLORS, RADII, SPACING, TYPOGRAPHY} from '../design/tokens';

export type SecureMessageVisualState =
  | 'plaintext'
  | 'encrypting'
  | 'encrypted'
  | 'sending'
  | 'sent'
  | 'locked'
  | 'verifying'
  | 'transaction_verifying'
  | 'decrypting'
  | 'verified'
  | 'failed';

type SecureMessageVisualTone = 'green' | 'red' | 'neutral';

type SecureMessageVisualModel = {
  state: SecureMessageVisualState;
  plaintext?: string;
  ciphertextPreview?: string;
  statusLabel?: string;
  caption?: string;
  amountLabel?: string;
  transactionBound?: boolean;
  tone?: SecureMessageVisualTone;
};

export function MessageBubble({
  side,
  lines,
  time,
  secure,
}: {
  side: 'left' | 'right';
  lines?: string[];
  time: string;
  secure?: SecureMessageVisualModel;
}) {
  const isRight = side === 'right';
  const reduceMotion = useReducedMotion();
  const glow = useRef(new Animated.Value(secure ? glowTargetForState(secure.state) : 0)).current;
  const settle = useRef(new Animated.Value(1)).current;
  const displayValue = useRef(new Animated.Value(secure && needsMorph(secure.state) ? 0 : 1)).current;
  const [displayText, setDisplayText] = useState(() => currentDisplayText(secure));

  const ciphertextPreview = useMemo(() => {
    if (!secure) return null;
    return secure.ciphertextPreview || buildCiphertextPreview(secure.plaintext || lines?.join(' ') || 'Secure Message');
  }, [secure, lines]);

  useEffect(() => {
    if (!secure) return;
    const nextGlow = glowTargetForState(secure.state);
    Animated.timing(glow, {
      toValue: nextGlow,
      duration: reduceMotion ? 120 : 220,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();

    if (secure.state === 'verified') {
      settle.setValue(reduceMotion ? 0.9 : 0.82);
      Animated.timing(settle, {
        toValue: 1,
        duration: reduceMotion ? 160 : 520,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    } else {
      settle.setValue(1);
    }
  }, [glow, reduceMotion, secure, settle]);

  useEffect(() => {
    if (!secure) {
      setDisplayText(lines?.join('\n') || '');
      return;
    }
    const plain = secure.plaintext || lines?.join(' ') || 'Secure message';
    const cipher = ciphertextPreview || buildCiphertextPreview(plain);

    if (!needsMorph(secure.state) || reduceMotion) {
      displayValue.stopAnimation();
      displayValue.setValue(secure.state === 'decrypting' ? 0 : 1);
      setDisplayText(currentDisplayText({...secure, plaintext: plain, ciphertextPreview: cipher}));
      return;
    }

    const frames = secure.state === 'encrypting'
      ? buildEncryptFrames(plain, cipher)
      : buildDecryptFrames(plain, cipher);
    let frameIndex = 0;
    setDisplayText(frames[0] || cipher);
    displayValue.setValue(0);
    const interval = setInterval(() => {
      frameIndex += 1;
      if (frameIndex >= frames.length) {
        clearInterval(interval);
        setDisplayText(frames[frames.length - 1] || plain);
        displayValue.setValue(1);
        return;
      }
      setDisplayText(frames[frameIndex]);
    }, reduceMotion ? 80 : 48);

    Animated.timing(displayValue, {
      toValue: 1,
      duration: reduceMotion ? 160 : 260,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();

    return () => clearInterval(interval);
  }, [ciphertextPreview, displayValue, lines, reduceMotion, secure]);

  const secureTone = secure ? toneForState(secure) : toneForState({state: 'locked'});
  const animatedShadowOpacity = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0.08, secureTone.shadowOpacity],
  });
  const animatedScale = settle;

  if (secure) {
    const status = statusCopy(secure);
    const caption = secure.caption || captionCopy(secure);
    const textIsCipher = ['locked', 'encrypted', 'sending', 'sent', 'verifying', 'transaction_verifying'].includes(secure.state);
    return (
      <Animated.View
        style={[
          styles.bubble,
          isRight ? styles.rightSecure : styles.leftSecure,
          {
            backgroundColor: secureTone.backgroundColor,
            borderColor: secureTone.borderColor,
            shadowColor: secureTone.shadowColor,
            shadowOpacity: animatedShadowOpacity as unknown as number,
            transform: [{scale: animatedScale}],
          },
        ]}>
        <View style={styles.secureHeader}>
          <Text style={[styles.secureEyebrow, {color: secureTone.eyebrowColor}]}>
            {secure.transactionBound ? 'Transaction-bound encryption' : 'Secure Message'}
          </Text>
          <Text style={[styles.time, styles.secureTime]}>{time}</Text>
        </View>

        <Animated.Text
          style={[
            styles.secureBody,
            {color: textIsCipher ? secureTone.cipherColor : secureTone.plainColor, opacity: displayValue},
          ]}>
          {displayText}
        </Animated.Text>

        {secure.amountLabel ? <Text style={[styles.secureAmount, {color: secureTone.amountColor}]}>{secure.amountLabel}</Text> : null}
        {caption ? <Text style={[styles.secureCaption, {color: secureTone.captionColor}]}>{caption}</Text> : null}

        <View style={styles.secureFooter}>
          <Text style={[styles.secureStatus, {color: secureTone.statusColor}]}>{status}</Text>
        </View>
      </Animated.View>
    );
  }

  return (
    <View style={[styles.bubble, isRight ? styles.right : styles.left]}>
      {(lines || []).map(line => (
        <Text key={line} style={[styles.text, isRight && styles.textRight]}>
          {line}
        </Text>
      ))}
      <Text style={styles.time}>{time}</Text>
    </View>
  );
}

function currentDisplayText(secure?: SecureMessageVisualModel) {
  if (!secure) return '';
  const plain = secure.plaintext || 'Secure message';
  const cipher = secure.ciphertextPreview || buildCiphertextPreview(plain);
  switch (secure.state) {
    case 'plaintext':
    case 'verified':
      return plain;
    case 'decrypting':
      return cipher;
    default:
      return isCipherState(secure.state) ? cipher : plain;
  }
}

function needsMorph(state: SecureMessageVisualState) {
  return state === 'encrypting' || state === 'decrypting';
}

function isCipherState(state: SecureMessageVisualState) {
  return ['encrypting', 'encrypted', 'sending', 'sent', 'locked', 'verifying', 'transaction_verifying', 'failed'].includes(state);
}

function buildCiphertextPreview(plaintext: string) {
  const source = plaintext.replace(/\s+/g, ' ').trim() || 'secure message';
  const groups: string[] = [];
  for (let index = 0; index < source.length; index += 1) {
    const charCode = source.charCodeAt(index);
    const mixed = (charCode * 17 + (index + 11) * 29) % 256;
    const token = mixed.toString(16).toUpperCase().padStart(2, '0');
    groups.push(index % 5 === 4 ? '••' : token);
  }
  return chunk(groups, 3).map(part => part.join(' ')).join('  •  ');
}

function buildEncryptFrames(plain: string, cipher: string) {
  const plainChars = plain.split('');
  const cipherChars = cipher.split('');
  const frameCount = 6;
  return Array.from({length: frameCount}, (_, frameIndex) => {
    const progress = frameIndex / (frameCount - 1);
    return plainChars
      .map((char, index) => {
        const threshold = (index + 1) / Math.max(plainChars.length, 1);
        if (progress < threshold) return char;
        return cipherChars[index % cipherChars.length] || '•';
      })
      .join('');
  }).concat(cipher);
}

function buildDecryptFrames(plain: string, cipher: string) {
  const plainChars = plain.split('');
  const cipherChars = cipher.split('');
  const frameCount = 7;
  return Array.from({length: frameCount}, (_, frameIndex) => {
    const progress = frameIndex / (frameCount - 1);
    return plainChars
      .map((char, index) => {
        const threshold = (index + 1) / Math.max(plainChars.length, 1);
        if (progress >= threshold) return char;
        return cipherChars[index % cipherChars.length] || '•';
      })
      .join('');
  });
}

function chunk<T>(list: T[], size: number) {
  const chunks: T[][] = [];
  for (let index = 0; index < list.length; index += size) {
    chunks.push(list.slice(index, index + size));
  }
  return chunks;
}

function statusCopy(secure: SecureMessageVisualModel) {
  if (secure.statusLabel) return secure.statusLabel;
  switch (secure.state) {
    case 'plaintext':
      return 'Ready';
    case 'encrypting':
      return 'Encrypting…';
    case 'encrypted':
      return 'Encrypted ✓';
    case 'sending':
      return 'Sending…';
    case 'sent':
      return 'Sent ✓';
    case 'locked':
      return 'Locked';
    case 'verifying':
      return 'Verifying…';
    case 'transaction_verifying':
      return 'Checking transaction…';
    case 'decrypting':
      return 'Decrypting…';
    case 'verified':
      return 'Verified ✓';
    case 'failed':
      return 'Unable to verify secure message';
    default:
      return 'Secure';
  }
}

function captionCopy(secure: SecureMessageVisualModel) {
  switch (secure.state) {
    case 'encrypting':
      return 'Transitioning plaintext into a protected envelope.';
    case 'encrypted':
      return 'Ciphertext prepared locally.';
    case 'sending':
      return 'Submitting encrypted envelope to GlowTalk.';
    case 'sent':
      return 'Ciphertext stored on Micro.';
    case 'locked':
      return secure.transactionBound
        ? 'Locked until transaction-bound verification and decrypt succeed.'
        : 'Encrypted and unreadable until secure verification completes.';
    case 'verifying':
      return 'Checking secure session and message availability.';
    case 'transaction_verifying':
      return 'Validating linked payment, audit, and tx-hash facts.';
    case 'decrypting':
      return 'Deriving the message key and authenticating the envelope.';
    case 'verified':
      return 'Secure message unlocked and authenticated.';
    case 'failed':
      return 'Integrity check failed. No plaintext released.';
    default:
      return null;
  }
}

function toneForState(secure: SecureMessageVisualModel) {
  if (secure.tone === 'red' || secure.state === 'locked' || secure.state === 'failed') {
    return {
      backgroundColor: '#180d10',
      borderColor: '#6b2029',
      shadowColor: COLORS.SECURE_RED_HOT,
      shadowOpacity: 0.22,
      eyebrowColor: '#dd9ba2',
      cipherColor: '#ffb8bf',
      plainColor: '#fff0f1',
      captionColor: '#d59da4',
      amountColor: '#fff3f4',
      statusColor: '#ffd4d8',
    };
  }
  if (secure.state === 'verified') {
    return {
      backgroundColor: '#112016',
      borderColor: '#2d6e38',
      shadowColor: COLORS.GLOW_GREEN,
      shadowOpacity: 0.24,
      eyebrowColor: '#b8d7bc',
      cipherColor: '#d9ffdd',
      plainColor: '#f3fff3',
      captionColor: '#b8d7bc',
      amountColor: '#e0ffe4',
      statusColor: '#8cff78',
    };
  }
  return {
    backgroundColor: secure.transactionBound ? '#111817' : sideAgnosticBackground(secure.state),
    borderColor: secure.transactionBound ? '#2f5c46' : '#254336',
    shadowColor: COLORS.GLOW_GREEN,
    shadowOpacity: 0.18,
    eyebrowColor: '#a8c8b0',
    cipherColor: '#c8f7cd',
    plainColor: '#effff0',
    captionColor: '#a7c2ad',
    amountColor: '#e7ffea',
    statusColor: secure.state === 'sent' ? '#9ef18f' : '#bff6b5',
  };
}

function sideAgnosticBackground(state: SecureMessageVisualState) {
  if (state === 'verifying' || state === 'transaction_verifying' || state === 'decrypting') return '#101816';
  return '#102016';
}

function glowTargetForState(state: SecureMessageVisualState) {
  switch (state) {
    case 'encrypting':
    case 'decrypting':
      return 1;
    case 'verifying':
    case 'transaction_verifying':
      return 0.78;
    case 'verified':
    case 'sent':
    case 'encrypted':
      return 0.62;
    case 'locked':
    case 'failed':
      return 0.42;
    default:
      return 0.18;
  }
}

function useReducedMotion() {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (mounted) setReduceMotion(Boolean(enabled));
      })
      .catch(() => {});

    let subscription: {remove: () => void} | undefined;
    const attach = async () => {
      try {
        subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', enabled => {
          setReduceMotion(Boolean(enabled));
        });
      } catch {
        subscription = undefined;
      }
    };
    attach();

    return () => {
      mounted = false;
      subscription?.remove();
    };
  }, []);

  return reduceMotion;
}

const styles = StyleSheet.create({
  bubble: {
    maxWidth: '72%',
    borderRadius: RADII.MESSAGE,
    paddingHorizontal: SPACING[8],
    paddingVertical: SPACING[8],
    marginBottom: SPACING[8],
    borderWidth: 1,
    minHeight: 58,
  },
  left: {
    alignSelf: 'flex-start',
    backgroundColor: '#171e22',
    borderColor: '#202a2e',
  },
  right: {
    alignSelf: 'flex-end',
    backgroundColor: '#214f2a',
    borderColor: '#2d6e38',
  },
  leftSecure: {
    alignSelf: 'flex-start',
  },
  rightSecure: {
    alignSelf: 'flex-end',
  },
  text: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 10,
    lineHeight: 13,
  },
  textRight: {
    color: '#f3fff3',
  },
  time: {
    color: COLORS.TEXT_MUTED,
    fontSize: TYPOGRAPHY.MICRO.fontSize,
    textAlign: 'right',
    marginTop: SPACING[4],
  },
  secureHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  secureEyebrow: {
    flex: 1,
    fontSize: TYPOGRAPHY.MICRO.fontSize,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  secureTime: {
    marginTop: 0,
    marginLeft: SPACING[8],
  },
  secureBody: {
    marginTop: SPACING[8],
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  secureAmount: {
    marginTop: SPACING[8],
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  secureCaption: {
    marginTop: SPACING[8],
    fontSize: TYPOGRAPHY.CAPTION.fontSize,
    lineHeight: 13,
  },
  secureFooter: {
    marginTop: SPACING[8],
    alignItems: 'flex-start',
  },
  secureStatus: {
    fontSize: TYPOGRAPHY.CAPTION.fontSize,
    fontWeight: '700',
  },
});
