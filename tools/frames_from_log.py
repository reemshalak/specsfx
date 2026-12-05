"""Rebuild frames grabbed by Assets/Tests/SpecsFXLeaf/SpecsFXFrameGrab.ts from a Lens Studio log.
usage: python3 tools/frames_from_log.py <LensStudioLog.txt> <tag> <out_dir> [fps=30]
Writes out_dir/f_00000.jpg … at a constant fps (frames repeated/skipped by their timestamps) + times.txt."""
import base64, os, re, sys

log, tag, out = sys.argv[1], sys.argv[2], sys.argv[3]
fps = float(sys.argv[4]) if len(sys.argv) > 4 else 30.0
pat = re.compile(r"FG\|" + re.escape(tag) + r"\|(\d+)\|([\d.]+)\|(\d+)\|(\d+)\|([A-Za-z0-9+/=]*)")
frames = {}
with open(log, "r", errors="ignore") as f:
    for line in f:
        m = pat.search(line)
        if not m:
            continue
        idx, t, i, n, data = int(m.group(1)), float(m.group(2)), int(m.group(3)), int(m.group(4)), m.group(5)
        fr = frames.setdefault(idx, {"t": t, "n": n, "parts": {}})
        fr["parts"][i] = data
os.makedirs(out, exist_ok=True)
good = []
for idx in sorted(frames):
    fr = frames[idx]
    if len(fr["parts"]) != fr["n"]:
        continue
    try:
        jpg = base64.b64decode("".join(fr["parts"][i] for i in range(fr["n"])))
    except Exception:
        continue  # a chunk got cut in the log; skip that frame
    p = os.path.join(out, "src_%05d.jpg" % idx)
    with open(p, "wb") as g:
        g.write(jpg)
    good.append((fr["t"], p))
if not good:
    sys.exit("no complete frames for tag " + tag)
# constant-rate sequence: for each output tick take the latest grabbed frame at or before it
end = good[-1][0]
k, j = 0, 0
while k / fps <= end + 1e-6:
    t = k / fps
    while j + 1 < len(good) and good[j + 1][0] <= t:
        j += 1
    dst = os.path.join(out, "f_%05d.jpg" % k)
    if os.path.exists(dst):
        os.remove(dst)
    os.link(good[j][1], dst)
    k += 1
print("%d grabbed, %d complete, %d output frames, %.2f s" % (len(frames), len(good), k, end))
