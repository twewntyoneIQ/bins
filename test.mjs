import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import './model.js';
import {sharedServer} from './server.mjs';

const M=globalThis.BinsModel;
const thu='2026-12-17',fri='2026-12-18';
const db=M.example(thu);
assert.ok(M.valid(db));
assert.ok(M.isDay(thu));
assert.equal(M.dayMode(thu),'out');
assert.equal(M.dayMode(fri),'in');
assert.equal(M.dayMode(M.shift(fri,1)),'balances');
assert.equal(M.route(db,thu,'out').length,4);
assert.equal(M.route(db,fri,'in').length,5);
const [regular,flat,inOnly,usual,free]=db.people;
assert.equal(M.count(db,regular,thu,'out'),2);
assert.equal(M.count(db,regular,M.shift(thu,7),'out'),3);
assert.equal(M.count(db,regular,M.shift(thu,14),'out'),2);
assert.equal(M.count(db,regular,fri,'in'),3);
assert.equal(M.cost(regular,3),300);
assert.equal(M.cost(flat,3),100);
assert.equal(M.cost(free,3),0);
assert.equal(M.route(db,thu,'out').includes(inOnly),false);
db.events=[];
M.record(db,usual,thu,'out',3);
assert.throws(()=>M.record(db,usual,thu,'out',1));
assert.equal(M.count(db,usual,fri,'in'),3);
M.record(db,usual,fri,'in',3,'Already in');
assert.equal(M.balance(db,usual),300);
M.record(db,regular,thu,'out',2);
M.record(db,regular,fri,'in',3);
regular.rate=300;
assert.equal(M.balance(db,regular),500);
M.pay(db,regular,fri,200,'Cash');
assert.equal(M.balance(db,regular),300);
assert.equal(M.paymentDue(db,regular,'2027-02-17'),false);
assert.equal(M.paymentDue(db,regular,'2027-02-18'),true);
M.pay(db,regular,fri,500,'Venmo');
assert.equal(M.balance(db,regular),-200);
assert.equal(M.plusMonths('2026-12-31',2),'2027-02-28');
const oneOff={...usual,id:M.id(),once:true,returnDay:fri};
db.people.push(oneOff);
assert.ok(M.route(db,fri,'in').includes(oneOff));
assert.ok(!M.route(db,M.shift(fri,7),'in').includes(oneOff));
assert.ok(M.valid(JSON.parse(JSON.stringify(db))));
assert.ok(!M.valid({...db,events:[...db.events,db.events[0]]}));

// Thursday alternates independently. Friday stays at $3, even after a manual adjustment.
const plan={id:M.id(),name:'Example',pricing:'daily',anchor:thu,weekOf:thu,note:'',
 weeks:[{out:200,in:300},{out:300,in:300}]};
const daily=M.empty();
daily.people.push(plan);
for(const [i,expected] of [500,600,500,600].entries()){
 const t=M.shift(thu,i*7),f=M.shift(t,1);
 const a=M.record(daily,plan,t,'out',null);
 const b=M.record(daily,plan,f,'in',null);
 assert.equal(a.cents+b.cents,expected);
 assert.equal(b.cents,300);
 assert.equal(a.count,null);
}
assert.equal(M.balance(daily,plan),2200);
assert.throws(()=>M.record(daily,plan,fri,'in',null));
M.record(daily,plan,M.shift(thu,28),'out',null,'',125);
assert.equal(M.record(daily,plan,M.shift(fri,28),'in',null).cents,300);
plan.weeks.reverse();
assert.equal(M.prices(plan,thu).out,300);
assert.equal(M.prices(plan,M.shift(thu,7)).out,200);
assert.equal(M.balance(daily,plan),2625);
const onlyIn={...plan,id:M.id(),weeks:[{out:null,in:0}]};
daily.people.push(onlyIn);
assert.ok(!M.route(daily,thu,'out').includes(onlyIn));
assert.ok(M.route(daily,fri,'in').includes(onlyIn));
assert.equal(M.record(daily,onlyIn,fri,'in',null).cents,0);
assert.ok(M.valid(JSON.parse(JSON.stringify(daily))));
assert.equal(M.prices(plan,'2027-03-18').in,300);
assert.ok(!M.valid({...daily,people:[{...plan,weeks:[{out:-1,in:300}]},onlyIn]}));

