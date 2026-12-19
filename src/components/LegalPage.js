import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../theme/theme';
import { t } from '../i18n/translations';
import { useSettingsStore } from '../store/useSettingsStore';

/**
 * Full-screen legal notice page, opened from the About screen.
 */
export default function LegalPage({ visible, onClose }) {
  const insets = useSafeAreaInsets();
  const language = useSettingsStore((s) => s.language);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
        <View style={styles.header}>
          <Pressable
            onPress={onClose}
            hitSlop={10}
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={t(language, 'library.close')}
          >
            <Feather name="arrow-left" size={18} color={theme.colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>{t(language, 'about.legal')}</Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t(language, 'about.independence_title')}</Text>
            <Text style={styles.body}>{t(language, 'about.independence_body')}</Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t(language, 'about.ownership_title')}</Text>
            {['ownership_1', 'ownership_2', 'ownership_3'].map((key) => (
              <View key={key} style={styles.bulletRow}>
                <View style={styles.bullet} />
                <Text style={styles.body}>{t(language, `about.${key}`)}</Text>
              </View>
            ))}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t(language, 'about.restricted_title')}</Text>
            <Text style={styles.body}>{t(language, 'about.restricted_body')}</Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t(language, 'about.scope_title')}</Text>
            <Text style={styles.body}>{t(language, 'about.scope_body')}</Text>
          </View>

          <View style={styles.disclaimerBox}>
            <Feather name="info" size={14} color={theme.colors.textDim} />
            <Text style={styles.disclaimerText}>{t(language, 'about.disclaimer')}</Text>
          </View>

          <Text style={styles.footer}>v1.0.1</Text>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderSoft,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
  headerTitle: { color: theme.colors.text, fontSize: 16, fontWeight: '800' },
  headerSpacer: { width: 38 },
  content: { paddingHorizontal: 20, paddingTop: 20 },
  section: { marginBottom: 24 },
  sectionTitle: {
    color: theme.colors.text,
    fontSize: 14.5,
    fontWeight: '800',
    marginBottom: 10,
  },
  body: {
    color: theme.colors.textMuted,
    fontSize: 13,
    lineHeight: 20,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 8,
  },
  bullet: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.colors.accent2,
    marginTop: 8,
  },
  disclaimerBox: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: theme.colors.bgSecondary,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.borderSoft,
    padding: 14,
    marginBottom: 20,
  },
  disclaimerText: {
    flex: 1,
    color: theme.colors.textDim,
    fontSize: 12,
    lineHeight: 18,
  },
  footer: {
    textAlign: 'center',
    color: theme.colors.textDim,
    fontSize: 12,
    fontWeight: '600',
  },
});
