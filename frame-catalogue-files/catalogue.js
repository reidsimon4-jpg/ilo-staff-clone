
'use strict';
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
const paths={
 bed:'M2 19V5m0 9h20v5M2 17h20m-10-3V8h6q4 0 4 4v2M5 11V8h4v3Z',
 bath:'M2 12h20m-19 0v2a5 5 0 0 0 5 5h8a5 5 0 0 0 5-5v-2M6 19l-1 2m13-2 1 2M5 12V6a3 3 0 0 1 6 0m-2 1h4',
 floor:'M3 3h18v18H3ZM3 13h5m5 0h8M11 3v5m4 5v8',
 arrow:'M5 12h14m-5-5 5 5-5 5',
 bag:'M5 7h14l1.5 14h-17L5 7Zm3.5 2V6a3.5 3.5 0 0 1 7 0v3',
 compare:'M9 4H4a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5V4Zm6 0h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5V4Zm-3-2v20',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5m0-9v.4',
 search:'M18.5 10.5a8 8 0 1 1-16 0 8 8 0 1 1 16 0Zm-2 5.9 5 5',
 sort:'M7 4v16m-4-4 4 4 4-4m6 4V4m-4 4 4-4 4 4',
 down:'m6 9 6 6 6-6',check:'m4 12 5 5L20 6',close:'m5 5 14 14M5 19 19 5',
 cube:'m12 2 9 5v10l-9 5-9-5V7Zm0 20V12m-9-5 9 5 9-5M7.5 4.5l9 5',
 picture:'M3 4h18v16H3Z M3 16l5-5 4 4 3-3 6 6 M14 8a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0',expand:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
 size:'M3 3h18v18H3ZM3 9h4V3m14 12h-4v6M3 15h4v6m14-12h-4V3',
 plus:'M5 12h14M12 5v14', minus:'M5 12h14',reset:'M3 11A9 9 0 1 1 6 19M3 4v7h7',
 trash:'M3 6h18M9 6V3h6v3M5 6l1.5 15h11L19 6m-9 4v7m4-7v7',
 chat:'M3.5 17a9.7 9.7 0 1 1 3.7 3.5L2 22Zm5-10c-1 1-1 3 1.6 6 2.1 2.2 5 3.4 6.6 2.1l.8-1.4-3-1.6-1 1c-1.3-.8-2-1.4-2.8-2.7l1-1L10 6.6Z',
 copy:'M8 8h13v13H8zM3 15V3h12'
};
function icon(s){return `<svg aria-hidden="true" class="ico" viewBox="0 0 24 24"><path d="${paths[s]}"/></svg>`}
$$('[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon))
const fmt=(n,d=0)=>n.toLocaleString("en-US",{maximumFractionDigits:d,minimumFractionDigits:d});
const rp=n=>'Rp '+fmt(n);
const get=id=>frames.find(m=>m.id===id);
const kinds={single:'Single-storey',multi:'Multi-storey',display:'Display'};
const dim=(m,full=false)=>m.dims.slice(0,full?3:2).map(n=>fmt(n,full?2:1)).join(' × ')+' m';
const photo=(m,lazy=false,full=false)=>`<img src="/frame-catalogue-files/assets/finished/${m.id}${full?'':'-sm'}.webp" alt="${m.display} finished concept" width="${full?1536:768}" height="${full?1024:512}" ${lazy?'loading="lazy"':''}>`;
const frameImage=m=>`<img src="/frame-catalogue-files/assets/${m.id}.webp" alt="${m.display} steel frame" width="1056" height="660">`;
const check=m=>m.id==='tiny'?'Scale inferred. Confirm dimensions before ordering.':['colorado','anson','penstemon','manlove','balousek'].includes(m.id)?'Some beam and post sections need confirmation.':'Confirm dimensions and site requirements.';
const deposit=n=>Math.round(n/10);
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const modal=$('#modal'),body=$('#dialog-content');
let selected=[],cart={},filter='all',viewer=null,noticeTimer,lead={town:'',region:'Bali',scope:'Frame supply',name:'',note:''};
try{
 const old=JSON.parse(localStorage.getItem('iloConcepts.v1')||'{}');
 if(Array.isArray(old.selected))selected=frames.filter(m=>old.selected.includes(m.id)).map(m=>m.id).slice(0,3);
 for(const m of frames){const q=old.cart?.[m.id];if(Number.isInteger(q)&&q>0&&q<=999)cart[m.id]=q;}
}catch{}
function notify(t){const n=$('#notice');n.textContent=t;n.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>n.hidden=true,3200)}
function buy(m){return `<button class="btn small" data-do="buy" data-id="${m.id}" aria-label="${cart[m.id]?'Review order for':'Buy now ·'} ${m.display}">${icon('bag')}${cart[m.id]?'In order':'Buy now'}</button>`}

