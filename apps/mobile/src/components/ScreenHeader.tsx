import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {COLORS, SIZING, SPACING, TYPOGRAPHY} from '../design/tokens';

export function ScreenHeader({
  title,
  subtitle,
  left,
  right,
}: {
  title: string;
  subtitle?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.leftCluster}>
        {left ? <View style={styles.leftSlot}>{left}</View> : null}
        <View>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: SIZING.HEADER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING[16],
  },
  leftCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  leftSlot: {
    marginRight: SPACING[8],
  },
  title: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: TYPOGRAPHY.SCREEN_TITLE.fontSize,
    fontWeight: TYPOGRAPHY.SCREEN_TITLE.fontWeight,
    letterSpacing: -0.6,
  },
  subtitle: {
    color: COLORS.TEXT_MUTED,
    fontSize: TYPOGRAPHY.CAPTION.fontSize,
    fontWeight: TYPOGRAPHY.CAPTION.fontWeight,
    marginTop: SPACING[4],
  },
  right: {
    marginLeft: SPACING[16],
  },
});
