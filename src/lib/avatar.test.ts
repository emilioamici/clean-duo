import { describe, expect, it } from 'vitest'
import { initialOf, isLightColor } from './avatar'
import { MEMBER_COLORS } from './demo'

describe('avatar con l’iniziale', () => {
  it('prende la prima lettera del nome, maiuscola', () => {
    expect(['Giulia', ' marco', 'élodie', '😀 Ada'].map(initialOf)).toEqual(['G', 'M', 'É', '😀'])
  })
  it('senza nome mostra «?»', () => { expect([undefined, '', '  '].map(initialOf)).toEqual(['?', '?', '?']) })
  it('solo il giallo, tra i colori dei membri, vuole il testo scuro', () => {
    expect(MEMBER_COLORS.filter(isLightColor)).toEqual(['#e0a93e'])
  })
})
