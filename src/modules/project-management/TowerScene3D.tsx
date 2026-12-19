/**
 * The buildings of a project as a 3D model (three.js): each floor a slab coloured by the chosen
 * view (its use, the design status or how much of it is sold), basements below a see-through
 * ground, an outline per building that is amber while the design is a draft and green once it is
 * approved, a height line, and a label over each building. The towers rise floor by floor on
 * opening and the model then turns slowly until someone takes hold of it; it can be turned and
 * zoomed with the mouse, sent to the top or the front, and a building can be hovered and clicked.
 * With `motion` off (people who ask for reduced motion) it is drawn still. Loaded on demand:
 * three.js is only downloaded when this page opens.
 */
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  DESIGN_COLOR,
  blockColors,
  flatsIn,
  flatsText,
  type FloorFlats,
  type TowerModel,
  type ViewBy,
} from './towerModel'

export type CameraCommand = { name: 'reset' | 'top' | 'front'; n: number }

type Props = {
  model: TowerModel
  title: string
  /** False draws the model still: no rising and no turning. */
  motion: boolean
  /** What the floors are coloured by. */
  by: ViewBy
  /** The flats on each floor: each is drawn as its own block, and coloured in the Sales view. */
  flats?: FloorFlats
  /** Whether the model turns slowly by itself. */
  spin: boolean
  /** Floor numbers on every building; otherwise only on the one under the pointer. */
  numbers: boolean
  /** Send the camera somewhere; a new `n` sends it again. */
  command: CameraCommand | null
  /** The building under the pointer, and the floor of it, or null once the pointer leaves. */
  onHover: (id: string | null, floor?: number) => void
  onSelect: (id: string) => void
  /** The person took hold of the model, which ends the turning by itself. */
  onSpinStopped: () => void
  /** The browser could not draw 3D, so the page can say so. */
  onUnavailable: () => void
}

/** Seconds one building takes to rise, and the pause between one building and the next. */
const RISE = 1.6
const STAGGER = 0.18

/** What the scene lets the page change without being built again. */
type Live = {
  repaint: (by: ViewBy, flats: FloorFlats | undefined) => void
  setSpin: (on: boolean) => void
  setNumbers: (on: boolean) => void
  goTo: (name: CameraCommand['name']) => void
}

