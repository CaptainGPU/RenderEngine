import * as T from 'three/webgpu'

// Clips address bones by name. Neither the rig nor playback needs an asset loader.
export class Animator {
  constructor(root, clips) {
    this.mixer = new T.AnimationMixer(root)
    this.actions = new Map(clips.map((clip) => [clip.name, this.mixer.clipAction(clip)]))
  }
  play(name, fade = 0.25) {
    const next = this.actions.get(name)
    if (!next || next === this.current) return
    if (fade > 0) this.current?.fadeOut(fade)
    else this.current?.stop()
    next.reset().setEffectiveWeight(1).play()
    if (this.current && fade > 0) next.fadeIn(fade)
    this.current = next
  }
  restart(name) {
    this.mixer.stopAllAction()
    this.current = null
    this.play(name, 0)
    this.mixer.update(0)
  }
  update(dt) {
    this.mixer.update(dt)
  }
}

export function character(color, draw = true) {
  const root = new T.Group()
  const bones = []
  function bone(parent, name, x, y, z) {
    const b = new T.Bone()
    b.name = name
    b.position.set(x, y, z)
    parent.add(b)
    bones.push(b)
    return b
  }
  const hips = bone(root, 'hips', 0, 0.88, 0)
  const spine = bone(hips, 'spine', 0, 0.1, 0)
  const head = bone(spine, 'head', 0, 0.65, 0)
  const dark = '#172337'
  function part(parent, tint, w, h, d, x, y, z = 0) {
    if (!draw) return
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color: tint }))
    mesh.position.set(x, y, z)
    parent.add(mesh)
  }
  part(spine, color, 0.52, 0.55, 0.34, 0, 0.22)
  part(head, '#ffe7ba', 0.44, 0.42, 0.4, 0, 0.06)
  part(head, dark, 0.46, 0.16, 0.43, 0, 0.06, 0.02)
  part(head, '#52ffed', 0.26, 0.05, 0.03, 0, 0.06, 0.24)
  const tracks = []
  const swing = (name, a, b) => new T.NumberKeyframeTrack(name + '.rotation[x]', [0, 0.5, 1], [a, b, a])
  for (const side of [-1, 1]) {
    const arm = bone(spine, 'arm' + side, side * 0.36, 0.42, 0)
    const thigh = bone(hips, 'thigh' + side, side * 0.15, 0, 0)
    const shin = bone(thigh, 'shin' + side, 0, -0.4, 0)
    part(arm, color, 0.16, 0.48, 0.25, 0, -0.2)
    part(arm, dark, 0.17, 0.2, 0.26, 0, -0.5)
    part(thigh, dark, 0.23, 0.43, 0.27, 0, -0.18)
    part(shin, color, 0.21, 0.35, 0.24, 0, -0.17)
    part(shin, dark, 0.24, 0.14, 0.38, 0, -0.41, 0.05)
    tracks.push(
      swing(arm.name, side * 0.6, -side * 0.6),
      swing(thigh.name, -side * 0.48, side * 0.48),
      new T.NumberKeyframeTrack(
        shin.name + '.rotation[x]',
        [0, 0.25, 0.5, 0.75, 1],
        [0, side === 1 ? 0.7 : 0, 0, side === 1 ? 0 : 0.7, 0],
      ),
    )
  }
  root.updateMatrixWorld()
  const skeleton = new T.Skeleton(bones)
  const animator = new Animator(root, [
    new T.AnimationClip('idle', 2, [
      new T.NumberKeyframeTrack('spine.position[y]', [0, 1, 2], [0.1, 0.135, 0.1]),
    ]),
    new T.AnimationClip('walk', 1, tracks),
    new T.AnimationClip(
      'run',
      0.6,
      tracks
        .map((track) => track.clone().scale(0.6))
        .concat([
          new T.NumberKeyframeTrack('spine.rotation[x]', [0, 0.6], [0.28, 0.28]),
          new T.NumberKeyframeTrack(
            'hips.position[y]',
            [0, 0.15, 0.3, 0.45, 0.6],
            [0.88, 1, 0.88, 1, 0.88],
          ),
        ]),
    ),
    new T.AnimationClip('air', 1, [
      swing('thigh1', -0.8, -0.5),
      swing('shin1', 1, 0.8),
      swing('arm-1', -1.5, -1.1),
      swing('arm1', 1.1, 0.8),
    ]),
    new T.AnimationClip('crouch', 1, [
      new T.NumberKeyframeTrack('hips.position[y]', [0, 1], [0.45, 0.45]),
      swing('spine', 0.66, 0.67),
      ...[-1, 1].flatMap((side) => [
        swing('thigh' + side, -1.12, -1.12),
        swing('shin' + side, 2.14, 2.14),
      ]),
    ]),
    new T.AnimationClip('wave', 1.6, [
      new T.NumberKeyframeTrack('arm1.rotation[z]', [0, 0.4, 0.7, 1, 1.3, 1.6], [0, 2.6, 2, 2.8, 2, 0]),
      new T.NumberKeyframeTrack('head.rotation[z]', [0, 0.8, 1.6], [0, 0.2, 0]),
    ]),
    new T.AnimationClip('dance', 1, [
      new T.NumberKeyframeTrack('hips.rotation[z]', [0, 0.5, 1], [-0.22, 0.22, -0.22]),
      new T.NumberKeyframeTrack('arm1.rotation[z]', [0, 0.5, 1], [1.3, 2.6, 1.3]),
      new T.NumberKeyframeTrack('arm-1.rotation[z]', [0, 0.5, 1], [-2.6, -1.3, -2.6]),
      swing('head', 0.2, -0.2),
    ]),
  ])
  animator.play('idle')
  return { root, animator, skeleton }
}
