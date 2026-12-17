/**
 * Mascot3D — WebGL (three.js) versions of the placeora interviewer bot and the
 * placeora "g" mark.
 *
 *   <BotMascot mood size dark ref />   drop-in for the 2D InterviewMascot in BotInterview:
 *       size >= 140  → live, animated 3D (moods, pointer tracking, ref gestures)
 *       size <  140  → still image rendered by the same 3D model (one cached PNG per mood),
 *                      so a page full of small bots doesn't open a WebGL context each
 *       no WebGL     → the 2D InterviewMascot, unchanged
 *   <BrandG3D size fallbackSrc />  small rotating 3D "g" for the header
 *
 * Moods: idle talking listening thinking encourage celebrate concerned peek surprised wave
 * Ref API (same as InterviewMascot): wave() present() spinChange() leanIn() timerPeek() nod() scoreReact(score)
 *
 * three.js is loaded on demand, so it never weighs down the rest of the site.
 */
import React, { useEffect, useRef, useState, forwardRef, useImperativeHandle } from 'react'
import InterviewMascot from './InterviewMascot'
import ArrowMark from './ArrowMark'

const INK = 0x11141b, SHELL = 0xffffff, SHADE = 0xd9dde6, CORAL = 0xff5b3a
const EYE = '#5EF0FF'
const LIVE_MIN_SIZE = 140
const rad = (d) => (d * Math.PI) / 180

// ── Lazy three.js ──
let threePromise = null
function loadThree() {
  if (!threePromise) {
    threePromise = Promise.all([
      import('three'),
      import('three/addons/environments/RoomEnvironment.js'),
      import('three/addons/geometries/RoundedBoxGeometry.js'),
    ]).then(([THREE, env, rb]) => ({ THREE, RoomEnvironment: env.RoomEnvironment, RoundedBoxGeometry: rb.RoundedBoxGeometry }))
      .catch((e) => { threePromise = null; throw e })
  }
  return threePromise
}

let webglOk = null
export function hasWebGL() {
  if (webglOk !== null) return webglOk
  try {
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2') || c.getContext('webgl')
    webglOk = !!gl
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch { webglOk = false }
  return webglOk
}

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// ════════════════════════════════════════════════════════════
//  Face (drawn onto the visor as a glowing texture)
//  Coordinates are the 2D mascot's SVG units: visor = x 44..156, y 38..118
// ════════════════════════════════════════════════════════════
const FACE_W = 512, FACE_H = 366
function drawFace(ctx, mood, { blink = 0, talk = 0, lx = 0, ly = 0 } = {}) {
  const s = FACE_W / 112
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, FACE_W, FACE_H)
  // Blush sits on the visor's lower corners (doesn't follow the eyes)
  if (mood === 'encourage' || mood === 'celebrate' || mood === 'wave') {
    ctx.setTransform(s, 0, 0, s, -44 * s, -38 * s)
    ctx.fillStyle = 'rgba(255, 91, 58, 0.55)'
    ctx.shadowColor = 'rgba(255, 91, 58, 0.8)'; ctx.shadowBlur = 16
    for (const x of [56, 144]) { ctx.beginPath(); ctx.ellipse(x, 108, 8, 5, 0, 0, Math.PI * 2); ctx.fill() }
  }
  ctx.setTransform(s, 0, 0, s, (-44 + lx) * s, (-38 + ly) * s)
  ctx.fillStyle = EYE; ctx.strokeStyle = EYE
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  ctx.shadowColor = EYE; ctx.shadowBlur = 22
  const k = 1 - blink * 0.88
  const eyeRect = (x, y, w, h, r) => {
    const hh = Math.max(2, h * k), cy = y + h / 2
    ctx.beginPath(); ctx.roundRect(x, cy - hh / 2, w, hh, Math.min(r, hh / 2)); ctx.fill()
  }
  const eyeCircle = (cx, cy, r) => { ctx.beginPath(); ctx.ellipse(cx, cy, r, Math.max(1.5, r * k), 0, 0, Math.PI * 2); ctx.fill() }
  const line = (d, w = 4) => { ctx.lineWidth = w; ctx.stroke(new Path2D(d)) }
  const ring = (cx, cy, r) => { ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke() }
  switch (mood) {
    case 'talking':
      eyeRect(70, 60, 16, 24, 8); eyeRect(114, 60, 16, 24, 8)
      ctx.beginPath(); ctx.ellipse(100, 100, 10, 6 * (0.25 + 0.85 * talk), 0, 0, Math.PI * 2); ctx.fill()
      break
    case 'listening':
      eyeCircle(78, 72, 11); eyeCircle(122, 72, 11); line('M93 100 Q100 104 107 100')
      break
    case 'thinking':
      eyeRect(76, 58, 16, 15, 7); eyeRect(118, 58, 16, 15, 7); line('M100 101 L112 99')
      break
    case 'encourage':
    case 'wave':
      line('M68 78 Q78 62 88 78', 5.5); line('M112 78 Q122 62 132 78', 5.5); line('M88 95 Q100 107 112 95')
      break
    case 'blow':   // pursed lips, eyes narrowed a touch: blowing the smoke off the barrel
      eyeRect(70, 64, 16, 18, 8); eyeRect(114, 64, 16, 18, 8); ring(104, 102, 5)
      break
    case 'gun':
      eyeRect(70, 60, 16, 26, 8); eyeRect(114, 60, 16, 26, 8); line('M90 100 Q104 106 112 98')
      break
    case 'celebrate':
      line('M66 78 Q78 58 90 78', 5.5); line('M110 78 Q122 58 134 78', 5.5); ctx.fill(new Path2D('M85 92 Q100 116 115 92 Z'))
      break
    case 'concerned':
      eyeRect(71, 66, 14, 18, 7); eyeRect(115, 66, 14, 18, 7)
      line('M66 62 L86 55'); line('M134 62 L114 55'); line('M86 103 Q93 97 100 103 Q107 109 114 103')
      break
    case 'peek':
      eyeRect(82, 62, 15, 22, 7.5); eyeRect(124, 62, 15, 22, 7.5); ring(110, 101, 4.5)
      break
    case 'surprised':
      eyeCircle(78, 72, 13); eyeCircle(122, 72, 13); ring(100, 103, 6)
      break
    default: // idle
      eyeRect(70, 60, 16, 26, 8); eyeRect(114, 60, 16, 26, 8); line('M92 99 Q100 105 108 99')
  }
}

