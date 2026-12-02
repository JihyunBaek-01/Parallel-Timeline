'use strict';
const MODE='A';
const TYPES=[{id:'chronology',name:'Life Events',symbol:'●',color:'#785193'},{id:'reading',name:'Reading',symbol:'■',color:'#176F69'},{id:'letters',name:'Letters',symbol:'◆',color:'#B3512A'}];
const START=Date.UTC(1819,0,1),END=Date.UTC(1887,0,1),MONTHS=816;
// Records provider: per-record metadata and archive item links.
// Record shape: { id, type, date: Date, title, description, archiveUrl? }.
// Shard row: [typeIndex, "YYYY-MM-DD", title, description, archiveUrl, "Work|Work", match detail, linked letter title].
// Letters carry title/date/recipient and one individual archive link each; no letter text is embedded.
let records=[];
let TOPIC_COUNTS={};

// Shorthand for document.getElementById; used for every control lookup.
const $=id=>document.getElementById(id);
let center=372, span=MODE==='A'?144:312, query='', selected='';
let activeTopic='';
// Month index (0 = Jan 1819) as a UTC date at the start of that month.
function monthDate(i){return new Date(Date.UTC(1819, i, 1))}
// Keeps a number inside a range; used for the visible time window.
function clamp(v,min,max){return Math.min(max,Math.max(min,v))}
// Start/end dates and start index of the currently visible time window.
function bounds(){const s=clamp(Math.round(center-span/2),0,MONTHS-span);return [monthDate(s),monthDate(s+span),s]}
// Formats a date for display (short form omits the day).
function pretty(d,short=false){return d.toLocaleDateString('en-US',{timeZone:'UTC',year:'numeric',month:'short',...(short?{}:{day:'numeric'})})}
// Creates one DOM element with an optional class and text content.
function node(tag,cls,value){const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e}
// Looks up a collection (Life Events / Reading / Letters) by its id.
function typeOf(t){return TYPES.find(v=>v.id===t)}
const openWindows=new Map();
let windowSeq=0;
// Title for a record window: the record title, or a count for a group.
function windowLabel(items, heading){
 if(items.length===1)return items[0].title;
 return heading+': '+items.length+' records';
}
// Fills a record window: one record's fields and archive link(s), or a list of up to 40 records for a group. Same-period records are labelled, not presented as mentions.
function renderWindowBody(body,items,heading){
 body.replaceChildren();body.append(node('div','category',heading));
 if(items.length===1){
  const r=items[0];body.append(node('h3','',r.title));
  const fields=[['DATE',r.dstr],['COLLECTION',typeOf(r.type).name],['DESCRIPTION',r.description]];
   if(r.letterTitle)fields.push(['LINKED LETTER',r.letterTitle]);
  if(activeTopic&&samePeriod&&!r.topics.includes(activeTopic))fields.push(['RECORD KIND','Same period ('+WORK_WINDOWS[activeTopic][0]+'\u2013'+WORK_WINDOWS[activeTopic][1]+') \u2014 shown because its date falls in the work\'s writing-to-publication period; it does not mention the work.']);
  const dl=node('dl');for(const [name,value] of fields)dl.append(node('dt','',name),node('dd','',value));
  body.append(dl);
  if(r.archiveUrl){const p=node('p');const urls=r.archiveUrl.split(';').map(u=>u.trim()).filter(Boolean);urls.forEach((u,ix)=>{if(ix)p.append(document.createTextNode(' · '));const a=node('a','',urls.length>1?('Archive item '+(ix+1)+' →'):(u.includes('/files/')?'View letter scan (PDF) →':'View original item →'));a.href=u;a.target='_blank';a.rel='noopener';p.append(a)});body.append(p)}
 }else{
  body.append(node('h3','',items.length+' records'),node('p','helper','Several records share this period. Select a record to open its own details window.'));
  const list=node('div','record-list');
  for(const r of items.slice(0,40)){
   const b=node('button','record-choice',r.dstr+' · '+r.title);
   b.type='button';b.addEventListener('click',()=>{selected=r.id;showDetails([r],typeOf(r.type).name)});list.append(b);
  }
  body.append(list);
  if(items.length>40)body.append(node('p','helper',`First 40 of ${items.length} shown. Zoom in or search for more.`));
 }
}

