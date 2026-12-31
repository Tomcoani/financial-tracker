const _locExpanded={};
let _dragLocIdx=null;
function renderLocsAutoSummary(){
  const el=document.getElementById('locs-auto-summary');
  if(!el)return;
  const whereMap={};

  (D.goals||[]).filter(g=>!g.done).forEach(g=>{
    const goalCur=g.savedCurrency||'ILS';
    const locs=(g.goalLocs&&g.goalLocs.length)?g.goalLocs
      :(g.where&&g.saved?[{where:g.where,amount:g.saved}]:[]);
    locs.forEach(loc=>{
      const key=(loc.where||'').trim();if(!key)return;
      const amt=parseFloat(loc.amount)||0;if(!amt)return;
      const locILS=toILS(amt,goalCur);
      if(!whereMap[key])whereMap[key]={totalILS:0,currency:goalCur,curCount:{},goals:[]};
      whereMap[key].curCount[goalCur]=(whereMap[key].curCount[goalCur]||0)+1;
      whereMap[key].totalILS+=locILS;
      if(g.name)whereMap[key].goals.push({name:g.name,saved:amt,savedCur:goalCur});
    });
  });
  // Set dominant goal currency per group
  Object.values(whereMap).forEach(d=>{
    d.currency=Object.entries(d.curCount).sort((a,b)=>b[1]-a[1])[0][0];
  });
  if(!Object.keys(whereMap).length){el.innerHTML='';return;}
  const keys=Object.keys(whereMap);
  let html=`<div style="font-size:11px;color:var(--teal);margin-bottom:8px;font-weight:600">🔄 מחושב אוטומטית מהמטרות הפעילות שלך:</div>`;
  html+=`<div style="background:var(--s2);border:1px solid var(--border);border-radius:10px;overflow:hidden;margin-bottom:10px">`;
  keys.forEach((where,idx)=>{
    const data=whereMap[where];
    const groupCur=data.currency;
    const displayTotal=fromILS(data.totalILS,groupCur);
    const isExp=!!_locExpanded[where];
    const hasMore=idx<keys.length-1||isExp;
    html+=`<div onclick="toggleLocRow('${where.replace(/'/g,"\\'")}')" style="display:flex;justify-content:space-between;align-items:center;
      min-height:44px;padding:10px 14px;${hasMore?'border-bottom:1px solid var(--border)':''}font-size:13px;cursor:pointer;user-select:none">
      <span style="color:var(--t2);display:flex;align-items:center;gap:6px">
        ${esc(where)} <span style="font-size:10px;color:var(--t3)">${isExp?'▲':'▼'}</span>
      </span>
      <span style="color:var(--teal);font-weight:700">${fmtCur(displayTotal,groupCur)}</span>
    </div>`;
    if(isExp){
      data.goals.forEach((gl,gi)=>{
        const isLastSub=gi===data.goals.length-1&&idx===keys.length-1;
        html+=`<div style="display:flex;justify-content:space-between;align-items:center;min-height:36px;padding:6px 22px;
          ${!isLastSub?'border-bottom:1px solid var(--border)':''}background:rgba(0,0,0,.12)">
          <span style="font-size:12px;color:var(--t3)">↳ ${esc(gl.name)}</span>
          <span style="font-size:12px;color:var(--teal);font-weight:600">${fmtCur(gl.saved,gl.savedCur)}</span>
        </div>`;
      });
    }
  });
  html+=`</div>`;
  el.innerHTML=html;
}
function toggleLocRow(where){_locExpanded[where]=!_locExpanded[where];renderLocsAutoSummary();}

// ══ HISTORY RESTORE + DELETE ══
async function restoreSnap(i){
  if(!confirm('שחזר את המצב מתמונת מצב זו?\n\nהמצב הנוכחי יישמר כתמונת מצב לפני השחזור.'))return;
  const snap=D.snapshots[i];
  if(!snap)return;
  const cur=calcCurrent(),now=new Date();
  D.snapshots.push({date:now.toISOString(),label:'לפני שחזור ('+snap.label+')',...cur});
  D.monthly=String(snap.monthly||'');
  if(snap.goals)D.goals=JSON.parse(JSON.stringify(snap.goals));
  if(snap.locations)D.locations=JSON.parse(JSON.stringify(snap.locations));
  await saveDataFS(CU,D);
  renderAll();showToast('המצב שוחזר ✓');
}
async function deleteSnapDirect(i){
  if(!confirm('למחוק תמונת מצב זו לצמיתות?'))return;
  D.snapshots.splice(i,1);
  await saveDataFS(CU,D);
  renderHistory();renderDash();showToast('נמחק ✓');
}

// ══ RESET ══
function confirmReset(){document.getElementById('reset-modal').style.display='flex';}
async function doReset(){
  const fresh=defData();
  D=fresh;
  await saveDataFS(CU,D);
  document.getElementById('reset-modal').style.display='none';
  renderAll();
  showToast('הנתונים אופסו ✓');
}

