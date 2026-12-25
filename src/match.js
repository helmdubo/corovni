import './battle.css'
import { Stage } from './art/stage.js'
import { ROLES,DASH_CD, interactHint } from './shared/sim.js'
import { START,END } from './shared/map.js'
import { Indicators,mapPoint } from './indicators.js'
import { $,face,item,icon,recipes,roundBtn,clock,clamp,toast } from './ui.js'

const text=(id,str)=>{const node=$(id);if(node.textContent!==String(str))node.textContent=str}
const fill=(id,f)=>{$(id).style.width=clamp(f)*100+'%'}
const skill=(type,key,pic,title,desc)=>`<button class="ability" data-action="${type}" aria-label="${title}">
  ${item(pic)}<i class="cool"></i><b></b><kbd>${key}</kbd>
  <span class="tip"><strong>${title}</strong>${desc}</span>
</button>`
const described={
  elf:'Доведи повозку до ворот',
  dwarf:'Доставь 4 сундука в лагерь'
}
const contact='ontouchstart' in window || navigator.maxTouchPoints>0
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const nav=new Set(['Space','KeyW','KeyA','KeyD','KeyS','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyQ','KeyF','KeyE','Tab','Digit1','Digit2','Digit3'])
export class Match {
  constructor(screen,session,audio,menu,onEnd) {
    this.net=session
    this.me=session.slot
    this.audio=audio
    this.onEnd=onEnd
    this.keys=new Set()
    this.analog={x:0,z:0}
    this.one={}
    this.time=0
    this.lastEvent=-1
    this.level=contact?1:2
    try {this.level=Number(localStorage.getItem('korovan.graphics')??this.level)}catch{}
    this.role=ROLES[this.me]
    const r=this.role
    const craft=r.crafts.map((c,i)=>`<button data-craft="${i}" aria-label="${c.name}">
        ${item(recipes[c.name])}<kbd>${i+1}</kbd><span>${c.name}</span><b></b>
        <span class="tip"><strong>${c.name} · ${c.cost} прип.</strong>${c.description}</span></button>`).join('')
    screen.innerHTML=`
    <div id="battle" class="${contact?'touch':''}">
      <canvas id="markers"></canvas>
      <div id="hitflash"></div>
      <section class="objective strip">
        <div class="escort">${item(24)}<div><span id="cartInfo"></span><div class="meter"><i id="armor"></i></div></div></div>
        <div class="timer"><span id="phase"></span><strong id="clock"></strong></div>
        <div class="robbery"><div><span id="stolen"></span><div class="gems">${'<i></i>'.repeat(4)}</div></div>${item(19)}</div>
        <div class="distance"><i id="route"></i><b></b><b></b></div>
      </section>
      <div class="minimap strip"><canvas title="Укажи цель отряду" id="map" width="600" height="212"></canvas></div>
      <div class="battletools">${roundBtn('board','Счёт · Tab','people')}${roundBtn('pause','Меню · Esc','menu')}</div>
      <div id="notice"></div><div id="hint"></div><div id="death" hidden></div>
      <div class="stats strip">${face(this.me)}
        <div><strong>${r.name}</strong><div class="meter"><i id="health"></i><span id="hp"></span></div>
        <small id="status"></small></div>
      </div>
      <div class="actions strip">
        ${skill('fire','ЛКМ',20,'Атака','Зажми левую кнопку мыши для прицельной атаки. F бьёт ближайшую цель.')}
        ${skill('q','Q',this.me,r.ability,r.description)}
        ${skill('dash','Пробел',22,'Рывок','Скачок в сторону движения или прицела.')}
        ${skill('use','E',21,'Действие',this.me<5?'Удерживай, чтобы починить броню или вернуть сундук.':'Удерживай, чтобы вытащить сундук или подобрать добычу.')}
      </div>
      <div class="crafts strip">
        <div class="materials">${item(23)} Припасы <strong id="ore"></strong></div>
        <div class="slots">${craft}</div>
      </div>
      <div id="stick"><i></i></div>
      <div id="board" class="panel" hidden></div>
    </div>`
    const root=$('battle')
    this.stage=new Stage(root,this.me,this.level)
    this.ui=new Indicators($('markers'),$('map'),this.stage,session)
    this.ctrl=new AbortController()
    this.listen(menu)
    this.audio.play('join')
    this.last=performance.now()
    this.frame=requestAnimationFrame(t=>this.loop(t))
    this.pulse=setInterval(()=>this.input(),1000/30)
    this.sample=this.last
    this.frames=0
    this.ability=Array.from(root.querySelectorAll('.ability'))
    this.crafts=Array.from(root.querySelectorAll('[data-craft]'))
  }

