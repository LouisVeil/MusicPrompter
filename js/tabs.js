var TAB_REGISTRY = {};
var tabBlockCounter = 1;
var activeTabPlayback = null;

var STRING_BASE_MIDI = "64,59,55,50,45,40".split(",").map(Number);
var STRING_NAMES = ["e", "B", "G", "D", "A", "E"];
var STRING_MAP = { "e": 0, "B": 1, "G": 2, "D": 3, "A": 4, "E": 5 };

function parseTabBlock(headerStr, rawBodyLines) {
  var title = "Guitar Tab";
  var speedMult = 1.0;
  var localTempo = null;
  var localStyle = "";

  if (headerStr) {
    headerStr.split("|").forEach(function(part) {
      var p = part.trim();
      if (/^speed\s*:/i.test(p)) {
        speedMult = parseFloat(p.split(":").pop()) || 1.0;
      } else if (/^tempo\s*:/i.test(p)) {
        localTempo = parseFloat(p.split(":").pop()) || null;
      } else if (/^style\s*:/i.test(p)) {
        localStyle = p.split(":").pop().trim().toLowerCase();
      } else if (p.length > 0) {
        title = p;
      }
    });
  }

  var strLines = ["", "", "", "", "", ""];
  var assigned = 0;
  rawBodyLines.forEach(function(ln) {
    var m = ln.trim().match(/^([eBGDAE])\s*\|(.*)$/);
    if (m) {
      m.shift();
      var sChar = m.shift();
      var content = m.shift();
      var idx = (sChar === "e") ? 0 : (sChar === "E" ? 5 : STRING_MAP[sChar]);
      strLines[idx] = content;
      assigned++;
    }
  });

  if (assigned === 0) {
    for (var i = 0; i < Math.min(6, rawBodyLines.length); i++) {
      strLines[i] = rawBodyLines.at(i).trim().replace(/^\|/, "");
    }
  }

  var maxLen = 0;
  strLines.forEach(function(s) { if (s.length > maxLen) maxLen = s.length; });

  var columns = [];
  var colIdx = 0;
  var stepInBar = 0;

  while (colIdx < maxLen) {
    var isBar = false;
    var stepWidth = 1;

    for (var s = 0; s < 6; s++) {
      var ch = strLines.at(s).charAt(colIdx) || "-";
      if (ch === "|") isBar = true;
      var rest = strLines.at(s).slice(colIdx);
      var tokMatch = rest.match(/^(\d{1,2}(?:[hp\/\\b]\d{1,2})*~?|\d{1,2}~)/);
      if (tokMatch) {
        var matched = tokMatch.shift();
        if (matched.length > stepWidth) stepWidth = matched.length;
      }
    }

    if (isBar) {
      columns.push({ isBar: true, chord: "", beatLabel: "|", isDownbeat: false, cells: ["|", "|", "|", "|", "|", "|"] });
      colIdx += 1;
      stepInBar = 0;
      continue;
    }

    var cells = [];
    for (var r = 0; r < 6; r++) {
      var slice = (strLines.at(r).slice(colIdx, colIdx + stepWidth) || "-").replace(/^-+$/, "-");
      cells.push(slice || "-");
    }

    var beatNum = Math.floor(stepInBar / 2) + 1;
    var isDown = (stepInBar % 2 === 0);
    var beatLbl = isDown ? String(beatNum) : "&";

    columns.push({ isBar: false, chord: "", beatLabel: beatLbl, isDownbeat: isDown, cells: cells });
    colIdx += stepWidth;
    stepInBar++;
  }

  return { title: title, speedMult: speedMult, tempo: localTempo, style: localStyle, columns: columns };
}

