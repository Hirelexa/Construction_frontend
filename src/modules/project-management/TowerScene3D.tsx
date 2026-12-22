/**
 * The buildings of a project as a 3D model (three.js), drawn like the Structure & flats elevation:
 * each floor is a row of blocks, one per flat, with the flat's status letter (or its number) on it,
 * floor numbers down the side, basements below a see-through ground, the names of a clubhouse's
 * floors, and a label over each building. Floors are coloured by the chosen view (their use, the
 * design status or the state of each flat's sale); the outline of a building is amber while its
 * design is a draft and green once approved. The model stays still: it is turned and zoomed with the
 * mouse, sent to the top or the front with the camera buttons, and only turns by itself when asked.
 * A building, a floor and a flat can be hovered, and a building clicked. Loaded on demand: three.js
 * is only downloaded when this page opens.
 */
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { UNIT_STATUS_LETTER } from '@shared/data/selectors'
import type { UnitStatus } from '@shared/data/types'
import { towerLabel } from '@shared/utils/format'
import { categoryOf, insideShape, shapeArea, shapeBounds } from './sitePlan'
import {
  blockColors,
  DESIGN_COLOR,
  flatsIn,
  flatsOfBuilding,
  flatLayout,
  flatsText,
  statusSummary,
  type FloorFlats,
  type TowerModel,
  type ViewBy,
} from './towerModel'

export type CameraCommand = { name: 'reset' | 'top' | 'front'; n: number }

/** What is written on each flat: its status letter, its number, or nothing. */
export type FlatText = 'status' | 'number' | 'off'

export type Pointed = { id: string; floor?: number; flat?: string }

type Props = {
  model: TowerModel
  title: string
  /** False when the person asked for reduced motion: the model then never turns by itself. */
  motion: boolean
  /** What the floors are coloured by. */
  by: ViewBy
  /** The flats on each floor: each is drawn as its own block, and coloured in the Sales view. */
  flats?: FloorFlats
  /** What a clubhouse's floors are called, by `buildingId:floor`. */
  facilities?: ReadonlyMap<string, string>
  /** The bays on each basement level, by `buildingId:B1`. */
  bays?: ReadonlyMap<string, number>
  /** What is written on the flats. */
  flatText: FlatText
  /** Whether the model turns slowly by itself. */
  spin: boolean
  /** Floor numbers on every building; otherwise only on the one under the pointer. */
  numbers: boolean
  /** Send the camera somewhere; a new `n` sends it again. */
  command: CameraCommand | null
  /** What is under the pointer, or null once it leaves the buildings. */
  onHover: (at: Pointed | null) => void
  onSelect: (id: string) => void
  /** The person asked for the turning to stop (by sending the camera somewhere or taking hold). */
  onSpinStopped: () => void
  /** The browser could not draw 3D, so the page can say so. */
  onUnavailable: () => void
}

/** What the scene lets the page change without being built again. */
type Live = {
  repaint: (by: ViewBy, flats: FloorFlats | undefined) => void
  setSpin: (on: boolean) => void
  setNumbers: (on: boolean) => void
  setFlatText: (mode: FlatText) => void
  goTo: (name: CameraCommand['name']) => void
}

const NOT_NAMED = 'Not named yet'

