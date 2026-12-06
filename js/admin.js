// ══ ADMIN ══
// A client-controlled value (name / email typed in the client's own settings) as a JS argument inside
// an onclick="..." attribute: JSON-quoted, then HTML-escaped — a quote in it can't break out and run code
// in the admin's browser (security review, 2026-12-06)
const _aq=s=>String(JSON.stringify(String(s==null?'':s))).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const ADMIN_PAGE_LABELS={dash:'בית',budget:'התנהלות חודשית',goals:'מטרות',pension:'פנסיה',portfolio:'תיק השקעות',nw:'שווי נטו',notes:'הערות',links:'כלים',settings:'הגדרות',history:'היסטוריה (מוסתר)',help:'מרכז העזרה (? עזרה)'};
function lastActiveText(iso){
  const d=daysSince(iso);
  if(d===null)return 'טרם';
  if(d===0)return 'היום';
  if(d===1)return 'אתמול';
  return 'לפני '+d+' ימים';
}
// Aggregate per-page usage across all clients and render the "feature usage" table.
function renderAdminUsage(users){
  const el=document.getElementById('admin-usage');
  if(!el)return;
  const agg={}; // pageId -> {users, opens}
  users.forEach(u=>{
    const ps=u.pageStats||{};
    Object.keys(ps).forEach(pid=>{
      const c=(ps[pid]&&ps[pid].count)||0;
      if(c<=0)return;
      if(!agg[pid])agg[pid]={users:0,opens:0};
      agg[pid].users++;agg[pid].opens+=c;
    });
  });
  const total=users.length;
  const rows=Object.keys(agg).map(pid=>({pid,label:ADMIN_PAGE_LABELS[pid]||pid,users:agg[pid].users,opens:agg[pid].opens}))
    .sort((a,b)=>b.users-a.users||b.opens-a.opens);
  if(!rows.length){el.innerHTML='<p style="color:var(--t3);font-size:13px;text-align:right">עדיין אין נתוני שימוש — ייצברו ככל שלקוחות ייכנסו לעמודים.</p>';return;}
  el.innerHTML=`<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px;text-align:right">
    <thead><tr style="color:var(--t3);border-bottom:1px solid var(--border)">
      <th style="padding:6px 8px;text-align:right">עמוד</th>
      <th style="padding:6px 8px;text-align:right">לקוחות שפתחו</th>
      <th style="padding:6px 8px;text-align:right">סה"כ כניסות</th>
    </tr></thead><tbody>
    ${rows.map(r=>`<tr style="border-bottom:1px solid rgba(30,45,69,.5)">
      <td style="padding:7px 8px;color:var(--white);font-weight:600">${esc(r.label)}</td>
      <td style="padding:7px 8px"><span style="color:var(--teal);font-weight:800">${r.users}</span> <span style="color:var(--t3)">/ ${total} (${total?Math.round(r.users/total*100):0}%)</span></td>
      <td style="padding:7px 8px;color:var(--t2)">${r.opens.toLocaleString('he-IL')}</td>
    </tr>`).join('')}
    </tbody></table></div>`;
}
async function renderAdmin(){
  if(!CU)return;
  const me=auth.currentUser;
  if(!me||me.email!==ADMIN_EMAIL){
    // Hide the entire admin tab and redirect to dashboard
    document.getElementById('admin-nav-btn').style.display='none';
    goTo('dash',document.getElementById('nav-dash'));
    return;
  }
  const statsEl=document.getElementById('admin-stats');
  const listEl=document.getElementById('admin-users-list');
  if(listEl)listEl.innerHTML='<p style="color:var(--t3);font-size:13px;text-align:right">טוען נתוני לקוחות...</p>';
  try{
    const usersSnap=await db.collection('users').get();
    const users=[];
    const allFeedback=[];
    for(const userDoc of usersSnap.docs){
      try{
        const dataSnap=await db.collection('users').doc(userDoc.id).collection('data').doc('main').get();
        if(!dataSnap.exists)continue;
        const d=dataSnap.data();
        const lu=d.lastUpdated||{};
        const freq=parseInt(d.settings?.freq||'30');
        const parentData=userDoc.data()||{};
        const email=d.settings?.email||parentData.email||'';
        const phone=d.settings?.phone||'';
        const name=d.settings?.displayName||parentData.displayName||email||userDoc.id.substring(0,8);
        (d.feedback||[]).forEach(f=>{
          if(f&&f.message)allFeedback.push({uid:userDoc.id,name,email,message:f.message,date:f.date||''});
        });
        const alerts=[];
        const goalsAge=daysSince(lu.goals),penAge=daysSince(lu.pension),nwAge=daysSince(lu.nw);
        if(goalsAge===null||goalsAge>freq)alerts.push({label:'מטרות',cls:'tag-urgent'});
        if(penAge===null||penAge>180)alerts.push({label:'פנסיה',cls:'tag-urgent'});
        if(nwAge===null||nwAge>180)alerts.push({label:'שווי נטו',cls:'tag-urgent'});
        const lastSnap=(d.snapshots||[]).length>0?d.snapshots[d.snapshots.length-1]:null;
        // last login = recorded on every app open (since v=131); before that, the last save is the best clue
        const ts=v=>{const t=v?Date.parse(v):NaN;return isNaN(t)?0:t;};
        const lastLogin=parentData.lastLogin||null,lastSeenTs=Math.max(ts(lastLogin),ts(d.lastSaved));
        users.push({uid:userDoc.id,name,email,phone,alerts,goalsAge,penAge,nwAge,lastLogin,lastSeenTs,
          lastSeen:lastSeenTs?new Date(lastSeenTs).toISOString():null,
          // monthly close: has the client closed the month due now (by their own close day)?
          closeDue:_adminDueMonth(parseInt(parentData.closeDay,10)||11),lastClosed:parentData.lastClosedMonth||'',
          // automatic reminders (Make): what's out of date now, and whether the admin turned them off
          remindersOff:!!parentData.remindersOff,remindNow:_adminRemindNow(parentData),hasReminderData:!!parentData.closeDay,
          nw:lastSnap?lastSnap.netWorth:null,lastSaved:d.lastSaved||null,pageStats:d.pageStats||{},helpMisses:d.helpMisses||[],helpVotes:d.helpVotes||{},
          snapshots:(d.snapshots||[]).map(s=>({label:s.label,date:s.date,netWorth:s.netWorth||0,penTotal:s.penTotal||0,goalsSaved:s.goalsSaved||0}))});
      }catch(e){}
    }
    renderAdminFeedback(allFeedback);
    renderAdminUsage(users);
    if(typeof renderAdminHelp==='function')renderAdminHelp(users); // help center: searches with no answer (help-center.js)
    const totalUsers=users.length,needUpdate=users.filter(u=>u.alerts.length>0).length;
    if(statsEl)statsEl.innerHTML=`
      <div class="stat"><label>סה"כ לקוחות</label><div class="val vt">${totalUsers}</div></div>
      <div class="stat"><label>צריכים עדכון</label><div class="val vr">${needUpdate}</div></div>
      <div class="stat"><label>מעודכנים</label><div class="val vg">${totalUsers-needUpdate}</div></div>`;
    users.sort((a,b)=>b.lastSeenTs-a.lastSeenTs); // most recently logged in first
    // Everything out of date for a client → ONE reminder listing it all (monthly + half-yearly together).
    // From the due dates the client's app keeps; before that exists, from the old update alerts.
    users.forEach(u=>{
      const keys=u.hasReminderData?u.remindNow.map(l=>({'סגירת חודש':'close','מטרות':'goals','פנסיה':'pension','שווי נטו':'nw'})[l])
        :u.alerts.map(a=>({'מטרות':'goals','פנסיה':'pension','שווי נטו':'nw'})[a.label]).filter(Boolean);
      u.todo=keys.map(k=>({key:k,label:k==='close'?'סגירת '+_adminMonthName(u.closeDue):({goals:'מטרות',pension:'פנסיה',nw:'שווי נטו'})[k]}));
    });
    _adminUsers=users;
    if(listEl){
      if(!users.length){listEl.innerHTML='<p style="color:var(--t3);font-size:13px;text-align:right">אין לקוחות רשומים עדיין</p>';return;}
      listEl.innerHTML=users.map(u=>`
        <div class="admin-user-card" style="cursor:pointer" onclick="toggleAdminCard('${u.uid}')">
          <div style="flex:1;min-width:0">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <div class="admin-user-name" style="margin:0">${esc(u.name)}</div>
              ${u.nw!==null?`<div style="font-size:13px;color:var(--teal);font-weight:700">${fmt(u.nw)}</div>`:''}
              <div class="admin-alerts" style="margin:0">
                ${u.alerts.length===0
                  ? '<span class="admin-alert-tag tag-ok"><i data-lucide="check-circle" style="width:12px;height:12px;vertical-align:middle"></i> מעודכן</span>'
                  : u.alerts.map(a=>`<span class="admin-alert-tag ${a.cls}">⚠️ ${a.label}</span>`).join('')}
              </div>
              <span style="font-size:11px;color:var(--t3);white-space:nowrap">· ${u.lastSeen?'נכנס '+lastActiveText(u.lastSeen):'טרם נכנס'}</span>
              ${u.lastClosed?`<span style="font-size:11px;white-space:nowrap;color:var(--t3)">· ${u.lastClosed>=u.closeDue?'✅ סגר את '+_adminMonthName(u.closeDue):'סגירת חודש אחרונה: '+_adminMonthName(u.lastClosed)}</span>`:''}
              <span style="font-size:11px;white-space:nowrap;color:var(--t3)">· ${u.remindersOff?'🔕 תזכורות כבויות':!u.hasReminderData?'🔔 תזכורות — אחרי הכניסה הבאה שלו':u.remindNow.length?'🔔 תזכורת: '+u.remindNow.join(', '):'🔔 הכל מעודכן — אין תזכורת'}</span>
            </div>
          </div>
          <div style="font-size:13px;color:var(--t3);transition:transform .2s" id="acarrow-${u.uid}">▼</div>
        </div>
        <div id="acd-${u.uid}" style="display:none;padding:12px 16px 14px;border:1px solid var(--border);border-top:none;border-radius:0 0 12px 12px;background:var(--s1);margin-bottom:2px">
          <div style="display:flex;gap:16px;flex-wrap:wrap;justify-content:space-between;align-items:flex-start">
            <div>
              <div class="admin-user-email">${esc(u.email)}</div>
              ${u.lastLogin?`<div style="font-size:11px;color:var(--t3);margin-top:4px">כניסה אחרונה: ${fmtDate(u.lastLogin)}</div>`:''}
              ${u.lastSaved?`<div style="font-size:11px;color:var(--t3);margin-top:4px">עדכון אחרון: ${fmtDate(u.lastSaved)}</div>`:'<div style="font-size:11px;color:var(--red);margin-top:4px">טרם עדכן</div>'}
            </div>
            <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end">
              <div style="font-size:10px;color:var(--t3)">מטרות: ${u.goalsAge!==null?u.goalsAge+' ימים':'טרם'}</div>
              <div style="font-size:10px;color:var(--t3)">פנסיה: ${u.penAge!==null?u.penAge+' ימים':'טרם'}</div>
              <div style="font-size:10px;color:var(--t3)">שווי נטו: ${u.nwAge!==null?u.nwAge+' ימים':'טרם'}</div>
              ${u.todo.length?`<div style="font-size:10.5px;color:var(--t3);margin-top:4px;text-align:left">תזכורת אחת על הכל: ${esc(u.todo.map(t=>t.label).join(' + '))}</div>
              <div style="display:flex;gap:6px;margin-top:2px">
                <button onclick="event.stopPropagation();adminSendTodoReminder('${u.uid}','wa')"
                  style="background:rgba(34,197,94,.12);border:1px solid rgba(34,197,94,.3);color:#86efac;border-radius:7px;padding:4px 10px;font-family:var(--font);font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap">
                  <i data-lucide="message-circle" style="width:12px;height:12px;vertical-align:middle;margin-left:3px"></i> תזכורת בוואטסאפ</button>
                ${u.email?`<button onclick="event.stopPropagation();adminSendTodoReminder('${u.uid}','mail')"
                  style="background:rgba(45,212,191,.12);border:1px solid rgba(45,212,191,.3);color:#5eead4;border-radius:7px;padding:4px 10px;font-family:var(--font);font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap">
                  <i data-lucide="send" style="width:12px;height:12px;vertical-align:middle;margin-left:3px"></i> תזכורת במייל</button>`:''}
              </div>`:''}
              <button onclick="event.stopPropagation();adminToggleReminders('${u.uid}',${u.remindersOff?'false':'true'})"
                style="margin-top:4px;background:var(--s2);border:1px solid var(--border);color:var(--t2);
                border-radius:7px;padding:4px 10px;font-family:var(--font);font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap">
                ${u.remindersOff?'🔔 להפעיל תזכורות אוטומטיות':'🔕 לבטל תזכורות אוטומטיות'}
              </button>
              <button onclick="event.stopPropagation();openCertModal(${_aq(u.name)})"
                style="margin-top:4px;background:rgba(66,235,214,.12);border:1px solid rgba(66,235,214,.3);color:#5eead4;
                border-radius:7px;padding:4px 10px;font-family:var(--font);font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap">
                🎓 הכן תעודה
              </button>
              ${u.email?`<button onclick="event.stopPropagation();adminSendPasswordReset(${_aq(u.email)})"
                style="margin-top:4px;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.3);color:#fcd34d;
                border-radius:7px;padding:4px 10px;font-family:var(--font);font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap">
                <i data-lucide="key-round" style="width:12px;height:12px;vertical-align:middle;margin-left:3px"></i> שלח איפוס סיסמה
              </button>`:''}
              ${u.email?`<button onclick="event.stopPropagation();adminChangeEmail(${_aq(u.uid)},${_aq(u.email)},${_aq(u.name)})"
                style="margin-top:4px;background:rgba(99,102,241,.12);border:1px solid rgba(99,102,241,.3);color:#a5b4fc;
                border-radius:7px;padding:4px 10px;font-family:var(--font);font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap">
                <i data-lucide="mail" style="width:12px;height:12px;vertical-align:middle;margin-left:3px"></i> שנה מייל
              </button>`:''}
              <button onclick="event.stopPropagation();adminDeleteUser(${_aq(u.uid)},${_aq(u.name)},${_aq(u.email)})"
                style="margin-top:4px;background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.3);color:#fca5a5;
                border-radius:7px;padding:4px 10px;font-family:var(--font);font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap">
                <i data-lucide="trash-2" style="width:12px;height:12px;vertical-align:middle;margin-left:3px"></i> מחק לקוח
              </button>
            </div>
          </div>
          ${u.snapshots&&u.snapshots.length>1?`
          <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border)">
            <div style="font-size:10px;color:var(--t3);font-weight:700;margin-bottom:8px;text-align:right">שווי נטו לאורך זמן</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">
              ${[...u.snapshots].reverse().slice(0,6).map(s=>`
                <div style="text-align:center;background:var(--s2);border:1px solid var(--border);border-radius:8px;padding:6px 10px;min-width:70px">
                  <div style="font-size:10px;color:var(--t3);margin-bottom:3px">${esc(s.label)}</div>
                  <div style="font-size:12px;font-weight:700;color:${s.netWorth>=0?'var(--teal)':'var(--red)'}">${fmt(s.netWorth)}</div>
                </div>`).join('')}
            </div>
          </div>`:''}
          <!-- ADVISOR NOTES -->
          <div id="notes-section-${u.uid}" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">
            <div style="font-size:11px;color:var(--t3);font-weight:700;margin-bottom:8px;text-align:right">📝 הערות יועץ</div>
            <div id="notes-list-${u.uid}" style="margin-bottom:8px"></div>
            <div style="display:flex;gap:8px;align-items:flex-end">
              <textarea id="note-input-${u.uid}" placeholder="כתוב הערה עבור ${esc(u.name)}..." dir="rtl"
                style="flex:1;background:var(--s2);border:1px solid var(--border);border-radius:8px;padding:8px 10px;
                color:var(--white);font-family:var(--font);font-size:13px;resize:vertical;min-height:56px;outline:none"
                onfocus="this.style.borderColor='var(--teal)'" onblur="this.style.borderColor='var(--border)'"></textarea>
              <button onclick="event.stopPropagation();adminAddNote('${u.uid}')"
                style="background:var(--teal);border:none;border-radius:8px;padding:8px 14px;color:#080c14;
                font-family:var(--font);font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;flex-shrink:0">
                + הוסף
              </button>
            </div>
          </div>
        </div>
        `).join('');
      lucide.createIcons();
    }
  }catch(e){
    console.error('Admin error:',e);
    if(listEl)listEl.innerHTML=`<p style="color:var(--red);font-size:13px;text-align:right">שגיאה: ${esc(e.message)}</p>`;
  }
}

