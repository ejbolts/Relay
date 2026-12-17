import releaseHistory from '../release-history.json';
import releaseMetadata from '../release.json';
import { announcedRelease, parseRelease, parseReleaseHistory } from './releaseMetadata';

/**
 * Earlier releases for What's new's "Earlier versions". It is larger than Home's own code, so it
 * downloads with the dialog (`lazyScreens.tsx`) instead of with the app's first file.
 */
export const bundledHistory = parseReleaseHistory(
  releaseHistory,
  announcedRelease(parseRelease(releaseMetadata)!).version,
)!;