// ── Poses per mood (radians / scene units). Right arm = screen right. ──
const POSES = {
  idle:      { headZ: 0,         drop: 0,     armL: 0,         armR: 0 },
  talking:   { headZ: 0,         drop: 0,     armL: 0,         armR: 0 },
  listening: { headZ: rad(6),    drop: 0,     armL: 0,         armR: 0 },
  thinking:  { headZ: rad(-5),   drop: 0,     armL: 0,         armR: rad(120) },
  encourage: { headZ: 0,         drop: 0,     armL: 0,         armR: rad(35) },
  celebrate: { headZ: 0,         drop: 0,     armL: rad(-140), armR: rad(140) },
  concerned: { headZ: rad(3),    drop: -0.05, armL: rad(-8),   armR: rad(8) },
  peek:      { headZ: rad(4),    drop: 0,     armL: 0,         armR: rad(70) },
  surprised: { headZ: 0,         drop: 0,     armL: rad(-60),  armR: rad(60) },
  wave:      { headZ: 0,         drop: 0,     armL: 0,         armR: rad(130) },
  gun:       { headZ: rad(-3),   drop: 0,     armL: 0,         armR: rad(150) },   // pistol up beside the face
  blow:      { headZ: rad(-7),   drop: 0,     armL: 0,         armR: rad(150) },
}

