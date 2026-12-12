import { useRef } from 'react';
import { Animated, PanResponder, Platform, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface SwipeableMessageRowProps {
  enabled?: boolean;
  onReply: () => void;
  children: React.ReactNode;
}

const TRIGGER_THRESHOLD = 46;
const MAX_DRAG = 68;
const USE_NATIVE_DRIVER = Platform.OS !== 'web';

/**
 * Wraps a message bubble with a right-swipe gesture to trigger a quoted reply.
 */
export function SwipeableMessageRow({
  enabled = true,
  onReply,
  children,
}: SwipeableMessageRowProps) {
  const translateX = useRef(new Animated.Value(0)).current;
  const triggeredRef = useRef(false);
  const onReplyRef = useRef(onReply);
  onReplyRef.current = onReply;

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, gesture) => {
        if (!enabled) return false;
        return (
          gesture.dx > 10 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5
        );
      },
      onPanResponderGrant: () => {
        triggeredRef.current = false;
      },
      onPanResponderMove: (_evt, gesture) => {
        const clamped = Math.max(0, Math.min(gesture.dx * 0.75, MAX_DRAG));
        translateX.setValue(clamped);
        if (clamped >= TRIGGER_THRESHOLD) {
          triggeredRef.current = true;
        }
      },
      onPanResponderRelease: () => {
        if (triggeredRef.current) {
          onReplyRef.current();
        }
        Animated.spring(translateX, {
          toValue: 0,
          friction: 7,
          tension: 90,
          useNativeDriver: USE_NATIVE_DRIVER,
        }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(translateX, {
          toValue: 0,
          friction: 7,
          tension: 90,
          useNativeDriver: USE_NATIVE_DRIVER,
        }).start();
      },
    })
  ).current;

  const iconOpacity = translateX.interpolate({
    inputRange: [10, TRIGGER_THRESHOLD],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const iconScale = translateX.interpolate({
    inputRange: [10, TRIGGER_THRESHOLD],
    outputRange: [0.6, 1],
    extrapolate: 'clamp',
  });

  return (
    <View className="relative justify-center">
      <Animated.View
        pointerEvents="none"
        style={{
          opacity: iconOpacity,
          transform: [{ scale: iconScale }],
        }}
        className="absolute left-1 w-8 h-8 rounded-full bg-blue-100 items-center justify-center"
      >
        <Ionicons name="arrow-undo" size={16} color="#2563EB" />
      </Animated.View>

      <Animated.View
        style={{ transform: [{ translateX }] }}
        {...panResponder.panHandlers}
      >
        {children}
      </Animated.View>
    </View>
  );
}
