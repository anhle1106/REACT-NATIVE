import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { getAvatarColor, getInitials } from '../utils/timeUtils';

interface AvatarProps {
  name?: string;
  uri?: string;
  size?: number;
  online?: boolean;
  showOnlineDot?: boolean;
  isGroup?: boolean;
}

export const Avatar: React.FC<AvatarProps> = ({
  name = '',
  uri,
  size = 44,
  online = false,
  showOnlineDot = false,
  isGroup = false,
}) => {
  const bg = isGroup ? '#4B6584' : getAvatarColor(name);
  const dotSize = Math.max(10, Math.round(size * 0.26));

  return (
    <View style={{ width: size, height: size }}>
      {uri ? (
        <Image
          source={{ uri }}
          style={[
            styles.image,
            { width: size, height: size, borderRadius: size / 2 },
          ]}
        />
      ) : (
        <View
          style={[
            styles.placeholder,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: bg,
            },
          ]}
        >
          <Text
            style={[
              styles.initials,
              { fontSize: Math.max(12, Math.round(size * 0.36)) },
            ]}
          >
            {isGroup ? 'NH' : getInitials(name)}
          </Text>
        </View>
      )}
      {showOnlineDot && (
        <View
          style={[
            styles.dot,
            {
              width: dotSize,
              height: dotSize,
              borderRadius: dotSize / 2,
              backgroundColor: online ? colors.online : '#CBD5E1',
            },
          ]}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  image: {
    backgroundColor: '#E5E7EB',
  },
  placeholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  initials: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  dot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
});