// ══ ADMIN TOOLS ══
async function adminDeleteUser(uid,name,email){
  if(!confirm('למחוק את הלקוח "'+name+'"?\n\nכל הנתונים שלו יימחקו לצמיתות ולא ניתן לשחזר.'))return;
  try{
    await db.collection('users').doc(uid).collection('data').doc('main').delete();
    await db.collection('users').doc(uid).delete();
    showToast('נתוני הלקוח נמחקו ✓');
    renderAdmin();
    // The browser SDK cannot delete another user's AUTH account — without this
    // step the email stays "taken" in Firebase and can't be reused. Guide the
    // admin straight to the console Users screen to finish the job.
    if(confirm('הנתונים נמחקו ✓\n\nשלב אחרון: כדי לשחרר את המייל'+(email?'\n'+email:'')+'\nצריך למחוק גם את חשבון ההתחברות ב-Firebase Console\n(חפש את המייל ← תפריט ⋮ ← Delete account).\n\nלפתוח את מסך המשתמשים בקונסולה עכשיו?')){
      window.open('https://console.firebase.google.com/project/clientworth-91908/authentication/users','_blank');
    }
  }catch(e){
    alert('שגיאה במחיקה: '+e.message);
  }
}
async function adminChangeEmail(uid,oldEmail,name){
  const newEmail=prompt(`שינוי מייל עבור ${name}\n\nמייל נוכחי: ${oldEmail}\n\nהכנס מייל חדש:`);
  if(!newEmail||!newEmail.trim())return;
  const cleaned=newEmail.trim().replace(/[​-‏‪-‮⁦-⁩﻿]/g,'').toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)){alert('כתובת מייל לא תקינה');return;}
  if(cleaned===oldEmail.toLowerCase()){alert('המייל החדש זהה לישן');return;}
  if(!confirm(`לשנות מייל של "${name}"?\n\n${oldEmail}  →  ${cleaned}\n\nכל הנתונים יועברו לחשבון החדש ויישלח איפוס סיסמה.`))return;
  try{
    // 1. Load existing Firestore data
    const [parentSnap,dataSnap]=await Promise.all([
      db.collection('users').doc(uid).get(),
      db.collection('users').doc(uid).collection('data').doc('main').get()
    ]);
    if(!dataSnap.exists){alert('לא נמצאו נתונים עבור משתמש זה');return;}
    const oldData=dataSnap.data();
    const oldParent=parentSnap.data()||{};
    // 2. Create new auth user with correct email (via secondary app)
    const secondaryApp=firebase.apps.find(a=>a.name==='secondary')||firebase.initializeApp(firebase.app().options,'secondary');
    const secondaryAuth=secondaryApp.auth();
    const tempPass='TomAni'+Math.floor(Math.random()*9000+1000)+'!';
    const cred=await secondaryAuth.createUserWithEmailAndPassword(cleaned,tempPass);
    const newUid=cred.user.uid;
    await cred.user.updateProfile({displayName:oldParent.displayName||oldData.settings?.displayName||name});
    // 3. Write data under new UID with updated email
    const newData={...oldData,settings:{...(oldData.settings||{}),email:cleaned}};
    await db.collection('users').doc(newUid).set({...oldParent,email:cleaned,displayName:oldParent.displayName||oldData.settings?.displayName||name});
    await db.collection('users').doc(newUid).collection('data').doc('main').set(newData);
    // 4. Send password reset to new email
    await secondaryAuth.sendPasswordResetEmail(cleaned,{url:'https://tomcoani.github.io/financial-tracker/',handleCodeInApp:false});
    await secondaryAuth.signOut();
    // 5. Delete old Firestore data (Auth account stays but has no data)
    await db.collection('users').doc(uid).collection('data').doc('main').delete();
    await db.collection('users').doc(uid).delete();
    showToast('מייל שונה ✓ — נשלח איפוס סיסמה ל-'+cleaned);
    renderAdmin();
  }catch(e){
    if(e.code==='auth/email-already-in-use')alert('המייל '+cleaned+' כבר קיים במערכת');
    else alert('שגיאה: '+fbErr(e.code||e.message));
  }
}
function toggleAdminCard(uid){
  const det=document.getElementById('acd-'+uid);
  const arr=document.getElementById('acarrow-'+uid);
  if(!det)return;
  const open=det.style.display==='none';
  det.style.display=open?'block':'none';
  if(arr)arr.style.transform=open?'rotate(180deg)':'';
  if(open)adminLoadUserNotes(uid);
}
async function adminLoadUserNotes(uid){
  const listEl=document.getElementById('notes-list-'+uid);
  if(!listEl)return;
  try{
    const snap=await db.collection('users').doc(uid).collection('data').doc('main').get();
    const notes=(snap.exists?snap.data().advisorNotes:null)||[];
    if(!notes.length){listEl.innerHTML='<div style="font-size:12px;color:var(--t3);text-align:right">אין הערות עדיין</div>';return;}
    listEl.innerHTML=notes.map((n,idx)=>`
      <div style="display:flex;gap:10px;align-items:flex-start;padding:8px 10px;background:var(--s2);
        border-right:3px solid var(--teal-border);border-radius:0 8px 8px 0;margin-bottom:6px">
        <div style="flex:1;min-width:0">
          <div style="font-size:10px;color:var(--t3);margin-bottom:3px">${fmtDate(n.date)}</div>
          <div style="font-size:13px;color:var(--white);line-height:1.5;white-space:pre-wrap;text-align:right">${esc(n.text)}</div>
        </div>
        <button onclick="event.stopPropagation();adminDeleteNote('${uid}',${idx})"
          style="background:transparent;border:none;color:var(--t3);cursor:pointer;font-size:14px;padding:0;flex-shrink:0;line-height:1"
          title="מחק הערה">×</button>
      </div>`).join('');
  }catch(e){listEl.innerHTML='<div style="font-size:12px;color:var(--red)">שגיאה בטעינת הערות</div>';}
}
async function adminAddNote(uid){
  const ta=document.getElementById('note-input-'+uid);
  const text=(ta?.value||'').trim();
  if(!text)return;
  try{
    const ref=db.collection('users').doc(uid).collection('data').doc('main');
    const snap=await ref.get();
    if(!snap.exists)return;
    const data=snap.data();
    if(!data.advisorNotes)data.advisorNotes=[];
    data.advisorNotes.push({text,date:new Date().toISOString()});
    await ref.set(data);
    ta.value='';
    adminLoadUserNotes(uid);
    showToast('הערה נשמרה ✓');
  }catch(e){alert('שגיאה: '+e.message);}
}
async function adminDeleteNote(uid,idx){
  if(!confirm('למחוק הערה זו?'))return;
  try{
    const ref=db.collection('users').doc(uid).collection('data').doc('main');
    const snap=await ref.get();
    if(!snap.exists)return;
    const data=snap.data();
    (data.advisorNotes||[]).splice(idx,1);
    await ref.set(data);
    adminLoadUserNotes(uid);
  }catch(e){alert('שגיאה: '+e.message);}
}
async function adminSendPasswordReset(email){
  if(!email)return;
  if(!confirm('שלח מייל איפוס סיסמה אל '+email+'?'))return;
  try{
    await auth.sendPasswordResetEmail(email,{url:'https://tomcoani.github.io/financial-tracker/',handleCodeInApp:false});
    showToast('מייל איפוס נשלח ל-'+email+' ✓ — בדוק גם ספאם');
  }catch(e){
    alert('שגיאה: '+e.message);
  }
}

