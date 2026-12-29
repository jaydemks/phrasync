"use strict";

// Keep source offsets and animated framing continuous on both sides of a cut.
function footageSlice(clip, start, end) {
  const slice = { ...clip, start, end };
  const duration = clip.end - clip.start;
  for (const [from, to, fallback] of [["xStart", "xEnd", 0], ["yStart", "yEnd", 0], ["zoomStart", "zoomEnd", 1]]) {
    const first = clip[from] ?? fallback, delta = (clip[to] ?? fallback) - first;
    slice[from] = first + delta * (start - clip.start) / duration;
    slice[to] = first + delta * (end - clip.start) / duration;
  }
  if (clip.asset.kind !== "image") {
    slice.in = (clip.in || 0) + (start - clip.start) * (clip.rate || 1);
    if (clip.loop && clip.asset.duration > 0) slice.in %= clip.asset.duration;
  }
  slice.fadeIn = Math.max(0, (clip.fadeIn || 0) - (start - clip.start));
  slice.fadeOut = Math.max(0, (clip.fadeOut || 0) - (clip.end - end));
  return slice;
}

function autoTrimFootage(edited) {
  if (edited.enabled === false || project.background.autoTrim === false) return;
  const cut = clip => !clip.transition || clip.transition === "cut" || !(clip.fadeIn > 0);
  project.background.clips = project.background.clips.flatMap(other => {
    if (other.id === edited.id || other.enabled === false || (other.track || 0) !== (edited.track || 0) ||
        other.end <= edited.start || other.start >= edited.end) return [other];
    const incoming = edited.start >= other.start ? edited : other;
    if (!cut(incoming)) return [other];
    const pieces = [];
    if (edited.start - other.start >= .05 - 1e-8) pieces.push(footageSlice(other, other.start, edited.start));
    if (other.end - edited.end >= .05 - 1e-8) {
      const tail = footageSlice(other, edited.end, other.end);
      if (pieces.length) tail.id = crypto.randomUUID();
      pieces.push(tail);
    }
    return pieces;
  });
}
