import { useRef, useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { SkyboxId } from './skyboxes'
import { computeOcclusionOpacity, OcclusionRules } from './occlusion'
import { useStore } from '../state/store'

export const FLOOR_Y = -0.42
export const CEILING_Y = 1.98
const PLATE_TOP_Y = 1.62

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {}

interface CachedMat {
  mat: THREE.Material
  origOpacity: number
  origTransparent: boolean
  origDepthWrite: boolean
}

/**
 * Wraps a piece of surrounding architecture (ceiling, floor, wall, railing, post)
 * so it automatically fades out whenever it would cross between the camera and
 * the wind chime, and never intercepts pointer events meant for the chime tubes.
 */
function OcclusionFadeGroup({
  rules,
  children,
}: {
  rules: OcclusionRules
  children: React.ReactNode
}) {
  const groupRef = useRef<THREE.Group>(null)
  const matsRef = useRef<CachedMat[]>([])
  const fadeRef = useRef(-1)

  useEffect(() => {
    const group = groupRef.current
    if (!group) return
    const seen = new Set<THREE.Material>()
    const cached: CachedMat[] = []

    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
        obj.raycast = NOOP_RAYCAST
      }
      const mesh = obj as THREE.Mesh
      if (!mesh.material) return
      const matList = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const m of matList) {
        if (seen.has(m)) continue
        seen.add(m)
        cached.push({
          mat: m,
          origOpacity: m.opacity,
          origTransparent: m.transparent,
          origDepthWrite: m.depthWrite,
        })
      }
    })
    matsRef.current = cached
    fadeRef.current = -1
  }, [rules])

  useFrame((state, delta) => {
    const group = groupRef.current
    if (!group) return
    const cam = state.camera.position
    const target = computeOcclusionOpacity([cam.x, cam.y, cam.z], rules)

    if (fadeRef.current < 0) {
      fadeRef.current = target
    } else {
      const k = Math.min(1, delta * 14)
      fadeRef.current += (target - fadeRef.current) * k
    }

    const fade = fadeRef.current
    if (fade < 0.02) {
      group.visible = false
      return
    }
    group.visible = true

    for (const item of matsRef.current) {
      const nextOpacity = item.origOpacity * fade
      const nextTransparent = item.origTransparent || fade < 0.99
      const nextDepthWrite = fade >= 0.98 ? item.origDepthWrite : false
      if (Math.abs(item.mat.opacity - nextOpacity) > 0.002) {
        item.mat.opacity = nextOpacity
      }
      if (item.mat.transparent !== nextTransparent) {
        item.mat.transparent = nextTransparent
      }
      if (item.mat.depthWrite !== nextDepthWrite) {
        item.mat.depthWrite = nextDepthWrite
      }
    }
  })

  return <group ref={groupRef}>{children}</group>
}

/* ───────────────────────── Ceiling Hanging Fixture ───────────────────────── */

interface MountStyle {
  hardwareColor: string
  cordColor: string
  metalness: number
  roughness: number
}

const MOUNT_STYLES: Record<Exclude<SkyboxId, 'none'>, MountStyle> = {
  night:  { hardwareColor: '#2c323d', cordColor: '#c2cad6', metalness: 0.85, roughness: 0.28 },
  day:    { hardwareColor: '#2d2b29', cordColor: '#b59a72', metalness: 0.72, roughness: 0.45 },
  sunset: { hardwareColor: '#5c5852', cordColor: '#a8906e', metalness: 0.65, roughness: 0.55 },
  forest: { hardwareColor: '#6b5336', cordColor: '#3d332a', metalness: 0.78, roughness: 0.38 },
  aurora: { hardwareColor: '#d4af5a', cordColor: '#d9ccb2', metalness: 0.92, roughness: 0.22 },
}

/**
 * Physical hanging assembly connecting the top of the chime's TopPlate (y ≈ 1.62)
 * up to the overhead ceiling/beam hook (y = CEILING_Y = 1.98).
 * Uses a 3-point suspension bridle when the top plate is a hollow 'ring'.
 */
function CeilingMount({ skybox }: { skybox: Exclude<SkyboxId, 'none'> }) {
  const { config } = useStore()
  const style = MOUNT_STYLES[skybox]
  const isRing = config.plateShape === 'ring'
  const R = config.plateRadius_mm / 1000
  const bridleY = 1.79
  const ringY = 1.88

  const bridleGeo = useMemo(() => {
    const attachR = R * 0.65
    const pts: number[] = []
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6
      pts.push(Math.cos(a) * attachR, PLATE_TOP_Y + 0.005, Math.sin(a) * attachR)
      pts.push(0, bridleY, 0)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return geo
  }, [R])

  useEffect(() => () => bridleGeo.dispose(), [bridleGeo])

  const cordStart = isRing ? bridleY : PLATE_TOP_Y
  const cordLen = ringY - cordStart

  const hardwareMat = (
    <meshStandardMaterial
      color={style.hardwareColor}
      metalness={style.metalness}
      roughness={style.roughness}
    />
  )

  return (
    <group>
      {/* Ceiling mounting flange plate anchored flush to CEILING_Y */}
      <mesh position={[0, CEILING_Y - 0.004, 0]} raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[0.036, 0.036, 0.008, 24]} />
        {hardwareMat}
      </mesh>
      {/* Ceiling eye-bolt stem */}
      <mesh position={[0, CEILING_Y - 0.022, 0]} raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[0.005, 0.005, 0.032, 12]} />
        {hardwareMat}
      </mesh>
      {/* Ceiling eye-bolt ring */}
      <mesh position={[0, CEILING_Y - 0.048, 0]} raycast={NOOP_RAYCAST}>
        <torusGeometry args={[0.016, 0.004, 10, 20]} />
        {hardwareMat}
      </mesh>
      {/* S-hook / shackle linking ceiling eye to chime hanging ring */}
      <mesh position={[0, CEILING_Y - 0.078, 0]} rotation={[0, Math.PI / 2, 0]} raycast={NOOP_RAYCAST}>
        <torusGeometry args={[0.018, 0.0038, 10, 20]} />
        {hardwareMat}
      </mesh>
      {/* Chime top hanging ring */}
      <mesh position={[0, ringY, 0]} raycast={NOOP_RAYCAST}>
        <torusGeometry args={[0.022, 0.0036, 10, 24]} />
        {hardwareMat}
      </mesh>

      {/* Main vertical hanging cord / steel wire */}
      <mesh position={[0, cordStart + cordLen / 2, 0]} raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[0.0024, 0.0024, cordLen, 10]} />
        <meshStandardMaterial color={style.cordColor} roughness={0.6} metalness={skybox === 'night' ? 0.6 : 0.1} />
      </mesh>

      {isRing ? (
        <>
          <mesh position={[0, bridleY, 0]} raycast={NOOP_RAYCAST}>
            <sphereGeometry args={[0.0055, 10, 10]} />
            {hardwareMat}
          </mesh>
          <lineSegments geometry={bridleGeo} raycast={NOOP_RAYCAST}>
            <lineBasicMaterial color={style.cordColor} />
          </lineSegments>
        </>
      ) : (
        /* Top plate central eyelet cap */
        <mesh position={[0, PLATE_TOP_Y + 0.004, 0]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.011, 0.014, 0.008, 16]} />
          {hardwareMat}
        </mesh>
      )}
    </group>
  )
}

/* ───────────────────────── Shared Occlusion Rule Presets ───────────────────────── */

const CEILING_RULES: OcclusionRules = {
  halfSpaces: [{ point: [0, CEILING_Y - 0.02, 0], normal: [0, -1, 0], margin: 0.28 }],
}

const FLOOR_RULES: OcclusionRules = {
  halfSpaces: [{ point: [0, FLOOR_Y, 0], normal: [0, 1, 0], margin: 0.25 }],
}

const BACK_WALL_RULES: OcclusionRules = {
  halfSpaces: [{ point: [0, 0, 2.85], normal: [0, 0, -1], margin: 0.55 }],
}

