import React from 'react';
import {StyleSheet, View} from 'react-native';

import {SecureUnlockPanel} from '../components/SecureUnlockPanel';
import {StatusBarMock} from '../components/StatusBarMock';
import {COLORS} from '../design/tokens';

export function UnlockFlowScreen() {
  return (
    <View style={styles.root}>
      <StatusBarMock />
      <SecureUnlockPanel />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.BACKGROUND,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
});
