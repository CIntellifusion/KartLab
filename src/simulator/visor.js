import * as T from 'three'

// 沿视野中心向外的方向采样，形成随车速增强的边缘拖影。
export function makeVisorEffect(renderer) {
  const size = new T.Vector2()
  const material = new T.ShaderMaterial({
    uniforms: { image: { value: null }, motion: { value: 0 } },
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 uvScreen;
      void main() {
        uvScreen = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D image;
      uniform float motion;
      varying vec2 uvScreen;
      void main() {
        float edge = smoothstep(0.16, 0.48, abs(uvScreen.x - 0.5));
        vec2 trail = (uvScreen - vec2(0.5, 0.46)) * motion * edge * 0.018;
        vec3 color = vec3(0.0);
        float total = 0.0;
        for (int i = 0; i < 8; i++) {
          float step = float(i) / 7.0;
          float weight = 1.0 - step * 0.6;
          color += texture2D(image, clamp(uvScreen - trail * step, 0.0, 1.0)).rgb * weight;
          total += weight;
        }
        gl_FragColor = vec4(color / total, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const screen = new T.Scene()
  screen.add(new T.Mesh(new T.PlaneGeometry(2, 2), material))
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  let target
  return function render(scene, view, motion) {
    if (motion < 0.001) {
      renderer.render(scene, view)
      return
    }
    renderer.getDrawingBufferSize(size)
    if (!target) target = new T.WebGLRenderTarget(size.x, size.y, { samples: 2 })
    else if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y)
    material.uniforms.image.value = target.texture
    material.uniforms.motion.value = motion
    renderer.setRenderTarget(target)
    renderer.render(scene, view)
    renderer.setRenderTarget(null)
    renderer.render(screen, camera)
  }
}
