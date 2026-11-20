/**
 * SpecsFXVoice — one voice question for "Ask Spec" via the Specs ASR module
 * (same approach as the template's ASRQueryController). Has a timeout; when ASR
 * is unavailable or silent (common in the preview) it rejects so SpecsFXApp can
 * fall back to a canned question. Logs [SpecsFX][Voice].
 *
 * Owns: ASR session lifecycle. Must not: talk to the AI or UI directly.
 */
import {setTimeout} from "SpectaclesInteractionKit.lspkg/Utils/FunctionTimingUtils"
import {sfxLog} from "./SpecsFXLog"

export class SpecsFXVoice {
  timeoutMs = 7000
  private asr: AsrModule | null = null
  private listening = false

  constructor() {
    try {
      this.asr = require("LensStudio:AsrModule") as AsrModule
    } catch (e) {
      this.asr = null
      sfxLog("Voice", "ASR module not available: " + e)
    }
  }

  get isListening(): boolean {
    return this.listening
  }

  listen(): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      if (!this.asr) {
        reject("ASR unavailable")
        return
      }
      if (this.listening) {
        reject("already listening")
        return
      }
      let done = false
      const end = (ok: boolean, val: string) => {
        if (done) return
        done = true
        this.listening = false
        try {
          this.asr!.stopTranscribing()
        } catch (e) {
          // ignore
        }
        if (ok) resolve(val)
        else reject(val)
      }
      try {
        const opts = AsrModule.AsrTranscriptionOptions.create()
        opts.mode = AsrModule.AsrMode.HighAccuracy
        opts.silenceUntilTerminationMs = 1500
        opts.onTranscriptionUpdateEvent.add((out) => {
          if (out.isFinal && out.text && out.text.trim().length > 0) {
            sfxLog("Voice", 'heard: "' + out.text + '"')
            end(true, out.text)
          }
        })
        opts.onTranscriptionErrorEvent.add((err) => {
          sfxLog("Voice", "ASR error: " + err)
          end(false, "ASR error")
        })
        this.listening = true
        sfxLog("Voice", "listening (timeout " + this.timeoutMs + " ms)")
        this.asr.startTranscribing(opts)
        setTimeout(() => {
          if (!done) sfxLog("Voice", "timeout — no speech recognised")
          end(false, "timeout")
        }, this.timeoutMs)
      } catch (e) {
        sfxLog("Voice", "ASR start failed: " + e)
        end(false, "ASR start failed")
      }
    })
  }

  cancel(): void {
    if (!this.asr || !this.listening) return
    try {
      this.asr.stopTranscribing()
    } catch (e) {
      // ignore
    }
    this.listening = false
  }
}
