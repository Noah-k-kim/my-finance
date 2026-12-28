'use strict';
const F=Fin,$=id=>document.getElementById(id), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), M=F.money, moneyClass=n=>n<0?'bad':'good';
const labels={expense:'지출',fixed:'고정지출',income:'정규 급여',bonus:'기타 수입',extra:'별도 비상금 수입',payment:'카드 대금 납부',loan:'학자금 상환',insurance:'보험료 납부',transfer:'목표 저축 이체'};let state=F.defaults(),db,tab='home',selected=F.month(new Date()),editing=null,entryRule=null,ruleEditing=null,ready=false;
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
const funds=['payment','loan','insurance','transfer'];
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
function txHTML(t){return `<button class="tx" data-edit="${esc(t.id)}"><span><b>${esc(t.name)}</b><small>${esc(t.date.slice(5))} · ${esc(t.type==='income'?payNames[t.paySource]||'급여':categoryOf(t)||labels[t.type])+(t.type==='income'&&F.delta(t)?' · 생활비 '+signed(F.delta(t)):'')}${['expense','fixed','insurance'].includes(t.type)?' · '+esc(t.method):''}</small></span><b>${['income','bonus','extra'].includes(t.type)?'+':''}${M(t.amount)}</b></button>`}
function home(){let x=F.monthly(state,selected),ws=F.weeks(state,selected),today=F.date(new Date()),active=ws.findIndex(w=>today>=w.from&&today<=w.to),cur=ws[active],next=ws[active+1];let out=`<section class="card hero"><div class="row"><span class="muted">이번 달 남은 변동 생활비</span><span class="chip">월 예산</span></div><div class="money">${M(x.remaining)}</div>${bar(x.variable+x.saved,x.budget)}<div class="row"><small>사용 ${M(x.variable)}</small><small>예산 ${M(x.budget)}</small></div>${x.budget!==x.c.monthly?line('이달 수입에 따른 조정',signed(x.budget-x.c.monthly),moneyClass(x.budget-x.c.monthly)):''}${x.saved?line('지난 주 절약분 · 저축 배정',M(x.saved),'good'):''}</section>`;
if(cur)out+=section('이번 주 생활비',line('기본 예산',M(cur.base))+line('전주 초과분',M(cur.carry))+line('급여 차액',signed(F.sum(cur.bonuses.filter(t=>t.type==='income').map(F.delta))))+line('기타 수입',signed(F.sum(cur.bonuses.filter(t=>t.type==='bonus').map(F.delta))))+line('사용액',M(cur.used)))+`<div class="grid" style="margin-bottom:13px">${metric('이번 주 '+(cur.remaining<0?'초과':'잔여'),M(Math.abs(cur.remaining)),moneyClass(cur.remaining))}${metric('다음 주 잠정 예산',next?M(Math.max(0,next.budget)):'월말')}</div>`;
out+=section('주차별 예산 · 일요일~토요일',ws.map((w,i)=>`<div class="week"><div class="row"><b>${i+1}주차 <small>${w.from.slice(5)} ~ ${w.to.slice(5)}</small></b><b>${M(w.used)} / ${M(w.budget)}</b></div>${bar(w.used,w.budget)}<div class="row"><small>기본 ${M(w.base)}${w.carry?' · 전주 초과 '+M(w.carry):''}${w.extra?' · 수입 조정 '+signed(w.extra):''}</small><b class="${moneyClass(w.remaining)}">${w.remaining<0?'초과':'잔여'} ${M(Math.abs(w.remaining))}</b></div>${w.bonuses.length?`<details><summary>생활비 조정 ${signed(w.extra)} 보기</summary>${w.bonuses.map(t=>line(t.name,signed(F.delta(t)),moneyClass(F.delta(t)))).join('')}</details>`:''}${w.saved?line('절약분 · 저축 배정',M(w.saved),'good'):''}${w.list.length?`<details ${i===active||active===-1&&i===0?'open':''}><summary>지출 ${w.list.length}건 보기</summary>${w.list.sort((a,b)=>a.date.localeCompare(b.date)).map(txHTML).join('')}</details>`:'<small>기록된 지출 없음</small>'}</div>`).join('')+'<p class="muted">같은 달의 다음 주에는 초과 금액만 차감합니다. 지난 주 절약분은 저축에 배정하며, 급여 차액과 기타 수입은 입금된 주에 반영합니다.</p>');
let cats=[...new Set([...F.CATS,...x.tx.filter(t=>t.type==='expense').map(t=>t.category)])];out+=section('월간 카테고리별 실제 지출',cats.map(c=>{let v=F.sum(x.tx.filter(t=>t.type==='expense'&&t.category===c).map(t=>t.amount));return `<div class="row"><span>${esc(c)}</span><b>${M(v)}</b></div>${bar(v,x.variable)}`}).join('')+line('합계',M(x.variable)));
out+=section('월 수입 및 고정비',`<div class="sectionlabel">기본급 입금 현황</div><div class="submoney">${M(x.actualIncome)} <small>/ ${M(x.income)}</small></div>${bar(x.actualIncome,x.income)}<div class="row"><small>입금 ${x.income?Math.round(x.actualIncome/x.income*100):0}%</small><small>입금 예정 ${M(Math.max(0,x.income-x.actualIncome+F.sum(x.tx.map(t=>Math.min(0,F.delta(t))))))}</small></div>`+line('급여 초과분',M(F.sum(x.tx.filter(t=>t.type==='income').map(F.bonusOf))),'good')+line('급여 부족분',M(F.sum(x.tx.map(t=>Math.min(0,F.delta(t))))))+line('기타 수입',M(F.sum(x.tx.filter(t=>t.type==='bonus').map(F.bonusOf))))+line('별도 비상금 급여',M(x.extra))+line('총 실제 입금액',M(x.actualTotal))+line('고정비 예산 (주거비 포함)',M(x.fixedBudget))+line('고정비 실제 결제',M(x.fixed))+line('그중 구독료',M(subscriptionTotal(x.tx)))+line('고정비 예산 잔여',M(x.fixedBudget-x.fixed),moneyClass(x.fixedBudget-x.fixed))+line('보험 적립 예산',M(x.reserve))+line('기본 수입에서 상환·저축 배정 가능 (예상)',M(x.planned),moneyClass(x.planned))+line('완료 주차 절약분 (추가 저축 배정)',M(x.saved),'good')+line('예상 상환·저축 배정 + 절약분',M(x.planned+x.saved),moneyClass(x.planned+x.saved))+'<p class="muted">예산상 배정이며 실제 계좌 잔액은 아닙니다. 별도 비상금 급여는 기본 예산에 포함하지 않습니다.</p>');out+=recurringSection();return out}
function recurringSection(){
  const rows=F.recurringRows(state,selected),skipped=(state.recurring||[]).filter(r=>r.start<=selected&&(!r.end||selected<=r.end)&&(r.skipped||[]).includes(selected));
  const renderRule=r=>`<div class="rec-row"><div class="row"><b>${esc(r.name)}</b><b>${F.variableRule(r)?(r.paidCount?M(r.paid):"금액 미정"):M(r.amount)}</b></div><div class="row"><small>${r.due.slice(5)} 예정 · ${esc(r.method)} · ${F.variableRule(r)?'매월 변동 금액':r.covered?'기존 예산 포함':'추가 고정비 예산'}</small><b class="${r.paidCount?'good':'muted'}">${r.paidCount?'결제 '+M(r.paid):'미결제'}</b></div><div class="rec-actions"><button data-rulepay="${esc(r.id)}">${r.paidCount?'결제 기록 보기':'결제 기록'}</button><button data-ruleedit="${esc(r.id)}">수정</button>${r.paidCount?'':`<button data-ruleskip="${esc(r.id)}">이번 달 건너뛰기</button>`}<button class="danger" data-rulestop="${esc(r.id)}">반복 중단</button></div></div>`;
  const subs=rows.filter(r=>categoryOf(r)==='구독료');
  const body=rows.filter(r=>categoryOf(r)!=='구독료').map(renderRule).join('')+
    (subs.length?`<details class="subscriptions" open><summary>구독료 · ${subs.length}건</summary>${subs.map(renderRule).join('')}</details>`:'');
  return section('매월 반복 고정지출',body+skipped.map(r=>`<div class="row line"><span>${esc(r.name)} · 이번 달 건너뜀</span><button data-ruleunskip="${esc(r.id)}">복원</button></div>`).join('')+(rows.length||skipped.length?'':'<p class="muted">반복 설정된 고정지출이 없습니다. 고정지출 등록 시 매월 반복을 선택하세요.</p>')+'<button class="primary rec-add" id="addRule">＋ 반복 예정 항목 추가</button><p class="muted">미결제 예정 항목은 실제 지출이나 카드 잔액에 포함하지 않습니다. 반복 중단해도 기존 결제 기록은 남습니다.</p>');
}
function ledger(){let x=F.monthly(state,selected),tx=x.tx.slice().sort((a,b)=>b.date.localeCompare(a.date));return recurringSection()+section('전체 기록 · '+tx.length+'건',`<div class="grid">${metric('변동 지출',M(x.variable))}${metric('고정지출 실제',M(x.fixed))}</div><div class="spacer"></div>${tx.length?tx.map(txHTML).join(''):'<p class="muted">아직 기록이 없습니다. ＋ 기록으로 추가하세요.</p>'}<p class="muted">내역을 누르면 수정 또는 삭제할 수 있습니다.</p>`)}
function cash(){let x=F.monthly(state,selected),c=x.c,now=F.date(new Date()),end=selected+'-'+String(F.days(selected)).padStart(2,'0'),through=end<now?end:now,b=F.balances(state,through),reserve=F.reserveBalance(state,selected,through);let planLoan=state.settings.rate>0?Math.min(Math.max(0,x.planned),Math.ceil(F.loanRemaining(state)/c.rate*100)+x.loan):0;let extra=F.sum(state.transactions.filter(t=>t.date<=through&&t.type==='extra').map(t=>t.amount));let fixedPlan=[['렌트',c.rent],['수도세',c.water],['전기세',c.power],['주거비 예비비',c.housing-c.rent-c.water-c.power],['구독료 기본 예산',c.gpt+c.claude],['통신비',c.phone],['기타 고정비',c.other]];if(x.car)fixedPlan.push(['테슬라 할부',c.carPayment],['FSD',c.fsd],['충전 및 유지비',c.charging],['등록비',c.registration]);return section('자금 기록',`<div class="grid">${funds.map(k=>`<button data-fund="${k}">${labels[k]}</button>`).join('')}</div>`)+section('현금 · 신용카드',`<div class="grid">${metric('보유 현금 (기록 기준)',M(b.cash))}${metric('미상환 카드 (기록 기준)',M(b.card))}${metric('이달 카드 사용',M(x.card))}${metric('이달 즉시 결제',M(x.direct))}</div>${line('이달 카드 대금 납부',M(x.payment))}${line('별도 비상금 수입 누계',M(extra))}<p class="warn">초기 통장·카드 잔액이 없으면 실제 잔액은 미확인입니다. 카드 결제는 현금 출금과 카드 잔액 감소로만 처리하며 생활비에 중복 반영하지 않습니다.</p>`)+section('월 고정지출 · 예산',fixedPlan.map(([n,v])=>line(n,M(v))).join('')+line('추가 반복 고정비',M(x.newFixed))+line('보험 월 적립',M(x.reserve))+line('고정비 및 적립 합계',M(x.fixedBudget+x.reserve))+line('고정비 실제 지출',M(x.fixed)))+section('예상 급여의 목적별 분배',line('월 기본 실수령액',M(x.income))+line('주거비 및 기타 고정비',M(x.fixedBudget))+line('변동 생활비 전체',M(x.budget))+line('급여 차액 및 기타 수입',signed(x.budget-x.c.monthly))+line('보험 적립',M(x.reserve))+line('학자금 상환 목표 (실적 포함)',M(planLoan))+line('순수 저축 목표',M(x.planned-planLoan+x.saved),moneyClass(x.planned-planLoan+x.saved))+`<p class="warn">예산 시나리오이며 실제 가용 현금이 아닙니다. 카드 미상환액·다음 달 월세 등은 납부 전 별도 확보하세요. 12월 렌트가 이미 납부된 경우에도 다음 달 렌트 예산은 유지합니다.</p>`)+section('자동차 보험 적립',`<div class="money">${M(reserve)} <small>/ ${M(x.car?c.carInsurance*6:c.insuranceBill)}</small></div>${bar(reserve,x.car?c.carInsurance*6:c.insuranceBill)}${line('이번 달 가정 적립',M(x.reserve))}${line('이번 달 실제 보험료 납부',M(x.insurance))}<p class="muted">월별 적립을 했다고 가정한 준비금입니다. 실제 보험료 납부 기록을 추가하면 적립액에서 차감됩니다. 통장 잔액과는 별개입니다.</p>`)}
function goals(){let c=state.settings,loan=F.loanRemaining(state),goal=goalBalance(),rows=F.forecast(state,selected),finish=rows.find(r=>r.debt===0),car=rows.find(r=>r.event==='테슬라 구매'),house=rows.find(r=>r.car&&r.cash>=c.houseGoal&&c.houseGoal>0),totalPaid=Math.max(0,c.loanKRW-loan),won=n=>'₩'+n.toLocaleString('ko-KR');return section('한국 학자금 대출',`<div class="money">${won(loan)}</div><div class="submoney">${c.rate?M(Math.ceil(loan/c.rate*100)):'환율 미설정'}</div>${bar(totalPaid,c.loanKRW)}${line('누적 원금 상환',won(totalPaid))}${line('송금 환율 (직접 입력)',c.rate?`₩${c.rate.toLocaleString()} / USD`:'미설정')}${line('환율 확인일',c.rateDate||'미확인')}${line('1회 송금 한도',M(c.loanLimit))}<p class="muted">WireBarley의 실제 USD→KRW 견적을 설정에서 갱신하세요. 자동 실시간 조회는 제공하지 않습니다.</p><a href="https://www.wirebarley.com/ko/us/send-money/korea" target="_blank" rel="noopener noreferrer">WireBarley 미국 → 한국 (USD → KRW)</a>`)+section('테슬라 · 주택 목표',`<div class="sectionlabel">목표용 현금 (직접 입력 + 이체 기록)</div><div class="money">${M(goal)}</div>${line('테슬라 구매 전 목표',M(c.carGoal))}${bar(goal,c.carGoal)}${line('테슬라 초기 구매 비용',M(c.carInitial))}${line('테슬라 구매일',c.carPurchased||'아직 구매 전')}${line('주택 구매 현금 목표',M(c.houseGoal))}${bar(goal,c.houseGoal)}<p class="muted">목표 현금은 자동 통장 조회가 아닌 수동 잔액이며, 테슬라 구매 시 설정에서 구매일과 실제 잔여 목표 현금을 갱신하세요.</p>`)+section('예상 재정 타임라인',`<div class="grid">${metric('학자금 완납 예상',finish?.month||'미정')}${metric('테슬라 구매 예상',c.carPurchased||car?.month||'미정')}${metric('주택 자금 달성 예상',house?.month||'미정')}${metric('차량 구매 후 기본 월 저축',M(2*(c.payA+c.payB)-c.monthly-c.housing-c.gpt-c.claude-c.phone-c.other-c.carInsurance-c.carPayment-c.fsd-c.charging-c.registration-F.recurringBudget(state,selected)))}</div><p class="warn">${esc(selected)}부터 현재 잔액과 기본 월 예산을 적용한 가상 계획. 학자금 이자, 환율 변화, 물가 상승 및 별도 비상금은 제외. 월말 구매 후 다음 달부터 유지비를 적용합니다.</p><details><summary>월별 예상 현금 보기</summary><div class="scroll"><table><thead><tr><th>월</th><th>학자금 잔액</th><th>목표 현금</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.month)}${r.event?'<br><small>'+esc(r.event)+'</small>':''}</td><td>${M(r.debt)}</td><td>${M(r.cash)}</td></tr>`).join('')}</tbody></table></div></details>`)}
function goalBalance(){return state.settings.goalCash+F.sum(state.transactions.filter(t=>t.type==='transfer'&&t.date>=state.settings.goalAsOf).map(t=>t.amount))}
const fields=[['monthly','기본 월 변동 생활비'],['housing','주거비 총 예산'],['rent','렌트'],['water','수도세'],['power','전기세'],['gpt','GPT'],['claude','Claude'],['phone','통신비'],['other','기타 고정비'],['payA','Noah 기본급 (2주급 실수령액)'],['payB','Hojung 기본급 (1회 실수령액)'],['insuranceBill','기존 6개월 보험료'],['insuranceInitial','기존 보험 적립액'],['insuranceCatchup','갱신 전 월 적립액'],['insuranceNormal','기존 정상 월 적립액'],['loanLimit','1회 송금 한도 (USD)'],['carGoal','테슬라 구매 전 목표 현금'],['carInitial','테슬라 초기 비용'],['carPayment','테슬라 월 할부'],['carInsurance','차량 2대 월 보험료'],['fsd','FSD 월 구독료'],['charging','추가 충전·유지비'],['registration','월 등록비 적립'],['houseGoal','주택 구매 목표 현금'],['goalCash','목표 현금 초기 잔액']];
const numField=(k,l,val,step='.01',min='0')=>`<label>${esc(l)}<input name="${k}" type="number" inputmode="decimal" step="${step}" ${min!==null?'min="'+min+'"':''} value="${val??''}"></label>`;const dateField=(k,l,v,type='date')=>`<label>${esc(l)}<input name="${k}" type="${type}" value="${esc(v)}"></label>`;
function settings(){let c=state.settings;return '<button class="primary rec-add" id="openPay">기본 수입 설정</button>'+recurringSection()+section('조회 월 예산 변경',`<form id="monthForm">${numField('monthly','이달 변동 생활비 (USD)',F.config(state,selected).monthly/100)}<button class="primary" type="submit">${esc(selected)} 예산 저장</button></form>`)+section('기본 설정',`<form id="settingsForm"><h3>기본 예산</h3>${fields.slice(0,11).filter(([k])=>!['gpt','claude','payA','payB'].includes(k)).map(([k,l])=>numField(k,l,c[k]/100)).join('')}<h3>구독료 기본 예산</h3>${numField('gpt','GPT',c.gpt/100)}${numField('claude','Claude',c.claude/100)}<h3>자동차 보험</h3>${fields.slice(11,15).map(([k,l])=>numField(k,l,c[k]/100)).join('')}${dateField('insuranceFirst','적립 시작 월',c.insuranceFirst,'month')}${dateField('insuranceDue','첫 갱신 납부 월',c.insuranceDue,'month')}<h3>학자금</h3>${numField('loanKRW','관리 시작 시점 원화 원금 (KRW)',c.loanKRW,'1')}${numField('rate','WireBarley 실제 환율 (KRW/USD)',c.rate,'0.01')}${dateField('rateDate','환율 확인일',c.rateDate)}${numField('loanLimit','1회 송금 한도 (USD)',c.loanLimit/100)}<h3>차량 및 주택 목표</h3>${fields.slice(16).map(([k,l])=>numField(k,l,c[k]/100)).join('')}${dateField('carPurchased','실제 차량 구매일 (미구매는 비워 둠)',c.carPurchased)}${dateField('goalAsOf','목표 현금 초기 기준일',c.goalAsOf)}<h3>실제 잔액 시작값</h3>${dateField('openingDate','잔액 기준일 (이 날 기록부터 반영)',c.openingDate)}${numField('openingCash','기준일 시작 통장·현금 (USD, 미확인은 빈칸)',c.openingCash===null?'':c.openingCash/100,'.01',null)}${numField('openingCard','기준일 시작 미상환 카드 (USD, 미확인은 빈칸)',c.openingCard===null?'':c.openingCard/100,'.01',null)}<button type="submit" class="primary">기본 설정 저장</button></form>`)+section('데이터 및 백업',`<p class="muted">기기에만 저장합니다. 백업에는 개인 재정정보가 들어 있으니 공개 저장소에 업로드하지 마세요.</p><div class="actions"><button id="export">JSON 백업</button><button id="csv">CSV 내보내기</button></div><div class="actions"><button id="restore">JSON 복원</button><button id="persist">저장소 보존 요청</button></div><div class="actions"><button id="reset" class="danger">모든 데이터 삭제</button></div><p class="warn">기기 간 동기화 없음. 웹앱을 삭제하거나 브라우저 데이터가 지워지면 복원이 필요합니다. 백업은 Files/iCloud Drive 등 개인 공간에 보관하세요.</p>`)}
function render(){ $('month').value=selected;document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));$('view').innerHTML=({home,ledger,cash,goals,settings}[tab])(); }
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
  if(type==='fixed'&&!editing&&!entryRule){form.elements.repeat.checked=true;setCovered();}
  refreshPreview();
}
function syncMode(f,byCategory=false){
  if(byCategory)f.elements.mode.value=F.variableRule({category:f.elements.category.value})?'variable':'fixed';
  const variable=f.elements.mode.value==='variable';
  f.querySelector('.variableNote').hidden=!variable;
  f.elements.covered.closest('label').hidden=variable;
  if(f.id==='ruleForm'){
    f.elements.amount.disabled=variable;
    f.elements.amount.closest('label').hidden=variable;
  }
}
for(const f of [$('entryForm'),$('ruleForm')])f.elements.mode.onchange=()=>syncMode(f);
function setCovered(){let f=$('entryForm');syncMode(f,true);f.elements.covered.checked=f.elements.category.value!=='기타 고정비';}
function refreshPreview(){
  let f=$('entryForm'),type=f.elements.type.value,source=f.elements.paySource.value,amount=F.cents(f.elements.amount.value);
  $('repeatOptions').hidden=!f.elements.repeat.checked;
  $('payPreview').textContent='';
  if(type!=='income')return;
  const preview=$('payPreview');
  if(source==='other'){preview.textContent='기타 수입 전액을 입금된 주 생활비에 더합니다.';return}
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
  f.elements.amount.value=t?t.amount/100:rule&&!F.variableRule(rule)?rule.amount/100:'';f.elements.name.value=t?.name||rule?.name||(fund?labels[fund]:'');f.elements.won.value=t?.won??'';
  f.elements.repeat.checked=!t&&!rule&&f.elements.type.value==='fixed';
  f.elements.covered.checked=f.elements.category.value!=='기타 고정비';syncMode(f,true);refreshPreview();$('entry').showModal();
}
function openRule(r){
  ruleEditing=r?.id||null;let f=$('ruleForm');f.reset();$('ruleTitle').textContent=r?'반복 항목 수정':'반복 예정 항목 추가';
  f.elements.category.innerHTML=options('fixed',categoryOf(r)||'기타 고정비');f.elements.name.value=r?.name||'';f.elements.amount.value=r?.amount?r.amount/100:'';
  f.elements.day.value=r?.day||1;f.elements.start.value=r?.start||selected;f.elements.method.value=r?.method||'Credit';f.elements.covered.checked=r?.covered??false;f.elements.mode.value=r&&F.variableRule(r)?'variable':'fixed';syncMode(f);$('ruleDialog').showModal();
}
function download(name,data,mime){let url=URL.createObjectURL(new Blob([data],{type:mime})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(url)},1000)}
function csvCell(v){let a=String(v??'');if(/^[=+\-@\t\r]/.test(a))a="'"+a;return '"'+a.replace(/"/g,'""')+'"'}
$('add').onclick=()=>openEntry();$('prev').onclick=()=>{selected=F.shift(selected,-1);render()};$('next').onclick=()=>{selected=F.shift(selected,1);render()};$('month').onchange=e=>{if(e.target.value){selected=e.target.value;render()}};$('nav').onclick=e=>{let b=e.target.closest('[data-tab]');if(b){tab=b.dataset.tab;render();window.scrollTo(0,0)}};$('type').onchange=()=>typeChanged();document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).close());
$('entryForm').addEventListener('input',refreshPreview);
$('entryForm').elements.category.addEventListener('change',()=>{if($('type').value==='fixed'&&!entryRule)setCovered();});
$('ruleForm').elements.category.addEventListener('change',e=>{syncMode($('ruleForm'),true);$('ruleForm').elements.covered.checked=e.target.value!=='기타 고정비';});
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
  if(type==='fixed'){
    if(entryRule)t.recurringId=entryRule.id;
    else if(fd.get('repeat')){
      let duplicate=n.recurring.find(r=>r.name.trim().toLowerCase()===t.name.toLowerCase()&&r.start<=t.date.slice(0,7)&&(!r.end||r.end>=t.date.slice(0,7)));
      if(duplicate){if(!confirm('같은 이름의 반복 항목이 있습니다. 이 항목에 결제 기록을 연결할까요?'))return;t.recurringId=duplicate.id;}
      else {let r={id:uid(),name:t.name,variable:fd.get('mode')==='variable',amount:fd.get('mode')==='variable'?0:t.amount,category:t.category,method:t.method,day:Number(t.date.slice(8)),start:t.date.slice(0,7),end:'',covered:!!fd.get('covered'),skipped:[]};n.recurring.push(r);t.recurringId=r.id;}
    }
  }
  putEntry(n,t,old);selected=t.date.slice(0,7);if(await commit(n))$('entry').close();
};
$('ruleForm').onsubmit=async e=>{
  e.preventDefault();let fd=new FormData(e.target),n=clone(),prior=n.recurring.find(r=>r.id===ruleEditing);
  const variable=fd.get('mode')==='variable';
  let r={id:prior?.id||uid(),name:fd.get('name').trim(),variable,amount:variable?(prior?.amount||0):F.cents(fd.get('amount')),category:fd.get('category'),method:fd.get('method'),day:Number(fd.get('day')),start:fd.get('start'),end:prior?.end||'',covered:!!fd.get('covered'),skipped:prior?.skipped||[]};
  if(!r.name||!r.start||(!variable&&r.amount<=0)||r.end&&r.end<r.start)return alert('반복 항목의 금액, 이름, 시작 월을 확인하세요.');
  n.recurring=n.recurring.filter(x=>x.id!==r.id);n.recurring.push(r);if(await commit(n))$('ruleDialog').close();
};
$('deleteEntry').onclick=async()=>{if(editing&&confirm('이 기록을 삭제할까요?')){let n=clone();n.transactions=n.transactions.filter(t=>t.id!==editing);F.reconcile(n,state.transactions.find(t=>t.id===editing));if(await commit(n,'삭제 완료'))$('entry').close()}};
$('view').addEventListener('click',async e=>{let b=e.target.closest('button');if(!b)return;if(b.id==='openPay'){showPay();return}if(funds.includes(b.dataset.fund)){openEntry(null,null,b.dataset.fund);return}if(b.dataset.edit){openEntry(state.transactions.find(t=>t.id===b.dataset.edit));return}if(b.id==='addRule'){openRule();return}
  let r=state.recurring.find(r=>r.id===(b.dataset.rulepay||b.dataset.ruleedit||b.dataset.ruleskip||b.dataset.ruleunskip||b.dataset.rulestop));
  if(r){
    if(b.dataset.rulepay){let row=F.recurringRows(state,selected).find(x=>x.id===r.id);if(row?.paidId)openEntry(state.transactions.find(t=>t.id===row.paidId));else openEntry(null,r);return}
    if(b.dataset.ruleedit){openRule(r);return}
    let n=clone(),next=n.recurring.find(x=>x.id===r.id);
    if(b.dataset.ruleskip){if(!next.skipped.includes(selected))next.skipped.push(selected);}
    if(b.dataset.ruleunskip)next.skipped=next.skipped.filter(k=>k!==selected);
    if(b.dataset.rulestop){let paid=state.transactions.some(t=>t.type==='fixed'&&t.recurringId===r.id&&t.date.startsWith(selected)),stop=paid?F.shift(selected,1):selected;if(!confirm(stop+'부터 반복을 중단할까요? 기존 실제 결제 기록은 유지합니다.'))return;if(stop<=next.start)n.recurring=n.recurring.filter(x=>x.id!==next.id);else next.end=F.shift(stop,-1);}
    await commit(n);return;
  }
  switch(b.id){case 'export':download(`my-finance-backup-${F.date(new Date())}.json`,JSON.stringify(state,null,2),'application/json');break;case 'csv':download('my-finance-transactions.csv','\ufeff'+[['날짜','유형','사용처','카테고리','결제수단','USD','원화원금상환','기본급 USD','추가수입 USD','급여 지급자','생활비 조정 USD'],...state.transactions.map(t=>[t.date,labels[t.type],t.name,categoryOf(t),t.method,(t.amount/100).toFixed(2),t.won??'',(F.payBase(t)/100).toFixed(2),(F.bonusOf(t)/100).toFixed(2),t.paySource||'',(F.delta(t)/100).toFixed(2)])].map(a=>a.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8');break;case 'restore':$('restoreFile').click();break;case 'persist':try{let ok=await navigator.storage?.persist?.();alert(ok?'브라우저가 저장소 보존을 승인했습니다. 백업은 계속 필요합니다.':'브라우저가 저장소 보존을 보장하지 않습니다. JSON 백업을 보관하세요.')}catch{alert('저장소 보존을 요청할 수 없습니다.')}break;case 'reset':if(confirm('전체 기록과 설정을 삭제합니다. 먼저 백업했나요?')&&confirm('정말 삭제할까요?'))await commit(F.defaults(),'초기화 완료');break}});
$('restoreFile').onchange=async e=>{let file=e.target.files[0];if(!file)return;try{let n=F.validate(JSON.parse(await file.text()));if(confirm(`백업의 기록 ${n.transactions.length}건으로 현재 모든 데이터를 교체할까요? 먼저 현재 데이터를 백업하세요.`)){selected=n.settings.start;tab='home';await commit(n,'백업 복원 완료 · 로컬 저장')}}catch(err){alert('복원 실패: '+err.message)}e.target.value=''};
$('view').addEventListener('submit',async e=>{e.preventDefault();let fd=new FormData(e.target),n=clone();if(e.target.id==='monthForm'){n.months[selected]={monthly:F.cents(fd.get('monthly'))};await commit(n);return}if(e.target.id!=='settingsForm')return;for(let [k] of fields)if(fd.has(k))n.settings[k]=F.cents(fd.get(k));for(let k of ['loanKRW','rate'])n.settings[k]=Number(fd.get(k));for(let k of ['insuranceFirst','insuranceDue','rateDate','carPurchased','goalAsOf','openingDate'])n.settings[k]=fd.get(k);for(let k of ['openingCash','openingCard'])n.settings[k]=fd.get(k)===''?null:F.cents(fd.get(k));if(n.settings.housing<n.settings.rent+n.settings.water+n.settings.power)return alert('주거비 총 예산은 렌트·수도·전기 합계 이상으로 설정하세요.');if(!n.settings.openingDate||!n.settings.goalAsOf||!n.settings.insuranceFirst||!n.settings.insuranceDue||n.settings.insuranceDue<n.settings.insuranceFirst)return alert('기준일 및 보험 기간을 확인하세요.');await commit(n)});
(async()=>{try{db=await openDB();let saved=await read();if(saved)state=F.validate(saved);else await write(state);ready=true;render();status(saved?'기기 내부 저장 · 동기화 없음':'처음 사용: 설정 → JSON 복원으로 개인 가계부를 불러오세요.');if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{if(navigator.serviceWorker.controller)status('기기 내부 저장 · 오프라인 사용 가능')}).catch(()=>status('오프라인 캐시 설치 실패 · 온라인에서 다시 열어주세요.'));}catch(e){render();status('저장소 오류: '+e.message+' · 저장 기능을 사용할 수 없습니다.')}})();
