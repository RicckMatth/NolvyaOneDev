(()=>{
 'use strict';
 // This function also runs inside the isolated professional preview.
 function attach(doc,opts={}){
  const win=doc.defaultView,remote=!!opts.remote,id=opts.id;
  let enabled=opts.enabled!==false,selected=null,gesture=null,wheel=null,quietClick=false;
  const send=(type,data={})=>win.parent.postMessage({type:'nv-manip-'+type,id,...data},'*');
  const source=el=>remote?Number(el?.getAttribute('data-nv-pro-source')):null;
  const valid=el=>el&&el!==doc.body&&doc.body.contains(el)&&!['SCRIPT','STYLE','LINK','META','HTML','HEAD'].includes(el.tagName);
  const target=e=>{const el=e.target?.closest?.(remote?'[data-nv-pro-source]':'body *');return valid(el)?el:null};
  function select(el){
   if(selected===el)return;
   selected?.removeAttribute('data-nv-manip-selected');selected=el;
   if(el)el.setAttribute('data-nv-manip-selected','');
   if(remote){if(el)send('select',{from:source(el)})}
   else opts.onSelect?.(el);
  }
  function before(el){if(!remote)opts.onBefore?.(el)}
  function commit(el,keys){
   const values={};for(const k of keys)values[k]=el.style.getPropertyValue(k);
   if(remote)send('commit',{from:source(el),values});else opts.onCommit?.(el);
  }
  function finishWheel(){if(!wheel)return;clearTimeout(wheel.timer);const w=wheel;wheel=null;if(w.applied)commit(w.el,w.keys)}
  function cancelGesture(){
   if(!gesture)return;const g=gesture;gesture=null;
   doc.documentElement.removeAttribute('data-nv-manip-dragging');
   if(g.moved)g.el.style.cssText=g.original;
  }
  function remove(){
   finishWheel();if(!enabled||!valid(selected))return false;
   const el=selected;
   if(remote)send('delete',{from:source(el)});
   else opts.onDelete?.(el);
   select(null);return true;
  }
  function setEnabled(on){finishWheel();cancelGesture();enabled=!!on;doc.documentElement.toggleAttribute('data-nv-manip-mode',enabled);if(!enabled)select(null)}
  function color(key,value){
   if(!enabled||!valid(selected)||!['color','background-color','border-color'].includes(key)||!win.CSS.supports(key,value))return false;
   finishWheel();before(selected);selected.style.setProperty(key,value);commit(selected,[key]);return true;
  }
  const handlers=[];
  function listen(obj,type,fn,options=true){obj.addEventListener(type,fn,options);handlers.push(()=>obj.removeEventListener(type,fn,options))}
  listen(doc,'pointerdown',e=>{
   if(!enabled||e.button!==0||e.isPrimary===false)return;
   const el=target(e);if(!el)return;
   // Keep native text/image dragging from taking over the editor.
   e.preventDefault();win.focus();finishWheel();select(el);
   // Ordinary clicks select. Moving requires Ctrl throughout the gesture.
   if(!e.ctrlKey)return;
   gesture={el,x:e.clientX,y:e.clientY,pointer:e.pointerId,original:el.style.cssText,moved:false,keys:[]};
   doc.documentElement.setAttribute('data-nv-manip-dragging','');
   try{e.target.setPointerCapture(e.pointerId)}catch{}
  });
  listen(doc,'pointermove',e=>{
   const g=gesture;if(!enabled||!g||g.pointer!==e.pointerId)return;
   if(!e.ctrlKey){endGesture();return}
   const dx=Math.round(e.clientX-g.x),dy=Math.round(e.clientY-g.y);
   if(!g.moved&&Math.hypot(dx,dy)<4)return;
   if(!g.moved){
    before(g.el);g.moved=true;
    const cs=win.getComputedStyle(g.el),rect=g.el.getBoundingClientRect(),pos=cs.position;
    g.left=Number.parseFloat(cs.left);g.top=Number.parseFloat(cs.top);
    if(!Number.isFinite(g.left))g.left=pos==='fixed'?rect.left:pos==='absolute'?g.el.offsetLeft:0;
    if(!Number.isFinite(g.top))g.top=pos==='fixed'?rect.top:pos==='absolute'?g.el.offsetTop:0;
    if(pos==='static'||pos==='sticky')g.el.style.position='relative';
    g.keys=['position','left','top','right','bottom'];
   }
   e.preventDefault();g.el.style.right='auto';g.el.style.bottom='auto';
   g.el.style.left=(g.left+dx)+'px';g.el.style.top=(g.top+dy)+'px';
  },{capture:true,passive:false});
  function endGesture(){
   if(!gesture)return;
   const g=gesture;gesture=null;
   doc.documentElement.removeAttribute('data-nv-manip-dragging');
   if(g.moved){quietClick=true;commit(g.el,g.keys);setTimeout(()=>quietClick=false,100)}
  }
  listen(doc,'pointerup',e=>{
   if(!gesture||gesture.pointer!==e.pointerId)return;
   endGesture();
  });
  listen(doc,'keyup',e=>{if(e.key==='Control'){endGesture();finishWheel()}});
  listen(win,'blur',()=>{endGesture();finishWheel()});
  listen(doc,'pointercancel',cancelGesture);
  listen(doc,'dragstart',e=>{if(enabled&&gesture)e.preventDefault()});
  listen(doc,'click',e=>{
   if(quietClick){e.preventDefault();e.stopImmediatePropagation();quietClick=false;return}
   if(remote&&enabled&&target(e)){e.preventDefault();e.stopImmediatePropagation()}
  },true);
  listen(doc,'wheel',e=>{
   if(!enabled||!e.ctrlKey||e.metaKey||gesture?.moved||!valid(selected)||!selected.contains(e.target))return;
   const delta=e.deltaY*(e.deltaMode===1?40/3:e.deltaMode===2?win.innerHeight:1);
   if(!delta)return;e.preventDefault();
   if(wheel&&wheel.el!==selected)finishWheel();
   if(!wheel){
    const rect=selected.getBoundingClientRect();
    wheel={el:selected,w:Math.round(selected.offsetWidth||rect.width),h:Math.round(selected.offsetHeight||rect.height),acc:0,keys:['width','height','box-sizing'],timer:null,applied:false};
   }
   wheel.acc+=-delta;
   const steps=Math.trunc(wheel.acc/40);
   if(steps){
    if(!wheel.applied){
     before(selected);wheel.applied=true;
     if(win.getComputedStyle(selected).display==='inline'){selected.style.display='inline-block';wheel.keys.push('display')}
     selected.style.boxSizing='border-box';
    }
    const change=Math.sign(steps);wheel.acc-=steps*40;
    wheel.w=Math.max(1,wheel.w+change);wheel.h=Math.max(1,wheel.h+change);
    wheel.el.style.width=wheel.w+'px';wheel.el.style.height=wheel.h+'px';
   }
   clearTimeout(wheel.timer);wheel.timer=setTimeout(finishWheel,200);
  },{capture:true,passive:false});
  listen(doc,'keydown',e=>{
   if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.isComposing&&!e.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])')){
    const key=e.key.toLowerCase(),operation=key==='z'?(e.shiftKey?'redo':'undo'):key==='y'&&!e.shiftKey?'redo':null;
    if(operation&&(remote||typeof opts[operation==='undo'?'onUndo':'onRedo']==='function')){
     finishWheel();
     const handled=remote?(send(operation),true):opts[operation==='undo'?'onUndo':'onRedo']();
     if(handled){e.preventDefault();e.stopImmediatePropagation()}
     return
    }
   }
   if(!enabled||e.key!=='Delete'||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))return;
   if(remove()){e.preventDefault();e.stopImmediatePropagation()}
  });
  if(remote)listen(win,'message',e=>{
   if(e.source!==win.parent||e.data?.id!==id)return;
   if(e.data.type==='nv-manip-mode')setEnabled(!!e.data.enabled);
   if(e.data.type==='nv-manip-color')color(e.data.key,e.data.value);
   if(e.data.type==='nv-manip-delete')remove();
   if(e.data.type==='nv-manip-select'&&Number.isSafeInteger(e.data.from)){
    const el=doc.querySelector('[data-nv-pro-source="'+e.data.from+'"]');if(valid(el))select(el);
   }
  });
  const style=doc.createElement('style');
  style.textContent='[data-nv-manip-selected]{outline:2px solid #16a085!important;outline-offset:2px!important}html[data-nv-manip-dragging] body *{user-select:none}';
  doc.head.append(style);
  doc.documentElement.toggleAttribute('data-nv-manip-mode',enabled);
  return {setEnabled,color,remove,select,destroy(){finishWheel();cancelGesture();select(null);handlers.forEach(f=>f());style.remove()}};
 }
 function install(doc,id,enabled){
  const script=doc.createElement('script');
  script.textContent='('+attach.toString()+')(document,'+JSON.stringify({remote:true,id,enabled}).replace(/</g,'\\u003c')+');';
  doc.head.prepend(script);
 }
 function colorControl(onChange,label='Cor personalizada',live=true){
  const box=document.createElement('div');box.className='nv-color-control';
  const picker=document.createElement('input');picker.type='color';picker.setAttribute('aria-label',label);
  const hex=document.createElement('input');hex.type='text';hex.placeholder='#RRGGBB';hex.maxLength=9;hex.setAttribute('aria-label',label+' em hexadecimal');
  const apply=document.createElement('button');apply.type='button';apply.textContent='Aplicar cor';
  const set=value=>{if(/^#[\da-f]{6}$/i.test(value)){picker.value=value;hex.value=value}};
  const submit=()=>{const value=hex.value.trim();if(!/^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(value)){hex.setCustomValidity('Informe uma cor hexadecimal válida.');hex.reportValidity();return}hex.setCustomValidity('');onChange(value)};
  picker.oninput=()=>{hex.value=picker.value;hex.setCustomValidity('');if(live)onChange(picker.value)};
  if(!live)picker.onchange=()=>{hex.value=picker.value;submit()};
  hex.oninput=()=>hex.setCustomValidity('');
  hex.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();submit()}};
  apply.onclick=submit;box.append(picker,hex,apply);return {box,set}
 }
 window.NolvyaManip={attach,install,colorControl};
})();