// ════════════════════════════════════════════════════════════
//  Scene: the bot model
//  Units: 2D SVG px / 100, origin at the bot's middle (SVG x 100, y 111)
// ════════════════════════════════════════════════════════════
function createBot({ THREE, RoomEnvironment, RoundedBoxGeometry }, renderer, { dark = false, accent = CORAL, hatColor = 0x3A2414, hatBand = CORAL } = {}) {
  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environment = envTex
  const hemi = new THREE.HemisphereLight(0xffffff, 0x9aa3b5, 0.55)
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(2.5, 3.5, 5)
  const rim = new THREE.DirectionalLight(dark ? 0x9fc4ff : 0xffffff, dark ? 1.4 : 0.5); rim.position.set(-3, 2, -3)
  scene.add(hemi, key, rim)

  const disposables = [envTex]
  const track = (x) => { disposables.push(x); return x }
  const mat = (o) => track(new THREE.MeshPhysicalMaterial(o))
  const shellMat = mat({ color: SHELL, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 })
  const shadeMat = mat({ color: SHADE, roughness: 0.55 })
  const inkMat = mat({ color: INK, roughness: 0.18, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.08 })
  // `accent` colours the ear cups, chest light and antenna ball: coral for placeora's own bot,
  // a character's colour for the Gamification cast
  const coralMat = mat({ color: accent, roughness: 0.38, clearcoat: 0.5, emissive: accent, emissiveIntensity: 0.12 })
  const glowCoralMat = mat({ color: accent, roughness: 0.3, emissive: accent, emissiveIntensity: 0.25 })
  const mesh = (geo, m) => new THREE.Mesh(track(geo), m)

  const root = new THREE.Group()
  const bot = new THREE.Group()   // floats / jumps
  root.add(bot)
  scene.add(root)

  // Shadow on the floor (stays put while the bot floats)
  const shCanvas = document.createElement('canvas'); shCanvas.width = shCanvas.height = 128
  const sctx = shCanvas.getContext('2d')
  const grad = sctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, dark ? 'rgba(0,0,0,0.55)' : 'rgba(17,20,27,0.32)'); grad.addColorStop(1, 'rgba(0,0,0,0)')
  sctx.fillStyle = grad; sctx.fillRect(0, 0, 128, 128)
  const shadowTex = track(new THREE.CanvasTexture(shCanvas))
  const shadow = mesh(new THREE.PlaneGeometry(1.1, 1.1), track(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })))
  shadow.rotation.x = -Math.PI / 2; shadow.position.set(0, -1.04, 0); shadow.scale.set(1, 0.32, 1)
  root.add(shadow)

  // Body + chest light
  const body = mesh(new RoundedBoxGeometry(0.76, 0.68, 0.62, 6, 0.28), shellMat)
  body.position.set(0, -0.57, 0)
  const chest = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 32), glowCoralMat)
  chest.rotation.x = Math.PI / 2; chest.position.set(0, -0.6, 0.315)
  const chestRing = mesh(new THREE.TorusGeometry(0.085, 0.014, 12, 40), inkMat)
  chestRing.position.set(0, -0.6, 0.335)
  bot.add(body, chest, chestRing)

  // Arms (pivot at the shoulder)
  const makeArm = (side) => {
    const pivot = new THREE.Group(); pivot.position.set(0.38 * side, -0.39, 0)
    const arm = mesh(new THREE.CapsuleGeometry(0.105, 0.25, 8, 20), shellMat)
    arm.position.set(0.06 * side, -0.18, 0)
    pivot.add(arm); bot.add(pivot)
    return pivot
  }
  const armL = makeArm(-1), armR = makeArm(1)

  // Head (pivot at the neck, like the 2D version)
  const head = new THREE.Group(); head.position.set(0, -0.21, 0)
  bot.add(head)
  const skull = mesh(new RoundedBoxGeometry(1.4, 1.12, 1.1, 8, 0.42), shellMat)
  skull.position.set(0, 0.56, 0)
  const vs = new THREE.Shape(), vw = 1.06, vh = 0.74, vr = 0.3
  vs.moveTo(-vw / 2 + vr, -vh / 2); vs.lineTo(vw / 2 - vr, -vh / 2); vs.quadraticCurveTo(vw / 2, -vh / 2, vw / 2, -vh / 2 + vr)
  vs.lineTo(vw / 2, vh / 2 - vr); vs.quadraticCurveTo(vw / 2, vh / 2, vw / 2 - vr, vh / 2); vs.lineTo(-vw / 2 + vr, vh / 2)
  vs.quadraticCurveTo(-vw / 2, vh / 2, -vw / 2, vh / 2 - vr); vs.lineTo(-vw / 2, -vh / 2 + vr); vs.quadraticCurveTo(-vw / 2, -vh / 2, -vw / 2 + vr, -vh / 2)
  const visor = mesh(new THREE.ExtrudeGeometry(vs, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 4, curveSegments: 24 }), inkMat)
  visor.position.set(0, 0.54, 0.5)   // front face ≈ z 0.61
  head.add(skull, visor)

  const faceCanvas = document.createElement('canvas'); faceCanvas.width = FACE_W; faceCanvas.height = FACE_H
  const faceCtx = faceCanvas.getContext('2d')
  const faceTex = track(new THREE.CanvasTexture(faceCanvas))
  faceTex.colorSpace = THREE.SRGBColorSpace
  const face = mesh(new THREE.PlaneGeometry(1.12, 0.8), track(new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, toneMapped: false, depthWrite: false })))
  face.position.set(0, 0.54, 0.625)
  head.add(face)

  // Antenna
  const stalk = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 12), inkMat)
  stalk.position.set(0, 1.19, 0)
  const ball = mesh(new THREE.SphereGeometry(0.075, 24, 16), glowCoralMat)
  ball.position.set(0, 1.3, 0)
  head.add(stalk, ball)

  // Cowboy hat (Gamification): brim, crown with a pinch, band in the accent. Hidden unless asked
  // for; the antenna hides under it. Attached to the head, so it turns and tilts with it.
  const hatMat = mat({ color: hatColor, roughness: 0.75, clearcoat: 0.15 })
  const bandMat = mat({ color: hatBand, roughness: 0.4, clearcoat: 0.6 })
  const hat = new THREE.Group()
  const brim = mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.06, 48), hatMat)
  brim.scale.set(1, 1, 0.88); brim.position.set(0, 1.11, 0.02)
  const brimLip = mesh(new THREE.TorusGeometry(1.1, 0.045, 10, 48), hatMat)
  brimLip.rotation.x = Math.PI / 2; brimLip.scale.set(1, 0.88, 1); brimLip.position.set(0, 1.13, 0.02)
  const crown = mesh(new THREE.CylinderGeometry(0.5, 0.62, 0.58, 28), hatMat)
  crown.scale.set(1, 1, 0.9); crown.position.set(0, 1.42, 0)
  const crownTop = mesh(new THREE.SphereGeometry(0.5, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), hatMat)
  crownTop.scale.set(1, 0.42, 0.9); crownTop.position.set(0, 1.71, 0)
  const dent = mesh(new THREE.BoxGeometry(0.22, 0.2, 0.7), hatMat)
  dent.position.set(0, 1.84, 0); dent.scale.set(1, 0.5, 1)
  const hatBandRing = mesh(new THREE.TorusGeometry(0.6, 0.035, 10, 48), bandMat)
  hatBandRing.rotation.x = Math.PI / 2; hatBandRing.scale.set(1, 0.9, 1); hatBandRing.position.set(0, 1.2, 0)
  hat.add(brim, brimLip, crown, crownTop, hatBandRing)
  hat.rotation.z = rad(-6); hat.position.set(0.03, 0.02, 0)
  hat.visible = false
  head.add(hat)

  // Shades, for the winner: two lenses on the visor, a bridge, arms back to the ear cups
  const lensMat = mat({ color: 0x1A1410, roughness: 0.12, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 })
  const shades = new THREE.Group()
  for (const side of [-1, 1]) {
    const lens = mesh(new RoundedBoxGeometry(0.34, 0.2, 0.07, 4, 0.06), lensMat)
    lens.position.set(0.25 * side, 0.6, 0.66)
    const arm = mesh(new THREE.BoxGeometry(0.42, 0.035, 0.035), lensMat)
    arm.position.set(0.55 * side, 0.63, 0.42); arm.rotation.y = rad(-70 * side)
    shades.add(lens, arm)
  }
  const bridge = mesh(new THREE.BoxGeometry(0.16, 0.045, 0.045), lensMat)
  bridge.position.set(0, 0.63, 0.67)
  shades.add(bridge)
  shades.visible = false
  head.add(shades)

  // Headset (technical interviewer): band, ear cups, mic
  const band = mesh(new THREE.TorusGeometry(0.74, 0.045, 14, 64, Math.PI), inkMat)
  band.position.set(0, 0.66, 0); band.scale.set(1, 0.73, 1)
  head.add(band)
  const cups = [-1, 1].map((side) => {
    const cup = mesh(new RoundedBoxGeometry(0.2, 0.4, 0.34, 6, 0.09), coralMat)
    cup.position.set(0.74 * side, 0.5, 0)
    const pad = mesh(new RoundedBoxGeometry(0.06, 0.3, 0.26, 4, 0.03), shadeMat)
    pad.position.set(0.63 * side, 0.5, 0)
    head.add(cup, pad)
    return cup
  })
  const micCurve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.78, 0.3, 0.08), new THREE.Vector3(-0.72, -0.02, 0.42), new THREE.Vector3(-0.34, 0.06, 0.66))
  const mic = mesh(new THREE.TubeGeometry(micCurve, 24, 0.022, 8, false), inkMat)
  const micTip = mesh(new THREE.SphereGeometry(0.052, 16, 12), inkMat)
  micTip.position.copy(micCurve.getPoint(1))
  head.add(mic, micTip)

  // Listening rings around the ear cups
  const ringMat = () => track(new THREE.MeshBasicMaterial({ color: EYE, transparent: true, opacity: 0, toneMapped: false, depthWrite: false }))
  const rings = []
  for (const side of [-1, 1]) for (const phase of [0, 0.5]) {
    const r = mesh(new THREE.TorusGeometry(0.2, 0.012, 8, 48), ringMat())
    r.position.set(0.86 * side, 0.5, 0.05); r.rotation.y = Math.PI / 2 * side * 0.35
    r.userData.phase = phase
    head.add(r); rings.push(r)
  }

  // Thinking dots, celebrate sparkles, peek sweat drop
  const dotMat = () => track(new THREE.MeshBasicMaterial({ color: CORAL, transparent: true, opacity: 0, depthWrite: false }))
  const dots = [[0.5, 0.89, 0.035], [0.63, 0.99, 0.045], [0.78, 1.07, 0.055]].map(([x, y, r], i) => {
    const d = mesh(new THREE.SphereGeometry(r, 16, 12), dotMat()); d.position.set(x, y, 0.3); d.userData = { y, delay: i * 0.25 }; bot.add(d); return d
  })
  const sparkMat = () => track(new THREE.MeshBasicMaterial({ color: 0xffc94d, transparent: true, opacity: 0, toneMapped: false, depthWrite: false }))
  const sparks = [[-0.78, 0.71, 0.09], [0.78, 0.65, 0.07], [-0.7, -0.17, 0.06], [0.72, -0.13, 0.08]].map(([x, y, r], i) => {
    const sp = mesh(new THREE.OctahedronGeometry(r), sparkMat()); sp.position.set(x, y, 0.35); sp.scale.set(1, 1.6, 0.4); sp.userData = { delay: i * 0.3 }; bot.add(sp); return sp
  })
  const drop = mesh(new THREE.SphereGeometry(0.045, 16, 12), track(new THREE.MeshPhysicalMaterial({ color: 0x7fd3ff, transparent: true, opacity: 0, roughness: 0.1, clearcoat: 1 })))
  drop.scale.set(1, 1.35, 1); drop.position.set(0.62, 0.92, 0.4)
  head.add(drop)

  return {
    scene, root, bot, head, armL, armR, chest, ball, stalk, rings, dots, sparks, drop, cups, hat, shades,
    faceCtx, faceTex,
    dispose() {
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose() })
      disposables.forEach((d) => d.dispose?.())
      pmrem.dispose()
    },
  }
}

