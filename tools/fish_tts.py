#!/usr/bin/env python3
"""Turn every `VO<n>: ...` line of devpost/video_script.md into one MP3 via Fish Audio.

Usage:
  export FISH_API_KEY=...            # your Fish Audio API key (never commit it)
  python3 tools/fish_tts.py --voice <voice model id> [--only VO3,VO7] [--out devpost/vo]

The voice model id is the id of a voice on fish.audio (Discover tab, or your own clone).
Writes devpost/vo/VO1.mp3, VO2.mp3, ... plus vo_lengths.txt with each clip's duration.
No third-party Python packages needed.
"""
import argparse, json, os, re, subprocess, sys, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = "https://api.fish.audio/v1/tts"


def lines(script_path):
    out = []
    for raw in open(script_path, encoding="utf-8"):
        m = re.match(r"^(VO\d+):\s*(.+)$", raw.strip())
        if m:
            out.append((m.group(1), m.group(2).strip()))
    return out


def tts(key, voice, text, model):
    body = json.dumps({"text": text, "reference_id": voice, "format": "mp3",
                       "mp3_bitrate": 192, "normalize": True, "latency": "normal"}).encode()
    req = urllib.request.Request(API, data=body, method="POST", headers={
        "Authorization": "Bearer " + key, "Content-Type": "application/json", "model": model})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def duration(path):
    try:
        return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                              "-of", "csv=p=0", path]).decode().strip())
    except Exception:
        return -1.0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voice", required=True, help="Fish Audio voice model id (reference_id)")
    ap.add_argument("--script", default=os.path.join(ROOT, "devpost", "video_script.md"))
    ap.add_argument("--out", default=os.path.join(ROOT, "devpost", "vo"))
    ap.add_argument("--only", default="", help="comma list, e.g. VO1,VO4")
    ap.add_argument("--model", default="s1", help="Fish Audio TTS model header")
    a = ap.parse_args()

    key = os.environ.get("FISH_API_KEY", "")
    if not key:
        sys.exit("Set FISH_API_KEY in your shell first (do not put it in a file in the repo).")
    os.makedirs(a.out, exist_ok=True)
    only = {s.strip() for s in a.only.split(",") if s.strip()}
    report = []
    for tag, text in lines(a.script):
        if only and tag not in only:
            continue
        path = os.path.join(a.out, tag + ".mp3")
        try:
            audio = tts(key, a.voice, text, a.model)
        except urllib.error.HTTPError as e:
            sys.exit(f"{tag}: HTTP {e.code} {e.read()[:300]!r}")
        open(path, "wb").write(audio)
        d = duration(path)
        report.append(f"{tag}\t{d:.2f}s\t{len(text.split())} words")
        print(report[-1])
    open(os.path.join(a.out, "vo_lengths.txt"), "w").write("\n".join(report) + "\n")


if __name__ == "__main__":
    main()
