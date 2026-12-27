
// ══ PENSION ══
// ── Products fold to one row: name + amount + last update date (Tom, 2026-12-06, beta v=198/199, released v=200) ──
// Every product starts folded; a click on the row opens it, ▲ folds it back, and the button by the
// title folds / opens them all. Which ones are open is per page load only (not saved). A new product,
// or one without a name yet, opens so it can be filled.
const penFoldOn=()=>true; // released to everyone (Tom, 2026-12-06, v=200)
let _penOpen=new Set();
function penFolded(p,i){return penFoldOn()&&!_penOpen.has(i)&&!!(p.name||'').trim();}
function penToggle(i){if(_penOpen.has(i))_penOpen.delete(i);else _penOpen.add(i);renderPension();}
function penFoldAll(){
  const ps=D.pension||[],anyOpen=ps.some((p,i)=>!penFolded(p,i));
  _penOpen=anyOpen?new Set():new Set(ps.map((p,i)=>i));
  renderPension();
}
function penFoldAllBtn(){
  const b=document.getElementById('pen-fold-all');if(!b)return;
  const ps=D.pension||[];
  if(!penFoldOn()||!ps.length){b.style.display='none';return;}
  b.style.display='';
  b.textContent=ps.some((p,i)=>!penFolded(p,i))?'▲ צמצום הכל':'▼ הרחבת הכל';
}
function penDateStr(s){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s||'');return m?`${m[3]}/${m[2]}/${m[1]}`:'';}
function mkPenFolded(p,i){
  const d=document.createElement('div');d.className='pen-card pen-folded';
  const dt=penDateStr(p.date);
  d.innerHTML=`<div class="pen-row" onclick="penToggle(${i})" title="${g('לחץ','לחצי')} להרחבה">
    <span class="pen-row-main"><span class="pen-row-name">${esc(p.name)}</span>
      <span class="pen-row-date">${dt?'עודכן: '+dt:'לא עודכן'}</span></span>
    <span class="pbadge">${p.amount?fmt(parseFloat(p.amount)):''}</span>
    <span class="pen-fold" aria-hidden="true">▼</span></div>`;
  return d;
}
function renderPension(){
  const el=document.getElementById('pension-list');el.innerHTML='';
  const list=(D.pension||[]).map((p,i)=>[p,i]);
  penFoldAllBtn();
  // Always the same order (released to everyone, Tom, 2026-11-22, v=170), whatever order they were filled in — pension, gemel, study fund,
  // anything else, a product not named yet last (Tom: no own slot for ביטוח מנהלים). Display only: D.pension keeps its
  // order, every card keeps its own index (i). Within a kind, by name (בן זוג א before ב, קרן 1 before 2).
  if(penHoldOn()){
    // (beta, v=175) Keep the order the cards had for PEN_RESORT_MS, so a card never jumps while it's being filled.
    const n=list.length,stale=!_penOrder||Date.now()-_penOrderAt>PEN_RESORT_MS;
    if(stale){_penOrder=penSortedIdx();_penOrderAt=Date.now();}
    else{_penOrder=_penOrder.filter(i=>i<n);for(let i=0;i<n;i++)if(!_penOrder.includes(i))_penOrder.push(i);}
    _penOrder.forEach(i=>el.appendChild(mkPen(D.pension[i],i)));
    renderPenSum();return;
  }
  list.sort(penCmp);
  list.forEach(([p,i])=>el.appendChild(mkPen(p,i)));
  renderPenSum();
}
function penCmp(a,b){
  return penRank(a[0])-penRank(b[0])
    ||(a[0].name||'').trim().localeCompare((b[0].name||'').trim(),'he',{numeric:true})||a[1]-b[1];
}
// ── The order is refreshed at most every few minutes (Tom, 2026-12-01, v=175, beta) ──
// Typing a name ("קרן השתלמות"...) used to move the card to its place as soon as the page redrew (blur of
// a fee field, adding a track), in the middle of filling it. Now the cards keep their order, and every
// minute a check puts them in order only if PEN_RESORT_MS passed, nobody is typing in the pension tab
// and nothing was typed there in the last PEN_IDLE_MS.
const PEN_RESORT_MS=3*60*1000,PEN_IDLE_MS=30*1000;
let _penOrder=null,_penOrderAt=0,_penTypedAt=0;
function penHoldOn(){return true;} // released to everyone (Tom, 2026-12-01, v=176)
function penSortedIdx(){return (D.pension||[]).map((p,i)=>[p,i]).sort(penCmp).map(x=>x[1]);}
setInterval(()=>{
  if(!penHoldOn()||!_penOrder||Date.now()-_penOrderAt<=PEN_RESORT_MS||Date.now()-_penTypedAt<PEN_IDLE_MS)return;
  const el=document.getElementById('pension-list');if(!el||!el.offsetParent)return; // tab not shown: it sorts when drawn
  if(el.contains(document.activeElement))return;
  const want=penSortedIdx();
  if(want.join()===_penOrder.join()){_penOrderAt=Date.now();return;}
  _penOrder=null;renderPension();
},60*1000);
// The accumulation fee is called "דמי ניהול מחיסכון" in some reports — say both (released to everyone, Tom, 2026-12-18, v=208)
function penAccLbl(){return 'דמי ניהול מצבירה / מחיסכון';}
// Fee targets per product: [מצוין up to, ניתן לשפר up to] in % — above that: גבוה מדי.
// Tom, 2026-12-18 (released to everyone, v=211):
//  • קופת גמל has its own (it used to get the pension fund's 0.1% accumulation target, which no provident
//    fund meets). Legal cap 4% of deposits / 1.05% a year of the savings; in practice many charge 0% of
//    deposits and 0.2%-0.7% of the savings — above ~0.5% is high.
//  • keren deposit fee got the middle level (it was 0% or "גבוה מדי" straight away).
//  • pension accumulation "ניתן לשפר" up to 0.25%, so the state's default funds (1% / 0.22%) aren't "גבוה מדי".
const PEN_FEE_TARGETS={keren:{dep:[0,1],acc:[0.6,0.8]},gemel:{dep:[0,1],acc:[0.5,0.7]},pension:{dep:[1.5,2],acc:[0.1,0.25]}};
function penFeeTargets(fk){return PEN_FEE_TARGETS[fk];}
// BETA (Tom, 2026-12-18): a keren hishtalmut has no deposit fee — the field is replaced by a line saying so
// (a value typed there before stays saved, just not shown)
function penKerenNoDepOn(){return true;} // released to everyone (Tom, 2026-12-28, v=230)
function penFeeKind(p){
  const n=p.name||'';
  if(n.includes('השתלמות'))return 'keren';
  if(n.includes('גמל')&&!n.includes('פנסי'))return 'gemel';
  return 'pension';
}
function penRank(p){
  const n=(p.name||'').trim();
  if(!n)return 4;
  if(n.includes('פנסי'))return 0;
  if(n.includes('גמל'))return 1;
  if(n.includes('השתלמות'))return 2;
  return 3;
}
function mkPen(p,i){
  if(penFolded(p,i))return mkPenFolded(p,i);
  const isKeren=(p.name||'').includes('השתלמות');
  const feeDepNum=parseFloat(p.feesDeposit)||0;
  const feeAccNum=parseFloat(p.feesAccum)||0;
  // [מצוין up to, ניתן לשפר up to] — above that: גבוה מדי
  const fk=penFeeKind(p),FT=penFeeTargets(fk);
  const cls=(v,[g,o])=>v<=g?'fee-good':v<=o?'fee-ok':'fee-bad';
  const hint=c=>c==='fee-good'?'✓ מצוין':c==='fee-ok'?'ניתן לשפר':'גבוה מדי';
  const feeDepTarget=FT.dep[0];
  const feeDepClass=!p.feesDeposit?'':cls(feeDepNum,FT.dep);
  const feeDepHint=!p.feesDeposit?'':hint(feeDepClass);
  const feeAccTarget=FT.acc[0];
  const feeAccClass=!p.feesAccum?'':cls(feeAccNum,FT.acc);
  const feeAccHint=!p.feesAccum?'':hint(feeAccClass);
  const tracksHtml=(p.tracks||[{name:'',pct:''}]).map((t,ti)=>`
    <div class="track-row">
      <input value="${esc(t.name)}" placeholder="שם המסלול (לדוגמא: פנסיה 2060)" data-i="${i}" data-ti="${ti}" data-f="name" oninput="trackUpdate(this)"/>
      <div style="position:relative;min-width:0;overflow:hidden;">
        <input type="number" value="${t.pct||''}" placeholder="%" data-i="${i}" data-ti="${ti}" data-f="pct" oninput="trackUpdate(this)" style="width:100%;"/>
      </div>
      <button class="bdel" onclick="delTrack(${i},${ti})">×</button>
    </div>`).join('');
  const d=document.createElement('div');d.className='pen-card';
  d.innerHTML=`
    <div class="pen-head">
      <input class="pnin" value="${esc(p.name)}" placeholder="שם המוצר (${g('לחץ','לחצי')} לעריכה)" data-i="${i}" data-f="name" oninput="pu(this)"/>
      <div class="pbadge">${p.amount?fmt(parseFloat(p.amount)):''}</div>
      ${penFoldOn()?`<button type="button" class="pen-fold" onclick="penToggle(${i})" title="צמצום">▲</button>`:''}
      <button class="bdel" onclick="delPen(${i})">×</button>
    </div>
    <div class="pr2">
      <div class="pf"><label>סה"כ כסף (₪)</label><input type="number" value="${p.amount||''}" placeholder="0" data-i="${i}" data-f="amount" oninput="pu(this)" onblur="validateNum(this.value,'penAmount',this)"/></div>
      <div class="pf"><label>בית השקעות</label><input value="${esc(p.house)}" placeholder="הפניקס / הראל..." data-i="${i}" data-f="house" oninput="pu(this)"/></div>
    </div>
    <div class="pr2">
      ${isKeren&&penKerenNoDepOn()?`<div class="pf">
        <label>דמי ניהול מהפקדה</label>
        <div style="font-size:12.5px;color:var(--t2);line-height:1.6;padding:8px 2px">בקרן השתלמות אין דמי ניהול מהפקדה, יש רק דמי ניהול מצבירה.</div>
      </div>`:`<div class="pf">
        <label>דמי ניהול מהפקדה${typeof hcTip==='function'?hcTip('c-fees','מה זה דמי ניהול מהפקדה'):''} <span style="color:var(--t3)">(יעד: עד ${feeDepTarget}%${isKeren?' — 0% לקרן השתלמות':fk==='gemel'?' — 0% לקופת גמל':''})</span></label>
        <input type="number" value="${p.feesDeposit||''}" placeholder="%" data-i="${i}" data-f="feesDeposit" data-no-fmt oninput="pu(this)"/>
        ${feeDepHint?`<span class="fee-hint ${feeDepClass}">${feeDepHint}</span>`:''}
      </div>`}
      <div class="pf">
        <label>${penAccLbl()}${typeof hcTip==='function'?hcTip('c-fees','מה זה '+penAccLbl()):''} <span style="color:var(--t3)">(יעד: עד ${feeAccTarget}%)</span></label>
        <input type="number" value="${p.feesAccum||''}" placeholder="%" data-i="${i}" data-f="feesAccum" data-no-fmt oninput="pu(this)"/>
        ${feeAccHint?`<span class="fee-hint ${feeAccClass}">${feeAccHint}</span>`:''}
      </div>
    </div>
    <div class="pr2">
      <div class="pf"><label>תאריך בדיקה אחרונה <span style="font-size:10px;color:var(--t3);font-weight:400">— מתי בדקת לאחרונה כמה כסף יש לך?</span></label><input type="date" value="${p.date||''}" data-i="${i}" data-f="date" oninput="pu(this)"${(i in _penAutoDate)?' style="outline:2px solid var(--amber)"':''}/><div class="pen-date-note">${penDateNote(i)}</div></div>
    </div>
    <div class="pen-section-title">באיזה מסלול הכסף שלך מושקע?</div>
    <div style="font-size:10px;color:var(--t3);margin-bottom:8px;display:grid;grid-template-columns:2fr 1fr 80px;gap:8px;text-align:right">
      <span>שם המסלול</span><span>% מהכסף</span><span></span>
    </div>
    <div id="tracks-${i}">${tracksHtml}</div>
    <button class="btnadd-sm" onclick="addTrack(${i})">+ הוסף מסלול</button>`;
  return d;
}
// ── Changing the amount moves the check date to today (Tom, 2026-12-22, released to everyone, v=213) ──
// Clients updated the amount and forgot the date, so the new figure landed on the old month in the
// net-worth table (overwriting that month) and the current month stayed empty. Now the first change of
// the amount sets the date to today, with a line under the date that says so and offers to put the old
// date back (for a figure taken from an old report). A date the client changed by hand on this page
// load is never touched. Per page load only (not saved).
let _penAutoDate={},_penDateTouched=new Set();
function penToday(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function penDateNote(i){
  if(!(i in _penAutoDate))return '';
  const prev=penDateStr(_penAutoDate[i]);
  return `<div style="font-size:11.5px;color:var(--t2);line-height:1.6;margin-top:5px">📅 התאריך עודכן להיום כי שינית את הסכום.${prev?` הסכום מדוח ישן? <a href="#" onclick="event.preventDefault();penDateUndo(${i})" style="color:var(--blue);text-decoration:underline">להחזיר ל־${prev}</a>`:''}</div>`;
}
function penDateUndo(i){
  if(!(i in _penAutoDate))return;
  D.pension[i].date=_penAutoDate[i];delete _penAutoDate[i];_penDateTouched.add(i);
  renderPension();autoSyncLocations();touchSection('pension');markDirty();
}
function pu(el){
  const i=+el.dataset.i,f=el.dataset.f;
  D.pension[i][f]=el.value;
  if(f==='date'){_penDateTouched.add(i);delete _penAutoDate[i];}
  const card=el.closest('.pen-card');
  if(f==='amount'&&!_penDateTouched.has(i)&&D.pension[i].date!==penToday()){
    if(!(i in _penAutoDate))_penAutoDate[i]=D.pension[i].date||'';
    D.pension[i].date=penToday();
    const di=card&&card.querySelector('input[data-f="date"]');if(di)di.value=D.pension[i].date;
  }
  if(f==='amount'||f==='date'){
    const di=card&&card.querySelector('input[data-f="date"]');if(di)di.style.outline=(i in _penAutoDate)?'2px solid var(--amber)':'';
    const nt=card&&card.querySelector('.pen-date-note');if(nt)nt.innerHTML=penDateNote(i);
  }
  _penTypedAt=Date.now();_penOpen.add(i); // a card being filled stays open when the page redraws
  const badge=el.closest('.pen-card').querySelector('.pbadge');
  if(badge)badge.textContent=(parseFloat(D.pension[i].amount)||0)?fmt(parseFloat(D.pension[i].amount)):'';
  renderPenSum();autoSyncLocations();touchSection('pension');markDirty();
  // Only re-render fee hints on blur, not on every keypress
  if((f==='feesDeposit'||f==='feesAccum')&&el.tagName==='INPUT'){
    el.addEventListener('blur',()=>renderPension(),{once:true});
  }
}
function trackUpdate(el){
  const i=+el.dataset.i,ti=+el.dataset.ti,f=el.dataset.f;
  if(!D.pension[i].tracks)D.pension[i].tracks=[];
  if(!D.pension[i].tracks[ti])D.pension[i].tracks[ti]={name:'',pct:''};
  D.pension[i].tracks[ti][f]=el.value;
  _penTypedAt=Date.now();_penOpen.add(i);
  markDirty();
}
function addTrack(i){
  if(!D.pension[i].tracks)D.pension[i].tracks=[];
  D.pension[i].tracks.push({name:'',pct:''});
  renderPension();markDirty();
}
function delTrack(i,ti){
  D.pension[i].tracks.splice(ti,1);
  if(!D.pension[i].tracks.length)D.pension[i].tracks=[{name:'',pct:''}];
  renderPension();markDirty();
}
function renderPenSum(){
  let pen=0,keren=0,other=0;
  (D.pension||[]).forEach(p=>{
    const val=parseFloat(p.amount)||0,n=(p.name||'').toLowerCase();
    if(n.includes('פנסי'))pen+=val;
    else if(n.includes('השתלמות'))keren+=val;
    else other+=val;
  });
  document.getElementById('pen-summary').innerHTML=`
    <div class="stat"><label>פנסיה</label><div class="val vt">${fmt(pen)}</div></div>
    <div class="stat"><label>קרן השתלמות</label><div class="val vg">${fmt(keren)}</div></div>
    <div class="stat"><label>סה"כ</label><div class="val va">${fmt(pen+keren+other)}</div></div>`;
}
function addPension(){_penOpen.add((D.pension||[]).length);D.pension.push({name:'',amount:'',date:'',house:'',feesDeposit:'',feesAccum:'',tracks:[{name:'',pct:''}]});renderPension();touchSection('pension');markDirty();}
function delPen(i){
  D.pension.splice(i,1);
  // the held order refers to indices: drop the deleted card and shift the ones after it
  if(_penOrder)_penOrder=_penOrder.filter(x=>x!==i).map(x=>x>i?x-1:x);
  _penOpen=new Set([..._penOpen].filter(x=>x!==i).map(x=>x>i?x-1:x));
  const shift=k=>+k>i?+k-1:+k;
  _penAutoDate=Object.fromEntries(Object.entries(_penAutoDate).filter(([k])=>+k!==i).map(([k,v])=>[shift(k),v]));
  _penDateTouched=new Set([..._penDateTouched].filter(x=>x!==i).map(shift));
  renderPension();markDirty();
}
