import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PHOTO_UNAVAILABLE } from '../../../../frontend/src/workoutPhotoRules';
import { Icon } from '../../ui/Icon';
import { ZoomablePhoto } from './ZoomablePhoto';

export interface ViewerPhoto {
  id: string;
  url: string;
  /** A smaller copy already shown on the screen behind, drawn until the photo arrives. */
  placeholderUrl?: string;
  /** Spoken description, such as "Photo 2 of Alex’s Push day". */
  label: string;
}

/**
 * Photos full screen on black, as the web's viewer: swipe between them, pinch or double tap to
 * zoom, and on your own workout, remove the one showing. Close returns to the screen behind.
 */
export function PhotoViewer({
  photos,
  initialIndex = 0,
  title,
  onClose,
  onRemove,
}: {
  photos: ViewerPhoto[];
  initialIndex?: number;
  title: (index: number) => string;
  onClose: () => void;
  /** Given for your own photos: removes the one showing. */
  onRemove?: (photo: ViewerPhoto) => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(initialIndex);
  /** A zoomed or pinched photo has the fingers to itself: the pages stop until it is let go or removed. */
  const [heldId, setHeldId] = useState<string | null>(null);
  const held = photos.some((photo) => photo.id === heldId);
  const pages = useRef<ScrollViewInstance>(null);
  const current = photos[Math.min(index, photos.length - 1)];
  const bar = 52;
  const area = height - insets.top - insets.bottom - bar;
  return (
    <Modal
      visible
      animationType="fade"
      presentationStyle="overFullScreen"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      {/* A modal is a separate native window, so its gestures need their own root. */}
      <GestureHandlerRootView
        style={[styles.page, { paddingTop: insets.top, paddingBottom: insets.bottom }]}
      >
        <View style={[styles.bar, { height: bar }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={8}
            onPress={onClose}
            style={({ pressed }) => [styles.round, pressed && { opacity: 0.6 }]}
          >
            <Icon name="close" size={16} color="#fff" />
          </Pressable>
          <Text accessibilityRole="header" style={styles.title} numberOfLines={1}>
            {title(index)}
          </Text>
          {onRemove && current ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove photo"
              hitSlop={8}
              onPress={() => onRemove(current)}
              style={({ pressed }) => [styles.round, pressed && { opacity: 0.6 }]}
            >
              <Icon name="trash" size={17} color="#fff" />
            </Pressable>
          ) : (
            <View style={styles.spacer} />
          )}
        </View>
        <ScrollView
          ref={pages}
          testID="photo-pages"
          horizontal
          pagingEnabled
          scrollEnabled={!held}
          showsHorizontalScrollIndicator={false}
          contentOffset={{ x: initialIndex * width, y: 0 }}
          onMomentumScrollEnd={(event) =>
            setIndex(Math.round(event.nativeEvent.contentOffset.x / width))
          }
        >
          {photos.map((photo, page) => (
            <ViewerImage
              key={photo.id}
              photo={photo}
              width={width}
              height={area}
              onHold={(next) => {
                setHeldId((held) => (next ? photo.id : held === photo.id ? null : held));
                if (!next) return;
                // A pinch that caught the pages part way between two photos keeps this one.
                pages.current?.scrollTo({ x: page * width, animated: false });
                setIndex(page);
              }}
            />
          ))}
        </ScrollView>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** One photo, fitted to the screen; it says so when it can't be loaded. */
function ViewerImage({
  photo,
  width,
  height,
  onHold,
}: {
  photo: ViewerPhoto;
  width: number;
  height: number;
  onHold: (held: boolean) => void;
}) {
  const [result, setResult] = useState<{ url: string; loaded: boolean } | null>(null);
  const shown = result?.url === photo.url ? result : null;
  return (
    <View style={[styles.slide, { width, height }]}>
      {shown && !shown.loaded ? (
        <Text accessibilityRole="alert" style={styles.problem}>
          {PHOTO_UNAVAILABLE}
        </Text>
      ) : (
        <>
          {/* Behind the photo: seen only until it (or the copy standing in for it) appears. */}
          {!shown && <ActivityIndicator color="#fff" accessibilityLabel="Loading photo" />}
          <ZoomablePhoto
            url={photo.url}
            placeholderUrl={photo.placeholderUrl}
            label={photo.label}
            width={width}
            height={height}
            onHold={onHold}
            onLoad={() => setResult({ url: photo.url, loaded: true })}
            onError={() => setResult({ url: photo.url, loaded: false })}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#000' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 12,
  },
  round: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  spacer: { width: 36, height: 36 },
  title: { flex: 1, color: '#fff', fontSize: 17, fontWeight: '600', textAlign: 'center' },
  slide: { alignItems: 'center', justifyContent: 'center' },
  problem: { color: '#fff', fontSize: 15, textAlign: 'center', paddingHorizontal: 32 },
});
