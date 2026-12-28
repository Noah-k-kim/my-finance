/* No private data, dependencies, network calls or analytics. All money is integer cents. */
(function(g){'use strict';
const CATS=['장보기','반려견','교통비','외식','의료비','주유비','쇼핑','기타'];
const FIX=['렌트','수도세','전기세','주거비 기타','구독료','통신비','기타 고정비','테슬라 할부','FSD','충전 및 유지비','등록비'];
const TYPES=['expense','fixed','income','bonus','extra','payment','loan','insurance','transfer','reserve','move'];
const z=n=>String(n).padStart(2,'0');const date=d=>`${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}`;const month=d=>date(d).slice(0,7);const parse=s=>new Date(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10)||1,12);const shift=(m,n)=>{let d=parse(m);d.setMonth(d.getMonth()+n);return month(d)};const days=m=>new Date(+m.slice(0,4),+m.slice(5,7),0).getDate();
const cents=n=>Math.round(Number(n)*100);const money=n=>n==null?'미확인':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100);const sum=a=>a.reduce((s,x)=>s+x,0);
function defaults(){let t=month(new Date());return {version:1,settings:{start:t,monthly:0,housing:0,rent:0,water:0,power:0,gpt:0,claude:0,phone:0,other:0,payA:0,payB:0,insuranceBill:0,insuranceFirst:t,insuranceDue:shift(t,2),insuranceInitial:0,insuranceCatchup:0,insuranceNormal:0,loanKRW:0,rate:0,rateDate:'',loanLimit:0,carGoal:0,carInitial:0,carPayment:0,carInsurance:0,fsd:0,charging:0,registration:0,houseGoal:0,carPurchased:'',openingCash:null,openingCard:null,openingDate:t+'-01',goalCash:0,goalAsOf:t+'-01'},months:{},transactions:[],recurring:[]}}
function config(s,m){return {...s.settings,...(s.months[m]||{})}}
function monthIndex(a,b){return (+b.slice(0,4)-+a.slice(0,4))*12+(+b.slice(5)-+a.slice(5))}
function reserveFor(s,m){if(m<s.insuranceFirst)return 0;if(m<=s.insuranceDue)return s.insuranceCatchup;return s.carPurchased&&m>s.carPurchased.slice(0,7)?s.carInsurance:s.insuranceNormal}
// An actual pay record is stored once. Its original split is retained even if salary settings change.
const BONUS_CATS=['오버타임','부업','Reimbursement','기타 추가 수입'];
const payBase=t=>t.type==='income'?Math.min(t.amount,Number.isSafeInteger(t.baseAmount)?t.baseAmount:t.amount):0;
const bonusOf=t=>t.type==='bonus'?t.amount:t.type==='income'?t.amount-payBase(t):0;
const cycle=(c,k)=>c['cycle'+k]||(k==='A'?'biweekly':'twice');
const salary=t=>!!t&&['A','B'].includes(t.paySource)&&(t.type==='income'||(t.type==='extra'&&t.category==='세 번째 정규 급여'));
const delta=t=>t.type==='income'&&t.expected!=null?t.amount-t.expected:bonusOf(t);
function prepareSalary(s,t,old){
  const k=t.paySource, same=salary(old)&&old.paySource===k;
  t.expected=same&&old.expected!=null?old.expected:
    same&&old.amount===t.amount&&old.type==='income'?payBase(old):s.settings['pay'+k];
  t.cycle=same&&old.cycle?old.cycle:cycle(s.settings,k);
  t.baseAmount=Math.min(t.amount,t.expected);
  return t;
}
// Re-evaluate only affected pay periods. Keep the baseline from the deposit date.
function reconcile(s,...changes){
  for(const change of changes.filter(salary)){
    const k=change.paySource,m=change.date.slice(0,7);
    const list=s.transactions.filter(t=>salary(t)&&t.paySource===k&&t.date.startsWith(m))
      .sort((a,b)=>a.date.localeCompare(b.date));
    list.forEach((t,i)=>{
      const third=(t.cycle||cycle(s.settings,k))==='biweekly'&&i===2;
      if(third&&t.type==='income'){
        t.expected??=payBase(t);t.cycle??='biweekly';
        t.type='extra';t.category='세 번째 정규 급여';delete t.baseAmount;
      }else if(!third&&t.type==='extra'){
        t.type='income';t.category='';t.expected??=s.settings['pay'+k];
        t.baseAmount=Math.min(t.amount,t.expected);
      }
    });
  }
}
function rulesFor(s,m){return (s.recurring||[]).filter(r=>r.start<=m&&(!r.end||m<=r.end)&&!(r.skipped||[]).includes(m));}
// Legacy utility rules keep their saved amounts and payment links.
const variableRule=r=>r.variable??['전기세','수도세'].includes(r.category);
const housingCats=['렌트','수도세','전기세','주거비 기타'];
const vehicleCats={'테슬라 할부':'carPayment','FSD':'fsd','충전 및 유지비':'charging','등록비':'registration'};
function recurringBudget(s,m){
  return sum(rulesFor(s,m).filter(r=>!housingCats.includes(r.category)&&!variableRule(r)).map(r=>r.amount));
}
// Planned vehicle costs apply only until a recurring rule takes over.
function vehiclePlan(s,m){
  const c=config(s,m);
  return Object.entries(vehicleCats).filter(([cat])=>!s.recurring.some(r=>r.category===cat&&r.start<=m))
    .map(([cat,k])=>[cat,c[k]]);
}
function fixedPlan(s,m,car){
  const c=config(s,m);
  return c.housing+recurringBudget(s,m)+(car?sum(vehiclePlan(s,m).map(x=>x[1])):0);
}
function dueDate(r,m){return m+'-'+z(Math.min(r.day,days(m)));}
const endOf=m=>m+'-'+z(days(m));
const cutoff=(m,today=date(new Date()))=>endOf(m)<today?endOf(m):today;
const validDay=v=>typeof v==='string'&&/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(v)&&date(parse(v))===v;
const sameName=(a,b)=>a.trim().toLowerCase().replace(/\s+/g,'')===b.trim().toLowerCase().replace(/\s+/g,'');
function matchRules(s,t){
  const active=rulesFor(s,t.date.slice(0,7));
  const exact=active.filter(r=>sameName(r.name,t.name));
  if(exact.length)return exact;
  return active.filter(r=>r.category===t.category&&
    (housingCats.includes(t.category)||(!variableRule(r)&&r.amount===t.amount)));
}
function recurringRows(s,m,through=cutoff(m)){
  const tx=s.transactions.filter(t=>t.type==='fixed'&&t.date.startsWith(m)&&t.date<=through);
  return rulesFor(s,m).map(r=>{
    const linked=tx.filter(t=>t.recurringId===r.id);
    const paid=sum(linked.map(t=>t.amount)),unknown=variableRule(r)&&!linked.length;
    const left=unknown?null:variableRule(r)?0:Math.max(0,r.amount-paid);
    return {...r,due:dueDate(r,m),paid,paidCount:linked.length,paidId:linked[0]?.id||'',left,unknown};
  }).sort((a,b)=>a.due.localeCompare(b.due)||a.name.localeCompare(b.name));
}
function accounts(s){
 const c=s.settings;
 return [{id:'cash',name:'기본 통장·현금',kind:'cash',opening:c.openingCash,start:c.openingDate},
 {id:'card',name:'기본 신용카드',kind:'card',opening:c.openingCard,start:c.openingDate},
 ...(s.accounts||[])];
}
function balances(s,through){
 const list=accounts(s).filter(a=>a.start<=through).map(a=>({...a,value:a.opening}));
 const index=new Map(list.map(a=>[a.id,a]));
 const add=(id,n,t)=>{const a=index.get(id);if(a&&a.value!=null&&t.date>=a.start)a.value+=n};
 let gift=0;
 for(const t of s.transactions){
  if(t.date>through)continue;
  const n=t.amount,cash=t.wallet||'cash',card=t.cardId||'card';
  if(['income','bonus','extra'].includes(t.type)){
    if(t.method==='Gift')gift+=n;
    else if(t.method==='Refund')add(card,-n,t);
    else add(cash,n,t);
  }else if(t.type==='payment'){add(cash,-n,t);add(card,-n,t)}
  else if(t.type==='move'||t.type==='transfer'&&t.toWallet){add(cash,-n,t);add(t.toWallet,n,t)}
  else if(['expense','fixed','insurance','loan'].includes(t.type)){
    if(t.method==='Gift')gift-=n;
    else if(t.method==='Credit'&&t.type!=='loan')add(card,n,t);
    else add(cash,-n,t);
  }
 }
 const total=(kind,positive=false)=>{
   const rows=list.filter(a=>a.kind===kind);
   return !rows.length||rows.some(a=>a.value==null)?null:sum(rows.map(a=>positive?Math.max(0,a.value):a.value));
 };
 return {cash:total('cash'),card:total('card'),payable:total('card',true),gift,list};
}
function goalBalance(s,through){
 const c=s.settings;
 return through<c.goalAsOf?0:c.goalCash+sum(s.transactions.filter(t=>t.type==='transfer'&&t.date>=c.goalAsOf&&t.date<=through).map(t=>t.amount));
}
function report(s,m,today=date(new Date())){
 const from=m+'-01',end=endOf(m),through=cutoff(m,today);
 if(through<from)return null;
 const tx=s.transactions.filter(t=>t.date>=from&&t.date<=through);
 const by=(...kinds)=>sum(tx.filter(t=>kinds.includes(t.type)).map(t=>t.amount));
 const salary=by('income'),other=by('bonus'),emergency=by('extra'),income=salary+other+emergency;
 const variable=by('expense'),fixed=by('fixed'),insurance=by('insurance'),spent=variable+fixed+insurance;
 const purchases=tx.filter(t=>['expense','fixed','insurance'].includes(t.type));
 const credit=sum(purchases.filter(t=>t.method==='Credit').map(t=>t.amount));
 const giftSpent=sum(purchases.filter(t=>t.method==='Gift').map(t=>t.amount));
 const giftReceived=sum(tx.filter(t=>t.type==='bonus'&&t.method==='Gift').map(t=>t.amount));
 const refunds=sum(tx.filter(t=>t.type==='bonus'&&t.method==='Refund').map(t=>t.amount));
 const direct=spent-credit-giftSpent,payment=by('payment'),loan=by('loan'),saving=by('transfer');
 const surplus=income-spent,unassigned=surplus-loan-saving-emergency;
 const cashChange=income-giftReceived-refunds-direct-payment-loan;
 const {cash,card,payable,gift,list}=balances(s,through);
 const pending=recurringRows(s,m,through).filter(r=>r.left!==0);
 const known=sum(pending.map(r=>r.left||0)),unknown=pending.filter(r=>r.unknown).length;
 const net=cash===null||payable===null?null:cash-payable;
 const x=monthly(s,m,today),c=s.settings;
 const living=through===end?0:Math.max(0,x.remaining-Math.max(0,gift));
 const savingsHeld=goalBalance(s,through);
 const extraHeld=(c.emergencyStart||0)+sum(s.transactions.filter(t=>t.date>=c.openingDate&&t.date<=through&&t.type==='extra').map(t=>t.amount));
 const insured=Math.max(0,reserveBalance(s,m,through));
 const actualReserve=Math.max(0,(c.insuranceInitial||0)+sum(s.transactions.filter(t=>t.date>=c.insuranceFirst+'-01'&&t.date<=through&&['reserve','insurance'].includes(t.type)).map(t=>t.type==='reserve'?t.amount:-t.amount)));
 const reserveHeld=Math.max(insured,actualReserve);
 const protectedCash=extraHeld+savingsHeld+reserveHeld;
 const available=net==null?null:net-known-living-protectedCash;
 const unlinked=tx.filter(t=>t.type==='fixed'&&!t.recurringId&&!t.separate&&matchRules(s,t).length);
 const check=s.checks?.[m];
 const mismatch=list.some(a=>check?.day===through&&check.values[a.id]!=null&&a.value!==check.values[a.id]);
 const unresolved=unknown>0||unlinked.length>0||gift<0||mismatch;
 const usable=available==null||unresolved?null:Math.max(0,available);
 const debt=loanRemaining(s,through);
 const due=debt===0?0:c.rate>0?Math.ceil(debt/c.rate*100):null;
 const target=c.loanMonthly?Math.max(0,c.loanMonthly-loan):Infinity;
 const loanRoom=usable==null||due==null?null:Math.min(usable,due,target);
 const wire=loanRoom==null?null:Math.min(loanRoom,c.loanLimit||Infinity);
 const worth=cash==null||card==null||due==null?null:cash+gift-card-due;
 return {from,through,end,salary,other,emergency,income,variable,fixed,insurance,spent,credit,direct,payment,loan,saving,surplus,unassigned,cashChange,cash,card,net,pending,known,unknown,afterBills:unassigned-known,
  list,gift,giftSpent,giftReceived,refunds,payable,protectedCash,extraHeld,savingsHeld,reserveHeld,insured,actualReserve,living,available,usable,unlinked,mismatch,loanRoom,wire,worth,
  reserveAdded:by('reserve'),rate:income?saving/income:null,over:Math.max(0,-x.remaining)};
}
function loanRemaining(s,through=date(new Date())){
 return Math.max(0,s.settings.loanKRW-sum(s.transactions.filter(t=>t.type==='loan'&&t.date<=through).map(t=>t.won||0)));
}
function reserveBalance(s,m,through=cutoff(m)){
 const c=s.settings;
 if(through<c.insuranceFirst+'-01')return 0;
 let bal=c.insuranceInitial;
 for(let i=0,k=c.insuranceFirst;k<=m&&k<=through.slice(0,7)&&i<1200;i++,k=shift(k,1))
  bal+=reserveFor(config(s,k),k);
 return bal-sum(s.transactions.filter(t=>t.type==='insurance'&&t.date>=c.insuranceFirst+'-01'&&t.date<=through).map(t=>t.amount));
}
function forecast(s,m,pace=null,today=date(new Date())){
 const c=s.settings,asOf=cutoff(m,today),won=loanRemaining(s,asOf);
 if(won&&!c.rate)return [];
 let debt=won?Math.ceil(won/c.rate*100):0,cash=goalBalance(s,asOf);
 let car=false,rows=[],start=m;
 if(m<today.slice(0,7)||pace!=null)start=shift(m,1);
 for(let i=0,k=start;i<240;i++,k=shift(k,1)){
   const actualCar=c.carPurchased&&k>c.carPurchased.slice(0,7);
   car=car||!!actualCar;
   const x=monthly(s,k,asOf);
   let free=pace==null?x.income-x.c.monthly+(s.closed?.[shift(k,-1)]?.carry||0)-fixedPlan(s,k,car)-(car?x.c.carInsurance:reserveFor(x.c,k)):pace;
   if(pace!=null&&car&&!c.carPurchased)free-=sum(vehiclePlan(s,k).map(row=>row[1]))+c.carInsurance-reserveFor(c,k);
   if(k===m)free-=x.loan+sum(x.tx.filter(t=>t.type==='transfer'&&t.date>=c.goalAsOf).map(t=>t.amount));
   const cap=c.loanMonthly?Math.max(0,c.loanMonthly-(k===m?x.loan:0)):Infinity;
   const pay=Math.min(debt,Math.max(0,free),cap);
   debt-=pay;cash+=free-pay;
   let event='';
   if(!car&&!c.carPurchased&&!debt&&c.carGoal>0&&cash>=Math.max(c.carGoal,c.carInitial)){
     cash-=c.carInitial;car=true;event='테슬라 구매';
   }
   if(!event&&!debt&&pay>0)event='학자금 완납';
   rows.push({month:k,cash,debt,pay,free,event,car});
   if(!debt&&(car||!c.carGoal)&&cash>=c.houseGoal)break;
 }
 return rows;
}
function period(s,m){
 const snap=s.closed?.[m];
 return snap?{...s,settings:snap.settings,recurring:snap.recurring,accounts:snap.accounts,months:{...s.months,[m]:snap.monthly}}:s;
}
function lock(s,m,carry=false,today=date(new Date())){
 if(m>=today.slice(0,7)||m<=(Object.keys(s.closed||{}).sort().pop()||''))throw Error('지난달까지 시간순으로 마감하세요.');
 const r=report(s,m,today);
 if(r.gift<0)throw Error('기프트카드 사용액을 확인하세요.');
 if(r.pending.length||r.unlinked.length||r.mismatch)throw Error('미결제·미연결 항목이나 잔액 차이를 먼저 확인하세요. 해당 월에 납부하지 않는 항목은 건너뛰세요.');
 s.closed??={};
 s.closed[m]=JSON.parse(JSON.stringify({settings:s.settings,recurring:s.recurring,accounts:s.accounts||[],monthly:s.months[m]||null,carry:carry?r.over:0}));
}
function unlock(s,m){
 if(m!==Object.keys(s.closed||{}).sort().pop())throw Error('최근 마감 월부터 해제하세요.');
 delete s.closed[m];
}
function trend(s,m){
 const values=[];
 for(let i=0;i<6;i++){
   const k=shift(m,-i);
   if(!s.closed?.[k]){if(!i)continue;break}
   const r=report(period(s,k),k);
   if(!r)break;
   values.push(r.saving+r.loan);
 }
 return values.length>=3?{average:Math.round(sum(values)/values.length),count:values.length}:null;
}
function weeks(s,m,asOf=date(new Date())){
  const c=config(s,m),n=days(m),tx=s.transactions.filter(t=>t.date.startsWith(m)&&t.date<=asOf);let a=[],start=1,carry=0-(s.closed?.[shift(m,-1)]?.carry||0);
  while(start<=n){
    let d=new Date(+m.slice(0,4),+m.slice(5)-1,start),end=Math.min(n,start+6-d.getDay());
    let base=Math.round(c.monthly*end/n)-Math.round(c.monthly*(start-1)/n),from=m+'-'+z(start),to=m+'-'+z(end);
    let all=tx.filter(t=>t.date>=from&&t.date<=to),list=all.filter(t=>t.type==='expense'),bonuses=all.filter(t=>delta(t)!==0),extra=sum(bonuses.map(delta));
    let used=sum(list.map(t=>t.amount)),budget=base+carry+extra,remaining=budget-used;
    a.push({from,to,base,carry,extra,bonuses,budget,used,remaining,list,saved:to<asOf?Math.max(0,remaining):0});
    carry=Math.min(0,remaining);start=end+1;
  }return a;
}
function monthly(s,m,asOf=date(new Date())){
  const c=config(s,m),tx=s.transactions.filter(t=>t.date.startsWith(m)&&t.date<=asOf),by=t=>sum(tx.filter(x=>x.type===t).map(x=>x.amount));
  const variable=by('expense'),fixed=by('fixed'),card=sum(tx.filter(t=>['expense','fixed','insurance'].includes(t.type)&&t.method==='Credit').map(t=>t.amount)),direct=sum(tx.filter(t=>['expense','fixed','insurance'].includes(t.type)&&t.method!=='Credit'&&t.method!=='Gift').map(t=>t.amount));
  const car=!!c.carPurchased&&m>c.carPurchased.slice(0,7),reserve=reserveFor(c,m),newFixed=recurringBudget(s,m);
  const fixedBudget=fixedPlan(s,m,car);
  const income=2*(c.payA+c.payB),actualIncome=sum(tx.map(payBase)),bonus=sum(tx.map(bonusOf)),emergency=by('extra'),budget=c.monthly+sum(tx.map(delta))-(s.closed?.[shift(m,-1)]?.carry||0),saved=sum(weeks(s,m,asOf).map(w=>w.saved));
  const planned=income-c.monthly-fixedBudget-reserve+(s.closed?.[shift(m,-1)]?.carry||0);
  return {c,tx,variable,fixed,card,direct,income,actualIncome,bonus,extra:emergency,actualTotal:actualIncome+bonus+emergency,payment:by('payment'),loan:by('loan'),insurance:by('insurance'),reserve,fixedBudget,newFixed,planned,budget,saved,remaining:budget-variable-saved,car};
}