const areaLabel=n=>fmt(n,1)+' m²';
const scopeLabel=m=>m.id==='loretta'?'Framed levels':m.id==='booth'?'Footprint':'Gross floor area';
const roomLabel=m=>({ruby:'Published counts',anson:'Published counts',penstemon:'Baths proposed',loretta:'Mixed use',booth:'Display only'})[m.id]||'Proposed rooms';
const countText=(n,s)=>n+' '+s+(n===1?'':'s');
const roomsText=m=>m.id==='loretta'?'Rooms vary by unit':m.id==='booth'?'Beds & baths N/A':countText(m.plan.beds,'bed')+' · '+countText(m.plan.baths,'bath');
const roomCount=(m,key)=>m.plan[key]??(m.id==='loretta'?'Varies by unit':'N/A');
function specs(m){
 const p=m.plan;
 return `<div class="spec planspec"><span title="${scopeLabel(m)} · estimate">${icon('size')}≈ ${areaLabel(p.area)}</span>${p.beds!=null?`<span>${icon('bed')}${countText(p.beds,'bed')}</span><span>${icon('bath')}${countText(p.baths,'bath')}</span>`:`<span>${roomsText(m)}</span>`}</div>`
}
function planButton(m){
 return `<button class="textlink planlink" data-do="plan" data-id="${m.id}" aria-label="View ${m.display} floor plan">${icon('floor')}Floor plan${m.plan.levels.length>1?'s':''}${icon('arrow')}</button>`
}
function planNotes(m){
 const p=m.plan, link=(url,t)=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${t}</a>`;
 const sources={
 ruby:()=>link(p.ref,'Scottsdale’s Ruby')+' lists three bedrooms and two bathrooms.',
 anson:()=>link(p.ref,'The designer')+' lists one bedroom, one bathroom and 85.3 m² of living space.',
 penstemon:()=>link(p.ref,'Scottsdale’s Hayden')+' lists three bedrooms. The two bathrooms are proposed.',
 loretta:()=>`The ${link(p.ref,'whole development')} covers about 4,500 m². Apartment examples include ${link(p.units[0],'1 bed and 1 bath')} and ${link(p.units[1],'2 beds, 1 bath and a WC')}.`,
 booth:()=>'Bedrooms and bathrooms do not apply to a display stand.'
 };
 const summary=sources[m.id]?.()||'Bedroom and bathroom counts are proposed.';
 return `<div class="plannotes"><p>${esc(p.note)} ${summary}</p><p>Concept plan traced from the steel frame. ${m.id==='booth'?'':'Room positions are illustrative. '}Openings are indicative and may be incomplete. Confirm the layout before ordering.</p></div>`
}
function levelTabs(m,n){
 if(m.plan.levels.length===1)return '';
 return `<div class="levels" role="group" aria-label="Select floor">${m.plan.levels.map((l,k)=>`<button data-do="level" data-id="${m.id}" data-level="${k}" aria-pressed="${k===n}">${l.name}</button>`).join('')}</div>`
}
function levelTitle(m,n){
 const l=m.plan.levels[n];
 const extra=m.plan.levels.length>1?' · ≈ '+areaLabel(m.plan.area)+' total':'';
 return `<strong>${l.name}</strong> · ≈ ${areaLabel(l.area)}<small>${roomsText(m)}${extra} · ${roomLabel(m)}</small>`
}
function drawing(m,n){
 const l=m.plan.levels[n];
 return `<img class="drawing" src="${l.file}?v=5" alt="${esc(m.display+' · '+l.name+' · '+areaLabel(l.area)+' · '+l.rooms.join(', '))}" width="${l.w}" height="${l.h}"><span class="sheetwait" aria-hidden="true">Loading floor plan…</span>`
}
function planState(e){
 const img=e.target;
 if(!img.classList?.contains('drawing'))return;
 img.dataset.state=e.type;
}
document.addEventListener('load',planState,true);
document.addEventListener('error',planState,true);
function planView(m,n){
 return `<section id="planview" hidden aria-label="Concept floor plan">
 ${levelTabs(m,n)}
 <div class="floorhead" aria-live="polite">${levelTitle(m,n)}</div>
 <button class="sheet" data-do="openSheet" data-id="${m.id}" data-level="${n}" aria-label="Enlarge ${m.display} floor plan">${drawing(m,n)}</button>
 <button class="textlink expandplan" data-do="openSheet" data-id="${m.id}" data-level="${n}">${icon('expand')}Enlarge plan</button>
 </section>`
}
function selectLevel(m,n){
 $$('.levels button').forEach(btn=>btn.setAttribute('aria-pressed',Number(btn.dataset.level)===n));
 $('.floorhead').innerHTML=levelTitle(m,n);
 const large=$('#sheetbox');
 const sheet=large||$('.sheet');
 sheet.innerHTML=drawing(m,n);
 $$('[data-do="openSheet"],[data-do="backPlan"]').forEach(b=>b.dataset.level=n);
 if(large)scaleSheet(1);
}
function scaleSheet(factor){
 const box=$('#sheetbox'),img=box.querySelector('img');
 const prior=Number(box.dataset.factor)||1,zoom=Math.min(5,Math.max(1,factor));
 const x=(box.scrollLeft+box.clientWidth/2)/prior,y=(box.scrollTop+box.clientHeight/2)/prior;
 box.dataset.factor=zoom;
 img.style.width=img.style.height=(zoom*100)+'%';
 box.scrollLeft=x*zoom-box.clientWidth/2;box.scrollTop=y*zoom-box.clientHeight/2;
 $('#fitPlan').textContent=Math.round(zoom*100)+'%';
 $('#smallerPlan').disabled=zoom===1;$('#biggerPlan').disabled=zoom===5;
}
function openSheet(m,n){
 panel('gallery fullplan',m.display+' · Floor plan',`<div class="planbar">
 ${levelTabs(m,n)}<div class="planzoom" role="group" aria-label="Drawing scale">
 <button data-do="scale" data-factor="0.66666667" id="smallerPlan" aria-label="Zoom out" disabled>${icon('minus')}</button>
 <button data-do="scale" data-factor="0" aria-label="Fit floor plan" id="fitPlan">100%</button>
 <button data-do="scale" data-factor="1.5" id="biggerPlan" aria-label="Zoom in">${icon('plus')}</button></div></div>
 <div class="floorhead" aria-live="polite">${levelTitle(m,n)}</div>
 <div id="sheetbox" data-factor="1" tabindex="0" role="region" aria-label="Use the zoom buttons, then drag or scroll to explore the drawing">${drawing(m,n)}</div>
 <div class="sheetfoot"><button class="secondary" data-do="backPlan" data-level="${n}" data-id="${m.id}">Back to details</button><div><b>${scopeLabel(m)} ≈ ${areaLabel(m.plan.area)}</b><small>Use + to zoom in, then drag to move around.</small></div></div>${planNotes(m)}`);
 const box=$('#sheetbox');let drag;
 box.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='mouse'||e.button||box.dataset.factor==='1')return;
  box.setPointerCapture(e.pointerId);drag=[e.clientX+box.scrollLeft,e.clientY+box.scrollTop]
 });
 box.addEventListener('pointermove',e=>{if(drag){box.scrollLeft=drag[0]-e.clientX;box.scrollTop=drag[1]-e.clientY}});
 box.addEventListener('lostpointercapture',()=>drag=null);
 box.addEventListener('dragstart',e=>e.preventDefault());
}

function card(m,i){
 return `<article class="card" data-card="${m.id}">
 <div class="catalogue-media"><button class="media" data-do="detail" data-id="${m.id}" aria-label="View ${m.display} finished concept and details">${photo(m,i>2)}<span class="image-label">Concept render</span></button>
 <button class="viewtag" data-do="frame" data-id="${m.id}" aria-label="View ${m.display} frame in 3D">${icon('cube')} 3D frame</button></div>
 <div class="pad">
 <div class="titleline"><h2><button data-do="detail" data-id="${m.id}">${m.display}</button></h2>
 <button class="tick" aria-label="Compare ${m.display}" data-do="pick" data-id="${m.id}" aria-pressed="false"><span class="box">${icon('check')}</span>Compare</button></div>
 ${specs(m)}
 <div class="planrow">${planButton(m)}<span>${roomLabel(m)}</span></div>
 <div class="sell"><button class="cost" aria-label="${m.display} frame total ${rp(m.price)}. See details" data-do="detail" data-id="${m.id}"><span>Frame only ${icon('info')}</span><strong>${rp(m.price)}</strong></button>
 ${buy(m)}</div></div></article>`
}
function display(){
 const q=$('#search').value.trim().toLowerCase();
 const rows=frames.filter(m=>(filter==='all'||filter===m.kind)&&[m.name,m.source,kinds[m.kind],roomsText(m),m.plan.beds?m.plan.beds+' bedroom '+m.plan.baths+' bathroom':''].join(' ').toLowerCase().includes(q));
 const sort=$('#sort').value;
 if(sort!=='featured')rows.sort({low:(a,b)=>a.price-b.price,high:(a,b)=>b.price-a.price,area:(a,b)=>a.plan.area-b.plan.area,big:(a,b)=>b.plan.area-a.plan.area,name:(a,b)=>a.display.localeCompare(b.display)}[sort]);
 $('.sort').classList.toggle('long',['low','high','area','big'].includes(sort));
 $('#result').textContent=`${rows.length} result${rows.length===1?'':'s'}`;
 $('#grid').innerHTML=rows.length?rows.map(card).join(''):`<div class="empty"><h2>No matching frames</h2><p>Try another name or view the full range.</p><button data-do="reset" class="secondary">Show all frames</button></div>`;
 $$('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.filter===filter));
 sync();
}
function sync(){
 try{localStorage.setItem('iloConcepts.v1',JSON.stringify({cart,selected}))}catch{}
 $('#cmpN').textContent=selected.length;
 $('#cartN').textContent=Object.values(cart).reduce((x,y)=>x+y,0);
 $$('[data-do="pick"]').forEach(b=>{
  let chosen=selected.includes(b.dataset.id);
  b.setAttribute('aria-pressed',chosen);b.closest('.card')?.classList.toggle('picked',chosen)
 });
 $$('#grid [data-do="buy"]').forEach(b=>{if(b.textContent.trim()!==(cart[b.dataset.id]?'In order':'Buy now'))b.outerHTML=buy(get(b.dataset.id))});
 $('#compareBar').hidden=!selected.length;
 document.body.classList.toggle('has-compare',!!selected.length);
 $('#shortList').innerHTML=selected.map(id=>`<button data-id="${id}" data-do="pick" aria-label="Remove ${get(id).display} from comparison">${photo(get(id))}<span>${get(id).display}</span>${icon('close')}</button>`).join('');
 $('#compareNow').textContent=selected.length>1?`Compare (${selected.length})`:'Select one more';
 $('#compareNow').disabled=selected.length<2;
}
function dispose(){viewer?.destroy();viewer=null}
function close(){dispose();modal.close();body.replaceChildren()}
modal.addEventListener('cancel',e=>{e.preventDefault();close()});
modal.addEventListener('click',e=>{if(e.target===modal)close()});
function panel(style,title,content){
 dispose();modal.className=style;
 body.innerHTML=`<div class="dhead"><h2 id="modal-title">${title}</h2><button class="iconbtn" data-do="close" aria-label="Close">${icon('close')}</button></div>${content}`;
 if(!modal.open)modal.showModal();modal.scrollTop=0;$('.dhead button').focus({preventScroll:true})
}
function credit(m){return `<a target="_blank" rel="noopener" href="${m.url}">${m.source}</a> by <a target="_blank" rel="noopener" href="${m.link}">${m.author}</a>`}
const license=`<a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>`;
const mods='We converted the models to metric units, isolated and recoloured the frames, traced concept plans and created illustrative AI renders. Infinity supplied the estimates. The original creators have not endorsed them.';
function detail(m,mode='finished',n=0){
 panel('detail',m.name,`<div class="detailgrid"><div class="viewcol">
 <div class="modes" role="group" aria-label="Building view">
 <button data-do="mode" data-mode="finished" data-id="${m.id}">${icon('picture')}Finished<span class="conceptword"> concept</span></button>
 <button data-do="mode" data-mode="frame" data-id="${m.id}">${icon('cube')}3D frame</button>
 <button data-do="mode" data-mode="plan" data-id="${m.id}">${icon('floor')}Floor plan</button></div>
 ${planView(m,n)}
 <div id="finished"><button class="enlarge" data-do="enlarge" data-id="${m.id}" aria-label="Enlarge ${m.display} render">${photo(m,false,true)}<span>${icon('expand')}</span></button></div>
 <div id="scene" hidden>${frameImage(m)}<canvas aria-label="Rotate ${m.display} by dragging or using arrow keys. Pinch to zoom."></canvas>
 <div class="zoom" hidden><button class="iconbtn" data-do="zoomIn" aria-label="Zoom in">${icon('plus')}</button><button class="iconbtn" data-do="zoomOut" aria-label="Zoom out">${icon('minus')}</button><button class="iconbtn" data-do="home" aria-label="Reset view">${icon('reset')}</button></div></div>
 <div class="viewer-caption" role="status"></div></div>
 <div class="detailinfo"><div class="over">${kinds[m.kind]} · Frame only</div><h3>${rp(m.price)}</h3>
 <div class="detailfacts">${specs(m)}<p>${scopeLabel(m)} · ${roomLabel(m)}</p></div>
 ${planNotes(m)}
 <dl>${line('Frame L × W × H',dim(m,true))}${line('Base metal thickness','0.95 mm')}${line('10% deposit',rp(deposit(m.price)))}</dl>
 <p class="warn">${icon('info')}<span>${check(m)} The render illustrates one possible finish.</span></p>
 <p class="fine">The frame price excludes finishes, foundations, engineering, fixings, freight, erection and tax.</p>
 <div class="dactions">${buy(m)}<button class="secondary" data-do="detailPick" data-id="${m.id}">${icon('compare')}${selected.includes(m.id)?'Remove from comparison':'Compare'}</button></div>
 </div></div>
 <div class="credits">${credit(m)} · ${license}. ${mods}</div>`);
 setView(m,mode);
}
function setView(m,mode){
 const frame=mode==='frame',scene=$('#scene'),canvas=$('#scene canvas'),image=$('#scene img'),controls=$('.zoom'),cap=$('.viewer-caption');
 $$('.modes button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));
 $('#finished').hidden=mode!=='finished';scene.hidden=!frame;$('#planview').hidden=mode!=='plan';
 cap.hidden=mode==='plan';if(mode==='plan')return;
 if(!frame){cap.textContent='Concept render · Select the image to enlarge';return}
 const status=message=>{scene.dataset.status=message;if(!scene.hidden)cap.textContent=message};
 if(viewer){cap.textContent=scene.dataset.status;return}
 status('Loading 3D frame…');
 viewer=window.makeFrameViewer(canvas,`/frame-catalogue-files/models/${m.id}.bin.gz`,...m.view,()=>{canvas.hidden=true;image.style.visibility='visible';controls.hidden=true;status('Showing the frame image. 3D is unavailable on this device.')},()=>{canvas.style.opacity=1;image.style.visibility='hidden';controls.hidden=false;status('Drag to rotate · Pinch or use the controls to zoom')});
}
function enlarge(m){
 panel('gallery',m.display+' · Finished concept',`<div class="galleryview">${photo(m,false,true)}</div><div class="galleryfoot"><button class="secondary" data-do="detail" data-id="${m.id}">Back to details</button><button class="btn" data-do="frame" data-id="${m.id}">${icon('cube')}3D frame</button></div>`)
}
function line(a,b){return `<div><dt>${a}</dt><dd>${b}</dd></div>`}
function guide(){
 panel('guide','How to order',`<div class="prose"><h3>What you’re ordering</h3><p>The catalogue shows estimated frame supply totals in Indonesian rupiah. Finished renders illustrate possible cladding, windows, roofs and landscaping. These finishes are outside the frame order.</p>
 <p>Frame dimensions include overhangs. Gross floor area is estimated from the outer walls on each floor, including enclosed garages and storage where shown. Open decks and porches are excluded. The booth uses its display footprint. Room uses and openings need architectural confirmation. Confirm the Tiny House scale and any site changes with us. We quote engineering, foundations, fixings, delivery, erection and taxes separately.</p>
 <h3>Deposit by bank transfer</h3><ol><li>Choose <strong>Buy now</strong>, set the quantities and enter your project details. You can also send a quote request without paying.</li><li>Review the frame total and the 10% deposit. We round the deposit once to the nearest rupiah. Confirm the scope and terms with Infinity before transferring funds.</li><li>Use your banking app to transfer the deposit to PT Infinity Living Options. Include your reference and send the transfer receipt by WhatsApp or email.</li><li>Infinity checks the bank receipt and confirms your deposit. Site-specific design and engineering are required before fabrication.</li></ol>
 <div class="endrow"><button class="btn" data-do="close">Browse frames</button><a class="textlink" href="/instant-frame">Quote my plan</a></div></div>`)
}
function credits(){
 panel('guide','Model credits',`<div class="prose credits"><p>Original models on Sketchfab, licensed under ${license}. ${mods} The header drawing uses the Tiny House geometry.</p><ul>${frames.map(m=>`<li>${credit(m)}</li>`).join('')}</ul></div>`)
}
function pick(id){
 if(selected.includes(id))selected=selected.filter(x=>x!==id);
 else if(selected.length<3)selected.push(id);
 else {notify('Compare up to three frames. Remove one to add another.');return}
 sync();
}
function compare(){
 if(selected.length<2){
  panel('guide','Compare frames',`<div class="prose"><p>Choose two or three frames to compare floor areas, room counts, frame totals and deposits.</p><div class="chooser">${frames.map(m=>`<button data-do="choose" data-id="${m.id}" aria-pressed="${selected.includes(m.id)}">${photo(m)}<span>${m.display}</span><b>${icon('check')}</b></button>`).join('')}</div><button class="btn" id="runCompare" data-do="compare" ${selected.length<2?'disabled':''}>Compare selected</button></div>`);return
 }
 const list=selected.map(get),lowest=Math.min(...list.map(m=>m.price));
 const tr=(label,fn)=>`<tr><th scope="row">${label}</th>${list.map(m=>`<td>${fn(m)}</td>`).join('')}</tr>`;
 panel('comparison','Compare frames',`<div class="swipe"><table><thead><tr><th>Reference frame</th>${list.map(m=>`<th scope="col"><button class="remove" data-do="removeCompare" data-id="${m.id}" aria-label="Remove ${m.display}">${icon('close')}</button><button class="compare-model" data-do="detail" data-id="${m.id}">${photo(m)}${m.display}</button></th>`).join('')}</tr></thead><tbody>
 ${tr('Frame total',m=>`<strong>${rp(m.price)}</strong>`)}${tr('Difference',m=>m.price===lowest?'Lowest price':'+'+rp(m.price-lowest))}${tr('Area (approx.)',m=>areaLabel(m.plan.area)+'<br><small>'+scopeLabel(m)+'</small>')}
 ${tr('Bedrooms',m=>roomCount(m,'beds'))}${tr('Bathrooms',m=>roomCount(m,'baths'))}
 ${tr('Floor plan',m=>planButton(m)+'<br><small>'+roomLabel(m)+'</small>')}
 ${tr('Model size',m=>dim(m,true))}${tr('10% deposit',m=>rp(deposit(m.price)))}${tr('To confirm',check)}
 ${tr('Order request',buy)}</tbody></table></div><div class="footnote">Frame supply only. Dimensions are approximate. The deposit applies to the total of the selected order.</div>`)
}


function total(){return Object.keys(cart).reduce((sum,id)=>sum+cart[id]*get(id).price,0)}
function options(values,field){return values.map(v=>`<option ${lead[field]===v?'selected':''}>${v}</option>`).join('')}
function order(){
 const keys=Object.keys(cart);
 if(!keys.length){panel('guide','My order',`<div class="empty"><h3>Your order is empty</h3><p>Choose Buy now on any frame to start a request.</p><button class="btn" data-do="close">Browse frames</button></div>`);return}
 panel('order','Review your order',`<div class="ob">
 <p class="summary">Review the frame supply total, then choose a bank transfer or request a quote.</p>
 <div class="cartrows">${keys.map(id=>{
 const m=get(id);return `<div class="item" data-item="${id}">${photo(m)}<div class="itemtitle"><strong>${m.display}</strong><small>${rp(m.price)} each</small></div>
 <button data-do="delete" data-id="${id}" class="iconbtn" aria-label="Remove ${m.display}">${icon('trash')}</button>
 <div class="count"><button data-do="minus" data-id="${id}" aria-label="One fewer ${m.display}">${icon('minus')}</button><input aria-label="Quantity of ${m.display}" type="number" min="1" max="999" step="1" inputmode="numeric" data-qty="${id}" value="${cart[id]}" form="leadForm" required><button data-do="plus" data-id="${id}" aria-label="One more ${m.display}">${icon('plus')}</button></div><b class="itemcost">${rp(m.price*cart[id])}</b></div>`}).join('')}</div>
 <button class="textlink add" data-do="close">${icon('plus')}Add another frame</button>
 <div class="totals" aria-live="polite"><div class="split"><span>Frame total</span><strong id="sum">${rp(total())}</strong></div>
 <div class="split due"><strong>10% deposit</strong><strong id="due">${rp(deposit(total()))}</strong></div>
 <div class="split"><span>Balance after deposit</span><strong id="balance">${rp(total()-deposit(total()))}</strong></div></div>
 <p class="fine">Frame supply only. Finishes, foundations, engineering, fixings, delivery, erection and taxes are extra. ${cart.tiny?'Confirm the Tiny House scale before ordering.':''}</p>
 <form id="leadForm">
 <label>Your name<input name="name" placeholder="Full name" autocomplete="name" maxlength="65" value="${esc(lead.name)}" required pattern=".*\\S.*"></label>
 <div class="pair"><label>Region<select name="region">${options(['Bali','Lombok','East Java','Other'],'region')}</select>${icon('down')}</label>
 <label>Site location<input name="town" value="${esc(lead.town)}" placeholder="Town or suburb" required pattern=".*\\S.*" maxlength="100"></label></div>
 <label>Scope to quote<select name="scope">${options(['Frame supply','Supply and delivery','Supply, delivery and erection'],'scope')}</select>${icon('down')}</label>
 <label>Project notes (optional)<textarea name="note" rows="2" maxlength="300" placeholder="Timing, site access or design changes">${esc(lead.note)}</textarea></label>
 <button type="submit" class="btn pay" value="bank">Pay 10% deposit by bank transfer</button>
 <p class="fine">Review the bank details on the next screen. You make the transfer in your banking app.</p>
 <div class="or"><span>Or request a quote first</span></div>
 <details class="preview"><summary>Preview enquiry</summary><pre id="message"></pre><button type="button" class="textlink" data-do="copy">${icon('copy')}Copy message</button></details>
 <div class="contact"><button class="btn wa" type="submit" value="wa">${icon('chat')}WhatsApp</button>
 <button class="secondary" type="submit" value="email">Email</button></div>
 </form></div>`);
 const form=$('#leadForm');
 form.addEventListener('input',()=>{lead=Object.fromEntries(new FormData(form));$('#message').textContent=message()});
 form.addEventListener('submit',e=>{
  e.preventDefault();lead=Object.fromEntries(new FormData(form));
  if(e.submitter?.value==='bank')return transfer();
  contact(e.submitter?.value,message(),'Frame quote request');
 });
 $$('[data-qty]').forEach(i=>{
  i.addEventListener('input',()=>{if(i.validity.valid)quantity(i.dataset.qty,+i.value);else{$('#sum').textContent='Check quantity';$('#due').textContent=$('#balance').textContent='—';i.closest('.item').querySelector('.itemcost').textContent='—';$('#message').textContent='Enter a whole quantity from 1 to 999.'}});
  i.addEventListener('change',()=>{if(!i.validity.valid)quantity(i.dataset.qty,cart[i.dataset.qty])});
  quantity(i.dataset.qty,cart[i.dataset.qty]);
 });
}
function contact(channel,text,subject){
 const msg=encodeURIComponent(text);
 if(channel==='email')location.href='mailto:structural@ilo.net.au?subject='+encodeURIComponent(subject)+'&body='+msg;
 else window.open('https://wa.me/6285739888885?text='+msg,'_blank','noopener,noreferrer');
}
function message(ref){
 const items=Object.keys(cart).map(k=>{const m=get(k);return `${cart[k]} × ${m.name} · ${rp(m.price*cart[k])}${k==='tiny'?' · confirm scale':''}`});
 return [`Hi Infinity Structural,${lead.name.trim()?' I’m '+lead.name.trim()+'.':''}`,ref?`Please check the bank receipt for my deposit. Reference ${ref}.`:'Please confirm pricing and availability for these frame concepts.',...items,`Frame supply total ${rp(total())}`,ref?`10% deposit ${rp(deposit(total()))} · Balance after deposit ${rp(total()-deposit(total()))}`:'',`Site — ${[lead.town.trim(),lead.region].filter(Boolean).join(', ')}`,`Scope — ${lead.scope}`,lead.note.trim(),'Please confirm the full scope, any extras and lead time.'].filter(Boolean).join('\n')
}
const recipient={bank:'BNI',name:'PT INFINITY LIVING OPTIONS',account:'1912987481'};
let pending=null;
function reference(){
 const signature=JSON.stringify(frames.filter(m=>cart[m.id]).map(m=>[m.id,cart[m.id],m.price]));
 try{pending=JSON.parse(localStorage.getItem('iloTransfer.v1')||'null')||pending}catch{}
 if(pending?.signature!==signature||!/^ILO[A-F0-9]{10}$/.test(pending?.ref)){
  const ref='ILO'+Array.from(crypto.getRandomValues(new Uint8Array(5)),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
  pending={signature,ref};
  try{localStorage.setItem('iloTransfer.v1',JSON.stringify(pending))}catch{}
 }
 return pending.ref;
}
function bankField(label,value,raw=value){
 return `<div class="bank-field"><div><small>${label}</small><strong>${value}</strong></div><button class="textlink" data-do="bankCopy" data-copy="${raw}" aria-label="Copy ${label}">${icon('copy')}Copy</button></div>`
}
function transfer(){
 const t=total(),d=deposit(t),ref=reference();
 panel('order transfer','Bank transfer',`<div class="ob">
 <div class="bank-head"><span>10% deposit · IDR</span><h3>${rp(d)}</h3><p>Transfer in your banking app</p></div>
 <div class="bank-info">
 ${line('Bank',recipient.bank)}${line('Account name',recipient.name)}
 ${bankField('Account number',recipient.account)}
 ${bankField('Transfer amount',rp(d),d)}
 ${bankField('Payment reference',ref)}</div>
 <p role="status" id="copied"></p>
 <p class="warn">${icon('info')}<span>Check the payee name and agreed order terms before transferring. Include the reference in your bank’s message field. If you have already paid, send your receipt instead of paying again.</span></p>
 <div class="transfer-order"><h3>Your order</h3>
 <p>${esc(lead.name)} · ${esc(lead.town)}, ${esc(lead.region)}</p>
 ${Object.keys(cart).map(k=>line(cart[k]+' × '+get(k).display,rp(get(k).price*cart[k]))).join('')}
 ${line('Frame total',rp(t))}${line('Balance after deposit',rp(t-d))}</div>
 <p class="fine">Frame supply only. Engineering, delivery, installation, tax and finishes are separate.</p>
 <div class="payment-actions"><button class="textlink" data-do="order">Edit order</button><button class="textlink" data-do="slip">Save instructions</button></div>
 <h3>Send your transfer receipt</h3>
 <p class="summary">Attach the receipt in WhatsApp or email and send your order. Infinity confirms payment after checking the bank account.</p>
 <div class="contact"><button class="btn wa" data-do="notifyBank" data-method="wa">${icon('chat')}WhatsApp</button><button class="secondary" data-do="notifyBank" data-method="email">Email</button></div>
 <p class="fine">This page does not move money or confirm a payment. Your order details reach us when you send the message.</p>
 <button class="textlink" data-do="newOrder">Start a new order</button>
 </div>`);
 const receipt=message(ref);
 $$('[data-do="notifyBank"]').forEach(b=>b.addEventListener('click',()=>contact(b.dataset.method,receipt,'Frame deposit '+ref)));
 $('[data-do="slip"]').addEventListener('click',()=>{
  const content=['Infinity Structural | Bank transfer instructions','Payment pending bank confirmation',ref,'',recipient.bank,recipient.name,recipient.account,`Deposit due (10%)  ${rp(d)}`,`Balance after deposit  ${rp(t-d)}`,'',...Object.keys(cart).map(k=>`${cart[k]} × ${get(k).display}  ${rp(cart[k]*get(k).price)}`),`Frame total  ${rp(t)}`,'','Use the reference above. Verify the recipient and terms before transfer. Do not pay twice. Send the receipt, site details and order to structural@ilo.net.au or WhatsApp +62 857 3988 8885.'].join('\r\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));a.download=ref+'-instructions.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 });
}
function quantity(id,q){
 cart[id]=Math.max(1,Math.min(q,999));const el=$('[data-item="'+id+'"]');
 const input=el.querySelector('input');if(input.value!==String(cart[id]))input.value=cart[id];
 el.querySelector('[data-do="minus"]').disabled=cart[id]<=1;el.querySelector('[data-do="plus"]').disabled=cart[id]>=999;
 el.querySelector('.itemcost').textContent=rp(cart[id]*get(id).price);
 const valid=$$('[data-qty]').every(i=>i.validity.valid);
 $('#sum').textContent=valid?rp(total()):'Check quantity';
 $('#due').textContent=valid?rp(deposit(total())):'—';
 $('#balance').textContent=valid?rp(total()-deposit(total())):'—';
 $('#message').textContent=valid?message():'Enter a whole quantity from 1 to 999.';sync()
}
$('#search').oninput=display;$('#sort').onchange=display;
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 const {id,filter:chosen,do:action}=b.dataset;
 if(chosen){filter=chosen;display();return}
 switch(action){
 case 'reset':$('#search').value='';$('#sort').value='featured';filter='all';display();break;
 case 'close':close();break;
 case 'guide':guide();break;
 case 'credits':credits();break;
 case 'pick':pick(id);break;
 case 'detailPick':close();pick(id);break;
 case 'choose':{
  if(!selected.includes(id)&&selected.length===3){$('#runCompare').textContent='Three selected · Compare';return}
  pick(id);b.setAttribute('aria-pressed',selected.includes(id));$('#runCompare').disabled=selected.length<2;$('#runCompare').textContent=`Compare selected (${selected.length})`;break}
 case 'compare':compare();break;
 case 'removeCompare':pick(id);compare();break;
 case 'clear':selected=[];sync();break;
 case 'detail':detail(get(id));break;
 case 'frame':detail(get(id),'frame');break;
 case 'plan':detail(get(id),'plan');break;
 case 'level':selectLevel(get(id),Number(b.dataset.level));break;
 case 'openSheet':openSheet(get(id),Number(b.dataset.level));break;
 case 'backPlan':detail(get(id),'plan',Number(b.dataset.level));break;
 case 'scale':scaleSheet(Math.round(Number($('#sheetbox').dataset.factor)*Number(b.dataset.factor)*10000)/10000);break;
 case 'mode':setView(get(id),b.dataset.mode);break;
 case 'enlarge':enlarge(get(id));break;
 case 'bankCopy':
 try{await navigator.clipboard.writeText(b.dataset.copy);$('#copied').textContent=b.getAttribute('aria-label').slice(5)+' copied'}
 catch{$('#copied').textContent='Select and copy the number or reference manually.'}break;
 case 'newOrder':
 if(confirm('Clear this order on this device? Save your transfer instructions first. This does not cancel a bank transfer.')){
  pending=null;try{localStorage.removeItem('iloTransfer.v1')}catch{}
  cart={};lead={town:'',region:'Bali',scope:'Frame supply',name:'',note:''};sync();close()
 }break;
 case 'buy':cart[id]??=1;sync();order();break;
 case 'order':order();break;
 case 'delete':delete cart[id];sync();order();break;
 case 'plus':quantity(id,cart[id]+1);break;
 case 'minus':quantity(id,cart[id]-1);break;
 case 'zoomIn':viewer?.zoom(1.3);break;
 case 'zoomOut':viewer?.zoom(1/1.3);break;
 case 'home':viewer?.reset();break;
 case 'copy':
 try{await navigator.clipboard.writeText(message());b.textContent='Copied';setTimeout(()=>b.textContent='Copy message',2000)}
 catch{const sel=window.getSelection();sel.selectAllChildren($('#message'));b.textContent='Text selected. Copy to continue.'}
 break;
 }
});
display();
if(typeof location!=='undefined'){
 const m=get(new URLSearchParams(location.search).get('plan'));
 if(m)detail(m,'plan');
}

