export const f=n=>+n.toFixed(2);
const el=(cx,cy,rx,ry,cw,rot=0)=>{const a=rot*Math.PI/180,dx=rx*Math.cos(a),dy=rx*Math.sin(a),s=cw?1:0;
 return `M${f(cx-dx)} ${f(cy-dy)}A${rx} ${ry} ${rot} 1 ${s} ${f(cx+dx)} ${f(cy+dy)}A${rx} ${ry} ${rot} 1 ${s} ${f(cx-dx)} ${f(cy-dy)}Z`};
const rect=(x,y,w,h)=>`M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}Z`;
// --- geometric monoline: x-height 100, bowl R=50, stroke w
export const geo=(w=20)=>{const R=50,r=R-w; const ring=(cx)=>el(cx,50,R,R,1)+el(cx,50,r,r,0);
 const hook=`M${100-w} 50H100V102A44 44 0 0 1 56 146H18V${146-w}H56A${44-w} ${44-w} 0 0 0 ${100-w} 102Z`;
 const t=34*Math.PI/180, ox=50+R*Math.cos(t), oy=50+R*Math.sin(t), ix=50+r*Math.cos(t), iy=50+r*Math.sin(t), b=w*.42;
 const h=Math.sqrt(r*r-b*b), H=Math.sqrt(R*R-b*b);
 return { p:[ring(50)+rect(0,0,w,146),100], a:[ring(50)+rect(100-w,0,w,100),100], g:[ring(50)+rect(100-w,0,w,60)+hook,100],
  e:[`M${f(50+H)} ${f(50+b)}H${f(50-h)}A${r} ${r} 0 0 0 ${f(ix)} ${f(iy)}L${f(ox)} ${f(oy)}A50 50 0 1 1 ${f(50+H)} ${f(50+b)}Z`+`M${f(50+h)} ${f(50-b)}A${r} ${r} 0 0 0 ${f(50-h)} ${f(50-b)}Z`,100],
  P:[`M0 -42H50A46 46 0 0 1 50 50H${w}V100H0Z`+`M${w} ${-42+w}V${50-w}H50A${46-w} ${46-w} 0 0 0 50 ${-42+w}Z`,96] }};
// --- humanist contrast: tilted counter
export const con=()=>{const T=-16; const bowl=el(50,50,50,51,1)+el(51,50,26,43,0,T);
 const g=`M77 0H100V104C100 132 80 148 48 148C28 148 12 142 3 131L10 122C18 133 32 140 47 140C67 140 77 128 77 104Z`;
 return { p:[bowl+rect(0,0,23,150),101], a:[bowl+rect(78,0,23,100),101], g:[bowl+g,100],
  e:[`M0 50A50 51 0 0 1 50 -1C76 -1 95 14 99 40L24.500 59C28 80 40 92 57 92C70 92 81 86 90 75L95 79C85 93 69 101 50 101A50 51 0 0 1 0 50ZM24 49L74 36C71 18 61 8 48 8C33 8 23 22 24 49Z`,99],
  bar:`M24 49L99 30L99 40L24.500 59Z` }};
export const word=(L,s,gap,bar)=>{let x=0,o='';const P=[];for(const [i,c] of [...s].entries()){const [d,w]=L[c];P.push([d,x,c]);x+=w+(Array.isArray(gap)?gap[i]??0:gap)}return {parts:P,width:x-(Array.isArray(gap)?0:gap)}};