// ══ DASHBOARD INSIGHTS ══
function renderDashInsights(nwTotal,nwAssets,nwInvest,nwSavings,nwDebts,latestCol,prevSnap){
  const el=document.getElementById('dash-insights');
  if(!el)return;

  // Find last 2 non-future periods with actual data for trend
  const cnt=D.nwPeriodsCount||D.nwPeriods.length||6;
  const periodsWithData=[];
  for(let c=cnt-1;c>=0&&periodsWithData.length<2;c--){
    if(D.nwPeriods[c]&&!isFuturePeriod(D.nwPeriods[c])){
      const tot=sumSec('assets',c)+sumSec('investments',c)+sumSec('savings',c)-sumSec('debts',c);
      if(tot!==0)periodsWithData.push({c,label:D.nwPeriods[c],nw:tot});
    }
  }

  if(nwTotal===0&&periodsWithData.length===0){el.style.display='none';return;}
  el.style.display='block';

  const latestLabel=periodsWithData[0]?.label||'';
  const prevNW=periodsWithData.length>=2?periodsWithData[1].nw:null;
  const nwChange=prevNW!==null?nwTotal-prevNW:null;
  const lines=[];

  // 1. Net worth trend between NW periods
  if(nwChange!==null){
    const abs=Math.abs(nwChange);
    if(nwChange>0)
      lines.push({icon:'📈',color:'var(--teal)',text:`שווי הנטו <strong>עלה ב-${fmt(abs)}</strong> מהתקופה הקודמת (${periodsWithData[1].label}) — כיוון מצוין!`});
    else if(nwChange<0)
      lines.push({icon:'📉',color:'var(--red)',text:`שווי הנטו <strong>ירד ב-${fmt(abs)}</strong> מהתקופה הקודמת (${periodsWithData[1].label}) — ${g('שים','שימי')} לב לשינויים.`});
    else
      lines.push({icon:'→',color:'var(--t2)',text:`שווי הנטו <strong>יציב</strong> — אין שינוי מהתקופה הקודמת.`});
  }else if(nwTotal>0){
    lines.push({icon:'📊',color:'var(--t2)',text:`שווי נטו נוכחי: <strong>${fmt(nwTotal)}</strong> — המשך לעדכן תקופות כדי לראות מגמות.`});
  }

  // 2. Snapshot comparison
  if(prevSnap){
    const snapChange=nwTotal-prevSnap.netWorth;
    if(Math.abs(snapChange)>100){
      const sign=snapChange>=0?'+':'';
      lines.push({icon:'💾',color:snapChange>=0?'var(--teal)':'var(--red)',
        text:`מאז תמונת המצב האחרונה (${fmtDate(prevSnap.date)}): <strong>${sign}${fmt(snapChange)}</strong>`});
    }
  }

  // 3. Asset mix insight
  const totalAssets=nwAssets+nwInvest+nwSavings;
  if(totalAssets>0){
    const liquidPct=Math.round((nwInvest+nwSavings)/totalAssets*100);
    if(liquidPct>=60)
      lines.push({icon:'💧',color:'var(--blue)',text:`נכסים נזילים: <strong>${liquidPct}%</strong> מסך הנכסים — גמישות פיננסית טובה.`});
    else if(nwAssets>0)
      lines.push({icon:'🏠',color:'var(--t2)',text:`רוב הנכסים (<strong>${100-liquidPct}%</strong>) אינם נזילים — ${g('בדוק','בדקי')} איזון.`});
  }

  // 4. Debt ratio
  if(nwDebts>0&&totalAssets>0){
    const debtRatio=Math.round(nwDebts/totalAssets*100);
    if(debtRatio>40)
      lines.push({icon:'⚠️',color:'var(--amber)',text:`יחס חוב לנכסים: <strong>${debtRatio}%</strong> — ${g('שקול','שקלי')} פירעון מוקדם.`});
    else
      lines.push({icon:'✅',color:'var(--teal)',text:`יחס חוב לנכסים סביר: <strong>${debtRatio}%</strong>.`});
  }

  // 5. Goals near completion
  const nearGoals=(D.goals||[]).filter(g=>{
    if(g.done)return false;
    const sv=parseFloat(g.saved)||0,nd=parseFloat(g.needed)||0;
    return nd>0&&sv/nd>=0.8;
  });
  if(nearGoals.length>0){
    const names=nearGoals.map(g=>g.name).join(', ');
    lines.push({icon:'🎯',color:'var(--green)',text:`${nearGoals.length>1?nearGoals.length+' מטרות קרובות להשגה':'המטרה "'+names+'" קרובה להשגה'} (80%+ מהיעד)!`});
  }

  if(lines.length===0){el.style.display='none';return;}

  el.innerHTML=`
    <div class="ch" style="margin-bottom:12px"><span class="dot" style="background:var(--amber)"></span>💡 תובנות${latestLabel?' — '+latestLabel:''}</div>
    <div style="display:flex;flex-direction:column;gap:8px">
      ${lines.map(l=>`
        <div style="display:flex;align-items:flex-start;gap:10px;padding:9px 13px;background:var(--s2);border-radius:9px;border-right:3px solid ${l.color};text-align:right;direction:rtl">
          <span style="font-size:15px;flex-shrink:0">${l.icon}</span>
          <span style="font-size:13px;color:var(--t2);line-height:1.6">${l.text}</span>
        </div>`).join('')}
    </div>`;
  if(window.lucide)lucide.createIcons();
}

