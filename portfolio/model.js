// Project the original Unity scene transforms. A static image stays available without canvas.
function mesh(shape) {
  if (shape === 'cylinder') {
    const ring = Array.from({length:16}, (_,i) => [Math.cos(i*Math.PI/8)*.5, Math.sin(i*Math.PI/8)*.5]);
    const top=ring.map(([x,z]) => [x,1,z]), bottom=ring.map(([x,z]) => [x,-1,z]);
    return [top,bottom,...top.map((p,i) => [p,top[(i+1)%16],bottom[(i+1)%16],bottom[i]])];
  }
  const vertices=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]].map(p=>p.map(x=>x/2));
  return [[0,1,2,3],[4,7,6,5],[0,4,5,1],[3,2,6,7],[0,3,7,4],[1,5,6,2]].map(face=>face.map(i=>vertices[i]));
}
function transform([x,y,z],m) {
  return [0,1,2].map(i=>m[i]*x+m[4+i]*y+m[8+i]*z+m[12+i]);
}
export async function mountModel(canvas) {
  const context = canvas.getContext('2d');
  if (!context) throw Error('Canvas unavailable');
  const response=await fetch(canvas.dataset.model);
  if (!response.ok) throw Error('Model unavailable');
  const {parts}=await response.json();
  const low=[Infinity,Infinity,Infinity], high=[-Infinity,-Infinity,-Infinity], faces=[];
  for (const part of parts) {
    for (const face of mesh(part.shape)) {
      const points=face.map(p=>transform(p,part.matrix));
      for (const point of points) point.forEach((v,i)=>{low[i]=Math.min(low[i],v);high[i]=Math.max(high[i],v)});
      const [a,b,c]=points, u=b.map((v,i)=>v-a[i]), v=c.map((n,i)=>n-a[i]);
      const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      const shade=.64+.34*Math.abs((n[0]*.32+n[1]*.83-n[2]*.43)/(Math.hypot(...n)||1));
      const rgb=part.color.map(k=>Math.floor(255*Math.pow(k,.78)*shade));
      faces.push({points,fill:'rgb('+rgb.join(',')+')'});
    }
  }
  if (!faces.length) throw Error('Empty model');
  const center=low.map((n,i)=>(n+high[i])/2), slider=document.querySelector('#orbit');
  const elevation=canvas.dataset.subject==='car'?.36:.49;
  function draw() {
    const dpr=Math.min(window.devicePixelRatio || 1,2);
    const w=canvas.width=Math.max(1,Math.round(canvas.clientWidth*dpr)), h=canvas.height=Math.max(1,Math.round(canvas.clientHeight*dpr));
    const angle=Number(slider.value)*Math.PI/180, co=Math.cos(angle),si=Math.sin(angle);
    const ce=Math.cos(elevation),se=Math.sin(elevation);
    let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
    const visible=faces.map(face=>{
      let depth=0;
      const coords=face.points.map(p=>{
        const [x,y,z]=p.map((n,i)=>n-center[i]), along=x*si+z*co, px=x*co-z*si,py=-y*ce+along*se;
        depth+=along*ce+y*se;
        xmin=Math.min(xmin,px);xmax=Math.max(xmax,px);ymin=Math.min(ymin,py);ymax=Math.max(ymax,py);
        return [px,py];
      });
      return {coords,depth:depth/coords.length,fill:face.fill};
    }).sort((a,b)=>a.depth-b.depth);
    const zoom=.81*Math.min(w/Math.max(.001,xmax-xmin),h/Math.max(.001,ymax-ymin));
    context.setTransform(zoom,0,0,zoom,w/2-(xmin+xmax)*zoom/2,h/2-(ymin+ymax)*zoom/2);
    for (const face of visible) {
      context.beginPath();
      face.coords.forEach(([x,y],i)=>i?context.lineTo(x,y):context.moveTo(x,y));
      context.closePath(); context.fillStyle=face.fill;context.fill();
      context.lineWidth=.55/zoom;context.strokeStyle=face.fill;context.stroke();
    }
  }
  let start=null;
  canvas.addEventListener('pointerdown', e=>{start={x:e.clientX,angle:Number(slider.value)};canvas.setPointerCapture(e.pointerId)});
  canvas.addEventListener('pointermove',e=>{if(start){slider.value=((start.angle+(e.clientX-start.x)*.6)%360+360)%360;draw()}});
  for(const name of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(name,()=>{start=null});
  slider.addEventListener('input',draw);
  new ResizeObserver(draw).observe(canvas);
  canvas.style.backgroundImage='none';
  draw();
}