// ══ CERTIFICATE GENERATOR ══
// The whole certificate is drawn in code (matching the Tomani design), so the
// name + completion date fill in automatically — no external file needed. If a
// blank cert-bg.png (exported from Canva without the name/date) is later placed
// in the project root, it's used as the background instead for a 1:1 match, and
// the name/date are overlaid on top.
const CERT_TEAL='#57D1C9';
let _certBg=null,_certBgTried=false;
function openCertModal(name){
  document.getElementById('cert-modal').style.display='flex';
  document.getElementById('cert-name-input').value=name||'';
  const di=document.getElementById('cert-date-input');
  if(di&&!di.value){const d=new Date();di.value=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
  const go=()=>{
    const fonts=(document.fonts&&document.fonts.load)
      ? Promise.all([document.fonts.load('800 40px Heebo'),document.fonts.load('700 40px Alef')])
      : Promise.resolve();
    Promise.all([fonts,buildCertLogo()]).then(certDraw).catch(certDraw);
  };
  if(_certBgTried){go();return;}
  const img=new Image();
  img.onload=()=>{_certBg=img;_certBgTried=true;go();};
  img.onerror=()=>{_certBg=null;_certBgTried=true;go();};
  img.src='cert-bg.png?v='+Date.now();
}
function certFmtDate(iso){
  if(!iso)return '';
  const p=(iso||'').split('-');
  if(p.length!==3)return iso;
  return (+p[2])+'/'+(+p[1])+'/'+p[0];
}
// The real Tomani "A" mark, lifted out of the embedded banner logo.
// That logo is teal-on-black, so the mark is cropped and the black background
// is keyed out via brightness->alpha, leaving a clean transparent mark.
let _certLogo=null;
function buildCertLogo(){
  return new Promise(resolve=>{
    if(_certLogo)return resolve(_certLogo);
    const img=new Image();
    img.onload=()=>{
      const SX=47,SY=28,SW=335,SH=258; // bounds of the "A" inside the banner
      const c=document.createElement('canvas');c.width=SW;c.height=SH;
      const x=c.getContext('2d');
      x.drawImage(img,SX,SY,SW,SH,0,0,SW,SH);
      const id=x.getImageData(0,0,SW,SH),p=id.data;
      for(let i=0;i<p.length;i+=4){
        const m=Math.max(p[i],p[i+1],p[i+2]); // ~0 on the black bg, ~235 on the mark
        p[i]=66;p[i+1]=235;p[i+2]=214;        // normalize to the brand teal
        // Threshold at 24 clears JPEG noise; the ramp keeps edges anti-aliased
        p[i+3]=m<24?0:Math.min(255,Math.round((m-24)*255/211));
      }
      x.putImageData(id,0,0);
      _certLogo=c;resolve(c);
    };
    img.onerror=()=>resolve(null);
    img.src='data:image/jpeg;base64,'+LOGO_B64;
  });
}
function certDrawLogo(ctx,cx,cy,h){
  if(!_certLogo)return;
  const w=h*(_certLogo.width/_certLogo.height);
  ctx.drawImage(_certLogo,cx-w/2,cy-h/2,w,h);
}
function certDrawDesign(ctx,W,H){
  ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);
  const tri=(a,b,c,d,e,f)=>{ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.lineTo(e,f);ctx.closePath();ctx.fill();};
  // teal corner triangles (top-left + bottom-right)
  ctx.fillStyle=CERT_TEAL;
  tri(0,0, W*0.135,0, 0,H*0.19);
  tri(W*0.03,H*0.205, W*0.10,H*0.045, 0,H*0.05);
  tri(W,H, W*0.865,H, W,H*0.81);
  tri(W*0.97,H*0.795, W*0.90,H*0.955, W,H*0.95);
  // black frame lines (top + bottom)
  ctx.strokeStyle='#111';ctx.lineWidth=H*0.007;
  ctx.beginPath();ctx.moveTo(W*0.19,H*0.055);ctx.lineTo(W*0.93,H*0.055);ctx.stroke();
  ctx.beginPath();ctx.moveTo(W*0.07,H*0.945);ctx.lineTo(W*0.81,H*0.945);ctx.stroke();
  // teal vertical accents (left + right)
  ctx.strokeStyle=CERT_TEAL;ctx.lineWidth=H*0.006;
  ctx.beginPath();ctx.moveTo(W*0.045,H*0.21);ctx.lineTo(W*0.045,H*0.62);ctx.stroke();
  ctx.beginPath();ctx.moveTo(W*0.955,H*0.06);ctx.lineTo(W*0.955,H*0.78);ctx.stroke();
  // logo + brand
  certDrawLogo(ctx,W/2,H*0.135,H*0.10);
  ctx.textAlign='center';ctx.textBaseline='middle';
  const ls=v=>{if(ctx.letterSpacing!==undefined)ctx.letterSpacing=v;};
  ctx.fillStyle='#111';ctx.direction='ltr';ctx.font='700 '+(H*0.026)+'px Heebo, sans-serif';
  ls((H*0.004)+'px');ctx.fillText('TOMANI.CO',W/2,H*0.215);ls('0px');
  ctx.direction='rtl';
  ctx.fillStyle='#111';ctx.font='800 '+(H*0.05)+'px Heebo, sans-serif';
  ls((H*0.012)+'px');ctx.fillText('תעודת בוגר/ת הדרך לעושר',W/2,H*0.315);ls('0px');
  ctx.fillStyle='#333';ctx.font='400 '+(H*0.028)+'px Heebo, sans-serif';
  ctx.fillText('שמוענקת בזאת ל:',W/2,H*0.415);
  ctx.fillStyle='#1c1c1c';ctx.font='400 '+(H*0.03)+'px Heebo, sans-serif';
  ctx.fillText('על מחויבות לתהליך ועמידה בכל המשימות בתוכנית "הדרך לעושר"',W/2,H*0.60);
  ctx.fillStyle='#111';ctx.font='700 '+(H*0.032)+'px Heebo, sans-serif';
  ctx.fillText('מקבלי תעודה זו לקחו שליטה על הכסף שלהם ובחרו להתקדם לעתיד טוב יותר',W/2,H*0.65);
  // signature (left) + date label (right)
  ctx.fillStyle='#111';ctx.font='700 '+(H*0.034)+'px Heebo, sans-serif';
  ctx.fillText('תום אני',W*0.24,H*0.85);
  ctx.fillStyle='#333';ctx.font='400 '+(H*0.023)+'px Heebo, sans-serif';
  ctx.fillText('רו"ח ומייסד תוכנית הדרך לעושר',W*0.24,H*0.895);
  ctx.fillText('תאריך סיום',W*0.76,H*0.895);
}
function certDraw(){
  const cv=document.getElementById('cert-canvas');
  const ctx=cv.getContext('2d');
  let W,H;
  if(_certBg){W=_certBg.naturalWidth;H=_certBg.naturalHeight;cv.width=W;cv.height=H;ctx.drawImage(_certBg,0,0);}
  else{W=2000;H=1414;cv.width=W;cv.height=H;certDrawDesign(ctx,W,H);}
  const name=(document.getElementById('cert-name-input').value||'').trim();
  const dateStr=certFmtDate(document.getElementById('cert-date-input').value);
  // name
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.direction='rtl';ctx.fillStyle='#111';
  ctx.font='700 '+(H*0.07)+'px Alef, Heebo, sans-serif';
  if(name)ctx.fillText(name,W/2,H*0.50);
  // date (right block). On a Canva bg, cover the baked-in "0/0/2026" placeholder first.
  if(dateStr){
    if(_certBg){ctx.fillStyle='#fff';ctx.fillRect(W*0.655,H*0.815,W*0.21,H*0.06);}
    ctx.direction='ltr';ctx.fillStyle='#111';ctx.font='800 '+(H*0.04)+'px Heebo, sans-serif';
    ctx.fillText(dateStr,W*0.76,H*0.85);
  }
}
function certDownloadPng(){
  certDraw();
  const name=(document.getElementById('cert-name-input').value||'').trim()||'לקוח';
  document.getElementById('cert-canvas').toBlob(b=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(b);
    a.download='תעודת סיום קורס - '+name+'.png';
    a.click();
    URL.revokeObjectURL(a.href);
  },'image/png');
  showToast('התעודה ירדה ✓ 🎓');
}
function closeCertModal(){document.getElementById('cert-modal').style.display='none';}

