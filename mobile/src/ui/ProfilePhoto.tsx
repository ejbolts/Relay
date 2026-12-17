import { Image } from 'expo-image';
import { useState } from 'react';
import { PixelRatio, StyleSheet, Text, View } from 'react-native';
import { avatarUrlFor, smallAvatarUrl } from '../../../frontend/src/imageCopies';
import { profileInitial } from '../../../frontend/src/profileDisplay';
import type { User } from '../../../frontend/src/types';
import { apiOrigin } from '../data/api';
import { useOpeningAfterSignIn } from '../data/openingPhase';
import { ServerImage } from './ServerImage';
import { useTheme } from './theme';
import { hasProfileBorderArt } from '../../../frontend/src/profileBorderShapes';
import { Frame } from './AwardArt';

/**
 * The account's photo, or its initial without one. `preview` shows a photo picked on this phone
 * before it is saved; `hidden` shows the initial, as when the photo is about to be removed.
 */
export function ProfilePhoto({
  user,
  size: slot,
  preview,
  hidden,
}: {
  user: Pick<User, 'display_name' | 'username' | 'profile_photo_url' | 'profile_border'>;
  size: number;
  preview?: string | null;
  hidden?: boolean;
}) {
  const { colors } = useTheme();
  const size = hasProfileBorderArt(user.profile_border) ? slot * 0.56 : slot;
  const photo = hidden || !apiOrigin ? null : (user.profile_photo_url ?? null);
  const small = photo && smallAvatarUrl(photo);
  // On the first open after signing in, a large copy waits until Home's reads are done, with the
  // small copy meanwhile; from then on the small copy stands in until the large one arrives.
  const holding = useOpeningAfterSignIn();
  const [startedSmall] = useState(holding);
  const url = holding
    ? small
    : photo && avatarUrlFor(photo, PixelRatio.getPixelSizeForLayoutSize(size));
  return (
    <View style={{ width: slot, height: slot, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size, height: size }}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.avatar,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              borderColor: colors.accent,
              backgroundColor: colors.accentSoft,
            },
          ]}
        >
          {/* The initial shows until the photo arrives, and stays without one. */}
          <Text style={{ fontSize: size * 0.4, fontWeight: '700', color: colors.accentText }}>
            {profileInitial(user)}
          </Text>
          {preview ? (
            <Image
              source={{ uri: preview }}
              style={StyleSheet.absoluteFill}
              accessibilityIgnoresInvertColors
            />
          ) : (
            <ServerImage
              url={url}
              placeholderUrl={startedSmall ? small : null}
              style={StyleSheet.absoluteFill}
            />
          )}
        </View>
        <Frame border={user.profile_border} size={size} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
