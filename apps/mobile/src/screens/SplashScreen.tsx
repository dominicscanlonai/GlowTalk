import React from 'react';
import {Image, StyleSheet, View} from 'react-native';

const splashAuthoritative = require('../../design/splash-authoritative-crop.png');

export function SplashScreen() {
  return (
    <View style={styles.root}>
      <Image source={splashAuthoritative} style={styles.image} resizeMode="stretch" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0b1218',
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
