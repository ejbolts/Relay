const LOOP = '.outline-ripple::before,.live-dot::before,.presence-dot::before,.friend-activity-kind::before,.ringing-bell';
export const V = {
  off: { css: `${LOOP}{animation:none!important}` },
  free: { css: `${LOOP}{animation-play-state:running!important}` },
  nomask: { css: '.outline-ripple{mask:none!important;-webkit-mask:none!important}' },
  noring: { css: '.outline-ripple::before{animation:none!important}' },
  nodot: { css: '.live-dot::before{animation:none!important}' },
  nopresence: { css: '.presence-dot::before,.friend-activity-kind::before{animation:none!important}' },
  baseoff: { css: '.calendar-today-ring::after,.calendar-day.today::after,.live-dot,.presence-dot,.friend-activity-kind::before{animation:none!important}' },
};
