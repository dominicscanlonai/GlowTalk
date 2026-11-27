import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {COLORS} from '../design/tokens';

export function LoginScreen() {
  return (
    <View style={styles.root}>
      <View style={styles.logoBlock}>
        <Text style={styles.wordmark}>GlowTalk</Text>
        <Text style={styles.tag}>Secure. Private. Yours.</Text>
      </View>
      <Text style={styles.heading}>Welcome Back</Text>
      <Text style={styles.fine}>Secure. Private. Yours.</Text>
      <View style={styles.fields}>
        {['Email or Username', 'Password'].map(label => (
          <View key={label} style={styles.input}>
            <Text style={styles.inputText}>{label}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.helper}>Forgot?</Text>
      <View style={styles.button}>
        <Text style={styles.buttonText}>Log In</Text>
      </View>
      <Text style={styles.divider}>or continue with</Text>
      <View style={styles.socialRow}>
        {['G', '', '◎'].map(icon => (
          <View key={icon} style={styles.socialIcon}>
            <Text style={styles.socialText}>{icon}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.footer}>Don&apos;t have an account? Register</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.BACKGROUND,
    paddingHorizontal: 28,
    paddingTop: 42,
  },
  logoBlock: {
    alignItems: 'center',
  },
  wordmark: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 18,
    fontWeight: '700',
  },
  tag: {
    color: COLORS.GLOW_GREEN_HOT,
    fontSize: 10,
    marginTop: 4,
  },
  heading: {
    color: COLORS.TEXT_PRIMARY,
    fontSize: 22,
    fontWeight: '700',
    marginTop: 34,
  },
  fine: {
    color: COLORS.TEXT_MUTED,
    fontSize: 10,
    marginTop: 6,
  },
  fields: {
    marginTop: 18,
  },
  input: {
    height: 42,
    borderRadius: 12,
    backgroundColor: '#13181e',
    borderWidth: 1,
    borderColor: '#262c34',
    justifyContent: 'center',
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  inputText: {
    color: '#7f8892',
    fontSize: 11,
  },
  helper: {
    color: COLORS.GLOW_GREEN_HOT,
    fontSize: 10,
    alignSelf: 'flex-end',
  },
  button: {
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.GLOW_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  buttonText: {
    color: '#081008',
    fontSize: 12,
    fontWeight: '800',
  },
  divider: {
    color: COLORS.TEXT_MUTED,
    fontSize: 10,
    alignSelf: 'center',
    marginTop: 22,
  },
  socialRow: {
    flexDirection: 'row',
    alignSelf: 'center',
    marginTop: 12,
  },
  socialIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#12161b',
    borderWidth: 1,
    borderColor: '#252b32',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 8,
  },
  socialText: {
    color: '#e8edf0',
    fontSize: 12,
    fontWeight: '700',
  },
  footer: {
    color: COLORS.TEXT_MUTED,
    fontSize: 10,
    alignSelf: 'center',
    marginTop: 22,
  },
});