// Apply a mood pose instantly (used by the still renderer)
function applyStillPose(b, mood) {
  const p = POSES[mood] || POSES.idle
  b.head.rotation.set(0, 0, p.headZ); b.head.position.y = -0.21 + p.drop
  b.armL.rotation.z = p.armL; b.armR.rotation.z = p.armR
  b.root.rotation.y = mood === 'celebrate' ? 0 : -0.18
  b.head.rotation.y = mood === 'thinking' ? 0.12 : 0
  b.bot.position.y = mood === 'celebrate' ? 0.08 : 0
  b.dots.forEach((d) => { d.material.opacity = mood === 'thinking' ? 0.9 : 0 })
  b.sparks.forEach((s) => { s.material.opacity = mood === 'celebrate' ? 1 : 0 })
  b.rings.forEach((r, i) => { r.material.opacity = mood === 'listening' && i % 2 === 0 ? 0.6 : 0; r.scale.setScalar(1.1) })
  b.drop.material.opacity = mood === 'peek' ? 0.9 : 0
  drawFace(b.faceCtx, mood, { talk: 0.7 })
  b.faceTex.needsUpdate = true
}

function makeRenderer(THREE, canvas, w, h, pixelRatio) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false, powerPreference: 'low-power' })
  renderer.setPixelRatio(pixelRatio)
  renderer.setSize(w, h, false)
  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  // Neutral tone mapping keeps brand colours (coral, the placeora gradient) true; ACES washes them out
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.0
  return renderer
}

function makeCamera(THREE, w, h) {
  const cam = new THREE.PerspectiveCamera(22, w / h, 0.1, 50)
  cam.position.set(0, 0.08, 6.7)
  cam.lookAt(0, 0.04, 0)
  return cam
}

