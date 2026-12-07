export const common = /* wgsl */ `
struct Params {
  sim: vec4f,
  domain: vec4f,
  optics: vec4f,
  input: vec4f,
  screen: vec4f,
  pattern: vec4f,
  waves: array<vec4f, 8>,
  lighting: vec4f,
  look: vec4f,
  hover: vec4f,
  sparkle: vec4f,
};
struct Stroke { segment: vec4f, motion: vec4f };
@group(0) @binding(0) var<uniform> p: Params;
@group(0) @binding(1) var linearSampler: sampler;
@group(0) @binding(2) var field: texture_2d<f32>;
@group(0) @binding(3) var auxiliary: texture_2d<f32>;
@group(0) @binding(4) var destination: texture_storage_2d<rgba16float, write>;
@group(0) @binding(5) var<storage, read> strokes: array<Stroke>;
fn extent() -> vec2f { return vec2f(p.domain.x, 1+p.look.x*1.6); }
fn toScreen(uv:vec2f) -> vec2f {
 let k=p.look.x*2; let y=uv.y/(1+k-k*uv.y);
 return vec2f(0.5+(uv.x-0.5)*(1+k*y),y);
}
fn sampleField(uv: vec2f) -> vec4f {
 let position=uv*p.sim.xy-0.5; let q=vec2i(floor(position)); let f=fract(position);
 return mix(mix(cell(q),cell(q+vec2i(1,0)),f.x),mix(cell(q+vec2i(0,1)),cell(q+vec2i(1,1)),f.x),f.y);
}
fn cell(q: vec2i) -> vec4f { return textureLoad(field, clamp(q, vec2i(0), vec2i(p.sim.xy)-1), 0); }
fn aux(q: vec2i) -> vec4f { return textureLoad(auxiliary, clamp(q, vec2i(0), vec2i(p.sim.xy)-1), 0); }
fn inside(id: vec2u) -> bool { return all(id < vec2u(p.sim.xy)); }
fn border(uv: vec2f) -> f32 { return min(min(uv.x, 1-uv.x)*p.domain.x, min(uv.y, 1-uv.y)*extent().y); }
fn brush(uv: vec2f, stroke: Stroke) -> vec3f {
  let scale = extent();
  let a = stroke.segment.xy * scale;
  let b = stroke.segment.zw * scale;
  let pos = uv * scale;
  let axis = b-a;
  let along = clamp(dot(pos-a, axis) / max(dot(axis,axis), 1e-8), 0, 1);
  let offset = pos-mix(a,b,along);
  let radius = p.input.w;
  let gaussian = exp(-dot(offset,offset) / (radius*radius));
  let direction = normalize(axis + vec2f(1e-8));
  let side = dot(offset, vec2f(-direction.y, direction.x)) / radius;
  return vec3f(gaussian, side, length(stroke.motion.xy));
}
`

