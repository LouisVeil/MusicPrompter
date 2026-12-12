var appElapsedSeconds = 0;
var lastFrameTimestamp = null;
var scrollStartTop = 0;
var manualScrollAccumulator = 0;
var currentSongGlobalTempo = null;
var currentSongStyleTempos = {};

function getSongLineElements() {
  var songZone = document.getElementById('stage-song');
  return songZone ? songZone.querySelectorAll('.line-container') : document.querySelectorAll('#prompter-stage .line-container');
}

function getReadCursorScreenY() {
  var viewport = document.getElementById('viewport');
  var cursorLine = document.getElementById('reading-cursor-line');
  if (cursorLine && cursorLine.style.display !== 'none') {
    return cursorLine.getBoundingClientRect().top;
  }
  return viewport ? (viewport.getBoundingClientRect().top + viewport.clientHeight * 0.30) : 200;
}

function snapFirstLineToCursorOnPlay() {
  var viewport = document.getElementById('viewport');
  var lines = getSongLineElements();
  var firstTab = document.querySelector('#stage-song .tab-viewer-box');
  var firstLine = lines.length > 0 ? lines.item(0) : document.getElementById('stage-song');
  if (!viewport || (!firstLine && !firstTab)) return;

  var readY = getReadCursorScreenY();
  var targetY;
  if (firstTab && (!firstLine || firstTab.getBoundingClientRect().top < firstLine.getBoundingClientRect().top)) {
    targetY = firstTab.getBoundingClientRect().top + 4;
  } else {
    targetY = firstLine.getBoundingClientRect().bottom + 2;
  }

  var delta = targetY - readY;
  if (delta > 0) {
    viewport.scrollTop += delta;
  }
}