const FRONT_RAIL_RULES: OcclusionRules = {
  halfSpaces: [{ point: [0, 0, -1.95], normal: [0, 0, 1], margin: 0.45 }],
}

const LEFT_RAIL_RULES: OcclusionRules = {
  halfSpaces: [{ point: [-2.05, 0, 0], normal: [1, 0, 0], margin: 0.45 }],
}

const RIGHT_RAIL_RULES: OcclusionRules = {
  halfSpaces: [{ point: [2.15, 0, 0], normal: [-1, 0, 0], margin: 0.45 }],
}

function postRules(x: number, z: number, radius = 0.42): OcclusionRules {
  return {
    rayClearance: { center: [x, 1.0, z], radius, fadeWidth: 0.45, verticalColumn: true },
  }
}

/* ───────────────────────── 1. City Balcony (Night) ───────────────────────── */

function CityBalcony() {
  const postFL = useMemo(() => postRules(-2.05, -1.92), [])
  const postFR = useMemo(() => postRules(2.15, -1.92), [])
  const postBL = useMemo(() => postRules(-2.05, 2.8), [])
  const postBR = useMemo(() => postRules(2.15, 2.8), [])
  const planterRules = useMemo(() => postRules(-1.62, -1.48, 0.35), [])

  return (
    <group>
      {/* Concrete balcony overhang ceiling with recessed warm LED downlights */}
      <OcclusionFadeGroup rules={CEILING_RULES}>
        {/* Main soffit slab */}
        <mesh position={[0.05, CEILING_Y + 0.11, 0.45]} receiveShadow>
          <boxGeometry args={[4.6, 0.22, 5.2]} />
          <meshStandardMaterial color="#343a46" roughness={0.82} metalness={0.08} />
        </mesh>
        {/* Subtle dark architectural soffit drip-edge fascia */}
        <mesh position={[0.05, CEILING_Y + 0.08, -2.14]}>
          <boxGeometry args={[4.64, 0.18, 0.05]} />
          <meshStandardMaterial color="#1d222c" roughness={0.5} metalness={0.55} />
        </mesh>
        <mesh position={[-2.24, CEILING_Y + 0.08, 0.45]}>
          <boxGeometry args={[0.05, 0.18, 5.22]} />
          <meshStandardMaterial color="#1d222c" roughness={0.5} metalness={0.55} />
        </mesh>
        {/* Recessed ceiling LED downlights */}
        {[-1.25, 1.35].map((x, i) => (
          <group key={i} position={[x, CEILING_Y - 0.002, -0.55]}>
            <mesh>
              <cylinderGeometry args={[0.065, 0.065, 0.006, 20]} />
              <meshStandardMaterial color="#1b1f27" metalness={0.7} roughness={0.3} />
            </mesh>
            <mesh position={[0, -0.003, 0]}>
              <cylinderGeometry args={[0.048, 0.048, 0.004, 20]} />
              <meshStandardMaterial color="#ffdfad" emissive="#ffb964" emissiveIntensity={2.2} roughness={0.2} />
            </mesh>
          </group>
        ))}
      </OcclusionFadeGroup>
      {/* Steady warm balcony soffit accent lights */}
      <pointLight position={[-1.25, CEILING_Y - 0.18, -0.55]} color="#ffc47a" intensity={1.1} distance={5} decay={2} />
      <pointLight position={[1.35, CEILING_Y - 0.18, -0.55]} color="#ffc47a" intensity={1.1} distance={5} decay={2} />

      {/* Slate tile balcony floor */}
      <OcclusionFadeGroup rules={FLOOR_RULES}>
        <mesh position={[0.05, FLOOR_Y - 0.09, 0.45]} receiveShadow>
          <boxGeometry args={[4.55, 0.18, 5.15]} />
          <meshStandardMaterial color="#262c36" roughness={0.85} metalness={0.08} />
        </mesh>
        {/* Subtle stone tile seam grid */}
        {[-1.3, -0.4, 0.5, 1.4].map((x, i) => (
          <mesh key={`tx-${i}`} position={[x, FLOOR_Y + 0.002, 0.45]}>
            <boxGeometry args={[0.012, 0.003, 4.9]} />
            <meshStandardMaterial color="#181c24" roughness={0.9} />
          </mesh>
        ))}
        {[-1.2, -0.2, 0.8, 1.8].map((z, i) => (
          <mesh key={`tz-${i}`} position={[0.05, FLOOR_Y + 0.002, z]}>
            <boxGeometry args={[4.4, 0.003, 0.012]} />
            <meshStandardMaterial color="#181c24" roughness={0.9} />
          </mesh>
        ))}
        {/* Concrete perimeter curb */}
        <mesh position={[0.05, FLOOR_Y + 0.045, -1.98]}>
          <boxGeometry args={[4.45, 0.09, 0.14]} />
          <meshStandardMaterial color="#3b4250" roughness={0.78} />
        </mesh>
      </OcclusionFadeGroup>

      {/* Front tempered-glass & steel railing */}
      <OcclusionFadeGroup rules={FRONT_RAIL_RULES}>
        {/* Top brushed-steel handrail */}
        <mesh position={[0.05, 0.40, -1.96]}>
          <boxGeometry args={[4.3, 0.045, 0.06]} />
          <meshStandardMaterial color="#2b313c" metalness={0.78} roughness={0.32} />
        </mesh>
        {/* Bottom rail */}
        <mesh position={[0.05, -0.24, -1.96]}>
          <boxGeometry args={[4.3, 0.03, 0.04]} />
          <meshStandardMaterial color="#2b313c" metalness={0.78} roughness={0.32} />
        </mesh>
        {/* Tinted tempered glass balustrade */}
        <mesh position={[0.05, 0.08, -1.96]}>
          <boxGeometry args={[4.15, 0.62, 0.014]} />
          <meshStandardMaterial color="#8eb4d8" transparent opacity={0.22} metalness={0.4} roughness={0.1} depthWrite={false} />
        </mesh>
        {/* Vertical steel mullions */}
        {[-1.0, 0.05, 1.1].map((x, i) => (
          <mesh key={i} position={[x, 0.01, -1.96]}>
            <boxGeometry args={[0.038, 0.82, 0.038]} />
            <meshStandardMaterial color="#232833" metalness={0.78} roughness={0.35} />
          </mesh>
        ))}
      </OcclusionFadeGroup>

      {/* Left glass & steel railing */}
      <OcclusionFadeGroup rules={LEFT_RAIL_RULES}>
        <mesh position={[-2.06, 0.40, 0.42]}>
          <boxGeometry args={[0.06, 0.045, 4.78]} />
          <meshStandardMaterial color="#2b313c" metalness={0.78} roughness={0.32} />
        </mesh>
        <mesh position={[-2.06, 0.08, 0.42]}>
          <boxGeometry args={[0.014, 0.62, 4.65]} />
          <meshStandardMaterial color="#8eb4d8" transparent opacity={0.22} metalness={0.4} roughness={0.1} depthWrite={false} />
        </mesh>
        {[-0.6, 0.8, 2.0].map((z, i) => (
          <mesh key={i} position={[-2.06, 0.01, z]}>
            <boxGeometry args={[0.038, 0.82, 0.038]} />
            <meshStandardMaterial color="#232833" metalness={0.78} roughness={0.35} />
          </mesh>
        ))}
      </OcclusionFadeGroup>

      {/* Right glass & steel railing */}
      <OcclusionFadeGroup rules={RIGHT_RAIL_RULES}>
        <mesh position={[2.16, 0.40, 0.42]}>
          <boxGeometry args={[0.06, 0.045, 4.78]} />
          <meshStandardMaterial color="#2b313c" metalness={0.78} roughness={0.32} />
        </mesh>
        <mesh position={[2.16, 0.08, 0.42]}>
          <boxGeometry args={[0.014, 0.62, 4.65]} />
          <meshStandardMaterial color="#8eb4d8" transparent opacity={0.22} metalness={0.4} roughness={0.1} depthWrite={false} />
        </mesh>
      </OcclusionFadeGroup>

      {/* Slender steel architectural corner columns */}
      {[
        { pos: [-2.05, -1.92] as const, rules: postFL },
        { pos: [2.15, -1.92] as const, rules: postFR },
        { pos: [-2.05, 2.8] as const, rules: postBL },
        { pos: [2.15, 2.8] as const, rules: postBR },
      ].map((p, idx) => (
        <OcclusionFadeGroup key={idx} rules={p.rules}>
          <mesh position={[p.pos[0], (FLOOR_Y + CEILING_Y) / 2, p.pos[1]]}>
            <boxGeometry args={[0.09, CEILING_Y - FLOOR_Y, 0.09]} />
            <meshStandardMaterial color="#262c37" metalness={0.65} roughness={0.4} />
          </mesh>
        </OcclusionFadeGroup>
      ))}

      {/* Minimalist concrete corner planter with architectural bamboo grass */}
      <OcclusionFadeGroup rules={planterRules}>
        <group position={[-1.62, FLOOR_Y, -1.48]}>
          <mesh position={[0, 0.20, 0]}>
            <boxGeometry args={[0.42, 0.40, 0.42]} />
            <meshStandardMaterial color="#3c4350" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.39, 0]}>
            <boxGeometry args={[0.36, 0.04, 0.36]} />
            <meshStandardMaterial color="#1f1b18" roughness={0.95} />
          </mesh>
          {[-0.08, 0.0, 0.09, -0.04, 0.06].map((ox, i) => (
            <mesh key={i} position={[ox, 0.56 + (i % 2) * 0.07, ((i - 2) * 0.04)]} rotation={[0.08 * (i - 2), 0, -0.07 * (i - 2)]}>
              <coneGeometry args={[0.028, 0.36 + (i % 3) * 0.08, 6]} />
              <meshStandardMaterial color="#2e543e" roughness={0.75} />
            </mesh>
          ))}
        </group>
      </OcclusionFadeGroup>

      {/* Apartment back facade with warm glowing sliding patio doors (visible when orbiting around) */}
      <OcclusionFadeGroup rules={BACK_WALL_RULES}>
        <group position={[0.05, 0, 2.88]}>
          {/* Exterior facade wall panels */}
          <mesh position={[-1.7, (FLOOR_Y + CEILING_Y) / 2, 0]}>
            <boxGeometry args={[1.1, CEILING_Y - FLOOR_Y, 0.14]} />
            <meshStandardMaterial color="#2a303c" roughness={0.82} />
          </mesh>
          <mesh position={[1.7, (FLOOR_Y + CEILING_Y) / 2, 0]}>
            <boxGeometry args={[1.1, CEILING_Y - FLOOR_Y, 0.14]} />
            <meshStandardMaterial color="#2a303c" roughness={0.82} />
          </mesh>
          {/* Warm glowing sliding glass doors */}
          <mesh position={[0, (FLOOR_Y + CEILING_Y) / 2, 0.02]}>
            <planeGeometry args={[2.3, CEILING_Y - FLOOR_Y - 0.16]} />
            <meshStandardMaterial
              color="#ffd69c"
              emissive="#ffaa52"
              emissiveIntensity={0.65}
              roughness={0.2}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Dark aluminum door frames */}
          {[-1.15, 0, 1.15].map((x, i) => (
            <mesh key={i} position={[x, (FLOOR_Y + CEILING_Y) / 2, -0.01]}>
              <boxGeometry args={[0.06, CEILING_Y - FLOOR_Y, 0.08]} />
              <meshStandardMaterial color="#181c24" metalness={0.7} roughness={0.35} />
            </mesh>
          ))}
        </group>
      </OcclusionFadeGroup>
    </group>
  )
}