export const advect =
  common +
  /* wgsl */ `
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id: vec3u) {
 if (!inside(id.xy)) { return; }
 let uv = (vec2f(id.xy)+0.5)/p.sim.xy;
 var velocity = cell(vec2i(id.xy)).xy;
 let surfaceOnly = p.domain.w==1;
 if (surfaceOnly) { velocity=vec2f(0); }
 let back = uv - velocity * p.sim.z / extent();
 let previous = sampleField(back);
 var next = previous.xy * exp(-p.sim.z / p.domain.y);
 var agitation = previous.z * exp(-p.sim.z / (p.domain.y*0.4));
 let hoverOffset=(toScreen(uv)-toScreen(p.hover.xy))*vec2f(p.domain.x,1);
 let hoverRadius=max(p.input.w*2.2,0.09);
 var dose = exp(-dot(hoverOffset,hoverOffset)/(hoverRadius*hoverRadius))*p.hover.z*p.sim.z*9;
 for (var i=0u; i<u32(p.input.x); i++) {
  let s = strokes[i]; let b = brush(uv,s);
  if (!surfaceOnly) { next += s.motion.xy * b.x * s.motion.z * p.input.z * 12; }
  dose += b.x * s.motion.z * b.z * min(b.z, 2.5) * 8;
 }
 agitation = 1 - (1-agitation)*exp(-dose);
 let fade = exp(-p.sim.z * 16 * (1-smoothstep(0.0, 0.045, border(uv))));
 next *= fade;
 agitation *= fade;
 if (id.x < 2u || id.x >= u32(p.sim.x)-2u) { next.x=0; }
 if (id.y < 2u || id.y >= u32(p.sim.y)-2u) { next.y=0; }
 textureStore(destination,id.xy,vec4f(clamp(next,vec2f(-1.5),vec2f(1.5)),clamp(agitation,0,1),0));
}
`
export const divergence =
  common +
  /* wgsl */ `
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id: vec3u) {
 if (!inside(id.xy)) { return; }
 let q=vec2i(id.xy); let dx=extent().x/p.sim.x; let dy=extent().y/p.sim.y;
 let l=cell(q-vec2i(1,0)).xy; let r=cell(q+vec2i(1,0)).xy;
 let t=cell(q-vec2i(0,1)).xy; let b=cell(q+vec2i(0,1)).xy;
 let div=(r.x-l.x)/(2*dx)+(b.y-t.y)/(2*dy);
 textureStore(destination,id.xy,vec4f(div,0,0,0));
}
`
export const pressure =
  common +
  /* wgsl */ `
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id: vec3u) {
 if (!inside(id.xy)) { return; }
 let q=vec2i(id.xy); let ax=pow(p.sim.x/p.domain.x,2); let ay=pow(p.sim.y/extent().y,2);
 let sumX=cell(q-vec2i(1,0)).x+cell(q+vec2i(1,0)).x;
 let sumY=cell(q-vec2i(0,1)).x+cell(q+vec2i(0,1)).x;
 let next=(sumX*ax+sumY*ay-aux(q).x)/(2*(ax+ay));
 textureStore(destination,id.xy,vec4f(next,0,0,0));
}
`
export const project =
  common +
  /* wgsl */ `
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id: vec3u) {
 if (!inside(id.xy)) { return; }
 let q=vec2i(id.xy); let dx=extent().x/p.sim.x; let dy=extent().y/p.sim.y;
 let gradient=vec2f((aux(q+vec2i(1,0)).x-aux(q-vec2i(1,0)).x)/(2*dx),
                    (aux(q+vec2i(0,1)).x-aux(q-vec2i(0,1)).x)/(2*dy));
 let current=cell(q);
 var next=current.xy-gradient;
 if (p.domain.w==1) { next=vec2f(0); }
 if (id.x < 2u || id.x >= u32(p.sim.x)-2u) { next.x=0; }
 if (id.y < 2u || id.y >= u32(p.sim.y)-2u) { next.y=0; }
 textureStore(destination,id.xy,vec4f(next,current.z,0));
}
`
export const surface =
  common.replace("rgba16float", "rg32float") +
  /* wgsl */ `
fn hash(q:vec2f) -> f32 {
 var v=fract(vec3f(q.x,q.y,q.x)*0.1031);
 v+=dot(v,v.yzx+33.33);
 return fract((v.x+v.y)*v.z);
}
fn noise(q:vec2f) -> f32 {
 let i=floor(q);let f=fract(q);
 let u=f*f*f*(f*(f*6-15)+10);
 return mix(mix(hash(i),hash(i+vec2f(1,0)),u.x),mix(hash(i+vec2f(0,1)),hash(i+vec2f(1,1)),u.x),u.y)*2-1;
}
fn wind(pos:vec2f,time:f32,waveSpeed:f32) -> vec2f {
 let irregularity=p.pattern.x;let detail=p.pattern.y;
 let seed=vec2f(p.pattern.z*0.173,p.pattern.z*0.319);
 let drift=vec2f(time*0.035,-time*0.024);
 let warp=vec2f(noise(pos*4.3+drift+seed),noise(pos*4.3-drift+seed+vec2f(37,11)));
 let q=pos+warp*irregularity*0.045;
 let broad=sin(dot(q,vec2f(18,9))-time*1.25)*0.0092
      + sin(dot(q,vec2f(-11,27))+time*0.85)*0.0056
      + sin(dot(q,vec2f(33,16))-time*1.7)*0.003
      + sin(dot(q,vec2f(-23,43))+time*1.05)*0.0018;
 var fine=0.0;
 let cells=min(p.sim.x/p.domain.x,p.sim.y/extent().y);
 let patchA=noise(pos*2.3+seed+drift*0.5+vec2f(5,19));
 let patchB=noise(pos*2.9-seed-drift*0.6+vec2f(23,7));
 for(var i=0u;i<8u;i++) {
   let w=p.waves[i];let direction=w.xy/max(p.pattern.w,0.6);let frequency=length(direction);
   let resolved=1-smoothstep(cells*0.55,cells*0.95,frequency);
   let omega=1.1+frequency*0.014;
   let phase=dot(q,direction)-time*omega+w.z;
   let stiffness=max(waveSpeed*waveSpeed*frequency*frequency+0.45-omega*omega,1.0);
   let emphasis=select(1.0,stiffness*0.046*min(70/frequency,1.4),waveSpeed>0);
   let envelopeI=1+select(patchA,patchB,(i&1u)==1u)*irregularity*0.8;
   fine+=sin(phase)*w.w*resolved*emphasis*max(envelopeI,0);
 }
 let envelope=1+noise(pos*3.1+seed-drift*0.7)*irregularity*0.35;
 return vec2f(broad*mix(1.0,0.5,detail),fine*detail)*envelope;
}
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id: vec3u) {
 if (!inside(id.xy)) { return; }
 let uv=(vec2f(id.xy)+0.5)/p.sim.xy;
 let dt=p.sim.z;
 let flowState=textureSampleLevel(auxiliary,linearSampler,uv,0);
 var flow=flowState.xy;
 if (p.domain.w==1) { flow=vec2f(0); }
 let back=uv-flow*dt/extent();
 let c=sampleField(back).xy;
 let texel=1/p.sim.xy;
 let l=sampleField(back-vec2f(texel.x,0)).x;
 let r=sampleField(back+vec2f(texel.x,0)).x;
 let t=sampleField(back-vec2f(0,texel.y)).x;
 let b=sampleField(back+vec2f(0,texel.y)).x;
 let dx=extent().x/p.sim.x; let dy=extent().y/p.sim.y;
 let lap=(l+r-2*c.x)/(dx*dx)+(t+b-2*c.x)/(dy*dy);
 var waveSpeed=0.15;
 if (p.domain.w==2) { waveSpeed=0; }
 let pos=uv*extent();
 let pressure=wind(pos,p.sim.w,waveSpeed);
 let agitation=flowState.z*p.lighting.y;
 let windHeight=pressure.x*p.domain.z+pressure.y*(p.domain.z+agitation*0.4);
 var v=(c.y + dt*(waveSpeed*waveSpeed*lap + windHeight*18-c.x*0.45)) * exp(-dt*2/p.domain.y);
 var h=(c.x+v*dt)*exp(-dt*0.035);
 if(p.domain.w==2) { v=0; h=mix(c.x,windHeight,1-exp(-dt/p.domain.y)); }
 for(var i=0u;i<u32(p.input.x);i++) {
   let s=strokes[i]; let brushValue=brush(uv,s);
   let speed=brushValue.z;
   let profile=brushValue.x*(brushValue.y*brushValue.y-0.5);
   let distance=length((s.segment.zw-s.segment.xy)*extent());
   let dose=min(distance/p.input.w,2.0)*sqrt(speed)*p.input.z*p.input.y;
   h+=profile*dose*0.006;
   v+=profile*dose*0.012;
 }
 let absorption=exp(-dt*12*(1-smoothstep(0.0,0.065,border(uv))));
 textureStore(destination,id.xy,vec4f(clamp(h*absorption,-0.06,0.06),clamp(v*absorption,-0.6,0.6),0,0));
}
`

