// One cycle consists of an outward sweep, a return and a pause at the
// lower rubber seal. This is the same local clock used by the bus lights.
const stroke = 0.61
const period = 1.57
const rest = 0.061
const arc = 1.41

export function sweepPhase(seconds: number) {
  const phase = seconds - period * Math.floor(seconds / period)
  return phase / stroke
}

export function wiperAngle(phase: number) {
  return rest + 0.5 * arc * (1 - Math.cos(Math.PI * Math.min(phase, 2)))
}

// Only the interval actually played can start a stroke. Pause, rewind,
// checkpoint loads and skipping the intro must not replay missed sounds.
export function crossesSweep(before: number, now: number) {
  if (now <= before || now - before > 0.12) return false
  return Math.floor(before / period) !== Math.floor(now / period) ||
    Math.floor((before - stroke) / period) !== Math.floor((now - stroke) / period)
}

// Invert the crank motion at each point on the glass. The elapsed time
// since the last pass selects fresh rain, streaks or a newly cleared pane.
// Works on a seek or a restored context without keeping a previous frame.
export const windscreen = `
  if(coach.z < -3.47 && vViewPosition.z < 16.) {
    vec2 uv=coach.xy-vec2(0.,1.454);
    vec2 from=uv+vec2(uv.x<.062?.936:-.104,0.);
    float radius=length(from);
    float angle=atan(from.y,from.x);
    float phase=acos(1.-2.*clamp((angle-${rest})/${arc},0.,1.))/3.14159265;
    float trip=mod((wipe-phase)*${stroke},${period});
    float back=mod((wipe+phase-2.)*${stroke},${period});
    float age=min(trip,back);
    float footprint=smoothstep(.079,.085,radius)*(1.-smoothstep(.766,.781,radius));
    footprint*=smoothstep(.05,.07,angle)*(1.-smoothstep(1.463,1.48,angle))*step(0.,wipe);
    float track=.4+.6*pow(.5+.5*sin(radius*561.+sin(73.*radius)),3.);
    float cleared=footprint*(1.-smoothstep(.08,.99,age))*(.85+.15*track);
    float filmTime=wipe<0.?0.:beat;
    vec3 drops=bead(uv*vec2(24.,4.),filmTime,1.)+.43*bead(uv*39.,filmTime,0.);
    float distanceFade=1.-smoothstep(2.8,14.,length(vViewPosition));
    float rain=1.-cleared;
    drops*=rain*distanceFade*(wipe<0.?.21:1.);
    float lip=exp(-abs(radius-.776)*201.)*step(0.,angle)*(1.-step(1.47,angle));
    // Reflected edges of the canopy and the cold shopfronts slide
    // across the glass as the camera travels around the headlights.
    vec3 ray=normalize(vViewPosition);
    vec3 local=(vec4(reflect(-ray,normal),0.)*viewMatrix).xyz;
    float band=exp(-abs(local.y-.076+.037*local.x)*24.);
    float frame=exp(-abs(uv.y-.764)*23.);
    float column=pow(.5+.5*cos(39.*local.x+5.*local.y),14.);
    vec3 tint=vec3(.32,.54,.83);
    float wet=.18*band+.063*column+.12*frame;
    vec3 reflectance=tint*(wet+.035+.032*track*cleared+.34*drops.y+.12*drops.z+.11*lip);
    reflectance+=vec3(.98,.58,.25)*.14*exp(-abs(local.x+.34)*32.);
    float edge=1.-smoothstep(.009,.2,min(1.1-abs(uv.x),.77-uv.y));
    diffuseColor.a=mix(diffuseColor.a,.174+.095*rain+.24*edge+.28*drops.x,distanceFade);
    totalEmissiveRadiance+=reflectance*distanceFade;
  }
`
