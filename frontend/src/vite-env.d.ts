/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/** The announced version, date and title of release.json, without its text (vite.config.ts). */
declare module '*/release.json?head' {
  const release: import('./releaseMetadata').ReleaseHead;
  export default release;
}

/** All of release.json, apart from the version the first file takes from it by name. */
declare module '*/release.json?notes' {
  const release: unknown;
  export default release;
}