// The route buttons log the number moved even when the cost is independent of it.
const fixed={...plan,id:M.id(),flatVisit:true,weeks:[{out:100,in:100}]};
const fixedFree={...fixed,id:M.id(),weeks:[{out:0,in:0}]};
const freeDaily={...fixedFree,id:M.id(),flatVisit:false};
const noCharge={...M.empty(),people:[freeDaily,free]};
for(const p of noCharge.people){
 assert.ok(M.freeVisit(p,thu,'out')&&M.freeVisit(p,fri,'in'));
 const yes=M.record(noCharge,p,thu,'out',null);
 const no=M.record(noCharge,p,fri,'in',null,'Skipped');
 assert.equal(yes.count,null);
 assert.equal(yes.skip,'');
 assert.equal(no.skip,'Skipped');
 assert.equal(yes.cents,0);
 assert.equal(no.cents,0);
 assert.equal(M.record(noCharge,p,M.shift(thu,-7),'out',null,'',400).cents,0);
 assert.throws(()=>M.raiseVisit(noCharge,p,thu,'out',100));
 assert.equal(M.balance(noCharge,p),0);
}
assert.ok(M.valid(noCharge));
// Flat stops never need a bin count. Only a higher total can override the fee.
const returnsOnly={...fixed,id:M.id(),weeks:[{out:null,in:100}]};
const flatDB={...M.empty(),people:[fixed,returnsOnly,flat]};
assert.ok(M.flatRate(fixed,thu,'out')&&M.flatRate(fixed,fri,'in'));
assert.ok(!M.flatRate(returnsOnly,thu,'out')&&M.flatRate(returnsOnly,fri,'in'));
assert.ok(!M.flatRate(fixedFree,fri,'in')&&!M.flatRate(plan,thu,'out'));
assert.equal(M.record(flatDB,fixed,thu,'out',null).cents,100);
assert.equal(M.record(flatDB,fixed,fri,'in',null,'Skipped').cents,0);
assert.equal(M.record(flatDB,flat,thu,'out',null).count,null);
assert.throws(()=>M.raiseVisit(flatDB,fixed,fri,'in',200));
for(const price of [0,50,100])assert.throws(()=>M.raiseVisit(flatDB,returnsOnly,fri,'in',price));
assert.equal(M.raiseVisit(flatDB,returnsOnly,fri,'in',101).cents,101);
assert.equal(M.raiseVisit(flatDB,fixed,thu,'out',250).cents,250);
assert.throws(()=>M.raiseVisit(flatDB,fixed,thu,'out',200));
assert.equal(M.balance(flatDB,fixed),250);
assert.equal(M.prices(fixed,thu).out,100);
assert.equal(flatDB.events.length,4);
assert.ok(M.valid(flatDB));
const tapDB={...M.empty(),people:[plan,fixed,fixedFree]};
// The test above swapped the two Thursdays.
assert.equal(M.suggestedCount(tapDB,plan,thu,'out'),3);
assert.equal(M.suggestedCount(tapDB,plan,M.shift(thu,7),'out'),2);
assert.equal(M.suggestedCount(tapDB,plan,fri,'in'),3);
assert.equal(M.suggestedCount(tapDB,fixedFree,thu,'out'),1);
assert.equal(tapDB.events.length,0);
for(let n=1;n<=5;n++){
 const day=M.shift(thu,7*n);
 for(const [p,expected] of [[plan,100*n],[fixed,100],[fixedFree,0]]){
  const event=M.record(tapDB,p,day,'out',n);
  assert.equal(event.count,n);
  assert.equal(event.cents,expected);
  assert.equal(M.chargeFor(p,day,'out',n),expected);
  assert.throws(()=>M.record(tapDB,p,day,'out',n));
 }
 assert.equal(M.count(tapDB,plan,M.shift(day,1),'in'),3);
}
assert.equal(M.balance(tapDB,plan),1500);
assert.equal(M.balance(tapDB,fixed),500);
assert.equal(M.balance(tapDB,fixedFree),0);
assert.equal(M.suggestedCount(tapDB,fixedFree,M.shift(thu,21),'out'),2);
assert.equal(M.suggestedCount(tapDB,fixed,M.shift(thu,28),'out'),3);
assert.equal(M.suggestedCount(tapDB,fixed,M.shift(fri,28),'in'),1);
assert.equal(M.record(tapDB,plan,thu,'out',3,'Skipped').cents,0);
assert.equal(M.record(tapDB,plan,fri,'in',2,'Already in').count,0);
assert.equal(M.record(tapDB,fixed,thu,'out',7,'',375).cents,375);
for(const p of [plan,fixed,fixedFree,flat,usual]){
 const zeroDB={...M.empty(),people:[p]};
 assert.equal(M.chargeFor(p,fri,'in',0),0);
 const zero=M.record(zeroDB,p,fri,'in',0);
 assert.equal(zero.count,0);
 assert.equal(zero.cents,0);
 assert.equal(M.balance(zeroDB,p),0);
 assert.ok(M.valid(zeroDB));
 assert.throws(()=>M.record(zeroDB,p,fri,'in',2));
 zero.cents=100;
 assert.ok(!M.valid(zeroDB));
}
assert.throws(()=>M.record(tapDB,fixedFree,thu,'out',-1));
assert.ok(M.valid(tapDB));

