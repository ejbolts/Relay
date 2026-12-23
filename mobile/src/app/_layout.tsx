import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { readJson, writeJson } from '../data/deviceStorage';
import { beginOpening, useHomeDrawn } from '../data/openingPhase';
import { createQueryClient } from '../data/queryClient';
import { keepJournalNote } from '../data/session';
// Mobile batch 4, records stream (B2).
import { BodyCheckInSync } from '../features/body/BodyCheckInSync';
import { CardioShareHost } from '../features/cardio/CardioShareSheet';
// B5 (data): asks a new account whether to import its history.
import { useImportPrompt } from '../features/data';
import { AppTourHost } from '../features/guides/AppTourHost';
import { TipSyncHost } from '../features/guides/TipSyncHost';
import { RemotePushSync } from '../features/push/RemotePushSync';
import { OfflineNotice } from '../features/shell/OfflineNotice';
import { TrainTogetherHost } from '../features/train/TrainTogetherHost';
import { CollectionPrefetch } from '../features/social/collectionData';
import { PendingCommentSender } from '../features/social/pendingComments';
import { colourMode, useReduceMotion } from '../features/settings/devicePreferences';
import { VideoUploadSessionSync } from '../features/videos';
import { WorkoutProvider } from '../features/workout/WorkoutProvider';
import { WorkoutLinkOpener } from '../features/workout/workoutLink';
import { useDeferredFriendInvite } from '../session/friendInvite';
import { useDeferredLaunchLink } from '../session/launchLink';
import { SessionProvider, useSession } from '../session/SessionProvider';
import { pushedScreenOptions, sheetScreenOptions } from '../ui/navigation';
import { PromptHost } from '../ui/prompts';
import { useTheme } from '../ui/theme';

// The splash stays until Home has drawn with its data (or the sign-in form shows), so the app
// opens on a finished screen rather than one filling in, and never longer than SPLASH_LIMIT_MS.
// On Android the app draws at once on a copy of the splash (plugins/withAndroidLaunchWindow.js)
// and its screens show over it once drawn (LaunchReveal); iOS keeps its launch screen up meanwhile
// and fades it out quickly.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);
SplashScreen.setOptions({ duration: 150, fade: true });
const SPLASH_LIMIT_MS = 3000;
// Android draws icons with a font: it loads behind the splash, so no icon pops in.
const iconFont =
  Platform.OS === 'android' ? MaterialIcons.loadFont().catch(() => undefined) : Promise.resolve();
const hideSplash = () => void SplashScreen.hideAsync().catch(() => undefined);

// An empty sign-out journal is noted on the phone, so launches skip reading its 33 keychain slots.
const JOURNAL_EMPTY = 'relay.sign-out-journal.empty';
keepJournalNote({
  read: () => readJson<boolean>(JOURNAL_EMPTY) === true,
  write: (empty) => writeJson(JOURNAL_EMPTY, empty ? true : null),
});

