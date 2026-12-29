"use strict";

Object.assign(ITALIAN, {
  "Selection duration": "Durata selezione",
  "Trim source": "Taglia sorgente", "Trim audio source": "Taglia audio sorgente",
  "Source IN (s)": "IN sorgente (s)", "Source OUT (s)": "OUT sorgente (s)",
  "Set IN at preview cursor": "Imposta IN al cursore", "Set OUT at preview cursor": "Imposta OUT al cursore",
  "Play selection": "Riproduci selezione", "Use full source": "Usa sorgente intera", "Apply trim": "Applica taglio",
  "Choose at least 0.05 seconds within the source.": "Seleziona almeno 0,05 secondi all'interno della sorgente.",
  "Preparing audio excerpt…": "Preparazione estratto audio…", "Cannot read this video's duration.": "Impossibile leggere la durata del video.",
  "The selected audio starts at 0:00. Existing lyric and footage timings stay on the timeline.": "L’audio selezionato parte da 0:00. I tempi di testi e clip già presenti restano sulla timeline."
});

function trimTimecode(seconds) {
  const ms = Math.round(seconds * 1000);
  const pair = n => String(n).padStart(2, "0");
  return [pair(Math.floor(ms / 3600000)), pair(Math.floor(ms / 60000) % 60),
    pair(Math.floor(ms / 1000) % 60)].join(":") + "." + String(ms % 1000).padStart(3, "0");
}

function drawTrimFrames(url, duration, audio, signal) {
  const canvas = $("#trimFrames");
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (audio) return;
  // Sample a fixed number of frames independently so seeking never moves the player's cursor.
  const probe = document.createElement("video");
  probe.muted = true;
  probe.preload = "metadata";
  const count = 10, width = canvas.width / count;
  let index = 0;
  function dispose() {
    probe.onloadedmetadata = probe.onseeked = probe.onerror = null;
    probe.removeAttribute("src");
    probe.load();
  }
  function seek() {
    if (index >= count || signal.aborted) return dispose();
    probe.currentTime = duration * (index + .5) / count;
  }
  probe.onloadedmetadata = seek;
  probe.onerror = dispose;
  probe.onseeked = () => {
    if (signal.aborted || !probe.videoWidth) return dispose();
    const scale = Math.max(width / probe.videoWidth, canvas.height / probe.videoHeight);
    const w = width / scale, h = canvas.height / scale;
    ctx.drawImage(probe, (probe.videoWidth-w)/2, (probe.videoHeight-h)/2, w, h,
      width * index, 0, width-1, canvas.height);
    index++;
    seek();
  };
  signal.addEventListener("abort", dispose, {once:true});
  probe.src = url;
}

