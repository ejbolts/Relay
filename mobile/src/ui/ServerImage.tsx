import { Image, type ImageProps } from 'expo-image';
import { useEffect, useRef } from 'react';
import { useAuthorisedImage, useAuthorisedImageSource } from '../data/authorisedImage';

/** A short fade for photos that arrive over the network; cached ones show at once. */
const ARRIVAL = { duration: 150, skipOnCacheHit: 'all' } as const;

/**
 * An image the API serves only to signed-in members, cached in memory and on disk (see
 * data/authorisedImage). It draws nothing until it has loaded, so whatever sits behind it (an
 * initial, an icon or a tinted box) shows meanwhile and if it fails. Give it a fixed size or
 * fill a sized box, so the layout never moves when it arrives. `onError` also runs when the image
 * can't be asked for at all (no server, or nobody signed in).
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
  const { source, unavailable } = useAuthorisedImageSource(url);
  const placeholder = useAuthorisedImage(placeholderUrl === url ? null : placeholderUrl);
  const report = useRef(onError);
  useEffect(() => {
    report.current = onError;
  });
  useEffect(() => {
    if (unavailable) report.current?.({ error: 'Not signed in' });
  }, [unavailable, url]);
  if (!source) return null;
  return (
    <Image
      source={source}
      placeholder={placeholder}
      placeholderContentFit={contentFit}
      contentFit={contentFit}
      cachePolicy="memory-disk"
      recyclingKey={source.cacheKey ?? source.uri}
      transition={ARRIVAL}
      accessibilityIgnoresInvertColors
      onError={onError}
      {...props}
    />
  );
}
