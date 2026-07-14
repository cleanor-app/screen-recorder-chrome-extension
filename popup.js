// The popup only asks the service worker what is going on and tells it what to do. It does not
// record: it closes the moment the user picks a screen, and a recorder that closes is not a
// recorder.

const SITE = 'https://cleanor.app';

function siteUrl(path, medium) {
  const u = new URL(path, SITE);
  u.searchParams.set('utm_source', 'chrome_extension');
  u.searchParams.set('utm_medium', medium);
  u.searchParams.set('utm_campaign', 'cleanor_screen_recorder');
  u.searchParams.set('utm_content', chrome.runtime.getManifest().version);
  return u.href;
}
document.getElementById('site').href = siteUrl('/tools/video-compressor', 'popup');

const els = {
  toggle: document.getElementById('toggle'),
  title: document.getElementById('toggle-title'),
  note: document.getElementById('toggle-note'),
  timer: document.getElementById('timer'),
  elapsed: document.getElementById('elapsed'),
  mic: document.getElementById('mic'),
  sysaudio: document.getElementById('sysaudio'),
  subfolder: document.getElementById('subfolder'),
};

const mmss = (ms) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

let ticker = null;

function paint(rec) {
  const on = !!rec?.on;
  els.toggle.classList.toggle('is-recording', on);
  els.title.textContent = on ? 'Stop and save' : 'Record';
  els.note.textContent = on
    ? 'The file lands in your downloads the moment you stop.'
    : 'Chrome asks what to share: a screen, a window, or a tab.';
  els.timer.hidden = !on;

  clearInterval(ticker);
  if (on) {
    const paintTime = () => (els.elapsed.textContent = mmss(Date.now() - rec.startedAt));
    paintTime();
    ticker = setInterval(paintTime, 1000);
  }
}

async function loadPrefs() {
  const { prefs = {} } = await chrome.storage.local.get('prefs');
  els.mic.checked = !!prefs.mic;
  els.sysaudio.checked = prefs.systemAudio !== false;
  els.subfolder.checked = prefs.subfolder !== false;
}

async function savePrefs() {
  await chrome.storage.local.set({
    prefs: {
      mic: els.mic.checked,
      systemAudio: els.sysaudio.checked,
      subfolder: els.subfolder.checked,
    },
  });
}

for (const box of [els.mic, els.sysaudio, els.subfolder]) {
  box.addEventListener('change', savePrefs);
}

els.toggle.addEventListener('click', async () => {
  // Chrome's picker needs a real user gesture and it needs the popup out of the way. Send the
  // message and close: the service worker takes it from here, and the offscreen document keeps
  // recording long after this window is gone.
  chrome.runtime.sendMessage({ type: 'cleanor-rec', action: 'toggle' });
  window.close();
});

(async () => {
  await loadPrefs();
  const rec = await chrome.runtime.sendMessage({ type: 'cleanor-rec', action: 'state' });
  paint(rec);
})();
