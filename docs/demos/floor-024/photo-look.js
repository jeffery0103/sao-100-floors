// The still-picture look (?photo=xmas and the group photo), kept on this floor so floor 1's cinema pipeline stays as it is.
// It catches the pipeline's final picture in a target and grades it: a wider soft glow, cold shadows, warm highlights, a firmer vignette.
import * as T from 'three';

export function withPhotoLook(renderer, pipeline) {
  let on = false, target = null;
  const size = new T.Vector2(), camera = new T.OrthographicCamera(-1,1,1,-1,0,1);
  const material = new T.ShaderMaterial({
    uniforms: { uPicture: { value: null } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D uPicture; varying vec2 vUv;
      void main(){
        vec3 col = texture2D(uPicture, vUv).rgb;
        vec3 glow = texture2D(uPicture, vUv, 4.0).rgb * 0.5 + texture2D(uPicture, vUv, 6.0).rgb * 0.5;
        glow = max(glow - 0.45, 0.0) * 1.8;
        col += glow * 0.5 * (1.0 - clamp(col * 0.72, 0.0, 0.88));
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(col, col * mix(vec3(0.86, 0.95, 1.12), vec3(1.08, 0.98, 0.86), smoothstep(0.18, 0.7, lum)), 0.6);
        vec2 c = vUv - 0.5;
        col *= 1.0 - 0.45 * dot(c, c);
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }`,
    depthTest: false, depthWrite: false, toneMapped: false
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2,2), material), still = new T.Scene();
  quad.frustumCulled = false;
  still.add(quad);
  return {
    setLook(look) { on = look === 'photo'; },
    setMood: mood => pipeline.setMood(mood),
    render(scene, view) {
      if (!on) return pipeline.render(scene, view);
      renderer.getDrawingBufferSize(size);
      if (!target) {
        target = new T.WebGLRenderTarget(size.x, size.y, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
      } else if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
      // The pipeline ends on the screen; for this frame the screen is the target.
      const set = renderer.setRenderTarget;
      renderer.setRenderTarget = (t, ...rest) => set.call(renderer, t ?? target, ...rest);
      try { pipeline.render(scene, view); } finally { renderer.setRenderTarget = set; }
      material.uniforms.uPicture.value = target.texture;
      renderer.setRenderTarget(null);
      renderer.render(still, camera);
    },
    dispose() {
      pipeline.dispose();
      target?.dispose(); material.dispose(); quad.geometry.dispose();
    }
  };
}
