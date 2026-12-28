'use strict';
const F=Fin,$=id=>document.getElementById(id), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), M=F.money, moneyClass=n=>n<0?'bad':'good';
const labels={expense:'지출',fixed:'고정지출',income:'정규 급여',bonus:'기타 수입',extra:'별도 비상금 수입',payment:'카드 대금 납부',loan:'학자금 상환',insurance:'보험료 납부',transfer:'목표 저축 이체',move:'계좌 간 이동',reserve:'보험 적립 기록'};let state=F.defaults(),db,tab='home',selected=F.month(new Date()),editing=null,entryRule=null,ruleEditing=null,ready=false;
function openDB(){return new Promise((resolve,reject)=>{let q=indexedDB.open('my-finance-local',1);q.onupgradeneeded=()=>q.result.createObjectStore('data');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);})}
function read(){return new Promise((resolve,reject)=>{let q=db.transaction('data').objectStore('data').get('state');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
function write(next){return new Promise((resolve,reject)=>{let tr=db.transaction('data','readwrite');tr.objectStore('data').put(next,'state');tr.oncomplete=resolve;tr.onerror=()=>reject(tr.error);tr.onabort=()=>reject(tr.error)})}
async function commit(next,msg='저장 완료 · 기기 내부'){if(!ready)return alert('저장소가 준비되지 않았습니다.');try{next=F.validate(next);await write(next);state=next;render();status(msg);return true}catch(e){alert('저장 실패: '+e.message);return false}}
function status(s){$('status').textContent=s}
const uid=()=>crypto.randomUUID?.()||Date.now()+'-'+Math.random();const clone=()=>JSON.parse(JSON.stringify(state));const bar=(v,b)=>`<div class="track" role="progressbar" aria-label="사용률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${b>0?Math.max(0,Math.min(100,Math.round(v/b*100))):0}"><div class="fill ${v>b?'over':''}" style="width:${b>0?Math.max(0,Math.min(100,v/b*100)):v>0?100:0}%"></div></div>`;
const line=(n,v,cl='')=>`<div class="row line"><span>${esc(n)}</span><b class="${cl}">${esc(v)}</b></div>`;const metric=(n,v,cl='')=>`<div class="metric"><div class="muted">${esc(n)}</div><div class="submoney ${cl}">${esc(v)}</div></div>`;const section=(title,body)=>`<section class="card"><h2>${title}</h2>${body}</section>`;
function categoryOf(t){
  if(!t || (t.type && t.type!=='fixed'))return t?.category;
  if(['GPT','Claude'].includes(t.category))return '구독료';
  if(t.category==='기타 고정비' && /^(?:chat\s*gpt|gpt|claude|클로드|클러드)(?:$|[\s._-])/i.test(t.name.trim()))return '구독료';
  return t.category;
}
function subscriptionTotal(tx){
  return F.sum(tx.filter(t=>t.type==='fixed' && categoryOf(t)==='구독료').map(t=>t.amount));
}
const signed=n=>(n>0?'+':'')+M(n);
const payNames={A:'Noah 급여',B:'Hojung 급여',other:'기타 수입',legacy:'기존 급여'};
const mainTypes={expense:'지출',fixed:'고정지출',income:'수입'};
const funds=['payment','loan','insurance','transfer','move','reserve'];
const selectList=obj=>Object.entries(obj).map(([v,l])=>`<option value="${v}">${esc(l)}</option>`).join('');
function putEntry(n,t,old){
  const i=n.transactions.findIndex(x=>x.id===t.id);
  if(i<0)n.transactions.push(t);else n.transactions[i]=t;
  F.reconcile(n,old,t);
}
function payEstimate(){
 const f=$('payForm').elements;
 $('payEstimate').textContent='월 예상 기본 수입 '+M(2*(F.cents(f.payA.value)+F.cents(f.payB.value)));
}
function showPay(){
 const f=$('payForm').elements;
 for(const k of ['A','B']){
   f['cycle'+k].value=F.cycle(state.settings,k);
   f['pay'+k].value=state.settings['pay'+k]/100;
 }
 payEstimate();$('payDialog').showModal();
}
$('payForm').oninput=payEstimate;
$('payForm').onsubmit=async e=>{
 e.preventDefault();const fd=new FormData(e.target),n=clone();
 for(const k of ['A','B']){
   n.settings['cycle'+k]=fd.get('cycle'+k);
   n.settings['pay'+k]=F.cents(fd.get('pay'+k));
 }
 if(await commit(n))$('payDialog').close();
};
function txHTML(t){return `<button class="tx" data-edit="${esc(t.id)}"><span><b>${esc(t.name)}</b><small>${(t.date>nowDay()?'예정 · ':'')+esc(t.date.slice(5))} · ${esc(t.type==='income'?payNames[t.paySource]||'급여':categoryOf(t)||labels[t.type])+(t.type==='income'&&F.delta(t)?' · 생활비 '+signed(F.delta(t)):'')}${['expense','fixed','insurance'].includes(t.type)?' · '+esc(t.method):''}</small></span><b>${['income','bonus','extra'].includes(t.type)?'+':''}${M(t.amount)}</b></button>`}
function home(){let x=F.monthly(state,selected),ws=F.weeks(state,selected),today=F.date(new Date()),active=ws.findIndex(w=>today>=w.from&&today<=w.to),cur=ws[active],next=ws[active+1];let out=`<section class="card hero"><div class="row"><span class="muted">이번 달 남은 변동 생활비</span><span class="chip">월 예산</span></div><div class="money">${M(x.remaining)}</div>${bar(x.variable+x.saved,x.budget)}<div class="row"><small>사용 ${M(x.variable)}</small><small>예산 ${M(x.budget)}</small></div>${x.budget!==x.c.monthly?line('이달 수입 및 이월 조정',signed(x.budget-x.c.monthly),moneyClass(x.budget-x.c.monthly)):''}${x.saved?line('지난 주 절약분 · 저축 배정',M(x.saved),'good'):''}</section>`;
if(cur)out+=section('이번 주 생활비',line('기본 예산',M(cur.base))+line('전주 초과분',M(cur.carry))+line('급여 차액',signed(F.sum(cur.bonuses.filter(t=>t.type==='income').map(F.delta))))+line('기타 수입',signed(F.sum(cur.bonuses.filter(t=>t.type==='bonus').map(F.delta))))+line('사용액',M(cur.used)))+`<div class="grid" style="margin-bottom:13px">${metric('이번 주 '+(cur.remaining<0?'초과':'잔여'),M(Math.abs(cur.remaining)),moneyClass(cur.remaining))}${metric('다음 주 잠정 예산',next?M(Math.max(0,next.budget)):'월말')}</div>`;
out+=section('주차별 예산 · 일요일~토요일',ws.map((w,i)=>`<div class="week"><div class="row"><b>${i+1}주차 <small>${w.from.slice(5)} ~ ${w.to.slice(5)}</small></b><b>${M(w.used)} / ${M(w.budget)}</b></div>${bar(w.used,w.budget)}<div class="row"><small>기본 ${M(w.base)}${w.carry?' · 전주 초과 '+M(w.carry):''}${w.extra?' · 수입 조정 '+signed(w.extra):''}</small><b class="${moneyClass(w.remaining)}">${w.remaining<0?'초과':'잔여'} ${M(Math.abs(w.remaining))}</b></div>${w.bonuses.length?`<details><summary>생활비 조정 ${signed(w.extra)} 보기</summary>${w.bonuses.map(t=>line(t.name,signed(F.delta(t)),moneyClass(F.delta(t)))).join('')}</details>`:''}${w.saved?line('절약분 · 저축 배정',M(w.saved),'good'):''}${w.list.length?`<details ${i===active||active===-1&&i===0?'open':''}><summary>지출 ${w.list.length}건 보기</summary>${w.list.sort((a,b)=>a.date.localeCompare(b.date)).map(txHTML).join('')}</details>`:'<small>기록된 지출 없음</small>'}</div>`).join('')+'<p class="muted">같은 달의 다음 주에는 초과 금액만 차감합니다. 지난 주 절약분은 저축에 배정하며, 급여 차액과 기타 수입은 입금된 주에 반영합니다.</p>');
let cats=[...new Set([...F.CATS,...x.tx.filter(t=>t.type==='expense').map(t=>t.category)])];out+=section('월간 카테고리별 실제 지출',cats.map(c=>{let v=F.sum(x.tx.filter(t=>t.type==='expense'&&t.category===c).map(t=>t.amount));return `<div class="row"><span>${esc(c)}</span><b>${M(v)}</b></div>${bar(v,x.variable)}`}).join('')+line('합계',M(x.variable)));
out+=section('월 수입 및 고정비',`<div class="sectionlabel">기본급 입금 현황</div><div class="submoney">${M(x.actualIncome)} <small>/ ${M(x.income)}</small></div>${bar(x.actualIncome,x.income)}<div class="row"><small>입금 ${x.income?Math.round(x.actualIncome/x.income*100):0}%</small><small>입금 예정 ${M(Math.max(0,x.income-x.actualIncome+F.sum(x.tx.map(t=>Math.min(0,F.delta(t))))))}</small></div>`+line('급여 초과분',M(F.sum(x.tx.filter(t=>t.type==='income').map(F.bonusOf))),'good')+line('급여 부족분',M(F.sum(x.tx.map(t=>Math.min(0,F.delta(t))))))+line('기타 수입',M(F.sum(x.tx.filter(t=>t.type==='bonus').map(F.bonusOf))))+line('별도 비상금 급여',M(x.extra))+line('총 실제 수입',M(x.actualTotal))+line('고정비 예산 (주거비 포함)',M(x.fixedBudget))+line('고정비 실제 결제',M(x.fixed))+line('그중 구독료',M(subscriptionTotal(x.tx)))+line('고정비 예산 잔여',M(x.fixedBudget-x.fixed),moneyClass(x.fixedBudget-x.fixed))+line('보험 적립 예산',M(x.reserve))+line('기본 수입에서 상환·저축 배정 가능 (예상)',M(x.planned),moneyClass(x.planned))+line('완료 주차 절약분 (추가 저축 배정)',M(x.saved),'good')+line('예상 상환·저축 배정 + 절약분',M(x.planned+x.saved),moneyClass(x.planned+x.saved))+'<p class="muted">예산상 배정이며 실제 계좌 잔액은 아닙니다. 별도 비상금 급여는 기본 예산에 포함하지 않습니다.</p>');return out+upcoming()}
function recurringSection(){
  const rows=F.recurringRows(state,selected),skipped=(state.recurring||[]).filter(r=>r.start<=selected&&(!r.end||selected<=r.end)&&(r.skipped||[]).includes(selected));
  const renderRule=r=>`<div class="rec-row"><div class="row"><b>${esc(r.name)}</b><b>${F.variableRule(r)?(r.paidCount?M(r.paid):"금액 미정"):M(r.amount)}</b></div><div class="row"><small>${r.due.slice(5)} 예정 · ${esc(r.method)} · ${F.variableRule(r)?'매월 변동 금액':F.housingCats.includes(r.category)?'주거비에 포함':'월 고정비에 포함'}</small><b class="${r.paidCount?'good':'muted'}">${r.paidCount?(r.left?'부분 결제 · 잔여 '+M(r.left):'결제 완료 '+M(r.paid)):'미결제'}</b></div><div class="rec-actions"><button data-rulepay="${esc(r.id)}">${r.paidCount?(r.left?'잔액 결제':'결제 기록 보기'):'결제 기록'}</button><button data-ruleedit="${esc(r.id)}">수정</button>${r.paidCount?'':`<button data-ruleskip="${esc(r.id)}">이번 달 건너뛰기</button>`}<button class="danger" data-rulestop="${esc(r.id)}">반복 중단</button></div></div>`;
  const subs=rows.filter(r=>categoryOf(r)==='구독료');
  const body=rows.filter(r=>categoryOf(r)!=='구독료').map(renderRule).join('')+
    (subs.length?`<details class="subscriptions" open><summary>구독료 · ${subs.length}건</summary>${subs.map(renderRule).join('')}</details>`:'');
  return section('매월 반복 고정지출',body+skipped.map(r=>`<div class="row line"><span>${esc(r.name)} · 이번 달 건너뜀</span><button data-ruleunskip="${esc(r.id)}">복원</button></div>`).join('')+(rows.length||skipped.length?'':'<p class="muted">반복 설정된 고정지출이 없습니다. 고정지출 등록 시 매월 반복을 선택하세요.</p>')+'<button class="primary rec-add" id="addRule">＋ 반복 예정 항목 추가</button><p class="muted">미결제 예정 항목은 실제 지출이나 카드 잔액에 포함하지 않습니다. 반복 중단해도 기존 결제 기록은 남습니다.</p>');
}
function previousBudgets(){
  const old=[['rent','렌트','렌트'],['gpt','GPT','구독료'],['claude','Claude','구독료'],['phone','통신비','통신비'],['other','기타 고정비','기타 고정비']];
  return old.filter(([k,name,category])=>state.settings[k]>0&&!state.recurring.some(r=>{
    if(category==='구독료')return r.category===name||r.name.toLowerCase().includes(k);
    return k==='other'?r.name===name:r.category===category;
  }));
}
function previousNotice(){
 const items=previousBudgets();
 if(!items.length)return '';
 return `<details class="card"><summary>이전 설정에서 확인할 항목 · ${items.length}건</summary><p class="muted">반복 내역과 연결되지 않은 이전 예산입니다. 자동 합산하지 않습니다. 계속 지출하는 항목만 등록하세요.</p>${items.map(([k,name])=>`<div class="row line"><span>${name} · ${M(state.settings[k])}</span><button data-previous="${k}">반복 등록</button></div>`).join('')}</details>`;
}
function ledger(){
 return section('거래 검색', '<input id="query" type="search" placeholder="사용처, 금액, 날짜, 카테고리" aria-label="거래 검색"><select id="filterType" aria-label="유형 필터">'+selectList({'':'전체 유형',...labels})+'</select><div id="matches"></div>')+previousNotice()+recurringSection();
}

function report(){
 const r=F.report(state,selected);
 if(!r)return section('월간 리포트','<p class="muted">아직 시작하지 않은 달입니다. 이전 달을 선택해 주세요.</p>');
 const row=(label,n)=>line(label,M(n));
 const total=(label,n)=>line(label,M(n),moneyClass(n));
 const note=t=>`<p class="warn">${t}</p>`;
 const detail=(title,body)=>`<details class="reportDetail"><summary>${title}</summary>${body}</details>`;
 const range=esc(r.from)+' ~ '+esc(r.through);
 const hero=`<section class="card hero reportHero"><div class="row"><b>월간 리포트</b><small>${range}</small></div>
 <div class="spacer"></div><div class="row"><span>실제 수입</span><b>${M(r.income)}</b></div>
 ${line('실제 지출',M(r.spent))}<small>수입에서 지출을 뺀 금액</small>
 <div class="money${r.surplus<0?' bad':''}">${M(r.surplus)}</div>
 ${line('보유 현금 · 기록 기준',M(r.cash))}</section>`;
 const basis=state.settings.openingDate;
 const missing=r.cash===null||r.card===null;
 const balances=section('현금과 카드 잔액',
  row('보유 현금',r.cash)+row('확보할 카드 대금',r.payable)+
  (r.net===null?line('카드 대금 확보 후 현금','미확인'):total('카드 대금 확보 후 현금',r.net))+
  (missing?note(r.through<basis?'조회 기간이 잔액 기준일보다 앞섭니다.':'시작 잔액이 비어 있습니다. 기준일 첫 거래 전 통장·현금 합계와 미납 카드액을 입력하세요. 잔액이 없으면 0을 입력하세요.')+
   '<button class="rec-add" data-assets="true">시작 잔액 설정</button>':
   note(esc(basis)+' 기준 잔액부터 계산한 금액입니다. 저축 계좌와 별도 비상금이 포함될 수 있습니다.'))+
  detail('이달 현금 증감 '+signed(r.cashChange),row('현금 입금',r.income-r.refunds-r.giftReceived)+row('현금·체크카드 등 즉시 결제',r.direct)+row('카드 대금 납부',r.payment)+row('학자금 송금',r.loan)+note('카드 사용액은 지출에, 카드 대금 납부액은 현금 변동에만 반영합니다. 목표 저축 이체는 내 계좌 간 이동으로 봅니다.')));
 const bills=r.pending.map(b=>line(b.due.slice(5)+' · '+b.name,b.unknown?'금액 미정':M(b.left))).join('');
 const decision=section('이달 수입 기준 잔여',
  row('수입 − 지출',r.surplus)+row('이미 상환한 학자금',r.loan)+row('이미 이체한 목표 저축',r.saving)+row('별도 비상금 수입',r.emergency)+
  total('아직 배정하지 않은 금액',r.unassigned)+
  (bills?`<details open class="reportDetail"><summary>미결제 고정비 · ${r.pending.length}건</summary>${bills}</details>`:'')+
  row('금액이 확인된 미결제 합계',r.known)+
  total(r.afterBills<0?'예정액 반영 후 부족분':'예정액 반영 후 잔여',r.afterBills)+
  note((r.unknown?r.unknown+'건은 금액 미정이라 차감하지 않았습니다. ':'')+
   '이달 수입 기준의 추정치입니다. 남은 생활비와 보험 적립 예정액은 따로 확인하세요. 이전 달 카드 대금은 아래 현금 잔액에서 확인할 수 있습니다.')+
  (r.net!==null&&r.afterBills>r.net-r.known?note('카드 대금과 미결제 고정비를 확보하면 보유 현금이 이달 추정 잔여보다 적습니다.'):''));
 const breakdown=section('실제 수입과 지출 내역',
  row('급여 · 초과분 포함',r.salary)+row('기타 수입',r.other)+row('비상금 수입',r.emergency)+row('수입 합계',r.income)+
  '<div class="spacer"></div>'+row('생활비',r.variable)+row('고정지출',r.fixed)+row('보험료 실제 납부',r.insurance)+row('지출 합계',r.spent)+
  note('급여 초과분은 급여에 한 번만 포함됩니다. 학자금 상환과 저축은 별도로 표시합니다. 기프트카드와 카드 환급은 통장 입금에서 제외합니다.'));
 return hero+decisionCard(r)+decision+balances+breakdown+compare(r)+closeCard(r);
}
function cash(){let x=F.monthly(state,selected),c=x.c,now=F.date(new Date()),end=selected+'-'+String(F.days(selected)).padStart(2,'0'),through=end<now?end:now,b=F.balances(state,through),reserve=F.reserveBalance(state,selected,through);const planLoan=Math.min(c.loanMonthly||Infinity,c.rate?Math.min(Math.max(0,x.planned),Math.ceil(F.loanRemaining(state,through)/c.rate*100)+x.loan):0);
let extra=F.sum(state.transactions.filter(t=>t.date<=through&&t.type==='extra').map(t=>t.amount));const housingPaid=category=>F.sum(x.tx.filter(t=>t.type==='fixed'&&t.category===category&&t.date<=through).map(t=>t.amount));
const rentPaid=housingPaid('렌트'),rent=rentPaid+F.sum(F.recurringRows(state,selected).filter(r=>r.category==='렌트').map(r=>r.left||0));
const fixedPlan=[['주거비 총예산',c.housing],['렌트'+(rentPaid===rent&&rent?' · 결제':' · 예정 포함'),rent],
 ...F.housingCats.slice(1).map(cat=>[cat+' · 결제',housingPaid(cat)]),
 ['주거비 잔여 (렌트 반영)',c.housing-rent-F.sum(F.housingCats.slice(1).map(housingPaid))]];
if(x.car)fixedPlan.push(...F.vehiclePlan(state,selected));
return accountView()+section('자금 기록',`<div class="grid">${funds.map(k=>`<button data-fund="${k}">${labels[k]}</button>`).join('')}</div>`)+section('현금 · 신용카드',`<div class="grid">${metric('보유 현금 (기록 기준)',M(b.cash))}${metric('미상환 카드 (기록 기준)',M(b.payable))}${metric('이달 카드 사용',M(x.card))}${metric('이달 즉시 결제',M(x.direct))}</div>${line('이달 카드 대금 납부',M(x.payment))}${line('별도 비상금 수입 누계',M(extra))}<p class="warn">초기 통장·카드 잔액이 없으면 실제 잔액은 미확인입니다. 카드 결제는 현금 출금과 카드 잔액 감소로만 처리하며 생활비에 중복 반영하지 않습니다.</p>`)+section('월 고정지출 · 예산',fixedPlan.map(([n,v])=>line(n,M(v))).join('')+line('주거비 외 정액 반복 지출',M(x.newFixed))+line('보험 월 적립',M(x.reserve))+line('고정비 및 적립 합계',M(x.fixedBudget+x.reserve))+line('고정비 실제 지출',M(x.fixed)))+section('예상 급여의 목적별 분배',line('월 기본 실수령액',M(x.income))+line('주거비 및 기타 고정비',M(x.fixedBudget))+line('변동 생활비 전체',M(x.budget))+line('수입 및 이월 조정',signed(x.budget-x.c.monthly))+line('보험 적립',M(x.reserve))+line('학자금 상환 목표 (실적 포함)',M(planLoan))+line('순수 저축 목표',M(x.planned-planLoan+x.saved),moneyClass(x.planned-planLoan+x.saved))+`<p class="warn">예산 시나리오이며 실제 가용 현금이 아닙니다. 카드 미상환액·다음 달 월세 등은 납부 전 별도 확보하세요. </p>`)+section('자동차 보험 적립',`<div class="money">${M(reserve)} <small>/ ${M(x.car?c.carInsurance*6:c.insuranceBill)}</small></div>${bar(reserve,x.car?c.carInsurance*6:c.insuranceBill)}${line('이번 달 가정 적립',M(x.reserve))}${line('이번 달 실제 보험료 납부',M(x.insurance))}<p class="muted">월별 적립을 했다고 가정한 준비금입니다. 실제 보험료 납부 기록을 추가하면 적립액에서 차감됩니다. 통장 잔액과는 별개입니다.</p>`)}
function goals(){let c=state.settings,loan=F.loanRemaining(state,F.cutoff(selected)),goal=F.goalBalance(state,F.cutoff(selected)),rows=F.forecast(state,selected),finish=rows.find(r=>r.debt===0),car=rows.find(r=>r.event==='테슬라 구매'),house=rows.find(r=>(r.car||!c.carGoal)&&r.cash>=c.houseGoal&&c.houseGoal>0),totalPaid=Math.max(0,c.loanKRW-loan),won=n=>'₩'+n.toLocaleString('ko-KR');return section('한국 학자금 대출',`<div class="money">${won(loan)}</div><div class="submoney">${c.rate?M(Math.ceil(loan/c.rate*100)):'환율 미설정'}</div>${bar(totalPaid,c.loanKRW)}${line('누적 원금 상환',won(totalPaid))}${line('송금 환율 (직접 입력)',c.rate?`₩${c.rate.toLocaleString()} / USD`:'미설정')}${line('환율 확인일',c.rateDate||'미확인')}${line('1회 송금 한도',c.loanLimit?M(c.loanLimit):'미설정')+line('월 상환 목표',c.loanMonthly?M(c.loanMonthly):'여력 범위 전체')}<p class="muted">WireBarley의 실제 USD→KRW 견적을 설정에서 갱신하세요. 자동 실시간 조회는 제공하지 않습니다.</p><a href="https://www.wirebarley.com/ko/us/send-money/korea" target="_blank" rel="noopener noreferrer">WireBarley 미국 → 한국 (USD → KRW)</a>`)+section('테슬라 · 주택 목표',`<div class="sectionlabel">목표용 현금 (직접 입력 + 이체 기록)</div><div class="money">${M(goal)}</div>${line('테슬라 구매 전 목표',M(c.carGoal))}${bar(goal,c.carGoal)}${line('테슬라 초기 구매 비용',M(c.carInitial))}${line('테슬라 구매일',c.carPurchased&&c.carPurchased<=F.cutoff(selected)?c.carPurchased:'아직 구매 전')}${line('주택 구매 현금 목표',M(c.houseGoal))}${bar(goal,c.houseGoal)}<p class="muted">목표 현금은 자동 통장 조회가 아닌 수동 잔액이며, 테슬라 구매 시 설정에서 구매일과 실제 잔여 목표 현금을 갱신하세요.</p>`)+projection()+section('계획 기준 예상일',`<div class="grid">${metric('학자금 완납 예상',finish?.month||'미정')}${metric('테슬라 구매 예상',(c.carPurchased&&c.carPurchased<=F.cutoff(selected)?c.carPurchased:'')||car?.month||'미정')}${metric('주택 자금 달성 예상',house?.month||'미정')}${metric('차량 구매 후 기본 월 저축',M(2*(c.payA+c.payB)-c.monthly-F.fixedPlan(state,selected,true)-c.carInsurance))}</div><p class="warn">${esc(selected)}부터 현재 잔액과 기본 월 예산을 적용한 가상 계획. 학자금 이자, 환율 변화, 물가 상승 및 별도 비상금은 제외. 월말 구매 후 다음 달부터 유지비를 적용합니다.</p><details><summary>월별 예상 현금 보기</summary><div class="scroll"><table><thead><tr><th>월</th><th>학자금 잔액</th><th>목표 현금</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.month)}${r.event?'<br><small>'+esc(r.event)+'</small>':''}</td><td>${M(r.debt)}</td><td>${M(r.cash)}</td></tr>`).join('')}</tbody></table></div></details>`)}
const nowDay=()=>F.date(new Date());
const lastClosed=()=>Object.keys(state.closed||{}).sort().pop()||'';
const locked=m=>m<=lastClosed();
const pct=v=>v==null?'—':(v*100).toFixed(1)+'%';
const msg=t=>'<p class="muted">'+esc(t)+'</p>';
const action=(id,label)=>'<button type="button" data-tool="'+esc(id)+'">'+esc(label)+'</button>';
const rowMoney=(l,n)=>line(l,M(n),n==null?'':moneyClass(n));
const names={cash:'통장·현금',card:'신용카드'};
const fmtAccount=a=>a.name+' · '+names[a.kind];
const pick=(name,label,list,value)=>'<label>'+esc(label)+'<select name="'+name+'">'+list.map(([v,l])=>'<option value="'+esc(v)+'" '+(value===v?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label>';
function route(t,restore=false){
 const f=$('entryForm').elements,box=$('routing');
 if(!box||!f.method)return;
 const kind=f.type.value,other=kind==='income'&&f.paySource.value==='other';
 const get=(k,d)=>restore?t?.[k]??d:f[k]?.value||d;
 const method=other?get('received',t?.method||'Cash'):f.method.value;
 let html=other?pick('received','수령 방식',[['Cash','계좌 입금·현금'],['Gift','기프트카드'],['Refund','카드 환급']],method):'';
 const options=k=>F.accounts(state).filter(a=>a.kind===k).map(a=>[a.id,a.name]);
 const wallet=options('cash'),card=options('card');
 const spend=['expense','fixed','insurance'].includes(kind);
 if(kind==='payment'||spend&&method==='Credit'||other&&method==='Refund')
   html+=pick('cardId','카드',card,get('cardId','card'));
 if(kind==='payment'||kind==='loan'||kind==='move'||kind==='transfer'||kind==='income'&&(!other||!['Gift','Refund'].includes(method))||kind==='extra'||spend&&!['Credit','Gift'].includes(method))
   html+=pick('wallet',kind==='income'||kind==='extra'?'입금 계좌':'출금 계좌',wallet,get('wallet','cash'));
 if(kind==='transfer'||kind==='move')html+=pick('toWallet','입금 계좌',kind==='transfer'?[['','현재 계좌에서 저축금 표시'],...wallet]:wallet,get('toWallet',''));
 if(kind==='reserve')html+=msg('보유 현금 안에서 보험료로 따로 확보한 금액입니다. 실제 보험 납부와 구분됩니다.');
 if(kind==='fixed'&&!entryRule){
   const rules=F.rulesFor(state,f.date.value.slice(0,7));
   if(rules.length)html+=pick('link','기존 반복 항목 연결',[['','이름으로 확인'],...rules.map(r=>[r.id,r.name]),['!','별도 지출로 기록']],get('link',t?.separate?'!':''));
 }
 box.innerHTML=html;
}
function salaryWarning(t){
 if(!F.salary(t))return false;
 const n=state.transactions.filter(x=>x.id!==t.id&&F.salary(x)&&x.paySource===t.paySource&&x.date.startsWith(t.date.slice(0,7))).length;
 return n>=(t.cycle==='biweekly'?3:2)&&!confirm('설정한 급여 횟수를 초과합니다. 정규 급여로 저장할까요?');
}
function applyRoute(t,fd){
 if(t.type==='bonus')t.method=fd.get('received')||'Cash';
 const all=F.accounts(state);
 for(const k of ['wallet','cardId','toWallet']){
   const id=fd.get(k);
   if(!id)continue;
   const a=all.find(x=>x.id===id);
   if(!a||(a.start>t.date&&((id!=='cash'&&id!=='card')||fd.get('toWallet')))){alert('거래일에 사용 가능한 계좌를 선택하세요.');return false}
   t[k]=id;
 }
 if(t.toWallet&&t.toWallet===t.wallet||t.type==='move'&&!t.toWallet){alert('서로 다른 두 계좌를 선택하세요.');return false}
 if(t.type==='loan'&&state.settings.loanLimit&&t.amount>state.settings.loanLimit&&!confirm('1회 송금 한도를 넘습니다. 실제 송금 내역을 그대로 기록할까요?'))return false;
 if(t.type==='fixed'){
   const key=fd.get('link'),m=t.date.slice(0,7);
   let r=entryRule||state.recurring.find(x=>x.id===key);
   if(key==='!')t.separate=true;
   if(!r&&!t.separate){
     const matches=F.matchRules(state,t);
     if(matches.length>1){alert('반복 항목 후보가 여러 개입니다. 연결할 항목이나 별도 지출을 선택하세요.');return false}
     if(matches.length){
       r=matches[0];
       if(!confirm(r.name+' 반복 항목에 연결할까요? 별도로 기록하려면 취소 후 별도 지출을 선택하세요.'))return false;
     }
   }
   if(r){
     if(!F.rulesFor(state,m).some(x=>x.id===r.id)){
       if(!confirm('해당 월에 활성화된 항목이 없습니다. 연결을 해제하고 저장할까요?'))return false;
       t.separate=true;
     }else{
       const paid=state.transactions.filter(x=>x.id!==t.id&&x.recurringId===r.id&&x.date.startsWith(m)&&x.type==='fixed');
       if(paid.length&&(F.variableRule(r)||F.sum(paid.map(x=>x.amount))+t.amount>r.amount)&&!confirm('같은 월에 이미 결제 기록이 있습니다. 추가 결제가 맞나요?'))return false;
       t.recurringId=r.id;
     }
   }
 }
 const duplicate=state.transactions.some(x=>x.id!==t.id&&x.date===t.date&&x.type===t.type&&x.amount===t.amount&&x.name.trim().toLowerCase()===t.name.trim().toLowerCase());
 return !duplicate||confirm('같은 날짜·금액·이름의 거래가 있습니다. 한 건 더 기록할까요?');
}
function accountView(){
 const day=F.cutoff(selected),b=F.balances(state,day);
 return section('계좌별 잔액',msg(day+' 기준 · 기존 거래는 기본 계좌에서 시작합니다.')+
 b.list.map(a=>line(fmtAccount(a),M(a.value))).join('')+line('기프트카드',M(b.gift))+
 '<div class="rec-actions">'+action('accounts','계좌·카드 관리')+action('check','잔액 대조')+'</div>'+
 msg('여러 계좌를 등록할 때 기본 잔액에는 다른 계좌의 잔액을 제외하세요. 계좌번호 대신 별칭만 입력하세요.'));
}
function decisionCard(r){
 const blocked=[];
 if(r.net==null)blocked.push('시작 현금·카드 잔액 미입력');
 if(r.unknown)blocked.push('금액 미정 '+r.unknown+'건');
 if(r.unlinked.length)blocked.push('반복 결제 연결 확인 '+r.unlinked.length+'건');
 if(r.gift<0)blocked.push('기프트카드 잔액 부족');
 if(r.mismatch)blocked.push('대조 잔액 불일치');
 const due=r.known+r.living+r.protectedCash;
 return section('지금 추가로 배정할 수 있는 현금',
 '<div class="money">'+M(r.usable)+'</div>'+
 (blocked.length?'<p class="warn">'+esc(blocked.join(' · '))+'</p>':'')+
 line('카드 대금 확보 후 현금',M(r.net))+line('미결제 고정비',M(r.known))+line('남은 생활비 (기프트 잔액 제외)',M(r.living))+
 line('목표 저축 보유액',M(r.savingsHeld))+line('비상금',M(r.extraHeld))+
 line('보험 확보액',M(r.reserveHeld))+line('확보할 금액 합계',M(due))+
 (r.available!=null&&r.available<0?line('부족액',M(-r.available),'bad'):'')+
 msg('등록한 통장에 저축·비상금·보험금이 포함된 기준입니다. 보험은 계획 잔액과 직접 적립한 잔액 중 큰 값만 확보합니다. 미등록 청구나 이전 달 연체분은 별도로 확인하세요.')+
 line('학자금 추가 상환 여력',M(r.loanRoom))+line('다음 1회 송금 가능액',M(r.wire))+
 msg('월 상환 목표와 남은 원금 기준입니다. 1회 한도는 개별 송금에만 적용합니다. 환율이 없으면 원화 잔액을 환산하지 않습니다.')+
 '<div class="rec-actions">'+action('check','잔액 대조')+action('ledger','거래 확인')+'</div>');
}
function checkSummary(r){
 const ch=state.checks?.[selected];
 if(!ch)return msg('은행·카드 명세서와 잔액을 대조할 수 있습니다.');
 const b=F.balances(state,ch.day);
 return msg(ch.day+' 실제 잔액 − 기록 잔액')+b.list.filter(a=>ch.values[a.id]!=null).map(a=>line(a.name,a.value==null?'시작 잔액 미확인':signed(ch.values[a.id]-a.value),ch.values[a.id]===a.value?'good':'bad')).join('');
}
function closeCard(r){
 const closed=!!state.closed?.[selected],prior=state.closed?.[F.shift(selected,-1)]?.carry||0;
 return section(closed?'마감한 달':'월말 정산',
 line('이전 달 초과분 회복 예산',M(prior))+line('생활비 초과',M(r.over))+
 line('완료 주차 절약분 · 예정',M(F.monthly(state,selected).saved))+
 line('목표 저축 이체 완료',M(r.saving))+line('실제 저축률',pct(r.rate))+
 line('보험 적립 기록 잔액',M(r.actualReserve))+line('보험 적립 계획 잔액',M(r.insured))+
 checkSummary(r)+
 (closed?msg('다음 달 예산 조정 '+M(state.closed[selected].carry))+(lastClosed()===selected?action('unlock','마감 해제'):msg('최근 마감 월부터 해제하세요.')):
 selected<nowDay().slice(0,7)&&!locked(selected)?action('lock','월 마감하기'):msg(locked(selected)?'나중에 마감한 달을 먼저 해제하세요.':'월이 끝나면 마감할 수 있습니다.'))+
 msg('저축률은 목표 저축 이체액 ÷ 실제 수입입니다. 마감 후 JSON 백업을 보관하세요.'));
}
function compare(r){
 const prev=F.shift(selected,-1);
 const days=Math.min(+r.through.slice(-2),F.days(prev));
 const until=r.through===r.end?F.endOf(prev):prev+'-'+String(days).padStart(2,'0');
 const p=F.report(F.period(state,prev),prev,until);
 if(!state.transactions.some(t=>t.date.startsWith(prev)&&t.date<=until))return msg('비교 가능한 전월 거래가 없습니다.');
 const cats=new Map();
 for(const t of state.transactions){
   if(t.type!=='expense')continue;
   const i=t.date.startsWith(selected)&&t.date<=r.through?1:t.date.startsWith(prev)&&t.date<=until?0:-1;
   if(i<0)continue;
   const pair=cats.get(t.category)||[0,0];pair[i]+=t.amount;cats.set(t.category,pair);
 }
 return section('전월 대비',msg(until+'까지의 전월 실적과 비교')+line('수입 변화',signed(r.income-p.income))+line('지출 변화',signed(r.spent-p.spent))+
 '<details><summary>생활비 항목별 증감</summary>'+[...cats].map(([k,[a,b]])=>line(k,signed(b-a))).join('')+'</details>');
}
function annual(){
 const y=selected.slice(0,4),rows=[];
 for(let i=1;i<=12;i++){
   const m=y+'-'+String(i).padStart(2,'0');
   if(m>nowDay().slice(0,7))break;
   if(!state.closed?.[m]&&!state.transactions.some(t=>t.date.startsWith(m)&&t.date<=nowDay())&&m<state.settings.start)continue;
   rows.push({m,...F.report(F.period(state,m),m)});
 }
 const total=k=>F.sum(rows.map(r=>r[k]));
 const vals=rows.map(r=>r.worth).filter(v=>v!=null);
 const low=Math.min(0,...vals),high=Math.max(0,...vals),range=high-low||1;
 const Y=v=>Math.round(12+(high-v)*116/range);
 const X=i=>14+i*292/Math.max(1,rows.length-1);
 const plot=rows.map((r,i)=>r.worth==null?'':(rows[i-1]?.worth!=null?'<line x1="'+X(i-1)+'" y1="'+Y(rows[i-1].worth)+'" x2="'+X(i)+'" y2="'+Y(r.worth)+'" stroke="currentColor" stroke-width="2"/>':'')+'<circle cx="'+X(i)+'" cy="'+Y(r.worth)+'" r="3" fill="currentColor"/>').join('');
 return section(y+'년 누적',line('수입',M(total('income')))+line('지출',M(total('spent')))+rowMoney('수지 차액',total('surplus'))+line('학자금 상환',M(total('loan')))+line('목표 저축 이체',M(total('saving')))+line('저축률',pct(total('income')?total('saving')/total('income'):null))+
 '<h3>기록 기준 순자산</h3>'+msg('현금 + 기프트카드 − 카드 잔액 − 학자금 환산액. 미마감 월은 현재 설정을 적용하며 차량·주택 시세는 제외합니다.')+
 (vals.length?'<svg viewBox="0 0 320 154" width="100%" role="img" aria-label="월별 순자산 변화" style="color:var(--accent)"><line x1="8" y1="'+Y(0)+'" x2="312" y2="'+Y(0)+'" stroke="var(--line)"/>'+plot+rows.map((r,i)=>'<text x="'+X(i)+'" y="150" text-anchor="middle" fill="currentColor" font-size="10">'+r.m.slice(5)+'</text>').join('')+'</svg>':msg('시작 잔액과 학자금 환율이 필요합니다.'))+
 '<div class="scroll"><table><thead><tr><th>월</th><th>수입</th><th>지출</th><th>저축</th><th>순자산</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+r.m.slice(5)+'</td><td>'+M(r.income)+'</td><td>'+M(r.spent)+'</td><td>'+M(r.saving)+'</td><td>'+M(r.worth)+'</td></tr>').join('')+'</tbody></table></div>');
}
function projection(){
 const t=F.trend(state,selected);
 function dates(rows){
   const c=state.settings;
   return line('학자금 완납',rows.find(x=>!x.debt)?.month||'미정')+line('차량 구매',c.carPurchased||rows.find(x=>x.event==='테슬라 구매')?.month||'미정')+line('주택 목표',rows.find(x=>(x.car||!c.carGoal)&&x.cash>=c.houseGoal&&c.houseGoal)?.month||'미정');
 }
 return section('실제 추세 기준 예상일',t?msg('최근 마감 '+t.count+'개월의 평균 상환·저축액 '+M(t.average)+'을 다음 달부터 적용합니다.')+dates(F.forecast(state,selected,t.average)):msg('연속 3개월을 마감하면 최대 6개월의 실제 학자금 상환과 저축 이체 실적으로 계산합니다.'));
}
function filterLedger(){
 const q=$('query').value.toLowerCase().trim(),type=$('filterType').value;
 const tx=state.transactions.filter(t=>t.date.startsWith(selected)&&(!type||type===t.type)&&[t.name,t.category,categoryOf(t),labels[t.type],t.method,t.date,String(t.amount/100)].join(' ').toLowerCase().includes(q)).sort((a,b)=>b.date.localeCompare(a.date));
 $('matches').innerHTML=msg(tx.length+'건 · 조회 월 기준')+tx.map(txHTML).join('');
}
function upcoming(){
 const future=state.transactions.filter(t=>t.date.startsWith(selected)&&t.date>nowDay()).sort((a,b)=>a.date.localeCompare(b.date));
 return future.length?section('예정 거래 · 실적 제외',future.map(txHTML).join('')):'';
}
const fields=[['monthly','기본 월 변동 생활비'],['housing','주거비 총 예산'],['insuranceBill','기존 6개월 보험료'],['insuranceInitial','기존 보험 적립액'],['insuranceCatchup','갱신 전 월 적립액'],['insuranceNormal','기존 정상 월 적립액'],['loanLimit','1회 송금 한도 (USD)'],['carGoal','테슬라 구매 전 목표 현금'],['carInitial','테슬라 초기 비용'],['carPayment','테슬라 월 할부'],['carInsurance','차량 2대 월 보험료'],['fsd','FSD 월 구독료'],['charging','추가 충전·유지비'],['registration','월 등록비 적립'],['houseGoal','주택 구매 목표 현금'],['goalCash','목표 현금 초기 잔액']];
const numField=(k,l,val,step='.01',min='0')=>`<label>${esc(l)}<input name="${k}" type="number" inputmode="decimal" step="${step}" ${min!==null?'min="'+min+'"':''} value="${val??''}"></label>`;const dateField=(k,l,v,type='date')=>`<label>${esc(l)}<input name="${k}" type="${type}" value="${esc(v)}"></label>`;
const menus={pay:'기본급',living:'생활비',housing:'주거비',insurance:'자동차 보험',loan:'학자금',tesla:'테슬라',house:'주택 구매',assets:'자산 및 잔액',data:'데이터 관리'};
function settings(){
 const group=(title,keys)=>section(title,keys.map(k=>`<button class="menuItem" data-menu="${k}">${menus[k]}<span aria-hidden="true">›</span></button>`).join(''));
 return group('수입과 예산',['pay','living','housing'])+group('보험과 목표',['insurance','loan','tesla','house'])+group('자산과 데이터',['assets','data'])+
 '<dialog id="panel" aria-labelledby="panelTitle"></dialog>';
}
function panelBody(key){
 const c=state.settings;
 const numbers=(...keys)=>keys.map(k=>numField(k,fields.find(row=>row[0]===k)[1],c[k]/100)).join('');
 const date=(k,l,type)=>dateField(k,l,c[k],type);
 const hint=t=>`<p class="muted">${t}</p>`;
 switch(key){
 case 'living':return numbers('monthly')+(locked(selected)?hint('마감 월 예산은 변경되지 않습니다.'):numField('override',selected+' 한 달만 적용 (선택)',state.months[selected]?state.months[selected].monthly/100:'')+hint('비워 두면 기본 월 생활비가 적용됩니다.'));
 case 'housing':return numbers('housing')+hint('렌트, 수도세, 전기세는 내역에서 관리하며 이 예산에 포함됩니다.');
 case 'insurance':return numbers('insuranceBill','insuranceInitial','insuranceCatchup','insuranceNormal')+date('insuranceFirst','적립 시작 월','month')+date('insuranceDue','첫 갱신 납부 월','month')+numbers('carInsurance');
 case 'loan':return numField('loanKRW','관리 시작 시 원금 (KRW)',c.loanKRW,'1')+numField('rate','송금 환율 (KRW/USD)',c.rate)+date('rateDate','환율 확인일')+numbers('loanLimit')+numField('loanMonthly','월 상환 목표 (0은 여력 범위 전체)',(c.loanMonthly||0)/100);
 case 'tesla':return numbers('carGoal','carInitial')+date('carPurchased','구매일 (미구매 시 빈칸)')+hint('아래 금액은 구매 후 예상 비용입니다. 내역에서 반복 등록한 항목은 해당 시작 월부터 반복 내역으로 관리합니다.')+numbers(...F.vehiclePlan(state,selected).map(([cat])=>({'테슬라 할부':'carPayment','FSD':'fsd','충전 및 유지비':'charging','등록비':'registration'})[cat]));
 case 'house':return numbers('houseGoal');
 case 'assets':return date('openingDate','시작 잔액 기준일')+numField('openingCash','시작 통장·현금 (미확인은 빈칸)',c.openingCash===null?'':c.openingCash/100,'.01',null)+numField('openingCard','시작 미상환 카드 (미확인은 빈칸)',c.openingCard===null?'':c.openingCard/100,'.01',null)+date('goalAsOf','목표 현금 초기 기준일')+numbers('goalCash')+numField('emergencyStart','기준일 보유 현금 중 비상금',(c.emergencyStart||0)/100)+hint('저축·비상금·보험 적립액은 통장 합계 안에 포함된 서로 다른 금액으로 입력하세요.');
 case 'data':return `<p class="muted">기기에만 저장합니다. 백업에는 개인 재정정보가 들어 있으니 공개 저장소에 업로드하지 마세요.</p><div class="actions"><button id="export">JSON 백업</button><button id="csv">CSV 내보내기</button></div><div class="actions"><button id="restore">JSON 복원</button><button id="persist">저장소 보존 요청</button></div><div class="actions"><button id="reset" class="danger">모든 데이터 삭제</button></div><p class="warn">기기 간 동기화 없음. 웹앱을 삭제하거나 브라우저 데이터가 지워지면 복원이 필요합니다. 백업은 Files/iCloud Drive 등 개인 공간에 보관하세요.</p>`;
 }
}
function showPanel(k){
 if(k==='pay')return showPay();
 const p=$('panel'),body=panelBody(k);
 p.innerHTML=`<div class="heading"><h2 id="panelTitle">${menus[k]}</h2><button class="plain" id="closePanel">닫기</button></div>`+
 (k==='data'?body:`<form id="settingsForm" data-key="${k}">${body}<button class="primary rec-add" type="submit">저장</button></form>`);
 p.showModal();
}
function openTool(key,id){
 const box=$('toolsDialog'),day=F.cutoff(selected);
 let body='',title='',submit='저장';
 if(key==='ledger'){tab='ledger';render();window.scrollTo(0,0);return}
 if(key==='annual'){yearMode=!yearMode;render();return}
 if(key==='accounts'){
   title='계좌·카드 관리';submit='';
   body=msg('기본 계좌는 설정의 자산 및 잔액에서 수정합니다. 추가 계좌는 시작일 첫 거래 전 잔액을 입력하세요.')+
    (state.accounts||[]).map(a=>'<div class="row line">'+esc(fmtAccount(a))+action('edit:'+a.id,'수정')+'</div>').join('')+action('edit:','추가');
 }else if(key==='edit'){
   const a=state.accounts?.find(x=>x.id===id);
   title=a?'계좌 수정':'계좌 추가';
   body='<label>별칭<input name="alias" required maxlength="35" placeholder="예: 생활비 통장" value="'+esc(a?.name||'')+'"></label>'+
   (a?msg(names[a.kind]):pick('kind','종류',Object.entries(names),'cash'))+dateField('start','기준일',a?.start||state.settings.openingDate)+numField('opening','기준일 시작 잔액 (USD)',(a?.opening||0)/100,'.01',null)+msg('기존 기본 잔액과 중복되지 않도록 확인하세요. 실제 계좌번호는 입력하지 마세요.');
 }else if(key==='check'){
   if(locked(selected)||selected>nowDay().slice(0,7))return alert('미래 또는 마감한 기간은 대조 기록을 변경할 수 없습니다.');
   title='잔액 대조';const b=F.balances(state,day),check=state.checks?.[selected];
   body=msg(day+' 기준 실제 잔액을 입력하세요. 빈칸은 제외하며 거래 내역을 바꾸지 않습니다.')+b.list.map(a=>numField(a.id,a.name+' · 기록 '+M(a.value),check?.day===day&&check.values[a.id]!=null?check.values[a.id]/100:'','.01',null)).join('')+'<div id="differences"></div>';
 }else if(key==='lock'){
   title=selected+' 마감';submit='마감 확정';
   const r=F.report(state,selected);
   body=msg('이 달까지 거래를 잠그고 기준 예산과 반복 설정을 보관합니다. 마감은 최근 월부터 해제할 수 있습니다.')+line('생활비 초과',M(r.over))+(r.over?pick('carry','초과분 처리',[['no','이달 수지에만 반영'],['yes','다음 달 생활비도 줄여 회복']],'no'):'')+msg('마감 후 JSON 백업을 보관하세요.');
 }else if(key==='unlock'){
   title='마감 해제';submit='해제';body=msg(selected+' 마감 기준을 해제하면 현재 설정으로 다시 계산합니다.');
 }else return;
 box.innerHTML='<div class="heading"><h2>'+esc(title)+'</h2>'+action('exit','닫기')+'</div><form id="toolForm">'+body+(submit?'<button class="primary rec-add">'+esc(submit)+'</button>':'')+'</form>';
 box.onclick=e=>{const k=e.target.closest('button')?.dataset.tool;if(k){box.close();if(k!=='exit')openTool(...k.split(':'))}};
 const form=$('toolForm');
 if(key==='check'){
   form.oninput=()=>{
    const fd=new FormData(form);
    $('differences').innerHTML=F.balances(state,day).list.filter(a=>fd.get(a.id)!=='').map(a=>line(a.name+' 차이',a.value==null?'시작 잔액 미확인':signed(F.cents(fd.get(a.id))-a.value))).join('');
   };form.oninput();
 }
 form.onsubmit=async e=>{
   e.preventDefault();const fd=new FormData(form),n=clone();
   try{
    if(key==='lock')F.lock(n,selected,fd.get('carry')==='yes');
    if(key==='unlock')F.unlock(n,selected);
    if(key==='check'){
      const values={};for(const [k,v] of fd)if(v!=='')values[k]=F.cents(v);
      n.checks??={};n.checks[selected]={day,values};
    }
    if(key==='edit'){
      n.accounts??=[];
      const old=n.accounts.find(a=>a.id===id);
      if(!fd.get('start')||fd.get('opening')==='')throw Error('기준일과 잔액을 입력하세요.');
      if(old&&n.transactions.some(t=>[t.wallet,t.cardId,t.toWallet].includes(id)&&t.date<fd.get('start')))throw Error('연결 거래보다 기준일이 늦습니다.');
      const a={id:old?.id||uid(),kind:old?.kind||fd.get('kind'),name:fd.get('alias').trim(),start:fd.get('start'),opening:F.cents(fd.get('opening'))};
      if(old)Object.assign(old,a);else n.accounts.push(a);
    }
    if(await commit(n)){box.close();if(key==='check'){tab='report';yearMode=false;render()}}
   }catch(err){alert(err.message)}
 };
 box.showModal();
}
let yearMode=false;
function render(){
 $('month').value=selected;
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
 const current=state,closed=!!state.closed?.[selected];
 if(tab!=='settings'&&!(tab==='report'&&yearMode))state=F.period(current,selected);
 try{
   const page=({home,ledger,cash,goals,settings,report:()=>action('annual',yearMode?'월간 리포트':'연간 리포트')+(yearMode?annual():report())})[tab]();
   const last=current.backupDay;
   const due=!last||F.parse(nowDay())-F.parse(last)>=7*86400000;
   $('view').innerHTML=(tab==='home'&&due?'<button class="reminder" data-tool="backup">JSON 백업 권장 · '+esc(last||'기록 없음')+'</button>':'')+
    (closed&&tab!=='settings'&&!yearMode?'<p class="chip">마감 완료 · 읽기 전용</p>':'')+page;
   if(tab==='ledger'){
    $('query').oninput=filterLedger;$('filterType').onchange=filterLedger;filterLedger();
   }
 }finally{state=current}
}
function backup(){
 if(!ready)return alert('데이터를 불러올 때까지 기다려 주세요.');
 const day=nowDay();
 download('my-finance-backup-'+day+'.json',JSON.stringify({...state,backupDay:day},null,2),'application/json');
 const n=clone();n.backupDay=day;commit(n,'백업 다운로드 요청 · 파일 저장 여부를 확인하세요.');
}
function checkLock(m){
 if(!locked(m))return false;
 alert('마감된 기간입니다. 리포트에서 최근 마감 월부터 해제하세요.');return true;
}
function options(type,value){let a=type==='fixed'?F.FIX:type==='bonus'?F.BONUS_CATS:F.CATS;if(value&&!a.includes(value))a=[...a,value];return a.map(v=>`<option ${v===value?'selected':''}>${esc(v)}</option>`).join('')}
function typeChanged(category){
  let type=$('type').value,form=$('entryForm');
  $('categoryField').hidden=!['expense','fixed'].includes(type);
  $('methodField').hidden=!['expense','fixed','insurance'].includes(type);
  $('wonField').hidden=type!=='loan';form.elements.won.required=type==='loan';
  form.elements.name.required=type!=='income';
  $('memoLabel').textContent=type==='income'?'메모 (선택)':'사용처 / 메모';
  form.elements.name.placeholder=type==='income'?'예: 급여, 리임버스, 기프트 카드':'예: Trader Joe’s';
  $('payField').hidden=type!=='income';$('repeatField').hidden=type!=='fixed'||!!entryRule;
  form.elements.category.innerHTML=options(type,category);
  if(type==='fixed'&&!editing&&!entryRule){form.elements.repeat.checked=true;syncEntryMode();}
  route();refreshPreview();
}
function syncMode(f,byCategory=false){
  if(byCategory)f.elements.mode.value=F.variableRule({category:f.elements.category.value})?'variable':'fixed';
  const variable=f.elements.mode.value==='variable';
  f.querySelector('.variableNote').hidden=!variable;
  if(f.id==='ruleForm'){
    f.elements.amount.disabled=variable;
    f.elements.amount.closest('label').hidden=variable;
  }
}
for(const f of [$('entryForm'),$('ruleForm')])f.elements.mode.onchange=()=>syncMode(f);
function syncEntryMode(){let f=$('entryForm');syncMode(f,true);}
function refreshPreview(){
  let f=$('entryForm'),type=f.elements.type.value,source=f.elements.paySource.value,amount=F.cents(f.elements.amount.value);
  $('repeatOptions').hidden=!f.elements.repeat.checked;
  $('payPreview').textContent='';
  if(type!=='income')return;
  const preview=$('payPreview');
  if(source==='other'){preview.textContent='기타 수입 전액을 해당 주 생활비에 더합니다.';return}
  if(!['A','B'].includes(source))return;
  const old=state.transactions.find(t=>t.id===editing);
  const t=F.prepareSalary(state,{type:'income',paySource:source,amount,date:f.elements.date.value,id:editing},old);
  if(!t.expected){preview.textContent='설정에서 기본 수입을 먼저 입력하세요.';return}
  preview.textContent='1회 기준 '+M(t.expected);
  if(!amount||!t.date)return;
  const n=clone();putEntry(n,t,old);
  preview.textContent+=t.type==='extra'?' · 세 번째 급여 전액 비상금':' · 입금 주 생활비 '+signed(F.delta(t));
}
function openEntry(t,rule,fund){
  if(checkLock(t?.date.slice(0,7)||selected))return;
  editing=t?.id||null;entryRule=rule||state.recurring.find(r=>r.id===t?.recurringId)||null;let f=$('entryForm');f.reset();
  $('entryTitle').textContent=t?'기록 수정':rule?'고정지출 결제 기록':'기록 추가';$('deleteEntry').hidden=!t;
  let today=F.date(new Date());f.elements.date.value=t?.date||(today.startsWith(selected)?today:rule?F.dueDate(rule,selected):selected+'-01');
  const kind=fund||t?.type||(rule?'fixed':'expense');
  const salary=F.salary(t),isFund=funds.includes(kind)||kind==='extra'&&!salary;
  f.elements.type.innerHTML=selectList(isFund?{[kind]:labels[kind]}:mainTypes);
  f.elements.type.value=salary||kind==='bonus'?'income':kind;
  const legacy=kind==='income'&&!salary;
  const sources={A:payNames.A,B:payNames.B,other:payNames.other};
  if(legacy)sources.legacy=payNames.legacy;
  f.elements.paySource.innerHTML=selectList(sources);
  f.elements.paySource.value=kind==='bonus'?'other':legacy?'legacy':t?.paySource||'A';
  typeChanged(categoryOf(t||rule));f.elements.method.value=t?.method||rule?.method||'Credit';
  f.elements.amount.value=t?t.amount/100:rule&&!F.variableRule(rule)?(rule.left??rule.amount)/100:'';f.elements.name.value=t?.name||rule?.name||(fund?labels[fund]:'');f.elements.won.value=t?.won??'';
  f.elements.repeat.checked=!t&&!rule&&f.elements.type.value==='fixed';
  syncMode(f,true);route(t,true);refreshPreview();$('entry').showModal();
}
function openRule(r){if(checkLock(selected))return;
  ruleEditing=r?.id||null;let f=$('ruleForm');f.reset();$('ruleTitle').textContent=r?'반복 항목 수정':'반복 예정 항목 추가';
  f.elements.category.innerHTML=options('fixed',categoryOf(r)||'기타 고정비');f.elements.name.value=r?.name||'';f.elements.amount.value=r?.amount?r.amount/100:'';
  f.elements.day.value=r?.day||1;f.elements.start.value=r?.start||selected;f.elements.method.value=r?.method||'Credit';f.elements.mode.value=r&&F.variableRule(r)?'variable':'fixed';syncMode(f);$('ruleDialog').showModal();
}
function download(name,data,mime){let url=URL.createObjectURL(new Blob([data],{type:mime})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(url)},1000)}
function csvCell(v){let a=String(v??'');if(/^[=+\-@\t\r]/.test(a))a="'"+a;return '"'+a.replace(/"/g,'""')+'"'}
$('add').onclick=()=>openEntry();$('prev').onclick=()=>{selected=F.shift(selected,-1);render()};$('next').onclick=()=>{selected=F.shift(selected,1);render()};$('month').onchange=e=>{if(e.target.value){selected=e.target.value;render()}};$('nav').onclick=e=>{let b=e.target.closest('[data-tab]');if(b){tab=b.dataset.tab;yearMode=false;render();window.scrollTo(0,0)}};$('type').onchange=()=>typeChanged();document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).close());
$('entryForm').addEventListener('input',refreshPreview);
$('entryForm').addEventListener('change',e=>{if(['received','date','method','paySource'].includes(e.target.name)){route();refreshPreview()}});

$('entryForm').elements.category.addEventListener('change',()=>{if($('type').value==='fixed'&&!entryRule)syncEntryMode();});
$('ruleForm').elements.category.addEventListener('change',e=>{syncMode($('ruleForm'),true);});
$('entryForm').onsubmit=async e=>{
  e.preventDefault();let fd=new FormData(e.target),type=fd.get('type'),old=state.transactions.find(x=>x.id===editing);
  let t={id:editing||uid(),date:fd.get('date'),name:fd.get('name').trim(),type,amount:F.cents(fd.get('amount')),category:['expense','fixed'].includes(type)?fd.get('category'):'',method:['expense','fixed','insurance'].includes(type)?fd.get('method'):'Cash'};
  if(type==='loan')t.won=Number(fd.get('won'));if(type==='extra'&&old?.type==='extra'){t.category=old.category||'';if(old.paySource)t.paySource=old.paySource;}
  const n=clone();
  if(type==='income'){
    const source=fd.get('paySource');
    t.name||=payNames[source];
    if(source==='other'){
      t.type='bonus';t.category=old?.type==='bonus'?old.category:'기타 수입';
    }else if(source==='legacy'){
      t.paySource=source;t.baseAmount=old?.amount===t.amount?F.payBase(old):t.amount;
    }else{
      t.paySource=source;
      F.prepareSalary(n,t,old);
      if(!t.expected&&!(F.salary(old)&&old.paySource===source&&old.amount===t.amount))return alert('설정 → 기본 수입 설정에서 1회 실수령액을 입력하세요.');
    }
  }
  if(!t.name||t.amount<=0)return alert('사용처와 금액을 확인하세요.');
  if(salaryWarning(t))return;
  if(checkLock(t.date.slice(0,7))||!applyRoute(t,fd))return;
  if(type==='fixed'){
    if(!t.recurringId&&!t.separate&&fd.get('repeat')){
      let duplicate=n.recurring.find(r=>r.name.trim().toLowerCase()===t.name.toLowerCase()&&r.start<=t.date.slice(0,7)&&(!r.end||r.end>=t.date.slice(0,7)));
      if(duplicate){if(!confirm('같은 이름의 반복 항목이 있습니다. 이 항목에 결제 기록을 연결할까요?'))return;t.recurringId=duplicate.id;}
      else {let r={id:uid(),name:t.name,variable:fd.get('mode')==='variable',amount:fd.get('mode')==='variable'?0:t.amount,category:t.category,method:t.method,day:Number(t.date.slice(8)),start:t.date.slice(0,7),end:'',covered:F.housingCats.includes(t.category),skipped:[]};n.recurring.push(r);t.recurringId=r.id;}
    }
  }
  putEntry(n,t,old);selected=t.date.slice(0,7);if(await commit(n))$('entry').close();
};
$('ruleForm').onsubmit=async e=>{
  e.preventDefault();let fd=new FormData(e.target),n=clone(),prior=n.recurring.find(r=>r.id===ruleEditing);
  const variable=fd.get('mode')==='variable';
  let r={id:prior?.id||uid(),name:fd.get('name').trim(),variable,amount:variable?(prior?.amount||0):F.cents(fd.get('amount')),category:fd.get('category'),method:fd.get('method'),day:Number(fd.get('day')),start:fd.get('start'),end:prior?.end||'',covered:F.housingCats.includes(fd.get('category')),skipped:prior?.skipped||[]};
  if(!r.name||!r.start||(!variable&&r.amount<=0)||r.end&&r.end<r.start)return alert('반복 항목의 금액, 이름, 시작 월을 확인하세요.');
  if(n.recurring.some(x=>x.id!==r.id&&x.name.trim().toLowerCase()===r.name.toLowerCase()&&(!x.end||x.end>=r.start)&&(!r.end||r.end>=x.start)))return alert('같은 기간에 동일한 이름이 있습니다. 기존 항목을 수정하세요.');
  n.recurring=n.recurring.filter(x=>x.id!==r.id);n.recurring.push(r);if(await commit(n))$('ruleDialog').close();
};
$('deleteEntry').onclick=async()=>{if(editing&&confirm('이 기록을 삭제할까요?')){let n=clone();n.transactions=n.transactions.filter(t=>t.id!==editing);F.reconcile(n,state.transactions.find(t=>t.id===editing));if(await commit(n,'삭제 완료'))$('entry').close()}};
$('view').addEventListener('click',async e=>{let b=e.target.closest('button');if(!b)return;if(b.dataset.tool==='accounts'&&locked(selected))return alert('계좌 관리는 미마감 월에서 가능합니다.');if(b.dataset.tool){if(b.dataset.tool==='backup')backup();else openTool(...b.dataset.tool.split(':'));return}
  if(b.dataset.assets){tab='settings';render();showPanel('assets');return}
  if(b.dataset.menu){showPanel(b.dataset.menu);return}
  if(b.id==='closePanel'){$('panel').close();return}
  if(b.dataset.previous){
    if(checkLock(selected))return;
    const item=previousBudgets().find(a=>a[0]===b.dataset.previous);if(!item)return;
    const [k,name,category]=item;
    openRule();const f=$('ruleForm').elements;
    f.name.value=name;f.category.value=category;f.amount.value=state.settings[k]/100;f.day.value='';syncMode($('ruleForm'),true);return;
  }
  if(funds.includes(b.dataset.fund)){openEntry(null,null,b.dataset.fund);return}if(b.dataset.edit){openEntry(state.transactions.find(t=>t.id===b.dataset.edit));return}if(b.id==='addRule'){openRule();return}
  let r=state.recurring.find(r=>r.id===(b.dataset.rulepay||b.dataset.ruleedit||b.dataset.ruleskip||b.dataset.ruleunskip||b.dataset.rulestop));
  if(r){
    if(checkLock(selected))return;
    if(b.dataset.rulepay){let row=F.recurringRows(state,selected).find(x=>x.id===r.id);if(row?.paidId&&!row.left)openEntry(state.transactions.find(t=>t.id===row.paidId));else openEntry(null,row||r);return}
    if(b.dataset.ruleedit){openRule(r);return}
    let n=clone(),next=n.recurring.find(x=>x.id===r.id);
    if(b.dataset.ruleskip){if(!next.skipped.includes(selected))next.skipped.push(selected);}
    if(b.dataset.ruleunskip)next.skipped=next.skipped.filter(k=>k!==selected);
    if(b.dataset.rulestop){let paid=state.transactions.some(t=>t.type==='fixed'&&t.recurringId===r.id&&t.date.startsWith(selected)),stop=paid?F.shift(selected,1):selected;if(!confirm(stop+'부터 반복을 중단할까요? 기존 실제 결제 기록은 유지합니다.'))return;if(stop<=next.start)n.recurring=n.recurring.filter(x=>x.id!==next.id);else next.end=F.shift(stop,-1);}
    await commit(n);return;
  }
  switch(b.id){case 'export':backup();break;
case 'csv':download('my-finance-transactions.csv','\ufeff'+[['날짜','유형','사용처','카테고리','결제수단','USD','원화원금상환','기본급 USD','추가수입 USD','급여 지급자','생활비 조정 USD','계좌','카드','이체 대상','상태'],...state.transactions.map(t=>[t.date,labels[t.type],t.name,categoryOf(t),t.method,(t.amount/100).toFixed(2),t.won??'',(F.payBase(t)/100).toFixed(2),(F.bonusOf(t)/100).toFixed(2),t.paySource||'',(F.delta(t)/100).toFixed(2),...['wallet','cardId','toWallet'].map(k=>F.accounts(state).find(a=>a.id===t[k])?.name||''),t.date>nowDay()?'예정':'실제'])].map(a=>a.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8');break;case 'restore':$('restoreFile').click();break;case 'persist':try{let ok=await navigator.storage?.persist?.();alert(ok?'브라우저가 저장소 보존을 승인했습니다. 백업은 계속 필요합니다.':'브라우저가 저장소 보존을 보장하지 않습니다. JSON 백업을 보관하세요.')}catch{alert('저장소 보존을 요청할 수 없습니다.')}break;case 'reset':if(confirm('전체 기록과 설정을 삭제합니다. 먼저 백업했나요?')&&confirm('정말 삭제할까요?'))await commit(F.defaults(),'초기화 완료');break}});
$('restoreFile').onchange=async e=>{let file=e.target.files[0];if(!file)return;try{let n=F.validate(JSON.parse(await file.text()));if(confirm(`백업의 기록 ${n.transactions.length}건으로 현재 모든 데이터를 교체할까요? 먼저 현재 데이터를 백업하세요.`)){selected=n.settings.start;tab='home';await commit(n,'백업 복원 완료 · 로컬 저장')}}catch(err){alert('복원 실패: '+err.message)}e.target.value=''};
$('view').addEventListener('submit',async e=>{
 e.preventDefault();if(e.target.id!=='settingsForm')return;
 const fd=new FormData(e.target),n=clone(),c=n.settings;
 for(const [k,v] of fd){
   if(k==='override'){if(locked(selected))continue;
     if(v==='')delete n.months[selected];else n.months[selected]={monthly:F.cents(v)};
   }else if(['insuranceFirst','insuranceDue','rateDate','carPurchased','goalAsOf','openingDate'].includes(k))c[k]=v;
   else if(['rate','loanKRW'].includes(k))c[k]=Number(v);
   else if(['openingCard','openingCash'].includes(k)&&v==='')c[k]=null;
   else c[k]=F.cents(v);
 }
 if(e.target.dataset.key==='assets'&&(!c.openingDate||!c.goalAsOf))return alert('두 기준일을 입력하세요.');
 if(e.target.dataset.key==='insurance'&&(!c.insuranceFirst||!c.insuranceDue||c.insuranceDue<c.insuranceFirst))return alert('보험 기간을 확인하세요.');
 await commit(n);
});
(async()=>{try{db=await openDB();let saved=await read();if(saved)state=F.validate(saved);else await write(state);ready=true;render();status(saved?'기기 내부 저장 · 동기화 없음':'처음 사용: 설정 → JSON 복원으로 개인 가계부를 불러오세요.');if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{if(navigator.serviceWorker.controller)status('기기 내부 저장 · 오프라인 사용 가능')}).catch(()=>status('오프라인 캐시 설치 실패 · 온라인에서 다시 열어주세요.'));}catch(e){render();status('저장소 오류: '+e.message+' · 저장 기능을 사용할 수 없습니다.')}})();

let shownDay=nowDay();
function updateDay(){if(shownDay===nowDay()||!ready||document.querySelector('dialog[open]'))return;
if(selected===shownDay.slice(0,7))selected=nowDay().slice(0,7);shownDay=nowDay();render()}
window.addEventListener('pageshow',updateDay);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateDay()});
setInterval(updateDay,60000);
