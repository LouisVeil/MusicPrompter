var isBeatRunning = false;
var beatSchedulerTimer = null;
var beatCurrentStep = 0;
var beatNextNoteTime = 0;
var savedBeatPresets = {};
var activeBeatTracks = [];
var beatTrackIdCounter = 1;
var beatMasterGain = null;

var NOTE_FREQS = {
  'C': 130.81, 'Cm': 130.81,
  'D': 146.83, 'Dm': 146.83,
  'E': 164.81, 'Em': 164.81,
  'F': 174.61,
  'G': 196.00,
  'A': 220.00, 'Am': 220.00,
  'B': 246.94, 'Bm': 246.94
};

var TRACK_CATALOG = {
  drums: {
    icon: '🥁', label: 'Drums', defaultVol: 80,
    styles: [
      { id: 'rock', label: 'Rock Straight' },
      { id: 'pop', label: 'Pop Groove' },
      { id: 'funk', label: 'Funk Syncopated' },
      { id: 'motown', label: 'Motown / Soul' },
      { id: 'ballad', label: 'Half-Time Ballad' },
      { id: 'disco', label: 'Disco / 4-on-Floor' },
      { id: 'shuffle', label: 'Blues Shuffle' },
      { id: 'bossa', label: 'Bossa Nova' },
      { id: 'reggae', label: 'Reggae One-Drop' },
      { id: 'waltz', label: 'Waltz (3/4)' },
      { id: 'country', label: 'Country Train' }
    ]
  },
  bass: {
    icon: '🎸', label: 'Bass', defaultVol: 75,
    styles: [
      { id: 'root-fifth', label: 'Root - Fifth' },
      { id: 'rock-eighths', label: 'Rock 8th Pulse' },
      { id: 'walking', label: 'Walking Bass' },
      { id: 'motown-bass', label: 'Motown / Soul Melodic' },
      { id: 'funk-octave', label: 'Funk Octave Groove' },
      { id: 'disco-octave', label: 'Disco Octaves' },
      { id: 'reggae-dub', label: 'Reggae Dub' },
      { id: 'bossa-bass', label: 'Bossa Nova Bass' }
    ]
  },
  guitar: {
    icon: '🪕', label: 'Guitar', defaultVol: 65,
    styles: [
      { id: 'chord-strum', label: 'Chord: Folk Strum' },
      { id: 'chord-16th', label: 'Chord: Acoustic 16th Groove' },
      { id: 'chord-funk', label: 'Chord: Funk Chop' },
      { id: 'chord-reggae', label: 'Chord: Reggae Skank' },
      { id: 'riff-arp', label: 'Riff: Fingerpick Arp' },
      { id: 'riff-travis', label: 'Riff: Travis Picking' },
      { id: 'riff-blues', label: 'Riff: Blues Shuffle' }
    ]
  },
  piano: {
    icon: '🎹', label: 'Piano', defaultVol: 65,
    styles: [
      { id: 'chord-comp', label: 'Chord: Pop Comping' },
      { id: 'chord-jazz7', label: 'Chord: Warm 7th Voicings' },
      { id: 'chord-bossa', label: 'Chord: Bossa Syncopation' },
      { id: 'riff-arp', label: 'Riff: Ballad Arpeggio' },
      { id: 'riff-boogie', label: 'Riff: Boogie Woogie' }
    ]
  }
};

