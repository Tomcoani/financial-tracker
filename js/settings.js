// ══ CURRENCY ══
const CURR_SYMBOLS={ILS:'₪',USD:'$',EUR:'€',GBP:'£'};
// Extra currencies added by user
function getAllCurrencies(){
  const extra=Object.keys(D.exchangeRates||{}).filter(c=>!['ILS','USD','EUR','GBP'].includes(c));
  return ['ILS','USD','EUR','GBP',...extra];
}
function buildCurrOptions(selected){
  return getAllCurrencies().map(c=>`<option value="${c}"${c===selected?' selected':''}>${getCurrSymbol(c)} ${c}</option>`).join('')+
    `<option value="__add__">+ הוסף מטבע...</option>`;
}
function getCurrSymbol(c){return CURR_SYMBOLS[c]||c;}

// ── Global display currency ──
// Changes only how amounts are shown across the app; stored values stay as-is.
// Ask for the CURRENT rate — rates drift, so we prompt on every switch (with
// the last value pre-filled). Returns true if a valid rate was set.
// Pull today's rate (how many ₪ per 1 unit of `cur`) from a free, CORS-enabled
// source — works straight from the browser, no server or API key.
async function fetchLiveRate(cur){
  if(!cur||cur==='ILS')return null;
  const res=await fetch('https://open.er-api.com/v6/latest/'+encodeURIComponent(cur));
  const j=await res.json();
  if(j&&j.result==='success'&&j.rates&&typeof j.rates.ILS==='number')return Math.round(j.rates.ILS*10000)/10000;
  throw new Error('no live rate');
}
function promptRate(cur,prefill){
  const live=(prefill!=null&&!isNaN(prefill)&&prefill>0);
  const prev=live?prefill:((D.exchangeRates&&D.exchangeRates[cur])||'');
  const hint=live?'\n(שער היום נטען אוטומטית — אפשר לאשר או לשנות)':'\n(עדכנו לפי השער היום)';
  const input=prompt('שער חליפין — כמה ₪ שווה 1 '+cur+'?'+hint,prev?String(prev):'');
  if(input===null)return false; // cancelled
  const rate=parseFloat(String(input).replace(/,/g,''));
  if(isNaN(rate)||rate<=0){alert('שער לא תקין');return false;}
  if(!D.exchangeRates)D.exchangeRates={};
  D.exchangeRates[cur]=rate;
  if(!CURR_SYMBOLS[cur])CURR_SYMBOLS[cur]=cur;
  return true;
}
async function setDisplayCurrency(el){
  let cur=el.value;
  if(cur==='__add__'){
    const code=prompt('קוד מטבע (לדוגמה: CHF, JPY, CAD):','');
    if(!code||!code.trim()){el.value=dispCur();return;}
    cur=code.trim().toUpperCase();
  }
  // Switching to a foreign currency: fetch today's rate and offer it as the default.
  if(cur!=='ILS'){
    let live=null;try{live=await fetchLiveRate(cur);}catch(e){}
    if(!promptRate(cur,live)){el.value=dispCur();return;} // cancelled/invalid → keep current
  }
  if(!D.settings)D.settings={};
  D.settings.displayCurrency=cur;
  markDirty();
  refreshMoneyViews();
  showToast('התצוגה עברה ל'+getCurrSymbol(cur)+' '+cur+' ✓');
}
// Manual update of the displayed currency's rate (prefilled with today's rate).
async function updateDisplayRate(){
  const cur=dispCur();
  if(cur==='ILS'){showToast('בחרו מטבע זר קודם');return;}
  let live=null;try{live=await fetchLiveRate(cur);}catch(e){}
  if(promptRate(cur,live)){markDirty();refreshMoneyViews();showToast('שער '+cur+' עודכן ✓');}
}
// One-click: set the displayed currency's rate to today's live rate, no prompt.
async function updateRateLive(cur){
  cur=cur||dispCur();
  if(cur==='ILS'){showToast('בחרו מטבע זר קודם');return;}
  const btn=document.getElementById('dash-rate-live-btn');
  const orig=btn?btn.innerHTML:'';
  if(btn){btn.innerHTML='מעדכן…';btn.disabled=true;}
  try{
    const rate=await fetchLiveRate(cur);
    if(!D.exchangeRates)D.exchangeRates={};
    D.exchangeRates[cur]=rate;
    D.ratesUpdated=new Date().toISOString();
    markDirty();refreshMoneyViews();
    showToast('השער עודכן להיום: 1 '+cur+' = ₪'+rate+' ✓');
  }catch(e){
    // Offline or source down — fall back to manual entry.
    if(promptRate(cur)){markDirty();refreshMoneyViews();showToast('שער '+cur+' עודכן ✓');}
    else alert('לא הצלחתי למשוך שער עדכני כרגע — אפשר להזין ידנית.');
  }finally{if(btn){btn.innerHTML=orig;btn.disabled=false;}}
}
// Every non-ILS currency referenced anywhere in the user's data (+ the display
// currency). These are the rates worth refreshing — all conversions read from
// the single source of truth, D.exchangeRates.
function currenciesInUse(){
  const set=new Set();
  const add=c=>{if(c&&c!=='ILS')set.add(c);};
  add(dispCur());
  add(D.cfCurrency);
  (D.portfolios||[]).forEach(p=>(p.items||[]).forEach(it=>add(it&&it.currency)));
  (D.goals||[]).forEach(g=>{add(g&&g.savedCurrency);add(g&&g.neededCurrency);});
  (D.locations||[]).forEach(l=>add(l&&l.currency));
  // budget rows in a foreign currency (budget.js) — only the current months' rates matter, but cheap
  const bm=[D.budgetMonths||{},...Object.values(D.budgetAccData||{}).map(a=>(a&&a.months)||{})];
  bm.forEach(ms=>Object.values(ms).forEach(m=>Object.values(m||{}).forEach(rows=>{
    if(Array.isArray(rows))rows.forEach(r=>add(r&&r.cur));})));
  ['assets','investments','savings','debts'].forEach(sec=>{
    ((D.nwData&&D.nwData[sec]&&D.nwData[sec].rows)||[]).forEach(row=>{
      add(row.currency);
      if(row.cellCurrencies)Object.values(row.cellCurrencies).forEach(add);
    });
  });
  return [...set];
}
// Pull today's rate for every currency in use on load, so conversions are
// always current without any manual action. Runs in the background; updates the
// rate only (never the entered amounts); keeps the last rate if offline; does
// NOT force a save (so it never counts as user activity / streak).
let _ratesRefreshed=false;
async function refreshRatesOnLoad(){
  if(_ratesRefreshed||typeof D!=='object'||!D)return;
  _ratesRefreshed=true;
  const curs=currenciesInUse();
  if(!curs.length)return; // only ₪ → nothing to fetch
  let changed=false;
  const results=await Promise.allSettled(curs.map(c=>fetchLiveRate(c)));
  if(!D.exchangeRates)D.exchangeRates={};
  results.forEach((res,i)=>{
    if(res.status==='fulfilled'&&typeof res.value==='number'&&res.value>0){
      D.exchangeRates[curs[i]]=res.value;changed=true;
    }
  });
  if(changed){D.ratesUpdated=new Date().toISOString();try{refreshMoneyViews();}catch(e){}}
}
// Re-render every money-bearing view so the new currency shows immediately
function refreshMoneyViews(){
  [renderDash,renderGoals,renderNW,renderNWSummary,renderPortfolio,updatePortStats,
   renderBudget,renderHistory,renderPension,renderPenSum,renderLocs,renderSettings]
   .forEach(fn=>{try{if(typeof fn==='function')fn();}catch(e){}});
}