// ══ ANALYSIS ══
function renderAnalysis(snaps){
  const card=document.getElementById('dash-analysis');
  const content=document.getElementById('analysis-content');
  if(!snaps||snaps.length<2){card.style.display='none';return;}
  card.style.display='block';

  const latest=snaps[snaps.length-1];
  const prev=snaps[snaps.length-2];
  const first=snaps[0];

  const nwChange=latest.netWorth-(prev.netWorth||0);
  const nwTotalChange=latest.netWorth-(first.netWorth||0);
  const savingsChange=latest.monthly-(prev.monthly||0);
  const penChange=latest.penTotal-(prev.penTotal||0);
  const goalsChange=latest.goalsSaved-(prev.goalsSaved||0);

  function insight(label,val,positive,unit=''){
    const good=positive?val>0:val<0;
    const neutral=val===0;
    const color=neutral?'var(--t2)':good?'var(--teal)':'var(--red)';
    const icon=neutral?'→':good?'↑':'↓';
    const formatted=unit==='%'?(Math.abs(val).toFixed(1)+'%'):fmt(Math.abs(val));
    return `<div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid var(--border);font-size:13px">
      <span style="color:var(--t2)">${label}</span>
      <span style="color:${color};font-weight:700">${icon} ${formatted}</span>
    </div>`;
  }

  // Goal completion rate
  const totalGoals=(latest.goals||[]).length;
  const doneGoals=(latest.goals||[]).filter(g=>g.done).length;
  const goalPct=totalGoals>0?Math.round(doneGoals/totalGoals*100):0;

  // Trend over all snapshots
  const nwTrend=snaps.length>=3?snaps.slice(-3).every((s,i,a)=>i===0||s.netWorth>=a[i-1].netWorth):null;

  let trendMsg='';
  if(snaps.length>=3){
    trendMsg=`<div style="margin-top:14px;padding:12px 16px;border-radius:10px;font-size:13px;text-align:right;line-height:1.7;${nwTrend?'background:rgba(66,235,214,.08);border:1px solid var(--teal-border);color:var(--teal)':'background:rgba(245,158,11,.08);border:1px solid rgba(245,158,11,.25);color:#fcd34d'}">
      ${nwTrend
        ? `📈 מגמה חיובית! שווי הנטו שלך עלה ב-${snaps.length-1} תקופות רצופות. סה"כ גדלת ב-${fmt(nwTotalChange)} מאז התחלת.`
        : `📊 שווי הנטו לא ממשיך לעלות בעקביות. ${g('בדוק','בדקי')} מה השתנה ואיפה אפשר לשפר.`
      }
    </div>`;
  }

  content.innerHTML=`
    <div style="font-size:11px;color:var(--t3);margin-bottom:10px;text-align:right">בהשוואה לתמונת המצב הקודמת (${fmtDate(prev.date)})</div>
    ${insight('שווי נטו',nwChange,true)}
    ${insight('חיסכון חודשי',savingsChange,true)}
    ${insight('פנסיה וחסכונות',penChange,true)}
    ${insight('חסכון למטרות',goalsChange,true)}
    ${trendMsg}
    <div style="margin-top:14px;display:flex;gap:12px;flex-wrap:wrap">
      <div style="background:var(--s2);border:1px solid var(--border);border-radius:10px;padding:12px 16px;flex:1;text-align:right">
        <div style="font-size:10px;color:var(--t3);margin-bottom:5px;font-weight:700;text-transform:uppercase">מטרות שהושלמו</div>
        <div style="font-size:20px;font-weight:800;color:var(--green)">${doneGoals} / ${totalGoals}</div>
      </div>
      <div style="background:var(--s2);border:1px solid var(--border);border-radius:10px;padding:12px 16px;flex:1;text-align:right">
        <div style="font-size:10px;color:var(--t3);margin-bottom:5px;font-weight:700;text-transform:uppercase">גדילה מתחילת המעקב</div>
        <div style="font-size:20px;font-weight:800;color:${nwTotalChange>=0?'var(--teal)':'var(--red)'}">${fmt(nwTotalChange)}</div>
      </div>
      <div style="background:var(--s2);border:1px solid var(--border);border-radius:10px;padding:12px 16px;flex:1;text-align:right">
        <div style="font-size:10px;color:var(--t3);margin-bottom:5px;font-weight:700;text-transform:uppercase">מספר תמונות מצב</div>
        <div style="font-size:20px;font-weight:800;color:var(--teal)">${snaps.length}</div>
      </div>
    </div>`;
}


// sumSec replaced by currency-aware version above
// Global display currency (a preference; defaults to ILS so existing users see
// no change). fmt() always receives an ILS-denominated value and converts it
// for display — stored amounts are never rewritten.
function dispCur(){
  let c=(typeof D==='object'&&D&&D.settings&&D.settings.displayCurrency)||'ILS';
  // Guard: never display in a currency that has no exchange rate
  if(c!=='ILS'&&!(D.exchangeRates&&D.exchangeRates[c]))c='ILS';
  return c;
}
function fmt(n){
  const cur=dispCur(),sym=getCurrSymbol(cur);
  if(n===null||n===undefined||isNaN(n))return sym+'0';
  const val=cur==='ILS'?n:fromILS(n,cur);
  const a=Math.abs(Math.round(val));
  const s=sym+a.toLocaleString('he-IL');
  return val<0?'('+s+')':s;
}
// ══ PAGE HELP (light per-page guide) ══
const PAGE_HELP={
  dash:{title:'🏠 עמוד הבית',html:`
    <p>זו <strong>תמונת המצב הכללית</strong> שלכם — סיכום של כל המערכת במקום אחד.</p>
    <ul style="margin:8px 12px 0;padding:0;list-style:none">
      <li>📊 <strong>האריחים למעלה</strong> — שווי נטו, נכסים, פנסיה והשקעות נזילות, כל אחד עם תאריך העדכון האחרון שלו.</li>
      <li>💱 <strong>מטבע תצוגה</strong> — אפשר לבחור מטבע והכל יוצג בו (הנתונים עצמם נשמרים כפי שהם).</li>
      <li>💡 בתחתית — קריאה למשוב אם מצאתם תקלה או רעיון.</li>
    </ul>
    <p style="margin-top:8px;color:var(--t3);font-size:12px">הכי טוב למלא קודם את שאר הטאבים, ואז לחזור לכאן ולראות את התמונה המלאה.</p>`},
  budget:{title:'💵 התנהלות חודשית',html:`
    <p>כאן רושמים <strong>פעם בחודש</strong> את ההכנסות וההוצאות — כדי לראות כמה באמת נשאר בסוף החודש.</p>
    <ul style="margin:8px 12px 0;padding:0;list-style:none">
      <li>💰 <strong>הכנסות</strong> — כל הכסף שנכנס (משכורות, עסק, קצבאות).</li>
      <li>🏠 <strong>צרכים</strong> — הוצאות חובה: דיור, חשבונות, אוכל, תחבורה.</li>
      <li>🎉 <strong>כיף</strong> — מותרות שאפשר לוותר עליהן: בילויים, קניות, חופשות.</li>
      <li>💼 <strong>עצמאים</strong> — סמנו "עצמאי" למעלה, בחרו סוג עוסק, ויופיע חלק "עסק" לתשלומי מע"מ, ביטוח לאומי ומס הכנסה (משולב עם הבית או בתזרים נפרד).</li>
      <li>📅 אפשר <strong>לעבור בין חודשים</strong> למעלה, ולהעתיק סכומים מהחודש הקודם בלחיצה.</li>
    </ul>
    <p style="margin-top:8px">למעלה תראו כמה נשאר, שיעור החיסכון, וגרף התקדמות אחרי כמה חודשים.</p>`},
  goals:{title:'🎯 מטרות',html:`
    <p>המקום להגדיר את <strong>המטרות הכלכליות</strong> שלכם ולעקוב אחרי ההתקדמות.</p>
    <ul style="margin:8px 12px 0;padding:0;list-style:none">
      <li>💰 <strong>"כמה חסכתי החודש"</strong> (למעלה) — כמה כסף פנוי נשאר להשקעה החודש.</li>
      <li>🎯 <strong>לכל מטרה</strong>: שם, כמה כסף צריך למטרה סה"כ, כמה כבר נחסך, ו<strong>מאיזו השקעה הכסף נלקח</strong> (איפה הכסף מופקד כרגע).</li>
      <li>⏱️ בחרו לכל מטרה <strong>טווח זמן</strong> — והן יסתדרו אוטומטית לפי דחיפות.</li>
      <li>🤝 בתחתית ("דברים שעשיתם בפגישה עם תום") — רשימת הנכסים ותוכנית להעברת הכסף למטרות ולתיק.</li>
    </ul>`},
  pension:{title:'🏦 פנסיה וקרן השתלמות',html:`
    <p>מזינים כאן את <strong>מוצרי הפנסיה וקרן ההשתלמות</strong> שלכם.</p>
    <ul style="margin:8px 12px 0;padding:0;list-style:none">
      <li>לכל מוצר: <strong>כמה כסף</strong> יש בו, <strong>בית ההשקעות</strong>, ו<strong>דמי הניהול</strong> (מהפקדה ומצבירה).</li>
      <li>🚦 המערכת <strong>מסמנת בצבע</strong> אם דמי הניהול גבוהים מהמומלץ — שווה לבדוק.</li>
      <li>אפשר להוסיף כמה מוצרים (גם של בן/בת זוג) ואת מסלולי ההשקעה בכל אחד.</li>
    </ul>
    <p style="margin-top:8px;color:var(--t3);font-size:12px">את היתרות אפשר למצוא באזור האישי של בית ההשקעות או במסלקה הפנסיונית.</p>`},
  portfolio:{title:'📈 תיק השקעות',html:`
    <p>ניהול <strong>ניירות הערך</strong> שבתיק ההשקעות שלכם.</p>
    <ul style="margin:8px 12px 0;padding:0;list-style:none">
      <li>לכל נייר: <strong>שם, קטגוריה, שווי נוכחי</strong>, ו<strong>אחוז יעד</strong> מהתיק.</li>
      <li>📊 המערכת מציגה <strong>פיזור</strong> התיק ו<strong>המלצת איזון</strong> אם הוא סטה מהיעד.</li>
      <li>אפשר לקבץ כל תיק לשורה אחת (▾) ולנהל כמה תיקים בנפרד.</li>
    </ul>`},
  nw:{title:'📊 שווי נטו',html:`
    <p>הטבלה שמראה את <strong>השווי הנקי</strong> שלכם (נכסים פחות חובות) <strong>לאורך זמן</strong>.</p>
    <ul style="margin:8px 12px 0;padding:0;list-style:none">
      <li>כל <strong>עמודה = תקופה</strong>. מזינים את התאריך הראשון והשאר ממשיך אוטומטית.</li>
      <li>ממלאים <strong>נכסים</strong> (דירה, רכב, עו"ש), <strong>השקעות</strong>, <strong>חסכונות</strong> ו<strong>חובות</strong>.</li>
      <li>🔵 ערכים שסומנו ב-"?" נלקחו אוטומטית ממקום אחר (פנסיה/תיק) — אפשר לתקן ידנית.</li>
      <li>המספרים מוצגים במרכז, וכל תקופה מחושבת רק לפי מה שהוזן בה.</li>
    </ul>`}
};
function ensurePageHelpBtn(id){
  if(!PAGE_HELP[id])return;
  const panel=document.getElementById('p-'+id);
  if(!panel||panel.querySelector(':scope > .page-help-btn'))return;
  const btn=document.createElement('button');
  btn.type='button';btn.className='page-help-btn';
  btn.innerHTML='💡 הסבר עמוד';
  btn.onclick=()=>showPageHelp(id);
  panel.insertBefore(btn,panel.firstChild);
}
function showPageHelp(id){
  // with the help center on (help-center.js): the page guide opens there, with the page's articles
  if(typeof hcOn==='function'&&hcOn()){hcOpen('page');return;}
  const help=PAGE_HELP[id]||PAGE_HELP[_lastTab];
  if(!help)return;
  document.getElementById('page-help-title').innerHTML=help.title;
  document.getElementById('page-help-body').innerHTML=help.html;
  document.getElementById('page-help-modal').style.display='flex';
}
function closePageHelp(){document.getElementById('page-help-modal').style.display='none';}

// ══ "מה חדש" — one-time update notice ══
// ⬇⬇ בכל שחרור גרסה: שנו את id (למשל לתאריך החדש) ועדכנו את רשימת items ⬇⬇
const LATEST_UPDATE={
  id:'2026-08',
  intro:'היי! רציתי לעדכן שהוספנו כמה דברים חדשים למערכת 🙂',
  items:[
    '💱 בחירת מטבע תצוגה — אפשר להציג את כל המערכת בכל מטבע (עם שער חליפין שמעדכנים לפי היום)',
    '💡 כפתור "הסבר עמוד" בכל עמוד — הדרכה קצרה איך למלא אותו',
    '📄 עמוד "התנהלות חודשית" חדש — מעקב הכנסות והוצאות פשוט',
    '🔒 התנתקות אוטומטית אחרי 24 שעות ללא פעילות, לאבטחה',
    '🔎 טקסט גדול וברור יותר בכל המערכת'
  ]
};
// Show the notice once per account per update. New/onboarding users are marked
// caught-up silently so they never get an old changelog.
function maybeShowUpdate(){
  if(!LATEST_UPDATE||!LATEST_UPDATE.id||typeof D!=='object'||!D.settings)return;
  if((D.settings.lastSeenUpdate||'')===LATEST_UPDATE.id)return;
  const established=D.settings.displayName&&localStorage.getItem('tour_done_'+CU);
  if(!established){D.settings.lastSeenUpdate=LATEST_UPDATE.id;markDirty();return;}
  setTimeout(showUpdateModal,700);
}
function showUpdateModal(){
  const intro=document.getElementById('update-intro');
  if(intro&&LATEST_UPDATE.intro)intro.textContent=LATEST_UPDATE.intro;
  const ul=document.getElementById('update-items');
  if(ul)ul.innerHTML=(LATEST_UPDATE.items||[]).map(t=>`<li style="padding:5px 0;display:flex;gap:8px;align-items:flex-start"><span style="color:var(--teal)">✓</span><span>${esc(t)}</span></li>`).join('');
  const m=document.getElementById('update-modal');if(m)m.style.display='flex';
  // Mark seen immediately so it won't reappear even if they don't click close
  if(D.settings){D.settings.lastSeenUpdate=LATEST_UPDATE.id;markDirty();try{manualSave();}catch(e){}}
}
function closeUpdateModal(){const m=document.getElementById('update-modal');if(m)m.style.display='none';}

// ══ PER-PAGE "WHAT CHANGED HERE" NOTICE ══
// Shows a one-time popup the first time a client opens a page after it changed.
// To announce a change on a page: add/bump its entry below (bump `id` to a new
// value and edit `items`). Keys are the page ids used by goTo (dash, budget,
// goals, pension, portfolio, nw, history, notes, links, settings).
const PAGE_UPDATES={
  budget:{id:'2026-10-07',items:[
    '👤 חדש: סמנו למעלה אם אתם שכירים, עצמאיים או שניהם.',
    '💼 לעצמאים — בחירת סוג עוסק (פטור / זעיר / מורשה) וחלק "עסק" עם מע"מ, ביטוח לאומי ומס הכנסה.',
    '🔀 אפשר לבחור אם לנהל את כספי העסק יחד עם הבית או בתזרים נפרד.',
    '🧾 עוסק מורשה שמדווח מע"מ פעם בחודשיים — המערכת מזכירה כמה צפוי לצאת בחודש הבא.',
    '💡 הסבר ברור מתי לרשום הכנסה ברוטו ומתי נטו, כדי שמיסים לא ירדו פעמיים.'
  ]},
  portfolio:{id:'2026-09-20',items:[
    '💵 חדש: כתבו כמה כסף יש לכם להשקיע — והמערכת מחשבת כמה להפקיד בכל נייר לפי אחוז היעד.',
    '↕️ אפשר לקבץ / לפרוש את כל התיקים בלחיצה אחת.'
  ]},
  goals:{id:'2026-09-21',items:[
    '🗂️ המטרות מוצגות עכשיו כקוביות קומפקטיות (2 בשורה) — לחיצה על קובייה פותחת אותה לעריכה. הרבה פחות גלילה!',
    '💰 קוביה חדשה בראש העמוד שמראה כמה חסכתם החודש (לפי ההתנהלות החודשית).',
    '📈 כפתור "החודש אני מעביר כסף לתיק ההשקעות" שמסנכרן עם עמוד התיק.',
    '↕️ אפשר לקבץ את החלק של "כמה חסכתי החודש".'
  ]},
  nw:{id:'2026-09-20',items:[
    '📸 כפתור חדש: כרטיס "לפני / אחרי" של השינוי בשווי נטו — להורדה כתמונה, עם בחירת התקופות.'
  ]},
  pension:{id:'2026-09-20',items:[
    '📝 שינינו את הכיתוב כדי שיהיה ברור יותר: "באיזה מסלול הכסף שלך מושקע?".'
  ]}
};
function maybeShowPageUpdate(pageId){
  const upd=PAGE_UPDATES[pageId];
  if(!upd||!upd.id||typeof D!=='object'||!D||!D.settings)return;
  if(!D.settings.pageSeenUpdates)D.settings.pageSeenUpdates={};
  if((D.settings.pageSeenUpdates[pageId]||'')===upd.id)return;
  // Don't nag brand-new / onboarding users — mark caught-up silently.
  const established=D.settings.displayName&&localStorage.getItem('tour_done_'+CU);
  if(!established){D.settings.pageSeenUpdates[pageId]=upd.id;markDirty();return;}
  setTimeout(()=>{
    // Don't stack on top of another open popup — try again next time they visit.
    const openOther=[...document.querySelectorAll('.overlay')].some(o=>o.id!=='page-update-modal'&&getComputedStyle(o).display!=='none');
    if(openOther)return;
    showPageUpdate(pageId);
  },550);
}
function showPageUpdate(pageId){
  const upd=PAGE_UPDATES[pageId];if(!upd)return;
  const intro=document.getElementById('page-update-intro');
  const list=document.getElementById('page-update-items');
  const modal=document.getElementById('page-update-modal');
  if(!intro||!list||!modal)return;
  intro.textContent=upd.intro||'הנה מה ששינינו בעמוד הזה מאז הפעם האחרונה שהסתכלת:';
  list.innerHTML=(upd.items||[]).map(t=>`<li style="margin-bottom:7px">${esc(t)}</li>`).join('');
  modal.style.display='flex';
  // Mark as seen the moment it opens, so it never repeats.
  if(!D.settings.pageSeenUpdates)D.settings.pageSeenUpdates={};
  D.settings.pageSeenUpdates[pageId]=upd.id;
  markDirty();try{manualSave();}catch(e){}
}
function closePageUpdate(){const m=document.getElementById('page-update-modal');if(m)m.style.display='none';}

// ══ IN-APP "YOU HAVEN'T UPDATED IN A WHILE" REMINDER ══
// A gentle top banner shown when the account's data hasn't been saved for a
// while. This is the in-app half of the reminder; the email half (for people
// who aren't logging in at all) runs server-side — see functions/.
const STALE_REMINDER_DAYS=30;
function maybeShowStaleReminder(){
  if(typeof D!=='object'||!D||!D.lastSaved)return;            // brand-new account: nothing to nudge yet
  if(sessionStorage.getItem('stale_dismissed'))return;        // dismissed this session
  // Let the one-time "what's new" notice go first; the banner waits for next login.
  if(typeof LATEST_UPDATE==='object'&&LATEST_UPDATE&&D.settings&&(D.settings.lastSeenUpdate||'')!==LATEST_UPDATE.id)return;
  const days=Math.floor((Date.now()-new Date(D.lastSaved).getTime())/86400000);
  if(isNaN(days)||days<STALE_REMINDER_DAYS)return;
  showStaleBanner(days);
}
function showStaleBanner(days){
  let b=document.getElementById('stale-banner');
  if(!b){b=document.createElement('div');b.id='stale-banner';b.className='stale-banner';document.body.appendChild(b);}
  b.innerHTML='<span>⏰ עברו '+days+' ימים מאז שעדכנת את הנתונים — שווה להיכנס ולרענן כדי שהתמונה תישאר מדויקת.</span>'
    +'<button type="button" onclick="dismissStaleBanner()" aria-label="סגור">✕</button>';
  b.style.display='flex';
}
function dismissStaleBanner(){sessionStorage.setItem('stale_dismissed','1');const b=document.getElementById('stale-banner');if(b)b.style.display='none';}

// ══ MONTHLY UPDATE STREAK ══
// Rewards consistency: counts consecutive months in which the client saved a
// real change. recordUpdateMonth() is called from manualSave; the badge renders
// on the home page (see renderStreak).
function _ym(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');}
function _prevYm(key){let[y,m]=key.split('-').map(Number);m--;if(m<1){m=12;y--;}return y+'-'+String(m).padStart(2,'0');}
function recordUpdateMonth(){
  if(typeof D!=='object'||!D)return;
  if(!Array.isArray(D.updateMonths))D.updateMonths=[];
  const cur=_ym(new Date());
  if(!D.updateMonths.includes(cur))D.updateMonths.push(cur);
  const s=computeStreak();
  if(typeof D.bestStreak!=='number')D.bestStreak=0;
  if(s.count>D.bestStreak)D.bestStreak=s.count;
}
// Returns {count, active}: count = length of the consecutive-month run ending at
// this month (or last month, as grace); active = true if this month is included.
function computeStreak(){
  const set=new Set((D&&D.updateMonths)||[]);
  const cur=_ym(new Date());
  let anchor=null;
  if(set.has(cur))anchor=cur;
  else{const p=_prevYm(cur);if(set.has(p))anchor=p;}
  if(!anchor)return{count:0,active:false};
  let count=0,k=anchor;
  while(set.has(k)){count++;k=_prevYm(k);}
  return{count,active:set.has(cur)};
}
// Injects/updates the streak badge into a host element (id="streak-badge-host").
function renderStreak(){
  const host=document.getElementById('streak-badge-host');
  if(!host)return;
  const s=computeStreak();
  const best=(D&&D.bestStreak)||0;
  let html='';
  if(s.count>=2&&s.active){
    html='<div class="streak-badge on"><span class="flame">🔥</span><b>'+s.count+' חודשים ברצף!</b>'
      +(best>s.count?'<small>שיא: '+best+'</small>':'<small>שיא אישי 🏆</small>')+'</div>';
  }else if(s.count>=1&&s.active){
    html='<div class="streak-badge on"><span class="flame">🔥</span><b>התחלת רצף!</b><small>חזרה לעדכן בחודש הבא תשמור עליו</small></div>';
  }else if(s.count>=1&&!s.active){
    html='<div class="streak-badge warn"><span class="flame">⏳</span><b>אל תשבור את הרצף</b><small>עדכון החודש ישמור על רצף של '+s.count+' חודשים</small></div>';
  }else{
    html='<div class="streak-badge off"><span class="flame">🔥</span><b>התחל רצף חודשי</b><small>עדכן החודש כדי להתחיל</small></div>';
  }
  host.innerHTML=html;
}
function esc(s){return(s||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');}

// ══ RICH-TEXT NOTES (הערות חופשיות) ══
// Whitelist-sanitize the notes HTML: keep only basic formatting tags, drop all
// attributes and any dangerous elements. Runs on save and on every render, so
// nothing unsafe is ever stored or shown (paste is also forced to plain text).
const NOTES_ALLOWED={B:1,STRONG:1,I:1,EM:1,U:1,UL:1,OL:1,LI:1,BR:1,DIV:1,P:1,SPAN:1};
function sanitizeNotesHtml(html){
  if(!html)return '';
  const tmp=document.createElement('div');
  tmp.innerHTML=html;
  tmp.querySelectorAll('script,style,iframe,object,embed,link,meta,img,svg').forEach(n=>n.remove());
  tmp.querySelectorAll('*').forEach(el=>{while(el.attributes.length)el.removeAttribute(el.attributes[0].name);});
  let changed=true;
  while(changed){
    changed=false;
    tmp.querySelectorAll('*').forEach(el=>{
      if(!NOTES_ALLOWED[el.tagName]){
        const p=el.parentNode;while(el.firstChild)p.insertBefore(el.firstChild,el);p.removeChild(el);changed=true;
      }
    });
  }
  return tmp.innerHTML;
}
// Load D.gnotes into the editor: old plain-text notes → escaped with line breaks;
// already-formatted notes → sanitized HTML.
function loadNotesEditor(){
  const ge=document.getElementById('gnotes-editor');
  if(!ge)return;
  const v=D&&D.gnotes||'';
  ge.innerHTML=/<[a-z][\s\S]*>/i.test(v)?sanitizeNotesHtml(v):esc(v).replace(/\n/g,'<br>');
}
function notesInput(){
  const ge=document.getElementById('gnotes-editor');
  if(!ge)return;
  D.gnotes=ge.innerHTML; // toolbar-only + plain-text paste → safe; sanitized again on save
  markDirty();
}
function notesExec(cmd){
  try{document.execCommand('styleWithCSS',false,false);}catch(e){}
  document.execCommand(cmd,false,null);
  const ge=document.getElementById('gnotes-editor');
  if(ge){ge.focus();notesInput();}
}
// Tab like in Word: inside a list → a sub-point (• → ◦ → ▪), Shift+Tab → back out a level;
// outside a list → starts a bulleted list.
function notesKeydown(e){
  if(e.key!=='Tab')return;
  e.preventDefault();
  try{document.execCommand('styleWithCSS',false,false);}catch(err){}
  const sel=window.getSelection(),node=sel&&sel.anchorNode;
  const el=node&&(node.nodeType===1?node:node.parentElement);
  const inList=!!(el&&el.closest&&el.closest('#gnotes-editor li'));
  // remember where the cursor was — turning a plain line into a list can throw it to the line start
  const txtNode=node&&node.nodeType===3?node:null,off=sel?sel.anchorOffset:0,txt=txtNode?txtNode.textContent:null;
  if(e.shiftKey){if(inList)document.execCommand('outdent',false,null);}
  else document.execCommand(inList?'indent':'insertUnorderedList',false,null);
  if(!inList&&!e.shiftKey&&txt!=null){
    const li=[...document.querySelectorAll('#gnotes-editor li')].find(l=>l.textContent===txt);
    const tn=li&&[...li.childNodes].find(n=>n.nodeType===3);
    if(tn){const r=document.createRange();r.setStart(tn,Math.min(off,tn.length));r.collapse(true);sel.removeAllRanges();sel.addRange(r);}
  }
  notesInput();
}
// Force pasted content to plain text so no foreign markup enters the notes.
function notesPaste(e){
  e.preventDefault();
  const t=((e.clipboardData||window.clipboardData).getData('text/plain'))||'';
  document.execCommand('insertText',false,t);
}
function autoResize(el){el.style.height='auto';const h=el.scrollHeight;el.style.height=h>0?h+'px':'';}
function fmtDate(iso){try{return new Date(iso).toLocaleDateString('he-IL',{day:'numeric',month:'short',year:'numeric'})}catch{return iso;}}
function v(id){return document.getElementById(id).value.trim();}
function deltaBadge(d){
  if(!d)return '<span class="delta eq">ללא שינוי</span>';
  return `<span class="delta ${d>0?'up':'dn'}">${d>0?'↑':'↓'} ${d>0?'+':''}${fmt(d)}</span>`;
}
function showToast(msg){
  const t=document.getElementById('toast');t.textContent=msg;t.classList.add('show');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2200);
}
document.addEventListener('keydown',e=>{
  if(e.key!=='Enter'||CU)return;
  if(document.getElementById('lf').style.display!=='none')doLogin();else doReg();
});

// ── Number formatting: show formatted value in a sibling span ──
// Pure approach: input stays type=number, we show a <span> overlay when not focused
function attachNumFormat(el){
  if(el._numFormatAttached)return;
  el._numFormatAttached=true;
  // On blur: show formatted text
  el.addEventListener('blur',()=>{
    const raw=el.dataset.numRaw||el.value;
    const n=parseFloat(raw);
    if(raw!==''&&!isNaN(n)&&n!==0){
      el.dataset.numRaw=String(n);
      el.type='text';
      el.value=Math.round(n).toLocaleString('he-IL');
      el.style.color='var(--teal)';
      el.style.fontWeight='700';
    }
  });
  // On focus: show raw number for editing
  el.addEventListener('focus',()=>{
    const raw=el.dataset.numRaw||el.value.replace(/,/g,'');
    el.type='number';
    el.value=raw;
    el.style.color='';
    el.style.fontWeight='';
  });
  // On input: update raw storage
  el.addEventListener('input',()=>{
    el.dataset.numRaw=el.value;
  });
  // Initial display if has value
  if(el.value!==''&&el.value!=='0'){
    const n=parseFloat(el.value);
    if(!isNaN(n)&&n!==0&&document.activeElement!==el){
      el.dataset.numRaw=String(n);
      el.type='text';
      el.value=Math.round(n).toLocaleString('he-IL');
      el.style.color='var(--teal)';
      el.style.fontWeight='700';
    }
  }
}

function attachAllNumFormats(){
  document.querySelectorAll('input[type="number"]:not([data-no-fmt])').forEach(attachNumFormat);
}

// Auto-attach number formatting after renders
window.addEventListener('DOMContentLoaded',()=>{
  setTimeout(()=>{if(typeof lucide!=='undefined')lucide.createIcons();},300);
});
window.addEventListener('load',()=>setTimeout(()=>{
  document.querySelectorAll('input[type="number"]').forEach(attachNumFormat);
},300));

// Warn before leaving if dirty
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});

// ══ PWA SERVICE WORKER ══
if('serviceWorker' in navigator){
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('./sw.js').catch(()=>{});
  });
}

// ══ INSTALL AS AN APP (Tom, 2026-12-24, beta v=217, released to everyone v=218) ══
// On a phone, in the browser (not already opened from the home screen): a card at the top of the home page.
// Android with the browser's install offer → one "📲 התקנה" button; iPhone (Apple allows no button) → how to do it
// from the share menu; other phones → from the ⋮ menu. × hides it for good on that phone.
let _instEvt=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();_instEvt=e;try{renderInstallBanner();}catch(x){}});
window.addEventListener('appinstalled',()=>{try{localStorage.setItem('inst_done','1');renderInstallBanner();}catch(x){}});
function _isIOS(){const u=navigator.userAgent;return /iPad|iPhone|iPod/.test(u)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);}
function _isStandalone(){return !!((window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true);}
function _instLS(k){try{return localStorage.getItem(k);}catch(e){return null;}}
function renderInstallBanner(){
  let b=document.getElementById('inst-banner');
  const show=typeof _isMob==='function'&&_isMob()&&!_isStandalone()&&!_instLS('inst_dismiss')&&!_instLS('inst_done');
  if(!show){if(b)b.remove();return;}
  const p=document.getElementById('p-dash');if(!p)return;
  if(!b){b=document.createElement('div');b.id='inst-banner';p.insertBefore(b,p.firstChild);}
  const shareIco='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
  let how;
  if(_instEvt)how=`<button onclick="installApp()" style="margin-top:9px;background:var(--teal);color:#06121a;border:none;border-radius:10px;padding:8px 16px;font-family:var(--font);font-size:13.5px;font-weight:800;cursor:pointer">📲 התקנה</button>`;
  else if(_isIOS())how=`<div style="font-size:12.5px;color:var(--t2);margin-top:6px;line-height:1.7">בספארי: לחצו על ${shareIco} <b>שיתוף</b> (אם לא רואים אותו, הוא בתוך <b>⋯</b>), ואז <b>"הוספה למסך הבית"</b>.</div>`;
  else how=`<div style="font-size:12.5px;color:var(--t2);margin-top:6px;line-height:1.7">בתפריט <b>⋮</b> של הדפדפן: <b>"התקנת אפליקציה"</b> או <b>"הוספה למסך הבית"</b>.</div>`;
  b.innerHTML=`<div style="position:relative;background:linear-gradient(135deg,rgba(66,235,214,.13),rgba(66,235,214,.03));border:1.5px solid var(--teal-border);border-radius:14px;padding:13px 15px 13px 38px;margin-bottom:14px">
    <button onclick="dismissInstall()" aria-label="סגירה" style="position:absolute;top:6px;left:6px;width:30px;height:30px;background:none;border:none;color:var(--t3);font-size:18px;cursor:pointer">×</button>
    <div style="font-size:14.5px;font-weight:800;color:var(--teal)">📲 המערכת כאפליקציה בטלפון</div>
    <div style="font-size:12.5px;color:var(--t2);margin-top:3px">אייקון במסך הבית, נפתח במסך מלא, בלי לחפש את הקישור.</div>${how}</div>`;
}
async function installApp(){
  if(!_instEvt)return;const e=_instEvt;_instEvt=null;
  try{e.prompt();const r=await e.userChoice;if(r&&r.outcome==='accepted')localStorage.setItem('inst_done','1');}catch(x){}
  renderInstallBanner();
}
function dismissInstall(){try{localStorage.setItem('inst_dismiss','1');}catch(e){}renderInstallBanner();}

// ══ MOBILE BOTTOM NAV ══
function syncMobileNav(tabId){
  document.querySelectorAll('.mbn-btn').forEach(b=>b.classList.remove('on'));
  const btn=document.getElementById('mbn-'+tabId);
  if(btn)btn.classList.add('on');
  else{
    // Tabs in "more" menu — highlight "more" button
    const moreBtn=document.getElementById('mbn-more');
    if(moreBtn)moreBtn.classList.add('on');
  }
}
function toggleMobileMore(){
  const m=document.getElementById('mobile-more-menu');
  if(!m)return;
  m.style.display=m.style.display==='none'?'block':'none';
}
function closeMobileMore(){
  const m=document.getElementById('mobile-more-menu');
  if(m)m.style.display='none';
}
// Close more menu when tapping elsewhere
document.addEventListener('click',e=>{
  const menu=document.getElementById('mobile-more-menu');
  if(!menu||menu.style.display==='none')return;
  if(!menu.contains(e.target)&&!e.target.closest('#mbn-more'))closeMobileMore();
});;

// ══ ONBOARDING TOUR ══
let tourStep=0;
// Tour steps are computed lazily (inside startTour) so g() uses the correct gender setting
function getTourSteps(){
  // One step per visible tab, in the same order as the top navigation.
  return [
    {
      el:'nav-dash',
      title:g('ברוך הבא','ברוכה הבאה')+' למערכת! 👋',
      text:`עמוד הבית הוא מרכז הבקרה הפיננסי שלך — כאן ${g('תראה','תראי')} שווי נטו, התקדמות במטרות, סיכום פנסיה ותזרים חודשי בתצוגה אחת.<br><br>כל נתון שת${g('עדכן','עדכני')} בשאר הלשוניות יתעדכן כאן אוטומטית. נעבור יחד על הלשוניות לפי הסדר.`
    },
    {
      el:'nav-budget',
      title:'התנהלות חודשית 💵',
      text:`כאן ${g('תנהל','תנהלי')} את ההתנהלות החודשית — הכנסות מול הוצאות, מחולקות ל<strong>צרכים</strong> ו<strong>רצונות</strong>.<br><br>כך ${g('תראה','תראי')} בדיוק כמה נשאר לך בסוף החודש ולאן הכסף הולך — הבסיס לכל השאר.`
    },
    {
      el:'nav-goals',
      title:'מטרות פיננסיות 🎯',
      text:`${g('הגדר','הגדירי')} כאן את המטרות הכלכליות שלך — קרן חירום, רכישת דירה, חופשה, רכב וכל מה שחשוב לך.<br><br>לכל מטרה ${g('הכנס','הכניסי')}: שם, כמה חסכת עד כה, כמה כסף צריך למטרה סה"כ ומאיזו השקעה הכסף נלקח. ${g('לחץ','לחצי')} <strong>"הוספת מטרה חדשה"</strong> כדי להתחיל — המטרות יסתדרו אוטומטית לפי אופק הזמן שת${g('בחר','בחרי')} לכל אחת.`
    },
    {
      el:'nav-pension',
      title:'פנסיה ואפיקי חיסכון 🏦',
      text:`כאן ${g('תנהל','תנהלי')} את כל המוצרים הפנסיוניים שלך — פנסיה מקיפה, פנסיה משלימה, קרן השתלמות ועוד.<br><br>לכל מוצר ${g('הכנס','הכניסי')}: יתרה עדכנית, תאריך הדוח האחרון, שם חברת הביטוח ודמי ניהול. המערכת תתריע אוטומטית כשמגיע הזמן לעדכן — ${g('שמור','שמרי')} תאריך מדויק לכל מוצר.`
    },
    {
      el:'nav-portfolio',
      title:'תיק השקעות 💼',
      text:`כאן ${g('תנהל','תנהלי')} את ההשקעות שלך לפי ברוקרים (מיטב, פסגות, IBI וכד').<br><br>${g('הוסף','הוסיפי')} לכל ברוקר ניירות ערך עם שווי (₪ או $) ואחוז יעד לכל קטגוריה. ${g('קבל','קבלי')} תרשים פיזור עדכני והמלצה אוטומטית לאיזון, וגם חישוב כמה להפקיד בכל נייר.`
    },
    {
      el:'nav-nw',
      title:'שווי נטו לאורך זמן 📈',
      text:`כאן ${g('תעקוב','תעקבי')} אחרי שווי הנכסים וההתחייבויות שלך לאורך תקופות שונות.<br><br>${g('מלא','מלאי')} תאריך בכל עמודה (לדוגמה: 5/2025) ו${g('הכנס','הכניסי')} ערכים: נכסים (בית, רכב, עו"ש), השקעות, חסכונות וחובות. חלק מהנתונים יימשכו אוטומטית מהפנסיה — והמערכת תצייר את גרף ההתקדמות.`
    },
    {
      el:'nav-notes',
      title:'הערות חופשיות 📝',
      text:`מקום לכל מה שחשוב לך לזכור על הכספים — החלטות, תזכורות, מחשבות.<br><br>אפשר להדגיש, להטות ולעשות רשימות, כדי לשמור הכל מסודר במקום אחד.`
    },
    {
      el:'nav-links',
      title:'כלים שימושיים 🔗',
      text:`כאן ריכזנו עבורך קישורים וכלים שימושיים שיעזרו לך בניהול הכספים לאורך הדרך.`
    },
    {
      el:'nav-settings',
      title:'הגדרות אישיות ⚙️',
      text:`${g('עדכן','עדכני')} כאן שם, גיל ואימייל, ו${g('בחר','בחרי')} תדירות עדכון כדי לקבל תזכורות. ב<strong>"לשון פנייה מועדפת"</strong> ${g('בחר','בחרי')} זכר או נקבה — זה משפיע על הניסוח בכל המערכת.<br><br>${g('לחץ','לחצי')} "הצג סיור מחדש" בכל עת אם ${g('תרצה','תרצי')} לחזור על ההסבר. עכשיו ${g('התחל','התחילי')} למלא נתונים — בהצלחה! 🎉`,
      last:true
    }
  ];
}
let TOUR_STEPS=[];

