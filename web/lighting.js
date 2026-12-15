import * as T from 'three/webgpu'

export const daylight = { sunPower: 3.2, sunAngle: -58, fill: 1 }

export function lighting(scene) {
  const sky = new T.HemisphereLight(0xc1dcff, 0x755b58)
  const sun = new T.DirectionalLight(0xffddb1)
  const rim = new T.DirectionalLight(0x88cfff)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -10, right: 10, bottom: -10, top: 10, near: 0.5, far: 48 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.045
  sun.shadow.bias = -0.00045
  sun.shadow.radius = 2
  scene.add(sky, sun, rim)
  function apply({ sunAngle = daylight.sunAngle, sunPower = daylight.sunPower, fill = daylight.fill }) {
    const azimuth = T.MathUtils.degToRad(sunAngle)
    sun.position.set(Math.sin(azimuth) * 14, 14, Math.cos(azimuth) * 14)
    rim.position.set(-sun.position.x, 6, -sun.position.z)
    sun.intensity = sunPower
    rim.intensity = 0.8 * fill
    sky.intensity = 1.1 * fill
    scene.environmentIntensity = 0.65 * fill
  }
  apply({})
  return apply
}

// Capture only the permanent landscape. The water and mirror cameras are
// added later and therefore cannot feed back into the environment map.
export function captureSky(scene, renderer) {
  const generator = new T.PMREMGenerator(renderer)
  const lake = new T.Mesh(new T.PlaneGeometry(200, 200), new T.MeshBasicMaterial({ color: '#113e58' }))
  lake.rotation.x = -Math.PI / 2
  scene.add(lake)
  try {
    const env = generator.fromScene(scene, 0, 0.1, 110, { size: 128, position: new T.Vector3(0, 2, 0) })
    scene.environment = env.texture
  } finally {
    scene.remove(lake)
    lake.geometry.dispose()
    lake.material.dispose()
    generator.dispose()
  }
}
