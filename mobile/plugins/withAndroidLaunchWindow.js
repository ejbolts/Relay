// Android only, at prebuild: the app draws its first frame straight away, on a copy of the splash.
//
// expo-splash-screen holds back every frame of the app until the JavaScript hides the splash, so
// Android counted the launch as drawn only once Home had loaded (about half a second later than
// without the hold). Instead:
// - the app's window background (AppTheme) is the splash itself: its colour with its logo in the
//   middle, at the size Android 12+ draws a splash icon without a background (288 dp), so the
//   system splash fades out onto an identical picture;
// - the hold is released as the activity starts (`SplashScreenManager.hide()`), so Android draws
//   the activity at once;
// - the screens stay see-through over that background until Home has drawn, then fade in
//   (src/app/_layout.tsx, `LaunchReveal`).
// iOS keeps expo-splash-screen's launch screen until Home has drawn, as before.
//
// Nothing here runs under `expo start` or in Expo Go: config plugins only register "mods", which
// run at prebuild.

const fs = require('fs');
const path = require('path');
const { withAndroidStyles, withDangerousMod, withMainActivity } = require('expo/config-plugins');
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode');
const { addImports } = require('@expo/config-plugins/build/android/codeMod');

const DRAWABLE = 'relay_launch_window';
const TAG = 'relay-launch-window';
const IMPORT = 'expo.modules.splashscreen.SplashScreenManager';
/** Android 12+ draws a splash icon without a background in a 288 dp square (expo-splash-screen's
 * logo images are made for it). */
const ICON_DP = 288;

/** The window background: the splash's colour (light and dark) with its logo in the middle. */
function launchWindowDrawable() {
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<!-- The splash, drawn by the app: see plugins/withAndroidLaunchWindow.js. -->',
    '<layer-list xmlns:android="http://schemas.android.com/apk/res/android">',
    '  <item android:drawable="@color/splashscreen_background" />',
    `  <item android:width="${ICON_DP}dp" android:height="${ICON_DP}dp" android:gravity="center"`,
    '    android:drawable="@drawable/splashscreen_logo" />',
    '</layer-list>',
    '',
  ].join('\n');
}

/** Points AppTheme's window background at the drawable. */
function setWindowBackground(styles) {
  const style = styles.resources.style?.find((entry) => entry.$?.name === 'AppTheme');
  if (!style) throw new Error('withAndroidLaunchWindow: styles.xml has no AppTheme');
  const items = (style.item ?? []).filter((item) => item.$?.name !== 'android:windowBackground');
  style.item = [...items, { $: { name: 'android:windowBackground' }, _: `@drawable/${DRAWABLE}` }];
  return styles;
}

/**
 * Releases expo-splash-screen's hold before the activity's first frame. The hold is read when a
 * frame is about to draw, so this works before or after expo-splash-screen's own line. Throws when
 * MainActivity has no `super.onCreate(` to anchor on.
 */
function releaseSplashHold(contents, language) {
  const java = language === 'java';
  return mergeContents({
    src: addImports(contents, [IMPORT], java),
    comment: '    //',
    tag: TAG,
    offset: 0,
    anchor: /super\.onCreate\(/,
    newSrc: [
      '    // The launch draws at once on a copy of the splash (plugins/withAndroidLaunchWindow.js).',
      `    SplashScreenManager.hide()${java ? ';' : ''}`,
    ].join('\n'),
  }).contents;
}

function withAndroidLaunchWindow(config) {
  config = withDangerousMod(config, [
    'android',
    (config) => {
      const dir = path.join(config.modRequest.platformProjectRoot, 'app/src/main/res/drawable');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `${DRAWABLE}.xml`), launchWindowDrawable());
      return config;
    },
  ]);
  config = withAndroidStyles(config, (config) => {
    config.modResults = setWindowBackground(config.modResults);
    return config;
  });
  return withMainActivity(config, (config) => {
    config.modResults.contents = releaseSplashHold(
      config.modResults.contents,
      config.modResults.language,
    );
    return config;
  });
}

module.exports = withAndroidLaunchWindow;
module.exports.launchWindowDrawable = launchWindowDrawable;
module.exports.setWindowBackground = setWindowBackground;
module.exports.releaseSplashHold = releaseSplashHold;
