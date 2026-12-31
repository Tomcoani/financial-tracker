
// ══ CASH FLOW CALCULATOR ══
// Collapse/expand the "כמה חסכתי החודש" section (preference kept per browser).
function toggleCfCollapse(){
  const body=document.getElementById('cf-section-body');
  const arrow=document.getElementById('cf-collapse-arrow');
  if(!body)return;
  const collapsed=body.style.display==='none';
  body.style.display=collapsed?'':'none';
  if(arrow)arrow.textContent=(collapsed?'▾':'▸')+' קבץ / פרוש';
  try{localStorage.setItem('cf_collapsed',collapsed?'0':'1');}catch(e){}
}
function applyCfCollapse(){
  // No choice saved yet: closed on a phone (it filled the whole first screen; Tom, 2026-12-24, v=215)
  let c=false;try{const v=localStorage.getItem('cf_collapsed');c=v===null?(typeof _isMob==='function'&&_isMob()):v==='1';}catch(e){}
  const body=document.getElementById('cf-section-body');
  const arrow=document.getElementById('cf-collapse-arrow');
  if(body)body.style.display=c?'none':'';
  if(arrow)arrow.textContent=(c?'▸':'▾')+' קבץ / פרוש';
  applyCfExplain();
}
// Collapse just the "מה עושים כאן?" explanation box (kept per browser).
function toggleCfExplain(){
  const box=document.getElementById('cf-explain'),btn=document.getElementById('cf-explain-btn');
  if(!box)return;
  const collapsed=box.style.display==='none';
  box.style.display=collapsed?'':'none';
  if(btn)btn.textContent='💡 הסבר '+(collapsed?'▾':'▸');
  try{localStorage.setItem('cf_explain_collapsed',collapsed?'0':'1');}catch(e){}
}
function applyCfExplain(){
  let c=false;try{c=localStorage.getItem('cf_explain_collapsed')==='1';}catch(e){}
  const box=document.getElementById('cf-explain'),btn=document.getElementById('cf-explain-btn');
  if(box)box.style.display=c?'none':'';
  if(btn)btn.textContent='💡 הסבר '+(c?'▸':'▾');
}
function calcCashFlow(){
  // Strip thousands commas so "10,000" parses as 10000 not 10
  const balance=parseFloat((document.getElementById('cf-balance')?.value||'').replace(/,/g,''))||0;
  const zero=parseFloat((document.getElementById('cf-zero')?.value||'').replace(/,/g,''))||0;
  const fixedTotal=(D.cfFixedExpenses||[]).reduce((s,r)=>s+(parseFloat(String(r.amount||0).replace(/,/g,''))||0),0);
  const additional=parseFloat((document.getElementById('cf-expenses')?.value||'').replace(/,/g,''))||0;
  const expenses=fixedTotal+additional;
  const cur=(document.getElementById('cf-currency')?.value)||D.cfCurrency||'ILS';
  const el=document.getElementById('cf-result');
  if(!balance&&!zero&&!expenses){el.style.display='none';renderCfSplit(0);return;}
  const available=balance-zero-expenses;
  const availableILS=toILS(available,cur);
  renderCfSplit(available>0?Math.round(availableILS):0); // "לאן הולך החיסכון" (beta)
  el.style.display='block';
  if(available>0){
    D.monthly=String(availableILS);
    const mi=document.getElementById('monthly');
    if(mi)mi.value=availableILS;
    el.className='cf-result good';
    el.innerHTML=`מעולה! 🎉<br>יש לך <strong>${fmtCur(available,cur)}</strong> ש${g('אתה יכול','את יכולה')} להשקיע החודש`+cfAllocationHint();
  } else {
    D.monthly='0';
    const mi=document.getElementById('monthly');
    if(mi)mi.value=0;
    el.className='cf-result bad';
    el.innerHTML=`היי, החודש נראה שאין לך מספיק כדי להשקיע.<br>ממליץ לבדוק מה קרה החודש ולשפר לחודש הבא 💪`;
  }
  markDirty();
}

// ── Per account (admin only, for now) ──
// With several budget accounts (partner 1 / partner 2 / joint), each one gets its own cash-flow
// figures. Like the budget accounts, D.cfBalance / cfZero / cfExpenses / cfFixedExpenses /
// cfLastUpdated / cfCurrency always hold the account being shown; the others wait in
// D.cfAcc[id]. D.cfActive = the shown one (the figures entered before this existed belong to
// the first account).
const _CF_FIELDS=[['balance','cfBalance',''],['zero','cfZero',''],['expenses','cfExpenses',''],['lastUpdated','cfLastUpdated',''],['currency','cfCurrency','ILS']];
function cfAccOn(){
  const admin=typeof auth!=='undefined'&&auth.currentUser&&auth.currentUser.email===ADMIN_EMAIL;
  const accs=typeof budgetAccs==='function'?budgetAccs():null;
  return admin&&accs&&accs.length>1?accs:null;
}
function cfAccSwitch(id){
  const accs=cfAccOn();if(!accs)return;
  const cur=D.cfActive||accs[0].id;if(id===cur)return;
  D.cfAcc=D.cfAcc||{};
  const save={fixed:JSON.parse(JSON.stringify(D.cfFixedExpenses||[]))};
  _CF_FIELDS.forEach(([k,f])=>save[k]=D[f]||'');
  D.cfAcc[cur]=save;
  const next=D.cfAcc[id]||{};
  _CF_FIELDS.forEach(([k,f,def])=>D[f]=next[k]||def);
  D.cfFixedExpenses=JSON.parse(JSON.stringify(next.fixed||[]));
  D.cfActive=id;
  markDirty();cfRefreshFields();
}
// put the shown account's figures into the inputs (the cash-flow part of renderAll)
function cfRefreshFields(){
  const setNum=(id,v)=>{const el=document.getElementById(id);if(!el)return;const n=v?parseFloat(String(v).replace(/,/g,'')):0;
    if(n){el.value=n;el.dataset.numRaw=String(n);}else{el.value='';delete el.dataset.numRaw;}};
  setNum('cf-balance',D.cfBalance);setNum('cf-zero',D.cfZero);
  const ex=document.getElementById('cf-expenses');if(ex)ex.value=D.cfExpenses?parseFloat(String(D.cfExpenses).replace(/,/g,'')):'';
  const lu=document.getElementById('cf-last-updated');if(lu)lu.value=D.cfLastUpdated||'';
  const cu=document.getElementById('cf-currency');if(cu)cu.value=D.cfCurrency||'ILS';
  renderCfFixed();calcCashFlow();renderCfAccBar();
}
// the account chips + the account's last bank balance (from its uploaded bank file), one click to use it
function renderCfAccBar(){
  const el=document.getElementById('cf-acc-bar');if(!el)return;
  const accs=cfAccOn();if(!accs){el.innerHTML='';return;}
  const cur=D.cfActive||accs[0].id;
  let bank=null;
  const ms=typeof budgetAccMonths==='function'?budgetAccMonths(cur):{};
  Object.keys(ms).sort().forEach(k=>{const b=ms[k]&&ms[k].bank;if(b&&b.closing!=null)bank={v:b.closing,d:b.to||k};});
  const chip=a=>{const on=a.id===cur;return `<button onclick="cfAccSwitch('${a.id}')" style="background:${on?'rgba(66,235,214,.14)':'var(--s2)'};border:1px solid ${on?'var(--teal-border)':'var(--border)'};color:${on?'var(--teal)':'var(--t2)'};border-radius:20px;padding:5px 12px;font-family:var(--font);font-size:12.5px;font-weight:${on?800:600};cursor:pointer">🏦 ${esc(a.name)}</button>`;};
  el.innerHTML=`<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px">
      <span style="font-size:12px;color:var(--t3)">לאיזה חשבון?</span>${accs.map(chip).join('')}</div>
    ${bank?`<div style="font-size:11.5px;color:var(--t3);margin:-2px 0 10px">🏦 יתרה אחרונה בקובץ העו"ש של החשבון: <b style="color:var(--t2)">${fmt(bank.v)}</b> (${String(bank.d).split('-').reverse().join('/')})
      <button onclick="D.cfBalance=String(${bank.v});markDirty();cfRefreshFields()" style="background:none;border:none;color:var(--teal);font-family:var(--font);font-size:11.5px;cursor:pointer;text-decoration:underline dotted">להשתמש בה</button></div>`:''}`;
}

