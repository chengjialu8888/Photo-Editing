// Read-only measurements. RGB inputs must already be color-managed to sRGB.
'use strict'
const photoAudit = (() => {
  const roles = {
    focus:'视觉落点', near:'相邻背景', rival:'抢眼处', light:'受光面', shade:'背光面',
    white:'高光细节', accent:'点睛色', other:'点睛色邻区', skin:'肤色参照',
    smooth:'连续面线', bone:'结构保护线', backLight:'背景亮面', backShade:'背景暗面', skinCheck:'肤色待查'
  }
  const isLine = key => key==='smooth' || key==='bone'
  const linear = Array.from({length:256},(_,i)=> i<=10 ? i/3294.6 : ((i/255+.055)/1.055)**2.4)
  const f = t => t>216/24389 ? Math.cbrt(t) : (24389/27*t+16)/116
  function lab(R,G,B){
    const r=linear[R],g=linear[G],b=linear[B]
    const x=f((.4124564*r+.3575761*g+.1804375*b)/.95047)
    const y=f(.2126729*r+.7151522*g+.072175*b)
    const z=f((.0193339*r+.119192*g+.9503041*b)/1.08883)
    return [116*y-16,500*(x-y),200*(y-z)]
  }
  function quant(a,p){
    const t=(a.length-1)*p, i=Math.floor(t)
    return a[i]+(t-i)*(a[Math.ceil(t)]-a[i])
  }
  const sort = a=>a.sort((x,y)=>x-y)
  const mid = a=>quant(sort(a),.5)
  const round = x=>Math.round(x*100)/100
  function patch(pixels,x,y,w,h){
    const L=[],A=[],B=[],C=[]
    let white=0,black=0,limit=0
    const stride=Math.ceil(Math.sqrt(w*h/20000))
    for(let j=y;j<y+h;j+=stride)for(let i=x;i<x+w;i+=stride){
      const [r,g,b]=pixels(i,j),[l,a,d]=lab(r,g,b)
      L.push(l); A.push(a); B.push(d); C.push(Math.hypot(a,d))
      white+=Math.min(r,g,b)>=254
      black+=Math.max(r,g,b)<=1
      limit+=Math.max(r,g,b)>=254
    }
    const n=L.length
    return {L:mid(L),a:mid(A),b:mid(B),C:mid(C),span:quant(L,.9)-quant(L,.1),
      white:100*white/n,black:100*black/n,limit:100*limit/n}
  }
  function profile(pixels,[x,y,u,v],shift){
    const dist=Math.hypot(u-x,v-y),dx=(u-x)/dist,dy=(v-y)/dist
    const n=Math.min(41,Math.floor(dist/2)+1), values=[]
    for(let j=0;j<n;j++){
      const t=j/(n-1), s=[]
      for(let k=-1;k<=1;k++)for(let step=-1;step<=1;step++){
        const a=step*dist/(n-1)/3, b=k+shift
        s.push(lab(...pixels(Math.round(x+(u-x)*t-dy*b+dx*a),Math.round(y+(v-y)*t+dx*b+dy*a)))[0])
      }
      values.push(mid(s))
    }
    const line=values.map((v,i)=>(2*v+(values[i-1]??v)+(values[i+1]??v))/4)
    const net=line.at(-1)-line[0]
    const total=line.slice(1).reduce((s,x,i)=>s+Math.abs(x-line[i]),0)
    return {turn:Math.max(0,(total-Math.abs(net))/2),net,range:Math.max(...line)-Math.min(...line),line}
  }
  // Five small translations per box or three neighboring paths. Use the
  // envelope of all possible independent offsets for two-region contrasts.
  // The BEFORE view defines both tails. Reuse exactly those positions, even
  // if the exposure changed enough to move pixels between tonal bands.
  function cast(a,b){
    if(!a||!b||a.length!==b.length)return null
    const pts=[]
    for(let i=0;i<a.length;i+=4){
      if(a[i+3]!==255||b[i+3]!==255)continue
      const x=lab(a[i],a[i+1],a[i+2])
      if(x[0]<5||x[0]>97||Math.hypot(x[1],x[2])>22)continue
      pts.push([x,lab(b[i],b[i+1],b[i+2])])
    }
    if(pts.length<500)return null
    pts.sort((a,b)=>a[0][0]-b[0][0])
    if(pts[Math.floor(pts.length*.8)][0][0]-pts[Math.floor(pts.length*.2)][0][0]<15)return null
    function band(tail){
      const summarize=part=>({
        n:part.length,L:round(mid(part.map(v=>v[0][0]))),
        da:round(mid(part.map(v=>v[1][1]-v[0][1]))),
        db:round(mid(part.map(v=>v[1][2]-v[0][2])))
      })
      const n=Math.floor(pts.length*tail)
      const high=summarize(pts.slice(-n)),low=summarize(pts.slice(0,n))
      return {tail,high,low,split:round(high.db-low.db)}
    }
    return [.15,.1,.2].map(band)
  }
  function analyze(before,after,boxes){
    const single=after===null
    if(!single && (before.width!==after.width||before.height!==after.height))throw Error('两版尺寸或方向不同，请先核对构图。')
    const {width:W,height:H}=before, samples={},skip={}, readings=[]
    for(const [key,coords] of Object.entries(boxes)){
      if(!Object.hasOwn(roles,key)||!Array.isArray(coords)||coords.length!==4||
        coords.some(x=>!Number.isFinite(x)||x<0||x>1))throw Error('取样格式有误')
      const p=coords.map((x,i)=>Math.round(x*(i%2?H-1:W-1)))
      const [x,y,u,v]=p,w=Math.abs(u-x)+1,h=Math.abs(y-v)+1, X=Math.min(u,x),Y=Math.min(v,y)
      let pad, offsets, take
      if(isLine(key)){
        const len=Math.hypot(u-x,v-y)
        if(len<20){skip[key]='线段过短，改用目测';continue}
        const shift=Math.max(1,Math.round(len*.02))
        pad=shift+Math.ceil(len/40)+3
        offsets=[0,-shift,shift]
        take=(pix,d)=>profile(pix,p,d)
      }else{
        if(Math.min(w,h)<5){skip[key]='短边不足 5 像素';continue}
        const d=Math.max(1,Math.round(Math.min(w,h)*.1))
        pad=d
        offsets=[[0,0],[d,0],[-d,0],[0,d],[0,-d]]
        take=(pix,[i,j])=>patch(pix,X+i,Y+j,w,h)
      }
      if(X<pad||Y<pad||X+w+pad>W||Y+h+pad>H){skip[key]='复测区域越界，请向内挪';continue}
      try{
        samples[key]=(single?[before]:[before,after]).map(src=>{
          const pix=src.read(X-pad,Y-pad,w+2*pad,h+2*pad)
          return offsets.map(offset=>take(pix,offset))
        })
      }catch(err){skip[key]=err.message}
    }
    function add(label,k,fn,j){
      if(!samples[k] || (j&&!samples[j]))return
      const v=samples[k].map((group,t)=>group.flatMap(a=>(j?samples[j][t]:[null]).map(b=>fn(a,b))))
      if(single){
        readings.push({label,at:[k,j].filter(Boolean),from:round(v[0][0]),
          sampleMin:round(Math.min(...v[0])),sampleMax:round(Math.max(...v[0]))})
        return
      }
      const diffs=v[1].map((x,i)=>x-v[0][i])
      const low=Math.min(...diffs),high=Math.max(...diffs)
      readings.push({label,at:[k,j].filter(Boolean),from:round(v[0][0]),to:round(v[1][0]),
        delta:round(diffs[0]),min:round(low),max:round(high),
        direction:round(low)>0?'增加':round(high)<0?'减少':round(low)===0&&round(high)===0?'持平':'随取样而变'})
    }
    const gap=(a,b)=>a.L-b.L
    const color=(a,b)=>Math.hypot(a.a-b.a,a.b-b.b)
    add('落点减邻景 · L*','focus',gap,'near')
    add('落点与邻景 · 色度距离','focus',color,'near')
    add('落点内部 · L* P90−P10','focus',a=>a.span)
    add('邻景内部 · L* P90−P10','near',a=>a.span)
    add('背景亮面减暗面 · L*','backLight',gap,'backShade')
    add('背景两面 · 色度距离','backLight',color,'backShade')
    add('落点减干扰 · L*','focus',gap,'rival')
    add('受光减背光 · L*','light',gap,'shade')
    add('受光减背光 · b*','light',(a,b)=>a.b-b.b,'shade')
    add('受光蓝黄轴 · b*','light',a=>a.b)
    add('浅亮参照蓝黄轴 · b*','white',a=>a.b)
    add('肤面蓝黄轴 · b*','skin',a=>a.b)
    add('暗面青红轴 · a*','shade',a=>a.a)
    add('暗面蓝黄轴 · b*','shade',a=>a.b)
    add('暗面近黑占比 %','shade',a=>a.black)
    add('高光近白占比 %','white',a=>a.white)
    add('高光层次 · L* P90−P10','white',a=>a.span)
    add('点睛色与邻区 · 色度距离','accent',color,'other')
    add('点睛色减邻区 · L*','accent',gap,'other')
    add('点睛色彩度 · C*','accent',a=>a.C)
    add('点睛色单通道触顶 %','accent',a=>a.limit)
    add('肤面彩度 · C*','skin',a=>a.C)
    add('待查减参照 · 明度 L*','skinCheck',gap,'skin')
    add('待查减参照 · 红绿 a*','skinCheck',(a,b)=>a.a-b.a,'skin')
    add('待查减参照 · 黄蓝 b*','skinCheck',(a,b)=>a.b-b.b,'skin')
    add('两处肤色 · 色度距离','skinCheck',color,'skin')
    add('连续面折返量 · L*','smooth',a=>a.turn)
    add('结构明度跨度 · L*','bone',a=>a.range)
    add('结构终点减起点 · L*','bone',a=>a.net)
    const regions={}
    for(const [k,pair] of Object.entries(samples)){
      regions[k]=pair.map(a=>Object.fromEntries(Object.entries(a[0]).map(([k,v])=>[k,Array.isArray(v)?v.map(round):round(v)])))
    }
    const common={size:[W,H],boxes,readings,regions,skip,unmarked:Object.keys(roles).filter(k=>!Object.hasOwn(boxes,k))}
    if(single)return {...common,mode:'original'}
    const flags=[],bands=cast(before.overview,after.overview)
    if(bands?.every(b=>b.high.db>0&&b.low.db<0))
      flags.push('三档取样都出现亮黄暗蓝。用同一明暗、关闭分色的版本试比，保留有现场依据的色温差。')
    function signal(positive,negative,msg){
      const hit=(key,dir)=>readings.some(r=>r.label.startsWith(key)&&r.direction===dir)
      if(positive.every(k=>hit(k,'增加'))&&negative.every(k=>hit(k,'减少')))flags.push(msg)
    }
    signal(['受光蓝黄轴'],['暗面蓝黄轴'],'亮面偏黄、暗面偏蓝同时加深。先比较关闭分色的版本，再看现场光是否支持这组变化。')
    signal(['浅亮参照蓝黄轴'],['暗面蓝黄轴'],'浅亮参照偏黄、暗面偏蓝。检查白墙、天空与地面是否被染成两种颜色。')
    signal(['高光近白占比'],['高光层次'],'近白增多且亮部层次收窄。放大区分必要光芯与丢失的纹理。')
    signal([],['连续面折返量','结构明度跨度'],'连续面和骨点的起伏同时减弱。核对是否把结构也抹掉了。')
    signal(['点睛色单通道触顶'],[],'点睛色触顶增多。先核对色域，再看布料或唇色有无细节损失。')
    if(samples.bone && samples.bone[0].every((a,i)=>a.net*samples.bone[1][i].net<0))flags.push('结构线明暗方向翻转，检查配准和主光。')
    return {...common,bands,flags}
  }
  return {lab,roles,isLine,analyze}
})()
if(typeof module!=='undefined')module.exports=photoAudit
