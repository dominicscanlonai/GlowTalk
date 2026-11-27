import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {COLORS, SPACING, TYPOGRAPHY} from '../design/tokens';
import {MessageBubble, SecureMessageVisualState} from './MessageBubble';

export function SecureUnlockPanel({state = 'decrypting'}: {state?: SecureMessageVisualState}) {
  return (
    <View style={styles.wrap}>
      <View style={[styles.halo, state === 'failed' ? styles.haloRed : styles.haloGreen]} />
      <Text style={styles.kicker}>Secure unlock</Text>
      <MessageBubble
        side="left"
        time="11:32 AM"
        secure={{
          state,
          plaintext: 'Here is the secure launch info you requested.',
          amountLabel: '0.0001 XLM',
          transactionBound: true,
          caption:
            state === 'transaction_verifying'
              ? 'Checking linked payment, audit trail, and tx-bound message facts.'
              : undefined,
          statusLabel:
            state === 'transaction_verifying'
              ? 'Checking transaction…'
              : state === 'decrypting'
                ? 'Decrypting…'
                : state === 'failed'
                  ? 'Transaction verification failed'
                  : undefined,
        }}
      />
      <Text style={styles.helper}>
        {state === 'failed'
          ? 'GlowTalk failed closed. Plaintext stays hidden.'
          : state === 'transaction_verifying'
            ? 'Real verification states should map here once the mobile client runs the audited linkage checks.'
            : 'Real decrypt should drive this state from session validation, tx-bound verification, and authenticated decrypt success.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  halo: {
    position: 'absolute',
    width: 208,
    height: 208,
    borderRadius: 104,
  },
  haloRed: {
    backgroundColor: 'rgba(153, 23, 39, 0.18)',
  },
  haloGreen: {
    backgroundColor: 'rgba(94, 224, 90, 0.14)',
  },
  kicker: {
    marginBottom: SPACING[8],
    color: COLORS.TEXT_MUTED,
    fontSize: TYPOGRAPHY.MICRO.fontSize,
    fontWeight: '700',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  helper: {
    maxWidth: 252,
    marginTop: SPACING[16],
    color: '#93a49a',
    fontSize: TYPOGRAPHY.CAPTION.fontSize,
    lineHeight: 14,
    textAlign: 'center',
  },
});
