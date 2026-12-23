// The page around the app: which sample account, which phone size, light or dark, start over.
// The app itself is app.html in the frame; they talk by messages (see standin/install.ts).
(() => {
  const $ = (id) => document.getElementById(id);
  const all = (query) => [...document.querySelectorAll(query)];
  const memory = {};
  const saved = {
    get(key, fallback) {
      try {
        return localStorage.getItem(`relay-shell:${key}`) ?? memory[key] ?? fallback;
      } catch {
        return memory[key] ?? fallback;
      }
    },
    set(key, value) {
      memory[key] = value;
      try {
        localStorage.setItem(`relay-shell:${key}`, value);
      } catch {
        // Only kept for this visit.
      }
    },
  };
  // What the app keeps when the browser refuses it storage: see standin/storage.ts.
  window.relayPreviewMemory = {};
  const app = $('app');
  const controls = $('controls');
  let opened = 0;

  /** Opens the app as an account, or as it was left when no account is given. */
  function open(account, extra = '') {
    // Later than every address before it, so the app follows each one only once.
    opened = Math.max(Date.now(), opened + 1);
    app.src = `app.html${account ? `?as=${encodeURIComponent(account)}&t=${opened}&theme=${saved.get('theme', 'system')}${extra}` : ''}`;
    if (account) choose(account);
  }

  function choose(account) {
    for (const button of all('[data-account]')) button.setAttribute('aria-pressed', button.dataset.account === account);
  }
  function showTheme() {
    for (const button of all('[data-theme-choice]'))
      button.setAttribute('aria-pressed', button.dataset.themeChoice === saved.get('theme', 'system'));
  }

  // Phone or computer.
  const wide = matchMedia('(min-width: 760px) and (min-height: 480px)');
  function fit() {
    const phone = $('phone');
    if (!wide.matches) {
      phone.style.cssText = app.style.cssText = '';
      return;
    }
    const [width, height] = $('size').value.split('x').map(Number);
    const border = 22;
    const room = Math.min((innerHeight - 72 - border) / height, (innerWidth - 360 - 40 - border) / width);
    const scale = Math.min(1, room);
    phone.style.cssText = `width:${width * scale + border}px;height:${height * scale + border}px`;
    app.style.cssText = `width:${width}px;height:${height}px;transform:scale(${scale})`;
    $('scale').hidden = scale === 1;
    $('scale').textContent = `Shown at ${Math.round(scale * 100)}% to fit this window`;
  }
  function layout() {
    document.documentElement.classList.toggle('wide', wide.matches);
    if (controls.open) controls.close();
    if (wide.matches) controls.show();
    fit();
  }
  const closeControls = () => {
    if (!wide.matches) controls.close();
  };

  function notice(text) {
    const box = $('notices');
    if ([...box.children].some((item) => item.textContent === text)) return;
    const item = document.createElement('button');
    item.type = 'button';
    item.title = 'Dismiss';
    item.textContent = text;
    item.onclick = () => item.remove();
    box.append(item);
    setTimeout(() => item.remove(), 7000);
  }

  $('accounts').onclick = (event) => {
    const button = event.target.closest('[data-account]');
    if (!button) return;
    open(button.dataset.account);
    closeControls();
  };
  /** Accounts made with Create account, listed so they can be opened again. */
  function showMade(made) {
    for (const old of all('[data-made]')) old.remove();
    for (const { key, name } of made) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.account = key;
      button.dataset.made = '';
      const title = document.createElement('b');
      title.textContent = name;
      const about = document.createElement('span');
      about.textContent = 'Made in this preview';
      button.append(title, about);
      $('accounts').append(button);
    }
  }
  for (const button of all('[data-theme-choice]'))
    button.onclick = () => {
      saved.set('theme', button.dataset.themeChoice);
      showTheme();
      app.contentWindow.postMessage({ relayPreview: true, type: 'theme', value: button.dataset.themeChoice }, '*');
      closeControls();
    };
  $('size').value = saved.get('size', '390x844');
  $('size').onchange = () => {
    saved.set('size', $('size').value);
    fit();
  };
  $('handle').onclick = () => controls.showModal();
  $('close').onclick = closeControls;
  controls.addEventListener('click', (event) => {
    if (event.target === controls) closeControls();
  });
  const ask = (sure) => {
    $('reset-ask').hidden = sure;
    $('reset-sure').hidden = !sure;
    $(sure ? 'reset-no' : 'reset').focus();
  };
  $('reset').onclick = () => ask(true);
  $('reset-no').onclick = () => ask(false);
  $('reset-yes').onclick = () => {
    ask(false);
    const now = all('[data-account]').find((button) => button.getAttribute('aria-pressed') === 'true');
    open(now && !('made' in now.dataset) ? now.dataset.account : 'regular', '&reset=1');
    closeControls();
    notice('Every change was removed.');
  };

  addEventListener('message', ({ source, data }) => {
    if (source !== app.contentWindow || !data?.relayPreview) return;
    if (data.type === 'needs-server') notice(`${data.part} needs the real Relay server, so it doesn’t work in this preview.`);
    if (data.type === 'signed-in') {
      showMade(data.made);
      choose(data.key ?? 'none');
    }
    if (data.type === 'ready' && !data.storageWorks) notice('This browser keeps nothing for this page, so your changes last until you close or reload it.');
    if (data.type === 'failed') notice('Part of the preview did not load. Reload the page to try again.');
  });
  addEventListener('resize', fit);
  wide.addEventListener('change', layout);

  showTheme();
  layout();
  const visited = saved.get('visited', '');
  saved.set('visited', '1');
  // Coming back finds the app as it was left; a first visit starts as Regular.
  open(visited ? '' : 'regular');
})();
