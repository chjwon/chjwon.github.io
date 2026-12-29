import * as T from 'three'

// Preserve the iris radius when the eye aperture is compressed. The lid
// weights hold the eye's perimeter in place while the centre follows the
// gaze control. Project the actual skinned displacement back into head
// space before moving the atlas sample, including during a partial blink.
// Like the palettes in walker(), joint indices are in runtime order.
const cornea = `
  #include <skinning_vertex>
  aperture = 0.;
  castAt = vec3(0.);
  #if defined(USE_SKINNING) && defined(USE_MAP)
    vec2 tile = vec2(vMapUv.x, 1. - vMapUv.y) * 432.;
    // Reproject the skinned cheek onto the spectacle plane. The
    // lamp is fixed in the room, the frame is fixed to the skull.
    if (frames && tile.x < 206. && tile.y >= 152. && tile.y < 384.) {
      mat4 skull = getBoneMatrix(2.);
      float scale2 = max(.0001,dot(skull[0].xyz,skull[0].xyz));
      vec3 at = (modelMatrix * vec4(transformed,1.) - skull * vec4(0.,1.511,.025,1.)).xyz;
      vec3 mm = (at * mat3(skull)) * (1000./scale2);
      vec3 lamp = normalize(vec3(.81,.43,.29) * mat3(skull));
      float gap = max(0.,122.5 - .178*(abs(mm.x)-36.2) - mm.z);
      castAt = vec3(mm.xy+lamp.xy*(gap/max(lamp.z,.38)),smoothstep(.19,.61,lamp.z));
    }
    if (tile.x < 176. && tile.y > 386.) {
      mat4 skull = getBoneMatrix(2.);
      mat4 lids = getBoneMatrix(15.);
      mat4 gaze = getBoneMatrix(18.);
      vec3 delta = (modelMatrix * vec4(transformed,1.) - skull * vec4(position,1.)).xyz;
      delta -= gaze[3].xyz - lids[3].xyz;
      float invScale = 1. / max(dot(skull[0].xyz,skull[0].xyz),.0001);
      vec2 travel = vec2(dot(delta,skull[0].xyz),dot(delta,skull[1].xyz)) * invScale;
      aperture = dot(lids[1].xyz,skull[1].xyz) * invScale;
      tile = clamp(tile + travel * vec2(4750.,3100.), vec2(2.,388.), vec2(174.,428.));
      vMapUv = vec2(tile.x,432.-tile.y)/432.;
    }
  #endif
`

// On the last reply a single tear gathers at the lower lash. Work in
// millimetres in the same UV island as the sculpt, so it follows the
// cheek as he nods. A short, brighter meniscus survives the release.
// The bus is the only shot with this material variant.
const wetCheek = `
  if (farewell > 2.35 && faceTile && abs(atlas.y-252.) < 39. && abs(atlas.x-103.5) < 53.) {
    vec2 mm = atlas - vec2(103.5,154.5);
    float gather = smoothstep(2.35,4.02,farewell);
    float away = smoothstep(4.09,4.77,farewell);
    float lower = mm.y - (118.25 + .016*pow(abs(abs(mm.x)-36.),2.));
    float pool = exp(-abs(lower)*2.5) * (1.-smoothstep(4.,12.,abs(abs(mm.x)-36.)));
    float run = 118.2 - mm.y;
    float travel = 12.*smoothstep(4.08,4.62,farewell)
                 + 20.*smoothstep(4.41,5.08,farewell)
                 + 18.*smoothstep(4.91,5.94,farewell);
    float x = mm.x - (38. - .131*run + 1.03*sin(.18*run));
    vec2 q = vec2(x, travel-run) / vec2(1.82,2.09 + .62*away);
    float trail = (1.-smoothstep(.31,1.37,abs(x))) * smoothstep(-.6,2.,run)
                * smoothstep(.4,4.6,travel-run);
    float bead = (1.-smoothstep(.61,1.28,dot(q,q))) * gather;
    vec2 highlight = q-vec2(.29,.37)-.63*(smoothSurface.xy-view.xy);
    float lamp = exp(-dot(highlight*highlight,vec2(9.,19.)));
    float lip = exp(-abs(length(q+vec2(.02,.06))-.79)*6.) * max(0.,-q.y);
    float shine = gather*pool*(.36-.17*away) + bead*(1.41*lamp+.58*lip)
                + trail*(.064+.41*pow(max(0.,smoothSurface.y+.19),2.));
    outgoingLight *= 1. - .37*bead - .17*trail;
    outgoingLight += vec3(.72,.88,1.) * shine;
  }
`

