import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {ScreenHeader} from '../components/ScreenHeader';
import {StatusBarMock} from '../components/StatusBarMock';
import {VerifiedMessageBubble} from '../components/VerifiedMessageBubble';
import {COLORS, SPACING} from '../design/tokens';

export function VerifiedMessageScreen() {
  return (
    <View style={styles.root}>
      <StatusBarMock />
      <ScreenHeader title="Alice Johnson" subtitle="Verified secure contact" left={<Text style={styles.back}>‹</Text>} right={<Text style={styles.actions}>✆   ⋮</Text>} />
      <VerifiedMessageBubble />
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
  back: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 24,
    marginTop: -2,
  },
  actions: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 12,
    opacity: 0.92,
  },
});