// Open WhatsApp / email with a ready-made update reminder for the client.
// If the client saved a phone number in settings, WhatsApp opens their chat directly.
// ── Monthly close (month-close.js) ──
function _adminDueMonth(closeDay){
  const t=new Date(),d=new Date(t.getFullYear(),t.getMonth()-(t.getDate()>=closeDay?1:2),1);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
}
function _adminMonthName(k){const m=+String(k).split('-')[1];return (typeof HEB_MONTHS!=='undefined'&&HEB_MONTHS[m-1])||k;}
// What an automatic reminder would mention now: every due date (written by the client's app,
// month-close.js mcReminderDues) that has passed. The monthly close is optional for clients, so it
// never triggers a reminder — only goals, pension and net worth do.
function _adminRemindNow(p){
  const now=Date.now(),past=v=>{const t=v?Date.parse(v):NaN;return !isNaN(t)&&t<=now;};
  return [[p.dueGoals,'מטרות'],[p.duePension,'פנסיה'],[p.dueNW,'שווי נטו']].filter(([d])=>past(d)).map(([,l])=>l);
}
// The admin turns a client's automatic reminders off / on (the Make scenario skips remindersOff)
async function adminToggleReminders(uid,off){
  try{
    await db.collection('users').doc(uid).set({remindersOff:!!off},{merge:true});
    showToast(off?'🔕 התזכורות האוטומטיות ללקוח בוטלו':'🔔 התזכורות האוטומטיות ללקוח הופעלו');
    renderAdmin();
  }catch(e){showToast('לא נשמר: '+(e.message||e));}
}
let _adminUsers=[];
// One message with everything the client hasn't updated — the same structure the Make scenario
// sends (see the Make guide): a line per item, monthly and half-yearly items together.
const _TODO_LINE={close:k=>`• לסגור את ${_adminMonthName(k)} — להעלות את קובץ העו"ש ואת פירוטי האשראי (עדכון חודשי)`,
  goals:()=>'• לעדכן את המטרות — כמה נחסך לכל מטרה',
  pension:()=>'• לעדכן את הפנסיה וקרן ההשתלמות (עדכון חצי שנתי)',
  nw:()=>'• לעדכן את השווי הנטו (עדכון חצי שנתי)'};