export function patientLight(material: T.Material, farewell?: { value: number }, glasses = false) {
  if (!(material instanceof T.MeshStandardMaterial) || !material.map) return
  // A cached 128/384 px model has clothes or hair at the new iris UVs.
  // Keep its ordinary lighting rather than animating those regions.
  const atlas = material.map.image as { width?: number; height?: number } | null
  if (atlas?.width !== 432 || atlas.height !== 432) return
  const original = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + (farewell ? '-dongho-glass' : '-dongho-wool')
  material.onBeforeCompile = (shader, renderer) => {
    original.call(material, shader, renderer)
    shader.uniforms.frames = { value: glasses }
    if (farewell) shader.uniforms.farewell = farewell
    // The centre of an MSAA pixel may fall outside a thin rim or brow
    // triangle. Interpolate at a covered sample to keep the atlas UVs
    // and normals inside the triangle on both sides of the shader.
    const field = (direction: 'in' | 'out') =>
      `#undef varying\n#define varying centroid ${direction}\nvarying float aperture;\nvarying vec3 castAt;\n`
    shader.vertexShader = field('out') + 'uniform bool frames;\n' + shader.vertexShader.replace('#include <skinning_vertex>', cornea)
    const clock = farewell ? 'uniform float farewell;\n' : ''
    shader.fragmentShader = field('in') + clock + shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `
      vec2 atlas = vec2(vMapUv.x, 1. - vMapUv.y) * 432.;
      bool faceTile = atlas.x < 206. && atlas.y >= 152. && atlas.y < 384.;
      bool hairTile = atlas.x > 210. && atlas.x < 266. && atlas.y > 151. && atlas.y < 370.;
      vec3 smoothSurface = normal;
      #include <normal_fragment_maps>
      // Soften only the small bumps on the skin. The underlying sculpt
      // still picks up the shadow of the brow and the spectacle frames.
      if (faceTile || hairTile) normal = normalize(mix(smoothSurface, normal, faceTile ? .62 : .48));
      `,
    ).replace(
      '#include <opaque_fragment>',
      `
      vec3 view = normalize(vViewPosition);
      float grazing = clamp(1. - abs(dot(normal, view)), 0., 1.);
      if (atlas.x < 176. && atlas.y > 386.) {
        vec2 eye = (atlas - vec2(88., 408.)) / vec2(4.75, 3.1);
        vec2 turn = clamp(normal.xy - view.xy, -.65, .65);
        vec2 p = eye + vec2(1.7,-1.29) + turn * 1.65;
        float strip = exp(-dot(p * p, vec2(.54,4.15)));
        vec2 q = p + vec2(-3.1,2.61);
        float fleck = exp(-dot(q * q, vec2(3.,7.)));
        float ambient = clamp(length(reflectedLight.indirectDiffuse) * 4. + .19, .19, 1.);
        outgoingLight += vec3(.87,.91,1.) * (3.9*strip+1.13*fleck) * ambient;
        outgoingLight *= .17 + .83 * smoothstep(.06,.44,aperture);
      } else if (faceTile || (atlas.x > 268. && atlas.x < 358. && atlas.y > 160. && atlas.y < 360.)) {
        // Keep the warm diffuse bounce in the creases and soften the
        // colour boundary where a cheek turns away from the light.
        vec3 scatter = reflectedLight.indirectDiffuse * vec3(.52,.31,.21);
        outgoingLight += scatter * (1. - smoothstep(.025,.33,length(totalDiffuse)) + .45*grazing);
        // Wrap a narrow edge of warm light around the shadow side of
        // the face. Keep the sheen on the brow and cheekbones off the
        // wool, lashes and metal frames. The broad key is in world space.
        if (faceTile) {
          vec3 key = mat3(viewMatrix) * normalize(vec3(.22,.48,.87));
          float back = max(0.,dot(smoothSurface,key));
          float cheek = clamp(1.-abs(atlas.y-249.)*.048,0.,1.);
          float spec = max(dot(normal,normalize(key+view)),0.);
          outgoingLight += diffuseColor.rgb * vec3(1.05,.595,.385) * back * grazing * (.65+.36*cheek);
          outgoingLight += vec3(1.,.88,.72) * pow(spec,29.) * (.045+.046*cheek);
          if (castAt.z > 0.) {
            // Rounded 56 x 39 mm blanks, following the tilt of the
            // Blender frame. The bridge casts a shorter, softer shadow.
            vec2 rim = vec2(abs(castAt.x)-36.2,castAt.y-119.);
            rim.y -= .039*rim.x;
            vec2 p = abs(rim)/vec2(28.15,19.8);
            float wire = abs(pow(p.x,2.53)+pow(p.y,2.33)-1.);
            float bridge = length((castAt.xy-vec2(0.,124.))*vec2(.43,1.));
            float occlude = 1.-smoothstep(.02,.63,wire);
            occlude = max(occlude,.74*(1.-smoothstep(2.,6.,bridge)));
            outgoingLight *= 1.-vec3(.16,.185,.21)*castAt.z*occlude;
          }
        }
      } else if (hairTile) {
        outgoingLight += reflectedLight.indirectDiffuse * vec3(.56,.63,.72) * grazing * grazing;
      } else if (atlas.x >= 200. && atlas.x < 384. && atlas.y < 144.) {
        // Brushed nap catches a broad rim across the folded scarf.
        // Use the unperturbed normal so the highlight follows each fold.
        float nap = 1. - abs(dot(smoothSurface, view));
        outgoingLight += (.16 * totalDiffuse + .68 * reflectedLight.indirectDiffuse) * nap * nap;
      }
      ${farewell ? wetCheek : ''}
      #include <opaque_fragment>
      `,
    )
  }
}
