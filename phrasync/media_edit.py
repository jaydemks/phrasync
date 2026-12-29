"""Prepare browser-friendly footage and create non-destructive audio excerpts."""
from __future__ import annotations

import math
import subprocess
import tempfile
from pathlib import Path

from .config import TMP_DIR
from .media import probe_duration, run_ffmpeg
from .storage import Asset, get_asset, store_path


def describe_import(asset: Asset) -> dict:
    result = asset.public()
    if asset.kind not in {"audio", "video"}:
        return result
    source = Path(asset.path)
    result["duration"] = probe_duration(source)
    if asset.kind == "video" and asset.extension == ".mov":
        if not result["duration"]:
            raise ValueError("Cannot read this MOV file.")
        proxy = asset.preview_path
        # The original stays available to the export decoder.
        with tempfile.TemporaryDirectory(dir=source.parent) as temp:
            candidate = Path(temp) / "preview.mp4"
            try:
                run_ffmpeg(["-v", "error", "-i", str(source), "-map", "0:V:0", "-map", "0:a:0?",
                            "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2",
                            "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
                            "-c:a", "aac", "-movflags", "+faststart", str(candidate)])
            except subprocess.CalledProcessError as exc:
                raise ValueError("This MOV could not be decoded. Try a MOV with H.264, HEVC or ProRes video.") from exc
            candidate.replace(proxy)
        result = {**asset.public(), "duration": result["duration"]}
    return result


def trim_audio(asset_id: str | None, start: float, end: float) -> dict:
    asset = get_asset(asset_id, "audio")
    if asset is None:
        raise ValueError("Import an audio file before trimming.")
    duration = probe_duration(Path(asset.path))
    if not duration or not all(math.isfinite(value) for value in (start, end)) or not 0 <= start < end <= duration + .01 or end - start < .05:
        raise ValueError("Choose at least 0.05 seconds within the audio source.")
    with tempfile.TemporaryDirectory(dir=TMP_DIR) as temp:
        output = Path(temp) / "excerpt.flac"
        try:
            run_ffmpeg(["-v", "error", "-ss", str(start), "-i", asset.path,
                        "-t", str(min(end, duration) - start), "-map", "0:a:0", "-c:a", "flac", str(output)])
        except subprocess.CalledProcessError as exc:
            raise ValueError("Could not read the selected audio range.") from exc
        trimmed = store_path("audio", output, f"{Path(asset.name).stem} - trim.flac")
        return {**trimmed.public(), "duration": probe_duration(Path(trimmed.path))}