function bindTrimRail(dialog, player, input, output, duration, stopPreview, signal) {
  const rail = $("#trimRail"), left = $("#trimLeft"), right = $("#trimRight");
  const clock = $("#trimClock"), ticks = $("#trimTicks");
  const clampTime = value => Math.max(0, Math.min(duration, value));
  const percent = value => (100 * value / duration) + "%";
  const listen = (element, event, fn) => element.addEventListener(event, fn, {signal});
  const divisions = rail.clientWidth < 480 ? 2 : 4;
  ticks.replaceChildren();
  for (let i = 0; i <= divisions; i++) {
    const tick = document.createElement("span");
    const label = trimTimecode(duration * i / divisions);
    tick.textContent = duration < 60 ? label.slice(3) : label.slice(duration < 3600 ? 3 : 0, 8);
    tick.style.left = (100 * i / divisions) + "%";
    ticks.append(tick);
  }
  function showCursor() {
    const at = clampTime(player.currentTime);
    rail.style.setProperty("--cursor", percent(at));
    clock.textContent = trimTimecode(at);
  }
  function refresh() {
    const start = input.valueAsNumber, end = output.valueAsNumber;
    if (!(start >= 0 && end <= duration && end - start >= .05 - 1e-8)) return false;
    rail.style.setProperty("--in", percent(start));
    rail.style.setProperty("--out", percent(end));
    $("#trimStart").textContent = "IN " + trimTimecode(start);
    $("#trimEnd").textContent = "OUT " + trimTimecode(end);
    $("#trimLength").textContent = trimTimecode(end-start);
    for (const [handle, value, min, max] of [[left,start,0,end-.05],[right,end,start+.05,duration]]) {
      handle.setAttribute("aria-valuemin", min);
      handle.setAttribute("aria-valuemax", max);
      handle.setAttribute("aria-valuenow", value);
      handle.setAttribute("aria-valuetext", trimTimecode(value));
    }
    return true;
  }
  function move(handle, value) {
    stopPreview();
    player.pause();
    let time = clampTime(Math.round(value * 1000) / 1000);
    if (handle === left) {
      const end = output.valueAsNumber;
      if (!(end >= .05 && end <= duration)) output.value = duration;
      time = Math.min(time, output.valueAsNumber - .05);
      input.value = time;
    } else if (handle === right) {
      const start = input.valueAsNumber;
      if (!(start >= 0 && start <= duration-.05)) input.value = 0;
      time = Math.max(time, input.valueAsNumber + .05);
      output.value = time;
    }
    refresh();
    player.currentTime = time;
    showCursor();
  }
  let drag = null;
  function updateDrag(event) {
    if (drag?.id !== event.pointerId) return;
    const rect = rail.getBoundingClientRect();
    move(drag.handle, duration * (event.clientX - rect.left - drag.offset) / rect.width);
  }
  listen(rail, "pointerdown", event => {
    if (event.button !== 0 || drag) return;
    event.preventDefault();
    const handle = event.target.closest(".trim-handle");
    const edge = handle?.getBoundingClientRect();
    const offset = handle ? event.clientX - (handle === left ? edge.right : edge.left) : 0;
    drag = {id:event.pointerId, handle, offset};
    handle?.focus({preventScroll:true});
    rail.setPointerCapture(event.pointerId);
    if (!handle) updateDrag(event);
  });
  listen(rail, "pointermove", updateDrag);
  listen(rail, "pointerup", updateDrag);
  listen(rail, "lostpointercapture", () => { drag = null; });
  for (const field of [input, output]) {
    listen(field, "input", () => { stopPreview(); player.pause(); refresh(); });
    listen(field, "change", () => { if (refresh()) player.currentTime = field.valueAsNumber; });
  }
  listen(dialog, "keydown", event => {
    if (event.target.matches("input") || event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    const handle = event.target.closest(".trim-handle");
    if (key === "i" || key === "o") move(key === "i" ? left : right, player.currentTime);
    else if (handle && (key === "arrowleft" || key === "arrowright")) {
      const value = (handle === left ? input : output).valueAsNumber;
      const step = event.shiftKey ? 1 : 1 / (project.canvas.fps || 30);
      move(handle, value + (key === "arrowleft" ? -step : step));
    } else return;
    event.preventDefault();
    event.stopPropagation();
  });
  for (const event of ["seeking","seeked","timeupdate","loadedmetadata","pause"]) listen(player,event,showCursor);
  let animation;
  function followPlayer() {
    showCursor();
    if (!player.paused && !signal.aborted) animation = requestAnimationFrame(followPlayer);
  }
  listen(player, "playing", () => { cancelAnimationFrame(animation); followPlayer(); });
  signal.addEventListener("abort", () => cancelAnimationFrame(animation), {once:true});
  $("#mediaTrimHereIn").onclick = () => move(left,player.currentTime);
  $("#mediaTrimHereOut").onclick = () => move(right,player.currentTime);
  player.currentTime = input.valueAsNumber;
  refresh();
  showCursor();
}

function refreshAudioTrim() {
  document.getElementById("audioTrim").hidden = !(project.audio?.duration > 0 && project.sourceKind === "audio");
}

function openMediaTrim(asset, audio = false, clip = null) {
  const owner = project, audioId = project.audioAssetId;
  const dialog = $("#mediaTrimDialog"), name = $("#mediaTrimName"), status = $("#mediaTrimStatus");
  const video = $("#mediaTrimVideo"), sound = $("#mediaTrimAudio"), player = audio ? sound : video;
  const input = $("#mediaTrimIn"), output = $("#mediaTrimOut"), apply = $("#mediaTrimApply"), reset = $("#mediaTrimReset");
  const range = audio ? project.audioTrim : clip
    ? { in: clip.in, out: Math.min(asset.duration, clip.in + (clip.end - clip.start) * clip.rate) }
    : project.background.mediaTrims?.[asset.id];
  const duration = Number(asset.duration);
  if (!(duration >= .05) || dialog.open) return;
  name.textContent = asset.name;
  status.textContent = audio ? t("The selected audio starts at 0:00. Existing lyric and footage timings stay on the timeline.") : "";
  player.hidden = false;
  player.src = asset.previewUrl || asset.url;
  input.max = output.max = duration;
  input.value = range?.in ?? 0;
  output.value = range?.out ?? duration;
  let previewEnd = null;
  const selection = () => {
    const start = input.valueAsNumber, end = output.valueAsNumber;
    if (!(start >= 0 && end <= duration && end - start >= .05 - 1e-8)) {
      status.textContent = t("Choose at least 0.05 seconds within the source.");
      return null;
    }
    return { in: start, out: end };
  };
  const session = new AbortController();
  $("#mediaTrimPreview").onclick = async () => {
    const selected = selection();
    if (!selected) return;
    try {
      status.textContent = "";
      player.currentTime = selected.in;
      previewEnd = selected.out;
      await player.play();
    } catch (error) { status.textContent = error.message; }
  };
  player.ontimeupdate = () => {
    if (previewEnd !== null && player.currentTime >= previewEnd) {
      player.pause();
      player.currentTime = previewEnd;
      previewEnd = null;
    }
  };
  const commit = async selected => {
    status.textContent = "";
    if (project !== owner) { dialog.close(); return; }
    if (!audio) {
      if (clip) {
        clip.in = selected?.in ?? 0;
        clip.end = clip.start + ((selected?.out ?? duration) - clip.in) / clip.rate;
        clip.loop = false;
        constrainFootage(clip);
        autoTrimFootage(clip);
        refreshFootageControls();
        footageChanged();
        dialog.close();
        return;
      }
      const trims = project.background.mediaTrims ||= {};
      if (selected) trims[asset.id] = selected;
      else delete trims[asset.id];
      mediaBinSignature = "";
      refreshMediaBin();
      scheduleSave();
      dialog.close();
      return;
    }
    apply.disabled = reset.disabled = true;
    try {
      player.pause();
      status.textContent = t("Preparing audio excerpt…");
      const excerpt = selected ? await api("/api/audio/trim", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetId: asset.id, ...selected })
      }) : asset;
      if (project !== owner || project.audioAssetId !== audioId || !dialog.open) return;
      project.audioTrim = selected ? { ...selected, source: asset } : null;
      setProjectSource(excerpt, "audio");
      dialog.close();
    } catch (error) { status.textContent = error.message; }
    finally { apply.disabled = reset.disabled = false; }
  };
  apply.onclick = () => { const selected = selection(); if (selected) void commit(selected); };
  reset.onclick = () => void commit(null);
  $("#mediaTrimClose").onclick = () => dialog.close();
  dialog.onclose = () => {
    session.abort();
    player.pause();
    player.ontimeupdate = null;
    player.removeAttribute("src");
    player.load();
    player.hidden = true;
  };
  els.audioPlayer.pause();
  dialog.showModal();
  bindTrimRail(dialog, player, input, output, duration, () => { previewEnd = null; }, session.signal);
  drawTrimFrames(player.src, duration, audio, session.signal);
}
