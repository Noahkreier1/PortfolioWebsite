/* Längen in «m» = kürzere Bildseite, Geschwindigkeit in m/s. asp = Bildgrösse in m. */
export const VERT = `#version 300 es
out vec2 uv;
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`

const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 uv;
`
/* Rührer: Strecke a→b, Geschwindigkeit, Radius, Farbe (0–3, -1 = keine) */
const EMIT = `
#define N 6
uniform vec4 eSeg[N]; uniform vec4 eVel[N]; uniform vec4 eInk[N];
uniform vec2 asp; uniform float dt;
float capsule(vec2 p, vec4 s){ vec2 d=s.zw-s.xy; float h=clamp(dot(p-s.xy,d)/max(dot(d,d),1e-7),0.,1.); return length(p-s.xy-d*h); }
`
const CUBIC = `
vec4 cubic(sampler2D t, vec2 u){
  vec2 s=vec2(textureSize(t,0)); u=u*s-.5; vec2 f=fract(u); u-=f;
  vec2 f2=f*f,f3=f2*f,g=1.-f;
  vec2 w0=g*g*g/6., w1=(4.-6.*f2+3.*f3)/6., w3=f3/6., w2=1.-w0-w1-w3;
  vec2 a=w0+w1,b=w2+w3; vec2 p0=(u-.5+w1/a)/s, p1=(u+1.5+w3/b)/s;
  return a.y*(a.x*texture(t,p0)+b.x*texture(t,vec2(p1.x,p0.y)))+b.y*(a.x*texture(t,vec2(p0.x,p1.y))+b.x*texture(t,p1));
}`
const NOISE = `
float hash(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float noise(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
`
export const VELOCITY = HEAD + EMIT + `
uniform sampler2D tVel; out vec4 o;
void main(){
  vec2 q=uv-dt*texture(tVel,uv).xy/asp, e=1./vec2(textureSize(tVel,0));
  vec2 v=texture(tVel,q).xy;
  /* leichte Zähigkeit: hält das Gitter frei von Zittern */
  v=mix(v,.25*(texture(tVel,q+vec2(e.x,0)).xy+texture(tVel,q-vec2(e.x,0)).xy+texture(tVel,q+vec2(0,e.y)).xy+texture(tVel,q-vec2(0,e.y)).xy),min(.4,14.*dt));
  v*=exp(-.42*dt);
  vec2 p=uv*asp;
  for(int i=0;i<N;i++){ float r=eVel[i].z; if(r<=0.) continue;
    float d=capsule(p,eSeg[i])/r; v=mix(v,eVel[i].xy,exp(-d*d)*eVel[i].w); }
  o=vec4(v,0.,1.);
}`

export const CURL = HEAD + `
uniform sampler2D tVel; out vec4 o;
void main(){ ivec2 c=ivec2(gl_FragCoord.xy),m=textureSize(tVel,0)-1;
#define V(i,j) texelFetch(tVel,clamp(c+ivec2(i,j),ivec2(0),m),0).xy
  o=vec4(.5*(V(1,0).y-V(-1,0).y-V(0,1).x+V(0,-1).x),0.,0.,1.); }`

/* Wirbelverstärkung und Divergenz in einem Durchgang vorbereitet */
export const VORTICITY = HEAD + `
uniform sampler2D tVel,tCurl; uniform float dt,eps; out vec4 o;
void main(){ vec2 e=1./vec2(textureSize(tCurl,0));
  float L=texture(tCurl,uv-vec2(e.x,0)).x,R=texture(tCurl,uv+vec2(e.x,0)).x,B=texture(tCurl,uv-vec2(0,e.y)).x,T=texture(tCurl,uv+vec2(0,e.y)).x,C=texture(tCurl,uv).x;
  vec2 g=vec2(abs(R)-abs(L),abs(T)-abs(B)); g/=length(g)+1e-3;
  o=vec4(clamp(texture(tVel,uv).xy+eps*dt*C*vec2(g.y,-g.x),-4.,4.),0.,1.); }`

export const DIVERGENCE = HEAD + `
uniform sampler2D tVel; out vec4 o;
void main(){ ivec2 c=ivec2(gl_FragCoord.xy),m=textureSize(tVel,0)-1;
  vec2 C=V0(c); float L=c.x>0?V0(c-ivec2(1,0)).x:-C.x,R=c.x<m.x?V0(c+ivec2(1,0)).x:-C.x,B=c.y>0?V0(c-ivec2(0,1)).y:-C.y,T=c.y<m.y?V0(c+ivec2(0,1)).y:-C.y;
  o=vec4(.5*(R-L+T-B),0.,0.,1.); }`.replace('void main', '#define V0(q) texelFetch(tVel,q,0).xy\nvoid main')

export const PRESSURE = HEAD + `
uniform sampler2D tP,tDiv; uniform float keep; out vec4 o;
#define P(i,j) texelFetch(tP,clamp(c+ivec2(i,j),ivec2(0),m),0).x
void main(){ ivec2 c=ivec2(gl_FragCoord.xy),m=textureSize(tP,0)-1;
  o=vec4(.25*(keep*(P(-1,0)+P(1,0)+P(0,-1)+P(0,1))-texelFetch(tDiv,c,0).x),0.,0.,1.); }`

export const PROJECT = HEAD + `
uniform sampler2D tP,tVel; out vec4 o;
#define P(i,j) texelFetch(tP,clamp(c+ivec2(i,j),ivec2(0),m),0).x
void main(){ ivec2 c=ivec2(gl_FragCoord.xy),m=textureSize(tP,0)-1;
  o=vec4(texelFetch(tVel,c,0).xy-.5*vec2(P(1,0)-P(-1,0),P(0,1)-P(0,-1)),0.,1.); }`

/* Farbe (rgba = Rot, Koralle, Knochen, Tiefblau; Rest = schwarzer Grund) und
   Karte (xy = Verschiebung der Schrift, z = Schlieren), beide mitgetragen von der Strömung */
export const DYE = HEAD + EMIT + NOISE + CUBIC + `
uniform sampler2D tVel,tDye,tMap,tHalo; uniform float time,crisp,bias;
layout(location=0) out vec4 o; layout(location=1) out vec4 om;
vec4 sharp(vec2 u){ vec2 s=vec2(textureSize(tDye,0)); vec2 q=u*s,c=floor(q-.5)+.5,f=q-c;
  vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2;
  vec2 a=(c-1.)/s,b=(c+w2/w)/s,d=(c+2.)/s;
  vec4 r=texture(tDye,vec2(b.x,a.y))*w.x*w0.y+texture(tDye,vec2(a.x,b.y))*w0.x*w.y+texture(tDye,b)*w.x*w.y+texture(tDye,vec2(d.x,b.y))*w3.x*w.y+texture(tDye,vec2(b.x,d.y))*w.x*w3.y;
  return r/(w.x*w0.y+w0.x*w.y+w.x*w.y+w3.x*w.y+w.x*w3.y); }
void main(){
  vec2 v=cubic(tVel,uv).xy, back=uv-dt*cubic(tVel,uv-.5*dt*v/asp).xy/asp, p=uv*asp;
  vec2 px=2./vec2(textureSize(tMap,0));
  /* Oberflächenspannung: etwas Glättung gegen das Entmischen, feine Fäden ziehen sich rund zusammen */
  vec2 h=px*.5; vec4 c=clamp(mix(sharp(back),.25*(texture(tDye,back+h)+texture(tDye,back-h)+texture(tDye,back+vec2(h.x,-h.y))+texture(tDye,back+vec2(-h.x,h.y))),min(.5,9.*dt)),0.,1.); vec4 m=texture(tMap,back);
  m.xy=mix(m.xy,.25*(texture(tMap,back+vec2(px.x,0)).xy+texture(tMap,back-vec2(px.x,0)).xy+texture(tMap,back+vec2(0,px.y)).xy+texture(tMap,back-vec2(0,px.y)).xy),min(.6,45.*dt));
  float halo=texture(tHalo,uv).x;
  /* Entmischen: jede Stelle entscheidet sich für ein Pigment, so bleiben die Kanten wie bei Emaille */
  float bg=max(0.,1.-dot(c,vec4(1.)));
  float k=1.+crisp*dt; c=pow(c+1e-5,vec4(k)); bg=pow(bg+1e-5,k)*(1.+bias*dt);
  /* Um Schrift und Text weichen die hellen Farben aus */
  float melt=min(.9,dt*3.*smoothstep(.04,.4,halo)); c.x+=c.y*melt; bg+=c.z*melt; c.yz*=1.-melt;
  c/=dot(c,vec4(1.))+bg;
  for(int i=0;i<N;i++){ if(eInk[i].y<=0.) continue;
    float d=capsule(p,eSeg[i])/eInk[i].y;
    float w=(1.-smoothstep(.55,1.,d))*eInk[i].z; int id=int(eInk[i].x);
    c=mix(c,vec4(id==0,id==1,id==2,id==3),w); }
  float sp=length(v);
  vec2 D=m.xy+v*.62*smoothstep(.16,.6,sp)*dt; D*=exp(-dt*mix(1.5,.35,smoothstep(.1,.8,sp)));
  float l=length(D); D*=1./(1.+dt*30.*max(0.,l-.16));
  float n=.65*noise(vec3(p*9.,time*.12))+.35*noise(vec3(p*23.,time*.2+7.));
  float s=mix(m.z,n,1.-exp(-dt*.55));
  o=c; om=vec4(D,s,1.);
}`

/* Startbild: verzogene Bänder, die die Simulation dann weiterzieht */
export const SEED = HEAD + NOISE + `
uniform vec2 asp; uniform sampler2D tHalo;
layout(location=0) out vec4 o; layout(location=1) out vec4 om;
void main(){ vec2 p=uv*asp; vec2 q=p;
  for(int i=0;i<3;i++){ float f=1.5+float(i)*1.3; q+=.34/f*3.*(vec2(noise(vec3(q*f,3.+float(i))),noise(vec3(q*f,19.+float(i))))-.5); }
  float a=noise(vec3(q*1.9,1.)), b=noise(vec3(q*2.6,40.)), h=texture(tHalo,uv).x;
  float e=.02; vec4 c=vec4(0.);
  c.x=smoothstep(.54-e,.54+e,a);
  c.w=smoothstep(.62-e,.62+e,b)*(1.-c.x);
  float y=smoothstep(.72-e,.72+e,a)*(1.-smoothstep(.04,.3,h)); c=mix(c,vec4(0,1,0,0),y);
  float z=(smoothstep(.455,.47,a)-smoothstep(.5,.515,a))*(1.-smoothstep(.04,.3,h)); c=mix(c,vec4(0,0,1,0),z);
  o=c; om=vec4(0.,0.,.65*noise(vec3(p*9.,0.))+.35*noise(vec3(p*23.,7.)),1.); }`

export const HEIGHT = HEAD + `
uniform sampler2D tDye,tMap; out vec4 o;
void main(){ vec4 c=texture(tDye,uv); float s=texture(tMap,uv).z;
  o=vec4(dot(c,vec4(.72,.86,1.,.6))+(s-.5)*.34,0.,0.,1.); }`

export const BLUR = HEAD + `
uniform sampler2D tex; uniform vec2 dir; out vec4 o;
void main(){ vec4 a=vec4(0.); float w=0.;
  for(int i=-8;i<=8;i++){ float x=float(i)/4.,g=exp(-.5*x*x); a+=g*texture(tex,uv+dir*x); w+=g; } o=a/w; }`

export const SHOW = HEAD + CUBIC + `
uniform sampler2D tDye,tMap,tH,tWide,tText,tBevel,tHalo; uniform vec2 asp;
out vec4 o;
vec3 lin(vec3 c){ return pow(c,vec3(2.2)); }
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
/* Studio mit Lichtwannen: nur geneigte Flächen fangen Licht */
float box(vec2 r, vec2 c, vec2 s, float soft){ vec2 d=abs(r-c)-s; return 1.-smoothstep(0.,soft,max(d.x,d.y)); }
vec3 studio(vec2 r){
  return vec3(1.,.97,.93)*(3.2*box(r,vec2(-.42,.62),vec2(.30,.10),.30)+1.1*box(r,vec2(.72,.1),vec2(.03,.45),.22))
       + vec3(1.,.30,.17)*.6*box(r,vec2(.05,-.72),vec2(.5,.06),.32) + .05*smoothstep(-.2,1.,r.y); }
float letter(vec2 u){ return texture(tText,u).x; }
void main(){
  vec4 m=cubic(tMap,uv); vec2 D=m.xy/asp, tu=uv-D;
  vec4 c=max(cubic(tDye,uv),0.); float bg=max(0.,1.-dot(c,vec4(1.)));
  c=pow(c,vec4(2.2)); bg=pow(bg,2.2); c/=dot(c,vec4(1.))+bg+1e-6;
  vec2 still=texture(tHalo,uv).xy; float note=max(0.,still.x-still.y);
  float halo=max(texture(tHalo,uv-D).y,note), calm=smoothstep(.02,.27,halo);
  c.x+=c.y*calm; c.yz*=1.-vec2(calm);
  float s=clamp((m.z-.5)*2.4+.5,0.,1.);
  vec3 red=mix(lin(vec3(.56,.05,.035)),lin(vec3(.90,.165,.10)),s);
  vec3 cor=mix(lin(vec3(.93,.27,.12)),lin(vec3(1.,.50,.30)),s);
  vec3 bone=mix(lin(vec3(.80,.74,.66)),lin(vec3(.97,.945,.90)),s);
  vec3 blue=mix(lin(vec3(.02,.05,.20)),lin(vec3(.05,.15,.56)),s);
  vec3 ink=mix(lin(vec3(.03,.027,.025)),lin(vec3(.075,.062,.058)),s);
  vec3 col=red*c.x+cor*c.y+bone*c.z+blue*c.w+ink*max(0.,1.-dot(c,vec4(1.)));

  float ls=letter(tu)*(1.-smoothstep(.12,.4,note));
  vec2 e=2.2/vec2(textureSize(tH,0));
  #define H(d) (cubic(tH,uv+d).x)
  #define W(d) (cubic(tWide,uv+d*4.).x)
  #define T(d) (texture(tBevel,tu+d).x)
  vec2 ex=vec2(e.x,0.),ey=vec2(0.,e.y);
  vec2 sc=1./(2.*e*asp);
  vec2 g=vec2(H(ex)-H(-ex),H(ey)-H(-ey))*sc*.045+vec2(W(ex)-W(-ex),W(ey)-W(-ey))*sc*.25*.075;
  vec2 gt=vec2(T(ex)-T(-ex),T(ey)-T(-ey))*sc*.03;
  vec2 gg=mix(g,g*.35+gt,ls);
  vec3 n=normalize(vec3(-gg,1.));
  vec3 r=reflect(vec3(0.,0.,-1.),n);
  float fres=.07+.93*pow(1.-n.z,3.);
  float dif=clamp(.5+.5*dot(n,normalize(vec3(-.45,.7,.55)))*1.25,0.,1.4);

  /* Buchstaben liegen auf der Farbe und werfen einen weichen Schatten */
  float sh=texture(tBevel,tu+vec2(-.006,.012)/asp).x;
  col*=1.-.55*sh*(1.-ls);
  vec3 spec=studio(r.xy)*(.16+fres);
  vec3 outc=col*dif+spec*mix(1.,.1,calm);
  float cap=mix(3.,.15,calm); outc*=min(1.,cap/max(lum(outc),1e-4));
  vec3 lc=lin(vec3(.985,.97,.945))*(.72+.34*dif)+spec*.35;
  lc=mix(lc,lc*(vec3(.75)+col*.5),.12);
  outc=mix(outc,lc,ls);
  outc=outc/(1.+max(vec3(0.),outc-.8)*.6);
  float d=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5;
  o=vec4(pow(outc,vec3(1./2.2))+d/255.,1.);
}`
