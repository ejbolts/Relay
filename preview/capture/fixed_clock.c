/* Preloaded into the capture's Python so its clock starts at PREVIEW_CLOCK (Unix seconds) and
   then runs normally. The sample accounts were made for one day; the captured answers must be
   what the server said on that day, whenever the capture is run. */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <stdlib.h>
#include <sys/time.h>
#include <time.h>

static int (*real_clock)(clockid_t, struct timespec *);
static time_t shift;

static void prepare(void) {
  if (real_clock) return;
  real_clock = dlsym(RTLD_NEXT, "clock_gettime");
  const char *start = getenv("PREVIEW_CLOCK");
  const char *from = getenv("PREVIEW_CLOCK_FROM");
  if (start && from) shift = atoll(start) - atoll(from);
}

int clock_gettime(clockid_t id, struct timespec *out) {
  prepare();
  int result = real_clock(id, out);
  if (result == 0 && (id == CLOCK_REALTIME || id == CLOCK_REALTIME_COARSE)) out->tv_sec += shift;
  return result;
}

int gettimeofday(struct timeval *out, void *zone) {
  struct timespec now;
  (void)zone;
  clock_gettime(CLOCK_REALTIME, &now);
  out->tv_sec = now.tv_sec;
  out->tv_usec = now.tv_nsec / 1000;
  return 0;
}

time_t time(time_t *out) {
  struct timespec now;
  clock_gettime(CLOCK_REALTIME, &now);
  if (out) *out = now.tv_sec;
  return now.tv_sec;
}
