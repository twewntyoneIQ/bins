'use strict';
// Ledger amounts are cents. Service dates are local calendar dates.
const Bins = (() => {
  const empty = () => ({version:1, people:[], events:[]});
  const id = () => crypto.randomUUID().replaceAll('-','');
  const iso = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const date = s => new Date(s+'T12:00:00');
  const today = () => iso(new Date());
  const shift = (s,n) => {const d=date(s); d.setDate(d.getDate()+n); return iso(d)};
  const monday = s => shift(s,-((date(s).getDay()+6)%7));
  const plusMonths = (s,n) => {
    const d=date(s), day=d.getDate();
    d.setDate(1); d.setMonth(d.getMonth()+n);
    d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));
    return iso(d);
  };
  const dayMode = s => ({4:'out',5:'in'}[date(s).getDay()]||'balances');
  const sum = events => events.reduce((a,e)=>a+e.cents,0);
  const cash = cents => (cents<0?'−':'')+'$'+(Math.abs(cents)/100).toLocaleString('en-US',{minimumFractionDigits:cents%100?2:0,maximumFractionDigits:2});
  const activity = (db,p) => db.events.filter(e=>e.person===p.id);
  const balance = (db,p) => activity(db,p).reduce((a,e)=>a+(e.type==='payment'?(e.tip||0)-e.cents:e.cents),0);
  const paymentDue = (db,p,when) => {
    if(balance(db,p)<=0)return false;
    const events=activity(db,p);
    const last=events.filter(e=>e.type==='payment').map(e=>e.date).sort().pop();
    const first=events.filter(e=>e.cents>0).map(e=>e.date).sort()[0];
    return !!first && plusMonths(last||first,2)<=when;
  };
  const job = (db,p,day,dir) => db.events.find(e=>e.person===p.id && e.date===day && e.type===dir);
  const otherWeek = (day,base) => Math.round((date(monday(day))-date(monday(base)))/604800000)%2!==0;
  // Blank means no stop. Zero is a scheduled visit with no charge.
  function prices(p,day){
    if(p.pricing==='daily')return p.weeks[p.weeks.length===2&&otherWeek(day,p.weekOf)?1:0];
    const n=p.alt&&otherWeek(day,p.anchor)?p.alt:p.count;
    return {out:p.service==='in'?null:cost(p,n),in:p.service==='out'?null:cost(p,p.fixedIn||n)};
  }
  function route(db,day,dir){
    return db.people.filter(p=>p.once ? p.returnDay===day && dir==='in' :
      !p.archived && (prices(p,day)[dir]!=null || !!job(db,p,day,dir)));
  }
  function count(db,p,day,dir){
    if(p.pricing==='daily'){
      const price=prices(p,day)[dir];
      return byBin(p,day,dir)&&price<=9900?price/100:null;
    }
    if(dir==='in'){
      if(p.fixedIn)return p.fixedIn;
      const prev=job(db,p,shift(day,-1),'out');
      if(prev && prev.count)return prev.count;
    }
    if(p.alt && otherWeek(day,p.anchor))return p.alt;
    return p.count;
  }
  // A flat or free visit has no bin count encoded in its price. Suggest the
  // last positive count in that direction without changing what gets billed.
  function suggestedCount(db,p,day,dir){
    const scheduled=count(db,p,day,dir);
    if(scheduled!=null)return scheduled;
    let last;
    for(const e of db.events){
      if(e.person===p.id&&e.type===dir&&e.count>0&&e.date<day&&(!last||last.date<e.date))last=e;
    }
    return last?.count??1;
  }
  const cost = (p,n) => p.pricing==='free'?0:p.rate*(p.pricing==='flat'?1:n);
  // A saved whole-dollar daily price is the usual total at $1 per bin.
  // A flat visit, free stop or custom fractional fee keeps its exact price.
  function byBin(p,day,dir){
    if(p.pricing!=='daily')return p.pricing==='per';
    const price=prices(p,day)[dir];
    return !p.flatVisit && price>0 && price%100===0;
  }
  function flatRate(p,day,dir){
    return !byBin(p,day,dir)&&prices(p,day)[dir]>0;
  }
  function freeVisit(p,day,dir){
    return prices(p,day)[dir]===0;
  }
  function raiseVisit(db,p,day,dir,total){
    if(!flatRate(p,day,dir))throw Error('Select a flat-rate visit.');
    const existing=job(db,p,day,dir);
    if(existing?.skip)throw Error('Undo the skipped visit first.');
    const floor=Math.max(prices(p,day)[dir],existing?.cents||0);
    if(!Number.isSafeInteger(total)||total<=floor)throw Error('Enter a total above '+cash(floor)+'.');
    if(!existing)return record(db,p,day,dir,null,'',total);
    existing.cents=total;
    return existing;
  }
  function chargeFor(p,day,dir,n){
    if(p.pricing!=='daily')return n===0?0:cost(p,n);
    const price=prices(p,day)[dir];
    if(n===0&&price!==null)return 0;
    return n!=null&&byBin(p,day,dir)?100*n:price;
  }
  function record(db,p,day,dir,n,skip='',override=null){
    if(job(db,p,day,dir))throw Error('This stop is already recorded.');
    if(!['in','out'].includes(dir))throw Error('Choose a direction.');
    const daily=p.pricing==='daily';
    if(!((daily||p.pricing==='flat'||p.pricing==='free')&&n===null)&&(!Number.isInteger(n)||n<0||n>99))throw Error('Choose 0 to 99 bins.');
    const standard=chargeFor(p,day,dir,n);
    if(standard==null)throw Error('No visit scheduled for this day.');
    const e={id:id(),person:p.id,date:day,type:dir,count:skip?0:n,skip,cents:skip||n===0||freeVisit(p,day,dir)?0:override??standard};
    db.events.push(e);
    return e;
  }
  function pay(db,p,day,cents,method,keepChange=false){
    if(!['Cash','Venmo'].includes(method)||!Number.isSafeInteger(cents)||cents<=0)throw Error('Enter a payment greater than zero.');
    const tip=keepChange?Math.max(0,cents-Math.max(0,balance(db,p))):0;
    db.events.push({id:id(),person:p.id,date:day,type:'payment',method,cents,tip});
  }
  function adjust(db,p,day,target,reason=''){
    if(!Number.isSafeInteger(target))throw Error('Enter a dollar amount.');
    const cents=target-balance(db,p);
    if(!cents)throw Error('This is already the current balance.');
    db.events.push({id:id(),person:p.id,date:day,type:'adjustment',cents,reason:reason.trim()});
  }
  const isDay = s => typeof s==='string' && /^\d{4}-\d\d-\d\d$/.test(s) && iso(date(s))===s;
  function valid(db){
    const key=s=>typeof s==='string' && /^[a-f0-9]{32}$/.test(s);
    const num=n=>Number.isInteger(n)&&n>=0&&n<=99;
    const amount=n=>Number.isSafeInteger(n)&&n>=0&&n<=999999999;
    const schedule=p=>!p.once&&(p.flatVisit===undefined||typeof p.flatVisit==='boolean')&&isDay(p.weekOf)&&Array.isArray(p.weeks)&&[1,2].includes(p.weeks.length)&&
      p.weeks.every(w=>w&&[w.out,w.in].every(n=>n===null||amount(n)))&&
      p.weeks.some(w=>w.out!==null||w.in!==null);
    const ids=new Set(), jobs=new Set(), events=new Set();
    return !!db && db.version===1 && Array.isArray(db.people)&&Array.isArray(db.events)&&
      db.people.every(p=>p&&key(p.id)&&!ids.has(p.id)&&ids.add(p.id)&&typeof p.name==='string'&&p.name.trim()&&
        (p.pricing==='daily'?schedule(p):['both','out','in'].includes(p.service)&&['per','flat','free'].includes(p.pricing)&&
        amount(p.rate)&&num(p.count)&&p.count>0&&num(p.alt)&&num(p.fixedIn))&&isDay(p.anchor)&&
        (!p.returnDay||isDay(p.returnDay))&&typeof p.note==='string')&&
      db.events.every(e=>{
        if(!e||!key(e.id)||events.has(e.id)||!ids.has(e.person)||!isDay(e.date))return false;
        events.add(e.id);
        if(e.type==='adjustment')return Number.isSafeInteger(e.cents)&&amount(Math.abs(e.cents))&&e.cents!==0&&typeof e.reason==='string'&&e.reason.length<=160;
        if(!amount(e.cents))return false;
        if(e.type==='payment')return ['Cash','Venmo'].includes(e.method)&&e.cents>0&&
          (e.tip===undefined||amount(e.tip)&&e.tip<=e.cents);
        const k=[e.person,e.date,e.type].join('/');
        if(jobs.has(k))return false;
        jobs.add(k);
        return ['in','out'].includes(e.type)&&['','Skipped','Already in'].includes(e.skip)&&
          (e.skip||e.count===0?e.count===0&&e.cents===0:e.count===null||num(e.count)&&e.count>0);
      });
  }
  function example(now){
    const db=empty(), thu=shift(monday(now),3);
    db.people=['Avery','Miles','Riley','Quinn','Taylor'].map((name,i)=>({
      id:id(),name,service:i===2?'in':'both',pricing:i===1?'flat':i===4?'free':'per',rate:100,
      count:[2,3,1,2,2][i],alt:i===0?3:0,anchor:thu,fixedIn:i===0?3:0,note:'',oftenIn:i===3
    }));
    for(const p of db.people){
      for(let w=10;w>0;w--){
        const t=shift(thu,-7*w), f=shift(t,1);
        if(p.service!=='in')record(db,p,t,'out',count(db,p,t,'out'));
        record(db,p,f,'in',count(db,p,f,'in'),p.oftenIn&&w%3?'Already in':'');
        if(w===3&&p!==db.people[0]&&balance(db,p))pay(db,p,f,balance(db,p),'Venmo');
      }
    }
    if(date(now).getDay()===5)for(const p of route(db,thu,'out'))record(db,p,thu,'out',count(db,p,thu,'out'));
    return db;
  }
  return {empty,id,iso,isDay,date,today,shift,monday,plusMonths,dayMode,sum,cash,activity,balance,paymentDue,job,route,count,suggestedCount,cost,prices,byBin,flatRate,freeVisit,raiseVisit,chargeFor,record,pay,adjust,valid,example};
})();
globalThis.BinsModel=Bins;

