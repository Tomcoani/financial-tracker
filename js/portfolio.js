// ══ PORTFOLIO ══
// ══ PORTFOLIO RENDER (multi-portfolio) ══
// Collapsed portfolio indices (session-only, like goals collapse)
let _collapsedPorts=new Set();
function togglePortCollapse(pi){
  if(_collapsedPorts.has(pi))_collapsedPorts.delete(pi);
  else _collapsedPorts.add(pi);
  renderPortfolio();
}
// Collapse all portfolios if any is open, otherwise expand them all.
function toggleAllPortfolios(){
  const n=(D.portfolios||[]).length;
  let anyOpen=false;
  for(let i=0;i<n;i++){if(!_collapsedPorts.has(i)){anyOpen=true;break;}}
  if(anyOpen){for(let i=0;i<n;i++)_collapsedPorts.add(i);}
  else _collapsedPorts.clear();
  renderPortfolio();
}
function renderPortfolio(){
  const container=document.getElementById('portfolios-container');
  if(!container)return;
  container.innerHTML='';
  if(!D.portfolios||!D.portfolios.length){
    D.portfolios=[{id:Date.now(),brokerName:'',items:[{name:'',category:'מניות חו"ל',value:'',targetPct:''}]}];
  }
  // Pending-transfer reminder (set from the goals page). Clears itself once the
  // portfolio value has grown, i.e. the money was actually deposited.
  maybeClearPendingTransfer();
  if(D.pendingPortfolioTransfer){
    const holder=document.createElement('div');
    holder.innerHTML=portTransferBannerHtml(D.pendingPortfolioTransfer);
    if(holder.firstElementChild)container.appendChild(holder.firstElementChild);
  }
  if(portTargetsOn()){D.portfolios.forEach(portSortByTarget);D.portfolio=D.portfolios.flatMap(p=>p.items||[]);}
  D.portfolios.forEach((port,pi)=>{
    const portTotal=(port.items||[]).reduce((s,it)=>s+portItemILS(it),0);
    const collapsed=_collapsedPorts.has(pi);
    const card=document.createElement('div');card.className='card';card.style.marginBottom='16px';
    let html=`<div style="display:flex;align-items:center;gap:12px;margin-bottom:${collapsed?'0':'16px'};flex-wrap:wrap">
      <button onclick="togglePortCollapse(${pi})" title="${collapsed?'פרוש תיק':'קבץ תיק לשורה'}"
        style="background:none;border:none;color:var(--teal);font-size:15px;cursor:pointer;padding:0 2px;flex-shrink:0">${collapsed?'▸':'▾'}</button>
      <div style="font-size:16px;font-weight:700;color:var(--white)">תיק השקעות ${D.portfolios.length>1?pi+1:''}</div>
      <input value="${esc(port.brokerName||'')}" placeholder="שם בית ההשקעות (IBI, מיטב, קסם...)"
        data-pi="${pi}" oninput="portBrokerUpdate(this)"
        style="background:var(--s2);border:1.5px solid var(--border);border-radius:9px;padding:8px 14px;
        color:var(--teal);font-family:var(--font);font-size:13px;font-weight:700;outline:none;
        flex:1;min-width:180px;transition:border-color .2s;text-align:right;direction:rtl"
        onfocus="this.style.borderColor='var(--teal)'" onblur="this.style.borderColor='var(--border)'"/>
      <div id="port-card-total-${pi}" style="font-size:16px;font-weight:800;color:var(--teal);direction:ltr">${portHeaderTotalHtml(port.items)}</div>
      ${D.portfolios.length>1?`<button class="bdel" onclick="delPortfolio(${pi})" style="font-size:20px" title="מחק תיק">×</button>`:''}
    </div>`;
    // Body (hidden when the portfolio is collapsed to a single row)
    html+=`<div id="port-body-${pi}" style="display:${collapsed?'none':'block'}">`;
    // Column headers
    html+=`<div class="port-head" style="display:grid;grid-template-columns:2fr 1fr 1fr 1fr 1fr 40px;gap:8px;
      font-size:10px;color:var(--t3);font-weight:700;text-transform:uppercase;margin-bottom:8px;text-align:right">
      <div>שם ניירות הערך</div>
      <div>קטגוריה<span class="q-tip">?<span class="q-popup" style="width:260px;white-space:normal;text-align:right;line-height:1.7">מה כל קטגוריה אומרת:<br>• <b>מניות ישראל</b> — השקעה במדד או בחברות הנסחרות בישראל<br>• <b>מניות חו"ל</b> — השקעה במדד או בחברות בחו"ל (למשל S&P 500)<br>• <b>אג"ח</b> — אגרות חוב: הלוואה לממשלה או לחברה שמחזירה ריבית<br>• <b>נדל"ן</b> — נכסים או קרנות נדל"ן (REIT)<br>• <b>סחורות</b> — זהב, נפט, מתכות וכו'<br>• <b>מזומן</b> — כסף נזיל / קרן כספית<br>• <b>אחר</b> — כל השקעה שלא נכנסת לקטגוריות שלמעלה</span></span></div>
      <div>שווי נוכחי<span class="q-tip">?<span class="q-popup">כמה ההשקעה הזו שווה נכון להיום (זמן מילוי הנתונים). אפשר לבחור ₪ או $.</span></span></div>
      <div>חלק מהתיק<span class="q-tip">?<span class="q-popup">איזה אחוז מכלל התיק הנייר הזה מהווה כרגע — מחושב אוטומטית.</span></span></div>
      <div>% יעד<span class="q-tip">?<span class="q-popup">איזה אחוז מהתיק אתה רוצה שהנייר הזה יהיה — הקצאת היעד שלך.</span></span></div>
      <div></div>
    </div>`;
    // Items
    (port.items||[]).forEach((p,ii)=>{
      const vIL=portItemILS(p);
      const curPct=portTotal>0&&vIL>0?(vIL/portTotal*100).toFixed(1):'—';
      const catOpts=PORT_CATS.map(c=>`<option${c===p.category?' selected':''}>${c}</option>`).join('');
      // (phone, v=215) each holding becomes a small card: name · value · × / category · now % · target % (styles/main.css .port-row)
      html+=`<div class="port-row" style="display:grid;grid-template-columns:2fr 1fr 1fr 1fr 1fr 40px;gap:8px;margin-bottom:7px;align-items:center">
        <input class="port-input pr-name" value="${esc(p.name||'')}" placeholder="שם נייר הערך / קרן" data-pi="${pi}" data-ii="${ii}" data-f="name" oninput="portItemUpdate(this)" style="text-align:right"/>
        <select class="port-input pr-cat" data-pi="${pi}" data-ii="${ii}" data-f="category" oninput="portItemUpdate(this)" style="color:var(--white)">${catOpts}</select>
        <div class="pr-val" style="display:flex;gap:4px;align-items:center;min-width:0">
          <input class="port-input" type="number" value="${p.value||''}" placeholder="0" data-pi="${pi}" data-ii="${ii}" data-f="value" oninput="portItemUpdate(this)" onblur="validateNum(this.value,'portValue',this)" style="min-width:0;flex:1"/>
          <select class="port-input" data-pi="${pi}" data-ii="${ii}" data-f="currency" oninput="portItemUpdate(this)" style="width:40px;flex-shrink:0;padding:6px 2px;color:var(--teal)">
            <option value="ILS"${(p.currency||'ILS')==='ILS'?' selected':''}>₪</option>
            <option value="USD"${p.currency==='USD'?' selected':''}>$</option>
          </select>
        </div>
        <div id="pct-${pi}-${ii}" class="pr-pct" style="text-align:center;font-size:13px;font-weight:700;color:var(--teal)">${curPct}%</div>
        <input class="port-input pr-tgt" type="number" value="${p.targetPct||''}" placeholder="% יעד" data-pi="${pi}" data-ii="${ii}" data-f="targetPct" oninput="portItemUpdate(this)" onblur="validateNum(this.value,'portTarget',this)"/>
        <button class="bdel pr-del" onclick="delPortItem(${pi},${ii})">×</button>
      </div>`;
    });
    // The sum of the "% יעד" column, under it (beta)
    if(portTargetsOn())html+=`<div class="port-tsum-row" style="display:grid;grid-template-columns:2fr 1fr 1fr 1fr 1fr 40px;gap:8px;margin-bottom:4px;align-items:center">
        <div></div><div></div><div></div><div style="text-align:center;font-size:11px;color:var(--t3);font-weight:700">סה"כ יעד</div>
        <div id="port-tsum-${pi}" style="text-align:center;font-size:13px;font-weight:800">${portTargetSumHtml(port.items)}</div><div></div>
      </div>`;
    // Total row(s) — shown in each currency actually used, without conversion.
    html+=`<div id="port-sum-wrap-${pi}" style="margin-top:4px;padding-top:9px;border-top:1px solid var(--teal-border)">${portSumHtml(port.items)}</div>`;
    html+=`<button class="btnadd" onclick="addPortItem(${pi})" style="margin-top:6px">+ הוספת נייר ערך</button>`;
    // "How much to invest and where" — the amount to invest and the rebalancing in one (portInvestPlanHtml)
    html+=`<div style="margin-top:14px;padding-top:12px;border-top:1px dashed var(--border)">
      <div style="font-size:14px;font-weight:800;color:var(--white);margin-bottom:4px">💵 כמה להשקיע ואיפה</div>
      <div style="font-size:12px;color:var(--t2);line-height:1.7;margin-bottom:8px">כותבים כמה כסף פנוי יש להשקעה, ונחלק אותו בין הניירות כך שהתיק יתקרב הכי הרבה לאחוזי היעד, רק בהפקדות. <span style="color:var(--t3)">⚠️ לא מוכרים מנייר אחד כדי לקנות אחר: מכירה יוצרת אירוע מס.</span></div>
      <div style="display:flex;align-items:center;gap:9px;flex-wrap:wrap">
        <span style="font-size:12.5px;color:var(--t2);font-weight:700">סכום להשקעה (₪)</span>
        <input type="number" inputmode="decimal" data-no-fmt id="invest-amt-${pi}" value="${port.investAmt||''}" placeholder="0" oninput="updateInvestPlan(${pi},this.value)" aria-label="סכום להשקעה"
          style="width:140px;background:var(--s2);border:1px solid var(--teal-border);border-radius:8px;color:var(--teal);font-family:var(--font);font-size:14px;font-weight:800;padding:7px 10px;text-align:right"/>
      </div>
      <div id="invest-breakdown-${pi}" style="margin-top:10px"></div>
    </div>`;
    html+=`</div>`; // close port-body
    card.innerHTML=html;
    container.appendChild(card);
    renderInvestBreakdown(pi);
  });
  updatePortStats();
}
// ── "% יעד" total + order by target (Tom, 2026-12-01, v=175, beta) ──
// The sum under the column updates while typing (green at 100%). Each portfolio is ordered from the
// highest target to the lowest (no target last), only when the tab is drawn, so a row never jumps
// away while its target is being typed.
function portTargetsOn(){return true;} // released to everyone (Tom, 2026-12-01, v=176)
function portTargetSumHtml(items){
  const filled=(items||[]).filter(it=>String(it.targetPct||'').trim()!=='');
  if(!filled.length)return '<span style="color:var(--t3)">—</span>';
  const s=filled.reduce((a,it)=>a+(parseFloat(it.targetPct)||0),0);
  const ok=Math.abs(s-100)<0.05;
  return `<span style="color:${ok?'var(--green)':'var(--amber)'}" title="${ok?'':'סך אחוזי היעד צריך להיות 100%'}">${+s.toFixed(2)}%${ok?' ✓':''}</span>`;
}
function portSortByTarget(port){
  if(!port||!Array.isArray(port.items))return;
  const key=it=>{const v=parseFloat(it&&it.targetPct);return isNaN(v)?-1:v;};
  port.items=port.items.map((it,i)=>[it,i]).sort((a,b)=>key(b[0])-key(a[0])||a[1]-b[1]).map(x=>x[0]);
}
function portBrokerUpdate(el){
  const pi=+el.dataset.pi;
  if(!D.portfolios[pi])return;
  D.portfolios[pi].brokerName=el.value;
  markDirty();
}
function portItemUpdate(el){
  const pi=+el.dataset.pi,ii=+el.dataset.ii,f=el.dataset.f;
  if(!D.portfolios[pi]||!D.portfolios[pi].items[ii])return;
  D.portfolios[pi].items[ii][f]=el.value;
  D.portfolio=D.portfolios.flatMap(p=>p.items||[]);
  const items=D.portfolios[pi].items||[];
  const portTotal=items.reduce((s,it)=>s+portItemILS(it),0); // ₪ — for the % column only
  const headerEl=document.getElementById('port-card-total-'+pi);
  if(headerEl)headerEl.innerHTML=portHeaderTotalHtml(items);
  const sumWrap=document.getElementById('port-sum-wrap-'+pi);
  if(sumWrap)sumWrap.innerHTML=portSumHtml(items);
  const tsum=document.getElementById('port-tsum-'+pi);
  if(tsum)tsum.innerHTML=portTargetSumHtml(items);
  (D.portfolios[pi].items||[]).forEach((it,idx)=>{
    const pctEl=document.getElementById(`pct-${pi}-${idx}`);
    if(pctEl){const v=portItemILS(it);pctEl.textContent=portTotal>0&&v?(v/portTotal*100).toFixed(1)+'%':'—%';}
  });
  updatePortStats();syncNWFromPension();
  if(document.getElementById('nw-investments'))renderNWSection('nw-investments','investments');
  maybeClearPendingTransfer(); // deposit reflected → drop the reminder
  renderInvestBreakdown(pi); // the plan follows the values / targets
  touchSection('portfolio');markDirty();
}

