// === CHORD-STEP SMART METRONOME & SECTION SCROLL MODE ENGINE ===

function getLineChordAnchorY(lineEl) {
  if (!lineEl) return 0;
  var chordTarget = lineEl.querySelector('.chord-row') || lineEl.querySelector('.left-chords-col') || lineEl;
  return chordTarget.getBoundingClientRect().bottom + 2;
}

function clearActiveChordStepHighlights() {
  document.querySelectorAll('.clickable-chord.active-chord-step').forEach(function(el) {
    el.classList.remove('active-chord-step');
  });
}

function buildChordStepTimeline(rawText) {
  var lines = (rawText || "").split(/\r?\n/).map(function(ln) { return ln.trim(); });
  var beatsPerMeasure = 4;
  var globalTempo = null;
  var styleTempos = {};
  var globalScrollMode = null; // "chord" | "smooth" | null
  var styleScrollModes = {};

  // 1. Scan preamble directives for {Beat}, {Tempo}, and {Scroll} / {ScrollMode}
  for (var b = 0; b < lines.length; b++) {
    var lowerHdr = lines.at(b).toLowerCase();
    if (lowerHdr.startsWith("{beat:")) {
      var beatVal = lines.at(b).replace(/\{beat:\s*/i, "").replace(/\}/, "").trim();
      var topNum = parseFloat(beatVal.split("/").at(0));
      if (!isNaN(topNum) && topNum > 0) beatsPerMeasure = topNum;
    } else if (lowerHdr.startsWith("{tempo:")) {
      var tInner = lines.at(b).substring(7).replace(/\}$/, "").trim();
      var tParts = tInner.split("|");
      var bpmVal = parseFloat(tParts.at(0).trim());
      var tStyle = "";
      for (var tp = 1; tp < tParts.length; tp++) {
        var seg = tParts.at(tp).trim();
        if (/^style\s*:/i.test(seg)) tStyle = seg.split(":").pop().trim().toLowerCase();
      }
      if (!isNaN(bpmVal) && bpmVal > 0) {
        if (tStyle) styleTempos[tStyle] = bpmVal;
        else if (globalTempo === null) globalTempo = bpmVal;
      }
    } else if (lowerHdr.startsWith("{scroll:") || lowerHdr.startsWith("{scrollmode:")) {
      var colonPos = lines.at(b).indexOf(":");
      var sInner = lines.at(b).substring(colonPos + 1).replace(/\}$/, "").trim();
      var sParts = sInner.split("|");
      var modeRaw = sParts.at(0).trim().toLowerCase();
      var modeNorm = (modeRaw.indexOf("chord") !== -1) ? "chord" : ((modeRaw.indexOf("smooth") !== -1 || modeRaw.indexOf("lyric") !== -1) ? "smooth" : null);
      var sStyle = "";
      for (var sp = 1; sp < sParts.length; sp++) {
        var sSeg = sParts.at(sp).trim();
        if (/^style\s*:/i.test(sSeg)) sStyle = sSeg.split(":").pop().trim().toLowerCase();
      }
      if (modeNorm) {
        if (sStyle) styleScrollModes[sStyle] = modeNorm;
        else if (globalScrollMode === null) globalScrollMode = modeNorm;
      }
    }
  }

  var fallbackBpm = globalTempo || parseFloat(document.getElementById('metro-bpm').value) || 90;
  var bpmScaleFactor = 1.0;
  var toolbarChordChk = document.getElementById('chord-step-toggle');
  var defaultMode = globalScrollMode || ((toolbarChordChk && toolbarChordChk.checked) ? "chord" : "smooth");

  // 2. Apply {Merge} lines matching parser behavior
  var mergeLinesEl = document.getElementById('opt-merge-lines');
  var shouldMergeLines = mergeLinesEl ? mergeLinesEl.checked : true;
  var mergedLines = [];
  for (var i = 0; i < lines.length; i++) {
    var cur = lines.at(i);
    if (cur.toLowerCase().startsWith("{merge}")) {
      var after = cur.substring(7).trim();
      if (shouldMergeLines && mergedLines.length > 0) {
        mergedLines[mergedLines.length - 1] += " " + after;
      } else {
        mergedLines.push(after);
      }
      continue;
    }
    mergedLines.push(cur);
  }
    // 3. Build chronological chord steps mapped to rendered .line-container elements
  var lineEls = getSongLineElements();
  var steps = [];
  var lineModes = [];
  var activeSectionBpm = fallbackBpm;
  var activeSectionMode = defaultMode;
  var inTabBlock = false;
  var renderedLineIdx = 0;
  var runningSec = 0;
  var lastLineEventTemplate = null;

  mergedLines.forEach(function(ln) {
    if (!ln) return;
    var lowerLn = ln.toLowerCase();

    if (lowerLn.startsWith("{para:")) {
      var paraInner = ln.substring(6).replace(/\}$/, "").trim();
      var pSegs = paraInner.split("|");
      var resolvedBpm = fallbackBpm;
      var resolvedMode = defaultMode;
      for (var ps = 1; ps < pSegs.length; ps++) {
        var sub = pSegs.at(ps).trim();
        if (/^tempo\s*:/i.test(sub)) {
          var ovBpm = parseFloat(sub.split(":").pop());
          if (!isNaN(ovBpm) && ovBpm > 0) resolvedBpm = ovBpm;
        } else if (/^style\s*:/i.test(sub)) {
          var stKey = sub.split(":").pop().trim().toLowerCase();
          if (styleTempos[stKey]) resolvedBpm = styleTempos[stKey] * bpmScaleFactor;
          if (styleScrollModes[stKey]) resolvedMode = styleScrollModes[stKey];
        } else if (/^scroll\s*:/i.test(sub)) {
          var mVal = sub.split(":").pop().trim().toLowerCase();
          if (mVal.indexOf("chord") !== -1) resolvedMode = "chord";
          else if (mVal.indexOf("smooth") !== -1 || mVal.indexOf("lyric") !== -1) resolvedMode = "smooth";
        }
      }
      activeSectionBpm = resolvedBpm;
      activeSectionMode = resolvedMode;
      return;
    }

    if (lowerLn.startsWith("{tab:") || lowerLn === "{tab}") { inTabBlock = true; return; }
    if (lowerLn === "{endtab}") { inTabBlock = false; return; }
    if (inTabBlock || lowerLn.startsWith("{tabpick:")) return;

    var standaloneRepeat = ln.match(/^\{repeat\s*:\s*(\d+)\s*\}$/i);
    if (standaloneRepeat && lastLineEventTemplate) {
      var repN = parseInt(standaloneRepeat.at(1), 10) || 1;
      for (var rExtra = 1; rExtra < repN; rExtra++) {
        lastLineEventTemplate.events.forEach(function(ev) {
          var durSec = (ev.beats / lastLineEventTemplate.bpm) * 60;
          steps.push({
            startSec: runningSec,
            endSec: runningSec + durSec,
            durationSec: durSec,
            beats: ev.beats,
            bpm: lastLineEventTemplate.bpm,
            mode: lastLineEventTemplate.mode,
            lineIdx: lastLineEventTemplate.lineIdx,
            chordText: ev.chordText,
            chordSpanIdx: ev.chordSpanIdx,
            isFirstChordInLine: ev.isFirstChordInLine
          });
          runningSec += durSec;
        });
      }
      return;
    }

    if (ln.startsWith("{") && ln.endsWith("}")) return;

    var lineMultiplier = 1;
    var inlineRepeat = ln.match(/\{repeat\s*:\s*(\d+)\s*\}/i) || ln.match(/\[x(\d+)\]/i);
    if (inlineRepeat) lineMultiplier = parseInt(inlineRepeat.at(1), 10) || 1;

    var reg = /\[([^\]]+)\](?:\s*\{([^}:]*)\})?/g;
    var m;
    var parsedChords = [];
    while ((m = reg.exec(ln)) !== null) {
      var cLabel = m.at(1).trim();
      if (/^x\d+$/i.test(cLabel)) continue;
      var bStr = (m.at(2) || "").trim();
      var factor = 1;
      if (bStr.indexOf("/") !== -1) {
        var fParts = bStr.split("/");
        var num = parseFloat(fParts.at(0));
        var den = parseFloat(fParts.at(1));
        if (!isNaN(num) && !isNaN(den) && den !== 0) factor = num / den;
      } else if (bStr !== "") {
        var pVal = parseFloat(bStr);
        if (!isNaN(pVal)) factor = pVal;
      }
      parsedChords.push({
        chordText: cLabel,
        beats: factor * beatsPerMeasure,
        chordSpanIdx: parsedChords.length
      });
    }

    if (parsedChords.length === 0) {
      parsedChords.push({
        chordText: "",
        beats: beatsPerMeasure,
        chordSpanIdx: -1
      });
    }

    var currentLineIdx = Math.min(renderedLineIdx, Math.max(0, lineEls.length - 1));
    lineModes[currentLineIdx] = activeSectionMode;

    var lineEvents = [];
    for (var pass = 0; pass < lineMultiplier; pass++) {
      for (var cIdx = 0; cIdx < parsedChords.length; cIdx++) {
        var item = parsedChords.at(cIdx);
        var stepSec = (item.beats / activeSectionBpm) * 60;
        var evObj = {
          startSec: runningSec,
          endSec: runningSec + stepSec,
          durationSec: stepSec,
          beats: item.beats,
          bpm: activeSectionBpm,
          mode: activeSectionMode,
          lineIdx: currentLineIdx,
          chordText: item.chordText,
          chordSpanIdx: item.chordSpanIdx,
          isFirstChordInLine: (pass === 0 && cIdx === 0)
        };
        steps.push(evObj);
        if (pass === 0) lineEvents.push(evObj);
        runningSec += stepSec;
      }
    }

    lastLineEventTemplate = {
      lineIdx: currentLineIdx,
      bpm: activeSectionBpm,
      mode: activeSectionMode,
      events: lineEvents
    };
    renderedLineIdx++;
  });

  return {
    steps: steps,
    lineModes: lineModes,
    globalScrollMode: defaultMode,
    totalSeconds: runningSec
  };
}

