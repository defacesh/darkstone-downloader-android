import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { theme } from '../theme/theme';
import FadeIn from './FadeIn';

export default function EmptyState({ icon = 'inbox', title, subtitle, message, style }) {
  const text = message || subtitle;
  const iconStr = String(icon || 'inbox');
  const mapped = { '⬇️': 'download', '📥': 'inbox', '📚': 'folder' }[iconStr];
  const isEmoji = !mapped && /[^a-z0-9\-_]/i.test(iconStr);
  return (
    <FadeIn offset={14}>
      <View style={[styles.container, style]}>
        <View style={styles.iconWrap}>
          {isEmoji ? (
            <Text style={styles.emoji}>{iconStr}</Text>
          ) : (
            <Feather name={mapped || iconStr} size={28} color={theme.colors.accent} />
          )}
        </View>
        {title ? <Text style={styles.title}>{title}</Text> : null}
        {text ? <Text style={styles.message}>{text}</Text> : null}
      </View>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'center', paddingVertical: 36, paddingHorizontal: 24 },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: theme.colors.accentSoft,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: { color: theme.colors.text, fontSize: 17, fontWeight: '700', marginBottom: 6, textAlign: 'center' },
  message: { color: theme.colors.textMuted, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  emoji: { fontSize: 28 },
});
