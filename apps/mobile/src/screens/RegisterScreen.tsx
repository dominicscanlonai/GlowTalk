import React, {useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';

import {COLORS} from '../design/tokens';

import type {RegisterInput} from '../api';

const liveFields = ['Display Name', 'Username', 'Email', 'Password', 'Confirm Password'];

type LiveProps = {
  onSubmit: (input: RegisterInput) => Promise<void>;
  onSwitch: () => void;
};

export function RegisterScreen({live}: {live?: LiveProps}) {
  const [values, setValues] = useState(() => liveFields.map(() => ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    if (!live || busy) return;
    if (values.some(value => !value.trim()) || values[3] !== values[4]) {
      setError('Complete all fields and make sure your passwords match.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await live.onSubmit({displayName: values[0].trim(), username: values[1].trim(), email: values[2].trim(), password: values[3]});
    } catch {
      setError('Registration failed. Check your details and connection.');
    } finally {
      setBusy(false);
    }
  };
  const Container = live ? ScrollView : View;
  return (
    <Container style={styles.root} keyboardShouldPersistTaps="handled">
      <View style={styles.logoBlock}>
        <Text style={styles.wordmark}>GlowTalk</Text>
        <Text style={styles.tag}>Secure. Private. Yours.</Text>
      </View>
      <Text style={styles.heading}>Create Your GlowTalk Account</Text>
      <Text style={styles.fine}>{live ? 'Test accounts only' : 'Your keys. Your files. Your control.'}</Text>
      <View style={styles.fields}>
        {live ? liveFields.map((label, index) => (
          <TextInput
            key={label}
            accessibilityLabel={label}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!busy}
            placeholder={label}
            placeholderTextColor={COLORS.TEXT_MUTED}
            secureTextEntry={label.includes('Password')}
            style={[styles.input, styles.inputText, {color: COLORS.TEXT_PRIMARY}]}
            value={values[index]}
            onChangeText={value => setValues(current => current.map((item, i) => i === index ? value : item))}
          />
        )) : ['Display Name', 'OpenClaw', 'Email', 'Password', 'Confirm Password'].map(label => (
          <View key={label} style={styles.input}>
            <Text style={styles.inputText}>{label}</Text>
          </View>
        ))}
      </View>
      {live ? null : <View style={styles.checkRow}>
        <View style={styles.checkbox} />
        <Text style={styles.checkText}>I agree to the Terms & Privacy Policy</Text>
      </View>}
      {error ? <Text accessibilityRole="alert" style={styles.fine}>{error}</Text> : null}
      <Pressable accessibilityRole="button" style={styles.button} disabled={!live || busy} onPress={submit}>
        <Text style={styles.buttonText}>{busy ? 'Please wait…' : 'Create Account'}</Text>
      </Pressable>
      <Text style={styles.footer} onPress={live?.onSwitch}>Already have an account? Log in</Text>
    </Container>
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
