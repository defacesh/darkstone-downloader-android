import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../theme/theme';
import usePressScale from '../hooks/usePressScale';

const DOCK_HEIGHT = 64;
const PILL_SIZE = 44;
const LABEL_WIDTH = 88;

/**
 * Floating "magnetic" dock.
 * A single spring-driven `position` value moves the pill, the label chip and
 * the icon lift/scale of every item, so everything shares the same physics.
 */
export default function BottomDock({ items, activeKey, onChange, badges = {} }) {
  const insets = useSafeAreaInsets();
  const [dockWidth, setDockWidth] = useState(0);

  const activeIndex = Math.max(0, items.findIndex((item) => item.key === activeKey));
  const itemWidth = items.length > 0 ? dockWidth / items.length : 0;

  const position = useRef(new Animated.Value(0)).current;
  const badgeScale = useRef(new Animated.Value(1)).current;
  const queueBadge = Number(badges.queue) || 0;

  useEffect(() => {
    Animated.spring(position, {
      toValue: activeIndex,
      useNativeDriver: true,
      stiffness: 280,
      damping: 28,
      mass: 0.8,
    }).start();
  }, [activeIndex, position]);

  useEffect(() => {
    Animated.sequence([
      Animated.timing(badgeScale, { toValue: 1.35, duration: 110, useNativeDriver: true }),
      Animated.spring(badgeScale, { toValue: 1, useNativeDriver: true, friction: 4, tension: 180 }),
    ]).start();
  }, [queueBadge, badgeScale]);

  const slots = useMemo(() => items.map((_, index) => index), [items]);

  const pillX = useMemo(() => {
    if (itemWidth <= 0) return 0;
    return position.interpolate({
      inputRange: slots.length > 1 ? slots : [0, 1],
      outputRange:
        slots.length > 1
          ? slots.map((index) => index * itemWidth + (itemWidth - PILL_SIZE) / 2)
          : [0, (itemWidth - PILL_SIZE) / 2],
      extrapolate: 'clamp',
    });
  }, [position, slots, itemWidth]);

  const labelX = useMemo(() => {
    if (itemWidth <= 0) return 0;
    return position.interpolate({
      inputRange: slots.length > 1 ? slots : [0, 1],
      outputRange:
        slots.length > 1
          ? slots.map((index) => index * itemWidth + itemWidth / 2 - LABEL_WIDTH / 2)
          : [0, itemWidth / 2 - LABEL_WIDTH / 2],
      extrapolate: 'clamp',
    });
  }, [position, slots, itemWidth]);

  const activeLabel = useMemo(
    () => items.find((item) => item.key === activeKey)?.label || '',
    [items, activeKey]
  );

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View
        style={styles.dockArea}
        onLayout={(event) => setDockWidth(event.nativeEvent.layout.width)}
      >
        <Animated.View
          pointerEvents="none"
          style={[styles.labelChip, { transform: [{ translateX: labelX }] }]}
        >
          <Text style={styles.labelText} numberOfLines={1}>{activeLabel}</Text>
        </Animated.View>

        <View style={styles.dock}>
          <Animated.View
            pointerEvents="none"
            style={[styles.pill, { transform: [{ translateX: pillX }, { translateY: -9 }] }]}
          />

          {items.map((item, index) => {
            const active = item.key === activeKey;
            const badge = Number(badges[item.key]) || 0;
            return (
              <DockItem
                key={item.key}
                item={item}
                active={active}
                index={index}
                position={position}
                badge={badge}
                badgeScale={badgeScale}
                onPress={() => onChange(item.key)}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

function DockItem({ item, active, index, position, badge, badgeScale, onPress }) {
  const press = usePressScale(0.9);
  const combinedScale = Animated.multiply(
    press.scale,
    position.interpolate({
      inputRange: [index - 1, index, index + 1],
      outputRange: [1, 1.08, 1],
      extrapolate: 'clamp',
    })
  );

  return (
    <Pressable
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={styles.item}
    >
      <Animated.View
        style={{
          transform: [
            {
              translateY: position.interpolate({
                inputRange: [index - 1, index, index + 1],
                outputRange: [0, -9, 0],
                extrapolate: 'clamp',
              }),
            },
            { scale: combinedScale },
          ],
          position: 'relative',
        }}
      >
        <Feather name={item.icon} size={20} color={active ? '#FFFFFF' : theme.colors.textDim} />
        {badge > 0 ? (
          <Animated.View style={[styles.badge, { transform: [{ scale: badgeScale }] }]}>
            <Text style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text>
          </Animated.View>
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: 34, backgroundColor: theme.colors.bg },
  dockArea: { marginHorizontal: 20 },
  labelChip: {
    position: 'absolute',
    top: -30,
    width: LABEL_WIDTH,
    height: 22,
    borderRadius: 11,
    backgroundColor: theme.colors.cardAlt,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelText: { color: theme.colors.accent2, fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
  dock: {
    height: DOCK_HEIGHT,
    borderRadius: 26,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    ...theme.shadow.card,
  },
  pill: {
    position: 'absolute',
    top: (DOCK_HEIGHT - PILL_SIZE) / 2,
    left: 0,
    width: PILL_SIZE,
    height: PILL_SIZE,
    borderRadius: 16,
    backgroundColor: theme.colors.accent,
    ...theme.shadow.glow,
  },
  item: { flex: 1, height: DOCK_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -7,
    right: -9,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 3,
    borderRadius: 8,
    backgroundColor: theme.colors.accent,
    borderWidth: 1.5,
    borderColor: theme.colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' },
});
