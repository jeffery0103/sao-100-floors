const ivory='#fff2d5', ink='#173e46', red='#b43b27'
const bold='900 1px "Arial Black",Arial,sans-serif'
const script='italic bold 1px Georgia,serif'
const hand='italic 1px "Segoe Print","Comic Sans MS",cursive'

function text(c,str,x,y,size,color,width,font=bold,align='center'){
  c.font=font.replace('1px',size+'px')
  c.textAlign=align
  c.textBaseline='middle'
  c.fillStyle=color
  c.fillText(str,x,y,width)
}
function oval(c,x,y,w,h,color,a=0){
  c.fillStyle=color
  c.beginPath()
  c.ellipse(x,y,w,h,a,0,2*Math.PI)
  c.fill()
}
function path(c,d,color,width=0){
  const p=new Path2D(d)
  if(width){
    c.strokeStyle=color
    c.lineWidth=width
    c.stroke(p)
  }else{
    c.fillStyle=color
    c.fill(p)
  }
}
function cat(c,color){
  path(c,'M-38 0 L-35 -38 L-13 -22 Q0 -26 13 -22 L35 -38 L38 0 Q41 31 0 32 Q-41 31 -38 0',color)
  path(c,'M-24 2 Q-17 -6 -10 2 M10 2 Q17 -6 24 2 M-4 8 L0 11 L4 8',ink,3)
  path(c,'M-20 11 L-49 8 M-21 15 L-47 20 M20 11 L49 8 M21 15 L47 20',color,3)
}

// Compose at the physical aspect ratio. Texture noise is seeded separately
// from the town generator so changing a sign cannot move a building.
function board(c,w,h,color,grain){
  c.save()
  c.scale(c.canvas.width/w,c.canvas.height/h)
  c.lineCap='round'
  c.fillStyle=color
  c.fillRect(0,0,w,h)
  let seed=73
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  return ()=>{
    for(let i=0;i<w*3;i++){
      c.fillStyle=i%2?'#401c1114':'#fff9e51a'
      c.fillRect(random()*w,random()*h,random()*grain+1,random()*2)
    }
    c.restore()
  }
}

export function harbour(c,quay){
  const finish=board(c,960,255,quay?'#f5e4bb':'#15545d',28)
  const color=quay?ink:ivory
  c.fillStyle=quay?'#146674':red
  c.fillRect(755,0,205,255)
  text(c,quay?'QUAY':'PORT',851,84,34,ivory,132)
  text(c,quay?'01':'041',851,158,86,ivory,145)
  text(c,quay?'EVERSUMMER':'WHITECAT',466,133,98,color,522)
  if(quay){
    path(c,'M82 174 L99 99 L135 99 L150 174Z M88 92 L88 80 L116 55 L145 80 L145 92Z',red)
    path(c,'M98 126 H138 L142 145 H94Z M106 79 H126 V92 H106Z',ivory)
    path(c,'M74 105 L35 119 M158 105 L197 119',red,6)
  }else{
    c.save();c.translate(116,111);cat(c,color);c.restore()
    path(c,'M45 136 Q112 150 188 127 L163 166 H70Z',color)
    path(c,'M68 145 L172 140',red,7)
  }
  for(const y of [178,195]){
    c.save();c.translate(0,y)
    path(c,'M42 0 q18 -12 36 0 t36 0 t36 0 t36 0',quay?ink:'#8ccfc8',6)
    c.restore()
  }
  for(const y of [64,191]){
    c.fillStyle='#2d150e40';c.fillRect(0,y,960,2)
    c.fillStyle='#fffada36';c.fillRect(0,y+2,960,1)
  }
  finish()
}

export function tide(c,coast){
  const finish=board(c,900,306,'#e9e5cd',3)
  c.save();c.translate(174,193)
  for(let i=-6;i<=6;i++){
    c.save();c.rotate(i*.22)
    path(c,i%3?'M0 -112 V-98':'M0 -112 V-83',ink,i%3?4:8)
    c.restore()
  }
  path(c,'M-82 13 Q-60 -5 -38 13 T6 13 T50 13 T94 13',ink,7)
  path(c,'M-10 0 L52 -72 L10 0Z',red)
  oval(c,0,0,11,11,red)
  c.restore()
  text(c,'TIDE DIAL',565,117,87,ink,488)
  text(c,coast,565,207,51,red,470)
  finish()
}