// "Where should the free money go?" — urgent goals first, otherwise the portfolio.
// The portfolio is treated as an ongoing, no-target destination for free money.
// What's still missing for a goal, in ₪: target − saved, each in its own currency; saved = the
// "כמה חסכת" amount or the money listed under "מאיפה הכסף", whichever is larger. A goal that
// reached its target (marked done or not) has no gap — so it's not suggested as a place for money.
function goalGapILS(gl){
  const n=v=>parseFloat(String(v??'').replace(/,/g,''))||0;
  const locs=Array.isArray(gl.goalLocs)?gl.goalLocs.reduce((s,l)=>s+n(l.amount),0):0;
  const saved=toILS(Math.max(n(gl.saved),locs),gl.savedCurrency||'ILS');
  const needed=toILS(n(gl.needed),gl.neededCurrency||gl.savedCurrency||'ILS');
  return needed>0?Math.max(0,needed-saved):0;
}
function cfAllocationHint(){
  const urgent=(D.goals||[]).filter(gl=>!gl.done&&(gl.name||'').trim()&&(gl.h||0)===0)
    .map(gl=>({name:gl.name,gap:goalGapILS(gl)}))
    .filter(x=>x.gap>=1);
  const portTotal=(typeof portGrandTotalILS==='function')?portGrandTotalILS():(D.portfolios||[]).flatMap(p=>p.items||[]).reduce((s,p)=>s+(parseFloat(p.value)||0),0);
  let html='<div style="margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,.2);text-align:right;font-size:12.5px;font-weight:400;line-height:1.7">';
  html+='<div style="font-weight:800;margin-bottom:4px">לאן להעביר את הכסף? 🤔</div>';
  if(urgent.length){
    html+='יש לך מטרות דחופות (טווח עד 12 חודשים) שעוד חסר בהן כסף — מומלץ להשלים אותן קודם:';
    html+='<div style="margin:6px 0">'+urgent.map(u=>
      `<div style="display:flex;justify-content:space-between;gap:8px;padding:2px 0">
        <span>🎯 ${esc(u.name)}</span><span style="font-weight:700;white-space:nowrap">חסרים ${fmt(u.gap)}</span>
      </div>`).join('')+'</div>';
    html+='<div style="font-size:11.5px;opacity:.85">נשאר עודף אחרי השלמת המטרות? הוא עובר לתיק ההשקעות 📈</div>';
  } else {
    html+='אין כרגע מטרות דחופות שחסר בהן כסף — הכסף הפנוי עובר לתיק ההשקעות 📈';
    html+='<div style="font-size:11.5px;opacity:.85;margin-top:2px">תיק ההשקעות הוא "מטרה שוטפת" — אין לו סכום יעד, פשוט מפקידים אליו את מה שפנוי כל חודש.</div>';
  }
  if(portTotal>0)html+=`<div style="margin-top:8px">💼 בתיק ההשקעות שלך יש כרגע <strong>${fmt(portTotal)}</strong></div>`;
  html+='</div>';
  return html;
}

// ── "לאן הולך החיסכון של החודש?" (beta, v=240) ──
// Under the cash-flow result: the active goals, each with an amount box. One click adds the amounts
// to the goals (into a goal's place of money — "מאיזו השקעה הכסף נלקח"), so the goals stay updated
// as part of the same monthly step. D.cfSplitLast = {at:'YYYY-MM-DD', avail} stops a double update.
let _cfSplit={},_cfSplitLoc={},_cfSplitAgain=false;
function cfSplitOn(){return typeof isBeta==='function'&&isBeta();}
function _cfSplitGoals(){return (D.goals||[]).map((g,i)=>({g,i})).filter(x=>!x.g.done&&(x.g.name||'').trim());}
function renderCfSplit(availILS){
  const el=document.getElementById('cf-split');if(!el)return;
  const goals=cfSplitOn()&&availILS>0?_cfSplitGoals():[];
  if(!goals.length){el.innerHTML='';return;}
  const n=v=>parseFloat(String(v??'').replace(/,/g,''))||0;
  const last=D.cfSplitLast,month=new Date().toISOString().slice(0,7);
  if(last&&String(last.at||'').slice(0,7)===month&&!_cfSplitAgain){
    el.innerHTML=`<div class="cf-split"><div class="cf-split-done">✓ עדכנת את המטרות החודש (${String(last.at).split('-').reverse().slice(0,2).join('/')}).
      <button type="button" onclick="_cfSplitAgain=true;calcCashFlow()">לחלק שוב</button></div></div>`;
    return;
  }
  const used=goals.reduce((s,x)=>s+n(_cfSplit[x.i]),0),left=availILS-used;
  const rows=goals.map(({g,i})=>{
    const cur=g.savedCurrency||'ILS',locs=Array.isArray(g.goalLocs)?g.goalLocs:[];
    const sv=n(g.saved),nd=n(g.needed);
    const locSel=locs.length>1?`<select onchange="_cfSplitLoc[${i}]=+this.value" aria-label="לאיזה מקום">
        ${locs.map((l,li)=>`<option value="${li}"${(_cfSplitLoc[i]||0)===li?' selected':''}>${esc((l.where||'').trim()||'מקום '+(li+1))}</option>`).join('')}</select>`:'';
    return `<div class="cf-split-row">
      <span class="cf-split-name">🎯 ${esc(g.name)} <small>${nd>0?fmtCur(sv,cur)+' מתוך '+fmtCur(nd,g.neededCurrency||cur):sv>0?fmtCur(sv,cur):''}</small></span>
      ${locSel}
      <input type="number" min="0" placeholder="₪0" value="${_cfSplit[i]||''}" data-no-fmt oninput="_cfSplit[${i}]=this.value;cfSplitLeft(${availILS})"/>
    </div>`;}).join('');
  el.innerHTML=`<div class="cf-split">
    <div class="cf-split-hd">יש לך ${fmt(availILS)} פנויים החודש. לאן הם הולכים?</div>
    <div class="cf-split-sub">רשמו כמה מהכסף הולך לכל מטרה. מה שלא מחולק למטרות יכול לעבור לתיק ההשקעות.</div>
    ${rows}
    <div class="cf-split-ft"><span id="cf-split-left" class="${left<0?'neg':''}">${_cfSplitLeftTxt(left)}</span>
      <button type="button" class="btnsave" onclick="cfSplitApply(${availILS})">✓ עדכן את המטרות</button></div>
  </div>`;
}
function _cfSplitLeftTxt(left){return left<0?'חילקת '+fmt(-left)+' יותר ממה שפנוי':left>0?'נשאר לחלק: '+fmt(left):'חילקת את כל הסכום ✓';}
function cfSplitLeft(availILS){
  const n=v=>parseFloat(String(v??'').replace(/,/g,''))||0;
  const left=availILS-_cfSplitGoals().reduce((s,x)=>s+n(_cfSplit[x.i]),0);
  const el=document.getElementById('cf-split-left');if(el){el.textContent=_cfSplitLeftTxt(left);el.className=left<0?'neg':'';}
}
function cfSplitApply(availILS){
  const n=v=>parseFloat(String(v??'').replace(/,/g,''))||0;
  let cnt=0;
  _cfSplitGoals().forEach(({g,i})=>{
    const ils=n(_cfSplit[i]);if(ils<=0)return;
    const cur=g.savedCurrency||'ILS',per=cur==='ILS'?1:(toILS(1,cur)||1);
    const amt=Math.round(ils/per*100)/100;
    if(!Array.isArray(g.goalLocs))g.goalLocs=[];
    if(!g.goalLocs.length)g.goalLocs.push({where:'',amount:''});
    const li=Math.min(_cfSplitLoc[i]||0,g.goalLocs.length-1),loc=g.goalLocs[li];
    loc.amount=String(Math.round((n(loc.amount)+amt)*100)/100);
    g.saved=String(g.goalLocs.reduce((s,l)=>s+n(l.amount),0)||'');
    cnt++;
  });
  if(!cnt){showToast('לא רשמתם סכום לאף מטרה');return;}
  D.cfSplitLast={at:new Date().toISOString().slice(0,10),avail:availILS};
  _cfSplit={};_cfSplitLoc={};_cfSplitAgain=false;
  touchSection('goals');markDirty();
  if(typeof renderGoals==='function')renderGoals();
  if(typeof renderLocsAutoSummary==='function')renderLocsAutoSummary();
  if(typeof updateLocFooter==='function')updateLocFooter();
  calcCashFlow();
  showToast(cnt===1?'המטרה עודכנה ✓':'עודכנו '+cnt+' מטרות ✓');
}

function renderCfFixed(){
  const el=document.getElementById('cf-fixed-expenses');
  if(!el)return;
  if(!D.cfFixedExpenses)D.cfFixedExpenses=[];
  el.innerHTML='';
  if(!D.cfFixedExpenses.length)return; // optional — show nothing until the user adds one
  D.cfFixedExpenses.forEach((row,i)=>{
    const div=document.createElement('div');
    div.style.cssText='display:flex;gap:8px;align-items:center;margin-bottom:6px';
    div.innerHTML=`
      <input type="text" placeholder='שכ"ד, ביטוחים...'
        value="${esc(row.name||'')}"
        oninput="D.cfFixedExpenses[${i}].name=this.value;markDirty()"
        style="flex:1;min-width:0;background:var(--s2);border:1px solid var(--border);border-radius:8px;color:var(--t1);font-family:var(--font);font-size:13px;padding:7px 10px;direction:rtl"/>
      <input type="number" placeholder="0"
        value="${row.amount||''}"
        oninput="D.cfFixedExpenses[${i}].amount=this.value;markDirty();calcCashFlow()"
        style="width:100px;background:var(--s2);border:1px solid var(--border);border-radius:8px;color:var(--t1);font-family:var(--font);font-size:13px;padding:7px 10px"
        data-no-fmt/>
      <button onclick="removeCfFixed(${i})"
        style="background:none;border:none;color:var(--t3);cursor:pointer;font-size:18px;padding:0 2px;line-height:1;flex-shrink:0">×</button>`;
    el.appendChild(div);
  });
  const total=D.cfFixedExpenses.reduce((s,r)=>s+(parseFloat(String(r.amount||0).replace(/,/g,''))||0),0);
  if(total>0){
    const cur=D.cfCurrency||'ILS';
    const tot=document.createElement('div');
    tot.style.cssText='display:flex;justify-content:space-between;padding:6px 0 2px;border-top:1px solid var(--border);margin-top:2px';
    tot.innerHTML=`<span style="font-size:12px;color:var(--t3)">סה"כ הוצאות קבועות</span><span style="font-size:13px;font-weight:800;color:var(--amber)">${fmtCur(total,cur)}</span>`;
    el.appendChild(tot);
  }
}

