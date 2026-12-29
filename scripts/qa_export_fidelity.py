"""Compare every decoded 8-bit YUV video sample and presentation time in two MP4s.

Pass directories to compare orbital, runway and silk, or pass two individual
files. An exact match is required by default. Rows outside the visible image
(codec padding) are excluded. The comparison keeps only one frame pair.
"""
import argparse
import json
import math
from itertools import zip_longest
from pathlib import Path

import av
import numpy as np


COLOR_TAGS = ("color_range", "colorspace", "color_primaries", "color_trc")
LOOKS = ("orbital", "runway", "silk")


def video_properties(stream):
    codec = stream.codec_context
    return {
        "codec": codec.name, "format": codec.format.name,
        "size": [codec.width, codec.height], "fps": str(stream.average_rate),
        "start": str(stream.start_time * stream.time_base),
        "duration": str(stream.duration * stream.time_base),
        "sampleAspectRatio": str(stream.sample_aspect_ratio),
        **{key: int(getattr(codec, key)) for key in COLOR_TAGS},
    }


def samples(plane):
    return np.frombuffer(plane, np.uint8).reshape(plane.height, plane.line_size)[:, :plane.width]


def psnr(squared_error, count):
    return round(10 * math.log10((255**2) * count / squared_error), 4) if squared_error else None


def compare(reference, candidate):
    frame_count = exact_count = 0
    worst_psnr = worst_index = None
    histograms = np.zeros((3, 256), dtype=np.int64)
    with av.open(str(reference)) as left, av.open(str(candidate)) as right:
        expected, actual = left.streams.video[0], right.streams.video[0]
        metadata = video_properties(expected)
        if metadata != video_properties(actual):
            raise ValueError(f"Different video properties: {metadata} vs {video_properties(actual)}")
        if metadata["format"] != "yuv420p":
            raise ValueError(f"Unsupported sample layout {metadata['format']}")
        pairs = zip_longest(left.decode(expected), right.decode(actual))
        for index, (a, b) in enumerate(pairs):
            if a is None or b is None:
                raise ValueError(f"Different decoded frame counts at frame {index}")
            if (a.pts*a.time_base, a.duration*a.time_base) != (b.pts*b.time_base, b.duration*b.time_base):
                raise ValueError(f"Presentation timestamp/duration mismatch at frame {index}")
            if any(getattr(a, tag) != getattr(b, tag) for tag in COLOR_TAGS):
                raise ValueError(f"Frame colour metadata mismatch at frame {index}")
            frame_squared_error = 0
            sample_count = 0
            for component, (p, q) in enumerate(zip(a.planes, b.planes, strict=True)):
                source, result = samples(p), samples(q)
                sample_count += source.size
                if np.array_equal(source, result):
                    histograms[component, 0] += source.size
                    continue
                delta = np.abs(np.subtract(source, result, dtype=np.int16)).astype(np.uint8)
                counts = np.bincount(delta.ravel(), minlength=256)
                histograms[component] += counts
                frame_squared_error += int(counts @ SQUARES)
            frame_count += 1
            if not frame_squared_error:
                exact_count += 1
            else:
                score = psnr(frame_squared_error, sample_count)
                if worst_psnr is None or score < worst_psnr:
                    worst_index, worst_psnr = index, score
    if not frame_count:
        raise ValueError("Both inputs lack video frames")
    total = histograms.sum(axis=0)
    return {
        "reference": str(reference), "candidate": str(candidate), "metadata": metadata,
        "frames": frame_count, "exactFrames": exact_count,
        "maxCodeDifference": int(np.flatnonzero(total)[-1]),
        "matchingSamplesPercent": round(100 * int(total[0]) / int(total.sum()), 6),
        "planePSNRdB": {key: psnr(int(hist @ SQUARES), int(hist.sum()))
                        for key, hist in zip("YUV", histograms)},
        "worstFrameIndex": worst_index, "worstFramePSNRdB": worst_psnr,
    }


SQUARES = np.arange(256, dtype=np.int64)**2


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path)
    parser.add_argument("candidate", type=Path)
    parser.add_argument("--report", type=Path)
    parser.add_argument("--minimum-psnr", type=float, help="Allow differences down to this worst-frame PSNR.")
    args = parser.parse_args()
    pairs = [(args.reference, args.candidate)]
    if args.reference.is_dir() and args.candidate.is_dir():
        pairs = [(args.reference / f"{name}.mp4", args.candidate / f"{name}.mp4") for name in LOOKS]
    reports = [compare(a, b) for a, b in pairs]
    summary = json.dumps(reports, indent=2)
    print(summary)
    if args.report:
        args.report.write_text(summary + "\n", encoding="utf-8")
    for row in reports:
        if row["exactFrames"] != row["frames"] and (
            args.minimum_psnr is None or row["worstFramePSNRdB"] < args.minimum_psnr
        ):
            raise SystemExit(f'Pixel differences in {row["candidate"]}; see frame {row["worstFrameIndex"]}.')


if __name__ == "__main__":
    main()