function toggleScroll() {
  var btn = document.getElementById('play-btn');
  var viewport = document.getElementById('viewport');
  var syncBeatEl = document.getElementById('beat-auto-scroll-sync');
  var shouldSyncBeat = syncBeatEl ? syncBeatEl.checked : false;

  if (isScrolling) {
    cancelAnimationFrame(scrollInterval);
    if (typeof stopActiveTabPlayback === 'function') stopActiveTabPlayback();
    if (typeof clearActiveChordStepHighlights === 'function') clearActiveChordStepHighlights();
    btn.innerText = "▶ Play";
    btn.className = "btn play";
    isScrolling = false;
    lastFrameTimestamp = null;
    if (shouldSyncBeat && typeof isBeatRunning !== 'undefined' && isBeatRunning) {
      toggleBeatEngine();
    }
  } else {
    var isAuto = document.getElementById('auto-speed-toggle') && document.getElementById('auto-speed-toggle').checked;

    if (viewport.scrollTop < 10) {
      appElapsedSeconds = 0;
      snapFirstLineToCursorOnPlay();
      if (isAuto && activeSongName && loadedSongsMap[activeSongName]) {
        var stats = analyzeSongBeatsAndLines(loadedSongsMap[activeSongName]);
        document.getElementById('scroll-speed').value = calculateAutoScrollSpeed(stats);
      }
    } else {
      syncCursorToViewport();
    }

    scrollStartTop = viewport.scrollTop;
    manualScrollAccumulator = viewport.scrollTop;
    var startElapsed = appElapsedSeconds;
    var pausedTabSec = 0;
    var triggeredTabIds = {};
    lastFrameTimestamp = performance.now();

    bindLineClickHandlers();
    updateAppCursorPosition();

    function animationStep(now) {
      if (!isScrolling) return;
      var deltaSec = (now - lastFrameTimestamp) / 1000;
      lastFrameTimestamp = now;
      appElapsedSeconds += deltaSec;

      if (typeof activeTabPlayback !== 'undefined' && activeTabPlayback !== null) {
        pausedTabSec += deltaSec;
        scrollInterval = requestAnimationFrame(animationStep);
        return;
      }

      var readY = getReadCursorScreenY();
      var tabBoxes = document.querySelectorAll('#stage-song .tab-viewer-box');
      for (var t = 0; t < tabBoxes.length; t++) {
        var tb = tabBoxes.item(t);
        if (triggeredTabIds[tb.id]) continue;
        var tbRect = tb.getBoundingClientRect();
        if (tbRect.top <= readY + 6 && tbRect.bottom >= readY) {
          triggeredTabIds[tb.id] = true;
          if (typeof startTabPlayback === 'function') {
            var soundChk = document.getElementById(tb.id + '_sound');
            var globalTabAudio = document.getElementById('opt-tab-audio');
            var playWithSound = soundChk ? soundChk.checked : (globalTabAudio ? globalTabAudio.checked : false);
            var finishedTabEl = tb;
            startTabPlayback(tb.id, playWithSound, function() {
              var jumpPx = finishedTabEl ? (finishedTabEl.offsetHeight + 8) : 0;
              viewport.scrollTop += jumpPx;
              scrollStartTop += jumpPx;
            });
          }
          scrollInterval = requestAnimationFrame(animationStep);
          return;
        }
      }

      var baseSpeed = parseFloat(document.getElementById('scroll-speed').value) || 0.2;
      var songTimelineSec = appElapsedSeconds - pausedTabSec;
      var activeSec = appElapsedSeconds - startElapsed - pausedTabSec;

      if (activeSongName && loadedSongsMap[activeSongName] && typeof buildChordStepTimeline === 'function') {
        var csTimeline = buildChordStepTimeline(loadedSongsMap[activeSongName]);
        if (applyChordStepFrame(csTimeline, songTimelineSec, viewport)) {
          scrollInterval = requestAnimationFrame(animationStep);
          return;
        }
      }

      if (activeSongName && loadedSongsMap[activeSongName]) {
        var curStats = analyzeSongBeatsAndLines(loadedSongsMap[activeSongName]);
        var lineEls = getSongLineElements();
        var lineBpms = curStats.lineBpmList || [];
        var globalBpm = curStats.globalTempo || 90;
        var activeLineIdx = 0;

        if (isAuto) {
          var secMilestones = getExactLineSecondMilestones(curStats, lineEls.length);
          for (var mIdx = 0; mIdx < secMilestones.length; mIdx++) {
            if (activeSec < secMilestones.at(mIdx)) {
              activeLineIdx = mIdx;
              break;
            }
            activeLineIdx = mIdx;
          }
        } else if (lineEls.length > 0) {
          for (var vIdx = 0; vIdx < lineEls.length; vIdx++) {
            var lRect = lineEls.item(vIdx).getBoundingClientRect();
            if (lRect.top <= readY + 4) {
              activeLineIdx = vIdx;
            } else {
              break;
            }
          }
        }

        var activeLineBpm = lineBpms.at(activeLineIdx) || globalBpm;

        var bpmInput = document.getElementById('metro-bpm');
        if (bpmInput && Math.round(parseFloat(bpmInput.value)) !== Math.round(activeLineBpm)) {
          bpmInput.value = Math.round(activeLineBpm);
          bpmInput.style.background = '#ffb74d';
          bpmInput.style.color = '#111';
          setTimeout(function() {
            bpmInput.style.background = '';
            bpmInput.style.color = '';
          }, 450);
          if (typeof updateMetronomeTempo === 'function') updateMetronomeTempo();
        }

        var tempoRatio = globalBpm > 0 ? (activeLineBpm / globalBpm) : 1.0;
        if (isAuto) {
          viewport.scrollTop += (deltaSec * 60 * baseSpeed * tempoRatio);
        } else {
          if (Math.abs(viewport.scrollTop - manualScrollAccumulator) > 4) {
            manualScrollAccumulator = viewport.scrollTop;
          }
          manualScrollAccumulator += (deltaSec * 60 * baseSpeed * tempoRatio);
          if (Math.abs(viewport.scrollTop - manualScrollAccumulator) >= 1) {
            viewport.scrollTop = manualScrollAccumulator;
          }
        }
      } else {
        var targetScrollTop = scrollStartTop + (activeSec * 60 * baseSpeed);
        if (Math.abs(viewport.scrollTop - targetScrollTop) >= 1) {
          viewport.scrollTop = targetScrollTop;
        }
      }


      updateAppCursorPosition(activeSec);
      scrollInterval = requestAnimationFrame(animationStep);
    }

    scrollInterval = requestAnimationFrame(animationStep);

    btn.innerText = "❚❚ Pause";
    btn.className = "btn stop";
    isScrolling = true;
    if (shouldSyncBeat && typeof isBeatRunning !== 'undefined' && !isBeatRunning) {
      toggleBeatEngine();
    }
  }
}
function getExactLineSecondMilestones(stats, lineCount) {
  var milestones = [];
  var lineSecs = stats.lineSecondList || [];
  var fallbackBpm = stats.globalTempo || parseFloat(document.getElementById('metro-bpm').value) || 90;
  var fallbackSec = ((stats.beatsPerMeasure || 4) / fallbackBpm) * 60;
  var running = 0;

  for (var i = 0; i < lineCount; i++) {
    var s = (i < lineSecs.length) ? lineSecs.at(i) : fallbackSec;
    running += s;
    milestones.push(running);
  }
  return milestones;
}

