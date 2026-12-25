const shapes = {
  battle:'<path d="M4 2 8 3l11 12-4 4L3 7 2 2zM13 20l7-7M17 17l5 5M20 2l-4 1-4 4 4 4 5-5 1-4zM4 13l7 7M9 16l-7 6M6 14l2-2"/>',
  users:'<circle cx="9" cy="7" r="4"/><path d="M2 20v-2c0-6 14-6 14 0v2H2ZM19 7v7m-3.5-3.5h7"/>',
  join:'<path d="M13 3h7v18h-7M2 12h13m-5-5 5 5-5 5"/>',
  help:'<path d="M12 6C8 3 4 3 2 4v15c3-1 6-1 10 1 4-2 7-2 10-1V4c-2-1-6-1-10 2v14M6 9l2 .3M6 13l2 .3M18 9l-2 .3M18 13l-2 .3"/>',
  pencil:'<path d="M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4M4 16l4 4"/>',
  sound:'<path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14"/>',
  muted:'<path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6m-6 0 6-6"/>',
  full:'<path d="M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5"/>',
  small:'<path d="M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5"/>',
  close:'<path d="M6 6l12 12M6 18 18 6"/>',
  back:'<path d="M10 5l-7 7 7 7M4 12h17"/>',
  arrow:'<path d="M14 5l7 7-7 7M20 12H3"/>',
  copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M5 16H4V4h12v1"/>',
  link:'<path d="M10 13a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2"/>',
  leaf:'<path d="M5 17Q0 5 21 3q1 20-14 16M2 22 16 9M11 13v-3m0 4h4"/>',
  axe:'<path d="m3 21 16-17m-7-1 9 8M9 7q2 8 8 10l5-6-10-9z"/>',
  crown:'<path d="M4 16 2 6l6 4 4-7 4 7 6-4-2 10H4Zm1 4h14"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  heart:'<path fill="currentColor" d="M12 20 3 11c-5-8 6-11 9-5 3-6 14-3 9 5z"/>',
  shield:'<path d="M12 2 3 6v5q0 6 9 11 9-5 9-11V6zM12 6v11"/>',
  chest:'<path d="M2 11V8q0-4 5-4h10q5 0 5 4v12H2zM2 11h8m4 0h8M6 5v14M18 5v14"/><path fill="currentColor" d="M10 10h4v4h-4z"/>',
  people:'<circle cx="10" cy="7" r="4"/><path d="M3 20v-2c0-6 14-6 14 0v2H3ZM17 4c4 0 4 6 0 6m2 4q3 1 3 6"/>',
  pin:'<path d="M5 10a7 7 0 1 1 14 0q0 4-7 12-7-8-7-12Z"/><circle cx="12" cy="10" r="2"/>',
  wheel:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 3v7m0 4v7M3 12h7m4 0h7M5.6 5.6l13 13m0-13-13 13"/>',
  horn:'<path d="M3 10q10-1 17-7v15q-7-6-17-5zM5 14l3 7h4l-3-7"/>',
  refresh:'<path d="M21 11A9 9 0 1 0 20 17M21 4v7h-7"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  gear:'<path d="m9 4 1-2h4l1 2 3 2 2-.3 2 3.5-1.5 2v2l1.5 2-2 3.5-2-.4-3 1.7-1 2h-4l-1-2-3-1.7-2 .4-2-3.5 1.5-2v-2L2 9l2-3.5 2 .5z"/><circle cx="12" cy="12" r="3"/>',
}
export const icon = (key, size=24) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${shapes[key]||''}</svg>`
export const face = i=>`<i class="face" style="--x:${i%5*25}%;--y:${i<5?0:100}%"></i>`
export const item = i=>`<i class="item" style="--x:${i%5*25}%;--y:${Math.floor(i/5)*25}%"></i>`
export const recipes = {'Подковы':10,'Кольчуга':11,'Амулет':12,'Заточка':13,'Сапоги':14,'Отмычки':15,'Обшивка':16,'Рессоры':17,'Шипы':18}
export const btn=(cmd,label,svg='',main=false)=>`<button data-do="${cmd}" class="plank ${main?'gold':''}"><span>${svg?icon(svg):''}${label}</span></button>`
export const roundBtn=(cmd,label,svg)=>`<button class="round" data-do="${cmd}" aria-label="${label}" title="${label}">${icon(svg,22)}</button>`
export const $=id=>document.getElementById(id)
let timer
export function toast(text) {
  const el=$('message')
  el.textContent=text
  el.classList.add('shown')
  clearTimeout(timer)
  timer=setTimeout(()=>el.classList.remove('shown'),3100)
}
export const clamp=(n,min=0,max=1)=>Math.min(max,Math.max(min,n))
export const clock=t=>Math.floor(Math.ceil(t)/60)+':'+String(Math.ceil(t)%60).padStart(2,'0')
export function openPanel(title,inner,style='') {
  const d=$('popup')
  d.className=style
  d.innerHTML=`<div class="panel">${roundBtn('cancel','Закрыть','close')}<h2>${title}</h2>${inner}</div>`
  if(!d.open)d.showModal()
}
export const helpContent=`
  <section class="rules">
    <article><h3>${icon('leaf')}Добрые эльфы</h3>
      <p>Доставьте повозку за 3 мин 30 с. Возница и Страж ведут её с двух сторон в радиусе 7 м. Вместе они едут быстрее. Возница смещает упряжку поперёк дороги.</p>
      <p>Кузнец тратит припасы на усиление повозки. Удерживайте <kbd>E</kbd> рядом с ней для ремонта или у выпавшего сундука для возврата.</p>
    </article>
    <article><h3>${icon('axe')}Злые гномы</h3>
      <p>Разбейте броню повозки ударами. Когда груз откроется, удерживайте <kbd>E</kbd> у повозки и отнесите сундук в любой красный лагерь. Там он засчитается сам.</p>
      <p>При гибели носильщика сундук падает. Подберите его клавишей <kbd>E</kbd>. Победа за вами, если унесёте 4 сундука из 7 или задержите караван до конца матча.</p>
    </article>
  </section>
  <div class="keys">
    <span><kbd>WASD</kbd> Движение</span><span><kbd>ЛКМ</kbd> Атака по прицелу</span><span><kbd>F</kbd> Автоприцел</span>
    <span><kbd>Q</kbd> Умение</span><span><kbd>Пробел</kbd> Рывок</span><span><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> Крафт</span>
    <span><kbd>ПКМ</kbd> Метка отряду</span><span><kbd>Tab</kbd> Счёт</span><span><kbd>Esc</kbd> Меню</span>
  </div>
  <p class="dim">Припасы копятся со временем и за помощь команде. У каждого улучшения два уровня. На телефоне веди героя левым пальцем, а правым удерживай кнопки действий.</p>`
