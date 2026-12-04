/**
 * The generated plan as a furnished cut-away model (three.js): wood floors in the bedrooms, stone
 * in the living rooms, tiles in the bathrooms; walls cut at ceiling height with dark caps; glass in
 * the windows and the balcony slider; doors standing open; furniture in soft rounded shapes. It can
 * be turned and zoomed with the mouse. Loaded on demand: three.js is only downloaded when someone
 * opens the 3D view.
 *
 * Plan feet map to the scene with x across and z back; y is up.
 */
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { RoomKind } from './api'
import { OUTER, type Opening } from './architecture'
import { labelSize, labelSpot, type Item } from './furniture'
import { inward, type Scene } from './scene'

const WALL_HEIGHT = 7.5
const DOOR_HEIGHT = 6.8
const SILL = 1.6
const CAP = 0.22

const COLOR = {
  wall: '#f4f2ee',
  cap: '#55595e',
  wood: '#8a6446',
  darkWood: '#6b4b33',
  white: '#f7f5f1',
  marble: '#f1efea',
  granite: '#3e4144',
  steel: '#c2c6c9',
  green: ['#5d7c48', '#6f8f55', '#4f6c3e'],
  fabric: '#e6ded1',
}

// --- materials and textures -----------------------------------------------------------------

type Materials = {
  get(color: string, extra?: THREE.MeshStandardMaterialParameters): THREE.Material
  glass: THREE.Material
  all: Set<THREE.Material>
  textures: Set<THREE.Texture>
}

function materials(): Materials {
  const cache = new Map<string, THREE.Material>()
  const all = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#d9ecf2',
    transparent: true,
    opacity: 0.28,
    roughness: 0.05,
    depthWrite: false,
  })
  all.add(glass)
  return {
    get(color, extra = {}) {
      const key = color + JSON.stringify(extra)
      let m = cache.get(key)
      if (!m) {
        m = new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra })
        cache.set(key, m)
        all.add(m)
      }
      return m
    },
    glass,
    all,
    textures,
  }
}