function updateAppCursorPosition(lyricElapsedOverride) {
  var showCursorEl = document.getElementById('opt-show-cursor');
  if (showCursorEl && !showCursorEl.checked) return;

  var lineEls = getSongLineElements();
  if (!lineEls.length) return;

  var targetIndex = 0;
  var isAuto = document.getElementById('auto-speed-toggle') && document.getElementById('auto-speed-toggle').checked;

  if (isAuto && activeSongName && loadedSongsMap[activeSongName]) {
    var stats = analyzeSongBeatsAndLines(loadedSongsMap[activeSongName]);
    var activeSec = (lyricElapsedOverride !== undefined) ? lyricElapsedOverride : appElapsedSeconds;

    if (stats.lyricBeats > 0) {
      var milestones = getExactLineSecondMilestones(stats, lineEls.length);
      targetIndex = lineEls.length - 1;
      for (var i = 0; i < milestones.length; i++) {
        if (activeSec < milestones.at(i)) {
          targetIndex = i;
          break;
        }
      }
    }
  } else {
    var readY = getReadCursorScreenY();
    var closestDist = Infinity;
    lineEls.forEach(function(el, idx) {
      var rect = el.getBoundingClientRect();
      var dist = Math.abs((rect.bottom + 2) - readY);
      if (dist < closestDist) {
        closestDist = dist;
        targetIndex = idx;
      }
    });
  }

  lineEls.forEach(function(el, idx) {
    if (idx === targetIndex) {
      el.classList.add('app-active-line');
    } else {
      el.classList.remove('app-active-line');
    }
  });
}

function bindLineClickHandlers() {
  var lineEls = getSongLineElements();
  lineEls.forEach(function(el, idx) {
    if (el.dataset.cursorBound) return;
    el.dataset.cursorBound = "true";
    el.addEventListener('click', function() {
      jumpCursorToLine(idx);
    });
  });
}

function jumpCursorToLine(lineIdx) {
  var lineEls = getSongLineElements();
  var targetEl = lineEls.item(lineIdx);
  if (!targetEl) return;

  if (activeSongName && loadedSongsMap[activeSongName]) {
    var csToggle = document.getElementById('chord-step-toggle');
    if (csToggle && csToggle.checked && typeof getChordStepStartSecForLine === 'function') {
      appElapsedSeconds = getChordStepStartSecForLine(loadedSongsMap[activeSongName], lineIdx);
    } else {
      var stats = analyzeSongBeatsAndLines(loadedSongsMap[activeSongName]);
      var milestones = getExactLineSecondMilestones(stats, lineEls.length);
      appElapsedSeconds = lineIdx === 0 ? 0 : milestones.at(lineIdx - 1);
    }
  }

  var viewport = document.getElementById('viewport');
  var readY = getReadCursorScreenY();
  var lineBottomTarget = targetEl.getBoundingClientRect().bottom + 2;

  viewport.scrollTop += (lineBottomTarget - readY);
  scrollStartTop = viewport.scrollTop;
  manualScrollAccumulator = viewport.scrollTop;
  lastFrameTimestamp = performance.now();

  updateAppCursorPosition(appElapsedSeconds);
}

