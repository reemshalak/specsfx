// osascript -l JavaScript lswindow.js → "x y w h" of the largest on-screen Lens Studio window (points)
ObjC.import('CoreGraphics'); ObjC.import('Foundation')
function run() {
  const list = ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly | $.kCGWindowListExcludeDesktopElements, 0)))
  let best = null, area = 0
  for (const w of list || []) {
    if (!w.kCGWindowOwnerName || w.kCGWindowOwnerName.indexOf('Lens Studio') < 0) continue
    const b = w.kCGWindowBounds, a = b.Width * b.Height
    if (a > area) { area = a; best = [b.X, b.Y, b.Width, b.Height].map(Math.round).join(' ') }
  }
  return best || ''
}
