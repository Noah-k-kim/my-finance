/* No private data, dependencies, network calls or analytics. All money is integer cents. */
(function(g){'use strict';
const CATS=['장보기','반려견','교통비','외식','의료비','주유비','쇼핑','기타'];
const FIX=['렌트','수도세','전기세','주거비 기타','구독료','통신비','기타 고정비','테슬라 할부','FSD','충전 및 유지비','등록비'];
const TYPES=['expense','fixed','income','bonus','extra','payment','loan','insurance','transfer'];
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
      const third=(t.cycle||cycle(s.settings,k))==='biweekly'&&i>=2;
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
function recurringBudget(s,m){return sum(rulesFor(s,m).filter(r=>!r.covered&&!variableRule(r)).map(r=>r.amount));}
function dueDate(r,m){return m+'-'+z(Math.min(r.day,days(m)));}
function recurringRows(s,m){
  const tx=s.transactions.filter(t=>t.type==='fixed'&&t.date.startsWith(m));
  return rulesFor(s,m).map(r=>{const paid=tx.filter(t=>t.recurringId===r.id);
    return {...r,due:dueDate(r,m),paid:sum(paid.map(t=>t.amount)),paidCount:paid.length,paidId:paid[0]?.id||''};
  }).sort((a,b)=>a.due.localeCompare(b.due)||a.name.localeCompare(b.name));
}
function weeks(s,m,asOf=date(new Date())){
  const c=config(s,m),n=days(m),tx=s.transactions.filter(t=>t.date.startsWith(m));let a=[],start=1,carry=0;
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
  const c=config(s,m),tx=s.transactions.filter(t=>t.date.startsWith(m)),by=t=>sum(tx.filter(x=>x.type===t).map(x=>x.amount));
  const variable=by('expense'),fixed=by('fixed'),card=sum(tx.filter(t=>['expense','fixed','insurance'].includes(t.type)&&t.method==='Credit').map(t=>t.amount)),direct=sum(tx.filter(t=>['expense','fixed','insurance'].includes(t.type)&&t.method!=='Credit').map(t=>t.amount));
  const car=!!c.carPurchased&&m>c.carPurchased.slice(0,7),reserve=reserveFor(c,m),newFixed=recurringBudget(s,m);
  const fixedBudget=c.housing+c.gpt+c.claude+c.phone+c.other+(car?c.carPayment+c.fsd+c.charging+c.registration:0)+newFixed;
  const income=2*(c.payA+c.payB),actualIncome=sum(tx.map(payBase)),bonus=sum(tx.map(bonusOf)),emergency=by('extra'),budget=c.monthly+sum(tx.map(delta)),saved=sum(weeks(s,m,asOf).map(w=>w.saved));
  const planned=income-c.monthly-fixedBudget-reserve;
  return {c,tx,variable,fixed,card,direct,income,actualIncome,bonus,extra:emergency,actualTotal:actualIncome+bonus+emergency,payment:by('payment'),loan:by('loan'),insurance:by('insurance'),reserve,fixedBudget,newFixed,planned,budget,saved,remaining:budget-variable-saved,car};
}
function balances(s,through){const c=s.settings,tx=s.transactions.filter(t=>t.date>=c.openingDate&&t.date<=through);let cash=through<c.openingDate?null:c.openingCash,card=through<c.openingDate?null:c.openingCard;for(const t of tx){if(['income','bonus','extra'].includes(t.type)){if(cash!==null)cash+=t.amount;}else if(['expense','fixed','insurance'].includes(t.type)&&t.method==='Credit'){if(card!==null)card+=t.amount;}else if(t.type==='payment'){if(cash!==null)cash-=t.amount;if(card!==null)card-=t.amount;}else if(['expense','fixed','insurance','loan'].includes(t.type)){if(cash!==null)cash-=t.amount;}}return{cash,card}}
function loanRemaining(s){return Math.max(0,s.settings.loanKRW-sum(s.transactions.filter(t=>t.type==='loan').map(t=>t.won||0)))}
function reserveBalance(s,m,through=m+'-'+z(days(m))){let c=s.settings,bal=c.insuranceInitial;for(let i=0,k=c.insuranceFirst;k<=m&&i<1200;i++,k=shift(k,1)){bal+=reserveFor(config(s,k),k)}bal-=sum(s.transactions.filter(t=>t.type==='insurance'&&t.date>=c.insuranceFirst+'-01'&&t.date<=through).map(t=>t.amount));return bal}
function forecast(s,m){const c=s.settings;let debt=c.rate>0?Math.ceil(loanRemaining(s)/c.rate*100):null;if(debt===null)return [];let cash=c.goalCash+sum(s.transactions.filter(t=>t.type==='transfer'&&t.date>=c.goalAsOf).map(t=>t.amount)),car=!!c.carPurchased,rows=[];for(let i=0,k=m;i<240;i++,k=shift(k,1)){let x=monthly(s,k);let free=x.income-x.c.monthly-x.c.housing-x.c.gpt-x.c.claude-x.c.phone-x.c.other-x.newFixed-(car?x.c.carInsurance:reserveFor({...x.c,carPurchased:''},k))-(car?x.c.carPayment+x.c.fsd+x.c.charging+x.c.registration:0);if(i===0)free-=x.loan+sum(x.tx.filter(t=>t.type==='transfer'&&t.date>=c.goalAsOf).map(t=>t.amount));let pay=Math.min(debt,Math.max(0,free),x.c.loanLimit||Infinity);debt-=pay;cash+=free-pay;let event='';if(!car&&debt===0&&c.carGoal>0&&cash>=Math.max(c.carGoal,c.carInitial)){cash-=c.carInitial;car=true;event='테슬라 구매';}if(!event&&debt===0&&rows.length&&rows[rows.length-1].debt>0)event='학자금 완납';rows.push({month:k,cash,debt,pay,free,event,car});if(car&&cash>=c.houseGoal&&c.houseGoal>0)break;}return rows}
function validate(obj){if(!obj||obj.version!==1||!obj.settings||!Array.isArray(obj.transactions)||!obj.months||typeof obj.months!=='object')throw Error('지원하지 않는 백업 형식');let d=defaults();let c={...d.settings,...obj.settings};for(const [k,v] of Object.entries(d.settings)){if(typeof v==='number'&&((k==='rate'?!Number.isFinite(c[k]):!Number.isSafeInteger(c[k]))||c[k]<0))throw Error('설정 금액 오류: '+k);if(typeof v==='string'&&typeof c[k]!=='string')throw Error('설정 오류: '+k);}for(const k of ['openingCash','openingCard'])if(c[k]!==null&&!Number.isSafeInteger(c[k]))throw Error('잔액 오류');const md=/^\d{4}-(0[1-9]|1[0-2])$/;for(const k of ['start','insuranceFirst','insuranceDue'])if(!md.test(c[k]))throw Error('월 형식 오류');if(c.carPurchased&&!/^\d{4}-\d{2}-\d{2}$/.test(c.carPurchased))throw Error('차량 구매일 오류');for(const k of ['cycleA','cycleB'])if(c[k]!==undefined&&!['biweekly','twice'].includes(c[k]))throw Error('급여 주기 오류');
let seen=new Set();const tx=obj.transactions.map(t=>{if(!t||typeof t.id!=='string'||seen.has(t.id)||!/^\d{4}-\d{2}-\d{2}$/.test(t.date)||!TYPES.includes(t.type)||!Number.isSafeInteger(t.amount)||t.amount<=0||typeof t.name!=='string')throw Error('거래 형식 오류');seen.add(t.id);
if(t.expected!==undefined&&(!Number.isSafeInteger(t.expected)||t.expected<0))throw Error('기준 급여 오류');
if(t.cycle!==undefined&&!['biweekly','twice'].includes(t.cycle))throw Error('급여 주기 오류');
if(t.type==='loan'&&(!Number.isSafeInteger(t.won)||t.won<0))throw Error('원화 상환액 오류');if(t.paySource!==undefined&&!['A','B','legacy'].includes(t.paySource))throw Error('급여 지급자 오류');if(t.baseAmount!==undefined&&(!Number.isSafeInteger(t.baseAmount)||t.baseAmount<0||t.baseAmount>t.amount))throw Error('기본급 분류 오류');if(t.recurringId!==undefined&&typeof t.recurringId!=='string')throw Error('반복 항목 ID 오류');return {...t}});const months={};for(const [k,v] of Object.entries(obj.months)){if(!md.test(k)||!v||!Number.isSafeInteger(v.monthly)||v.monthly<0)throw Error('월 예산 오류');months[k]={monthly:v.monthly}}const ruleIds=new Set();if(obj.recurring!==undefined&&!Array.isArray(obj.recurring))throw Error('반복 항목 형식 오류');const recurring=(obj.recurring||[]).map(r=>{if(!r||typeof r.id!=='string'||ruleIds.has(r.id)||typeof r.name!=='string'||!r.name.trim()||(r.variable!==undefined&&typeof r.variable!=='boolean')||!Number.isSafeInteger(r.amount)||r.amount<(r.variable?0:1)||!Number.isInteger(r.day)||r.day<1||r.day>31||!md.test(r.start)||r.end&&!md.test(r.end)||!Array.isArray(r.skipped)||r.skipped.some(k=>!md.test(k))||typeof r.covered!=='boolean'||!['Credit','Debit','Cash','Zelle'].includes(r.method)||typeof r.category!=='string')throw Error('반복 항목 형식 오류');ruleIds.add(r.id);return {...r}});return{version:1,settings:c,months,transactions:tx,recurring}}
const api={variableRule,CATS,FIX,TYPES,BONUS_CATS,payBase,bonusOf,delta,cycle,salary,reconcile,prepareSalary,rulesFor,recurringRows,recurringBudget,dueDate,date,month,parse,shift,days,cents,money,sum,defaults,config,weeks,monthly,balances,loanRemaining,reserveBalance,forecast,validate};if(typeof module!=='undefined')module.exports=api;else g.Fin=api;
})(globalThis);
