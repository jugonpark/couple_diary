const $=id=>document.getElementById(id)
const tabs=[$('fishTab'),$('shellTab'),$('pairTab')]
const world=$('world'),paper=$('paper'),talk=$('talk'),journal=$('journal')
const names=['쏘가리','말조개','칼조개','재첩']
const rod=paint(`<path d="M207 374Q151 252 82 318" fill="none" stroke="#70462c" stroke-width="5" stroke-linecap="round"/>
<path d="M204 369l-11-18" stroke="#ffc273" stroke-width="6"/><path d="M82 318 Q68 407 91 480" fill="none" stroke="#fffbe1" stroke-width="1.5"/>
<g transform="translate(91 486)"><ellipse class="ring" rx="28" ry="8" fill="none" stroke="#e6ffff" stroke-width="2"/><ellipse rx="20" ry="6" fill="none" stroke="#caf6ec" stroke-width="2"/>
<g class="float"><rect x="-2" y="-33" width="4" height="31" rx="2" fill="#76462b"/><ellipse cy="-8" rx="9" ry="12" fill="#fff4d5"/><path d="M-9-8a9 12 0 0 1 18 0" fill="#ed6255"/></g>
<path d="M-62 34Q-45 13-12 27L0 18-3 36-14 32Q-54 50-62 34" fill="#276273" opacity=".54"/></g>`,'0 0 780 844')
world.innerHTML=scene+['raccoon','bear'].map(id=>`<div class="doll" id="${id}"><img alt="${id==='bear'?'곰':'라쿤'}" src="../../../public/characters/${id}.png" draggable="false"></div>`).join('')+rod+
[1,2,3].map(i=>`<button class="shell" data-id="${i}" aria-label="채집 지점 ${i}">${specimen(i)}</button>`).join('')
const line=world.querySelectorAll(':scope>svg')[1]
line.setAttribute('preserveAspectRatio','none')
line.style.pointerEvents='none'
$('weather').innerHTML=icon('sun')
$('book').innerHTML=icon('book')
const found=new Set(),spots=[[73,58],[164,51],[246,61],[262,55],[90,62],[211,62]]
let mode=0,phase,selected,timer,raf,holding=false,spawned=[],toggle=false
const shells=[...document.querySelectorAll('.shell')]
function place(el,x,y){el.style.left=x/7.8+'%';el.style.top=y/8.44+'%'}
function spawn(){
  const group=Math.random()<.5?[0,1,2]:[1,3,4]
  const shift=Math.floor(Math.random()*3)
  spawned=shells.map((el,n)=>{
    const [x,y]=spots[group[(n+shift)%3]]
    place(el,x+390,y*8.44)
    el.hidden=false
    return [x+390,y*8.44]
  })
}
function stop(){
  $('book').disabled=false
  clearTimeout(timer);cancelAnimationFrame(raf);holding=false
  world.classList.remove('dip')
  $('bear').className='doll'
}
function render(title,note,cta,action,art=0,kind=''){
  paper.innerHTML=`<div class="row"><div class="art ${art===0||art===4?'fish':''}">${specimen(art)}</div><div><h1>${title}</h1><p>${note}</p></div></div><button class="action ${kind}" ${action?'':'disabled'}>${cta}</button>`
  paper.querySelector('button').onclick=action
}
function home(i=mode){
  stop();mode=i;phase='idle';selected=0;line.style.display='none'
  tabs.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)))
  const shore=i===1
  world.classList.toggle('shore',shore)
  shells.forEach(el=>el.inert=!shore)
  $('locationName').textContent=shore?'한강 모래톱':'한강 나루터'
  place($('bear'),shore?539:223,shore?397:416)
  place($('raccoon'),shore?618:292,shore?385:399)
  if(shore){
    shells.forEach(b=>b.classList.remove('chosen'))
    const n=shells.filter(b=>!b.hidden).length
    talk.textContent=n?'모래 위에 반짝이는 게 있어!':'다음 물결을 기다려 볼까?'
    render(n?'강변에서 보물찾기':'모래톱을 다 살펴봤어요',n?'조개를 누르면 그곳까지 걸어가요.':'다른 곳에 조개가 나타날 거예요.',n?icon('pin')+'가까운 조개로':'다음 물결 보기',n?nearest:()=>{spawn();home()},1)
  }else{
    talk.textContent=i?'우리 호흡을 맞춰 보자!':'여기서 같이 낚아볼까?'
    render(i?'둘이서 대어 낚기':'오늘은 뭐가 낚일까?',i?'짝꿍과 3초 안에 한 번씩 당겨요.':'찌가 쏙 잠길 때 낚아채요.',i?icon('pair')+'짝꿍 초대하기':icon('fish')+'낚싯대 던지기',cast)
  }
}
function cast(){
  phase='wait';$('book').disabled=true;line.style.display='block';$('bear').classList.remove('found')
  talk.textContent=mode===2?'같이 낚을 준비 됐어!':'살짝 흔들리네…'
  render(mode===2?'짝꿍이 함께하고 있어요':'입질을 기다려요','아직은 기다려요. 찌를 잘 보세요.', '찌를 지켜보는 중',null)
  timer=setTimeout(()=>{
    phase='bite';world.classList.add('dip');talk.textContent='지금이야!'
    render('찌가 잠겼어요!',mode===2?'짝꿍이 먼저 당겼어요.':'물고기가 미끼를 물었어요.',mode===2?'같이 당기기!':'낚아채기!',()=>{if(mode===2)success(4);else {stop();reel()}},0,'hot')
    paper.querySelector('button').focus({preventScroll:true})
    timer=setTimeout(()=>miss('입질이 지나갔어요.'),mode===2?3000:2200)
  },2000+Math.random()*2200)
}
function miss(reason){
  stop();phase='miss';line.style.display='none';talk.textContent='이번엔 아깝다!'
  render('물고기가 달아났어요',reason,'다시 던지기',cast)
}
function reel(){
  $("book").disabled=true
  phase='reel';talk.textContent='초록 칸에 맞춰 봐!'
  paper.innerHTML=`<div class="row between"><h1>줄 감기</h1><span class="count" id="time"></span><button class="tiny" id="control"></button></div><div class="bar"><i id="marker"></i></div><div class="progress"><i id="progress"></i></div><p id="tip"></p><button class="action" id="reel"></button>`
  const btn=$('reel')
  function hold(value){holding=value;btn.classList.toggle('held',value);btn.setAttribute('aria-pressed',value);btn.textContent=toggle?(value?'눌러서 풀기':'눌러서 감기'):(value?'놓으면 풀려요':'꾹 눌러 감기')}
  function label(){$('control').textContent=toggle?'길게 누르기로':'탭 조작으로';hold(false)}
  label()
  $('control').onclick=()=>{toggle=!toggle;label()}
  btn.onpointerdown=e=>{if(e.button===0&&!toggle){btn.setPointerCapture(e.pointerId);hold(true)}}
  btn.onpointerup=btn.onlostpointercapture=btn.onpointercancel=()=>{if(!toggle)hold(false)}
  btn.onclick=()=>{if(toggle)hold(!holding)}
  let last=performance.now(),elapsed=0,good=0,tension=48,high=0
  function tick(t){
    const dt=Math.max(0,(t-last)/1000);last=t;elapsed+=dt
    tension=Math.min(100,Math.max(0,tension+dt*((holding?46:-24)+Math.sin(elapsed*3)*9)))
    const ok=tension>=34&&tension<=68
    if(ok)good+=dt
    high=tension>82?high+dt:0
    $('time').textContent=Math.max(0,8-elapsed).toFixed(1)+'초'
    $('tip').textContent=ok?'좋아요! 이대로 3초를 채워요.':tension<34?'줄이 느슨해요. 조금 더 감아요.':'줄이 팽팽해요. 잠시 풀어 주세요.'
    $('marker').style.left=tension+'%';$('progress').style.width=good/3*100+'%'
    if(good>=3)return success(0)
    if(high>=1.5||elapsed>=8)return miss(high>=1.5?'줄을 너무 세게 당겼어요.':'초록 칸을 조금 더 오래 유지해 보세요.')
    raf=requestAnimationFrame(tick)
  }
  btn.onkeydown=e=>{if(['Space','Enter'].includes(e.code)&&!toggle){e.preventDefault();hold(true)}}
  btn.onkeyup=e=>{if(['Space','Enter'].includes(e.code)&&!toggle)hold(false)}
  btn.onblur=()=>hold(false)
  btn.focus({preventScroll:true});raf=requestAnimationFrame(tick)
}
names.push('메기')
function success(i){
  stop();phase='result';line.style.display='none'
  const first=!found.has(i)
  found.add(i);$('bear').classList.add('found')
  talk.textContent=first?'우리 도감에 새 친구가 생겼어!':'또 만났네!'
  render(names[i]+(i===4?' · 전설의 대어':i===0?' 낚시 성공!':' 발견!'),first?'자연 도감에 처음으로 기록했어요.':'우리 도감에 있는 생물이에요.',i===0?'다시 던지기':i===4?'나루터로':'계속 둘러보기',i===0?cast:()=>home(),i)
}
function visit(i){
  if(mode!==1||phase==='walking'||shells[i].hidden)return
  stop();$('book').disabled=true;phase='walking';selected=i
  shells.forEach((b,j)=>b.classList.toggle('chosen',i===j))
  const [x,y]=spawned[i]
  $('bear').classList.add('moving');place($('bear'),x+(x>590?-43:43),y-3)
  talk.textContent='가까이 가 볼게!'
  render('조개를 향해 걸어요','조금만 기다려 주세요.','다가가는 중',null,i+1)
  timer=setTimeout(()=>{
    $('book').disabled=false;phase='near';talk.textContent='여기 있었구나!'
    render('발밑에 조개가 있어요','어떤 조개인지 살펴볼까요?',icon('shell')+'조개 줍기',()=>{shells[i].hidden=true;success(i+1)},i+1)
  },760)
}
function nearest(){
 const distances=spawned.map(([x,y],i)=>shells[i].hidden?Infinity:Math.hypot(x-539,y-397))
 visit(distances.indexOf(Math.min(...distances)))
}
shells.forEach((b,i)=>b.onclick=()=>visit(i))
tabs.forEach((b,i)=>{b.insertAdjacentHTML('afterbegin',icon(['fish','shell','pair'][i]));b.onclick=()=>home(i)})
$('book').onclick=()=>{
  if(['reel','wait','bite','walking'].includes(phase))home()
  journal.innerHTML=`<div class="row between"><h2>우리의 자연 도감</h2><button aria-label="닫기">${icon('close')}</button></div><p>한강에서 만난 생물 · ${found.size} / 5</p>`+names.map((name,i)=>`<div class="item ${found.has(i)?'':'unseen'}">${specimen(i)}<div><b>${found.has(i)?name:'아직 만나지 못했어요'}</b><small>${i===0?'나루터 · 낚시':i===4?'전설의 대어 · 함께 낚기':'모래톱 · 채집'}</small></div></div>`).join('')
  journal.querySelector('button').onclick=()=>journal.close();journal.showModal()
}
window.addEventListener('blur',()=>{if(phase==='reel')home()})
spawn();home()

