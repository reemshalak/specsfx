/**
 * SpecsFXLog — prefixed logging so every API call, timeout and fallback is easy
 * to find in the Lens Studio Logger: [SpecsFX][Tripo3D], [SpecsFX][AI],
 * [SpecsFX][Upload], [SpecsFX][Voice], [SpecsFX][App].
 */
export type LogChannel = "App" | "AI" | "Voice" | "Tripo3D" | "Upload" | "Timeline" | "Studio" | "VFX" | "World" | "Sync" | "Gen3D" | "Edit" | "Capture"

export function sfxLog(channel: LogChannel, msg: string): void {
  print("[SpecsFX][" + channel + "] " + msg)
}