function toILS(amount,currency){
  if(!currency||currency==='ILS')return parseFloat(amount)||0;
  if(!D.exchangeRates||!D.exchangeRates[currency]){
    console.warn('No exchange rate for',currency,'rates:',D.exchangeRates);
  }
  const rate=(D.exchangeRates||{})[currency]||1;
  return (parseFloat(amount)||0)*rate;
}
function fromILS(amountILS,currency){
  if(!currency||currency==='ILS')return amountILS;
  const rate=(D.exchangeRates||{})[currency]||1;
  return amountILS/rate;
}
function fmtCur(amount,currency){
  const sym=getCurrSymbol(currency||'ILS');
  const n=Math.abs(Math.round(amount));
  return sym+(n.toLocaleString('he-IL'));
}

function nwRowName(el){
  const sec=el.dataset.sec,ri=+el.dataset.ri;
  D.nwData[sec].rows[ri].name=el.value;markDirty();
}
function nwRowCurrency(el){
  const sec=el.dataset.sec,ri=+el.dataset.ri;
  if(el.value==='__add__'){
    const code=prompt('הכנס קוד מטבע (לדוגמא: CHF, JPY, CAD):','');
    if(!code){el.value=D.nwData[sec].rows[ri].currency||'ILS';return;}
    const upper=code.trim().toUpperCase();
    if(!D.exchangeRates[upper]){
      const rate=parseFloat(prompt(`שער חליפין: כמה ₪ שווה 1 ${upper}?`,''));
      if(isNaN(rate)||rate<=0){el.value=D.nwData[sec].rows[ri].currency||'ILS';return;}
      D.exchangeRates[upper]=rate;
      CURR_SYMBOLS[upper]=upper;
    }
    D.nwData[sec].rows[ri].currency=upper;
    renderNW();renderNWSummary();markDirty();
    return;
  }
  D.nwData[sec].rows[ri].currency=el.value;
  renderNWSummary();markDirty();
}

