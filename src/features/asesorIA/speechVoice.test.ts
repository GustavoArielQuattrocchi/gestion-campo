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

  it('elige una voz femenina antes que una masculina natural o que Google', () => {
    const chosen = pickSpanishVoice([
      { name: 'Microsoft Alonso Online (Natural)', lang: 'es-MX' },
      { name: 'Microsoft Pablo - Spanish (Spain)', lang: 'es-ES' },
      { name: 'Google español', lang: 'es-ES' },
      { name: 'Microsoft Helena Desktop', lang: 'es-ES' },
    ])
    assert.equal(chosen?.name, 'Microsoft Helena Desktop')
  })

  it('entre voces femeninas sigue prefiriendo la natural', () => {
    const chosen = pickSpanishVoice([
      { name: 'Microsoft Helena Desktop', lang: 'es-ES' },
      { name: 'Microsoft Elvira Online (Natural)', lang: 'es-ES' },
      { name: 'Microsoft Laura Desktop', lang: 'es-ES' },
    ])
    assert.equal(chosen?.name, 'Microsoft Elvira Online (Natural)')
  })

  it('elige Google español si no hay una voz femenina reconocida', () => {
    const chosen = pickSpanishVoice([
      { name: 'Microsoft Pablo - Spanish (Spain)', lang: 'es-ES' },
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