function adminTodoReminderText(name,todo,closeK){
  const firstName=(name||'').split(' ')[0]||'';
  const lines=todo.map(t=>_TODO_LINE[t.key](closeK)).join('\n');
  return `היי ${firstName} 🙂\n${todo.length>1?'יש כמה דברים במערכת שמחכים לעדכון — אפשר לעשות את כולם באותה כניסה:':'יש דבר אחד במערכת שמחכה לעדכון:'}\n${lines}\nזה לוקח כמה דקות: https://tomcoani.github.io/financial-tracker/\nאם משהו לא מסתדר — אני כאן.`;
}
function adminSendTodoReminder(uid,via){
  const u=_adminUsers.find(x=>x.uid===uid);if(!u||!u.todo.length)return;
  const msg=adminTodoReminderText(u.name,u.todo,u.closeDue);
  if(via==='wa'){
    let digits=(u.phone||'').replace(/\D/g,'');if(digits.startsWith('0'))digits='972'+digits.slice(1);
    window.open((digits?'https://wa.me/'+digits+'?text=':'https://wa.me/?text=')+encodeURIComponent(msg),'_blank');
  }else window.open('mailto:'+u.email+'?subject='+encodeURIComponent(u.todo.length>1?'כמה עדכונים קטנים במערכת':'עדכון קטן במערכת')+'&body='+encodeURIComponent(msg),'_blank');
}
// the same text the monthly Make scenario sends
function adminCloseReminderText(name,k){
  const firstName=(name||'').split(' ')[0]||'';
  return `היי ${firstName}, ${_adminMonthName(k)} נגמר 🙂\nזה הזמן לסגור אותו במערכת — מעלים את קובץ העו"ש ואת פירוטי האשראי, ותוך 5 דקות רואים כמה חסכתם החודש.\nhttps://tomcoani.github.io/financial-tracker/\nאם משהו לא מסתדר — אני כאן.`;
}
function adminSendCloseReminder(email,name,via,phone,k){
  const msg=adminCloseReminderText(name,k);
  if(via==='wa'){
    let digits=(phone||'').replace(/\D/g,'');if(digits.startsWith('0'))digits='972'+digits.slice(1);
    window.open((digits?'https://wa.me/'+digits+'?text=':'https://wa.me/?text=')+encodeURIComponent(msg),'_blank');
  }else window.open('mailto:'+email+'?subject='+encodeURIComponent('סגירת '+_adminMonthName(k)+' — 5 דקות במערכת')+'&body='+encodeURIComponent(msg),'_blank');
}
function adminSendReminder(email,name,via,phone){
  const firstName=(name||'').split(' ')[0]||'';
  const msg=`היי ${firstName}, מקווה שהכל טוב! 🙂\nעבר קצת זמן מאז העדכון האחרון במערכת המעקב הפיננסי, ושווה להיכנס לעדכן את הנתונים כדי שנשמור על תמונה מדויקת.\nזה לוקח כמה דקות: https://tomcoani.github.io/financial-tracker/\nאם משהו לא ברור או שצריך עזרה — אני כאן.`;
  if(via==='wa'){
    // Normalize Israeli numbers: 050-1234567 → 972501234567
    let digits=(phone||'').replace(/\D/g,'');
    if(digits.startsWith('0'))digits='972'+digits.slice(1);
    const target=digits?'https://wa.me/'+digits+'?text=':'https://wa.me/?text=';
    window.open(target+encodeURIComponent(msg),'_blank');
  } else {
    window.open('mailto:'+email+'?subject='+encodeURIComponent('תזכורת קטנה — עדכון נתונים במערכת')+'&body='+encodeURIComponent(msg),'_blank');
  }
}

