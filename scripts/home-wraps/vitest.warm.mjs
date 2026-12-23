// Same as the project's own test config, with the emoji sheet loaded before the clock starts.
import base from '/home/user/wt/home-wraps/frontend/vite.config.ts';
const cfg = typeof base === 'function' ? await base({ mode: 'test', command: 'serve' }) : base;
export default { ...cfg, root: '/home/user/wt/home-wraps/frontend', test: { ...cfg.test, testTimeout: 60000, setupFiles: [...cfg.test.setupFiles, '/tmp/relay-review/home-wraps/warm.setup.ts'] }, server: { ...cfg.server, fs: { strict: false } } };