// ════════════════════════════════════════════════════════════
//  Live 3D bot
// ════════════════════════════════════════════════════════════
const Mascot3DLive = forwardRef(function Mascot3DLive({ mood = 'idle', size = 200, dark = false, hat = false, shades = false, accent, hatColor, hatBand, onFail, onReady }, ref) {
  const canvasRef = useRef(null)
  const stateRef = useRef({ mood, override: null, overrideUntil: 0, hopAt: -1, leanUntil: 0, spinAt: -1, hat, shades })
  const [ready, setReady] = useState(false)
  const w = size, h = Math.round(size * 1.11)

  stateRef.current.mood = mood
  stateRef.current.hat = hat
  stateRef.current.shades = shades

  useImperativeHandle(ref, () => {
    const now = () => performance.now() / 1000
    const flash = (m, ms) => { const s = stateRef.current; s.override = m; s.overrideUntil = now() + ms / 1000 }
    return {
      wave() { flash('wave', 1400) },
      present() { stateRef.current.hopAt = now() },
      spinChange() { stateRef.current.hopAt = now() },
      leanIn() { if (['thinking', 'idle'].includes(stateRef.current.mood)) stateRef.current.leanUntil = now() + 0.7 },
      timerPeek() { flash('peek', 1600) },
      nod() { stateRef.current.leanUntil = now() + 0.5 },
      scoreReact(score) {
        if (score == null) return
        flash(score >= 4 ? 'celebrate' : score >= 2 ? 'encourage' : 'concerned', 1400)
      },
    }
  }, [])

  useEffect(() => {
    let disposed = false
    let raf = 0, renderer = null, bot = null, io = null
    let visible = true
    const reduced = prefersReducedMotion()
    const look = { x: 0, y: 0, tx: 0, ty: 0 }
    const onMove = (e) => {
      const c = canvasRef.current
      if (!c) return
      const b = c.getBoundingClientRect()
      if (!b.width) return
      const dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height * 0.35)
      const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 420)
      look.tx = (dx / d) * k; look.ty = (dy / d) * k
    }

    loadThree().then((lib) => {
      if (disposed) return
      const { THREE } = lib
      renderer = makeRenderer(THREE, canvasRef.current, w, h, Math.min(window.devicePixelRatio || 1, 1.75))
      const camera = makeCamera(THREE, w, h)
      bot = createBot(lib, renderer, { dark, accent: accent ?? CORAL, hatColor: hatColor ?? 0x3A2414, hatBand: hatBand ?? (accent ?? CORAL) })
      canvasRef.current.addEventListener('webglcontextlost', (e) => { e.preventDefault(); onFail?.() }, { once: true })

      const cur = { headZ: 0, drop: 0, armL: 0, armR: 0, lean: 0 }
      let lastFace = '', blinkUntil = 0, nextBlink = 2 + Math.random() * 2, shown = false
      const t0 = performance.now() / 1000
      let prev = t0

      const frame = () => {
        raf = requestAnimationFrame(frame)
        if (!visible || document.hidden) return
        const now = performance.now() / 1000, t = now - t0
        const dt = Math.min(0.05, now - prev); prev = now
        const st = stateRef.current
        if (st.override && now > st.overrideUntil) st.override = null
        const m = st.override || st.mood
        const p = POSES[m] || POSES.idle
        const ease = 1 - Math.exp(-dt * 9)

        // pose targets
        let armR = p.armR
        if (m === 'wave') armR = rad(130) + Math.sin(t * 9) * rad(20)
        const leaning = now < st.leanUntil
        cur.headZ += (p.headZ + (m === 'talking' ? Math.sin(t * 3.9) * rad(2) : 0) - cur.headZ) * ease
        cur.drop += (p.drop + (leaning ? -0.04 : 0) - cur.drop) * ease
        cur.armL += (p.armL - cur.armL) * ease
        cur.armR += (armR - cur.armR) * ease
        cur.lean += ((leaning ? 1 : 0) - cur.lean) * ease

        // pointer tracking
        look.x += (look.tx - look.x) * ease; look.y += (look.ty - look.y) * ease

        // body motion
        let y = reduced ? 0 : -Math.sin(t * (2 * Math.PI) / (m === 'concerned' ? 5.5 : 3.6)) * 0.045
        let sx = 1, sy = 1
        if (!reduced && m === 'encourage') y += Math.max(0, Math.sin(t * (2 * Math.PI) / 1.4)) * 0.08
        if (!reduced && m === 'celebrate') {
          const ph = (t % 0.9) / 0.9, up = Math.max(0, Math.sin(ph * Math.PI))
          y += up * 0.22; sx = 1 + (ph < 0.15 ? 0.05 : 0) - up * 0.03; sy = 1 - (ph < 0.15 ? 0.07 : 0) + up * 0.04
        }
        if (st.hopAt > 0 && now - st.hopAt < 0.5) y += Math.sin(((now - st.hopAt) / 0.5) * Math.PI) * 0.16
        bot.bot.position.y = y
        bot.bot.scale.set(sx, sy, sx)
        let spin = 0
        if (st.spinAt > 0 && now - st.spinAt < 0.9) { const q = (now - st.spinAt) / 0.9; spin = (1 - Math.pow(1 - q, 3)) * Math.PI * 2 }
        bot.root.rotation.y = (reduced ? -0.12 : Math.sin(t * 0.55) * 0.16 - 0.06) + look.x * 0.28 + spin
        bot.head.rotation.set(look.y * 0.16 + cur.lean * 0.12, look.x * 0.32 + (m === 'thinking' ? 0.12 : 0), cur.headZ)
        bot.head.position.y = -0.21 + cur.drop
        bot.head.scale.setScalar(1 + cur.lean * 0.04)
        bot.armL.rotation.z = cur.armL; bot.armR.rotation.z = cur.armR
        bot.hat.visible = !!st.hat; bot.stalk.visible = !st.hat; bot.ball.visible = !st.hat
        bot.shades.visible = !!st.shades

        // glow while talking
        const glow = m === 'talking' ? 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 6.3)) : 0.25
        bot.chest.material.emissiveIntensity = glow
        bot.ball.material.emissiveIntensity = glow

        // effects
        bot.rings.forEach((r) => {
          if (m !== 'listening') { r.material.opacity = 0; return }
          const q = ((t / 1.8) + r.userData.phase) % 1
          r.scale.setScalar(0.6 + q); r.material.opacity = 0.9 * (1 - q)
        })
        bot.dots.forEach((d) => {
          if (m !== 'thinking') { d.material.opacity = 0; return }
          const q = 0.5 + 0.5 * Math.sin((t - d.userData.delay) * (2 * Math.PI) / 1.5)
          d.material.opacity = 0.15 + 0.85 * q; d.position.y = d.userData.y + q * 0.04
        })
        bot.sparks.forEach((s) => {
          if (m !== 'celebrate') { s.material.opacity = 0; return }
          const q = 0.5 + 0.5 * Math.sin((t - s.userData.delay) * (2 * Math.PI) / 1.2)
          s.material.opacity = q; s.scale.set(0.4 + 0.7 * q, (0.4 + 0.7 * q) * 1.6, 0.4); s.rotation.z = t
        })
        if (m === 'peek') {
          const q = (t % 1.6) / 1.6
          bot.drop.material.opacity = q < 0.2 ? q * 5 : 1 - q
          bot.drop.position.y = 0.92 - q * 0.18
        } else bot.drop.material.opacity = 0

        // face: blink + talk + look
        if (t > nextBlink) { blinkUntil = t + 0.16; nextBlink = t + 2.8 + Math.random() * 2.4 }
        const blink = !reduced && t < blinkUntil ? Math.sin(((blinkUntil - t) / 0.16) * Math.PI) : 0
        const talk = m === 'talking' ? 0.5 + 0.5 * Math.sin(t * 19.6) : 0
        const lx = look.x * 6, ly = Math.max(-4, Math.min(5, look.y * 5))
        const key = `${m}|${blink.toFixed(2)}|${talk.toFixed(2)}|${lx.toFixed(1)}|${ly.toFixed(1)}`
        if (key !== lastFace) {
          drawFace(bot.faceCtx, m, { blink, talk, lx, ly })
          bot.faceTex.needsUpdate = true
          lastFace = key
        }
        renderer.render(bot.scene, camera)
        if (!shown) { shown = true; setReady(true); onReady?.() }
      }
      frame()
      document.addEventListener('mousemove', onMove, { passive: true })
      io = new IntersectionObserver(([e]) => { visible = e.isIntersecting }, { threshold: 0.01 })
      io.observe(canvasRef.current)
    }).catch(() => onFail?.())

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      document.removeEventListener('mousemove', onMove)
      io?.disconnect()
      bot?.dispose()
      if (renderer) { renderer.dispose(); renderer.forceContextLoss() }
    }
    // Canvas size and surface are fixed per mount; mood changes flow through stateRef
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h, dark, accent, hatColor, hatBand])

  const onClick = () => {
    const st = stateRef.current, now = performance.now() / 1000
    st.spinAt = now; st.override = 'surprised'; st.overrideUntil = now + 0.9
  }

  return (
    <canvas ref={canvasRef} className="prm3d" onClick={onClick}
      style={{ width: w, height: h, display: 'block', cursor: 'pointer', opacity: ready ? 1 : 0, transition: 'opacity .35s ease' }}
      aria-label={`AI interviewer, ${mood}`} role="img" />
  )
})

