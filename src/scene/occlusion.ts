export type Vec3Tuple = readonly [number, number, number]

export interface HalfSpaceRule {
  /** Point on the architectural plane (wall, ceiling, floor, railing). */
  point: Vec3Tuple
  /** Inward normal pointing toward the chime (the side where this element should remain visible). */
  normal: Vec3Tuple
  /** Distance over which opacity smoothly fades from 1 → 0 as camera approaches the plane. */
  margin?: number
}

export interface RayClearanceRule {
  /** Center of the post/pillar/prop in world coordinates. */
  center: Vec3Tuple
  /** Clearance radius around the chime line-of-sight inside which the element is hidden. */
  radius: number
  /** Extra transition width outside `radius` for smooth fade-in. */
  fadeWidth?: number
  /** If true (default), treats the element as a full-height vertical post (checks XZ line-of-sight). */
  verticalColumn?: boolean
}

export interface OcclusionRules {
  halfSpaces?: readonly HalfSpaceRule[]
  rayClearance?: RayClearanceRule
}

const DEFAULT_CHIME_CENTER: Vec3Tuple = [0, 1.15, 0]

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/**
 * Computes visibility factor [0..1] for an element behind a half-space plane.
 * Returns 1 when camera is comfortably on the chime-facing side of the plane,
 * smoothly fading to 0 as the camera crosses behind the plane so the wall,
 * ceiling, floor, or railing never occludes the chime.
 */
export function computeHalfSpaceFade(cam: Vec3Tuple, rule: HalfSpaceRule): number {
  const [nx, ny, nz] = rule.normal
  const len = Math.hypot(nx, ny, nz)
  if (len < 1e-6) return 1
  const inv = 1 / len
  const dx = cam[0] - rule.point[0]
  const dy = cam[1] - rule.point[1]
  const dz = cam[2] - rule.point[2]
  const signedDist = (dx * nx + dy * ny + dz * nz) * inv
  const margin = rule.margin ?? 0.45
  return smoothstep(0, margin, signedDist)
}

/**
 * Computes visibility factor [0..1] for a pillar, post, or prop so it fades out
 * whenever it moves between the camera and the chime along the line of sight.
 */
export function computeRayClearanceFade(
  cam: Vec3Tuple,
  rule: RayClearanceRule,
  target: Vec3Tuple = DEFAULT_CHIME_CENTER
): number {
  const vertical = rule.verticalColumn ?? true
  const fadeWidth = rule.fadeWidth ?? 0.45

  if (vertical) {
    const abx = target[0] - cam[0]
    const abz = target[2] - cam[2]
    const lenSq = abx * abx + abz * abz
    if (lenSq < 1e-6) return 1

    const apx = rule.center[0] - cam[0]
    const apz = rule.center[2] - cam[2]
    const t = (apx * abx + apz * abz) / lenSq
    if (t <= 0 || t >= 0.98) return 1

    const qx = cam[0] + t * abx
    const qz = cam[2] + t * abz
    const dist = Math.hypot(rule.center[0] - qx, rule.center[2] - qz)
    return smoothstep(rule.radius, rule.radius + fadeWidth, dist)
  }

  const abx = target[0] - cam[0]
  const aby = target[1] - cam[1]
  const abz = target[2] - cam[2]
  const lenSq = abx * abx + aby * aby + abz * abz
  if (lenSq < 1e-6) return 1

  const apx = rule.center[0] - cam[0]
  const apy = rule.center[1] - cam[1]
  const apz = rule.center[2] - cam[2]
  const t = (apx * abx + apy * aby + apz * abz) / lenSq
  if (t <= 0 || t >= 0.98) return 1

  const qx = cam[0] + t * abx
  const qy = cam[1] + t * aby
  const qz = cam[2] + t * abz
  const dist = Math.hypot(rule.center[0] - qx, rule.center[1] - qy, rule.center[2] - qz)
  return smoothstep(rule.radius, rule.radius + fadeWidth, dist)
}

/**
 * Combines all occlusion rules for a surrounding element (minimum visibility wins).
 */
export function computeOcclusionOpacity(
  cam: Vec3Tuple,
  rules: OcclusionRules,
  target: Vec3Tuple = DEFAULT_CHIME_CENTER
): number {
  let opacity = 1
  if (rules.halfSpaces) {
    for (const hs of rules.halfSpaces) {
      opacity = Math.min(opacity, computeHalfSpaceFade(cam, hs))
    }
  }
  if (rules.rayClearance) {
    opacity = Math.min(opacity, computeRayClearanceFade(cam, rules.rayClearance, target))
  }
  return opacity
}
