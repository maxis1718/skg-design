(() => {
'use strict';
const shortV=n=>String(n).replace(/^(方案|格局|Scheme|Layout)\s*/i,'');
const projectSource=JSON.parse(document.getElementById('project-data').textContent);
const I18N=(()=>{try{return JSON.parse(document.getElementById('i18n-data').textContent);}catch{return {en:{}};}})();
const langParam=()=>{const v=(new URLSearchParams(location.search).get('lang')||'').toLowerCase();return v==='en'?'en':'zh';};
let LANG=langParam();
// t(): exact-string dictionary lookup (zh source → en). Missing keys fall back to the Chinese source.
const t=s=>LANG==='en'&&typeof s==='string'?(I18N.en[s]??s):s;
const tf=(s,v={})=>t(s).replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');
const CJK=/[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]/;
const localize=x=>typeof x==='string'?(CJK.test(x)?t(x):x):Array.isArray(x)?x.map(localize):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,localize(v)])):x;
// Whole-home layout (R30, swapped R34): internal 'layout-b' = 格局 A (guest NE, study south; default), 'layout-a' = 格局 B (base rooms: study NE / guest south). URL ?layout=a|b.
const LAYOUT_KEYS={a:'layout-b'};
let layoutId=LAYOUT_KEYS.a; // R43: layout B removed
function withLayout(p){
  const spec=(p.layouts||[]).find(l=>l.id===layoutId);
  if(spec?.rooms)p.rooms=p.rooms.map(r=>spec.rooms[r.id]?{...r,...spec.rooms[r.id]}:r);
  p.objects=p.objects.filter(o=>!o.onlyLayout||o.onlyLayout.includes(layoutId));
  if(spec&&spec.id!=='layout-a'&&p.roomVersions)p.roomVersions={...p.roomVersions,guest:spec.guestVersions||[]};
  return p;
}
let project=withLayout(localize(projectSource));
if(project.todos)project.todos=project.todos.filter(x=>!x.hidden); // R164: hidden todos (owner: not now)
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const NS='http://www.w3.org/2000/svg';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:1});
let elevView={},elevState='closed',booting=true,elevScheme=new URLSearchParams(location.search).get('scheme')||'';
let roomId='floor', objectId=null, showDims=true;
// Smart-home tab (#smart): not a room — whole-home plan with the ⚡ layer filtered to project.smart.categories[].kinds. smartCat = opened category, smartHover = hovered header.
const SMART='smart',isHome=id=>id==='floor'||id===SMART;
let smartCat=null,smartHover=null;
// ⚡ power layer (?power=1) and 📶 Wi-Fi/network layer (?net=1, R144): both off by default, independent; they share #power-layer and the point inspector. powerId = selected point.
let showPower=new URLSearchParams(location.search).get('power')==='1', showNet=new URLSearchParams(location.search).get('net')==='1', powerId=null;
// Kitchen (R134): single layout kitchen-window-sink (former scheme A); scheme B (tower-left) and the original view are gone, the toolbar hides (<2 versions) and any old ?kitchen= value falls back to it (and is dropped from the URL).
const KITCHEN_KEYS={a:'kitchen-window-sink'},KITCHEN_ORDER=Object.values(KITCHEN_KEYS);
let selectedVersions={kitchen:KITCHEN_KEYS.a};
// Guest room (R122): single scheme guest-a; the scheme toolbar hides (<2 versions) and any old ?guest= value falls back to it.
const GUEST_KEYS={a:'guest-a'};
selectedVersions.guest=GUEST_KEYS.a;
// Master-bedroom schemes (R139): A = master-a (default: no co-sleeper, bed 15 further from the balcony, twin sockets both sides @70), B = master-b (bed on the curtain line + co-sleeper, pre-R139 layout). ?master=a|b. Versions may carry objectOverrides / pointOverrides; objects / points tagged onlyMaster [layout] show only in that scheme.
const MASTER_KEYS={a:'master-a'};
selectedVersions.master=MASTER_KEYS[(new URLSearchParams(location.search).get('master')||'').toLowerCase()]||MASTER_KEYS.a;
// TV console (R149): decided three bays 220 = console-3 (base data + elevations['tv-console']); the four-bay 230 scheme deleted. No selector; any old ?console= value is dropped from the URL.
// Kid room schemes: A = kid-a (3-step extendable bed 90.5 × 145/175/205), B = kid-b (extendable cloud bed 130 × 132/212). Stages may carry objectOverrides. ?kid=a|b. Plan geometry toggles via [data-kid-plan].
const KID_KEYS={a:'kid-a',b:'kid-b',c:'kid-c'};
selectedVersions.kid=KID_KEYS[(new URLSearchParams(location.search).get('kid')||'').toLowerCase()]||KID_KEYS.a;selectedVersions.kidStage=new URLSearchParams(location.search).get('kidstage')||'';
// Study schemes: A = one desk 73 × 60, B = two 73 × 60 side by side, C = one 160 × 70 for two. ?study=b. Plan geometry toggles via [data-study-plan].
const STUDY_KEYS={a:'study-a',b:'study-b',c:'study-c'};
selectedVersions.study=STUDY_KEYS[(new URLSearchParams(location.search).get('study')||'').toLowerCase()]||STUDY_KEYS.a;
const LIVING_KEYS={a:'console-3'};
selectedVersions.living=LIVING_KEYS.a;
const room=id=>project.rooms.find(r=>r.id===id), baseObject=id=>project.objects.find(o=>o.id===id);
function kitchenVersions(){const rank=v=>{const i=KITCHEN_ORDER.indexOf(v.id);return i<0?99:i;};return [...(project.roomVersions?.kitchen||[])].sort((a,b)=>rank(a)-rank(b));}
function layoutSpec(){return (project.layouts||[]).find(l=>l.id===layoutId);}
function guestVersions(){return project.roomVersions?.guest||[];}
function masterVersions(){return project.roomVersions?.master||[];}
function masterVersion(){const vs=masterVersions();return vs.find(v=>v.id===selectedVersions.master)||vs[0];}
function studyVersions(){return project.roomVersions?.study||[];}
function studyVersion(){const vs=studyVersions();return vs.find(v=>v.id===selectedVersions.study)||vs[0];}
function kidVersions(){return project.roomVersions?.kid||[];}
function kidVersion(){const vs=kidVersions();return vs.find(v=>v.id===selectedVersions.kid)||vs[0];}
function kidStage(){const ss=kidVersion()?.stages||[];return ss.find(x=>x.id===selectedVersions.kidStage)||ss[0];}
function livingVersions(){return project.roomVersions?.living||[];}
function livingVersion(){const vs=livingVersions();return vs.find(v=>v.id===selectedVersions.living)||vs[0];}
function guestVersion(){const vs=guestVersions();return vs.find(v=>v.id===selectedVersions.guest)||vs[0];}
function kitchenVersion(){const vs=kitchenVersions();return vs.find(v=>v.id===selectedVersions.kitchen)||vs.find(v=>v.id===KITCHEN_KEYS.a)||vs[0];}
function syncLangLinks(){$$('[data-lang]').forEach(a=>{const u=new URL(location.href);u.searchParams.set('lang',a.dataset.lang);a.href=u.pathname+u.search+u.hash;});}
function syncKitchenURL(){const u=new URL(location.href);const dead=['kitchen','console',...[['master',MASTER_KEYS],['kid',KID_KEYS],['study',STUDY_KEYS],['layout',LAYOUT_KEYS],['guest',GUEST_KEYS]].filter(([,K])=>Object.keys(K).length<2).map(([k])=>k),...(u.searchParams.get('lang')==='zh'?['lang']:[])];if(dead.some(k=>u.searchParams.has(k))){dead.forEach(k=>u.searchParams.delete(k));history.replaceState(null,'',u.pathname+u.search+u.hash);}syncLangLinks();}
function object(id){const o=baseObject(id);if(!o)return;const patch=o.room_id==='kitchen'?kitchenVersion()?.objectOverrides?.[id]:o.room_id==='master'?masterVersion()?.objectOverrides?.[id]:o.room_id==='study'?studyVersion()?.objectOverrides?.[id]:o.room_id==='kid'?(kidVersion()?.objectOverrides?.[id]||kidStage()?.objectOverrides?.[id])&&{...kidVersion()?.objectOverrides?.[id],...kidStage()?.objectOverrides?.[id]}:o.room_id==='living'?livingVersion()?.objectOverrides?.[id]:null;return patch?{...o,...patch,dimensions:patch.dimensions?{...o.dimensions,...patch.dimensions}:o.dimensions}:o;}
function visibleObjects(){return project.objects.filter(o=>(!o.onlyLayouts||o.onlyLayouts.includes(kitchenVersion()?.layout))&&(!o.onlyGuest||o.onlyGuest.includes(guestVersion()?.layout))&&(!o.onlyMaster||o.onlyMaster.includes(masterVersion()?.layout))).map(o=>object(o.id));}
const actual=o=>o.actual||{};
const dimension=d=>num(d.cm);
const size=o=>`${dimension(o.dimensions.w)} × ${dimension(o.dimensions.d)}`;
const roomSize=r=>{const p=r.parts[0];return `${num(p.horizontal_cm)} × ${num(p.vertical_cm)}`;};
const labelPositions={living:[490,249],kitchen:[514,318],helper:[442,320],master:[206,212],kid:[318,196],study:[378,196],guest:[309,312],'master-balcony':[240,150],'living-balcony':[470,160],bath1:[237,315],bath2:[380,284]};
const originalSources={new:'/*__SOURCE_NEW__*/',original:'/*__SOURCE_OLD__*/'};
function svgEl(tag,attrs={},text){const el=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))el.setAttribute(k,v);if(text!=null)el.textContent=text;return el;}
// A layout-specific entry 'objectId@layout' wins over the plain 'objectId' entry (kitchen has a single layout since R134).
// Living objects follow the TV-console scheme: 'objectId@console-x' (also through an alias such as living-tv → tv-console).
const pickElev=(all,id)=>all[id+'@'+kitchenVersion()?.layout]||all[id+'@'+livingVersion()?.layout]||all[id];
function elevationFor(id){
 const all=project.elevations||{};let e=pickElev(all,id);if(!e||e.shared||!window.SKGElevation)return null;
 if(e.alias){const{alias,...own}=e;e={...pickElev(all,alias),...own};}
 if(e.onlyLayouts&&!e.onlyLayouts.includes(kitchenVersion()?.layout))return null;
 if(e.include){const s=all[e.include];e={...e,schemes:e.schemes||s?.schemes,units:{...(s?.units||{}),...(e.units||{})},views:e.views.map(v=>typeof v==='string'?s?.views.find(x=>x.id===v):v).filter(Boolean)};}
 // e.schemes [{id,name,note,units{ref:unit},spec{zone:row}}]: A/B toggle that swaps a few units (first = default, ?scheme=b shares it).
 if(e.schemes){const sc=e.schemes.find(x=>x.id===elevScheme)||e.schemes[0];e={...e,scheme:sc,units:{...e.units,...(sc.units||{})},spec:(e.spec||[]).map(r=>sc.spec?.[r.zone]||r)};}
 return e;
}
// Room-level elevation: guest follows its scheme; other rooms may carry `elevation` (wall view, e.g. helper-wall).
const elevId=()=>objectId||(roomId==='guest'?guestVersion()?.elevation:room(roomId)?.elevation||null);
function elevationBlock(){
 const eid=elevId(),e=eid&&elevationFor(eid);if(!e)return '';
 const view=e.views.find(v=>v.id===elevView[eid])||e.views[0],names=view.stateNames||{};
 const list=items=>`<ul>${items.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;
 // specFirst: zones of the focused unit lead the spec list (run elevations shared by several objects).
 // A view may carry its own spec rows + verdict (hob plan views comparing products); plan views have no door states.
 const rank=z=>{const i=(e.specFirst||[]).indexOf(z.zone);return i<0?1e3:i;},spec=view.spec||[...e.spec].sort((a,b)=>rank(a)-rank(b)),plan=view.kind==='plan-top';
 // R91: an object's elevation comes straight under the plan; its size/model sit at the top of the right column, the way back in the header.
 const showSch=!!e.schemes&&[...(view.units||[]).map(u=>u.ref),view.ref].some(r=>e.schemes.some(sc=>sc.units?.[r])),note=view.verdict||(showSch?e.scheme.note:'');
 const o=objectId&&object(objectId),r=o&&room(o.room_id),back=r?`<button type="button" class="elev-back" data-open-room="${esc(r.id)}">← ${esc(tf('回到{name}',{name:r.name}))}</button>`:'';
 return `<div class="elev-block" id="elevation"><div class="elev-head"><div>${back}<h3>${esc(e.title)}${o?catFor(o):''}</h3>${e.viewpoint?`<p class="elev-viewpoint">${esc(e.viewpoint)}</p>`:''}</div><div class="elev-controls">${showSch?`<div class="seg" role="group" aria-label="${t('方案')}">${e.schemes.map(sc=>`<button class="tool ${sc===e.scheme?'active':''}" data-elev-scheme="${esc(sc.id)}" aria-pressed="${sc===e.scheme}">${esc(sc.name)}</button>`).join('')}</div>`:''}${e.axes?e.axes.map((a,ai)=>(ai===e.axes.length-1&&ai>0?'<div class="elev-ctl-row">':'')+`<div class="seg" role="group" aria-label="${esc(a.name)}">${a.options.map(op=>{const on=view.axis?.[a.id]===op.id,v=e.views.find(x=>Object.entries({...view.axis,[a.id]:op.id}).every(([k,val])=>x.axis?.[k]===val));return v?`<button class="tool ${on?'active':''}" data-elev-view="${esc(v.id)}" aria-pressed="${on}">${esc(op.name)}</button>`:'';}).join('')}</div>`).join(''):`<div class="seg" role="group" aria-label="${t('立面視圖')}">${e.views.map(v=>`<button class="tool ${v.id===view.id?'active':''}" data-elev-view="${esc(v.id)}" aria-pressed="${v.id===view.id}">${esc(v.name)}</button>`).join('')}</div>`}${plan&&!view.stateNames?'':`<div class="seg" role="group" aria-label="${t('門片狀態')}">${e.states.map(st=>`<button class="tool ${st.id===elevState?'active':''}" data-elev-state="${esc(st.id)}" aria-pressed="${st.id===elevState}">${esc(names[st.id]||st.name)}</button>`).join('')}</div>`}${e.axes?.length>1?'</div>':''}</div></div><div class="elev-grid"><figure class="elev-figure">${window.SKGElevation.render(e,view.id,elevState,t)}${(plan?view.caption:e.ceiling_note)?`<figcaption>${esc(plan?view.caption:e.ceiling_note)}</figcaption>`:''}</figure><div class="elev-spec">${o?objInfo(o,e):''}${e.risks?.length?`<div class="elev-risk-callout" role="note"><h4 class="elev-risk-title">${t('需評估')}</h4><ul class="elev-risks">${e.risks.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}${note?`<p class="elev-verdict">${esc(note)}</p>`:''}<div class="detail-subhead"><h3>${view.spec?t('規格'):t('分區')}</h3></div>${spec.map(z=>`<div class="elev-row${(e.specFirst||[]).includes(z.zone)?' is-focus':''}"><div><b>${esc(z.zone)}</b><span>${esc(z.h)}</span></div><p>${withLinks(esc(z.note))}</p></div>`).join('')}${e.hardware?.length?`<h4>${t('五金與機電')}</h4>${list(e.hardware)}`:''}${e.rationale?.length?`<h4>${t('設計說明')}</h4>${list(e.rationale)}`:''}${e.open_questions?.length?`<h4>${t('待確認')}</h4><p class="elev-open">${e.open_questions.map(esc).join(t('、'))}</p>`:''}</div></div></div>`;
}
function bindElevation(){
 $$('#elevation [data-open-room]').forEach(b=>b.onclick=()=>selectRoom(b.dataset.openRoom));
 $$('[data-elev-view]').forEach(b=>b.onclick=()=>{elevView[elevId()]=b.dataset.elevView;refreshElevation();syncViewURL();});
 $$('[data-elev-state]').forEach(b=>b.onclick=()=>{elevState=b.dataset.elevState;refreshElevation();});
 $$('[data-elev-scheme]').forEach(b=>b.onclick=()=>{const e=elevationFor(elevId());elevScheme=b.dataset.elevScheme;const u=new URL(location.href);if(e?.schemes&&elevScheme!==e.schemes[0].id)u.searchParams.set('scheme',elevScheme);else u.searchParams.delete('scheme');history.replaceState(null,'',u.pathname+u.search+u.hash);syncLangLinks();refreshElevation();});
}
// ?view=<elevation view id> when a non-default view is picked, so the link shares that scheme.
function syncViewURL(){const id=elevId(),e=id&&elevationFor(id),v=id&&elevView[id],u=new URL(location.href);if(e&&v&&v!==e.views[0].id)u.searchParams.set('view',v);else u.searchParams.delete('view');history.replaceState(null,'',u.pathname+u.search+u.hash);syncLangLinks();}
function refreshElevation(){const el=$('#elevation');if(!el)return;el.outerHTML=elevationBlock();bindElevation();}
function buildTabs(){
  $('#tabs').innerHTML=[{id:'floor',name:t('全屋'),number:'00'},...(project.smart?[{id:SMART,name:project.smart.title}]:[]),...project.rooms].map(r=>`<button class="tab" role="tab" id="tab-${r.id}" aria-controls="main-panel" aria-selected="${r.id===roomId}" tabindex="${r.id===roomId?'0':'-1'}" data-room="${r.id}">${r.name}</button>`).join('');
  $$('#tabs button').forEach((btn,i,buttons)=>{btn.addEventListener('click',()=>selectRoom(btn.dataset.room));btn.addEventListener('keydown',e=>{let k=i;if(e.key==='ArrowRight')k=(i+1)%buttons.length;else if(e.key==='ArrowLeft')k=(i-1+buttons.length)%buttons.length;else if(e.key==='Home')k=0;else if(e.key==='End')k=buttons.length-1;else return;e.preventDefault();selectRoom(buttons[k].dataset.room);buttons[k].focus();});});
}
function buildPlan(){
  for(const r of project.rooms){
    const zone=svgEl('polygon',{points:r.polygon_pt.map(p=>p.join(',')).join(' '),'data-room':r.id,class:'room-zone'});
    zone.addEventListener('click',e=>{e.stopPropagation();selectRoom(r.id);});$('#room-zones').append(zone);
    const[x,y]=layoutSpec()?.labels?.[r.id]||labelPositions[r.id];const g=svgEl('g',{class:'room-label','data-label-room':r.id});
    g.append(svgEl('text',{x,y},r.name));
    g.append(svgEl('text',{x,y:y+4.8,class:'size'},roomSize(r)+' cm'));$('#room-labels').append(g);
  }
  const auxLabels=[['A/C',164,279],['A/C',385,340],['入口',563,394]];
  for(const[label,x,y]of auxLabels)$('#room-labels').append(svgEl('text',{x,y,class:'aux-label'},t(label)));
  for(const o of project.objects){
    const[x0,y0,x1,y1]=o.bounds_pt, attrs={x:x0,y:y0,width:x1-x0,height:y1-y0,rx:o.rx_pt??.8,'data-object':o.id};
    $('#object-fills').append(svgEl('rect',{...attrs,class:'object-fill'}));
    const hit=svgEl('rect',{...attrs,class:'object-hit','aria-label':`${o.name}${t('，')}${size(o)} cm`});
    // No native <title> here: the single custom hover label below replaces it (aria-label keeps the accessible name).
    hit.addEventListener('pointerenter',e=>showTip(e,object(o.id)));hit.addEventListener('pointermove',positionTip);hit.addEventListener('pointerleave',hideTip);
    hit.addEventListener('click',e=>{e.stopPropagation();selectObject(o.id);hideTip();});$('#object-hits').append(hit);
  }
  buildPower();buildLight();
}
// ⚡ layer: points sit on fixed plan geometry (pt); room membership is computed from the current room polygons, so layout swaps need no data change.
const POWER_KINDS={socket:'插座','ceiling-power':'天花電源',camera:'攝影機',ap:'Wi-Fi AP',data:'網路孔',hub:'路由器',scene:'場景按鈕'};
const powerPoints=()=>(project.electrical?.points||[]).filter(p=>(!p.onlyLayout||p.onlyLayout.includes(layoutId))&&(!p.onlyKitchen||p.onlyKitchen.includes(kitchenVersion()?.layout))&&(!p.onlyGuest||p.onlyGuest.includes(guestVersion()?.layout))&&(!p.onlyMaster||p.onlyMaster.includes(masterVersion()?.layout))).map(p=>{const o={...masterVersion()?.pointOverrides?.[p.id],...livingVersion()?.pointOverrides?.[p.id]};return Object.keys(o).length?{...p,...o}:p;});
const powerPoint=id=>powerPoints().find(p=>p.id===id);
const smartKinds=(all=false)=>{const cs=project.smart?.categories||[],pick=all?null:smartHover||smartCat,sel=pick?cs.filter(c=>c.id===pick):cs;return new Set(sel.flatMap(c=>c.kinds||[]));};
const powerOn=()=>showPower||showNet||(roomId===SMART&&!!project.smart);
// R144: network kinds (APs, data points, network gear, cameras, Cat6 runs) live on 📶; everything else (sockets, ceiling power, scene button) on ⚡.
const NET_KINDS=new Set(['ap','data','hub','camera','run']),isNetKind=k=>NET_KINDS.has(k),layerOf=k=>isNetKind(k)?'net':'power';
const kindOn=k=>(roomId===SMART&&!!project.smart)||(isNetKind(k)?showNet:showPower);
const powerMount=p=>p.mount==='ceiling'?t('天花'):p.mount==null?t('現有'):tf('離地 {h} cm',{h:p.mount});
// R146: data points may carry existing (developer-installed) → dashed plate + legend chip 現有網路孔.
// R129: sockets carry gang (outlets per plate: 1 single / 2 twin) and plates (count, default 1); existing = developer-installed.
// Socket glyph: gang count (1/2) inside the ring; ×n beside it when n plates sit side by side.
const socketBadge=p=>p.kind!=='socket'?'':(p.plates||1)>1?`×${p.plates}`:'';
const socketType=p=>{const g=t((p.gang||1)>1?'雙孔':'單孔');return (p.plates||1)>1?`${g} × ${p.plates}`:g;};
function inPoly(x,y,poly){let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const[xi,yi]=poly[i],[xj,yj]=poly[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c;}return c;}
const powerRoom=p=>project.rooms.find(r=>inPoly(p.x,p.y,r.polygon_pt))?.id||p.room||null;
function powerGlyph(p){
  const g=svgEl('g',{class:'power-mark','data-power':p.id,'data-kind':p.kind,'data-layer':layerOf(p.kind),transform:`translate(${p.x} ${p.y})`,tabindex:'0',role:'button','aria-label':`${p.name}${t('，')}${p.place}`});
  const O='#d9731c',B='#2f68a6',C='#24443b',V='#6a4f97';
  // p.hidden: inside a cabinet / curtain pocket, not visible → dashed ring; p.tone==='curtain': curtain-motor socket → blue.
  // p.usb: to be swapped for a USB (Type-C) socket → drawn green; p.tone==='curtain' → blue.
  if(p.kind==='socket'){const SC=p.usb?'#2f9e57':p.tone==='curtain'?B:O;g.append(svgEl('circle',{r:2.6,fill:'#fff',stroke:SC,'stroke-width':.75,...(p.existing||p.hidden?{'stroke-dasharray':'.9 .55'}:{})}),svgEl('text',{class:'pm-num',x:0,y:1.15,fill:SC},String(p.gang||1)));const b=socketBadge(p);if(b)g.append(svgEl('text',{class:'pm-gang',x:2.1,y:-1.7},b));}
  else if(p.kind==='ceiling-power'){g.append(svgEl('circle',{r:2.2,fill:O}),svgEl('circle',{r:.75,fill:'#fff'}));}
  else if(p.kind==='camera'){g.append(svgEl('circle',{r:2.8,fill:C}),svgEl('circle',{r:1.15,fill:'#fff'}),svgEl('circle',{r:.5,fill:C}));}
  else if(p.kind==='ap'){g.append(svgEl('circle',{r:4.4,fill:'#fff',stroke:B,'stroke-width':.95}),svgEl('circle',{r:2,fill:'none',stroke:B,'stroke-width':.65}),svgEl('circle',{r:.75,fill:B}));}// R144: AP ≈ 1.33× the other marks
  else if(p.kind==='data'){g.append(svgEl('rect',{x:-2.3,y:-2.3,width:4.6,height:4.6,rx:.5,fill:'#fff',stroke:B,'stroke-width':.65,...(p.existing?{'stroke-dasharray':'.9 .55'}:{})}),svgEl('rect',{x:-1.1,y:-.7,width:2.2,height:1.5,fill:B}));}
  else if(p.kind==='scene'){g.append(svgEl('rect',{x:-2.4,y:-2.4,width:4.8,height:4.8,rx:.6,fill:V}),svgEl('path',{d:'M-.95 -.75A1.3 1.3 0 1 0 .95 -.75M0 -1.5V0',fill:'none',stroke:'#fff','stroke-width':.45,'stroke-linecap':'round'}));}
  else if(p.kind==='hub'){g.append(svgEl('rect',{x:-3.3,y:-2.3,width:6.6,height:4.6,rx:.7,fill:B}),svgEl('path',{d:'M-1.8 0h.01M0 0h.01M1.8 0h.01',stroke:'#fff','stroke-width':.9,'stroke-linecap':'round'}));}
  g.append(svgEl('circle',{class:'pm-ring',r:p.kind==='ap'?5.9:4.1}),svgEl('circle',{class:'pm-hit',r:p.kind==='ap'?6:5}));
  g.addEventListener('pointerenter',e=>showTip(e,{name:p.name,code:p.code}));g.addEventListener('pointermove',positionTip);g.addEventListener('pointerleave',hideTip);
  g.addEventListener('click',e=>{e.stopPropagation();hideTip();selectPower(p.id);});
  g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectPower(p.id);}});
  return g;
}
function buildPower(){
  const layer=$('#power-layer');if(!layer)return;layer.replaceChildren();const el=project.electrical;if(!el)return;
  const under=svgEl('g',{class:'power-under'});
  const pts=powerPoints().filter(p=>p.kind!=='data'); // R154: data outlets are pre-laid; not drawn (owner)
  for(const p of pts){
    // R153: AP glow removed (owner).
    // R147: camera cone = aim° (0 = plan right, clockwise), fov° (horizontal, default 90), reach cm (default 46 pt); clipped to `clip` [[x,y]…] pt or the polygon of room `room` so it stops at the walls.
    if(p.kind==='camera'&&p.aim!=null){const R=16,fov=p.fov||90,h=fov/2*Math.PI/180,a=p.aim*Math.PI/180,pt=k=>`${(p.x+R*Math.cos(k)).toFixed(2)} ${(p.y+R*Math.sin(k)).toFixed(2)}`;
      const poly=p.clip||project.rooms.find(r=>r.id===p.room)?.polygon_pt,attrs={'data-kind':'camera','data-layer':'net',class:'cam-cone',d:`M${p.x} ${p.y}L${pt(a-h)}A${R.toFixed(2)} ${R.toFixed(2)} 0 ${fov>180?1:0} 1 ${pt(a+h)}Z`};
      if(poly){const cid=`cam-clip-${p.id}`,cp=svgEl('clipPath',{id:cid});cp.append(svgEl('polygon',{points:poly.map(q=>q.join(',')).join(' ')}));under.append(cp);attrs['clip-path']=`url(#${cid})`;}
      under.append(svgEl('path',attrs));}
  }
  // R142: runs may carry id (runOverrides key, else `to`), tag (cable label) and tags [[x,y,rot°?],…] = where the label is drawn (both ends).
  const tags=svgEl('g',{class:'run-tags'});
  for(const r of el.runs||[]){under.append(svgEl('polyline',{'data-kind':'run','data-layer':'net',class:'power-run',points:(livingVersion()?.runOverrides?.[r.id||r.to]||r.path).map(q=>q.join(',')).join(' ')}));
    for(const[x,y,rot]of r.tag?r.tags||[]:[])tags.append(svgEl('text',{'data-kind':'run','data-layer':'net',class:'run-tag',x,y,...(rot?{transform:`rotate(${rot} ${x} ${y})`}:{})},r.tag));}
  under.append(tags);
  // R144: points may carry labels [{text, off:[dx,dy] pt from the mark, anchor?}] = small equipment names drawn beside the mark on its layer (data box router / PoE switch, console switch).
  for(const p of pts)for(const l of p.labels||[])under.append(svgEl('text',{'data-kind':p.kind,'data-layer':layerOf(p.kind),class:'pm-label',x:p.x+l.off[0],y:p.y+l.off[1],'text-anchor':l.anchor||'start'},l.text));
  layer.append(under);
  const marks=svgEl('g',{class:'power-marks'});for(const p of pts)marks.append(powerGlyph(p));layer.append(marks);
  renderPowerLayer();
}
function renderPowerLayer(){
  for(const[id,on]of[['#toggle-power',showPower],['#toggle-net',showNet]]){const b=$(id);b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));}
  const layer=$('#power-layer'),smart=roomId===SMART&&!!project.smart;layer.style.display=powerOn()?'':'none';layer.classList.toggle('smart-mode',smart);
  layer.classList.toggle('net-off',!smart&&!showNet);layer.classList.toggle('power-off',!smart&&!showPower);
  if(smart){const ks=smartKinds();layer.querySelectorAll('[data-kind]').forEach(el=>el.classList.toggle('smart-off',!ks.has(el.dataset.kind)));}
  $$('.power-mark').forEach(g=>g.classList.toggle('selected',g.dataset.power===powerId));
  const lg=$('#power-legend');lg.hidden=!powerOn();
  const chip=(k,v,cls='')=>`<span><i class="pk pk-${k}${cls}"></i>${esc(t(v))}</span>`;
  if(smart)lg.innerHTML=Object.entries(POWER_KINDS).filter(([k])=>smartKinds(true).has(k)).map(([k,v])=>chip(k,v)).join('');
  else{// R144: one legend group per layer that is on
    const pw=[chip('socket','1 = 單孔',' pk-single'),chip('socket','2 = 雙孔',' pk-twin'),...(powerPoints().some(p=>(p.plates||1)>1)?[chip('socket','×2 = 兩個並排',' pk-twin pk-x2')]:[]),...(powerPoints().some(p=>p.existing&&p.kind==='socket')?[chip('socket','現有插座',' pk-existing')]:[]),...(powerPoints().some(p=>p.hidden&&p.tone!=='curtain')?[chip('socket','櫃內（看不到）',' pk-existing')]:[]),...(powerPoints().some(p=>p.tone==='curtain')?[chip('socket','窗簾插座',' pk-existing pk-curtain')]:[]),chip('ceiling-power',POWER_KINDS['ceiling-power']),chip('scene',POWER_KINDS.scene)];
    const apIcon=`<span><svg class="pk-apsvg" viewBox="-5 -5 10 10" width="11" height="11"><circle r="4.4" fill="#fff" stroke="#2f68a6" stroke-width=".95"/><circle r="2" fill="none" stroke="#2f68a6" stroke-width=".65"/><circle r=".75" fill="#2f68a6"/></svg>${esc(t(POWER_KINDS.ap))}</span>`;
    const nt=[apIcon,chip('hub',POWER_KINDS.hub),chip('camera',POWER_KINDS.camera),chip('run','網路線')];
    const grp=(icon,name,cs)=>`<span class="lg-group"><b>${icon} ${esc(t(name))}</b>${cs.join('')}</span>`;
    lg.innerHTML=(showPower?grp('⚡','電力',pw):'')+(showNet?grp('📶','Wi-Fi 與網路',nt):'');}
  $('#version-toolbar').hidden=$$('#version-toolbar .version-group').every(g=>g.hidden);renderSmartRecord();
}
// R112/R116 💡 lighting layer (off by default, URL ?light=1): project.lighting {groups [{id,name,color}] = lighting circuits (R148: wall switches are planned by Patrick, no switch codes), principles, rooms {roomId|corridor: {name, cct {k,at}, ceilings [{kind drop|slab|low, label, at, polygon pt}], fan {x,y pt, d cm, clear cm, label, blades}, lights [{type twin(x,y,dir°,toWall cm,aims [°,°]; R141)|skylight(x,y,w,l cm,dir° = illuminant side,toWall cm,existing; R143)|track(line, spots [[x,y,aim°]])|fanlight(d cm)|down(ip,surface)|cove|wash|strip|pir|pendant|ceil(d cm)|wall, group, x/y | line | x,y,w,l cm}], notes}}}.
let showLight=new URLSearchParams(location.search).get('light')==='1';
const lightRooms=()=>project.lighting?.rooms||{};
const lightCol=g=>project.lighting?.groups?.find(x=>x.id===g)?.color||'#c98a00';
function buildLight(){
  const layer=$('#light-layer');if(!layer)return;layer.replaceChildren();if(!project.lighting)return renderLightLayer();
  const cm=project.scale.nominal_cm_per_pt,pts=l=>l.map(p=>p.join(',')).join(' ');
  for(const r of Object.values(lightRooms())){
    const g=svgEl('g',{class:'light-room'}),top=svgEl('g');
    for(const c of r.ceilings||[]){g.append(svgEl('polygon',{class:'lc lc-'+c.kind,points:pts(c.polygon)}));if(c.label&&c.at)top.append(svgEl('text',{class:'lc-label',x:c.at[0],y:c.at[1]},c.label));}
    if(r.fan){const f=r.fan,R=f.d/2/cm,b=svgEl('g',{class:'lf-blades',transform:`translate(${f.x} ${f.y})`});
      g.append(svgEl('circle',{class:'lf-clear',cx:f.x,cy:f.y,r:(f.d/2+f.clear)/cm}),svgEl('circle',{class:'lf-sweep',cx:f.x,cy:f.y,r:R}));
      const nb=f.blades||3;for(let k=0;k<nb;k++)b.append(svgEl('path',{d:`M-1 -2.2L-2.3 ${-(R-2.4)}Q0 ${-(R+.4)} 2.3 ${-(R-2.4)}L1 -2.2Z`,transform:`rotate(${k*360/nb+30})`}));
      b.append(svgEl('circle',{class:'lf-hub',r:2.2}));g.append(b);top.append(svgEl('text',{class:'lf-label',x:f.x,y:f.y+R*.62},f.label));}
    for(const l of r.lights||[]){const c=lightCol(l.group);
      if(l.type==='track'){const[a,z]=l.line;g.append(svgEl('line',{class:'lt-bar',x1:a[0],y1:a[1],x2:z[0],y2:z[1],stroke:c}));
        for(const[x,y,ang]of l.spots||[]){const r=ang*Math.PI/180;g.append(svgEl('line',{class:'lt-aim',x1:x,y1:y,x2:(x+5.5*Math.cos(r)).toFixed(2),y2:(y+5.5*Math.sin(r)).toFixed(2),stroke:c}),svgEl('circle',{class:'lt-spot',cx:x,cy:y,r:1.05,stroke:c}));}}
      else if(l.type==='fanlight'){g.append(svgEl('circle',{class:'lfl',cx:l.x,cy:l.y,r:l.d/2/cm,fill:c,stroke:c}));}
      else if(l.type==='down'){const d=svgEl('g',{class:'ld'+(l.surface?' ld-surface':''),transform:`translate(${l.x} ${l.y})`});if(l.ip)d.append(svgEl('circle',{class:'ld-ip',r:2.7}));d.append(svgEl('circle',{r:2.1,fill:c,'fill-opacity':.16}),svgEl('circle',{r:1.25,fill:'#fff',stroke:c,'stroke-width':.5}),svgEl('circle',{r:.6,fill:c}));g.append(d);}
      else if(l.line){g.append(svgEl('polyline',{class:'ll-glow',points:pts(l.line),stroke:c}),svgEl('polyline',{class:'ll ll-'+l.type,points:pts(l.line),stroke:c}));}
      else if(l.type==='pendant'){const w=l.w/cm,h=l.l/cm;g.append(svgEl('rect',{class:'lp',x:l.x-w/2,y:l.y-h/2,width:w,height:h,rx:w/2,fill:c,stroke:c}));}
      else if(l.type==='cloud'){// cloud-shaped ceiling light, w × l cm bounding box
        const w=l.w/cm,h=l.l/cm,x=l.x-w/2,y=l.y-h/2,P=(fx,fy)=>`${(x+fx*w).toFixed(2)} ${(y+fy*h).toFixed(2)}`,rx=k=>(k*w).toFixed(2),ry=k=>(k*h).toFixed(2);
        g.append(svgEl('path',{class:'lcl',d:`M${P(.12,.92)}A${rx(.13)} ${ry(.2)} 0 0 1 ${P(.1,.5)}A${rx(.17)} ${ry(.25)} 0 0 1 ${P(.36,.2)}A${rx(.2)} ${ry(.3)} 0 0 1 ${P(.74,.22)}A${rx(.16)} ${ry(.24)} 0 0 1 ${P(.9,.58)}A${rx(.11)} ${ry(.17)} 0 0 1 ${P(.86,.92)}Z`,fill:c,stroke:c}),svgEl('circle',{cx:l.x,cy:l.y,r:.6,fill:c}));}
      else if(l.type==='ceil'){const R=l.d/2/cm;g.append(svgEl('circle',{class:'lcl',cx:l.x,cy:l.y,r:R,fill:c,stroke:c}),svgEl('circle',{cx:l.x,cy:l.y,r:.6,fill:c}));}
      else if(l.type==='wall'){g.append(svgEl('rect',{class:'lw',x:l.x-1.1,y:l.y-1.1,width:2.2,height:2.2,rx:.4,fill:'#fff',stroke:c}),svgEl('circle',{cx:l.x,cy:l.y,r:.55,fill:c}));}
      else if(l.type==='twin'){// R141 twin-head wall washer: trim + 2 heads, plan beam wedges to the wall face `toWall` cm away along `dir`°, heads splayed by `aims`°
        const D=(l.dir||0)*Math.PI/180,reach=(l.toWall||60)/cm,P=[-Math.sin(D),Math.cos(D)],tw=svgEl('g',{class:'ltw'}),beams=svgEl('g',{class:'ltw-beam'});
        for(const a of l.aims||[-40,40]){const s=Math.sign(a)||1,hx=l.x+P[0]*1.35*s,hy=l.y+P[1]*1.35*s,end=k=>{const r=(a+k)*Math.PI/180,len=reach/Math.cos(r);return[(hx+len*Math.cos(D+r)).toFixed(2),(hy+len*Math.sin(D+r)).toFixed(2)];};
          beams.append(svgEl('polygon',{points:[[hx.toFixed(2),hy.toFixed(2)],end(-8),end(8)].map(q=>q.join(',')).join(' '),fill:c}));
          const r=D+a*Math.PI/180;tw.append(svgEl('line',{class:'ltw-aim',x1:hx,y1:hy,x2:(hx+3.4*Math.cos(r)).toFixed(2),y2:(hy+3.4*Math.sin(r)).toFixed(2),stroke:c}),svgEl('circle',{class:'ltw-head',cx:hx.toFixed(2),cy:hy.toFixed(2),r:.95,stroke:c}));}
        g.append(beams,svgEl('rect',{class:'ltw-trim',x:l.x-1.5,y:l.y-2.9,width:3,height:5.8,rx:.7,transform:`rotate(${l.dir||0} ${l.x} ${l.y})`,stroke:c}),tw);}
      else if(l.type==='skylight'){// R143 existing artificial skylight: w across × l along (cm), `dir`° = side the illuminant faces (towards the wall `toWall` cm from the panel edge); dashed = existing
        const w=l.w/cm,h=l.l/cm,reach=(l.toWall||0)/cm,sk=svgEl('g',{class:'lsk'+(l.existing?' lsk-existing':''),transform:`translate(${l.x} ${l.y}) rotate(${l.dir||0})`});
        if(reach)sk.append(svgEl('polygon',{class:'lsk-beam',points:`${w/2},${-h/2} ${w/2+reach},${-h/2-reach*.35} ${w/2+reach},${h/2+reach*.35} ${w/2},${h/2}`,fill:c}));
        sk.append(svgEl('rect',{class:'lsk-body',x:-w/2,y:-h/2,width:w,height:h,fill:c,stroke:c}),svgEl('rect',{class:'lsk-sun',x:w/2-w*.34,y:-h/2+.5,width:w*.34-.5,height:h-1,fill:c}));
        for(const k of [-1,0,1]){const y=k*h*.3;sk.append(svgEl('path',{class:'lsk-arrow',d:`M${w/2-1.6} ${y-1}L${w/2-.6} ${y}L${w/2-1.6} ${y+1}`,stroke:'#fff'}));}
        sk.append(svgEl('text',{class:'lsk-label',x:-w*.12,y:0,transform:`rotate(${(l.dir||0)>90&&(l.dir||0)<270?90:-90} ${-w*.12} 0)`,fill:c},'Skylight'));g.append(sk);}
      if(l.tag&&l.tagAt)top.append(svgEl('text',{class:'ll-tag',x:l.tagAt[0],y:l.tagAt[1],fill:c,'text-anchor':l.tagAnchor||'middle'},t(l.tag)));
    }
    if(r.cct)top.append(svgEl('text',{class:'lc-cct',x:r.cct.at[0],y:r.cct.at[1]},t(r.cct.k)));
    g.append(top);layer.append(g);
  }
  renderLightLayer();
}
function renderLightLayer(){
  const btn=$('#toggle-light');if(!btn)return;btn.classList.toggle('active',showLight);btn.setAttribute('aria-pressed',String(showLight));
  const L=project.lighting,here=isHome(roomId)?Object.keys(lightRooms()):lightRooms()[roomId]?[roomId]:[],on=showLight&&!!L;
  $('#light-layer').style.display=on?'':'none';$('#plan').classList.toggle('light-mode',on&&here.length>0);
  const lg=$('#light-legend'),blk=$('#light-block');lg.hidden=!on||!here.length;blk.hidden=lg.hidden||isHome(roomId);if(lg.hidden){lg.innerHTML=blk.innerHTML='';return;}
  const all=here.flatMap(id=>lightRooms()[id].lights||[]).map(l=>l.surface?{...l,type:'surface'}:l),chip=(cls,c,txt)=>`<span><i class="lk lk-${cls}" style="--c:${c}"></i>${esc(txt)}</span>`,chips=[];
  const TYPES=[['down','嵌燈'],['track','軌道燈'],['fanlight','吊扇燈'],['surface','明裝筒燈'],['cove','燈槽'],['wash','洗牆燈'],['twin','雙頭洗牆燈'],['skylight','天窗燈（現有）'],['strip','燈帶'],['pir','衣櫃感應燈'],['wall','壁燈'],['ceil','吸頂燈'],['cloud','雲朵吸頂燈'],['pendant','吊燈']];
  if(isHome(roomId)){for(const[ty,nm]of TYPES){const n=all.filter(l=>l.type===ty).length;if(n)chips.push(chip(ty,'#8a6d1f',ty==='down'||ty==='surface'||ty==='track'||ty==='skylight'?`${t(nm)} ${n}`:t(nm)));}if(all.some(l=>l.ip))chips.push(chip('ip','#2b6cb0',t('防水')));}
  else for(const gr of L.groups){const ls=all.filter(l=>l.group===gr.id),k=gr.name;for(const[ty,nm]of TYPES){const n=ls.filter(l=>l.type===ty).length;if(n)chips.push(chip(ty,gr.color,ty==='down'||ty==='surface'||ty==='track'||ty==='skylight'?`${t(nm)} ${n} · ${k}`:`${t(nm)} · ${k}`));}}
  if(here.some(id=>lightRooms()[id].fan))chips.push(chip('fan','#24443b',t('吊扇 · 外圈內不放燈')));
  lg.innerHTML=chips.join('');
  const cct=lr=>lr.cct?` · ${esc(t(lr.cct.k))}`:'';
  blk.innerHTML=blk.hidden?'':here.map(id=>{const lr=lightRooms()[id];return `<section><h3>${esc(L.title)}${isHome(roomId)?` · ${esc(lr.name||room(id)?.name||id)}`:''}${cct(lr)}</h3><ul>${(lr.notes||[]).map(n=>`<li>${esc(n)}</li>`).join('')}</ul></section>`;}).join('');
}
// 電與智能家居 record: shown under the plan on the whole-home view while ⚡ is on. `auto` sections are tables built from the visible points.
function recordTable(head,rows,first=false){
  return `<div class="sr-table"><table><thead><tr>${head.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((c,i)=>i===0&&first&&c&&typeof c==='object'?`<td><button class="sr-open" data-power-open="${esc(c.id)}"><i class="pk pk-${c.kind}"></i>${esc(c.label)}</button></td>`:`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function recordAuto(kind){
  const pts=powerPoints(),open=p=>({id:p.id,kind:p.kind,label:p.code});
  if(kind==='power'){const ps=pts.filter(p=>['socket','ceiling-power'].includes(p.kind));
    return recordTable([t('編號'),t('位置'),t('類型'),t('安裝'),t('用途')],ps.map(p=>[open(p),p.place,p.kind==='socket'?socketType(p):t(POWER_KINDS[p.kind]),powerMount(p),p.use||'']),true);}
  return '';
}
function renderSmartRecord(){
  const node=$('#smart-record');if(!node)return;const rec=project.electrical?.record;
  const on=false; // R171: home shows no record dump; details live in rooms / 智能家居
node.hidden=!on;if(!on){node.innerHTML='';return;}
  const NET_SECS=new Set(['net','coverage','poe','cam']),secs=rec.sections.filter(s=>s.id==='todo'||(NET_SECS.has(s.id)?showNet:showPower));
  node.innerHTML=`<div class="section-heading"><h2>${esc(rec.title)}</h2><span>${esc(rec.asof)}</span></div><nav class="sr-nav">${secs.map((s,i)=>`<a href="#sr-${esc(s.id)}">${i+1}. ${esc(s.title)}</a>`).join('')}</nav>`+secs.map((s,i)=>`<section class="sr-block" id="sr-${esc(s.id)}"><h3><span>${i+1}</span>${esc(s.title)}</h3>${s.table?recordTable(s.table.head,s.table.rows):''}${s.auto?recordAuto(s.auto):''}${s.text?`<ul class="sr-text">${s.text.split('\n').map(l=>`<li>${esc(l.replace(/^・/,''))}</li>`).join('')}</ul>`:''}${s.sources?.length?`<p class="power-sources">${s.sources.map(x=>`<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.label)}</a>`).join(' · ')}</p>`:''}</section>`).join('');
  node.querySelectorAll('[data-power-open]').forEach(b=>b.onclick=()=>{selectPower(b.dataset.powerOpen);$('#main-panel').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth',block:'start'});});
  node.querySelectorAll('.sr-nav a').forEach(a=>a.onclick=e=>{e.preventDefault();document.getElementById(a.getAttribute('href').slice(1))?.scrollIntoView({behavior:'smooth',block:'start'});});
}
function selectPower(id){
  if(!powerPoint(id))return;powerId=id;objectId=null;
  $$('.object-hit').forEach(z=>z.classList.remove('selected'));renderSelectedDimensions();
  renderPowerLayer();renderInspector();
  if(matchMedia('(max-width:900px)').matches)$('#inspector').scrollIntoView({behavior:'smooth',block:'nearest'});
}
function powerSummary(){
  const el=project.electrical,sk=smartKinds(true),pts=powerPoints().filter(p=>(roomId==='floor'||(roomId===SMART?sk.has(p.kind):powerRoom(p)===roomId))&&kindOn(p.kind));
  const kinds=Object.keys(POWER_KINDS).filter(k=>pts.some(p=>p.kind===k));
  const counts=kinds.map(k=>`<span><i class="pk pk-${k}"></i>${esc(t(POWER_KINDS[k]))} <b>${pts.filter(p=>p.kind===k).length}</b></span>`).join('');
  const rows=kinds.map(k=>pts.filter(p=>p.kind===k).map(p=>`<button class="power-row" data-power-open="${esc(p.id)}"><i class="pk pk-${k}"></i><span>${esc(p.name)}</span><small>${esc(p.code)}</small></button>`).join('')).join('');
  const head=roomId===SMART?project.smart.title:showPower&&showNet?el.title:t(showNet?'Wi-Fi 與網路':'電力');
  return `<h2>${esc(head)}</h2><div class="power-counts">${counts||esc(t('沒有電點'))}</div>${roomId==='floor'?`<p class="inspector-text">${esc(el.summary)}</p>`:''}<div class="power-list">${rows}</div>${roomId==='floor'?`<p class="power-sources">${el.sources.map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>`).join(' · ')}</p>`:''}`;
}
function bindPowerRows(){$$('[data-power-open]').forEach(b=>b.onclick=()=>selectPower(b.dataset.powerOpen));}
// R164 hob: LG CI5Z2420BN 59 × 52 drawn from its object bounds — black glass, 3 front sliders, 3 zones
// (left front Ø15, left rear Ø21, right middle Ø28 dual). Hob-local u = cm from the hob's left as seen from the front (door end),
// v = cm from its front edge; the worktop front is towards smaller plan y and the door end towards larger plan x.
const HOB_ZONES=[[15,14,7.5],[15,36.5,10.5],[42.5,26,14]],HOB_SLIDERS=[[3.5,1.4,13,2.6],[23,1.4,13,2.6],[42.5,1.4,13,2.6]],HOB_W=59;
function drawHob(){
 const g=$('#kitchen-hob-geometry');if(!g)return;g.replaceChildren();g.removeAttribute('transform');
 const[x0,y0,x1,y1]=object('kitchen-hob').bounds_pt,s=(x1-x0)/HOB_W,P=(u,v)=>[x1-u*s,y0+v*s];
 g.append(svgEl('rect',{x:x0,y:y0,width:x1-x0,height:y1-y0,rx:.35,fill:'#2e3532',stroke:'#1c211f','stroke-width':.3}));
 for(const[u,v,w,h]of HOB_SLIDERS){const[cx,cy]=P(u+w,v);g.append(svgEl('rect',{x:cx,y:cy,width:w*s,height:h*s,rx:.2,fill:'#46504c'}));}
 for(const[u,v,r]of HOB_ZONES){const[x,y]=P(u,v);g.append(svgEl('circle',{cx:x,cy:y,r:r*s,fill:'none',stroke:'#c9d2cd','stroke-width':.22}));g.append(svgEl('circle',{cx:x,cy:y,r:r*s*.62,fill:'none',stroke:'#c9d2cd','stroke-width':.14,'stroke-opacity':.6}));}
}
function renderKitchenVersion(){
 const version=kitchenVersion();if(!version)return;
 $('#kitchen-version').setAttribute('aria-label',t('切換廚房方案'));
 $('#kitchen-version').innerHTML=kitchenVersions().map(v=>`<button type="button" class="tool ${v.id===version.id?'active':''}" data-kitchen-version="${esc(v.id)}" aria-pressed="${v.id===version.id}" title="${esc(v.name)}">${esc(shortV(v.name))}</button>`).join('');
 const baseline={'kitchen-sink':[462.36,336.28,479.52,350.56]};
 for(const[id,source]of Object.entries(baseline)){
   const target=object(id).bounds_pt,sx=(target[2]-target[0])/(source[2]-source[0]),sy=(target[3]-target[1])/(source[3]-source[1]);
   $('#'+id+'-geometry').setAttribute('transform',`translate(${target[0]} ${target[1]}) scale(${sx} ${sy}) translate(${-source[0]} ${-source[1]})`);
 }
 drawHob();
 const tower=$('#appliance-tower-geometry');tower.replaceChildren();tower.removeAttribute('hidden');
 {
   const[x0,y0,x1,y1]=object('appliance-tower').bounds_pt;
   tower.append(svgEl('rect',{x:x0,y:y0,width:x1-x0,height:y1-y0,fill:'#d5c2a5','fill-opacity':'.65',stroke:'#8e704c','stroke-width':'.5'}));
   tower.append(svgEl('path',{d:`M${x0+2} ${y0+5}H${x1-2}M${x0+2} ${y0+9}H${x1-2}M${x0+2} ${y0+13}H${x1-2}`,stroke:'#8e704c','stroke-width':'.4'}));
 }
 renderGuestVersion();renderMasterVersion();renderKidVersion();renderStudyVersion();
 $('#kitchen-version-group').hidden=roomId!=='kitchen'||kitchenVersions().length<2;renderLayoutVersion();$('#version-toolbar').hidden=$$('#version-toolbar .version-group').every(g=>g.hidden);
 const visible=new Set(visibleObjects().map(o=>o.id));
 $$('.object-hit,.object-fill').forEach(el=>{const o=object(el.dataset.object);el.style.display=visible.has(o.id)?'':'none';const[x0,y0,x1,y1]=o.bounds_pt;for(const[k,v]of Object.entries({x:x0,y:y0,width:x1-x0,height:y1-y0}))el.setAttribute(k,v);if(el.classList.contains('object-hit')){el.setAttribute('aria-label',`${o.name}${t('，')}${size(o)} cm`);}});
 if(objectId&&!visible.has(objectId)){objectId=null;try{history.replaceState(null,'',location.search+'#'+roomId);}catch(e){}}
}
function renderGuestVersion(){
 const v=guestVersion(),seg=$('#guest-version');if(!v||!seg){$('#guest-version-group').hidden=true;return;}
 seg.setAttribute('aria-label',t('切換客房方案'));
 seg.innerHTML=guestVersions().map(x=>`<button type="button" class="tool ${x.id===v.id?'active':''}" data-guest-version="${esc(x.id)}" aria-pressed="${x.id===v.id}" title="${esc(x.name)}">${esc(shortV(x.name))}</button>`).join('');
 $('#guest-version-group').hidden=roomId!=='guest'||guestVersions().length<2;
 $$('[data-guest-plan]').forEach(g=>g.toggleAttribute('hidden',g.dataset.guestPlan!==v.layout));
 const lab=document.querySelector('[data-label-room="guest"]'),base=layoutSpec()?.labels?.guest||labelPositions.guest;if(lab&&v.label)lab.setAttribute('transform',`translate(${v.label[0]-base[0]} ${v.label[1]-base[1]})`);
}
function renderMasterVersion(){
 const v=masterVersion(),seg=$('#master-version');if(!v||!seg){$('#master-version-group')&&($('#master-version-group').hidden=true);return;}
 seg.setAttribute('aria-label',t('切換主臥方案'));
 seg.innerHTML=masterVersions().map(x=>`<button type="button" class="tool ${x.id===v.id?'active':''}" data-master-version="${esc(x.id)}" aria-pressed="${x.id===v.id}" title="${esc(x.name)}">${esc(shortV(x.name))}</button>`).join('');
 $('#master-version-group').hidden=roomId!=='master'||masterVersions().length<2;
 $$('[data-master-plan]').forEach(g=>g.toggleAttribute('hidden',g.dataset.masterPlan!==v.layout));
}
function renderKidVersion(){
 const v=kidVersion(),seg=$('#kid-version');if(!v||!seg){$('#kid-version-group')&&($('#kid-version-group').hidden=true);return;}
 seg.setAttribute('aria-label',t('切換小孩房方案'));
 seg.innerHTML=kidVersions().map(x=>`<button type="button" class="tool ${x.id===v.id?'active':''}" data-kid-version="${esc(x.id)}" aria-pressed="${x.id===v.id}" title="${esc(x.name)}">${esc(shortV(x.name))}</button>`).join('');
 $('#kid-version-group').hidden=roomId!=='kid'||(kidVersions().length<2&&!v.stages?.length);seg.hidden=kidVersions().length<2;
 $$('[data-kid-plan]').forEach(g=>g.toggleAttribute('hidden',g.dataset.kidPlan!==v.layout));
 // v.stages [{id,name}]: sub-states inside a scheme (e.g. extendable bed lengths), drawn as [data-kid-stage] groups; ?kidstage=<id>.
 const st=$('#kid-stage');if(st){const ss=v.stages||[],cur=ss.find(x=>x.id===selectedVersions.kidStage)||ss[0];st.hidden=!ss.length||roomId!=='kid';st.innerHTML=ss.map(x=>`<button type="button" class="tool ${x===cur?'active':''}" data-kid-stage-btn="${esc(x.id)}" aria-pressed="${x===cur}">${esc(x.name)}</button>`).join('');$$('[data-kid-stage]').forEach(g=>g.toggleAttribute('hidden',!cur||g.dataset.kidStage!==cur.id));}
}
function renderStudyVersion(){
 const v=studyVersion(),seg=$('#study-version');if(!v||!seg){$('#study-version-group')&&($('#study-version-group').hidden=true);return;}
 seg.innerHTML=studyVersions().map(x=>`<button type="button" class="tool ${x.id===v.id?'active':''}" data-study-version="${esc(x.id)}" aria-pressed="${x.id===v.id}" title="${esc(x.name)}">${esc(shortV(x.name))}</button>`).join('');
 $('#study-version-group').hidden=roomId!=='study'||studyVersions().length<2;
 $$('[data-study-plan]').forEach(g=>g.toggleAttribute('hidden',g.dataset.studyPlan!==v.layout));
}
function chooseStudyVersion(id){
 if(!studyVersions().some(v=>v.id===id)||id===studyVersion()?.id)return;selectedVersions.study=id;
 const key=Object.keys(STUDY_KEYS).find(k=>STUDY_KEYS[k]===id),u=new URL(location.href);if(key!=='a')u.searchParams.set('study',key);else u.searchParams.delete('study');history.replaceState(null,'',u.pathname+u.search+u.hash);syncLangLinks();
 buildPower();selectRoom(roomId,{keepObject:true});
}
function chooseKidVersion(id){
 if(!kidVersions().some(v=>v.id===id)||id===kidVersion()?.id)return;selectedVersions.kid=id;selectedVersions.kidStage='';
 const key=Object.keys(KID_KEYS).find(k=>KID_KEYS[k]===id),u=new URL(location.href);u.searchParams.delete('kidstage');if(key!=='a')u.searchParams.set('kid',key);else u.searchParams.delete('kid');history.replaceState(null,'',u.pathname+u.search+u.hash);syncLangLinks();
 buildPower();selectRoom(roomId,{keepObject:true});
}
function chooseMasterVersion(id){
 if(!masterVersions().some(v=>v.id===id)||id===masterVersion()?.id)return;selectedVersions.master=id;
 const key=Object.keys(MASTER_KEYS).find(k=>MASTER_KEYS[k]===id),u=new URL(location.href);if(Object.keys(MASTER_KEYS).length>1)u.searchParams.set('master',key);else u.searchParams.delete('master');history.replaceState(null,'',u.pathname+u.search+u.hash);syncLangLinks();
 buildPower();selectRoom(roomId,{keepObject:true});
}
function renderLayoutVersion(){
 const seg=$('#layout-version');if(!seg)return;seg.setAttribute('aria-label',t('切換格局'));
 seg.innerHTML=(project.layouts||[]).map(x=>`<button type="button" class="tool ${x.id===layoutId?'active':''}" data-layout-version="${esc(x.id)}" aria-pressed="${x.id===layoutId}" title="${esc(x.note||'')}">${esc(shortV(x.name))}</button>`).join('');
 $('#layout-version-group').hidden=roomId!=='floor'||(project.layouts||[]).length<2;
 $('#layout-a-geometry')?.toggleAttribute('hidden',layoutId!=='layout-a');$('#layout-b-geometry')?.toggleAttribute('hidden',layoutId!=='layout-b');
}
function chooseLayout(id){
 if(id===layoutId||!(project.layouts||[]).some(l=>l.id===id))return;layoutId=id;
 const key=Object.keys(LAYOUT_KEYS).find(k=>LAYOUT_KEYS[k]===id),u=new URL(location.href);if(Object.keys(LAYOUT_KEYS).length>1)u.searchParams.set('layout',key);else u.searchParams.delete('layout');history.replaceState(null,'',u.pathname+u.search+u.hash);syncLangLinks();
 project=withLayout(localize(projectSource));
 for(const g of ['#room-zones','#room-labels','#object-fills','#object-hits'])$(g).replaceChildren();
 buildTabs();buildPlan();renderKitchenVersion();selectRoom(objectId&&!project.objects.some(o=>o.id===objectId)?roomId:roomId,{keepObject:project.objects.some(o=>o.id===objectId)});
}
function chooseGuestVersion(id){
 if(!guestVersions().some(v=>v.id===id)||id===guestVersion()?.id)return;selectedVersions.guest=id;
 const key=Object.keys(GUEST_KEYS).find(k=>GUEST_KEYS[k]===id),u=new URL(location.href);if(Object.keys(GUEST_KEYS).length>1)u.searchParams.set('guest',key);else u.searchParams.delete('guest');history.replaceState(null,'',u.pathname+u.search+u.hash);syncLangLinks();
 buildPower();selectRoom(roomId,{keepObject:true});
}
function chooseKitchenVersion(id){
 if(!kitchenVersions().some(v=>v.id===id)||id===kitchenVersion()?.id)return;selectedVersions.kitchen=id;
 syncKitchenURL();buildPower();selectRoom(roomId,{keepObject:true});
}
function dimensionLine(group,x1,y1,x2,y2,label,selected=false){
  const vertical=x1===x2, klass=selected?'selected-dim':'dimension-line', tklass=selected?'selected-dim-text':'dimension-text';
  // Diagonal (e.g. living walkway piano corner → speaker stand): ticks perpendicular, label above the line, kept upright.
  if(!vertical&&y1!==y2){const L=Math.hypot(x2-x1,y2-y1),nx=-(y2-y1)/L*1.4,ny=(x2-x1)/L*1.4;let ang=Math.atan2(y2-y1,x2-x1)*180/Math.PI;if(ang>90)ang-=180;if(ang<-90)ang+=180;
    group.append(svgEl('path',{d:`M${x1-nx} ${y1-ny}L${x1+nx} ${y1+ny}M${x1} ${y1}L${x2} ${y2}M${x2-nx} ${y2-ny}L${x2+nx} ${y2+ny}`,class:klass}));
    const r=ang*Math.PI/180,tx=(x1+x2)/2+Math.sin(r)*2,ty=(y1+y2)/2-Math.cos(r)*2;
    group.append(svgEl('text',{x:tx,y:ty,class:tklass,transform:`rotate(${ang} ${tx} ${ty})`},label));return;}
  const path=vertical?`M${x1-1.4} ${y1}h2.8M${x1} ${y1}V${y2}M${x2-1.4} ${y2}h2.8`:`M${x1} ${y1-1.4}v2.8M${x1} ${y1}H${x2}M${x2} ${y2-1.4}v2.8`;
  group.append(svgEl('path',{d:path,class:klass}));
  const x=vertical?x1+3:(x1+x2)/2,y=vertical?(y1+y2)/2:y1-2;
  const attrs={x,y,class:tklass};if(vertical)attrs.transform=`rotate(-90 ${x} ${y})`;
  group.append(svgEl('text',attrs,label));
}
function renderDimensions(){
  const g=$('#dimension-layer');g.replaceChildren();g.style.display=showDims?'':'none';
  if(!showDims)return;
  const ids=isHome(roomId)?['kid','guest','study','kitchen']: [roomId];
  for(const id of ids){const r=room(id),p=r.parts[0],[x0,y0,x1,y1]=p.bounds_pt;
    // Balconies: width along the inner edge, depth on the east side.
    if(id==='master-balcony'||id==='living-balcony'){const b=id==='master-balcony';dimensionLine(g,x0,b?172:124,x1,b?172:124,num(p.horizontal_cm));if(roomId!=='floor')dimensionLine(g,b?258:580,y0,b?258:580,y1,num(p.vertical_cm));continue;}
    // Bathrooms: width and depth drawn in the south / east wall thickness.
    if(id==='bath1'||id==='bath2'){const b=id==='bath1';dimensionLine(g,x0,b?353.5:324.8,x1,b?353.5:324.8,num(p.horizontal_cm));dimensionLine(g,b?269.8:422.8,y0,b?269.8:422.8,y1,num(p.vertical_cm));continue;}
    const geo=y0<200&&x0<300?'NW':y0<200&&x0<400?'NE':y0>260&&x0<300&&['kid','study','guest'].includes(id)?'S':null;
    if(geo==='NW'||geo==='NE'){
      dimensionLine(g,x0,130,x1,130,num(p.horizontal_cm));
      if(geo==='NE'||roomId!=='floor'){const vx=geo==='NE'?x0+3:x1-3;dimensionLine(g,vx,y0,vx,y1,num(p.vertical_cm));}
    }else if(geo==='S'){
      dimensionLine(g,x0,363,x1,363,num(p.horizontal_cm));
      const vx=id==='study'?x1-1.6:x1-3;dimensionLine(g,vx,y0,vx,y1,num(p.vertical_cm));
    }else if(id==='kitchen'){
      dimensionLine(g,x0,365,x1,365,'320.5');
      if(roomId!=='floor')dimensionLine(g,x1-3,y0,x1-3,y1,num(p.vertical_cm));
    }else if(id==='master'){
      dimensionLine(g,x0,190,x1,190,num(p.horizontal_cm));
      dimensionLine(g,260,y0,260,y1,num(p.vertical_cm));
    }else if(id==='helper'){
      dimensionLine(g,x0,346,x1,346,num(p.horizontal_cm));
      dimensionLine(g,454,y0,454,y1,num(p.vertical_cm));
    }else if(id==='living'){
      // R77: room width moved out to the balcony side (the old y177 line read as a curtain; y177.3 is now the real 20 cm curtain-pocket face).
      dimensionLine(g,x0,164.5,x1,164.5,num(p.horizontal_cm));
      // R108: TV feature wall length — glass to the living-room line y263.8 (entrance ceiling step).
      dimensionLine(g,603,171.64,603,263.8,'325');
    }
  }
  // Version-level clear dims (e.g. guest wardrobe ↔ bed) on the room view.
  const vdims=roomId==='guest'?guestVersion()?.dims:roomId==='living'?livingVersion()?.dims:null;
  for(const c of vdims||[]){const[a,b,c2,d]=c.line;dimensionLine(g,a,b,c2,d,c.label,true);}
  renderSelectedDimensions();
}
function renderSelectedDimensions(){
  const g=$('#selected-dimensions');g.replaceChildren();
  if(!objectId||!showDims)return;const o=object(objectId),[x0,y0,x1,y1]=o.bounds_pt;
  const horizontal=(x1-x0)*project.scale.nominal_cm_per_pt;
  const w=o.dimensions.w,d=o.dimensions.d;
  const hd=Math.abs(horizontal-w.cm)<Math.abs(horizontal-d.cm)?w:d,vd=hd===w?d:w;
  // Dining table: chairs flank the long sides and the Tripp Trapp sits at the north end, so put the width below (corridor end, no chair) and the length outside the east chairs.
  // TV console: speaker stands sit against both ends, so its depth reads across the middle (R77; the old y0-3 "45" read as a gap to the glass).
  const dining=o.id==='dining-table',hy=dining?y1+7:o.id==='tv-console'?(y0+y1)/2+8:y0-3,vx=dining?x1+7.5:x1+4;
  dimensionLine(g,x0,hy,x1,hy,dimension(hd)+' cm',true);
  const vx2=o.clearances?x0-4:vx;dimensionLine(g,vx2,y0,vx2,y1,dimension(vd)+' cm',true);
  for(const c of o.clearances||[]){const[a,b,c2,d]=c.line;dimensionLine(g,a,b,c2,d,c.label,true);}
}
// Hover label: name (+ muted code) only — sizes, status and actual fields live in the inspector after a click.
// Mouse/pen only (a touch tap selects instead). Fixed to the viewport, offset from the cursor, flipping left/up near edges.
function showTip(e,o){
  if(e.pointerType==='touch')return;
  $('#tooltip').innerHTML=`<span class="tip-name">${esc(o.name)}</span><span class="tip-code">${esc(o.code)}</span>`;
  $('#tooltip').hidden=false;positionTip(e);
}
function positionTip(e){
  const tip=$('#tooltip');if(tip.hidden)return;if(e.pointerType==='touch')return hideTip();
  const gapX=14,gapY=20,edge=8,w=tip.offsetWidth,h=tip.offsetHeight,vw=document.documentElement.clientWidth,vh=document.documentElement.clientHeight;
  let x=e.clientX+gapX,y=e.clientY+gapY;
  if(x+w>vw-edge)x=e.clientX-gapX-w;if(y+h>vh-edge)y=e.clientY-gapX-h;
  tip.style.left=Math.max(edge,x)+'px';tip.style.top=Math.max(edge,y)+'px';
}
function hideTip(){$('#tooltip').hidden=true;}
function selectRoom(id,{keepObject=false}={}){
  if(id!=='floor'&&!room(id)&&!(id===SMART&&project.smart))return;if(id!==roomId){smartCat=null;smartHover=null;}roomId=id;if(!keepObject){objectId=null;powerId=null;}
  $$('#tabs .tab').forEach(b=>{const selected=b.dataset.room===id;b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1;});
  $('#main-panel').setAttribute('aria-labelledby','tab-'+id);
  // Narrow screens: the tab strip scrolls sideways; keep the active tab in view (e.g. balconies at the end).
  {const nav=$('#tabs'),tb=$('#tab-'+id);if(nav&&tb&&nav.scrollWidth>nav.clientWidth)nav.scrollLeft+=tb.getBoundingClientRect().left-nav.getBoundingClientRect().left-(nav.clientWidth-tb.offsetWidth)/2;}
  $('#drawing-title').textContent=id==='floor'?t('全屋'):id===SMART?project.smart.title:room(id).name;
  $$('.room-zone').forEach(z=>{z.classList.toggle('selected',z.dataset.room===id);z.classList.toggle('dimmed',id!=='floor'&&z.dataset.room!==id);});
  $$('[data-label-room]').forEach(z=>z.classList.toggle('muted',id!=='floor'&&z.dataset.labelRoom!==id));
  const grp=objectId&&object(objectId)?.group;$$('.object-hit').forEach(z=>z.classList.toggle('selected',z.dataset.object===objectId||(!!grp&&object(z.dataset.object)?.group===grp)));
  history.replaceState(null,'','#'+(objectId?'object-'+objectId:id));
  if(!booting)syncViewURL();
  renderKitchenVersion();renderDimensions();renderInspector();renderDetails();renderSmart();renderTodos();renderLightLayer();hideTip();
}
function selectObject(id,{scroll=false}={}){
  const o=object(id);if(!o)return;objectId=id;powerId=null;selectRoom(o.room_id,{keepObject:true});
  if(scroll)$('#main-panel').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth',block:'start'});
}
// R69: below the plan = power inspector (only for ⚡ points / home summary) + one card (home rooms / room plan / object) + elevation.
function renderInspector(){
  const node=$('#inspector');renderPowerLayer();
  if(powerOn()&&powerId&&!objectId&&powerPoint(powerId)&&kindOn(powerPoint(powerId).kind)){
    const p=powerPoint(powerId);node.hidden=false;
    node.innerHTML=`<p class="eyebrow">${esc(p.code)} · ${esc(t(POWER_KINDS[p.kind]))}</p><h2>${esc(p.name)}</h2><div class="inspector-note">${esc(p.place)}</div><div class="inspector-pair"><span>${t('安裝')}</span><strong>${esc(powerMount(p))}</strong></div>${p.kind==='socket'?`<div class="inspector-pair"><span>${t('插座')}</span><strong>${esc(socketType(p))}${p.existing?esc(t('，現有')):''}</strong></div>`:p.kind==='data'&&p.existing?`<div class="inspector-pair"><span>${t('網路孔')}</span><strong>${esc(t('現有'))}</strong></div>`:''}${p.product?`<div class="inspector-pair"><span>${t('型號')}</span><strong>${esc(p.product)}</strong></div>`:''}${(p.specs||[]).map(([k,v])=>`<div class="inspector-pair"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('')}<p class="inspector-text">${esc(p.notes)}</p><button class="inspector-button" id="power-back">${t('回到電與網路總覽')}</button>`;
    $('#power-back').onclick=()=>{powerId=null;renderInspector();};return;
  }
  const show=false; // R171: no power summary dump on home
node.hidden=!show;node.innerHTML=show?powerSummary():'';bindPowerRows();
}
const riskBox=(rk,title='需評估')=>rk?.length?`<div class="elev-risk-callout" role="note"><h4 class="elev-risk-title">${t(title)}</h4><ul class="elev-risks">${rk.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:'';
// plan {summary, watch[], items[{label,value,object?,status 定|建議}], clearances[{label,value}], build[]}: schemes carry their own full copy.
function versionFor(r){return !r?null:r.id==='kitchen'?kitchenVersion():r.id==='guest'?guestVersion():r.id==='master'?masterVersion():r.id==='kid'?kidVersion():r.id==='study'?studyVersion():r.id==='living'?livingVersion():null;}
function planFor(r){if(!r)return null;return versionFor(r)?.plan||r.plan||null;}
const openTodos=id=>(project.todos||[]).filter(x=>x.room===id&&x.status!=='done').length;
const roomPower=id=>powerPoints().filter(p=>powerRoom(p)===id).sort((a,b)=>String(a.code).localeCompare(String(b.code),'en',{numeric:true}));
const scrollTo=el=>el?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth',block:'start'});
// R96: todos may carry `priority` (1 = top); lower first, unset keep array order after the prioritised ones.
const byPrio=(a,b)=>(a.priority??1e9)-(b.priority??1e9);
const todosOf=id=>(project.todos||[]).filter(x=>x.room===id).sort(byPrio);
const todoLi=x=>{const done=x.status==='done',r=x.research&&project.research?.[x.research];return `<li class="todo-item${done?' done':''}"><span class="todo-check" aria-hidden="true">${done?'✓':''}</span><span class="todo-text">${done?`<s>${esc(x.text)}</s>`:withLinks(esc(x.text))}</span>${r?`<button type="button" class="research-link" data-research="${esc(x.research)}">${esc(t('調研 ↗'))}</button>`:''}</li>`;};
// Home: each room = name + 「待拍板 n · 注意 n」 + its first open decisions (plan.summary is never shown).
function homeTop(){const L=(project.todos||[]).filter(x=>x.status!=='done'&&(x.pin||x.priority<=1)).sort((a,b)=>(b.pin?1:0)-(a.pin?1:0)||byPrio(a,b));if(!L.length)return'';
  const rn=id=>id===SMART?t('智能家居'):id==='floor'?t('全屋'):(room(id)?.name||id);
  return `<section class="home-top"><h3>${esc(t('最重要'))} <span class="rc-n">${L.length}</span></h3><ul>${L.map(x=>{const inner=`<span class="ht-text">${esc(x.text)}</span><span class="ht-room">${esc(rn(x.room))}${x.room!=='floor'?' →':''}</span>`;return `<li>${x.room!=='floor'?`<button type="button" class="ht-item" data-open-room="${esc(x.room)}">${inner}</button>`:`<div class="ht-item">${inner}</div>`}</li>`;}).join('')}</ul></section>`;}
// R156: 全屋 shows the most important open todos (pinned + priority 1) across rooms; tap → that room.
function homeCards(){
  return `${homeTop()}<div class="home-rooms">${project.rooms.map(r=>{const p=planFor(r),open=todosOf(r.id).filter(x=>x.status!=='done'),n=open.length,w=p?.watch?.length||0,counts=[n?`<span class="hc-todo">${esc(tf('待辦 {n}',{n}))}</span>`:'',w?`<span class="hc-watch">${esc(tf('注意 {n}',{n:w}))}</span>`:''].filter(Boolean).join('<span aria-hidden="true"> · </span>');
    return `<button type="button" class="home-room" data-open-room="${esc(r.id)}"><h3>${esc(r.name)}</h3>${r.key?`<p class="hc-key">${esc(r.key)}</p>`:''}${counts?`<div class="hc-counts">${counts}</div>`:''}</button>`;}).join('')}</div>`;
}
// Model → video links (project.links). Icon is a span (works inside buttons); click opens a new tab.
const YT_SVG='<svg viewBox="0 0 24 17" width="18" height="13" aria-hidden="true"><rect width="24" height="17" rx="4" fill="#FF0000"/><path d="M9.6 4.8v7.4l6.4-3.7z" fill="#fff"/></svg>';
// R169: product catalogue link next to an object's title when its model is in project.links with a url.
function catFor(o){const txt=[o.name,o.source_note,JSON.stringify(o.actual||{})].join(' ');const L=project.links||{};const k=Object.keys(L).find(k=>L[k].url&&txt.includes(k));return k?`<span class="yt-link cat-link" role="link" tabindex="0" data-href="${esc(L[k].url)}" title="${esc(t('產品型錄'))}">${esc(k)} ${esc(t('型錄'))} ↗</span>`:'';}
function withLinks(html){const L=project.links||{};for(const k of Object.keys(L)){const ek=esc(k),y=L[k].youtube,u=L[k].url;if(!html.includes(ek))continue;html=html.split(ek).join(`${ek}${y?`<span class="yt-link" role="link" tabindex="0" data-href="${esc(y)}" title="YouTube">${YT_SVG}</span>`:''}${u?`<span class="yt-link cat-link" role="link" tabindex="0" data-href="${esc(u)}" title="${esc(t('產品型錄'))}">${esc(t('型錄'))} ↗</span>`:''}`);}return html;}
document.addEventListener('click',e=>{const a=e.target.closest?.('.yt-link');if(!a)return;e.preventDefault();e.stopPropagation();window.open(a.dataset.href,'_blank','noopener');},true);
document.addEventListener('keydown',e=>{const a=e.target.closest?.('.yt-link');if(a&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopPropagation();window.open(a.dataset.href,'_blank','noopener');}},true);
// R138: room.research [ids] → research buttons at the top of the room card (label = research.short || title).
// Room card order: 待拍板 (todos) → 注意 (watch) → 配置 (items) → 淨距 → 施工交代 → 電點.
function roomCard(r){
  const p=planFor(r)||{},pts=roomPower(r.id),all=todosOf(r.id),open=all.filter(x=>x.status!=='done'),done=all.filter(x=>x.status==='done');
  const items=(p.items||[]).map(it=>{const o=it.object&&object(it.object),el=o&&elevationFor(it.object);
    const body=`<span class="rc-label">${esc(it.label)}</span><span class="rc-value">${withLinks(esc(it.value))}${el?`<span class="rc-elev">${esc(t('立面 ↗'))}</span>`:''}</span>`;
    return `<li>${o?`<button type="button" class="rc-item" data-open-object="${esc(it.object)}" title="${esc(it.label+' · '+it.value)}">${body}</button>`:`<div class="rc-item">${body}</div>`}</li>`;}).join('');
  const sec=(cls,title,inner,n)=>inner?`<section class="rc-sec ${cls}"><h3>${esc(t(title))}${n?` <span class="rc-n">${n}</span>`:''}</h3>${inner}</section>`:'';
  const todos=all.length?`${open.length?`<ul class="todo-list">${open.map(todoLi).join('')}</ul>`:`<p class="rc-none">${esc(t('無待拍板'))}</p>`}${done.length?`<details class="rc-done"><summary>${esc(tf('已完成 {n}',{n:done.length}))}</summary><ul class="todo-list">${done.map(todoLi).join('')}</ul></details>`:''}`:'';
  const main=`${sec('rc-todos','待辦',todos,open.length)}${sec('rc-items','配置',items&&`<ul>${items}</ul>`)}${sec('rc-clear','淨距',(p.clearances||[]).length&&`<ul>${p.clearances.map(c=>`<li><span>${esc(c.label)}</span><b>${esc(c.value)}</b></li>`).join('')}</ul>`)}`;
  const side=`${p.watch?.length?`<div class="rc-watch">${riskBox(p.watch,'注意')}</div>`:''}${sec('rc-build','已定',(p.build||[]).length&&`<ul>${p.build.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`)}${pts.length&&(showPower||showNet)?powerList(pts):''}`;
  const tag=versionFor(r)?.key||r.key,res=(r.research||[]).filter(id=>project.research?.[id]);
  const resRow=res.length?`<div class="rc-research">${res.map(id=>{const x=project.research[id];return `<button type="button" class="research-link rc-research-btn" data-research="${esc(id)}" title="${esc(x.title||id)}">${esc(x.short||x.title||id)} ↗</button>`;}).join('')}</div>`:'';
  if(!main&&!side&&!resRow&&!finishesFor({room:r.id}).length)return '';
  return `<article class="room-card">${tag?`<p class="rc-tagline">${esc(tag)}</p>`:''}${resRow}${finishBlock(finishesFor({room:r.id}))}<div class="rc-cols">${main?`<div class="rc-col rc-main">${main}</div>`:''}${side?`<div class="rc-col rc-side">${side}</div>`:''}</div></article>`;
}
function powerList(pts){return `<section class="rc-sec rc-power"><h3>${esc(t('電點'))} <span class="rc-n">${pts.length}</span></h3><ul>${pts.map(p=>`<li><button type="button" class="rc-pt" data-room-power="${esc(p.id)}"><i class="pk pk-${esc(p.kind)}" aria-hidden="true"></i><span class="rc-pt-code">${esc(p.code)}</span><span class="rc-pt-name">${esc(p.name)}</span></button></li>`).join('')}</ul></section>`;}
// R91: object facts (size, brand/model, extra notes). With an elevation they sit compactly at the top of its right column
// (name only when the elevation title doesn't already carry it; no internal code; note lines that only restate size/model dropped).
function objFacts(o){
  const a=actual(o),h=a.h??o.dimensions.h?.cm??o.height_cm,prod=a.w!=null&&a.d!=null,dims=`W ${prod?num(a.w):dimension(o.dimensions.w)}${h!=null?` × H ${num(h)}`:''} × D ${prod?num(a.d):dimension(o.dimensions.d)}`;
  const model=a.model&&a.brand&&String(a.model).toLowerCase().includes(String(a.brand).toLowerCase())?a.model:[a.brand,a.model].filter(Boolean).join(' ');
  const words=[model,o.name].join(' ').toLowerCase().split(/[\s·（）()：:，,]+/).filter(Boolean).sort((x,y)=>y.length-x.length);
  const notes=String(o.source_note||'').split('\n').map(x=>x.replace(/^[・•\-]\s*/,'').trim()).filter(x=>{if(!x)return false;let r=x.toLowerCase().replace(/\d+(?:\.\d+)?(?:\s*×\s*\d+(?:\.\d+)?)+/g,'');for(const w of words)r=r.split(w).join('');r=r.replace(/[\s·・，,。（）()：:\-–]+/g,'');return /\d/.test(r)||r.length>4;});
  return {dims,model,notes};
}
// ctx = the elevation (title + spec): its drawing and zone list carry the detail, so only note lines with a number it doesn't show stay.
function objInfo(o,ctx){
  const title=ctx.title,nums=x=>String(x).match(/\d+(?:\.\d+)?/g)||[],known=new Set(nums(JSON.stringify([ctx.spec,ctx.views?.map(v=>v.spec),ctx.hardware,ctx.rationale]||'')));
  const f=objFacts(o);nums(f.dims).forEach(v=>known.add(v));f.notes=f.notes.filter(x=>{const n=nums(x);return !ctx.spec||n.some(v=>!known.has(v));});
  const segs=String(title||'').split(' · '),base=o.name.replace(/\s+[A-Z/]+$/,'');
  const named=[o.name,base,o.name.split(' · ')[0]].some(n=>segs.some(g=>g.endsWith(n)));
  const model=f.model&&!o.name.includes(f.model)?f.model:'';
  return `<div class="obj-info">${named?'':`<b class="oi-name">${esc(o.name)}</b>`}<div class="oi-size">${f.dims}<span>cm</span></div>${model?`<p class="oi-model">${withLinks(esc(model))}</p>`:''}${f.notes.length?`<ul class="oi-notes">${f.notes.map(x=>`<li>${withLinks(esc(x))}</li>`).join('')}</ul>`:''}${riskBox(o.risks)}</div>`;
}
// Objects without an elevation: the same facts as a small card, with the way back to the room.
function objectCard(o){
  const r=room(o.room_id);
  return `<article class="obj-card obj-compact"><div class="oc-head"><h3>${esc(o.name)}${catFor(o)}</h3><button type="button" class="obj-back" data-open-room="${esc(r.id)}">← ${esc(tf('回到{name}',{name:r.name}))}</button></div>${objInfo(o,{title:o.name})}</article>`;
}
// R168: finishes (laminate / paint) — chips with a picture icon on rooms, objects and home; tap = sample photo dialog.
const IMG_SVG='<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="9" cy="9.5" r="1.8" fill="currentColor"/><path d="M4 18l5-5 3.5 3.5L15 14l5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
const finLabel=f=>f.spec;
// R174: warm the finish photos once the page is idle so the first tap is instant.
(window.requestIdleCallback||(f=>setTimeout(f,1500)))(()=>(project.finishes||[]).forEach(f=>{const i=new Image();i.src=f.img;}));
function finishBlock(list){if(!list.length)return '';return `<section class="finishes"><h3>${esc(t('材質'))}</h3><ul>${list.map(f=>`<li><button type="button" class="fin" data-photo="${esc(f.id)}" title="${esc(t('看樣板照片'))}"><span class="fin-ico">${IMG_SVG}</span><span class="fin-label">${esc(t(f.label))}</span><span class="fin-code">${esc(finLabel(f))}</span></button></li>`).join('')}</ul></section>`;}
const finishesFor=({room:r,obj:o})=>(project.finishes||[]).filter(f=>o?f.objects.includes(o):f.rooms.includes(r));
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-photo]');if(!b)return;const f=(project.finishes||[]).find(x=>x.id===b.dataset.photo);if(!f)return;e.preventDefault();
  $('#photo-title').textContent=t(f.label);$('#photo-caption').innerHTML=`${esc(finLabel(f))}${f.url?` · <a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(t('官網'))} ↗</a>`:''}`;{const im=$('#photo-image');im.classList.add('loading');im.onload=im.onerror=()=>im.classList.remove('loading');im.removeAttribute('src');im.src=f.img;if(im.complete&&im.naturalWidth)im.classList.remove('loading');}$('#photo-image').alt=finLabel(f);$('#photo-dialog').showModal();});
function renderDetails(){
  const box=$('#details-content');
  if(isHome(roomId)){$('#elevation-slot').innerHTML='';box.innerHTML=roomId===SMART?'':homeCards()+finishBlock(project.finishes||[]);}
  else{const o=objectId&&object(objectId),elev=elevationBlock();box.innerHTML=o?finishBlock(finishesFor({obj:o.id}))+(elev?'':objectCard(o)):roomCard(room(roomId));$('#elevation-slot').innerHTML=elev;bindElevation();}
  $$('#details-content [data-open-room]').forEach(b=>b.onclick=()=>{const home=isHome(roomId);selectRoom(b.dataset.openRoom);if(home)scrollTo($('#main-panel'));});
  $$('#details-content [data-open-object]').forEach(b=>b.onclick=()=>{selectObject(b.dataset.openObject);scrollTo($('#elevation')||$('#details-content'));});
  $$('#details-content [data-research]').forEach(b=>b.onclick=()=>openResearch(b.dataset.research));
  $$('#details-content [data-room-power]').forEach(b=>b.onclick=()=>{const net=isNetKind(powerPoint(b.dataset.roomPower)?.kind);if(!(net?showNet:showPower))$(net?'#toggle-net':'#toggle-power').click();selectPower(b.dataset.roomPower);$('#main-panel').scrollIntoView({behavior:'smooth',block:'start'});});
}
const REV=[[3,'R02'],[6,'R03'],[7,'R04'],[8,'R05'],[9,'R06'],[11,'R07'],[12,'R08'],[13,'R09'],[14,'R10'],[15,'R11'],[16,'R12'],[18,'R13'],[19,'R14'],[20,'R15'],[21,'R16'],[22,'R17'],[23,'R18'],[24,'R19'],[25,'R20'],[26,'R21'],[27,'R22'],[28,'R23'],[29,'R24'],[30,'R25'],[31,'R26'],[32,'R27'],[33,'R28'],[34,'R29'],[35,'R30'],[36,'R31'],[37,'R32'],[39,'R33'],[42,'R34'],[43,'R35'],[44,'R36'],[45,'R37'],[46,'R38'],[47,'R39'],[48,'R40'],[49,'R41'],[50,'R42'],[51,'R43'],[52,'R44'],[53,'R45'],[54,'R46'],[55,'R47'],[56,'R48'],[57,'R49'],[58,'R50'],[59,'R51'],[60,'R52'],[61,'R53'],[62,'R54'],[63,'R55'],[64,'R56'],[65,'R57'],[66,'R58'],[67,'R59'],[68,'R60'],[69,'R61'],[70,'R62'],[71,'R63'],[72,'R64'],[73,'R65'],[75,'R66'],[76,'R68'],[77,'R69'],[78,'R70'],[79,'R71'],[80,'R72'],[81,'R73'],[82,'R74'],[83,'R75'],[84,'R76'],[85,'R77'],[86,'R78'],[87,'R79'],[88,'R80'],[89,'R81'],[90,'R82'],[91,'R83'],[92,'R84'],[93,'R85'],[94,'R86'],[95,'R87'],[96,'R88'],[97,'R89'],[98,'R90'],[99,'R91'],[100,'R92'],[101,'R93'],[102,'R94'],[103,'R95'],[104,'R96'],[105,'R97'],[106,'R98'],[107,'R99'],[108,'R100'],[109,'R101'],[110,'R102'],[111,'R103'],[112,'R104'],[113,'R105'],[114,'R106'],[115,'R107'],[116,'R108'],[117,'R109'],[118,'R110'],[119,'R111'],[120,'R112'],[121,'R113'],[122,'R114'],[123,'R115'],[124,'R116'],[125,'R117'],[126,'R118'],[127,'R119'],[128,'R120'],[129,'R121'],[130,'R122'],[131,'R123'],[132,'R124'],[133,'R125'],[134,'R126'],[135,'R127'],[136,'R128'],[137,'R129'],[138,'R130'],[139,'R131'],[140,'R132'],[141,'R133'],[142,'R134'],[143,'R135'],[144,'R136'],[145,'R137'],[146,'R138'],[147,'R139'],[148,'R140'],[149,'R141'],[150,'R142'],[151,'R143'],[152,'R144'],[153,'R145'],[154,'R146'],[155,'R147'],[156,'R148'],[157,'R149'],[158,'R150'],[159,'R151'],[160,'R152'],[161,'R153'],[162,'R154'],[163,'R155'],[164,'R156'],[165,'R157'],[166,'R158'],[167,'R159'],[168,'R160'],[169,'R161'],[170,'R162'],[171,'R163'],[172,'R164'],[173,'R165'],[174,'R166'],[175,'R167'],[176,'R168'],[177,'R169'],[178,'R170'],[179,'R171']];
function buildReference(){
  $('#change-list').innerHTML='';void project.changes.map(c=>`<div class="change-item"><span>${esc(c.id)} / ${REV.find(([n])=>Number(c.id.slice(1))<=n)?.[1]||'R172'}</span>${esc(c.text)}</div>`).join('');
}
$('#toggle-dims').onclick=()=>{showDims=!showDims;$('#toggle-dims').classList.toggle('active',showDims);$('#toggle-dims').setAttribute('aria-pressed',String(showDims));renderDimensions();$('#selected-dimensions').style.display=showDims?'':'none';};
$('#toggle-light').onclick=()=>{showLight=!showLight;const u=new URL(location.href);if(showLight)u.searchParams.set('light','1');else u.searchParams.delete('light');history.replaceState(null,'',u.pathname+u.search+u.hash);syncLangLinks();hideTip();renderLightLayer();};
$('#toggle-power').onclick=()=>{showPower=!showPower;powerId=null;const u=new URL(location.href);if(showPower)u.searchParams.set('power','1');else u.searchParams.delete('power');history.replaceState(null,'',u.pathname+u.search+u.hash);syncLangLinks();hideTip();renderInspector();renderDetails();};
$('#toggle-net').onclick=()=>{showNet=!showNet;powerId=null;const u=new URL(location.href);if(showNet)u.searchParams.set('net','1');else u.searchParams.delete('net');history.replaceState(null,'',u.pathname+u.search+u.hash);syncLangLinks();hideTip();renderInspector();renderDetails();};
$('#show-source').onclick=()=>{$('#source-dialog').showModal();};$('#close-source').onclick=()=>$('#source-dialog').close();$('#close-photo').onclick=()=>$('#photo-dialog').close();$('#photo-dialog').addEventListener('click',e=>{if(e.target===$('#photo-dialog'))e.target.close();});
$$('[data-source]').forEach(b=>b.onclick=()=>{$$('[data-source]').forEach(x=>x.classList.toggle('active',x===b));$('#source-image').src=originalSources[b.dataset.source];$('#source-caption').textContent=b.dataset.source==='new'?t('原圖標註為 mm。'):t('原始格局；原 PDF 左右鏡像。');});
$('#source-dialog').addEventListener('click',e=>{if(e.target===$('#source-dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}});
// The plan has no zoom of its own: it always fits its container width, and the browser's page zoom / pinch handles magnification.
window.addEventListener('scroll',hideTip,{passive:true});$('#plan-stage').addEventListener('pointerleave',hideTip);
$('#kitchen-version').addEventListener('click',e=>{const b=e.target.closest('[data-kitchen-version]');if(b)chooseKitchenVersion(b.dataset.kitchenVersion);});
$('#layout-version').addEventListener('click',e=>{const b=e.target.closest('[data-layout-version]');if(b)chooseLayout(b.dataset.layoutVersion);});
$('#guest-version').addEventListener('click',e=>{const b=e.target.closest('[data-guest-version]');if(b)chooseGuestVersion(b.dataset.guestVersion);});
$('#master-version').addEventListener('click',e=>{const b=e.target.closest('[data-master-version]');if(b)chooseMasterVersion(b.dataset.masterVersion);});
$('#kid-stage')?.addEventListener('click',e=>{const b=e.target.closest('[data-kid-stage-btn]');if(!b)return;selectedVersions.kidStage=b.dataset.kidStageBtn;const u=new URL(location.href),v=kidVersion();if(b.dataset.kidStageBtn!==v?.stages?.[0]?.id)u.searchParams.set('kidstage',b.dataset.kidStageBtn);else u.searchParams.delete('kidstage');history.replaceState(null,'',u.pathname+u.search+u.hash);syncLangLinks();selectRoom(roomId,{keepObject:true});});
$('#study-version').addEventListener('click',e=>{const b=e.target.closest('[data-study-version]');if(b)chooseStudyVersion(b.dataset.studyVersion);});
$('#kid-version').addEventListener('click',e=>{const b=e.target.closest('[data-kid-version]');if(b)chooseKidVersion(b.dataset.kidVersion);});
$('.brand').addEventListener('click',e=>{e.preventDefault();selectRoom('floor');});
// Static shell text: translate text nodes and a few attributes, remembering the Chinese source per node.
const DYNAMIC='#photo-title,#photo-caption,#light-legend,#light-block,#smart-block,#brief-list,#todo-all,#todo-badge,#smart-record,#power-legend,#power-layer,#inspector,#details-content,#elevation-slot,#tabs,#room-labels,#tooltip,#change-list,#kitchen-version,#drawing-title,#source-caption,#todo-count,#todo-list,#research-title,#research-content,script,style';
const staticText=new Map(),staticAttr=new Map();
function applyStatic(){
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement?.closest(DYNAMIC)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
  for(let n;(n=walker.nextNode());){if(!staticText.has(n)){if(!CJK.test(n.nodeValue))continue;staticText.set(n,n.nodeValue);}const src=staticText.get(n),m=src.match(/^(\s*)([\s\S]*?)(\s*)$/);n.nodeValue=m[1]+t(m[2])+m[3];}
  for(const el of document.querySelectorAll('[aria-label],[placeholder],[title],[alt]'))for(const a of ['aria-label','placeholder','title','alt']){if(!el.hasAttribute(a)||el.closest(DYNAMIC))continue;const key=el;if(!staticAttr.has(key))staticAttr.set(key,{});const store=staticAttr.get(key);if(!(a in store)){const v=el.getAttribute(a);if(!CJK.test(v))continue;store[a]=v;}el.setAttribute(a,t(store[a]));}
  document.documentElement.lang=LANG==='en'?'en':'zh-Hant';document.title=t('SKG 空間規劃');
  $('.edition b').textContent=project.project.revision;
  $$('[data-lang]').forEach(a=>{const on=a.dataset.lang===LANG;a.classList.toggle('active',on);a.setAttribute('aria-current',on?'true':'false');const u=new URL(location.href);u.searchParams.set('lang',a.dataset.lang);a.href=u.pathname+u.search+u.hash;});
}
function setLang(next){
  if(next===LANG)return;LANG=next;project=withLayout(localize(projectSource));
  const u=new URL(location.href);if(LANG==='en')u.searchParams.set('lang','en');else u.searchParams.delete('lang');history.replaceState(null,'',u.pathname+u.search+u.hash);
  for(const id of ['#room-zones','#room-labels','#object-fills','#object-hits'])$(id).replaceChildren();
  applyStatic();buildTabs();buildPlan();buildReference();renderKitchenVersion();selectRoom(roomId,{keepObject:true});if(!$('#brief-panel').hidden)renderBrief();if(!$('#todo-panel').hidden)renderTodoPanel();if($('#research-dialog').open)renderResearch(researchId);
}

// R43 💡 key points: project.briefing [{text, go:[{room, kitchen?, guest?, object?}]}]; list maintained by hand.
function goLabel(g){if(g.label)return t(g.label);if(g.point){const pp=powerPoint(g.point);if(pp)return `${pp.code}`;}const r=room(g.room);let n=r?r.name:g.room;const v=g.kitchen?kitchenVersions().find(x=>x.id===g.kitchen):g.guest?guestVersions().find(x=>x.id===g.guest):null;return v?`${n} · ${shortV(v.name)}`:n;}
// R174: the model after 「：」 (up to 「（」) is bold.
function briefText(x){const m=/^(.*?[：:]\s?)([^（(]+)(.*)$/.exec(x);return m?`${esc(m[1])}<strong>${esc(m[2].trim())}</strong>${m[3]?(m[3][0]==='('?' ':'')+esc(m[3]):''}`:esc(x);}
function renderBrief(){const ol=$('#brief-list');if(!ol)return;ol.innerHTML=(project.briefing||[]).map((b,i)=>`<li><span>${briefText(b.text)}</span><span class="brief-go">${(b.go||[]).map((g,j)=>g.photo?`<button type="button" class="tool brief-photo" data-photo="${esc(g.photo)}"><span class="fin-ico">${IMG_SVG}</span>${esc(t('照片'))}</button>`:g.usb?`<button type="button" class="tool" data-usb-list>${esc(t('清單'))}</button>`:g.href?`<a class="tool" href="${esc(g.href)}?lang=${LANG}" target="_blank" rel="noopener">${esc(t('清單'))}</a>`:`<button type="button" class="tool" data-brief="${i}:${j}">${esc(goLabel(g))} →</button>`).join('')}</span></li>`).join('');}
function syncHdr(){for(const[pn,bn]of[['#brief-panel','#brief-btn'],['#todo-panel','#todo-btn'],['#size-panel','#size-btn']]){const p=$(pn),b=$(bn);if(p&&b){b.setAttribute('aria-expanded',String(!p.hidden));b.classList.toggle('active',!p.hidden);}}}
function toggleBrief(open){const p=$('#brief-panel'),b=$('#brief-btn');if(!p)return;open=open??p.hidden;if(open){renderBrief();$('#todo-panel')&&($('#todo-panel').hidden=true);$('#size-panel')&&($('#size-panel').hidden=true);}p.hidden=!open;b.setAttribute('aria-expanded',String(open));syncHdr();}
// R45: go.object selects that object after room/scheme (hash #object-…) and its elevation (first view) is scrolled into view.
function jumpBrief(i,j){const g=project.briefing?.[i]?.go?.[j];if(!g)return;toggleBrief(false);
 if(g.layer||g.point){const pp=g.point&&powerPoint(g.point),net=pp?isNetKind(pp.kind):g.layer==='net';if(!(net?showNet:showPower))$(net?'#toggle-net':'#toggle-power').click();if(pp){selectRoom(powerRoom(pp)||'floor');selectPower(pp.id);}else selectRoom(g.room||'floor');$('#main-panel')?.scrollIntoView({behavior:'smooth',block:'start'});return;} // R157: go.point / go.layer
 if(g.kitchen)chooseKitchenVersion(g.kitchen);if(g.guest)chooseGuestVersion(g.guest);
 if(g.object&&object(g.object)){delete elevView[g.object];selectObject(g.object);}else{selectRoom(g.room);const id=elevId();if(id&&elevView[id]){delete elevView[id];refreshElevation();}}
 const target=$('#elevation')||$('#main-panel');target?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth',block:'start'});}
$('#brief-btn')?.addEventListener('click',()=>toggleBrief());$('#brief-close')?.addEventListener('click',()=>toggleBrief(false));
// go.usb: list of sockets flagged p.usb (swap for USB-C sockets) in #usb-dialog.
function openUsbList(){const ps=powerPoints().filter(p=>p.usb),rn=p=>{const r=room(powerRoom(p));return r?r.name:'';};$('#usb-body').innerHTML=`<table class="usb-table"><thead><tr><th>${esc(t('房間'))}</th><th>${esc(t('位置'))}</th><th>${esc(t('現在'))}</th></tr></thead><tbody>${ps.map(p=>`<tr><td>${esc(t(rn(p)))}</td><td>${esc(t(p.place))}</td><td>${esc(t((p.gang||1)>1?'雙孔':'單孔'))}${(p.plates||1)>1?` ×${p.plates}`:''}</td></tr>`).join('')}</tbody></table>`;$('#usb-dialog').showModal();}
$('#close-usb')?.addEventListener('click',()=>$('#usb-dialog').close());$('#usb-dialog')?.addEventListener('click',e=>{if(e.target===$('#usb-dialog'))e.target.close();});
$('#brief-list')?.addEventListener('click',e=>{if(e.target.closest('[data-usb-list]')){openUsbList();return;}const b=e.target.closest('[data-brief]');if(b){const[i,j]=b.dataset.brief.split(':').map(Number);jumpBrief(i,j);}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#brief-panel').hidden)toggleBrief(false);if(e.key==='Escape'&&!$('#todo-panel').hidden)toggleTodoPanel(false);});
// R73 ☑ all open todos across rooms (things the owner must go see / choose), grouped by room in tab order.
function allOpenTodos(){return (project.todos||[]).filter(x=>x.status!=='done').sort(byPrio);}
function renderTodoBadge(){const n=allOpenTodos().length,b=$('#todo-badge');if(b)b.textContent=n?String(n):'';}
let todoKind='all';
function renderTodoPanel(){const box=$('#todo-all');if(!box)return;const all=allOpenTodos(),open=todoKind==='all'?all:all.filter(x=>(x.kind||'furn')===todoKind);$$('[data-todo-kind]').forEach(b=>{const k=b.dataset.todoKind;b.setAttribute('aria-pressed',String(k===todoKind));const n=k==='all'?all.length:all.filter(x=>(x.kind||'furn')===k).length;b.querySelector('i').textContent=n;});const order=['floor',...project.rooms.map(r=>r.id),SMART];const ids=[...new Set([...order.filter(id=>open.some(x=>x.room===id)),...open.map(x=>x.room)])];
 const pinned=open.filter(x=>x.pin);const pinHtml=pinned.length?`<section class="todo-group todo-pinned"><div class="todo-group-head"><h3>${esc(t('重要'))}</h3></div><ul class="todo-list">${pinned.map(todoLi).join('')}</ul></section>`:'';box.innerHTML=pinHtml+ids.map(id=>{const r=room(id),name=id===SMART?t('智能家居'):id==='floor'?t('全屋'):(r?r.name:id);return `<section class="todo-group"><div class="todo-group-head"><h3>${esc(name)}</h3><button type="button" class="tool" data-todo-room="${esc(id)}">${esc(t('看房間'))} →</button></div><ul class="todo-list">${open.filter(x=>x.room===id&&!x.pin).map(todoLi).join('')}</ul></section>`;}).filter(h=>!/<ul class="todo-list"><\/ul>/.test(h)).join('')||(pinHtml?'':`<p>${esc(t('無待拍板'))}</p>`);}
function toggleTodoPanel(open){const p=$('#todo-panel'),b=$('#todo-btn');if(!p)return;open=open??p.hidden;if(open){toggleBrief(false);$('#size-panel')&&($('#size-panel').hidden=true);renderTodoPanel();}p.hidden=!open;b.setAttribute('aria-expanded',String(open));syncHdr();}

// R109: size list panel (🛋) — big furniture & appliances, W × H × D (product size when known).
function renderSizePanel(){const box=$('#size-all');if(!box)return;const ids=(project.sizeList||[]).filter(id=>project.objects.some(o=>o.id===id));const rooms=[...new Set(ids.map(id=>project.objects.find(o=>o.id===id).room_id))];
 box.innerHTML=rooms.map(rid=>{const r=room(rid);return `<section class="todo-group"><div class="todo-group-head"><h3>${esc(r?r.name:rid)}</h3></div><ul class="size-list">${ids.map(id=>object(id)).filter(o=>o&&o.room_id===rid).map(o=>{const f=objFacts(o);return `<li><button type="button" class="size-row" data-size-obj="${esc(o.id)}"><span class="size-name">${esc(o.name)}</span><span class="size-dims">${esc(f.dims)}</span>${f.model&&!o.name.includes(f.model)?`<span class="size-model">${esc(f.model)}</span>`:''}</button></li>`;}).join('')}</ul></section>`;}).join('');}
function toggleSizePanel(open){const p=$('#size-panel'),b=$('#size-btn');if(!p)return;open=open??p.hidden;if(open){toggleBrief(false);toggleTodoPanel(false);renderSizePanel();}p.hidden=!open;b.setAttribute('aria-expanded',String(open));syncHdr();}
$('#size-btn')?.addEventListener('click',()=>toggleSizePanel());$('#size-close')?.addEventListener('click',()=>toggleSizePanel(false));$('#size-all')?.addEventListener('click',e=>{const b=e.target.closest('[data-size-obj]');if(!b)return;toggleSizePanel(false);selectObject(b.dataset.sizeObj,{scroll:true});});
$('#todo-btn')?.addEventListener('click',()=>toggleTodoPanel());$('#todo-filter')?.addEventListener('click',e=>{const b=e.target.closest('[data-todo-kind]');if(!b)return;todoKind=b.dataset.todoKind;renderTodoPanel();});$('#todo-close')?.addEventListener('click',()=>toggleTodoPanel(false));
$('#todo-all')?.addEventListener('click',e=>{const r=e.target.closest('[data-research]');if(r){openResearch(r.dataset.research);return;}const g=e.target.closest('[data-todo-room]');if(g){toggleTodoPanel(false);selectRoom(g.dataset.todoRoom);$('#main-panel')?.scrollIntoView({behavior:'smooth',block:'start'});}});
renderTodoBadge();
// To-do + research: project.todos [{id, room ('floor' = whole home), text, research?, status open|done}], project.research {id: {title, updated, summary, body (md subset), sources [{title,url}]}}.
// List sits under the plan card for the selected room; 調研 opens #research-dialog, URL ?research=<id>.
// Smart-home tab body: summary + 完整調研, one <details> per category (closed), options with verdict badges and nested 細節 (md). Opening / hovering a category filters the plan to its kinds.
const VERDICT={pick:'選',alt:'備選',no:'不選'};
function renderSmart(){const box=$('#smart-block');if(!box)return;const s=project.smart,on=roomId===SMART&&!!s;box.hidden=!on;if(!on){box.innerHTML='';return;}
 const rid=s.research&&project.research?.[s.research]?s.research:null;
 box.innerHTML=`<div class="smart-head"><p class="smart-summary">${mdInline(esc(s.summary||''))}</p>${rid?`<button type="button" class="research-link" data-research="${esc(rid)}">${esc(t('完整調研 ↗'))}</button>`:''}</div>`+(s.categories||[]).map(c=>`<details class="smart-cat" data-smart-cat="${esc(c.id)}"${smartCat===c.id?' open':''}><summary><span class="smart-cat-kinds" aria-hidden="true">${(c.kinds||[]).map(k=>`<i class="pk pk-${esc(k)}"></i>`).join('')}</span><span class="smart-cat-text"><b>${esc(c.name)}</b>${c.pick?`<span class="smart-cat-pick">${esc(c.pick)}</span>`:''}</span><span class="summary-plus" aria-hidden="true">＋</span></summary><ul class="smart-opts">${(c.options||[]).map(o=>`<li class="smart-opt"><div class="smart-opt-row"><span class="verdict verdict-${esc(o.verdict)}">${esc(t(VERDICT[o.verdict]||o.verdict))}</span><b>${esc(o.name)}</b></div>${o.summary?`<p class="smart-opt-sum">${mdInline(esc(o.summary))}</p>`:''}${o.details?`<details class="smart-more"><summary>${esc(t('細節'))}</summary><div class="research-md">${md(o.details)}</div></details>`:''}</li>`).join('')}</ul></details>`).join('');}
{const box=$('#smart-block');if(box){
 box.addEventListener('click',e=>{const b=e.target.closest('[data-research]');if(b)openResearch(b.dataset.research);});
 box.addEventListener('toggle',e=>{const d=e.target;if(!d.matches?.('.smart-cat'))return;const id=d.dataset.smartCat;if(d.open)smartCat=id;else if(smartCat===id)smartCat=[...box.querySelectorAll('.smart-cat[open]')].pop()?.dataset.smartCat||null;renderPowerLayer();},true);
 box.addEventListener('pointerover',e=>{if(e.pointerType==='touch')return;const id=e.target.closest('.smart-cat>summary')?.parentElement.dataset.smartCat||null;if(id!==smartHover){smartHover=id;renderPowerLayer();}});
 box.addEventListener('pointerleave',()=>{if(smartHover){smartHover=null;renderPowerLayer();}});}}
// R69: rooms show their todos at the top of the room card (待拍板); the block under the plan stays only for home / smart.
function renderTodos(){const box=$('#todo-block');if(!box)return;const items=roomId===SMART?(project.todos||[]).filter(x=>x.room===roomId&&x.status!=='done'):[];box.hidden=!items.length;$('#todo-count').textContent=items.length?String(items.length):'';
 $('#todo-list').innerHTML=items.map(todoLi).join('');}
function mdInline(s){return s.split(/(`[^`]+`)/).map(p=>p.length>1&&p[0]==='`'&&p.endsWith('`')?`<code>${p.slice(1,-1)}</code>`:p.replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')).join('');}
// Safe markdown subset: escape everything first, then ## / ### headings, - bullets (nest by 2 spaces), | tables | (first row = header), **bold**, `code`, [text](https://…).
function md(src){const lines=esc(src).split('\n'),out=[];let depth=0,i=0;const close=d=>{while(depth>d){out.push('</li></ul>');depth--;}};
 while(i<lines.length){const l=lines[i];let m;
  if((m=l.match(/^(\s*)- (.*)$/))){const d=Math.floor(m[1].length/2)+1;if(d>depth){while(depth<d){out.push('<ul><li>');depth++;}}else{close(d);out.push('</li><li>');}out.push(mdInline(m[2]));i++;continue;}
  close(0);
  if(/^&gt; /.test(l)){const boxes=[];while(i<lines.length&&/^&gt; /.test(lines[i])){const x=lines[i++].slice(5);if(!boxes.length||/^(⚠|💡)/u.test(x))boxes.push([]);boxes[boxes.length-1].push(x);}
   for(const b of boxes){const k=/^⚠/u.test(b[0])?' md-warn':/^💡/u.test(b[0])?' md-tip':'';out.push(`<div class="md-callout${k}" role="note">${b.map(x=>`<p>${mdInline(x)}</p>`).join('')}</div>`);}continue;}
  if(/^\s*\|/.test(l)){const rows=[];while(i<lines.length&&/^\s*\|/.test(lines[i]))rows.push(lines[i++]);const cells=r=>r.trim().replace(/^\||\|$/g,'').split('|').map(c=>mdInline(c.trim()));const body=rows.slice(1).filter(r=>!/^\s*\|[\s:|-]+\|?\s*$/.test(r));
   out.push(`<div class="md-table"><table><thead><tr>${cells(rows[0]).map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody>${body.map(r=>`<tr>${cells(r).map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);continue;}
  if((m=l.match(/^(#{2,3}) (.*)$/)))out.push(`<h${m[1].length+1}>${mdInline(m[2])}</h${m[1].length+1}>`);else if(l.trim())out.push(`<p>${mdInline(l)}</p>`);i++;}
 close(0);return out.join('');}
let researchId=null;
function renderResearch(id){const r=project.research?.[id];if(!r)return false;researchId=id;$('#research-title').textContent=r.title||id;
 $('#research-content').innerHTML=`${r.updated?`<p class="research-date">${esc(t('更新'))} ${esc(r.updated)}</p>`:''}${r.summary?`<p class="research-summary">${mdInline(esc(r.summary))}</p>`:''}<div class="research-md">${md(r.body||'')}</div>${(r.sources||[]).length?`<h3>${esc(t('來源'))}</h3><ol class="research-sources">${r.sources.map(s=>`<li><a href="${esc(/^https?:\/\//.test(s.url)?s.url:'#')}" target="_blank" rel="noopener noreferrer">${esc(s.title||s.url)}</a></li>`).join('')}</ol>`:''}`;return true;}
function setResearchURL(id){const u=new URL(location.href);if(id)u.searchParams.set('research',id);else u.searchParams.delete('research');history.replaceState(null,'',u.pathname+u.search+u.hash);syncLangLinks();}
function openResearch(id){const d=$('#research-dialog');if(!d||!renderResearch(id))return;if(!d.open)d.showModal();$('#research-content').scrollTop=0;setResearchURL(id);}
$('#todo-list')?.addEventListener('click',e=>{const b=e.target.closest('[data-research]');if(b)openResearch(b.dataset.research);});
$('#close-research')?.addEventListener('click',()=>$('#research-dialog').close());
$('#research-dialog')?.addEventListener('click',e=>{if(e.target===e.currentTarget)e.currentTarget.close();});
$('#research-dialog')?.addEventListener('close',()=>{researchId=null;setResearchURL(null);});
$$('[data-lang]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();setLang(a.dataset.lang);}));
applyStatic();syncKitchenURL();
buildTabs();buildPlan();buildReference();renderKitchenVersion();
const VIEW0=new URL(location.href).searchParams.get('view');const hash=decodeURIComponent(location.hash.slice(1));if(hash.startsWith('object-')&&object(hash.slice(7)))selectObject(hash.slice(7));else selectRoom(room(hash)||(hash===SMART&&project.smart)?hash:'floor');booting=false;{const id=elevId(),e=id&&elevationFor(id);if(VIEW0&&e?.views.some(v=>v.id===VIEW0)){elevView[id]=VIEW0;refreshElevation();}syncViewURL();}
{const rid=new URLSearchParams(location.search).get('research');if(rid)openResearch(rid);}
// Expose a read-only snapshot for focused QA and efficient future updates.
window.SKGAtlas={lang:()=>LANG,setLang,snapshot:()=>({roomId,objectId,showDims,showPower,showNet,powerId,selectedVersions:{...selectedVersions},project:structuredClone(project)})};
})();
