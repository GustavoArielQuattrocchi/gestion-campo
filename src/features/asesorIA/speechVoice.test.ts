import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { SPEECH_RATE, pickSpanishVoice, scoreSpanishVoice } from './speechVoice.ts'

describe('voz de Ceres', () => {
  it('lee más lento que la velocidad normal', () => {
    assert.ok(SPEECH_RATE < 1)
    assert.ok(SPEECH_RATE >= 0.8)
  })

  it('elige una voz natural en español antes que la de Google y la mecánica', () => {
    const chosen = pickSpanishVoice([
      { name: 'Microsoft Helena Desktop', lang: 'es-ES' },
      { name: 'Google español', lang: 'es-ES' },
      { name: 'Microsoft Dalia Online (Natural)', lang: 'es-MX' },
      { name: 'Microsoft David', lang: 'en-US' },
    ])
    assert.equal(chosen?.name, 'Microsoft Dalia Online (Natural)')
  })

  it('elige Google español si no hay una voz natural', () => {
    const chosen = pickSpanishVoice([
      { name: 'Microsoft Helena Desktop', lang: 'es-ES' },
      { name: 'Google español', lang: 'es-US' },
    ])
    assert.equal(chosen?.name, 'Google español')
    assert.ok(scoreSpanishVoice({ name: 'Microsoft David', lang: 'en-US' }) === 0)
  })

  it('prefiere español de Argentina entre voces del mismo tipo', () => {
    const chosen = pickSpanishVoice([
      { name: 'Google español', lang: 'es-ES' },
      { name: 'Google español', lang: 'es-AR' },
    ])
    assert.equal(chosen?.lang, 'es-AR')
  })
})