function parseTabPickLine(rawStr) {
  var title = "Fingerpick Pattern";
  var speedMult = 1.0;
  var localTempo = null;
  var localStyle = "";
  var patternPart = rawStr;

  if (rawStr.indexOf("|") !== -1) {
    var segments = rawStr.split("|");
    var firstSeg = segments.shift().trim();
    if (!/^[\(\[]?[eBGDAE]-/i.test(firstSeg) && !/^\[[^\]]+\]$/.test(firstSeg) && firstSeg !== ".") {
      title = firstSeg || title;
      while (segments.length > 0) {
        var peek = segments.at(0).trim();
        if (/^speed\s*:/i.test(peek)) {
          speedMult = parseFloat(segments.shift().split(":").pop()) || 1.0;
        } else if (/^tempo\s*:/i.test(peek)) {
          localTempo = parseFloat(segments.shift().split(":").pop()) || null;
        } else if (/^style\s*:/i.test(peek)) {
          localStyle = segments.shift().split(":").pop().trim().toLowerCase();
        } else {
          break;
        }
      }
      patternPart = segments.join(" | ");
    } else {
      patternPart = firstSeg + " | " + segments.join(" | ");
    }
  }

  var columns = [];
  var tokens = patternPart.trim().split(/\s+/);
  var pendingChord = "";
  var stepInBar = 0;

  tokens.forEach(function(tok) {
    if (!tok) return;

    var chordTagMatch = tok.match(/^\[([^\]]+)\]$/);
    if (chordTagMatch && !/^[eBGDAE]-/i.test(chordTagMatch.at(1))) {
      pendingChord = chordTagMatch.at(1).trim();
      return;
    }

    if (tok === "|") {
      columns.push({ isBar: true, chord: "", beatLabel: "|", isDownbeat: false, cells: ["|", "|", "|", "|", "|", "|"] });
      stepInBar = 0;
      return;
    }

    var cells = ["-", "-", "-", "-", "-", "-"];
    if (tok !== "." && tok !== "-") {
      var clean = tok.replace(/^[\(\[]|[\)\]]$/g, "");
      clean.split("+").forEach(function(noteTok) {
        var m = noteTok.match(/^([eBGDAE])-(.+)$/);
        if (m) {
          m.shift();
          var sChar = m.shift();
          var fretExpr = m.shift();
          var idx = (sChar === "e") ? 0 : (sChar === "E" ? 5 : STRING_MAP[sChar]);
          if (idx !== undefined) cells[idx] = fretExpr;
        }
      });
    }

    var beatNum = Math.floor(stepInBar / 2) + 1;
    var isDown = (stepInBar % 2 === 0);
    var beatLbl = isDown ? String(beatNum) : "&";

    columns.push({
      isBar: false,
      chord: pendingChord,
      beatLabel: beatLbl,
      isDownbeat: isDown,
      cells: cells
    });
    pendingChord = "";
    stepInBar++;
  });

  return { title: title, speedMult: speedMult, tempo: localTempo, style: localStyle, columns: columns };
}
function formatTabCellHTML(cellText) {
  if (!cellText || cellText === "-" || cellText === "|") return cellText || "-";
  return cellText.replace(/([hp\/\\b~])/g, '<span class="tab-tech">$1</span>');
}

