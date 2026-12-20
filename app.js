'use strict';
(() => {
const M=Bins, {cash,shift,date,today,dayMode,job,balance}=M;
const $=s=>document.querySelector(s);
const page=$('.page'),top=$('.top'),nav=$('.bottom'),dialog=$('dialog'),flash=$('.flash');
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const icons={
 pencil:'M15 5l4 4M4 20l4-1L21 6a2.8 2.8 0 0 0-4-4L4 15l-1 6Z',
 home:'M3 10 12 3l9 7v10h-6v-7H9v7H3Z',
 users:'M16 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M9 3a4 4 0 1 0 .01 8A4 4 0 0 0 9 3M17 4a4 4 0 0 1 0 7m1 4q4 1 4 6',
 stats:'M4 20v-7h3v7H4Zm7 0V4h3v16h-3Zm7 0V9h3v11h-3Z',
 calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18',
 plus:'M5 12h14M12 5v14',moon:'M21 14a9.5 9.5 0 0 1-11-11 9.5 9.5 0 1 0 11 11Z',
 sun:'M12 7a5 5 0 1 0 .01 10A5 5 0 0 0 12 7M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 tick:'M4 12l5 5L20 6',close:'M5 5l14 14M5 19 19 5',drag:'M5 8h14M5 12h14M5 16h14',
 bin:'M3 6h18M9 6V3h6v3M5 6l2 15h10l2-15M9 13l2 2 4-5',
 more:'M4 12h.5m7.5 0h.5m7.5 0h.5',back:'M15 6l-6 6 6 6',next:'M9 6l6 6-6 6'
};
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
const b=(act,label,cls='',args='')=>'<button type="button" data-act="'+act+'" class="'+cls+'" '+args+'>'+label+'</button>';
const small=s=>'<small>'+s+'</small>';
const line=(a,c,cls='')=>'<div class="row item '+cls+'"><div class="person">'+a+'</div>'+c+'</div>';
const select=(name,label,opts,current)=>'<label>'+label+'<select name="'+name+'">'+Object.entries(opts).map(([k,v])=>'<option value="'+k+'" '+(current===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label>';
const field=(key,label,value,attrs='')=>'<label>'+label+'<input name="'+key+'" value="'+esc(value)+'" '+attrs+'></label>';
const check=(key,label,on)=>'<label class="check"><input name="'+key+'" type="checkbox" '+(on?'checked':'')+'>'+label+'</label>';
const amount='type="number" min="0" max="99999" step=".01" inputmode="decimal" required';
const quantity='type="number" min="1" max="99" inputmode="numeric"';
const format=(d,opts={weekday:'short',month:'short',day:'numeric'})=>date(d).toLocaleDateString('en-US',opts);
const cents=v=>Math.round(Number(v)*100);
const clone=d=>JSON.parse(JSON.stringify(d));
const storageKey='bins-v1', remote=location.protocol!=='file:';
const hosted=document.documentElement.hasAttribute('data-private-site');
const cloudflare=document.documentElement.hasAttribute('data-cloudflare-site');
// The private host handles sign-in. Never send local ledger data in this link.
const sharedURL='https://bins-rounds-liogrl9.perspectivespacela.chatgpt.site/';
const launchKey='bins-open-shared';
const openShared=()=>!remote&&localStorage.getItem(launchKey)==='yes';
// Only remember the destination. The host owns the login session and its expiry.
if(openShared()&&location.hash!=='#local'&&!new URLSearchParams(location.search).has('local')&&
   performance.getEntriesByType('navigation')[0]?.type!=='back_forward'&&navigator.onLine){
 location.assign(sharedURL);
}
const sharedLink=(label,cls)=>'<a class="shared-link '+cls+'" href="'+sharedURL+'" target="_blank" rel="noopener noreferrer">'+label+' ↗</a>';
let db=M.empty(), rev=0, day=today(),mode=dayMode(day),tab='home',period='week',month=day.slice(0,7)+'-01';
let practice=false,ready=false,busy=false,undo=null,timer,confirmAction=null,submitAction=null;
let lastToday=today();
let theme=localStorage.getItem('bins-appearance')||'auto';
const colorScheme=matchMedia('(prefers-color-scheme: dark)');
const dark=()=>theme==='dark'||theme==='auto'&&colorScheme.matches;
function applyTheme(){
 document.documentElement.dataset.theme=dark()?'dark':'light';
 $('meta[name="theme-color"]').content=dark()?'#0b0c0e':'#f2f2f7';
 const toggle=top.querySelector('[data-act=theme]');
 if(toggle)toggle.innerHTML=icon(dark()?'sun':'moon');
}
colorScheme.addEventListener('change',applyTheme);
const person=id=>db.people.find(p=>p.id===id);
const remaining=p=>balance(db,p);
const daily=p=>p.pricing==='daily';
const free=p=>p.pricing==='free'||daily(p)&&p.weeks.every(w=>!w.out&&!w.in);
const status=p=>{const n=remaining(p);return n>0?cash(n)+' owed':n<0?cash(-n)+' credit':free(p)?'Free':'Paid up'};
const currentCount=p=>M.flatRate(p,day,mode)||M.freeVisit(p,day,mode)?null:M.count(db,p,day,mode);
const charge=p=>M.chargeFor(p,day,mode,currentCount(p));
const routeTotal=list=>list.reduce((total,p)=>total+charge(p),0);
const route=()=>M.route(db,day,mode);
const pending=()=>route().filter(p=>!job(db,p,day,mode));
const segment=(opts,active,act)=>'<div class="segment">'+Object.entries(opts).map(([k,v])=>b(act+':'+k,v,'','aria-pressed="'+(active===k)+'"')).join('')+'</div>';
const group=html=>'<div class="group">'+html+'</div>';
const title=(text,action='',label='')=>'<div class="row head"><div>'+(label?'<div class="caption">'+label+'</div>':'')+'<h1>'+text+'</h1></div>'+action+'</div>';
const quickButton=()=>b('quick',icon('plus')+'Quick job','bubble');
function message(text,allow=false){
 clearTimeout(timer); flash.hidden=false;flash.innerHTML='<span>'+esc(text)+'</span>'+(allow?b('undo','Undo'):'');
 timer=setTimeout(()=>flash.hidden=true,5000);
}
function modal(title,html,action=null){
 if(dialog.open)dialog.close();
 submitAction=action;
 dialog.innerHTML='<div class="row head"><h2 id="dialog-title">'+esc(title)+'</h2>'+b('close',icon('close'),'theme','aria-label="Close"')+'</div>'+
 (action?'<form class="stack">'+html+'</form>':'<div class="stack">'+html+'</div>')+'<div role="alert" class="danger" id="error"></div>';
 dialog.showModal();dialog.scrollTop=0;
 fitDialog();
}
// Keep the form inside the part of the screen above the on-screen keyboard.
function fitDialog(){
 const view=window.visualViewport;
 if(!view||!dialog.open||view.scale!==1)return;
 dialog.style.setProperty('--view-height',view.height+'px');
 dialog.style.setProperty('--view-top',view.offsetTop+'px');
}
window.visualViewport?.addEventListener('resize',fitDialog);
window.visualViewport?.addEventListener('scroll',fitDialog);
const submit=label=>'<button type="submit" class="primary wide">'+label+'</button>';
function confirmBox(label,body,go,fn){
 confirmAction=fn;modal(label,body+b('confirm',go,'primary wide')+b('close','Cancel'));
}
function error(e){
 if(dialog.open)$('#error').textContent=e.message;else message(e.message);
}
async function api(path,body){
 const r=await fetch('/api/'+path,{cache:'no-store',method:body?'POST':'GET',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
 if(r.status===401){login();throw Error('Sign in to use your shared records.')}
 if(r.status===409)throw Error('Another device saved first. Reload before retrying.');
 if(!r.ok)throw Error('Could not save or load your records. Check the server.');
 return r.json();
}
function login(){
 ready=false;dialog.close();top.innerHTML=nav.innerHTML='';
 $('.screen').classList.remove('ready');
 if(cloudflare){
  page.innerHTML='<div class="group empty">'+icon('bin')+'<h1>Bins</h1><a href="/">Sign in again</a></div>';
  return;
 }
 if(hosted){
  page.innerHTML='<div class="group empty">'+icon('bin')+'<h1>Bins</h1><a href="/signin-with-chatgpt?return_to=%2F" target="_top">Continue with ChatGPT</a>'+small('Choose Continue with Google on the next screen.')+'</div>';
  return;
 }
 page.innerHTML='<div class="group empty">'+icon('bin')+'<h1>Bins</h1><form class="stack" id="login">'+field('key','Private access key','','type="password" required autocomplete="current-password"')+submit('Sign in')+'</form><span class="danger" role="alert" id="login-error"></span></div>';
}
async function load(refresh=false){
 if(practice||busy||refresh&&(!ready||dialog.open||document.hidden))return;
 try{
  const snap=remote?await api('records'):JSON.parse(localStorage.getItem(storageKey)||'null')||{revision:0,data:M.empty()};
  if(practice||busy||refresh&&(dialog.open||snap.revision<=rev))return;
  if(!M.valid(snap.data))throw Error('Invalid data. Existing records were left untouched.');
  rev=snap.revision;db=snap.data;ready=true;undo=null;render();
  if(refresh)message('Updated from another window or device.');
 }catch(e){
  if(refresh){if(ready)message(e.message);return}
  if(!$('#login')&&!page.querySelector('a'))page.innerHTML='<div class="stack"><h2>Records unavailable</h2>'+esc(e.message)+b('reload','Try again','primary')+'</div>';
 }
}
async function commit(fn,label,canUndo=true){
 if(busy||!ready)return;
 busy=true;
 const old=clone(db);
 try{
  fn();
  if(!M.valid(db))throw Error('Check your entries and try again.');
  if(!practice){
   if(remote){const response=await api('records',{revision:rev,data:db});rev=response.revision}
   else{
    const snap=JSON.parse(localStorage.getItem(storageKey)||'null');
    if((snap?.revision||0)!==rev)throw Error('Changes in another window. Reload before retrying.');
    localStorage.setItem(storageKey,JSON.stringify({revision:rev+1,data:db}));rev++;
   }
  }
  undo=canUndo?old:null;dialog.close();render();
  if(label)message(label,canUndo);else flash.hidden=true;
 }catch(e){db=old;error(e)}
 finally{busy=false}
}
function setDay(s,direction){
 if(!M.isDay(s))return;
 day=s;mode=direction||dayMode(day);
 if(tab==='round'&&mode==='balances'){
  const hasReturn=db.people.some(p=>p.once&&p.returnDay===day)||db.events.some(e=>e.date===day&&e.type==='in');
  mode=hasReturn?'in':'out';
 }
 month=day.slice(0,7)+'-01';render();
}
function render(){
 if(!ready)return;
 $('.screen').classList.add('ready');
 applyTheme();
 top.innerHTML='<label class="date">'+icon('calendar')+format(day,{weekday:'short',month:'short',day:'numeric',year:'numeric'})+'<input aria-label="Change date" id="day" type="date" value="'+day+'"></label><div class="row">'+
 (day!==today()?b('today','Today','quiet'):'')+b('theme',icon(dark()?'sun':'moon'),'theme','aria-label="Change color theme"')+b('settings',icon('more'),'theme','aria-label="Settings and backup"')+'</div>';
 const activeTab=tab==='round'?'calendar':tab;
 nav.innerHTML='<div class="brand" aria-hidden="true">'+icon('bin')+'Bins</div>'+Object.entries({home:'Home',users:'Customers',calendar:'History',stats:'Stats'}).map(([k,v])=>b('tab:'+k,icon(k)+v,'','aria-pressed="'+(activeTab===k)+'"')).join('');
 page.dataset.tab=tab;
 page.innerHTML=(practice?'<div class="notice row head">Practice · sample data'+b('exit','Exit practice')+'</div>':'')+({home,users,calendar,round,stats}[tab])();
}
function home(){
 const local=!practice&&!remote;
 const heading=(local?'<div class="row local-access"><span class="caption">This device only</span>'+sharedLink(openShared()?'Open shared Bins':'Sign in with Google','quiet')+'</div>':'')+
  title(({balances:'Balances',out:'Take out',in:'Bring in'})[mode],quickButton(),practice?'Sample route':remote?'Shared records':'');
 const modes=segment({balances:'Balances',out:'Take out',in:'Bring in'},mode,'mode');
 if(!db.people.length)return heading+modes+'<div class="group empty under">'+icon('bin')+'<h2>Start your route</h2><p class="muted">Add your first customer or try a sample round. Practice stays separate from your records.</p>'+b('add','Add customer','primary wide')+b('practice','Try five sample customers','soft wide')+'</div>';
 return heading+modes+(mode==='balances'?balances():stops());
}
function balanceButton(p){
 const due=remaining(p);
 const amount=due>0?cash(due):status(p);
 return b('adjust:'+p.id,'<span>'+amount+'</span>'+icon('pencil'),'balance-edit','aria-label="Edit balance for '+esc(p.name)+', '+amount+'"');
}
function balances(){
 const people=db.people.filter(p=>!p.archived&&!p.once||remaining(p)!==0);
 const owed=people.reduce((n,p)=>n+Math.max(0,remaining(p)),0);
 const rows=people.map(p=>{
  const due=remaining(p),late=M.paymentDue(db,p,today());
  return line(b('detail:'+p.id,'<div><div class="name">'+esc(p.name)+'</div>'+small(late?'<span class="due">2 months · payment due</span>':p.once?'Quick job':p.archived?'Archived':rateLabel(p))+'</div>','link'),
    balanceButton(p)+(due>0?b('pay:'+p.id,'Pay','soft'):''));
 }).join('');
 return '<div class="summary">'+small('Total outstanding now')+'<div class="big">'+cash(owed)+'</div></div>'+group(rows||'<div class="item">All settled</div>')+b('add',icon('plus')+'Add customer','wide under');
}
function rateLabel(p){
 if(free(p))return 'Free';
 if(p.once)return 'Quick job';
 const {out:thu,in:fri}=M.prices(p,day);
 return [thu!==null?'Thu '+cash(thu):'',fri!==null?'Fri '+cash(fri):''].filter(Boolean).join(' · ')||'Off this week';
}
function yesNoStop(p,name,isFree){
 const label=esc(p.name),price=cash(charge(p));
 const more=isFree?'':b('more:'+p.id,'Charge more','skip charge-more','aria-label="Charge more for '+label+'"');
 const info='<div class="bin-info"><div class="who">'+name+small(isFree?'Free':price+' flat')+'</div>'+more+'</div>';
 const buttons=b('yes:'+p.id,'Yes','bin-choice suggested','aria-label="Yes, '+label+', '+price+'"')+
  b('skip:'+p.id,'No','bin-choice','aria-label="No, '+label+', $0"');
 return '<div class="item bin-stop">'+info+'<div class="bin-options flat-options" role="group" aria-label="Visit for '+label+'">'+buttons+'</div></div>';
}
function stops(){
 const list=route(), open=pending(),done=list.length-open.length;
 if(!list.length)return '<div class="group empty under"><h2>No scheduled stops</h2>'+b('add','Add customer','primary')+'</div>';
 const total=list.reduce((n,p)=>n+(job(db,p,day,mode)?.cents||0),0);
 const rows=list.map(p=>{
  const e=job(db,p,day,mode);
  const name='<div class="name">'+esc(p.name)+'</div>';
  const flat=M.flatRate(p,day,mode),isFree=M.freeVisit(p,day,mode);
  if(e){
   const result=flat||isFree?(e.skip||e.count===0?'No':'Yes')+' · '+cash(e.cents):
    e.skip||(e.count!=null?e.count+' '+(e.count===1?'bin':'bins')+' · ':'')+cash(e.cents);
   const details=e.skip||isFree?'<span class="good">'+icon('tick')+result+'</span>':
    flat?b('more:'+p.id,icon('tick')+result+icon('pencil'),'good edit-visit','aria-label="Charge more for '+esc(p.name)+', '+result+'"'):
    b('visit:'+p.id,icon('tick')+result+icon('pencil'),'good edit-visit','aria-label="Edit visit for '+esc(p.name)+', '+result+'"');
   return '<div class="item bin-stop logged-stop"><div class="bin-info">'+name+
     b('remove:'+e.id,'Undo','skip')+'</div>'+details+'</div>';
  }
  if(flat||isFree)return yesNoStop(p,name,isFree);
  const rate=M.byBin(p,day,mode)?cash(daily(p)?100:p.rate)+'/bin':charge(p)?cash(charge(p))+' flat':'Free';
  const actions=(mode==='in'&&p.oftenIn?b('already:'+p.id,'Already in','skip'):'')+b('skip:'+p.id,'Skip','skip');
  const info='<div class="bin-info"><div class="who">'+name+
   b('visit:'+p.id,rate+icon('pencil'),'visit-rate','aria-label="Custom visit for '+esc(p.name)+', '+rate+'"')+
    '</div><div class="row bin-actions">'+actions+'</div></div>';
  const suggested=M.suggestedCount(db,p,day,mode);
  const buttons=[0,1,2,3,4,5].map(n=>{
   const value=M.chargeFor(p,day,mode,n);
   const usual=n===suggested;
   return b('bins:'+p.id+':'+n,n,usual?'bin-choice suggested':'bin-choice','aria-label="'+esc(p.name)+', '+n+' '+(n===1?'bin':'bins')+', '+cash(value)+(usual?', suggested':'')+'"');
  }).join('');
  return '<div class="item bin-stop">'+info+'<div class="bin-options" role="group" aria-label="Bins moved for '+esc(p.name)+'">'+buttons+'</div></div>';
 }).join('');
 return '<div class="summary"><div class="row" aria-live="polite"><b>'+done+' of '+list.length+' stops</b><span>'+cash(total)+' logged</span></div><div class="track"><div style="width:'+100*done/list.length+'%"></div></div></div><div class="group route-list">'+rows+'</div>'+
 (open.length?b('all','Complete '+(done?'remaining':'all')+' · '+cash(routeTotal(open)),'primary wide under'):'<div class="center good wide under">'+icon('tick')+'Round complete</div>')+
 (mode==='out'?b('tomorrow','Bring in · '+format(shift(day,1))+icon('next'),'wide under'):'');
}
function finish(list,skip='',number,override=null){
 const sum=list.reduce((s,p)=>s+(override??M.chargeFor(p,day,mode,number??currentCount(p))),0);
 const label=list.length===1?null:'Saved '+list.length+' stops · '+cash(sum);
 commit(()=>list.forEach(p=>M.record(db,p,day,mode,number??currentCount(p),skip,override)),label);
}
function chargeMore(p){
 const existing=job(db,p,day,mode);
 const base=Math.max(charge(p),existing?.cents||0);
 modal('Charge more · '+p.name,
  small('Current charge '+cash(base)+'. Enter a higher total for this visit only.')+
  field('price','New total ($)','',amount.replace('min="0"','min="'+(base+1)/100+'"'))+
  submit(existing?'Update visit':'Log visit'),f=>{
   const total=cents(f.price);
   if(total<=base)throw Error('Enter a total above '+cash(base)+'.');
   commit(()=>M.raiseVisit(db,p,day,mode,total),'Visit saved · '+cash(total));
  });
 dialog.querySelector('input').focus();
}
function customVisit(p){
 const existing=job(db,p,day,mode);
 const n=existing?existing.count:M.suggestedCount(db,p,day,mode);
 const price=existing?existing.cents:M.chargeFor(p,day,mode,n);
 modal(p.name,field('bins','Bins moved',n,quantity.replace('min="1"','min="0"')+(existing&&n===null?'':' required'))+
  field('price','Charge for this visit ($)',price/100,amount)+
  small('Your usual prices stay the same.')+submit(existing?'Save changes':'Log visit'),f=>{
   if(!existing)return finish([p],'',+f.bins,cents(f.price));
   commit(()=>{
    const entry=db.events.find(e=>e.id===existing.id);
    entry.count=f.bins?+f.bins:null;
    entry.cents=cents(f.price);
   },'Visit updated');
  });
 const fields=dialog.querySelector('form').elements;
 fields.price.readOnly=n===0;
 let custom=false;
 fields.price.oninput=()=>custom=true;
 fields.bins.oninput=()=>{
  fields.price.readOnly=fields.bins.valueAsNumber===0;
  if(fields.price.readOnly)custom=false;
  if(!custom&&fields.bins.value)fields.price.value=M.chargeFor(p,day,mode,+fields.bins.value)/100;
 };
}
function bulk(){
 const list=pending();
 if(!list.length)return;
 const rows=list.map(p=>{
  const n=currentCount(p);
  return line(esc(p.name)+(n?small(n+(n===1?' bin':' bins')):''),cash(charge(p)));
 }).join('');
 const total=routeTotal(list);
 const warning=mode==='in'&&list.some(p=>p.oftenIn)?'<div class="notice">Check '+list.filter(p=>p.oftenIn).map(p=>esc(p.name)).join(', ')+' before charging. If the bins were already in, cancel and tap “Already in”.</div>':'';
 confirmBox('Complete '+list.length+' stops?',small(format(day)+' · '+(mode==='out'?'Take out':'Bring in'))+warning+group(rows),'Confirm · '+cash(total),()=>finish(list));
}
function users(){
 const people=db.people.filter(p=>!p.once&&!p.archived),others=db.people.filter(p=>p.archived||p.once);
 const row=(p,active)=>'<div class="row item" data-person="'+p.id+'">'+(active?b('move:'+p.id,icon('drag'),'handle','aria-label="Move '+esc(p.name)+'"'):'')+
 b('detail:'+p.id,'<div><div class="name">'+esc(p.name)+'</div>'+small(p.archived?'Archived':rateLabel(p))+'</div>','link')+balanceButton(p)+'</div>';
 return title('Customers',b('add',icon('plus')+'Add','bubble'))+
 (people.length?'<div class="stack">'+small('Drag the handles to set your walking order.')+group(people.map(p=>row(p,true)).join(''))+'</div>':b('add','Add a regular customer','primary wide'))+
 (others.length?'<details class="under"><summary>Quick jobs and archived customers ('+others.length+')</summary>'+group(others.slice().reverse().map(p=>row(p,false)).join(''))+'</details>':'');
}
function edit(p){
 // On weekends, show the upcoming service week. A selected past Thursday
 // still anchors that date's cycle for backdated work.
 const thu=shift(M.monday(day),[0,6].includes(date(day).getDay())?10:3);
 const next=shift(thu,7);
 const first=p?M.prices(p,thu):{out:null,in:null};
 const second=p?M.prices(p,next):first;
 const alternating=first.out!==second.out;
 const shortDate=d=>format(d,{month:'short',day:'numeric'});
 const priceField=(key,label,value)=>'<label class="fee"><span>'+label+'</span><span class="fee-box"><span aria-hidden="true">$</span><input name="'+key+'" aria-label="'+label+'" value="'+(value===null?'':value/100)+'" placeholder="—" '+amount.replace(' required','')+'></span></label>';
 modal(p?'Edit customer':'Add customer',
  field('name','Name',p?.name,'required maxlength="50" autocomplete="off" placeholder="Customer or household"')+
  (p?'':field('opening','Already owed ($)','','placeholder="0.00" '+amount.replace(' required','')))+
  '<div class="stack rates">'+
   '<div class="fee-day"><h3>Thursday</h3>'+small('Take out')+'</div>'+
   '<div class="col" id="outgoing">'+priceField('thu','Thursday charge',first.out)+priceField('other','Next Thursday charge',second.out)+'</div>'+
   '<div class="row">'+check('alternate','Alternate Thursdays',alternating)+b('swap','Swap prices','quiet','id="swap"')+'</div>'+
   '<div class="fee-day rule"><h3>Friday</h3>'+small('Bring in · every week')+'</div>'+
   priceField('fri','Friday charge',first.in)+
   '<div class="rule" id="totals" aria-live="polite"></div>'+
  '</div>'+
  small('Leave a day blank for no visit. Enter $0 for a free visit.')+
  check('flatVisit','Same price for any number of bins',p?.pricing==='flat'||p?.flatVisit)+
  '<details class="options"><summary>More options</summary><div class="stack">'+
  check('oftenIn','Show “Already in” shortcut',p?.oftenIn)+field('note','Address or notes',p?.note,'maxlength="200"')+'</div></details>'+
  submit(p?'Save changes':'Add customer')+(p?b('archive:'+p.id,p.archived?'Restore to route':'Archive customer','danger'):''),
  f=>{
   const name=f.name.trim();if(!name)throw Error('Enter a name.');
   const weeks=readWeeks();
   if(!weeks.some(w=>w.out!==null||w.in!==null))throw Error('Enter a price for at least one day. Use $0 for a free stop.');
   const info={name,note:f.note.trim(),oftenIn:!!f.oftenIn};
   const changed=!p||!!f.flatVisit!==!!(p.flatVisit||p.pricing==='flat')||alternating!==!!f.alternate||first.out!==weeks[0].out||first.in!==weeks[0].in||
    (f.alternate&&second.out!==weeks[1].out);
   if(changed)Object.assign(info,{pricing:'daily',weeks,weekOf:thu,flatVisit:!!f.flatVisit});
   commit(()=>{
    if(p){Object.assign(p,info);}
    else{
     const added={...info,anchor:day,id:M.id()};
     db.people.push(added);
     if(cents(f.opening)>0)M.adjust(db,added,today(),cents(f.opening),'Opening balance');
    }
   },p?'Changes saved':'Customer added');
  });
 const form=dialog.querySelector('form'), fields=form.elements;
 const {thu:primary,other,fri,alternate}=fields;
 const get=input=>input.value===''?null:cents(input.value);
 function readWeeks(){
  const weeks=[{out:get(primary),in:get(fri)}];
  if(alternate.checked)weeks.push({out:get(other),in:get(fri)});
  return weeks;
 }
 function update(){
  const alt=alternate.checked;
  other.disabled=!alt;other.closest('label').hidden=!alt;
  $('#swap').hidden=!alt;
  $('#outgoing').classList.toggle('single',!alt);
  primary.closest('label').firstElementChild.textContent=alt?shortDate(thu):'Every week';
  other.closest('label').firstElementChild.textContent=shortDate(next);
  const weeks=readWeeks();
  $('#totals').innerHTML=weeks.map((w,i)=>{
   const start=i?next:thu;
   const label=alt?shortDate(start)+' – '+shortDate(shift(start,1)):'Weekly total';
   const total=w.out===null&&w.in===null?'No visit':cash((w.out||0)+(w.in||0));
   return '<div class="row"><span>'+label+'</span><b>'+total+'</b></div>';
  }).join('');
 }
 let initialized=alternating;
 alternate.onchange=()=>{
  if(alternate.checked&&!initialized){
   if(primary.value==='')primary.value='2';
   other.value=primary.value==='3'?'2':'3';
   if(fri.value===''&&!p)fri.value='3';
   initialized=true;
  }
  update();
 };
 $('#swap').onclick=()=>{[primary.value,other.value]=[other.value,primary.value];update()};
 form.oninput=update;
 update();
}
function quick(){
 modal('Quick job',small(format(day))+
 field('name','Name (optional if settled today)','','maxlength="50"')+
 select('service','Work',{out:'Taken out',both:'Taken out + return tomorrow',in:'Brought in'},mode==='in'?'in':'out')+
 '<div class="col">'+field('count','Bins',1,quantity+' required')+field('total','Charge for this visit ($)',1,amount)+'</div>'+
 '<div id="nextvisit" class="notice" hidden></div>'+
 select('method','Payment',{Unpaid:'Unpaid',Cash:'Cash',Venmo:'Venmo'},'Unpaid')+submit('Save job'),
 f=>{
  const both=f.service==='both',n=+f.count,total=cents(f.total),name=f.name.trim();
  if(!name&&(both||f.method==='Unpaid'&&total>0))throw Error('Use a name so you can find this job later.');
  const p={id:M.id(),name:name||'Walk-up',once:true,service:f.service,pricing:'per',rate:100,count:n,alt:0,anchor:day,fixedIn:0,note:'',returnDay:both?shift(day,1):''};
  commit(()=>{
   db.people.push(p);M.record(db,p,day,both?'out':f.service,n,'',total);
   if(total&&f.method!=='Unpaid')M.pay(db,p,day,total,f.method);
  },both?'Job saved and return scheduled':'Quick job saved');
 });
 const els=dialog.querySelector('form').elements;
 function update(){
  $('#nextvisit').hidden=els.service.value!=='both';
  $('#nextvisit').textContent='Return on '+format(shift(day,1))+' · $1 per bin when completed.';
 }
 els.count.oninput=()=>{els.total.value=els.count.value};els.service.onchange=update;update();
}
function payment(p){
 const due=remaining(p);
 modal('Payment · '+p.name,'<div class="notice">'+status(p)+'</div>'+
 field('amount','Amount received ($)',due>0?(due/100).toFixed(2):'',amount.replace('min="0"','min="0.01"'))+
 field('paidOn','Payment date',today(),'type="date" required max="'+today()+'"')+
  '<div id="extra" hidden>'+check('tip','Keep the change as a tip',false)+'</div>'+
  '<div class="notice" id="outcome" aria-live="polite"></div><div class="actions"><button type="submit" class="primary" value="Cash">Cash</button><button type="submit" class="primary" value="Venmo">Venmo</button></div>',
 (f,method)=>commit(()=>M.pay(db,p,f.paidOn,cents(f.amount),method||'Cash',!!f.tip),'Payment recorded'));
 const inp=dialog.querySelector('[name=amount]');
 const keep=dialog.querySelector('[name=tip]');
 function update(){
  const paid=cents(inp.value),extra=Math.max(0,paid-Math.max(0,due));
  $('#extra').hidden=!extra;
  if(!extra)keep.checked=false;
  const tip=keep.checked?extra:0,after=due-paid+tip;
  $('#outcome').textContent=(after===0?'Paid in full':after>0?cash(after)+' still owed':cash(-after)+' credit after payment')+
    (tip?' · '+cash(tip)+' tip':'');
 }
 inp.oninput=keep.onchange=update;update();
}
function adjustBalance(p){
 const current=remaining(p);
 modal('Edit balance · '+p.name,
  '<div class="notice">Current balance · '+status(p)+'</div>'+
  field('target','New balance ($)',Math.abs(current)/100,amount)+
  '<div class="row">'+check('credit','Customer has credit',current<0)+b('zero','Set to $0','quiet','id="zero"')+'</div>'+
  field('reason','Reason (optional)','','maxlength="160" placeholder="e.g. Waived $2"')+
  small('This updates what they owe. It does not record a payment.')+
  submit('Save balance'),f=>{
   const target=cents(f.target)*(f.credit?-1:1);
   commit(()=>M.adjust(db,p,today(),target,f.reason),'Balance updated');
  });
 const fields=dialog.querySelector('form').elements;
 $('#zero').onclick=()=>{fields.target.value=0;fields.credit.checked=false};
 fields.target.focus();fields.target.select();
}
function eventText(e){
 if(e.type==='payment')return e.method+' payment'+(e.tip?' · includes '+cash(e.tip)+' tip':'');
 if(e.type==='adjustment')return 'Balance adjustment'+(e.reason?' · '+esc(e.reason):'');
 return (e.type==='out'?'Take out':'Bring in')+(e.skip?' · '+e.skip:e.count!=null?' · '+e.count+' bin'+(e.count===1?'':'s'):'');
}
function historyRows(events,byPerson=false){
 return group(events.slice().reverse().sort((a,b)=>b.date.localeCompare(a.date)).map(e=>line(
 '<b>'+esc(byPerson?format(e.date,{month:'short',day:'numeric',year:'numeric'}):person(e.person).name)+'</b>'+small(eventText(e)),
 '<span>'+(e.type==='payment'?'−':e.type==='adjustment'&&e.cents>0?'+':'')+cash(e.cents)+'</span>'+b('reverse:'+e.id,'Undo','quiet'))).join('')||'<div class="item muted">No entries yet</div>');
}
function detail(p){
 modal(p.name,'<div class="row wrap"><div class="big">'+status(p)+'</div>'+b('adjust:'+p.id,'Edit balance','quiet')+'</div>'+small(esc(p.note))+
 '<div class="actions">'+b('pay:'+p.id,'Record payment','primary')+(!p.once?b('edit:'+p.id,'Edit','soft'):'')+'</div>'+
 '<h3>History</h3>'+historyRows(M.activity(db,p),true));
}
function round(){
 const events=db.events.filter(e=>e.date===day);
 return '<div class="row head">'+b('tab:calendar',icon('back')+'History','quiet')+quickButton()+'</div>'+
  title(format(day))+segment({out:'Take out',in:'Bring in'},mode,'mode')+stops()+
  (events.length?'<div class="stack under"><h3>Recorded on '+format(day)+'</h3>'+historyRows(events)+'</div>':'');
}
function calendar(){
 const offset=date(month).getDay();
 const cells=Array.from({length:offset},()=>'<span></span>');
 const start=db.people.filter(p=>!p.once&&!p.archived).map(p=>p.anchor).sort()[0];
 const logged=new Set(db.events.map(e=>e.date));
 for(let d=month;d.slice(0,7)===month.slice(0,7);d=shift(d,1)){
  const direction=dayMode(d);
  const missing=d<today()&&direction!=='balances'&&start&&d>=start&&M.route(db,d,direction).some(p=>p.anchor<=d&&!job(db,p,d,direction));
  cells.push(b('day:'+d,date(d).getDate()+(missing?'<small>!</small>':logged.has(d)?'<small>•</small>':''),(day===d?'selected ':'')+(missing?'missing':logged.has(d)?'logged':''),'aria-label="'+format(d)+(missing?', check stops':'')+'"'));
 }
 return title('History')+'<div class="stack">'+group('<div class="row">'+b('month:-1',icon('back'),'','aria-label="Previous month"')+'<h3>'+format(month,{month:'long',year:'numeric'})+'</h3>'+b('month:1',icon('next'),'','aria-label="Next month"')+'</div><div class="calendar">'+[...'SMTWTFS'].map(k=>'<small class="day">'+k+'</small>').join('')+cells.join('')+'</div><div class="item muted">• Logged &nbsp; ! Check missing stops</div>')+
 '<div class="row"><h3>'+format(day)+'</h3>'+b('day:'+day,'Log work '+icon('next'),'quiet')+'</div>'+historyRows(db.events.filter(e=>e.date===day))+'</div>';
}
function stats(){
 const since={week:M.monday(day),month:day.slice(0,7)+'-01',year:day.slice(0,4)+'-01-01',all:'0000'}[period];
 const until={week:shift(M.monday(day),7),month:M.plusMonths(day.slice(0,7)+'-01',1),year:(date(day).getFullYear()+1)+'-01-01',all:'9999'}[period];
 const events=db.events.filter(e=>e.date>=since&&e.date<until);
 const payments=events.filter(e=>e.type==='payment'),received=M.sum(payments),earned=M.sum(events.filter(e=>e.type==='out'||e.type==='in'));
 const tips=payments.reduce((total,e)=>total+(e.tip||0),0);
 const owed=db.people.reduce((a,p)=>a+Math.max(remaining(p),0),0);
 return title('Stats')+'<div class="stack">'+segment({week:'Week',month:'Month',year:'Year',all:'All time'},period,'period')+
 (period!=='all'?small(format(since)+' – '+format(shift(until,-1),{month:'short',day:'numeric',year:'numeric'})):'')+
 '<div class="group pad">'+small('Payments received')+'<div class="big">'+cash(received)+'</div>'+(tips?small('Includes '+cash(tips)+' in tips'):'')+'</div>'+
 group(line('Cash',cash(M.sum(payments.filter(e=>e.method==='Cash'))))+line('Venmo',cash(M.sum(payments.filter(e=>e.method==='Venmo'))))+line('<b>Your 50% of payments</b>','<b>'+cash(Math.round(received/2))+'</b>'))+
 group(line('Service charges',cash(earned))+line('Your 50% of charges',cash(Math.round(earned/2))))+
 group(line('Outstanding now'+small('All customers, all dates'),'<b>'+cash(owed)+'</b>'))+b('csv','Export all records (.csv)','soft wide')+'</div>';
}
function download(content,mime,ext){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([content],{type:mime}));
 a.download=(practice?'practice-':'')+'bins-'+today()+'.'+ext;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
function csv(){
 const rows=[['Date','Customer','Job','Type','Bins','Status','Charge ($)','Payment ($)','Method','Current balance ($)','Tip included ($)','Balance adjustment ($)','Reason']];
 db.events.slice().sort((a,b)=>a.date.localeCompare(b.date)).forEach(e=>{
  const p=person(e.person);
  rows.push([e.date,p.name,p.once?'One-off':'Regular',e.type,e.count??'',e.skip||'',e.type==='in'||e.type==='out'?(e.cents/100).toFixed(2):'',e.type==='payment'?(e.cents/100).toFixed(2):'',e.method||'','',e.tip?(e.tip/100).toFixed(2):'',e.type==='adjustment'?e.cents/100:'',e.reason||'']);
 });
 db.people.forEach(p=>rows.push(['',p.name,'Balance','','','','','','',remaining(p)/100,'','','']));
 const quote=x=>'"'+(typeof x==='string'&&/^\s*[=+@-]/.test(x)?"'":'')+String(x).replaceAll('"','""')+'"';
 download('\uFEFF'+rows.map(r=>r.map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8','csv');
}
function settings(){
 modal('Settings','<h3>Appearance</h3>'+segment({auto:'System',light:'Light',dark:'Dark'},theme,'appearance')+
 (!practice&&!remote?sharedLink(openShared()?'Open shared Bins':'Sign in with Google','primary wide')+
  small('Choose Continue with ChatGPT, then Continue with Google. This browser will open shared Bins next time. Your local copy stays separate.')+
  check('openShared','Open shared Bins automatically',openShared()):'')+
 '<div class="notice">'+(practice?'Practice uses temporary sample records.':remote?'Shared records · saved on your server.':'Saved only in this browser on this device. Export a backup before changing browsers or clearing site data.')+'</div>'+
 (undo?b('undo','Undo last change','soft wide'):'')+
 b('csv','Export all records (.csv)','soft wide')+
 (practice?b('exit','Exit practice','primary wide'):b('backup','Download backup (.json)','soft wide')+
 '<label>Restore from backup<input type="file" id="restore" accept=".json,application/json"></label>'+
 b('practice','Try practice mode','wide')+(remote?b('logout','Sign out','danger wide'):''))+
 small('Bins · v1.0'));
}
function startPractice(){
 flash.hidden=true;
 practice=true;db=M.example(today());undo=null;dialog.close();tab='home';
 const base=shift(M.monday(today()),3);
 for(const p of db.people){
  const weeks=[M.prices(p,base)];
  if(p.alt)weeks.push(M.prices(p,shift(base,7)));
  Object.assign(p,{pricing:'daily',weekOf:base,weeks,flatVisit:p.pricing==='flat'});
 }
 setDay(base);
 if(date(today()).getDay()===5)setDay(today());
}
function move(id,target){
 if(!target||id===target)return;
 commit(()=>{
  const to=db.people.findIndex(p=>p.id===target),from=db.people.findIndex(p=>p.id===id);
  if(from<0||to<0)throw Error('Stop not found.');
  db.people.splice(to,0,...db.people.splice(from,1));
 },'Route reordered');
}
function reorder(id){
 const list=db.people.filter(p=>!p.archived&&!p.once),index=list.findIndex(p=>p.id===id);
 modal('Move '+person(id).name,(index>0?b('moveTo:'+id+':'+list[index-1].id,'Move up','soft'):'')+
 (index<list.length-1?b('moveTo:'+id+':'+list[index+1].id,'Move down','soft'):'')+b('close','Done'));
}
let drag=null, ignoreClick=false;
page.addEventListener('pointerdown',e=>{
 const grip=e.target.closest('.handle');if(!grip||busy)return;
 ignoreClick=false;grip.setPointerCapture(e.pointerId);
 drag={from:grip.closest('[data-person]'),y:e.clientY};
});
page.addEventListener('pointermove',e=>{
 if(!drag||Math.abs(drag.y-e.clientY)<5&&!drag.over)return;
 const over=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-person]');
 drag.from.classList.add('drag');drag.over?.classList.remove('dragover');
 drag.over=over;over?.classList.add('dragover');
});
function endDrag(e){
 if(!drag)return;
 const {from,over}=drag;drag=null;from.classList.remove('drag');over?.classList.remove('dragover');
 if(e.type==='pointerup'&&over){ignoreClick=true;setTimeout(()=>ignoreClick=false,300);move(from.dataset.person,over.dataset.person)}
}
page.addEventListener('pointerup',endDrag);
page.addEventListener('pointercancel',endDrag);
document.addEventListener('click',async event=>{
 if(!remote&&event.target.closest('a.shared-link')){
  localStorage.setItem(launchKey,'yes');
  if(dialog.open)dialog.close();
  setTimeout(render,0);
  return;
 }
 const button=event.target.closest('[data-act]');if(!button||busy)return;
 const [act,key,param]=button.dataset.act.split(':');
 const p=person(key);
 try{
 switch(act){
 case 'reload':location.reload();break;
 case 'close':dialog.close();break;
 case 'confirm':confirmAction();break;
 case 'mode':mode=key;render();break;
 case 'period':period=key;render();break;
 case 'tab':tab=key;render();window.scrollTo(0,0);break;
 case 'today':setDay(today());break;
 case 'tomorrow':setDay(shift(day,1),'in');window.scrollTo(0,0);break;
 case 'day':tab='round';setDay(key);window.scrollTo(0,0);break;
 case 'month':month=M.plusMonths(month,+key);render();break;
 case 'theme':case 'appearance':
  theme=act==='theme'?(dark()?'light':'dark'):key;
  localStorage.setItem('bins-appearance',theme);render();if(dialog.open)settings();break;
 case 'settings':settings();break;
 case 'bins':finish([p],'',Number(param));break;
 case 'yes':finish([p]);break;
 case 'more':chargeMore(p);break;
 case 'visit':customVisit(p);break;
 case 'skip':finish([p],'Skipped');break;
 case 'already':finish([p],'Already in');break;
 case 'all':bulk();break;
 case 'remove':commit(()=>db.events=db.events.filter(e=>e.id!==key),null);break;
 case 'reverse':confirmBox('Undo this entry?',small('The balance and stats will update.'),'Undo entry',()=>commit(()=>db.events=db.events.filter(e=>e.id!==key),'Entry undone'));break;
 case 'undo':if(undo)commit(()=>db=clone(undo),'Last change undone',false);break;
 case 'add':edit();break;
 case 'edit':edit(p);break;
 case 'archive':commit(()=>p.archived=!p.archived,p.archived?'Restored':'Archived');break;
 case 'detail':detail(p);break;
 case 'pay':payment(p);break;
 case 'adjust':adjustBalance(p);break;
 case 'quick':quick();break;
 case 'move':if(!ignoreClick)reorder(key);break;
 case 'moveTo':move(key,param);break;
 case 'practice':startPractice();break;
 case 'exit':
  practice=false;ready=false;undo=null;dialog.close();tab='home';setDay(today());flash.hidden=true;await load();break;
 case 'logout':
  if(cloudflare){location.assign('/cdn-cgi/access/logout');break}
  if(hosted){location.assign('/signout-with-chatgpt?return_to=%2F');break}
  await api('logout',{});location.reload();break;
 case 'csv':csv();break;
 case 'backup':download(JSON.stringify(db,null,2),'application/json','json');break;
 }
 }catch(e){error(e)}
});
document.addEventListener('change',async e=>{
 if(!remote&&e.target.name==='openShared'){
  if(e.target.checked)localStorage.setItem(launchKey,'yes');
  else localStorage.removeItem(launchKey);
  render();settings();
 }
 if(e.target.id==='day')setDay(e.target.value);
 if(e.target.id==='restore'&&e.target.files.length){
  try{
   const restored=JSON.parse(await e.target.files[0].text());
   if(!M.valid(restored))throw Error('This is not a valid Bins backup.');
   confirmBox('Replace current records?',small('Restore '+restored.people.length+' customers and '+restored.events.length+' entries. Save a backup of your current records first.'),'Replace and restore',()=>commit(()=>{db=restored},'Backup restored'));
  }catch(err){error(err)}
 }
});
document.addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;
 const f=Object.fromEntries(new FormData(e.target));
 if(e.target.id==='login'){
  try{await api('login',f);await load()}catch{if($('#login-error'))$('#login-error').textContent='Sign-in failed. Check your key and try again.'}
 }else{
  try{submitAction(f,e.submitter?.value)}catch(err){error(err)}
 }
});
function checkDate(){
 const now=today();
 if(now===lastToday||busy||dialog.open||!ready||practice)return;
 if(day===lastToday)setDay(now);
 lastToday=now;
}
window.addEventListener('focus',()=>{checkDate();load(true)});
setInterval(checkDate,30000);
window.addEventListener('storage',e=>{if(e.key===storageKey&&!remote)load(true)});
if(remote)setInterval(()=>load(true),15000);
applyTheme();
load();
})();

