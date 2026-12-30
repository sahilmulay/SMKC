import React, { useEffect, useState } from 'react';
import { Image, ImageStyle, StyleProp, StyleSheet, Text, View } from 'react-native';
import { apiClient } from '../api/client';
import { secureStorage } from '../storage/secureStorage';
import { Colors } from '../theme/tokens';

interface Props {
  fileName: string;
  style?: StyleProp<ImageStyle>;
}

export function AuthTaskPhoto({ fileName, style }: Props) {
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let mounted = true;
    secureStorage
      .getAccessToken()
      .then((t) => {
        if (mounted) {
          setToken(t);
          setReady(true);
        }
      })
      .catch(() => {
        if (mounted) setReady(true);
      });
    return () => {
      mounted = false;
    };
  }, [fileName]);

  if (!ready) {
    return <View style={[styles.placeholder, style]} />;
  }

  if (failed) {
    return (
      <View style={[styles.placeholder, style]}>
        <Text style={styles.errorText}>Photo unavailable</Text>
      </View>
    );
  }

  return (
    <Image
      source={{
        uri: apiClient.getTaskPhotoUrl(fileName),
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      }}
      style={style}
      resizeMode="cover"
      onError={() => setFailed(true)}
    />
  );
}

const styles = StyleSheet.create({
  placeholder: {
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    fontSize: 11,
    color: Colors.textMuted,
  },
});
