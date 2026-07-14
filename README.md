# Screen Recorder, a Chrome extension

Record your screen, a window, or a single browser tab, with audio, and get an MP4 in your
downloads. No account, no upload, no watermark, no time limit. Manifest V3.

- Landing page: https://cleanor.app/chrome/screen-recorder
- Chrome Web Store: pending review
- Licence: MIT

## Why it is built this way

A Chrome popup closes the moment you click away from it, and that moment is exactly when you
pick a screen to record. Anything recording inside the popup dies with it. That is why other
recorders open a whole tab and ask you not to close it, and why that tab then shows up inside
your own recording.

So the popup does not record. `chrome.desktopCapture` opens Chrome's own picker from the
service worker and hands back an id for the one source the user chose. That id goes to an
[offscreen document](https://developer.chrome.com/docs/extensions/reference/api/offscreen),
which has no window, cannot be closed by the user, does not appear in the recording, and
outlives the popup. `MediaRecorder` runs there.

Screen audio and the microphone arrive as two separate streams. One file needs one track, so
they are mixed through an `AudioContext` before recording starts.

MP4 is preferred over WebM wherever Chrome can encode it. A WebM lands in your downloads and
then refuses to open in QuickTime, refuses to import into most editors, and gets rejected by
half the places you would upload it.

## Permissions

| Permission                       | What it is for                                                              |
| -------------------------------- | --------------------------------------------------------------------------- |
| `desktopCapture`                 | Open Chrome's picker. The extension only receives the source the user picks. |
| `offscreen`                      | Record in a document that survives the popup closing.                        |
| `downloads`                      | Save the finished file.                                                      |
| `storage`                        | Three checkboxes, and whether a recording is in progress.                    |
| `contextMenus`, `alarms`         | The right-click entry, and the elapsed time on the badge.                    |
| `activeTab`                      | See below. Not for reading the page.                                         |

There are **no host permissions** and **no content script**. The extension never reads a web
page.

`activeTab` is there for one reason: `chooseDesktopMedia` must be anchored to a tab when it is
called from a service worker, and that tab must carry a url. The `tabs` permission would supply
it too, and would make Chrome warn "Read your browsing history" on install, over an extension
whose entire point is that it never sees your browsing. `activeTab` is granted only for the tab
in front of you, only at the moment you invoke the extension, and it warns about nothing.

## Install from source

1. `chrome://extensions`
2. Turn on Developer mode.
3. Load unpacked, and pick this folder.

## Related

Part of a set of on-device browser tools by [Cleanor Labs](https://cleanor.app):
[image compressor](https://github.com/cleanor-app/image-compressor-chrome-extension),
[full page screenshot](https://github.com/cleanor-app/full-page-screenshot-chrome-extension),
[download all images](https://github.com/cleanor-app/download-all-images-chrome-extension),
[GIF toolkit](https://github.com/cleanor-app/gif-compressor-chrome-extension),
[QR code generator](https://github.com/cleanor-app/qr-code-generator-chrome-extension),
[colour picker](https://github.com/cleanor-app/color-picker-chrome-extension).
