import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

import {COLORS} from '../design/tokens';

export function ChatRow({
  name,
  preview,
  meta,
  accent = COLORS.GLOW_GREEN,
  unreadCount,
  trailing,
  onPress,
}: {
  name: string;
  preview: string;
  meta?: string;
  accent?: string;
  unreadCount?: string;
  trailing?: React.ReactNode;
  onPress?: () => void;
}) {
  const Row = onPress ? Pressable : View;
  return (
    <Row style={styles.row} onPress={onPress} accessibilityRole={onPress ? "button" : undefined}>
      <View style={[styles.avatar, {backgroundColor: `${accent}18`, borderColor: `${accent}44`}]}>
        <Text style={[styles.avatarLetter, {color: accent}]}>{name[0]}</Text>
      </View>
      <View style={styles.copy}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.preview}>{preview}</Text>
      </View>
      <View style={styles.metaCol}>
        {meta ? <Text style={styles.meta}>{meta}</Text> : null}
        {trailing ? (
          trailing
        ) : unreadCount ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{unreadCount}</Text>
          </View>
        ) : null}
      </View>
    </Row>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.BORDER_SOFT,
    paddingVertical: 6,
  },
  avatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  avatarLetter: {
    fontSize: 12,
    fontWeight: '800',
  },
  copy: {
    flex: 1,
    paddingRight: 10,
  },
  name: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 11,
    fontWeight: '700',
  },
  preview: {
    color: COLORS.TEXT_MUTED,
    fontSize: 9,
    marginTop: 2,
  },
  metaCol: {
    minWidth: 44,
    alignItems: 'flex-end',
  },
  meta: {
    color: COLORS.TEXT_MUTED,
    fontSize: 7,
  },
  badge: {
    minWidth: 14,
    height: 14,
    borderRadius: 7,
    marginTop: 4,
    paddingHorizontal: 4,
    backgroundColor: COLORS.GLOW_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#071008',
    fontSize: 7,
    fontWeight: '800',
  },
});
