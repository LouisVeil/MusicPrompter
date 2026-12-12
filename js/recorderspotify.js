// === SPOTIFY / BROWSER TAB AUDIO CAPTURE & SONG MEDIA LINKER ===

var spotifyDisplayStream = null;

async function startSpotifyTabCaptureSession() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
    alert("Screen/Tab audio capture is not supported in this browser. Use Chrome or Edge on desktop.");
    return;
  }

  try {
    spotifyDisplayStream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false
      }
    });
  } catch (err) {
    if (err.name !== "AbortError" && err.name !== "NotAllowedError") {
      alert("Could not start Spotify/Tab capture: " + err.message);
    }
    return;
  }

  var audioTracks = spotifyDisplayStream.getAudioTracks();
  if (!audioTracks || audioTracks.length === 0) {
    spotifyDisplayStream.getTracks().forEach(function(t) { t.stop(); });
    spotifyDisplayStream = null;
    alert("No audio track was shared!\n\nWhen picking the Chrome Tab (e.g. https://spotify.com), make sure 'Also share tab audio' is turned ON.");
    return;
  }

  // Extract pure stereo audio stream (drops video frames so file is lightweight & clean)
  var audioOnlyStream = new MediaStream(audioTracks);

  // Stop capture automatically if user clicks Chrome's "Stop sharing" banner
  audioTracks[0].onended = function() {
    if (isRecordingSession) stopRecordingSession();
  };

  var preferredMime = "";
  if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported) {
    if (MediaRecorder.isTypeSupported("audio/mp4")) preferredMime = "audio/mp4";
    else if (MediaRecorder.isTypeSupported("video/mp4")) preferredMime = "video/mp4";
    else if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) preferredMime = "audio/webm;codecs=opus";
    else if (MediaRecorder.isTypeSupported("audio/webm")) preferredMime = "audio/webm";
  }

  recordedChunks = [];
  mediaRecorder = preferredMime
    ? new MediaRecorder(audioOnlyStream, { mimeType: preferredMime })
    : new MediaRecorder(audioOnlyStream);

  mediaRecorder.ondataavailable = function(e) {
    if (e.data && e.data.size > 0) recordedChunks.push(e.data);
  };

  mediaRecorder.onstop = function() {
    var actualMime = mediaRecorder.mimeType || preferredMime || "audio/webm";
    var ext = actualMime.indexOf("mp4") !== -1 ? "mp4" : "webm";
    var blob = new Blob(recordedChunks, { type: actualMime });
    var url = URL.createObjectURL(blob);
    var baseTitle = activeSongName ? activeSongName : ("Spotify_Capture_" + takeIdCounter);
    var label = baseTitle + " (Spotify #" + takeIdCounter++ + ")";

    recordedTakesList.unshift({
      id: Date.now(),
      name: label,
      url: url,
      blob: blob,
      ext: ext,
      mode: "spotify"
    });
    renderRecordedTakes();

    // Auto-load captured Spotify audio into the Backing Track player
    loadBlobIntoBackingPlayer(url, baseTitle + "." + ext);

    if (spotifyDisplayStream) {
      spotifyDisplayStream.getTracks().forEach(function(t) { t.stop(); });
      spotifyDisplayStream = null;
    }
  };

  mediaRecorder.start();
  isRecordingSession = true;

  var btn = document.getElementById('rec-toggle-btn');
  btn.innerText = '⏹ Stop Rec';
  btn.className = 'btn stop';

  var statusEl = document.getElementById('rec-status-bar');
  statusEl.className = 'rec-status-bar recording';
  recSecondsElapsed = 0;
  statusEl.innerText = '● REC 00:00 (Spotify/Tab)';

  recTimerInterval = setInterval(function() {
    recSecondsElapsed++;
    var mins = String(Math.floor(recSecondsElapsed / 60)).padStart(2, '0');
    var secs = String(recSecondsElapsed % 60).padStart(2, '0');
    statusEl.innerText = '● REC ' + mins + ':' + secs + ' (Spotify/Tab)';
  }, 1000);
}
function loadBlobIntoBackingPlayer(objectUrl, displayFileName) {
  if (backingMediaEl) {
    backingMediaEl.pause();
    if (backingMediaEl.src && backingMediaEl.src !== objectUrl) {
      URL.revokeObjectURL(backingMediaEl.src);
    }
  }

  backingMediaEl = document.createElement('video');
  backingMediaEl.src = objectUrl;
  backingMediaEl.preload = 'auto';

  ensureBeatAudioCtx();
  backingSourceNode = audioCtx.createMediaElementSource(backingMediaEl);
  backingGainNode = audioCtx.createGain();
  var vol = parseInt(document.getElementById('backing-vol-slider').value, 10) / 100;
  backingGainNode.gain.setValueAtTime(vol, audioCtx.currentTime);

  backingSourceNode.connect(backingGainNode);
  backingGainNode.connect(audioCtx.destination);

  backingMediaEl.onended = function() {
    document.getElementById('backing-play-btn').innerText = '▶ Play';
  };

  document.getElementById('backing-file-name').innerText = displayFileName;
  document.getElementById('backing-play-btn').disabled = false;
  document.getElementById('backing-play-btn').innerText = '▶ Play';
  document.getElementById('backing-restart-btn').disabled = false;
}

async function saveTakeAndLinkToActiveSong(takeId) {
  var take = recordedTakesList.find(function(t) { return t.id === takeId; });
  if (!take || !take.blob) return;

  var ext = take.ext || "mp4";
  var safeBase = (activeSongName || take.name).replace(/[^a-z0-9_\- ]/gi, "_").trim();
  var suggestedFile = safeBase + "." + ext;
  var savedFileName = suggestedFile;

  try {
    if (window.showSaveFilePicker) {
      var handle = await window.showSaveFilePicker({
        suggestedName: suggestedFile,
        types: [{
          description: "Backing Track Audio/Video",
          accept: ext === "mp4" ? { "video/mp4": [".mp4"] } : { "audio/webm": [".webm"] }
        }]
      });
      var writable = await handle.createWritable();
      await writable.write(take.blob);
      await writable.close();
      savedFileName = handle.name;
    } else {
      var a = document.createElement('a');
      a.href = take.url;
      a.download = suggestedFile;
      a.click();
    }
  } catch (err) {
    if (err.name === "AbortError") return;
    alert("Error saving file: " + err.message);
    return;
  }

  if (!activeSongName || !loadedSongsMap[activeSongName]) {
    alert("Saved '" + savedFileName + "'!\n\n(Select a song in the Songs tab if you want to auto-insert a {Media: ...} directive into it.)");
    return;
  }

  var directiveLine = "{Media: Backing Track | " + savedFileName + "}";
  var lines = loadedSongsMap[activeSongName].split(/\r?\n/);

  var insertAt = 0;
  for (var i = 0; i < lines.length; i++) {
    var lower = lines[i].trim().toLowerCase();
    if (lower.startsWith("{media:") || lower.startsWith("{tutorial:") || lower.startsWith("{title:")) {
      insertAt = i + 1;
    }
    if (lower.startsWith("{para:")) break;
  }

  lines.splice(insertAt, 0, directiveLine);
  loadedSongsMap[activeSongName] = lines.join("\n");
  modifiedSongsStatus[activeSongName] = true;
  renderPlaylist();
  saveAppStateToCache();

  alert(
    "Saved '" + savedFileName + "' and added:\n" + directiveLine + "\n\nto '" + activeSongName + "'!\n\nRemember to click 💾 on the song to save the updated song text."
  );
}
