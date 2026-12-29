"""Validate saved footage without trusting client URLs or filesystem paths."""
from __future__ import annotations

import copy
import math
from .storage import get_asset
from .media import probe_duration
from .effect_automation import validate_automation
from .creative import validate_creative, has_vj_layers

EFFECTS = {"bw": 100, "pendulum": 15, "shake": 8, "flash": 60, "gradient": 80,
           "particles": 100, "spectrum": 150, "bpm": 300, "drop": 30, "pulse": 40, "lightLeak": 100,
           "rain":150, "snow":150, "fog":150, "storm":150, "leaves":150}
MAX_BACKGROUND_TRACKS = 8


def atmosphere_enabled(bg: dict) -> bool:
    return float(bg.get('weatherIntensity', 1)) > 0 and (
        bg.get('environmentMode') == 'auto' or bg.get('weather') in {'rain','snow','fog','storm','leaves'})


def weather_only_world(project: dict) -> bool:
    """Native 3D precipitation needs no extra canvas composition or encoder."""
    bg=project.get('background') or {}
    weather={'rain','snow','fog','storm','leaves'}
    return (bg.get('type')=='dynamic' and bg.get('visual')=='scene3d' and not bg.get('footageEnabled') and not has_vj_layers(project)
        and not any(float((bg.get('effects') or {}).get(key) or 0)>0 for key in EFFECTS if key not in weather|{'bpm'})
        and not any(c.get('enabled',True) and c.get('kind') not in weather for c in bg.get('effectClips') or []))


def validate_atmosphere(bg: dict) -> None:
    for key, low, high, default in [('weatherIntensity',0,1.5,1),('weatherWind',-1,1,0),('weatherSpeed',0,2,1)]:
        value = float(bg.get(key, default))
        if not math.isfinite(value) or not low <= value <= high:
            raise ValueError(f'Invalid atmosphere setting: {key}')
    if not isinstance(bg.get('weatherLightning',True),bool):
        raise ValueError('Invalid lightning setting')


def effects_enabled(project: dict) -> bool:
    bg = project.get("background") or {}
    return bool(bg.get("footageEnabled")) or has_vj_layers(project) or atmosphere_enabled(bg) or any(c.get('enabled', True) for c in bg.get('effectClips') or []) or any(
        float((bg.get("effects") or {}).get(key) or 0) > 0 for key in EFFECTS if key != "bpm"
    )


def prepare_footage(project: dict) -> dict:
    project = copy.deepcopy(project)
    bg = project.setdefault("background", {})
    validate_creative(project)
    validate_atmosphere(bg)
    if bg.get('type', 'dynamic') not in {'dynamic', 'image', 'video'}:
        raise ValueError('Unknown background type')
    validate_automation(bg, EFFECTS)
    fx = bg.get("effects") or {}
    for key, maximum in EFFECTS.items():
        value = float(fx.get(key) or 0)
        if not math.isfinite(value) or value < 0 or value > maximum:
            raise ValueError(f"Invalid footage effect: {key}")
    if not bg.get("footageEnabled"):
        kind = bg.get("type")
        if kind in {"image", "video"}:
            # Older/source projects can contain only assetId. Rehydrate trusted
            # metadata for the browser instead of relying on stale saved URLs.
            asset_id = bg.get("assetId") or (bg.get(kind + "Asset") or {}).get("id")
            asset = get_asset(asset_id, kind) if asset_id else None
            if asset is None:
                raise ValueError(f"Background {kind} is missing. Import it again before exporting.")
            bg.update(assetId=asset.id, url=asset.url, name=asset.name)
            bg[kind + "Asset"] = asset.public()
        return project
    clips = bg.get("clips") or []
    if not isinstance(clips, list):
        raise ValueError("Invalid footage timeline")
    durations = {}
    tracks = bg.get("tracks") or ["V1"]
    if not isinstance(tracks, list) or not 1 <= len(tracks) <= MAX_BACKGROUND_TRACKS:
        raise ValueError(f"Use between one and {MAX_BACKGROUND_TRACKS} background tracks")
    for clip in clips:
        if not isinstance(clip.get('enabled',True),bool):
            raise ValueError('Invalid clip enabled state')
        if clip.get('enabled',True) is False:
            continue
        data = clip.get("asset") or {}
        if data.get("kind") == "visual":
            settings = data.get("settings") or {}
            validate_atmosphere(settings)
            if settings.get("visual") not in {"aurora", "particles", "equalizer", "grid", "scene", "scene3d"}:
                raise ValueError("Unknown integrated visual")
            if settings.get("sceneKit", "japan") not in {"japan", "italy", "china", "usa", "ocean"}:
                raise ValueError("Unknown visual environment")
        else:
            if data.get("kind") not in {"image", "video"}:
                raise ValueError("Footage clips must reference an image, video or integrated visual")
            asset = get_asset(data.get("id"), data["kind"])
            if asset is None:
                raise ValueError(f"Footage is missing: {data.get('name', 'clip')}. Import it again.")
            clip["asset"] = asset.public()
        track = clip.get("track", 0)
        if not isinstance(track, int) or not 0 <= track < len(tracks):
            raise ValueError("Clip references an unavailable background track")
        for key, maximum, default in [("opacity", 1, 1), ("fadeIn", 5, 0), ("fadeOut", 5, 0)]:
            value = float(clip.get(key, default))
            if not math.isfinite(value) or not 0 <= value <= maximum:
                raise ValueError(f"Invalid clip transition value: {key}")
            clip[key] = value
        if clip.get("transition", "cut") not in {"cut", "fade", "wipe", "slide"}:
            raise ValueError("Unknown clip transition")
        if clip.get("fit", "cover") not in {"cover", "overlay"}:
            raise ValueError("Unknown clip placement")
        for key, low, high, default in [("overlayScale", .05, 2, .3), ("overlayX", -1, 1, 0), ("overlayY", -1, 1, 0)]:
            value = float(clip.get(key, default))
            if not math.isfinite(value) or not low <= value <= high:
                raise ValueError(f"Invalid overlay setting: {key}")
            clip[key] = value
        numbers = {key: float(clip.get(key, default)) for key, default in
                   [("start", 0), ("end", 0), ("in", 0), ("rate", 1), ("zoomStart", 1), ("zoomEnd", 1),
                    ("xStart", 0), ("yStart", 0), ("xEnd", 0), ("yEnd", 0)]}
        if not all(math.isfinite(value) for value in numbers.values()):
            raise ValueError("Clip timing and movement must be finite numbers")
        if numbers["start"] < 0 or numbers["end"] <= numbers["start"] or numbers["in"] < 0 or not .25 <= numbers["rate"] <= 4:
            raise ValueError("Invalid clip timing or playback speed")
        if any(not 1 <= numbers[key] <= 4 for key in ["zoomStart", "zoomEnd"]) or any(
            not -1 <= numbers[key] <= 1 for key in ["xStart", "yStart", "xEnd", "yEnd"]):
            raise ValueError("Clip pan or zoom is outside the supported range")
        clip.update(numbers)
        if data.get("kind") == "video":
            if not isinstance(clip.get('loop', False), bool):
                raise ValueError('Invalid video loop setting')
            if asset.id not in durations:
                durations[asset.id] = probe_duration(asset.path)
            duration = durations[asset.id]
            if duration is None or numbers['in'] >= duration or (not clip.get('loop') and numbers["in"] + (numbers["end"] - numbers["start"]) * numbers["rate"] > duration + .04):
                raise ValueError("Video clip extends beyond its source. Adjust Source in, end or speed.")
            clip["asset"]["duration"] = duration
    return project
