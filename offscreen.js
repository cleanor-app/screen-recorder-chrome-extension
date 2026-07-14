// The offscreen document. It has no window, the user cannot close it, it does not appear in the
// recording, and it outlives the popup. That is the whole reason it exists: a MediaRecorder
// started in the popup dies the moment the popup closes, which is the moment the user picks a
// screen.

let recorder = null;
let chunks = [];
let stream = null;
let audioCtx = null;

/**
 * MP4 if Chrome will encode it, WebM if it will not.
 *
 * This matters more than it looks. A WebM lands in your downloads and then refuses to open in
 * QuickTime, refuses to import into most editors, and gets rejected by half the places you would
 * upload it. Chrome has supported MP4 in MediaRecorder since 126; on anything older we fall back
 * rather than pretend.
 */
function pickMimeType() {
  const candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return { type, ext: type.startsWith('video/mp4') ? 'mp4' : 'webm' };
    }
  }
  return { type: '', ext: 'webm' };
}

/** The screen's audio and the microphone are two streams. One file needs one track. */
function mixAudio(displayStream, micStream) {
  const displayAudio = displayStream.getAudioTracks();
  const micAudio = micStream ? micStream.getAudioTracks() : [];
  if (!displayAudio.length && !micAudio.length) return null;
  if (displayAudio.length && !micAudio.length) return displayAudio[0];
  if (!displayAudio.length && micAudio.length) return micAudio[0];

  audioCtx = new AudioContext();
  const destination = audioCtx.createMediaStreamDestination();
  audioCtx.createMediaStreamSource(new MediaStream(displayAudio)).connect(destination);
  audioCtx.createMediaStreamSource(new MediaStream(micAudio)).connect(destination);
  return destination.stream.getAudioTracks()[0];
}

async function start({ streamId, withMic, withSystemAudio }) {
  const display = await navigator.mediaDevices.getUserMedia({
    audio: withSystemAudio
      ? { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: streamId } }
      : false,
    video: {
      mandatory: {
        chromeMediaSource: 'desktop',
        chromeMediaSourceId: streamId,
        maxWidth: 3840,
        maxHeight: 2160,
        maxFrameRate: 30,
      },
    },
  });

  let mic = null;
  if (withMic) {
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      // Permission refused or no device. Record the screen anyway rather than failing the whole
      // job over the microphone: a silent recording beats no recording.
      mic = null;
    }
  }

  const audioTrack = mixAudio(display, mic);
  stream = new MediaStream([display.getVideoTracks()[0], ...(audioTrack ? [audioTrack] : [])]);

  const { type, ext } = pickMimeType();
  chunks = [];
  recorder = new MediaRecorder(stream, {
    ...(type ? { mimeType: type } : {}),
    videoBitsPerSecond: 8_000_000,
  });

  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  recorder.onstop = async () => {
    const blob = new Blob(chunks, { type: type || 'video/webm' });
    const url = URL.createObjectURL(blob);
    await chrome.runtime.sendMessage({ target: 'sw', action: 'recorded', url, ext });
    cleanup();
  };
  recorder.onerror = () => {
    chrome.runtime.sendMessage({ target: 'sw', action: 'failed' });
    cleanup();
  };

  // The user can stop the recording from Chrome's own "Stop sharing" bar. If we did not listen
  // for that, the extension would sit there believing it was still recording, with a badge
  // counting up over a stream that ended minutes ago.
  display.getVideoTracks()[0].addEventListener('ended', () => {
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  });

  // A timeslice, so a crash loses a second rather than the whole recording.
  recorder.start(1000);
  return true;
}

function cleanup() {
  try {
    stream?.getTracks().forEach((t) => t.stop());
  } catch {}
  try {
    audioCtx?.close();
  } catch {}
  recorder = null;
  chunks = [];
  stream = null;
  audioCtx = null;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target !== 'offscreen') return;

  if (msg.action === 'start') {
    start(msg)
      .then(() => sendResponse({ started: true }))
      .catch(() => {
        cleanup();
        sendResponse({ started: false });
      });
    return true;
  }

  if (msg.action === 'stop') {
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    sendResponse(true);
    return true;
  }
});
