import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {COLORS} from '../design/tokens';

export function RegisterScreen() {
  return (
    <View style={styles.root}>
      <View style={styles.logoBlock}>
        <Text style={styles.wordmark}>GlowTalk</Text>
        <Text style={styles.tag}>Secure. Private. Yours.</Text>
      </View>
      <Text style={styles.heading}>Create Your GlowTalk Account</Text>
      <Text style={styles.fine}>Your keys. Your files. Your control.</Text>
      <View style={styles.fields}>
        {['Display Name', 'OpenClaw', 'Email', 'Password', 'Confirm Password'].map(label => (
          <View key={label} style={styles.input}>
            <Text style={styles.inputText}>{label}</Text>
          </View>
        ))}
      </View>
      <View style={styles.checkRow}>
        <View style={styles.checkbox} />
        <Text style={styles.checkText}>I agree to the Terms & Privacy Policy</Text>
      </View>
      <View style={styles.button}>
        <Text style={styles.buttonText}>Create Account</Text>
      </View>
      <Text style={styles.footer}>Already have an account? Log in</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.BACKGROUND,
    paddingHorizontal: 24,
    paddingTop: 28,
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
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '700',
    marginTop: 24,
  },
  fine: {
    color: COLORS.TEXT_MUTED,
    fontSize: 10,
    marginTop: 6,
  },
  fields: {
    marginTop: 16,
  },
  input: {
    height: 40,
    borderRadius: 12,
    backgroundColor: '#13181e',
    borderWidth: 1,
    borderColor: '#262c34',
    justifyContent: 'center',
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  inputText: {
    color: '#7f8892',
    fontSize: 11,
  },
  checkRow: {
    flexDirection: 'row',
    marginTop: 6,
    alignItems: 'flex-start',
  },
  checkbox: {
    width: 12,
    height: 12,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: '#4b535d',
    marginTop: 1,
    marginRight: 6,
  },
  checkText: {
    flex: 1,
    color: '#7f8892',
    fontSize: 9,
    lineHeight: 12,
  },
  button: {
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.GLOW_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  buttonText: {
    color: '#081008',
    fontSize: 12,
    fontWeight: '800',
  },
  footer: {
    color: COLORS.TEXT_MUTED,
    fontSize: 10,
    alignSelf: 'center',
    marginTop: 18,
  },
});