// ════════════════════════════════════════════════════════════
//  Stills: one shared offscreen renderer, one cached PNG per mood
// ════════════════════════════════════════════════════════════
const STILL_W = 300, STILL_H = Math.round(300 * 1.11)
const stillCache = new Map()
let stillRig = null
async function getStill(mood, dark) {
  const cacheKey = `${mood}|${dark ? 1 : 0}`
  if (stillCache.has(cacheKey)) return stillCache.get(cacheKey)
  const lib = await loadThree()
  if (!stillRig || stillRig.dark !== dark) {
    if (stillRig) { stillRig.bot.dispose(); stillRig.renderer.dispose(); stillRig.renderer.forceContextLoss() }
    const canvas = document.createElement('canvas')
    const renderer = makeRenderer(lib.THREE, canvas, STILL_W, STILL_H, 1)
    stillRig = { dark, canvas, renderer, camera: makeCamera(lib.THREE, STILL_W, STILL_H), bot: createBot(lib, renderer, { dark }) }
  }
  applyStillPose(stillRig.bot, mood)
  stillRig.renderer.render(stillRig.bot.scene, stillRig.camera)
  const url = stillRig.canvas.toDataURL('image/png')
  stillCache.set(cacheKey, url)
  return url
}

function MascotStill({ mood = 'idle', size = 100, dark = false }) {
  const [url, setUrl] = useState(() => stillCache.get(`${mood}|${dark ? 1 : 0}`) || null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    getStill(mood, dark).then((u) => { if (alive) setUrl(u) }).catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [mood, dark])
  if (failed) return <InterviewMascot state={mood} interviewType="technical" surface={dark ? 'dark' : 'light'} size={size} showLabel={false} />
  return url
    ? <img src={url} width={size} height={Math.round(size * 1.11)} alt="" aria-hidden="true" style={{ display: 'block' }} />
    : <span style={{ display: 'block', width: size, height: Math.round(size * 1.11) }} aria-hidden="true" />
}

// ════════════════════════════════════════════════════════════
//  Public: BotMascot (picks live / still / 2D fallback)
// ════════════════════════════════════════════════════════════
export const BotMascot = forwardRef(function BotMascot({ mood = 'idle', size = 160, dark = false, qNum = 0, hat = false, shades = false, accent, hatColor, hatBand, onReady }, ref) {
  const [failed, setFailed] = useState(false)
  const webgl = typeof window !== 'undefined' && hasWebGL()
  if (!webgl || failed) {
    return <InterviewMascot ref={ref} state={mood} interviewType="technical" interviewMode="normal" qNum={qNum}
      surface={dark ? 'dark' : 'light'} size={size} showLabel={false} />
  }
  const outfit = hat || shades || accent != null
  if (size >= LIVE_MIN_SIZE || outfit) {
    return <Mascot3DLive ref={ref} mood={mood} size={size} dark={dark} hat={hat} shades={shades} accent={accent} hatColor={hatColor} hatBand={hatBand} onFail={() => setFailed(true)} onReady={onReady} />
  }
  return <MascotStill mood={mood} size={size} dark={dark} />
})

// ════════════════════════════════════════════════════════════
//  placeora "g" in 3D
// ════════════════════════════════════════════════════════════
function createG({ THREE, RoomEnvironment }, renderer) {
  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environment = envTex
  const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(2, 3, 4)
  scene.add(key, new THREE.HemisphereLight(0xffffff, 0x8890a0, 0.6))

  // Path: full bowl (starting at its right side, counter-clockwise), then the stem down the
  // right and a hook to the left that ends in the black dot, as in the placeora mark.
  const R = 0.34, cy = 0.2, pts = []
  for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * R, cy + Math.sin(a) * R, 0)) }
  const stemTop = new THREE.Vector3(R, cy, 0)
  for (let i = 1; i <= 10; i++) pts.push(new THREE.Vector3(R, cy - (i / 10) * 0.52, 0))
  const hook = new THREE.QuadraticBezierCurve3(new THREE.Vector3(R, cy - 0.52, 0), new THREE.Vector3(R, -0.62, 0), new THREE.Vector3(-0.06, -0.62, 0))
  for (let i = 1; i <= 16; i++) pts.push(hook.getPoint(i / 16))
  void stemTop
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
  const tubular = 220, radial = 18
  const geo = new THREE.TubeGeometry(curve, tubular, 0.085, radial, false)
  // Colour along the path: green → orange (top) → red (left) → crimson (bottom) → green stem → dark
  const stops = [[0, '#6FBF4A'], [0.2, '#FF8A1E'], [0.36, '#F2453D'], [0.52, '#D6284A'], [0.66, '#6FBF4A'], [0.85, '#3E9B52'], [1, '#2E3A30']]
  const col = new THREE.Color(), a = new THREE.Color(), b = new THREE.Color()
  const colorAt = (u) => {
    for (let i = 1; i < stops.length; i++) if (u <= stops[i][0]) {
      const [u0, c0] = stops[i - 1], [u1, c1] = stops[i]
      return col.copy(a.set(c0)).lerp(b.set(c1), (u - u0) / (u1 - u0))
    }
    return col.set(stops[stops.length - 1][1])
  }
  const colors = new Float32Array(geo.attributes.position.count * 3)
  for (let s = 0; s <= tubular; s++) {
    const c = colorAt(s / tubular)
    for (let r = 0; r <= radial; r++) { const idx = (s * (radial + 1) + r) * 3; colors[idx] = c.r; colors[idx + 1] = c.g; colors[idx + 2] = c.b }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.15 })
  const tube = new THREE.Mesh(geo, mat)
  const capGeo = new THREE.SphereGeometry(0.085, 20, 14)
  const capMat = new THREE.MeshPhysicalMaterial({ color: colorAt(0).clone(), roughness: 0.32, clearcoat: 0.9 })
  const cap = new THREE.Mesh(capGeo, capMat); cap.position.copy(curve.getPoint(0))
  const dotGeo = new THREE.SphereGeometry(0.13, 28, 20)
  const dotMat = new THREE.MeshPhysicalMaterial({ color: 0x14161b, roughness: 0.2, clearcoat: 1 })
  const dot = new THREE.Mesh(dotGeo, dotMat); dot.position.copy(curve.getPoint(1)).add(new THREE.Vector3(-0.1, -0.02, 0))

  const g = new THREE.Group(); g.add(tube, cap, dot); g.position.y = 0.2
  scene.add(g)
  return {
    scene, g,
    dispose() { [geo, mat, capGeo, capMat, dotGeo, dotMat, envTex].forEach((x) => x.dispose()); pmrem.dispose() },
  }
}

