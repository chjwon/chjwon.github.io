import * as T from 'three'

// The two 56 mm blanks are one unskinned object in Head space. Each is
// ground to a convex surface and carries its own radial bevel coordinates.
// The thin anti-reflective film returns a little of the room light without
// copying the scene colour or obscuring the iris behind the lens.
export function spectacles(owner: T.SkinnedMesh, kit: T.Group, coach: boolean) {
  const glass = kit.getObjectByName('FatherLenses')
  const head = owner.skeleton.getBoneByName('Head')
  if (!head || !(glass instanceof T.Mesh) || Array.isArray(glass.material)) return
  const coating = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { coach: { value: coach ? 1 : 0 } },
    vertexShader: `
      varying vec3 vViewPosition;
      varying vec3 lensNormal;
      varying vec2 bevel;
      void main() {
        vec4 v = modelViewMatrix * vec4(position, 1.);
        vViewPosition = -v.xyz;
        lensNormal = normalMatrix * normal;
        bevel = uv * 2. - 1.;
        gl_Position = projectionMatrix * v;
      }
    `,
    fragmentShader: `
      uniform float coach;
      varying vec3 vViewPosition;
      varying vec3 lensNormal;
      varying vec2 bevel;
      float panel(float d, float span, float soft) {
        return 1. - smoothstep(span, span + soft + .45*fwidth(d), abs(d));
      }
      void main() {
        #include <clipping_planes_fragment>
        vec3 v = normalize(vViewPosition);
        vec3 n = normalize(lensNormal);
        vec3 r = (vec4(reflect(-v, n), 0.) * viewMatrix).xyz;
        float radius = length(bevel);
        float offAxis = 1. - clamp(dot(n,v),0.,1.);
        float dist = 1. - smoothstep(1.55, 3.75, length(vViewPosition));

        // World-aligned strips drift over the surface as the head turns.
        // The cabin has colder lamps than the clinic.
        float shelf = r.y - .078*r.z - .027;
        float lamp = panel(shelf, .009, .017) * panel(r.z - .25, .39, .08);
        float side = panel(r.z - .72, .041, .032) * panel(r.y - .016, .127, .053);
        float slit = panel(r.z + .245, .049, .018) * panel(r.y + .08, .19, .072);
        float rim = panel(r.z + .755, .021, .024) * panel(r.y - .041, .12, .086);
        float broad = smoothstep(-.26,.17,r.y);
        float bevelLight = smoothstep(.81,.95,radius);
        vec2 optic = (bevel + vec2(.08,.15)) * vec2(.68,1.3);
        float ar = .12 + .88 * smoothstep(.16,.69,length(optic));
        float scattering = .06 + .105*broad + .23*offAxis + .19*bevelLight;
        vec3 daylight = mix(vec3(.45,.79,.85), vec3(.30,.52,.81), coach);
        vec3 lampHue = mix(vec3(.98,.84,.60), vec3(.48,.79,.97), coach);
        vec3 c = daylight * scattering + .97*lampHue*lamp + daylight*(.68*side+.36*slit);
        c += vec3(.75,.59,.38)*rim + vec3(.19,.09,.22)*offAxis;
        float opacity = ar * dist * (.083 + .052*broad + .062*lamp + .061*side + .046*slit + .05*rim + .16*offAxis);
        gl_FragColor = vec4(c, opacity);
        #include <colorspace_fragment>
      }
    `,
  })
  glass.material.dispose()
  glass.material = coating
  // Keep the clear film out of the shadow pass and behind the bus pane.
  glass.layers.set(0)
  glass.renderOrder = -1
  head.add(glass)
  return coating
}