function applyChordStepFrame(timeline, activeSec, viewport) {
  if (!timeline || !timeline.steps || timeline.steps.length === 0) return false;

  var steps = timeline.steps;
  var curStep = steps.at(steps.length - 1);
  for (var i = 0; i < steps.length; i++) {
    if (activeSec < steps.at(i).endSec) {
      curStep = steps.at(i);
      break;
    }
  }

  if (curStep.mode !== "chord") {
    clearActiveChordStepHighlights();
    return false;
  }

  var bpmInput = document.getElementById('metro-bpm');
  if (bpmInput && Math.round(parseFloat(bpmInput.value)) !== Math.round(curStep.bpm)) {
    bpmInput.value = Math.round(curStep.bpm);
    bpmInput.style.background = '#ffb74d';
    bpmInput.style.color = '#111';
    setTimeout(function() {
      bpmInput.style.background = '';
      bpmInput.style.color = '';
    }, 450);
    if (typeof updateMetronomeTempo === 'function') updateMetronomeTempo();
  }

  var lineEls = getSongLineElements();
  var lineEl = lineEls.item(curStep.lineIdx);
  if (lineEl && viewport) {
    var readY = getReadCursorScreenY();
    var targetY = getLineChordAnchorY(lineEl);
    var deltaY = targetY - readY;
    if (Math.abs(deltaY) > 2) {
      viewport.scrollTop += deltaY;
    }

    lineEls.forEach(function(el, idx) {
      el.classList.toggle('app-active-line', idx === curStep.lineIdx);
    });

    clearActiveChordStepHighlights();
    if (curStep.chordSpanIdx >= 0) {
      var chordSpans = lineEl.querySelectorAll('.clickable-chord');
      var targetSpan = chordSpans.item(curStep.chordSpanIdx);
      if (targetSpan) targetSpan.classList.add('active-chord-step');
    }
  }
  return true;
}

function getChordStepStartSecForLine(rawText, lineIdx) {
  var tl = buildChordStepTimeline(rawText);
  if (!tl || !tl.steps) return 0;
  for (var i = 0; i < tl.steps.length; i++) {
    if (tl.steps.at(i).lineIdx >= lineIdx) {
      return tl.steps.at(i).startSec;
    }
  }
  return 0;
}