export function BrandG3D({ size = 42, fallbackSrc, className = '' }) {
  const canvasRef = useRef(null)
  const [failed, setFailed] = useState(() => typeof window !== 'undefined' && !hasWebGL())
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (failed) return
    let disposed = false, raf = 0, renderer = null, gm = null, io = null, visible = true
    const reduced = prefersReducedMotion()
    loadThree().then((lib) => {
      if (disposed) return
      const { THREE } = lib
      renderer = makeRenderer(THREE, canvasRef.current, size, size, Math.min((window.devicePixelRatio || 1) * 1.5, 3))
      const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 20); cam.position.set(0, 0, 4.2); cam.lookAt(0, 0.05, 0)
      gm = createG(lib, renderer)
      const t0 = performance.now() / 1000
      let shown = false
      const frame = () => {
        raf = requestAnimationFrame(frame)
        if (!visible || document.hidden) return
        const t = performance.now() / 1000 - t0
        gm.g.rotation.y = reduced ? -0.35 : Math.sin(t * 0.9) * 0.55
        gm.g.rotation.x = reduced ? 0.1 : Math.sin(t * 0.6) * 0.12
        renderer.render(gm.scene, cam)
        if (!shown) { shown = true; setReady(true) }
      }
      frame()
      io = new IntersectionObserver(([e]) => { visible = e.isIntersecting }, { threshold: 0.01 })
      io.observe(canvasRef.current)
    }).catch(() => setFailed(true))
    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      io?.disconnect()
      gm?.dispose()
      if (renderer) { renderer.dispose(); renderer.forceContextLoss() }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, failed])

  if (failed) return fallbackSrc ? <img className={className} src={fallbackSrc} alt="placeora" /> : null
  return (
    <canvas ref={canvasRef} className={className} role="img" aria-label="placeora"
      style={{ width: size, height: size, display: 'block', opacity: ready ? 1 : 0, transition: 'opacity .35s ease' }} />
  )
}


