import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../theme/theme';
import { t } from '../i18n/translations';
import { useSettingsStore } from '../store/useSettingsStore';

const RELEASES = [
  {
    version: '1.0.5',
    date: '2026-12-20',
    items: ['item_23'],
  },
  {
    version: '1.0.4',
    date: '2026-12-19',
    items: ['item_22'],
  },
  {
    version: '1.0.3',
    date: '2026-12-19',
    items: ['item_21'],
  },
  {
    version: '1.0.2',
    date: '2026-12-19',
    items: ['item_14', 'item_15', 'item_16', 'item_17', 'item_18', 'item_19', 'item_20'],
  },
  {
    version: '1.0.1',
    date: '2026-12-19',
    items: ['item_9', 'item_10', 'item_11', 'item_12', 'item_13'],
  },
  {
    version: '1.0.0',
    date: '2026-12-18',
    items: ['item_1', 'item_2', 'item_3', 'item_4', 'item_5', 'item_6', 'item_7', 'item_8'],
  },
];

export default function ChangelogPage({ visible, onClose }) {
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
          <Text style={styles.headerTitle}>{t(language, 'changelog.title')}</Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]}
          showsVerticalScrollIndicator={false}
        >
          {RELEASES.map((release) => (
            <View key={release.version} style={styles.release}>
              <View style={styles.releaseHeader}>
                <View style={styles.versionBadge}>
                  <Text style={styles.versionText}>v{release.version}</Text>
                </View>
                <Text style={styles.date}>{release.date}</Text>
              </View>

              {release.items.map((key) => (
                <View key={key} style={styles.itemRow}>
                  <View style={styles.bullet} />
                  <Text style={styles.itemText}>{t(language, `changelog.${key}`)}</Text>
                </View>
              ))}
            </View>
          ))}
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
  release: { marginBottom: 18 },
  releaseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  versionBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: theme.colors.accentSoft,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
  },
  versionText: { color: theme.colors.accent2, fontSize: 12, fontWeight: '800' },
  date: { color: theme.colors.textDim, fontSize: 12, fontWeight: '600' },
  itemRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 8 },
  bullet: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.colors.accent2,
    marginTop: 8,
  },
  itemText: { flex: 1, color: theme.colors.textMuted, fontSize: 13, lineHeight: 20 },
});
