import { Image, type ImageProps } from 'expo-image';
import { useEffect, useRef } from 'react';
import { useAuthorisedImage, useAuthorisedImageSource } from '../data/authorisedImage';

/** A short fade for photos that arrive over the network; cached ones show at once. */
const ARRIVAL = { duration: 150, skipOnCacheHit: 'all' } as const;

/**
 * An image the API serves only to signed-in members, cached in memory and on disk (see
 * data/authorisedImage); a friend's photo is confirmed with the server each time it shows. It
 * draws nothing until it has loaded (or its placeholder meanwhile), so whatever sits behind it (an
 * initial, an icon or a tinted box) shows meanwhile and if it fails. Give it a fixed size or fill
 * a sized box, so the layout never moves when it arrives. `onError` also runs when the image can't
 * be asked for at all (no server, nobody signed in, or a friend's photo no longer shared).
 */
export function ServerImage({
  url,
  placeholderUrl,
  contentFit = 'cover',
  onError,
  ...props
}: Omit<ImageProps, 'source' | 'placeholder'> & {
  url: string | null | undefined;
  /** A smaller copy already on screen elsewhere, drawn until this one arrives. */
  placeholderUrl?: string | null;
}) {
  const { source, unavailable, shared } = useAuthorisedImageSource(url);
  const placeholder = useAuthorisedImage(placeholderUrl === url ? null : placeholderUrl);
  const report = useRef(onError);
  useEffect(() => {
    report.current = onError;
  });
  useEffect(() => {
    if (unavailable) report.current?.({ error: 'Not signed in' });
  }, [unavailable, url]);
  // While a friend's photo is being confirmed, the copy already on screen stands in.
  const drawn = source ?? (unavailable ? null : placeholder);
  if (!drawn) return null;
  return (
    <Image
      source={drawn}
      placeholder={source ? placeholder : null}
      placeholderContentFit={contentFit}
      contentFit={contentFit}
      // Friends' photos come from files kept by data/sharedImages, never from the disk cache.
      cachePolicy={shared ? 'memory' : 'memory-disk'}
      // Keyed by the image, not the file drawn, so the stand-in hands over without a blank frame.
      recyclingKey={url ?? drawn.uri}
      transition={ARRIVAL}
      accessibilityIgnoresInvertColors
      onError={onError}
      {...props}
    />
  );
}
