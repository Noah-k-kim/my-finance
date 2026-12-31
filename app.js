'use strict';
const $ = id=>document.getElementById(id), first='2027-01', key='my-finance-2027.personal.v1', sheet=$('sheet');
const pad=n=>String(n).padStart(2,'0');
function today(){let d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
const nowMonth=()=>today().slice(0,7)<first?first:today().slice(0,7);
const uid=()=>'u'+crypto.randomUUID().replaceAll('-','');
const esc=(v='')=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>n==null?'미입력':(n<0?'−':'')+'$'+(Math.abs(n)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const dollars=n=>n==null?'':String(n/100);
const md=d=>Number(d.slice(5,7))+'.'+pad(d.slice(8));
const monthName=m=>m.slice(0,4)+'년 '+Number(m.slice(5))+'월';
const dateIn=m=>m===today().slice(0,7)?today():m+'-01';
const icons={
info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.3',
home:'M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
list:'M5 4h14v17l-3-2-4 2-4-2-3 2V4ZM9 9h6m-6 5h4',
wallet:'M19 8V4L5 6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16V8H4m17 4h-5a2 2 0 0 0 0 4h5',
report:'M4 20V10h4v10zm6 0V4h4v16zm6 0V7h4v13z',
gear:'M8 4l1-2h6l1 3 3-.2 3 5-2 2 2 2-3 5-3-.2-1 3H9l-1-3H5l-3-5 2-2-2-2 3-5 3 .2ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
back:'M14.5 5l-7 7 7 7',next:'M9.5 5l7 7-7 7',close:'M6 6l12 12M6 18L18 6',add:'M5 12h14M12 5v14',
calendar:'M3 7q0-2 2-2h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2zM3 10h18M8 3v4m8-4v4M8 15h1m4 0h2',
bolt:'M14 2L4 14h7l-1 8 10-12h-7z',drop:'M12 2C9 7 5 10 5 14a7 7 0 0 0 14 0c0-4-4-7-7-12ZM9 15q.3 2 2 2.5',
card:'M3 5h18v14H3zM3 10h18M7 15h3',bank:'M2 9l10-6 10 6zM3 21h18M6 12v6m6-6v6m6-6v6',
shop:'M3 4h3l3 12h10l2-9H7M11 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0M19 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
edit:'M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4',plus:'M12 2v20M2 12h20',ok:'M4 12l5 5 11-11',
coin:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M15 8h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9m3-10v2m0 8v2',
bell:'M4 18h16l-2-4v-4a6 6 0 0 0-12 0v4zM10 21h4M12 3V2',
};
function icon(name){return `<svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="${icons[name]}"/></svg>`}
const kinds={expense:'지출',fixed:'고정비',income:'수입',payment:'카드대금 납부',transfer:'이체 · 현금 이동',saving:'저축',loan:'학자금 상환',purchase:'상품권 구매'};
const cats={expense:['장보기','외식','카페','교통','생활용품','쇼핑','반려동물','의료','여가','기타'],fixed:['전기세','수도세','주거비','구독료','통신비','보험료','차량','기타 고정비'],income:['Noah','Hojung','기타수입']};
function initial(){
 const accounts=[['hp','은행 계좌 1'],['np','은행 계좌 2'],['nc','공동 계좌'],['cc','공동 신용카드'],['na','신용카드 1'],['ha','신용카드 2'],['hz','신용카드 3']].map(([id,name],i)=>({id,name,kind:i<3?'bank':'card',opening:null}));
 const bills=['전기세','수도세'].map((name,i)=>({id:'bill'+i,name,category:name,mode:'variable',amount:null,due:null}));
 return {version:7,accounts,plans:{[first]:{noah:0,hojung:0,save:0,loan:0,bills}},tx:[]};
}
// v7 and v8 share a local storage key. The old data stays intact until a user saves.
function upgrade(s){
 if(s?.version!==7)return s;
 validate(s);
 for(const a of s.accounts)if(a.kind==='bank'&&a.sub==='현금')a.kind='cash';
 if(!s.accounts.some(a=>a.kind==='cash')){
  const id=s.accounts.some(a=>a.id==='cash')?uid():'cash';
  s.accounts.push({id,name:'현금',kind:'cash',opening:null})
 }
 s.version=8;
 return s
}

let state=upgrade(initial()),raw=null,blocked=false,month=nowMonth(),tab='home',filter='all',q='',accFilter='',timer;
function warn(msg){$('warning').textContent=msg}
try{raw=localStorage.getItem(key);if(raw!==null){const s=upgrade(JSON.parse(raw));validate(s);state=s}}
catch{blocked=true;warn('기기 저장소를 읽지 못했어요. 일반 브라우저에서 다시 열어 주세요. 기존 데이터는 유지됩니다.')}
function save(next,msg='저장했어요'){
 validate(next);
 if(blocked)throw Error('기존 저장소를 확인할 수 없어 변경을 중단했어요.');
 if(localStorage.getItem(key)!==raw)throw Error('다른 창에서 기록이 바뀌었어요. 새로고침 후 다시 시도해 주세요.');
 const data=JSON.stringify(next);localStorage.setItem(key,data);raw=data;state=next;
 sheet.close();render();toast(msg)
}
function toast(msg){clearTimeout(timer);$('toast').textContent=msg;timer=setTimeout(()=>$('toast').textContent='',2600)}
function byId(id){return state.accounts.find(a=>a.id===id)}
const plan=()=>Calc.plan(state,month), summary=()=>Calc.compute(state,month,today());
function entries(){return state.tx.filter(t=>t.date.startsWith(month)).reverse().sort((a,b)=>b.date.localeCompare(a.date))}
function btn(act,label,cls='link',id=''){return `<button type="button" class="${cls}" data-act="${act}" data-id="${id}">${label}</button>`}
function card(title,content,ctrl='',extra=''){return `<section class="panel ${extra}"><div class="panelhead"><h2>${title}</h2>${ctrl}</div>${content}</section>`}
function line(label,n,cls=''){return `<div class="line ${cls}"><span>${label}</span><b>${money(n)}</b></div>`}
function mark(name){return `<i class="tile ${name}">${icon(name)}</i>`}
function empty(label,act='add',cta='기록 추가'){
return `<div class="empty"><svg width="94" height="78" viewBox="0 0 110 90" aria-hidden="true"><ellipse cx="53" cy="76" rx="39" ry="5" fill="#e4eee9"/><path d="M29 20l49-9 8 59-48 6Z" fill="#a4d9bd"/><g transform="rotate(7 52 47)"><rect width="46" height="58" x="28" y="15" rx="6" fill="#f5fffa" stroke="#35856c" stroke-width="2"/><path d="M36 12v7m10-7v7m10-7v7m10-7v7M38 34h25M38 44h18M38 54h12" stroke="#66af91" stroke-width="3" stroke-linecap="round"/></g><circle cx="74" cy="60" r="15" fill="#ffce71" stroke="#fff" stroke-width="2"/><path d="M74 54v12m-6-6h12" stroke="#976329" stroke-linecap="round" stroke-width="2.5"/><path d="M17 33v10m-5-5h10M89 20v8m-4-4h8" stroke="#75ba9d" stroke-width="2"/></svg><span>${label}</span>${btn(act,cta)}</div>`
}
const pageTabs={home:['home','홈'],history:['list','내역'],funds:['wallet','계좌'],report:['report','정산']};
function render(){
 $('gear').innerHTML=icon('gear');
 $('tabs').innerHTML=Object.entries(pageTabs).map(([id,[name,title]],i)=>(i===2?btn('add',icon('add')+'<span>기록</span>','mobile-add'):'')+`<button data-go="${id}" ${tab===id?'aria-current="page"':''}>${icon(name)}${title}</button>`).join('');
 $('month').innerHTML=`<div class="picker"><button data-act="prev" aria-label="이전 달" ${month===first?'disabled':''}>${icon('back')}</button><button data-act="months" class="dateName">${monthName(month)}</button><button data-act="next" aria-label="다음 달" ${month==='2099-12'?'disabled':''}>${icon('next')}</button></div>${month!==nowMonth()?btn('now','이번 달','small'):''}`;
 const r=summary();
 $('view').innerHTML=({home,history:historyView,funds,report})[tab](r);
}
function row(t){
 const k=t.type, income=k==='income',spend=['fixed','expense'].includes(k);
 const name=t.memo||t.category||kinds[k],dest=t.to?' → '+accountName(byId(t.to)):'';
 const info=[md(t.date),t.memo?t.category||kinds[k]:'',(spend&&t.method==='debit'?'데빗 · ':'')+accountName(byId(t.account))+dest,
 k==='purchase'?'액면 '+money(t.face)+' · 할인 +'+money(t.face-t.amount):t.tender>t.amount?'상품권 '+money(t.tender)+' · 거스름돈 +'+money(t.tender-t.amount):''].filter(Boolean).join(' · ');
 const sym=income?'+':spend?'−':'';
 return `<button class="row tx" data-act="entry" data-id="${t.id}">${mark(income?'coin':k==='payment'?'card':spend?'shop':'wallet')}<span class="grow"><strong>${t.date>today()?'<em>예정</em> ':''}${esc(name)}</strong><small>${esc(info)}</small></span><b class="${income?'green':spend?'':'neutral'}">${sym}${money(t.amount)}</b></button>`;
}

const billModes=[['flat','정액 고정비'],['variable','변동 고정비']];
function billGroups(items,renderRow){
 return billModes.map(([mode,label])=>{
   const group=items.filter(b=>b.mode===mode);
   return group.length?'<h3 class="bill-group">'+label+'</h3>'+group.map(renderRow).join(''):''
 }).join('')
}
function billDescription(b){
 if(b.mode==='flat')return (b.due?'':'매월 ')+money(b.amount);
 return b.provision==null?'지난달 금액 미입력':'지난달 '+money(b.provision)
}
function billRow(b,edit=false){
 const t=b.entry;
 const action=edit?'bill':t?'entry':'payBill';
 const caption=edit?billDescription(b):t?(t.date<=today()?'납부 ':'예정 ')+money(t.amount):billDescription(b);
 const day=b.due?'매월 '+b.due+'일 · ':'';
 return `<button class="row bill" type="button" data-act="${action}" data-id="${edit||!t?b.id:t.id}">${mark(b.category==='전기세'?'bolt':b.category==='수도세'?'drop':'calendar')}<span class="grow"><strong>${esc(b.name)}</strong><small>${day+caption}</small></span>${edit?icon('edit'):t?icon('next'):'<span class="tag">납부 기록</span>'}</button>`
}
function fixedView(){
 const r=summary(),f=r.forecast;
 const schedule=r.schedule.filter(b=>!f.closed||b.entry);
 const linked=new Set(schedule.map(b=>b.entry?.id).filter(Boolean));
 const extra=entries().filter(t=>t.type==='fixed'&&!linked.has(t.id));
 show('고정비',line('납부한 금액',r.fixed)+(!f.closed?line('미리 빼둔 금액',f.reserved):'')+
 (f.unknown?btn('seeds','지난달 금액 입력 · '+f.unknown+'건 미반영','soft wide'):'')+
 billGroups(schedule,b=>billRow(b))+
 (extra.length?'<h3 class="bill-group">기타 납부 내역</h3>'+extra.map(row).join(''):'')+
 btn('bills','매월 고정비 관리','soft wide')+btn('newFixed','고정비 기록 추가','link wide'))
}
function setBillSeed(s,key,id,value){
 if(value==null){
  if(s.billSeeds?.[key])delete s.billSeeds[key][id]
 }else{
  s.billSeeds??={};s.billSeeds[key]??={};s.billSeeds[key][id]=value
 }
}
function seeds(){
 const items=summary().unpaid.filter(b=>!b.entry&&b.mode==='variable'&&b.prior==null);
 show('지난달 납부액',note(monthName(month)+'에 미리 빼둘 금액이에요. 계좌 잔액과 납부 내역은 바뀌지 않아요.')+
 items.map(b=>cash('last_'+b.id,esc(b.name),b.provision)).join('')+note('지난달 금액을 모르면 비워 두세요.'),'저장',(v,s)=>{
   for(const b of items)setBillSeed(s,month,b.id,cents(v['last_'+b.id],true));
   save(s)
 })
}
function bills(){
 const list=summary().schedule;
 show('매월 고정비',billGroups(list,b=>billRow(b,true))+
 note('정액은 설정한 금액을, 변동은 지난달 납부액을 미리 빼둬요. 납부를 기록하면 차액만 반영해요.')+btn('bill','고정비 추가','primary wide'))
}
function billForm(id){
 const p=plan(),b=summary().schedule.find(x=>x.id===id);
 const mode=b?.mode||'flat';
 const previous=b?.prior;
 const variableFields=previous!=null?line('지난달 실제 납부액',previous):cash('seed','지난달 납부액 (선택)',state.billSeeds?.[month]?.[id]);
 show(b?'고정비 수정':'고정비 추가',input('name','항목',b?.name,'maxlength="42" required placeholder="예) 월세, 전기세"')+
 select('category','카테고리',cats.fixed,b?.category||'주거비')+
 select('mode','금액 구분',billModes,mode)+
 '<div id="flatFields">'+cash('amount','매월 고정 금액',b?.amount)+'</div>'+
 '<div id="variableFields">'+variableFields+note('지난달 납부 기록이 있으면 자동으로 불러와요. 이번 달에 납부하면 차액만 반영해요.')+'</div>'+
 dayField(b?.due),'저장',(v,s)=>{
  const variable=v.mode==='variable';
  const amount=variable?null:cents(v.amount);
  if(!variable&&!amount)throw Error('매월 고정 금액을 입력해 주세요.');
  const obj={id:b?.id||uid(),name:v.name.trim(),category:v.category,mode:v.mode,amount,due:Number(v.due)||null};
  if(p.bills.some(o=>o.id!==obj.id&&o.name===obj.name))throw Error('같은 이름의 고정비가 있어요. 구분할 수 있게 이름을 바꿔 주세요.');
  if(previous==null)setBillSeed(s,month,obj.id,variable?cents(v.seed,true):null);
  s.plans[month]={...p,bills:b?p.bills.map(x=>x.id===id?obj:x):[...p.bills,obj]};
  save(s)
 },b?btn('deleteBill','일정 삭제','danger',id):'');
 const f=$('form').elements;
 const toggle=()=>{
  const variable=f.mode.value==='variable';
  $('flatFields').hidden=variable;
  $('variableFields').hidden=!variable;
  f.amount.required=!variable;
 };
 let manuallyChosen=!!b;
 f.mode.onchange=()=>{manuallyChosen=true;toggle()};
 f.category.onchange=()=>{
  if(!manuallyChosen){f.mode.value=['전기세','수도세'].includes(f.category.value)?'variable':'flat';toggle()}
 };
 toggle()
}

function home(r){
 const f=r.forecast,p=plan();
 const empty=!f.finalized&&p.minimum==null&&!r.expected&&!r.income;
 const amount=money(Math.abs(f.room));
 const period=month===nowMonth()?'이번 달':Number(month.slice(-2))+'월';
 const heading=period+(!empty&&f.room<0?' 부족액':f.closed?' 정산 잔액':' 남은 금액');
 const basis=f.closed?'실제 수입·지출 기준':'고정비 반영';
 const count=posted().filter(t=>t.type==='expense').length;
 const size=amount.length>13?'tiny':amount.length>10?'compact':'';
 const tile=(act,img,title,value,sub)=>btn(act,mark(img)+`<span class="tiledata"><span>${title}</span><b>${value}</b><small>${sub}</small></span>`,'metric');
 const billSub=f.closed?'기록한 납부액':f.unknown?'지난달 금액 미입력 '+f.unknown+'건':f.reserved?'예정 '+money(f.reserved)+' 포함':'납부 '+money(r.fixed);
 return `<section class="overview">
  <button type="button" data-act="${empty?'plan':'forecast'}" class="outlook ${size} ${f.room<0&&!empty?'deficit':''}">
   <span class="lead">${heading} ${empty?'':icon('info')}</span>
   ${empty?'<span class="set-income">최소 수입 입력</span>':'<strong>'+amount+'</strong><small>'+basis+' · 계산 보기</small>'}
  </button>
  <div class="numbers">
   ${tile('incomeView','coin',f.finalized?'실제 수입':'최소 예상 수입',empty?'입력하기':money(f.finalized?r.income:r.expected),f.finalized?'입금 기록 기준':'실제 입금 '+money(r.income))}
   ${tile('fixedView','calendar',f.closed?'고정비':'고정비 합계',money(r.fixed+f.reserved),billSub)}
   ${tile('livingView','shop','사용한 생활비',money(r.variable),'지출 '+count+'건')}
  </div>
 </section><section class="target-wrap" aria-label="재정 목표">${goalCard()}</section>`
}
function forecast(){
 const r=summary(),f=r.forecast;
 const details=f.unknown?note('지난달 금액이 없는 변동 고정비 '+f.unknown+'건은 아직 빼지 않았어요.'):'';
 show(f.closed?'이달 정산':(month===nowMonth()?'이번 달':Number(month.slice(-2))+'월')+' 남은 금액',line(f.finalized?'실제 수입':'반영한 수입',r.planned)+
 line('고정비 납부',-r.fixed)+(f.reserved?line('남은 고정비',-f.reserved):'')+
 line('사용한 생활비',-r.variable)+
 (f.committed?line('저축·상환'+(f.committed>r.saving+r.loan?' (예정 포함)':''),-f.committed):'')+
 line(f.room<0?'부족한 금액':f.closed?'정산 잔액':'남은 금액',Math.abs(f.room),'strong'+(f.room<0?' red':''))+
 details+note('생활비는 실제로 쓴 금액만 차감해요. 통장 잔액과 카드 미납금은 계좌에서 확인하세요.')+btn('funds','계좌 보기','soft wide'))
}
function incomeView(){
 const r=summary(),f=r.forecast;
 if(!r.income&&!r.expected&&plan().minimum==null&&!f.closed)return editPlan();
 const details=line('최소 예상 수입',r.expected)+line('받은 급여',r.income-r.misc)+line('기타수입',r.misc)+(r.discount?line('그중 상품권 할인',r.discount):'')+
 line(f.finalized?'확정 수입':'반영한 수입',r.planned,'strong');
 const hint=f.finalized?'입력한 실제 수입만 반영해요.':plan().minimum!=null?'최소 수입과 받은 급여 중 큰 금액에 기타수입을 더해요. 이달 급여를 다 받았다면 수입을 확정하세요.':'받은 수입에 남은 기본급을 더해요.';
 show('이달 수입',details+note(hint)+btn('newIncome','수입 기록','primary wide')+btn('plan','최소 예상 수입 설정','link wide')+
 (f.closed?'':btn('finalizeIncome',f.finalized?'수입 확정 취소':'이달 수입 확정','soft wide')))
}
function finalizeIncome(){
 const s=structuredClone(state);
 s.incomeClosed??={};
 s.incomeClosed[month]=!s.incomeClosed[month];save(s,s.incomeClosed[month]?'실제 입금액으로 계산해요':'예상 수입으로 계산해요')
}

function livingView(){
 const r=summary(),items=posted().filter(t=>t.type==='expense');
 show('생활비',line('사용 금액',r.variable)+
 btn('add','지출 기록','primary wide')+items.map(row).join(''))
}
function weekly(){
 const groups=summary().weeks.map((w,i)=>{
  const items=entries().filter(t=>t.type==='expense'&&t.date>=w.start&&t.date<=w.end);
  const range=md(w.start)+(w.end===w.start?'':' – '+md(w.end));
  return `<details class="week-detail"><summary><b>${i+1}주차</b><small>${range}</small><b>${money(w.spent)}</b>${icon('next')}</summary>${items.map(row).join('')||'<p class="nothing">생활비 기록이 없어요.</p>'}</details>`
 }).join('');
 show('주차별 생활비',groups)
}
function editPlan(){
 const p=plan(),manual=p.minimum!=null||!(p.noah||p.hojung);
 show('최소 예상 수입',select('mode','입력 방식',[['monthly','월 합계'],['pay','1회 급여로 계산']],manual?'monthly':'pay')+
 '<div id="monthly">'+cash('minimum','한 달 최소 실수령액 (USD)',p.minimum??(summary().expected||null))+'</div>'+
 '<div id="perCheck">'+duo(cash('noah','Noah · 2주마다',p.noah||null),cash('hojung','Hojung · 월 2회',p.hojung||null))+'<div id="estimate"></div></div>'+
 note(monthName(month)+'부터 다음에 변경할 때까지 적용돼요. 실제 입금은 수입으로 기록하세요.'),'저장',(v,s)=>{
   const next={...p};
   if(v.mode==='monthly')next.minimum=cents(v.minimum);
   else{delete next.minimum;next.noah=cents(v.noah,true)||0;next.hojung=cents(v.hojung,true)||0}
   s.plans[month]=next;
   if(s.incomeClosed)delete s.incomeClosed[month];
   save(s)
 });
 const update=()=>{
  const el=$('form').elements,flat=el.mode.value==='monthly';
  $('monthly').hidden=!flat;$('perCheck').hidden=flat;el.minimum.required=flat;
  if(!flat)try{$('estimate').innerHTML=line('각 2회 기준',2*((cents(el.noah.value,true)||0)+(cents(el.hojung.value,true)||0)),'strong')}catch{$('estimate').textContent='금액을 확인해 주세요.'}
 };
 $('form').oninput=update;update();
}

function historyRows(){
 let a=entries().filter(t=>(filter==='all'||t.type===filter)&&(accFilter===''||[t.account,t.to].includes(accFilter))&&[t.memo,t.category,byId(t.account).name,byId(t.to)?.name,kinds[t.type]].join(' ').toLowerCase().includes(q.trim().toLowerCase()));
 return a.map(row).join('')||(q||filter!=='all'||accFilter?empty('조건에 맞는 기록이 없어요','clear','필터 초기화'):empty('아직 기록이 없어요'))
}
function historyView(){
 return card('거래 내역',`<div class="filters"><input type="search" placeholder="사용처, 메모 검색" aria-label="검색" id="query" value="${esc(q)}"><select aria-label="유형" id="filter">${options([['all','전체 유형'],...Object.entries(kinds)],filter)}</select><select aria-label="계좌" id="accFilter">${options([['','전체 계좌'],...state.accounts.map(a=>[a.id,accountName(a)])],accFilter)}</select></div><div id="results">${historyRows()}</div>`,btn('add','기록 추가'))
}

function amountOf(a,r){return a.opening==null?null:a.opening+r.balances[a.id]}
function groupTotal(kind,r){
 const a=state.accounts.filter(x=>x.kind===kind);
 return a.some(x=>x.opening==null)?null:a.reduce((v,x)=>v+amountOf(x,r),0)
}
function accountName(a){return a.name+(a.kind==='card'&&!/card|카드/i.test(a.name)?' (신용)':'')+(a.archived?' · 보관':'')}
const methodNames={card:'신용카드',debit:'데빗카드',bank:'계좌',cash:'현금',gift:'상품권'};
const groups={bank:'은행·데빗',card:'신용카드',cash:'현금',gift:'상품권'};
function methodOf(t){return t.method||byId(t.account).kind}
const sumOf=list=>list.reduce((v,t)=>v+t.amount,0);
const posted=()=>entries().filter(t=>t.date<=today());
let fundTab='bank';
function funds(r){
 const funds=Object.keys(groups).map(k=>groupTotal(k,r));
 const [bank,cardDebt,cashOnHand,gift]=funds;
 const net=funds.includes(null)?null:bank+cashOnHand+gift-cardDebt;
 const missing=state.accounts.filter(a=>a.opening==null&&!a.archived).length;
 const date=month<today().slice(0,7)?monthName(month)+' 말':'현재';
 const overview=`<section class="panel wallet-summary">
   <div class="net"><div><span>${date} · 카드대금 차감 후</span><b class="${net<0?'red':''}">${net==null?'잔액 입력 필요':money(net)}</b></div>${btn('openings',missing?'시작 잔액 입력':'시작 잔액','soft')}</div>
   <div class="balance-parts">${[['은행',bank],[cardDebt<0?'카드 초과 납부':'카드 미납',cardDebt==null?null:Math.abs(cardDebt)],['현금',cashOnHand],['상품권',gift]].map(([name,val])=>`<div><span>${name}</span><b>${val==null?'—':money(val)}</b></div>`).join('')}</div>
  </section>`;
 const k=fundTab;
 const list=state.accounts.filter(a=>a.kind===k&&!a.archived);
 const activity=posted();
 const rows=list.map(a=>{
   const n=amountOf(a,r);
   const debit=sumOf(activity.filter(t=>t.account===a.id&&t.method==='debit'));
   const credit=n!=null&&k==='card'&&n<0;
   const meta=k==='bank'&&['Checking','Savings'].includes(a.sub)?a.sub+' · ':'';
   const sub=k==='bank'?meta+'데빗 지출 '+money(debit):k==='gift'?'사용 가능 잔액':k==='cash'?'보유 현금':(a.due?'매월 '+a.due+'일 · ':'')+(credit?'초과 납부':'미납금');
   return `<button class="row account-row" data-act="accountInfo" data-id="${a.id}">${mark(k==='gift'?'wallet':k==='cash'?'coin':k)}<span class="grow"><strong>${esc(a.name)}</strong><small>${sub}</small></span><b class="${n==null?'green':credit?'green':''}">${n==null?'잔액 입력':money(credit?-n:n)}</b></button>`
 }).join('');
 const tabs=Object.entries(groups).map(([id,title])=>`<button data-act="fundSelect" data-id="${id}" aria-pressed="${id===k}">${title}</button>`).join('');
 const archived=state.accounts.filter(a=>a.archived&&a.kind===k).map(a=>btn('accountInfo',esc(a.name)+' · 보관 중','menu',a.id)).join('');
 return overview+`<div class="quick">${btn('newPayment','카드대금 납부','primary')+btn('move','이체 · 현금 이동','soft')}</div>
  <section class="panel holdings"><div class="seg">${tabs}</div>${k==='gift'?btn('purchase','상품권 구매','primary wide')+note('이미 보유한 상품권은 아래에서 시작 잔액으로 추가하세요.'):''}${rows||'<p class="nothing">등록된 항목이 없어요.</p>'}${archived}${btn('account',icon('plus')+(k==='bank'?'은행 계좌':groups[k])+' 추가','link wide','new:'+k)}</section>`
}
function accountInfo(id){
 const a=byId(id),r=summary(),n=amountOf(a,r);
 if(n==null&&!a.archived)return accountForm(id);
 const items=entries().filter(t=>t.account===id||t.to===id);
 const postedItems=items.filter(t=>t.date<=today());
 const credit=a.kind==='card',debit=a.kind==='bank';
 const spend=postedItems.filter(t=>['fixed','expense'].includes(t.type));
 let data=line(credit?(n<0?'초과 납부':'카드 미납금'):'잔액',credit&&n!=null?Math.abs(n):n,'strong');
 if(a.kind==='gift')data+=line('이달 구매 액면가',postedItems.reduce((n,t)=>n+(t.face||0),0))+line('이달 사용한 상품권',spend.reduce((n,t)=>n+t.tender,0))+(!a.archived?btn('purchase','상품권 구매','primary wide',id):'');
 if(credit||debit)spend.push(...postedItems.filter(t=>t.type==='purchase'));
 if(credit)data+=line('이달 카드 사용',sumOf(spend))+line('이달 대금 납부',sumOf(postedItems.filter(t=>t.type==='payment')))+(a.limit?line('남은 한도',a.limit-n):'');
 if(debit)data+=line('이달 데빗 지출',sumOf(spend.filter(t=>t.method==='debit')))+line('이달 계좌 직접 지출',sumOf(spend.filter(t=>!t.method||t.method==='bank')));
 if(a.kind==='cash')data+=line('이달 현금 지출',sumOf(spend.filter(t=>t.account===id)))+line('상품권 거스름돈',postedItems.reduce((n,t)=>n+(t.to===id&&t.tender?t.tender-t.amount:0),0));
 show(esc(a.name),data+(credit&&!a.archived?btn('newPayment','이 카드 대금 납부','primary wide',id):'')+
 btn('account','정보 · 시작 잔액 수정','link wide',id)+`<h3>${monthName(month)} 내역</h3>`+(items.map(row).join('')||'<p class="nothing">기록이 없어요.</p>'))
}
function report(r){
 const tx=posted();
 const buckets=new Map();
 for(const t of tx)if(['expense','fixed'].includes(t.type))buckets.set(t.category,(buckets.get(t.category)||0)+t.amount);
 const costs=[...buckets].sort((a,b)=>b[1]-a[1]).map(([c,n])=>`<div class="barrow">${line(esc(c),n)}<div class="meter"><i style="width:${100*n/r.expense}%"></i></div></div>`).join('');
 const remaining=r.net-r.saving-r.loan;
 const payTotal=id=>sumOf(tx.filter(t=>t.type==='income'&&t.category===id));
 const channels=Object.entries(methodNames).map(([id,name])=>line(name,sumOf(tx.filter(t=>['expense','fixed'].includes(t.type)&&methodOf(t)===id)))).join('');
 return card('실제 수입과 지출',line('받은 수입',r.income)+line('고정비',-r.fixed)+line('생활비',-r.variable)+line('저축',-r.saving)+line('학자금 상환',-r.loan)+line('정산 잔액',remaining,'strong'+(remaining<0?' red':'')),btn('weeks','주차별 생활비'))+
 `<section class="panel reports">
 <details><summary>수입 내역${icon('next')}</summary>${line('Noah',payTotal('Noah'))+line('Hojung',payTotal('Hojung'))+line('기타수입',r.misc)+(r.discount?line('그중 상품권 할인',r.discount):'')+(r.extra?line('급여 중 추가 수입',r.extra):'')}</details>
 <details><summary>카테고리별 지출${icon('next')}</summary>${costs||'<p class="nothing">지출 내역이 없어요.</p>'}</details>
 <details><summary>결제 수단별 지출${icon('next')}</summary>${channels}${line('별도 카드대금 납부',r.paid,'strong')}${note('카드대금 납부와 계좌 이체는 지출 합계에서 제외해요.')}</details>
 </section>`
}


function options(items,v){return items.map(it=>{let [k,label]=Array.isArray(it)?it:[it,it];return `<option value="${esc(k)}" ${k===v?'selected':''}>${esc(label)}</option>`}).join('')}
function select(n,label,items,val,attrs=''){return `<label>${label}<select name="${n}" ${attrs}>${options(items,val)}</select></label>`}
function input(n,label,val='',attrs=''){return `<label>${label}<input name="${n}" value="${esc(val??'')}" ${attrs}></label>`}
function cash(n,label,value,attrs=''){return input(n,label,dollars(value),'inputmode="decimal" autocomplete="off" placeholder="0.00" maxlength="15" '+attrs)}
function duo(l,r){return '<div class="duo">'+l+r+'</div>'}
const note=t=>`<p class="note">${t}</p>`;
function cents(v,optional=false,signed=false){
 const s=String(v??'').trim();
 if(!s&&optional)return null;
 if(!/^-?(?:(?:\d{1,9}|\d{1,3}(?:,\d{3}){1,2})(?:\.\d{0,2})?|\.\d{1,2})$/.test(s)||(!signed&&s.startsWith('-')))throw Error('금액은 달러 단위로 소수점 두 자리까지 입력해 주세요.');
 return Math.round(Number(s.replaceAll(',',''))*100)
}
function dayField(v){return input('due','매월 결제일',v,'type="number" inputmode="numeric" min="1" max="31" placeholder="선택"')}
function show(title,body,submit,fn,extra=''){
 sheet.innerHTML=`<form id="form"><div class="head"><h2 id="title">${title}</h2><button type="button" aria-label="닫기" data-act="close">${icon('close')}</button></div><div class="fields">${body}</div><div role="alert" id="err"></div>${submit?`<div class="foot">${extra}<button class="primary save" type="submit">${submit}</button></div>`:''}</form>`;
 if(!sheet.open)sheet.showModal();sheet.scrollTop=0;
 $('form').onsubmit=e=>{e.preventDefault();if(fn)try{fn(Object.fromEntries(new FormData(e.target)),structuredClone(state))}catch(err){showError(err)}};
}
function showError(e){if(sheet.open&&$('err')){$('err').textContent=e.message;$('err').scrollIntoView({block:'nearest'})}else toast(e.message)}
function pickAccounts(kind,existing=[]){
 return [['','선택해 주세요'],...state.accounts.filter(a=>(kind==='liquid'?['bank','cash'].includes(a.kind):a.kind===kind)&&(!a.archived||existing.includes(a.id))).map(a=>[a.id,accountName(a)])]
}
function editEntry(id,type='expense',bill,preferredDate,cardId){
 const t=state.tx.find(x=>x.id===id),k=t?.type||type;
 const existing=[t?.account,t?.to];
 const top=select('type','유형',Object.entries(kinds),k)+duo(input('date','날짜',t?.date||preferredDate||dateIn(month),'type="date" required min="2027-01-01" max="2099-12-31"'),cash('amount','금액 (USD)',t?.amount,'required'))+'<div id="specific"></div>'+
 input('memo','사용처 / 메모',t?.memo||'','maxlength="80" placeholder="선택"');
 show(t?'기록 수정':'기록 추가',top,'저장',(v,s)=>{
 const {type,date,account,to,category,billId,method}=v;
 let x={id:t?.id||uid(),date,type,amount:cents(v.amount),account,memo:v.memo.trim()};
 if(!x.amount)throw Error('금액을 입력해 주세요.');
 if(type==='loan'){
   const principal=cents(v.principal,true);
   if(principal!=null){
    if(principal>x.amount)throw Error('상환한 원금은 전체 납부액 이하여야 해요.');
    x.principal=principal;
   }
 }
 if(method)x.method=method;
 if(type==='purchase'){
   x.face=cents(v.face);
   if(v.to==='_new'){
     const name=v.giftName.trim();
     if(s.accounts.some(a=>a.kind==='gift'&&a.name===name))throw Error('이미 등록한 상품권을 선택해 주세요.');
     x.to=uid();
     s.accounts.push({id:x.to,name,kind:'gift',opening:0});
   }
 }
 if(method==='gift'){
   x.tender=cents(v.tender,true)??x.amount;
   if(x.tender>x.amount)x.to=v.changeAccount;
 }
 if(to&&to!=='_new')x.to=to;
 if(category)x.category=category;
 if(type==='fixed'){
   if(!billId)throw Error('고정비 항목을 선택해 주세요.');
   if(billId==='_')x.standalone=true;
   else{
    const match=Calc.billSchedule(s,date.slice(0,7),today()).find(b=>b.id===billId);
    if(match?.entry&&match.entry.id!==x.id)throw Error('이미 기록한 고정비예요. 기존 내역을 수정해 주세요.');
    if(!match&&billId!==t?.bill)throw Error('해당 월의 고정비를 다시 선택해 주세요.');
    if(match)x.category=match.category;
    x.bill=billId;
   }
 }
 if(type==='income'&&['Noah','Hojung'].includes(category)){
  const p=Calc.plan(s,date.slice(0,7));
  x.base=t?.category===category&&t.date.slice(0,7)===date.slice(0,7)?t.base??0:p.minimum!=null?0:p[category.toLowerCase()];
 }
 if(t)s.tx[s.tx.findIndex(a=>a.id===t.id)]=x;else s.tx.push(x);
 if(x.account===x.to)throw Error('서로 다른 계좌를 선택해 주세요.');
 validate(s);let old=month;month=date.slice(0,7);try{save(s,date>today()?'예정으로 저장했어요':'기록했어요')}catch(e){month=old;throw e}
 },t?btn('deleteTx','삭제','danger',id):'');
 const f=$('form').elements;
 const accountsFor=(method,selected)=>{
   const kind=method==='debit'?'bank':method,choices=pickAccounts(kind,existing);
   const title={bank:'출금 계좌',debit:'데빗카드 연결 계좌',cash:'현금 지갑',card:'신용카드 선택',gift:'상품권 선택'}[method];
   if(kind==='gift'){
     if(choices.length===1)return note('기록 유형에서 상품권 구매를 먼저 선택하거나 계좌에서 상품권을 추가하세요.');
     const wallets=pickAccounts('cash',existing);
     return select('account',title,choices,choices.length===2?choices[1][0]:selected,'required')+
       cash('tender','사용한 상품권 액면가 (같으면 생략)',t?.tender)+
       '<div id="changeWallet">'+select('changeAccount','거스름돈 받을 현금 지갑',wallets,t?.to||(wallets.length===2?wallets[1][0]:''))+'</div>';
   }
   if(choices.length===1)return note('계좌 메뉴에서 결제 수단을 먼저 추가해 주세요.')+'<input type="hidden" name="account" value="">';
   if(kind==='cash'&&choices.length===2)return '<input type="hidden" name="account" value="'+choices[1][0]+'">';
   return select('account',title,choices,choices.length===2?choices[1][0]:selected,'required');
 };
 function setupBillSelect(chosen){
   const m=f.date.value.slice(0,7)||month;
   const list=Calc.billSchedule(state,m,today());
   const matched=t?.type==='fixed'&&m===t.date.slice(0,7)?list.find(o=>o.entry?.id===t.id):null;
   const selected=chosen??bill?.id??matched?.id??t?.bill??(t?.type==='fixed'?'_':'');
   const hiddenOld=t?.bill===selected&&!list.some(o=>o.id===selected);
   const grouped=billModes.map(([mode,label])=>{
     const items=list.filter(o=>o.mode===mode);
     const opts=items.map(o=>{
       const used=o.entry&&o.entry.id!==t?.id;
       return `<option value="${o.id}" ${used?'disabled':''}>${esc(o.name)}${used?' · 기록 완료':''}</option>`
     }).join('');
     return items.length?' <optgroup label="'+label+'">'+opts+'</optgroup>':''
   }).join('');
   f.billId.innerHTML='<option value="">항목 선택</option>'+grouped+
    (hiddenOld?options([[t.bill,'이전 일정']]):'')+'<option value="_">일정 외 고정비</option>';
   const pick=list.find(o=>o.id===selected);
   f.billId.value=pick?.entry&&pick.entry.id!==t?.id?'':pick||hiddenOld?selected:selected==='_'||!list.length?'_':'';
   const category=f.category.closest('label'),hint=$('billHint');
   function refresh(){
     const b=list.find(o=>o.id===f.billId.value);
     category.hidden=!!b||!f.billId.value;
     if(autoFill!=null&&f.amount.value===autoFill)f.amount.value='';
     autoFill=null;
     if(b){
       f.category.value=b.category;
       if(b.mode==='flat'&&!f.amount.value&&!t){autoFill=dollars(b.amount);f.amount.value=autoFill}
       if(!f.memo.value||f.memo.value===autoMemo){autoMemo=b.name===b.category?'':b.name;f.memo.value=autoMemo}
     }else if(autoMemo&&autoMemo===f.memo.value){f.memo.value='';autoMemo=''}
     const standalone=f.billId.value==='_';
     const duplicate=standalone&&list.some(o=>o.category===f.category.value);
     hint.textContent=duplicate?'등록된 고정비는 위에서 해당 항목을 선택하세요. 일정 외 지출은 별도로 더해져요.':
       !b?'':t||m<today().slice(0,7)?'':b.provision==null?'실제 납부액을 입력하세요. 다음 달 고정비에 반영돼요.':
       (b.mode==='variable'?'지난달 기준 ':'')+money(b.provision)+'을 미리 빼뒀어요. 차액만 반영돼요.';
     hint.hidden=!hint.textContent;
   }
   f.billId.onchange=refresh;
   f.category.onchange=refresh;
   refresh()
 }
 let autoFill=null,autoMemo='';
 f.amount.oninput=()=>{autoFill=null};


 function previewGift(){
   const buy=f.type.value==='purchase', gift=f.method?.value==='gift';
   const hint=$('giftPreview');
   if(!hint)return;
   hint.textContent='';
   if(buy){
     const create=f.to.value==='_new';
     f.giftName.disabled=!create;
     f.giftName.parentElement.hidden=!create;
     f.giftName.parentElement.style.display=create?'':'none';
   }
   if(!buy&&!gift)return;
   if(gift&&!f.tender)return;
   const read=v=>{try{return cents(v,true)}catch{return null}};
   const price=read(f.amount.value);
   const value=buy?read(f.face.value):read(f.tender.value)??price;
   const diff=value!=null&&price!=null?value-price:0;
   if(gift){
     $('changeWallet').style.display=diff>0?'':'none';
     f.changeAccount.required=diff>0;
   }
   if(price&&value!=null)hint.textContent=diff<0?'액면가가 금액보다 작아요.':buy?'할인 혜택 '+money(diff)+' · 기타수입에 반영':'현금 거스름돈 '+money(diff);
 }
 function parts(){
   const k=f.type.value,spend=k==='expense'||k==='fixed',dest=k==='payment'||k==='transfer';
   let content='';
   if(k==='fixed')content='<label>고정비 항목<select name="billId" required></select></label><p id="billHint" class="bill-hint"></p>';
   if(cats[k])content+=select('category',k==='income'?'수입 구분':'카테고리',cats[k],bill?.category||t?.category);
   const buy=k==='purchase';
   f.amount.parentElement.firstChild.textContent=buy?'실제 구매가 (USD)':'금액 (USD)';
   if(buy){
     const choices=pickAccounts('gift',existing);
     content+=select('to','상품권',[...choices,['_new','새 상품권 등록']],t?.to||cardId||(choices.length===1?'_new':''),'required')+
       input('giftName','상품권 이름','','required maxlength="42" placeholder="예) H마트"')+
       cash('face','상품권 액면가',t?.face,'required')+note('구매는 자산 이동이에요. 상품권을 쓸 때만 지출로 잡혀요.');
   }
   if(spend||buy){
    const method=t&&!(buy&&methodOf(t)==='gift')?methodOf(t):state.accounts.some(a=>a.kind==='card'&&!a.archived)?'card':'bank';
    content+='<fieldset><legend>결제 수단</legend><div class="methods seg">'+Object.entries(methodNames).filter(([key])=>!buy||key!=='gift').map(([key,label])=>`<label><input type="radio" name="method" value="${key}" ${key===method?'checked':''}><span>${label}</span></label>`).join('')+'</div></fieldset><div id="accountChoice">'+accountsFor(method,t?.account)+'</div>';
   }else{
    content+=select('account',k==='income'?'입금 계좌 · 현금':'출금 계좌 · 현금',pickAccounts('liquid',existing),t?.account,'required');
   }
   if(dest)content+=select('to',k==='payment'?'상환할 카드':'입금 계좌 · 현금',pickAccounts(k==='payment'?'card':'liquid',existing),t?.to||cardId,'required');
   if(k==='loan')content+=cash('principal','원금 상환액 (선택)',t?.principal)+'<p class="principal-hint">이자를 뺀 원금만 입력하세요. 비워 두면 납부액 전체를 원금으로 계산해요.</p>';
   if(k==='payment')content+=note('출금 잔액과 카드 미납금이 함께 줄어요. 지출에는 다시 더하지 않아요.');
   if(k==='transfer')content+=note('현금 인출은 입금 계좌로 현금을 선택하세요. 이체는 지출에 포함되지 않아요.');
   if(k==='saving')content+=select('to','저축할 곳',[['','가계부 밖의 계좌'],...pickAccounts('bank',existing).slice(1)],t?.to)+note('저축 목표에 반영돼요. 단순한 계좌 이동은 이체로 기록하세요.');
   $('specific').innerHTML=content;
   if(spend||buy){
     $('specific').insertAdjacentHTML('beforeend','<p class="bill-hint" aria-live="polite" id="giftPreview"></p>');
     previewGift();
   }
   if(spend||buy)$('specific').querySelector('.methods').onchange=()=>{
    const account=f.account.value;
    $('accountChoice').innerHTML=accountsFor(f.method.value,account);previewGift();
   };
   if(f.billId)setupBillSelect();
   else if(autoFill!=null&&f.amount.value===autoFill){f.amount.value='';autoFill=null}
 }
 parts();f.type.onchange=parts;$('form').oninput=previewGift;
 if(!t)f.amount.focus({preventScroll:true});
 f.date.onchange=()=>{if(f.type.value==='fixed'&&f.date.value)setupBillSelect(f.billId.value)};
}

function openings(){
 show('시작 잔액',note('2027년 1월 1일 첫 거래 직전 기준이에요. 잔액이 없으면 0, 모르면 빈칸으로 두세요.')+
 ['bank','card','cash','gift'].map(k=>`<h3>${k==='bank'?'은행 잔액':k==='cash'?'현금':k==='gift'?'상품권':'카드 미납금'}</h3>`+state.accounts.filter(a=>a.kind===k&&!a.archived).map(a=>cash('op_'+a.id,esc(a.name),a.opening)).join('')).join(''),'저장',(v,s)=>{
 for(const a of s.accounts)if(!a.archived)a.opening=cents(v['op_'+a.id],true,true);save(s)
 })
}
function accountForm(id){
 const a=id.startsWith('new:')?null:byId(id),kind=a?.kind||id.slice(4),isCard=kind==='card',exists=a&&state.tx.some(t=>t.account===id||t.to===id);
 const more=isCard?duo(cash('limit','카드 한도',a?.limit),dayField(a?.due)):kind==='bank'?select('sub','계좌 종류',['은행 계좌','Checking','Savings'],a?.sub):'';
 const label=kind==='bank'?'은행 계좌':groups[kind];
 const startLabel=isCard?'시작 미납금':'시작 잔액';
 show(label+(a?' 수정':' 추가'),input('name','이름',a?.name,'required maxlength="42" placeholder="표시할 이름"')+cash('opening',startLabel,a?.opening??(kind==='gift'?0:null))+note(kind==='gift'?'1월 1일 전에 산 상품권은 남은 금액만 넣으세요. 구매를 별도로 기록할 때는 0으로 시작해요.':'2027년 1월 1일 첫 거래 전 금액이에요. 이후에 만든 계좌는 개설 당시 금액을 입력하세요.')+more+(kind==='bank'?note('데빗카드 결제 시 이 계좌를 선택하세요.'):''),'저장',(v,s)=>{
 const item={id:a?.id||uid(),name:v.name.trim(),kind,opening:cents(v.opening,true,true),archived:a?.archived||false};
 if(isCard){item.limit=cents(v.limit,true)||null;item.due=Number(v.due)||null}else if(kind==='bank')item.sub=v.sub;
 if(s.accounts.some(o=>o.kind===kind&&o.id!==item.id&&o.name===item.name))throw Error('같은 이름이 있어요.');
 if(a)s.accounts[s.accounts.findIndex(x=>x.id===id)]=item;else s.accounts.push(item);
 save(s)
 },a?btn('archive',a.archived?'다시 사용':exists?'보관':'삭제','danger',id):'')
}

function goalBadge(complete=false){
 return `<span class="goal-badge">${complete?icon('ok'):'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0M2 21h6"/></svg>'}</span>`
}
function firstGoalName(){return state.finishedGoals?.length?'다음 재정 목표':'학자금 완납'}
function goalPercent(p){
 if(p.complete)return '100%';
 const n=Math.floor(p.pct*10)/10;
 return p.done>0&&n===0?'<0.1%':n+'%';
}
function goalCard(){
 const g=state.goal;
 if(!g)return btn('goal',goalBadge()+'<span class="goal-title"><small>재정 목표</small>'+firstGoalName()+'</span><span class="goal-link">목표 설정</span>','goal-card goal-blank');
 const p=Calc.goalProgress(state,today());
 const status=p.complete?'100% 달성':esc(goalPercent(p));
 const verb=g.type==='loan'?'상환':'저축';
 return `<button type="button" class="goal-card ${p.complete?'goal-finished':''}" data-act="goal" aria-haspopup="dialog">
  <span class="goal-head">${goalBadge(p.complete)}<span class="goal-title">${esc(g.name)}</span><b>${status}</b></span>
  <span class="meter" aria-hidden="true"><i style="width:${p.pct}%"></i></span>
  <span class="goal-values"><span>누적 ${verb} ${money(p.done)} / ${money(g.target)}</span>
  ${p.complete?'<strong>다음 목표 설정</strong>':'<span>남은 금액 '+money(p.remaining)+'</span>'}</span>
 </button>`;
}
function goalOverview(){
 const g=state.goal;
 if(!g)return goalForm();
 const p=Calc.goalProgress(state,today()),loan=g.type==='loan';
 const label=loan?'학자금 상환':'저축';
 const automatic=loan?'원금 상환액':'저축액';
 show('재정 목표',`<div class="goal-dialog"><div class="goal-head">${goalBadge(p.complete)}<span class="goal-title">${esc(g.name)}</span><b>${esc(goalPercent(p))}</b></div>
 <div class="meter"><i style="width:${p.pct}%"></i></div></div>`+
 line('목표 금액',g.target)+(g.opening?line('시작 전 달성액',g.opening):'')+
 line('기록한 '+automatic,p.done-g.opening)+line('남은 금액',p.remaining,'strong')+
 note(g.start+'부터 오늘까지의 ‘'+label+'’ 기록을 합산해요.'+(loan?' 이자는 원금 상환액에서 제외해 주세요.':''))+
 (p.complete?btn('nextGoal','다음 목표 설정','primary wide'):btn('goalEntry',label+' 기록','primary wide'))+
 btn('goalEdit','목표 수정','link wide'))
}
function goalForm(next=false){
 const prev=state.goal, g=next?null:prev;
 if(next&&!Calc.goalProgress(state,today())?.complete)return goalOverview();
 const firstTime=!next&&!state.finishedGoals?.length;
 const start=g?.start||(firstTime?first+'-01':today()<first+'-01'?first+'-01':today());
 const kind=g?.type||(firstTime?'loan':'saving');
 const title=g?'목표 수정':next?'다음 목표 설정':'재정 목표 설정';
 const body=input('goalName','목표 이름',g?.name??(firstTime?'학자금 완납':''),'required maxlength="40" placeholder="예) 비상금 모으기"')+
 select('kind','자동 반영할 기록',[['loan','학자금 상환'],['saving','저축']],kind)+
 cash('target','목표 금액 (USD)',g?.target,'required')+
 '<div id="goalHint"></div>'+
 input('start','기록 시작일',start,'type="date" required min="2027-01-01" max="2099-12-31"')+
 cash('opening','시작일 전에 달성한 금액 (선택)',g?.opening||null)+
 '<div id="previewGoal" aria-live="polite"></div>'+
 (next?note('저장하면 이전 목표를 완료 처리해요. 이전 목표에 반영한 거래는 다시 세지 않아요.'):'');
 const prior=g?.exclude??state.completedEntryIds??[];
 const exclude=next?[...new Set([...(prev.exclude||[]),...state.tx.filter(t=>t.date>=prev.start&&t.date<=today()&&t.type===prev.type).map(t=>t.id)])]:prior;
 function read(v){
  const goal={name:v.goalName.trim(),type:v.kind,start:v.start,target:cents(v.target),opening:cents(v.opening,true)||0,exclude};
  if(!goal.name)throw Error('목표 이름을 입력해 주세요.');
  if(!goal.target)throw Error('목표 금액은 0보다 커야 해요.');
  if(goal.opening>goal.target)throw Error('시작 전 달성액이 목표 금액을 초과했어요.');
  return goal
 }
 show(title,body,next?'이전 목표 완료 후 시작':'목표 저장',(v,s)=>{
   const newGoal=read(v);
   if(next){
     if(!Calc.goalProgress(s,today())?.complete)throw Error('진행 중인 목표를 먼저 완료해 주세요.');
     s.completedEntryIds=exclude;
     (s.finishedGoals??=[]).push({name:prev.name,target:prev.target,type:prev.type,completed:today()});
   }
   s.goal=newGoal;
   save(s,'재정 목표를 저장했어요')
 },g?btn('removeGoal','삭제','danger'):'');
 const f=$('form');
 function refresh(){
  const v=Object.fromEntries(new FormData(f));
  $('goalHint').innerHTML=note(v.kind==='loan'?'남은 원금부터 시작하려면 그 금액만 입력하세요. 전체 원금 기준으로 보려면 시작 전에 갚은 원금도 아래에 입력하세요.':'시작일 이후의 저축 기록이 자동으로 더해져요.');
  const el=$('previewGoal');el.innerHTML='';
  if(v.target&&v.start)try{
   const goal=read(v),p=Calc.goalProgress({...state,goal},today());
   el.innerHTML=line('자동 반영액',p.done-goal.opening)+line('남은 금액',p.remaining,'strong')
  }catch(err){el.textContent=err.message}
 }
 f.oninput=refresh;refresh()
}
function goalEntry(){
 const g=state.goal;
 if(!g)return;
 const day=[today(),first+'-01',g.start].sort().at(-1);
 editEntry('',g.type,null,day)
}
function removeGoal(){
 confirmChange('목표를 삭제할까요?','가계부에 입력한 거래는 그대로 남아요.',s=>{delete s.goal})
}

// GitHub Pages compatibility. Keep the old database separate from the new ledger.
const legacyDBName = 'my-finance-local';
let legacyAvailable = false;
try {
  legacyAvailable = !!window.indexedDB;
  if (legacyAvailable && typeof indexedDB.databases === 'function') {
    indexedDB.databases().then(list => {
      legacyAvailable = list.some(db => db.name === legacyDBName);
    }).catch(() => {});
  }
} catch {}
function legacyMenu() {
  return legacyAvailable ? btn('legacyBackup', '이전 가계부(v6) 백업', 'menu') : '';
}
function readLegacyState() {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(legacyDBName);
    // A missing database must stay missing.
    request.onupgradeneeded=()=>request.transaction.abort();
    request.onerror=()=>reject(new Error('이 브라우저에서 v6 기록을 찾지 못했어요.'));
    request.onblocked=()=>reject(new Error('다른 가계부 창을 닫은 뒤 다시 시도하세요.'));
    request.onsuccess=()=>{
      const db=request.result;
      try{
        if(!db.objectStoreNames.contains('data'))return resolve(null);
        const tx=db.transaction('data','readonly');
        const saved=tx.objectStore('data').get('state');
        tx.oncomplete=()=>resolve(saved.result);
        tx.onabort=()=>reject(new Error('이전 기록을 읽지 못했어요.'));
      }catch(err){reject(err)}
      finally{db.close()}
    };
  });
}
async function legacyBackup(){
  try {
    const old=await readLegacyState();
    if(!old||!Array.isArray(old.transactions))throw new Error('저장된 v6 내역이 없어요.');
    const url=URL.createObjectURL(new Blob([JSON.stringify(old,null,2)],{type:'application/json'}));
    const a=document.createElement('a');
    a.href=url;
    a.download='MyFinance-v6-'+today()+'.json';
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  } catch(error) {showError(error)}
}
if ('serviceWorker' in navigator) {
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'})
      .catch(()=>console.warn('오프라인 저장을 사용할 수 없습니다.'));
  });
}

