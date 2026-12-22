import { describe, it, expect } from 'vitest'
import { SKYBOXES, SKYBOX_IDS, DEFAULT_SKYBOX, isSkyboxId, getSkyboxPreset } from './skyboxes'

describe('skyboxes presets', () => {
  it('defines Off mode plus 5 distinct skyboxes with surroundings and unique shader indices', () => {
    expect(SKYBOXES).toHaveLength(6)
    expect(SKYBOX_IDS).toEqual(['none', 'night', 'day', 'sunset', 'forest', 'aurora'])

    const off = getSkyboxPreset('none')
    expect(off.hasSkyDome).toBe(false)
    expect(off.hasSurrounding).toBe(false)
    expect(off.shaderIndex).toBe(-1)

    const activeSkyboxes = SKYBOXES.filter((s) => s.id !== 'none')
    expect(activeSkyboxes).toHaveLength(5)
    expect(activeSkyboxes.every((s) => s.hasSkyDome && s.hasSurrounding)).toBe(true)

    const shaderIndices = new Set(activeSkyboxes.map((s) => s.shaderIndex))
    expect(shaderIndices.size).toBe(5)
    expect([...shaderIndices].sort()).toEqual([0, 1, 2, 3, 4])
  })

  it('every preset defines valid lighting, fog, preview gradient, and lightformers', () => {
    for (const sky of SKYBOXES) {
      expect(sky.label.length).toBeGreaterThan(0)
      expect(sky.shortLabel.length).toBeGreaterThan(0)
      expect(sky.description.length).toBeGreaterThan(0)
      expect(sky.previewBackground).toContain('gradient')
      expect(sky.fogNear).toBeGreaterThan(0)
      expect(sky.fogFar).toBeGreaterThan(sky.fogNear)
      expect(sky.lighting.keyIntensity).toBeGreaterThan(0)
      expect(sky.lightformers.length).toBeGreaterThanOrEqual(3)
    }
  })

  it('validates skybox ids and falls back to default for unknown values', () => {
    for (const id of SKYBOX_IDS) {
      expect(isSkyboxId(id)).toBe(true)
      expect(getSkyboxPreset(id).id).toBe(id)
    }
    expect(isSkyboxId('invalid')).toBe(false)
    expect(isSkyboxId(undefined)).toBe(false)
    expect(isSkyboxId(123)).toBe(false)

    expect(DEFAULT_SKYBOX).toBe('none')
    expect(getSkyboxPreset('unknown').id).toBe(DEFAULT_SKYBOX)
    expect(getSkyboxPreset(undefined).id).toBe(DEFAULT_SKYBOX)
  })
})