export default function TowerScene3D(props: Props) {
  const { model, title, motion } = props
  const host = useRef<HTMLDivElement>(null)
  const live = useRef<Live | null>(null)
  // The callbacks change on every render of the page; the scene must not be rebuilt for that. The
  // first view, spin and floor numbers are the ones it opens with.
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

    type Slab = {
      mesh: THREE.Mesh
      building: TowerModel['buildings'][number]
      level: number
      /** Which flat of the floor this block is; 0 when the floor is drawn whole. */
      index: number
    }
    const pickable: THREE.Mesh[] = []
    const slabs: Slab[] = []
    const risers: { group: THREE.Group; delay: number }[] = []
    const riseOf = new Map<string, THREE.Group>()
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
      rises: boolean
      tick: boolean
      /** A floor number that is only shown for the building under the pointer. */
      minor: boolean
    }
    const tags: Tag[] = []
    const addTag = (
      id: string,
      at: THREE.Vector3,
      text: string[],
      options: { rises: boolean; tick: boolean; minor?: boolean },
    ): void => {
      const node = document.createElement('div')
      node.className = options.tick
        ? 'absolute -translate-y-1/2 whitespace-nowrap text-[10px] font-semibold text-[#44507d] [text-shadow:0_0_3px_#fff,0_0_3px_#fff]'
        : 'absolute -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-[6px] bg-white/90 px-2 py-[2px] text-center shadow-sm ring-1 ring-black/10'
      text.forEach((line, i) => {
        const part = document.createElement('div')
        part.textContent = line
        part.className = options.tick
          ? ''
          : i === 0
            ? 'text-[11px] font-semibold leading-tight text-foreground-ink'
            : 'text-[10px] leading-tight text-foreground-muted'
        node.appendChild(part)
      })
      overlay.appendChild(node)
      tags.push({
        el: node,
        id,
        at,
        rises: options.rises,
        tick: options.tick,
        minor: options.minor ?? false,
      })
    }

    model.buildings.forEach((b, index) => {
      const group = new THREE.Group()
      group.position.set(b.x, 0, b.z)
      const up = new THREE.Group()
      group.add(up)
      byBuilding.set(b.id, new Map())
      b.levels.forEach((level, i) => {
        // A floor is drawn as one block per flat, side by side, where its flats are known; with a
        // thin gap between floors (and between flats) so they can be counted.
        const colors = blockColors(b, level, latest.current.by, latest.current.flats)
        const row =
          level.floor > 0 ? latest.current.flats?.get(`${b.id}:${level.floor}`) : undefined
        const n = colors.length
        const part = b.width / n
        colors.forEach((color, k) => {
          const slab = new THREE.Mesh(
            track(
              new THREE.BoxGeometry(
                n > 1 ? part - 0.3 : b.width,
                Math.max(level.height - 0.25, 0.1),
                b.depth,
              ),
            ),
            materialFor(b.id, color, level.kind === 'basement'),
          )
          slab.position.set(-b.width / 2 + part * (k + 0.5), level.y + level.height / 2, 0)
          slab.userData.buildingId = b.id
          slab.userData.floor = level.floor
          slab.userData.flat = row?.[k]?.number
          ;(level.y >= 0 ? up : group).add(slab)
          pickable.push(slab)
          slabs.push({ mesh: slab, building: b, level: i, index: k })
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
      up.add(outline)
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
      up.add(rule)
      world.add(group)
      risers.push({ group: up, delay: index * STAGGER })
      riseOf.set(b.id, up)

      const heightText = `${Math.round(b.height)} m${b.assumedHeight ? ' (about)' : ''}`
      const total = flatsIn(b.id, latest.current.flats)
      addTag(
        b.id,
        new THREE.Vector3(b.x, b.height + 3, b.z),
        [
          b.name,
          `${b.floors} ${b.floors === 1 ? 'floor' : 'floors'} · ${heightText}${total > 0 ? ` · ${flatsText(total)}` : ''} · ${b.approved ? 'Approved' : 'Draft'}`,
        ],
        { rises: true, tick: false },
      )
      // Floor numbers down one corner, each with the number of flats on it: the ground line, the
      // basements, and every floor (every fifth and the top ones stay when all are shown).
      const cornerX = b.x + b.width / 2 + 2.5
      const cornerZ = b.z + b.depth / 2 + 2
      addTag(b.id, new THREE.Vector3(cornerX, 0, cornerZ), ['G'], { rises: false, tick: true })
      for (const level of b.levels) {
        const middle = level.y + level.height / 2
        if (level.kind === 'basement') {
          addTag(b.id, new THREE.Vector3(cornerX, middle, cornerZ), [`B${level.basement}`], {
            rises: false,
            tick: true,
          })
        } else {
          const count = latest.current.flats?.get(`${b.id}:${level.floor}`)?.length ?? 0
          const text =
            count > 0
              ? `${level.floor} · ${flatsText(count)}`
              : total > 0
                ? `${level.floor} · no flats`
                : String(level.floor)
          addTag(b.id, new THREE.Vector3(cornerX, middle, cornerZ), [text], {
            rises: true,
            tick: true,
            minor: !(level.floor % 5 === 0 || level.floor === b.floors),
          })
        }
      }
    })

    const camera = new THREE.PerspectiveCamera(35, 1, 1, span * 20)
    const home = new THREE.Vector3(0.9, 0.75, 1.2).normalize().multiplyScalar(span * 1.5)
    const aim = new THREE.Vector3(0, model.height * 0.35, 0)
    camera.position.copy(home)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.copy(aim)
    controls.maxPolarAngle = Math.PI / 2.05
    controls.minDistance = span * 0.4
    controls.maxDistance = span * 4
    controls.autoRotate = motion && latest.current.spin
    controls.autoRotateSpeed = 0.9
    controls.update()
    // Taking hold of the model ends the slow turn.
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
        const show = !tag.tick || tag.id === hovered || (numbers && !tag.minor)
        point.copy(tag.at)
        if (tag.rises) {
          const scale = riseOf.get(tag.id)?.scale.y ?? 1
          point.y = tag.at.y * scale
        }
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
    const startedAt = performance.now()
    const tick = (now: number) => {
      const seconds = (now - startedAt) / 1000
      let rising = false
      for (const r of risers) {
        const p = Math.min(1, Math.max(0, (seconds - r.delay) / RISE))
        r.group.scale.y = Math.max(1 - Math.pow(1 - p, 3), 0.001)
        if (p < 1) rising = true
      }
      controls.update()
      draw()
      frame = rising || controls.autoRotate ? requestAnimationFrame(tick) : 0
    }
    const run = () => {
      if (frame === 0) frame = requestAnimationFrame(tick)
    }
    if (motion) {
      for (const r of risers) r.group.scale.y = 0.001
      run()
    }
    // Otherwise draw only when something changes: the camera moves or the box is resized.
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

    // Pointing: which building is under the pointer.
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    const buildingAt = (event: PointerEvent | MouseEvent): { id: string; floor: number } | null => {
      const box = renderer.domElement.getBoundingClientRect()
      pointer.set(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        -((event.clientY - box.top) / box.height) * 2 + 1,
      )
      raycaster.setFromCamera(pointer, camera)
      const hit = raycaster.intersectObjects(pickable, false)[0]
      return typeof hit?.object.userData.buildingId === 'string'
        ? { id: hit.object.userData.buildingId, floor: Number(hit.object.userData.floor ?? 0) }
        : null
    }
    const highlight = (id: string | null) => {
      for (const [key, list] of byBuilding) {
        for (const material of list.values()) {
          material.emissive.set(key === id ? '#3b5bdb' : '#000000')
          material.emissiveIntensity = key === id ? 0.35 : 0
        }
      }
    }
    let hoveredFloor = 0
    const onMove = (event: PointerEvent) => {
      const at = buildingAt(event)
      const id = at?.id ?? null
      const floor = at?.floor ?? 0
      if (id === hovered && floor === hoveredFloor) return
      const sameBuilding = id === hovered
      hovered = id
      hoveredFloor = floor
      if (!sameBuilding) highlight(id)
      renderer.domElement.style.cursor = id ? 'pointer' : 'grab'
      latest.current.onHover(id, floor > 0 ? floor : undefined)
      if (frame === 0) draw()
    }
    const onLeave = () => {
      if (hovered === null) return
      hovered = null
      hoveredFloor = 0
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
      const at = buildingAt(event)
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
      goTo: (name) => {
        const reach = home.length()
        if (name === 'top') camera.position.set(0.001, reach * 1.1, 0.001)
        else if (name === 'front') camera.position.set(0, model.height * 0.45, reach * 0.95)
        else camera.position.copy(home)
        controls.target.copy(aim)
        controls.autoRotate = false
        latest.current.onSpinStopped()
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
      renderer.dispose()
      canvas.remove()
      overlay.remove()
    }
  }, [model, motion, props.flats])

  const { by, flats, spin, numbers, command } = props
  useEffect(() => live.current?.repaint(by, flats), [model, by, flats])
  useEffect(() => live.current?.setSpin(spin), [model, spin])
  useEffect(() => live.current?.setNumbers(numbers), [model, numbers])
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
