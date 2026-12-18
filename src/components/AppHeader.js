import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme/theme';

/**
 * Shared screen header: big title + optional subtitle and right action.
 * Keeps every tab visually consistent.
 */
export default function AppHeader({ title, subtitle, right, children }) {
  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <View style={styles.textCol}>
          <Text style={styles.title} numberOfLines={2}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 18 },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  textCol: { flex: 1, minWidth: 0, paddingRight: 12 },
  brandRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  brandDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: theme.colors.accent,
    marginRight: 7,
    shadowColor: theme.colors.accent,
    shadowOpacity: 0.9,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
    elevation: 4,
  },
  brand: {
    color: theme.colors.textMuted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 2.2,
  },
  title: { color: theme.colors.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
  subtitle: { color: theme.colors.textMuted, fontSize: 14, marginTop: 5, lineHeight: 20 },
  right: { paddingTop: 2 },
});