  listen(menu) {
    const on=(node,event,cb)=>node.addEventListener(event,cb,{signal:this.ctrl.signal})
    const root=$('battle')
    on(window,'resize',()=>{this.stage.resize();this.ui.resize()})
    on(window,'blur',()=>{this.clearInput();this.board(false)})
    on(root,'contextmenu',e=>e.preventDefault())
    on(root.querySelector('[data-do=pause]'),'click',menu)
    on(root.querySelector('[data-do=board]'),'click',()=>this.board($('board').hidden))
    on($('board'),'click',()=>this.board(false))
    on(window,'keydown',e=>{
      if(this.paused || !nav.has(e.code) || e.ctrlKey || e.altKey || e.metaKey) return
      e.preventDefault()
      if(e.repeat) return
      if(e.code==='Tab') return this.board(true)
      if(e.code.startsWith('Digit'))return this.craft(+e.code.slice(-1)-1)
      if(e.code==='KeyQ') this.one.q=true
      if(e.code==='Space') this.one.dash=true
      this.keys.add(e.code)
      this.input()
    })
    on(window,'keyup',e=>{
      if(e.code==='Tab')this.board(false)
      if(this.keys.delete(e.code)) this.input()
    })
    on($('map'),'pointerdown',e=>this.ping(mapPoint($('map'),e)))
    on(root,'wheel',e=>{this.stage.targetZoom=clamp(this.stage.targetZoom+Math.sign(e.deltaY)*.09,.72,1.45)})
    const pressed=new Map()
    const moveStick=e=>{
      const x=e.clientX-this.stick.x,z=e.clientY-this.stick.y
      const mag=Math.max(40,Math.hypot(x,z))
      this.analog.x=x/mag
      this.analog.z=z/mag
      $('stick').firstElementChild.style.transform='translate('+x/mag*33+'px,'+z/mag*33+'px)'
    }
    on(root,'pointerdown',e=>{
      if(this.paused || this.ended) return
      const b=e.target.closest('button')
      if (b) {
        if(b.dataset.craft!=null) return this.craft(+b.dataset.craft)
        const key=b.dataset.action
        if (!key) return
        e.preventDefault()
        b.setPointerCapture(e.pointerId)
        pressed.set(e.pointerId,key)
        if(key==='fire') this.keys.add('KeyF')
        if(key==='use') this.keys.add('KeyE')
        if(key==='q' || key==='dash')this.one[key]=true
        this.input()
        return
      }
      if(!e.target.classList.contains('world')) return
      e.preventDefault()
      root.setPointerCapture(e.pointerId)
      if(e.button===2) return this.ping(this.stage.ground(e.clientX,e.clientY))
      if(e.pointerType==='touch') {
        if(e.clientX<innerWidth*.53 && !this.stick) {
          this.stick={x:e.clientX,y:e.clientY,id:e.pointerId}
          const stick=$('stick')
          stick.style.left=e.clientX+'px'
          stick.style.top=e.clientY+'px'
          stick.classList.add('drag')
          moveStick(e)
        } else {
          this.keys.add('KeyF')
          pressed.set(e.pointerId,'fire')
        }
      } else if(e.button===0) {
        this.mouse={x:e.clientX,y:e.clientY}
        this.shooting=true
      }
      this.input()
    })
    on(root,'pointermove',e=>{
      if(e.pointerId===this.stick?.id) moveStick(e)
      if(e.pointerType==='mouse' && (e.target.classList.contains('world')||this.shooting)) this.mouse={x:e.clientX,y:e.clientY}
    })
    const up=e=>{
      if (e.pointerId===this.stick?.id){
        this.stick=null
        this.analog={x:0,z:0}
        $('stick').removeAttribute('style')
        $('stick').firstElementChild.removeAttribute('style')
        $('stick').classList.remove('drag')
      }
      const type=pressed.get(e.pointerId)
      if (type==='fire')this.keys.delete('KeyF')
      if (type==='use')this.keys.delete('KeyE')
      if (e.pointerType==='mouse')this.shooting=false
      pressed.delete(e.pointerId)
      this.input()
    }
    on(window,'pointerup',up)
    on(window,'pointercancel',up)
  }