// ══ "HOW MUCH TO INVEST" ALLOCATOR ══
// Splits an amount to invest across a portfolio's securities by their % יעד.
function updateInvestPlan(pi,val){
  const port=D.portfolios[pi];
  if(!port)return;
  port.investAmt=val;
  // Typing an amount fixes the plan to today's values (beta): see portPlanFrozen.
  if(portPlanFrozen()){if((parseFloat(String(val).replace(/,/g,''))||0)>0)portSnapBase(port);else portClearBase(port);}
  renderInvestBreakdown(pi);
  markDirty();
}
// ── A fixed plan (Tom, 2026-11-30, v=174, beta) ──
// The split used to follow the "שווי נוכחי" column live, so once the client typed in the value after
// making the first deposit, the plan for the other securities changed and the deposits no longer added
// up. Now the split is computed from the values as they were when the amount was typed (investBase),
// and each row shows ✓ once its value has grown by the planned deposit.
function portPlanFrozen(){return true;} // released to everyone (Tom, 2026-12-01, v=176)
function portSnapBase(port){
  port.investBase=(port.items||[]).map(it=>({name:(it.name||'').trim(),v:portItemILS(it)}));
  port.investBaseAt=new Date().toISOString();
}
function portClearBase(port){delete port.investBase;delete port.investBaseAt;}
function portReplan(pi){
  const port=D.portfolios[pi];if(!port)return;
  portSnapBase(port);renderInvestBreakdown(pi);markDirty();
}
function portPlanDone(pi){
  const port=D.portfolios[pi];if(!port)return;
  port.investAmt='';portClearBase(port);
  const el=document.getElementById('invest-amt-'+pi);if(el)el.value='';
  renderInvestBreakdown(pi);markDirty();
}
function renderInvestBreakdown(pi){
  const el=document.getElementById('invest-breakdown-'+pi);
  if(!el)return;
  el.innerHTML=D.portfolios[pi]?portInvestPlanHtml(pi):'';
}

