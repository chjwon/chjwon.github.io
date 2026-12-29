import { visibility } from './bridge-sun'
import type { Chapter } from './mission'

// One fixed program per level. Integrate up to the nearest solid surface so
// columns and cover cut through the haze, rather than drawing over the HUD.
const mall = `
  vec3 scatter(vec3 p,vec3 ray){
    if(p.y>4.23 || abs(p.x)>9.)return vec3(0.);
    float bank=step(0.,p.z);
    float live=step(1.5-bank,signalState.y);
    float tube=abs(abs(p.x)-2.46);
    float light=1.-smoothstep(.17,1.73,tube);
    float dz=abs(mod(p.z,6.)-3.);
    float chain=1.-smoothstep(1.32,2.86,dz);
    float ceiling=exp(-1.39*abs(3.65-p.y));
    vec3 c=mix(vec3(.028,.011,.003),vec3(.022,.046,.053),live);
    float mist=light*ceiling*chain;
    vec3 spill=c*mist;
    vec3 bay=(p-vec3(-8.,2.46,-20.))*vec3(.43,1.06,.86);
    spill+=vec3(.005,.059,.045)*exp(-dot(bay,bay)*.61)*(.24+.76*signalState.z);
    // Backscatter in the beam only when the torch actually points along
    // the viewing direction. Cinematics and scanner-off states stay dark.
    vec3 v=p-eyePoint.xyz;
    float dist=length(v);
    float beam=smoothstep(.91,.997,dot(ray,eyeDir));
    spill+=vec3(.006,.009,.012)*beam*eyePoint.w*smoothstep(.5,2.,dist)*exp(-dist*.16);
    return spill;
  }`
const hall = `
  vec3 scatter(vec3 p,vec3 ray){
    if(abs(p.x)>11.8 || p.y>12.)return vec3(0.);
    vec2 q=vec2(p.x+.82*p.y+.21*p.z,p.z+.102*p.y);
    vec2 bars=abs(fract(q*vec2(1.,1./7.))-.5);
    float open=(1.-smoothstep(.39,.48,bars.x))*(1.-smoothstep(.43,.49,bars.y));
    float dust=exp(-abs(q.x-6.8)*.38)*open*smoothstep(.06,2.7,p.y);
    float lane=abs(abs(p.x)-9.45);
    float pool=exp(-lane*1.37-abs(p.y-3.75));
    float skyFacing=.18+pow(max(0.,dot(ray,normalize(vec3(-.82,1.,-.102)))),3.);
    vec3 shafts=vec3(.054,.106,.169)*dust*skyFacing;
    vec3 beacon=p-vec3(clamp(p.x,-1.55,1.55),2.54,0.);
    vec3 alarm=mix(vec3(.128,.007,.001),vec3(.003,.046,.042),step(1.5,signalState.z));
    return shafts+alarm*exp(-2.1*length(beacon)) + vec3(.029,.014,.004)*pool;
  }`
const street = `
  vec3 scatter(vec3 p,vec3 ray){
    vec3 c=vec3(0.);
    vec3 delta=p-vec3(0.,3.,signalState.y);
    // Twin rescue beacons turn alternately into the falling rain.
    float x=abs(delta.x)-.88;
    vec3 b=vec3(x,delta.y,delta.z-2.86);
    float flash=pow(max(.0,sin(sign(delta.x)*13.*signalState.x)),4.);
    vec3 signal=mix(vec3(1.,.035,.013),vec3(.016,.19,1.),step(.0,delta.x));
    c+=signal*flash*.14*exp(-.49*dot(b,b));
    // Light from the coach cuts a double fan through wheel spray.
    float t=-delta.z-3.36;
    if(t>0.){
      vec2 rim=vec2(x,delta.y+2.07+.042*t);
      float beam=exp(-dot(rim,rim)/(.053+.015*t*t));
      c+=vec3(.09,.133,.15)*beam*(1.-smoothstep(5.,12.,t));
    }
    float mist=exp(-p.y*.75)*smoothstep(2.,9.,abs(p.x));
    return c+vec3(.002,.003,.004)*mist;
  }`
const bridge =
  visibility +
  `
  vec3 scatter(vec3 p,vec3 ray){
    float edge=max(dot(ray,sunRay),0.);
    float forward=.04+.3*pow(edge,5.)+.72*pow(edge,48.);
    // Both truss depth and actor depth are compared in their own light
    // spaces. The Warden can eclipse the sun in the middle of a volley.
    // The 16 jittered steps already integrate visibility. Reserve the
    // full filter for the surfaces at the end of the ray.
    vec3 deck=(shadowTransform*vec4(p,1.)).xyz;
    vec3 actor=(actorProjection*vec4(p,1.)).xyz;
    float inside=step(max(abs(deck.x-.5),abs(deck.y-.5)),.5);
    vec3 d=abs(actor-.5);
    float fade=1.-smoothstep(.39,.49,max(d.x,max(d.y,d.z)));
    float lit=mix(1.,texture(shadowDepth,deck),inside)*
      mix(1.,texture(actorDepth,actor),fade*actorLight.w);
    float sheet=exp(-.24*abs(p.y-2.2));
    return vec3(.021,.0097,.0047)*(sheet*.59+.41)*forward*(lit-.12);
  }`

export function districtAir(chapter: Chapter) {
  if (chapter === 1) return ''
  return `
    uniform vec4 signalState,eyePoint;
    uniform vec3 eyeDir;
    ${chapter === 2 ? mall : chapter === 3 ? hall : chapter === 4 ? street : bridge}
    vec3 atmosphere(vec3 endPoint){
      const int count=${chapter === 5 ? 16 : 10};
      vec3 ray=mat3(cameraWorld)*normalize(endPoint);
      float stride=min(length(endPoint),${chapter === 5 ? '39.' : '22.'})/float(count);
      float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      vec3 stepRay=ray*stride;
      vec3 p=cameraWorld[3].xyz+stepRay*jitter;
      vec3 total=vec3(0.);
      for(int i=0;i<count;i++){
        float eddy=dot(p,vec3(.78,.18,.98))+signalState.x*.46;
        total+=scatter(p,ray)*(.82+.18*sin(eddy));
        p+=stepRay;
      }
      return total*stride;
    }`
}
