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
 * Floating "magnetic dock" bottom navigation.
 * - Animated sliding pill behind the active item
 * - Neighbouring icons lift slightly around the active item (wave effect)
 * - Floating label chip above the active item
 */
export default function BottomDock({ items, activeKey, onChange, badges = {} }) {
  const insets = useSafeAreaInsets();
  const [dockWidth, setDockWidth] = useState(0);

  const activeIndex = Math.max(0, items.findIndex((item) => item.key === activeKey));
  const itemWidth = items.length > 0 ? dockWidth / items.length : 0;

  const pillX = useRef(new Animated.Value(0)).current;
  const badgeScale = useRef(new Animated.Value(1)).current;
  const queueBadge = Number(badges.queue) || 0;
  const labelX = useRef(new Animated.Value(0)).current;
  const labelScale = useRef(new Animated.Value(1)).current;
  const labelOpacity = useRef(new Animated.Value(0)).current;
  const pillScaleX = useRef(new Animated.Value(1)).current;
  const lifts = useRef(items.map(() => new Animated.Value(0))).current;
  const iconScales = useRef(items.map(() => new Animated.Value(1))).current;

  useEffect(() => {
    if (!itemWidth) return;

    Animated.parallel([
      Animated.spring(pillX, {
        toValue: activeIndex * itemWidth + (itemWidth - PILL_SIZE) / 2,
        useNativeDriver: true,
        stiffness: 240,
        damping: 24,
        mass: 0.9,
      }),
      Animated.spring(labelX, {
        toValue: activeIndex * itemWidth + itemWidth / 2 - LABEL_WIDTH / 2,
        useNativeDriver: true,
        stiffness: 240,
        damping: 24,
        mass: 0.9,
      }),
      Animated.sequence([
        Animated.timing(pillScaleX, { toValue: 0.86, duration: 80, useNativeDriver: true }),
        Animated.spring(pillScaleX, {
          toValue: 1,
          useNativeDriver: true,
          stiffness: 300,
          damping: 18,
        }),
      ]),
      Animated.sequence([
        Animated.timing(labelOpacity, { toValue: 0.25, duration: 70, useNativeDriver: true }),
        Animated.timing(labelOpacity, { toValue: 1, duration: 170, useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.timing(labelScale, { toValue: 0.82, duration: 80, useNativeDriver: true }),
        Animated.spring(labelScale, {
          toValue: 1,
          useNativeDriver: true,
          stiffness: 260,
          damping: 16,
        }),
      ]),
    ]).start();

    lifts.forEach((value, index) => {
      const distance = Math.abs(index - activeIndex);
      const target = distance === 0 ? -9 : distance === 1 ? -2.5 : 0;
      Animated.spring(value, {
        toValue: target,
        useNativeDriver: true,
        stiffness: 260,
        damping: 22,
      }).start();
    });

    iconScales.forEach((value, index) => {
      Animated.spring(value, {
        toValue: index === activeIndex ? 1.08 : 1,
        useNativeDriver: true,
        stiffness: 260,
        damping: 20,
      }).start();
    });
  }, [activeIndex, iconScales, itemWidth, lifts, labelOpacity, labelScale, labelX, pillScaleX, pillX]);

  useEffect(() => {
    Animated.sequence([
      Animated.timing(badgeScale, { toValue: 1.35, duration: 110, useNativeDriver: true }),
      Animated.spring(badgeScale, { toValue: 1, useNativeDriver: true, friction: 4, tension: 180 }),
    ]).start();
  }, [queueBadge, badgeScale]);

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
          style={[
            styles.labelChip,
            { opacity: labelOpacity, transform: [{ translateX: labelX }, { scale: labelScale }] },
          ]}
        >
          <Text style={styles.labelText} numberOfLines={1}>{activeLabel}</Text>
        </Animated.View>

        <View style={styles.dock}>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.pill,
              {
                transform: [
                  { translateX: pillX },
                  { translateY: -9 },
                  { scaleX: pillScaleX },
                ],
              },
            ]}
          />

          {items.map((item, index) => {
            const active = item.key === activeKey;
            const badge = Number(badges[item.key]) || 0;
            return (
              <DockItem
                key={item.key}
                item={item}
                active={active}
                badge={badge}
                badgeScale={badgeScale}
                lift={lifts[index]}
                iconScale={iconScales[index]}
                onPress={() => onChange(item.key)}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

function DockItem({ item, active, badge, badgeScale, lift, iconScale, onPress }) {
  const press = usePressScale(0.9);
  const combinedScale = Animated.multiply(press.scale, iconScale);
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
          transform: [{ translateY: lift }, { scale: combinedScale }],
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
  wrap: {
    paddingTop: 34,
    backgroundColor: theme.colors.bg,
  },
  dockArea: {
    marginHorizontal: 20,
  },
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
  labelText: {
    color: theme.colors.accent2,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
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
  item: {
    flex: 1,
    height: DOCK_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemPressed: { opacity: 0.7 },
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
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
});
