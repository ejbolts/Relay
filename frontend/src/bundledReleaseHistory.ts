import releaseHistory from '../release-history.json';
import releaseNotes from '../release.json?notes';
import { announcedRelease, parseRelease, parseReleaseHistory } from './releaseMetadata';

// The text of What's new is larger than Home's own code, so it downloads with the dialog
// (`lazyScreens.tsx`) instead of with the app's first file.

/** The notes of the running release; a silent patch keeps those of the release it follows. */
export const bundledRelease = announcedRelease(parseRelease(releaseNotes)!);

/** Earlier releases for "Earlier versions". */
export const bundledHistory = parseReleaseHistory(releaseHistory, bundledRelease.version)!;