export default function RootLayout() {
  const [client] = useState(() => {
    // Home's reads go first; the rest wait until it has drawn (data/openingPhase).
    beginOpening();
    return createQueryClient();
  });
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={client}>
          <SessionProvider>
            <Navigation />
          </SessionProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Navigation() {
  const { status } = useSession();
  const { scheme, colors } = useTheme();
  const mode = colourMode.use();
  const reducedMotion = useReduceMotion();
  useEffect(() => Appearance.setColorScheme(mode === 'auto' ? 'unspecified' : mode), [mode]);
  const signedIn = status.kind === 'signed-in';
  // After an admin reset nothing else works until a new password is chosen, as on the web.
  const mustChangePassword = signedIn && !!status.user.must_change_password;
  const homeDrawn = useHomeDrawn();
  const firstScreenReady =
    status.kind === 'signed-out' ||
    status.kind === 'error' ||
    mustChangePassword ||
    (signedIn && homeDrawn);
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    const limit = setTimeout(() => setRevealed(true), SPLASH_LIMIT_MS);
    return () => clearTimeout(limit);
  }, []);
  useEffect(() => {
    if (!firstScreenReady) return;
    let cancelled = false;
    // After the frame that draws it.
    void iconFont.then(() =>
      requestAnimationFrame(() => {
        if (!cancelled) setRevealed(true);
      }),
    );
    return () => {
      cancelled = true;
    };
  }, [firstScreenReady]);
  useEffect(() => {
    if (revealed) hideSplash();
  }, [revealed]);
  useDeferredFriendInvite(signedIn && !mustChangePassword);
  useDeferredLaunchLink({
    loading: status.kind === 'loading',
    canOpen: signedIn && !mustChangePassword,
  });
  useImportPrompt();
  const theme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.accent,
        background: colors.page,
        card: colors.surface,
        text: colors.text,
        border: colors.line,
      },
    };
  }, [scheme, colors]);
  const screens = (
    <ThemeProvider value={theme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <WorkoutProvider>
        {/* Mobile batch 4, records stream (B2): sends check-ins saved offline. Before the
            screens, so their check-in queries start with the signed-in account. */}
        <BodyCheckInSync />
        {/* A cold-start tap on the rest timer's Live Activity opens the logger once it can. */}
        <WorkoutLinkOpener />
        {/* Keeps app-level video uploads bound to the active account across navigation. */}
        <VideoUploadSessionSync />
        {/* Your borders and badges load in the background, so the Collection opens at once. */}
        <CollectionPrefetch />
        {/* Remote push (C5): registers this phone for Phone alerts and opens tapped alerts. */}
        {signedIn && !mustChangePassword && <RemotePushSync userId={status.user.id} />}
        {/* Comments written while Relay couldn't be reached send once it answers. */}
        {signedIn && !mustChangePassword && <PendingCommentSender userId={status.user.id} />}
        {/* Train together: the session, its notices, joining codes and partners' workouts. */}
        {signedIn && !mustChangePassword && (
          <TrainTogetherHost key={status.user.id} userId={status.user.id} />
        )}
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.page },
            ...(reducedMotion && { animation: 'none' }),
          }}
        >
          <Stack.Protected guard={signedIn && !mustChangePassword}>
            <Stack.Screen name="(tabs)" />
            {/* The logger: a page sheet that drags down to minimise the workout, not end it. */}
            <Stack.Screen name="workout" options={{ presentation: 'modal' }} />
            {/* The Start menu, like the web's: Cardio, Up next, Empty. A native form sheet on iOS;
                on Android a transparent modal that draws its own bottom sheet (ui/navigation). */}
            <Stack.Screen name="start-workout" options={sheetScreenOptions({ reducedMotion })} />
            {/* Settings and the split editor: pushed screens with their own stacks and headers. */}
            <Stack.Screen name="settings" />
            <Stack.Screen name="split" />
            {/* Social's profiles, shared workouts and sharing choices, over the tabs. */}
            <Stack.Screen name="social/profile/[id]" />
            <Stack.Screen name="social/workout/[id]" />
            <Stack.Screen name="social/sharing" />
            {/* Editing a saved workout from Training's session screen. */}
            <Stack.Screen name="edit-workout/[id]" />
            {/* Training blocks, over the tabs from Training or Home (mobile batch 3, exercises
                and blocks stream). */}
            <Stack.Screen name="blocks" />
            {/* W3 (Home): per-muscle weekly goals and the Home layout editor, with headers. */}
            <Stack.Screen
              name="muscle-goals"
              options={pushedScreenOptions(colors, 'Muscle goals')}
            />
            <Stack.Screen name="home-layout" options={pushedScreenOptions(colors, 'Edit Home')} />
            {/* Training Cardio: standalone logging, metrics and zone preferences. */}
            <Stack.Screen name="cardio/log" />
            <Stack.Screen name="cardio/metrics/[id]" />
            <Stack.Screen name="cardio/zones" />
            {/* The cardio trend and zone goals, from Sessions' "Cardio this week". */}
            <Stack.Screen name="cardio/trend" />
            {/* Mobile batch 4, records stream (B2): editing a standalone cardio session. */}
            <Stack.Screen name="cardio/edit/[id]" />
            {/* B3 (weekly review and notices): last week's review and What's new, opened by
                themselves from Home or from the bell. */}
            <Stack.Screen
              name="weekly-review"
              options={pushedScreenOptions(colors, 'Weekly review')}
            />
            <Stack.Screen
              name="release-notes"
              options={pushedScreenOptions(colors, "What's new")}
            />
            {/* Mobile batch 4, data stream: CSV import with review and undo, and data export. */}
            <Stack.Screen name="data" />
            {/* Mobile batch 4, B6: the admin console (admins only) and the videos tab. */}
            <Stack.Screen name="admin" />
            <Stack.Screen name="videos" />
          </Stack.Protected>
          <Stack.Protected guard={mustChangePassword}>
            <Stack.Screen name="password-required" />
          </Stack.Protected>
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="sign-in" />
          </Stack.Protected>
        </Stack>
        {/* Mobile batch 4, B4: the quick tour, above the tabs so it stays open as it opens each. */}
        {signedIn && !mustChangePassword && <AppTourHost />}
        {/* Opens a cardio share card from the save toast after returning from the log screen. */}
        {signedIn && !mustChangePassword && <CardioShareHost />}
        {/* Tips follow the account: this phone's tips merge with the server's and the web's. */}
        {signedIn && !mustChangePassword && <TipSyncHost />}
        {/* The web's offline notice: at the top, clear of the tab bar, live workout bar and
            toasts, after an outage has lasted. */}
        <OfflineNotice />
        {/* Android's menu sheets and text dialogs for every screen. The logger, a separate native
            sheet, mounts its own. */}
        <PromptHost />
      </WorkoutProvider>
    </ThemeProvider>
  );
  return (
    <LaunchReveal revealed={revealed} background={colors.page}>
      {screens}
    </LaunchReveal>
  );
}

/**
 * Android: the screens stay hidden over the window's copy of the splash until the first screen has
 * drawn, then show at once (a fade would only hold the finished screen back), and from then on
 * cover the copy with the page colour. iOS keeps its launch screen up meanwhile, so there the
 * screens draw as they are.
 */
function LaunchReveal({
  revealed,
  background,
  children,
}: {
  revealed: boolean;
  background: string;
  children: ReactNode;
}) {
  if (Platform.OS !== 'android') return children;
  return (
    <View style={{ flex: 1, backgroundColor: background, opacity: revealed ? 1 : 0 }}>
      {children}
    </View>
  );
}