// Velocity levels: 0 = rest, 1 = ghost/soft, 2 = normal, 3 = accent
var DRUM_PATTERNS = {
  rock:    { steps: 16, kick: "3000001030000000".split("").map(Number), snare: "0000300100003001".split("").map(Number), hat: "3121312131213121".split("").map(Number) },
  pop:     { steps: 16, kick: "3000002030200000".split("").map(Number), snare: "0000300100003000".split("").map(Number), hat: "3121312131213122".split("").map(Number) },
  funk:    { steps: 16, kick: "3002002000300200".split("").map(Number), snare: "0000300101003010".split("").map(Number), hat: "3123212331232123".split("").map(Number) },
  motown:  { steps: 16, kick: "3000200030002000".split("").map(Number), snare: "0000300000003000".split("").map(Number), hat: "2020202020202020".split("").map(Number) },
  ballad:  { steps: 16, kick: "3000000230000000".split("").map(Number), snare: "0000000030000001".split("").map(Number), hat: "2010201020102012".split("").map(Number) },
  disco:   { steps: 16, kick: "3000300030003000".split("").map(Number), snare: "0000300000003000".split("").map(Number), hat: "1030103010301030".split("").map(Number) },
  shuffle: { steps: 12, kick: "300000200000".split("").map(Number),     snare: "000301000301".split("").map(Number),     hat: "302201302201".split("").map(Number) },
  bossa:   { steps: 16, kick: "3002200230022002".split("").map(Number), snare: "2002002000200200".split("").map(Number), hat: "2121212121212121".split("").map(Number) },
  reggae:  { steps: 16, kick: "0000300000003000".split("").map(Number), snare: "0000300100003000".split("").map(Number), hat: "2131213121312131".split("").map(Number) },
  waltz:   { steps: 12, kick: "300000000000".split("").map(Number),     snare: "000020002000".split("").map(Number),     hat: "301020102010".split("").map(Number) },
  country: { steps: 16, kick: "3000000020000000".split("").map(Number), snare: "0000301000003010".split("").map(Number), hat: "2131213121312131".split("").map(Number) }
};

var BASS_PATTERNS = {
  'root-fifth':   [0,null,null,null, null,null,7,null,    7,null,null,null, 0,null,null,null],
  'rock-eighths': [0,null,0,null,    0,null,0,null,       5,null,5,null,    7,null,7,null],
  'walking':      [0,null,null,null, 4,null,null,null,    7,null,null,null, 9,null,7,null],
  'motown-bass':  [0,null,null,0,    4,null,7,null,       9,null,7,null,    4,null,2,null],
  'funk-octave':  [0,null,12,null,   null,0,null,7,       10,null,12,null,  0,null,7,null],
  'disco-octave': [0,null,12,null,   0,null,12,null,      0,null,12,null,   0,null,12,null],
  'reggae-dub':   [0,null,null,0,    null,null,7,null,    0,null,null,null, null,null,null,null],
  'bossa-bass':   [0,null,null,7,    7,null,null,0,       0,null,null,7,    7,null,null,0]
};

var GUITAR_PATTERNS = {
  'chord-strum':  { mode: 'chord', steps: "3000202000202010".split("").map(Number) },
  'chord-16th':   { mode: 'chord', steps: "3010201230102012".split("").map(Number) },
  'chord-funk':   { mode: 'chord', steps: "0030002001003010".split("").map(Number) },
  'chord-reggae': { mode: 'chord', steps: "0030003000300030".split("").map(Number) },
  'riff-arp':     { mode: 'riff',  notes: [0,null,7,null, 12,null,16,null, 19,null,16,null, 12,null,7,null] },
  'riff-travis':  { mode: 'riff',  notes: [0,null,12,null, 7,null,16,null, 0,null,14,null, 7,null,12,null] },
  'riff-blues':   { mode: 'riff',  notes: [0,null,null,4, null,null,7,null, 9,null,null,7, null,null,4,null] }
};

var PIANO_PATTERNS = {
  'chord-comp':   { mode: 'chord', steps: "3000002000200010".split("").map(Number) },
  'chord-jazz7':  { mode: 'chord', jazz7: true, steps: "3001002000200010".split("").map(Number) },
  'chord-bossa':  { mode: 'chord', steps: "3002002000200200".split("").map(Number) },
  'riff-arp':     { mode: 'riff',  notes: [0,null,4,null, 7,null,12,null, 16,null,12,null, 7,null,4,null] },
  'riff-boogie':  { mode: 'riff',  notes: [0,null,4,null, 7,null,9,null, 10,null,9,null, 7,null,4,null] }
};
window.addEventListener('DOMContentLoaded', function() {
  var rawPresets = localStorage.getItem('prompter_saved_beats');
  if (rawPresets) {
    try { savedBeatPresets = JSON.parse(rawPresets); } catch (e) { savedBeatPresets = {}; }
  }
  refreshSavedBeatsDropdown();
  if (activeBeatTracks.length === 0) {
    addBeatTrack('drums');
  }
});

function ensureBeatAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  if (!beatMasterGain) {
    var comp = audioCtx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-16, audioCtx.currentTime);
    comp.knee.setValueAtTime(12, audioCtx.currentTime);
    comp.ratio.setValueAtTime(3.5, audioCtx.currentTime);
    comp.attack.setValueAtTime(0.008, audioCtx.currentTime);
    comp.release.setValueAtTime(0.18, audioCtx.currentTime);

    var roomDelay = audioCtx.createDelay();
    roomDelay.delayTime.setValueAtTime(0.038, audioCtx.currentTime);
    var roomFilter = audioCtx.createBiquadFilter();
    roomFilter.type = 'lowpass';
    roomFilter.frequency.setValueAtTime(1400, audioCtx.currentTime);
    var roomGain = audioCtx.createGain();
    roomGain.gain.setValueAtTime(0.14, audioCtx.currentTime);

    beatMasterGain = audioCtx.createGain();
    beatMasterGain.gain.setValueAtTime(1.0, audioCtx.currentTime);

    beatMasterGain.connect(comp);
    beatMasterGain.connect(roomDelay);
    roomDelay.connect(roomFilter);
    roomFilter.connect(roomGain);
    roomGain.connect(comp);
    comp.connect(audioCtx.destination);
  }
}

function getBeatOutputNode() {
  ensureBeatAudioCtx();
  return beatMasterGain;
}

function addBeatTrack(type, style, vol, isOn) {
  var meta = TRACK_CATALOG[type];
  if (!meta) return;
  activeBeatTracks.push({
    id: beatTrackIdCounter++,
    type: type,
    on: (typeof isOn === 'boolean') ? isOn : true,
    style: style || meta.styles[0].id,
    vol: (typeof vol === 'number') ? vol : meta.defaultVol
  });
  renderBeatTracks();
}

function removeBeatTrack(trackId) {
  activeBeatTracks = activeBeatTracks.filter(function(t) { return t.id !== trackId; });
  renderBeatTracks();
}

function updateBeatTrackProp(trackId, prop, value) {
  for (var i = 0; i < activeBeatTracks.length; i++) {
    if (activeBeatTracks[i].id === trackId) {
      activeBeatTracks[i][prop] = value;
      break;
    }
  }
}