function addCfFixed(){
  if(!D.cfFixedExpenses)D.cfFixedExpenses=[];
  D.cfFixedExpenses.push({name:'',amount:''});
  markDirty();
  renderCfFixed();
  const el=document.getElementById('cf-fixed-expenses');
  if(el){const inputs=el.querySelectorAll('input[type="text"]');if(inputs.length)inputs[inputs.length-1].focus();}
}

function removeCfFixed(i){
  if(!D.cfFixedExpenses)return;
  D.cfFixedExpenses.splice(i,1);
  markDirty();
  renderCfFixed();
  calcCashFlow();
}


// ══ GOALS ══
let goalsTab='active';
function switchGoalTab(tab){
  goalsTab=tab;
  document.getElementById('gt-active').classList.toggle('on',tab==='active');
  document.getElementById('gt-done').classList.toggle('on',tab==='done');
  document.getElementById('goals-by-horizon').style.display=tab==='active'?'block':'none';
  document.getElementById('goals-done-list').style.display=tab==='done'?'block':'none';
  const sum=document.getElementById('goals-hz-summary');
  if(sum)sum.style.display=tab==='active'?'block':'none';
}
// Summary of total amount NEEDED per time horizon (active goals), converted to ₪.
function toggleHzSummary(){
  const b=document.getElementById('hzsum-body'),a=document.getElementById('hzsum-arrow');
  if(!b)return;
  const collapsed=b.style.display==='none';
  b.style.display=collapsed?'':'none';
  if(a)a.textContent=(collapsed?'▾':'▸')+' קבץ / פרוש';
  try{localStorage.setItem('hzsum_collapsed',collapsed?'0':'1');}catch(e){}
}
function applyHzSummary(){
  let c=false;try{c=localStorage.getItem('hzsum_collapsed')==='1';}catch(e){}
  const b=document.getElementById('hzsum-body'),a=document.getElementById('hzsum-arrow');
  if(b)b.style.display=c?'none':'';
  if(a)a.textContent=(c?'▸':'▾')+' קבץ / פרוש';
}
function renderGoalsHzSummary(){
  const el=document.getElementById('goals-hz-summary');
  if(!el)return;
  const active=(D.goals||[]).filter(g=>!g.done);
  const buckets={};
  active.forEach(g=>{
    const hi=(g.h>=0&&g.h<=3)?g.h:'x';
    if(!buckets[hi])buckets[hi]={need:0,save:0,count:0};
    buckets[hi].need+=toILS(parseFloat(g.needed)||0,g.neededCurrency||'ILS');
    buckets[hi].save+=toILS(parseFloat(g.saved)||0,g.savedCurrency||'ILS');
    buckets[hi].count++;
  });
  const order=[0,1,2,3,'x'];
  const labels={0:'12 חודשים קרובים',1:'1–5 שנים',2:'5–10 שנים',3:'10+ שנים',x:'ללא טווח'};
  const icons={0:'⚡',1:'📅',2:'🌱',3:'🌳',x:'❓'};
  const keys=order.filter(k=>buckets[k]);
  if(!keys.length){el.innerHTML='';return;}
  let totNeed=0,totSave=0,rows='';
  keys.forEach(k=>{
    const b=buckets[k];totNeed+=b.need;totSave+=b.save;
    const gap=Math.max(0,b.need-b.save);
    rows+=`<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid rgba(30,45,69,.5)">
      <div style="min-width:0">
        <div style="font-size:13px;font-weight:700;color:var(--white)">${icons[k]} ${labels[k]}</div>
        <div style="font-size:10.5px;color:var(--t3)">${b.count} ${b.count===1?'מטרה':'מטרות'}${b.save>0?' · נצבר '+fmt(b.save):''}${gap>0?' · נשאר '+fmt(gap):''}</div>
      </div>
      <div style="font-size:15px;font-weight:800;color:var(--teal);white-space:nowrap">${fmt(b.need)}</div>
    </div>`;
  });
  const totGap=Math.max(0,totNeed-totSave);
  el.innerHTML=`
  <div style="background:var(--s2);border:1px solid var(--border);border-radius:12px;padding:12px 14px;margin-bottom:14px">
    <div onclick="toggleHzSummary()" style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;cursor:pointer">
      <div style="min-width:0">
        <div style="font-size:13px;font-weight:800;color:var(--white);margin-bottom:2px">📊 סיכום לפי טווחי זמן</div>
        <div style="font-size:11px;color:var(--t3)">כמה כסף צריך בסך הכל לכל טווח (סכום היעד של המטרות)</div>
      </div>
      <span id="hzsum-arrow" style="color:var(--t2);font-size:12px;font-weight:700;white-space:nowrap">▾ קבץ / פרוש</span>
    </div>
    <div id="hzsum-body" style="margin-top:6px">
      ${rows}
      <div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0 2px;margin-top:2px;border-top:1px solid var(--border)">
        <div style="font-size:12px;font-weight:800;color:var(--t2)">סה"כ כל המטרות${totGap>0?' · נשאר '+fmt(totGap):''}</div>
        <div style="font-size:16px;font-weight:800;color:var(--teal)">${fmt(totNeed)}</div>
      </div>
    </div>
  </div>`;
  setTimeout(applyHzSummary,0);
}
let _expandedGoals=new Set(); // which goal cards are open for editing (default: compact)
function renderGoals(){
  const hzEl=document.getElementById('goals-by-horizon');hzEl.innerHTML='';
  const active=(D.goals||[]).filter(g=>!g.done);
  if(!active.length){
    hzEl.innerHTML=`<p style="color:var(--t3);font-size:13px;text-align:right;padding:10px 0">${g('לחץ','לחצי')} "הוספת מטרה חדשה" כדי להתחיל</p>`;
  } else {
    const ctrl=document.createElement('div');
    ctrl.style.cssText='text-align:left;margin-bottom:10px';
    ctrl.innerHTML=`<button onclick="toggleAllGoals()" style="background:none;border:none;color:var(--t2);font-family:var(--font);font-size:12px;cursor:pointer;padding:0">▾ פרוש / קבץ הכל</button>`;
    hzEl.appendChild(ctrl);
    const byH=[[],[],[],[]];const unset=[];
    active.forEach(goal=>{
      const idx=(D.goals||[]).indexOf(goal);
      (goal.h>=0&&goal.h<=3)?byH[goal.h].push({goal,idx}):unset.push({goal,idx});
    });
    const buildGroup=(items,title)=>{
      const grp=document.createElement('div');grp.className='hz-group';
      if(title)grp.innerHTML=`<div class="hz-group-title">${title}</div>`;
      const grid=document.createElement('div');grid.className='goal-grid';
      items.forEach(({goal,idx})=>grid.appendChild(mkGoal(goal,idx)));
      grp.appendChild(grid);
      hzEl.appendChild(grp);
    };
    HZ.forEach((hz,hi)=>{if(byH[hi].length)buildGroup(byH[hi],hz);});
    if(unset.length)buildGroup(unset,'ללא טווח');
  }
  const doneEl=document.getElementById('goals-done-list');doneEl.innerHTML='';
  const done=(D.goals||[]).filter(g=>g.done);
  if(!done.length)doneEl.innerHTML='<p style="color:var(--t3);font-size:13px;text-align:right;padding:10px 0">עוד לא הושלמו מטרות — המשך לעבוד! 💪</p>';
  else{
    const grid=document.createElement('div');grid.className='goal-grid';
    done.forEach(g=>grid.appendChild(mkGoal(g,(D.goals||[]).indexOf(g))));
    doneEl.appendChild(grid);
  }
  renderGoalsHzSummary();
  renderPortfolioGoalCard();
  setTimeout(attachAllNumFormats,0);
}
// ══ PORTFOLIO REMINDER CARD ══
// The portfolio is an ongoing "goal" with no target amount — free money left
// after the important goals goes there. Shown at the bottom of the goals list
// so clients see it as a destination next to their regular goals.
function renderPortfolioGoalCard(){
  const el=document.getElementById('portfolio-goal-card');
  if(el)el.innerHTML=''; // "תיק השקעות — מטרה שוטפת" card removed per request
  return;
  /* eslint-disable no-unreachable */
  const total=(D.portfolios||[]).flatMap(p=>p.items||[]).reduce((s,p)=>s+(parseFloat(p.value)||0),0);
  el.innerHTML=`
  <div style="margin-top:14px;background:linear-gradient(135deg,rgba(66,235,214,.10),rgba(66,235,214,.03));border:1.5px solid rgba(66,235,214,.35);border-radius:14px;padding:14px 16px">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap">
      <div style="min-width:0;flex:1">
        <div style="font-size:14px;font-weight:800;color:var(--teal)">📈 תיק השקעות — מטרה שוטפת</div>
        <div style="font-size:11.5px;color:var(--t2);margin-top:3px;line-height:1.6">
          לתיק אין סכום יעד — הוא המקום שאליו עובר הכסף הפנוי שנשאר אחרי המטרות החשובות, כל חודש.</div>
      </div>
      ${total>0?`<div style="text-align:left;flex-shrink:0">
        <div style="font-size:18px;font-weight:800;color:var(--teal)">${fmt(total)}</div>
        <div style="font-size:10px;color:var(--t3)">שווי נוכחי</div>
      </div>`:''}
    </div>
    <button onclick="goToTab('portfolio')"
      style="margin-top:10px;background:rgba(66,235,214,.12);border:1px solid var(--teal-border);color:var(--teal);border-radius:9px;padding:7px 14px;font-family:var(--font);font-size:12px;font-weight:700;cursor:pointer">
      💰 הפקדתי כסף לתיק — לעדכון השווי ←
    </button>
  </div>`;
}
function toggleGoalCollapse(i){
  const body=document.getElementById('goal-body-'+i);
  const card=document.getElementById('goal-card-'+i);
  if(!body||!card)return;
  const nowExpanded=body.style.display==='none';
  body.style.display=nowExpanded?'':'none';
  card.classList.toggle('expanded',nowExpanded);
  const chev=card.querySelector('.gs-chev');if(chev)chev.textContent=nowExpanded?'▾':'▸';
  if(nowExpanded)_expandedGoals.add(i);else _expandedGoals.delete(i);
}
function toggleAllGoals(){
  const cards=[...document.querySelectorAll('#goals-by-horizon .goal-card')];
  const anyExpanded=cards.some(c=>c.classList.contains('expanded'));
  cards.forEach(c=>{
    const body=c.querySelector('.goal-body');const chev=c.querySelector('.gs-chev');
    const i=+c.id.replace('goal-card-','');
    if(anyExpanded){if(body)body.style.display='none';c.classList.remove('expanded');if(chev)chev.textContent='▸';_expandedGoals.delete(i);}
    else{if(body)body.style.display='';c.classList.add('expanded');if(chev)chev.textContent='▾';_expandedGoals.add(i);}
  });
}
// Keep the compact summary (bar / % / amount) in sync while editing in the body.
function refreshGoalSummary(card,i){
  if(!card)return;
  const sv=parseFloat(D.goals[i].saved)||0,nd=parseFloat(D.goals[i].needed)||0;
  const pct=nd>0?Math.min(100,Math.round(sv/nd*100)):0;
  const cur=D.goals[i].savedCurrency||'ILS';
  const gp=card.querySelector('.gs-pct');if(gp)gp.textContent=pct+'%';
  const ga=card.querySelector('.gs-amt');if(ga)ga.textContent=nd>0?fmtCur(sv,cur)+' / '+fmtCur(nd,D.goals[i].neededCurrency||'ILS'):(sv>0?fmtCur(sv,cur):'טרם הוגדר יעד');
}
// Months per horizon index — matches HZ labels: 12m / 1-5y / 5-10y / 10+y
const GOAL_HZ_MONTHS=[12,36,84,180];
function mkGoal(g,i){
  const sv=parseFloat(g.saved)||0,nd=parseFloat(g.needed)||0;
  const pct=nd>0?Math.min(100,Math.round(sv/nd*100)):0;
  const hi=g.h>=0&&g.h<=3?g.h:null;
  const isDone=g.done;
  const remaining=nd-sv;
  const hzMonths=hi!==null?GOAL_HZ_MONTHS[hi]:GOAL_HZ_MONTHS[0];
  const monthlyNeeded=(!isDone&&remaining>0&&nd>0&&hi!==null)?Math.ceil(remaining/hzMonths):0;
  const hzLabel=hi===0?'12 חודשים':hi===1?'3 שנים':hi===2?'7 שנים':'15 שנה';
  const expanded=_expandedGoals.has(i); // open for editing?
  const d=document.createElement('div');
  d.id='goal-card-'+i;
  d.className='goal-card'+(isDone?' completed':'')+(expanded?' expanded':'');
  const hzSel=!isDone
    ?`<select class="htag ${hi!==null?HC[hi]:'htag-new'}" onchange="setH(${i},+this.value,this)" onclick="event.stopPropagation()">
        <option value="-1"${hi===null?' selected':''} style="background:#1e2d45;color:#94a3b8">בחר טווח</option>
        ${HZ.map((h,hi2)=>`<option value="${hi2}"${hi2===hi?' selected':''} style="background:#1e2d45;color:#e2e8f0">${h}</option>`).join('')}
      </select>`
    :'<span class="htag" style="font-size:11px;color:#6ee7b7;background:rgba(16,185,129,.2)">✅ הושלם</span>';
  const cur=g.savedCurrency||'ILS';
  const inpStyle='background:var(--s2);border:1px solid var(--border);border-radius:8px;color:var(--t1);font-family:var(--font);font-size:13px;padding:6px 10px;direction:rtl;width:100%';
  const curSel=(field,val)=>`<select data-i="${i}" data-f="${field}" onchange="gu(this)" style="background:var(--s2);border:1px solid var(--border);border-radius:6px;color:var(--teal);font-family:var(--font);font-size:12px;font-weight:700;padding:2px 4px;width:52px;flex-shrink:0">
    <option value="ILS"${(val||'ILS')==='ILS'?' selected':''}>₪</option>
    <option value="USD"${val==='USD'?' selected':''}>$</option>
    <option value="EUR"${val==='EUR'?' selected':''}>€</option>
  </select>`;
  const neededLbl=cfSplitOn()?'כמה כסף אני צריך למטרה הזו סה"כ?':'סכום יעד<span class="q-tip">?<span class="q-popup">כמה כסף סה"כ תצטרך כדי להשיג את המטרה?</span></span>'; // clearer wording (beta, v=240)
  const neededBlock=`<div class="mf"><label>${neededLbl}</label>
    <div style="display:flex;gap:6px;align-items:center">
      ${curSel('neededCurrency',g.neededCurrency)}
      <input type="number" value="${g.needed||''}" placeholder="0" data-i="${i}" data-f="needed" oninput="gu(this)" onblur="validateNum(this.value,'goalNeeded',this)" style="flex:1"/>
    </div>
  </div>`;
  // Inline migration: init goalLocs for any goal that doesn't have it yet
  if(!g.goalLocs){
    const migratedWhere=g.where||'',migratedAmt=g.saved||'';
    g.goalLocs=migratedWhere||migratedAmt?[{where:migratedWhere,amount:migratedAmt}]:[];
    g.where='';
    setTimeout(markDirty,0);
  }
  let bodyContent;
  if(Array.isArray(g.goalLocs)){
    const locsTotal=g.goalLocs.reduce((s,l)=>s+(parseFloat(l.amount)||0),0);
    const locsRows=g.goalLocs.map((loc,li)=>`
      <div style="display:grid;grid-template-columns:1fr 110px 22px;gap:6px;align-items:center;margin-bottom:6px">
        <input value="${esc(loc.where||'')}" placeholder='עו"ש, קרן כספית...'
          oninput="updateGoalLoc(${i},${li},'where',this.value)"
          style="${inpStyle}"/>
        <input type="number" value="${loc.amount||''}" placeholder="0" data-no-fmt
          oninput="updateGoalLoc(${i},${li},'amount',this.value)"
          style="background:var(--s2);border:1px solid var(--border);border-radius:8px;color:var(--t1);font-family:var(--font);font-size:13px;padding:6px 10px;width:100%"/>
        <button onclick="removeGoalLoc(${i},${li})" style="background:none;border:none;color:var(--t3);cursor:pointer;font-size:18px;padding:0;line-height:1">×</button>
      </div>`).join('');
    const emptyHint=!g.goalLocs.length?`<div style="font-size:12px;color:var(--t3);padding:4px 0;text-align:right">לחץ + כדי לפרט מאיזו השקעה הכסף נלקח</div>`:'';
    const totalDisplay=locsTotal>0?`<span class="goal-locs-total" style="font-size:13px;font-weight:800;color:var(--teal)">${fmtCur(locsTotal,cur)}</span>`:'';
    bodyContent=`
      <div class="mf" style="margin-bottom:10px">
        <label>מאיזו השקעה הכסף נלקח?<span class="q-tip">?<span class="q-popup">מאיזה מקום/השקעה מגיע הכסף שמיועד למטרה הזו — כלומר היכן הוא מופקד כרגע? לדוגמה: עו"ש, תיק השקעות, קרן כספית. אפשר לפרט כמה מקומות עם הסכום בכל אחד.</span></span></label>
        <div id="goal-locs-${i}" style="margin-top:6px">${locsRows}${emptyHint}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px">
          <button onclick="addGoalLoc(${i})" style="background:none;border:1px dashed var(--border);border-radius:8px;color:var(--t2);font-family:var(--font);font-size:12px;padding:4px 10px;cursor:pointer">+ הוסף מיקום</button>
          ${totalDisplay}
        </div>
      </div>
      <div class="gnums">${neededBlock}</div>`;
  } else {
    bodyContent=`
      <div class="gnums">
        <div class="mf"><label>כמה חסכת<span class="q-tip">?<span class="q-popup">כמה כסף כבר חסכת עד היום למטרה הזאת?</span></span></label>
          <div style="display:flex;gap:6px;align-items:center">
            ${curSel('savedCurrency',g.savedCurrency)}
            <input type="number" value="${g.saved||''}" placeholder="0" data-i="${i}" data-f="saved" oninput="gu(this)" onblur="validateNum(this.value,'goalSaved',this)" style="flex:1"/>
          </div>
        </div>
        ${neededBlock}
      </div>
      <div class="mf" style="margin-bottom:9px"><label>מאיזו השקעה הכסף נלקח<span class="q-tip">?<span class="q-popup">מאיזה מקום/השקעה מגיע הכסף שמיועד למטרה הזו — היכן הוא מופקד כרגע? לדוגמה: עו"ש, תיק השקעות, קרן כספית.</span></span></label>
        <input value="${esc(g.where)}" placeholder="עובר ושב / קרן כספית וכד׳" data-i="${i}" data-f="where" oninput="gu(this)"
          style="width:100%;background:transparent;border:none;outline:none;color:var(--white);font-family:var(--font);font-size:13px;text-align:right"/>
      </div>`;
  }
  const amtText=nd>0?`${fmtCur(sv,cur)} / ${fmtCur(nd,g.neededCurrency||'ILS')}`:(sv>0?fmtCur(sv,cur):'טרם הוגדר יעד');
  const doneBtn=`<button class="htag gs-done-btn" onclick="event.stopPropagation();toggleDone(${i})" style="background:rgba(16,185,129,.15);color:#6ee7b7;font-size:10.5px">${isDone?'↩ פתח':'✓ הושלם'}</button>`;
  d.innerHTML=`
    <div class="goal-summary" onclick="toggleGoalCollapse(${i})">
      <div class="gs-top">
        <input class="gs-name" value="${esc(g.name)}" placeholder="שם המטרה" data-i="${i}" data-f="name" oninput="gu(this)" onclick="event.stopPropagation()"/>
        <span class="gs-right">${hzSel}${doneBtn}<span class="gs-chev">${expanded?'▾':'▸'}</span></span>
      </div>
      <div class="pbar mini"><div class="pfill${isDone?' done':''}" style="width:${pct}%"></div></div>
      <div class="gs-row"><span class="gs-amt">${amtText}</span><span class="gs-pct${isDone?' done':''}">${pct}%</span></div>
    </div>
    <div class="goal-body" id="goal-body-${i}" style="display:${expanded?'':'none'}">
      <div class="goal-toolbar"><span class="mob-only-flex" style="gap:8px;align-items:center">${hzSel}${doneBtn}</span><button onclick="delGoal(${i})" style="background:transparent;border:1px solid var(--border);color:var(--t3);border-radius:8px;padding:4px 12px;font-family:var(--font);font-size:11.5px;font-weight:700;cursor:pointer" onmouseover="this.style.color='var(--red)';this.style.borderColor='rgba(239,68,68,.4)'" onmouseout="this.style.color='var(--t3)';this.style.borderColor='var(--border)'">🗑 מחק מטרה</button></div>
      ${bodyContent}
      <div class="plbl">${pct}% הושג${nd>0?' · נשאר '+fmtCur(nd-sv,g.neededCurrency||'ILS'):''}${isDone?' 🎉':''}</div>
    </div>`;
  return d;
}
function gu(el){
  const i=+el.dataset.i,f=el.dataset.f;
  D.goals[i][f]=el.value;
  const card=el.closest('.goal-card');
  const sv=parseFloat(D.goals[i].saved)||0,nd=parseFloat(D.goals[i].needed)||0;
  const pct=nd>0?Math.min(100,Math.round(sv/nd*100)):0;
  const fill=card.querySelector('.pfill');if(fill)fill.style.width=pct+'%';
  const lbl=card.querySelector('.plbl');if(lbl)lbl.textContent=pct+'% הושג'+(nd>0?' · נשאר '+fmt(nd-sv):'');
  refreshGoalSummary(card,i);
  if(f==='where'||f==='saved')renderLocsAutoSummary();
  if(f==='saved'){updateLocFooter();touchSection('goals');}
  if(f==='needed')touchSection('goals');
  markDirty();
}
function updateGoalLoc(goalIdx,locIdx,field,val){
  if(!D.goals[goalIdx].goalLocs)return;
  D.goals[goalIdx].goalLocs[locIdx][field]=val;
  if(field==='amount'){
    const total=D.goals[goalIdx].goalLocs.reduce((s,l)=>s+(parseFloat(l.amount)||0),0);
    D.goals[goalIdx].saved=String(total||'');
    const card=document.getElementById('goal-card-'+goalIdx);
    if(card){
      const nd=parseFloat(D.goals[goalIdx].needed)||0;
      const pct=nd>0?Math.min(100,Math.round(total/nd*100)):0;
      const fill=card.querySelector('.pfill');if(fill)fill.style.width=pct+'%';
      const lbl=card.querySelector('.plbl');if(lbl)lbl.textContent=pct+'% הושג'+(nd>0?' · נשאר '+fmtCur(nd-total,D.goals[goalIdx].neededCurrency||'ILS'):'');
      const totEl=card.querySelector('.goal-locs-total');if(totEl)totEl.textContent=fmtCur(total,D.goals[goalIdx].savedCurrency||'ILS');
      refreshGoalSummary(card,goalIdx);
    }
    updateLocFooter();touchSection('goals');renderLocsAutoSummary();
  }
  markDirty();
}
function addGoalLoc(i){
  if(!D.goals[i].goalLocs)D.goals[i].goalLocs=[];
  D.goals[i].goalLocs.push({where:'',amount:''});
  markDirty();
  const el=document.getElementById('goal-locs-'+i);
  if(!el)return;
  const li=D.goals[i].goalLocs.length-1;
  const inpStyle='background:var(--s2);border:1px solid var(--border);border-radius:8px;color:var(--t1);font-family:var(--font);font-size:13px;padding:6px 10px;direction:rtl;width:100%';
  const div=document.createElement('div');
  div.style.cssText='display:grid;grid-template-columns:1fr 110px 22px;gap:6px;align-items:center;margin-bottom:6px';
  div.innerHTML=`<input value="" placeholder='עו"ש, קרן כספית...' oninput="updateGoalLoc(${i},${li},'where',this.value)" style="${inpStyle}"/>
    <input type="number" value="" placeholder="0" data-no-fmt oninput="updateGoalLoc(${i},${li},'amount',this.value)" style="background:var(--s2);border:1px solid var(--border);border-radius:8px;color:var(--t1);font-family:var(--font);font-size:13px;padding:6px 10px;width:100%"/>
    <button onclick="removeGoalLoc(${i},${li})" style="background:none;border:none;color:var(--t3);cursor:pointer;font-size:18px;padding:0;line-height:1">×</button>`;
  el.appendChild(div);
  div.querySelector('input').focus();
}
function removeGoalLoc(i,li){
  if(!D.goals[i].goalLocs)return;
  D.goals[i].goalLocs.splice(li,1);
  const total=D.goals[i].goalLocs.reduce((s,l)=>s+(parseFloat(l.amount)||0),0);
  D.goals[i].saved=String(total||'');
  markDirty();
  renderGoals();
}
function migrateGoalLocs(){
  (D.goals||[]).forEach(g=>{
    if(g.name==='קרן חירום'&&!g.goalLocs){
      g.goalLocs=[{where:g.where||'',amount:g.saved||''},{where:'',amount:''}];
      g.where='';
    }
  });
}
function setH(i,h,sel){D.goals[i].h=h;renderGoals();touchSection('goals');markDirty();}
function toggleDone(i){// also refresh locations

  const gl=D.goals[i];
  // Validate all fields before marking as done
  if(!gl.done){
    const missing=[];
    if(!gl.name||!gl.name.trim())missing.push('שם המטרה');
    if(!gl.saved||parseFloat(gl.saved)<=0)missing.push('כמה חסכת');
    if(!gl.needed||parseFloat(gl.needed)<=0)missing.push('סכום יעד');
    if(!gl.goalLocs&&(!gl.where||!gl.where.trim()))missing.push('מאיזו השקעה הכסף נלקח');
    // h is always set (0-3), so horizon is always valid
    if(missing.length>0){
      showGoalError(i,'לא ניתן לסמן כהושלם — חסרים הפרטים הבאים: '+missing.join(', '));
      return;
    }
    if(parseFloat(gl.saved)<parseFloat(gl.needed)){
      if(!confirm('הסכום שחסכת ('+fmt(parseFloat(gl.saved))+') קטן מהיעד ('+fmt(parseFloat(gl.needed))+'). בכל זאת לסמן כהושלם?'))return;
    }
  }
  D.goals[i].done=!D.goals[i].done;
  renderGoals();renderLocsAutoSummary();markDirty();
}
function showGoalError(i,msg){
  // Show error inline inside the goal card
  const cards=document.querySelectorAll('.goal-card');
  if(cards[i]){
    let err=cards[i].querySelector('.goal-err');
    if(!err){err=document.createElement('div');err.className='goal-err';
      err.style.cssText='font-size:12px;color:#fca5a5;background:rgba(239,68,68,.1);border:1px solid rgba(239,68,68,.3);border-radius:8px;padding:8px 12px;margin-top:8px;text-align:right;';
      cards[i].appendChild(err);}
    err.textContent='⚠️ '+msg;
    setTimeout(()=>err.remove(),4000);
  }
}
function addGoal(){
  D.goals.push({name:'',where:'',saved:'',needed:'',h:-1,done:false,goalLocs:[]});
  const newIdx=D.goals.length-1; // the card we want to land on
  _expandedGoals.add(newIdx); // open the new goal for editing
  renderGoals();touchSection('goals');markDirty();
  setTimeout(()=>{
    const card=document.getElementById('goal-card-'+newIdx);
    if(!card)return;
    card.scrollIntoView({behavior:'smooth',block:'center'});
    const nameInput=card.querySelector('.gs-name');
    if(nameInput)nameInput.focus({preventScroll:true}); // focus the name without a second scroll jump
  },60);
}
function delGoal(i){D.goals.splice(i,1);renderGoals();renderLocsAutoSummary();markDirty();}