const ledger={...M.empty(),people:[plan]};
M.adjust(ledger,plan,thu,1800,'Opening balance');
M.pay(ledger,plan,fri,2000,'Cash',true);
assert.equal(M.balance(ledger,plan),0);
assert.equal(ledger.events[1].tip,200);
assert.equal(ledger.events[1].cents,2000);
ledger.events.pop();
assert.equal(M.balance(ledger,plan),1800);
M.pay(ledger,plan,fri,2000,'Venmo');
assert.equal(M.balance(ledger,plan),-200);
assert.equal(ledger.events[1].tip,0);
M.adjust(ledger,plan,fri,0,'Corrected credit');
M.adjust(ledger,plan,fri,-125,'Discount');
assert.equal(M.balance(ledger,plan),-125);
assert.throws(()=>M.adjust(ledger,plan,fri,-125));
assert.equal(M.sum(ledger.events.filter(e=>e.type==='payment')),2000);
assert.ok(M.valid(ledger));
assert.ok(!M.valid({...ledger,events:[{...ledger.events[1],tip:2100}]}));

// Use a fresh in-memory database. No access to live customer records.
const key=randomUUID();
const origin='http://127.0.0.1';
const server=sharedServer({key,origin,file:':memory:'});
await new Promise((resolve,reject)=>server.on('error',reject).listen(0,'127.0.0.1',resolve));
try{
 const base=origin+':'+server.address().port;
 const api=(path,cookie='',body)=>fetch(base+'/api/'+path,{
  method:body?'POST':'GET',headers:{cookie,origin,'content-type':'application/json'},body:body?JSON.stringify(body):undefined
 });
 assert.equal((await fetch(base+'/')).status,200);
 assert.equal((await api('records')).status,401);
 const auth=await api('login','',{key});
 assert.equal(auth.status,200);
 const session=auth.headers.get('set-cookie').split(';')[0];
 const update={revision:0,data:db};
 assert.equal((await api('records',session,update)).status,200);
 assert.equal((await api('records',session,update)).status,409);
 assert.equal((await api('records',session,{revision:1,data:{}})).status,400);
 const saved=await (await api('records',session)).json();
 assert.equal(saved.revision,1);
 assert.equal(M.balance(saved.data,regular),-200);
 await api('logout',session,{});
 assert.equal((await api('records',session)).status,401);
}finally{server.close()}
console.log('Billing, schedules, reminders, credits, backups and sync passed.');

