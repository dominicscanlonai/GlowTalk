import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {COLORS, RADII, SPACING, TYPOGRAPHY} from '../design/tokens';

export function SecurityCard() {
  return (
    <View style={styles.wrap}>
      <View style={styles.glow} />
      <View style={styles.card}>
        <View style={styles.shieldHalo}>
          <View style={styles.shield}>
            <Text style={styles.shieldText}>✓</Text>
          </View>
        </View>
        <Text style={styles.kicker}>Trust posture</Text>
        <Text style={styles.title}>All Secure</Text>
        <Text style={styles.subtitle}>Device, session, wallet, and keys are operating normally.</Text>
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
    height: 132,
    borderRadius: RADII.CARD,
    backgroundColor: 'rgba(94, 224, 90, 0.14)',
  },
  card: {
    borderRadius: RADII.CARD,
    backgroundColor: '#10171a',
    borderWidth: 1,
    borderColor: '#294332',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING[16],
    paddingVertical: SPACING[24],
  },
  shieldHalo: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(94, 224, 90, 0.08)',
    marginBottom: SPACING[16],
  },
  shield: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#2d6e38',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#15231a',
  },
  shieldText: {
    color: COLORS.GLOW_GREEN_HOT,
    fontSize: 22,
    fontWeight: '800',
  },
  kicker: {
    color: COLORS.TEXT_MUTED,
    fontSize: TYPOGRAPHY.MICRO.fontSize,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  title: {
    color: '#eef7ef',
    fontSize: TYPOGRAPHY.SECTION_TITLE.fontSize,
    fontWeight: '700',
    marginTop: SPACING[8],
  },
  subtitle: {
    color: '#b9d5bd',
    fontSize: TYPOGRAPHY.CAPTION.fontSize,
    lineHeight: 14,
    textAlign: 'center',
    marginTop: SPACING[8],
  },
});