// Override sumSec to convert currencies
function getCellCurrency(row,ci){
  return (row.cellCurrencies&&row.cellCurrencies[ci])||row.currency||'ILS';
}
function sumSec(sec,col){
  return(D.nwData[sec].rows||[]).reduce((s,r)=>{
    const raw=parseFloat(r.vals[col])||0;
    const cur=getCellCurrency(r,col);
    return s+toILS(raw,cur);
  },0);
}
// Net worth is literal: a value counts only in the period column where it was
// entered — no carry-forward. All views (tiles, donuts, table) read the latest
// period column that actually has data.
function rowLatestILS(row){
  const c=getLatestNWCol();
  const raw=parseFloat(row.vals[c])||0;
  return raw?toILS(raw,getCellCurrency(row,c)):0;
}
function sumSecBest(sec){
  return sumSec(sec,getLatestNWCol());
}

function touchSection(sec){
  if(!D.lastUpdated)D.lastUpdated={};
  D.lastUpdated[sec]=new Date().toISOString();
}

// ══ UPDATE ALERTS ══
function daysSince(isoDate){
  if(!isoDate)return null;
  return Math.floor((Date.now()-new Date(isoDate))/(1000*60*60*24));
}
function daysUntil(isoDate){
  if(!isoDate)return null;
  return Math.ceil((new Date(isoDate)-Date.now())/(1000*60*60*24));
}
function renderUpdateAlerts(){
  const el=document.getElementById('update-alerts');
  if(!el)return;
  const lu=D.lastUpdated||{};
  const freq=parseInt(D.settings?.freq||'30');
  const sections=[
    {key:'goals',label:'מטרות',icon:'🎯',threshold:freq,tab:'goals'},
    {key:'pension',label:'פנסיה',icon:'🏦',threshold:180,tab:'pension'},
    {key:'nw',label:'שווי נטו',icon:'📈',threshold:180,tab:'nw'},
  ];
  let html='';
  sections.forEach(s=>{
    const days=daysSince(lu[s.key]);
    const remaining=days===null?null:s.threshold-days;
    let cls,title,sub;
    if(days===null){
      cls='warning';
      title=`${s.icon} ${s.label} — טרם עודכן`;
      sub=`לא עדכנת את ה${s.label} עדיין — ${g('לחץ','לחצי')} לעדכן`;
    } else if(remaining<=0){
      cls='urgent';
      title=`${s.icon} ${s.label} — הגיע הזמן לעדכן!`;
      sub=`עדכנת לפני ${days} ימים — כדאי לעדכן את הנתונים עכשיו`;
    } else if(remaining<=7){
      cls='warning';
      title=`${s.icon} ${s.label} — בקרוב צריך לעדכן`;
      sub=`נשארו עוד ${remaining} ימים עד שצריך לעדכן את ה${s.label}`;
    } else {
      cls='ok';
      title=`${s.icon} ${s.label} — מעודכן ✓`;
      sub=`נשארו עוד ${remaining} ימים עד העדכון הבא (עדכנת לפני ${days} ימים)`;
    }
    html+=`<div class="update-alert ${cls}">
      <div class="al-left">
        <div class="al-count" style="font-size:${remaining===null||remaining<=0?'16px':'22px'}">${remaining===null?'—':remaining<=0?'עכשיו!':remaining}</div>
        <div class="al-text">
          <div class="al-title">${title}</div>
          <div class="al-sub">${sub}</div>
        </div>
      </div>
      <button class="btn-update-now" onclick="goToTab('${s.tab}')">עדכן עכשיו →</button>
    </div>`;
  });
  // the half-yearly update track (half-year.js). Left out when the "מה באת לעשות היום?" board shows: it opens the same track
  // (released to everyone, Tom, 2026-11-20, v=165)
  const hyOnBoard=typeof todayBoardOn==='function'&&todayBoardOn();
  if(typeof hyLinkHtml==='function'&&!hyOnBoard)html+=hyLinkHtml();
  el.innerHTML=html;
  if(typeof renderHalfYearBanner==='function')renderHalfYearBanner();
}
function goToTab(id){
  const btn=document.querySelector(`.nbtn[onclick*="'${id}'"]`);
  if(btn)goTo(id,btn);
}

