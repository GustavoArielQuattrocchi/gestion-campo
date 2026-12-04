/** Velocidad de lectura. 1 es la normal del navegador; por debajo de 0,8 varias voces arrastran. */
export const SPEECH_RATE = 0.85

export interface SpeechVoiceRef {
  name: string
  lang: string
}

/**
 * Prioriza una voz en español ya instalada: primero Natural/Neural,
 * después Google, y dentro de eso el español de Argentina.
 * 0 significa que no sirve para Ceres.
 */
export function scoreSpanishVoice(voice: SpeechVoiceRef): number {
  const lang = voice.lang.trim().toLowerCase().replace(/_/g, '-')
  const name = voice.name.trim().toLowerCase()
  const spanish = lang.startsWith('es') || /español|espanol|spanish/.test(name)
  if (!spanish) return 0

  let score = 1
  if (lang.startsWith('es-ar')) score += 3
  else if (lang.startsWith('es-mx') || lang.startsWith('es-419')) score += 2
  else score += 1

  if (/natural|neural|premium/.test(name)) score += 10
  if (/\bgoogle\b/.test(name)) score += 6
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
