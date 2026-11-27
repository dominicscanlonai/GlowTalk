import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {dimensions} from '../../design/glowtalk-interface-tokens';
import {COLORS} from '../design/tokens';

const {phoneFrame, notch} = dimensions;

export function PhoneFrame({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.outer}>
      <View style={styles.metaRow}>
        <Text style={styles.metaTitle}>{title}</Text>
        <Text style={styles.metaDevice}>Pixel 9 Pro · dark</Text>
      </View>
      <View style={styles.shell}>
        <View style={styles.notch} />
        <View style={styles.screen}>{children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    width: phoneFrame.outerWidth,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  metaTitle: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 17,
    fontWeight: '700',
  },
  metaDevice: {
    color: COLORS.TEXT_MUTED,
    fontSize: 10,
  },
  shell: {
    width: phoneFrame.outerWidth,
    height: phoneFrame.outerHeight,
    borderRadius: phoneFrame.radius,
    borderWidth: 2,
    borderColor: '#8b96a3',
    backgroundColor: '#080b0f',
    paddingHorizontal: 8,
    paddingTop: 12,
    paddingBottom: 8,
    overflow: 'hidden',
    shadowColor: COLORS.BLACK,
    shadowOpacity: 0.4,
    shadowRadius: 22,
    shadowOffset: {width: 0, height: 14},
    elevation: 10,
  },
  notch: {
    position: 'absolute',
    top: 8,
    left: '50%',
    marginLeft: -notch.width / 2,
    width: notch.width,
    height: notch.height,
    borderRadius: 12,
    backgroundColor: '#010203',
    zIndex: 2,
  },
  screen: {
    flex: 1,
    marginTop: 16,
    borderRadius: phoneFrame.innerRadius,
    overflow: 'hidden',
    backgroundColor: COLORS.BACKGROUND,
  },
});
