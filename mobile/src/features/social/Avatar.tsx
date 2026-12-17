import { useState } from 'react';
import {
  Image,
  PixelRatio,
  StyleSheet,
  Text,
  View,
  type ImageStyle,
  type StyleProp,
} from 'react-native';
import { avatarUrlFor } from '../../../../frontend/src/imageCopies';
import { profileInitial } from '../../../../frontend/src/profileDisplay';
import { presenceDot, type PresenceStatus } from '../../../../frontend/src/presenceStatus';
import { useAuthorisedImage } from '../../data/authorisedImage';
import { useTheme } from '../../ui/theme';
import { hasProfileBorderArt } from '../../../../frontend/src/profileBorderShapes';
import { Frame } from '../../ui/AwardArt';

type Source = { uri: string };

/**
 * A server image (a profile or workout photo), read with the session token: photos are only
 * served to signed-in members who can see them. Android's <Image> drops request headers, so the
 * image is loaded as a data URI (see data/authorisedImage).
 */
export function useAuthSource(url: string | null | undefined): Source | null {
  const uri = useAuthorisedImage(url);
  return uri ? { uri } : null;
}

export function AuthImage({
  url,
  style,
  accessibilityLabel,
}: {
  url: string;
  style: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const source = useAuthSource(url);
  return (
    <View style={[style as object, { backgroundColor: colors.surface2, overflow: 'hidden' }]}>
      {source && (
        <Image
          source={source}
          style={StyleSheet.absoluteFill}
          accessibilityLabel={accessibilityLabel}
          accessibilityIgnoresInvertColors
        />
      )}
    </View>
  );
}

/** A member's photo, or their initial without one, with a dot while online or working out. */
export function Avatar({
  person,
  size: slot = 40,
  status = null,
}: {
  person: {
    profile_border?: string | null;
    display_name: string;
    profile_photo_url?: string | null;
  };
  size?: number;
  status?: PresenceStatus;
}) {
  const { colors } = useTheme();
  const size = hasProfileBorderArt(person.profile_border) ? slot * 0.56 : slot;
  const photo = person.profile_photo_url;
  const source = useAuthSource(
    photo && avatarUrlFor(photo, PixelRatio.getPixelSizeForLayoutSize(size)),
  );
  const [failed, setFailed] = useState<string | null>(null);
  const showPhoto = !!source && failed !== source.uri;
  const dot = presenceDot(status);
  const dotSize = Math.max(10, Math.round(size * 0.28));
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: slot, height: slot, alignItems: 'center', justifyContent: 'center' }}
    >
      <View style={{ width: size, height: size }}>
        <View
          style={[
            styles.circle,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: colors.accentSoft,
            },
          ]}
        >
          {showPhoto ? (
            <Image
              source={source}
              style={styles.photo}
              onError={() => setFailed(source.uri)}
              accessibilityIgnoresInvertColors
            />
          ) : (
            <Text style={{ fontSize: size * 0.42, fontWeight: '700', color: colors.accentText }}>
              {profileInitial({ ...person, username: '' })}
            </Text>
          )}
        </View>
        <Frame border={person.profile_border} size={size} />
        {dot && (
          <View
            style={[
              styles.dot,
              {
                width: dotSize,
                height: dotSize,
                borderRadius: dotSize / 2,
                borderColor: colors.surface,
                backgroundColor: dot === 'workout' ? colors.accent : colors.good,
              },
            ]}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  dot: { position: 'absolute', right: -1, bottom: -1, borderWidth: 2 },
});