function registerAndRenderTabHTML(parsedTab) {
  if (!parsedTab || !parsedTab.columns || parsedTab.columns.length === 0) return "";
  var tabId = "tab_box_" + (tabBlockCounter++);
  TAB_REGISTRY[tabId] = parsedTab;

  var globalAudioEl = document.getElementById('opt-tab-audio');
  var defaultAudioChecked = globalAudioEl ? globalAudioEl.checked : false;

  var headerHtml = '<div class="tab-viewer-header">' +
    '<span class="tab-viewer-title">🎸 ' + parsedTab.title + '</span>' +
    '<div class="tab-viewer-controls">' +
      '<button class="control-btn" id="' + tabId + '_play_btn" onclick="startTabPlayback(\'' + tabId + '\', true)">🔊 Play</button>' +
      '<button class="control-btn" id="' + tabId + '_scroll_btn" onclick="startTabPlayback(\'' + tabId + '\', false)">📜 Scroll</button>' +
      '<label style="font-size:11px; color:#bbb; display:flex; align-items:center; gap:3px; cursor:pointer;">' +
        '<input type="checkbox" id="' + tabId + '_sound"' + (defaultAudioChecked ? ' checked' : '') + '> 🔊 Sound' +
      '</label>' +
      '<label style="font-size:11px; color:#bbb; display:flex; align-items:center; gap:3px; cursor:pointer;">' +
        '<input type="checkbox" id="' + tabId + '_loop"> 🔁 Loop' +
      '</label>' +
    '</div>' +
  '</div>';

  var hasAnyChord = parsedTab.columns.some(function(col) { return col.chord && col.chord.length > 0; });
  var rowsHtml = "";

  if (hasAnyChord) {
    rowsHtml += '<tr class="tab-chord-row"><td class="tab-string-label"></td>';
    for (var chIdx = 0; chIdx < parsedTab.columns.length; chIdx++) {
      var cObj = parsedTab.columns.at(chIdx);
      var chHtml = "";
      if (cObj.chord) {
        var safeArg = cObj.chord.replace(/'/g, "\\'");
        chHtml = "<span class='clickable-chord' " +
                 "onmouseenter=\"scheduleChordHoverPopup('" + safeArg + "', this)\" " +
                 "onmouseleave=\"cancelChordHoverPopup()\" " +
                 "onclick=\"openSingleChordPopup('" + safeArg + "', event, this)\">" +
                 cObj.chord + "</span>";
      }
      rowsHtml += '<td data-tab-col="' + chIdx + '">' + chHtml + '</td>';
    }
    rowsHtml += '</tr>';
  }

  rowsHtml += '<tr class="tab-beat-row"><td class="tab-string-label"></td>';
  for (var bIdx = 0; bIdx < parsedTab.columns.length; bIdx++) {
    var bObj = parsedTab.columns.at(bIdx);
    var bCls = bObj.isDownbeat ? 'downbeat' : '';
    rowsHtml += '<td class="' + bCls + '" data-tab-col="' + bIdx + '">' + (bObj.beatLabel || '') + '</td>';
  }
  rowsHtml += '</tr>';

  for (var s = 0; s < 6; s++) {
    rowsHtml += '<tr><td class="tab-string-label">' + STRING_NAMES.at(s) + '|</td>';
    for (var c = 0; c < parsedTab.columns.length; c++) {
      var col = parsedTab.columns.at(c);
      var cls = col.isBar ? 'tab-step-cell bar-col' : 'tab-step-cell';
      rowsHtml += '<td class="' + cls + '" data-tab-col="' + c + '">' + formatTabCellHTML(col.cells.at(s)) + '</td>';
    }
    rowsHtml += '</tr>';
  }

  return '<div class="tab-viewer-box" id="' + tabId + '">' +
    headerHtml +
    '<div class="tab-scroll-viewport" id="' + tabId + '_viewport">' +
      '<div class="tab-playhead-line" id="' + tabId + '_playhead"></div>' +
      '<table class="tab-grid-table">' + rowsHtml + '</table>' +
    '</div>' +
  '</div>';
}

function stopActiveTabPlayback() {
  if (!activeTabPlayback) return;
  if (activeTabPlayback.rafId) cancelAnimationFrame(activeTabPlayback.rafId);
  var oldId = activeTabPlayback.tabId;
  var box = document.getElementById(oldId);
  if (box) {
    var viewport = document.getElementById(oldId + '_viewport');
    if (viewport) viewport.scrollLeft = 0;
    var ph = document.getElementById(oldId + '_playhead');
    var firstCell = box.querySelector('[data-tab-col="0"]');
    if (ph) {
      ph.style.display = 'block';
      ph.style.left = (firstCell ? (firstCell.offsetLeft + firstCell.offsetWidth * 0.5) : 26) + 'px';
    }
    box.querySelectorAll('.active-col').forEach(function(el) { el.classList.remove('active-col'); });
    var pBtn = document.getElementById(oldId + '_play_btn');
    var sBtn = document.getElementById(oldId + '_scroll_btn');
    if (pBtn) pBtn.innerText = '🔊 Play';
    if (sBtn) sBtn.innerText = '📜 Scroll';
  }
  activeTabPlayback = null;
}

function startTabPlayback(tabId, withAudio, onCompleteCallback) {
  var wasSame = (activeTabPlayback && activeTabPlayback.tabId === tabId && activeTabPlayback.withAudio === withAudio);
  stopActiveTabPlayback();
  if (wasSame) return;

  var tabData = TAB_REGISTRY[tabId];
  var box = document.getElementById(tabId);
  var viewport = document.getElementById(tabId + '_viewport');
  if (!tabData || !box || !viewport) return;

  if (withAudio && typeof ensureBeatAudioCtx === "function") ensureBeatAudioCtx();

  var playheadEl = document.getElementById(tabId + '_playhead');
  var playableCols = [];
  for (var i = 0; i < tabData.columns.length; i++) {
    if (!tabData.columns.at(i).isBar) {
      var sampleCell = box.querySelector('[data-tab-col="' + i + '"]');
      var centerX = sampleCell ? (sampleCell.offsetLeft + (sampleCell.offsetWidth * 0.5)) : (i * 22);
      playableCols.push({
        colIdx: i,
        centerX: centerX
      });
    }
  }
  if (playableCols.length === 0) return;

  var activeBtn = document.getElementById(tabId + (withAudio ? '_play_btn' : '_scroll_btn'));
  if (activeBtn) activeBtn.innerText = '⏹ Stop';

  viewport.scrollLeft = 0;
  if (playheadEl) {
    playheadEl.style.display = 'block';
    playheadEl.style.left = playableCols.at(0).centerX + 'px';
  }
  var lastHighlightedStep = -1;
  var elapsedSec = 0;
  var lastTs = performance.now();

  activeTabPlayback = {
    tabId: tabId,
    withAudio: withAudio,
    rafId: null
  };

  function tabFrame(now) {
    if (!activeTabPlayback || activeTabPlayback.tabId !== tabId) return;

    var dt = (now - lastTs) / 1000;
    lastTs = now;
    elapsedSec += dt;

    var resolvedTabBpm = tabData.tempo
      || (tabData.style && typeof currentSongStyleTempos !== "undefined" && currentSongStyleTempos[tabData.style])
      || (typeof currentSongGlobalTempo !== "undefined" && currentSongGlobalTempo)
      || parseFloat(document.getElementById('metro-bpm').value)
      || 120;
    var bpm = resolvedTabBpm;
    var stepSec = (60 / bpm / 2) / (tabData.speedMult || 1.0);
    var exactStepPos = elapsedSec / stepSec;
    var currentStep = Math.floor(exactStepPos);

    if (currentStep >= playableCols.length) {
      var loopChk = document.getElementById(tabId + '_loop');
      if (loopChk && loopChk.checked) {
        elapsedSec = 0;
        lastHighlightedStep = -1;
        viewport.scrollLeft = 0;
        if (playheadEl) playheadEl.style.left = playableCols.at(0).centerX + 'px';
        activeTabPlayback.rafId = requestAnimationFrame(tabFrame);
      } else {
        stopActiveTabPlayback();
        if (typeof onCompleteCallback === "function") onCompleteCallback();
      }
      return;
    }

    var curInfo = playableCols.at(currentStep);
    var nextInfo = (currentStep + 1 < playableCols.length) ? playableCols.at(currentStep + 1) : curInfo;
    var frac = exactStepPos - currentStep;
    var interpX = curInfo.centerX + ((nextInfo.centerX - curInfo.centerX) * frac);

    // Move the vertical playhead line directly across every note from Note 1 to the Last Note
    if (playheadEl) {
      playheadEl.style.left = interpX + 'px';
    }

    // Keep the playhead smoothly centered in the viewport during long horizontal riffs
    var targetScroll = interpX - (viewport.clientWidth * 0.35);
    viewport.scrollLeft = Math.max(0, targetScroll);

    if (currentStep !== lastHighlightedStep) {
      lastHighlightedStep = currentStep;
      box.querySelectorAll('.active-col').forEach(function(el) { el.classList.remove('active-col'); });
      box.querySelectorAll('[data-tab-col="' + curInfo.colIdx + '"]').forEach(function(el) {
        el.classList.add('active-col');
      });
      if (withAudio) {
        playTabColumnAudio(tabData.columns.at(curInfo.colIdx), stepSec);
      }
    }

    activeTabPlayback.rafId = requestAnimationFrame(tabFrame);
  }

  activeTabPlayback.rafId = requestAnimationFrame(tabFrame);
}

function playTabColumnAudio(colObj, durationSec) {
  if (!colObj || colObj.isBar) return;
  var ctx = (typeof ensureBeatAudioCtx === "function") ? ensureBeatAudioCtx() : null;
  if (!ctx) {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    ctx = audioCtx;
  }
  if (!ctx) return;
  if (ctx.state === "suspended") ctx.resume();

  var now = ctx.currentTime;
  var ringDur = Math.max(0.25, durationSec * 1.5);

  for (var s = 0; s < 6; s++) {
    var cell = colObj.cells.at(s);
    if (!cell || cell === "-") continue;

    // Case A: Standalone 2nd-column legato articulation (e.g. "h2", "p0", "/5", "\2", "b10")
    var soloArticMatch = cell.match(/^([hp\/\\b])(\d{1,2})/);
    if (soloArticMatch) {
      var artType = soloArticMatch.at(1);
      var destFret = parseInt(soloArticMatch.at(2), 10);
      if (isNaN(destFret)) continue;

      var destMidi = STRING_BASE_MIDI.at(s) + destFret;
      var destFreq = 440 * Math.pow(2, (destMidi - 69) / 12);
      var soloOsc = ctx.createOscillator();
      var soloGain = ctx.createGain();
      soloOsc.type = "triangle";

      if (artType === "/" || artType === "\\" || artType === "b") {
        var slideStartOffset = (artType === "\\") ? 2 : -2;
        var startSlideFreq = 440 * Math.pow(2, (destMidi + slideStartOffset - 69) / 12);
        soloOsc.frequency.setValueAtTime(startSlideFreq, now);
        soloOsc.frequency.exponentialRampToValueAtTime(destFreq, now + Math.min(0.12, durationSec * 0.6));
      } else {
        // Hammer-on or pull-off arrival: instant pitch snap, softer legato envelope
        soloOsc.frequency.setValueAtTime(destFreq, now);
      }

      soloGain.gain.setValueAtTime(0.001, now);
      soloGain.gain.linearRampToValueAtTime(0.11, now + 0.015);
      soloGain.gain.exponentialRampToValueAtTime(0.0008, now + ringDur);

      soloOsc.connect(soloGain);
      soloGain.connect(ctx.destination);
      soloOsc.start(now);
      soloOsc.stop(now + ringDur + 0.02);
      continue;
    }

    // Case B: Plucked starting fret (e.g. "0", "0h2", "3p0", "2/3", "5\2", "7b10")
    var fretMatch = cell.match(/^(\d{1,2})/);
    if (!fretMatch) continue;
    var fret = parseInt(fretMatch.at(1), 10);
    if (isNaN(fret)) continue;

    var midi = STRING_BASE_MIDI.at(s) + fret;
    var freq = 440 * Math.pow(2, (midi - 69) / 12);

    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now);

    // Check for inline 2nd pitch articulation inside the same column
    var techMatch = cell.match(/^(\d{1,2})([hp\/\\b])(\d{1,2})/);
    if (techMatch) {
      var tech = techMatch.at(2);
      var targetFret = parseInt(techMatch.at(3), 10);
      if (!isNaN(targetFret)) {
        var targetMidi = STRING_BASE_MIDI.at(s) + targetFret;
        var targetFreq = 440 * Math.pow(2, (targetMidi - 69) / 12);
        var switchTime = now + Math.min(0.14, durationSec * 0.45);

        if (tech === "h" || tech === "p") {
          // Distinct two-note step for hammer-on / pull-off
          osc.frequency.setValueAtTime(targetFreq, switchTime);
        } else {
          // Smooth continuous pitch glide for slide (/, \) or bend (b)
          osc.frequency.exponentialRampToValueAtTime(targetFreq, switchTime + Math.min(0.12, durationSec * 0.4));
        }
      }
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + ringDur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + ringDur + 0.02);
  }
}