export const derive =
  common +
  /* wgsl */ `
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id: vec3u) {
 if (!inside(id.xy)) { return; }
 let q=vec2i(id.xy);
 let tl=cell(q+vec2i(-1,-1)).x; let t=cell(q+vec2i(0,-1)).x; let tr=cell(q+vec2i(1,-1)).x;
 let l=cell(q+vec2i(-1,0)).x;   let c=cell(q).x;            let r=cell(q+vec2i(1,0)).x;
 let bl=cell(q+vec2i(-1,1)).x;  let b=cell(q+vec2i(0,1)).x;  let br=cell(q+vec2i(1,1)).x;
 let dx=extent().x/p.sim.x; let dy=extent().y/p.sim.y;
 let gradient=vec2f((tr+2*r+br-tl-2*l-bl)/(8*dx),(bl+2*b+br-tl-2*t-tr)/(8*dy));
 let hxx=(tl+tr-2*t+2*(l+r-2*c)+bl+br-2*b)/(4*dx*dx);
 let hyy=(tl+bl-2*l+2*(t+b-2*c)+tr+br-2*r)/(4*dy*dy);
 let hxy=(br+tl-tr-bl)/(4*dx*dy);
 let f=p.optics.x*0.25;
 let det=(1-f*hxx)*(1-f*hyy)-f*f*hxy*hxy;
 let uv=(vec2f(id.xy)+0.5)/p.sim.xy;
 let s=0.035*p.pattern.w; let o=s/extent();
 let TL=sampleField(uv-o).x; let T=sampleField(uv-vec2f(0,o.y)).x; let TR=sampleField(uv+vec2f(o.x,-o.y)).x;
 let L=sampleField(uv-vec2f(o.x,0)).x; let R=sampleField(uv+vec2f(o.x,0)).x;
 let BL=sampleField(uv+vec2f(-o.x,o.y)).x; let B=sampleField(uv+vec2f(0,o.y)).x; let BR=sampleField(uv+o).x;
 let Hxx=(TL+TR-2*T+2*(L+R-2*c)+BL+BR-2*B)/(4*s*s);
 let Hyy=(TL+BL-2*L+2*(T+B-2*c)+TR+BR-2*R)/(4*s*s);
 let Hxy=(BR+TL-TR-BL)/(4*s*s);
 let F=f*(2+10*p.look.y);
 let broad=(1-F*Hxx)*(1-F*Hyy)-F*F*Hxy*Hxy;
 textureStore(destination,id.xy,vec4f(gradient,det,broad));
}
`