// ══ SETTINGS ══
function renderSettings(){
  if(!D.settings)D.settings={displayName:'',email:'',age:'',freq:'30',gender:'male'};
  if(typeof loadRemindersSwitch==='function')loadRemindersSwitch(); // automatic reminders on / off (month-close.js)
  document.body.classList.toggle('pw-beta',isBeta()); // show/hide password buttons in settings (beta, v=233)
  const s=D.settings;
  ['set-name','set-age','set-email','set-freq','set-phone'].forEach(id=>{
    const el=document.getElementById(id);
    if(!el)return;
    if(id==='set-name')el.value=s.displayName||'';
    // BETA (Tom, 2026-12-06, v=191): an empty age says "נא למלא" — "35" looked like a filled-in value
    if(id==='set-age'){el.value=s.age||'';el.placeholder='נא למלא';el.dir='rtl';} // released to everyone (Tom, 2026-12-06, v=192)
    if(id==='set-email')el.value=s.email||'';
    if(id==='set-freq')el.value=s.freq||'30';
    if(id==='set-phone')el.value=s.phone||'';
  });
  const gEl=document.getElementById('set-gender');
  if(gEl)gEl.value=s.gender||'male';
  const hintEl=document.getElementById('settings-gender-hint');
  if(hintEl)hintEl.style.display=(CU&&localStorage.getItem('onboarding_gender_'+CU))?'block':'none';
  renderCalendar();
}
async function saveSettings(){
  collectAll();
  if(!D.settings)D.settings={};
  D.settings.displayName=document.getElementById('set-name').value||'';
  D.settings.age=document.getElementById('set-age').value||'';
  D.settings.email=document.getElementById('set-email').value||'';
  D.settings.freq=document.getElementById('set-freq').value||'30';
  D.settings.phone=document.getElementById('set-phone')?.value||'';
  D.settings.gender=document.getElementById('set-gender')?.value||'male';
  if(!D.settings.notifyEmail)D.settings.notifyEmail=D.settings.email;
  D.lastSaved=new Date().toISOString();
  if(typeof mcSyncSummary==='function')mcSyncSummary(); // name / phone for the monthly-close reminder
  // Update header name immediately
  const unameEl=document.getElementById('uname');
  if(unameEl&&D.settings.displayName)unameEl.textContent=D.settings.displayName;
  if(CU)localStorage.removeItem('onboarding_gender_'+CU);
  const hintEl=document.getElementById('settings-gender-hint');
  if(hintEl)hintEl.style.display='none';
  // Keep the Firebase Auth profile in sync so nothing reverts the name later
  if(auth.currentUser&&D.settings.displayName){
    try{await auth.currentUser.updateProfile({displayName:D.settings.displayName});}catch(e){}
  }
  await saveDataFS(CU,D);
  showToast('הגדרות נשמרו ✓');
}

