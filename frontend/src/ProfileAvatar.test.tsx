import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProfileAvatar } from './ProfileAvatar';

const account = { display_name: 'Lifter', username: 'lifter' };

describe('ProfileAvatar', () => {
  it("shows the account's photo when it has one", () => {
    const markup = renderToStaticMarkup(
      <ProfileAvatar
        className="profile-avatar"
        user={{ ...account, profile_photo_url: '/api/profile/photo?v=abc' }}
      />,
    );
    expect(markup).toContain('class="profile-avatar has-photo"');
    expect(markup).toContain('src="/api/profile/photo?v=abc"');
    expect(markup).not.toContain('>L<');
  });

  it('offers the small copy only where it covers the avatar', () => {
    const photo = '/api/profile/photo?v=abc';
    const img = (className: string, animated = false) =>
      renderToStaticMarkup(
        <ProfileAvatar
          className={className}
          user={{ ...account, profile_photo_url: photo }}
          animated={animated}
        />,
      );
    const small = `srcSet="${photo}&amp;variant=small 192w, ${photo} 512w"`;
    expect(img('shared-profile-avatar small')).toContain(small);
    expect(img('shared-profile-avatar small')).toContain('sizes="3.25rem"');
    expect(img('profile-avatar')).toContain('sizes="4.5rem"');
    // A profile header's moving border does not make its 4.5rem avatar any larger.
    expect(img('profile-avatar', true)).toContain(small);
    expect(img('profile-avatar', true)).toContain('sizes="4.5rem"');
    // Spotlights and border previews are drawn larger than the small copy covers.
    for (const large of [
      img('profile-avatar border-loss-avatar'),
      img('profile-avatar border-preview-avatar', true),
      img('profile-avatar today-profile-avatar', true),
      img('profile-avatar unlock-avatar', true),
    ]) {
      expect(large).toContain(`src="${photo}"`);
      expect(large).not.toContain('srcSet');
      expect(large).not.toContain('sizes=');
    }
  });

  it('falls back to the initial without a photo', () => {
    const markup = renderToStaticMarkup(
      <ProfileAvatar className="profile-avatar" user={{ ...account, profile_photo_url: null }} />,
    );
    expect(markup).toBe('<span class="profile-avatar" aria-hidden="true">L</span>');
  });

  it('draws the border the account wears around the photo', () => {
    const markup = renderToStaticMarkup(
      <ProfileAvatar
        className="profile-avatar"
        user={{ ...account, profile_photo_url: '/photo.webp', profile_border: 'veteran' }}
      />,
    );
    // The grade lets a layout make room for how far the frame reaches.
    expect(markup).toContain('class="profile-avatar has-photo avatar-bordered avatar-grade-3"');
    expect(markup).toContain('class="profile-border-art" viewBox="-10 -10 140 140"');
    expect(markup).toContain('data-border="veteran"');
    expect(markup).not.toContain('is-animated');
  });

  it('lets a border move only where it is asked to', () => {
    const markup = renderToStaticMarkup(
      <ProfileAvatar
        className="profile-avatar"
        user={{ ...account, profile_photo_url: null, profile_border: 'hundred-days' }}
        animated
      />,
    );
    expect(markup).toContain('class="profile-border-art is-animated"');
    expect(markup).toContain('profile-border-aura');
  });

  it('draws every consistency border differently, with Veteran a clear step up from Centurion', () => {
    const draw = (key: string) =>
      renderToStaticMarkup(
        <ProfileAvatar
          className="profile-avatar"
          user={{ ...account, profile_photo_url: null, profile_border: key }}
        />,
      );
    const keys = ['first-steps', 'regular', 'centurion', 'veteran', 'iron-legion'];
    keys.push('seven-straight', 'locked-in', 'hundred-days');
    const looks = keys.map((key) => draw(key).replace(/data-border="[^"]+"/, ''));
    expect(new Set(looks).size).toBe(keys.length);

    // Regular and Centurion are both rare: the helmet's crest tells them apart.
    expect(draw('regular')).not.toContain('profile-border-plume');
    expect(draw('centurion')).toContain('profile-border-plume');
    expect(draw('centurion')).not.toContain('profile-border-aura');
    // Veteran is the family's epic: it keeps the crest and glows.
    expect(draw('veteran')).toContain('profile-border-plume');
    expect(draw('veteran')).toContain('profile-border-aura');
    // Hundred Days is epic: it glows, but without the legendary runes Iron Legion keeps.
    expect(draw('hundred-days')).toContain('profile-border-aura');
    expect(draw('hundred-days')).not.toContain('profile-border-runes');
    expect(draw('iron-legion')).toContain('profile-border-runes');
    expect(draw('seven-straight')).toContain('>7</text>');
    // Unbreakable was removed, so an account still wearing it shows a plain photo.
    expect(draw('unbreakable')).not.toContain('profile-border-art');
  });

  it("draws a family's tiers in one theme: the same ring colours at every tier", () => {
    // The ring's own gradient, without the ids that differ between drawings.
    const ring = (key: string) => {
      const markup = renderToStaticMarkup(
        <ProfileAvatar
          className="profile-avatar"
          user={{ ...account, profile_photo_url: null, profile_border: key }}
        />,
      );
      const gradient = /<linearGradient id="[^"]*body"[^>]*>(.*?)<\/linearGradient>/.exec(markup);
      expect(gradient, key).not.toBeNull();
      return gradient![1];
    };
    const families = [
      ['seven-straight', 'locked-in', 'hundred-days'],
      ['iron-habit', 'iron-legion'],
      ['first-steps', 'regular', 'centurion', 'veteran'],
      ['whale-lifter', 'million-kilo'],
      ['on-the-clock', 'hundred-hours', 'clockwork', 'thousand-hours'],
      ['record-breaker-1', 'record-breaker-2', 'record-breaker-3', 'record-breaker-4'],
      ['cardiomaniac-1', 'cardiomaniac-2', 'cardiomaniac-3'],
      ['everest', 'seven-summits'],
      ['pound-for-pound-1', 'pound-for-pound-2', 'pound-for-pound-3'],
      ['long-haul-1', 'long-haul-2', 'long-haul-3', 'long-haul-4'],
      ...[
        'bench-club',
        'squat-club',
        'deadlift-club',
        'press-club',
        'gravity-defier',
        'pace-5k',
      ].map((family) => [1, 2, 3, 4, 5].map((tier) => `${family}-${tier}`)),
    ];
    for (const tiers of families) {
      expect(new Set(tiers.map(ring)).size, tiers[0]).toBe(1);
    }
    // Each family has colours of its own, and the Iron tiers stand apart from the Workouts ones.
    expect(new Set(families.map(([first]) => ring(first))).size).toBe(families.length);
    expect(ring('iron-legion')).not.toBe(ring('centurion'));
  });

  it('gives each drawing its own gradients, so two borders never share colours', () => {
    const markup = renderToStaticMarkup(
      <>
        <ProfileAvatar
          className="profile-avatar"
          user={{ ...account, profile_photo_url: null, profile_border: 'bench-club-1' }}
        />
        <ProfileAvatar
          className="profile-avatar"
          user={{ ...account, profile_photo_url: null, profile_border: 'squat-club-1' }}
        />
      </>,
    );
    const ids = [...markup.matchAll(/<(?:linear|radial)Gradient id="([^"]+)"/g)].map(
      (match) => match[1],
    );
    expect(ids.length).toBeGreaterThanOrEqual(2);
    expect(new Set(ids).size).toBe(ids.length);
    const used = new Set([...markup.matchAll(/url\(#([^)]+)\)/g)].map((match) => match[1]));
    expect(used.size).toBeGreaterThan(0);
    for (const id of used) expect(ids).toContain(id);
  });

  it('draws yearly events from their key alone', () => {
    const draw = (key: string) =>
      renderToStaticMarkup(
        <ProfileAvatar
          className="profile-avatar"
          user={{ ...account, profile_photo_url: null, profile_border: key }}
        />,
      );
    expect(draw('christmas-2026')).toContain('>2026</text>');
    expect(draw('summer-2026')).not.toContain('profile-border-art');
    expect(draw('easter-2027')).not.toContain('profile-border-art');
  });

  it('strings Christmas with red and gold lights that stay on where borders keep still', () => {
    const draw = (animated: boolean) =>
      renderToStaticMarkup(
        <ProfileAvatar
          className="profile-avatar"
          user={{ ...account, profile_photo_url: null, profile_border: 'christmas-2026' }}
          animated={animated}
        />,
      );
    for (const markup of [draw(true), draw(false)]) {
      // An unlit bulb under each of the ten lights, and one lit set per colour to take turns.
      expect(markup.match(/fill="#7f1d1d"/g)).toHaveLength(5);
      expect(markup.match(/fill="#78350f"/g)).toHaveLength(5);
      expect(markup.match(/profile-border-lights is-(red|gold)/g)).toHaveLength(2);
    }
    // Small avatars are not animated, so nothing in the stylesheet switches their lights off.
    expect(draw(true)).toContain('profile-border-art is-animated');
    expect(draw(false)).not.toContain('is-animated');
  });

  it('gives mythic borders a halo, a flare and an orbit that legendary ones lack', () => {
    const draw = (key: string) =>
      renderToStaticMarkup(
        <ProfileAvatar
          className="profile-avatar"
          user={{ ...account, profile_photo_url: null, profile_border: key }}
          animated
        />,
      );
    for (const layer of ['profile-border-halo', 'profile-border-flare', 'profile-border-orbit']) {
      expect(draw('deadlift-club-5')).toContain(layer);
      expect(draw('deadlift-club-4')).not.toContain(layer);
    }
    expect(draw('deadlift-club-5')).toContain('>V</text>');
  });

  it('circles a sheen around mythic borders only', () => {
    const draw = (key: string) =>
      renderToStaticMarkup(
        <ProfileAvatar
          className="profile-avatar"
          user={{ ...account, profile_photo_url: null, profile_border: key }}
          animated
        />,
      );
    const families = [
      'bench-club',
      'squat-club',
      'deadlift-club',
      'press-club',
      'gravity-defier',
      'pace-5k',
    ];
    for (const family of families) {
      expect(draw(`${family}-5`)).toContain('class="profile-border-sheen"');
      for (const tier of [4, 3, 2]) expect(draw(`${family}-${tier}`)).not.toContain('sheen');
    }
    for (const key of ['thousand-hours', 'clockwork', 'million-kilo']) {
      expect(draw(key)).not.toContain('sheen');
    }
  });

  it('leaves the photo plain for a border this version cannot draw', () => {
    const markup = renderToStaticMarkup(
      <ProfileAvatar
        className="profile-avatar"
        user={{ ...account, profile_photo_url: null, profile_border: 'from-a-newer-release' }}
      />,
    );
    expect(markup).toBe('<span class="profile-avatar" aria-hidden="true">L</span>');
  });
});