/* ───────────────────────── 2. Sunny Garden House (Day) ───────────────────────── */

function GardenHouse() {
  const postFL = useMemo(() => postRules(-1.98, -1.92), [])
  const postFR = useMemo(() => postRules(1.98, -1.92), [])
  const postBL = useMemo(() => postRules(-1.98, 2.75), [])
  const postBR = useMemo(() => postRules(1.98, 2.75), [])
  const potLeft = useMemo(() => postRules(-1.55, -1.48, 0.34), [])
  const potRight = useMemo(() => postRules(1.55, -1.45, 0.34), [])

  const raftersZ = [-1.65, -1.1, -0.55, 0, 0.55, 1.1, 1.65, 2.2]

  return (
    <group>
      {/* Honey-cedar timber ceiling with exposed rafters, central ridge beam, and climbing vines */}
      <OcclusionFadeGroup rules={CEILING_RULES}>
        {/* Main center beam the chime hangs directly from */}
        <mesh position={[0, CEILING_Y + 0.055, 0.42]} castShadow>
          <boxGeometry args={[0.13, 0.11, 5.1]} />
          <meshStandardMaterial color="#875832" roughness={0.78} />
        </mesh>
        {/* Cross rafters */}
        {raftersZ.map((z, i) => (
          <mesh key={i} position={[0, CEILING_Y + 0.08, z]}>
            <boxGeometry args={[4.45, 0.09, 0.075]} />
            <meshStandardMaterial color="#9c6a3e" roughness={0.8} />
          </mesh>
        ))}
        {/* Tongue-and-groove timber ceiling board above rafters */}
        <mesh position={[0, CEILING_Y + 0.145, 0.42]}>
          <boxGeometry args={[4.65, 0.05, 5.3]} />
          <meshStandardMaterial color="#b48352" roughness={0.82} />
        </mesh>
        {/* Outer perimeter eaves fascia beams */}
        <mesh position={[0, CEILING_Y + 0.06, -2.02]}>
          <boxGeometry args={[4.55, 0.15, 0.12]} />
          <meshStandardMaterial color="#7d4f2b" roughness={0.78} />
        </mesh>
        <mesh position={[-2.05, CEILING_Y + 0.06, 0.42]}>
          <boxGeometry args={[0.12, 0.15, 5.05]} />
          <meshStandardMaterial color="#7d4f2b" roughness={0.78} />
        </mesh>
        <mesh position={[2.05, CEILING_Y + 0.06, 0.42]}>
          <boxGeometry args={[0.12, 0.15, 5.05]} />
          <meshStandardMaterial color="#7d4f2b" roughness={0.78} />
        </mesh>
        {/* Sunlit climbing vine leaves draping gently from outer front beam corners */}
        {[
          [-1.78, CEILING_Y - 0.06, -1.96, 0.12],
          [-1.56, CEILING_Y - 0.03, -1.98, 0.10],
          [-1.88, CEILING_Y - 0.18, -1.94, 0.09],
          [1.76, CEILING_Y - 0.05, -1.96, 0.11],
          [1.58, CEILING_Y - 0.02, -1.98, 0.09],
        ].map(([vx, vy, vz, vr], i) => (
          <mesh key={i} position={[vx, vy, vz]}>
            <dodecahedronGeometry args={[vr, 0]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#4e8a45' : '#65a352'} roughness={0.82} />
          </mesh>
        ))}
      </OcclusionFadeGroup>

      {/* Sun-warmed cedar plank garden deck */}
      <OcclusionFadeGroup rules={FLOOR_RULES}>
        <mesh position={[0, FLOOR_Y - 0.08, 0.42]} receiveShadow>
          <boxGeometry args={[4.5, 0.16, 5.1]} />
          <meshStandardMaterial color="#9c6c42" roughness={0.84} />
        </mesh>
        {/* Deck plank seams */}
        {[-1.7, -1.2, -0.7, -0.2, 0.3, 0.8, 1.3, 1.8].map((x, i) => (
          <mesh key={i} position={[x, FLOOR_Y + 0.002, 0.42]}>
            <boxGeometry args={[0.015, 0.003, 4.95]} />
            <meshStandardMaterial color="#6e4829" roughness={0.9} />
          </mesh>
        ))}
      </OcclusionFadeGroup>

      {/* Low wooden garden railings along left & right sides (front stays open to sunny hills) */}
      <OcclusionFadeGroup rules={LEFT_RAIL_RULES}>
        <mesh position={[-1.98, 0.34, 0.42]}>
          <boxGeometry args={[0.08, 0.055, 4.65]} />
          <meshStandardMaterial color="#875832" roughness={0.78} />
        </mesh>
        <mesh position={[-1.98, -0.26, 0.42]}>
          <boxGeometry args={[0.06, 0.045, 4.65]} />
          <meshStandardMaterial color="#875832" roughness={0.78} />
        </mesh>
        {[-1.4, -0.9, -0.4, 0.1, 0.6, 1.1, 1.6, 2.1].map((z, i) => (
          <mesh key={i} position={[-1.98, 0.04, z]}>
            <boxGeometry args={[0.032, 0.58, 0.032]} />
            <meshStandardMaterial color="#a67447" roughness={0.82} />
          </mesh>
        ))}
      </OcclusionFadeGroup>

      <OcclusionFadeGroup rules={RIGHT_RAIL_RULES}>
        <mesh position={[1.98, 0.34, 0.42]}>
          <boxGeometry args={[0.08, 0.055, 4.65]} />
          <meshStandardMaterial color="#875832" roughness={0.78} />
        </mesh>
        <mesh position={[1.98, -0.26, 0.42]}>
          <boxGeometry args={[0.06, 0.045, 4.65]} />
          <meshStandardMaterial color="#875832" roughness={0.78} />
        </mesh>
        {[-1.4, -0.9, -0.4, 0.1, 0.6, 1.1, 1.6, 2.1].map((z, i) => (
          <mesh key={i} position={[1.98, 0.04, z]}>
            <boxGeometry args={[0.032, 0.58, 0.032]} />
            <meshStandardMaterial color="#a67447" roughness={0.82} />
          </mesh>
        ))}
      </OcclusionFadeGroup>

      {/* Low front garden curb & step rail */}
      <OcclusionFadeGroup rules={FRONT_RAIL_RULES}>
        <mesh position={[0, FLOOR_Y + 0.035, -1.98]}>
          <boxGeometry args={[4.15, 0.07, 0.14]} />
          <meshStandardMaterial color="#7d4f2b" roughness={0.82} />
        </mesh>
      </OcclusionFadeGroup>

      {/* 4 Timber corner posts with classic carpenter knee braces */}
      {[
        { x: -1.98, z: -1.92, bx: 1, bz: 1, rules: postFL },
        { x: 1.98, z: -1.92, bx: -1, bz: 1, rules: postFR },
        { x: -1.98, z: 2.75, bx: 1, bz: -1, rules: postBL },
        { x: 1.98, z: 2.75, bx: -1, bz: -1, rules: postBR },
      ].map((p, idx) => (
        <OcclusionFadeGroup key={idx} rules={p.rules}>
          <mesh position={[p.x, (FLOOR_Y + CEILING_Y) / 2, p.z]}>
            <boxGeometry args={[0.13, CEILING_Y - FLOOR_Y, 0.13]} />
            <meshStandardMaterial color="#82532e" roughness={0.8} />
          </mesh>
          {/* Knee brace along X */}
          <mesh position={[p.x + p.bx * 0.22, CEILING_Y - 0.18, p.z]} rotation={[0, 0, p.bx * Math.PI / 4]}>
            <boxGeometry args={[0.07, 0.52, 0.07]} />
            <meshStandardMaterial color="#784a28" roughness={0.82} />
          </mesh>
          {/* Knee brace along Z */}
          <mesh position={[p.x, CEILING_Y - 0.18, p.z + p.bz * 0.22]} rotation={[-p.bz * Math.PI / 4, 0, 0]}>
            <boxGeometry args={[0.07, 0.52, 0.07]} />
            <meshStandardMaterial color="#784a28" roughness={0.82} />
          </mesh>
        </OcclusionFadeGroup>
      ))}

      {/* Terracotta potted plants on deck corners */}
      {[
        { pos: [-1.55, -1.48] as const, rules: potLeft, scale: 1.0 },
        { pos: [1.55, -1.45] as const, rules: potRight, scale: 0.85 },
      ].map((pot, i) => (
        <OcclusionFadeGroup key={i} rules={pot.rules}>
          <group position={[pot.pos[0], FLOOR_Y, pot.pos[1]]} scale={pot.scale}>
            <mesh position={[0, 0.17, 0]}>
              <cylinderGeometry args={[0.18, 0.13, 0.34, 18]} />
              <meshStandardMaterial color="#b85d3b" roughness={0.82} />
            </mesh>
            <mesh position={[0, 0.34, 0]}>
              <cylinderGeometry args={[0.195, 0.185, 0.05, 18]} />
              <meshStandardMaterial color="#c46642" roughness={0.8} />
            </mesh>
            <mesh position={[0, 0.48, 0]}>
              <dodecahedronGeometry args={[0.20, 1]} />
              <meshStandardMaterial color="#4a8742" roughness={0.85} />
            </mesh>
            <mesh position={[0.10, 0.54, 0.06]}>
              <dodecahedronGeometry args={[0.14, 1]} />
              <meshStandardMaterial color="#5ea14f" roughness={0.85} />
            </mesh>
          </group>
        </OcclusionFadeGroup>
      ))}

      {/* Sunlit garden house back wall with French window (visible when orbiting around) */}
      <OcclusionFadeGroup rules={BACK_WALL_RULES}>
        <group position={[0, 0, 2.84]}>
          <mesh position={[-1.45, (FLOOR_Y + CEILING_Y) / 2, 0]}>
            <boxGeometry args={[1.2, CEILING_Y - FLOOR_Y, 0.14]} />
            <meshStandardMaterial color="#d9cfb8" roughness={0.88} />
          </mesh>
          <mesh position={[1.45, (FLOOR_Y + CEILING_Y) / 2, 0]}>
            <boxGeometry args={[1.2, CEILING_Y - FLOOR_Y, 0.14]} />
            <meshStandardMaterial color="#d9cfb8" roughness={0.88} />
          </mesh>
          <mesh position={[0, CEILING_Y - 0.18, 0]}>
            <boxGeometry args={[1.75, 0.36, 0.14]} />
            <meshStandardMaterial color="#d9cfb8" roughness={0.88} />
          </mesh>
          <mesh position={[0, FLOOR_Y + 0.38, 0]}>
            <boxGeometry args={[1.75, 0.76, 0.14]} />
            <meshStandardMaterial color="#c7b89c" roughness={0.88} />
          </mesh>
          {/* Warm garden house window */}
          <mesh position={[0, 0.98, 0.02]}>
            <planeGeometry args={[1.65, 1.32]} />
            <meshStandardMaterial color="#fff1d6" emissive="#ffd99e" emissiveIntensity={0.28} roughness={0.2} side={THREE.DoubleSide} />
          </mesh>
          {/* Wood window muntins */}
          <mesh position={[0, 0.98, -0.01]}>
            <boxGeometry args={[0.045, 1.35, 0.06]} />
            <meshStandardMaterial color="#82532e" roughness={0.78} />
          </mesh>
          <mesh position={[0, 0.98, -0.01]}>
            <boxGeometry args={[1.68, 0.045, 0.06]} />
            <meshStandardMaterial color="#82532e" roughness={0.78} />
          </mesh>
        </group>
      </OcclusionFadeGroup>
    </group>
  )
}

/* ───────────────────────── 3. Florida Swamp House (Sunset) ───────────────────────── */

function SwampHouse() {
  const postFL = useMemo(() => postRules(-1.98, -1.92), [])
  const postFR = useMemo(() => postRules(1.98, -1.92), [])
  const postBL = useMemo(() => postRules(-1.98, 2.75), [])
  const postBR = useMemo(() => postRules(1.98, 2.75), [])

  return (
    <group>
      {/* Rustic cypress timber porch roof with corrugated tin underside & draped Spanish moss */}
      <OcclusionFadeGroup rules={CEILING_RULES}>
        {/* Central rough-sawn cypress ceiling beam */}
        <mesh position={[0, CEILING_Y + 0.055, 0.42]}>
          <boxGeometry args={[0.14, 0.11, 5.05]} />
          <meshStandardMaterial color="#594a3e" roughness={0.92} />
        </mesh>
        {/* Cross timber joists */}
        {[-1.85, -0.95, 0, 0.95, 1.85, 2.65].map((z, i) => (
          <mesh key={i} position={[0, CEILING_Y + 0.07, z]}>
            <boxGeometry args={[4.45, 0.09, 0.09]} />
            <meshStandardMaterial color="#615245" roughness={0.92} />
          </mesh>
        ))}
        {/* Corrugated metal tin roof underside catching warm sunset reflections */}
        <mesh position={[0, CEILING_Y + 0.13, 0.42]}>
          <boxGeometry args={[4.68, 0.035, 5.25]} />
          <meshStandardMaterial color="#5b6268" metalness={0.62} roughness={0.48} />
        </mesh>
        {/* Subtle corrugation ribs */}
        {[-1.9, -1.4, -0.9, -0.4, 0.1, 0.6, 1.1, 1.6, 2.1].map((x, i) => (
          <mesh key={i} position={[x, CEILING_Y + 0.112, 0.42]}>
            <boxGeometry args={[0.06, 0.015, 5.2]} />
            <meshStandardMaterial color="#494f55" metalness={0.65} roughness={0.5} />
          </mesh>
        ))}
        {/* Draped silvery-sage Spanish moss tendrils hanging from outer porch eaves */}
        {[
          [-1.82, CEILING_Y - 0.14, -1.98, 0.30, 0.07],
          [-1.58, CEILING_Y - 0.10, -2.01, 0.22, 0.055],
          [-1.95, CEILING_Y - 0.22, -1.78, 0.36, 0.06],
          [1.82, CEILING_Y - 0.15, -1.98, 0.32, 0.075],
          [1.60, CEILING_Y - 0.09, -2.00, 0.20, 0.05],
        ].map(([mx, my, mz, mh, mr], i) => (
          <mesh key={i} position={[mx, my, mz]}>
            <coneGeometry args={[mr, mh, 6]} />
            <meshStandardMaterial color="#6a7563" roughness={0.95} />
          </mesh>
        ))}
      </OcclusionFadeGroup>

      {/* Weathered cypress stilt porch deck & bayou pilings */}
      <OcclusionFadeGroup rules={FLOOR_RULES}>
        <mesh position={[0, FLOOR_Y - 0.075, 0.42]} receiveShadow>
          <boxGeometry args={[4.45, 0.15, 5.05]} />
          <meshStandardMaterial color="#66584b" roughness={0.92} />
        </mesh>
        {/* Rustic board seams */}
        {[-1.65, -1.1, -0.55, 0, 0.55, 1.1, 1.65].map((x, i) => (
          <mesh key={i} position={[x, FLOOR_Y + 0.002, 0.42]}>
            <boxGeometry args={[0.02, 0.004, 4.95]} />
            <meshStandardMaterial color="#382f28" roughness={0.95} />
          </mesh>
        ))}
        {/* Heavy round cypress stilt pilings descending into bayou water */}
        {[
          [-1.95, -1.9],
          [1.95, -1.9],
          [-1.95, 0.5],
          [1.95, 0.5],
          [-1.95, 2.7],
          [1.95, 2.7],
        ].map(([px, pz], i) => (
          <mesh key={i} position={[px, FLOOR_Y - 0.72, pz]}>
            <cylinderGeometry args={[0.10, 0.11, 1.3, 12]} />
            <meshStandardMaterial color="#42372e" roughness={0.95} />
          </mesh>
        ))}
      </OcclusionFadeGroup>

      {/* Rustic cypress porch railing (front & sides) */}
      <OcclusionFadeGroup rules={FRONT_RAIL_RULES}>
        <mesh position={[0, 0.35, -1.94]}>
          <boxGeometry args={[4.05, 0.06, 0.085]} />
          <meshStandardMaterial color="#5e4f42" roughness={0.92} />
        </mesh>
        <mesh position={[0, 0.0, -1.94]}>
          <boxGeometry args={[4.05, 0.045, 0.05]} />
          <meshStandardMaterial color="#54463a" roughness={0.92} />
        </mesh>
        {[-1.3, -0.65, 0, 0.65, 1.3].map((x, i) => (
          <mesh key={i} position={[x, -0.02, -1.94]}>
            <boxGeometry args={[0.045, 0.76, 0.045]} />
            <meshStandardMaterial color="#594a3d" roughness={0.92} />
          </mesh>
        ))}
      </OcclusionFadeGroup>

      <OcclusionFadeGroup rules={LEFT_RAIL_RULES}>
        <mesh position={[-1.98, 0.35, 0.42]}>
          <boxGeometry args={[0.085, 0.06, 4.7]} />
          <meshStandardMaterial color="#5e4f42" roughness={0.92} />
        </mesh>
        <mesh position={[-1.98, 0.0, 0.42]}>
          <boxGeometry args={[0.05, 0.045, 4.7]} />
          <meshStandardMaterial color="#54463a" roughness={0.92} />
        </mesh>
      </OcclusionFadeGroup>

      <OcclusionFadeGroup rules={RIGHT_RAIL_RULES}>
        <mesh position={[1.98, 0.35, 0.42]}>
          <boxGeometry args={[0.085, 0.06, 4.7]} />
          <meshStandardMaterial color="#5e4f42" roughness={0.92} />
        </mesh>
        <mesh position={[1.98, 0.0, 0.42]}>
          <boxGeometry args={[0.05, 0.045, 4.7]} />
          <meshStandardMaterial color="#54463a" roughness={0.92} />
        </mesh>
      </OcclusionFadeGroup>

      {/* Front-left cypress post + warm glowing hurricane lantern */}
      <OcclusionFadeGroup rules={postFL}>
        <mesh position={[-1.98, (FLOOR_Y + CEILING_Y) / 2, -1.92]}>
          <boxGeometry args={[0.13, CEILING_Y - FLOOR_Y, 0.13]} />
          <meshStandardMaterial color="#57483c" roughness={0.94} />
        </mesh>
        {/* Wrought iron lantern arm */}
        <mesh position={[-1.78, 1.48, -1.86]}>
          <boxGeometry args={[0.32, 0.024, 0.024]} />
          <meshStandardMaterial color="#252424" metalness={0.75} roughness={0.5} />
        </mesh>
        {/* Hurricane lantern */}
        <group position={[-1.65, 1.32, -1.86]}>
          <mesh position={[0, 0.11, 0]}>
            <coneGeometry args={[0.085, 0.06, 12]} />
            <meshStandardMaterial color="#2c2927" metalness={0.65} roughness={0.5} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[0.052, 0.044, 0.15, 14]} />
            <meshStandardMaterial
              color="#ffe0a3"
              emissive="#ff952e"
              emissiveIntensity={2.4}
              roughness={0.2}
            />
          </mesh>
          <mesh position={[0, -0.095, 0]}>
            <cylinderGeometry args={[0.07, 0.075, 0.045, 14]} />
            <meshStandardMaterial color="#2c2927" metalness={0.65} roughness={0.5} />
          </mesh>
        </group>
      </OcclusionFadeGroup>
      <pointLight position={[-1.65, 1.32, -1.86]} color="#ff9d42" intensity={1.8} distance={5.5} decay={2} />

      {/* Remaining cypress corner posts */}
      {[
        { x: 1.98, z: -1.92, rules: postFR },
        { x: -1.98, z: 2.75, rules: postBL },
        { x: 1.98, z: 2.75, rules: postBR },
      ].map((p, idx) => (
        <OcclusionFadeGroup key={idx} rules={p.rules}>
          <mesh position={[p.x, (FLOOR_Y + CEILING_Y) / 2, p.z]}>
            <boxGeometry args={[0.13, CEILING_Y - FLOOR_Y, 0.13]} />
            <meshStandardMaterial color="#57483c" roughness={0.94} />
          </mesh>
        </OcclusionFadeGroup>
      ))}

      {/* Weathered cypress bayou cabin back wall with glowing screened window */}
      <OcclusionFadeGroup rules={BACK_WALL_RULES}>
        <group position={[0, 0, 2.84]}>
          <mesh position={[-1.4, (FLOOR_Y + CEILING_Y) / 2, 0]}>
            <boxGeometry args={[1.3, CEILING_Y - FLOOR_Y, 0.14]} />
            <meshStandardMaterial color="#594a3d" roughness={0.92} />
          </mesh>
          <mesh position={[1.4, (FLOOR_Y + CEILING_Y) / 2, 0]}>
            <boxGeometry args={[1.3, CEILING_Y - FLOOR_Y, 0.14]} />
            <meshStandardMaterial color="#594a3d" roughness={0.92} />
          </mesh>
          <mesh position={[0, CEILING_Y - 0.22, 0]}>
            <boxGeometry args={[1.55, 0.44, 0.14]} />
            <meshStandardMaterial color="#594a3d" roughness={0.92} />
          </mesh>
          <mesh position={[0, FLOOR_Y + 0.48, 0]}>
            <boxGeometry args={[1.55, 0.96, 0.14]} />
            <meshStandardMaterial color="#524438" roughness={0.92} />
          </mesh>
          {/* Warm porch cabin window */}
          <mesh position={[0, 1.06, 0.02]}>
            <planeGeometry args={[1.48, 1.04]} />
            <meshStandardMaterial color="#ffd594" emissive="#ff993b" emissiveIntensity={0.7} roughness={0.3} side={THREE.DoubleSide} />
          </mesh>
          {/* Shutters */}
          <mesh position={[-0.90, 1.06, -0.07]}>
            <boxGeometry args={[0.32, 1.1, 0.035]} />
            <meshStandardMaterial color="#3c4f44" roughness={0.85} />
          </mesh>
          <mesh position={[0.90, 1.06, -0.07]}>
            <boxGeometry args={[0.32, 1.1, 0.035]} />
            <meshStandardMaterial color="#3c4f44" roughness={0.85} />
          </mesh>
        </group>
      </OcclusionFadeGroup>
    </group>
  )
}