function syncCursorToViewport() {
  var lineEls = getSongLineElements();
  if (!lineEls.length) return;

  var readY = getReadCursorScreenY();
  var closestIdx = 0;
  var closestDist = Infinity;
  lineEls.forEach(function(el, idx) {
    var rect = el.getBoundingClientRect();
    var dist = Math.abs((rect.bottom + 2) - readY);
    if (dist < closestDist) {
      closestDist = dist;
      closestIdx = idx;
    }
  });

  if (activeSongName && loadedSongsMap[activeSongName]) {
    var csToggleSync = document.getElementById('chord-step-toggle');
    if (csToggleSync && csToggleSync.checked && typeof getChordStepStartSecForLine === 'function') {
      appElapsedSeconds = getChordStepStartSecForLine(loadedSongsMap[activeSongName], closestIdx);
    } else {
      var stats = analyzeSongBeatsAndLines(loadedSongsMap[activeSongName]);
      var milestones = getExactLineSecondMilestones(stats, lineEls.length);
      appElapsedSeconds = closestIdx === 0 ? 0 : milestones.at(closestIdx - 1);
    }
  }

  var viewport = document.getElementById('viewport');
  if (viewport) {
    scrollStartTop = viewport.scrollTop;
    manualScrollAccumulator = viewport.scrollTop;
  }
  lastFrameTimestamp = performance.now();

  updateAppCursorPosition(appElapsedSeconds);
}

