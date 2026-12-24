/**
 * Which stored copy of a photo to load for the size it is drawn at. Shared by the web and the
 * native app.
 *
 * The server keeps workout and machine photos at three sizes: a thumbnail (360 px on the long
 * side), a medium copy (1080 px) and the full photo (1800 px). Profile photos are a 512 px square
 * with a small copy (192 px). Servers from before the medium copy leave out `medium_url`; device
 * copies saved then lack it too, so each choice falls back to the copies such a server had.
 */

export const THUMBNAIL_SIDE = 360;
export const MEDIUM_SIDE = 1080;
export const AVATAR_SIDE = 512;
export const SMALL_AVATAR_SIDE = 192;

export interface PhotoCopies {
  thumbnail_url: string;
  /** Missing from servers, and device copies, from before the medium copy existed. */
  medium_url?: string;
  full_url: string;
  /** The full photo's size. */
  width: number;
  height: number;
}

/** A stored copy's width in pixels, from the full photo's size and the copy's longest side. */
export function copyWidth(photo: Pick<PhotoCopies, 'width' | 'height'>, side: number): number {
  const longest = Math.max(photo.width, photo.height, 1);
  return Math.max(1, Math.round(photo.width * Math.min(1, side / longest)));
}

/**
 * Candidates for a browser's `srcset`. Feed cards and inline views stop at the medium copy, which
 * covers them on a 3× screen; `full` adds the full photo for views that can be larger. Without a
 * medium copy the full photo is the only larger choice, as before it existed.
 */
export function photoSrcSet(photo: PhotoCopies, { full = false }: { full?: boolean } = {}): string {
  const candidates = [`${photo.thumbnail_url} ${copyWidth(photo, THUMBNAIL_SIDE)}w`];
  if (photo.medium_url) candidates.push(`${photo.medium_url} ${copyWidth(photo, MEDIUM_SIDE)}w`);
  if (full || !photo.medium_url) candidates.push(`${photo.full_url} ${photo.width}w`);
  return candidates.join(', ');
}

/**
 * The copy to load for a slot `pixels` device pixels wide (layout width × pixel ratio): the
 * smallest that covers it, else the largest allowed. Feed cards stop at the medium copy; `full`
 * allows the full photo. Without a medium copy a feed card keeps the thumbnail, as before.
 */
export function photoUrlFor(
  photo: PhotoCopies,
  pixels: number,
  { full = false }: { full?: boolean } = {},
): string {
  if (copyWidth(photo, THUMBNAIL_SIDE) >= pixels) return photo.thumbnail_url;
  if (photo.medium_url && (!full || copyWidth(photo, MEDIUM_SIDE) >= pixels)) {
    return photo.medium_url;
  }
  return full ? photo.full_url : photo.thumbnail_url;
}

/**
 * The small copy of a profile photo. Servers from before it ignore the extra parameter and send
 * the usual 512 px photo, so the address works with any server.
 */
export function smallAvatarUrl(url: string): string {
  return `${url}${url.includes('?') ? '&' : '?'}variant=small`;
}

/** The profile photo to load for an avatar `pixels` device pixels wide. */
export function avatarUrlFor(url: string, pixels: number): string {
  return pixels <= SMALL_AVATAR_SIDE ? smallAvatarUrl(url) : url;
}

/** Candidates for a browser's `srcset` of a profile photo. */
export function avatarSrcSet(url: string): string {
  return `${smallAvatarUrl(url)} ${SMALL_AVATAR_SIDE}w, ${url} ${AVATAR_SIDE}w`;
}

/**
 * What an `<img>` needs so the browser loads the copy that covers a profile photo drawn `rem`
 * wide on this screen. The width is in rem, as in the stylesheets: with larger text the photo is
 * drawn larger, and a small copy that no longer covers it is passed over. Without a width it is
 * always the full photo, as is one just chosen on this device, which has no other copy yet.
 */
export function avatarImage(
  url: string,
  rem?: number,
): { src: string; srcSet?: string; sizes?: string } {
  return rem === undefined || url.startsWith('blob:')
    ? { src: url }
    : { src: url, srcSet: avatarSrcSet(url), sizes: `${rem}rem` };
}