// ══ LOCATIONS ══
function renderLocs(){
  renderLocsInventory();
  renderLocsTransfer();
}
function renderLocsInventory(){
  const el=document.getElementById('locs-inventory');
  if(!el)return;
  el.innerHTML='';
  const manualLocs=(D.locations||[]).filter(l=>!l._auto);
  if(!manualLocs.length){
    el.innerHTML='<div style="font-size:13px;color:var(--t3);text-align:right;padding:4px 0 10px">טרם הוספת נכסים — לחץ "+ הוסף נכס" כדי להתחיל.</div>';
    return;
  }
  const hdr=document.createElement('div');
  hdr.style.cssText='display:flex;gap:0;font-size:10px;color:var(--t3);font-weight:700;padding:0 0 7px;border-bottom:1px solid var(--border);margin-bottom:4px;text-align:right';
  hdr.innerHTML='<span style="flex:1">שם נכס</span><span style="width:120px;text-align:right">סכום</span><span style="width:28px"></span>';
  el.appendChild(hdr);
  manualLocs.forEach(l=>{
    const ri=(D.locations||[]).indexOf(l);
    const row=document.createElement('div');
    row.style.cssText='display:flex;align-items:center;gap:6px;padding:7px 0;border-bottom:1px solid rgba(30,45,69,.5)';
    const lc=l.currency||'ILS';
    row.innerHTML=`
      <input value="${esc(l.name)}" placeholder="שם הנכס..." data-i="${ri}" data-f="name" oninput="lu(this)"
        style="flex:1;background:transparent;border:none;outline:none;color:var(--white);font-family:var(--font);font-size:13px;font-weight:600;text-align:right"/>
      <select data-i="${ri}" data-f="currency" onchange="lu(this);renderLocsInventory();renderLocsTransfer()"
        style="background:var(--s2);border:1px solid var(--border);border-radius:6px;color:var(--teal);font-family:var(--font);font-size:12px;font-weight:700;padding:2px 4px;width:52px;flex-shrink:0">
        <option value="ILS"${lc==='ILS'?' selected':''}>₪</option>
        <option value="USD"${lc==='USD'?' selected':''}>$</option>
        <option value="EUR"${lc==='EUR'?' selected':''}>€</option>
      </select>
      <input type="number" value="${l.amount||''}" placeholder="0" data-i="${ri}" data-f="amount" oninput="lu(this);updateLocsInventoryTotal();renderLocsTransfer()"
        style="width:110px;background:transparent;border:none;outline:none;font-family:var(--font);font-size:14px;font-weight:800;color:var(--teal);text-align:right;direction:rtl"/>
      <button class="bdel" onclick="delLoc(${ri})" style="flex-shrink:0;width:28px">×</button>`;
    el.appendChild(row);
  });
  // Live total footer — a stable element updated on every keystroke (see
  // updateLocsInventoryTotal), so the סה"כ recalculates as you type, not only
  // when a row is added.
  const ftr=document.createElement('div');
  ftr.id='locs-inv-total';
  el.appendChild(ftr);
  updateLocsInventoryTotal();
  setTimeout(attachAllNumFormats,0);
}
// Recompute the assets-inventory total(s) in place, without re-rendering the
// input rows (which would drop keyboard focus).
function updateLocsInventoryTotal(){
  const ftr=document.getElementById('locs-inv-total');
  if(!ftr)return;
  const totByCur={};
  (D.locations||[]).filter(l=>!l._auto).forEach(l=>{
    const c=l.currency||'ILS',a=parseFloat(String(l.amount||'').replace(/,/g,''))||0;
    if(a)totByCur[c]=(totByCur[c]||0)+a;
  });
  if(!Object.keys(totByCur).length){ftr.removeAttribute('style');ftr.innerHTML='';return;}
  ftr.style.cssText='padding:9px 0 2px;margin-top:2px;border-top:1px solid var(--border)';
  ftr.innerHTML=Object.entries(totByCur).map(([c,a])=>
    `<div style="display:flex;justify-content:space-between;padding:3px 0">
      <span style="font-size:12px;color:var(--t3)">סה"כ ${c==='ILS'?'שקל':c==='USD'?'דולר':'אירו'}</span>
      <span style="font-size:14px;font-weight:800;color:var(--teal)">${fmtCur(a,c)}</span>
    </div>`).join('');
}
function renderLocsTransfer(){
  const el=document.getElementById('locs-transfer');
  if(!el)return;
  el.innerHTML='';
  const withAmt=(D.locations||[]).filter(l=>!l._auto&&parseFloat(l.amount)>0);
  if(!withAmt.length){
    el.innerHTML='<div style="font-size:13px;color:var(--t3);text-align:right;padding:4px 0">מלא את רשימת הנכסים למעלה כדי לתכנן העברות.</div>';
    updateLocFooter();return;
  }
  withAmt.forEach(l=>{
    const ri=(D.locations||[]).indexOf(l);
    // Normalize the text so the box height matches the real number of lines:
    // drop trailing spaces before line breaks, collapse blank lines, trim the end.
    const wt=String(l.whereTo||'').replace(/[ \t]+\n/g,'\n').replace(/\n{2,}/g,'\n').replace(/\s+$/,'');
    const hasTo=wt.trim();
    const wtRows=Math.max(1,wt.split('\n').length);
    const row=document.createElement('div');
    row.style.cssText='display:grid;grid-template-columns:1fr 32px 1fr 26px;align-items:stretch;margin-bottom:8px;transition:opacity .15s';
    row.setAttribute('draggable','true');
    row.dataset.locIdx=ri;
    row.innerHTML=`
      <div style="background:var(--s2);border:1px solid var(--border);border-radius:0 10px 10px 0;padding:9px 12px;text-align:right">
        <div style="font-size:13px;font-weight:600;color:var(--white)">${esc(l.name||'ללא שם')}</div>
        <div style="font-size:13px;font-weight:800;color:var(--teal);margin-top:2px">${fmtCur(parseFloat(l.amount)||0,l.currency||'ILS')}</div>
      </div>
      <div style="display:flex;align-items:center;justify-content:center;background:var(--s2);
        border-top:1px solid var(--border);border-bottom:1px solid var(--border);
        font-size:20px;user-select:none;color:${hasTo?'var(--teal)':'var(--border)'}">⟵</div>
      <div style="background:${hasTo?'rgba(66,235,214,.06)':'transparent'};
        border:1px solid ${hasTo?'var(--teal-border)':'var(--border)'};
        border-radius:10px 0 0 10px;border-left:none;
        padding:9px 12px;display:flex;align-items:flex-start">
        <textarea placeholder="לאן מועבר הכסף" data-i="${ri}" data-f="whereTo"
          oninput="lu(this);autoResize(this)" ondragstart="event.stopPropagation()"
          rows="${wtRows}"
          style="background:transparent;border:none;outline:none;resize:none;overflow:hidden;
            color:${hasTo?'var(--teal)':'var(--t2)'};font-family:var(--font);font-size:13px;
            font-weight:${hasTo?'600':'400'};text-align:right;width:100%;line-height:1.55;
            padding:0;min-height:1.55em;direction:rtl">${esc(wt)}</textarea>
      </div>
      <div style="display:flex;align-items:center;justify-content:center;color:var(--t3);
        font-size:18px;cursor:grab;user-select:none;padding:0 2px" title="גרור לשינוי סדר">⠿</div>`;
    // Drag events
    row.addEventListener('dragstart',e=>{
      _dragLocIdx=ri;
      e.dataTransfer.effectAllowed='move';
      setTimeout(()=>{row.style.opacity='0.35';},0);
    });
    row.addEventListener('dragend',()=>{
      row.style.opacity='';
      _dragLocIdx=null;
      el.querySelectorAll('.loc-drop-target').forEach(r=>r.classList.remove('loc-drop-target'));
    });
    row.addEventListener('dragover',e=>{
      if(_dragLocIdx===null||_dragLocIdx===ri)return;
      e.preventDefault();
      e.dataTransfer.dropEffect='move';
      el.querySelectorAll('.loc-drop-target').forEach(r=>r.classList.remove('loc-drop-target'));
      row.classList.add('loc-drop-target');
    });
    row.addEventListener('dragleave',()=>{
      row.classList.remove('loc-drop-target');
    });
    row.addEventListener('drop',e=>{
      e.preventDefault();
      const fromIdx=_dragLocIdx;
      const toIdx=ri;
      row.classList.remove('loc-drop-target');
      if(fromIdx===null||fromIdx===toIdx)return;
      const loc=D.locations.splice(fromIdx,1)[0];
      D.locations.splice(fromIdx<toIdx?toIdx-1:toIdx,0,loc);
      _dragLocIdx=null;
      renderLocs();
      markDirty();
    });
    el.appendChild(row);
  });
  setTimeout(()=>{el.querySelectorAll('textarea').forEach(autoResize);},0);
  updateLocFooter();
}
function updateLocFooter(){
  const el=document.getElementById('loc-footer');
  if(!el)return;
  // Assets total per currency
  const assetsByCur={};
  (D.locations||[]).filter(l=>!l._auto).forEach(l=>{
    const c=l.currency||'ILS',a=parseFloat(l.amount)||0;
    if(a)assetsByCur[c]=(assetsByCur[c]||0)+a;
  });
  if(!Object.keys(assetsByCur).length){el.innerHTML='';return;}
  const totalILS=Object.entries(assetsByCur).reduce((s,[c,a])=>s+toILS(a,c),0);
  // Goals allocated per currency
  const goalsByCur={};
  (D.goals||[]).filter(g=>!g.done&&parseFloat(g.saved)).forEach(g=>{
    const c=g.savedCurrency||'ILS';goalsByCur[c]=(goalsByCur[c]||0)+(parseFloat(g.saved)||0);
  });
  const allocatedILS=Object.entries(goalsByCur).reduce((s,[c,a])=>s+toILS(a,c),0);
  const fmtMulti=(byCur)=>Object.entries(byCur).map(([c,a])=>`<span style="margin-right:6px">${fmtCur(a,c)}</span>`).join('');
  // Dominant goal currency for unallocated display
  const goalCurList=Object.keys(goalsByCur);
  const domGoalCur=goalCurList.length?goalCurList[0]:'ILS';
  // Money not tied to a goal, and how much of it the user marked for the portfolio
  const unallocBeforePort=Math.max(0,totalILS-allocatedILS);
  const portAllocILS=Math.min(Math.max(0,parseFloat(D.locPortfolioAllocILS)||0),unallocBeforePort);
  const unallocatedILS=unallocBeforePort-portAllocILS;
  const portInputVal=portAllocILS>0?Math.round(fromILS(portAllocILS,domGoalCur)):'';
  // Mismatch: goals claim more money than actually exists in the accounts above.
  // Usually means money moved elsewhere (e.g. into the stock portfolio) without
  // the goals being updated — the scenario we want to catch.
  const overGoalILS=allocatedILS-totalILS;
  const mismatchLine=overGoalILS>100?`
    <div style="background:rgba(239,68,68,.1);border:1px solid rgba(239,68,68,.4);border-radius:10px;padding:11px 13px;margin-bottom:12px;font-size:12px;line-height:1.65;color:#fca5a5">
      <div style="font-weight:800;color:#f87171;margin-bottom:3px">⚠️ אי-התאמה במספרים</div>
      סימנת <b>${fmt(allocatedILS)}</b> כ"שמור למטרות", אבל בחשבונות שלמעלה יש רק <b>${fmt(totalILS)}</b> — פער של <b>${fmt(overGoalILS)}</b>.<br>
      כנראה חלק מהכסף עבר למקום אחר (למשל לשוק ההון) והמטרות עדיין לא עודכנו. עדכן את "כמה כבר נחסך" בכל מטרה, או הוסף/עדכן את החשבון החסר למעלה.
    </div>`:'';
  const portLine=(unallocBeforePort>100||portAllocILS>0)?`
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 0;font-size:13px;flex-wrap:wrap">
      <span style="display:flex;flex-direction:column;gap:1px">
        <span style="color:var(--teal);display:flex;align-items:center;gap:5px">📈 מיועד להשקעה בשוק ההון</span>
        <span style="font-size:10px;color:var(--t3)">כסף שמושקע או שמיועד להשקעה בתיק</span>
      </span>
      <span style="display:flex;align-items:center;gap:6px">
        ${unallocatedILS>100?`<button onclick="allocRestToPort()" title="הקצה את כל היתרה לתיק"
          style="background:transparent;border:1px solid var(--teal-border);color:var(--teal);border-radius:7px;padding:3px 9px;font-family:var(--font);font-size:10.5px;font-weight:700;cursor:pointer;white-space:nowrap">הקצה את היתרה</button>`:''}
        <input type="number" data-no-fmt value="${portInputVal}" placeholder="0" onchange="setLocPortAlloc(this.value,'${domGoalCur}')"
          style="width:108px;background:var(--s2);border:1px solid var(--teal-border);border-radius:8px;color:var(--teal);font-family:var(--font);font-size:13px;font-weight:800;padding:5px 8px;text-align:right"/>
      </span>
    </div>`:'';
  el.innerHTML=`<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">
    ${mismatchLine}
    ${allocatedILS>0?`<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;font-size:13px;flex-wrap:wrap;gap:4px">
      <span style="display:flex;flex-direction:column;gap:1px">
        <span style="color:var(--t2)">💰 שמור למטרות שלך</span>
        <span style="font-size:10px;color:var(--t3)">כסף שכבר נחסך עבור המטרות (קרן חירום, חופשה…)</span>
      </span>
      <span style="color:var(--teal);font-weight:700;direction:ltr">${fmtMulti(goalsByCur)}</span>
    </div>`:''}
    ${portLine}
    ${unallocatedILS>100?`<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;font-size:13px;gap:8px">
      <span style="display:flex;flex-direction:column;gap:1px">
        <span style="color:var(--amber)">⚠ כסף חופשי — עדיין לא שויך</span>
        <span style="font-size:10px;color:var(--t3)">קיים בחשבון אך לא סומן למטרה או לתיק</span>
      </span>
      <span style="color:var(--amber);font-weight:700">${fmtCur(fromILS(unallocatedILS,domGoalCur),domGoalCur)}</span>
    </div>`:((allocatedILS>0||portAllocILS>0)?'<div style="font-size:12px;color:var(--teal);padding:5px 0">✓ כל הכסף שויך למטרות או לתיק</div>':'')}
    <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0 2px;margin-top:2px;border-top:1px solid var(--border);flex-wrap:wrap;gap:4px">
      <span style="font-size:12px;color:var(--t3)">💼 סה"כ הכסף שלך בחשבונות</span>
      <span style="font-size:14px;font-weight:800;color:var(--teal);direction:ltr">${fmtMulti(assetsByCur)}</span>
    </div>
    <button type="button" onclick="toggleLocSourceHelp()" style="margin-top:8px;background:transparent;border:none;color:var(--t3);font-family:var(--font);font-size:11.5px;cursor:pointer;padding:2px 0;text-decoration:underline;text-underline-offset:2px">ℹ️ מאיפה המספרים האלה?</button>
    <div id="loc-src-help" style="display:none;margin-top:6px;background:var(--s2);border:1px solid var(--border);border-radius:9px;padding:11px 13px;font-size:11.5px;line-height:1.7;color:var(--t2)">
      <div style="font-weight:800;color:var(--t1);margin-bottom:5px">מאיפה כל מספר מגיע:</div>
      <div>• <b>💼 סה"כ הכסף בחשבונות</b> — סכום כל החשבונות שרשומים למעלה (עו"ש, תיק, חסכונות): <b>${fmt(totalILS)}</b>.</div>
      <div>• <b>💰 שמור למטרות</b> — סכום "כמה כבר נחסך" מכל המטרות הפעילות: <b>${fmt(allocatedILS)}</b>.</div>
      <div>• <b>📈 מיועד להשקעה</b> — הסכום שהוקלד ידנית בתיבה למעלה: <b>${fmt(portAllocILS)}</b>.</div>
      <div>• <b>⚠ כסף חופשי (טרם שויך)</b> — מה שנשאר אחרי שתי ההקצאות: <b>${fmt(totalILS)}</b> − <b>${fmt(allocatedILS)}</b> − <b>${fmt(portAllocILS)}</b> = <b style="color:var(--amber)">${fmt(unallocatedILS)}</b>.</div>
      ${unallocatedILS>100?`<div style="margin-top:6px;color:var(--t3)">כסף שמופיע כ"טרם הוקצה" באמת קיים באחד החשבונות — הוא פשוט עדיין לא שויך למטרה או לתיק. שייך אותו למטרה, הגדל את המספר בתיבה, או לחץ <b>"הקצה את היתרה"</b>.</div>`:''}
    </div>
  </div>`;
  setTimeout(attachAllNumFormats,0);
}
// Toggle the "where do these numbers come from" explainer under the assets summary
function toggleLocSourceHelp(){
  const el=document.getElementById('loc-src-help');
  if(el)el.style.display=el.style.display==='none'?'block':'none';
}
// Mark how much of the unallocated money goes to the investment portfolio
function setLocPortAlloc(val,cur){
  const n=parseFloat(String(val).replace(/,/g,''))||0;
  D.locPortfolioAllocILS=Math.max(0,toILS(n,cur||'ILS'));
  markDirty();updateLocFooter();
}
// Assign everything not tied to a goal to the portfolio
function allocRestToPort(){
  const total=(D.locations||[]).filter(l=>!l._auto).reduce((s,l)=>s+toILS(parseFloat(l.amount)||0,l.currency||'ILS'),0);
  const goals=(D.goals||[]).filter(g=>!g.done).reduce((s,g)=>s+toILS(parseFloat(g.saved)||0,g.savedCurrency||'ILS'),0);
  D.locPortfolioAllocILS=Math.max(0,total-goals);
  markDirty();updateLocFooter();
}
function lu(el){
  const i=+el.dataset.i,f=el.dataset.f;
  if(!D.locations[i])return;
  D.locations[i][f]=el.value;
  if(f==='amount')D.locations[i]._manual=true;
  if(f==='whereTo')updateLocFooter();
  markDirty();
}
function addLoc(){D.locations.push({name:'',amount:'',whereTo:'',_manual:true});renderLocs();markDirty();}
function delLoc(i){D.locations.splice(i,1);renderLocs();markDirty();}