  craft(i) {
    const p=this.state?.players[this.me],c=this.role.crafts[i]
    if(!p || p.dead || !c)return
    if (p.upgrades[i]>=c.max) return toast('Улучшено до предела')
    if (p.resource<c.cost) return toast('Нужно ещё припасов · '+Math.ceil(c.cost-p.resource))
    this.one.craft=i+1
    this.input()
  }
  ping(pos){
    if(!pos || this.paused)return
    this.net.send({t:'mark',x:pos.x,z:pos.z})
  }
  mark(data) {
    this.ui.mark(data)
    this.audio.play('ping')
  }
  clearInput(){
    this.keys.clear()
    this.shooting=false
    this.analog={x:0,z:0}
    this.one={}
    this.input()
  }
  input() {
    if(!this.state || this.paused || this.ended)return
    const k=this.keys
    const x=this.analog.x+Number(k.has('KeyD')||k.has('ArrowRight'))-Number(k.has('KeyA')||k.has('ArrowLeft'))
    const z=this.analog.z+Number(k.has('KeyS')||k.has('ArrowDown'))-Number(k.has('KeyW')||k.has('ArrowUp'))
    let ax=0,az=0
    if (this.mouse && !k.has('KeyF') && (this.shooting || this.one.q)) {
      const point=this.stage.ground(this.mouse.x,this.mouse.y,1.15)
      if (point){
        const p=this.state.players[this.me]
        const d=distance(p,point)
        if(d>.2) {ax=(point.x-p.x)/d;az=(point.z-p.z)/d}
      }
    }
    this.net.send({t:'input',x,z,ax,az,fire:this.shooting||k.has('KeyF'),use:k.has('KeyE'),...this.one})
    this.one={}
  }

  notify(message) {
    text('notice',message)
    $('notice').classList.add('visible')
    this.visibleUntil=this.time+2.25
  }
  packet(s) {
    if (this.state && s.elapsed<this.state.elapsed) return
    this.state=s
    const p=s.players[this.me]
    for(const e of s.events){
      if(e.id<=this.lastEvent) continue
      this.lastEvent=e.id
      if (e.kind==='win')continue
      const mine=e.source===this.me || e.target===this.me
      if (e.text && (mine || ['bank','start','steal','checkpoint','return','boom','drop'].includes(e.kind))) this.notify(e.text)
      const d=distance(e,p)
      const intensity=mine?1:clamp(1-d/16)*.72
      if (intensity>0 || e.text && ['bank','start','steal','return','checkpoint'].includes(e.kind))
        this.audio.play(e.kind,clamp((e.x-p.x)/14,-1,1),intensity||.6)
      if (d<24 || p.dead) this.stage.trigger(e,s)
      if(e.kind==='hit' && e.target===this.me) this.flash=1
      if(e.kind==='hit' && d<8)this.combat=1
      this.ui.event(e)
    }
    if (!this.ended && s.phase==='end'){
      this.ended=true
      this.audio.play(s.winner===p.team?'win':'lose')
      this.onEnd(s)
    }
    this.hud(s,p)
  }