/* ───────────────────────── 4. Japanese Veranda / Engawa (Forest Mist) ───────────────────────── */

function JapaneseVeranda() {
  const postFL = useMemo(() => postRules(-2.02, -1.88), [])
  const postFR = useMemo(() => postRules(2.02, -1.88), [])
  const postBL = useMemo(() => postRules(-2.02, 2.75), [])
  const postBR = useMemo(() => postRules(2.02, 2.75), [])
  const bambooRules = useMemo(() => postRules(1.66, -1.52, 0.35), [])

  const tarukiX = [-1.85, -1.48, -1.11, -0.74, -0.37, 0, 0.37, 0.74, 1.11, 1.48, 1.85]

  return (
    <group>
      {/* Traditional dark-cedar hisashi eave ceiling with rhythmic taruki rafters */}
      <OcclusionFadeGroup rules={CEILING_RULES}>
        {/* Main dark cedar cross-beam right over the chime */}
        <mesh position={[0, CEILING_Y + 0.055, 0]}>
          <boxGeometry args={[4.5, 0.11, 0.13]} />
          <meshStandardMaterial color="#3b281c" roughness={0.76} />
        </mesh>
        {/* Front eave purlin */}
        <mesh position={[0, CEILING_Y + 0.055, -1.94]}>
          <boxGeometry args={[4.65, 0.11, 0.13]} />
          <meshStandardMaterial color="#3b281c" roughness={0.76} />
        </mesh>
        {/* Closely spaced traditional slender rafters (taruki) */}
        {tarukiX.map((x, i) => (
          <mesh key={i} position={[x, CEILING_Y + 0.10, 0.38]}>
            <boxGeometry args={[0.045, 0.055, 5.15]} />
            <meshStandardMaterial color="#4d3525" roughness={0.78} />
          </mesh>
        ))}
        {/* Hinoki wood ceiling soffit sheathing */}
        <mesh position={[0, CEILING_Y + 0.145, 0.38]}>
          <boxGeometry args={[4.75, 0.04, 5.3]} />
          <meshStandardMaterial color="#6e523a" roughness={0.8} />
        </mesh>
        {/* Dark tiled kawara roof fascia edge */}
        <mesh position={[0, CEILING_Y + 0.155, -2.22]}>
          <boxGeometry args={[4.85, 0.11, 0.12]} />
          <meshStandardMaterial color="#24272c" roughness={0.62} metalness={0.22} />
        </mesh>
      </OcclusionFadeGroup>

      {/* Warm polished hinoki engawa veranda floor + dark garden stepping stone */}
      <OcclusionFadeGroup rules={FLOOR_RULES}>
        <mesh position={[0, FLOOR_Y - 0.075, 0.45]} receiveShadow>
          <boxGeometry args={[4.45, 0.15, 4.95]} />
          <meshStandardMaterial color="#b38856" roughness={0.58} metalness={0.04} />
        </mesh>
        {/* Polished veranda board seams */}
        {[-1.55, -1.1, -0.65, -0.2, 0.25, 0.7, 1.15, 1.6].map((z, i) => (
          <mesh key={i} position={[0, FLOOR_Y + 0.002, z]}>
            <boxGeometry args={[4.35, 0.003, 0.012]} />
            <meshStandardMaterial color="#7d5b36" roughness={0.85} />
          </mesh>
        ))}
        {/* Dark cedar front veranda edge beam (kamachi) */}
        <mesh position={[0, FLOOR_Y - 0.04, -1.96]}>
          <boxGeometry args={[4.48, 0.18, 0.14]} />
          <meshStandardMaterial color="#422e20" roughness={0.7} />
        </mesh>
        {/* Dark river stepping stone (kutsunugi-ishi) just beyond front edge */}
        <mesh position={[-0.35, FLOOR_Y - 0.14, -2.36]} scale={[1.35, 0.35, 0.9]}>
          <dodecahedronGeometry args={[0.38, 1]} />
          <meshStandardMaterial color="#494f4c" roughness={0.92} />
        </mesh>
      </OcclusionFadeGroup>

      {/* Front-left dark cedar pillar + warm paper chochin lantern */}
      <OcclusionFadeGroup rules={postFL}>
        <mesh position={[-2.02, (FLOOR_Y + CEILING_Y) / 2, -1.88]}>
          <boxGeometry args={[0.125, CEILING_Y - FLOOR_Y, 0.125]} />
          <meshStandardMaterial color="#3b281c" roughness={0.76} />
        </mesh>
        {/* Hanging paper chochin lantern */}
        <group position={[-1.66, 1.56, -1.82]}>
          <mesh position={[0, 0.24, 0]}>
            <cylinderGeometry args={[0.004, 0.004, 0.36, 8]} />
            <meshStandardMaterial color="#2a221c" />
          </mesh>
          <mesh position={[0, 0.09, 0]}>
            <cylinderGeometry args={[0.06, 0.06, 0.022, 16]} />
            <meshStandardMaterial color="#261d17" roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.02, 0]}>
            <cylinderGeometry args={[0.088, 0.088, 0.21, 18]} />
            <meshStandardMaterial
              color="#fff4db"
              emissive="#ffca7a"
              emissiveIntensity={1.45}
              roughness={0.65}
            />
          </mesh>
          <mesh position={[0, -0.13, 0]}>
            <cylinderGeometry args={[0.06, 0.06, 0.022, 16]} />
            <meshStandardMaterial color="#261d17" roughness={0.7} />
          </mesh>
        </group>
      </OcclusionFadeGroup>
      <pointLight position={[-1.66, 1.54, -1.82]} color="#ffd28a" intensity={1.1} distance={4.5} decay={2} />

      {/* Remaining dark cedar posts */}
      {[
        { x: 2.02, z: -1.88, rules: postFR },
        { x: -2.02, z: 2.75, rules: postBL },
        { x: 2.02, z: 2.75, rules: postBR },
      ].map((p, idx) => (
        <OcclusionFadeGroup key={idx} rules={p.rules}>
          <mesh position={[p.x, (FLOOR_Y + CEILING_Y) / 2, p.z]}>
            <boxGeometry args={[0.125, CEILING_Y - FLOOR_Y, 0.125]} />
            <meshStandardMaterial color="#3b281c" roughness={0.76} />
          </mesh>
        </OcclusionFadeGroup>
      ))}

      {/* Right-corner slender green bamboo accent & stone water basin */}
      <OcclusionFadeGroup rules={bambooRules}>
        <group position={[1.66, FLOOR_Y, -1.52]}>
          <mesh position={[0, 0.12, 0]}>
            <cylinderGeometry args={[0.20, 0.16, 0.24, 16]} />
            <meshStandardMaterial color="#585e5a" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.242, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.16, 16]} />
            <meshStandardMaterial color="#6e8c87" metalness={0.35} roughness={0.12} />
          </mesh>
          {[
            [0.24, 0.06, 1.55, 0.018],
            [0.31, -0.02, 1.85, 0.016],
            [0.20, -0.08, 1.32, 0.015],
          ].map(([bx, bz, bh, br], i) => (
            <mesh key={i} position={[bx, bh / 2, bz]}>
              <cylinderGeometry args={[br, br * 1.1, bh, 10]} />
              <meshStandardMaterial color={i === 1 ? '#5b824a' : '#4a6e3e'} roughness={0.62} />
            </mesh>
          ))}
        </group>
      </OcclusionFadeGroup>

      {/* Authentic Shoji sliding paper screens along the back wall (visible when orbiting around) */}
      <OcclusionFadeGroup rules={BACK_WALL_RULES}>
        <group position={[0, 0, 2.82]}>
          {/* Translucent warm backlit washi paper screen */}
          <mesh position={[0, (FLOOR_Y + CEILING_Y) / 2, 0.02]}>
            <planeGeometry args={[4.0, CEILING_Y - FLOOR_Y - 0.12]} />
            <meshStandardMaterial
              color="#f5ecd6"
              emissive="#ffe0a8"
              emissiveIntensity={0.35}
              roughness={0.85}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Dark cedar kumiko vertical stiles */}
          {[-2.0, -1.0, 0, 1.0, 2.0].map((x, i) => (
            <mesh key={`sv-${i}`} position={[x, (FLOOR_Y + CEILING_Y) / 2, -0.01]}>
              <boxGeometry args={[0.055, CEILING_Y - FLOOR_Y, 0.05]} />
              <meshStandardMaterial color="#3b281c" roughness={0.75} />
            </mesh>
          ))}
          {/* Fine vertical lattice bars */}
          {[-1.5, -0.5, 0.5, 1.5].map((x, i) => (
            <mesh key={`sfv-${i}`} position={[x, (FLOOR_Y + CEILING_Y) / 2, -0.005]}>
              <boxGeometry args={[0.018, CEILING_Y - FLOOR_Y, 0.022]} />
              <meshStandardMaterial color="#4a3324" roughness={0.78} />
            </mesh>
          ))}
          {/* Horizontal kumiko lattice rails */}
          {[FLOOR_Y + 0.35, 0.3, 0.72, 1.14, 1.56, CEILING_Y - 0.05].map((y, i) => (
            <mesh key={`sh-${i}`} position={[0, y, -0.005]}>
              <boxGeometry args={[4.05, i === 0 ? 0.08 : 0.022, 0.026]} />
              <meshStandardMaterial color="#3b281c" roughness={0.76} />
            </mesh>
          ))}
        </group>
      </OcclusionFadeGroup>
    </group>
  )
}

