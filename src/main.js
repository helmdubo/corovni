import './menu.css'
import { Session } from './network.js'
import { GameAudio } from './audio.js'
import { ROLES } from './shared/sim-roles.js'
import { nickname,validCode } from './shared/protocol.js'
import { $,btn,roundBtn,icon,openPanel,helpContent,face,item,toast } from './ui.js'

const audio=new GameAudio()
const store={
  get(key,fallback='') { try{return localStorage.getItem('korovan.'+key)??fallback}catch{return fallback} },
  set(key,value){ try{localStorage.setItem('korovan.'+key,value)}catch{} }
}
let name=nickname(store.get('name','Странник'))
let slot=Number(store.get('hero',5))
if (!ROLES[slot]) slot=5
let page,session,match,loading,latest
const screen=$('screen'),popup=$('popup')
audio.setMuted(store.get('mute')==='1')
const motes=$('motes')
for (let i=0;i<34;i++){
  const m=document.createElement('i')
  m.style.cssText='left:'+Math.random()*100+'%;animation-duration:'+(8+Math.random()*13)+'s;animation-delay:-'+Math.random()*22+'s'
  motes.append(m)
}

function setPage(id,html) {
  if (popup.open) popup.close()
  page=document.body.dataset.page=id
  screen.innerHTML=html
  $('backdrop').hidden=motes.hidden=id==='fight'
  $('tools').hidden=id==='fight'
}
function toolbar() {
  $('tools').innerHTML=roundBtn('sound',audio.muted?'Включить звук':'Выключить звук',audio.muted?'muted':'sound')+
    (document.fullscreenEnabled?roundBtn('full',document.fullscreenElement?'Выйти из полного экрана':'На весь экран',document.fullscreenElement?'small':'full'):'')
}
document.addEventListener('fullscreenchange',toolbar)
toolbar()

function reset() {
  session?.close()
  match?.dispose()
  match=session=loading=latest=null
}
function home() {
  reset()
  if (location.hash) history.replaceState(null,'',location.pathname+location.search)
  setPage('home',`
    <section class="home">
      <h1 class="wordmark"><img alt="КОРОВАНЫ" src="./wordmark.webp" width="1983" height="793" draggable="false"></h1>
      <nav class="menustack" aria-label="Главное меню">
        ${btn('solo','В бой!','battle',true)}
        ${btn('create','Создать комнату','users')}
        ${btn('join','Войти по коду','join')}
        <button class="minor" data-do="help">${icon('help')} Как играть</button>
      </nav>
    </section>
    <button class="profile" data-do="name" title="Сменить имя">${face(slot)}${name} ${icon('pencil',16)}</button>`)
}
function form(kind,code=''){
  const field=`<label>Имя в игре<input name="nick" value="${name}" autocomplete="nickname" maxlength="16" required></label>`
  if(kind==='name') openPanel('Твоё имя',`<form data-kind="name">${field}${btn('submit','Сохранить','check',true)}</form>`)
  else openPanel('Войти в комнату',`<form data-kind="join">${field}<label>Код комнаты<input name="code" value="${code}" placeholder="ABC123" required maxlength="6" spellcheck="false" autocomplete="off"></label>${btn('submit','Войти','join',true)}</form>`)
  const input=popup.querySelector(code || kind==='name'?'input':'input[name=code]')
  input.focus()
  input.select()
}

function roleCard(member,i) {
  const mine=session.slot===i
  const hero=ROLES[i]
  return `<button class="role ${mine?'active':member?'busy':''}" data-hero="${i}" aria-pressed="${mine}" ${member&&!mine?'disabled':''}>
    ${face(i)}<span><b>${hero.name}</b><small>${member?member.name+(mine?' · ты':''):hero.ability}</small></span>
    ${mine?icon('check'):member?icon('lock',18):''}</button>`
}

