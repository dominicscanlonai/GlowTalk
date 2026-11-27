import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {COLORS} from '../design/tokens';

export function StatusBarMock() {
  return (
    <View style={styles.row}>
      <Text style={styles.time}>9:23</Text>
      <View style={styles.rightCluster}>
        <Text style={styles.icon}>5G</Text>
        <Text style={styles.icon}>◔</Text>
        <Text style={styles.icon}>▰</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  time: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.15,
    opacity: 0.9,
  },
  rightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  icon: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 8,
    opacity: 0.76,
    fontWeight: '600',
  },
});