// Collapse/expand the "דברים שעשיתם בפגישה עם תום" block (assets + transfer plan).
// Collapsed by default — it's one-time meeting content, not part of the monthly routine.
function toggleMeetingSection(){
  const body=document.getElementById('meeting-section-body');
  const arrow=document.getElementById('meeting-toggle-arrow');
  if(!body)return;
  const open=body.style.display!=='none';
  body.style.display=open?'none':'block';
  if(arrow)arrow.textContent=open?'▸':'▾';
}

// ══ SMART TRANSFER PLAN ══
// Step 1: the user picks which goals participate and in what priority order.
// Step 2: the plan allocates money only to the checked goals, in that order:
// reserve the "אפס החדש" in עו"ש → checked goal gaps → remainder to portfolio.
let _planPick=[];
function buildTransferPlan(){
  // Goals that still have a gap, ordered by saved preferences (fallback: horizon)
  const candidates=(D.goals||[]).filter(gl=>!gl.done&&(gl.name||'').trim())
    .map(gl=>({name:gl.name,h:gl.h||0,gap:goalGapILS(gl)}))
    .filter(t=>t.gap>=1); // reached its target (even if not marked done) → nothing to transfer
  if(!candidates.length){
    // No open goal gaps — build directly (everything free goes to the portfolio)
    _planPick=[];
    planPickBuild();
    return;
  }
  const prefs=D.planPrefs||{order:[],excluded:[]};
  candidates.sort((a,b)=>{
    const ia=prefs.order.indexOf(a.name),ib=prefs.order.indexOf(b.name);
    if(ia!==-1&&ib!==-1)return ia-ib;
    if(ia!==-1)return -1;
    if(ib!==-1)return 1;
    return a.h-b.h;
  });
  _planPick=candidates.map(t=>({...t,use:!prefs.excluded.includes(t.name)}));
  renderPlanPicker();
}
function renderPlanPicker(){
  const el=document.getElementById('locs-plan');
  if(!el)return;
  let html=`<div style="background:var(--s2);border:1px solid var(--border);border-radius:12px;padding:12px 14px;margin-top:10px">
    <div style="font-size:13px;font-weight:700;color:var(--white);margin-bottom:4px">לאילו מטרות להקצות כסף?</div>
    <div style="font-size:11.5px;color:var(--t3);margin-bottom:10px;line-height:1.6">
      סמן ✓ רק את המטרות שחשובות לך עכשיו, וסדר אותן לפי עדיפות עם החצים — הכסף יוקצה לפי הסדר הזה. מה שלא מסומן לא יקבל כסף, והעודף יעבור לתיק ההשקעות.</div>`;
  _planPick.forEach((t,i)=>{
    html+=`<div style="display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid rgba(30,45,69,.5);opacity:${t.use?1:.45}">
      <input type="checkbox" ${t.use?'checked':''} onchange="planPickToggle(${i})"
        style="width:17px;height:17px;accent-color:var(--teal);cursor:pointer;flex-shrink:0"/>
      <span style="font-size:12px;color:var(--t3);width:16px;text-align:center;flex-shrink:0">${i+1}</span>
      <span style="flex:1;font-size:13px;font-weight:600;color:var(--white);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">🎯 ${esc(t.name)}</span>
      <span style="font-size:11.5px;color:var(--t3);white-space:nowrap">חסרים ${fmt(t.gap)}</span>
      <span style="display:flex;flex-direction:column;flex-shrink:0">
        <button onclick="planPickMove(${i},-1)" ${i===0?'disabled':''} style="background:none;border:none;color:${i===0?'var(--border)':'var(--teal)'};cursor:${i===0?'default':'pointer'};font-size:11px;padding:0 4px;line-height:1.2">▲</button>
        <button onclick="planPickMove(${i},1)" ${i===_planPick.length-1?'disabled':''} style="background:none;border:none;color:${i===_planPick.length-1?'var(--border)':'var(--teal)'};cursor:${i===_planPick.length-1?'default':'pointer'};font-size:11px;padding:0 4px;line-height:1.2">▼</button>
      </span>
    </div>`;
  });
  html+=`<div style="display:flex;gap:8px;margin-top:12px">
    <button class="btnadd" style="flex:1;margin:0" onclick="planPickBuild()">בנה תוכנית לפי הסדר הזה ←</button>
    <button onclick="document.getElementById('locs-plan').innerHTML='';renderTransferPlan()"
      style="background:transparent;border:1px solid var(--border);color:var(--t3);border-radius:10px;padding:8px 16px;font-family:var(--font);font-size:12px;cursor:pointer">ביטול</button>
  </div></div>`;
  el.innerHTML=html;
}
function planPickToggle(i){
  _planPick[i].use=!_planPick[i].use;
  renderPlanPicker();
}
function planPickMove(i,dir){
  const j=i+dir;
  if(j<0||j>=_planPick.length)return;
  [_planPick[i],_planPick[j]]=[_planPick[j],_planPick[i]];
  renderPlanPicker();
}
// Compute the allocation and write a readable summary into each asset's
// "לאן מועבר הכסף" field. Order per asset: keep the אפס חדש in עו"ש → honor the
// manual "מוקצה לתיק השקעות" from the summary → fill selected goal gaps by
// priority → any remainder to the portfolio. Fields stay fully editable.
function planPickBuild(){
  D.planPrefs={order:_planPick.map(t=>t.name),excluded:_planPick.filter(t=>!t.use).map(t=>t.name)};
  const targets=_planPick.filter(t=>t.use).map(t=>({...t}));
  const zero=parseFloat(String(D.cfZero||'0').replace(/,/g,''))||0;
  // Money already parked at goal locations — it stays put. Track which goal(s)
  // each location holds so the row can show "X נשאר ל<goal>" instead of hiding it.
  const goalsAt={},goalsAtDetail={};
  (D.goals||[]).filter(gl=>!gl.done).forEach(gl=>{
    (gl.goalLocs||[]).forEach(l=>{
      const k=(l.where||'').trim();if(!k)return;
      const amt=toILS(parseFloat(l.amount)||0,gl.savedCurrency||'ILS');
      if(amt<=0)return;
      goalsAt[k]=(goalsAt[k]||0)+amt;
      (goalsAtDetail[k]=goalsAtDetail[k]||[]).push({name:(gl.name||'מטרה').trim(),amt});
    });
  });
  // The user's explicit "מוקצה לתיק השקעות" is honored before goals
  let portReserve=Math.max(0,parseFloat(D.locPortfolioAllocILS)||0);
  let zeroReserved=false,filled=0;
  (D.locations||[]).filter(l=>!l._auto&&(l.name||'').trim()&&parseFloat(l.amount)>0).forEach(l=>{
    const key=(l.name||'').trim();
    let avail=toILS(parseFloat(l.amount)||0,l.currency||'ILS');
    const parked=goalsAt[key]||0;
    if(parked>0)avail-=parked;
    const parts=[];let toPort=0;
    // The portion tied to a goal stays where it is — show it, don't hide it
    (goalsAtDetail[key]||[]).forEach(d=>parts.push(fmt(Math.round(d.amt))+' נשאר ל'+d.name));
    if(avail<=0){l.whereTo=parts.join('\n');if(parts.length)filled++;return;}
    if(!zeroReserved&&l.name.includes('עו"ש')&&zero>0){
      const stay=Math.min(zero,avail);avail-=stay;zeroReserved=true;
      parts.push(fmt(Math.round(stay))+' נשאר בעו"ש (אפס חדש)');
    }
    if(portReserve>0&&avail>0){const mv=Math.min(portReserve,avail);avail-=mv;portReserve-=mv;toPort+=mv;}
    targets.forEach(t=>{
      if(avail<=0||t.gap<=0)return;
      const mv=Math.min(avail,t.gap);avail-=mv;t.gap-=mv;
      parts.push(fmt(Math.round(mv))+' ← '+t.name);
    });
    if(avail>=1){toPort+=avail;avail=0;}
    if(toPort>=1)parts.push(fmt(Math.round(toPort))+' ← 📈 תיק השקעות');
    l.whereTo=parts.join('\n');
    if(parts.length)filled++;
  });
  const el=document.getElementById('locs-plan');if(el)el.innerHTML=''; // close the picker
  if(!filled){showToast('אין נכסים פנויים לחלוקה — מלא את רשימת הנכסים');return;}
  renderLocs();markDirty();
  showToast('התוכנית מולאה בשדות "לאן מועבר הכסף" — אפשר לערוך ✓');
}
// The recommended plan now fills the whereTo fields directly, so there is no
// separate plan block to render — just clear the picker area.
function renderTransferPlan(){const el=document.getElementById('locs-plan');if(el)el.innerHTML='';}
// Clear all the "לאן מועבר הכסף" fields (keeps saved goal priorities for next time)
function resetTransferPlan(){
  const had=(D.locations||[]).some(l=>!l._auto&&(l.whereTo||'').trim());
  (D.locations||[]).forEach(l=>{if(!l._auto)l.whereTo='';});
  const el=document.getElementById('locs-plan');if(el)el.innerHTML='';
  renderLocs();
  if(had){markDirty();showToast('שדות ההעברה נוקו ↺');}
}