function lobby() {
  const {roster:r,slot:i,mode,isHost}=session
  const hero=ROLES[i]
  const side=(elf)=>`<section class="side ${elf?'elf':'dwarf'}">
    <h2>${icon(elf?'leaf':'axe')}${elf?'Добрые эльфы':'Злые гномы'}</h2>
    ${Array.from({length:5},(_,index)=>{
       const id=elf?index:index+5
       return roleCard(r.members.find(m=>m.slot===id),id)
    }).join('')}
  </section>`
  const invite=mode==='solo'?'Схватка с ботами · 5 на 5':`<button data-do="invite" title="Копировать ссылку">${icon('link',17)} Комната <strong>${r.code}</strong>${icon('copy',16)}</button>${icon('people',18)} ${r.members.length} / 10`
  const action=isHost?btn('start',mode==='solo'?'Начать бой':'Начать матч','battle',true):'<h3>Ждём старта от ведущего</h3>'
  const subtitle=mode==='solo'?'Остальные роли займут боты':mode==='peer'&&isHost?'Не закрывай вкладку, пока идёт матч':'Свободные места займут боты'
  setPage('lobby',`<div class="lobby">
    <div class="back">${roundBtn('home','В главное меню','back')}</div>
    <header class="roomhead"><h1>Выбери героя</h1><p>${invite}</p></header>
    <div class="roster">
      ${side(true)}
      <article class="pick">
        <div class="hero">${face(i)}${item(i)}</div>
        <h2>${hero.name}</h2>
        <p>${hero.passive}</p>
        <div class="rule"></div>
        <h3><kbd>Q</kbd> ${hero.ability}</h3>
        <p>${hero.description}</p>
      </article>
      ${side(false)}
    </div>
    <footer class="ready">${action}<p class="dim">${subtitle}</p></footer>
  </div>`)
  slot=i
  store.set('hero',slot)
  if (mode!=='solo') history.replaceState(null,'','#'+r.code)
}

async function invite(){
  const url=new URL(location.href)
  url.hash=session.roster.code
  try {
    await navigator.clipboard.writeText(url.href)
    toast('Ссылка скопирована · '+session.roster.code)
  } catch {
    openPanel('Пригласить друзей','<p>Скопируй ссылку или передай код <b>'+session.roster.code+'</b></p><input readonly>')
    const input=popup.querySelector('input')
    input.value=url.href
    input.select()
  }
}
function failed(reason) {
  home()
  openPanel('Не удалось войти','<p id="reason"></p><br>'+btn('retry','Ввести код','join',true)+btn('solo','Сыграть с ботами'))
  $('reason').textContent=reason
}
function waitFor(label) {
  setPage('wait',`<section class="loading">${icon('wheel',60)}<h2>${label}</h2><button class="minor" data-do="home">${icon('back')} Назад</button></section>`)
}
function connect({code,solo=false}) {
  reset()
  waitFor(solo?'Собираем отряды':'Соединяем отряды')
  session=new Session(packet,failed)
  session.open({name,slot,code,solo, transport:location.search==='?peer'?'peer':undefined}).catch(e=>{console.error(e); failed('Проверь соединение с интернетом')})
  import('./match.js').catch(console.error)
}
async function startView(owner) {
  try {
    waitFor('Запрягаем волов')
    const {Match}=await import('./match.js')
    if (owner!==session || !latest) return
    setPage('fight','')
    match=new Match(screen,session,audio,showMenu,finish)
    match.packet(latest)
  } catch(e) {
    console.error(e)
    home()
    openPanel('Не удалось начать бой','<p>Проверь поддержку WebGL 2 и обнови страницу.</p><br>'+btn('cancel','В меню'))
  }
}
function packet(data) {
  if(data.t==='notice') return toast(data.message)
  if (data.t==='mark') return match?.mark(data)
  if (data.t==='roster') {
    if(data.status==='lobby') {
      match?.dispose()
      match=loading=latest=null
      lobby()
    } else {
      if(session.mode!=='solo' && session.roster?.code) history.replaceState(null,'','#'+session.roster.code)
      if (match && latest?.phase==='end') finish(latest)
    }
  }
  if(data.t!=='frame') return
  latest=data
  if (match) match.packet(data)
  else loading ||= startView(session)
}
function finish(state){
  if (!session) return
  const win=(session.slot<5)===(state.winner==='elf')
  const text=state.winner==='elf'?'Караван добрался до ворот':state.stolen>=4?'Гномы унесли четыре сундука':'Гномы задержали караван до заката'
  openPanel(win?'Победа!':'Поражение',`<p>${text}</p>
    <div class="endstats">${icon('chest')} Добыча гномов · ${+state.stolen} / 4</div>
    ${match.score(state)}
    <div class="results">${btn('home','В меню','back')}${session.isHost?btn('again','Ещё матч','refresh',true):'<span>Ждём ведущего</span>'}</div>`,'wide end')
}
function showMenu(){
  if (popup.open || latest?.phase==='end') return
  match.pause(true)
  const solo=session.mode==='solo'
  openPanel(solo?'Пауза':'Матч продолжается',`
    ${btn('cancel','Продолжить','battle',true)}
    ${solo?'':btn('invite','Позвать друзей · '+session.roster.code,'link')}
    ${btn('help','Как играть','help')}
    <div class="opts">
    ${roundBtn('sound',audio.muted?'Включить звук':'Выключить звук',audio.muted?'muted':'sound')}
    ${document.fullscreenEnabled?roundBtn('full','Полный экран','full'):''}
    <button class="quality" data-do="quality">Графика · ${match.qualityLabel()}</button>
    </div>
    <button class="minor" data-do="leave">Выйти из матча</button>`)
}
popup.addEventListener('close',()=>{if(!popup.open)match?.pause(false)})
popup.addEventListener('cancel',e=>{if(latest?.phase==='end')e.preventDefault()})
popup.addEventListener('click',e=>{if (e.target===popup && latest?.phase!=='end')popup.close()})
popup.addEventListener('submit',e=>{
  e.preventDefault()
  const data=new FormData(e.target)
  const code=data.get('code')?.trim().toUpperCase()
  name=nickname(data.get('nick'))
  store.set('name',name)
  if(e.target.dataset.kind==='join') {
    if(!validCode(code)){
      const input=e.target.elements.code
      input.setCustomValidity('Код состоит из шести латинских букв и цифр без I, O, 0 и 1')
      input.reportValidity()
      input.oninput=()=>input.setCustomValidity('')
    } else connect({code})
  } else home()
})

