#!/usr/bin/env python3
"""Capture one manually staged screen or compare two aligned PNGs."""
import argparse
import json
import subprocess
from pathlib import Path

p = argparse.ArgumentParser(description=__doc__)
s = p.add_subparsers(dest="command", required=True)
c = s.add_parser("capture")
c.add_argument("serial")
c.add_argument("output", type=Path)
d = s.add_parser("compare")
d.add_argument("reference", type=Path)
d.add_argument("capture", type=Path)
d.add_argument("--max-changed", type=float, required=True)
a = p.parse_args()
if a.command == "capture":
    adb = ["adb", "-s", a.serial]
    model = subprocess.check_output(adb + ["shell", "getprop", "ro.product.model"], text=True).strip()
    data = subprocess.check_output(adb + ["exec-out", "screencap", "-p"])
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        p.error("ADB did not return PNG data")
    with a.output.open("xb") as f:
        f.write(data)
    print(json.dumps({"model": model, "output": a.output.name}))
else:
    from PIL import Image, ImageChops, ImageStat
    if not 0 <= a.max_changed <= 1:
        p.error("--max-changed must be between 0 and 1")
    with Image.open(a.reference) as ref, Image.open(a.capture) as cap:
        if ref.size != cap.size:
            p.error("dimensions differ; align matching regions without resizing")
        diff = ImageChops.difference(ref.convert("RGBA"), cap.convert("RGBA"))
        channels = diff.split()
        mask = channels[0]
        for channel in channels[1:]:
            mask = ImageChops.lighter(mask, channel)
        pixel_count = ref.width * ref.height
        changed_pixels = pixel_count - mask.histogram()[0]
        ratio = changed_pixels / pixel_count
        print(json.dumps({"changed_fraction": ratio, "mean_channel_error": ImageStat.Stat(diff).mean,
                          "passed": ratio <= a.max_changed}))
        raise SystemExit(0 if ratio <= a.max_changed else 1)
