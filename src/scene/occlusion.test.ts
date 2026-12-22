import { describe, it, expect } from 'vitest'
import { computeHalfSpaceFade, computeRayClearanceFade, computeOcclusionOpacity } from './occlusion'

describe('surrounding occlusion fading', () => {
  const DEFAULT_CAM = [1.4, 1.5, 2.2] as const

  it('keeps ceiling, floor, back wall, and front railing solid at the default camera view', () => {
    const ceiling = computeHalfSpaceFade(DEFAULT_CAM, { point: [0, 1.96, 0], normal: [0, -1, 0], margin: 0.28 })
    const floor = computeHalfSpaceFade(DEFAULT_CAM, { point: [0, -0.42, 0], normal: [0, 1, 0], margin: 0.25 })
    const backWall = computeHalfSpaceFade(DEFAULT_CAM, { point: [0, 0, 2.85], normal: [0, 0, -1], margin: 0.55 })
    const frontRail = computeHalfSpaceFade(DEFAULT_CAM, { point: [0, 0, -1.95], normal: [0, 0, 1], margin: 0.45 })

    expect(ceiling).toBe(1)
    expect(floor).toBe(1)
    expect(backWall).toBe(1)
    expect(frontRail).toBe(1)
  })

  it('fades the ceiling to 0 when the camera rises above it looking down at the chime', () => {
    const rule = { point: [0, 1.96, 0] as const, normal: [0, -1, 0] as const, margin: 0.28 }
    expect(computeHalfSpaceFade([1.0, 2.5, 1.0], rule)).toBe(0)
    expect(computeHalfSpaceFade([1.0, 1.96, 1.0], rule)).toBe(0)
    // Smooth partial transition inside the margin
    const mid = computeHalfSpaceFade([1.0, 1.82, 1.0], rule)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(1)
  })

  it('fades the floor to 0 when the camera tilts beneath it looking up at the chime', () => {
    const rule = { point: [0, -0.42, 0] as const, normal: [0, 1, 0] as const, margin: 0.25 }
    expect(computeHalfSpaceFade([1.0, -0.8, 1.0], rule)).toBe(0)
    expect(computeHalfSpaceFade([1.0, 0.2, 1.0], rule)).toBe(1)
  })

  it('fades walls and railings to 0 once the camera orbits behind them', () => {
    const backWall = { point: [0, 0, 2.85] as const, normal: [0, 0, -1] as const, margin: 0.55 }
    const frontRail = { point: [0, 0, -1.95] as const, normal: [0, 0, 1] as const, margin: 0.45 }

    // Camera zoomed out behind back wall
    expect(computeHalfSpaceFade([0, 1.4, 3.4], backWall)).toBe(0)
    // Camera orbited outside front railing looking back toward house
    expect(computeHalfSpaceFade([0, 1.4, -2.5], frontRail)).toBe(0)
    // Back wall remains fully visible from outside front railing
    expect(computeHalfSpaceFade([0, 1.4, -2.5], backWall)).toBe(1)
  })

  it('fades a vertical corner post to 0 when it crosses between the camera and the chime', () => {
    const postRule = { center: [2.0, 1.0, 2.0] as const, radius: 0.42, fadeWidth: 0.45, verticalColumn: true }

    // Camera directly behind post at (3.2, 1.4, 3.2) looking at chime (0, 1.15, 0)
    expect(computeRayClearanceFade([3.2, 1.4, 3.2], postRule)).toBe(0)

    // Camera on opposite side (-2.5, 1.4, -2.5): post is behind chime, must stay fully visible
    expect(computeRayClearanceFade([-2.5, 1.4, -2.5], postRule)).toBe(1)

    // Camera at perpendicular angle (0, 1.4, 2.6): post is far off sightline, stays visible
    expect(computeRayClearanceFade([0, 1.4, 2.6], postRule)).toBe(1)
  })

  it('combines multiple occlusion rules taking the minimum opacity', () => {
    const combined = computeOcclusionOpacity([3.2, 2.4, 3.2], {
      halfSpaces: [{ point: [0, 1.96, 0], normal: [0, -1, 0], margin: 0.25 }],
      rayClearance: { center: [2.0, 1.0, 2.0], radius: 0.42 },
    })
    expect(combined).toBe(0)
  })
})
