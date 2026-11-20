/**
 * SpecsFXAI — the AI guide's brain. "Rate my shot" and "Ask Spec" questions go
 * to Gemini through the Remote Service Gateway when a token is configured;
 * every call has a timeout and falls back to the hard-coded suggestion cards
 * (SpecsFXState.localSuggestions) with a one-line reason. Logs [SpecsFX][AI].
 *
 * Owns: prompt building, response parsing, timeout + fallback policy.
 * Must not: touch the scene or UI — SpecsFXApp shows the cards.
 */
import {Gemini} from "RemoteServiceGateway.lspkg/HostedExternal/Gemini"
import {RemoteServiceGatewayCredentials} from "RemoteServiceGateway.lspkg/RemoteServiceGatewayCredentials"
import {setTimeout} from "SpectaclesInteractionKit.lspkg/Utils/FunctionTimingUtils"
import {keys, hasGeminiKey} from "./SpecsFXConfig"
import {sfxLog} from "./SpecsFXLog"
import {SpecsFXState, Suggestion} from "./SpecsFXState"
import {PRESETS} from "./SpecsFXData"

export interface AIResult {
  suggestions: Suggestion[]
  score: number
  message: string
  source: "ai" | "fallback"
  fallbackReason: string
}

const ALLOWED_ACTION = /^(rim:\d+|clip:[a-z]+|backdrop:(room|green|studio|irid|sunset)|ratio:(9:16|1:1|16:9)|light:(key|fill|rim):\d+|stretch:[a-z]+|template:(dewy|neon|golden|clean))$/

function googleTokenFromScene(): string {
  const t = (RemoteServiceGatewayCredentials as any).googleToken as string
  return t && t.indexOf("INSERT") < 0 && t.length > 8 ? t : ""
}

export function configureGateway(): void {
  if (hasGeminiKey()) {
    ;(RemoteServiceGatewayCredentials as any).googleToken = keys().RSG_GOOGLE_TOKEN
    sfxLog("AI", "RSG Google token loaded from ConfigLocal.ts")
  }
}

function aiAvailable(): boolean {
  return hasGeminiKey() || googleTokenFromScene().length > 0
}

export class SpecsFXAI {
  timeoutMs = 9000

  rate(state: SpecsFXState): Promise<AIResult> {
    const prompt =
      "You are Spec, a friendly product-shot director inside an AR studio. Rate this shot 0-100 and give exactly two short suggestions. " +
      this.contract() +
      " Shot: " +
      state.describe()
    return this.run(prompt, state, "Rate my shot")
  }

  ask(question: string, state: SpecsFXState): Promise<AIResult> {
    const prompt =
      "You are Spec, a friendly product-shot director inside an AR studio. The user asked: \"" +
      question +
      "\". Answer with exactly two short, concrete suggestions they can apply. " +
      this.contract() +
      " Shot: " +
      state.describe()
    return this.run(prompt, state, "Ask: " + question)
  }

  private contract(): string {
    const ids = PRESETS.map((p) => p.id).join(",")
    return (
      'Reply ONLY with JSON: {"score":number,"message":string(<=90 chars),"suggestions":[{"text":string(<=70 chars),"action":string}]}. ' +
      "action must be one of: rim:<0-100>, clip:<presetId>, backdrop:<room|green|studio|irid|sunset>, ratio:<9:16|1:1|16:9>, " +
      "light:<key|fill|rim>:<0-100>, stretch:<presetId>, template:<dewy|neon|golden|clean>. presetIds: " +
      ids +
      "."
    )
  }

  private fallback(state: SpecsFXState, reason: string, label: string): AIResult {
    sfxLog("AI", "fallback cards used (" + reason + ") for '" + label + "'")
    let list = state.localSuggestions()
    const ready = list.length === 0
    if (ready) list = [{text: "Slow it down: stretch the Orbit clip to the full 12 seconds", action: "stretch:orbit"}]
    return {
      suggestions: list.slice(0, 2),
      score: state.computeScore(),
      message: ready ? "Looking good. One polish idea:" : list.length > 1 ? "Two ideas to lift it:" : "One idea to lift it:",
      source: "fallback",
      fallbackReason: reason
    }
  }

  private run(prompt: string, state: SpecsFXState, label: string): Promise<AIResult> {
    return new Promise<AIResult>((resolve) => {
      let done = false
      const finish = (r: AIResult) => {
        if (done) return
        done = true
        resolve(r)
      }
      if (!aiAvailable()) {
        // keep the loading card visible briefly so the slow-step UX is consistent
        setTimeout(() => finish(this.fallback(state, "no AI key configured", label)), 1200)
        return
      }
      sfxLog("AI", "Gemini request → " + keys().GEMINI_MODEL + " (" + label + ")")
      setTimeout(() => {
        if (!done) sfxLog("AI", "timeout after " + this.timeoutMs + " ms")
        finish(this.fallback(state, "AI timed out", label))
      }, this.timeoutMs)
      try {
        Gemini.models({
          model: keys().GEMINI_MODEL,
          type: "generateContent",
          body: {
            contents: [{role: "user", parts: [{text: prompt}]}],
            generationConfig: {responseMimeType: "application/json", temperature: 0.7}
          } as any
        })
          .then((resp: any) => {
            try {
              const txt: string = resp.candidates[0].content.parts[0].text
              const json = JSON.parse(txt.replace(/```json|```/g, "").trim())
              const sug: Suggestion[] = []
              for (const s of json.suggestions || []) {
                if (typeof s.text === "string" && typeof s.action === "string" && ALLOWED_ACTION.test(s.action)) {
                  sug.push({text: s.text, action: s.action})
                }
              }
              if (sug.length === 0) {
                finish(this.fallback(state, "AI reply had no usable cards", label))
                return
              }
              sfxLog("AI", "Gemini OK: " + sug.length + " cards")
              finish({
                suggestions: sug.slice(0, 2),
                score: Math.max(0, Math.min(100, Math.round(Number(json.score) || state.computeScore()))),
                message: typeof json.message === "string" ? json.message : "Two ideas to lift it:",
                source: "ai",
                fallbackReason: ""
              })
            } catch (e) {
              sfxLog("AI", "could not parse Gemini reply: " + e)
              finish(this.fallback(state, "AI reply unreadable", label))
            }
          })
          .catch((err: any) => {
            sfxLog("AI", "Gemini error: " + err)
            finish(this.fallback(state, "network or AI error", label))
          })
      } catch (e) {
        sfxLog("AI", "Gemini call threw: " + e)
        finish(this.fallback(state, "AI unavailable", label))
      }
    })
  }
}
