export type SkyboxId = 'none' | 'night' | 'day' | 'sunset' | 'forest' | 'aurora'

export interface SkyboxLightConfig {
  ambientColor: string
  ambientIntensity: number
  hemiSky: string
  hemiGround: string
  hemiIntensity: number
  keyColor: string
  keyIntensity: number
  keyPosition: [number, number, number]
  rimColor: string
  rimIntensity: number
  rimPosition: [number, number, number]
}

export interface SkyboxLightformer {
  color: string
  intensity: number
  position: [number, number, number]
  scale: [number, number, number] | number
  form?: 'rect' | 'ring' | 'circle'
}

export interface SkyboxPreset {
  id: SkyboxId
  label: string
  shortLabel: string
  description: string
  /** -1 when skybox dome & surrounding are disabled ('none') */
  shaderIndex: number
  hasSkyDome: boolean
  hasSurrounding: boolean
  previewBackground: string
  fogColor: string
  fogNear: number
  fogFar: number
  contactShadowColor: string
  contactShadowOpacity: number
  lighting: SkyboxLightConfig
  lightformers: SkyboxLightformer[]
}

export const DEFAULT_SKYBOX: SkyboxId = 'none'

export const SKYBOXES: readonly SkyboxPreset[] = [
  {
    id: 'none',
    label: 'Off (Studio)',
    shortLabel: 'Off',
    description: 'Clean studio view without skybox or surrounding environment',
    shaderIndex: -1,
    hasSkyDome: false,
    hasSurrounding: false,
    previewBackground:
      'repeating-linear-gradient(-45deg, rgba(255, 255, 255, 0.04) 0px, rgba(255, 255, 255, 0.04) 4px, transparent 4px, transparent 8px), ' +
      'linear-gradient(180deg, #0d121c 0%, #090c12 100%)',
    fogColor: '#0b0e14',
    fogNear: 4,
    fogFar: 12,
    contactShadowColor: '#000000',
    contactShadowOpacity: 0.4,
    lighting: {
      ambientColor: '#ffffff',
      ambientIntensity: 0.55,
      hemiSky: '#eef4ff',
      hemiGround: '#4a5568',
      hemiIntensity: 0.9,
      keyColor: '#ffffff',
      keyIntensity: 2.4,
      keyPosition: [3, 6, 4],
      rimColor: '#dce8ff',
      rimIntensity: 1.15,
      rimPosition: [-4, 3, 3],
    },
    lightformers: [
      { form: 'rect', color: '#ffffff', intensity: 3.6, position: [5, 2.5, 5], scale: [9, 5, 1] },
      { form: 'rect', color: '#e6f0ff', intensity: 2.8, position: [-5, 2, 4], scale: [9, 5, 1] },
      { form: 'rect', color: '#fff2e0', intensity: 2.6, position: [5, 1.5, -5], scale: [9, 5, 1] },
      { form: 'rect', color: '#d8e6ff', intensity: 2.2, position: [-5, 2.5, -5], scale: [9, 5, 1] },
      { form: 'ring', color: '#f5f8ff', intensity: 2.4, position: [0, 7, 0], scale: 10 },
      { form: 'rect', color: '#8a94a6', intensity: 1.2, position: [0, -6, 0], scale: [14, 14, 1] },
    ],
  },
  {
    id: 'night',
    label: 'City Balcony · Night',
    shortLabel: 'Balcony',
    description: 'Urban high-rise balcony under a starry midnight sky with distant city glow',
    shaderIndex: 0,
    hasSkyDome: true,
    hasSurrounding: true,
    previewBackground:
      'radial-gradient(circle at 72% 28%, rgba(226, 238, 255, 0.95) 0%, rgba(164, 198, 255, 0.35) 14%, transparent 34%), ' +
      'radial-gradient(1.5px 1.5px at 22% 22%, #fff 90%, transparent 100%), ' +
      'radial-gradient(1px 1px at 45% 36%, #cfe2ff 90%, transparent 100%), ' +
      'radial-gradient(1px 1px at 84% 52%, #fff 90%, transparent 100%), ' +
      'linear-gradient(180deg, #040813 0%, #0b162c 62%, #1c2f4f 84%, #10141c 100%)',
    fogColor: '#0b1222',
    fogNear: 7,
    fogFar: 20,
    contactShadowColor: '#02040a',
    contactShadowOpacity: 0.45,
    lighting: {
      ambientColor: '#b4c9f2',
      ambientIntensity: 0.36,
      hemiSky: '#4465a3',
      hemiGround: '#1a1e28',
      hemiIntensity: 0.6,
      keyColor: '#d9e7ff',
      keyIntensity: 2.0,
      keyPosition: [3, 6, 4],
      rimColor: '#ffbe78',
      rimIntensity: 0.85,
      rimPosition: [-3, 2.5, 4],
    },
    lightformers: [
      { form: 'circle', color: '#e6f0ff', intensity: 4.8, position: [4, 6, 4], scale: 4.0 },
      { form: 'rect', color: '#8bb4ff', intensity: 2.6, position: [-6, 2.2, -3], scale: [9, 4, 1] },
      { form: 'rect', color: '#ffd094', intensity: 2.8, position: [3, 1.8, 6], scale: [9, 4, 1] },
      { form: 'rect', color: '#a8c4f0', intensity: 2.0, position: [6, 1.8, -4], scale: [8, 4, 1] },
      { form: 'ring', color: '#4d6fa6', intensity: 1.6, position: [0, 8, 0], scale: 9 },
    ],
  },
  {
    id: 'day',
    label: 'Garden House · Day',
    shortLabel: 'Garden',
    description: 'Sunny timber garden pavilion framed by clouds, vines, and alpine hills',
    shaderIndex: 1,
    hasSkyDome: true,
    hasSurrounding: true,
    previewBackground:
      'radial-gradient(circle at 74% 26%, rgba(255, 252, 232, 0.98) 0%, rgba(255, 235, 175, 0.45) 18%, transparent 42%), ' +
      'linear-gradient(180deg, #1655a4 0%, #4b9ee8 52%, #c9e7ff 78%, #3d634a 82%, #7d5330 100%)',
    fogColor: '#b7daf5',
    fogNear: 8,
    fogFar: 24,
    contactShadowColor: '#2a1d12',
    contactShadowOpacity: 0.34,
    lighting: {
      ambientColor: '#e2f0ff',
      ambientIntensity: 0.42,
      hemiSky: '#8bc8ff',
      hemiGround: '#6e583b',
      hemiIntensity: 0.95,
      keyColor: '#fff6e3',
      keyIntensity: 2.7,
      keyPosition: [4, 6, 5],
      rimColor: '#99d1ff',
      rimIntensity: 0.7,
      rimPosition: [-5, 3, -3],
    },
    lightformers: [
      { form: 'circle', color: '#fff8e5', intensity: 6.0, position: [5, 6, 6], scale: 3.2 },
      { form: 'rect', color: '#ffffff', intensity: 2.6, position: [-5, 5, 3], scale: [8, 3, 1] },
      { form: 'rect', color: '#8ac8ff', intensity: 2.0, position: [0, 9, -2], scale: [12, 12, 1] },
      { form: 'rect', color: '#5b8055', intensity: 1.0, position: [0, -6, 0], scale: [14, 14, 1] },
    ],
  },
  {
    id: 'sunset',
    label: 'Swamp House · Sunset',
    shortLabel: 'Swamp',
    description: 'Florida cypress stilt porch with hurricane lantern over golden bayou waters',
    shaderIndex: 2,
    hasSkyDome: true,
    hasSurrounding: true,
    previewBackground:
      'radial-gradient(circle at 36% 68%, rgba(255, 235, 160, 0.98) 0%, rgba(255, 146, 68, 0.55) 20%, transparent 48%), ' +
      'linear-gradient(180deg, #1b1740 0%, #7d3258 42%, #df6e3c 70%, #ffc86b 81%, #382a24 85%, #161018 100%)',
    fogColor: '#7a4552',
    fogNear: 8,
    fogFar: 22,
    contactShadowColor: '#1a0c18',
    contactShadowOpacity: 0.4,
    lighting: {
      ambientColor: '#ffc0a0',
      ambientIntensity: 0.36,
      hemiSky: '#ff8e66',
      hemiGround: '#382924',
      hemiIntensity: 0.78,
      keyColor: '#ffb15e',
      keyIntensity: 2.6,
      keyPosition: [-5, 2.8, 4],
      rimColor: '#868ee0',
      rimIntensity: 0.8,
      rimPosition: [5, 4, -4],
    },
    lightformers: [
      { form: 'circle', color: '#ffd37a', intensity: 6.5, position: [-6, 2.2, -5], scale: 4.0 },
      { form: 'rect', color: '#ff7d4d', intensity: 3.0, position: [-6, 1.5, 4], scale: [9, 2.5, 1] },
      { form: 'rect', color: '#8e5ab8', intensity: 1.8, position: [5, 6, 2], scale: [8, 4, 1] },
      { form: 'rect', color: '#f5b870', intensity: 1.4, position: [0, -5, -4], scale: [10, 4, 1] },
    ],
  },
  {
    id: 'forest',
    label: 'Japanese Veranda · Mist',
    shortLabel: 'Veranda',
    description: 'Traditional wooden engawa veranda with shoji screens facing a misty mountain dawn',
    shaderIndex: 3,
    hasSkyDome: true,
    hasSurrounding: true,
    previewBackground:
      'radial-gradient(circle at 68% 48%, rgba(252, 245, 224, 0.78) 0%, rgba(215, 228, 212, 0.3) 26%, transparent 52%), ' +
      'linear-gradient(180deg, #4b6d75 0%, #87aca8 48%, #d8e3d6 74%, #4f3a29 80%, #2b2017 100%)',
    fogColor: '#9eb6b1',
    fogNear: 7,
    fogFar: 20,
    contactShadowColor: '#1d1812',
    contactShadowOpacity: 0.36,
    lighting: {
      ambientColor: '#e3efe8',
      ambientIntensity: 0.44,
      hemiSky: '#cbe0da',
      hemiGround: '#544332',
      hemiIntensity: 0.9,
      keyColor: '#f7f1e1',
      keyIntensity: 2.0,
      keyPosition: [4, 5, 3],
      rimColor: '#f2d39b',
      rimIntensity: 0.7,
      rimPosition: [-3, 2.5, 4],
    },
    lightformers: [
      { form: 'circle', color: '#fcf7e8', intensity: 4.2, position: [5, 4, -5], scale: 5.0 },
      { form: 'rect', color: '#d7e8e2', intensity: 2.4, position: [-5, 5, 4], scale: [10, 4, 1] },
      { form: 'rect', color: '#f7e0b5', intensity: 1.8, position: [0, 3, 6], scale: [8, 4, 1] },
      { form: 'rect', color: '#3b3328', intensity: 0.9, position: [0, -6, 0], scale: [14, 14, 1] },
    ],
  },
  {
    id: 'aurora',
    label: 'Sailing Boat · Aurora',
    shortLabel: 'Boat',
    description: 'Teak sailboat deck under a boom spar illuminated by Northern Lights curtains',
    shaderIndex: 4,
    hasSkyDome: true,
    hasSurrounding: true,
    previewBackground:
      'radial-gradient(ellipse at 35% 38%, rgba(44, 245, 160, 0.75) 0%, rgba(36, 212, 226, 0.32) 34%, transparent 64%), ' +
      'radial-gradient(ellipse at 72% 28%, rgba(152, 74, 245, 0.58) 0%, transparent 55%), ' +
      'linear-gradient(180deg, #030916 0%, #091d33 58%, #10334a 79%, #4a3322 86%, #141c28 100%)',
    fogColor: '#0b1d2e',
    fogNear: 7,
    fogFar: 20,
    contactShadowColor: '#030810',
    contactShadowOpacity: 0.42,
    lighting: {
      ambientColor: '#9be8e0',
      ambientIntensity: 0.36,
      hemiSky: '#35c7b5',
      hemiGround: '#241b16',
      hemiIntensity: 0.68,
      keyColor: '#a6f7eb',
      keyIntensity: 1.95,
      keyPosition: [-3, 6, 4],
      rimColor: '#9b70ff',
      rimIntensity: 1.1,
      rimPosition: [4, 3, -4],
    },
    lightformers: [
      { form: 'rect', color: '#42f5ad', intensity: 4.2, position: [-5, 3.5, -4], scale: [11, 4, 1] },
      { form: 'rect', color: '#47e4f2', intensity: 3.4, position: [5, 2.5, 4], scale: [10, 4, 1] },
      { form: 'rect', color: '#a46bff', intensity: 3.0, position: [2, 7, -3], scale: [10, 4, 1] },
      { form: 'rect', color: '#ffe0ad', intensity: 2.6, position: [-2, 1.8, 6], scale: [8, 3.5, 1] },
    ],
  },
] as const

export const SKYBOX_IDS: readonly SkyboxId[] = SKYBOXES.map((s) => s.id)

const SKYBOX_MAP: Record<SkyboxId, SkyboxPreset> = Object.fromEntries(
  SKYBOXES.map((s) => [s.id, s])
) as Record<SkyboxId, SkyboxPreset>

export function isSkyboxId(value: unknown): value is SkyboxId {
  return typeof value === 'string' && value in SKYBOX_MAP
}

export function getSkyboxPreset(id?: string): SkyboxPreset {
  if (id && isSkyboxId(id)) return SKYBOX_MAP[id]
  return SKYBOX_MAP[DEFAULT_SKYBOX]
}
