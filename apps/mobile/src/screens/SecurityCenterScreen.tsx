import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {BottomTabNavigation} from '../components/BottomTabNavigation';
import {ScreenHeader} from '../components/ScreenHeader';
import {SecurityCard} from '../components/SecurityCard';
import {StatusBarMock} from '../components/StatusBarMock';
import {COLORS, RADII, SPACING, TYPOGRAPHY} from '../design/tokens';

const ROWS = [
  ['Device Verification', 'Verified'],
  ['Secure Session', 'Active'],
  ['Payment Binding', 'Guarded'],
  ['Key Management', 'Healthy'],
  ['Advanced Security', 'On'],
] as const;

export function SecurityCenterScreen() {
  return (
    <View style={styles.root}>
      <StatusBarMock />
      <ScreenHeader title="Security Center" right={<Text style={styles.rightGlyph}>⌕</Text>} />
      <SecurityCard />
      <View style={styles.list}>
        {ROWS.map(([name, state], index) => (
          <View key={name} style={[styles.row, index === ROWS.length - 1 && styles.rowLast]}>
            <Text style={styles.label}>{name}</Text>
            <View style={styles.statePill}>
              <Text style={styles.state}>{state}</Text>
            </View>
          </View>
        ))}
      </View>
      <Text style={styles.foot}>
        Your keys remain hidden by default. Additional controls live inside advanced security.
      </Text>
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
  list: {
    borderRadius: RADII.CARD,
    backgroundColor: COLORS.SURFACE,
    borderWidth: 1,
    borderColor: COLORS.BORDER_SOFT,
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
  label: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: TYPOGRAPHY.BODY_SMALL.fontSize,
    fontWeight: '600',
    flex: 1,
    paddingRight: SPACING[16],
  },
  statePill: {
    minWidth: 72,
    height: 32,
    borderRadius: RADII.PILL,
    backgroundColor: 'rgba(94, 224, 90, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(94, 224, 90, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING[8],
  },
  state: {
    color: COLORS.GLOW_GREEN_HOT,
    fontSize: TYPOGRAPHY.MICRO.fontSize,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  foot: {
    color: COLORS.TEXT_MUTED,
    fontSize: TYPOGRAPHY.CAPTION.fontSize,
    lineHeight: 14,
    marginTop: SPACING[16],
    marginBottom: SPACING[24],
  },
});