function renderBeatTracks() {
  var container = document.getElementById('beat-tracks-container');
  if (!container) return;
  container.innerHTML = '';

  if (activeBeatTracks.length === 0) {
    container.innerHTML = '<div style="color:#666; font-size:12px; text-align:center; padding:10px 0;">Click + above to add a track.</div>';
    return;
  }

  var counts = { drums: 0, bass: 0, guitar: 0, piano: 0 };

  activeBeatTracks.forEach(function(tr) {
    var meta = TRACK_CATALOG[tr.type];
    counts[tr.type] = (counts[tr.type] || 0) + 1;

    var card = document.createElement('div');
    card.className = 'beat-track-card';

    var header = document.createElement('div');
    header.className = 'beat-track-header';

    var toggleLbl = document.createElement('label');
    toggleLbl.className = 'beat-track-toggle';
    var chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = tr.on;
    chk.onchange = function() { updateBeatTrackProp(tr.id, 'on', chk.checked); };
    var titleSpan = document.createElement('span');
    titleSpan.innerText = meta.icon + ' ' + meta.label + ' #' + counts[tr.type];
    toggleLbl.appendChild(chk);
    toggleLbl.appendChild(titleSpan);

    var rightBox = document.createElement('div');
    rightBox.style.display = 'flex';
    rightBox.style.alignItems = 'center';
    rightBox.style.gap = '6px';

    var slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.value = tr.vol;
    slider.className = 'beat-vol-slider';
    slider.style.width = '68px';
    slider.oninput = function() { updateBeatTrackProp(tr.id, 'vol', parseInt(slider.value, 10)); };

    var delBtn = document.createElement('button');
    delBtn.className = 'beat-remove-btn';
    delBtn.innerText = '✕';
    delBtn.title = 'Remove Track';
    delBtn.onclick = function() { removeBeatTrack(tr.id); };

    rightBox.appendChild(slider);
    rightBox.appendChild(delBtn);
    header.appendChild(toggleLbl);
    header.appendChild(rightBox);

    var sel = document.createElement('select');
    sel.className = 'beat-select full';
    meta.styles.forEach(function(st) {
      var opt = document.createElement('option');
      opt.value = st.id;
      opt.innerText = st.label;
      if (st.id === tr.style) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.onchange = function() { updateBeatTrackProp(tr.id, 'style', sel.value); };

    card.appendChild(header);
    card.appendChild(sel);
    container.appendChild(card);
  });
}

function getBeatSettingsState() {
  return {
    key: document.getElementById('beat-key-select').value,
    tracks: activeBeatTracks.map(function(t) {
      return { type: t.type, on: t.on, style: t.style, vol: t.vol };
    })
  };
}

function applyBeatSettingsState(cfg) {
  if (!cfg) return;
  if (cfg.key) document.getElementById('beat-key-select').value = cfg.key;
  activeBeatTracks = [];
  if (Array.isArray(cfg.tracks)) {
    cfg.tracks.forEach(function(t) {
      addBeatTrack(t.type, t.style, t.vol, t.on);
    });
  } else {
    ['drums', 'bass', 'guitar', 'piano'].forEach(function(tr) {
      if (cfg[tr] && cfg[tr].on) {
        addBeatTrack(tr, cfg[tr].style, cfg[tr].vol, true);
      }
    });
  }
  renderBeatTracks();
}

function toggleBeatEngine() {
  var btn = document.getElementById('beat-play-btn');
  if (isBeatRunning) {
    clearInterval(beatSchedulerTimer);
    isBeatRunning = false;
    btn.innerText = "▶ Start Beat";
    btn.className = "btn play";
  } else {
    ensureBeatAudioCtx();
    isBeatRunning = true;
    beatCurrentStep = 0;
    beatNextNoteTime = audioCtx.currentTime + 0.05;
    btn.innerText = "⏹ Stop Beat";
    btn.className = "btn stop";
    beatSchedulerTimer = setInterval(scheduleBeatLookahead, 25);
  }
}

function scheduleBeatLookahead() {
  if (!isBeatRunning) return;
  var bpm = parseFloat(document.getElementById('metro-bpm').value) || 120;
  var totalSteps = 16;
  for (var i = 0; i < activeBeatTracks.length; i++) {
    var t = activeBeatTracks[i];
    if (t.on && t.type === 'drums' && DRUM_PATTERNS[t.style]) {
      totalSteps = DRUM_PATTERNS[t.style].steps;
      break;
    }
  }
  var stepDuration = (totalSteps === 12) ? (60 / bpm / 3) : (60 / bpm / 4);

  while (beatNextNoteTime < audioCtx.currentTime + 0.1) {
    triggerBeatStep(beatCurrentStep, beatNextNoteTime, stepDuration);
    beatNextNoteTime += stepDuration;
    beatCurrentStep = (beatCurrentStep + 1) % totalSteps;
  }
}

function triggerBeatStep(step, time, stepDur) {
  var keyVal = document.getElementById('beat-key-select').value;
  var rootFreq = NOTE_FREQS[keyVal] || 220.0;
  var isMinor = keyVal.indexOf('m') !== -1;
  var melStep = step % 16;

  activeBeatTracks.forEach(function(tr) {
    if (!tr.on || tr.vol <= 0) return;
    var baseVol = tr.vol / 100;
    var velScale = [0, 0.38, 0.72, 1.0];

    if (tr.type === 'drums') {
      var dPat = DRUM_PATTERNS[tr.style] || DRUM_PATTERNS.rock;
      var dStep = step % dPat.steps;
      var kVel = dPat.kick[dStep];
      var sVel = dPat.snare[dStep];
      var hVel = dPat.hat[dStep];
      if (kVel) synthKick(time, baseVol * velScale[kVel]);
      if (sVel) synthSnare(time, baseVol * velScale[sVel], sVel === 1);
      if (hVel) synthHiHat(time, baseVol * velScale[hVel] * 0.65, hVel === 3);
    } else if (tr.type === 'bass') {
      var bArr = BASS_PATTERNS[tr.style] || BASS_PATTERNS['root-fifth'];
      var semi = bArr[melStep];
      if (semi !== null && semi !== undefined) {
        if (isMinor && semi === 4) semi = 3;
        if (isMinor && semi === 9) semi = 8;
        var accent = (melStep % 4 === 0) ? 1.0 : 0.82;
        synthBassNote(time, (rootFreq / 2) * Math.pow(2, semi / 12), baseVol * accent, stepDur * 1.9);
      }
    } else if (tr.type === 'guitar' || tr.type === 'piano') {
      var bank = (tr.type === 'guitar') ? GUITAR_PATTERNS : PIANO_PATTERNS;
      var pat = bank[tr.style];
      if (!pat) return;
      if (pat.mode === 'chord' && pat.steps[melStep]) {
        var cVel = velScale[pat.steps[melStep]] || 0.8;
        synthChord(time, rootFreq, isMinor, baseVol * cVel, tr.type, stepDur * (tr.type === 'guitar' ? 1.6 : 2.4), !!pat.jazz7);
      } else if (pat.mode === 'riff' && pat.notes[melStep] !== null && pat.notes[melStep] !== undefined) {
        var rSemi = pat.notes[melStep];
        if (isMinor && rSemi === 4) rSemi = 3;
        if (isMinor && rSemi === 16) rSemi = 15;
        var rAcc = (melStep % 4 === 0) ? 1.0 : 0.8;
        synthPluckNote(time, rootFreq * Math.pow(2, rSemi / 12), baseVol * rAcc, tr.type, stepDur * 1.9);
      }
    }
  });
}
function synthKick(time, vol) {
  var osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(125, time);
  osc.frequency.exponentialRampToValueAtTime(42, time + 0.09);
  osc.frequency.exponentialRampToValueAtTime(32, time + 0.24);
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(vol * 0.95, time + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.26);
  osc.connect(gain); gain.connect(getBeatOutputNode());
  osc.start(time); osc.stop(time + 0.27);
}

function synthSnare(time, vol, isGhost) {
  var bodyOsc = audioCtx.createOscillator(), bodyGain = audioCtx.createGain();
  bodyOsc.type = 'triangle';
  bodyOsc.frequency.setValueAtTime(isGhost ? 175 : 195, time);
  bodyOsc.frequency.exponentialRampToValueAtTime(115, time + 0.08);
  bodyGain.gain.setValueAtTime(vol * (isGhost ? 0.35 : 0.5), time);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
  bodyOsc.connect(bodyGain); bodyGain.connect(getBeatOutputNode());
  bodyOsc.start(time); bodyOsc.stop(time + 0.12);

  var dur = isGhost ? 0.09 : 0.17;
  var len = Math.floor(audioCtx.sampleRate * dur), buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate), d = buf.getChannelData(0);
  for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  var noise = audioCtx.createBufferSource(), bp = audioCtx.createBiquadFilter(), lp = audioCtx.createBiquadFilter(), gain = audioCtx.createGain();
  noise.buffer = buf;
  bp.type = 'bandpass'; bp.frequency.setValueAtTime(1800, time); bp.Q.setValueAtTime(0.9, time);
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(5200, time);
  gain.gain.setValueAtTime(vol * 0.52, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
  noise.connect(bp); bp.connect(lp); lp.connect(gain); gain.connect(getBeatOutputNode());
  noise.start(time); noise.stop(time + dur + 0.01);
}

function synthHiHat(time, vol, isOpenAccent) {
  var dur = isOpenAccent ? 0.11 : 0.045;
  var len = Math.floor(audioCtx.sampleRate * dur), buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate), d = buf.getChannelData(0);
  for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  var noise = audioCtx.createBufferSource(), bp = audioCtx.createBiquadFilter(), gain = audioCtx.createGain();
  noise.buffer = buf;
  bp.type = 'bandpass'; bp.frequency.setValueAtTime(7800, time); bp.Q.setValueAtTime(1.4, time);
  gain.gain.setValueAtTime(vol * 0.34, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
  noise.connect(bp); bp.connect(gain); gain.connect(getBeatOutputNode());
  noise.start(time); noise.stop(time + dur + 0.01);
}

function synthBassNote(time, freq, vol, dur) {
  var osc1 = audioCtx.createOscillator(), osc2 = audioCtx.createOscillator();
  var filter = audioCtx.createBiquadFilter(), gain = audioCtx.createGain();
  osc1.type = 'triangle'; osc1.frequency.setValueAtTime(freq, time);
  osc2.type = 'sine'; osc2.frequency.setValueAtTime(freq * 0.5, time);
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(520, time);
  filter.frequency.exponentialRampToValueAtTime(240, time + dur);
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(vol * 0.78, time + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
  osc1.connect(filter); osc2.connect(filter);
  filter.connect(gain); gain.connect(getBeatOutputNode());
  osc1.start(time); osc2.start(time);
  osc1.stop(time + dur + 0.02); osc2.stop(time + dur + 0.02);
}

function synthPluckNote(time, freq, vol, voiceType, dur) {
  var osc1 = audioCtx.createOscillator(), osc2 = audioCtx.createOscillator();
  var filter = audioCtx.createBiquadFilter(), gain = audioCtx.createGain();

  if (voiceType === 'guitar') {
    osc1.type = 'triangle'; osc1.frequency.setValueAtTime(freq, time);
    osc2.type = 'sawtooth'; osc2.frequency.setValueAtTime(freq * 1.002, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1650, time);
    filter.frequency.exponentialRampToValueAtTime(360, time + dur);
  } else {
    osc1.type = 'sine'; osc1.frequency.setValueAtTime(freq, time);
    osc2.type = 'triangle'; osc2.frequency.setValueAtTime(freq * 2, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1900, time);
    filter.frequency.exponentialRampToValueAtTime(480, time + dur);
  }

  var osc2Gain = audioCtx.createGain();
  osc2Gain.gain.setValueAtTime(voiceType === 'guitar' ? 0.35 : 0.18, time);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(vol * 0.28, time + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  osc1.connect(filter);
  osc2.connect(osc2Gain); osc2Gain.connect(filter);
  filter.connect(gain); gain.connect(getBeatOutputNode());
  osc1.start(time); osc2.start(time);
  osc1.stop(time + dur + 0.02); osc2.stop(time + dur + 0.02);
}

function synthChord(time, rootFreq, isMinor, vol, voiceType, dur, useJazz7) {
  var intervals = useJazz7
    ? [0, isMinor ? 3 : 4, 7, isMinor ? 10 : 11]
    : [0, isMinor ? 3 : 4, 7, 12];
  intervals.forEach(function(semi, idx) {
    var strumOffset = (voiceType === 'guitar') ? (idx * 0.015) : (idx * 0.004);
    synthPluckNote(time + strumOffset, rootFreq * Math.pow(2, semi / 12), vol * 0.52, voiceType, dur);
  });
}
function saveCurrentBeatPreset() {
  var presetName = prompt("Enter a name for this groove preset:");
  if (!presetName || !presetName.trim()) return;
  presetName = presetName.trim();
  savedBeatPresets[presetName] = getBeatSettingsState();
  localStorage.setItem('prompter_saved_beats', JSON.stringify(savedBeatPresets));
  refreshSavedBeatsDropdown(presetName);
}

function refreshSavedBeatsDropdown(selectedName) {
  var sel = document.getElementById('saved-beats-select');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- Load Saved Preset --</option>';
  Object.keys(savedBeatPresets).sort().forEach(function(name) {
    var opt = document.createElement('option');
    opt.value = name; opt.innerText = name;
    if (name === selectedName) opt.selected = true;
    sel.appendChild(opt);
  });
}

function loadSelectedBeatPreset() {
  var sel = document.getElementById('saved-beats-select');
  var name = sel ? sel.value : "";
  if (name && savedBeatPresets[name]) applyBeatSettingsState(savedBeatPresets[name]);
}

function deleteSelectedBeatPreset() {
  var sel = document.getElementById('saved-beats-select');
  var name = sel ? sel.value : "";
  if (name && savedBeatPresets[name] && confirm("Delete saved preset '" + name + "'?")) {
    delete savedBeatPresets[name];
    localStorage.setItem('prompter_saved_beats', JSON.stringify(savedBeatPresets));
    refreshSavedBeatsDropdown();
  }
}

function formatBeatDirectiveString(cfg) {
  var parts = ["Key:" + cfg.key];
  (cfg.tracks || []).forEach(function(tr) {
    if (tr.on) parts.push(tr.type.charAt(0).toUpperCase() + tr.type.slice(1) + ":" + tr.style + "@" + tr.vol);
  });
  return "{BeatStyle: " + parts.join(" | ") + "}";
}

function applyBeatToCurrentSong() {
  if (!activeSongName || !loadedSongsMap[activeSongName]) {
    alert("Select a song in the Songs tab first before applying a BeatStyle directive.");
    return;
  }
  var directiveLine = formatBeatDirectiveString(getBeatSettingsState());
  var lines = loadedSongsMap[activeSongName].split(/\r?\n/);
  var replaced = false;
  for (var i = 0; i < lines.length; i++) {
    if (lines[i].trim().toLowerCase().startsWith("{beatstyle:")) {
      lines[i] = directiveLine; replaced = true; break;
    }
  }
  if (!replaced) {
    var insertAt = 0;
    for (var j = 0; j < lines.length; j++) {
      if (lines[j].trim().toLowerCase().startsWith("{title:")) { insertAt = j + 1; break; }
    }
    lines.splice(insertAt, 0, directiveLine);
  }
  loadedSongsMap[activeSongName] = lines.join("\n");
  modifiedSongsStatus[activeSongName] = true;
  renderPlaylist(); saveAppStateToCache();
  alert("Saved to '" + activeSongName + "':\n" + directiveLine + "\n\nRemember to click 💾 on the song to write it to disk.");
}

function loadBeatFromSongLines(rawLines) {
  var directive = null;
  for (var i = 0; i < rawLines.length; i++) {
    if (rawLines[i].toLowerCase().startsWith("{beatstyle:")) {
      directive = rawLines[i].replace(/\{beatstyle:\s*/i, "").replace(/\}/, "").trim(); break;
    }
  }
  if (!directive) return;
  var cfg = { key: "Am", tracks: [] };
  directive.split("|").forEach(function(token) {
    var t = token.trim(), cIdx = t.indexOf(":");
    if (cIdx === -1) return;
    var k = t.substring(0, cIdx).trim().toLowerCase(), v = t.substring(cIdx + 1).trim();
    if (k === "key") {
      cfg.key = v;
    } else if (TRACK_CATALOG[k]) {
      var atSplit = v.split("@");
      var styleId = atSplit.shift().trim();
      var volStr = atSplit.shift();
      var volNum = (volStr && !isNaN(parseInt(volStr, 10))) ? parseInt(volStr, 10) : TRACK_CATALOG[k].defaultVol;
      cfg.tracks.push({ type: k, on: true, style: styleId, vol: volNum });
    }
  });
  applyBeatSettingsState(cfg);
}

async function exportBeatPresetsToFile() {
  var names = Object.keys(savedBeatPresets);
  if (names.length === 0) {
    alert("No saved presets to export yet. Click '💾 Save Preset' first.");
    return;
  }

  var jsonStr = JSON.stringify(savedBeatPresets, null, 2);
  try {
    if (window.showSaveFilePicker) {
      var handle = await window.showSaveFilePicker({
        suggestedName: "my-beat-presets.json",
        types: [{
          description: "Beat Presets JSON",
          accept: { "application/json": [".json"] }
        }]
      });
      var stream = await handle.createWritable();
      await stream.write(jsonStr);
      await stream.close();
      alert("Exported " + names.length + " beat preset(s) to '" + handle.name + "'.");
    } else {
      var blob = new Blob([jsonStr], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "my-beat-presets.json";
      a.click();
      URL.revokeObjectURL(url);
    }
  } catch (err) {
    if (err.name !== "AbortError") {
      alert("Error exporting beat presets: " + err.toString());
    }
  }
}

function importBeatPresetsFromFile(event) {
  if (!event || !event.target || !event.target.files || !event.target.files.length) return;
  var file = event.target.files.item(0);
  var reader = new FileReader();

  reader.onload = function(e) {
    try {
      var imported = JSON.parse(e.target.result);
      if (!imported || typeof imported !== "object" || Array.isArray(imported)) {
        alert("Invalid beat presets file format.");
        return;
      }

      var count = 0;
      var firstImportedName = null;
      Object.keys(imported).forEach(function(presetName) {
        savedBeatPresets[presetName] = imported[presetName];
        if (!firstImportedName) firstImportedName = presetName;
        count++;
      });

      if (count > 0) {
        localStorage.setItem("prompter_saved_beats", JSON.stringify(savedBeatPresets));
        refreshSavedBeatsDropdown(firstImportedName);
        applyBeatSettingsState(savedBeatPresets[firstImportedName]);
        alert("Imported " + count + " beat preset(s) from '" + file.name + "'!");
      }
    } catch (err) {
      alert("Error reading presets file: " + err.toString());
    }
  };

  reader.readAsText(file);
  event.target.value = "";
}