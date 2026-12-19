import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { theme } from '../theme/theme';

/**
 * In-app confirmation dialog matching the app's dark theme.
 */
export default function ConfirmDialog({
  visible,
  icon = 'alert-triangle',
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = false,
  confirmOnly = false,
  extraLabel,
  onExtra,
  extraInline = false,
  onConfirm,
  onCancel,
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel}>
        <Pressable style={styles.card} onPress={() => {}}>
          <View style={[styles.iconWrap, danger && styles.iconWrapDanger]}>
            <Feather
              name={icon}
              size={20}
              color={danger ? theme.colors.danger : theme.colors.accent2}
            />
          </View>

          <Text style={styles.title}>{title}</Text>
          {message ? <Text style={styles.message}>{message}</Text> : null}

          <View style={styles.actions}>
            {!confirmOnly ? (
              <Pressable
                onPress={onCancel}
                style={({ pressed }) => [styles.btn, styles.cancelBtn, pressed && styles.pressed]}
              >
                <Text style={styles.cancelText}>{cancelLabel}</Text>
              </Pressable>
            ) : null}
            {extraLabel && extraInline ? (
              <Pressable
                onPress={onExtra}
                style={({ pressed }) => [styles.btn, styles.extraInlineBtn, pressed && styles.pressed]}
              >
                <Text style={styles.extraInlineText} numberOfLines={1}>{extraLabel}</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={onConfirm}
              style={({ pressed }) => [
                styles.btn,
                danger ? styles.dangerBtn : styles.confirmBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.confirmText} numberOfLines={1}>{confirmLabel}</Text>
            </Pressable>
          </View>

          {extraLabel && !extraInline ? (
            <Pressable
              onPress={onExtra}
              style={({ pressed }) => [styles.extraBtn, pressed && styles.pressed]}
            >
              <Text style={styles.extraText}>{extraLabel}</Text>
            </Pressable>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 22,
    alignItems: 'center',
    ...theme.shadow.card,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: theme.colors.accentSoft,
    borderWidth: 1,
    borderColor: theme.colors.accentLine,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  iconWrapDanger: {
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
    borderColor: 'rgba(248, 113, 113, 0.32)',
  },
  title: {
    color: theme.colors.text,
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  message: {
    color: theme.colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 8,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 22,
    width: '100%',
  },
  btn: {
    flex: 1,
    minHeight: 44,
    borderRadius: theme.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtn: {
    backgroundColor: theme.colors.bgSecondary,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  confirmBtn: { backgroundColor: theme.colors.accent },
  dangerBtn: { backgroundColor: theme.colors.danger },
  pressed: { opacity: 0.85 },
  cancelText: { color: theme.colors.text, fontSize: 13.5, fontWeight: '700' },
  extraBtn: { marginTop: 14, paddingVertical: 6, paddingHorizontal: 10 },
  extraInlineBtn: {
    backgroundColor: 'rgba(248, 113, 113, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.35)',
  },
  extraInlineText: { color: theme.colors.danger, fontSize: 12.5, fontWeight: '800' },
  extraText: { color: theme.colors.danger, fontSize: 12.5, fontWeight: '700' },
  confirmText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
});