document.addEventListener('click',async e=>{
  const b=e.target.closest('button')
  if (!b || b.disabled || b.closest('#battle')) return
  if(b.dataset.hero!=null){
    session.send({t:'slot',slot:+b.dataset.hero})
    audio.play('select')
    return
  }
  const cmd=b.dataset.do
  if (!cmd) return
  if (cmd!=='sound') audio.play('click')
  switch(cmd){
    case 'name':form('name');break
    case 'join':case 'retry':form('join');break
    case 'solo':connect({solo:true});break
    case 'create':connect({});break
    case 'cancel':popup.close();break
    case 'help':openPanel('Как играть',helpContent,'wide');break
    case 'home':home();break
    case 'leave':
      openPanel('Покинуть бой?',(session.mode==='peer'&&session.isHost?'<p>Ты ведущий. Комната закроется для всех игроков.</p><br>':'')+btn('home','Выйти','join')+btn('cancel','Вернуться','back',true))
      break
    case 'invite':await invite();break
    case 'start':session.send({t:'start'});break
    case 'again':session.send({t:'again'});break
    case 'sound':
      audio.setMuted(!audio.muted)
      store.set('mute',Number(audio.muted))
      audio.play('select')
      toolbar()
      if(popup.open) {
        b.innerHTML=icon(audio.muted?'muted':'sound',22)
        b.title=audio.muted?'Включить звук':'Выключить звук'
      }
      break
    case 'full':
      try{
        if(document.fullscreenElement) await document.exitFullscreen()
        else await document.documentElement.requestFullscreen()
      }catch{toast('Полноэкранный режим недоступен')}
      break
    case 'quality':
      match.quality()
      b.textContent='Графика · '+match.qualityLabel()
      break
  }
})
document.addEventListener('pointerdown',()=>{audio.unlock().catch(()=>{})},{capture:true})
document.addEventListener('pointerover',e=>{
  const btn=e.target.closest('button')
  if (btn && !btn.contains(e.relatedTarget) && page!=='fight') audio.play('hover',0,.5)
})
document.addEventListener('keydown',e=>{
  if(e.code==='Escape' && !popup.open && !e.repeat) {
    if (page==='fight') { e.preventDefault();showMenu() }
    else if (page!=='home') home()
  }
})
const hash=location.hash.slice(1).toUpperCase()
home()
if (validCode(hash)) form('join',hash)
