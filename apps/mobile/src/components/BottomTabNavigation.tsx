import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

import {COLORS, RADII, SPACING, TYPOGRAPHY} from '../design/tokens';

export type BottomTabId = 'updates' | 'calls' | 'contacts' | 'chats' | 'settings';

const TABS: Array<{id: BottomTabId; label: string; icon: string}> = [
  {id: 'updates', label: 'Updates', icon: '◔'},
  {id: 'calls', label: 'Calls', icon: '◌'},
  {id: 'contacts', label: 'Contacts', icon: '◎'},
  {id: 'chats', label: 'Chats', icon: '◍'},
  {id: 'settings', label: 'Settings', icon: '◈'},
];

export function BottomTabNavigation({active, onSelect}: {active: BottomTabId; onSelect?: (tab: BottomTabId) => void}) {
  return (
    <View style={styles.shell}>
      {TABS.map(tab => {
        const isActive = tab.id === active;
        const Item = onSelect ? Pressable : View;
        return (
          <Item key={tab.id} style={styles.item} onPress={onSelect && (() => onSelect(tab.id))} accessibilityRole={onSelect ? "tab" : undefined} accessibilityState={{selected: isActive}}>
            <View style={[styles.iconWrap, isActive && styles.iconWrapActive]}>
              <Text style={[styles.icon, isActive && styles.active]}>{tab.icon}</Text>
            </View>
            <Text style={[styles.label, isActive && styles.active]}>{tab.label}</Text>
          </Item>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingTop: SPACING[8],
    paddingBottom: SPACING[8],
    paddingHorizontal: SPACING[8],
    borderTopWidth: 1,
    borderTopColor: COLORS.BORDER_SOFT,
    backgroundColor: 'rgba(9, 13, 15, 0.96)',
  },
  item: {
    flex: 1,
    alignItems: 'center',
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: RADII.PILL,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  iconWrapActive: {
    backgroundColor: 'rgba(94, 224, 90, 0.1)',
    borderColor: 'rgba(94, 224, 90, 0.18)',
  },
  icon: {
    color: COLORS.TEXT_MUTED,
    fontSize: 13,
    lineHeight: 14,
  },
  label: {
    color: COLORS.TEXT_MUTED,
    fontSize: TYPOGRAPHY.MICRO.fontSize,
    fontWeight: '500',
    marginTop: SPACING[4],
  },
  active: {
    color: COLORS.GLOW_GREEN_HOT,
    fontWeight: '700',
    textShadowColor: 'rgba(140, 255, 120, 0.18)',
    textShadowOffset: {width: 0, height: 0},
    textShadowRadius: 8,
  },
});
