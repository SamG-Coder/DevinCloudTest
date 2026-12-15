import {views} from './views.js'

export function navigation({back,visit,toggleWalk,cycleLight,stick}){
  const nav=document.querySelector('nav')
  const places=document.querySelector('#places')
  const menu=document.querySelector('#destinations')
  const previous=document.querySelector('#back')
  const walk=document.querySelector('#walk')
  const light=document.querySelector('#light')
  const help=document.querySelector('#help')
  const pad=document.querySelector('#stick')
  const touch=matchMedia('(any-pointer: coarse)').matches || navigator.maxTouchPoints>0
  let timer
  document.addEventListener('pointerlockchange',()=>{
    if(document.pointerLockElement)help.textContent='WASD to move · Mouse to look · Esc to exit'
  })
  function close(){
    if(menu.hidden)return false
    menu.hidden=true
    places.setAttribute('aria-expanded','false')
    places.focus({preventScroll:true})
    return true
  }
  views.forEach(([name],i)=>{
    const item=document.createElement('button')
    item.textContent=name
    item.onclick=()=>visit(i)
    menu.append(item)
  })
  places.onclick=()=>{
    if(close())return
    help.hidden=true
    menu.hidden=false
    places.setAttribute('aria-expanded','true')
    menu.querySelector('[aria-current=true]').focus()
  }
  menu.onkeydown=event=>{
    if(!['ArrowDown','ArrowUp'].includes(event.key))return
    event.preventDefault()
    const index=Array.from(menu.children).indexOf(document.activeElement)
    const delta=event.key==='ArrowDown'?1:-1
    menu.children[(index+delta+views.length)%views.length].focus()
  }
  previous.onclick=back
  walk.onclick=toggleWalk
  light.onclick=cycleLight
  function drag(event){
    if(!pad.hasPointerCapture(event.pointerId))return
    const rect=pad.getBoundingClientRect()
    stick.set(event.clientX-rect.x-rect.width/2,event.clientY-rect.y-rect.height/2)
    stick.divideScalar(30).clampLength(0,1)
    pad.firstElementChild.style.transform='translate('+stick.x*28+'px,'+stick.y*28+'px)'
  }
  pad.onpointerdown=event=>{
    pad.setPointerCapture(event.pointerId)
    drag(event)
  }
  pad.onpointermove=drag
  pad.onlostpointercapture=()=>{
    stick.set(0,0)
    pad.firstElementChild.style.transform=''
  }
  return {
    close,
    show(){
      document.querySelector('#loading').hidden=true
      nav.hidden=false
    },
    update(view,mood,walking,canGoBack){
      close()
      previous.disabled=!canGoBack
      places.querySelector('span').textContent=views[view][0]
      Array.from(menu.children).forEach((item,i)=>item.setAttribute('aria-current',String(view===i)))
      light.title=['Day · Switch to dusk','Dusk · Switch to night','Night · Switch to day'][mood]
      light.setAttribute('aria-label',light.title)
      Array.from(light.children).forEach((icon,i)=>icon.style.display=i===mood?'':'none')
      if(walking && walk.getAttribute('aria-pressed')==='false'){
        help.textContent=touch?'Move with the stick · Drag to look':'WASD to move · Drag to look · Esc to exit'
        help.hidden=false
        clearTimeout(timer)
        timer=setTimeout(()=>{help.hidden=true},4800)
      }
      if(!walking)help.hidden=true
      walk.setAttribute('aria-pressed',String(walking))
      walk.querySelector('span').textContent=walking?'Exit':'Walk'
      pad.hidden=!walking || !touch
    }
  }
}
