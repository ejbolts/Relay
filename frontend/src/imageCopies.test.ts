import { describe, expect, it } from 'vitest';
import {
  avatarImage,
  avatarSrcSet,
  avatarUrlFor,
  copyWidth,
  photoSrcSet,
  photoUrlFor,
  smallAvatarUrl,
} from './imageCopies';

const landscape = {
  thumbnail_url: '/p/1?variant=thumbnail',
  medium_url: '/p/1?variant=medium',
  full_url: '/p/1?variant=full',
  width: 1800,
  height: 1350,
};
const older = { ...landscape, medium_url: undefined };

describe('copyWidth', () => {
  it('scales the full photo to the copy’s longest side and never enlarges it', () => {
    expect(copyWidth(landscape, 360)).toBe(360);
    expect(copyWidth(landscape, 1080)).toBe(1080);
    expect(copyWidth({ width: 1350, height: 1800 }, 1080)).toBe(810);
    expect(copyWidth({ width: 640, height: 480 }, 1080)).toBe(640);
  });
});

describe('photoSrcSet', () => {
  it('stops at the medium copy unless the full photo is asked for', () => {
    expect(photoSrcSet(landscape)).toBe('/p/1?variant=thumbnail 360w, /p/1?variant=medium 1080w');
    expect(photoSrcSet(landscape, { full: true })).toBe(
      '/p/1?variant=thumbnail 360w, /p/1?variant=medium 1080w, /p/1?variant=full 1800w',
    );
  });

  it('offers the full photo when a server or saved copy has no medium copy', () => {
    expect(photoSrcSet(older)).toBe('/p/1?variant=thumbnail 360w, /p/1?variant=full 1800w');
  });
});

describe('photoUrlFor', () => {
  it('picks the smallest copy that covers the slot', () => {
    expect(photoUrlFor(landscape, 330)).toBe(landscape.thumbnail_url);
    expect(photoUrlFor(landscape, 1074)).toBe(landscape.medium_url);
    expect(photoUrlFor(landscape, 1074, { full: true })).toBe(landscape.medium_url);
    expect(photoUrlFor(landscape, 1170, { full: true })).toBe(landscape.full_url);
  });

  it('keeps feed cards at the medium copy however wide they are', () => {
    expect(photoUrlFor(landscape, 2400)).toBe(landscape.medium_url);
  });

  it('keeps what older servers offered when there is no medium copy', () => {
    expect(photoUrlFor(older, 1074)).toBe(older.thumbnail_url);
    expect(photoUrlFor(older, 1074, { full: true })).toBe(older.full_url);
  });
});

describe('profile photo copies', () => {
  it('adds the small copy’s parameter to a versioned address', () => {
    expect(smallAvatarUrl('/api/profile/photo?v=abc')).toBe(
      '/api/profile/photo?v=abc&variant=small',
    );
    expect(smallAvatarUrl('/api/profile/photo')).toBe('/api/profile/photo?variant=small');
  });

  it('uses the small copy up to its own size', () => {
    expect(avatarUrlFor('/a?v=1', 168)).toBe('/a?v=1&variant=small');
    expect(avatarUrlFor('/a?v=1', 192)).toBe('/a?v=1&variant=small');
    expect(avatarUrlFor('/a?v=1', 312)).toBe('/a?v=1');
    expect(avatarSrcSet('/a?v=1')).toBe('/a?v=1&variant=small 192w, /a?v=1 512w');
  });

  it('describes the drawn width in rem, and is the full photo without one', () => {
    expect(avatarImage('/a?v=1', 2)).toEqual({
      src: '/a?v=1',
      srcSet: '/a?v=1&variant=small 192w, /a?v=1 512w',
      sizes: '2rem',
    });
    expect(avatarImage('/a?v=1')).toEqual({ src: '/a?v=1' });
  });

  it('shows a photo that is still only on this device as it is', () => {
    // The preview of a photo just chosen: only the server has small copies.
    const preview = 'blob:https://gym.example.com/5f0c';
    expect(avatarImage(preview, 4.5)).toEqual({ src: preview });
  });
});
