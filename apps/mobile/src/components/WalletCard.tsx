import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {RADII, SPACING, TYPOGRAPHY} from '../design/tokens';

const ACTIONS = ['Send', 'Receive', 'History'];

export function WalletCard() {
  return (
    <View style={styles.wrap}>
      <View style={styles.glow} />
      <View style={styles.card}>
        <View style={styles.cardSheen} />
        <Text style={styles.label}>Total Balance</Text>
        <Text style={styles.balance}>1,248.94 XLM</Text>
        <Text style={styles.usd}>≈ $329.89 USD</Text>
        <View style={styles.actions}>
          {ACTIONS.map(label => (
            <View key={label} style={styles.actionItem}>
              <View style={styles.actionOrb}>
                <Text style={styles.actionGlyph}>{label === 'Send' ? '↗' : label === 'Receive' ? '↙' : '◷'}</Text>
              </View>
              <Text style={styles.actionText}>{label}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: SPACING[24],
  },
  glow: {
    position: 'absolute',
    top: SPACING[8],
    left: SPACING[16],
    right: SPACING[16],
    height: 160,
    borderRadius: RADII.WALLET,
    backgroundColor: 'rgba(94, 224, 90, 0.16)',
  },
  card: {
    overflow: 'hidden',
    borderRadius: RADII.WALLET,
    backgroundColor: '#14331c',
    borderWidth: 1,
    borderColor: '#2d6e38',
    paddingHorizontal: SPACING[16],
    paddingVertical: SPACING[16],
  },
  cardSheen: {
    position: 'absolute',
    top: -24,
    right: -8,
    width: 128,
    height: 128,
    borderRadius: 64,
    backgroundColor: 'rgba(140, 255, 120, 0.08)',
  },
  label: {
    color: '#c8d8cb',
    fontSize: TYPOGRAPHY.CAPTION.fontSize,
    fontWeight: TYPOGRAPHY.CAPTION.fontWeight,
  },
  balance: {
    color: '#f4fff4',
    fontSize: TYPOGRAPHY.NUMERIC.fontSize,
    fontWeight: '800',
    marginTop: SPACING[8],
    letterSpacing: -0.6,
  },
  usd: {
    color: '#d3e4d6',
    fontSize: TYPOGRAPHY.BODY_SMALL.fontSize,
    marginTop: SPACING[4],
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: SPACING[24],
  },
  actionItem: {
    alignItems: 'center',
    flex: 1,
  },
  actionOrb: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(5, 8, 9, 0.34)',
    borderWidth: 1,
    borderColor: 'rgba(242, 246, 242, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionGlyph: {
    color: '#f0fff0',
    fontSize: 14,
    fontWeight: '700',
  },
  actionText: {
    color: '#edf6ee',
    fontSize: TYPOGRAPHY.CAPTION.fontSize,
    fontWeight: '700',
    marginTop: SPACING[8],
  },
});
