import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {BottomTabNavigation} from '../components/BottomTabNavigation';
import {ScreenHeader} from '../components/ScreenHeader';
import {StatusBarMock} from '../components/StatusBarMock';
import {WalletCard} from '../components/WalletCard';
import {COLORS, RADII, SPACING, TYPOGRAPHY} from '../design/tokens';

const TX = [
  ['Secure Send', '-0.00031 XLM'],
  ['Secure Unlock', '-0.00001 XLM'],
  ['Top Up', '+10.00 XLM'],
  ['Secure Send', '-0.00031 XLM'],
] as const;

export function WalletScreen() {
  return (
    <View style={styles.root}>
      <StatusBarMock />
      <ScreenHeader title="Wallet" right={<Text style={styles.rightGlyph}>⌕</Text>} />
      <WalletCard />
      <Text style={styles.section}>Recent Transactions</Text>
      <View style={styles.list}>
        {TX.map(([name, amount], index) => (
          <View key={name + amount} style={[styles.row, index === TX.length - 1 && styles.rowLast]}>
            <View>
              <Text style={styles.name}>{name}</Text>
              <Text style={styles.meta}>Today 11:42 PM</Text>
            </View>
            <Text style={[styles.amount, amount.startsWith('+') && styles.amountPositive]}>{amount}</Text>
          </View>
        ))}
      </View>
      <BottomTabNavigation active="settings" />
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
  rightGlyph: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 12,
  },
  section: {
    color: COLORS.TEXT_MUTED,
    fontSize: TYPOGRAPHY.CAPTION.fontSize,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: SPACING[8],
  },
  list: {
    borderRadius: RADII.CARD,
    backgroundColor: COLORS.SURFACE,
    borderWidth: 1,
    borderColor: COLORS.BORDER_SOFT,
    marginBottom: SPACING[24],
    overflow: 'hidden',
  },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING[16],
    paddingVertical: SPACING[16],
    borderBottomWidth: 1,
    borderBottomColor: COLORS.BORDER_SOFT,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  name: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: TYPOGRAPHY.BODY_SMALL.fontSize,
    fontWeight: '700',
  },
  meta: {
    color: COLORS.TEXT_MUTED,
    fontSize: TYPOGRAPHY.MICRO.fontSize,
    marginTop: SPACING[4],
  },
  amount: {
    color: '#d7ecda',
    fontSize: TYPOGRAPHY.CAPTION.fontSize,
    fontWeight: '700',
  },
  amountPositive: {
    color: COLORS.GLOW_GREEN_HOT,
  },
});