  hud(s,p) {
    const c=s.cart
    text('cartInfo','Броня '+Math.ceil(c.hp)+' / '+c.maxHp)
    text('stolen','Украдено '+s.stolen+' / 4')
    text('clock',clock(s.left))
    text('phase',s.phase==='prep'?'Старт через':'Осталось')
    text('hp',Math.ceil(p.hp)+' / '+p.maxHp)
    text('ore',Math.floor(p.resource))
    text('status',p.stun?'Оглушение':p.shield?'Щит':p.slow?'Замедление':p.carry?'Несёшь сундук':p.haste?'Ускорение':p.team==='elf'?'Добрые эльфы':'Злые гномы')
    fill('health',p.hp/p.maxHp)
    fill('armor',c.hp/c.maxHp)
    fill('route',(c.x-START)/(END-START))
    const gems=document.querySelectorAll('.gems i')
    for(let i=0;i<4;i++) gems[i].classList.toggle('scored',s.stolen>i)
    const armor=$('armor')
    armor.classList.toggle('shielded',c.shield>0)
    armor.classList.toggle('critical',c.hp<c.maxHp*.32)
    this.crafts.forEach((b,j)=>{
      const lvl=p.upgrades[j],recipe=this.role.crafts[j], max=lvl>=recipe.max
      b.querySelector('b').textContent=max?'MAX':(lvl?'II · ':'')+recipe.cost
      b.classList.toggle('poor',max || p.resource<recipe.cost)
      b.classList.toggle('max',max)
    })
    const timers=[p.attack,p.cd,p.dashCd,0]
    const durations=[this.role.period,this.role.cooldown,DASH_CD,1]
    const hint=interactHint(s,p)
    const active=!!hint && s.phase==='run' && !p.carry
    this.ability.forEach((b,j)=>{
      b.querySelector('.cool').style.height=clamp(timers[j]/durations[j])*100+'%'
      b.querySelector('b').textContent=timers[j]>.08 && j>0?Math.ceil(timers[j]):''
      b.classList.toggle('hot',j===3 && active)
      b.classList.toggle('blocked',j===3 && !active || j<2 && s.phase==='prep')
    })
    let help=''
    if (!p.dead) {
      if (s.phase==='prep') help=(contact?'': '1 / 2 / 3 · ')+hint
      else if (p.action)help=p.action+' · '+Math.round(100*p.progress)+'%'
      else if (active)help=(contact?'Зажми ключ':'Удерживай E')+' · '+hint
      else if (p.carry) help=hint
      else if (this.me<2 && distance(p,c)>7)help='Вернись к упряжке'
      else if (p.team==='dwarf' && distance(c,p)<6)help=c.shield?'Повозка под щитом':c.hp?(contact?'Атакуй повозку':'ЛКМ или F · разбей броню'):'Подойди к грузу'
      else if(s.elapsed<28 || distance(p,c)>14)help=described[p.team]
    }
    text('hint',help)
    $('hint').hidden=!help
    $('hint').classList.toggle('important',active || !!p.carry)
    $('death').hidden=!p.dead
    if(p.dead)text('death','Возрождение через '+Math.ceil(p.dead)+' с')
    if (!$('board').hidden && s.phase!=='end')this.board(true)
  }

  score(s){
    const {members}=this.net.roster
    const team=elf=>`<section><h3>${elf?'Добрые эльфы':'Злые гномы'}</h3>
      <div class="line head"><span>Герой</span><span>Бои</span><span>Очки</span></div>
      ${s.players.filter(p=>(p.id<5)===elf).sort((a,b)=>b.score-a.score).map(p=>{
        const human=members.find(m=>m.slot===p.id)
        return `<div class="line ${this.me===p.id?'myrow':''}"><span>${face(p.id)}<b>${human?.name||ROLES[p.id].name}<small>${human?ROLES[p.id].name:'Бот'}</small></b></span><span>${+p.kills} / ${+p.deaths}</span><span>${+p.score}</span></div>`
      }).join('')}</section>`
    return '<div class="score">'+team(true)+team(false)+'</div>'
  }

  board(open) {
    $('board').hidden=!open
    if(open && this.state) $('board').innerHTML=this.score(this.state)+'<p class="dim">Бои · победы над героями / гибели'+(this.net.mode==='solo'?'':' · '+(this.net.ping??0)+' мс · '+this.net.roster.code)+'</p>'
  }
  qualityLabel(){return ['Низкая','Средняя','Высокая'][this.level]}
  quality(){
    this.level=(this.level+1)%3
    this.stage.quality(this.level)
    try {localStorage.setItem('korovan.graphics',this.level)}catch{}
  }
  pause(on) {
    if (this.ended)return
    if (on)this.clearInput()
    this.paused=on
    this.net.send({t:'pause',on})
  }
  loop(now){
    const dt=clamp((now-this.last)/1000,.001,.1)
    this.last=now
    if (this.state && !(this.paused&&this.net.mode==='solo') && !this.ended) {
      this.time+=dt
      const s=this.state,p=s.players[this.me]
      this.stage.render(dt,this.time,s)
      this.ui.draw(dt,this.time,s)
      this.flash=Math.max(0,(this.flash||0)-dt*3)
      this.combat=Math.max(0,(this.combat||0)-dt*.6)
      $('hitflash').style.opacity=this.flash
      if (this.time>this.visibleUntil)$('notice').classList.remove('visible')
      if(!this.paused)this.audio.update({speed:p.dead?0:Math.hypot(p.vx,p.vz)/6,cart:clamp(s.cart.speed)*clamp(1-distance(p,s.cart)/14),combat:this.combat})
    }
    this.frame=requestAnimationFrame(t=>this.loop(t))
  }
  dispose(){
    this.ctrl.abort()
    cancelAnimationFrame(this.frame)
    clearInterval(this.pulse)
    this.stage.dispose()
  }
}