// Render the admin feedback inbox (newest first), each entry naming its sender.
function renderAdminFeedback(list){
  const el=document.getElementById('admin-feedback');
  const countEl=document.getElementById('admin-feedback-count');
  if(!el)return;
  if(!list.length){
    el.innerHTML='<p style="color:var(--t3);font-size:13px;text-align:right">אין הודעות משוב עדיין</p>';
    if(countEl)countEl.textContent='';
    return;
  }
  list.sort((a,b)=>new Date(b.date||0)-new Date(a.date||0));
  if(countEl)countEl.innerHTML=`<span style="background:var(--teal);color:#080c14;border-radius:10px;padding:1px 9px;font-size:12px;font-weight:800;margin-right:4px">${list.length}</span>`;
  el.innerHTML=list.map(f=>`
    <div style="border:1px solid var(--border);border-radius:10px;padding:12px 14px;margin-bottom:8px;background:var(--s1);text-align:right">
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:6px">
        <span style="font-size:13px;font-weight:700;color:var(--teal)">${esc(f.name)}</span>
        <span style="font-size:11px;color:var(--t3)">${esc(f.email)}${f.date?' · '+fmtDate(f.date):''}</span>
      </div>
      <div style="font-size:13px;color:var(--white);line-height:1.6;white-space:pre-wrap">${esc(f.message)}</div>
      <button onclick="adminDeleteFeedback('${f.uid}','${esc(f.date)}')"
        style="margin-top:8px;background:transparent;border:1px solid rgba(239,68,68,.3);color:#fca5a5;border-radius:7px;padding:3px 10px;font-family:var(--font);font-size:11px;font-weight:700;cursor:pointer">
        <i data-lucide="check" style="width:11px;height:11px;vertical-align:middle;margin-left:2px"></i> טופל — הסר
      </button>
    </div>`).join('');
  if(window.lucide)lucide.createIcons();
}
// Remove one feedback entry from a client's data doc (admin marks it handled).
async function adminDeleteFeedback(uid,dateIso){
  try{
    const ref=db.collection('users').doc(uid).collection('data').doc('main');
    const snap=await ref.get();
    if(!snap.exists)return;
    const fb=(snap.data().feedback||[]).filter(f=>String(f.date)!==String(dateIso));
    await ref.update({feedback:fb});
    renderAdmin();
  }catch(e){alert('שגיאה במחיקת המשוב: '+e.message);}
}