/** A small seeded random, so every drawing of the same flat looks the same. */
function random(seed: number) {
  let s = Math.max(1, Math.round(seed)) % 2147483647
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

type Surface = 'wood' | 'stone' | 'tile' | 'deck' | 'rug'

/** A floor texture covering 8 ft x 8 ft, drawn on a canvas. */
function surfaceCanvas(kind: Surface): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  const rnd = random(kind.length * 977)
  const shade = (hex: string, amount: number) => {
    const n = parseInt(hex.slice(1), 16)
    const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v + amount)))
    return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`
  }
  if (kind === 'wood' || kind === 'deck') {
    const base = kind === 'wood' ? '#b48a62' : '#a88a68'
    const rows = kind === 'wood' ? 10 : 16
    const h = 512 / rows
    for (let r = 0; r < rows; r++) {
      let x = -rnd() * 300
      while (x < 512) {
        const len = 180 + rnd() * 220
        g.fillStyle = shade(base, (rnd() - 0.5) * 34)
        g.fillRect(x, r * h, len, h)
        g.globalAlpha = 0.25
        for (let k = 0; k < 6; k++) {
          g.strokeStyle = shade(base, -18 - rnd() * 14)
          g.beginPath()
          const y = r * h + rnd() * h
          g.moveTo(x, y)
          g.lineTo(x + len, y + (rnd() - 0.5) * 4)
          g.stroke()
        }
        g.globalAlpha = 1
        g.fillStyle = shade(base, -45)
        g.fillRect(x, r * h, 1.5, h)
        x += len
      }
      g.fillStyle = shade(base, -40)
      g.fillRect(0, r * h, 512, 1.5)
    }
  } else if (kind === 'stone' || kind === 'tile') {
    const base = kind === 'stone' ? '#ece6dc' : '#c9c4bc'
    const n = kind === 'stone' ? 4 : 8
    const s = 512 / n
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        g.fillStyle = shade(base, (rnd() - 0.5) * 10)
        g.fillRect(i * s, j * s, s, s)
      }
    g.strokeStyle = shade(base, -28)
    g.lineWidth = 2
    for (let i = 0; i <= n; i++) {
      g.beginPath()
      g.moveTo(i * s, 0)
      g.lineTo(i * s, 512)
      g.moveTo(0, i * s)
      g.lineTo(512, i * s)
      g.stroke()
    }
  } else {
    g.fillStyle = '#a9a49d'
    g.fillRect(0, 0, 512, 512)
    for (let k = 0; k < 9000; k++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(60,55,50,0.16)'
      g.fillRect(rnd() * 512, rnd() * 512, 2, 2)
    }
    g.strokeStyle = 'rgba(255,255,255,0.45)'
    g.lineWidth = 10
    g.strokeRect(14, 14, 484, 484)
  }
  return c
}

const FLOOR: Record<RoomKind, Surface> = {
  bedroom: 'wood',
  study: 'wood',
  living: 'stone',
  dining: 'stone',
  foyer: 'stone',
  kitchen: 'stone',
  utility: 'tile',
  bathroom: 'tile',
  balcony: 'deck',
}

// --- building blocks --------------------------------------------------------------------------

function box(w: number, h: number, d: number, material: THREE.Material, round = 0) {
  const r = Math.min(round, w / 2, h / 2, d / 2)
  const geometry =
    r > 0.001 ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function cylinder(
  rTop: number,
  rBottom: number,
  h: number,
  material: THREE.Material,
  segments = 20,
) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, segments), material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

/** Adds `object` to `group` at (x, y, z), y being the height of its centre. */
function put<T extends THREE.Object3D>(
  group: THREE.Group,
  object: T,
  x: number,
  y: number,
  z: number,
) {
  object.position.set(x, y, z)
  group.add(object)
  return object
}

function plant(m: Materials, scale = 1, pot = '#e8e2d8') {
  const g = new THREE.Group()
  const rnd = random(scale * 1000)
  put(g, cylinder(0.42 * scale, 0.32 * scale, scale, m.get(pot), 16), 0, 0.5 * scale, 0)
  for (let k = 0; k < 6; k++) {
    const leaf = new THREE.Mesh(
      new THREE.IcosahedronGeometry((0.38 + rnd() * 0.25) * scale, 1),
      m.get(COLOR.green[k % 3], { flatShading: true }),
    )
    leaf.castShadow = true
    const a = (k / 6) * Math.PI * 2
    put(
      g,
      leaf,
      Math.cos(a) * 0.35 * scale,
      (1.3 + rnd() * 0.9) * scale,
      Math.sin(a) * 0.35 * scale,
    )
  }
  return g
}

function lamp(m: Materials, height: number) {
  const g = new THREE.Group()
  put(g, cylinder(0.05, 0.05, height, m.get(COLOR.darkWood), 8), 0, height / 2, 0)
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.45, 0.65, 20, 1, true),
    m.get('#fff3dc', { emissive: '#ffd9a0', emissiveIntensity: 0.55, side: THREE.DoubleSide }),
  )
  put(g, shade, 0, height + 0.2, 0)
  return g
}

/** A piece of furniture in its own frame: x across, z towards the room (back at -d/2), y up. */
function model(item: Item, m: Materials): THREE.Group {
  const g = new THREE.Group()
  const { w, d } = item
  const back = -d / 2
  const front = d / 2
  const fabric = (c: string) => m.get(c, { roughness: 1 })
  switch (item.type) {
    case 'bed': {
      const accent = fabric(item.accent ?? '#8b9a77')
      put(g, box(w, 0.9, d, m.get(COLOR.darkWood), 0.08), 0, 0.45, 0)
      put(g, box(w, 3.2, 0.45, fabric('#d8cbb5'), 0.15), 0, 1.6, back + 0.22)
      put(g, box(w - 0.2, 0.7, d - 0.5, m.get(COLOR.white), 0.25), 0, 1.2, 0.2)
      put(
        g,
        box(w - 0.05, 0.28, d * 0.62, fabric('#efe8dc'), 0.12),
        0,
        1.62,
        front - d * 0.31 - 0.05,
      )
      put(g, box(w + 0.02, 0.32, d * 0.17, accent, 0.12), 0, 1.66, front - d * 0.22)
      const pw = (w - 0.9) / 2
      for (const s of [-1, 1]) {
        put(g, box(pw, 0.5, 1.0, m.get(COLOR.white), 0.22), s * (pw / 2 + 0.2), 1.8, back + 1.05)
        put(
          g,
          box(pw * 0.7, 0.8, 0.3, accent, 0.14),
          s * (pw / 2 + 0.15),
          1.95,
          back + 1.65,
        ).rotation.x = -0.35
      }
      put(g, box(w * 0.3, 0.6, 0.28, m.get(COLOR.white), 0.12), 0, 1.9, back + 1.95).rotation.x =
        -0.3
      break
    }
    case 'nightstand':
      put(g, box(w, 1.9, d, m.get(COLOR.wood), 0.06), 0, 0.95, 0)
      put(g, lamp(m, 0.9), 0, 1.9, 0)
      break
    case 'wardrobe': {
      put(g, box(w, 6.6, d, m.get(COLOR.wood), 0.04), 0, 3.3, 0)
      const doors = Math.max(2, Math.round(w / 2))
      for (let k = 1; k < doors; k++) {
        put(
          g,
          box(0.04, 6.3, 0.04, m.get(COLOR.darkWood)),
          -w / 2 + (k * w) / doors,
          3.3,
          front + 0.01,
        )
      }
      break
    }
    case 'sofa': {
      const cloth = fabric('#e7dfd2')
      put(g, box(w, 1.3, d, cloth, 0.3), 0, 0.65, 0)
      put(g, box(w - 1.2, 1.5, 0.8, cloth, 0.3), 0, 1.9, back + 0.4)
      for (const s of [-1, 1]) put(g, box(0.7, 1.9, d, cloth, 0.3), s * (w / 2 - 0.35), 0.95, 0)
      const seat = (w - 1.4) / 3
      for (let k = 0; k < 3; k++) {
        put(
          g,
          box(seat - 0.06, 0.45, d - 1.0, cloth, 0.18),
          -w / 2 + 0.7 + seat * (k + 0.5),
          1.5,
          0.35,
        )
      }
      ;['#7f927a', '#a7a196', '#7f927a'].forEach((c, k) => {
        const p = put(
          g,
          box(1.1, 1.1, 0.32, fabric(c), 0.15),
          -w / 2 + 1.3 + k * ((w - 2.6) / 2),
          2.0,
          back + 1.05,
        )
        p.rotation.set(-0.3, 0, k % 2 ? 0.2 : -0.2)
      })
      put(g, box(0.9, 0.12, d * 0.9, fabric('#d9cfbf'), 0.05), w / 2 - 0.35, 1.95, 0)
      break
    }
    case 'armchair': {
      const cloth = fabric('#e9e2d6')
      put(g, box(w, 1.3, d, cloth, 0.35), 0, 0.65, 0)
      put(g, box(w, 1.6, 0.6, cloth, 0.3), 0, 1.9, back + 0.3)
      for (const s of [-1, 1]) put(g, box(0.5, 1.7, d, cloth, 0.25), s * (w / 2 - 0.25), 0.95, 0)
      break
    }
    case 'coffeeTable':
      put(g, box(w, 0.16, d, m.get(COLOR.marble, { roughness: 0.3 }), 0.05), 0, 1.35, 0)
      put(g, box(w - 0.6, 1.2, d - 0.6, m.get(COLOR.darkWood)), 0, 0.65, 0)
      put(g, plant(m, 0.45), 0, 1.43, 0)
      break
    case 'tvUnit':
      put(g, box(w, 1.6, d, m.get(COLOR.wood), 0.05), 0, 0.8, 0)
      put(g, box(w * 0.72, 2.7, 0.12, m.get('#1c1d1f', { roughness: 0.3 })), 0, 3.4, back + 0.25)
      put(g, plant(m, 0.45), -w / 2 + 0.5, 1.6, 0.1)
      break
    case 'floorLamp':
      put(g, lamp(m, 4.6), 0, 0, 0)
      break
    case 'dining': {
      const seats = item.seats ?? 6
      const tw = seats === 6 ? w - 2.6 : w - 0.4
      const td = 3.2
      put(g, box(tw, 0.16, td, m.get(COLOR.marble, { roughness: 0.3 }), 0.05), 0, 2.55, 0)
      for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        put(
          g,
          box(0.18, 2.45, 0.18, m.get(COLOR.darkWood)),
          sx * (tw / 2 - 0.3),
          1.23,
          sz * (td / 2 - 0.3),
        )
      }
      const chair = (x: number, z: number, angle: number) => {
        const c = new THREE.Group()
        const cloth = fabric('#e8dfd0')
        put(c, box(1.3, 0.35, 1.25, cloth, 0.14), 0, 1.55, 0)
        put(c, box(1.3, 1.7, 0.28, cloth, 0.14), 0, 2.45, 0.55)
        for (const [lx, lz] of [
          [-0.5, -0.45],
          [0.5, -0.45],
          [-0.5, 0.45],
          [0.5, 0.45],
        ]) {
          put(c, box(0.1, 1.4, 0.1, m.get(COLOR.darkWood)), lx, 0.7, lz)
        }
        c.rotation.y = angle
        put(g, c, x, 0, z)
      }
      const xs = seats === 6 ? [-tw / 4, tw / 4] : [0]
      for (const x of xs) {
        chair(x, -td / 2 - 0.55, Math.PI)
        chair(x, td / 2 + 0.55, 0)
        for (const z of [-td / 2 + 0.6, td / 2 - 0.6])
          put(g, cylinder(0.38, 0.38, 0.05, m.get(COLOR.white), 24), x, 2.66, z)
      }
      if (seats === 6) {
        chair(-tw / 2 - 0.55, 0, -Math.PI / 2)
        chair(tw / 2 + 0.55, 0, Math.PI / 2)
      }
      put(g, plant(m, 0.5, '#f2f0ec'), 0, 2.63, 0)
      break
    }
    case 'counter': {
      put(g, box(w, 2.85, d, m.get('#ebe7e0')), 0, 1.43, 0)
      put(
        g,
        box(w + 0.04, 0.15, d + 0.06, m.get(COLOR.granite, { roughness: 0.35 })),
        0,
        2.93,
        0.02,
      )
      const doors = Math.max(1, Math.round(w / 2))
      for (let k = 1; k < doors; k++)
        put(g, box(0.03, 2.4, 0.03, m.get('#cfcac2')), -w / 2 + (k * w) / doors, 1.35, front + 0.01)
      break
    }
    case 'sink': {
      put(g, box(w, 0.06, d, m.get(COLOR.steel, { metalness: 0.6, roughness: 0.3 })), 0, 3.02, 0)
      for (const s of [-1, 1]) {
        put(
          g,
          box(w / 2 - 0.25, 0.04, d - 0.4, m.get('#8e9398', { metalness: 0.5, roughness: 0.4 })),
          (s * w) / 4,
          3.06,
          0.05,
        )
      }
      put(
        g,
        cylinder(0.06, 0.06, 0.9, m.get(COLOR.steel, { metalness: 0.8, roughness: 0.2 }), 8),
        0,
        3.45,
        back + 0.15,
      )
      break
    }
    case 'hob':
      put(g, box(w, 0.04, d, m.get('#141516', { roughness: 0.2 })), 0, 3.03, 0)
      break
    case 'fridge':
      put(
        g,
        box(w, 6.2, d, m.get(COLOR.steel, { metalness: 0.5, roughness: 0.35 }), 0.1),
        0,
        3.1,
        0,
      )
      put(g, box(w - 0.2, 0.03, 0.03, m.get('#8e9398')), 0, 4.4, front + 0.01)
      break
    case 'shower': {
      put(g, box(w, 0.15, d, m.get('#dcdad6')), 0, 0.08, 0)
      for (const [x, z, sw, sd] of [
        [0, front, w, 0.06],
        [w / 2, 0, 0.06, d],
        [-w / 2, 0, 0.06, d],
        [0, back, w, 0.06],
      ] as const) {
        put(g, box(sw, 6.4, sd, m.glass), x, 3.3, z)
      }
      put(
        g,
        cylinder(0.3, 0.3, 0.06, m.get(COLOR.steel, { metalness: 0.8 }), 16),
        0,
        6.6,
        back + 0.4,
      )
      break
    }
    case 'wc': {
      const porcelain = m.get(COLOR.white, { roughness: 0.3 })
      put(g, box(w * 0.8, 2.4, 0.6, porcelain, 0.12), 0, 1.2, back + 0.3)
      put(g, box(w * 0.75, 1.3, d - 0.7, porcelain, 0.3), 0, 0.65, back + 0.6 + (d - 0.7) / 2)
      break
    }
    case 'vanity':
      put(g, box(w, 2.6, d, m.get(COLOR.wood), 0.05), 0, 1.3, 0)
      put(g, box(w, 0.14, d, m.get(COLOR.white, { roughness: 0.3 })), 0, 2.67, 0)
      put(g, box(w * 0.5, 0.25, d * 0.6, m.get('#ffffff', { roughness: 0.2 }), 0.1), 0, 2.85, 0.05)
      put(g, plant(m, 0.35), w / 2 - 0.35, 2.74, 0)
      break
    case 'plant':
      put(g, plant(m, Math.min(w, d) * 0.85), 0, 0, 0)
      break
    case 'planter':
      put(g, box(w, 1.3, d, m.get('#d7cfc2'), 0.06), 0, 0.65, 0)
      for (const f of [-0.3, 0, 0.3]) put(g, plant(m, 0.8, '#d7cfc2'), f * w, 0.6, 0)
      break
    case 'desk':
      put(g, box(w, 0.14, d * 0.6, m.get(COLOR.wood)), 0, 2.5, back + d * 0.3)
      for (const s of [-1, 1])
        put(
          g,
          box(0.14, 2.45, d * 0.55, m.get(COLOR.darkWood)),
          s * (w / 2 - 0.1),
          1.23,
          back + d * 0.3,
        )
      put(g, box(1.4, 0.3, 1.3, m.get('#3f4245'), 0.12), 0, 1.6, front - 0.5)
      put(g, box(1.4, 1.5, 0.25, m.get('#3f4245'), 0.12), 0, 2.4, front)
      break
    case 'shelf':
      put(g, box(w, 6, d, m.get(COLOR.wood)), 0, 3, 0)
      for (const y of [1.5, 3, 4.5])
        put(g, box(w - 0.2, 0.08, 0.05, m.get(COLOR.darkWood)), 0, y, front + 0.01)
      break
    case 'console':
      put(g, box(w, 2.7, d, m.get(COLOR.wood), 0.05), 0, 1.35, 0)
      put(g, plant(m, 0.5), w * 0.25, 2.7, 0)
      break
    case 'washer':
      put(g, box(w, 2.8, d, m.get(COLOR.white), 0.12), 0, 1.4, 0)
      put(g, cylinder(0.6, 0.6, 0.06, m.get('#55595e'), 24), 0, 1.4, front + 0.02).rotation.x =
        Math.PI / 2
      break
    case 'bistro':
      put(g, cylinder(0.9, 0.9, 0.1, m.get(COLOR.marble), 24), 0, 2.4, 0)
      put(g, cylinder(0.08, 0.08, 2.4, m.get(COLOR.darkWood), 8), 0, 1.2, 0)
      for (const s of [-1, 1])
        put(g, box(1.1, 0.3, 1.1, fabric('#e8dfd0'), 0.12), s * (w / 2 - 0.55), 1.5, 0)
      break
    case 'rug':
      break // drawn by the caller, with its texture
  }
  return g
}

/** A room name on a soft white pill, always drawn on top. */
function label(text: string, m: Materials) {
  const canvas = document.createElement('canvas')
  const font = '700 64px Georgia, "Times New Roman", serif'
  let ctx = canvas.getContext('2d')!
  ctx.font = font
  const width = Math.ceil(ctx.measureText(text).width) + 72
  canvas.width = width
  canvas.height = 112
  ctx = canvas.getContext('2d')!
  ctx.font = font
  ctx.fillStyle = 'rgba(255,255,255,0.86)'
  ctx.beginPath()
  ctx.roundRect(4, 4, width - 8, 104, 22)
  ctx.fill()
  ctx.fillStyle = '#2a2a2a'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, width / 2, 60)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  const material = new THREE.SpriteMaterial({ map: texture, depthTest: false })
  m.textures.add(texture)
  m.all.add(material)
  const sprite = new THREE.Sprite(material)
  const height = 1.6
  sprite.scale.set((height * width) / 112, height, 1)
  sprite.renderOrder = 10
  return sprite
}

type Segment = (
  axis: 'h' | 'v',
  at: number,
  from: number,
  to: number,
  thick: number,
  y0: number,
  y1: number,
) => void

function build(scene: Scene, m: Materials): THREE.Group {
  const { layout, arch, items } = scene
  const root = new THREE.Group()
  // Everything is placed in plan feet; the root group moves the flat's centre to the origin.
  root.position.set(-layout.width / 2, 0, -layout.depth / 2)
  const canvases = new Map<Surface, HTMLCanvasElement>()
  const surface = (kind: Surface, w: number, d: number) => {
    if (!canvases.has(kind)) canvases.set(kind, surfaceCanvas(kind))
    const texture = new THREE.CanvasTexture(canvases.get(kind)!)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(w / 8, d / 8)
    texture.anisotropy = 8
    m.textures.add(texture)
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: kind === 'rug' ? 1 : 0.7,
    })
    m.all.add(material)
    return material
  }

  // The slab under the flat, and each room's floor.
  put(
    root,
    box(layout.width + OUTER * 2, 1.2, layout.depth + OUTER * 2, m.get('#e7e4df')),
    layout.width / 2,
    -0.75,
    layout.depth / 2,
  )
  for (const r of layout.rooms) {
    const floor = box(r.w, 0.3, r.d, surface(FLOOR[r.kind], r.w, r.d))
    floor.castShadow = false
    put(root, floor, r.x + r.w / 2, -0.15, r.y + r.d / 2)
  }

  // Walls, with a dark cap where they are cut.
  const wallMat = m.get(COLOR.wall, { roughness: 0.92 })
  const capMat = m.get(COLOR.cap, { roughness: 0.7 })
  const segment: Segment = (axis, at, from, to, thick, y0, y1) => {
    const length = to - from
    const mid = (from + to) / 2
    const [w, d, x, z] = axis === 'h' ? [length, thick, mid, at] : [thick, length, at, mid]
    put(root, box(w, y1 - y0, d, wallMat), x, (y0 + y1) / 2, z)
    if (y1 >= WALL_HEIGHT || y1 <= 1.31)
      put(root, box(w + 0.01, CAP, d + 0.03, capMat), x, y1 + CAP / 2, z)
  }
  for (const w of arch.walls) {
    if (w.low) {
      segment(w.axis, w.at, w.from, w.to, w.thick * 0.6, 0, 1.3)
      const length = w.to - w.from
      const [gw, gd, x, z] =
        w.axis === 'h'
          ? [length, 0.06, (w.from + w.to) / 2, w.at]
          : [0.06, length, w.at, (w.from + w.to) / 2]
      put(root, box(gw, 2.4, gd, m.glass), x, 1.3 + CAP + 1.2, z)
    } else {
      segment(w.axis, w.at, w.from, w.to, w.thick, 0, WALL_HEIGHT)
    }
  }

  for (const o of arch.openings) addOpening(root, o, m, segment, layout.rooms[o.room].kind)

  for (const item of items) {
    let g: THREE.Group
    if (item.type === 'rug') {
      g = new THREE.Group()
      const rug = box(item.w, 0.05, item.d, surface('rug', item.w, item.d))
      rug.castShadow = false
      put(g, rug, 0, 0.03, 0)
    } else {
      g = model(item, m)
    }
    g.position.set(item.x, 0, item.y)
    g.rotation.y = (-item.rot * Math.PI) / 180
    root.add(g)
  }

  layout.rooms.forEach((r, i) => {
    const size = labelSize(r)
    const spot = labelSpot(
      r,
      items.filter((it) => it.room === i),
      size,
    )
    put(root, label(r.name, m), spot.x, 3.2, spot.y)
  })
  return root
}

/** Glass and frames in windows and sliders, curtains, open door leaves, the entrance arrow. */
function addOpening(root: THREE.Group, o: Opening, m: Materials, segment: Segment, kind: RoomKind) {
  const [nx, nz] = inward(o.side)
  const at = (t: number, n = 0): [number, number] =>
    o.axis === 'h' ? [t, o.at + n] : [o.at + n, t]
  const width = o.to - o.from
  const thick = o.type === 'window' || o.type === 'entrance' ? OUTER : 0.4
  const frameMat = m.get('#3b3e42', { roughness: 0.5 })
  const pane = (y0: number, y1: number) => {
    const [x, z] = at((o.from + o.to) / 2)
    const [w, d] = o.axis === 'h' ? [width, 0.08] : [0.08, width]
    put(root, box(w, y1 - y0, d, m.glass), x, (y0 + y1) / 2, z)
    for (const t of [o.from + 0.06, (o.from + o.to) / 2, o.to - 0.06]) {
      const [px, pz] = at(t)
      put(root, box(0.12, y1 - y0, 0.12, frameMat), px, (y0 + y1) / 2, pz)
    }
    const [rw, rd] = o.axis === 'h' ? [width, 0.14] : [0.14, width]
    for (const y of [y0, y1]) put(root, box(rw, 0.1, rd, frameMat), x, y, z)
  }
  switch (o.type) {
    case 'window': {
      segment(o.axis, o.at, o.from, o.to, thick, 0, SILL)
      segment(o.axis, o.at, o.from, o.to, thick, DOOR_HEIGHT, WALL_HEIGHT)
      pane(SILL, DOOR_HEIGHT)
      if (kind === 'bedroom' || kind === 'living' || kind === 'dining' || kind === 'study') {
        const cloth = m.get(COLOR.fabric, { roughness: 1 })
        const [w, d] = o.axis === 'h' ? [0.9, 0.3] : [0.3, 0.9]
        for (const t of [o.from + 0.45, o.to - 0.45]) {
          const [cx, cz] = at(t, 0.65 * (nx + nz))
          put(
            root,
            box(w, DOOR_HEIGHT - 0.3, d, cloth, 0.12),
            cx,
            (DOOR_HEIGHT - 0.3) / 2 + 0.15,
            cz,
          )
        }
      }
      break
    }
    case 'slider':
      segment(o.axis, o.at, o.from, o.to, thick, DOOR_HEIGHT, WALL_HEIGHT)
      pane(0.05, DOOR_HEIGHT)
      break
    case 'opening':
      segment(o.axis, o.at, o.from, o.to, thick, DOOR_HEIGHT, WALL_HEIGHT)
      break
    case 'door':
    case 'entrance': {
      segment(o.axis, o.at, o.from, o.to, thick, DOOR_HEIGHT, WALL_HEIGHT)
      const hinge = at(o.hinge === 'from' ? o.from : o.to)
      const free = at(o.hinge === 'from' ? o.to : o.from)
      const closed = new THREE.Vector2(free[0] - hinge[0], free[1] - hinge[1]).normalize()
      const open = 1.2 // radians: about 70 degrees, into the room
      const dir = new THREE.Vector2(
        closed.x * Math.cos(open) + nx * Math.sin(open),
        closed.y * Math.cos(open) + nz * Math.sin(open),
      )
      const leafWidth = width - 0.1
      const leaf = box(
        leafWidth,
        DOOR_HEIGHT - 0.1,
        0.16,
        m.get('#8a5b37', { roughness: 0.6 }),
        0.03,
      )
      leaf.rotation.y = Math.atan2(-dir.y, dir.x)
      put(
        root,
        leaf,
        hinge[0] + (dir.x * leafWidth) / 2,
        (DOOR_HEIGHT - 0.1) / 2,
        hinge[1] + (dir.y * leafWidth) / 2,
      )
      if (o.type === 'entrance') {
        const [mx, mz] = at((o.from + o.to) / 2, -(nx + nz) * 1.9)
        const arrow = cylinder(0.7, 0.7, 0.08, m.get('#2b2b2b'), 3)
        arrow.rotation.y = Math.atan2(nx, nz) - Math.PI / 2
        put(root, arrow, mx, 0.05, mz)
      }
      break
    }
  }
}

export default function FloorPlan3D({ scene, title }: { scene: Scene; title: string }) {
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = host.current
    if (!el) return
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    el.appendChild(renderer.domElement)

    const world = new THREE.Scene()
    const span = Math.max(scene.layout.width, scene.layout.depth)
    world.add(new THREE.HemisphereLight('#fffaf2', '#c9bda8', 1.5))
    const sun = new THREE.DirectionalLight('#fff3e0', 2.3)
    sun.position.set(-span * 0.45, span * 1.25, span * 0.6)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = 0.03
    Object.assign(sun.shadow.camera, {
      left: -span,
      right: span,
      top: span,
      bottom: -span,
      far: span * 4,
    })
    world.add(sun)
    const fill = new THREE.DirectionalLight('#e9f0ff', 0.45)
    fill.position.set(span * 0.6, span * 0.8, -span * 0.4)
    world.add(fill)

    const m = materials()
    const model3d = build(scene, m)
    world.add(model3d)

    const camera = new THREE.PerspectiveCamera(30, 1, 1, span * 12)
    const distance = (span * 0.54) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    camera.position.copy(new THREE.Vector3(0.05, 0.9, 0.55).normalize().multiplyScalar(distance))
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.set(0, 0, 0)
    controls.maxPolarAngle = Math.PI / 2.3
    controls.minDistance = distance * 0.35
    controls.maxDistance = distance * 2

    // Draw only when something changes: the camera moves or the box is resized.
    const draw = () => renderer.render(world, camera)
    controls.addEventListener('change', draw)
    const resize = () => {
      const width = el.clientWidth
      const height = Math.round(width * 0.74)
      renderer.setSize(width, height)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      draw()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    resize()

    return () => {
      observer.disconnect()
      controls.dispose()
      model3d.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose()
      })
      m.textures.forEach((t) => t.dispose())
      m.all.forEach((mat) => mat.dispose())
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [scene])

  return (
    <div
      ref={host}
      role="img"
      aria-label={title}
      className="mx-auto w-full max-w-[760px] cursor-grab overflow-hidden rounded-card bg-linear-to-b from-white to-[#efece7] active:cursor-grabbing"
    />
  )
}
