import { mergeConfig, loadConfigFromFile } from '/home/user/wt/home-wraps/frontend/node_modules/vite/dist/node/index.js';
export default async (env) => {
  const base = (await loadConfigFromFile(env, '/home/user/wt/home-wraps/frontend/vite.config.ts')).config;
  return mergeConfig(base, { root: '/home/user/wt/home-wraps/frontend', cacheDir: '/tmp/relay-review/home-wraps/.vite', server: { port: 8282, strictPort: true, host: '127.0.0.1', hmr: false, proxy: { '/api': { target: 'http://127.0.0.1:8281', ws: true }, '/media': { target: 'http://127.0.0.1:8281' } } } });
};