async function adminCreateUser(){
  const name=document.getElementById('new-user-name').value.trim();
  // Strip invisible Unicode bidi/zero-width chars that sneak in via copy-paste in RTL forms
  const email=document.getElementById('new-user-email').value
    .trim().replace(/[​-‏‪-‮⁦-⁩﻿]/g,'').toLowerCase();
  const status=document.getElementById('create-user-status');
  if(!name||!email){status.textContent='נא למלא שם ואימייל';status.style.color='var(--red)';return;}
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){status.textContent='אימייל לא תקין: '+email;status.style.color='var(--red)';return;}
  status.textContent='יוצר חשבון...';status.style.color='var(--t2)';
  // Use a secondary Firebase app instance so the admin session stays active
  // (createUserWithEmailAndPassword normally replaces the current auth user)
  const secondaryApp=firebase.apps.find(a=>a.name==='secondary')||
    firebase.initializeApp(firebase.app().options,'secondary');
  const secondaryAuth=secondaryApp.auth();
  try{
    const tempPass='TomAni'+Math.floor(Math.random()*9000+1000)+'!';
    const cred=await secondaryAuth.createUserWithEmailAndPassword(email,tempPass);
    await cred.user.updateProfile({displayName:name});
    // Save initial data — admin's Firestore rules allow writing to any user doc
    const newData=defData();
    newData.settings.displayName=name;
    newData.settings.email=email;
    await saveDataFS(cred.user.uid,newData);
    // Send password-set email with redirect back to the app
    await secondaryAuth.sendPasswordResetEmail(email,{url:'https://tomcoani.github.io/financial-tracker/',handleCodeInApp:false});
    await secondaryAuth.signOut();
    status.textContent='✓ חשבון נוצר! מייל הגדרת סיסמה נשלח ל-'+email+' — בדוק גם ספאם';
    status.style.color='var(--teal)';
    document.getElementById('new-user-name').value='';
    document.getElementById('new-user-email').value='';
    setTimeout(()=>renderAdmin(),1500);
  }catch(e){
    await secondaryAuth.signOut().catch(()=>{});
    if(e.code==='auth/email-already-in-use'){
      // Account was created in a previous attempt — just send the reset email
      try{
        await auth.sendPasswordResetEmail(email,{url:'https://tomcoani.github.io/financial-tracker/',handleCodeInApp:false});
        status.textContent='✓ חשבון כבר קיים — מייל הגדרת סיסמה נשלח ל-'+email+' — בדוק גם ספאם';
        status.style.color='var(--teal)';
        document.getElementById('new-user-name').value='';
        document.getElementById('new-user-email').value='';
        setTimeout(()=>renderAdmin(),1500);
      }catch(e2){
        status.textContent='שגיאה: '+fbErr(e2.code);
        status.style.color='var(--red)';
      }
    } else {
      status.textContent='שגיאה: '+fbErr(e.code);
      status.style.color='var(--red)';
    }
  }
}


// Each user can ONLY read/write their own data at:
//   /users/{their-uid}/data/main
// Admin (info@tomani.co) can read ALL users data
// This is enforced server-side by Firebase — client code cannot bypass it
// Rules (must be set in Firebase Console → Firestore → Rules):
/*
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null &&
        (request.auth.uid == userId ||
         request.auth.token.email == 'info@tomani.co');
    }
  }
}
*/

