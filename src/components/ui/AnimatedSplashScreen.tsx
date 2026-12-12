import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import KasadLogo from './KasadLogo';

interface AnimatedSplashScreenProps {
  /** Whether app initialization (such as session restoration) has completed. */
  isAppReady: boolean;
  /** Render as a full-screen overlay that fades out once ready. Defaults to true. */
  overlay?: boolean;
  /** Called after the exit fade animation completes. */
  onFinish?: () => void;
}

const MIN_DISPLAY_MS = 1000;
const ENTRANCE_MS = 420;
const EXIT_MS = 320;
const USE_NATIVE_DRIVER = Platform.OS !== 'web';

/**
 * Branded splash screen displaying the Kasad logo with a smooth entrance and fade-out.
 */
export default function AnimatedSplashScreen({
  isAppReady,
  overlay = true,
  onFinish,
}: AnimatedSplashScreenProps) {
  const [minDelayElapsed, setMinDelayElapsed] = useState(false);

  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const logoOpacity = useRef(new Animated.Value(0.7)).current;
  const logoScale = useRef(new Animated.Value(0.94)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const textTranslateY = useRef(new Animated.Value(8)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: ENTRANCE_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 8,
        tension: 65,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(textOpacity, {
        toValue: 1,
        duration: ENTRANCE_MS,
        delay: 80,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(textTranslateY, {
        toValue: 0,
        duration: ENTRANCE_MS,
        delay: 80,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();

    const timer = setTimeout(() => {
      setMinDelayElapsed(true);
    }, MIN_DISPLAY_MS);

    return () => clearTimeout(timer);
  }, [logoOpacity, logoScale, textOpacity, textTranslateY]);

  useEffect(() => {
    if (!overlay || !isAppReady || !minDelayElapsed) return;

    Animated.timing(overlayOpacity, {
      toValue: 0,
      duration: EXIT_MS,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start(({ finished }) => {
      if (finished) {
        onFinish?.();
      }
    });
  }, [overlay, isAppReady, minDelayElapsed, overlayOpacity, onFinish]);

  return (
    <Animated.View
      pointerEvents={overlay && isAppReady && minDelayElapsed ? 'none' : 'auto'}
      style={[
        overlay ? StyleSheet.absoluteFill : styles.inline,
        overlay ? styles.overlayZIndex : undefined,
        { opacity: overlayOpacity },
      ]}
      className="bg-white"
    >
      <SafeAreaView className="flex-1 items-center justify-center px-6">
        <Animated.View
          style={{
            opacity: logoOpacity,
            transform: [{ scale: logoScale }],
          }}
          className="items-center"
        >
          <View className="w-28 h-28 rounded-3xl bg-blue-50 border border-blue-100 items-center justify-center mb-5 shadow-sm">
            <KasadLogo size={68} showText={false} />
          </View>
        </Animated.View>

        <Animated.View
          style={{
            opacity: textOpacity,
            transform: [{ translateY: textTranslateY }],
          }}
          className="items-center"
        >
          <Text className="text-4xl font-extrabold tracking-tight text-gray-900">
            Kasad
          </Text>
          <Text className="text-sm font-medium text-gray-500 mt-1.5 tracking-wide">
            Simple, real-time messaging
          </Text>
        </Animated.View>

        <View className="absolute bottom-14 items-center">
          <ActivityIndicator size="small" color="#2563EB" />
        </View>
      </SafeAreaView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlayZIndex: {
    zIndex: 50,
  },
  inline: {
    flex: 1,
  },
});