function settings(){
 show('설정',btn('plan','최소 예상 수입','menu')+btn('bills','매월 고정비','menu')+btn('goal','재정 목표','menu')+btn('openings','시작 잔액','menu')+'<h3>내 데이터</h3>'+btn('backup','JSON 백업 저장','menu')+btn('restore','JSON 백업 복원','menu')+legacyMenu()+btn('askErase','내 데이터 모두 삭제','menu red')+note('이 브라우저에만 저장돼요. 다른 기기에서 이어 쓰려면 백업 파일을 옮겨 주세요.'))
}
function askErase(){
 if(blocked)throw Error('저장한 데이터를 읽을 수 없어 삭제를 중단했어요.');
 if(localStorage.getItem(key)!==raw)throw Error('다른 창에서 기록이 바뀌었어요. 새로고침 후 다시 시도해 주세요.');
 if(raw===null){
  show('내 데이터 모두 삭제',note('이 브라우저에 저장된 가계부 데이터가 없어요. 기본 계좌와 전기세·수도세 항목은 처음부터 표시돼요.')+btn('settings','설정으로 돌아가기','soft wide'));
  return
 }
 show('내 데이터 모두 삭제',
  '<div class="erase-warning"><strong>모든 달의 기록을 삭제할까요?</strong><p>거래 '+state.tx.length+'건과 직접 설정한 계좌·카드, 잔액, 수입, 고정비, 재정 목표가 모두 사라져요.</p></div>'+
  note('현재 가계부만 초기화돼요. v6 기록은 그대로 남아요. 기본 계좌와 전기세·수도세 항목은 다시 표시돼요. 백업 파일이 없으면 복구할 수 없어요.')+
  btn('backup','JSON 백업 먼저 저장','soft wide')+
  input('eraseWord','확인을 위해 ‘삭제’를 입력하세요','','id="eraseWord" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="12"')+
  '<div class="foot">'+btn('settings','취소','soft')+'<button type="button" class="erase-confirm" id="eraseButton" data-act="confirmErase" disabled>모두 삭제</button></div>');
 $('eraseWord').oninput=()=>{$('eraseButton').disabled=$('eraseWord').value!=='삭제'};
}
function eraseLocalData(confirmation){
 if(confirmation!=='삭제')throw Error('‘삭제’를 정확히 입력하세요.');
 if(blocked||raw===null)throw Error('삭제할 가계부 데이터를 확인할 수 없어요.');
 if(localStorage.getItem(key)!==raw)throw Error('다른 창에서 기록이 바뀌었어요. 새로고침 후 다시 시도해 주세요.');
 localStorage.removeItem(key);
 if(localStorage.getItem(key)!==null)throw Error('삭제를 확인할 수 없어요. 새로고침 후 확인하세요.');
 raw=null;
 state=upgrade(initial());
 month=nowMonth();
 fundTab='bank';
 warn('');
 go('home');
 sheet.replaceChildren();
 toast('가계부 데이터를 모두 삭제했어요.')
}
function chooseMonth(){
 show('월 선택',duo(select('year','연도',Array.from({length:73},(_,i)=>String(2027+i)),month.slice(0,4)),select('mo','월',Array.from({length:12},(_,i)=>[pad(i+1),i+1+'월']),month.slice(-2))),'보기',v=>{month=v.year+'-'+v.mo;sheet.close();render()})
}
function validate(s){
 const ok=(c,msg)=>{if(!c)throw Error(msg||'기록의 형식이나 금액을 확인해 주세요.')};
 const validId=id=>typeof id==='string'&&/^[a-z][a-z0-9_-]{0,60}$/i.test(id)&&!Object.hasOwn(Object.prototype,id);
 const label=v=>typeof v==='string'&&v.trim()&&v.length<=80;
 const validMonth=m=>/^20\d\d-(0[1-9]|1[012])$/.test(m)&&m>=first;
 const amt=v=>Number.isSafeInteger(v)&&v>=0&&v<1e11;
 const optional=v=>v==null||amt(v),due=v=>v==null||Number.isInteger(v)&&v>=1&&v<=31;
 const checkList=list=>{ok(Array.isArray(list)&&list.length<50000);const ids=new Set();for(const a of list){ok(a&&validId(a.id)&&!ids.has(a.id));ids.add(a.id)}};
 ok(s&&[7,8].includes(s.version)&&s.plans&&Object.hasOwn(s.plans,first),'My Finance v7 또는 v8 백업을 선택해 주세요.');
 checkList(s.accounts);checkList(s.tx);
 const iso=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&!isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 const validGoal=g=>g&&label(g.name)&&g.name.length<=40&&['loan','saving'].includes(g.type)&&amt(g.target)&&g.target>0;
 if(s.goal!=null){
  const g=s.goal;
  ok(validGoal(g)&&iso(g.start)&&validMonth(g.start.slice(0,7))&&amt(g.opening)&&g.opening<=g.target&&Array.isArray(g.exclude)&&g.exclude.every(validId),'목표 이름과 금액, 기록 시작일을 확인해 주세요.');
 }
 if(s.completedEntryIds!=null)ok(Array.isArray(s.completedEntryIds)&&s.completedEntryIds.every(validId));
 if(s.finishedGoals!=null)ok(Array.isArray(s.finishedGoals)&&s.finishedGoals.every(g=>validGoal(g)&&iso(g.completed)),'완료한 목표 기록을 확인해 주세요.');
 const acc=new Map();
 for(const a of s.accounts){
   ok(label(a.name),'계좌 이름을 입력해 주세요.');
   ok((['bank','card'].includes(a.kind)||(s.version===8&&['cash','gift'].includes(a.kind)))&&(a.opening===null||Number.isSafeInteger(a.opening)&&Math.abs(a.opening)<1e11)&&optional(a.limit)&&due(a.due));
   ok(a.sub==null||['은행 계좌','Checking','Savings','현금'].includes(a.sub));
   if(a.kind==='gift')ok(amt(a.opening),'상품권 시작 잔액을 0 이상으로 입력해 주세요.');
   acc.set(a.id,a.kind);
 }
 for(const [key,p] of Object.entries(s.plans)){
   ok(validMonth(key)&&p&&optional(p.minimum)&&[p.noah,p.hojung,p.save,p.loan].every(amt));
   checkList(p.bills);
   for(const b of p.bills)ok(label(b.name)&&cats.fixed.includes(b.category)&&optional(b.amount)&&due(b.due)&&(b.mode==null||(b.mode==='variable'&&b.amount==null)||(b.mode==='flat'&&b.amount>0)),'고정지출 이름과 금액을 확인해 주세요.');
 }
 if(s.billSeeds!=null){
   const dict=o=>o&&typeof o==='object'&&!Array.isArray(o);
   ok(dict(s.billSeeds)&&Object.entries(s.billSeeds).every(([m,v])=>validMonth(m)&&dict(v)&&Object.entries(v).every(([id,n])=>validId(id)&&amt(n))),'지난달 납부액을 확인해 주세요.');
 }
 if(s.incomeClosed!=null)ok(typeof s.incomeClosed==='object'&&!Array.isArray(s.incomeClosed)&&Object.entries(s.incomeClosed).every(([key,val])=>validMonth(key)&&typeof val==='boolean'));
 const links=new Set();
 for(const t of s.tx){
   const date=t.date,k=t.type;
   ok(typeof date==='string'&&date.length===10&&validMonth(date.slice(0,7))&&/^\d{4}-\d\d-\d\d$/.test(date)&&!isNaN(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date,'날짜는 2027년 1월 1일 이후로 선택해 주세요.');
   ok(Object.hasOwn(kinds,k)&&amt(t.amount)&&t.amount>0&&optional(t.base)&&(t.memo==null||typeof t.memo==='string'&&t.memo.length<=80));
   const source=acc.get(t.account), buy=k==='purchase', gift=source==='gift';
   ok(source&&(['expense','fixed'].includes(k)||(buy&&!gift)||['bank','cash'].includes(source)),'결제 계좌를 확인해 주세요.');
   if(buy)ok(amt(t.face)&&t.face>=t.amount&&acc.get(t.to)==='gift','구매가 이상의 액면가와 상품권을 확인해 주세요.');
   else ok(t.face==null);
   if(gift)ok(t.method==='gift'&&amt(t.tender)&&t.tender>=t.amount&&(t.tender===t.amount?t.to==null:acc.get(t.to)==='cash'),'사용한 상품권 금액과 현금 지갑을 확인해 주세요.');
   else ok(t.tender==null);
   if(t.method!=null)ok(['expense','fixed','purchase'].includes(k)&&acc.get(t.account)===(t.method==='debit'?'bank':t.method),'결제 수단과 계좌를 확인해 주세요.');
   if(t.principal!=null)ok(k==='loan'&&amt(t.principal)&&t.principal<=t.amount,'원금 상환액을 확인해 주세요.');
   if(cats[k])ok(cats[k].includes(t.category));
   if(t.standalone!=null)ok(k==="fixed"&&typeof t.standalone==="boolean"&&t.bill==null);
   if(t.bill!=null){const ref=date.slice(0,7)+':'+t.bill;ok(k==='fixed'&&validId(t.bill)&&!links.has(ref));links.add(ref)}
   if(gift||buy)continue;
   if(k==='payment'||k==='transfer'||(k==='saving'&&t.to!=null))ok(acc.has(t.to)&&t.account!==t.to&&(k==='payment'?acc.get(t.to)==='card':k==='transfer'?['bank','cash'].includes(acc.get(t.to)):acc.get(t.to)==='bank'),'받는 계좌를 확인해 주세요.');else ok(t.to==null)
 }
 // Validate all daily closing balances, including when a purchase is edited or deleted.
 const wallets=new Map(s.accounts.filter(a=>a.kind==='gift').map(a=>[a.id,a.opening]));
 if(wallets.size){
   const changes=s.tx.filter(t=>t.type==='purchase'||wallets.has(t.account)).sort((a,b)=>a.date.localeCompare(b.date)||Number(b.type==='purchase')-Number(a.type==='purchase'));
   for(const t of changes){
     if(t.type==='purchase')wallets.set(t.to,wallets.get(t.to)+t.face);
     else{
       const left=wallets.get(t.account)-t.tender;
       ok(left>=0,t.date+' 상품권 잔액이 부족해요. 구매 날짜와 사용액을 확인해 주세요.');
       wallets.set(t.account,left);
     }
   }
 }
}
function backup(){
 const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='MyFinance-v8-'+today()+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
$('import').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;e.target.value='';
 try{
 if(file.size>6000000)throw Error('백업 파일이 너무 커요.');
 const s=upgrade(JSON.parse(await file.text()));validate(s);
 show('백업 복원',note('계좌·카드·현금 '+s.accounts.length+'개, 기록 '+s.tx.length+'건으로 현재 가계부를 교체합니다. 기존 v6 앱에는 영향이 없어요.')+btn('backup','현재 기록 먼저 백업','soft wide'),'교체 확인',()=>{save(s,'백업을 복원했어요');go('home')});
 }catch(err){showError(err instanceof SyntaxError?Error('올바른 JSON 파일을 선택해 주세요.'):err)}
};
function go(where){
 sheet.close();tab=where;filter='all';q='';accFilter='';render();window.scrollTo(0,0)
}
function confirmChange(title,detail,commit){show(title,note(detail),'확인',(_,s)=>{commit(s);save(s)})}
const actions={
 legacyBackup,askErase,confirmErase:()=>eraseLocalData($('eraseWord').value),
 forecast,incomeView,livingView,fixedView,finalizeIncome,accountInfo,
 purchase:id=>editEntry('','purchase',null,null,id),newIncome:()=>editEntry('','income'),newFixed:()=>editEntry('','fixed'),
 fundSelect:id=>{fundTab=id;render()},
 goal:goalOverview,goalEdit:()=>goalForm(),nextGoal:()=>goalForm(true),goalEntry,removeGoal,
 close:()=>sheet.close(),settings,months:chooseMonth,plan:editPlan,openings,account:accountForm,add:()=>editEntry(),entry:id=>editEntry(id),
 bills,seeds,bill:billForm,weeks:weekly,payBill:id=>editEntry('','fixed',plan().bills.find(b=>b.id===id)),
 newPayment:id=>editEntry('','payment',null,null,id),move:()=>editEntry('','transfer'),funds:()=>go('funds'),clear:()=>go('history'),
 prev:()=>shift(-1),next:()=>shift(1),now:()=>{month=nowMonth();render()},
 deleteTx:id=>confirmChange('기록을 삭제할까요?','계좌 잔액과 지출 내역도 다시 계산돼요.',s=>s.tx=s.tx.filter(t=>t.id!==id)),
 deleteBill:id=>confirmChange('일정을 삭제할까요?','선택한 달부터 일정에서 제외해요. 이미 낸 기록은 남아요.',s=>s.plans[month]={...plan(),bills:plan().bills.filter(b=>b.id!==id)}),
 archive:id=>{
   const a=byId(id),used=state.tx.some(t=>[t.to,t.account].includes(id));
   if(a.archived){const s=structuredClone(state);s.accounts.find(o=>o.id===id).archived=false;return save(s)}
   if(used){
    const last=Calc.compute(state,'2099-12','2099-12-31');
    if(amountOf(a,last)!==0||amountOf(a,Calc.compute(state,nowMonth(),today()))!==0)throw Error('시작 잔액을 확인하고 잔액이 0일 때 보관해 주세요.');
   }
   confirmChange(used?'계좌를 보관할까요?':'삭제할까요?',used?'과거 기록은 남고 새 기록 목록에서 숨겨져요.':esc(a.name)+' 항목을 삭제합니다.',s=>{if(used)s.accounts.find(o=>o.id===id).archived=true;else s.accounts=s.accounts.filter(o=>o.id!==id)})
 },
 backup,restore:()=>$('import').click()
};
function shift(n){
 const d=new Date(month+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);
 const next=d.toISOString().slice(0,7);if(next<first||next>'2099-12')return;
 month=next;render()
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||b.disabled)return;
 try{if(b.dataset.go)go(b.dataset.go);else if(b.dataset.act)actions[b.dataset.act](b.dataset.id)}
 catch(err){showError(err)}
});
document.addEventListener('input',e=>{
 const t=e.target;
 if(t.id==='query')q=t.value;else if(t.id==='filter')filter=t.value;else if(t.id==='accFilter')accFilter=t.value;else return;
 $('results').innerHTML=historyRows()
});
let lastDay=today();
function updateDay(){if(today()!==lastDay&&!sheet.open){if(month===lastDay.slice(0,7))month=nowMonth();lastDay=today();render()}}
window.addEventListener('pageshow',updateDay);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateDay()});
setInterval(updateDay,60000);
window.addEventListener('storage',e=>{
 if(e.storageArea!==localStorage||e.key!==key&&e.key!==null)return;
 if(e.newValue===null&&raw!==null&&localStorage.getItem(key)===null){
  location.reload();
  return
 }
 warn('다른 창에서 가계부가 바뀌었어요. 새로고침해 주세요.')
});
render();