// ── One "how much to invest and where" that is also the rebalancing ──
// The amount goes where the portfolio is furthest below its targets, deposits only (no selling):
// find the level λ where filling every security up to (target share × λ) costs exactly the amount.
// When the amount is enough for a full balance, the rest follows the targets. With no amount typed,
// it shows what a full balance takes, with a button that types that amount in.
function portAllocate(items,amt){
  const T=items.reduce((s,p)=>s+p.cur,0),cost=l=>items.reduce((s,p)=>s+Math.max(0,p.t*l-p.cur),0);
  let lo=0,hi=T+amt;
  for(let i=0;i<60;i++){const mid=(lo+hi)/2;if(cost(mid)<amt)lo=mid;else hi=mid;}
  return items.map(p=>Math.max(0,p.t*hi-p.cur));
}
function portUseFullBalance(pi,x){
  const el=document.getElementById('invest-amt-'+pi);if(el)el.value=Math.ceil(x);
  updateInvestPlan(pi,String(Math.ceil(x)));
}
function portInvestPlanHtml(pi){
  const port=D.portfolios[pi]||{};
  const raw=(port.items||[]).filter(it=>(it.name||'').trim()&&(parseFloat(it.targetPct)||0)>0);
  if(!raw.length)return '<div style="font-size:12px;color:var(--t3)">מלאו "% יעד" לניירות, ונראה כמה להפקיד בכל אחד.</div>';
  const totalPct=raw.reduce((s,it)=>s+(parseFloat(it.targetPct)||0),0);
  const amt=parseFloat(String(port.investAmt||'').replace(/,/g,''))||0;
  // With an amount typed, the plan is computed from the values saved when it was typed (portPlanFrozen);
  // p.now is the value today, used only to see which deposits were already made.
  const frozen=portPlanFrozen()&&amt>0;
  if(frozen&&!Array.isArray(port.investBase))portSnapBase(port); // an amount saved before v=174
  const baseOf=it=>{const b=frozen&&port.investBase.find(x=>x.name===(it.name||'').trim());return b?b.v:portItemILS(it);};
  const items=raw.map(it=>({name:it.name,pct:parseFloat(it.targetPct)||0,t:(parseFloat(it.targetPct)||0)/totalPct,cur:baseOf(it),now:portItemILS(it)}));
  const T=items.reduce((s,p)=>s+p.cur,0);
  // what a full balance takes: the total at which no security is above its target share
  const full=Math.max(0,Math.max(...items.map(p=>p.t?p.cur/p.t:0))-T);
  const pctWarn=Math.abs(totalPct-100)>1?`<div style="font-size:11.5px;color:var(--amber);margin-top:6px">⚠️ סך אחוזי היעד הוא ${+totalPct.toFixed(1)}% ולא 100%, אז חישבנו לפי היחס ביניהם.</div>`:'';
  const box=html=>`<div style="background:var(--s2);border:1px solid var(--border);border-radius:10px;padding:10px 13px">${html}${pctWarn}</div>`;
  const pctOf=(v,tot)=>tot>0?(v/tot*100).toFixed(1)+'%':'—';
  if(amt<=0){
    if(full<1)return box(`<div style="font-size:13px;color:var(--green);font-weight:700">✅ התיק מאוזן לפי היעדים.</div><div style="font-size:12px;color:var(--t3);margin-top:3px">כתבו סכום למעלה, ונחלק אותו לפי אחוזי היעד.</div>`);
    const d=portAllocate(items,full);
    return box(`<div style="font-size:12.5px;color:var(--t2)">כדי שהתיק יחזור בדיוק לאחוזי היעד צריך להפקיד <b style="color:var(--teal)">${fmt(full)}</b>:</div>
      ${items.map((p,i)=>({p,d:d[i]})).filter(x=>x.d>=1).sort((a,b)=>b.d-a.d).map(({p,d})=>`<div style="display:flex;justify-content:space-between;gap:10px;font-size:12.5px;padding:3px 0"><span style="color:var(--t2);min-width:0">${esc(p.name)} <span style="color:var(--t3);font-size:11px">(${pctOf(p.cur,T)} → ${p.pct}%)</span></span><span style="color:var(--teal);font-weight:800;white-space:nowrap">${fmt(d)}</span></div>`).join('')}
      <button onclick="portUseFullBalance(${pi},${full})" style="margin-top:7px;background:none;border:1px solid var(--teal-border);color:var(--teal);border-radius:8px;padding:5px 12px;font-family:var(--font);font-size:12px;font-weight:700;cursor:pointer">להשתמש בסכום הזה</button>`);
  }
  const d=portAllocate(items,amt),T1=T+amt;
  // a planned deposit counts as made once the value grew by ~90% of it (prices move a little meanwhile)
  const isDone=(p,d)=>frozen&&d>=1&&p.now-p.cur>=d*0.9;
  const rows=items.map((p,i)=>({p,d:d[i]})).sort((a,b)=>b.d-a.d).map(({p,d})=>{
    const done=isDone(p,d);
    return `<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;font-size:12.5px;padding:5px 0;border-bottom:1px solid var(--border)">
      <span style="min-width:0"><span style="color:var(--white);font-weight:700">${esc(p.name)}</span><br><span style="color:var(--t3);font-size:11px">${pctOf(p.cur,T)} ${frozen?'לפני':'עכשיו'} → ${pctOf(p.cur+d,T1)} אחרי · יעד ${p.pct}%</span></span>
      <span style="white-space:nowrap;font-weight:800;color:${done?'var(--green)':d>=1?'var(--teal)':'var(--t3)'}">${done?'✓ הופקד '+fmt(d):d>=1?'הפקד '+fmt(d):'לא צריך'}</span></div>`;}).join('');
  const toDo=items.map((p,i)=>({p,d:d[i]})).filter(x=>x.d>=1);
  const allDone=frozen&&toDo.length>0&&toDo.every(x=>isDone(x.p,x.d));
  const foot=allDone
    ?`<div style="font-size:12px;color:var(--green);margin-top:7px;font-weight:700">✅ כל ההפקדות בוצעו.</div>`
    :amt+0.5>=full
    ?`<div style="font-size:12px;color:var(--green);margin-top:7px">✅ אחרי ההפקדה התיק באיזון${amt-full>=1?`. מה שנשאר מעבר לאיזון (${fmt(amt-full)}) מתחלק לפי אחוזי היעד`:''}.</div>`
    :`<div style="font-size:12px;color:var(--t2);margin-top:7px">הסכום מקרב את התיק לאיזון. לאיזון מלא צריך בסך הכל ${fmt(full)}.</div>`;
  const btn='background:none;border:1px solid var(--teal-border);color:var(--teal);border-radius:8px;padding:5px 12px;font-family:var(--font);font-size:12px;font-weight:700;cursor:pointer';
  const fixed=frozen?`<div style="font-size:11.5px;color:var(--t3);line-height:1.7;margin-top:8px">📌 החלוקה חושבה לפי השווי${port.investBaseAt?' ב־'+fmtDate(port.investBaseAt):''}, ולא משתנה כשמעדכנים את השווי הנוכחי אחרי כל הפקדה.</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:7px">
        ${allDone?`<button onclick="portPlanDone(${pi})" style="${btn}">סיימתי, לנקות את הסכום</button>`:''}
        <button onclick="portReplan(${pi})" style="${btn};border-color:var(--border);color:var(--t2)">לחשב מחדש לפי השווי של היום</button>
      </div>`:'';
  return box(rows+foot+fixed);
}

