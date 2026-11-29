var isVideoCallActive = false;
var isVideoVisible = false;
var currentVideoRoom = "";
var currentVideoPlatform = "vdoninja";
var GITHUB_PROMPTER_URL = "https://github.io";

function generateRandomJamRoom() {
  var num = Math.floor(1000 + Math.random() * 9000);
  return "PrompterJam-" + num;
}

function handleLiveJamTopClick() {
  if (!isVideoCallActive) {
    openVideoSetupModal();
  } else {
    toggleVideoVisibility(!isVideoVisible);
  }
}

function switchJamSetupMode(mode) {
  var createBtn = document.getElementById('jam-mode-create-btn');
  var joinBtn = document.getElementById('jam-mode-join-btn');
  var createPanel = document.getElementById('jam-panel-create');
  var joinPanel = document.getElementById('jam-panel-join');

  if (mode === 'join') {
    createPanel.style.display = 'none';
    joinPanel.style.display = 'block';
    joinBtn.className = 'btn play';
    joinBtn.style.background = '';
    createBtn.className = 'btn';
    createBtn.style.background = 'transparent';
    createBtn.style.border = 'none';
  } else {
    joinPanel.style.display = 'none';
    createPanel.style.display = 'block';
    createBtn.className = 'btn play';
    createBtn.style.background = '';
    joinBtn.className = 'btn';
    joinBtn.style.background = 'transparent';
    joinBtn.style.border = 'none';
  }
}

function openVideoSetupModal() {
  switchJamSetupMode('create');
  var roomInput = document.getElementById('video-room-input');
  if (roomInput && !roomInput.value.trim()) {
    roomInput.value = generateRandomJamRoom();
  }
  updateVideoInvitePreview();
  document.getElementById('video-setup-modal').classList.add('open');
}

function regenerateVideoRoom() {
  var roomInput = document.getElementById('video-room-input');
  if (roomInput) {
    roomInput.value = generateRandomJamRoom();
    updateVideoInvitePreview();
  }
}

function buildVideoRoomUrl(platform, roomName) {
  var cleanRoom = encodeURIComponent(roomName.trim() || generateRandomJamRoom());
  var proto = "https:" + "//";
  if (platform === "jitsi") {
    return proto + "jitsi.riot.im/" + cleanRoom + "#config.prejoinPageEnabled=false&config.disableAEC=true&config.disableNS=true";
  }
  return proto + "vdo.ninja/" + "?room=" + cleanRoom + "&stereo=1&proaudio=1";
}

function buildPrompterInviteUrl(platform, roomName) {
  var cleanRoom = encodeURIComponent(roomName.trim() || generateRandomJamRoom());
  var cleanPlat = encodeURIComponent(platform || "vdoninja");
  var baseUrl = (window.location.protocol.indexOf("http") === 0)
    ? (window.location.origin + window.location.pathname)
    : GITHUB_PROMPTER_URL;

  return baseUrl + "?jamPlatform=" + cleanPlat + "&jamRoom=" + cleanRoom;
}

function updateVideoInvitePreview() {
  var platform = document.getElementById('video-platform-select').value;
  var room = document.getElementById('video-room-input').value.trim();
  var preview = document.getElementById('video-invite-preview');
  if (preview) {
    preview.value = buildPrompterInviteUrl(platform, room);
  }
}

function copyVideoInviteLink() {
  var platform = isVideoCallActive ? currentVideoPlatform : document.getElementById('video-platform-select').value;
  var room = isVideoCallActive ? currentVideoRoom : document.getElementById('video-room-input').value.trim();
  var url = buildPrompterInviteUrl(platform, room);

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(function() {
      alert("Prompter Jam invite link copied:\n" + url);
    });
  } else {
    prompt("Copy this Prompter Jam invite link for your bandmate:", url);
  }
}

