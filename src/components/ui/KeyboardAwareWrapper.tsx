import {
  ComponentRef,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Dimensions,
  Keyboard,
  Platform,
  ScrollView,
  TextInput,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

interface KeyboardAwareHelpers {
  onInputFocus: () => void;
}

interface KeyboardAwareWrapperProps {
  children: React.ReactNode | ((helpers: KeyboardAwareHelpers) => React.ReactNode);
}

const EXTRA_INPUT_MARGIN = 72;
const MIN_CLEARANCE = 24;

/**
 * Wraps form screens in a SafeAreaView + ScrollView that pads for the active keyboard
 * and keeps the focused TextInput visible across iOS, Android, and Web.
 */
export function KeyboardAwareWrapper({ children }: KeyboardAwareWrapperProps) {
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const keyboardTopYRef = useRef(0);
  const scrollOffsetYRef = useRef(0);
  const insets = useSafeAreaInsets();

  const scrollToFocusedInput = useCallback(
    (explicitKeyboardTopY?: number) => {
      if (Platform.OS === 'web') return;

      setTimeout(() => {
        const kbTop = explicitKeyboardTopY ?? keyboardTopYRef.current;
        if (kbTop <= 0) return;

        const focusedInput = TextInput.State.currentlyFocusedInput();
        if (focusedInput && typeof focusedInput.measureInWindow === 'function') {
          focusedInput.measureInWindow((_x, y, _w, height) => {
            const minVisibleTop = insets.top + 16;
            const inputBottom = y + height;

            if (inputBottom > kbTop - MIN_CLEARANCE) {
              const desiredDelta = inputBottom - (kbTop - EXTRA_INPUT_MARGIN);
              const maxDeltaKeepingTopVisible = Math.max(0, y - minVisibleTop);
              const delta =
                y > minVisibleTop
                  ? Math.min(desiredDelta, maxDeltaKeepingTopVisible)
                  : desiredDelta;

              if (delta > 0) {
                scrollRef.current?.scrollTo({
                  y: Math.max(0, scrollOffsetYRef.current + delta),
                  animated: true,
                });
              }
            } else if (y < minVisibleTop) {
              const delta = y - minVisibleTop;
              scrollRef.current?.scrollTo({
                y: Math.max(0, scrollOffsetYRef.current + delta),
                animated: true,
              });
            }
          });
          return;
        }

        scrollRef.current?.scrollToEnd({ animated: true });
      }, 80);
    },
    [insets.top]
  );

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      const kbHeight = e.endCoordinates.height;
      const kbTop =
        e.endCoordinates.screenY > 0
          ? e.endCoordinates.screenY
          : Dimensions.get('window').height - kbHeight;

      keyboardTopYRef.current = kbTop;
      setKeyboardHeight(kbHeight);
      scrollToFocusedInput(kbTop);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      keyboardTopYRef.current = 0;
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [scrollToFocusedInput]);

  const handleInputFocus = useCallback(() => {
    scrollToFocusedInput();
  }, [scrollToFocusedInput]);

  return (
    <SafeAreaView className="flex-1 bg-white">
      <ScrollView
        ref={scrollRef}
        onScroll={(e) => {
          scrollOffsetYRef.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={16}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          paddingHorizontal: 24,
          paddingTop: 24,
          paddingBottom: keyboardHeight > 0 ? keyboardHeight + 32 : 32,
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        {typeof children === 'function'
          ? children({ onInputFocus: handleInputFocus })
          : children}
      </ScrollView>
    </SafeAreaView>
  );
}