function updateReadingCursorSettings() {
  var showEl = document.getElementById('opt-show-cursor');
  var posEl = document.getElementById('opt-cursor-pos');
  var labelEl = document.getElementById('cursor-pos-label');
  var cursorLine = document.getElementById('reading-cursor-line');

  var isVisible = showEl ? showEl.checked : true;
  var pct = posEl ? posEl.value : 30;

  if (labelEl) labelEl.innerText = pct + "%";
  if (cursorLine) {
    cursorLine.style.display = isVisible ? "block" : "none";
    cursorLine.style.top = pct + "%";
  }

  if (!isVisible) {
    document.querySelectorAll('.app-active-line').forEach(function(el) {
      el.classList.remove('app-active-line');
    });
  } else {
    updateAppCursorPosition();
  }
}
function analyzeSongBeatsAndLines(rawText) {
  var lines = rawText.split(/\r?\n/).map(function(ln) { return ln.trim(); });

  var chordIdx = 1;
  var beatIdx = 2;
  var numIdx = 0;
  var denIdx = 1;

  // 1. Detect {Beat: num/den} time signature, global {Tempo: n}, and {Tempo: n | Style: Name}
  var beatsPerMeasure = 4;
  var globalTempo = null;
  var styleTempos = {};

  for (var b = 0; b < lines.length; b++) {
    var lowerHdr = lines.at(b).toLowerCase();
    if (lowerHdr.startsWith("{beat:")) {
      var beatVal = lines.at(b).replace(/\{beat:\s*/i, "").replace(/\}/, "").trim();
      var slashParts = beatVal.split("/");
      var topNum = parseFloat(slashParts.at(numIdx));
      if (!isNaN(topNum) && topNum > 0) {
        beatsPerMeasure = topNum;
      }
    } else if (lowerHdr.startsWith("{tempo:")) {
      var tempoInner = lines.at(b).substring(7).replace(/\}$/, "").trim();
      var tParts = tempoInner.split("|");
      var bpmVal = parseFloat(tParts.at(0).trim());
      var styleName = "";
      for (var tp = 1; tp < tParts.length; tp++) {
        var seg = tParts.at(tp).trim();
        if (/^style\s*:/i.test(seg)) {
          styleName = seg.split(":").pop().trim().toLowerCase();
        }
      }
      if (!isNaN(bpmVal) && bpmVal > 0) {
        if (styleName) {
          styleTempos[styleName] = bpmVal;
        } else if (globalTempo === null) {
          globalTempo = bpmVal;
        }
      }
    }
  }

  var fallbackBpm = globalTempo || parseFloat(document.getElementById('metro-bpm').value) || 90;
  currentSongGlobalTempo = fallbackBpm;
  currentSongStyleTempos = styleTempos;

  // 2. Handle {Merge} lines based on the Display Settings checkbox
  var mergeLinesEl = document.getElementById('opt-merge-lines');
  var shouldMergeLines = mergeLinesEl ? mergeLinesEl.checked : true;
  var mergedLines = [];

  for (var i = 0; i < lines.length; i++) {
    var cur = lines.at(i);
    if (cur.toLowerCase().startsWith("{merge}")) {
      var textAfterTag = cur.substring(7).trim();
      if (shouldMergeLines && mergedLines.length > 0) {
        mergedLines[mergedLines.length - 1] += " " + textAfterTag;
      } else {
        mergedLines.push(textAfterTag);
      }
      continue;
    }
    mergedLines.push(cur);
  }

  var totalLyricBeats = 0;
  var totalTabBeats = 0;
  var totalContentLines = 0;
  var lastLineBeats = 0;
  var lastLineBpm = fallbackBpm;
  var activeSectionBpm = fallbackBpm;
  var lineBeatList = [];
  var lineSecondList = [];
  var lineBpmList = [];
  var inTabBlock = false;
  var currentTabCols = 0;

  mergedLines.forEach(function(ln) {
    if (!ln) return;

    var lowerLn = ln.toLowerCase();

    // Non-sticky {Para: Name | Tempo: n | Style: Type} — resets to globalTempo unless overridden
    if (lowerLn.startsWith("{para:")) {
      var paraInner = ln.substring(6).replace(/\}$/, "").trim();
      var pSegments = paraInner.split("|");
      var resolvedParaBpm = fallbackBpm;
      for (var ps = 1; ps < pSegments.length; ps++) {
        var pSub = pSegments.at(ps).trim();
        if (/^tempo\s*:/i.test(pSub)) {
          var overrideBpm = parseFloat(pSub.split(":").pop());
          if (!isNaN(overrideBpm) && overrideBpm > 0) resolvedParaBpm = overrideBpm;
        } else if (/^style\s*:/i.test(pSub)) {
          var sKey = pSub.split(":").pop().trim().toLowerCase();
          if (styleTempos[sKey]) resolvedParaBpm = styleTempos[sKey];
        }
      }
      activeSectionBpm = resolvedParaBpm;
      return;
    }

    if (lowerLn.startsWith("{tab:") || lowerLn === "{tab}") {
      inTabBlock = true;
      currentTabCols = 0;
      return;
    }
    if (lowerLn === "{endtab}") {
      inTabBlock = false;
      var tabBeats = Math.max(beatsPerMeasure, (currentTabCols || 8) * 0.5);
      totalTabBeats += tabBeats;
      return;
    }
    if (inTabBlock) {
      if (currentTabCols === 0 && ln.indexOf("|") !== -1) {
        var stripped = ln.replace(/^[eBGDAE]\s*\|/i, "").replace(/\|/g, "");
        currentTabCols = stripped.length;
      }
      return;
    }
    if (lowerLn.startsWith("{tabpick:")) {
      var pickParts = ln.split("|");
      var tokens = pickParts.slice(1).join(" ").trim().split(/\s+/).filter(function(t) { return t && t !== "|" && !/^\[[^\]]+\]$/.test(t) && !/^(speed|tempo|style)\s*:/i.test(t); });
      var pickBeats = Math.max(beatsPerMeasure, (tokens.length || 8) * 0.5);
      totalTabBeats += pickBeats;
      return;
    }

    var standaloneRepeatMatch = ln.match(/^\{repeat\s*:\s*(\d+)\s*\}$/i);
    if (standaloneRepeatMatch) {
      var repCount = parseInt(standaloneRepeatMatch.at(chordIdx), 10) || 1;
      if (repCount > 1 && lastLineBeats > 0) {
        var extraBeats = lastLineBeats * (repCount - 1);
        totalLyricBeats += extraBeats;
        totalContentLines += (repCount - 1);
        if (lineBeatList.length > 0) {
          lineBeatList[lineBeatList.length - 1] += extraBeats;
          lineSecondList[lineSecondList.length - 1] += (extraBeats / lastLineBpm) * 60;
        }
      }
      return;
    }

    if (ln.startsWith("{") && ln.endsWith("}")) return;

    var lineMultiplier = 1;
    var inlineRepeatMatch = ln.match(/\{repeat\s*:\s*(\d+)\s*\}/i) || ln.match(/\[x(\d+)\]/i);
    if (inlineRepeatMatch) {
      lineMultiplier = parseInt(inlineRepeatMatch.at(chordIdx), 10) || 1;
    }

    var reg = /\[([^\]]+)\](?:\s*\{([^}:]*)\})?/g;
    var m;
    var lineMeasureUnits = 0;

    while ((m = reg.exec(ln)) !== null) {
      var chordLabel = m.at(chordIdx).trim();
      if (/^x\d+$/i.test(chordLabel)) continue;

      var beatStr = (m.at(beatIdx) || "").trim();
      var measureFactor = 1;

      if (beatStr.indexOf("/") !== -1) {
        var parts = beatStr.split("/");
        var num = parseFloat(parts.at(numIdx));
        var den = parseFloat(parts.at(denIdx));
        if (!isNaN(num) && !isNaN(den) && den !== 0) {
          measureFactor = num / den;
        }
      } else if (beatStr !== "") {
        var parsed = parseFloat(beatStr);
        if (!isNaN(parsed)) {
          measureFactor = parsed;
        }
      }

      lineMeasureUnits += measureFactor;
    }

    var singlePassBeats = (lineMeasureUnits > 0 ? lineMeasureUnits : 1) * beatsPerMeasure;
    var totalThisLine = singlePassBeats * lineMultiplier;

    totalLyricBeats += totalThisLine;
    totalContentLines += lineMultiplier;
    lastLineBeats = singlePassBeats;
    lastLineBpm = activeSectionBpm;

    lineBeatList.push(totalThisLine);
    lineSecondList.push((totalThisLine / activeSectionBpm) * 60);
    lineBpmList.push(activeSectionBpm);
  });

  var beatsPerLine = totalContentLines > 0
    ? (totalLyricBeats / totalContentLines).toFixed(2)
    : "0.00";

  return {
    beats: totalLyricBeats + totalTabBeats,
    lyricBeats: totalLyricBeats,
    tabBeats: totalTabBeats,
    lines: totalContentLines,
    beatsPerLine: beatsPerLine,
    beatsPerMeasure: beatsPerMeasure,
    globalTempo: fallbackBpm,
    styleTempos: styleTempos,
    lineBeatList: lineBeatList,
    lineSecondList: lineSecondList,
    lineBpmList: lineBpmList
  };
}
function getManualSongScrollSpeed(rawText) {
  var foundScrollSpeed = 0.2;
  var firstMatchIdx = 0;
  var lines = rawText.split(/\r?\n/).map(function(ln) { return ln.trim(); });

  lines.forEach(function(ln) {
    if (ln.toLowerCase().startsWith("{scrollspeed:")) {
      var rawSpeedVal = ln.replace(/\{scrollspeed:\s*/i, "").replace(/\}/, "").trim();
      var floatMatch = rawSpeedVal.match(/[\d.]+/);
      if (floatMatch) {
        var extractedSpeed = parseFloat(floatMatch.at(firstMatchIdx));
        if (!isNaN(extractedSpeed)) foundScrollSpeed = extractedSpeed;
      }
    }
  });

  return foundScrollSpeed;
}

