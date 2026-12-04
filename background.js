// Service worker. It owns the picker, the offscreen document, the timer and the download.
//
// THE ARCHITECTURE, AND WHY IT IS NOT THE OBVIOUS ONE
//
// The popup closes the instant the user picks a screen to record. Anything recording inside
// the popup dies with it. That is why so many recorder extensions open a whole tab and beg you
// not to close it, and why the tab then shows up inside your own recording.
//
// Instead: `chrome.desktopCapture` opens Chrome's OWN picker from the service worker and hands
// back a stream id. That id goes to an OFFSCREEN document, which has no window, cannot be
// closed by the user, does not appear in the recording, and outlives the popup. It records
// there.
//
// The permissions bill for all of that: desktopCapture, offscreen, downloads, and activeTab.
// No host permissions, no content script, no `tabs`. The extension never reads a web page,
// because it does not need to: the user tells Chrome what to share, and Chrome tells us.
//
// activeTab is there for one reason, and it is not the page. Chrome's picker has to be anchored
// to a tab when it is opened from a service worker, and that tab has to carry a url. `tabs`
// would supply the url too, and would make Chrome warn "Read your browsing history" on every
// install, over an extension whose entire pitch is that it never sees your browsing. activeTab
// is granted only for the tab that is in front of you, only at the moment you click the button,
// and it warns about nothing.

const SITE = 'https://cleanor.app';
const OFFSCREEN = 'offscreen.html';

function siteUrl(path, medium) {
  const u = new URL(path, SITE);
  u.searchParams.set('utm_source', 'chrome_extension');
  u.searchParams.set('utm_medium', medium);
  u.searchParams.set('utm_campaign', 'cleanor_screen_recorder');
  u.searchParams.set('utm_content', chrome.runtime.getManifest().version);
  return u.href;
}

chrome.runtime.onInstalled.addListener((details) => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'rec-start', title: 'Record this screen', contexts: ['page'] });
  });
  if (details.reason === 'install') {
    chrome.tabs.create({ url: siteUrl('/chrome/screen-recorder', 'onboarding') });
  }
});
chrome.runtime.setUninstallURL(
  siteUrl(`/uninstall?ext=screen-recorder&v=${chrome.runtime.getManifest().version}`, 'uninstall'),
);

// ---- state -------------------------------------------------------------------
// The service worker can be torn down at any moment, so the truth about whether we are
// recording lives in storage, not in a variable. A variable would say "not recording" the first
// time the worker woke up mid-recording, and the stop button would do nothing.

const getState = async () => (await chrome.storage.local.get('rec')).rec ?? { on: false };
const setState = (rec) => chrome.storage.local.set({ rec });

async function tick() {
  const rec = await getState();
  if (!rec.on) {
    chrome.action.setBadgeText({ text: '' });
    return;
  }
  const s = Math.floor((Date.now() - rec.startedAt) / 1000);
  const m = Math.floor(s / 60);
  chrome.action.setBadgeBackgroundColor({ color: '#e0362f' });
  chrome.action.setBadgeText({ text: m > 0 ? `${m}m` : `${s}s` });
  chrome.alarms.create('rec-tick', { when: Date.now() + 1000 });
}
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'rec-tick') void tick();
});

// ---- offscreen ---------------------------------------------------------------

async function ensureOffscreen() {
  const has = await chrome.offscreen.hasDocument();
  if (has) return;
  await chrome.offscreen.createDocument({
    url: OFFSCREEN,
    reasons: ['DISPLAY_MEDIA', 'USER_MEDIA'],
    justification: 'Record the screen the user selected, and their microphone if they asked for it.',
  });
}

// ---- start / stop ------------------------------------------------------------

/**
 * chooseDesktopMedia opens Chrome's OWN picker: the extension never sees a list of your windows,
 * it sees one id for the one thing you chose to share.
 *
 * Do NOT pass a target tab. That argument scopes the stream id to that tab's security origin,
 * and the only thing that ever consumes the id here is the offscreen document, whose origin is
 * chrome-extension://. The origins do not match, so getUserMedia rejects and recording dies at
 * the first click. Since Chrome 116, omitting the argument scopes the id to the caller instead,
 * which is exactly what a service worker handing off to an offscreen document needs.
 */
async function pickSource() {
  return new Promise((resolve) => {
    const id = chrome.desktopCapture.chooseDesktopMedia(
      ['screen', 'window', 'tab', 'audio'],
      (streamId, options) => {
        if (!streamId) {
          if (chrome.runtime.lastError) console.warn('picker:', chrome.runtime.lastError.message);
          return resolve(null);
        }
        resolve({ streamId, systemAudio: !!options?.canRequestAudioTrack });
      },
    );
    // If the worker is torn down while the picker is open, cancel it rather than leave a ghost.
    chrome.runtime.onSuspend.addListener(() => chrome.desktopCapture.cancelChooseDesktopMedia(id));
  });
}

async function start() {
  const rec = await getState();
  if (rec.on) return;

  const source = await pickSource();
  if (!source) return; // the user closed the picker. Not an error, just a no.

  const prefs = (await chrome.storage.local.get('prefs')).prefs ?? {};
  await ensureOffscreen();

  const ok = await chrome.runtime.sendMessage({
    target: 'offscreen',
    action: 'start',
    streamId: source.streamId,
    withMic: !!prefs.mic,
    withSystemAudio: prefs.systemAudio !== false && source.systemAudio,
  });

  if (!ok?.started) {
    await chrome.offscreen.closeDocument().catch(() => {});
    return;
  }
  await setState({ on: true, startedAt: Date.now() });
  void tick();
}

async function stop() {
  const rec = await getState();
  if (!rec.on) return;
  await chrome.runtime.sendMessage({ target: 'offscreen', action: 'stop' }).catch(() => {});
  await setState({ on: false });
  chrome.action.setBadgeText({ text: '' });
}

async function toggle() {
  const rec = await getState();
  if (rec.on) await stop();
  else await start();
}

// ---- the finished file --------------------------------------------------------

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target === 'sw' && msg.action === 'recorded') {
    (async () => {
      const prefs = (await chrome.storage.local.get('prefs')).prefs ?? {};
      await chrome.downloads.download({
        url: msg.url,
        filename: (prefs.subfolder !== false ? 'Cleanor/' : '') + `screen-recording-${stamp()}.${msg.ext}`,
        saveAs: false,
      });
      await chrome.offscreen.closeDocument().catch(() => {});
      await setState({ on: false });
      chrome.action.setBadgeBackgroundColor({ color: '#2f9e63' });
      chrome.action.setBadgeText({ text: '✓' });
      setTimeout(() => chrome.action.setBadgeText({ text: '' }), 4000);
    })();
    sendResponse(true);
    return true;
  }

  if (msg?.target === 'sw' && msg.action === 'failed') {
    (async () => {
      await chrome.offscreen.closeDocument().catch(() => {});
      await setState({ on: false });
      chrome.action.setBadgeBackgroundColor({ color: '#e0362f' });
      chrome.action.setBadgeText({ text: '!' });
      setTimeout(() => chrome.action.setBadgeText({ text: '' }), 5000);
    })();
    return false;
  }

  if (msg?.type === 'cleanor-rec') {
    (async () => {
      if (msg.action === 'toggle') await toggle();
      else if (msg.action === 'stop') await stop();
      else if (msg.action === 'state') return sendResponse(await getState());
      sendResponse(await getState());
    })();
    return true;
  }
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (String(info.menuItemId) === 'rec-start') void toggle();
});
chrome.commands.onCommand.addListener((cmd) => {
  if (cmd === 'toggle-recording') void toggle();
});