function copyDirectivesPromptSpec() {
  var el = document.getElementById('directives-ai-prompt-spec');
  if (!el) return;
  navigator.clipboard.writeText(el.innerText).then(function() {
    var btn = document.getElementById('copy-ai-spec-btn');
    if (btn) {
      var orig = btn.innerText;
      btn.innerText = '✅ Copied AI Spec!';
      setTimeout(function() { btn.innerText = orig; }, 2000);
    }
  });
}

function openDirectivesHelpModal() {
  var bodyEl = document.getElementById('directives-help-body');
  if (!bodyEl) return;

  var specText =
    '=== MUSIC PROMPTER COMPLETE DIRECTIVE & AI SPECIFICATION ===\n' +
    'When asked to create or format a song file, search the web for accurate lyrics, chords, tempo (BPM), time signature, key, and riffs, and output ONLY a plain-text song sheet adhering strictly to every rule below:\n\n' +

    '1. PREAMBLE, SONG METADATA, TEMPO & SCROLL RULES (Must appear BEFORE the first {Para: ...} section)\n' +
    '   {Title: Exact Song Title}\n' +
    '   {Subtitle: Artist, Band, or Performance Subtitle}\n' +
    '   {Key: Musical Key, e.g. Am, G, Em}\n' +
    '   {Capo: Capo 2}  (optional; omit if Capo 0)\n' +
    '   {Tempo: 120}  (global song BPM used as the default tempo)\n' +
    '   {Tempo: 68 | Style: Verse}  (optional reusable style tempo applied to any section with Style: Verse)\n' +
    '   {Scroll: Smooth}  (optional global scroll mode: Smooth or Chord; defaults to toolbar setting)\n' +
    '   {Scroll: Chord | Style: Chorus}  (optional reusable style scroll mode applied to any section with Style: Chorus)\n' +
    '   {Beat: 4/4}  (time signature: e.g., 4/4, 3/4, 6/8; defaults to 4/4)\n' +
    '   {Strum: D - D U - U D U}  (any directive containing "strum" or "pick" is toggled by Show Strum Info)\n' +
    '   {Pick: Thumb-3-2-1}  (optional fingerpicking pattern note)\n' +
    '   {BeatStyle: Key:Am | Drums:rock@80 | Bass:root-fifth@75}  (optional backing beat engine preset)\n' +
    '   {ScrollSpeed: 0.25}  (optional manual scroll speed fallback when Auto-Scroll is unchecked)\n' +
    '   {Comment: Arrangement, feel, or stage performance note}\n' +
    '   {Empty}\n' +
    '   {Tutorial: Lesson Title | https://youtube.com...}  (or {Tutorial: } if none; multiple allowed)\n' +
    '   {Media: Spotify | spotify:search:Song%20Name%20Artist}  (or https://spotify.com... or local .mp4/.mp3; multiple allowed)\n' +
    '   {Empty}\n\n' +

    '2. LAYOUT, TYPOGRAPHY & CHORD DIAGRAM DIRECTIVES (Optional; place in preamble)\n' +
    '   {LyricsSize: 18}  (base lyric font size in pt; default 18)\n' +
    '   {ChordsSize: 14}  (base chord font size in pt; default 14)\n' +
    '   {LyricsChordsFont: Roboto Mono}  (monospace font family for chord-to-syllable alignment; default Roboto Mono)\n' +
    '   {ParaSplit: 20 80}  (left/right column width percentage split when paragraph names are displayed)\n' +
    '   {ChordPos: top}  (where song chord diagrams render: top, bottom, or none; default top)\n' +
    '   {ChordDef: D6/9, 2 0 0 2 0 0}  (or {Chord: Name, E A D G B e}; 6 fret values low-E to high-e, use x for muted string)\n\n' +

    '3. SECTIONS, LOCAL TEMPO/SCROLL OVERRIDES, LYRICS & SPACING (Starts with first {Para: ...})\n' +
    '   - Wrap every section with {Para: Intro}, {Para: Verse 1}, {Para: Pre-Chorus}, {Para: Chorus 1}, {Para: Bridge}, {Para: Solo}, {Para: Outro}, etc.\n' +
    '   - LOCAL & STYLE TEMPO/SCROLL OVERRIDES (Non-Sticky): Add | Tempo: 138, | Scroll: Chord (or Smooth), or | Style: Verse inside {Para: ...} (e.g., {Para: Chorus 1 | Tempo: 138 | Scroll: Chord} or {Para: V1 | Style: Verse}). Every new {Para: ...} automatically reverts to global defaults unless explicitly overridden.\n' +
    '   - Place chords inline immediately before the syllable where the chord changes: [Am]Hello [G]world\n' +
    '   - Chord-only lines (intros/breaks) are supported: [Am] [G] [F] [E]\n' +
    '   - Default chord duration is 1 full measure. Add {n} or {1/2} after a chord for exact measure counts: [C]{2} [G]{1/2} [Am]{1/2}\n' +
    '   - Use {Repeat: 2} at the end of a line or on its own line to repeat that line/progression N times.\n' +
    '   - Use {Merge} at the beginning of a line to append it onto the previous line when "Merge Lines" is checked (counts as 1 merged line with combined beats).\n' +
    '   - Use {Split} to insert a visual column/float clear break.\n' +
    '   - SPACING RULE: Both {Empty} AND a blank empty line count as intentional vertical spacing—do NOT insert extra blank lines unless spacing is desired.\n\n' +

    '4. GUITAR TABS & FINGERPICKING RIFFS ({TabPick: ...} & {Tab: ...})\n' +
    '   A) Compact Single-Line Fingerpicking & Lead Notation (PREFERRED):\n' +
    '      {TabPick: Riff Title | Tempo: 110 | Speed: 1.0 | [Chord] note note . note | [NextChord] ...}\n' +
    '      - Optional header sub-directives: Speed: x (note grid multiplier: 1.0 = 8th notes, 1.5 = triplets, 2.0 = 16th notes), Tempo: n (local BPM override for this riff only), or Style: Name.\n' +
    '      - CASE-SENSITIVE STRINGS: Only high e is lowercase (e); B, G, D, A, E MUST be UPPERCASE (e.g., B-10, G-9, D-7, A-2, E-0, e-12).\n' +
    '      - TOKEN SPACING (1 space-separated token = 1 beat-grid column): Always put spaces between every note, rest (.), and bar line (|) — e.g., B-8 . B-7 | (never B-8.).\n' +
    '      - Simultaneous pinch/chord notes (1 column): wrap in parentheses joined by + with no spaces inside (e.g., (A-3+B-1) or (E-0+G-0+B-0)).\n' +
    '      - Single-column grace articulations (1 pick + fast articulation in 1 column): h = hammer-on (e-0h2), p = pull-off (e-3p0), / = slide up (e-2/5), \\ = slide down (e-5\\2), b = bend (e-10b12), ~ = vibrato (B-15~).\n' +
    '      - Two-column rhythmic articulations (2 distinct beat subdivisions): write origin note in column 1 and legato target in column 2 (e.g., e-0 e-h2, e-3 e-p0, e-2 e-/5).\n' +
    '      - Inline chord markers: place [Chord] right before the column where the chord changes (renders on top chord row with hover/click diagram).\n' +
    '   B) Multi-Line 6-String ASCII Tab Block (Alternative):\n' +
    '      {Tab: Riff Title | Tempo: 110 | Speed: 1.0}\n' +
    '      e|-10-7-------10-7-------|\n' +
    '      B|------7----------7-----|\n' +
    '      G|--------7----------7---|\n' +
    '      D|-----------------------|\n' +
    '      A|-----------------------|\n' +
    '      E|-----------------------|\n' +
    '      {EndTab}\n\n' +

    '5. COMPLETE REFERENCE SONG TEMPLATE\n' +
    '{Title: A Horse with No Name}\n' +
    '{Subtitle: America}\n' +
    '{Key: Em}\n' +
    '{Tempo: 122}\n' +
    '{Tempo: 116 | Style: Solo}\n' +
    '{Scroll: Smooth | Style: Verse}\n' +
    '{Scroll: Chord | Style: Chorus}\n' +
    '{Beat: 4/4}\n' +
    '{Strum: D - D U - U D U}\n' +
    '{ChordDef: D6/9, 2 0 0 2 0 0}\n' +
    '{Empty}\n' +
    '{Tutorial: }\n' +
    '{Media: Spotify | spotify:search:A%20Horse%20with%20No%20Name%20America}\n' +
    '{Empty}\n' +
    '{Para: Intro}\n' +
    '{TabPick: Intro Rhythm & Bass Riff | Speed: 1.0 | [Em] E-0 . E-0 B-0 G-0 . G-0 B-0 | [D6/9] D-0 . D-0 G-2 B-0 . B-2 G-2}\n' +
    '[Em] [D6/9] {Repeat: 2}\n' +
    '{Para: Verse 1 | Style: Verse}\n' +
    'On the [Em]first part of the [D6/9]journey\n' +
    'I was [Em]looking at all the [D6/9]life\n' +
    '{Para: Guitar Solo | Style: Solo}\n' +
    '{TabPick: High-e Solo | Speed: 2.0 | [Em] e-0 . e-0h2 . e-2 . e-2 . e-2/3 . e-3 . e-3 . e-3/5 . | [D6/9] e-5\\2 . e-2 . e-2 . e-2/3 . e-3 . e-3 . e-3p0 . e-0 .}';

  bodyEl.innerHTML =
    '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:10px; flex-wrap:wrap;">' +
      '<span style="font-size:13px; color:#bbb;">Complete directive reference &amp; ready-to-paste AI song-generation spec:</span>' +
      '<button id="copy-ai-spec-btn" class="control-btn" style="background:#1e3a5f; border-color:#4fc3f7; color:#fff;" onclick="copyDirectivesPromptSpec()">📋 Copy AI Prompt Spec</button>' +
    '</div>' +
    '<pre id="directives-ai-prompt-spec" style="background:#121212; padding:12px; border-radius:4px; color:#ddd; overflow-x:auto; white-space:pre-wrap; line-height:1.45; font-size:12px;">' +
      specText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') +
    '</pre>';

  if (typeof openModal === "function") {
    openModal('directives-help-modal');
  } else {
    var m = document.getElementById('directives-help-modal');
    if (m) m.classList.add('open');
  }
}