function parsePastedJamInviteLink() {
  var raw = (document.getElementById('video-join-link-input').value || '').trim();
  if (!raw) return;

  try {
    var parsedUrl = new URL(raw);
    var room = parsedUrl.searchParams.get('jamRoom') || parsedUrl.searchParams.get('room');
    var plat = parsedUrl.searchParams.get('jamPlatform');

    if (!plat) {
      if (parsedUrl.hostname.indexOf('ffmuc.net') !== -1 || parsedUrl.hostname.indexOf('jit.si') !== -1) plat = 'jitsi';
      else if (parsedUrl.hostname.indexOf('vdo.ninja') !== -1) plat = 'vdoninja';
    }
    if (!room && (parsedUrl.hostname.indexOf('ffmuc.net') !== -1 || parsedUrl.hostname.indexOf('jit.si') !== -1)) {
      room = parsedUrl.pathname.replace(/^\//, '');
    }

    if (plat) document.getElementById('video-join-platform-select').value = plat;
    if (room) document.getElementById('video-join-room-input').value = decodeURIComponent(room);
  } catch (e) {
    document.getElementById('video-join-room-input').value = raw;
  }
}

function createAndStartVideoCall() {
  copyVideoInviteLink();
  startVideoCall();
}

function joinExistingVideoCall() {
  var joinRoom = (document.getElementById('video-join-room-input').value || '').trim();
  var joinPlat = document.getElementById('video-join-platform-select').value || 'vdoninja';

  if (!joinRoom) {
    alert("Please paste an invite link or enter the Room Code to join.");
    return;
  }

  document.getElementById('video-platform-select').value = joinPlat;
  document.getElementById('video-room-input').value = joinRoom;
  startVideoCall();
}

function startVideoCall() {
  var platform = document.getElementById('video-platform-select').value;
  var room = document.getElementById('video-room-input').value.trim() || generateRandomJamRoom();
  var url = buildVideoRoomUrl(platform, room);

  currentVideoPlatform = platform;
  currentVideoRoom = room;
  isVideoCallActive = true;

  var container = document.getElementById('video-frame-container');
  container.innerHTML =
    '<iframe src="' + url + '" allow="camera; microphone; fullscreen; display-capture; autoplay" allowfullscreen></iframe>';

  var label = (platform === "jitsi" ? "Jitsi" : "VDO.Ninja") + " — " + room;
  document.getElementById('video-floating-title').innerText = "📹 " + label;

  closeModal('video-setup-modal');
  toggleVideoVisibility(true);
  initVideoWindowDrag();
}

function toggleVideoVisibility(show) {
  isVideoVisible = show;
  var box = document.getElementById('video-floating-box');
  var pill = document.getElementById('video-restore-pill');
  var topBtn = document.getElementById('live-jam-top-btn');

  if (show) {
    box.style.display = "flex";
    pill.style.display = "none";
    if (topBtn) {
      topBtn.innerText = "🟢 Hide Video";
      topBtn.style.background = "#1b5e20";
    }
  } else {
    // Keep iframe mounted in DOM so audio/video call stays connected while hidden
    box.style.display = "none";
    pill.style.display = isVideoCallActive ? "block" : "none";
    if (topBtn && isVideoCallActive) {
      topBtn.innerText = "🟢 Show Video";
      topBtn.style.background = "#1b5e20";
    }
  }
}

function endVideoCall() {
  isVideoCallActive = false;
  isVideoVisible = false;

  if (pipVideoWindow && !pipVideoWindow.closed) {
    pipVideoWindow.close();
    pipVideoWindow = null;
  }

  document.getElementById('video-frame-container').innerHTML = "";
  document.getElementById('video-floating-box').style.display = "none";
  document.getElementById('video-restore-pill').style.display = "none";

  var topBtn = document.getElementById('live-jam-top-btn');
  if (topBtn) {
    topBtn.innerText = "📹 Live Jam";
    topBtn.style.background = "";
  }
}

function initVideoWindowDrag() {
  var box = document.getElementById('video-floating-box');
  var header = document.getElementById('video-floating-header');
  if (!box || !header || header.dataset.dragReady) return;
  header.dataset.dragReady = "true";

  var isDragging = false, startX = 0, startY = 0, origLeft = 0, origTop = 0;

  header.addEventListener('mousedown', function(e) {
    if (e.target.tagName === 'BUTTON') return;
    isDragging = true;
    startX = e.clientX;
    startY = e.clientY;
    origLeft = box.offsetLeft;
    origTop = box.offsetTop;
    box.style.right = "auto";
    e.preventDefault();
  });

  document.addEventListener('mousemove', function(e) {
    if (!isDragging) return;
    var dx = e.clientX - startX;
    var dy = e.clientY - startY;
    box.style.left = Math.max(0, origLeft + dx) + "px";
    box.style.top = Math.max(0, origTop + dy) + "px";
  });

  document.addEventListener('mouseup', function() {
    isDragging = false;
  });
}
window.addEventListener('DOMContentLoaded', function() {
  var params = new URLSearchParams(window.location.search);
  var inviteRoom = params.get('jamRoom');
  var invitePlatform = params.get('jamPlatform') || 'vdoninja';

  if (inviteRoom) {
    var platEl = document.getElementById('video-platform-select');
    var roomEl = document.getElementById('video-room-input');
    if (platEl) platEl.value = invitePlatform;
    if (roomEl) roomEl.value = inviteRoom;
    startVideoCall();
  }
});
var pipVideoWindow = null;

async function popOutVideoToDesktop() {
  var box = document.getElementById('video-floating-box');
  var container = document.getElementById('video-frame-container');
  var iframe = container ? container.querySelector('iframe') : null;

  if (!iframe) {
    alert("Start a Live Jam session first before popping out the video window.");
    return;
  }

  // If already popped out, bring it into focus
  if (pipVideoWindow && !pipVideoWindow.closed) {
    pipVideoWindow.focus();
    return;
  }

  // Check Chrome/Edge Document Picture-in-Picture support
  if (!('documentPictureInPicture' in window)) {
    alert("Your browser does not support desktop Picture-in-Picture popout. Try Google Chrome or Edge on desktop.");
    return;
  }

  try {
    pipVideoWindow = await window.documentPictureInPicture.requestWindow({
      width: box.offsetWidth || 380,
      height: box.offsetHeight || 280
    });

    // Style the floating OS window cleanly
    pipVideoWindow.document.body.style.margin = "0";
    pipVideoWindow.document.body.style.padding = "0";
    pipVideoWindow.document.body.style.background = "#000";
    pipVideoWindow.document.body.style.overflow = "hidden";
    pipVideoWindow.document.title = document.getElementById('video-floating-title').innerText;

    // Move the live iframe into the floating desktop window without disconnecting the call
    iframe.style.width = "100vw";
    iframe.style.height = "100vh";
    iframe.style.border = "none";
    pipVideoWindow.document.body.appendChild(iframe);

    // Hide the in-page box while popped out
    box.style.display = "none";
    document.getElementById('video-restore-pill').style.display = "none";

    // Automatically dock the live iframe back into the prompter when the desktop window is closed
    pipVideoWindow.addEventListener('pagehide', function() {
      if (isVideoCallActive && container) {
        iframe.style.width = "100%";
        iframe.style.height = "100%";
        container.appendChild(iframe);
        toggleVideoVisibility(true);
      }
      pipVideoWindow = null;
    });
  } catch (err) {
    console.log("Popout window error:", err);
  }
}
