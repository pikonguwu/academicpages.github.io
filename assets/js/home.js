(() => {
  const app = document.querySelector('.archive-app');
  if (!app) return;
  const files = [...app.querySelectorAll('.archive-document')];
  const tabs = [...app.querySelectorAll('[data-file]')];
  const overview = app.querySelector('.archive-overview');
  const reader = app.querySelector('.archive-reader');
  const access = app.querySelector('.archive-access');
  const theme = app.querySelector('.archive-theme');
  const music = app.querySelector('.archive-music');
  const musicToggle = music?.querySelector('.archive-music-toggle');
  const musicPanel = music?.querySelector('.archive-music-panel');
  const musicClose = music?.querySelector('.archive-music-close');
  const musicStatus = music?.querySelector('.archive-music-status');
  const musicPlayerEl = music?.querySelector('.archive-music-player');
  const musicLabel = music?.querySelector('.archive-music-label');
  let aplayer = null;
  let musicLoading = false;
  let musicLoaded = false;
  let aplayerScriptPromise = null;

  function loadAPlayerScript(src) {
    if (window.APlayer) return Promise.resolve();
    if (aplayerScriptPromise) return aplayerScriptPromise;
    aplayerScriptPromise = new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src;
      el.async = true;
      el.onload = () => resolve();
      el.onerror = () => {
        aplayerScriptPromise = null;
        reject(new Error('Failed to load APlayer script'));
      };
      document.head.appendChild(el);
    });
    return aplayerScriptPromise;
  }

  async function fetchPlaylist(id) {
    const endpoints = [
      `https://api.qijieya.cn/meting/?server=netease&type=playlist&id=${encodeURIComponent(id)}`,
      `https://api.injahow.cn/meting/?server=netease&type=playlist&id=${encodeURIComponent(id)}`
    ];
    for (const endpoint of endpoints) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(endpoint, { signal: controller.signal });
        if (!res.ok) continue;
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          return data.map(item => ({
            name: item.name || item.title || 'Untitled',
            artist: item.artist || item.author || 'Unknown',
            url: item.url,
            cover: item.pic || item.cover || ''
          })).filter(item => Boolean(item.url));
        }
      } catch (_) {
        // Try fallback endpoint.
      } finally {
        clearTimeout(timer);
      }
    }
    throw new Error('Unable to load playlist');
  }

  async function initMusicPlayer() {
    if (!music || musicLoading || musicLoaded) return;
    musicLoading = true;
    musicStatus.hidden = false;
    musicStatus.textContent = 'LOADING PLAYLIST…';
    try {
      const [, tracks] = await Promise.all([
        loadAPlayerScript(music.dataset.aplayerJs),
        fetchPlaylist(music.dataset.playlistId)
      ]);
      if (!tracks.length) throw new Error('Empty playlist');
      aplayer = new window.APlayer({
        container: musicPlayerEl,
        fixed: false,
        mini: false,
        autoplay: false,
        theme: document.documentElement.hasAttribute('data-theme') ? '#d2af7a' : '#916b43',
        loop: 'all',
        order: 'list',
        preload: 'metadata',
        volume: 0.7,
        mutex: true,
        listFolded: false,
        listMaxHeight: 220,
        audio: tracks
      });
      const updatePlayingLabel = index => {
        const track = tracks[index];
        if (!track) return;
        musicLabel.textContent = track.name;
        musicToggle.title = `Now playing: ${track.name}`;
      };
      aplayer.on('play', () => {
        music.classList.add('is-playing');
        updatePlayingLabel(aplayer.list.index);
      });
      const clearPlaying = () => {
        music.classList.remove('is-playing');
        musicLabel.textContent = 'MUSIC';
        musicToggle.title = '';
      };
      aplayer.on('pause', clearPlaying);
      aplayer.on('ended', clearPlaying);
      aplayer.on('listswitch', ({ index }) => {
        if (!aplayer.audio.paused) updatePlayingLabel(index);
      });
      musicStatus.hidden = true;
      musicLoaded = true;
    } catch (_) {
      musicStatus.hidden = false;
      musicStatus.textContent = 'UNABLE TO LOAD PLAYLIST ';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'archive-music-retry';
      retry.textContent = 'RETRY';
      retry.addEventListener('click', () => initMusicPlayer());
      musicStatus.appendChild(retry);
    } finally {
      musicLoading = false;
    }
  }

  function setMusicPanelOpen(open) {
    if (!musicPanel || !musicToggle) return;
    musicPanel.hidden = !open;
    musicToggle.setAttribute('aria-expanded', String(open));
    music.classList.toggle('is-open', open);
    if (open && !musicLoaded && !musicLoading) initMusicPlayer();
  }

  musicToggle?.addEventListener('click', () => setMusicPanelOpen(musicPanel.hidden));
  musicClose?.addEventListener('click', () => {
    setMusicPanelOpen(false);
    musicToggle.focus();
  });
  document.addEventListener('click', event => {
    if (musicPanel && !musicPanel.hidden && !music.contains(event.target)) setMusicPanelOpen(false);
  });
  let selected = 0;
  let reading = false;
  let scene;
  const boot = document.querySelector('.archive-boot');
  let introClosed = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let introTimer;

  function finishIntro(focus = false) {
    if (introClosed) return;
    introClosed = true;
    clearTimeout(introTimer);
    boot.classList.add('is-leaving');
    app.inert = false;
    app.classList.add('is-arriving');
    scene?.enter();
    setTimeout(() => { boot.hidden = true; }, 550);
    setTimeout(() => app.classList.remove('is-arriving'), 1300);
    if (focus) access.focus({ preventScroll: true });
  }

  if (!introClosed) {
    boot.hidden = false;
    app.inert = true;
    boot.querySelector('.boot-enter').focus({ preventScroll: true });
    introTimer = setTimeout(() => finishIntro(), 2800);
    boot.querySelectorAll('button').forEach(button => button.addEventListener('click', () => finishIntro(true)));
  }

  function render() {
    const file = files[selected];
    app.dataset.view = reading ? 'reader' : 'overview';
    overview.hidden = reading;
    reader.hidden = !reading;
    files.forEach((item, index) => { item.hidden = !reading || index !== selected; });
    tabs.forEach((tab, index) => {
      if (index === selected) tab.setAttribute('aria-current', 'true');
      else tab.removeAttribute('aria-current');
    });
    for (const [id, key] of [['preview-code', 'code'], ['archive-preview-title', 'title'], ['preview-type', 'type'], ['preview-count', 'count'], ['preview-note', 'note']]) {
      document.getElementById(id).textContent = file.dataset[key];
    }
    document.getElementById('archive-position').textContent = String(selected + 1).padStart(2, '0');
    access.setAttribute('aria-label', `Open ${file.dataset.title} file`);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const content = reading ? file : app.querySelector('.archive-preview');
      content.getAnimations().forEach(animation => animation.cancel());
      content.animate([
        { opacity: 0, transform: 'translateY(12px)', filter: 'blur(3px)' },
        { opacity: 1, transform: 'translateY(0)', filter: 'blur(0)' }
      ], { duration: 550, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
    scene?.select(selected, reading);
  }

  function select(index) {
    selected = (index + files.length) % files.length;
    app.querySelector('.archive-reader-scroll').scrollTop = 0;
    render();
    if (reading) history.replaceState(null, '', `#${files[selected].id}`);
  }

  function open() {
    reading = true;
    render();
    history.pushState(null, '', `#${files[selected].id}`);
    files[selected].querySelector('h2').focus({ preventScroll: true });
  }

  function close() {
    reading = false;
    render();
    history.pushState(null, '', location.pathname + location.search);
    access.focus({ preventScroll: true });
  }

  function syncHash() {
    const index = files.findIndex(file => `#${file.id}` === location.hash);
    reading = index >= 0;
    if (reading) selected = index;
    render();
  }

  tabs.forEach((tab, index) => tab.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (selected === index && !reading) open();
    else select(index);
  }));
  app.querySelectorAll('[data-step]').forEach(button => button.addEventListener('click', () => select(selected + Number(button.dataset.step))));
  access.addEventListener('click', open);
  app.querySelector('.archive-back').addEventListener('click', close);
  const background = app.querySelector('.resident-background');
  background?.addEventListener('toggle', () => {
    const resident = background.closest('.archive-resident');
    if (background.open && getComputedStyle(resident).overflowY === 'auto') {
      resident.scrollTo({
        top: background.offsetTop,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
      });
    }
  });
  app.querySelectorAll('.archive-tools a[href="#profile"], .archive-tools a[href="#research"]').forEach(link => link.addEventListener('click', event => {
    event.preventDefault();
    app.querySelector(`${link.getAttribute('href')} h2`).focus();
  }));
  window.addEventListener('hashchange', syncHash);
  window.addEventListener('keydown', event => {
    if (!introClosed) {
      if (event.key === 'Escape' || event.key === 'Enter') { event.preventDefault(); finishIntro(true); }
      if (event.key === 'Tab') {
        event.preventDefault();
        const enter = boot.querySelector('.boot-enter');
        const skip = boot.querySelector('.boot-skip');
        (document.activeElement === enter ? skip : enter).focus();
      }
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.matches('input, textarea, select, [contenteditable]')) return;
    if (event.key === 'Escape' && musicPanel && !musicPanel.hidden) {
      setMusicPanelOpen(false);
      musicToggle.focus();
      return;
    }
    if (event.key === 'Escape' && reading) { event.preventDefault(); close(); }
    if (event.target.closest('.archive-music-panel')) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault(); select(selected + (event.key === 'ArrowRight' ? 1 : -1));
    }
    if (event.key === 'Enter' && !reading && !event.target.closest('a, button, summary')) { event.preventDefault(); open(); }
  });

  function applyTheme(dark) {
    document.documentElement.toggleAttribute('data-theme', dark);
    if (dark) document.documentElement.setAttribute('data-theme', 'dark');
    theme.setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} theme`);
    scene?.setTheme(dark);
  }
  let savedTheme;
  try { savedTheme = localStorage.getItem('theme'); } catch (_) { /* Browser storage is optional. */ }
  applyTheme(savedTheme !== 'light');
  theme.addEventListener('click', () => {
    const dark = !document.documentElement.hasAttribute('data-theme');
    applyTheme(dark);
    try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (_) { /* Browser storage is optional. */ }
  });
  app.classList.add('is-enhanced');
  syncHash();

  const script = document.currentScript;
  import(new URL('archive-scene.js', script.src).href).then(async ({ createArchiveScene }) => {
    scene = await createArchiveScene(app.querySelector('.archive-scene'), files.map(file => file.dataset));
    scene.select(selected, reading);
    boot.querySelector('.boot-status').textContent = 'ARCHIVE READY';
    if (introClosed) scene.enter();
    app.querySelector('.archive-inspect').hidden = false;
    app.querySelectorAll('[data-scene-action]').forEach(button => button.addEventListener('click', () => {
      const action = button.dataset.sceneAction;
      if (action === 'reset') scene.reset();
      else scene.zoom(action === 'zoom-in' ? 1.2 : 1 / 1.2);
    }));
    scene.setTheme(document.documentElement.hasAttribute('data-theme'));
  }).catch(() => {
    // The CSS cassette and all archive content remain available without WebGL.
    app.dataset.scene = 'fallback';
    boot.querySelector('.boot-status').textContent = 'ARCHIVE READY';
  });
})();