// A portfolio item's value converted to ₪ (used only for allocation %/charts).
function portItemILS(it){return toILS(parseFloat(String((it&&it.value)||'').replace(/,/g,''))||0,(it&&it.currency)||'ILS');}
// Raw per-item value (no currency conversion) and per-currency totals — the
// portfolio shows totals in their own currency, never multiplied by the $ rate.
function portItemRaw(it){return parseFloat(String((it&&it.value)||'').replace(/,/g,''))||0;}
function portCurTotals(items){
  const t={ILS:0,USD:0};
  (items||[]).forEach(it=>{t[(it&&it.currency==='USD')?'USD':'ILS']+=portItemRaw(it);});
  return t;
}
function _nraw(n,sym){return sym+Math.round(n).toLocaleString('he-IL');}
// The small total shown in the portfolio card header (₪ and/or $).
function portHeaderTotalHtml(items){
  const t=portCurTotals(items);
  return [t.ILS>0?_nraw(t.ILS,'₪'):'',t.USD>0?_nraw(t.USD,'$'):''].filter(Boolean).join(' · ');
}
// The total block under the securities — one line per currency in use.
function portSumHtml(items){
  const t=portCurTotals(items),both=t.ILS>0&&t.USD>0;
  const row=(lbl,val)=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:3px 0">
    <span style="font-size:12px;font-weight:800;color:var(--t2)">${lbl}</span>
    <span style="font-size:14px;font-weight:800;color:var(--teal);direction:ltr">${val}</span></div>`;
  if(both)return row('סה"כ השקעה בשקלים',_nraw(t.ILS,'₪'))+row('סה"כ השקעה בדולר',_nraw(t.USD,'$'));
  if(t.USD>0)return row('סה"כ שווי נוכחי',_nraw(t.USD,'$'));
  return row('סה"כ שווי נוכחי',t.ILS>0?_nraw(t.ILS,'₪'):'—');
}
// ══ PENDING TRANSFER (savings → portfolio) ══
// Sum of all portfolio item values, in ₪.
function portGrandTotalILS(){
  return (D.portfolios||[]).flatMap(p=>p.items||[]).reduce((s,it)=>s+portItemILS(it),0);
}
// Called by the goals page: record an intended deposit and remind on the portfolio.
function startPortfolioTransfer(){
  let def=0;
  try{
    const total=(D.locations||[]).filter(l=>!l._auto).reduce((s,l)=>s+toILS(parseFloat(l.amount)||0,l.currency||'ILS'),0);
    const goals=(D.goals||[]).filter(g=>!g.done).reduce((s,g)=>s+toILS(parseFloat(g.saved)||0,g.savedCurrency||'ILS'),0);
    const portAlloc=Math.max(0,parseFloat(D.locPortfolioAllocILS)||0);
    def=Math.round(Math.max(0,total-goals-portAlloc)||portAlloc||0);
  }catch(e){}
  const input=prompt('כמה כסף אתה מעביר החודש לתיק ההשקעות בשוק ההון? (₪)',def?String(def):'');
  if(input===null)return; // cancelled
  const amt=parseFloat(String(input).replace(/,/g,''));
  if(isNaN(amt)||amt<=0){alert('סכום לא תקין');return;}
  D.pendingPortfolioTransfer={amountILS:amt,createdAt:new Date().toISOString(),baselineILS:portGrandTotalILS()};
  touchSection('goals'); // counts as a goals-page update
  if(typeof recordUpdateMonth==='function')recordUpdateMonth(); // + monthly streak
  markDirty();try{manualSave();}catch(e){}
  if(typeof showToast==='function')showToast('נרשם! תזכורת להפקדה תופיע בעמוד תיק השקעות 📈');
  const pbtn=Array.from(document.querySelectorAll('.nbtn')).find(b=>/portfolio/.test(b.getAttribute('onclick')||''));
  if(pbtn)goTo('portfolio',pbtn); else renderPortfolio();
}
// Remove the reminder once the portfolio value has grown by ~the deposit (money added).
function maybeClearPendingTransfer(){
  const t=D&&D.pendingPortfolioTransfer;
  if(!t)return false;
  const grown=portGrandTotalILS()-(t.baselineILS||0);
  if(grown>=Math.max(1,(t.amountILS||0)*0.5)){
    delete D.pendingPortfolioTransfer;
    const b=document.getElementById('port-transfer-banner');if(b)b.remove();
    return true;
  }
  return false;
}
// Manual dismiss (X on the banner).
function dismissPendingTransfer(){
  if(!D.pendingPortfolioTransfer)return;
  delete D.pendingPortfolioTransfer;markDirty();
  const b=document.getElementById('port-transfer-banner');if(b)b.remove();
}
function portTransferBannerHtml(t){
  const when=(typeof fmtDate==='function')?fmtDate(t.createdAt):'';
  return `<div id="port-transfer-banner" class="card" style="margin-bottom:16px;background:rgba(66,235,214,.08);border:1px solid var(--teal-border);position:relative">
    <button onclick="dismissPendingTransfer()" title="הסר תזכורת" style="position:absolute;top:10px;left:12px;background:transparent;border:none;color:var(--t3);font-size:16px;cursor:pointer;line-height:1">✕</button>
    <div style="display:flex;align-items:flex-start;gap:11px">
      <span style="font-size:22px;flex-shrink:0">📥</span>
      <div style="font-size:13px;line-height:1.75;color:var(--t2)">
        <b style="color:var(--teal)">תזכורת: הפקדה לתיק ההשקעות</b><br>
        רשמת ${when?`(${when}) `:''}שאתה מעביר <b style="color:var(--white)">${fmt(t.amountILS)}</b> מהחיסכון שלך לתיק ההשקעות בשוק ההון.<br>
        זו תזכורת <b>להפקיד את הכסף בפועל</b> — היא תיעלם אוטומטית ברגע שתעדכן כאן את שווי ההשקעות אחרי ההפקדה.
      </div>
    </div>
  </div>`;
}
function addPortItem(pi){
  if(!D.portfolios[pi])return;
  D.portfolios[pi].items.push({name:'',category:'מניות חו"ל',value:'',targetPct:''});
  D.portfolio=D.portfolios.flatMap(p=>p.items||[]);
  renderPortfolio();markDirty();
}
function delPortItem(pi,ii){
  if(!D.portfolios[pi])return;
  D.portfolios[pi].items.splice(ii,1);
  if(!D.portfolios[pi].items.length)D.portfolios[pi].items=[{name:'',category:'מניות חו"ל',value:'',targetPct:''}];
  D.portfolio=D.portfolios.flatMap(p=>p.items||[]);
  renderPortfolio();markDirty();
}
function addPortfolio(){
  if(!D.portfolios)D.portfolios=[];
  D.portfolios.push({id:Date.now(),brokerName:'',items:[{name:'',category:'מניות חו"ל',value:'',targetPct:''}]});
  D.portfolio=D.portfolios.flatMap(p=>p.items||[]);
  renderPortfolio();markDirty();
}
function delPortfolio(pi){
  if(!confirm('למחוק תיק זה וכל ניירות הערך שבו?'))return;
  D.portfolios.splice(pi,1);
  if(!D.portfolios.length)D.portfolios=[{id:Date.now(),brokerName:'',items:[]}];
  D.portfolio=D.portfolios.flatMap(p=>p.items||[]);
  _collapsedPorts.clear(); // indices shifted — reset collapse state
  renderPortfolio();markDirty();
}
// Legacy stubs for backward compat
function portUpdate(el){}
function addPortfolioRow(){addPortItem(0);}
function delPortRow(i){delPortItem(0,i);}
let _selectedPortIdx=0;
function renderPortfolioSelector(){
  const el=document.getElementById('portfolio-selector');
  if(!el)return;
  const ports=D.portfolios||[];
  if(ports.length<=1){el.innerHTML='';return;}
  if(_selectedPortIdx>=ports.length)_selectedPortIdx=0;
  el.innerHTML=`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:4px">
    <span style="font-size:12px;color:var(--t3);align-self:center;margin-left:4px">תצוגה:</span>
    ${ports.map((p,i)=>`<button onclick="selectPortfolio(${i})"
      style="padding:6px 14px;border-radius:20px;border:1.5px solid ${i===_selectedPortIdx?'var(--teal)':'var(--border)'};
      background:${i===_selectedPortIdx?'rgba(66,235,214,.12)':'transparent'};
      color:${i===_selectedPortIdx?'var(--teal)':'var(--t2)'};
      font-family:var(--font);font-size:13px;font-weight:${i===_selectedPortIdx?'700':'400'};cursor:pointer">
      ${esc(p.brokerName||'תיק '+(i+1))}
    </button>`).join('')}
    <button onclick="selectPortfolio(-1)"
      style="padding:6px 14px;border-radius:20px;border:1.5px solid ${_selectedPortIdx===-1?'var(--teal)':'var(--border)'};
      background:${_selectedPortIdx===-1?'rgba(66,235,214,.12)':'transparent'};
      color:${_selectedPortIdx===-1?'var(--teal)':'var(--t2)'};
      font-family:var(--font);font-size:13px;cursor:pointer">כל התיקים</button>
  </div>`;
}
function selectPortfolio(idx){_selectedPortIdx=idx;renderPortfolioSelector();updatePortStats();}
function updatePortStats(){
  renderPortfolioSelector();
  const ports=D.portfolios||[];
  const allItems=ports.flatMap(p=>p.items||[]);
  // Use selected portfolio or all
  const viewItems=(_selectedPortIdx>=0&&ports[_selectedPortIdx])
    ?ports[_selectedPortIdx].items||[]
    :allItems;
  const total=viewItems.reduce((s,it)=>s+portItemILS(it),0);
  const cats=new Set(viewItems.filter(p=>p.value).map(p=>p.category));
  const el_total=document.getElementById('port-total');
  const el_count=document.getElementById('port-count');
  const el_cats=document.getElementById('port-cats');
  if(el_total)el_total.textContent=fmt(total);
  if(el_count)el_count.textContent=viewItems.filter(p=>p.value).length;
  if(el_cats)el_cats.textContent=cats.size;
  renderPortfolioCharts(viewItems);
  renderPortfolioGoalCard(); // keep the goals-tab portfolio card in sync
}
let chPort=null;
function renderPortfolioCharts(viewItems){
  const items=(viewItems||(D.portfolios||[]).flatMap(p=>p.items||[])).filter(p=>p.name&&parseFloat(p.value));
  if(chPort)chPort.destroy();
  const ctx=document.getElementById('ch-port');if(!ctx)return;
  const catMap={};
  items.forEach(p=>{catMap[p.category]=(catMap[p.category]||0)+portItemILS(p);});
  const labels=Object.keys(catMap),vals=Object.values(catMap);
  chPort=new Chart(ctx.getContext('2d'),{
    type:'doughnut',
    data:{labels:labels.length?labels:['אין נתונים'],datasets:[{data:vals.length?vals:[1],
      backgroundColor:vals.length?COLS:['#1e2d45'],borderWidth:0,hoverOffset:8}]},
    options:{plugins:{legend:{position:'right',labels:{color:'#94a3b8',font:{family:'Heebo',size:12},boxWidth:12,padding:10}}},
      cutout:'65%',maintainAspectRatio:false}
  });
}

// ══ SNAPSHOTS ══
function calcCurrent(){
  // Collect all DOM values first
  collectAll();
  const monthlyEl=document.getElementById('monthly');
  if(monthlyEl)D.monthly=monthlyEl.value;
  const monthly=parseFloat(D.monthly)||0;
  const penTotal=(D.pension||[]).reduce((s,p)=>s+(parseFloat(p.amount)||0),0);
  const goalsSaved=(D.goals||[]).filter(g=>!g.done).reduce((s,g)=>s+(parseFloat(g.saved)||0),0);
  const goalsNeeded=(D.goals||[]).filter(g=>!g.done).reduce((s,g)=>s+(parseFloat(g.needed)||0),0);
  const latestCol=getLatestNWCol();
  const nw=sumSec('assets',latestCol)+sumSec('investments',latestCol)+sumSec('savings',latestCol)-sumSec('debts',latestCol);
  const debts=sumSec('debts',latestCol);
  return {monthly,penTotal,goalsSaved,goalsNeeded,netWorth:nw,debts,
    locations:JSON.parse(JSON.stringify(D.locations||[])),
    goals:JSON.parse(JSON.stringify(D.goals||[]))};
}
function openSnapModal(){
  const cur=calcCurrent(),prev=D.snapshots?.length?D.snapshots[D.snapshots.length-1]:null;
  const rows=[
    {label:'שווי נטו',val:cur.netWorth,prev:prev?.netWorth},
    {label:'חיסכון חודשי',val:cur.monthly,prev:prev?.monthly},
    {label:'פנסיה וחסכונות',val:cur.penTotal,prev:prev?.penTotal},
    {label:'חסכון למטרות',val:cur.goalsSaved,prev:prev?.goalsSaved},
  ];
  document.getElementById('snap-preview').innerHTML=rows.map(r=>{
    const d=prev!=null?r.val-(r.prev||0):null;
    return `<div class="snap-row"><span class="sr-label">${r.label}</span><span class="sr-val">${fmt(r.val)}</span>${d!=null?deltaBadge(d):'<span style="font-size:11px;color:var(--t3)">ראשון</span>'}</div>`;
  }).join('');
  document.getElementById('snap-modal').style.display='flex';
}
function closeModal(){document.getElementById('snap-modal').style.display='none';}
async function confirmSnap(){
  const cur=calcCurrent(),now=new Date();
  D.snapshots.push({date:now.toISOString(),label:`${now.getMonth()+1}/${now.getFullYear()}`,...cur});
  await saveDataFS(CU,D);closeModal();renderDash();showToast('תמונת מצב נשמרה ☁️ ✓');
}
let delSnapIdx=null;
function openHistModal(i){
  delSnapIdx=i;
  const s=D.snapshots[i],prev=i>0?D.snapshots[i-1]:null;
  document.getElementById('hm-title').textContent='📸 '+s.label+' — '+fmtDate(s.date);
  const rows=[
    {label:'שווי נטו',val:s.netWorth,prev:prev?.netWorth},
    {label:'חיסכון חודשי',val:s.monthly,prev:prev?.monthly},
    {label:'פנסיה',val:s.penTotal,prev:prev?.penTotal},
    {label:'חסכון למטרות',val:s.goalsSaved,prev:prev?.goalsSaved},
  ];
  document.getElementById('hm-body').innerHTML=rows.map(r=>{
    const d=prev!=null?r.val-(r.prev||0):null;
    return `<div class="snap-row"><span class="sr-label">${r.label}</span><span class="sr-val">${fmt(r.val)}</span>${d!=null?deltaBadge(d):'<span style="font-size:11px;color:var(--t3)">ראשון</span>'}</div>`;
  }).join('');
  document.getElementById('hist-modal').style.display='flex';
}
function closeHistModal(){document.getElementById('hist-modal').style.display='none';delSnapIdx=null;}
async function deleteSnap(){
  if(delSnapIdx==null)return;
  D.snapshots.splice(delSnapIdx,1);
  await saveDataFS(CU,D);closeHistModal();renderHistory();renderDash();
}
function renderHistory(){
  const snaps=D.snapshots||[];
  const el=document.getElementById('history-list'),empty=document.getElementById('history-empty');
  if(!snaps.length){el.innerHTML='';empty.style.display='block';renderHistoryChart(null);return;}
  empty.style.display='none';el.innerHTML='';
  renderHistoryChart(snaps);
  [...snaps].reverse().forEach((s,ri)=>{
    const i=snaps.length-1-ri,prev=i>0?snaps[i-1]:null;
    const nwD=prev!=null?s.netWorth-(prev.netWorth||0):null;
    const row=document.createElement('div');row.className='hist-item';
    row.innerHTML=`
      <div><div class="hi-date">${s.label} · ${fmtDate(s.date)}</div><div class="hi-nw ${s.netWorth>=0?'vt':'vr'}">${fmt(s.netWorth)}</div></div>
      <div class="hi-deltas">${nwD!=null?`<div><div style="font-size:10px;color:var(--t3);margin-bottom:3px">שווי נטו</div>${deltaBadge(nwD)}</div>`:'<span style="font-size:11px;color:var(--t3)">ראשון</span>'}</div>
      <div style="display:flex;gap:6px">
        <button class="btnhist" onclick="openHistModal(${i})">פירוט →</button>
        <button class="btnhist" style="color:var(--amber);border-color:rgba(245,158,11,.3)" onclick="restoreSnap(${i})" title="שחזר מצב זה">↩ שחזר</button>
        <button class="btnhist" style="color:var(--red);border-color:rgba(239,68,68,.3)" onclick="deleteSnapDirect(${i})">🗑</button>
      </div>`;
    el.appendChild(row);
  });
}