/* ───────────────────────── 5. Sailing Boat (Aurora) ───────────────────────── */

function SailingBoat() {
  const postFL = useMemo(() => postRules(-1.82, -1.65), [])
  const postFR = useMemo(() => postRules(1.82, -1.65), [])
  const postBL = useMemo(() => postRules(-1.92, 2.55), [])
  const postBR = useMemo(() => postRules(1.92, 2.55), [])
  const buoyRules = useMemo(() => postRules(-1.84, -0.45, 0.35), [])

  return (
    <group>
      {/* Overhead sailboat boom spar + stainless bimini canopy frame */}
      <OcclusionFadeGroup rules={CEILING_RULES}>
        {/* Main varnished teak/aluminum boom spar directly over the chime */}
        <mesh position={[0, CEILING_Y + 0.045, 0.35]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.048, 0.052, 4.95, 18]} />
          <meshStandardMaterial color="#e3e8ee" metalness={0.55} roughness={0.32} />
        </mesh>
        {/* Brass boom fitting collar right where chime hangs */}
        <mesh position={[0, CEILING_Y + 0.045, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.056, 0.056, 0.10, 18]} />
          <meshStandardMaterial color="#d4af5a" metalness={0.88} roughness={0.25} />
        </mesh>
        {/* Marine navy canvas cockpit bimini roof panel */}
        <mesh position={[0, CEILING_Y + 0.13, 0.45]}>
          <boxGeometry args={[3.95, 0.03, 4.55]} />
          <meshStandardMaterial color="#182a42" roughness={0.88} />
        </mesh>
        {/* Stainless steel bimini transverse support bows */}
        {[-1.55, 0.45, 2.45].map((z, i) => (
          <mesh key={i} position={[0, CEILING_Y + 0.10, z]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.018, 0.018, 3.85, 12]} />
            <meshStandardMaterial color="#cfd6df" metalness={0.92} roughness={0.18} />
          </mesh>
        ))}
        {/* Fore-and-aft stainless canopy rails */}
        {[-1.88, 1.88].map((x, i) => (
          <mesh key={i} position={[x, CEILING_Y + 0.10, 0.45]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.018, 0.018, 4.45, 12]} />
            <meshStandardMaterial color="#cfd6df" metalness={0.92} roughness={0.18} />
          </mesh>
        ))}
      </OcclusionFadeGroup>

      {/* Teak-and-holly sailboat deck with mahogany coaming and dark marine hull */}
      <OcclusionFadeGroup rules={FLOOR_RULES}>
        {/* Main teak cockpit deck */}
        <mesh position={[0, FLOOR_Y - 0.07, 0.4]} receiveShadow>
          <boxGeometry args={[3.9, 0.14, 4.8]} />
          <meshStandardMaterial color="#8f633d" roughness={0.68} />
        </mesh>
        {/* Dark caulked teak deck planking seams */}
        {[-1.5, -1.1, -0.7, -0.3, 0.1, 0.5, 0.9, 1.3, 1.7].map((x, i) => (
          <mesh key={i} position={[x, FLOOR_Y + 0.002, 0.4]}>
            <boxGeometry args={[0.014, 0.003, 4.68]} />
            <meshStandardMaterial color="#2b1e14" roughness={0.85} />
          </mesh>
        ))}
        {/* Raised varnished mahogany gunwale coaming around perimeter */}
        <mesh position={[0, FLOOR_Y + 0.07, -1.94]}>
          <boxGeometry args={[3.95, 0.14, 0.12]} />
          <meshStandardMaterial color="#592c1c" roughness={0.42} metalness={0.08} />
        </mesh>
        <mesh position={[-1.92, FLOOR_Y + 0.07, 0.4]}>
          <boxGeometry args={[0.12, 0.14, 4.8]} />
          <meshStandardMaterial color="#592c1c" roughness={0.42} metalness={0.08} />
        </mesh>
        <mesh position={[1.92, FLOOR_Y + 0.07, 0.4]}>
          <boxGeometry args={[0.12, 0.14, 4.8]} />
          <meshStandardMaterial color="#592c1c" roughness={0.42} metalness={0.08} />
        </mesh>
        {/* Navy marine hull sides below deck */}
        <mesh position={[0, FLOOR_Y - 0.44, 0.4]}>
          <boxGeometry args={[3.92, 0.62, 4.82]} />
          <meshStandardMaterial color="#162438" roughness={0.45} metalness={0.18} />
        </mesh>
        {/* Coiled tan hemp rope on deck corner */}
        <group position={[1.38, FLOOR_Y + 0.025, -1.42]}>
          {[0.18, 0.13, 0.08].map((r, i) => (
            <mesh key={i} rotation={[Math.PI / 2, 0, 0]} position={[0, i * 0.012, 0]}>
              <torusGeometry args={[r, 0.018, 8, 22]} />
              <meshStandardMaterial color="#c2a77c" roughness={0.92} />
            </mesh>
          ))}
        </group>
      </OcclusionFadeGroup>

      {/* Stainless steel marine stanchions & taut double wire lifelines */}
      <OcclusionFadeGroup rules={FRONT_RAIL_RULES}>
        {[0.32, 0.02].map((y, i) => (
          <mesh key={i} position={[0, y, -1.94]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.008, 0.008, 3.85, 8]} />
            <meshStandardMaterial color="#dce2ea" metalness={0.92} roughness={0.18} />
          </mesh>
        ))}
        {[-1.2, 0, 1.2].map((x, i) => (
          <mesh key={i} position={[x, -0.02, -1.94]}>
            <cylinderGeometry args={[0.016, 0.018, 0.74, 10]} />
            <meshStandardMaterial color="#cfd6df" metalness={0.92} roughness={0.2} />
          </mesh>
        ))}
      </OcclusionFadeGroup>

      <OcclusionFadeGroup rules={LEFT_RAIL_RULES}>
        {[0.32, 0.02].map((y, i) => (
          <mesh key={i} position={[-1.92, y, 0.42]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 4.65, 8]} />
            <meshStandardMaterial color="#dce2ea" metalness={0.92} roughness={0.18} />
          </mesh>
        ))}
        {[-0.6, 0.6, 1.8].map((z, i) => (
          <mesh key={i} position={[-1.92, -0.02, z]}>
            <cylinderGeometry args={[0.016, 0.018, 0.74, 10]} />
            <meshStandardMaterial color="#cfd6df" metalness={0.92} roughness={0.2} />
          </mesh>
        ))}
      </OcclusionFadeGroup>

      <OcclusionFadeGroup rules={RIGHT_RAIL_RULES}>
        {[0.32, 0.02].map((y, i) => (
          <mesh key={i} position={[1.92, y, 0.42]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 4.65, 8]} />
            <meshStandardMaterial color="#dce2ea" metalness={0.92} roughness={0.18} />
          </mesh>
        ))}
        {[-0.6, 0.6, 1.8].map((z, i) => (
          <mesh key={i} position={[1.92, -0.02, z]}>
            <cylinderGeometry args={[0.016, 0.018, 0.74, 10]} />
            <meshStandardMaterial color="#cfd6df" metalness={0.92} roughness={0.2} />
          </mesh>
        ))}
      </OcclusionFadeGroup>

      {/* Stainless bimini support tubes + brass nautical bulkhead lamp */}
      {[
        { x: -1.86, z: -1.65, rules: postFL, hasLamp: true },
        { x: 1.86, z: -1.65, rules: postFR, hasLamp: false },
        { x: -1.86, z: 2.55, rules: postBL, hasLamp: false },
        { x: 1.86, z: 2.55, rules: postBR, hasLamp: false },
      ].map((p, idx) => (
        <OcclusionFadeGroup key={idx} rules={p.rules}>
          <mesh position={[p.x, (FLOOR_Y + CEILING_Y + 0.1) / 2, p.z]}>
            <cylinderGeometry args={[0.022, 0.024, CEILING_Y - FLOOR_Y + 0.1, 12]} />
            <meshStandardMaterial color="#d2d9e2" metalness={0.92} roughness={0.18} />
          </mesh>
          {p.hasLamp && (
            <group position={[p.x + 0.12, 1.48, p.z]}>
              <mesh position={[0, 0.07, 0]}>
                <cylinderGeometry args={[0.055, 0.055, 0.03, 14]} />
                <meshStandardMaterial color="#d4af5a" metalness={0.88} roughness={0.25} />
              </mesh>
              <mesh>
                <cylinderGeometry args={[0.044, 0.044, 0.12, 14]} />
                <meshStandardMaterial color="#ffe6b8" emissive="#ffb85c" emissiveIntensity={2.0} roughness={0.2} />
              </mesh>
              <mesh position={[0, -0.07, 0]}>
                <cylinderGeometry args={[0.055, 0.055, 0.03, 14]} />
                <meshStandardMaterial color="#d4af5a" metalness={0.88} roughness={0.25} />
              </mesh>
            </group>
          )}
        </OcclusionFadeGroup>
      ))}
      <pointLight position={[-1.74, 1.48, -1.65]} color="#ffbe6b" intensity={1.3} distance={4.5} decay={2} />

      {/* Classic red-and-white marine lifebuoy mounted on the port rail */}
      <OcclusionFadeGroup rules={buoyRules}>
        <group position={[-1.86, 0.06, -0.45]} rotation={[0, Math.PI / 2, 0]}>
          <mesh>
            <torusGeometry args={[0.22, 0.055, 12, 24]} />
            <meshStandardMaterial color="#d43f35" roughness={0.55} />
          </mesh>
          {[0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((a, i) => (
            <mesh key={i} position={[Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0]} rotation={[0, 0, a]}>
              <boxGeometry args={[0.115, 0.075, 0.115]} />
              <meshStandardMaterial color="#f2f4f7" roughness={0.5} />
            </mesh>
          ))}
        </group>
      </OcclusionFadeGroup>

      {/* Sailboat cabin bulkhead with glowing warm brass portholes (visible when orbiting around) */}
      <OcclusionFadeGroup rules={BACK_WALL_RULES}>
        <group position={[0, 0, 2.78]}>
          {/* White gelcoat cabin house */}
          <mesh position={[0, 0.55, 0]}>
            <boxGeometry args={[3.75, 1.95, 0.18]} />
            <meshStandardMaterial color="#dde3ea" roughness={0.42} metalness={0.08} />
          </mesh>
          {/* Teak companionway hatch door */}
          <mesh position={[0, 0.35, -0.095]}>
            <boxGeometry args={[0.92, 1.48, 0.04]} />
            <meshStandardMaterial color="#6e3d24" roughness={0.55} />
          </mesh>
          {/* Glowing brass portholes */}
          {[-1.15, 1.15].map((x, i) => (
            <group key={i} position={[x, 0.88, -0.10]}>
              <mesh>
                <torusGeometry args={[0.19, 0.032, 12, 24]} />
                <meshStandardMaterial color="#d4af5a" metalness={0.9} roughness={0.24} />
              </mesh>
              <mesh position={[0, 0, 0.01]} rotation={[0, Math.PI, 0]}>
                <circleGeometry args={[0.175, 20]} />
                <meshStandardMaterial
                  color="#ffe0a8"
                  emissive="#ffa84c"
                  emissiveIntensity={1.2}
                  roughness={0.2}
                  side={THREE.DoubleSide}
                />
              </mesh>
            </group>
          ))}
        </group>
      </OcclusionFadeGroup>
    </group>
  )
}

/* ───────────────────────── Root Surrounding Switcher ───────────────────────── */

export function Surrounding({ skybox }: { skybox: SkyboxId }) {
  if (skybox === 'none') return null

  return (
    <group>
      <CeilingMount skybox={skybox} />
      {skybox === 'night' && <CityBalcony />}
      {skybox === 'day' && <GardenHouse />}
      {skybox === 'sunset' && <SwampHouse />}
      {skybox === 'forest' && <JapaneseVeranda />}
      {skybox === 'aurora' && <SailingBoat />}
    </group>
  )
}
