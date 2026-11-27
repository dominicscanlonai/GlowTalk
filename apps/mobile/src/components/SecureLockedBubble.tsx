import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {COLORS, SPACING, TYPOGRAPHY} from '../design/tokens';
import {MessageBubble} from './MessageBubble';

export function SecureLockedBubble() {
  return (
    <View style={styles.cardWrap}>
      <View style={styles.atmosphere} />
      <Text style={styles.kicker}>Protected content</Text>
      <MessageBubble
        side="left"
        time="11:32 AM"
        secure={{
          state: 'locked',
          plaintext: 'Here is the secure launch info you requested.',
          amountLabel: '0.0001 XLM',
          transactionBound: true,
          caption: 'Encrypted until transaction-bound verification and secure decrypt succeed.',
          statusLabel: 'Locked',
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  cardWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING[24],
    paddingBottom: SPACING[16],
  },
  atmosphere: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: 'rgba(241, 58, 67, 0.12)',
  },
  kicker: {
    marginBottom: SPACING[8],
    color: COLORS.TEXT_MUTED,
    fontSize: TYPOGRAPHY.MICRO.fontSize,
    fontWeight: '700',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
});
