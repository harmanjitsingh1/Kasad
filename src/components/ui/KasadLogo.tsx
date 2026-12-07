import { View, Text } from 'react-native';
import Svg, { Path } from 'react-native-svg';

interface KasadLogoProps {
  size?: number;
  showText?: boolean;
}

export default function KasadLogo({ size = 56, showText = true }: KasadLogoProps) {
  return (
    <View className="flex-row items-center">
      <Svg width={size} height={size} viewBox="0 0 512 512" fill="none">
        <Path
          d="M96 144C96 108.654 124.654 80 160 80H352C387.346 80 416 108.654 416 144V312C416 347.346 387.346 376 352 376H216L132 440V376H160C124.654 376 96 347.346 96 312V144Z"
          fill="#2563EB"
        />
        <Path
          d="M204 156H242V216L298 156H344L278 226L348 304H300L242 238V304H204V156Z"
          fill="#FFFFFF"
        />
      </Svg>

      {showText && (
        <Text className="text-3xl font-extrabold tracking-tight text-gray-900 ml-2.5">
          Kasad
        </Text>
      )}
    </View>
  );
}