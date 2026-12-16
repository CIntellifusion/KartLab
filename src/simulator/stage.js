import * as T from 'three'
import { makeKart } from './kart.js'
import { texture } from './landscape.js'
import { buildVenue } from './venue.js'
import { makeVisorEffect } from './visor.js'
import {
  angle,
  lookup,
  sample,
  refTime,
  clamp,
  mix,
  bounds,
  isBaolong,
  isShanghai,
  length,
  at,
  wrap,
} from './track.js'
// 相对于初版的震动强度；平滑和频率限制独立保留。
const helmetMotion = 0.4
export async function initStage(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  const renderVisor = makeVisorEffect(renderer)
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(48, 1, 0.047, 640)
  scene.fog = new T.FogExp2(isShanghai ? 0x929ba8 : 0xd3e4e8, isBaolong ? 0.0068 : 0.0058)
  const { sky, guide, lamp } = await buildVenue(scene)
  const light = new T.DirectionalLight(0xffefd3, 2.45)
  light.position.set(-31, 119, -41)
  light.target.position.set(14, 0, 53)
  light.castShadow = true
  light.shadow.mapSize.set(2048, 2048)
  Object.assign(light.shadow.camera, {
    left: -113,
    right: 113,
    bottom: -113,
    top: 113,
    near: 10,
    far: 320,
  })
  if (!isBaolong) {
    const radius = bounds.radius + 12
    Object.assign(light.shadow.camera, {
      left: -radius,
      right: radius,
      bottom: -radius,
      top: radius,
      far: radius * 4,
    })
    light.position.set(bounds.x - radius * 0.4, radius * 1.1, bounds.z - radius * 0.67)
    light.target.position.set(bounds.x, 0, bounds.z)
    light.color.setHex(isShanghai ? 0xffd0bd : 0xf8f8ff)
    light.intensity = isShanghai ? 1.54 : 1.8
  }
  light.shadow.camera.updateProjectionMatrix()
  light.shadow.normalBias = 0.026
  light.shadow.bias = -0.00016
  const fill = new T.HemisphereLight(0xe6f4ff, 0x8796a1, 1.84)
  const rim = new T.DirectionalLight(0xfff1e0, 0.59)
  rim.position.set(4, 2, 6)
  if (isShanghai) {
    fill.color.setHex(0xb8d4ff)
    fill.intensity = 1.64
    rim.color.setHex(0xb5dfff)
  }
  scene.add(light, light.target, fill, rim)
  const kart = makeKart(),
    ghost = makeKart()
  scene.add(kart.group, ghost.group)
  const ghostMat = new T.MeshBasicMaterial({
    color: 0x76f8ff,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
  })
  ghost.group.traverse((o) => {
    if (o.isMesh) {
      o.material = ghostMat
      o.castShadow = false
    }
  })
  const shade = texture(256, 256, (c, w, h) => {
    c.filter = 'blur(12px)'
    c.fillStyle = '#060c19ed'
    c.beginPath()
    c.roundRect(36, 35, 184, 186, 42)
    c.fill()
    c.filter = 'blur(5px)'
    c.fillStyle = '#040711f4'
    c.beginPath()
    c.roundRect(53, 54, 150, 149, 17)
    c.fill()
  })
  const shadow = new T.Mesh(
    new T.PlaneGeometry(2.67, 1.87),
    new T.MeshBasicMaterial({ transparent: true, map: shade, opacity: 0.88, depthWrite: false })
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.035
  shadow.renderOrder = 2
  kart.group.add(shadow)
  const pathShade = shadow.clone()
  pathShade.material = shadow.material.clone()
  pathShade.material.opacity = 0.34
  pathShade.position.set(0.28, 0.034, 0.45)
  kart.group.add(pathShade)
  let width = 0,
    height = 0,
    yaw = null,
    lastView = -1,
    roll = 0,
    lat = 0,
    headYaw = 0,
    hitShake = 0,
    helmetBob = 0,
    helmetPitch = null,
    visorMotion = 0,
    clock = 0,
    prevMenu = null
  let scale = Math.min(devicePixelRatio || 1, 1.5)
  const resize = () => {
    width = canvas.clientWidth
    height = canvas.clientHeight
    renderer.setPixelRatio(scale)
    renderer.setSize(width, height, false)
    cam.aspect = width / height
    cam.updateProjectionMatrix()
  }
  resize()
  function snap() {
    yaw = null
    roll = 0
    headYaw = 0
    hitShake = 0
    helmetBob = 0
    helmetPitch = null
    visorMotion = 0
  }
  function render(session, menu, view, count, dt, body = session.k) {
    if (canvas.clientWidth !== width || canvas.clientHeight !== height) resize()
    const k = body,
      ratio = cam.aspect
    const helmet = !menu && view === 1
    clock += dt
    hitShake = Math.max(hitShake * Math.exp(-dt * 4), k.hit || 0)
    if (prevMenu !== menu) {
      // Static shadow map for the circuit. In the grid view it includes the parked kart.
      kart.group.traverse((m) => {
        if (m.isMesh && m !== shadow && m !== pathShade) m.castShadow = menu
      })
      renderer.shadowMap.needsUpdate = true
      prevMenu = menu
    }
    if (lastView !== view) {
      snap()
      lastView = view
    }
    guide.visible = !menu && session.opt.line
    lamp.color.setHex(count > 0 ? 0xff3535 : 0x62ff89)
    kart.update(menu ? -0.16 : k.steer, k.distance, k.brake, helmet)
    ghost.group.visible = false
    if (!menu && session.opt.ghost && session.lap > 0 && session.time < refTime) {
      const u = lookup(session.time, 0),
        point = sample(u, 0, true)
      const d = Math.hypot(k.x - point.x, k.z - point.z)
      ghost.group.visible = d > 1.55 && d < 110
      if (ghost.group.visible) {
        ghostMat.opacity = clamp((d - 1.55) * 0.075, 0, 0.24)
        ghost.group.position.set(point.x, 0.035, point.z)
        ghost.group.rotation.y = -point.yaw
        ghost.update(angle(sample(u + 2, 0, true).yaw - point.yaw) * 0.45, at(u, 1), 0, false)
      }
    }
    cam.clearViewOffset()
    if (menu) {
      const show = isBaolong
        ? { x: 24, z: 1.95, yaw: 0 }
        : sample(lookup((isShanghai ? 1 : -1) * Math.min(19, length * 0.044), 1))
      if (!isBaolong) {
        const gate = sample(0)
        show.yaw = Math.atan2(show.z - gate.z, show.x - gate.x) - 0.15
      }
      const cos = Math.cos(show.yaw),
        sin = Math.sin(show.yaw)
      kart.group.position.set(show.x, 0.012, show.z)
      kart.group.rotation.set(0, -1.1 - show.yaw, 0)
      const isTall = ratio < 0.9
      cam.fov =
        (2 * Math.atan(isTall ? Math.max(0.56, 0.356 / ratio) : Math.max(0.34, 0.54 / ratio)) * 180) /
        Math.PI
      cam.position.set(show.x + 3.52 * cos - 1.04 * sin, 0.976, show.z + 3.52 * sin + 1.04 * cos)
      cam.lookAt(show.x, 0.61, show.z)
      cam.setViewOffset(
        width,
        height,
        -(isTall ? 0.014 : 0.192) * width,
        -(isTall ? 0.076 : 0.021) * height,
        width,
        height
      )
      yaw = null
    } else {
      const motion = clamp(Math.abs(k.v) / 12, 0, 1.3)
      const vibrations =
        (Math.sin(k.distance * 7.48) * k.curb * 0.021 + Math.sin(k.distance * 14) * k.grass * 0.013) *
        motion
      // 以时间限制碎震频率，避免高速时按距离采样产生剧烈闪动。
      const chatter =
        (Math.sin(clock * Math.PI * 14) * 0.0026 +
          Math.sin(clock * Math.PI * 22 + 1.7) * 0.0013) * motion * helmetMotion
      const y = 0.012 + vibrations * (helmet ? helmetMotion : 1) + k.curb * 0.058 - k.grass * 0.076
      kart.group.position.set(k.x, y, k.z)
      kart.group.rotation.set(0, -k.yaw, 0)
      if (yaw === null) {
        yaw = k.yaw
        lat = k.ay
      }
      yaw += angle(k.yaw - yaw) * (1 - Math.exp(-dt * 11))
      lat = mix(lat, k.ay, 1 - Math.exp(-dt * 6))
      const heading = helmet ? k.yaw : yaw
      const co = Math.cos(heading),
        si = Math.sin(heading)
      let x = -3.53,
        h = 1.87,
        pitch = 0.241,
        side = 0.024 * lat,
        rollTarget = lat * 0.0017,
        aim = heading + 0.116 * clamp(ratio, 0.32, 1) * clamp(motion, 0.35, 1) * k.r,
        jolt = 0
      cam.fov = 54 + motion * 4
      if (helmet) {
        // The head looks where the kart will be in a moment, so it turns into
        // the apex and follows the exit instead of staring down the chassis.
        const ahead = k.road.s + 11 + 0.55 * Math.abs(k.v)
        const lead = sample(lookup(wrap(ahead, length), 1), 0, true)
        const want = clamp(angle(Math.atan2(lead.z - k.z, lead.x - k.x) - k.yaw), -0.42, 0.42)
        // 平滑凝视并限制转头速度，连续换向时不让画面突然甩动。
        headYaw += clamp((want - headYaw) * (1 - Math.exp(-dt * 3)), -0.55 * dt, 0.55 * dt)
        // Cornering throws the body to the outside of the turn while the head
        // counter-steers towards the corner, so the horizon rolls one way and
        // the view turns the other.
        // 入弯的慢速外倾独立于路面碎震强度，让面罩开口内的地平线明显倾斜。
        const lean = clamp(lat * 0.018, -0.2, 0.2)
        jolt = hitShake * 0.02 * helmetMotion
        // 双眼之间的中心眼点，没有固定的侧置相机偏移。
        x = -0.252
        helmetBob = mix(
          helmetBob,
          chatter * 1.4 + vibrations * 0.86 * helmetMotion + jolt * Math.sin(clock * 32),
          1 - Math.exp(-dt * 12)
        )
        h = 0.892 + helmetBob
        const pitchTarget =
          (isBaolong ? 0.164 : isShanghai ? 0.225 : 0.26) -
          k.ax * 0.004 * helmetMotion +
          chatter * 0.6 +
          jolt * Math.cos(clock * 28) * 0.6
        helmetPitch = mix(helmetPitch ?? pitchTarget, pitchTarget, 1 - Math.exp(-dt * 4))
        pitch = helmetPitch
        side = -0.45 * lean
        rollTarget = lean * 0.7
        aim = heading + headYaw
        cam.fov = 70
      }
      if (view === 2) {
        x = -5
        h = 4.65
        pitch = 0.51
        side = 0.03 * lat
        cam.fov = 54
      }
      if (ratio < 1.23) cam.fov = Math.min(95, cam.fov + 26 * (1.23 - ratio))
      cam.position.set(
        k.x + co * x - si * side,
        h + (helmet ? 0 : vibrations * 0.25),
        k.z + si * x + co * side
      )
      cam.lookAt(
        cam.position.x + Math.cos(aim),
        cam.position.y - Math.tan(pitch),
        cam.position.z + Math.sin(aim)
      )
      if (helmet)
        roll += clamp((rollTarget - roll) * (1 - Math.exp(-dt * 2.5)), -0.2 * dt, 0.2 * dt)
      else roll = mix(roll, rollTarget, 1 - Math.exp(-dt * 6))
      cam.rotateZ(roll + (helmet ? helmetBob * 0.5 : 0) + jolt * Math.sin(clock * 26) * 0.35)
    }
    cam.updateProjectionMatrix()
    sky.position.copy(cam.position)
    if (helmet) {
      // 起步逐渐出现拖影，刹停后消退；中心视野始终保持清晰。
      const speedBlur = clamp((Math.abs(k.v) - 2) / 14, 0, 1)
      visorMotion = mix(visorMotion, speedBlur, 1 - Math.exp(-dt * 5))
      renderVisor(scene, cam, visorMotion)
    } else renderer.render(scene, cam)
  }
  return {
    render,
    resize,
    snap,
    renderer,
    cam,
    scene,
    quality(value) {
      scale = Math.min(devicePixelRatio || 1, value)
      resize()
    },
  }
}
