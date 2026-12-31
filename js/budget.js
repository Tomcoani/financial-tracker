// ══ MONTHLY BUDGET (התנהלות חודשית) ══
// Manual income/expense tracker per month. Expenses are split into needs
// (צרכים) and wants (רצונות) so users see where the money goes and how much
// they actually saved. Data model: D.budgetMonths = { 'YYYY-MM': {income,needs,wants} },
// D.budgetCurMonth = the month being viewed/edited.
const HEB_MONTHS=['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
function fmtBudgetMonth(key){
  const p=(key||'').split('-');
  if(p.length!==2)return key||'';
  return (HEB_MONTHS[+p[1]-1]||p[1])+' '+p[0];
}
function currentMonthKey(){
  const d=new Date();
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
}
function defBudgetMonth(){
  return {
    income:[{name:'משכורת',amount:''},{name:'הכנסה נוספת / עסק',amount:''}],
    needs:[
      {name:'שכר דירה / משכנתא',amount:''},
      {name:'חשבונות (חשמל, מים, גז, ארנונה)',amount:''},
      {name:'קניות בסופר',amount:''},
      {name:'תחבורה / דלק',amount:''},
      {name:'ביטוחים והחזרי הלוואות',amount:''}
    ],
    wants:[
      {name:'מסעדות ובילויים',amount:''},
      {name:'קניות (ביגוד, אלקטרוניקה)',amount:''},
      {name:'חופשות ונופש',amount:''},
      {name:'מנויים (סטרימינג, חדר כושר)',amount:''}
    ],
    invest:INVEST_DEFAULT_ROWS()
  };
}
// New month inherits the category NAMES from the most recent month (amounts empty) —
// most people's categories repeat, so this saves re-typing every month.
function newBudgetMonthTemplate(){
  const keys=Object.keys(D.budgetMonths||{}).sort();
  if(!keys.length)return defBudgetMonth();
  const last=D.budgetMonths[keys[keys.length-1]];
  const strip=rows=>(rows||[]).map(r=>({name:r.name,amount:''}));
  const t={income:strip(last.income),needs:strip(last.needs),wants:strip(last.wants)};
  if(!t.income.length||!t.needs.length)return defBudgetMonth();
  // Business categories repeat month to month too
  if(Array.isArray(last.business)&&last.business.length)t.business=strip(last.business);
  if(Array.isArray(last.bizIncome)&&last.bizIncome.length)t.bizIncome=strip(last.bizIncome);
  if(Array.isArray(last.bizInvest)&&last.bizInvest.length)t.bizInvest=strip(last.bizInvest);
  t.invest=Array.isArray(last.invest)&&last.invest.length?strip(last.invest):INVEST_DEFAULT_ROWS();
  return t;
}
// Migrate the old single-month shape (D.monthlyBudget) into D.budgetMonths
function migrateBudget(){
  if(!D.budgetMonths){
    D.budgetMonths={};
    if(D.monthlyBudget&&(D.monthlyBudget.income||D.monthlyBudget.needs)){
      const key=/^\d{4}-\d{2}$/.test(D.monthlyBudget.month||'')?D.monthlyBudget.month:currentMonthKey();
      D.budgetMonths[key]={income:D.monthlyBudget.income||[],needs:D.monthlyBudget.needs||[],wants:D.monthlyBudget.wants||[]};
    }
  }
  if(!D.budgetCurMonth||!D.budgetMonths[D.budgetCurMonth]){
    // latest month that has already arrived (months filled ahead via 🔁 aren't "current")
    const keys=Object.keys(D.budgetMonths).sort(),past=keys.filter(k=>k<=currentMonthKey());
    D.budgetCurMonth=past.length?past[past.length-1]:keys.length?keys[keys.length-1]:currentMonthKey();
    if(!D.budgetMonths[D.budgetCurMonth])D.budgetMonths[D.budgetCurMonth]=defBudgetMonth();
  }
}
function curBudget(){migrateBudget();return D.budgetMonths[D.budgetCurMonth];}
const BUDGET_SECTIONS={
  income:{color:'var(--teal)',ph:'מקור הכנסה...',totalLbl:'סה"כ הכנסות'},
  needs:{color:'var(--green)',ph:'הוצאה חיונית...',totalLbl:'סה"כ צרכים'},
  wants:{color:'var(--amber)',ph:'הוצאת כיף...',totalLbl:'סה"כ כיף'},
  business:{color:'#c4b5fd',ph:'תשלום / הוצאה של העסק...',totalLbl:'סה"כ תשלומי העסק'},
  bizIncome:{color:'var(--teal)',ph:'מקור הכנסה של העסק...',totalLbl:'סה"כ הכנסות העסק'},
  // self-employed deposits to pension / study fund: money out of the cashflow, but into savings —
  // kept apart from the business payments and shown separately in the summary
  bizInvest:{color:'#60a5fa',ph:'הפקדה (פנסיה, קרן השתלמות...)',totalLbl:'סה"כ הועבר להשקעות'},
  // money moved to investments / savings (any account): not spending and not income — it stays
  // the client's money. Counted out of the cashflow like the deposits above, shown as savings.
  invest:{color:'#60a5fa',ph:'לאן הועבר (שוק ההון, קרן כספית, פיקדון...)',totalLbl:'סה"כ הועבר להשקעות'},
  // non-cash-flow (one-off) money: recorded so the month matches reality, but kept OUT of the
  // regular figures (the headline, the goals tile, the trend). Only the bank check counts it.
  oneoffInc:{color:'var(--teal)',ph:'למשל: החזר מס, מתנה, מכירת רכב...',totalLbl:'סה"כ הכנסות בלתי תזרימיות'},
  oneoffExp:{color:'#f472b6',ph:'למשל: קניית רכב, שיפוץ, חתונה...',totalLbl:'סה"כ הוצאות בלתי תזרימיות'}
};
// The "בלתי תזרימי" card on the budget page — released to everyone (Tom, 2026-12-16, v=204)
function budgetOneoffOn(){return true;}
function budgetOneoffTotals(m){const sum=rows=>(rows||[]).reduce((s,r)=>s+budgetRowAmt(r),0);return {inc:sum(m&&m.oneoffInc),exp:sum(m&&m.oneoffExp)};}
function renderBudgetOneoff(){
  const card=document.getElementById('budget-oneoff-card');if(!card)return;
  if(!budgetOneoffOn()){card.style.display='none';return;}
  card.style.display='';
  ['oneoffInc','oneoffExp'].forEach(renderBudgetSection);
  renderBudgetOneoffSum();
}
// the totals next to the (collapsible) card's title
function renderBudgetOneoffSum(){
  const el=document.getElementById('budget-oneoff-sum');if(!el)return;
  const t=budgetOneoffTotals(curBudget());
  el.innerHTML=[t.inc?'הכנסות '+iln(fmt(t.inc)):'',t.exp?'הוצאות '+iln(fmt(t.exp)):''].filter(Boolean).join(' · ').replace(/^(.)/,'· $1');
}
const INVEST_DEFAULT_ROWS=()=>[{name:'השקעות בשוק ההון',amount:''},{name:'קרן כספית / פיקדון',amount:''}];
const BIZ_INVEST_DEFAULT_ROWS=()=>[{name:'הפקדה לפנסיה',amount:''},{name:'הפקדה לקרן השתלמות',amount:''}];
// ── Employment profile (global, not per month): שכיר / עצמאי (or both) ──
// D.budgetProfile = {salaried, selfEmployed, bizType:'patur'|'zair'|'murshe'|'',
//                    bizMode:'combined'|'separate'|''}  ('' mode = combined)
const BIZ_TYPES={patur:'עוסק פטור',zair:'עוסק זעיר',murshe:'עוסק מורשה'};
function budgetProfile(){
  if(!D.budgetProfile)D.budgetProfile={salaried:false,selfEmployed:false,bizType:'',bizMode:''};
  return D.budgetProfile;
}
function bizSeparate(){const p=D.budgetProfile||{};return !!(p.selfEmployed&&p.bizMode==='separate');}
function bizCombined(){const p=D.budgetProfile||{};return !!(p.selfEmployed&&p.bizMode!=='separate');}
const BIZ_DEFAULT_ROWS=()=>[
  {name:'תשלום למע"מ',amount:''},
  {name:'תשלום לביטוח לאומי',amount:''},
  {name:'תשלום מס הכנסה',amount:''}
];
// Make sure the current month has the business rows once "עצמאי" is on.
// Never deletes anything — unchecking just hides the section.
function ensureBizRows(m){
  const p=budgetProfile();
  if(!p.selfEmployed||!m)return;
  if(!Array.isArray(m.business)||!m.business.length)m.business=BIZ_DEFAULT_ROWS();
  if(!Array.isArray(m.bizInvest)||!m.bizInvest.length)m.bizInvest=BIZ_INVEST_DEFAULT_ROWS();
  if(p.bizMode==='separate'&&(!Array.isArray(m.bizIncome)||!m.bizIncome.length))m.bizIncome=[{name:'הכנסות העסק',amount:''}];
}
// ── Bi-monthly VAT (עוסק מורשה) ──
// VAT is often paid every two months, so one month shows a big payment and the
// next shows 0. We don't alter the math (the summary stays real cash); instead
// we explain the month: in a no-payment month, the "leftover" isn't all free.
function vatBimonthlyOn(){const p=D.budgetProfile||{};return !!(p.selfEmployed&&p.bizType==='murshe'&&p.vatBimonthly);}
function _vatOf(month){
  const row=((month&&month.business)||[]).find(r=>/מע"?מ/.test(r.name||''));
  return row?parseFloat(String(row.amount||0).replace(/,/g,''))||0:0;
}
// Most recent VAT payment before the current month (for "next month you'll pay ~X").
function lastVatPaidBefore(key){
  const keys=Object.keys(D.budgetMonths||{}).sort().filter(k=>k<key);
  for(let i=keys.length-1;i>=0;i--){const v=_vatOf(D.budgetMonths[keys[i]]);if(v>0)return v;}
  return 0;
}
// Splitting a bi-monthly VAT payment: half in the month it was paid, half in the month before
// (the one with no payment) — a "virtual" expense there: the money actually left the next month.
// Only the budget's figures use the split; the stored amounts and the bank check stay real cash.
// A payment in month M is for the reporting period M−2…M−1.
function _bKeyShift(k,d){const [y,m]=String(k).split('-').map(Number);const t=new Date(y,m-1+d,1);return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0');}
function vatSplitOn(prof){const p=prof||D.budgetProfile||{};return !!(p.selfEmployed&&p.bizType==='murshe'&&p.vatBimonthly&&p.vatSplit);}
// {eff, virt, est}: the VAT this month counts for when splitting; virt = the half borrowed from next
// month's payment (est = estimated from the last payment, next month not filled in yet)
function vatSplitInfo(months,key){
  const a=_vatOf(months[key]),next=months[_bKeyShift(key,1)],an=_vatOf(next);
  if(a>0)return {eff:a/2,virt:0,est:false};
  if(an>0)return {eff:an/2,virt:an/2,est:false};
  // the next payment isn't recorded yet — nothing is guessed; the half appears once it is
  return {eff:0,virt:0,est:false};
}
// how much the split changes a month's business payments (0 when not splitting)
function vatSplitAdj(months,key,prof){
  if(!vatSplitOn(prof)||!months||!months[key])return 0;
  return vatSplitInfo(months,key).eff-_vatOf(months[key]);
}
function vatNoticeHtml(){
  if(!vatBimonthlyOn())return '';
  const key=D.budgetCurMonth,cur=_vatOf(curBudget()),split=vatSplitOn();
  const box=(c,txt)=>`<div style="font-size:11.5px;line-height:1.7;color:${c};background:var(--s2);border:1px solid var(--border);border-radius:9px;padding:8px 11px;margin-bottom:10px">${txt}</div>`;
  const mName=k=>fmtBudgetMonth(k).split(' ')[0];
  const toggle=(a,b)=>`<label style="display:flex;align-items:center;gap:7px;margin-top:6px;cursor:pointer;color:var(--t2)">
      <input type="checkbox" ${split?'checked':''} onchange="setBudgetProfile('vatSplit',this.checked)" style="accent-color:var(--teal)">
      לחלק כל תשלום בין שני החודשים (כאן: ${mName(a)} ו${mName(b)})</label>`;
  if(cur>0){
    const per=`על תקופת הדיווח <b>${mName(_bKeyShift(key,-2))}–${mName(_bKeyShift(key,-1))}</b>`;
    return box('var(--t2)',`💡 זה <b>חודש תשלום מע"מ</b> — ${per}. בפועל זה כ־<b>${iln(fmt(cur/2))}</b> לכל חודש.`
      +(split?`<div style="margin-top:4px;color:var(--teal)">✓ מחולק: בחישוב של החודש נספר רק חצי (${iln(fmt(cur/2))}), והחצי השני מופיע ב${mName(_bKeyShift(key,-1))} כהוצאה מדומה.</div>`
        :' שווה להפריש את הסכום הזה כל חודש, גם בחודשים בלי תשלום.')
      +toggle(_bKeyShift(key,-1),key));
  }
  const info=vatSplitInfo(D.budgetMonths,key),nextK=_bKeyShift(key,1);
  if(split&&info.virt>0)return box('var(--t2)',`📎 <b>הוצאה מדומה — מע"מ ${iln(fmt(info.virt))}</b>: חצי מהתשלום של ${mName(nextK)} (על ${mName(_bKeyShift(key,-1))}–${mName(key)}).
      <div style="margin-top:2px;color:var(--t3)">הסכום ירד בפועל בחודש העוקב, אבל לצורכי החלוקה הוא מוצג גם בחודש הזה ונכלל בחישוב.</div>`+toggle(key,nextK));
  // no forecasts: only what's recorded is described
  if(split)return box('var(--t3)',`💡 החודש לא שולם מע"מ. החצי של התשלום יופיע כאן כהוצאה מדומה ברגע שתרשמו את תשלום המע"מ של ${mName(nextK)}.`+toggle(key,nextK));
  return box('var(--t3)','💡 מדווחים מע"מ פעם בחודשיים: בחודש התשלום רשמו את הסכום המלא, ובחודש שאין תשלום השאירו 0.'+toggle(key,nextK));
}
// ── Income guidance: gross vs net depends on the profile ──
// If business income is recorded AFTER tax while the tax payments are also listed
// under "עסק", the tax gets deducted twice — so self-employed (combined) enter it
// gross.
function renderIncomeHint(){
  const el=document.getElementById('budget-income-hint');
  if(!el)return;
  const p=budgetProfile();
  let t='כל הכסף שנכנס החודש (נטו, אחרי מס) — משכורות, עסק, קצבאות והכנסות חד-פעמיות.';
  if(p.selfEmployed&&p.bizMode!=='separate'){
    t='💡 <b>חשוב:</b> את הכנסות העסק רשמו <b>ברוטו</b> — כל מה שנכנס לפני מע"מ, ביטוח לאומי ומס הכנסה — כי את התשלומים האלה רושמים בנפרד בחלק "עסק" (אחרת הם יורדו פעמיים).'
      +(p.salaried?' משכורת כשכיר רשמו <b>נטו</b>, כפי שהיא נכנסת לחשבון.':'');
  }else if(p.selfEmployed&&p.bizMode==='separate'){
    t='כאן רק ההכנסות של הבית'+(p.salaried?' — למשל משכורת כשכיר (<b>נטו</b>, כפי שנכנסת לחשבון)':'')+'. הכנסות העסק נרשמות בכרטיס "עסק" למטה.';
  }
  el.innerHTML=t;
}
function setBudgetProfile(field,val){
  const wasSep=bizSeparate();
  budgetProfile()[field]=val;
  // Business income lives in its own section only in "separate" mode. Switching modes moves it,
  // so it never disappears from view or from the totals.
  const nowSep=bizSeparate();
  let moved=0;
  if(wasSep&&!nowSep)moved=budgetMoveBizIncome(true);
  else if(!wasSep&&nowSep)moved=budgetMoveBizIncome(false);
  touchSection('budget');markDirty();
  renderBudget();
  if(moved)showToast(nowSep?'הכנסות העסק הועברו לחלק "הכנסות העסק" ✓':'הכנסות העסק הועברו לחלק "הכנסות" ✓ הן נכללות עכשיו בחישוב של הבית');
}
// toCombined: every month's business income rows → the income section (added to a same-named
// row if there is one). Otherwise: income rows about the business (name mentions עסק) → business
// income. Every month of the account being edited (each account has its own profile); the
// transactions behind the rows move with them. Returns how many amounts moved.
function budgetMoveBizIncome(toCombined){
  const maps=[D.budgetMonths||{}];
  const num=v=>parseFloat(String(v||0).replace(/,/g,''))||0;
  let moved=0;
  maps.forEach(months=>Object.values(months).forEach(m=>{
    const from=toCombined?'bizIncome':'income',to=toCombined?'income':'bizIncome';
    const src=(m[from]||[]).filter(r=>toCombined?true:/עסק/.test(r.name||''));
    if(!src.length)return;
    if(!Array.isArray(m[to]))m[to]=[];
    src.forEach(r=>{
      const name=(r.name||'').trim()||'הכנסות העסק';
      const dest=m[to].find(x=>(x.name||'').trim()===name);
      if(dest){if(num(r.amount))dest.amount=String(num(dest.amount)+num(r.amount));}
      else m[to].push({name,amount:r.amount||''});
      if(num(r.amount))moved++;
      (m.tx||[]).forEach(t=>{if(t.k===from+'|'+name)t.k=to+'|'+name;});
    });
    m[from]=(m[from]||[]).filter(r=>!src.includes(r));
  }));
  return moved;
}
// Force LTR rendering for money amounts inside RTL text, so "−₪1,120" doesn't
// get bidi-scrambled into "1,120₪−".
function iln(s){return '<span style="direction:ltr;unicode-bidi:isolate;display:inline-block">'+s+'</span>';}
// Rows marked "לא לספור" (row.skip) stay visible but don't count in the budget's figures.
// (The bank check still counts them: the money really moved.)
function budgetRowAmt(r){return r&&r.skip?0:(parseFloat(String(r&&r.amount||0).replace(/,/g,''))||0);}
function budgetTotal(sec){
  return (curBudget()[sec]||[]).reduce((s,r)=>s+budgetRowAmt(r),0);
}
function budgetSavedOf(month,prof,months){
  const sum=rows=>(rows||[]).reduce((s,r)=>s+budgetRowAmt(r),0);
  // Combined mode: business payments count as household expenses.
  // Separate mode: the business has its own cashflow, outside the household.
  // prof = that account's employment profile (several accounts); default the active one.
  // months = that account's months (to split bi-monthly VAT); default the active account's.
  const p=prof||D.budgetProfile||{};
  const comb=!!(p.selfEmployed&&p.bizMode!=='separate');
  const ms=months||D.budgetMonths||{},key=Object.keys(ms).find(k=>ms[k]===month);
  const biz=comb?sum(month.business)+(key?vatSplitAdj(ms,key,p):0):0;
  // deposits to pension / study fund leave the cashflow too (counted in exp), but are reported
  // apart as inv — they're savings, not spending
  // + money moved to investments / savings (any account)
  const inv=(comb?sum(month.bizInvest):0)+sum(month.invest);
  return {inc:sum(month.income),exp:sum(month.needs)+sum(month.wants)+biz+inv,inv};
}
// Savings from the most recent month the client actually filled in
// (income − expenses). Returns {saved, monthKey} or null if none.
function budgetLastMonthSaved(){
  // months that haven't arrived yet (e.g. rent filled ahead via 🔁) don't count.
  // With several accounts (budget-accounts.js) the household's months are added together.
  const ents=typeof budgetAccEntries==='function'?budgetAccEntries():[{months:D.budgetMonths||{},profile:D.budgetProfile}];
  const keys=[...new Set(ents.flatMap(e=>Object.keys(e.months)))].sort().filter(k=>k<=currentMonthKey());
  for(let i=keys.length-1;i>=0;i--){
    let inc=0,exp=0;
    ents.forEach(e=>{const mm=e.months;if(mm[keys[i]]){const s=budgetSavedOf(mm[keys[i]],e.profile,mm);inc+=s.inc;exp+=s.exp-(s.inv||0);}}); // investments are savings
    if((inc||exp)>0)return {saved:inc-exp,monthKey:keys[i]};
  }
  return null;
}
// The goals tile per account (partner 1 / partner 2 / joint): what each one saved in the household's
// last filled month — income − expenses, investments counted as savings — and the total.
function goalsSavingsPerAccountHtml(last,accs){
  const k=last.monthKey;
  const rows=accs.map(a=>{
    const ms=budgetAccMonths(a.id),m=ms[k];
    if(!m)return {name:a.name,has:false,saved:0,inv:0};
    const s=budgetSavedOf(m,budgetAccProfile(a.id),ms);
    return {name:a.name,has:!!(s.inc||s.exp),saved:s.inc-s.exp+(s.inv||0),inv:s.inv||0};
  });
  const total=rows.reduce((s,r)=>s+r.saved,0),pos=total>=0;
  const amt=v=>`<span style="direction:ltr;unicode-bidi:isolate;display:inline-block">${v<0?'−':''}${fmt(Math.abs(v))}</span>`;
  return `<div style="margin-bottom:16px;background:linear-gradient(135deg,rgba(66,235,214,.14),rgba(66,235,214,.03));border:1.5px solid var(--teal-border);border-radius:14px;padding:16px 18px">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
      <div style="min-width:0">
        <div style="font-size:14px;font-weight:800;color:${pos?'var(--teal)':'var(--red)'}">${pos?'💰 חסכתם החודש — כל החשבונות':'החודש — כל החשבונות'}</div>
        <div style="font-size:11.5px;color:var(--t2);margin-top:3px;line-height:1.6">לפי מעקב ההתנהלות החודשית — ${fmtBudgetMonth(k)}${pos?' — כל הכבוד! 🎉':''}</div>
      </div>
      <div style="font-size:26px;font-weight:800;color:${pos?'var(--teal)':'var(--red)'}">${amt(total)}</div>
    </div>
    <div style="margin-top:10px;border-top:1px solid var(--border);padding-top:6px">
      ${rows.map(r=>`<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 0;font-size:13px">
        <span>🏦 ${esc(r.name)}${r.inv>0?` <span style="font-size:11px;color:#60a5fa">(📈 ${fmt(r.inv)} להשקעות)</span>`:''}</span>
        ${r.has?`<b style="color:${r.saved>=0?'var(--teal)':'var(--red)'}">${amt(r.saved)}</b>`:`<span style="font-size:11.5px;color:var(--t3)">אין נתונים לחודש</span>`}
      </div>`).join('')}
    </div>
    <div style="font-size:10.5px;color:var(--t3);margin-top:4px">חיסכון = הכנסות פחות הוצאות. העברה להשקעות נחשבת חיסכון.</div>
  </div>`;
}
// A tile at the top of the goals page that auto-records the savings from the
// last month the client filled in the monthly-budget page. Shown only when that
// month ended in a positive saving, so someone who saved sees it front-and-center.
function renderGoalsSavingsTile(){
  const el=document.getElementById('goals-savings-tile');
  if(!el)return;
  const last=budgetLastMonthSaved();
  // Admin only for now (being tried out): with several accounts, the same month split per account
  const admin=typeof auth!=='undefined'&&auth.currentUser&&auth.currentUser.email===ADMIN_EMAIL;
  const accs=typeof budgetAccs==='function'?budgetAccs():null;
  if(admin&&accs&&accs.length>1&&last){el.innerHTML=goalsSavingsPerAccountHtml(last,accs);return;}
  if(!last||last.saved<=0){el.innerHTML='';return;}
  el.innerHTML=`<div style="margin-bottom:16px;background:linear-gradient(135deg,rgba(66,235,214,.14),rgba(66,235,214,.03));border:1.5px solid var(--teal-border);border-radius:14px;padding:16px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
    <div style="min-width:0">
      <div style="font-size:14px;font-weight:800;color:var(--teal)">💰 חסכת החודש</div>
      <div style="font-size:11.5px;color:var(--t2);margin-top:3px;line-height:1.6">לפי מעקב ההתנהלות החודשית — ${fmtBudgetMonth(last.monthKey)} — כל הכבוד! 🎉</div>
    </div>
    <div style="text-align:left;flex-shrink:0">
      <div style="font-size:26px;font-weight:800;color:var(--teal);direction:ltr">${fmt(last.saved)}</div>
    </div>
  </div>`;
}
// Budget tables (cards marked .bcol in index.html) start closed and open / close by their title.
// The outer cards aren't redrawn, so a table stays as the client left it until the page reloads.
document.addEventListener('click',e=>{
  const t=e.target.closest('.bcol>.ch-title');
  if(!t||e.target.closest('button,a,input,select,textarea'))return;
  t.parentElement.classList.toggle('bcol-closed');
  if(!t.parentElement.classList.contains('bcol-closed')&&t.parentElement.id==='budget-trend-card'&&typeof chBudget!=='undefined'&&chBudget)chBudget.resize();
});
function budgetOpenCard(el){const c=el&&el.closest('.bcol');if(c)c.classList.remove('bcol-closed');}
// calmer budget page (beta v=235, all users since v=244): on a computer fewer lines, cards two side by side; profile card folds once answered; "how to upload" guide (styles/main.css bud-v2)
function budV2On(){return true;}
function renderBudget(){
  migrateBudget();
  document.body.classList.toggle('bud-v2',budV2On());
  // Business income left in its own section while not in "separate" mode (e.g. switched before
  // modes moved it) is invisible and uncounted — bring it into the income section.
  if(!bizSeparate()){
    const maps=[D.budgetMonths||{}]; // the account being edited — its own profile decides
    const hidden=maps.some(ms=>Object.values(ms).some(m=>(m.bizIncome||[]).some(r=>parseFloat(String(r.amount||0).replace(/,/g,''))||0)));
    if(hidden&&budgetMoveBizIncome(true)){touchSection('budget');markDirty();showToast('הכנסות העסק הוחזרו לחלק "הכנסות" ✓');}
  }
  // accounts bar; the "all accounts" view replaces the normal page (budget-accounts.js)
  if(typeof budgetAccRender==='function'&&budgetAccRender())return;
  ensureBizRows(curBudget());
  if(typeof budgetAutoFixSigns==='function')budgetAutoFixSigns(); // bank files misread up to v=105 (budget-detail.js)
  if(typeof budgetAutoInvest==='function')budgetAutoInvest(); // transfers to brokers → 📈 (budget-detail.js)
  if(typeof budgetAutoCardBills==='function')budgetAutoCardBills(); // card bills out of rows (budget-detail.js)
  if(typeof budgetAutoRefunds==='function')budgetAutoRefunds(); // refunds cut at 0 (budget-detail.js, beta)
  renderBudgetMonthSelect();
  renderBudgetProfile();
  renderIncomeHint();
  if(!Array.isArray(curBudget().invest))curBudget().invest=INVEST_DEFAULT_ROWS();
  ['income','needs','wants','invest'].forEach(renderBudgetSection);
  renderBudgetOneoff();
  renderBudgetBusiness();
  renderBudgetSummary();
  if(typeof renderMonthCloseBanners==='function')renderMonthCloseBanners(); // (month-close.js)
  const notesEl=document.getElementById('budget-notes');
  if(notesEl)notesEl.value=curBudget().notes||'';
  // "Copy amounts" button only makes sense when a previous month has data
  const hasPrev=!!budgetPrevKey();
  const copyBtn=document.getElementById('budget-copy-prev');
  if(copyBtn)copyBtn.style.display=hasPrev?'inline-flex':'none';
  const copyHint=document.getElementById('budget-copy-prev-hint');
  if(copyHint)copyHint.style.display=hasPrev?'block':'none';
  if(typeof renderCardMonthPick==='function')renderCardMonthPick(); // card expenses: billing / purchase month (card-month.js)
  setTimeout(attachAllNumFormats,0);
}
// Closest earlier month that actually has data
function budgetPrevKey(){
  const keys=Object.keys(D.budgetMonths).sort().filter(k=>k<D.budgetCurMonth);
  for(let i=keys.length-1;i>=0;i--){
    const s=budgetSavedOf(D.budgetMonths[keys[i]]);
    if(s.inc||s.exp)return keys[i];
  }
  return null;
}
// Copy amounts from the previous month into EMPTY fields only (matched by
// category name) — fixed expenses like rent repeat, so the user then edits
// just what changed. Never overwrites a typed amount.
function budgetCopyPrevAmounts(){
  const pk=budgetPrevKey();
  if(!pk){showToast('אין חודש קודם עם נתונים להעתקה');return;}
  const prev=D.budgetMonths[pk],cur=curBudget();
  let filled=0;
  ['income','needs','wants','invest','business','bizIncome','bizInvest'].forEach(sec=>{
    (cur[sec]||[]).forEach(row=>{
      if(parseFloat(String(row.amount||0).replace(/,/g,''))||0)return; // typed — keep
      const nm=(row.name||'').trim();
      if(!nm)return;
      const pRow=(prev[sec]||[]).find(r=>(r.name||'').trim()===nm);
      const v=pRow?parseFloat(String(pRow.amount||0).replace(/,/g,''))||0:0;
      if(!v)return;
      const fc=bRowCur(pRow);
      if(fc){ // same amount in its own currency ($20 stays $20), at today's rate
        const rate=(D.exchangeRates||{})[fc]||pRow.fxRate;
        row.cur=fc;row.fxRate=rate;row.amount=String(Math.round(bRowFxVal(pRow)*rate*100)/100);
      }else{delete row.cur;delete row.fxRate;row.amount=String(v);}
      filled++;
    });
  });
  if(!filled){showToast('אין מה להעתיק — כל השדות כבר מלאים');return;}
  touchSection('budget');markDirty();
  renderBudget();
  showToast('הועתקו '+filled+' סכומים מ'+fmtBudgetMonth(pk)+' ✓ עדכנו רק מה שהשתנה');
}
function budgetNotesChange(el){
  curBudget().notes=el.value;
  touchSection('budget');markDirty();
}
// ── Unusual expense marker ──
// A category is flagged when its amount is 30%+ (and at least ₪200) above its
// average in previous months — needs at least 2 previous data points.
function budgetRowFlag(sec,name,amount){
  const amt=parseFloat(String(amount||0).replace(/,/g,''))||0;
  const nm=(name||'').trim();
  if(!amt||!nm||sec==='income'||sec==='bizIncome')return null;
  const keys=Object.keys(D.budgetMonths).sort().filter(k=>k<D.budgetCurMonth);
  const vals=[];
  keys.forEach(k=>{
    const row=(D.budgetMonths[k][sec]||[]).find(r=>(r.name||'').trim()===nm);
    const v=row?parseFloat(String(row.amount||0).replace(/,/g,''))||0:0;
    if(v>0)vals.push(v);
  });
  if(vals.length<2)return null;
  const avg=vals.reduce((s,v)=>s+v,0)/vals.length;
  if(amt>avg*1.3&&(amt-avg)>=200)return Math.round(avg);
  return null;
}
function renderBudgetMonthSelect(){
  const sel=document.getElementById('budget-month-select');
  if(!sel)return;
  const keys=Object.keys(D.budgetMonths).sort().reverse();
  sel.innerHTML=keys.map(k=>`<option value="${k}"${k===D.budgetCurMonth?' selected':''}>${fmtBudgetMonth(k)}</option>`).join('')
    +'<option value="__new__">➕ הוסף חודש...</option>';
}
function budgetMonthSelect(el){
  if(el.value==='__new__'){
    el.value=D.budgetCurMonth; // keep the select on the current month meanwhile
    budgetPickOpen('add');
    return;
  }
  D.budgetCurMonth=el.value;
  markDirty();
  renderBudget();
}
// ── Month picker (two dropdowns: month + year) ──
// _budgetPickMode: 'add' = create a new month, 'move' = change the current month's date
let _budgetPickMode='add';
function budgetPickOpen(mode){
  _budgetPickMode=mode;
  const wrap=document.getElementById('budget-month-picker');
  const mSel=document.getElementById('budget-pick-month');
  const ySel=document.getElementById('budget-pick-year');
  const lbl=document.getElementById('budget-pick-label');
  if(!wrap||!mSel||!ySel)return;
  // Years: current−2 … current+1, plus any year already in the data
  const nowY=new Date().getFullYear();
  const years=new Set();
  for(let y=nowY-2;y<=nowY+1;y++)years.add(y);
  Object.keys(D.budgetMonths).forEach(k=>years.add(+k.split('-')[0]));
  const yList=Array.from(years).sort();
  mSel.innerHTML=HEB_MONTHS.map((m,i)=>`<option value="${i+1}">${m}</option>`).join('');
  ySel.innerHTML=yList.map(y=>`<option value="${y}">${y}</option>`).join('');
  // Default: 'move' → the current month's date; 'add' → today's month
  const base=mode==='move'?D.budgetCurMonth:currentMonthKey();
  const p=base.split('-');
  ySel.value=p[0];mSel.value=String(+p[1]);
  if(lbl)lbl.textContent=mode==='move'?'העבר את החודש הנוכחי אל:':'איזה חודש להוסיף?';
  wrap.style.display='flex';
}
function budgetPickCancel(){
  const wrap=document.getElementById('budget-month-picker');
  if(wrap)wrap.style.display='none';
}
function budgetPickConfirm(){
  const m=document.getElementById('budget-pick-month').value;
  const y=document.getElementById('budget-pick-year').value;
  const key=y+'-'+String(m).padStart(2,'0');
  budgetPickCancel();
  if(_budgetPickMode==='move'){
    if(key===D.budgetCurMonth)return;
    if(D.budgetMonths[key]){showToast('חודש '+fmtBudgetMonth(key)+' כבר קיים — מחק אותו קודם או בחר תאריך אחר');return;}
    D.budgetMonths[key]=D.budgetMonths[D.budgetCurMonth];
    delete D.budgetMonths[D.budgetCurMonth];
    D.budgetCurMonth=key;
    touchSection('budget');markDirty();
    renderBudget();
    showToast('החודש הועבר ל'+fmtBudgetMonth(key)+' ✓');
    return;
  }
  // add mode
  if(D.budgetMonths[key]){
    D.budgetCurMonth=key;renderBudget();
    showToast('חודש '+fmtBudgetMonth(key)+' כבר קיים — עברתי אליו');
    return;
  }
  D.budgetMonths[key]=newBudgetMonthTemplate();
  D.budgetCurMonth=key;
  touchSection('budget');markDirty();
  renderBudget();
  showToast('נוסף חודש '+fmtBudgetMonth(key)+' ✓');
}
// Delete the month currently shown (e.g. opened by mistake)
function budgetDeleteMonth(){
  const key=D.budgetCurMonth;
  if(!confirm('למחוק את חודש '+fmtBudgetMonth(key)+' וכל הנתונים שבו?\n\nלא ניתן לשחזר.'))return;
  delete D.budgetMonths[key];
  const keys=Object.keys(D.budgetMonths).sort();
  D.budgetCurMonth=keys.length?keys[keys.length-1]:currentMonthKey();
  if(!D.budgetMonths[D.budgetCurMonth])D.budgetMonths[D.budgetCurMonth]=defBudgetMonth();
  touchSection('budget');markDirty();
  renderBudget();
  showToast('חודש '+fmtBudgetMonth(key)+' נמחק ✓');
}
function renderBudgetSection(sec){
  const el=document.getElementById('budget-'+sec);
  if(!el)return;
  const meta=BUDGET_SECTIONS[sec];
  const rows=curBudget()[sec]||[];
  let html='';
  rows.forEach((row,i)=>{
    const flagAvg=budgetRowFlag(sec,row.name,row.amount);
    // Rows filled from a statement keep their transactions — a button opens them under the row
    const txs=budgetRowTx(sec,row.name),open=txs.length&&_budgetOpenRow===sec+'|'+(row.name||'').trim();
    const off=!!row.skip; // "לא לספור": visible, but left out of the figures
    const fc=bRowCur(row); // the row is in a foreign currency (the box shows that currency, row.amount stays ₪)
    html+=`<div id="brow-${sec}-${i}" style="display:flex;gap:8px;align-items:center;margin-bottom:6px${off?';opacity:.55':''}">
      <input type="text" value="${esc(row.name||'')}" placeholder="${meta.ph}" dir="rtl"
        oninput="updateBudgetRow('${sec}',${i},'name',this.value)"
        style="flex:1;min-width:0;background:var(--s2);border:1px solid var(--border);border-radius:8px;color:var(--white);font-family:var(--font);font-size:13px;padding:8px 10px;text-align:right"/>
      ${off?`<span style="flex-shrink:0;font-size:10.5px;color:var(--amber);white-space:nowrap">לא נספר</span>`:''}
      ${txs.length?`<button onclick="budgetToggleRowTx('${sec}',${i})" title="מה נכלל בקטגוריה הזו"
        style="flex-shrink:0;background:${open?'rgba(66,235,214,.14)':'var(--s2)'};border:1px solid ${open?'var(--teal-border)':'var(--border)'};color:var(--teal);border-radius:8px;padding:6px 6px;font-family:var(--font);font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap">📋${txs.length}${open?'▴':'▾'}</button>`:''}
      <span id="budget-flag-${sec}-${i}" onclick="budgetFlagInfo('${sec}',${i})"
        title="גבוה מהרגיל" style="display:${flagAvg!=null?'inline':'none'};cursor:pointer;font-size:14px;flex-shrink:0">👀</span>
      ${_bNum(row.amount)&&(row.name||'').trim()?`<button onclick="budgetRepeatOpen('${sec}',${i},true)" title="להחיל את הסכום גם על חודשים אחרים (הוצאה קבועה)"
        style="flex-shrink:0;background:none;border:none;color:var(--t3);cursor:pointer;font-size:14px;padding:0 1px">🔁</button>`:''}
      ${budgetCurOn()||fc?`<select onchange="budgetRowCur('${sec}',${i},this)" title="מטבע ההוצאה" aria-label="מטבע"
        style="flex-shrink:0;width:46px;background:var(--s2);border:1px solid ${fc?'var(--teal-border)':'var(--border)'};border-radius:8px;color:${fc?'var(--teal)':'var(--t2)'};font-family:var(--font);font-size:13px;font-weight:700;padding:7px 2px;cursor:pointer">${budgetCurOptions(fc||'ILS')}</select>`:''}
      <input type="number" value="${fc?(bRowFxVal(row)||''):(row.amount||'')}" placeholder="0" data-no-fmt
        oninput="updateBudgetRow('${sec}',${i},'amount',this.value)" onchange="budgetRepeatOffer('${sec}',${i})"
        style="width:110px;background:var(--s2);border:1px solid var(--border);border-radius:8px;color:${meta.color};font-family:var(--font);font-size:14px;font-weight:700;padding:8px 10px;text-align:center${off?';text-decoration:line-through':''}"/>
      ${BUDGET_ONEOFF_MOVE[sec]&&(row.name||'').trim()?`<button onclick="budgetRowOneoff('${sec}',${i})" title="${/^oneoff/.test(sec)?'להחזיר להתנהלות הרגילה של החודש':'להעביר לבלתי תזרימי (הוצאה או הכנסה חריגה)'}"
        style="flex-shrink:0;background:none;border:none;color:${/^oneoff/.test(sec)?'var(--t3)':'#f472b6'};cursor:pointer;font-size:${/^oneoff/.test(sec)?'15':'13'}px;padding:0 1px">${/^oneoff/.test(sec)?'↩':'🧾'}</button>`:''}
      ${off?`<button onclick="budgetRowSkip('${sec}',${i})" title="להחזיר לחישוב"
        style="flex-shrink:0;background:none;border:none;color:var(--amber);cursor:pointer;font-size:14px;padding:0 1px">↩</button>`:''}
      <button onclick="removeBudgetRow('${sec}',${i})" style="background:none;border:none;color:var(--t3);cursor:pointer;font-size:18px;padding:0 2px;line-height:1;flex-shrink:0">×</button>
    </div>${fc?`<div id="brow-fx-${sec}-${i}" style="font-size:11px;color:var(--t3);margin:-3px 0 7px;text-align:left">${budgetFxLine(row,sec,i)}</div>`:''}${open?budgetRowTxPanel(sec,row.name,txs):''}${budgetRepeatPanel(sec,i,row)}`;
  });
  const total=budgetTotal(sec);
  // the total next to the (collapsible) table's title, so it's seen while the table is closed
  const sumEl=document.querySelector('.bcol-sum[data-sec="'+sec+'"]');
  if(sumEl)sumEl.innerHTML=total?'· '+iln(fmt(total)):'';
  const offSum=rows.filter(r=>r.skip).reduce((s,r)=>s+_bNum(r.amount),0);
  html+=`<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0 2px;margin-top:2px;border-top:1px solid var(--border)">
    <span style="font-size:12px;color:var(--t3)">${meta.totalLbl}${offSum?` <span style="color:var(--amber)">(לא כולל ${fmt(offSum)} שסומנו "לא לספור")</span>`:''}</span>
    <span id="budget-total-${sec}" style="font-size:15px;font-weight:800;color:${meta.color}">${fmt(total)}</span>
  </div>`;
  el.innerHTML=html;
}
// 🧾 on a row: the whole row (amount + its transactions) moves to "בלתי תזרימי", and ↩ there moves
// it back to where it came from (row.from). Expenses → oneoffExp, income → oneoffInc.
const BUDGET_ONEOFF_MOVE={needs:'oneoffExp',wants:'oneoffExp',income:'oneoffInc',oneoffExp:'needs',oneoffInc:'income'};
function budgetRowOneoff(sec,i){
  const b=curBudget(),row=(b[sec]||[])[i];if(!row)return;
  const name=(row.name||'').trim();if(!name){showToast('קודם תנו שם לשורה');return;}
  const back=/^oneoff/.test(sec);
  const to=back&&BUDGET_ONEOFF_MOVE[row.from]&&!/^oneoff/.test(row.from)?row.from:BUDGET_ONEOFF_MOVE[sec];
  if(!Array.isArray(b[to]))b[to]=[];
  const fromK=sec+'|'+name,toK=to+'|'+name;
  // the transactions behind the row go with it (their direction is kept for the duplicate check)
  (b.tx||[]).forEach(t=>{if(t.k===fromK){if(typeof _bTxDir==='function')t.dir=_bTxDir(t);t.k=toK;}});
  const ex=b[to].find(r=>(r.name||'').trim()===name);
  if(ex)ex.amount=String(Math.round((_bNum(ex.amount)+_bNum(row.amount))*100)/100);
  else{const nr=Object.assign({},row);if(back)delete nr.from;else nr.from=sec;b[to].push(nr);}
  b[sec].splice(i,1);
  if(typeof _budgetOpenRow!=='undefined'&&_budgetOpenRow===fromK)_budgetOpenRow=null;
  touchSection('budget');markDirty();renderBudget();
  if(!back){const c=document.getElementById('budget-oneoff-card');if(c)c.classList.remove('bcol-closed');}
  showToast(back?'"'+name+'" חזר ל'+(BUDGET_SECTIONS[to]?BUDGET_SECTIONS[to].totalLbl.replace(/^סה"כ /,''):'התנהלות הרגילה')+' ✓'
    :'"'+name+'" הועבר לבלתי תזרימי ✓ הוא כבר לא נספר בחישוב של החודש הרגיל');
}
function budgetRowSkip(sec,i){
  const row=(curBudget()[sec]||[])[i];if(!row)return;
  if(row.skip)delete row.skip;else row.skip=true;
  touchSection('budget');markDirty();renderBudget();
  showToast(row.skip?'"'+(row.name||'')+'" לא נספר בחישוב — אפשר להחזיר עם ↩':'"'+(row.name||'')+'" חזר לחישוב ✓');
}
function updateBudgetRow(sec,i,field,val){
  const b=curBudget();
  if(!b[sec]||!b[sec][i])return;
  // Renaming a row keeps its imported transactions attached to it
  if(field==='name'&&Array.isArray(b.tx)){
    const from=sec+'|'+(b[sec][i].name||'').trim(),to=sec+'|'+String(val||'').trim();
    b.tx.forEach(t=>{if(t.k===from)t.k=to;});
    if(_budgetOpenRow===from)_budgetOpenRow=to;
  }
  // a row in a foreign currency: the box holds that currency, row.amount keeps the ₪ value
  const fc=field==='amount'?bRowCur(b[sec][i]):'';
  b[sec][i][field]=fc?(String(val).trim()===''?'':String(Math.round((parseFloat(val)||0)*b[sec][i].fxRate*100)/100)):val;
  if(fc){const fx=document.getElementById('brow-fx-'+sec+'-'+i);if(fx)fx.innerHTML=budgetFxLine(b[sec][i],sec,i);}
  if(field==='amount'){
    const totEl=document.getElementById('budget-total-'+sec);
    if(totEl)totEl.textContent=fmt(budgetTotal(sec));
    renderBudgetSummary();
    if(sec==='business'||sec==='bizIncome'||sec==='bizInvest')renderBizNet();
    if(sec==='business'){const vn=document.getElementById('budget-vat-notice');if(vn)vn.innerHTML=vatNoticeHtml();}
  }
  // Refresh the "higher than usual" marker for this row
  const flagEl=document.getElementById('budget-flag-'+sec+'-'+i);
  if(flagEl)flagEl.style.display=budgetRowFlag(sec,b[sec][i].name,b[sec][i].amount)!=null?'inline':'none';
  touchSection('budget');markDirty();
}
function budgetFlagInfo(sec,i){
  const row=curBudget()[sec][i];
  if(!row)return;
  const avg=budgetRowFlag(sec,row.name,row.amount);
  if(avg!=null)showToast('👀 "'+(row.name||'')+'" גבוה מהרגיל — הממוצע בחודשים קודמים: '+fmt(avg));
}
function addBudgetRow(sec){
  const b=curBudget();
  if(!Array.isArray(b[sec]))b[sec]=[];
  b[sec].push({name:'',amount:''});
  touchSection('budget');markDirty();
  renderBudgetSection(sec);
  const el=document.getElementById('budget-'+sec);
  if(el){const ins=el.querySelectorAll('input[type="text"]');if(ins.length)ins[ins.length-1].focus();}
}
function removeBudgetRow(sec,i){
  const b=curBudget();
  if(!Array.isArray(b[sec]))return;
  // a deleted row takes its imported transactions with it
  if(b[sec][i]&&Array.isArray(b.tx)){const k=sec+'|'+(b[sec][i].name||'').trim();b.tx=b.tx.filter(t=>t.k!==k);}
  b[sec].splice(i,1);
  touchSection('budget');markDirty();
  renderBudgetSection(sec);
  renderBudgetSummary();
  if(sec==='business'||sec==='bizIncome'||sec==='bizInvest')renderBizNet();
}
// ── An expense (or income) row in a foreign currency — beta (isBeta in core.js) ──
// row.amount is ALWAYS ₪: every total, the bank check, the statement import and the trend read it as ₪.
// A row in another currency also keeps row.cur + row.fxRate (₪ per 1 unit), fixed when the amount was
// typed, so a past month doesn't move with today's rate. The box shows amount ÷ fxRate.
function budgetCurOn(){return true;} // released to everyone (Tom, 2026-11-18, v=157)
function bRowCur(row){return row&&row.cur&&row.cur!=='ILS'&&row.fxRate>0?row.cur:'';}
function bRowFxVal(row){return Math.round(_bNum(row.amount)/row.fxRate*100)/100;}
function budgetCurOptions(sel){
  return getAllCurrencies().map(c=>`<option value="${c}"${c===sel?' selected':''}>${getCurrSymbol(c)}</option>`).join('')
    +'<option value="__add__">+ אחר</option>';
}
function budgetFxLine(row,sec,i){
  const c=bRowCur(row);if(!c)return '';
  const r=Math.round(row.fxRate*1000)/1000;
  return `${iln('≈ '+fmt(_bNum(row.amount)))} · לפי ${iln('1'+getCurrSymbol(c)+' = ₪'+r)}
    <button onclick="budgetRowRate('${sec}',${i})" style="background:none;border:none;color:var(--teal);font-family:var(--font);font-size:11px;cursor:pointer;padding:0;text-decoration:underline">שינוי שער</button>`;
}
// Today's rate: live if possible (also updates D.exchangeRates), else the last known one, else ask
async function budgetRateFor(cur){
  let live=null;try{live=await fetchLiveRate(cur);}catch(e){}
  if(live>0){if(!D.exchangeRates)D.exchangeRates={};D.exchangeRates[cur]=live;if(!CURR_SYMBOLS[cur])CURR_SYMBOLS[cur]=cur;return live;}
  if((D.exchangeRates||{})[cur]>0)return D.exchangeRates[cur];
  return promptRate(cur)?D.exchangeRates[cur]:0;
}
// The number in the box stays as typed — only its currency changes (typed 100, picked $ → $100)
async function budgetRowCur(sec,i,el){
  const row=(curBudget()[sec]||[])[i];if(!row)return;
  let cur=el.value;
  if(cur==='__add__'){
    const code=prompt('קוד מטבע (לדוגמה: CHF, JPY, CAD):','');
    if(!code||!code.trim()){renderBudgetSection(sec);return;}
    cur=code.trim().toUpperCase();
  }
  const old=bRowCur(row),val=old?bRowFxVal(row):_bNum(row.amount);
  if(cur==='ILS'){delete row.cur;delete row.fxRate;row.amount=val?String(val):'';}
  else{
    const rate=await budgetRateFor(cur);
    if(!(rate>0)){renderBudgetSection(sec);return;}
    row.cur=cur;row.fxRate=rate;row.amount=val?String(Math.round(val*rate*100)/100):'';
  }
  touchSection('budget');markDirty();renderBudget();
  if(cur!=='ILS')showToast(`"${row.name||'השורה'}" ב${getCurrSymbol(cur)} — נספר בתקציב כ־${fmt(_bNum(row.amount))} ✓`);
}
// The rate of this one expense (e.g. the rate the card company actually charged). The amount in the
// foreign currency stays; the ₪ value follows.
function budgetRowRate(sec,i){
  const row=(curBudget()[sec]||[])[i],c=bRowCur(row);if(!c)return;
  const val=bRowFxVal(row);
  const input=prompt(`כמה ₪ שווה 1 ${c} בהוצאה הזו?\n(למשל השער שחברת האשראי חייבה. עכשיו: ${Math.round(row.fxRate*1000)/1000})`,String(row.fxRate));
  if(input===null)return;
  const rate=parseFloat(String(input).replace(/,/g,''));
  if(!(rate>0)){alert('שער לא תקין');return;}
  row.fxRate=rate;row.amount=val?String(Math.round(val*rate*100)/100):'';
  touchSection('budget');markDirty();renderBudget();
}
// ── Employment profile card (top of the page) ──
function renderBudgetProfile(){
  const el=document.getElementById('budget-profile');
  if(!el)return;
  // a joint account has no employment profile — each partner sets theirs in their own account
  const joint=typeof budgetActiveIsJoint==='function'&&budgetActiveIsJoint();
  el.style.display=joint?'none':'';
  if(joint){el.innerHTML='';return;}
  const p=budgetProfile();
  const chip=(on)=>`display:inline-flex;align-items:center;gap:7px;cursor:pointer;padding:7px 14px;border-radius:10px;font-size:13px;font-weight:700;border:1.5px solid ${on?'var(--teal)':'var(--border)'};background:${on?'rgba(66,235,214,.10)':'var(--s2)'};color:${on?'var(--teal)':'var(--t2)'}`;
  const radio=(name,val,cur,label,sub)=>`<label style="${chip(cur===val)};flex-direction:column;align-items:flex-start;gap:2px">
      <span style="display:flex;align-items:center;gap:7px"><input type="radio" name="${name}" value="${val}" ${cur===val?'checked':''} onchange="setBudgetProfile('${name}',this.value)" style="accent-color:var(--teal)"/>${label}</span>
      ${sub?`<span style="font-size:10.5px;font-weight:400;color:var(--t3)">${sub}</span>`:''}
    </label>`;
  let html=`
    <div class="ch-title">👤 ${typeof budgetAccs==='function'&&budgetAccs()?'מצב התעסוקה — '+esc(budgetAccName(D.budgetActiveAcc)):'מה מצב התעסוקה שלך?'}</div>
    <div class="ch-hint">אפשר לסמן את שניהם — למשל שכיר שיש לו גם עסק בצד.</div>
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <label style="${chip(p.salaried)}"><input type="checkbox" ${p.salaried?'checked':''} onchange="setBudgetProfile('salaried',this.checked)" style="accent-color:var(--teal)"/> שכיר</label>
      <label style="${chip(p.selfEmployed)}"><input type="checkbox" ${p.selfEmployed?'checked':''} onchange="setBudgetProfile('selfEmployed',this.checked)" style="accent-color:var(--teal)"/> עצמאי</label>
    </div>`;
  if(p.selfEmployed){
    html+=`
    <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">
      <div style="font-size:13px;font-weight:800;color:var(--white);margin-bottom:8px">איזה סוג עוסק?${!p.bizType?' <span style="color:var(--amber);font-size:11.5px;font-weight:700">· בחרו אחד</span>':''}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${radio('bizType','patur',p.bizType,'עוסק פטור','מחזור קטן, לא גובה מע"מ')}
        ${radio('bizType','zair',p.bizType,'עוסק זעיר','מסלול מיסוי מפושט לעסק קטן')}
        ${radio('bizType','murshe',p.bizType,'עוסק מורשה','גובה מע"מ ומדווח למע"מ')}
      </div>
      ${p.bizType==='murshe'?`<label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:12.5px;color:var(--t2);cursor:pointer">
        <input type="checkbox" ${p.vatBimonthly?'checked':''} onchange="setBudgetProfile('vatBimonthly',this.checked)" style="accent-color:var(--teal)"/>
        אני מדווח/ת מע"מ פעם בחודשיים
      </label>`:''}
    </div>
    <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">
      <div style="font-size:13px;font-weight:800;color:var(--white);margin-bottom:8px">איך לנהל את כספי העסק?${!p.bizMode?' <span style="color:var(--amber);font-size:11.5px;font-weight:700">· בחרו אחד</span>':''}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${radio('bizMode','combined',p.bizMode,'משולב עם הבית','תשלומי העסק נספרים בהוצאות החודשיות')}
        ${radio('bizMode','separate',p.bizMode,'תזרים נפרד לעסק','לעסק הכנסות והוצאות משלו, מחוץ לחשבון הבית')}
      </div>
    </div>`;
  }
  // (beta, v=235) once answered, the card folds to one line that shows the answer
  const done=(p.salaried||p.selfEmployed)&&(!p.selfEmployed||(p.bizType&&p.bizMode));
  if(budV2On()&&done){
    const lbl=[p.salaried?'שכיר':'',p.selfEmployed?(BIZ_TYPES[p.bizType]||'עצמאי'):''].filter(Boolean).join(' + ');
    html=html.replace(/<div class="ch-title">[^<]*<\/div>/,`<div class="ch-title">👤 מצב תעסוקה <span class="bcol-sum">${esc(lbl)}</span></div>`);
    if(!el.classList.contains('bcol')){el.classList.add('bcol','bcol-closed');}
  }else el.classList.remove('bcol','bcol-closed');
  el.innerHTML=html;
}
// ── Business card ("💼 עסק") — shown only for self-employed ──
function renderBudgetBusiness(){
  const card=document.getElementById('budget-business-card');
  if(!card)return;
  const p=budgetProfile();
  if(!p.selfEmployed){card.style.display='none';card.innerHTML='';return;}
  card.style.display='';
  const sep=p.bizMode==='separate';
  const typeLbl=BIZ_TYPES[p.bizType]||'';
  card.innerHTML=`
    <div class="ch-title"><span style="color:#c4b5fd">💼</span> עסק${typeLbl?' · '+typeLbl:''}</div>
    <div class="ch-hint">${sep
      ?'תזרים נפרד לעסק — ההכנסות וההוצאות של העסק לא נכללות בחשבון של הבית.'
      :'משולב עם הבית — תשלומי העסק נספרים כהוצאה בחשבון החודשי. את הכנסת העסק רשמו בחלק "הכנסות".'}</div>
    ${p.bizType==='patur'?'<div style="font-size:11.5px;color:var(--amber);margin-bottom:8px">💡 עוסק פטור לרוב לא גובה ולא משלם מע"מ — אפשר להשאיר את שורת המע"מ על 0.</div>':''}
    <div id="budget-vat-notice">${vatNoticeHtml()}</div>
    ${sep?`<div style="font-size:12.5px;font-weight:800;color:var(--white);margin:4px 0 2px">💰 הכנסות העסק</div>
      <div style="font-size:11px;color:var(--t3);margin-bottom:6px">רשמו <b>ברוטו</b> — כל מה שנכנס לעסק, לפני מע"מ, ביטוח לאומי ומס הכנסה (התשלומים נרשמים בנפרד למטה).</div>
      <div id="budget-bizIncome"></div>
      <button class="btnadd" onclick="addBudgetRow('bizIncome')" style="margin-top:8px">+ הוסף הכנסה עסקית</button>
      <div style="font-size:12.5px;font-weight:800;color:var(--white);margin:16px 0 6px">🧾 תשלומים והוצאות העסק</div>`:''}
    <div id="budget-business"></div>
    <button class="btnadd" onclick="addBudgetRow('business')" style="margin-top:8px">+ הוסף תשלום / הוצאה לעסק</button>
    <div style="margin-top:16px;padding-top:12px;border-top:1px dashed rgba(96,165,250,.35)">
      <div style="font-size:12.5px;font-weight:800;color:#60a5fa;margin-bottom:2px">📈 העברה להשקעות</div>
      <div style="font-size:11px;color:var(--t3);margin-bottom:6px">הפקדות לפנסיה ולקרן השתלמות — כסף שיוצא מהתזרים אבל נשאר שלכם, כחיסכון. ${sep?'נכלל בחשבון של העסק,':'בסיכום של הבית הוא'} מוצג בנפרד מההוצאות.</div>
      <div id="budget-bizInvest"></div>
      <button class="btnadd" onclick="addBudgetRow('bizInvest')" style="margin-top:8px;border-color:rgba(96,165,250,.35);color:#60a5fa">+ הוסף הפקדה להשקעה</button>
    </div>
    <div id="budget-biz-net"></div>`;
  if(sep)renderBudgetSection('bizIncome');
  renderBudgetSection('business');
  renderBudgetSection('bizInvest');
  renderBizNet();
}
// Business net (separate mode only): business income − business payments.
function renderBizNet(){
  const el=document.getElementById('budget-biz-net');
  if(!el)return;
  if(!bizSeparate()){el.innerHTML='';return;}
  // deposits to investments leave the business cashflow, but are shown apart (they're savings)
  const inc=budgetTotal('bizIncome'),exp=budgetTotal('business')+vatSplitAdj(D.budgetMonths,D.budgetCurMonth),inv=budgetTotal('bizInvest'),net=inc-exp-inv,pos=net>=0;
  el.innerHTML=`<div style="margin-top:12px;background:var(--s2);border:1px solid rgba(167,139,250,.35);border-radius:10px;padding:10px 12px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
      <span style="font-size:12.5px;color:var(--t2);font-weight:700">${pos?'נשאר בעסק החודש':'גירעון בעסק החודש'}</span>
      <span style="font-size:16px;font-weight:800;color:${pos?'var(--teal)':'var(--red)'}">${iln((pos?'':'−')+fmt(Math.abs(net)))}</span></div>
    ${inv?`<div style="font-size:11.5px;color:#60a5fa;margin-top:4px">📈 בנוסף הועברו ${iln(fmt(inv))} להשקעות (פנסיה / השתלמות) — סה"כ חיסכון מהעסק: ${iln(fmt(Math.max(0,net)+inv))}</div>`:''}
  </div>`;
}
// ── Savings trend chart: how much was left over, month by month ──
let chBudget=null;
function renderBudgetTrend(){
  const wrap=document.getElementById('budget-trend-card');
  const canvas=document.getElementById('ch-budget');
  if(!wrap||!canvas)return;
  const keys=Object.keys(D.budgetMonths).sort().filter(k=>k<=currentMonthKey()); // no future months
  const view=budgetView(); // self-employed: business / personal / both
  const pts=keys.map(k=>{
    const s=budgetViewParts(D.budgetMonths[k],D.budgetMonths,k,view),exp=s.needs+s.wants+s.biz;
    return {k,saved:s.inc-exp,has:(s.inc||exp)>0}; // investments are savings
  }).filter(p=>p.has);
  const tt=document.querySelector('#budget-trend-card .ch-title');
  if(tt)tt.textContent=view==='business'?'📈 העסק — כמה נשאר, חודש אחרי חודש':view==='personal'?'📈 אישי — כמה חסכתם, חודש אחרי חודש':'📈 כמה חסכתם, חודש אחרי חודש';
  // Always shown (Tom, 2026-11-20): with fewer than 2 filled months, a note on what will appear here
  let empty=document.getElementById('budget-trend-empty');
  if(!empty){empty=document.createElement('div');empty.id='budget-trend-empty';
    empty.style.cssText='font-size:12.5px;color:var(--t3);text-align:center;padding:14px 6px;line-height:1.7';
    canvas.parentElement.insertAdjacentElement('beforebegin',empty);}
  wrap.style.display='block';
  if(pts.length<2||typeof Chart==='undefined'){
    if(chBudget){chBudget.destroy();chBudget=null;}
    canvas.parentElement.style.display='none';empty.style.display='block';
    empty.innerHTML=typeof Chart==='undefined'?'הגרף לא נטען. נסו לרענן את הדף.'
      :pts.length===1?`יש כאן חודש אחד עם נתונים (${fmtBudgetMonth(pts[0].k)}). מלאו עוד חודש, והגרף יתחיל להשוות ביניהם.`
      :'מלאו הכנסות והוצאות של חודשיים לפחות, וכאן יופיע גרף של כמה חסכתם בכל חודש.';
    return;
  }
  canvas.parentElement.style.display='';empty.style.display='none';
  const labels=pts.map(p=>{const q=p.k.split('-');return (HEB_MONTHS[+q[1]-1]||q[1])+' '+q[0].slice(2);});
  const data=pts.map(p=>p.saved);
  if(chBudget)chBudget.destroy();
  chBudget=new Chart(canvas,{
    type:'bar',
    data:{labels,datasets:[{data,backgroundColor:data.map(v=>v>=0?'rgba(66,235,214,.75)':'rgba(239,68,68,.75)'),borderRadius:6,maxBarThickness:46}]},
    options:{responsive:true,maintainAspectRatio:false,
      plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>(c.raw>=0?'חיסכון (כולל השקעות): ':'גירעון: ')+fmt(Math.abs(c.raw))}}},
      scales:{y:{ticks:{callback:v=>fmt(v),color:'#94a3b8',font:{size:10}},grid:{color:'rgba(30,45,69,.6)'}},
        x:{ticks:{color:'#94a3b8',font:{size:11}},grid:{display:false}}}}
  });
}
// ── Self-employed: look at the business, the personal side, or both together ──
// Business = the "הכנסות העסק" section (separate mode) + income rows named "...עסק..." (combined
// mode keeps business income in הכנסות), the business payments (with a split VAT) and the deposits
// to pension / study fund. Personal = everything else. The choice is kept per browser.
function budgetViewKey(){return 'bview_'+(D.budgetActiveAcc||'main');}
function budgetView(){
  const p=D.budgetProfile||{};if(!p.selfEmployed)return '';
  let v='';try{v=localStorage.getItem(budgetViewKey())||'';}catch(e){}
  return v||(p.bizMode==='separate'?'personal':'all'); // separate mode used to show the household only
}
function budgetSetView(v){try{localStorage.setItem(budgetViewKey(),v);}catch(e){}renderBudgetSummary();}
// {inc,needs,wants,biz,inv,vatAdj} of one month for a view ('' = the account's usual figures)
function budgetViewParts(m,months,key,view,prof){
  const p=prof||D.budgetProfile||{},sum=rows=>(rows||[]).reduce((s,r)=>s+budgetRowAmt(r),0);
  const isBizInc=r=>/עסק/.test(r.name||'');
  const comb=!!(p.selfEmployed&&p.bizMode!=='separate');
  const vatAdj=p.selfEmployed&&key?vatSplitAdj(months,key,p):0;
  if(!view){ // as before: business counted only when combined with the household
    return {inc:sum(m.income),needs:sum(m.needs),wants:sum(m.wants),biz:comb?sum(m.business)+vatAdj:0,
      inv:(comb?sum(m.bizInvest):0)+sum(m.invest),vatAdj:comb?vatAdj:0};
  }
  const bizInc=sum(m.bizIncome)+sum((m.income||[]).filter(isBizInc)),persInc=sum((m.income||[]).filter(r=>!isBizInc(r)));
  const bizExp=sum(m.business)+vatAdj,bizInv=sum(m.bizInvest);
  if(view==='business')return {inc:bizInc,needs:0,wants:0,biz:bizExp,inv:bizInv,vatAdj};
  if(view==='personal')return {inc:persInc,needs:sum(m.needs),wants:sum(m.wants),biz:0,inv:sum(m.invest),vatAdj:0};
  return {inc:persInc+bizInc,needs:sum(m.needs),wants:sum(m.wants),biz:bizExp,inv:sum(m.invest)+bizInv,vatAdj};
}
function renderBudgetSummary(){
  const el=document.getElementById('budget-summary');
  if(!el)return;
  renderBudgetTrend();
  renderBudgetBank(); // the bank check depends on the same totals
  if(typeof budgetPeriodRefresh==='function')budgetPeriodRefresh();
  // business payments are counted per the view (self-employed) — a bi-monthly VAT payment may be
  // split over two months; deposits to pension / study fund / investments are savings, shown apart
  const view=budgetView();
  const {inc,needs,wants,biz,inv,vatAdj}=budgetViewParts(curBudget(),D.budgetMonths,D.budgetCurMonth,view);
  const VIEWS=[['all','🔀 משולב'],['personal','🏠 אישי'],['business','💼 עסק']];
  const viewBar=view?`<div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-bottom:10px">${VIEWS.map(([v,l])=>`<button onclick="budgetSetView('${v}')" style="background:${v===view?'rgba(66,235,214,.14)':'var(--s2)'};border:1px solid ${v===view?'var(--teal-border)':'var(--border)'};color:${v===view?'var(--teal)':'var(--t2)'};border-radius:20px;padding:4px 12px;font-family:var(--font);font-size:12px;font-weight:${v===view?800:600};cursor:pointer">${l}</button>`).join('')}</div>`:'';
  const exp=needs+wants+biz,saved=inc-exp-inv;
  const pct=v=>inc>0?Math.round(v/inc*100):0;
  const needsPct=pct(needs),wantsPct=pct(wants),bizPct=pct(biz),invPct=pct(inv),savePct=pct(saved);
  // non-cash-flow money (beta): shown apart, never inside the regular figures; not in the business view
  if(typeof renderBudgetOneoffSum==='function')renderBudgetOneoffSum();
  const oo=budgetOneoffOn()&&view!=='business'?budgetOneoffTotals(curBudget()):{inc:0,exp:0};
  const oneoffBox=base=>{
    if(!oo.inc&&!oo.exp)return '';
    const tot=base+oo.inc-oo.exp;
    return `<div style="margin-top:10px;background:rgba(244,114,182,.07);border:1px solid rgba(244,114,182,.3);border-radius:10px;padding:8px 10px;font-size:12px;color:var(--t2);text-align:center;line-height:1.7">
      🧾 בלתי תזרימי החודש: ${[oo.inc?'הכנסות '+iln(fmt(oo.inc)):'',oo.exp?'הוצאות '+iln(fmt(oo.exp)):''].filter(Boolean).join(' · ')}
      <div style="color:var(--t3)">לא נכלל בחישוב של החודש הרגיל. יחד איתו: ${tot>=0?'נשארו':'גירעון של'} <b style="color:${tot>=0?'var(--teal)':'var(--red)'}">${iln(fmt(Math.abs(tot)))}</b></div>
    </div>`;
  };
  if(!inc&&!exp){
    el.innerHTML=`<div class="card" style="text-align:center;color:var(--t3);font-size:13px;padding:20px">${viewBar}${view==='business'?'אין עדיין הכנסות או תשלומים של העסק בחודש הזה':view==='personal'?'אין עדיין הכנסות או הוצאות אישיות בחודש הזה':'מלאו הכנסות והוצאות למטה כדי לראות כמה חסכתם החודש 👇'}${oneoffBox(0)}</div>`;
    return;
  }
  const savedPositive=saved>=0;
  // Investments are savings, not spending: the headline is what was saved this month —
  // income − expenses — of which `inv` went to investments (maybe partly from money already in
  // the account). Only spending above income is a deficit.
  const net=saved+inv,netPositive=net>=0;
  // Comparison to the previous month (if it has data) — same measure
  let cmpHtml='';
  const keys=Object.keys(D.budgetMonths).sort();
  const idx=keys.indexOf(D.budgetCurMonth);
  if(idx>0){
    const pp=budgetViewParts(D.budgetMonths[keys[idx-1]],D.budgetMonths,keys[idx-1],view); // same view
    const prev={inc:pp.inc,exp:pp.needs+pp.wants+pp.biz};
    if(prev.inc||prev.exp){
      const prevNet=prev.inc-prev.exp;
      const d=net-prevNet;
      if(Math.abs(d)>=1){
        cmpHtml=`<div style="font-size:12px;color:${d>0?'var(--green)':'var(--amber)'};margin-top:3px">
          ${d>0?'↑':'↓'} ${iln((d>0?'+':'−')+fmt(Math.abs(d)))} לעומת ${fmtBudgetMonth(keys[idx-1])} (${prevNet>=0?'חיסכון':'גירעון'} של ${iln(fmt(Math.abs(prevNet)))})</div>`;
      }
    }
  }
  const headLbl=view==='business'?(inv>0?(netPositive?'העסק — חיסכון החודש':'העסק — הפסד החודש'):(savedPositive?'העסק — נשאר החודש':'העסק — הפסד החודש'))
    :(view==='personal'?'אישי — ':'')+(inv>0?(netPositive?'חסכתם החודש':'הייתם בגירעון החודש'):(savedPositive?'נשאר לכם החודש':'הייתם בגירעון החודש'));
  const headVal=inv>0?net:saved,headPos=headVal>=0;
  const headSub=inv>0
    ?`<div style="font-size:12px;color:#60a5fa;margin-top:2px">${!netPositive?`📈 בנוסף הועברו ${iln(fmt(inv))} להשקעות, מכסף שכבר היה בחשבון`
      :`📈 מתוכם ${iln(fmt(inv))} הועברו להשקעות${saved>0?` ו־${iln(fmt(saved))} נשארו פנויים`:saved<0?` (${iln(fmt(-saved))} מהם מכסף שכבר היה בחשבון)`:''}`}</div>`
    :(inc>0&&savedPositive?`<div style="font-size:12px;color:var(--t2);margin-top:2px">${savePct}% מההכנסה נשארו פנויים לחיסכון ולהשקעה</div>`:'');
  const barSeg=(w,c)=>w>0?`<div style="width:${Math.min(100,w)}%;background:${c};height:100%"></div>`:'';
  el.innerHTML=`
  <div class="card" style="background:linear-gradient(135deg,rgba(66,235,214,.09),rgba(66,235,214,.02));border:1.5px solid rgba(66,235,214,.35)">
    ${viewBar}
    <div style="text-align:center;margin-bottom:14px">
      <div style="font-size:12px;color:var(--t3);margin-bottom:2px">${headLbl}</div>
      <div style="font-size:30px;font-weight:800;color:${headPos?'var(--teal)':'var(--red)'}">${iln((headPos?'':'−')+fmt(Math.abs(headVal)))}</div>
      ${headSub}
      ${cmpHtml}
    </div>
    <div style="display:flex;height:14px;border-radius:7px;overflow:hidden;background:var(--s2);margin-bottom:6px">
      ${barSeg(needsPct,'var(--green)')}${barSeg(wantsPct,'var(--amber)')}${barSeg(bizPct,'#a78bfa')}${barSeg(invPct,'#60a5fa')}${barSeg(savePct,'var(--teal)')}
    </div>
    <div style="display:grid;grid-template-columns:repeat(${3+(biz>0?1:0)+(inv>0?1:0)},minmax(0,1fr));gap:8px;margin-top:12px">
      <div style="text-align:center;background:var(--s2);border-radius:10px;padding:9px 6px">
        <div style="font-size:11px;color:var(--t3)"><span style="color:var(--green)">●</span> צרכים</div>
        <div style="font-size:15px;font-weight:800;color:var(--white)">${iln(fmt(needs))}</div>
        <div style="font-size:11px;color:var(--t3)">${inc>0?needsPct+'% מההכנסה':''}</div>
      </div>
      <div style="text-align:center;background:var(--s2);border-radius:10px;padding:9px 6px">
        <div style="font-size:11px;color:var(--t3)"><span style="color:var(--amber)">●</span> כיף</div>
        <div style="font-size:15px;font-weight:800;color:var(--white)">${iln(fmt(wants))}</div>
        <div style="font-size:11px;color:var(--t3)">${inc>0?wantsPct+'% מההכנסה':''}</div>
      </div>
      ${biz>0?`<div style="text-align:center;background:var(--s2);border-radius:10px;padding:9px 6px">
        <div style="font-size:11px;color:var(--t3)"><span style="color:#a78bfa">●</span> עסק</div>
        <div style="font-size:15px;font-weight:800;color:var(--white)">${iln(fmt(biz))}</div>
        <div style="font-size:11px;color:var(--t3)">${inc>0?bizPct+'% מההכנסה':''}</div>
      </div>`:''}
      ${inv>0?`<div style="text-align:center;background:rgba(96,165,250,.08);border:1px solid rgba(96,165,250,.3);border-radius:10px;padding:9px 6px">
        <div style="font-size:11px;color:var(--t3)"><span style="color:#60a5fa">●</span> 📈 להשקעות</div>
        <div style="font-size:15px;font-weight:800;color:#60a5fa">${iln(fmt(inv))}</div>
        <div style="font-size:11px;color:var(--t3)">${inc>0?invPct+'% מההכנסה':''}</div>
      </div>`:''}
      <div style="text-align:center;background:var(--s2);border-radius:10px;padding:9px 6px">
        <div style="font-size:11px;color:var(--t3)"><span style="color:var(--teal)">●</span> נשאר פנוי</div>
        <div style="font-size:15px;font-weight:800;color:var(--white)">${iln(fmt(Math.max(0,saved)))}</div>
        <div style="font-size:11px;color:var(--t3)">${inc>0?Math.max(0,savePct)+'% מההכנסה':''}</div>
      </div>
    </div>
    <div style="margin-top:10px;font-size:11px;color:var(--t3);text-align:center">
      ${inv>0
        ?`הכנסות ${iln(fmt(inc))} − הוצאות ${iln(fmt(exp))}${biz>0?' (כולל '+iln(fmt(biz))+' תשלומי עסק)':''} = ${netPositive?'חיסכון של':'גירעון של'} ${iln(fmt(Math.abs(net)))}
          <div style="margin-top:3px">ההעברה להשקעות (${iln(fmt(inv))}) היא חיסכון — לא הוצאה. ${saved<0&&!netPositive?"":saved<0?`הכסף בעו"ש ירד ב־${iln(fmt(-saved))} כי חלק מההשקעה הגיע מכסף שכבר היה בחשבון — זה לא גירעון.`:`בעו"ש נשארו פנויים ${iln(fmt(saved))}.`}</div>`
        :`הכנסות ${iln(fmt(inc))} − הוצאות ${iln(fmt(exp))}${biz>0?' (כולל '+iln(fmt(biz))+' תשלומי עסק)':''} = ${savedPositive?'נשארו':'גירעון של'} ${iln(fmt(Math.abs(saved)))}`}
      ${view==='personal'?'<div style="margin-top:4px">🏠 רק הצד האישי — בלי הכנסות העסק ותשלומי העסק. לחצו "💼 עסק" או "🔀 משולב" כדי לראות אותם.</div>':view==='business'?'<div style="margin-top:4px">💼 רק העסק — הכנסות העסק, תשלומי העסק והפקדות לפנסיה / השתלמות.</div>':''}
      ${vatAdj?'<div style="margin-top:4px">🧾 מע"מ מחולק בין חודשים: '+(vatAdj>0?'כולל הוצאה מדומה של '+iln(fmt(vatAdj))+' (חצי מתשלום החודש הבא)':'נספר רק חצי מתשלום החודש ('+iln(fmt(-vatAdj))+' עברו לחודש הקודם)')+'</div>':''}
    </div>
    ${oneoffBox(headVal)}
  </div>`;
}