function validate(obj){if(!obj||obj.version!==1||!obj.settings||!Array.isArray(obj.transactions)||!obj.months||typeof obj.months!=='object')throw Error('지원하지 않는 백업 형식');let d=defaults();let c={...d.settings,...obj.settings};for(const [k,v] of Object.entries(d.settings)){if(typeof v==='number'&&((k==='rate'?!Number.isFinite(c[k]):!Number.isSafeInteger(c[k]))||c[k]<0))throw Error('설정 금액 오류: '+k);if(typeof v==='string'&&typeof c[k]!=='string')throw Error('설정 오류: '+k);}for(const k of ['openingCash','openingCard'])if(c[k]!==null&&!Number.isSafeInteger(c[k]))throw Error('잔액 오류');const md=/^\d{4}-(0[1-9]|1[0-2])$/;for(const k of ['start','insuranceFirst','insuranceDue'])if(!md.test(c[k]))throw Error('월 형식 오류');if(c.carPurchased&&!/^\d{4}-\d{2}-\d{2}$/.test(c.carPurchased))throw Error('차량 구매일 오류');for(const k of ['cycleA','cycleB'])if(c[k]!==undefined&&!['biweekly','twice'].includes(c[k]))throw Error('급여 주기 오류');
let seen=new Set();const tx=obj.transactions.map(t=>{if(!t||typeof t.id!=='string'||seen.has(t.id)||!/^\d{4}-\d{2}-\d{2}$/.test(t.date)||!TYPES.includes(t.type)||!Number.isSafeInteger(t.amount)||t.amount<=0||typeof t.name!=='string')throw Error('거래 형식 오류');seen.add(t.id);
if(t.expected!==undefined&&(!Number.isSafeInteger(t.expected)||t.expected<0))throw Error('기준 급여 오류');
if(t.cycle!==undefined&&!['biweekly','twice'].includes(t.cycle))throw Error('급여 주기 오류');
if(t.type==='loan'&&(!Number.isSafeInteger(t.won)||t.won<0))throw Error('원화 상환액 오류');if(t.paySource!==undefined&&!['A','B','legacy'].includes(t.paySource))throw Error('급여 지급자 오류');if(t.baseAmount!==undefined&&(!Number.isSafeInteger(t.baseAmount)||t.baseAmount<0||t.baseAmount>t.amount))throw Error('기본급 분류 오류');if(t.recurringId!==undefined&&typeof t.recurringId!=='string')throw Error('반복 항목 ID 오류');return {...t}});const months={};for(const [k,v] of Object.entries(obj.months)){if(!md.test(k)||!v||!Number.isSafeInteger(v.monthly)||v.monthly<0)throw Error('월 예산 오류');months[k]={monthly:v.monthly}}const ruleIds=new Set();if(obj.recurring!==undefined&&!Array.isArray(obj.recurring))throw Error('반복 항목 형식 오류');const recurring=(obj.recurring||[]).map(r=>{if(!r||typeof r.id!=='string'||ruleIds.has(r.id)||typeof r.name!=='string'||!r.name.trim()||(r.variable!==undefined&&typeof r.variable!=='boolean')||!Number.isSafeInteger(r.amount)||r.amount<(r.variable?0:1)||!Number.isInteger(r.day)||r.day<1||r.day>31||!md.test(r.start)||r.end&&!md.test(r.end)||!Array.isArray(r.skipped)||r.skipped.some(k=>!md.test(k))||typeof r.covered!=='boolean'||!['Credit','Debit','Cash','Zelle'].includes(r.method)||typeof r.category!=='string')throw Error('반복 항목 형식 오류');ruleIds.add(r.id);return {...r}});const result={version:1,settings:c,months,transactions:tx,recurring};
if(!validDay(c.openingDate)||!validDay(c.goalAsOf)||c.carPurchased&&!validDay(c.carPurchased)||c.rateDate&&!validDay(c.rateDate))throw Error('설정 날짜 오류');
for(const k of ['loanMonthly','emergencyStart'])if(c[k]!=null&&(!Number.isSafeInteger(c[k])||c[k]<0))throw Error('금액 오류');
const ids=new Map([['cash','cash'],['card','card']]);
if(obj.accounts!=null){
 if(!Array.isArray(obj.accounts))throw Error('계좌 목록 오류');
 result.accounts=obj.accounts.map(a=>{
   if(!a||typeof a.name!=='string'||!a.name.trim()||!validDay(a.start)||!Number.isSafeInteger(a.opening)||!['cash','card'].includes(a.kind)||typeof a.id!=='string'||!/^[a-zA-Z0-9.-]+$/.test(a.id)||ids.has(a.id))throw Error('계좌 오류');
   ids.set(a.id,a.kind);return {...a};
 });
}
for(const t of tx){
 if(typeof t.method!=='undefined'&&typeof t.method!=='string')throw Error('결제수단 오류');
 if(!validDay(t.date))throw Error('거래 날짜 오류');
 if(t.wallet&&ids.get(t.wallet)!=='cash'||t.cardId&&ids.get(t.cardId)!=='card'||t.toWallet&&ids.get(t.toWallet)!=='cash')throw Error('연결된 계좌를 찾을 수 없습니다.');
 if(t.type==='move'&&!t.toWallet||t.toWallet&&t.toWallet===(t.wallet||'cash'))throw Error('다른 입금 계좌를 선택하세요.');
}
if(obj.checks){
 result.checks={};
 for(const [m,ch] of Object.entries(obj.checks)){
   if(!md.test(m)||!validDay(ch.day)||!ch.day.startsWith(m)||!ch.values||Object.values(ch.values).some(v=>!Number.isSafeInteger(v)))throw Error('대조 기록 오류');
   result.checks[m]=ch;
 }
}
if(obj.closed){
 result.closed={};
 for(const [m,v] of Object.entries(obj.closed)){
   if(!md.test(m)||!v||!Number.isSafeInteger(v.carry)||v.carry<0)throw Error('월 마감 오류');
   const snap=validate({version:1,settings:v.settings,accounts:v.accounts,recurring:v.recurring,months:v.monthly?{[m]:v.monthly}:{},transactions:[]});
   result.closed[m]={settings:snap.settings,accounts:snap.accounts||[],recurring:snap.recurring,monthly:snap.months[m]||null,carry:v.carry};
 }
}
if(validDay(obj.backupDay))result.backupDay=obj.backupDay;
return result}
const api={endOf,cutoff,period,accounts,lock,unlock,trend,matchRules,goalBalance,report,fixedPlan,housingCats,vehiclePlan,variableRule,CATS,FIX,TYPES,BONUS_CATS,payBase,bonusOf,delta,cycle,salary,reconcile,prepareSalary,rulesFor,recurringRows,recurringBudget,dueDate,date,month,parse,shift,days,cents,money,sum,defaults,config,weeks,monthly,balances,loanRemaining,reserveBalance,forecast,validate};if(typeof module!=='undefined')module.exports=api;else g.Fin=api;
})(globalThis);
