# Store listing: Screen Recorder

The API cannot write any of this. It is pasted into the dashboard by hand, once.

Target queries (Keyword Planner, extension-intent, brands and WordPress stripped, 2026-07-14):
the screen-recording cluster is **48,730 searches a month**, the biggest thing left on the
board by a factor of four: "screen recorder chrome extension", "chrome screen recorder",
"record screen chrome", "screen recording extension", "chrome extension to record screen".

The wedge is not a feature. Loom, Screencastify and the rest require an account, upload your
recording to their server, watermark the free tier and cap it at five minutes. This one writes
an MP4 to your disk and does none of that. That is the listing.

---

## Name (45 char limit)

```
Screen Recorder: Record Screen, Tab & Window
```

## Short description (132 char limit)

```
Record your screen, a tab or a window with audio. Saved straight to your disk. No account, no upload, no watermark, no limit.
```

## Category

`Workflow & Planning`

## Detailed description

```
Record your screen, a single window, or one browser tab, and get an MP4 in your downloads.

Click the toolbar button or press Alt+Shift+R. Chrome asks what you want to share. Record. Click again to stop, and the file is already saved.

NO ACCOUNT, NO UPLOAD, NO WATERMARK, NO TIME LIMIT

The recording never leaves your computer. There is no server to upload it to, no account to make, no watermark burned into the corner, and no five-minute cap. Stop the recording and the MP4 lands in your downloads.

That is the whole difference from the well-known recorders, and it is not a slogan. They upload your screen to their servers because their product is the hosting. This one has no servers, so it cannot.

IT KEEPS RECORDING AFTER THE POPUP CLOSES

A Chrome popup closes the moment you click away from it, which is the moment you pick a screen to record. That is why other recorders open a whole tab and ask you not to close it, and why that tab then shows up in your own recording.

This one records in a background document with no window. It cannot be closed by accident, it does not appear in the recording, and the toolbar badge counts the minutes so you know it is still running.

AUDIO, INCLUDING BOTH AT ONCE

Record the audio coming out of the screen or tab, your microphone, or both mixed into one track. Choose before you start.

MP4, NOT A FILE YOU CANNOT OPEN

Most browser recorders hand you a WebM, which then refuses to open in QuickTime, refuses to import into most editors, and gets rejected by half the places you would upload it. This one records MP4 wherever Chrome can encode it, and says so rather than pretending.

WHAT IT ASKS FOR, HONESTLY

It cannot see your browsing history, your tabs, your cookies or your bookmarks, and it has no access to any website. It never reads a page.

Chrome's own picker decides what gets recorded. The extension is handed one screen, and only the one you chose.

Made by Cleanor Labs, which also makes a browser toolkit of 650+ image, PDF, video and text tools at cleanor.app, all of which run on your device too.
```

## Justification for the permissions (the review team reads this)

- `desktopCapture`: open Chrome's own picker so the user chooses the screen, window or tab.
  The extension only ever receives an id for the one source the user selected.
- `offscreen`: run the MediaRecorder in a document that survives the popup closing. A recorder
  that dies when the popup closes is not a recorder.
- `downloads`: save the finished file.
- `storage`: remember three checkboxes (microphone, screen audio, subfolder) and the fact that
  a recording is in progress, so a restarted service worker still knows to stop it.
- `contextMenus`, `alarms`: the right-click entry, and the one-second tick that keeps the
  elapsed time on the toolbar badge.
- `activeTab`: **not to read the page.** `chooseDesktopMedia` has to be anchored to a tab when
  it is called from a service worker, and that tab must carry a url. `tabs` would also supply
  it, and would make Chrome warn "Read your browsing history" on install. activeTab is granted
  only for the tab in front of the user, only at the moment they invoke the extension.
- **No host permissions at all.** No content script. The extension never touches a web page.

## Single purpose (required field)

```
Record the screen, window or browser tab the user selects in Chrome's picker, with optional audio, and save the recording to the user's device as a video file.
```