export function cafe(c){
  const finish=board(c,960,216,'#f8eaca',6)
  for(let i=0;i<24;i++){
    c.fillStyle=i%2?'#c44b34':'#f8eaca'
    c.fillRect(i*40,0,40,16)
  }
  c.save();c.translate(110,106)
  oval(c,0,0,72,72,'#963b2c')
  cat(c,ivory);c.restore()
  text(c,'Café des Chats',555,96,100,'#823627',700,script)
  text(c,'P Â T I S S E R I E',555,175,30,ink,555)
  finish()
}

export const stalls=[
  ['Citron','#2c5b42','#fae6ab'],['Pomodoro','#a33722','#fff0ce'],
  ['Fiorista','#5a3653','#f6e1d7'],['Panetteria','#824228','#f9dca1'],
]
export function market(c,i){
  const [name,color,paper]=stalls[i]
  const finish=board(c,720,250,paper,24)
  c.save();c.translate(121,126)
  if(i===0){
    path(c,'M-78 41 Q-74 10 -60 -23 Q-22 -77 36 -44 L69 -53 L62 -26 Q73 39 -12 58 Q-54 62 -78 41','#f3b21b')
    oval(c,-10,-59,43,14,color,.35)
    path(c,'M-57 8 Q-49 -17 -23 -23',ivory,6)
  }else if(i===1){
    oval(c,0,8,69,60,color)
    path(c,'M-57 -43 L-8 -42 L-14 -76 L4 -48 L48 -62 L22 -38 L56 -22 L5 -29 L-28 -9 L-15 -35','#3f6034')
    oval(c,-43,-10,6,15,'#f79160',.57)
  }else if(i===2){
    path(c,'M0 75 Q-16 38 6 -13','#30583c',7)
    oval(c,20,42,31,11,'#30583c',-.53)
    for(let j=0;j<9;j++){
      const a=j*.698
      oval(c,36*Math.cos(a),36*Math.sin(a)-22,31,15,j%2?color:'#b74257',a)
    }
    oval(c,0,-22,20,20,'#e9ad36')
  }else{
    oval(c,0,4,89,44,'#b36029',-.54)
    for(let j=-1;j<=1;j++)oval(c,j*32,-j*19,7,29,paper,-.04)
  }
  c.restore()
  text(c,name,445,127,99,color,443,i===2?script:'bold 1px Georgia,serif')
  c.fillStyle=color
  c.fillRect(0,231,720,19)
  finish()
}

export function menu(c,rows){
  const finish=board(c,720,rows?631:912,'#203632',12)
  if(rows){
    text(c,'Café des Chats',360,100,74,ivory,602,script)
    path(c,'M70 168 Q240 158 647 164','#f6d596',4)
    rows.forEach(([name,price],j)=>{
      text(c,name,64,244+j*96,48,ivory,470,hand,'left')
      text(c,price,650,244+j*96,53,'#ffd484',102,hand,'right')
    })
  }else{
    text(c,'Aujourd’hui',360,135,85,ivory,596,hand)
    oval(c,358,391,237,108,'#e3ecda')
    oval(c,358,383,213,92,'#38504b')
    path(c,'M181 343 L512 278 Q595 334 515 425 L181 386Z','#cb8541')
    path(c,'M181 343 L512 278 Q594 325 515 381Z','#f5cc55')
    oval(c,437,309,45,25,ivory)
    oval(c,395,287,35,12,'#84b979',.4)
    text(c,'Tarte au citron',360,601,76,ivory,592,hand)
    text(c,'12',360,758,125,'#ffda78',260,hand)
  }
  finish()
}

export function priceTag(c,item,price,i){
  c.fillStyle='#ffefd3';c.fillRect(0,0,256,256)
  c.scale(1,1.94)
  const color=stalls[Math.floor(i/4)][1]
  c.fillStyle=color;c.fillRect(0,0,12,132)
  text(c,item,134,39,39,ink,211,hand)
  text(c,price,134,96,61,color,169)
}

export function station(c,index,name){
  const finish=board(c,512,112,'#f7f0d8',3)
  c.fillStyle='#187469';c.fillRect(0,97,512,15)
  c.fillStyle='#12554e';c.fillRect(0,0,99,112)
  text(c,'0'+(index+1),49,56,53,ivory,78)
  text(c,name,303,52,59,'#173739',361,'bold 1px sans-serif')
  finish()
}