function startTour(){
  TOUR_STEPS=getTourSteps(); // Recompute with current gender preference
  tourStep=0;
  showTourStep();
}

function showTourStep(){
  const step=TOUR_STEPS[tourStep];
  if(!step){closeTour();return;}

  const overlay=document.getElementById('tour-overlay');
  const ring=document.getElementById('tour-ring');
  const card=document.getElementById('tour-card');
  const counter=document.getElementById('tour-step-counter');
  const titleEl=document.getElementById('tour-title');
  const textEl=document.getElementById('tour-text');
  const nextBtn=document.getElementById('tour-next-btn');

  // Navigate to the tab this step points to (for nav buttons)
  const targetEl=document.getElementById(step.el);
  if(targetEl&&targetEl.classList.contains('nbtn')){
    targetEl.click();
  }

  // Position the highlight ring around the target element
  setTimeout(()=>positionTourRing(document.getElementById(step.el)),180);

  overlay.style.display='block';
  card.style.display='block';

  counter.textContent='שלב '+(tourStep+1)+' מתוך '+TOUR_STEPS.length;
  titleEl.textContent=step.title;
  textEl.innerHTML=step.text;
  nextBtn.textContent=step.last?'סיים ✓':'הבא →';
}

function nextTourStep(){
  tourStep++;
  if(tourStep>=TOUR_STEPS.length){
    closeTour();
  } else {
    showTourStep();
  }
}

