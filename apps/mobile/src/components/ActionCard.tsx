import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {COLORS} from '../design/tokens';

export function ActionCard({icon, label}: {icon: string; label: string}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.iconWrap}>
        <Text style={styles.icon}>{icon}</Text>
      </View>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: 68,
    alignItems: 'center',
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.SURFACE_RAISED,
    borderWidth: 1,
    borderColor: COLORS.BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    color: '#8fe57d',
    fontSize: 16,
    fontWeight: '700',
  },
  label: {
    color: COLORS.TEXT_SECONDARY,
    fontSize: 9,
    textAlign: 'center',
    marginTop: 5,
  },
});
