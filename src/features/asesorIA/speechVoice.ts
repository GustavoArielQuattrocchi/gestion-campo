/** Velocidad de lectura. 1 es la normal del navegador; por debajo de 0,8 varias voces arrastran. */
export const SPEECH_RATE = 0.85

export interface SpeechVoiceRef {
  name: string
  lang: string
}

/** Voces femeninas habituales de Windows, Edge y Chrome. El bono supera a una voz masculina Natural. */
const FEMALE_VOICE =
  /\b(helena|laura|sabina|dalia|elvira|paulina|paloma|larissa|abril|camila|sofia|elena|valentina|ximena|renata|emilia|francisca|catalina|isabel|beatriz|carlota|jimena|salome|rosa|teresa|monica|lucia|carmen|arabella|thalita|lola|nuria|penelope|rocio|victoria|soledad|margarita|mercedes|conchita|marta|silvia|ines|juana|fernanda|regina|esperanza|marisol|milena)\b/

function plain(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/**
 * Prioriza una voz femenina en español ya instalada. Entre ellas, primero
 * Natural/Neural, después Google, y dentro de eso el español de Argentina.
 * Si no hay ninguna voz femenina reconocida, usa la mejor voz en español.
 * 0 significa que no sirve para Ceres.
 */
export function scoreSpanishVoice(voice: SpeechVoiceRef): number {
  const lang = voice.lang.trim().toLowerCase().replace(/_/g, '-')
  const name = plain(voice.name)
  const spanish = lang.startsWith('es') || /espanol|spanish/.test(name)
  if (!spanish) return 0

  let score = 1
  if (lang.startsWith('es-ar')) score += 3
  else if (lang.startsWith('es-mx') || lang.startsWith('es-419')) score += 2
  else score += 1

  if (/natural|neural|premium/.test(name)) score += 10
  if (/\bgoogle\b/.test(name)) score += 6
  if (FEMALE_VOICE.test(name)) score += 30
  return score
}

export function pickSpanishVoice<T extends SpeechVoiceRef>(voices: readonly T[]): T | null {
  let best: T | null = null
  let bestScore = 0
  for (const voice of voices) {
    const score = scoreSpanishVoice(voice)
    if (score > bestScore) {
      best = voice
      bestScore = score
    }
  }
  return best
}
