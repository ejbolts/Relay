import type { ImageProps } from 'expo-image';
import { PixelRatio, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { avatarUrlFor, smallAvatarUrl } from '../../../../frontend/src/imageCopies';
import { profileInitial } from '../../../../frontend/src/profileDisplay';
import { presenceDot, type PresenceStatus } from '../../../../frontend/src/presenceStatus';
import { ServerImage } from '../../ui/ServerImage';
import { useTheme } from '../../ui/theme';
import { hasProfileBorderArt } from '../../../../frontend/src/profileBorderShapes';
import { Frame } from '../../ui/AwardArt';

/** How wide an avatar's photo is drawn in a `slot`: smaller inside a border's artwork. */
const photoSize = (border: string | null | undefined, slot: number) =>
  hasProfileBorderArt(border) ? slot * 0.56 : slot;

/** The avatar slot at the top of a profile, larger with a border's artwork around it. */
export const profileHeaderSlot = (border: string | null | undefined) => (border ? 90 : 72);

/** The copy of a member's photo that covers their avatar in a `slot` on this screen. */
export function avatarPhotoUrl(
  person: { profile_border?: string | null; profile_photo_url?: string | null },
  slot: number,
): string | null {
  const photo = person.profile_photo_url;
  if (!photo) return null;
  const size = photoSize(person.profile_border, slot);
  return avatarUrlFor(photo, PixelRatio.getPixelSizeForLayoutSize(size));
}

/**
 * A server photo (a workout photo) in a tinted box of the given size, which shows until it loads.
 * Photos are only served to signed-in members who can see them (see data/authorisedImage).
 */
export function AuthImage({
  url,
  style,
  accessibilityLabel,
  priority,
}: {
  url: string;
  style: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  priority?: ImageProps['priority'];
}) {
  const { colors } = useTheme();
  return (
    <View style={[style, { backgroundColor: colors.surface2, overflow: 'hidden' }]}>
      <ServerImage
        url={url}
        style={StyleSheet.absoluteFill}
        accessibilityLabel={accessibilityLabel}
        priority={priority}
      />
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
  const size = photoSize(person.profile_border, slot);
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
          {/* The initial shows until the photo arrives, and stays if it can't load. A large avatar
              draws the feed's small copy meanwhile. */}
          <Text style={{ fontSize: size * 0.42, fontWeight: '700', color: colors.accentText }}>
            {profileInitial({ ...person, username: '' })}
          </Text>
          <ServerImage
            url={avatarPhotoUrl(person, slot)}
            placeholderUrl={person.profile_photo_url && smallAvatarUrl(person.profile_photo_url)}
            style={StyleSheet.absoluteFill}
          />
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
  dot: { position: 'absolute', right: -1, bottom: -1, borderWidth: 2 },
});