export default function TowerScene3D(props: Props) {
  const { model, title, motion } = props
  const host = useRef<HTMLDivElement>(null)
  const live = useRef<Live | null>(null)
  // The callbacks change on every render of the page; the scene must not be rebuilt for that. The
  // first view, text and floor numbers are the ones it opens with.
  const latest = useRef(props)
  useEffect(() => {
    latest.current = props
  })

  useEffect(() => {
    const el = host.current
    if (!el) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      latest.current.onUnavailable()
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.domElement.style.display = 'block'
    el.appendChild(renderer.domElement)
    // Labels are page text laid over the picture, so they stay sharp and readable.
    const overlay = document.createElement('div')
    overlay.className = 'pointer-events-none absolute inset-0 overflow-hidden'
    el.appendChild(overlay)

    const world = new THREE.Scene()
    const span = Math.max(model.width, model.depth, model.height, 40)
    world.add(new THREE.HemisphereLight('#ffffff', '#9aa3b2', 1.7))
    const sun = new THREE.DirectionalLight('#fff6e8', 2.2)
    sun.position.set(-span * 0.5, span * 1.2, span * 0.6)
    world.add(sun)

    const geometries: THREE.BufferGeometry[] = []
    const materials: THREE.Material[] = []
    const textures: THREE.Texture[] = []
    const track = <T extends THREE.BufferGeometry | THREE.Material>(item: T): T => {
      if (item instanceof THREE.BufferGeometry) geometries.push(item)
      else materials.push(item as THREE.Material)
      return item
    }

    // The ground is see-through so the basements below it show.
    const ground = new THREE.Mesh(
      track(new THREE.PlaneGeometry(span * 3, span * 3)),
      track(
        new THREE.MeshStandardMaterial({
          color: '#e8ecf2',
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
        }),
      ),
    )
    ground.rotation.x = -Math.PI / 2
    world.add(ground)
    const grid = new THREE.GridHelper(span * 3, 30, '#c5ccd8', '#dde2ea')
    grid.position.y = 0.02
    track(grid.geometry)
    track(grid.material as THREE.Material)
    world.add(grid)

    // Writing on the front of a block: drawn once per text and shape, then shared.
    const written = new Map<string, THREE.CanvasTexture>()
    const textureFor = (text: string, aspect: number): THREE.CanvasTexture => {
      const key = `${text}|${aspect.toFixed(1)}`
      const known = written.get(key)
      if (known) return known
      const h = 64
      const w = Math.max(64, Math.round(h * aspect))
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const g = canvas.getContext('2d')
      if (g) {
        let size = Math.round(h * 0.62)
        g.font = `700 ${size}px Roboto, system-ui, sans-serif`
        while (g.measureText(text).width > w - 8 && size > 10) {
          size -= 2
          g.font = `700 ${size}px Roboto, system-ui, sans-serif`
        }
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.lineJoin = 'round'
        g.lineWidth = 6
        g.strokeStyle = 'rgba(255,255,255,0.92)'
        g.strokeText(text, w / 2, h / 2 + 2)
        g.fillStyle = '#1f2a55'
        g.fillText(text, w / 2, h / 2 + 2)
      }
      const texture = new THREE.CanvasTexture(canvas)
      texture.colorSpace = THREE.SRGBColorSpace
      textures.push(texture)
      written.set(key, texture)
      return texture
    }

    type Slab = {
      mesh: THREE.Mesh
      building: TowerModel['buildings'][number]
      level: number
      /** Which flat of the floor this block is; 0 when the floor is drawn whole. */
      index: number
    }
    type Writing = {
      mesh: THREE.Mesh
      aspect: number
      /** What the block says in each mode; `facility` writing shows whenever writing is on. */
      status?: string
      number?: string
      facility?: string
    }
    const pickable: THREE.Mesh[] = []
    const slabs: Slab[] = []
    const writings: Writing[] = []
    // One material per colour per building, so a hovered building can glow on its own.
    const byBuilding = new Map<string, Map<string, THREE.MeshStandardMaterial>>()
    const materialFor = (buildingId: string, color: string, basement: boolean) => {
      const own = byBuilding.get(buildingId) as Map<string, THREE.MeshStandardMaterial>
      let material = own.get(color)
      if (!material) {
        material = track(
          new THREE.MeshStandardMaterial({
            color,
            roughness: 0.7,
            transparent: basement,
            opacity: basement ? 0.85 : 1,
          }),
        )
        own.set(color, material)
      }
      return material
    }

    type Tag = {
      el: HTMLElement
      id: string
      at: THREE.Vector3
      tick: boolean
      /** A floor number's short text, and the longer one shown for the building under the pointer. */
      short: string
      detail: string
      shown: string
    }
    const tags: Tag[] = []
    const addLabel = (id: string, at: THREE.Vector3, lines: string[]): void => {
      const node = document.createElement('div')
      node.className =
        'absolute -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-[6px] bg-white/90 px-2 py-[2px] text-center shadow-sm ring-1 ring-black/10'
      lines.forEach((line, i) => {
        const part = document.createElement('div')
        part.textContent = line
        part.className =
          i === 0
            ? 'text-[11px] font-semibold leading-tight text-foreground-ink'
            : 'text-[10px] leading-tight text-foreground-muted'
        node.appendChild(part)
      })
      overlay.appendChild(node)
      tags.push({ el: node, id, at, tick: false, short: '', detail: '', shown: '' })
    }
    const addTick = (id: string, at: THREE.Vector3, short: string, detail: string): void => {
      const node = document.createElement('div')
      node.className =
        'absolute -translate-y-1/2 whitespace-nowrap text-[10px] font-semibold text-[#44507d] [text-shadow:0_0_3px_#fff,0_0_3px_#fff]'
      node.textContent = short
      overlay.appendChild(node)
      tags.push({ el: node, id, at, tick: true, short, detail, shown: short })
    }

    // Roads lie flat on the ground, each with its name.
    for (const road of model.roads) {
      const across = road.z1 === road.z2
      const length = Math.abs(road.x2 - road.x1) + Math.abs(road.z2 - road.z1)
      const strip = new THREE.Mesh(
        track(
          new THREE.BoxGeometry(across ? length : road.width, 0.1, across ? road.width : length),
        ),
        track(new THREE.MeshStandardMaterial({ color: '#9aa3b5' })),
      )
      const [mx, mz] = [(road.x1 + road.x2) / 2, (road.z1 + road.z2) / 2]
      strip.position.set(mx, 0.06, mz)
      world.add(strip)
      addLabel(road.id, new THREE.Vector3(mx, 1, mz), [road.name])
    }

    // The wall round the project stands on its edges; each amenity is flat on the ground in its
    // own colour, named, with trees where it is a park.
    for (const shape of model.shapes) {
      const pts = shape.points
      if (shape.kind === 'boundary') {
        const wallMaterial = track(new THREE.MeshStandardMaterial({ color: '#8b93a7' }))
        pts.forEach(([x1, z1], i) => {
          const [x2, z2] = pts[(i + 1) % pts.length]
          const length = Math.hypot(x2 - x1, z2 - z1)
          const wall = new THREE.Mesh(
            track(new THREE.BoxGeometry(length + 0.5, 2.4, 0.5)),
            wallMaterial,
          )
          wall.position.set((x1 + x2) / 2, 1.2, (z1 + z2) / 2)
          wall.rotation.y = -Math.atan2(z2 - z1, x2 - x1)
          world.add(wall)
        })
        continue
      }
      const look = categoryOf(shape.category)
      const flat = new THREE.Mesh(
        track(
          new THREE.ShapeGeometry(
            new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z))),
          ).rotateX(Math.PI / 2),
        ),
        track(new THREE.MeshStandardMaterial({ color: look.fill, side: THREE.DoubleSide })),
      )
      flat.position.y = 0.08
      world.add(flat)
      const edge = new THREE.LineLoop(
        track(
          new THREE.BufferGeometry().setFromPoints(
            pts.map(([x, z]) => new THREE.Vector3(x, 0.12, z)),
          ),
        ),
        track(new THREE.LineBasicMaterial({ color: look.stroke })),
      )
      world.add(edge)
      const box = shapeBounds(pts)
      if (shape.category === 'park') {
        const trunk = track(new THREE.CylinderGeometry(0.2, 0.3, 1.6, 6))
        const crown = track(new THREE.ConeGeometry(1.5, 3.4, 8))
        const trunkMaterial = track(new THREE.MeshStandardMaterial({ color: '#7a5a3a' }))
        const crownMaterial = track(new THREE.MeshStandardMaterial({ color: '#4f8f45' }))
        let trees = 0
        for (let x = Math.ceil(box.l / 8) * 8; x <= box.r && trees < 60; x += 8) {
          for (let z = Math.ceil(box.t / 8) * 8; z <= box.b && trees < 60; z += 8) {
            if (!insideShape(pts, x, z)) continue
            const tree = new THREE.Group()
            const stem = new THREE.Mesh(trunk, trunkMaterial)
            stem.position.y = 0.8
            const top = new THREE.Mesh(crown, crownMaterial)
            top.position.y = 3.2
            tree.add(stem, top)
            tree.position.set(x, 0, z)
            world.add(tree)
            trees++
          }
        }
      }
      addLabel(shape.id, new THREE.Vector3((box.l + box.r) / 2, 1.5, (box.t + box.b) / 2), [
        shape.name,
        `${shapeArea(pts).toLocaleString('en-IN')} m²`,
      ])
    }

    model.buildings.forEach((b) => {
      const group = new THREE.Group()
      group.position.set(b.x, 0, b.z)
      // Turned clockwise as seen from above, as the site plan shows it.
      group.rotation.y = (-b.rotation * Math.PI) / 180
      byBuilding.set(b.id, new Map())
      const isTower = b.kind === 'tower'
      b.levels.forEach((level, i) => {
        // A floor is drawn as one block per flat, side by side, where its flats are known; with a
        // thin gap between floors (and between flats) so they can be counted.
        const colors = blockColors(b, level, latest.current.by, latest.current.flats)
        const row =
          level.floor > 0 ? latest.current.flats?.get(`${b.id}:${level.floor}`) : undefined
        const n = colors.length
        // The flats of a tower floor are laid out on the plate (see flatLayout); anything else is
        // one block, or a row of them.
        const cells = isTower
          ? flatLayout(n)
          : Array.from({ length: n }, (_, k) => ({
              x: (k + 0.5) / n - 0.5,
              z: 0,
              w: 1 / n,
              d: 1,
              row: 'front' as const,
            }))
        const blockH = Math.max(level.height - 0.25, 0.1)
        const facility =
          !isTower && level.floor > 0
            ? (latest.current.facilities?.get(`${b.id}:${level.floor}`) ?? NOT_NAMED)
            : undefined
        colors.forEach((color, k) => {
          const cell = cells[k]
          // A thin gap between flats, side by side and front to back.
          const blockW = n > 1 ? cell.w * b.width - 0.3 : b.width
          const blockD = cell.d < 1 ? cell.d * b.depth - 0.3 : b.depth
          const slab = new THREE.Mesh(
            track(new THREE.BoxGeometry(blockW, blockH, blockD)),
            materialFor(b.id, color, level.kind === 'basement'),
          )
          const x = cell.x * b.width
          const z = cell.z * b.depth
          slab.position.set(x, level.y + level.height / 2, z)
          slab.userData.buildingId = b.id
          slab.userData.floor = level.floor
          slab.userData.flat = row?.[k]?.id
          group.add(slab)
          pickable.push(slab)
          slabs.push({ mesh: slab, building: b, level: i, index: k })

          // What the block says on its front face.
          const flat = row?.[k]
          if (flat || facility) {
            const aspect = blockW / blockH
            const face = new THREE.Mesh(
              track(new THREE.PlaneGeometry(blockW * 0.94, blockH * 0.8)),
              track(
                new THREE.MeshBasicMaterial({
                  transparent: true,
                  depthWrite: false,
                  polygonOffset: true,
                  polygonOffsetFactor: -2,
                }),
              ),
            )
            // On the wall that faces out: the front for the front row, the back for the back row.
            const behind = cell.row === 'back'
            face.position.set(
              x,
              level.y + level.height / 2,
              z + (behind ? -1 : 1) * (blockD / 2 + 0.04),
            )
            if (behind) face.rotation.y = Math.PI
            face.visible = false
            group.add(face)
            writings.push({
              mesh: face,
              aspect,
              status: flat ? (UNIT_STATUS_LETTER[flat.status as UnitStatus] ?? '?') : undefined,
              number: flat?.number,
              facility,
            })
          }
        })
      })

      // The outline says where the design stands: amber for a draft, green once approved.
      const outline = new THREE.LineSegments(
        track(new THREE.EdgesGeometry(new THREE.BoxGeometry(b.width, b.height, b.depth))),
        track(
          new THREE.LineBasicMaterial({
            color: b.approved ? DESIGN_COLOR.approved : DESIGN_COLOR.draft,
          }),
        ),
      )
      outline.position.y = b.height / 2
      group.add(outline)
      // The height, as a line up one corner.
      const edge = b.width / 2 + 2
      const rule = new THREE.Line(
        track(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(edge, 0, b.depth / 2 + 2),
            new THREE.Vector3(edge, b.height, b.depth / 2 + 2),
          ]),
        ),
        track(new THREE.LineBasicMaterial({ color: '#6b7396' })),
      )
      group.add(rule)
      world.add(group)

      const heightText = `${Math.round(b.height)} m${b.assumedHeight ? ' (about)' : ''}`
      const own = flatsOfBuilding(b.id, latest.current.flats)
      const total = flatsIn(b.id, latest.current.flats)
      addLabel(b.id, new THREE.Vector3(b.x, b.height + 3, b.z), [
        isTower ? towerLabel(b.name) : b.name,
        `${b.floors} ${b.floors === 1 ? 'floor' : 'floors'} · ${heightText}${total > 0 ? ` · ${flatsText(total)}` : ''} · ${b.approved ? 'Approved' : 'Draft'}`,
        ...(total > 0 ? [statusSummary(own)] : []),
      ])

      // Floor numbers down one corner, as the elevation has them: the ground line, every floor, and
      // the basements. The one under the pointer also says what is on each floor.
      const turn = (b.rotation * Math.PI) / 180
      const [offX, offZ] = [b.width / 2 + 2.5, b.depth / 2 + 2]
      const cornerX = b.x + offX * Math.cos(turn) - offZ * Math.sin(turn)
      const cornerZ = b.z + offX * Math.sin(turn) + offZ * Math.cos(turn)
      addTick(b.id, new THREE.Vector3(cornerX, 0, cornerZ), 'G', 'Ground')
      for (const level of b.levels) {
        const middle = level.y + level.height / 2
        const at = new THREE.Vector3(cornerX, middle, cornerZ)
        if (level.kind === 'basement') {
          const code = `B${level.basement}`
          const count = latest.current.bays?.get(`${b.id}:${code}`)
          addTick(
            b.id,
            at,
            code,
            count === undefined
              ? code
              : `${code} · ${count > 0 ? `${count} ${count === 1 ? 'bay' : 'bays'}` : 'no bays yet'}`,
          )
          continue
        }
        const count = latest.current.flats?.get(`${b.id}:${level.floor}`)?.length ?? 0
        const named = latest.current.facilities?.get(`${b.id}:${level.floor}`)
        addTick(
          b.id,
          at,
          String(level.floor),
          isTower
            ? count > 0
              ? `${level.floor} · ${flatsText(count)}`
              : total > 0
                ? `${level.floor} · no flats`
                : String(level.floor)
            : `${level.floor} · ${named ?? NOT_NAMED}`,
        )
      }
    })

    const camera = new THREE.PerspectiveCamera(35, 1, 1, span * 20)
    const home = new THREE.Vector3(0.9, 0.75, 1.2).normalize().multiplyScalar(span * 1.5)
    const aim = new THREE.Vector3(0, model.height * 0.35, 0)
    camera.position.copy(home)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.copy(aim)
    controls.maxPolarAngle = Math.PI / 2.05
    controls.minDistance = span * 0.25
    controls.maxDistance = span * 4
    controls.autoRotate = motion && latest.current.spin
    controls.autoRotateSpeed = 0.9
    controls.update()
    // Taking hold of the model ends a slow turn.
    controls.addEventListener('start', () => {
      if (!controls.autoRotate) return
      controls.autoRotate = false
      latest.current.onSpinStopped()
    })

    let hovered: string | null = null
    let numbers = latest.current.numbers
    const point = new THREE.Vector3()
    const place = () => {
      const width = renderer.domElement.clientWidth
      const height = renderer.domElement.clientHeight
      for (const tag of tags) {
        const show = !tag.tick || numbers || tag.id === hovered
        if (tag.tick) {
          const text = tag.id === hovered ? tag.detail : tag.short
          if (text !== tag.shown) {
            tag.el.textContent = text
            tag.shown = text
          }
        }
        point.copy(tag.at)
        point.project(camera)
        const visible = show && point.z < 1
        tag.el.style.display = visible ? '' : 'none'
        if (visible) {
          tag.el.style.left = `${((point.x + 1) / 2) * width}px`
          tag.el.style.top = `${((1 - point.y) / 2) * height}px`
        }
      }
    }
    const draw = () => {
      place()
      renderer.render(world, camera)
    }
    let frame = 0
    // Only a slow turn needs a loop; everything else draws when something changes.
    const tick = () => {
      controls.update()
      draw()
      frame = controls.autoRotate ? requestAnimationFrame(tick) : 0
    }
    const run = () => {
      if (frame === 0) frame = requestAnimationFrame(tick)
    }
    if (controls.autoRotate) run()
    controls.addEventListener('change', () => {
      if (frame === 0) draw()
    })

    const resize = () => {
      const width = el.clientWidth
      const height = Math.round(Math.min(Math.max(width * 0.5, 320), 480))
      renderer.setSize(width, height)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      draw()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    resize()

    // Pointing: which building, floor and flat is under the pointer.
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    const pointedAt = (event: PointerEvent | MouseEvent): Pointed | null => {
      const box = renderer.domElement.getBoundingClientRect()
      pointer.set(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        -((event.clientY - box.top) / box.height) * 2 + 1,
      )
      raycaster.setFromCamera(pointer, camera)
      const hit = raycaster.intersectObjects(pickable, false)[0]
      const data = hit?.object.userData
      if (typeof data?.buildingId !== 'string') return null
      const floor = Number(data.floor ?? 0)
      return {
        id: data.buildingId,
        floor: floor > 0 ? floor : undefined,
        flat: typeof data.flat === 'string' ? data.flat : undefined,
      }
    }
    const highlight = (id: string | null) => {
      for (const [key, list] of byBuilding) {
        for (const material of list.values()) {
          material.emissive.set(key === id ? '#3b5bdb' : '#000000')
          material.emissiveIntensity = key === id ? 0.35 : 0
        }
      }
    }
    let last = ''
    const onMove = (event: PointerEvent) => {
      const at = pointedAt(event)
      const key = at ? `${at.id}|${at.floor ?? ''}|${at.flat ?? ''}` : ''
      if (key === last) return
      const before = hovered
      last = key
      hovered = at?.id ?? null
      if (hovered !== before) highlight(hovered)
      renderer.domElement.style.cursor = at ? 'pointer' : 'grab'
      latest.current.onHover(at)
      if (frame === 0) draw()
    }
    const onLeave = () => {
      if (hovered === null) return
      hovered = null
      last = ''
      highlight(null)
      latest.current.onHover(null)
      if (frame === 0) draw()
    }
    let downAt: [number, number] | null = null
    const onDown = (event: PointerEvent) => {
      downAt = [event.clientX, event.clientY]
    }
    const onClick = (event: MouseEvent) => {
      // A drag that turned the model is not a click.
      if (downAt && Math.hypot(event.clientX - downAt[0], event.clientY - downAt[1]) > 5) return
      const at = pointedAt(event)
      if (at) latest.current.onSelect(at.id)
    }
    const canvas = renderer.domElement
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerleave', onLeave)
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('click', onClick)

    live.current = {
      repaint: (by, flats) => {
        for (const s of slabs) {
          const level = s.building.levels[s.level]
          const colors = blockColors(s.building, level, by, flats)
          s.mesh.material = materialFor(
            s.building.id,
            colors[s.index] ?? colors[0],
            level.kind === 'basement',
          )
        }
        highlight(hovered)
        if (frame === 0) draw()
      },
      setSpin: (on) => {
        controls.autoRotate = motion && on
        if (controls.autoRotate) run()
      },
      setNumbers: (on) => {
        numbers = on
        if (frame === 0) draw()
      },
      setFlatText: (mode) => {
        for (const w of writings) {
          const text = w.facility ?? (mode === 'number' ? w.number : w.status)
          const material = w.mesh.material as THREE.MeshBasicMaterial
          w.mesh.visible = mode !== 'off' && Boolean(text)
          if (w.mesh.visible && text) {
            material.map = textureFor(text, w.aspect)
            material.needsUpdate = true
          }
        }
        if (frame === 0) draw()
      },
      goTo: (name) => {
        const reach = home.length()
        if (name === 'top') camera.position.set(0.001, reach * 1.1, 0.001)
        else if (name === 'front') camera.position.set(0, model.height * 0.45, reach * 0.95)
        else camera.position.copy(home)
        controls.target.copy(aim)
        if (controls.autoRotate) {
          controls.autoRotate = false
          latest.current.onSpinStopped()
        }
        controls.update()
        if (frame === 0) draw()
      },
    }

    return () => {
      live.current = null
      cancelAnimationFrame(frame)
      observer.disconnect()
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('click', onClick)
      controls.dispose()
      geometries.forEach((g) => g.dispose())
      materials.forEach((m) => m.dispose())
      textures.forEach((t) => t.dispose())
      renderer.dispose()
      canvas.remove()
      overlay.remove()
    }
  }, [model, motion, props.flats, props.facilities, props.bays])

  const { by, flats, flatText, spin, numbers, command } = props
  // After the scene is built (it is built first, above), set what the page has chosen.
  useEffect(
    () => live.current?.repaint(by, flats),
    [model, by, flats, props.facilities, props.bays],
  )
  useEffect(
    () => live.current?.setFlatText(flatText),
    [model, flatText, flats, props.facilities, props.bays],
  )
  useEffect(() => live.current?.setSpin(spin), [model, spin, flats, props.facilities, props.bays])
  useEffect(
    () => live.current?.setNumbers(numbers),
    [model, numbers, flats, props.facilities, props.bays],
  )
  const sentCommand = useRef<number | null>(null)
  useEffect(() => {
    if (!command || sentCommand.current === command.n) return
    sentCommand.current = command.n
    live.current?.goTo(command.name)
  }, [model, command])

  return (
    <div
      ref={host}
      role="img"
      aria-label={title}
      className="relative w-full cursor-grab overflow-hidden rounded-card bg-linear-to-b from-white to-[#e9edf4] active:cursor-grabbing"
    />
  )
}