function calculateAutoScrollSpeed(stats) {
  var bpm = stats.globalTempo || parseFloat(document.getElementById('metro-bpm').value) || 90;
  var lyricBeats = (stats.lyricBeats !== undefined && stats.lyricBeats > 0) ? stats.lyricBeats : stats.beats;
  if (lyricBeats <= 0 || bpm <= 0) return 0.2;

  var totalSeconds = (lyricBeats / bpm) * 60;
  var lineEls = getSongLineElements();

  var scrollablePixels = 0;
  if (lineEls.length >= 2) {
    var firstRect = lineEls.item(0).getBoundingClientRect();
    var lastRect = lineEls.item(lineEls.length - 1).getBoundingClientRect();
    scrollablePixels = Math.max(0, (lastRect.bottom + 2) - (firstRect.bottom + 2));

    var songTabs = document.querySelectorAll('#stage-song .tab-viewer-box');
    songTabs.forEach(function(tb) {
      var tbR = tb.getBoundingClientRect();
      if (tbR.top >= firstRect.top && tbR.bottom <= lastRect.bottom) {
        scrollablePixels = Math.max(0, scrollablePixels - tbR.height);
      }
    });
  } else {
    var songZone = document.getElementById('stage-song');
    scrollablePixels = songZone ? songZone.scrollHeight : 300;
  }

  var pixelsPerFrame = scrollablePixels / (totalSeconds * 60);
  return Math.max(0.05, Math.round(pixelsPerFrame * 1000) / 1000);
}