async function userChangePassword(){
  const statusEl=document.getElementById('sec-pass-status');
  const show=(msg,ok)=>{statusEl.style.display='block';statusEl.style.color=ok?'var(--green)':'var(--red)';statusEl.textContent=msg;};
  const curPass=document.getElementById('sec-cur-pass').value;
  const newPass=document.getElementById('sec-new-pass').value;
  const confPass=document.getElementById('sec-conf-pass').value;
  if(!curPass)return show('הכנס סיסמה נוכחית',false);
  if(!newPass||newPass.length<8)return show('סיסמה חדשה חייבת להכיל לפחות 8 תווים',false); // Firebase password policy: 8 (v=195)
  if(newPass!==confPass)return show('הסיסמאות אינן תואמות',false);
  try{
    const user=auth.currentUser;
    const cred=firebase.auth.EmailAuthProvider.credential(user.email,curPass);
    await user.reauthenticateWithCredential(cred);
    await user.updatePassword(newPass);
    show('סיסמה עודכנה בהצלחה ✓',true);
    ['sec-cur-pass','sec-new-pass','sec-conf-pass'].forEach(id=>{document.getElementById(id).value='';});
  }catch(e){
    if(e.code==='auth/wrong-password'||e.code==='auth/invalid-credential')show('הסיסמה הנוכחית שגויה',false);
    else if(e.code==='auth/requires-recent-login')show('נדרשת כניסה מחדש — התנתק והתחבר שוב',false);
    else show(fbErr(e.code),false);
  }
}
async function userChangeEmail(){
  const statusEl=document.getElementById('sec-email-status');
  const show=(msg,ok)=>{statusEl.style.display='block';statusEl.style.color=ok?'var(--green)':'var(--red)';statusEl.textContent=msg;};
  const newEmail=document.getElementById('sec-new-email').value.trim().replace(/[​-‏‪-‮⁦-⁩﻿]/g,'').toLowerCase();
  const pass=document.getElementById('sec-email-pass').value;
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail))return show('כתובת מייל לא תקינה',false);
  if(!pass)return show('הכנס סיסמה לאימות',false);
  try{
    const user=auth.currentUser;
    const cred=firebase.auth.EmailAuthProvider.credential(user.email,pass);
    await user.reauthenticateWithCredential(cred);
    await user.verifyBeforeUpdateEmail(newEmail);
    show('נשלח אימות ל-'+newEmail+' — לחץ על הקישור בהודעה לאשר את השינוי',true);
    document.getElementById('sec-new-email').value='';
    document.getElementById('sec-email-pass').value='';
  }catch(e){
    if(e.code==='auth/wrong-password'||e.code==='auth/invalid-credential')show('הסיסמה שגויה',false);
    else if(e.code==='auth/email-already-in-use')show('המייל הזה כבר בשימוש',false);
    else if(e.code==='auth/requires-recent-login')show('נדרשת כניסה מחדש — התנתק והתחבר שוב',false);
    else show(fbErr(e.code),false);
  }
}

// ══ CALENDAR ══
function toggleCal(){
  const b=document.getElementById('cal-body'),a=document.getElementById('cal-arrow');
  const open=b.classList.toggle('open');
  if(a)a.textContent=open?'▲':'▼';
  if(open)renderCalendar();
}
function renderCalendar(){
  const el=document.getElementById('cal-items');if(!el)return;
  const items=[];
  (D.goals||[]).filter(g=>!g.done&&g.name).forEach(g=>{
    const months=[6,30,90,180][Math.max(0,g.h||0)];
    const d=new Date();d.setMonth(d.getMonth()+months);
    const sv=parseFloat(g.saved)||0,nd=parseFloat(g.needed)||0;
    if(nd>0)items.push({name:g.name,date:d,saved:sv,needed:nd});
  });
  (D.nwPeriods||[]).filter(p=>p).forEach(p=>{
    const parsed=parsePeriodDate(p);
    if(parsed){const d=new Date(parsed.y,parsed.m-1,1);items.push({name:'עדכון שווי נטו — '+p,date:d});}
  });
  items.sort((a,b)=>a.date-b.date);
  if(!items.length){el.innerHTML='<p style="color:var(--t3);font-size:13px;text-align:right">הוסף מטרות כדי לראות לוח יעדים</p>';return;}
  el.innerHTML=items.map(item=>{
    const days=daysUntil(item.date.toISOString());
    const cls=days<0?'days-overdue':days<30?'days-past':'days-future';
    const label=days<0?`${Math.abs(days)} ימים אחרי`:days===0?'היום':`${days} ימים`;
    const pct=item.needed?Math.min(100,Math.round((item.saved/item.needed)*100)):null;
    return `<div class="cal-item">
      <span class="ci-name">${esc(item.name)}</span>
      ${pct!==null?`<span style="font-size:11px;color:var(--t2)">${pct}%</span>`:''}
      <span class="ci-date">${item.date.toLocaleDateString('he-IL',{month:'short',year:'numeric'})}</span>
      <span class="ci-days ${cls}">${label}</span>
    </div>`;
  }).join('');
}

