"""Validate the saved controls used by the shared visual-effects renderer."""

import math
import re


def has_creative_text(project: dict) -> bool:
    return bool((project.get("style", {}).get("creative") or {}).get("enabled"))


def has_vj_layers(project: dict) -> bool:
    return any(layer.get("enabled", True) and layer["opacity"] > 0
               for layer in project.get("background", {}).get("creativeLayers") or [])


def validate_creative(project: dict) -> None:
    text = project.get("style", {}).get("creative")
    layers = project.get("background", {}).get("creativeLayers", [])
    if not isinstance(layers, list) or len(layers) > 4:
        raise ValueError("Use up to four visual layers.")
    if text is not None:
        _validate(text, {"motion": {"none", "burst", "wave", "glitch", "orbit"},
                         "surface": {"solid", "chrome", "scan", "noise", "strobe"}},
                  {"intensity": (0, 1)})
    for layer in layers:
        if not isinstance(layer, dict):
            raise ValueError("Invalid visual layer.")
        layer.setdefault("travel", "forward")
        layer.setdefault("depth", .64)
        layer.setdefault("reaction", .65)
        _validate(layer, {"pattern": {"vortex", "tunnel", "asteroids", "polyhedra", "horizon", "ribbons", "lattice", "stars"},
                          "surface": {"solid", "wire", "glow", "grain"},
                          "travel": {"forward", "backward", "drift", "still"},
                          "blend": {"source-over", "screen", "lighter", "multiply"}},
                  {"opacity": (0, 1), "scale": (.25, 2.5), "density": (0, 1), "direction": (0, 360),
                   "loop": (1, 32), "phase": (0, 1), "seed": (0, 999), "reaction": (0, 1), "depth": (0, 1)})


def _validate(config, enums, ranges):
    if not isinstance(config, dict) or not isinstance(config.get("enabled", True), bool):
        raise ValueError("Invalid creative effect.")
    if not re.fullmatch(r"#[a-fA-F0-9]{6}", str(config.get("color", ""))):
        raise ValueError("Invalid effect colour.")
    for key, allowed in {**enums, "trigger": {"free", "beat", "transient", "audio"}}.items():
        if not isinstance(config.get(key), str) or config[key] not in allowed:
            raise ValueError(f"Unknown creative effect setting: {key}")
    for key, (low, high) in {**ranges, "speed": (0, 3), "division": (.25, 8)}.items():
        value = config.get(key)
        if not isinstance(value, (int, float)) or not math.isfinite(value) or not low <= value <= high:
            raise ValueError(f"Invalid creative effect value: {key}")