function toggleAutoSpeedState() {
  var isChecked = document.getElementById('auto-speed-toggle').checked;
  var existingBanner = document.getElementById('auto-scroll-stats');
  if (existingBanner) existingBanner.remove();

  var speedInput = document.getElementById('scroll-speed');

  if (!isChecked) {
    if (activeSongName && loadedSongsMap[activeSongName]) {
      speedInput.value = getManualSongScrollSpeed(loadedSongsMap[activeSongName]);
    } else {
      speedInput.value = 0.2;
    }
    return;
  }

  if (!activeSongName || !loadedSongsMap[activeSongName]) {
    alert("Select a song first to calculate Auto Scroll stats.");
    document.getElementById('auto-speed-toggle').checked = false;
    return;
  }

  var stats = analyzeSongBeatsAndLines(loadedSongsMap[activeSongName]);
  var banner = document.createElement('div');
  banner.id = 'auto-scroll-stats';
  banner.style.textAlign = 'center';
  banner.style.fontSize = '13px';
  banner.style.color = '#ffb74d';
  banner.style.background = 'rgba(255, 183, 77, 0.1)';
  banner.style.border = '1px solid rgba(255, 183, 77, 0.3)';
  banner.style.borderRadius = '4px';
  banner.style.padding = '6px 12px';
  banner.style.margin = '0 auto 14px auto';
  banner.style.maxWidth = '640px';
  banner.innerText =
    "⚡ Auto Calc (" + stats.beatsPerMeasure + "/4) — " +
    "Lyric Beats: " + stats.lyricBeats +
    " | Tab Beats: " + stats.tabBeats +
    " | Lines: " + stats.lines +
    " | Beats/Line: " + stats.beatsPerLine;

  var infoZone = document.getElementById('stage-info');
  var stage = document.getElementById('prompter-stage');
  if (infoZone) {
    infoZone.insertBefore(banner, infoZone.firstChild);
  } else if (stage) {
    stage.insertBefore(banner, stage.firstChild);
  }

  speedInput.value = calculateAutoScrollSpeed(stats);
}

function toggleMetronome() {
  var btn = document.getElementById('metro-btn');
  if (isMetroRunning) {
    clearInterval(metroInterval);
    isMetroRunning = false;
    btn.innerText = "⏱️ Start";
    btn.style.background = "#222";
    document.getElementById('metro-visual').style.background = "#333";
  } else {
    isMetroRunning = true;
    btn.innerText = "⏱️ Stop";
    btn.style.background = "#cc1111";
    metroBeatCounter = 0;
    runMetronomeTickerLoop();
  }
}

function updateMetronomeTempo() {
  if (isMetroRunning) {
    clearInterval(metroInterval);
    runMetronomeTickerLoop();
  }
}

function adjustBPM(amount) {
  var bpmInput = document.getElementById('metro-bpm');
  var currentBPM = parseInt(bpmInput.value) || 120;
  var newBPM = Math.min(300, Math.max(30, currentBPM + amount));
  bpmInput.value = newBPM;
  updateMetronomeTempo();
}

function runMetronomeTickerLoop() {
  var bpm = parseInt(document.getElementById('metro-bpm').value) || 120;
  var intervalMs = (60 / bpm) * 1000;

  executeSingleMetronomeBeat();

  metroInterval = setInterval(function() {
    executeSingleMetronomeBeat();
  }, intervalMs);
}

function executeSingleMetronomeBeat() {
  var visualBox = document.getElementById('metro-visual');
  var soundEnabled = document.getElementById('metro-audio-toggle').checked;

  metroBeatCounter++;
  if (metroBeatCounter > 4) metroBeatCounter = 1;

  if (metroBeatCounter === 1) {
    visualBox.style.background = "#ff3333";
  } else {
    visualBox.style.background = "#ffb74d";
  }

  setTimeout(function() {
    if (isMetroRunning) visualBox.style.background = "#222";
  }, 100);

  if (soundEnabled) {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();

      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (metroBeatCounter === 1) {
        osc.frequency.setValueAtTime(1000, audioCtx.currentTime);
      } else {
        osc.frequency.setValueAtTime(600, audioCtx.currentTime);
      }

      gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.05);

      osc.start();
      osc.stop(audioCtx.currentTime + 0.06);
    } catch (e) {
      console.log("Audio Engine context delayed or blocked: " + e);
    }
  }
}
