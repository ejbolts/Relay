// First, so the stylesheets keep their order whatever the screens below import.
import './appStyles';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { preloadApp } from './appLoad';
import { AppLoader } from './AppLoader';
import { AuthGate } from './AuthGate';
import { ToastProvider } from './Toast';
import { registerAppUpdates } from './appUpdates';
import { pageFilesSettled } from './screenPrefetch';
import { captureFriendInvite } from './friendInvite';
import { StartupSplashEnd } from './startupSplash';
import { captureTrainInvite, installTrainInviteHashCapture } from './trainTogetherInvite';
import { captureInstallPrompt } from './installPrompt';
import { preventIosInputZoom } from './iosInputZoom';
import { followSystemColourMode } from './colourThemes';
import { applySavedAppearance } from './startupAppearance';

// Before the app reads its screen from the address, keep any friend or train-together invite through sign-in.
captureFriendInvite();
captureTrainInvite();
installTrainInviteHashCapture();
// The signed-in app downloads from now, behind whichever screen shows first. The offline
// worker starts once it and the screens fetched after the first one are in, so they never share
// the connection.
registerAppUpdates(pageFilesSettled(preloadApp()));
captureInstallPrompt();
preventIosInputZoom();
// A built page has already applied these before it first drew; the development server hasn't.
applySavedAppearance();
followSystemColourMode();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <AuthGate>
        <AppLoader />
      </AuthGate>
    </ToastProvider>
    <StartupSplashEnd />
  </StrictMode>,
);