function closeTour(){
  document.getElementById('tour-overlay').style.display='none';
  document.getElementById('tour-ring').style.display='none';
  document.getElementById('tour-card').style.display='none';
  // Mark tour as done for this user so it won't auto-show again
  if(CU)localStorage.setItem('tour_done_'+CU,'1');
}

// Position the tour highlight ring around a target. The ring is position:fixed
// inside the zoom:1.08 body, so getBoundingClientRect returns zoomed coordinates
// while style.* is applied unzoomed — divide by the zoom so the ring lands
// exactly around the element.
function positionTourRing(t){
  const ring=document.getElementById('tour-ring');
  if(!ring)return;
  if(!t){ring.style.display='none';return;}
  const r=t.getBoundingClientRect();
  const z=parseFloat(getComputedStyle(document.body).zoom)||1;
  const pad=6;
  ring.style.top=(r.top/z-pad)+'px';
  ring.style.left=(r.left/z-pad)+'px';
  ring.style.width=(r.width/z+pad*2)+'px';
  ring.style.height=(r.height/z+pad*2)+'px';
  ring.style.display='block';
}
// Re-position highlight ring on resize
window.addEventListener('resize',()=>{
  if(document.getElementById('tour-card').style.display==='block'&&TOUR_STEPS[tourStep]){
    positionTourRing(document.getElementById(TOUR_STEPS[tourStep].el));
  }
});
