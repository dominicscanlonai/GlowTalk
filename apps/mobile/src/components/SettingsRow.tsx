import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {COLORS} from '../design/tokens';

export function SettingsRow({label, value}: {label: string; value?: string}) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.trailing}>
        {value ? <Text style={styles.value}>{value}</Text> : null}
        <Text style={styles.chevron}>›</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.BORDER_SOFT,
  },
  label: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 10,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  value: {
    color: COLORS.TEXT_MUTED,
    fontSize: 9,
    marginRight: 6,
  },
  chevron: {
    color: '#7e8790',
    fontSize: 12,
  },
});