// Determine the amount of desktop space covered by the default fixed tray.
// This affects ONLY the minimized-record section, not the graph or the windows.


let windowsHidden=false;
let controlsExpanded=false;
// Shows or hides the record-window controls panel.
function setControlsExpanded(expanded){
 controlsExpanded=!!expanded;
 $('windowControlBody').hidden=!controlsExpanded;
 // On every expansion show the list so new visitors discover this feature.
 // While the controls remain expanded it can still be hidden independently.
 if(controlsExpanded){
   $('windowListPanel').hidden=false;
   $('toggleWindowList').textContent='Hide window list';
   $('toggleWindowList').setAttribute('aria-expanded','true');
   refreshWindowIndex();
 }
 $('toggleWindowControls').setAttribute('aria-expanded',String(controlsExpanded));
 $('toggleWindowControls').setAttribute('aria-label', $('windowCount').textContent+'. '+(controlsExpanded?'Collapse':'Expand')+' window controls');
 requestAnimationFrame(positionWindowTray);
}
$('toggleWindowControls').addEventListener('click',()=>setControlsExpanded(!controlsExpanded));

// Shows or hides the record-window tray and its restore button.
function syncWindowTray(){
 const hasWindows=openWindows.size>0;
 if(!hasWindows)windowsHidden=false;
 document.body.classList.toggle('windows-hidden',hasWindows&&windowsHidden);
 $('showWindowTray').hidden=!(hasWindows&&windowsHidden);
 $('showWindowTray').textContent='Show record windows ('+openWindows.size+')';
 $('hideWindowTray').disabled=!hasWindows;
 if(!hasWindows){$('windowListPanel').hidden=true;$('toggleWindowList').setAttribute('aria-expanded','false');$('toggleWindowList').textContent='Open window list';}
 requestAnimationFrame(positionWindowTray);
}
// Keeps the floating record windows clear of the toolbar on wide screens.
function positionWindowTray(){
 if(!openWindows.size||windowsHidden||window.innerWidth<=760)return;
 const r=document.querySelector('.windows-toolbar').getBoundingClientRect();
 document.body.style.setProperty('--record-toolbar-bottom',Math.ceil(r.bottom+10)+'px');
}
// Rebuilds the open-windows list, sorted by recent, date, or collection.
function refreshWindowIndex(){
 const list=$('windowIndex');list.replaceChildren();
 const entries=[...openWindows.entries()];const order=$('windowSort').value;
 const categoryOrder={'Life Events':0,'Reading':1,'Letters':2};
 if(order==='recent') entries.reverse();
 else if(order==='dateAsc'||order==='dateDesc') entries.sort((a,b)=>(a[1].sortDate-b[1].sortDate)*(order==='dateAsc'?1:-1));
 else if(order==='collection') entries.sort((a,b)=>
  (categoryOrder[a[1].collection]??3)-(categoryOrder[b[1].collection]??3)
  || a[1].sortDate-b[1].sortDate);
 let lastCategory=null;
 for(const [id,w] of entries){
  if(order==='collection' && w.collection!==lastCategory){
   lastCategory=w.collection;
   list.append(node('div','index-category-heading',lastCategory));
  }
  const btn=node('button','window-index-choice'+(w.minimized?' is-minimized':''));
  btn.type='button';
  const symbol=node('span','index-state',w.minimized?'☐':'▣');
  symbol.setAttribute('aria-hidden','true');
  const textWrap=node('span','index-record-text');
  const title=node('span','index-record-title',w.label);
  const meta=node('span','index-record-meta');
  const dateText=Number.isFinite(w.sortDate)?new Date(w.sortDate).toISOString().slice(0,10):'Date not specified';
  meta.textContent=dateText+' · '+(w.minimized?'Minimized':'Visible');
  textWrap.append(title,meta);
  btn.append(symbol,textWrap);
  // Native tooltip, keyboard focus and a wrapping label all expose the complete title.
  btn.title=(w.minimized?'Restore ':'Minimize ')+w.label+' · '+dateText;
  btn.setAttribute('aria-description','Date: '+dateText+'. Currently '+(w.minimized?'minimized':'visible')+'.');
  btn.setAttribute('aria-label',btn.title);
  btn.setAttribute('aria-pressed',String(!w.minimized));
  btn.addEventListener('click',()=>{
    const restoring=w.minimized;
    setMinimized(id,!w.minimized,false);
    if(restoring){
      if(windowsHidden){windowsHidden=false;syncWindowTray();}
      const panel=w.element;
      if(panel.parentElement===$('detailWindows')){
        $('detailWindows').append(panel);
        $('detailWindows').scrollTop=panel.offsetTop;
      }else panel.style.zIndex=String(++topWindowZ);
    }
    // The index remains available and receives focus after toggling.
    const next=[...$('windowIndex').querySelectorAll('button')].find(b=>b.dataset.windowId===id);
    if(next)next.focus({preventScroll:true});
  });
  btn.dataset.windowId=id;
  list.append(btn);
 }
 if(!entries.length)list.append(node('p','helper','No record windows open. Select a timeline record to start comparing.'));
}
$('windowSort').addEventListener('change',refreshWindowIndex);
$('toggleWindowList').addEventListener('click',()=>{
 const open=$('windowListPanel').hidden;
 $('windowListPanel').hidden=!open;
 $('toggleWindowList').textContent=open?'Hide window list':'Open window list';
 $('toggleWindowList').setAttribute('aria-expanded',String(open));
 if(open)refreshWindowIndex();
 positionWindowTray();
});
$('hideWindowTray').addEventListener('click',()=>{
 windowsHidden=true;syncWindowTray();updateWindowControls();$('showWindowTray').focus();
});
$('showWindowTray').addEventListener('click',()=>{
 windowsHidden=false;syncWindowTray();updateWindowControls();$('hideWindowTray').focus();
});
window.addEventListener('resize',positionWindowTray);
// Updates window counts, tray state, and bulk window controls.
function updateWindowControls(){
 const total=openWindows.size;
 document.body.classList.toggle('has-record-windows',total>0);
 syncWindowTray();
 document.body.classList.toggle('has-visible-record-windows',!windowsHidden&&[...openWindows.values()].some(w=>!w.minimized));
 $('windowCount').textContent=total+' record window'+(total===1?'':'s')+' open';
 $('toggleWindowControls').setAttribute('aria-label', $('windowCount').textContent+'. '+(controlsExpanded?'Collapse':'Expand')+' window controls');
 $('closeAll').disabled=!total;$('restoreAll').disabled=!total;$('minimizeAll').disabled=!total;
 const minimized=[...openWindows.values()].filter(w=>w.minimized).length;
 $('toggleWindowList').title=minimized+' minimized, '+(total-minimized)+' visible';
 refreshWindowIndex();
 positionWindowTray();
}
// Minimizes or restores one record window.
function setMinimized(id,value,focusWindow=true){
 const w=openWindows.get(id);if(!w)return;
 w.minimized=value;
 w.element.hidden=value;
 updateWindowControls();
 if(!value && focusWindow){
  w.element.querySelector('.window-body').scrollTop=0;
  w.element.querySelector('.window-head button').focus();
 }
}
// Closes one record window and removes it from the open list.
function closeWindow(id){
 const w=openWindows.get(id);if(!w)return;
 w.element.remove();openWindows.delete(id);updateWindowControls();
}
// Stable key for a window: one record's id, or the sorted ids of a group, so reopening it reuses the same window.
function detailsKey(items){
 // A single record is identified by its stable ID. Group views are identified
 // by their exact member IDs, so reopening a group does not create copies.
 const ids=[...new Set(items.map(r=>r.id))].sort();
 return ids.length===1?'record:'+ids[0]:'group:'+JSON.stringify(ids);
}
// Opens (or reuses) a record window for one record or a group.
function showDetails(items,heading){
 const key=detailsKey(items);
 const existing=[...openWindows.values()].find(w=>w.key===key);
 if(existing){
  // Reuse the same window even if it was previously minimized.
  if(existing.minimized)setMinimized(existing.element.id,false);
  if(existing.element.parentElement===$('detailWindows')){
   $('detailWindows').append(existing.element);
   existing.element.scrollIntoView({block:'nearest',inline:'nearest'});
  }else existing.element.style.zIndex=String(++topWindowZ);
  existing.element.querySelector('.window-head').focus({preventScroll:true});
  return;
 }
 const id='record-window-'+(++windowSeq),label=windowLabel(items,heading);
 const panel=node('section','detail-window');panel.id=id;panel.setAttribute('aria-label','Record details: '+label);
 const head=node('div','window-head');head.tabIndex=0;head.setAttribute('aria-label','Move record window: '+label);const title=node('strong','',label);title.title=label;
 const actions=node('div','window-actions');
 const top=node('button','','↑ Top');top.type='button';top.title='Return to top of timeline';top.addEventListener('click',()=>{$('chartViewport').scrollTop=0;window.scrollTo({top:0,behavior:'auto'});});
 const min=node('button','','−');min.type='button';min.title='Minimize this window';min.setAttribute('aria-label','Minimize '+label);min.addEventListener('click',()=>setMinimized(id,true));
 const close=node('button','','×');close.type='button';close.title='Close this window';close.setAttribute('aria-label','Close '+label);close.addEventListener('click',()=>closeWindow(id));
 actions.append(top,min,close);head.append(title,actions);
 const body=node('div','window-body');renderWindowBody(body,items,heading);panel.append(head,body);
 $('detailWindows').append(panel);openWindows.set(id,{element:panel,label,minimized:false,key,sortDate:Math.min(...items.map(r=>r.date.getTime())),collection:heading.split(' · ')[0]});enableWindowMovement(panel,head);updateWindowControls();
  // Bring each new window into the visible area of the independent scroll tray.
  $('detailWindows').scrollTop=$('detailWindows').scrollHeight;
 // Keep focus on the selected marker to allow continued keyboard exploration.
}
// Redraws the timeline lanes, markers/bars, axis, and status for the current window, filters, search, and selected work.
function draw(clear=true){const [start,end,startIdx]=bounds();const min=start.getTime(),max=end.getTime(),duration=max-min;
 $('range').textContent=`${pretty(start,true)} – ${pretty(new Date(max-86400000),true)}`;
 syncTimelineScrollbar(startIdx);
 const active=new Set([...document.querySelectorAll('[data-filter]:checked')].map(e=>e.dataset.filter));
 const matching=records.filter(r=>active.has(r.type)&&topicMatches(r)&&(!query||[r.title,r.description,r.dstr,typeOf(r.type).name,r.topics.join(' '),r.matchDetail].join(' ').toLowerCase().includes(query)));
 const shown=matching.filter(r=>r.date.getTime()>=min&&r.date.getTime()<max);
 const precise=span<=24;
 const status=$('searchstatus');status.textContent='';$('jumpToMatch').hidden=true;
 if(query&&!matching.length)status.textContent=`No results found for “${$('search').value.trim()}”. Try another keyword or clear the search.`;
 else if(query&&!shown.length){status.textContent=`No results found in this time period. ${matching.length} matching record(s) exist elsewhere; use Jump to first matching date.`;$('jumpToMatch').hidden=false;}
 else if(!active.size)status.textContent='No collections selected. Select at least one collection to see records.';
 const lanes=$('lanes');lanes.replaceChildren();
 for(const t of TYPES){if(!active.has(t.id))continue;
 const data=shown.filter(r=>r.type===t.id), lane=node('div','lane'), head=node('div','lane-name'), plot=node('div','plot');
 head.append(node('span',t.id==='chronology'?'purple':t.id==='reading'?'teal':'orange',t.symbol+' '+t.name),node('small','',data.length+' records'));lane.append(head,plot);lanes.append(lane);
 if(!data.length){plot.append(node('p','empty','No results found in this range.'));continue}
 const grouping=(MODE==='A'&&!precise)?'bars':'clusters';
 if(grouping==='bars'){
  const bins=new Map();for(const r of data){const key=(r.date.getUTCFullYear()-1819)*12+r.date.getUTCMonth();if(!bins.has(key))bins.set(key,[]);bins.get(key).push(r)}
  const maxCount=Math.max(1,...[...bins.values()].map(a=>a.length));
  for(const [key,group] of bins){const date=monthDate(key);const x=100*(date-min)/duration;const btn=node('button','bar');btn.type='button';btn.style.left=clamp(x,0,99.7)+'%';btn.style.width=Math.max(0.3,100/span*.82)+'%';btn.style.height=(9+Math.round(51*group.length/maxCount))+'px';btn.style.setProperty('--c',t.color);btn.title=`${group.length} ${t.name} records, ${pretty(date,true)}`;btn.setAttribute('aria-label',btn.title);btn.addEventListener('click',()=>showDetails(group,`${t.name} · ${pretty(date,true)}`));plot.append(btn)}
 }else{
 // Pixel-aware visual grouping: maintain about 35px between selectable targets.
 const width=Math.max(260,plot.clientWidth||560),minPixels=38;
 const ordered=[...data].sort((a,b)=>a.date-b.date),groups=[];
 for(const r of ordered){const px=(r.date.getTime()-min)/duration*width;const prev=groups[groups.length-1];if(prev&&px-prev.lastPx<minPixels){prev.items.push(r);prev.lastPx=px}else groups.push({items:[r],firstPx:px,lastPx:px})}
 for(const group of groups){const first=group.items[0],px=(group.firstPx+group.lastPx)/2;const btn=node('button','marker'+(group.items.some(r=>r.id===selected)?' selected':''));btn.type='button';btn.dataset.type=t.id;btn.style.left=clamp(px/width*100,2,98)+'%';btn.style.setProperty('--c',t.color);btn.append(node('span','shape'));if(group.items.length>1){btn.append(node('span','cluster-count',String(group.items.length)));btn.title=`${group.items.length} ${t.name} records; click to choose one`}else btn.title=`${pretty(first.date)} · ${first.title}`;
 btn.setAttribute('aria-label',btn.title);btn.addEventListener('click',()=>{selected=group.items.length===1?first.id:'';showDetails(group.items,t.name);document.querySelectorAll('.marker.selected').forEach(x=>x.classList.remove('selected'));btn.classList.add('selected')});plot.append(btn)}
 }
 }
 const axis=$('axis');axis.replaceChildren();for(let i=0;i<=4;i++){const d=new Date(min+duration*i/4);axis.append(node('span','',pretty(d,true)))}
 $('count').textContent=`${shown.length} records in view${activeTopic?' · Work: '+activeTopic:''} · Zoom: ${span>=24?Math.round(span/12)+' years':span+' month'+(span===1?'':'s')}`;
 if(clear){selected='';} // Floating detail windows are persistent; no legacy detail panel exists.
 $('zoomin').disabled=span<=1;$('zoomout').disabled=span>=MONTHS;
}
// Shifts the visible time window earlier or later, then redraws.
function move(delta){center=clamp(Math.round(center+delta),0,MONTHS);draw()}
$('earlier').onclick=()=>move(-Math.max(1,Math.ceil(span/4)));
$('later').onclick=()=>move(Math.max(1,Math.ceil(span/4)));
$('zoomin').onclick=()=>{span=Math.max(1,Math.round(span/2));draw()};
$('zoomout').onclick=()=>{span=Math.min(MONTHS,span*2);draw()};
$('reset').onclick=()=>{span=MODE==='A'?144:312;center=372;query='';$('search').value='';activeTopic='';samePeriod=false;$('samePeriodToggle').checked=false;document.querySelectorAll('[data-topic]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.topic==='')));$('topicSummary').textContent=TOPIC_DEFAULT;document.querySelectorAll('[data-filter]').forEach(e=>e.checked=true);draw()};
/* Native horizontal scrollbar: its thumb width reflects the visible period.
   Scroll position represents the start month of the currently rendered range. */
let syncingTimelineScroll=false;
// Sizes the horizontal scrollbar thumb to the visible time window.
function syncTimelineScrollbar(startIdx){
 const el=$('timelineScroll'), space=$('timelineScrollSpace');
 const client=el.clientWidth||1;
 // A full-range view does not need horizontal overflow.
 space.style.width=(MONTHS<=span?client:Math.round(client*MONTHS/span))+'px';
 const max=Math.max(0,el.scrollWidth-el.clientWidth);
 const wanted=MONTHS>span?max*startIdx/(MONTHS-span):0;
 if(Math.abs(el.scrollLeft-wanted)>1){
  syncingTimelineScroll=true;el.scrollLeft=wanted;
  requestAnimationFrame(()=>{syncingTimelineScroll=false});
 }
 el.setAttribute('aria-description',`Visible ${$('range').textContent}. Use horizontal scrolling to change years.`);
}
let timelineScrollFrame=0;
$('timelineScroll').addEventListener('scroll',()=>{
 if(syncingTimelineScroll)return;
 cancelAnimationFrame(timelineScrollFrame);
 timelineScrollFrame=requestAnimationFrame(()=>{
  const el=$('timelineScroll'),max=el.scrollWidth-el.clientWidth;
  if(max<=0)return;
  const nextStart=Math.round(el.scrollLeft/max*(MONTHS-span));
  const currentStart=bounds()[2];
  if(nextStart!==currentStart){center=clamp(nextStart+span/2,0,MONTHS);draw(false)}
 });
});
$('search').addEventListener('input',e=>{query=e.target.value.toLowerCase().trim();draw();jumpToFirstIfNoneShown()});
// Work filter: buttons filter by precomputed mentions of each work and centre the timeline on its publication years.
const TOPIC_DEFAULT='';
const WORK_CENTERS={"Scenes of Clerical Life":468,"Adam Bede":486,"The Mill on the Floss":498,"Silas Marner":510,"Romola":528,"Felix Holt":570,"Middlemarch":636,"Daniel Deronda":690};
const WORK_PERIODS={"Scenes of Clerical Life":"1857–1858","Adam Bede":"1859","The Mill on the Floss":"1860","Silas Marner":"1861","Romola":"1862–1863","Felix Holt":"1866","Middlemarch":"1871–1872","Daniel Deronda":"1876"};
const WORK_WINDOWS={"Scenes of Clerical Life":[1856,1858],"Adam Bede":[1857,1859],"The Mill on the Floss":[1859,1860],"Silas Marner":[1860,1861],"Romola":[1861,1863],"Felix Holt":[1865,1866],"Middlemarch":[1869,1872],"Daniel Deronda":[1874,1876]};
let SAME_PERIOD_COUNTS={};
let samePeriod=false;
// Whether a record belongs to the selected work: it mentions the work, or (with the toggle on) its date falls in the work's writing-to-publication period.
function topicMatches(r){if(!activeTopic)return true;if(r.topics.includes(activeTopic))return true;if(!samePeriod)return false;const w=WORK_WINDOWS[activeTopic];return !!w&&r.date.getUTCFullYear()>=w[0]&&r.date.getUTCFullYear()<=w[1];}
// Selects a work (or All works), updates the buttons, and recentres the timeline on its publication years.
function setTopic(name){activeTopic=name;document.querySelectorAll('[data-topic]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.topic===name)));const s=$('topicSummary');if(!name){s.textContent=TOPIC_DEFAULT;center=372;}else{const c=TOPIC_COUNTS[name];const p=SAME_PERIOD_COUNTS[name];if(samePeriod){s.textContent='Work \u201C'+name+'\u201D ('+WORK_PERIODS[name]+'): '+(c[0]+p[0])+' Life Events \u00B7 '+(c[1]+p[1])+' Reading \u00B7 '+(c[2]+p[2])+' Letters \u2014 '+c[0]+'/'+c[1]+'/'+c[2]+' mention it, and '+p[0]+'/'+p[1]+'/'+p[2]+' more are from its writing-to-publication period ('+WORK_WINDOWS[name][0]+'\u2013'+WORK_WINDOWS[name][1]+') without mentioning it. The view is centred on its publication years.';}else{s.textContent='Work \u201C'+name+'\u201D ('+WORK_PERIODS[name]+'): '+c[0]+' Life Events \u00B7 '+c[1]+' Reading \u00B7 '+c[2]+' Letters mention it across the whole timeline. The view is centred on its publication years.';}if(WORK_CENTERS[name])center=WORK_CENTERS[name];}draw();jumpToFirstIfNoneShown()}
document.querySelectorAll('[data-topic]').forEach(b=>b.addEventListener('click',()=>setTopic(b.dataset.topic)));
$('samePeriodToggle').addEventListener('change',e=>{samePeriod=e.target.checked;setTopic(activeTopic);});
// After a search or work change, moves the window to the first matching record when the current window shows none of the matches.
function jumpToFirstIfNoneShown(){
 if(!query&&!activeTopic)return;
 const active=new Set([...document.querySelectorAll('[data-filter]:checked')].map(e=>e.dataset.filter));
 const matching=records.filter(r=>active.has(r.type)&&topicMatches(r)&&(!query||[r.title,r.description,r.dstr,typeOf(r.type).name,r.topics.join(' '),r.matchDetail].join(' ').toLowerCase().includes(query)));
 if(!matching.length)return;
 const [start,end]=bounds();const min=start.getTime(),max=end.getTime();
 if(matching.some(r=>r.date.getTime()>=min&&r.date.getTime()<max))return;
 const found=matching.sort((a,b)=>a.date-b.date)[0];
 center=clamp((found.date.getUTCFullYear()-1819)*12+found.date.getUTCMonth(),0,MONTHS);draw();
}
$('jumpToMatch').addEventListener('click',()=>{
 const active=new Set([...document.querySelectorAll('[data-filter]:checked')].map(e=>e.dataset.filter));
 const found=records.filter(r=>active.has(r.type)&&topicMatches(r)&&[r.title,r.description,r.dstr,typeOf(r.type).name,r.topics.join(' '),r.matchDetail].join(' ').toLowerCase().includes(query)).sort((a,b)=>a.date-b.date)[0];
 if(!found)return;center=clamp((found.date.getUTCFullYear()-1819)*12+found.date.getUTCMonth(),0,MONTHS);draw();
 $('chartViewport').focus({preventScroll:true});
});
document.querySelectorAll('[data-filter]').forEach(e=>e.addEventListener('change',()=>draw()));
document.querySelectorAll('[data-theme-choice]').forEach(b=>b.addEventListener('click',()=>{document.body.dataset.theme=b.dataset.themeChoice;document.querySelectorAll('[data-theme-choice]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)))}));
window.addEventListener('resize',()=>draw(false));

// Desktop-only drag/keyboard repositioning of independent windows.
// This is an isolated UI enhancement: it does not depend on the chart or data source.
let topWindowZ=100;
const mobileLayout=()=>window.matchMedia('(max-width:760px)').matches;
// Moves a record window to a position, kept inside the viewport.
function moveWindowTo(panel,x,y){
 if(mobileLayout())return;
 const rect=panel.getBoundingClientRect();
 const left=Math.min(Math.max(4,x),Math.max(4,window.innerWidth-rect.width-4));
 const top=Math.min(Math.max(4,y),Math.max(4,window.innerHeight-rect.height-4));
 if(panel.parentElement!==document.body){panel.style.width=rect.width+'px';document.body.append(panel);} // Keep original width outside the tray.
 panel.style.position='fixed';panel.style.left=left+'px';panel.style.top=top+'px';
 panel.style.right='auto';panel.style.bottom='auto';panel.style.zIndex=String(++topWindowZ);
}
// Makes a record window draggable by its header (desktop only) and movable with arrow keys.
function enableWindowMovement(panel,head){
 let dragging=null;
 head.addEventListener('pointerdown',e=>{
  if(mobileLayout()||e.button!==0||e.target.closest('button'))return;
  const rect=panel.getBoundingClientRect();
  dragging={id:e.pointerId,dx:e.clientX-rect.left,dy:e.clientY-rect.top};
  moveWindowTo(panel,rect.left,rect.top); // Detach first so pointer capture survives reparenting.
  panel.classList.add('is-dragging');panel.style.zIndex=String(++topWindowZ);
  head.setPointerCapture(e.pointerId);
  e.preventDefault();
 });
 head.addEventListener('pointermove',e=>{
  if(!dragging||dragging.id!==e.pointerId)return;
  moveWindowTo(panel,e.clientX-dragging.dx,e.clientY-dragging.dy);
 });
// Ends a record-window drag when the pointer is released or cancelled.
 function endDrag(e){if(!dragging||dragging.id!==e.pointerId)return;dragging=null;panel.classList.remove('is-dragging');if(head.hasPointerCapture(e.pointerId))head.releasePointerCapture(e.pointerId)}
 head.addEventListener('pointerup',endDrag);head.addEventListener('pointercancel',endDrag);
 head.addEventListener('keydown',e=>{
  if(mobileLayout()||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)||e.target!==head)return;
  e.preventDefault();const r=panel.getBoundingClientRect();let dx=0,dy=0;
  if(e.key==='ArrowUp')dy=-24;if(e.key==='ArrowDown')dy=24;
  if(e.key==='ArrowLeft')dx=-24;if(e.key==='ArrowRight')dx=24;
  moveWindowTo(panel,r.left+dx,r.top+dy);
 });
}
// Returns all record windows to their default positions.
function resetWindowPositions(){
 for(const w of openWindows.values()){
  const p=w.element;p.classList.remove('is-dragging');
  if(p.parentElement!==$('detailWindows'))$('detailWindows').append(p);
  for(const attr of ['position','left','top','right','bottom','zIndex','transform','width'])p.style[attr]='';
 }
}
$('resetWindowPositions').addEventListener('click',resetWindowPositions);
window.addEventListener('resize',()=>{if(mobileLayout())resetWindowPositions()});

$('closeAll').addEventListener('click',()=>{for(const id of [...openWindows.keys()])closeWindow(id)});
$('restoreAll').addEventListener('click',()=>{for(const id of openWindows.keys())setMinimized(id,false)});
$('minimizeAll').addEventListener('click',()=>{for(const id of openWindows.keys())setMinimized(id,true)});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&openWindows.size){
  const last=[...openWindows.keys()].reverse().find(id=>!openWindows.get(id).minimized);
  if(last){closeWindow(last);e.preventDefault();}
 }
});
updateWindowControls();

// One wheel event controls ONLY one scroll region.
// A menu wheel gesture always finishes at the management-menu boundary first.
// Only a later wheel event, starting while already at that boundary, moves the
// record window tray. This avoids both regions moving together from a big delta.
// One wheel gesture scrolls only one region: the window menu first, then the record tray once the menu reaches its end.
(function scrollMenuThenRecords(){
 const menu=document.querySelector('.windows-toolbar');
 const tray=$('detailWindows');
 menu.addEventListener('wheel',e=>{
   if(e.defaultPrevented||e.ctrlKey||e.metaKey||window.innerWidth<=760||
      windowsHidden||!openWindows.size||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
   const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?window.innerHeight:1);
   const menuMax=Math.max(0,menu.scrollHeight-menu.clientHeight);
   const atBoundary=dy>0 ? menu.scrollTop>=menuMax-1 : menu.scrollTop<=1;
   if(!atBoundary){
     // No spillover to the record tray within this same wheel event.
     e.preventDefault();
     menu.scrollTop=Math.max(0,Math.min(menuMax,menu.scrollTop+dy));
     return;
   }
   // The menu had already reached its end BEFORE this event.
   const trayMax=Math.max(0,tray.scrollHeight-tray.clientHeight);
   if(!trayMax){e.preventDefault();return;}
   e.preventDefault();
   tray.scrollTop=Math.max(0,Math.min(trayMax,tray.scrollTop+dy));
 },{passive:false});
})();
// Loads the record shards listed in the data manifest, then draws.
// No record data is stored in this file or in the page.
async function loadData(){
 const status=$('searchstatus');
 try{
  const manifest=await(await fetch('data/manifest.json')).json();
  TOPIC_COUNTS=manifest.topicCounts;SAME_PERIOD_COUNTS=manifest.samePeriodCounts;
  const parts=await Promise.all(manifest.shards.map(async p=>await(await fetch(p)).json()));
  const raw=parts.flat();
  records=raw.map((a,i)=>({id:'rec-'+i,type:TYPES[a[0]].id,date:new Date(a[1]+'T12:00:00Z'),dstr:a[1],title:a[2],description:a[3],archiveUrl:a[4],topics:a[5]?a[5].split('|'):[],matchDetail:a[6],letterTitle:a[7]||''})).filter(r=>!isNaN(r.date));
  draw();updateWindowControls();
 }catch(err){status.textContent='The timeline data could not be loaded. Serve this folder over HTTP (for example GitHub Pages) and reload.';}
}
loadData();
