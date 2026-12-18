import React, { useRef } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { theme } from '../theme/theme';

export default function PrimaryButton({
  title,
  onPress,
  disabled = false,
  loading = false,
  style,
  variant = 'primary',
  icon,
  compact = false,
}) {
  const isDisabled = disabled || loading;
  const ghost = variant === 'ghost';
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (toValue) => {
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      friction: 7,
      tension: 320,
    }).start();
  };

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => !isDisabled && animateTo(0.96)}
        onPressOut={() => animateTo(1)}
        disabled={isDisabled}
        style={({ pressed }) => [
          styles.button,
          compact && styles.compact,
          ghost && styles.ghost,
          pressed && !isDisabled && styles.pressed,
          isDisabled && styles.disabled,
        ]}
      >
        {loading ? (
          <ActivityIndicator color={ghost ? theme.colors.text : '#FFFFFF'} />
        ) : (
          <View style={styles.row}>
            {icon ? (
              <Feather
                name={icon}
                size={16}
                color={ghost ? theme.colors.text : '#FFFFFF'}
                style={styles.icon}
              />
            ) : null}
            <Text style={[styles.title, ghost && styles.ghostTitle]}>{title}</Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: {
    backgroundColor: theme.colors.accent,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: theme.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    ...theme.shadow.glow,
  },
  compact: { minHeight: 42, paddingVertical: 10 },
  ghost: { backgroundColor: theme.colors.cardAlt, borderWidth: 1, borderColor: theme.colors.border, shadowOpacity: 0, elevation: 0 },
  pressed: { opacity: 0.9 },
  disabled: { opacity: 0.5 },
  row: { flexDirection: 'row', alignItems: 'center' },
  icon: { marginRight: 8 },
  title: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  ghostTitle: { color: theme.colors.text },
});
