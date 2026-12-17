/* global test, expect */
const withAndroidLaunchWindow = require('../withAndroidLaunchWindow');
const { launchWindowDrawable, releaseSplashHold, setWindowBackground } = withAndroidLaunchWindow;

// MainActivity.kt as expo prebuild writes it, with expo-splash-screen's lines.
const MAIN_ACTIVITY = [
  'package dev.example.relay',
  'import expo.modules.splashscreen.SplashScreenManager',
  '',
  'import android.os.Bundle',
  '',
  'class MainActivity : ReactActivity() {',
  '  override fun onCreate(savedInstanceState: Bundle?) {',
  '    // setTheme(R.style.AppTheme);',
  '    // @generated begin expo-splashscreen - expo prebuild (DO NOT MODIFY) sync-abc',
  '    SplashScreenManager.registerOnActivity(this)',
  '    // @generated end expo-splashscreen',
  '    super.onCreate(null)',
  '  }',
  '}',
].join('\n');

const lines = (contents) => contents.split('\n').map((line) => line.trim());

test('releases the splash hold before the activity draws its first frame', () => {
  const contents = releaseSplashHold(MAIN_ACTIVITY, 'kt');
  const all = lines(contents);
  const hide = all.indexOf('SplashScreenManager.hide()');
  expect(hide).toBeGreaterThan(all.indexOf('SplashScreenManager.registerOnActivity(this)'));
  expect(hide).toBeLessThan(all.indexOf('super.onCreate(null)'));
  // The import expo-splash-screen added is reused.
  expect(contents.match(/import expo\.modules\.splashscreen\.SplashScreenManager/g)).toHaveLength(
    1,
  );
});

test('works before expo-splash-screen has added its lines, and adds the import', () => {
  const bare = MAIN_ACTIVITY.split('\n')
    .filter((line) => !line.includes('SplashScreenManager') && !line.includes('expo-splashscreen'))
    .join('\n');
  const contents = releaseSplashHold(bare, 'kt');
  expect(contents).toContain('import expo.modules.splashscreen.SplashScreenManager');
  const all = lines(contents);
  expect(all.indexOf('SplashScreenManager.hide()')).toBeLessThan(
    all.indexOf('super.onCreate(null)'),
  );
});

test('applied twice, it adds its lines once', () => {
  const once = releaseSplashHold(MAIN_ACTIVITY, 'kt');
  expect(releaseSplashHold(once, 'kt')).toBe(once);
});

test('ends the Java line with a semicolon', () => {
  const java = MAIN_ACTIVITY.replace('super.onCreate(null)', 'super.onCreate(null);');
  expect(releaseSplashHold(java, 'java')).toContain('SplashScreenManager.hide();');
});

test('fails the build when MainActivity has nothing to anchor on', () => {
  expect(() => releaseSplashHold('class MainActivity {}', 'kt')).toThrow();
});

test("sets AppTheme's window background to the splash copy, once", () => {
  const styles = {
    resources: {
      style: [
        {
          $: { name: 'AppTheme', parent: 'Theme.AppCompat.DayNight.NoActionBar' },
          item: [
            { $: { name: 'colorPrimary' }, _: '@color/colorPrimary' },
            { $: { name: 'android:windowBackground' }, _: '@color/old' },
          ],
        },
        { $: { name: 'Theme.App.SplashScreen', parent: 'Theme.SplashScreen' }, item: [] },
      ],
    },
  };
  const result = setWindowBackground(setWindowBackground(styles));
  const [appTheme, splash] = result.resources.style;
  expect(appTheme.item).toEqual([
    { $: { name: 'colorPrimary' }, _: '@color/colorPrimary' },
    { $: { name: 'android:windowBackground' }, _: '@drawable/relay_launch_window' },
  ]);
  expect(splash.item).toEqual([]);
});

test('fails the build without an AppTheme', () => {
  expect(() => setWindowBackground({ resources: { style: [] } })).toThrow(/AppTheme/);
});

test("draws the splash's colour with its logo at Android's splash icon size", () => {
  const xml = launchWindowDrawable();
  expect(xml).toContain('android:drawable="@color/splashscreen_background"');
  expect(xml).toContain('android:drawable="@drawable/splashscreen_logo"');
  expect(xml).toContain('android:width="288dp" android:height="288dp" android:gravity="center"');
});

test('changes only the Android project', () => {
  const config = withAndroidLaunchWindow({ name: 'Relay', slug: 'relay-mobile' });
  expect(Object.keys(config.mods.android)).toEqual(
    expect.arrayContaining(['dangerous', 'styles', 'mainActivity']),
  );
  expect(config.mods.ios).toBeUndefined();
});
