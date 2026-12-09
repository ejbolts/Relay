// Runs before each test file.

// React Query keeps an unused query or mutation for five minutes before dropping it, on a timer.
// A test that leaves one behind (most do, by unmounting a screen) would hold Jest open for those
// five minutes after the run. Its timers still fire as usual; they just no longer keep the
// process alive once the tests are done.
const { timeoutManager } = require('@tanstack/react-query');

const letProcessExit = (timer) => {
  timer?.unref?.();
  return timer;
};

timeoutManager.setTimeoutProvider({
  setTimeout: (callback, delay) => letProcessExit(setTimeout(callback, delay)),
  clearTimeout: (timer) => clearTimeout(timer),
  setInterval: (callback, delay) => letProcessExit(setInterval(callback, delay)),
  clearInterval: (timer) => clearInterval(timer),
});