// ════════════════════════════════════════════════════════════
//  placeora mark: the blue ribbon (top) and the coral-to-blue swoosh (bottom) spin around the
//  scholar (head + mortarboard) and the paper plane, which stay still. Shapes are traced from the
//  brand artwork in its 512 x 512 frame (public/brand/placeora-mark.png) and extruded with a bevel.
// ════════════════════════════════════════════════════════════
const PZ_PIVOT_X = 240                                  // the scholar's head: the spin axis passes through it
function createplaceora({ THREE, RoomEnvironment }, renderer) {
  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environment = envTex
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(2, 3, 4)
  scene.add(key, new THREE.HemisphereLight(0xffffff, 0x8890a0, 0.35))
  const X = (x) => (x - 256) / 256, Y = (y) => (256 - y) / 256      // artwork px -> world units
  const disposables = [envTex]

  const extrude = (draw, depth = 0.11) => {
    const s = new THREE.Shape()
    draw({
      m: (x, y) => s.moveTo(X(x), Y(y)), l: (x, y) => s.lineTo(X(x), Y(y)),
      c: (a, b, c, d, e, f) => s.bezierCurveTo(X(a), Y(b), X(c), Y(d), X(e), Y(f)),
    })
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 5, curveSegments: 40 })
    g.translate(0, 0, -depth / 2)
    disposables.push(g)
    return g
  }
  // colour each vertex from a gradient running from point A to point B (artwork px)
  const paint = (geo, ax, ay, bx, by, stops) => {
    const col = new THREE.Color(), c0 = new THREE.Color(), c1 = new THREE.Color()
    const A = [X(ax), Y(ay)], B = [X(bx), Y(by)], d = [B[0] - A[0], B[1] - A[1]], len2 = d[0] * d[0] + d[1] * d[1]
    const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const u = Math.min(1, Math.max(0, ((pos.getX(i) - A[0]) * d[0] + (pos.getY(i) - A[1]) * d[1]) / len2))
      let k = 1
      while (k < stops.length - 1 && u > stops[k][0]) k++
      const [u0, s0] = stops[k - 1], [u1, s1] = stops[k]
      col.copy(c0.set(s0)).lerp(c1.set(s1), (u - u0) / (u1 - u0 || 1))
      colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return geo
  }
  const glossy = (opts) => { const m = new THREE.MeshPhysicalMaterial({ roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.18, envMapIntensity: 0.45, ...opts }); disposables.push(m); return m }

  // Top ribbon: a thick rounded "Γ" from the purple foot (left) to the cyan tip (right)
  const ribbonGeo = paint(extrude(({ m, c, l }) => {
    m(78, 272)
    c(60, 200, 58, 120, 95, 70)
    c(125, 30, 170, 20, 230, 20)
    l(430, 18)
    c(470, 18, 476, 62, 455, 86)
    c(444, 101, 420, 108, 395, 108)
    l(215, 110)
    c(175, 112, 152, 135, 150, 175)
    l(150, 240)
    c(150, 262, 120, 282, 78, 272)
  }), 80, 270, 465, 30, [[0, '#8a1fe6'], [0.35, '#3424d6'], [0.7, '#1466ee'], [1, '#12b4f2']])
  const ribbon = new THREE.Mesh(ribbonGeo, glossy({ vertexColors: true }))

  // Lower swoosh: a leaf from the peach tip (bottom left) up to the blue tip (upper right)
  const swooshGeo = paint(extrude(({ m, c }) => {
    m(100, 470)
    c(85, 430, 95, 355, 160, 320)
    c(230, 285, 300, 290, 375, 245)
    c(360, 300, 320, 340, 250, 365)
    c(180, 390, 150, 430, 130, 480)
    c(125, 495, 105, 495, 100, 470)
  }), 105, 485, 372, 250, [[0, '#ff8a45'], [0.3, '#ff4766'], [0.58, '#a325d4'], [0.8, '#3a2ce0'], [1, '#2266f0']])
  const swoosh = new THREE.Mesh(swooshGeo, glossy({ vertexColors: true }))

  // Paper plane (static): an arrowhead pointing up and right, with a notch at the back
  const planeGeo = paint(extrude(({ m, l }) => {
    m(440, 160); l(342, 214); l(388, 226); l(408, 287); l(440, 160)
  }, 0.07), 345, 215, 440, 165, [[0, '#ff5a3e'], [1, '#ff8a55']])
  const plane = new THREE.Mesh(planeGeo, glossy({ vertexColors: true }))

  // Scholar (static): head + mortarboard + tassels
  const coral = glossy({ color: 0xff5c40 }), cap = glossy({ color: 0xff7a68 })
  const headGeo = new THREE.SphereGeometry(0.13, 40, 28); disposables.push(headGeo)
  const head = new THREE.Mesh(headGeo, coral); head.position.set(X(240), Y(242), 0)
  const boardGeo = new THREE.BoxGeometry(0.34, 0.025, 0.34); disposables.push(boardGeo)
  const board = new THREE.Mesh(boardGeo, cap); board.position.set(X(240), Y(186), 0.02); board.rotation.set(0.42, Math.PI / 4, 0)
  const crownGeo = new THREE.CylinderGeometry(0.1, 0.12, 0.08, 32); disposables.push(crownGeo)
  const crown = new THREE.Mesh(crownGeo, cap); crown.position.set(X(240), Y(203), 0.02)
  const strGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.12, 8); disposables.push(strGeo)
  const ballGeo = new THREE.SphereGeometry(0.026, 16, 12); disposables.push(ballGeo)
  const scholar = new THREE.Group()
  scholar.add(head, board, crown)
  for (const sx of [184, 296]) {
    const str = new THREE.Mesh(strGeo, cap); str.position.set(X(sx), Y(200), 0.05)
    const ball = new THREE.Mesh(ballGeo, cap); ball.position.set(X(sx), Y(218), 0.05)
    scholar.add(str, ball)
  }

  // The spinning parts sit in groups whose origin is on the vertical axis through the head
  const px = X(PZ_PIVOT_X)
  const top = new THREE.Group(), bottom = new THREE.Group()
  ribbon.position.x = -px; swoosh.position.x = -px
  top.add(ribbon); bottom.add(swoosh)
  top.position.x = px; bottom.position.x = px
  const g = new THREE.Group()
  g.add(top, bottom, scholar, plane)
  g.position.set(-0.02, -0.02, 0)
  scene.add(g)
  return {
    scene, g, top, bottom,
    dispose() { disposables.forEach((x) => x.dispose()); pmrem.dispose() },
  }
}

// The old placeora 3D mark, kept for reference; since 08-10-2026 the logo is ArrowMark.
export function PlaceoraMarkClassic3D({ size = 42, fallbackSrc = '/brand/placeora-mark.png', className = '', speed = 1 }) {
  const canvasRef = useRef(null)
  const [failed, setFailed] = useState(() => typeof window !== 'undefined' && !hasWebGL())
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (failed) return
    let disposed = false, raf = 0, renderer = null, mk = null, io = null, visible = true
    const reduced = prefersReducedMotion()
    loadThree().then((lib) => {
      if (disposed) return
      const { THREE } = lib
      renderer = makeRenderer(THREE, canvasRef.current, size, size, Math.min((window.devicePixelRatio || 1) * 1.5, 3))
      const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 30); cam.position.set(0, 0, 5.1); cam.lookAt(0, 0, 0)
      mk = createplaceora(lib, renderer)
      const t0 = performance.now() / 1000
      let shown = false
      const frame = () => {
        raf = requestAnimationFrame(frame)
        if (!visible || document.hidden) return
        const t = (performance.now() / 1000 - t0) * speed
        if (reduced) {
          mk.top.rotation.y = 0; mk.bottom.rotation.y = 0
        } else {
          mk.top.rotation.y = t * 1.1                      // one turn about every 5.7 s
          mk.bottom.rotation.y = -t * 1.1                   // the swoosh turns the other way
          mk.g.rotation.x = Math.sin(t * 0.7) * 0.06
        }
        renderer.render(mk.scene, cam)
        if (!shown) { shown = true; setReady(true) }
      }
      frame()
      io = new IntersectionObserver(([e]) => { visible = e.isIntersecting }, { threshold: 0.01 })
      io.observe(canvasRef.current)
    }).catch(() => setFailed(true))
    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      io?.disconnect()
      mk?.dispose()
      if (renderer) { renderer.dispose(); renderer.forceContextLoss() }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, failed])

  if (failed) return fallbackSrc ? <img className={className} src={fallbackSrc} alt="placeora" style={{ width: size, height: size }} /> : null
  return (
    <canvas ref={canvasRef} className={className} role="img" aria-label="placeora"
      style={{ width: size, height: size, display: 'block', opacity: ready ? 1 : 0, transition: 'opacity .35s ease' }} />
  )
}

// placeora's logo mark is the 3D bars-and-arrow (08-10-2026); every existing use follows.
export { ArrowMark as PlaceoraMark3D }
