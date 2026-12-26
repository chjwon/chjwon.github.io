import * as T from 'three'

// A view-dependent passage past the playable room boundary. Intersect the
// window ray with five planes, so looking sideways through a door also reveals
// its jamb and the wall next to the threshold. No interior render target.
export function passage(plaster: T.Texture, stone: T.Texture) {
  return new T.ShaderMaterial({
    uniforms: { plaster: { value: plaster }, stone: { value: stone } },
    vertexShader: `
      varying vec3 entry;
      varying vec3 ray;
      void main(){
        entry=vec3(position.x,position.y+1.06,0.);
        vec4 p=modelMatrix*vec4(position,1.);
        ray=p.xyz-cameraPosition;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader: `
      varying vec3 entry;
      varying vec3 ray;
      uniform sampler2D plaster;
      uniform sampler2D stone;
      void main(){
        vec3 wall=vec3(ray.x>0.0?1.09:-1.09,ray.y>0.?2.51:0.,-7.2);
        vec3 travel=(wall-entry)/(ray+1e-7);
        float dist=min(min(travel.x,travel.y),travel.z);
        vec3 p=entry+dist*ray;
        float s=-p.z;
        float segment=mod(s,2.8)-1.4;
        float light=0.038+0.52*exp(-pow(abs(segment)*1.2,2.0));
        vec3 c;
        if(dist==travel.y){
          c=texture2D(stone,p.xz*.27).rgb*light;
          if(ray.y>0.){
            c*=.41;
            if(abs(p.x)<.53&&abs(segment)<.085)c=vec3(1.25,1.85,1.63);
          } else {
            c+=vec3(.21,.32,.28)*(1.-smoothstep(0.,.35,abs(segment)))*(1.-smoothstep(0.,.75,abs(p.x)));
          }
        }else{
          vec2 coord=vec2(s/5.,p.y/2.51);
          c=texture2D(plaster,coord).rgb*light*(.3+.38*p.y);
          if(p.y<.13||p.y>2.39)c*=.13;
          if(abs(segment-1.12)<.02||abs(p.y-2.22)<.022)c*=.28;
          if(abs(segment-1.12)<.075&&abs(p.y-1.36)<.112)c=vec3(.04,.037,.028);
          if(abs(segment-1.12)<.024&&abs(p.y-1.39)<.014)c=vec3(.8,.035,.01);
          if(dist==travel.z)c*=.09;
        }
        float haze=1.-exp(-.044*s);
        gl_FragColor=vec4(mix(c*vec3(.56,.9,.85),vec3(.22,.34,.31),haze),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}
