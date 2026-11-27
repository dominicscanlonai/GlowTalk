import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {COLORS, SPACING, TYPOGRAPHY} from '../design/tokens';
import {MessageBubble} from './MessageBubble';

export function VerifiedMessageBubble() {
  return (
    <View style={styles.wrap}>
      <View style={styles.halo} />
      <Text style={styles.kicker}>Identity verified</Text>
      <MessageBubble
        side="left"
        time="11:32 AM"
        secure={{
          state: 'verified',
          plaintext: 'Here is the secure launch info you requested.',
          amountLabel: '0.0001 XLM settled',
          transactionBound: true,
          caption: 'Transaction-bound encryption verified. Secure message unlocked and authenticated.',
          statusLabel: 'Verified Secure Message ✓',
        }}
      />
      <View style={styles.identityPanel}>
        <Text style={styles.identityLabel}>Verified sender</Text>
        <Text style={styles.identityName}>Alice Johnson</Text>
        <Text style={styles.identityMeta}>Verified on GlowTalk Secure Network</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING[24],
    paddingBottom: SPACING[16],
  },
  halo: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: 'rgba(94, 224, 90, 0.14)',
  },
  kicker: {
    marginBottom: SPACING[8],
    color: COLORS.TEXT_MUTED,
    fontSize: TYPOGRAPHY.MICRO.fontSize,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  identityPanel: {
    width: '82%',
    maxWidth: 272,
    marginTop: SPACING[16],
    borderRadius: 20,
    backgroundColor: '#132119',
    borderWidth: 1,
    borderColor: '#254f2c',
    paddingHorizontal: SPACING[16],
    paddingVertical: SPACING[16],
  },
  identityLabel: {
    color: '#adcdb2',
    fontSize: TYPOGRAPHY.MICRO.fontSize,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  identityName: {
    marginTop: SPACING[8],
    color: '#f1fff2',
    fontSize: TYPOGRAPHY.BODY.fontSize,
    fontWeight: '700',
  },
  identityMeta: {
    marginTop: SPACING[4],
    color: '#9ec5a6',
    fontSize: TYPOGRAPHY.CAPTION.fontSize,
  },
});