export const fineWaves = /* wgsl */ `
struct Params { sim:vec4f, domain:vec4f, optics:vec4f, input:vec4f, screen:vec4f, pattern:vec4f, waves:array<vec4f,8>, lighting:vec4f, look:vec4f, hover:vec4f, sparkle:vec4f };
@group(0) @binding(0) var<uniform> p:Params;
@group(0) @binding(1) var<storage, read_write> fineWaves:array<vec4f,12>;
@compute @workgroup_size(12)
fn main(@builtin(local_invocation_index) i:u32) {
 let fi=f32(i);
 let fineK=85/max(p.pattern.w,0.6);
 let jitter=fract(sin(fi*78.233+p.pattern.z*12.9898)*43758.5453);
 let cross=i>=6u && i<8u;
 let micro=i>=8u;
 let angle=1.5708+select((fi-2.5)*0.16+(jitter-0.5)*0.22,(fi-6.5)*2.1,cross);
 let k=fineK*(0.65+0.8*jitter)*select(1.0,2.4,micro);
 let weight=select(select(1.0,0.3,cross),0.18,micro);
 fineWaves[i]=vec4f(cos(angle),sin(angle),k,weight);
}
`

export const render = /* wgsl */ `
struct Params { sim:vec4f, domain:vec4f, optics:vec4f, input:vec4f, screen:vec4f, pattern:vec4f, waves:array<vec4f,8>, lighting:vec4f, look:vec4f, hover:vec4f, sparkle:vec4f };
@group(0) @binding(0) var<uniform> p:Params;
@group(0) @binding(1) var samp:sampler;
@group(0) @binding(2) var flow:texture_2d<f32>;
@group(0) @binding(3) var artwork:texture_2d<f32>;
@group(0) @binding(4) var derived:texture_2d<f32>;
@group(0) @binding(5) var<storage, read> fineWaves:array<vec4f,12>;
@group(0) @binding(6) var artworkNext:texture_2d<f32>;
fn extent() -> vec2f { return vec2f(p.domain.x,1+p.look.x*1.6); }
struct Vertex { @builtin(position) position:vec4f, @location(0) uv:vec2f };
@vertex fn vertex(@builtin(vertex_index) index:u32) -> Vertex {
 let coord=array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));
 var out:Vertex; out.position=vec4f(coord[index],0,1);out.uv=coord[index]*vec2f(0.5,-0.5)+0.5; return out;
}
fn optics(uv:vec2f) -> vec4f {
 let size=p.sim.xy; let position=uv*size-0.5; let i=floor(position); let f=position-i;
 let f2=f*f; let f3=f2*f; let g=1-f;
 let w0=g*g*g/6; let w1=(4-6*f2+3*f3)/6; let w2=(1+3*f+3*f2-3*f3)/6; let w3=f3/6;
 let s0=w0+w1; let s1=w2+w3;
 let c0=(i-0.5+w1/s0)/size; let c1=(i+1.5+w3/s1)/size;
 return (textureSampleLevel(derived,samp,c0,0)*s0.x+textureSampleLevel(derived,samp,vec2f(c1.x,c0.y),0)*s1.x)*s0.y
      + (textureSampleLevel(derived,samp,vec2f(c0.x,c1.y),0)*s0.x+textureSampleLevel(derived,samp,c1,0)*s1.x)*s1.y;
}
fn srgb(c:vec3f) -> vec3f { return select(c*12.92, 1.055*pow(max(c,vec3f(0)),vec3f(1.0/2.4))-0.055,c>vec3f(0.0031308)); }
fn toSurface(uv:vec2f) -> vec2f {
 let k=p.look.x*2; let q=1/(1+k*uv.y);
 return vec2f(0.5+(uv.x-0.5)*q,uv.y*(1+k)*q);
}
fn foldLight(det:f32,feather:f32) -> vec2f {
 let pixel=max(fwidth(det),0.001);
 let width=0.1+feather*0.12;
 let filtered=sqrt(width*width+pixel*pixel*0.35);
 let core=exp(-det*det/(filtered*filtered))*width/filtered;
 let shoulder=exp(-abs(det)/(0.18+feather*0.2))*0.18;
 return vec2f(core,shoulder);
}
fn sparkleLight(position:vec2f,brightness:f32,slope:vec2f) -> f32 {
 let cells=position*vec2f(70,25);
 let dx=dpdxFine(cells); let dy=dpdyFine(cells);
 let determinant=max(abs(dx.x*dy.y-dx.y*dy.x),1e-8);
 let footprint=max(length(dx),length(dy));
 let lit=smoothstep(0.18,0.7,brightness);
 if(lit<=0 || p.sparkle.x<=0) { return 0; }
 let size=p.sparkle.y*p.sparkle.z;
 let radius=min(size,0.4/max(footprint,1e-4));
 let rayLength=min(size*2.4,0.35/max(footprint,1e-4));
 var light=0.0;
 for(var y=-1;y<=1;y++) { for(var x=-1;x<=1;x++) {
   let neighbor=vec2f(f32(x),f32(y));
   let id=floor(cells)+neighbor+p.pattern.z;
   var h=fract(vec3f(id.x,id.y,id.x)*vec3f(0.1031,0.1030,0.0973));
   h+=dot(h,h.yxz+33.33);
   let seed=fract((h.xxy+h.yzz)*h.zyx);
   let offset=fract(cells)-neighbor-(0.35+seed.xy*0.3);
   let pixel=vec2f(offset.x*dy.y-offset.y*dy.x,dx.x*offset.y-dx.y*offset.x)/determinant;
   let point=exp(-dot(pixel,pixel)/(radius*radius));
   let rays=(exp(-abs(pixel.x)*5/size-abs(pixel.y)/rayLength)
            +exp(-abs(pixel.y)*5/size-abs(pixel.x)/(rayLength*0.7)))*0.13;
   let flash=pow(max(sin(p.sim.w*(5+seed.z*4)+seed.x*6.2831+dot(slope,vec2f(1.5,2))),0),28);
   light+=(point+rays)*flash*step(seed.z,0.65);
 } }
 return light*lit*(1-smoothstep(0.3,0.65,footprint));
}
@fragment fn fragment(in:Vertex) -> @location(0) vec4f {
 let uv=in.uv;
 let world=toSurface(uv);
 let k=p.look.x*2; let q=1/(1+k*uv.y);
 let footprintScale=vec2f(q,(1+k)*q*q);
 let surface=optics(world);
 let depth=p.optics.x;
 let agitationHere=textureSampleLevel(flow,samp,world,0).z;
 let fineStrength=p.pattern.y*(1+agitationHere*p.lighting.y*0.8);
 let finePosition=world*extent()+surface.xy*0.12;
 let fineK=85/max(p.pattern.w,0.6);
 var fineSlope=vec2f(0); var curvature=vec3f(0);
 for(var i=0u;i<12u;i++) {
   let fi=f32(i);
   let wave=fineWaves[i];
   let n=wave.xy;
   let k=wave.z;
   let weight=wave.w;
   let bendDirection=vec2f(12+fi*1.7,5-fi*0.8);
   let bendPhase=dot(finePosition,bendDirection)+fi*2.1-p.sim.w*0.5;
   let bend=1.8*p.pattern.x;
   let theta=dot(finePosition,n)*k+bend*sin(bendPhase)-p.sim.w*(1.3+k*0.012)+fi*1.7+p.pattern.z;
   let phaseSlope=n*k+bendDirection*bend*cos(bendPhase);
   let phaseCurve=-vec3f(bendDirection.x*bendDirection.x,bendDirection.x*bendDirection.y,bendDirection.y*bendDirection.y)*bend*sin(bendPhase);
   let amplitude=0.0036*fineStrength*weight*fineK/k;
   fineSlope+=phaseSlope*amplitude*cos(theta);
   curvature+=amplitude*(phaseCurve*cos(theta)-vec3f(phaseSlope.x*phaseSlope.x,phaseSlope.x*phaseSlope.y,phaseSlope.y*phaseSlope.y)*sin(theta));
 }
 let gradient=surface.xy+fineSlope;
 let normal=normalize(vec3f(-gradient,1));
 let ray=refract(vec3f(0,0,-1),normal,1.0/1.333);
 let displacement=ray.xy/max(-ray.z,0.1)*depth/extent()/footprintScale;
 let cover=vec2f(min(1,p.domain.x/p.screen.z),min(1,p.screen.z/p.domain.x));
 let base=(uv-0.5)*cover*0.92+0.5;
 let artworkUv=clamp(base+displacement,vec2f(0.005),vec2f(0.995));
 var transmitted=textureSampleLevel(artwork,samp,artworkUv,0).rgb;
 if p.optics.z>0 {
   let nextCover=vec2f(min(1,p.domain.x/p.screen.w),min(1,p.screen.w/p.domain.x));
   let nextUv=clamp((uv-0.5)*nextCover*0.92+0.5+displacement,vec2f(0.005),vec2f(0.995));
   transmitted=mix(transmitted,textureSampleLevel(artworkNext,samp,nextUv,0).rgb,p.optics.z);
 }
 let tint=clamp(p.lighting.x,0,1);
 let focus=depth*0.4;
 let determinant=(1-focus*curvature.x)*(1-focus*curvature.z)-focus*focus*curvature.y*curvature.y;
 let concentration=clamp(1/max(abs(determinant),0.06),0.55,16.0);
 let folded=foldLight(determinant,p.lighting.z);
 let stirred=smoothstep(0.015,0.7,agitationHere);
 let exposure=0.16+stirred*p.hover.w*2.4;
 let across=normalize(displacement*p.screen.xy+vec2f(1e-6,0));
 let shift=dot(across,vec2f(dpdxFine(determinant),dpdyFine(determinant)))*p.look.z;
 let thin=vec3f(foldLight(determinant+shift,p.lighting.z).x,folded.x,foldLight(determinant-shift,p.lighting.z).x);
 let broad=foldLight(surface.w,p.lighting.z+0.5).y*p.look.y;
 let luminance=dot(transmitted,vec3f(0.2126,0.7152,0.0722));
 let gold=vec3f(1,0.58,0.10);
 let cream=vec3f(1,0.96,0.84);
 let halo=mix(cream,gold,tint)*(0.7+luminance*0.3);
 let causticLight=(thin*mix(halo,cream,smoothstep(0.2,0.8,folded.x))+halo*folded.y)*p.look.w*exposure*p.optics.y*0.45
   +halo*broad*p.optics.y;
 let shadow=1+min(concentration-1,0)*p.optics.y*0.15;
 let view=normalize(vec3f(0,-0.25-p.look.x*0.35,1));
 let fresnel=0.02+0.98*pow(1-max(dot(normal,view),0),5);
 let halfVector=normalize(normalize(vec3f(-0.25,0.5,1))+view);
 let sunSlope=-halfVector.xy/halfVector.z;
 let facet=gradient-sunSlope;
 let sunFacing=exp(-facet.x*facet.x/0.04);
 let pixelSlope=fwidth(facet.y);
 let glint=exp(-facet.y*facet.y/(0.0035+pixelSlope*pixelSlope*0.35))*sunFacing;
 let sunFacet=facet.y-0.18;
 let goldenGlint=exp(-sunFacet*sunFacet/(0.0018+pixelSlope*pixelSlope*0.35))*sunFacing*1.4;
 let glintSkirt=exp(-facet.y*facet.y/0.012)*sunFacing*0.24;
 let environment=mix(vec3f(0.32,0.39,0.43),vec3f(0.48,0.32,0.12),tint);
 let reflectedGlint=(cream*glint+mix(cream,gold,tint)*(goldenGlint+glintSkirt))*p.lighting.w*exposure;
 let glintBrightness=max(glint,goldenGlint)*p.lighting.w*exposure;
 let sparkleColor=mix(cream,vec3f(1),0.7)*sparkleLight(finePosition,glintBrightness,gradient)*p.sparkle.x*3;
 let reflection=environment*fresnel*0.65+reflectedGlint+sparkleColor;
 var color=(transmitted*shadow+causticLight)*(1-fresnel*0.65)+reflection;
 color=mix(vec3f(dot(color,vec3f(0.2126,0.7152,0.0722))),color,p.sparkle.w);
 return vec4f(srgb(color),1);
}
`
