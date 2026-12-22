// Логика дневника. Тексты в content.js, ник и шифрование в account.js.
import { TR, WHY, FREQ, SAFE, TEN, D, AFTER, KIT, EV, PMR, link } from './content.js';
import * as acc from './account.js';

const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const pl=(n,a)=>a[n%10===1&&n%100!==11?0:n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?1:2];
const DAYS=['день','дня','дней'];

/* ---------- Состояние ---------- */
const KEY='clear-life:diary';
let S={p:null,d:{}},V={tab:'day',day:null,browse:false,a:7,tr:''},W=null;
try{const x=JSON.parse(localStorage.getItem(KEY)||'null');if(x&&x.d)S=x}catch(e){}
const local=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const dt=s=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)};
const add=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const now=()=>{const d=new Date();return d.getHours()<4?add(d,-1):add(d,0)};/* день сменяется в 4 утра */
const on=()=>!!(S.p&&S.p.start);
const noOf=(date,start)=>Math.round((date-dt(start))/864e5)+1;
const today=()=>on()?Math.max(0,noOf(now(),S.p.start)):0;
const dateOf=n=>on()?add(dt(S.p.start),n-1):null;
const day=n=>S.d[n]||(S.d[n]={});
const get=(o,p)=>p.split('.').reduce((x,k)=>x==null?x:x[k],o);
const put=(o,p,v)=>{const k=p.split('.'),l=k.pop();for(const x of k)o=o[x]&&typeof o[x]==='object'?o[x]:(o[x]={});o[l]=v};
const data=n=>n<=20?D[n]:AFTER(n);
const clean=()=>Object.keys(S.d).filter(k=>S.d[k].st==='ok').length;
const waves=()=>Object.values(S.d).flatMap(d=>d.w||[]);
const canEdit=n=>on()&&n<=today();

/* ---------- Хранение: сервер под ником + копия в браузере ---------- */
const X={ready:false,busy:false,q:{},del:{},err:'',tries:0,seen:0};let xt;
const save=id=>{const o=id==='p'?S.p:day(id);o.at=Date.now();local();X.q[id==='p'?'profile':'d'+id]=1;soon(700)};
const soon=ms=>{clearTimeout(xt);xt=setTimeout(flush,ms)};
async function flush(){
  if(!acc.me||!X.ready||X.busy)return;
  const ids=Object.keys(X.q),del=Object.keys(X.del);if(!ids.length&&!del.length)return;
  X.q={};X.del={};X.busy=true;
  try{await acc.push(ids.map(i=>[i,i==='profile'?S.p:S.d[i.slice(1)]]).filter(x=>x[1]),del);X.err='';X.tries=0}
  catch(e){
    ids.forEach(i=>X.q[i]=1);del.forEach(i=>X.del[i]=1);X.err=e.code||'net';
    if(X.err==='auth')expired();else if(X.tries<6)soon(1500*2**X.tries++)}
  X.busy=false;if(!X.err&&Object.keys(X.q).length)soon(300);status()}
function merge(id,b){
  if(id==='profile'){
    if(b.reset)for(const k in S.d)if((S.d[k].at||0)<=b.reset)delete S.d[k];
    if(!S.p||(b.at||0)>(S.p.at||0)){S.p=b;return true}
  }else{const k=id.slice(1);if(!S.d[k]||(b.at||0)>(S.d[k].at||0)){S.d[k]=b;return true}}
  return false}
async function pull(){
  if(!acc.me)return;
  try{
    const docs=await acc.pull(),seen={},was=on();let ch=false;
    docs.forEach(d=>{seen[d.id]=d.at;ch=merge(d.id,d.value)||ch});
    if(S.p&&(S.p.at||0)>(seen.profile||0))X.q.profile=1;
    for(const k in S.d)if((S.d[k].at||0)>(seen['d'+k]||0))X.q['d'+k]=1;
    X.ready=true;X.err='';X.seen=Date.now();
    if(ch){local();if(!was&&on())V.day=null;later()}
    flush()}
  catch(e){X.err=e.code||'net';if(X.err==='auth')expired()}
  status()}
const later=()=>{const a=document.activeElement;if(a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)&&a.closest('#main')){a.addEventListener('blur',()=>setTimeout(draw,60),{once:true});return}if(!document.querySelector('dialog[open]')&&!W)draw()};
const status=()=>{const e=$('#st');if(e)e.textContent=!acc.me?'Ты без ника: записи лежат только в этом браузере.':X.err?'Последняя запись не ушла на сервер, копия лежит в этом браузере. Проверь связь.':'Записи шифруются твоим паролем на этом устройстве, на сервере лежит нечитаемый текст. Владельцу сайта видны только ник и время сохранения. Забытый пароль восстановить нельзя, поэтому запиши его.'};

/* ---------- Вход ---------- */
let mode='new';
function openAuth(m,nick=''){
  mode=m;const n=m==='new';
  $('#auth-h').textContent=n?'Новый дневник':'Вход';$('#auth-go').textContent=n?'Создать дневник':'Войти';
  $('#auth-swap').textContent=n?'У меня уже есть ник':'Создать новый ник';
  $('#auth-note').textContent=n?'Почта не нужна. Запиши пароль: им шифруются твои записи, восстановить его нельзя.':'Записи расшифруются на этом устройстве, как только пароль подойдёт.';
  $('#pass').autocomplete=n?'new-password':'current-password';$('#auth-err').textContent='';if(nick)$('#nick').value=nick;
  if(!$('#auth').open)$('#auth').showModal();(nick?$('#pass'):$('#nick')).focus()}
function expired(){if($('#auth').open)return;toast('Войди ещё раз, записи на месте');openAuth('in',acc.me.nick)}
const WHAT={taken:'Такой ник уже занят. Добавь цифры или ещё слово.',wrong:'Ник или пароль не подходят.',limit:'Слишком много попыток. Подожди пятнадцать минут.',bad_nick:'Ник: от 3 до 20 букв и цифр, можно точку, дефис и подчёркивание.',net:'Сервер не отвечает. Проверь связь и попробуй ещё раз.'};
async function enter(){
  const nick=$('#nick').value.trim(),pass=$('#pass').value,err=$('#auth-err'),go=$('#auth-go');err.textContent='';
  if(!/^[\p{L}\p{N}_.-]{3,20}$/u.test(nick.normalize('NFKC'))){err.textContent=WHAT.bad_nick;$('#nick').focus();return}
  if(pass.length<8){err.textContent=mode==='new'?'Пароль: не меньше 8 символов.':WHAT.wrong;$('#pass').focus();return}
  if(mode==='new'&&acc.sameNick(pass,nick)){err.textContent='Пароль не должен совпадать с ником.';$('#pass').focus();return}
  const was=acc.me&&acc.me.nick,name=go.textContent;go.disabled=true;go.textContent='Проверяю…';
  try{
    await acc[mode==='new'?'register':'login'](nick,pass);
    /* чужие или гостевые записи с аккаунтом не смешиваем */
    if(mode==='in'&&!(was&&acc.sameNick(was,nick))){S={p:null,d:{}};X.q={};X.del={};local()}
    X.ready=false;X.tries=0;await pull();$('#pass').value='';$('#auth').close();
    if(on()){V.tab='day';V.browse=false;V.day=today();draw();scrollTo(0,0)}else openWiz()}
  catch(e){err.textContent=WHAT[e.code]||WHAT.net}
  go.disabled=false;go.textContent=name}
function forget(text){S={p:null,d:{}};X.q={};X.del={};X.ready=false;X.err='';local();V={tab:'day',day:null,browse:false,a:7,tr:''};W=null;draw();scrollTo(0,0);toast(text)}

/* ---------- Картина ---------- */
const H=[.05,.3,.7,.95,1,.9,.74,.57,.46,.39,.34,.3,.26,.23,.2,.175,.155,.135,.12,.105,.09],J=[6,-9,5,-3,3,8,-7,6,-5,7,-6,5,-4,6,-5,4,-4,5,-3,3];
const RX=n=>36+Math.min(n,20)*46.4,RY=n=>532-H[Math.min(n,20)]*246;
const SKY={0:['#0e1b45','#233c80','#1c316d','#152759','#0a1432','#1b2f6c','#5b76b8','#b9c9f2','#e6ecff',1],3:['#14275f','#3557a3','#27458e','#1c3574','#0d1b47','#26428f','#6f8bcb','#cdd9f8','#e6ecff',.9],6:['#1c3a82','#7397d6','#4a6fba','#3358a2','#11245c','#3a61b4','#86a3de','#e1e9fb','#eef2ff',.55],8:['#234892','#dcaab2','#a897bb','#5f72ad','#152c6c','#a9789a','#97aee0','#ffd9d2','#ffc4a0',.25],10:['#2a56a2','#ffbd98','#c79cae','#6c7ab0','#1a357d','#ef9482','#a3b6e2','#ffe0cf','#ffb07c',0],13:['#3263af','#ffd9a2','#c9afb0','#7488b9','#224592','#ffb488','#aec4ea','#fff0dc','#ffcf6b',0],14:['#a3d5fa','#fff1cd','#a9cdee','#75abdd','#28569f','#ffcf9c','#c5daf4','#ffffff','#ffd75e',0],17:['#86c7f8','#e6f5ff','#a2cff2','#70ade2','#2b5fae','#fbe6cf','#d3e4f8','#ffffff','#ffdf6e',0],20:['#6bbaf7','#d8f0ff','#a2d2f6','#6cb0e8','#2e69bc','#ffffff','#dcebfb','#ffffff','#ffe272',0]};
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
function sky(n){n=Math.max(0,Math.min(20,n));const k=Object.keys(SKY).map(Number);let a=0,b=20;for(const x of k){if(x<=n)a=x;if(x>=n){b=x;break}}
  const t=a===b?0:(n-a)/(b-a);return SKY[a].map((v,i)=>typeof v==='number'?v+(SKY[b][i]-v)*t:'rgb('+rgb(v).map((c,j)=>Math.round(c+(rgb(SKY[b][i])[j]-c)*t))+')')}
const pts=a=>a.map(p=>p.map(x=>Math.round(x*10)/10).join(' ')).join('L');
const RIDGE=(()=>{const p=[[0,530]];for(let n=0;n<=20;n++){p.push([RX(n),RY(n)]);if(n<20)p.push([(RX(n)+RX(n+1))/2,(RY(n)+RY(n+1))/2+J[n]])}p.push([1000,RY(20)+3]);return p})();
const FAR=[[0,430],[80,400],[170,420],[280,380],[360,405],[450,352],[520,380],[610,328],[690,372],[770,344],[850,388],[930,358],[1000,392]],MID=[[0,470],[120,450],[260,468],[380,430],[480,455],[580,410],[660,446],[750,418],[840,458],[920,430],[1000,462]];
function paint(n,t,view=n){
  const c=sky(n),r=document.documentElement.style;
  r.setProperty('--sky1',c[0]);r.setProperty('--sky2',c[1]);r.setProperty('--rock',c[4]);r.setProperty('--ht',n>=14?'#0f1d47':'#fff');
  const top=[RX(4),RY(4)],lit=[...RIDGE.filter(p=>p[0]>=top[0]),[1000,560],[330,560],[268,486],[284,430],[236,384],[246,336]];
  const SN=350,cut=(a,b)=>[a[0]+(b[0]-a[0])*(SN-a[1])/(b[1]-a[1]),SN],i0=RIDGE.findIndex(p=>p[1]<SN),i1=RIDGE.findLastIndex(p=>p[1]<SN);
  const cap=[cut(RIDGE[i0-1],RIDGE[i0]),...RIDGE.slice(i0,i1+1),cut(RIDGE[i1],RIDGE[i1+1])],xl=cap[0][0],xr=cap[cap.length-1][0],zig=[[.87,22],[.76,6],[.62,46],[.5,14],[.36,34],[.22,4],[.1,20]].map(z=>[xl+(xr-xl)*z[0],SN+z[1]]);
  const dots=[...Array(21).keys()].map(i=>`<path d="M${RX(i)} ${RY(i)-1}h.01" stroke="#fff" stroke-width="${i===view?11:6}" opacity="${i<=t||i===view?1:.55}" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`).join('');
  $('#pic').innerHTML=`<defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset=".1" stop-color="${c[5]}"/><stop offset="1" stop-color="${c[4]}"/></linearGradient><clipPath id="cp"><path d="M${pts(lit)}Z"/></clipPath></defs>
  <g opacity="${c[9]}">${[[350,312],[430,296],[505,322],[590,300],[668,318],[742,292],[905,302],[965,326]].map(p=>`<path d="M${p[0]} ${p[1]}h.01" stroke="#fff" stroke-width="2.6" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`).join('')}</g>
  <path d="M${pts([...FAR,[1000,560],[0,560]])}Z" fill="${c[2]}"/><path d="M${pts([...MID,[1000,560],[0,560]])}Z" fill="${c[3]}"/>
  <path d="M${pts([...RIDGE,[1000,561],[0,561]])}Z" fill="${c[4]}"/><path d="M${pts(lit)}Z" fill="url(#lg)"/>
  <path d="M${pts([...cap,...zig])}Z" fill="${c[6]}"/><path d="M${pts([...cap,...zig])}Z" fill="${c[7]}" clip-path="url(#cp)"/>
  <path d="M${pts(RIDGE.filter(p=>p[0]>=RX(0)&&p[0]<=RX(Math.min(t,20))+.1))}" fill="none" stroke="#fff" stroke-width="2" vector-effect="non-scaling-stroke" opacity=".85"/>${dots}`;
  const d=$('#disc'),y=n<7?53+n*1.2:Math.max(49,64-(n-7)*1.6);d.style.cssText=`left:${n<7?84:82}%;top:${y}%;background:${c[8]};box-shadow:0 0 70px 12px ${n<7?'#cfdcff44':'#ffdca088'}`;
  const f=$('#flag');f.style.left=RX(t)/10+'%';f.style.top=RY(t)/5.6+'%';f.style.transform=t>17?'scaleX(-1)':'';f.style.marginLeft=t>17?'-23px':'';f.style.visibility=on()?'visible':'hidden';
}

/* ---------- Детали интерфейса ---------- */
const chips=(b,list,val,multi,dis)=>`<div class="chips">${list.map(x=>{const[k,l]=Array.isArray(x)?x:[x,x];return`<button class="chip" type="button" data-c="${b}" data-v="${esc(k)}"${multi?' data-m':''} aria-pressed="${multi?(val||[]).includes(k):val===k}"${dis?' disabled':''}>${esc(l)}</button>`}).join('')}</div>`;
const rng=(b,l,v,a,z,dis)=>{const u=v==null;return`<label class="rng"><span>${l}<b>${u?'–':v}</b></span><input type="range" min="0" max="10" step="1" value="${u?5:v}" style="--v:${u?0:v*10}%"${u?' class="un"':''} data-b="${b}" id="r-${b.replace(/\W/g,'-')}"${dis?' disabled':''}><small><i>${a}</i><i>${z}</i></small></label>`};
const inp=(t,b,l,v,h,dis,x='')=>{const id='i-'+b.replace(/\W/g,'-');return`<label class="fld" for="${id}">${l?`<span>${l}</span>`:''}${t==='area'?`<textarea id="${id}" rows="3" data-b="${b}" placeholder="${esc(h||'')}"${dis?' disabled':''}>${esc(v)}</textarea>`:`<input type="${t}" id="${id}" data-b="${b}" value="${esc(v)}" placeholder="${esc(h||'')}"${dis?' disabled':''} ${x}>`}</label>`};
const copyBox=(v,l='Скопировать')=>`<div class="note quote"><p>${esc(v)}</p></div><button class="btn ghost" type="button" data-copy="${esc(v)}">${l}</button>`;
const reasons=()=>[...(S.p&&S.p.reasons||[]),S.p&&S.p.own].filter(Boolean);
function fld(f,n,dis){
  const b=f.p?'p:'+f.p:'d'+n+':a.'+f.k,v=f.p?get(S.p||{},f.p):get(S.d[n]||{},'a.'+f.k);
  switch(f.t){
    case'area':case'text':case'time':return inp(f.t,b,f.l,v,f.h,dis);
    case'many':return chips(b,f.o,v,true,dis);
    case'one':return chips(b,f.o,v,false,dis);
    case'scale':return rng(b,f.l,v,f.a,f.z,dis);
    case'copy':return copyBox(f.v);
    case'go':return`<button class="btn ghost" data-tab="${f.v}">${f.l}</button>`;
    case'run':return`<button class="btn" data-act="pmr">${f.l}</button>`;
    case'plans':{const t=S.p&&S.p.tr||{},k=Object.keys(t).length?Object.keys(t):['evening','sleep','stress'];return k.map(x=>inp('area','p:tr.'+x,TR[x][0],t[x]??TR[x][2],'',dis)).join('')}
  }return''}
function special(d){
  if(!d)return null;const md=ymd(d).slice(5);
  const m={'12-31':['Новогодняя ночь','Самый рискованный вечер программы. План на ночь:',['Поешь до выхода и возьми свой напиток без градуса','Скажи одному человеку там, что не куришь','Держись подальше от балкона, где курят','Назначь время ухода и способ добраться домой','Накрыло: тихая комната, вкладка «Тяга», пять минут']],
  '01-01':['Первое января','Недосып и пустой день похожи на отмену, но это просто недосып. Вода, еда, прогулка до темноты и ранний вечер.'],
  '04-20':['20 апреля','Сегодня лента будет про траву. Закрой соцсети до завтра и займи вечер.']};
  for(const k of['12-24','12-25','12-26'])m[k]=['Рождественские дни','Застолья и старые друзья несколько вечеров подряд. Реши заранее, что будешь пить и когда уйдёшь: после алкоголя отказаться от травы труднее.'];
  if(m[md])return m[md];
  if(d.getDay()===5)return['Сегодня пятница','Вечер без плана сегодня опаснее самой тяги. Реши к шести, где ты и с кем.'];
  if(d.getDay()===6)return['Сегодня суббота','Длинный свободный день. Займи хотя бы одну его треть делом вне дома.'];
  return null}

/* ---------- Экраны ---------- */
function strip(){
  const e=$('#strip'),t=today(),max=Math.max(20,on()?t:20);
  e.innerHTML=[...Array(max+1).keys()].map(n=>{const d=dateOf(n),s=(S.d[n]||{}).st;return`<button data-day="${n}"${n===V.day?' aria-current="true"':''} class="${on()&&n===t?'now':''}" aria-label="День ${n}${s?s==='ok'?', без шмали':', был срыв':''}"><b>${n}</b>${d?d.toLocaleDateString('ru',{weekday:'short'}):''}<i class="${s||''}"></i></button>`}).join('');
  const c=e.querySelector('[aria-current]');if(c)e.scrollLeft=c.offsetLeft-e.clientWidth/2+24}
function vDay(){
  const n=V.day,d=data(n),r=S.d[n]||{},dis=!canEdit(n),lab=d.l||['Утро','День','Вечер'],sp=special(dateOf(n)),plan=d.p.slice();
  if(n===0&&S.p&&S.p.tob==='y')plan[2]+='. И никотиновый пластырь или жвачку: шмаль с табаком держит ещё и никотином';
  const h0=S.p?reasons():[],w=d.w.slice();if(n===10)w[1]=h0.length?'Помню. '+h0.join(', ')+'.':'Помню, просто устал вспоминать. Перечитаю ответы из дня 0.';
  const x=n===10&&on()?`В начале было: важно ${S.p.want}, уверенность ${S.p.can}. А сейчас?`:d.t.x;
  $('#v-day').innerHTML=`<div class="band lead"><p>${d.b}</p></div>
  ${sp?`<div class="band sun"><h2>${sp[0]}</h2><p>${sp[1]}</p>${sp[2]?`<ul style="margin:0;padding-left:20px;display:grid;gap:6px">${sp[2].map(i=>`<li>${i}</li>`).join('')}</ul>`:''}</div>`:''}
  <div class="band"><h2>План дня</h2>${n?'<p class="cap">Держит кортизол в ритме: бодро утром, тихо к ночи.</p>':''}
    <div class="rows">${plan.map((p,i)=>`<button class="row" role="checkbox" data-chk="${i}" aria-checked="${!!get(r,'t.'+i)}"${dis?' disabled':''}><i><svg viewBox="0 0 24 24"><path d="M4 13l5 5L20 6"/></svg></i><span><b>${lab[i]}</b>${p}</span></button>`).join('')}${n?'<button class="btn ghost" data-act="breath">Подышать пять минут</button>':''}</div></div>
  <div class="band peach"><h2>${d.t.h}</h2>${x?`<p>${x}</p>`:''}${n===10&&h0.length?`<div class="note quote"><p>${esc(h0.join(', '))}</p></div>`:''}${d.t.f.map(f=>fld(f,n,dis&&f.t!=='run')).join('')}</div>
  <div class="band talk"><h2>Шмаль уговаривает</h2><div class="say her"><small>Шмаль</small>${w[0]}</div><div class="say me"><small>Ты</small>${esc(w[1])}</div></div>
  ${!on()?`<div class="band deep"><h2>Чтобы отмечать дни, ${acc.me?'настрой':'создай'} дневник</h2><button class="btn" data-act="wiz">${acc.me?'Настроить и начать':'Создать дневник'}</button></div>`:
  n===0?`<div class="band deep"><h2>${today()===0?'Старт: '+dt(S.p.start).toLocaleDateString('ru',{weekday:'long',day:'numeric',month:'long'}):'Старт уже был'}</h2><p>${today()===0?'Вечерняя отметка появится в первый день. Если потянет раньше, вкладка «Тяга» уже работает.':'Ответы из этого дня пригодятся на середине пути и в конце.'}</p>${today()===0?'<button class="btn ghost" data-act="wiz">Изменить дату или планы</button>':''}</div>`:
  dis?`<div class="band deep"><h2>Отметка откроется ${dateOf(n).toLocaleDateString('ru',{day:'numeric',month:'long'})}</h2><button class="btn" data-day="${today()}">Вернуться к сегодняшнему дню</button></div>`:
  `<div class="band deep"><h2>Вечерняя отметка</h2>${rng('d'+n+':c','Тяга',r.c,'нет','невыносимо')}${rng('d'+n+':n','Нервы',r.n,'спокойно','на пределе')}${rng('d'+n+':s','Сон прошлой ночью',r.s,'ужасно','отлично')}${rng('d'+n+':m','Настроение',r.m,'на дне','хорошо')}
    ${inp('area','d'+n+':note','Заметка',r.note,'Что помогло, что мешало')}
    <div class="two"><button class="btn ghost" data-act="ok" aria-pressed="${r.st==='ok'}">День без шмали</button><button class="btn ghost" data-act="slip" aria-pressed="${r.st==='slip'}">Был срыв</button></div>
    <p class="mut" id="done">${doneText(n)}</p></div>`}`;
}
const doneText=n=>{const r=S.d[n]||{};return r.st==='ok'?`Записано. Чистых дней: ${clean()}.`:r.st==='slip'?'Записано. Счёт не обнуляется, завтра продолжаем.':'Нажми одну из кнопок, и день засчитан.'};

function vWiz(){
  const w=W,s=w.step,flags=w.safe.filter(k=>SAFE[k]),st=[
  ()=>`<h2>Сначала безопасность</h2><p>Обычную траву можно бросить сразу: неприятно, но для большинства не опасно. Отметь, если что-то из этого про тебя.</p>${chips('w:safe',[...Object.entries(SAFE).map(([k,v])=>[k,v[0]]),['none','Ничего из этого']],w.safe,true)}${flags.map(k=>`<div class="note ${k==='life'||k==='synth'?'warn':''}"><p>${SAFE[k][1]}</p></div>`).join('')}${flags.some(k=>/synth|alco|benzo|psy|preg/.test(k))?'<p>В Германии к дежурному врачу направляют по телефону 116 117.</p>':''}`,
  ()=>`<h2>Насколько ты этого хочешь</h2><p>Без желания не сработает ни один дневник, поэтому начнём с него.</p>${rng('w:want','Насколько важно бросить',w.want,'не важно','очень')}${rng('w:can','Насколько веришь, что получится',w.can,'не верю','полностью')}<div class="note"><p id="wn">${wantText(w)}</p></div>${inp('area','w:why',`<span id="wq">${whyText(w)}</span>`,w.why,'Потому что…')}<h3>Ради чего</h3>${chips('w:reasons',WHY,w.reasons,true)}${inp('text','w:own','',w.own,'Своя причина')}`,
  ()=>`<h2>Что и как куришь</h2><p>От этого зависят план и подсчёт денег.</p><h3>Как часто куришь</h3>${chips('w:freq',Object.entries(FREQ).map(([k,v])=>[k,v[0]]),w.freq)}<h3>С табаком?</h3>${chips('w:tob',[['y','Да'],['n','Нет']],w.tob)}${w.tob==='y'?'<div class="note"><p>Значит, отмены две: от ТГК и от никотина. Пластырь или жвачка из аптеки закроют никотиновую половину. Бросать оба сразу можно.</p></div>':''}<h3>Сколько уходит в неделю</h3><div class="line" style="flex-wrap:nowrap">${inp('number','w:spend','',w.spend,'50',false,'min="0" inputmode="decimal" aria-label="Расход в неделю"')}<select id="i-w-cur" data-b="w:cur" style="width:auto" aria-label="Валюта">${['€','₽','₴','$','₸','Kč','zł','₣'].map(c=>`<option${c===w.cur?' selected':''}>${c}</option>`).join('')}</select></div>`,
  ()=>`<h2>Когда тянет</h2><p>Отметь свои ситуации. На каждую сразу появится план, его можно переписать.</p>${chips('w:trk',Object.entries(TR).map(([k,v])=>[k,v[0]]),Object.keys(w.tr),true)}${Object.keys(w.tr).map(k=>inp('area','w:tr.'+k,TR[k][0],w.tr[k])).join('')}`,
  ()=>{const t=now(),ny=noOf(new Date(t.getFullYear(),11,31),w.start||ymd(t));return`<h2>День старта</h2><p>Выбери дату и человека, который будет знать.</p>${chips('w:start',[[ymd(t),'Сегодня'],[ymd(add(t,1)),'Завтра'],[ymd(add(t,7)),'Через неделю']],w.start)}${inp('date','w:start','Другая дата',w.start,'')}${w.start&&ny>0&&ny<=20?`<div class="note"><p>Новогодняя ночь придётся на день ${ny}. План на неё уже внутри, переносить старт незачем.</p></div>`:''}${on()&&Object.keys(S.d).some(k=>+k>0)?'<div class="note"><p>Отметки привязаны к номерам дней. Чтобы пройти путь заново, сотри записи в «Досье».</p></div>':''}${w.freq==='am'?'<div class="note"><p>Куришь с утра до ночи? Можно поставить старт через неделю и до него каждый день курить на раз меньше. Отмена тогда обычно мягче.</p></div>':''}${inp('text','w:friend','Кто будет знать',w.friend,'Имя')}${inp('text','w:rw7','Награда за 7 чистых дней',w.rw7,'Кроссовки, ужин, массаж')}`}];
  $('#v-wiz').innerHTML=`<div class="band"><p class="step">Шаг ${s+1} из 5</p>${st[s]()}<div class="two foot"><button class="btn ghost" data-act="back">${s?'Назад':'Отмена'}</button><button class="btn" data-act="next">${s<4?'Дальше':on()?'Сохранить':'Начать'}</button></div></div>`}
const wantText=w=>w.want<=4?'Похоже, решение ещё зреет. Бросать прямо сейчас не обязательно: поставь старт через неделю и пока записывай, когда и зачем куришь.':w.want<=7?'Желание есть, сомнения тоже. С этого места и начинают.':'Сильное желание. Осталось дать ему план.';
const whyText=w=>w.want>=2?`Почему ${w.want}, а не ${w.want-2}?`:'Что сделало бы это важнее?';
function openWiz(){const p=S.p&&S.p.start?S.p:{},t=now();W={step:0,safe:[...(p.safe||[])],want:p.want??7,can:p.can??5,why:p.why||'',reasons:[...(p.reasons||[])],own:p.own||'',freq:p.freq||'',tob:p.tob||'',spend:p.spend||'',cur:p.cur||'€',tr:{...(p.tr||{})},start:p.start||ymd(new Date().getHours()<14?t:add(t,1)),friend:p.friend||'',rw7:get(p,'rw.7')||''};V.tab='day';draw();scrollTo(0,0)}
function endWiz(){
  const w=W;if(!/^\d{4}-\d\d-\d\d$/.test(w.start)){toast('Выбери дату старта');return}
  const o=S.p||{};S.p={...o,v:1,start:w.start,safe:w.safe,want:+w.want,can:+w.can,why:w.why,reasons:w.reasons,own:w.own.trim(),freq:w.freq,tob:w.tob,spend:Math.max(0,parseFloat(String(w.spend).replace(',','.'))||0),cur:w.cur,tr:w.tr,friend:w.friend.trim(),rw:{...(o.rw||{}),7:w.rw7.trim()}};
  const was=!!o.start;W=null;V.browse=false;V.day=today();save('p');draw();scrollTo(0,0);toast(was?'Сохранено':V.day?'Записано. День '+V.day+' начался':'Записано. Сегодня день 0: сборы')}

function vKit(){
  $('#v-kit').innerHTML=`<div class="band"><h2>Кортизол: как надо</h2><p>Здоровый ритм высокий утром и низкий к ночи. Дома его не измерить, зато три рычага у тебя в руках.</p><svg id="cort" height="150" style="display:block;width:100%" role="img" aria-label="Схема: кортизол высокий утром и снижается к ночи"></svg><div class="lev"><div><b>Утро</b>свет и движение</div><div><b>14:00</b>последний кофе</div><div><b>Вечер</b>темнее, медленный выдох</div></div><p class="mut">Схема обычного суточного ритма, не твой анализ.</p></div>
  <div class="band"><h2>Что мучает</h2><div>${KIT.map((k,i)=>`<details id="k${i}"><summary>${k[0]}</summary><div class="kit"><p>${k[1]}</p><div><h3>Сейчас</h3><ul>${k[2].map(x=>`<li>${x}</li>`).join('')}</ul></div>${k[5]?'<div><button class="btn ghost" data-act="breath">Подышать пять минут</button></div>':''}<div><h3>Сегодня и завтра</h3><ul>${k[3].map(x=>`<li>${x}</li>`).join('')}</ul></div><p class="doc"><b>К врачу, если:</b> ${k[4]}</p></div></details>`).join('')}</div><p class="mut">Подсказки общие. Диагноз и лекарства остаются за врачом.</p></div>`;
  cort()}
function cort(){
  const s=$('#cort');if(!s||!s.clientWidth)return;const w=s.clientWidth,h=150,P=[[5,.4],[6,.62],[7,.86],[8,1],[9,.9],[10,.76],[12,.58],[14,.47],[16,.39],[18,.3],[20,.21],[22,.14],[24,.12]],x=t=>8+(t-5)/19*(w-16),y=v=>112-v*88;
  const Q=P.map(p=>[x(p[0]),y(p[1])]);let d='M'+Q[0].join(' ');for(let i=1;i<Q.length;i++){const a=Q[i-1],b=Q[i],z=Q[i-2]||a,c=Q[i+1]||b;d+=`C${a[0]+(b[0]-z[0])/6} ${a[1]+(b[1]-z[1])/6} ${b[0]-(c[0]-a[0])/6} ${b[1]-(c[1]-a[1])/6} ${b[0]} ${b[1]}`}
  s.setAttribute('viewBox',`0 0 ${w} ${h}`);
  s.innerHTML=`<path d="${d}L${x(24)} 116L${x(5)} 116Z" fill="#ffb08d" opacity=".45"/><path d="M${x(5)} 116H${x(24)}" stroke="var(--line)"/><path d="${d}" fill="none" stroke="var(--blue)" stroke-width="2.5" stroke-linecap="round"/>${[[8,1],[14,.47],[22,.14]].map(m=>`<circle cx="${x(m[0])}" cy="${y(m[1])}" r="7" fill="var(--sos)" stroke="var(--bg)" stroke-width="3"/>`).join('')}${[[6,'6:00'],[12,'12:00'],[18,'18:00'],[23.2,'24:00']].map(m=>`<text x="${x(m[0])}" y="138" text-anchor="middle">${m[1]}</text>`).join('')}`}

function vSos(){
  const p=S.p||{},t=p.tr||{},list=[...Object.keys(t),...Object.keys(TR).filter(k=>!(k in t))].map(k=>[k,TR[k][0]]),pr=reasons(),ws=waves().filter(w=>w.b!=null),avg=k=>(ws.reduce((s,w)=>s+w[k],0)/ws.length).toFixed(1).replace('.',',').replace(',0','');
  const fr=p.friend?'Написать: '+p.friend:'Написать другу',msg='Меня сейчас накрыло, хочется курить. Поговори со мной десять минут о чём угодно.';
  $('#v-sos').innerHTML=`<div class="band deep"><div class="rng"><span style="align-items:end">Насколько тянет сейчас<b class="bigval" id="av">${V.a}</b></span><input type="range" min="0" max="10" value="${V.a}" style="--v:${V.a*10}%" data-b="v:a" id="r-a" aria-label="Насколько тянет сейчас"><small><i>чуть-чуть</i><i>невыносимо</i></small></div>
  <button class="btn hot wide" style="min-height:62px;font-size:20px" data-act="sos">Начать пять минут</button><h3 style="margin-top:8px">Что запустило</h3><p class="cap">Отметь, и ниже появится твой план.</p>${chips('v:tr',list,V.tr)}</div>
  <div class="band">${V.tr?`<h2>Твой план</h2><p style="font-size:19px">${esc(t[V.tr]||TR[V.tr][2])}.</p>`:''}
  ${pr.length?`<h2>Ради чего</h2><p style="font-size:19px">${esc(pr.join(', '))}</p>`:''}${p.why?`<p class="mut">Твои слова: ${esc(p.why)}</p>`:''}
  ${p.letter?`<h2>Письмо от тебя</h2><p style="white-space:pre-wrap">${esc(p.letter)}</p>`:''}
  ${(p.ten||[]).length?`<h2>Дела на десять минут</h2><p>${esc(p.ten.join(', '))}</p>`:''}
  <h2>${esc(fr)}</h2>${copyBox(msg)}</div>
  <div class="band peach">${ws.length?`<h2>Пережито волн: ${ws.length}</h2><p>В среднем тяга падала с ${avg('a')} до ${avg('b')}. Это уже твоя статистика.</p>`:'<h2>Волна спадает</h2><p>Тяга поднимается, держится и уходит. После первых пяти минут здесь появится твоя статистика: сколько было и сколько стало.</p>'}
  <p><b>Плохо телу или страшно за себя?</b> Угроза жизни: 112. Поговорить по-русски, круглосуточно: <a href="tel:+4930440308454">030 440 308 454</a>. Остальные номера в «Досье».</p></div>`}

const M=[['c','Тяга','меньше значит лучше'],['n','Нервы','меньше значит лучше'],['s','Сон','больше значит лучше'],['m','Настроение','больше значит лучше']];
const money=()=>{const p=S.p||{};return p.spend?Math.round(clean()*p.spend/7):0};
function vProg(){
  const p=S.p||{},c=clean(),t=today(),ws=waves().length,marked=Object.keys(S.d).filter(k=>M.some(m=>S.d[k][m[0]]!=null)&&+k>0).map(Number).sort((a,b)=>a-b),sl=Object.values(S.d).filter(d=>d.st==='slip').length;
  $('#v-prog').innerHTML=!on()?`<div class="band"><h2>Пока пусто</h2><p>Здесь появятся чистые дни, деньги и линии самочувствия.</p><button class="btn" data-act="wiz">${acc.me?'Настроить и начать':'Создать дневник'}</button></div>`:
  `<div class="band"><div class="figs"><div class="one"><p class="num">${c}</p><p>${pl(c,['чистый день','чистых дня','чистых дней'])}${sl?`, ${pl(sl,['срыв','срыва','срывов'])}: ${sl}`:''}</p></div><div><p class="num">${p.spend?money()+' '+esc(p.cur):'–'}</p><p>${p.spend?'осталось у тебя':'впиши расход в настройках'}</p></div><div><p class="num">${ws}</p><p>${pl(ws,['волна пережита','волны пережито','волн пережито'])}</p></div></div></div>
  <div class="band"><h2>Как менялось</h2>${marked.length?`<p class="cap">Светлая полоса: дни 2–6, обычный пик отмены.</p><div class="charts">${M.map(m=>`<div class="ch"><header><h3>${m[1]}</h3><span id="t-${m[0]}">${m[2]}</span></header><svg data-m="${m[0]}" role="img" aria-label="${m[1]} по дням, от 0 до 10"></svg></div>`).join('')}</div>
  <details><summary>Таблицей</summary><div class="scroll" style="padding-bottom:16px"><table><thead><tr><th>День</th>${M.map(m=>`<th>${m[1]}</th>`).join('')}<th>Итог</th></tr></thead><tbody>${marked.map(k=>`<tr><td>${k}</td>${M.map(m=>`<td>${S.d[k][m[0]]??'–'}</td>`).join('')}<td>${{ok:'чисто',slip:'срыв'}[S.d[k].st]||'–'}</td></tr>`).join('')}</tbody></table></div></details>`:'<p>Первая точка появится после вечерней отметки. Линии покажут, как спадают тяга и нервы.</p>'}</div>
  <div class="band sun"><h2>Награды</h2><p>Плати себе из того, что не скурено. Впиши заранее, забирай в срок.</p><div>${[3,7,14,20].map(k=>{const g=get(p,'got.'+k),r=k-c;return`<div class="rw" style="border-color:#0f1d4733"><span class="num">${k}</span><input type="text" id="rw${k}" data-b="p:rw.${k}" value="${esc(get(p,'rw.'+k)||'')}" placeholder="${{3:'Любимая еда',7:'Кроссовки, массаж',14:'Поездка на день',20:'Что-то большое'}[k]}" aria-label="Награда за ${k} чистых дней">${g?'<b>Забрано</b>':r<=0?`<button class="btn" data-got="${k}">Забрать</button>`:`<span>ещё ${r}</span>`}</div>`}).join('')}</div></div>
  <div class="band"><h2>Показать специалисту</h2><p>Сводка без личных заметок: дни, тяга, сон, триггеры. Немецкая версия пригодится на консультации в Германии.</p><div class="line"><button class="btn ghost" data-act="sum-ru">Скопировать по-русски</button><button class="btn ghost" data-act="sum-de">Скопировать по-немецки</button></div></div>`;
  chart()}
function chart(){
  $$('.ch svg').forEach(s=>{
    const k=s.dataset.m,w=s.clientWidth;if(!w)return;const max=Math.max(20,today()),x=n=>26+(n-1)/(max-1)*(w-38),y=v=>106-v*9.4;
    const P=[...Array(max).keys()].map(i=>[i+1,(S.d[i+1]||{})[k]]).filter(p=>p[1]!=null);let d='',prev=null;
    for(const p of P){d+=(prev!=null?'L':'M')+x(p[0])+' '+y(p[1]);prev=p[0]}
    s.setAttribute('viewBox',`0 0 ${w} 128`);const L=P[P.length-1];
    s.innerHTML=`<rect x="${x(2)-4}" y="8" width="${x(6)-x(2)+8}" height="98" fill="var(--peach)" rx="4"/>${[0,5,10].map(v=>`<path d="M26 ${y(v)}H${w-6}" stroke="var(--line)"/><text x="18" y="${y(v)+5}" text-anchor="end">${v}</text>`).join('')}${[1,10,20].map(n=>`<text x="${x(n)}" y="125" text-anchor="middle">${n}</text>`).join('')}
    <path d="${d}" fill="none" stroke="var(--blue)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${P.length<8?P.map(p=>`<circle cx="${x(p[0])}" cy="${y(p[1])}" r="4" fill="var(--blue)"/>`).join(''):''}${L?`<circle cx="${x(L[0])}" cy="${y(L[1])}" r="6" fill="var(--blue)" stroke="var(--bg)" stroke-width="2"/>`:''}<path class="cr" d="" stroke="var(--mut)" fill="none"/>`;
    const out=$('#t-'+k),base=M.find(m=>m[0]===k)[2],mv=e=>{if(!P.length)return;const r=s.getBoundingClientRect(),q=e.clientX-r.left;const p=P.reduce((a,b)=>Math.abs(x(b[0])-q)<Math.abs(x(a[0])-q)?b:a);out.textContent=`день ${p[0]}: ${p[1]}`;s.querySelector('.cr').setAttribute('d',`M${x(p[0])} 8V106`)};
    s.onpointermove=s.onpointerdown=mv;s.onpointerleave=()=>{out.textContent=base;s.querySelector('.cr').setAttribute('d','')}})}
function summary(de){
  const p=S.p,ks=Object.keys(S.d).map(Number).filter(k=>k>0).sort((a,b)=>a-b),row=m=>ks.filter(k=>S.d[k][m]!=null).map(k=>`${de?'Tag':'день'} ${k}: ${S.d[k][m]}`).join(', ')||(de?'keine Angaben':'нет отметок'),ws=waves().filter(w=>w.b!=null),av=k=>(ws.reduce((s,w)=>s+w[k],0)/ws.length).toFixed(1).replace('.',','),tr=Object.keys(p.tr||{}).map(k=>TR[k][de?1:0]).join('; '),sl=Object.values(S.d).filter(d=>d.st==='slip').length,sd=dt(p.start).toLocaleDateString(de?'de':'ru');
  return(de?[`Cannabis-Ausstieg: Tag ${today()}, Start am ${sd}.`,`Vorher: ${p.freq?FREQ[p.freq][1]:'keine Angabe'}${p.tob==='y'?', mit Tabak':p.tob==='n'?', ohne Tabak':''}.`,`Cannabisfreie Tage: ${clean()}. Ausrutscher: ${sl}.`,`Auslöser: ${tr||'keine Angabe'}.`,`Verlangen (0–10): ${row('c')}.`,`Anspannung (0–10): ${row('n')}.`,`Schlaf (0–10, 10 = sehr gut): ${row('s')}.`,`Stimmung (0–10, 10 = gut): ${row('m')}.`,ws.length?`Craving-Wellen überstanden: ${ws.length}, im Schnitt von ${av('a')} auf ${av('b')}.`:'']
  :[`Отказ от каннабиса: день ${today()}, старт ${sd}.`,`Раньше: ${p.freq?FREQ[p.freq][0].toLowerCase():'не указано'}${p.tob==='y'?', с табаком':p.tob==='n'?', без табака':''}.`,`Чистых дней: ${clean()}. Срывов: ${sl}.`,`Триггеры: ${tr.toLowerCase()||'не указаны'}.`,`Тяга (0–10): ${row('c')}.`,`Нервы (0–10): ${row('n')}.`,`Сон (0–10, 10 отлично): ${row('s')}.`,`Настроение (0–10, 10 хорошо): ${row('m')}.`,ws.length?`Пережито волн тяги: ${ws.length}, в среднем с ${av('a')} до ${av('b')}.`:'']).filter(Boolean).join('\n')}

function vFile(){
  const ev=l=>l.map(e=>`<div class="ev"><h3>${e[0]}</h3><p>${e[1]}</p><p class="src">${e[2].map(s=>link(s[0],s[1])).join(', ')}</p></div>`).join('');
  $('#v-file').innerHTML=`<div class="band"><h2>Сто процентов не даёт никто</h2><p>Канада, 186 человек хотели бросить почти без помощи специалистов. Через три месяца не курили совсем:</p>
  <div class="odds">${[['Тетрадь и один разговор о мотивации',10.6,1],['Только тетрадь',2.1],['Ждали своей очереди',1.8]].map(o=>`<div class="${o[2]?'hit':''}"><span>${o[0]}<b>${String(o[1]).replace('.',',')}%</b></span><i style="width:${o[1]/11*100}%"></i></div>`).join('')}</div>
  <p>В группах было около пятидесяти человек, то есть бросили 5, 1 и 1. Цифры маленькие, направление понятное. Через полгода разрыв стал меньше: 8,9%, 7,0% и 2,1%. Группа с разговором за три месяца сократила курение с 25 до 17 дней в месяц, и проверка через год показала, что перемены держатся.</p><p class="mut">${link('https://pmc.ncbi.nlm.nih.gov/articles/PMC9722728/','Испытание, 2022')}, ${link('https://pubmed.ncbi.nlm.nih.gov/42604669/','проверка через год, 2026')}</p></div>
  <div class="band peach"><h2>Что из этого следует</h2><p>Дневник сам по себе слабый инструмент. Сильнее он становится с тремя вещами, и все три здесь есть: разговор о причинах в день 0, награды за чистые дни и живой человек рядом. Последнее зависит от тебя: один звонок или одна заявка на консультацию.</p></div>
  <div class="band"><h2>Живой человек</h2><p>Номера для Германии. В другой стране начни с ${link('https://findahelpline.com','findahelpline.com')} или своего врача.</p><div class="tel">
  <div><h3>${link('https://www.quit-the-shit.net','Quit the Shit')}</h3><p>Онлайн-программа с консультантом именно для тех, кто бросает каннабис, на несколько недель. Бесплатно, можно анонимно, на немецком.</p></div>
  <div><a class="num" href="tel:+4930440308454">030 440 308 454</a><p>Telefon Doweria, телефон доверия на русском, круглосуточно.</p></div>
  <div><a class="num" href="tel:+491806313031">01806 313031</a><p>Sucht &amp; Drogen Hotline, круглосуточно, на немецком, 20 центов за звонок.</p></div>
  <div><a class="num" href="tel:+498001110111">0800 111 0 111</a><p>TelefonSeelsorge, если тяжело жить. Бесплатно, круглосуточно, на немецком.</p></div>
  <div><a class="num" href="tel:116117">116 117</a><p>Дежурный врач, когда не экстренно.</p></div>
  <div><a class="num" href="tel:112">112</a><p>Угроза жизни: судороги, боль в груди, обморок, мысли покончить с собой прямо сейчас.</p></div></div></div>
  <div class="band"><h2>Подтвердилось</h2><div>${ev(EV.yes)}</div></div>
  <div class="band peach"><h2>Не подтвердилось</h2><div>${ev(EV.no)}</div></div>
  <div class="band"><h2>Рано судить</h2><div>${ev(EV.wait)}</div></div>
  <div class="band peach"><h2>Осторожно: синтетика</h2><p>Спайс и похожие смеси дают более тяжёлую и непредсказуемую отмену, вплоть до судорог. Этот дневник рассчитан на обычный каннабис. Синтетику бросают с врачом. ${link('https://karger.com/ear/article/31/4/274/927675/Synthetic-Cannabinoid-Withdrawal-A-Systematic','Систематический обзор')}</p></div>
  <div class="band" id="mine"><h2>Мои записи</h2>${acc.me?`<p>Ник: <b>${esc(acc.me.nick)}</b></p>`:''}<p id="st"></p><p class="mut">Кроме записей сайт хранит отпечаток пароля и одну cookie для входа. Рекламы и счётчиков нет. База и сервер во Франкфурте (Neon и Vercel). День в дневнике сменяется в четыре утра.</p>
  <div class="line">${acc.me?`<button class="btn ghost" data-act="wiz">${on()?'Изменить настройки':'Настроить и начать'}</button><button class="btn ghost" data-act="logout">Выйти</button>${on()?'<button class="btn ghost" data-act="ask-wipe">Стереть записи</button>':''}<button class="btn ghost" data-act="ask-drop">Удалить ник</button>`:'<button class="btn" data-act="wiz">Создать дневник</button><button class="btn ghost" data-act="login">Войти</button>'}</div></div>`;status()}

/* ---------- Отрисовка ---------- */
const HEAD={kit:['Аптечка','Антипохмелин по симптомам: выбери, что мучает'],sos:['Тяга','Волна поднимается, держится и спадает. Пройдём её вместе'],prog:['Прогресс','Чистые дни, деньги, линии и награды'],file:['Досье','Что подтвердили исследования, что нет и куда звонить']};
function draw(){
  const st=on(),t=today();if(V.day==null)V.day=t;
  const start=V.tab==='day'&&!W&&!st&&!V.browse,wiz=V.tab==='day'&&!!W,dayv=V.tab==='day'&&!start&&!wiz;
  $('#v-start').hidden=!start;$('#v-wiz').hidden=!wiz;$('#v-day').hidden=!dayv;
  for(const k of['kit','sos','prog','file'])$('#v-'+k).hidden=V.tab!==k;
  $('#strip').hidden=!dayv;$('#tabs').hidden=wiz;$('#hero').className=start||dayv?'':'small';
  $$('#tabs button').forEach(b=>b.dataset.tab===V.tab?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  const d=data(V.day);
  $('#name').textContent=start?'Дневник отказа':'20 дней без шмали';
  $('#h1').textContent=start?'20 дней без шмали':wiz?'Настройка':dayv?'День '+V.day:HEAD[V.tab][0];
  $('#sub').innerHTML=start?'Дневник, который ведёт через отмену. Пик на <span class="nb">2–6-й</span> день, дальше вниз.':wiz?'Пять шагов, потом всё можно изменить':dayv?`<b>${d.n}.</b> ${d.s}`:HEAD[V.tab][1];
  paint(dayv?V.day:start?3:t,start?0:t,dayv?V.day:start?-1:t);
  if(dayv){strip();vDay()}if(wiz)vWiz();
  ({kit:vKit,sos:vSos,prog:vProg,file:vFile}[V.tab]||(()=>{}))();
  $('#who').textContent=acc.me?acc.me.nick:'Войти';$('#go').textContent=acc.me?'Настроить и начать':'Создать дневник';$('#go2').hidden=!!acc.me}
let tt;const toast=m=>{const e=$('#toast');e.textContent=m;e.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>e.classList.remove('on'),2800)};
const copy=async t=>{try{await navigator.clipboard.writeText(t);toast('Скопировано')}catch(e){const a=document.createElement('textarea');a.value=t;(document.querySelector('dialog[open]')||document.body).append(a);a.select();let ok=false;try{ok=document.execCommand('copy')}catch(x){}a.remove();toast(ok?'Скопировано':'Не вышло скопировать, выдели текст пальцем')}};

/* ---------- Пять минут ---------- */
let R=null;
const wv=x=>{const u=x/.3;return 76-64*u*Math.exp(1-u)};
function run(kind,sos){
  R={kind,sos,t0:Date.now(),dur:kind==='pmr'?PMR.length*20:300,k:'',tip:-1};
  const p=S.p||{},t=p.tr||{};R.tips=kind==='pmr'?['Напряжение на 6 секунд, потом отпусти на 14 и замечай разницу.']:[sos&&V.tr?(t[V.tr]||TR[V.tr][2])+'.':'',reasons().length?'Ради чего: '+reasons().join(', ')+'.':'','Два вдоха носом подряд, потом длинный выдох ртом.','Опусти плечи, разожми челюсть.',sos?'Держи под рукой стакан воды и пей глотками.':'',sos&&(p.ten||[]).length?'После таймера: '+p.ten.slice(0,3).join(', ').toLowerCase()+'.':'',sos?'Волна уже идёт вниз. Досиди до конца.':'Можно закрыть глаза и считать выдохи.'].filter(Boolean);
  $('#wave').style.display=sos?'':'none';$('[data-act=run-done]').hidden=!sos;
  $('#run').showModal();tick()}
function tick(){
  if(!R)return;const s=(Date.now()-R.t0)/1000,left=Math.max(0,Math.ceil(R.dur-s));
  $('#left').textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
  let c,z,tm;
  if(R.kind==='pmr'){const i=Math.min(PMR.length-1,Math.floor(s/20)),o=s%20<6;c=o?PMR[i][0]:PMR[i][1]+': отпусти';z=o?.6:1;tm=o?1:4}
  else{const q=s%10;[c,z,tm]=q<3?['Вдох носом',.88,3]:q<4.2?['Ещё чуть-чуть вдоха',1,1.2]:['Медленный выдох ртом',.55,5.8]}
  if(c!==R.k){R.k=c;$('#cue').textContent=c;const b=$('#ball');b.style.transitionDuration=tm+'s';b.style.transform='scale('+z+')'}
  const i=Math.floor(s/25)%R.tips.length;if(i!==R.tip){R.tip=i;$('#tip').textContent=R.tips[i]}
  if(R.sos){const x=Math.min(1,s/R.dur);const px=u=>10+u*280;let d='M'+px(0)+' '+wv(0);for(let j=1;j<=60;j++)d+=`L${px(j/60)} ${wv(j/60).toFixed(1)}`;$('#wave').innerHTML=`<path d="${d}" fill="none" stroke="#7f96dc" stroke-width="3" vector-effect="non-scaling-stroke"/><path d="M${px(x)} ${wv(x)}h.01" stroke="#ffb08d" stroke-width="18" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`}
  if(s>=R.dur)return stop(true);R.h=setTimeout(tick,200)}
function stop(done){
  if(!R)return;clearTimeout(R.h);const r=R,sec=Math.round((Date.now()-r.t0)/1000);R=null;$('#run').close();
  if(r.sos&&done){V.b=V.a;V.sec=Math.min(sec,r.dur);after()}else if(done)toast('Готово')}
function after(){
  $('#after-in').innerHTML=`<h2>Насколько тянет сейчас</h2><p>В начале было ${V.a}.</p><div class="rng"><span style="justify-content:center"><b class="bigval" id="bv">${V.b}</b></span><input type="range" min="0" max="10" value="${V.b}" style="--v:${V.b*10}%" data-b="v:b" id="r-b" aria-label="Насколько тянет сейчас"><small><i>отпустило</i><i>невыносимо</i></small></div><button class="btn wide" data-act="wave-save">Записать волну</button><button class="btn ghost wide" data-act="again">Ещё пять минут</button>`;$('#after').showModal()}
function saveWave(){
  const d=day(today()),x={t:Date.now(),tr:V.tr||'',a:+V.a,b:+V.b,s:V.sec};d.w=[...(d.w||[]),x].slice(-60);save(today());$('#after').close();
  const hi=x.b>=7;V.a=7;draw();toast(hi?'Записано. Ещё держит? Выйди из дома или позвони кому-нибудь':x.b<x.a?`Было ${x.a}, стало ${x.b}. Волна позади`:'Записано. Держишься, и это главное')}

/* ---------- Срыв ---------- */
function slip(){
  const n=V.day,r=day(n),s=r.slip||{},many=Object.values(S.d).filter(d=>d.st==='slip').length>=2;
  $('#slip-in').innerHTML=`<div class="dh"><h2>Был срыв</h2><button class="btn ghost" data-act="close">Закрыть</button></div><p>Один вечер. Дни до него никуда не делись, счёт не обнуляется. Сделай четыре вещи.</p>
  <div class="rows">${['Остаток в унитаз или в мусор, прямо сейчас','Стакан воды, умыться, проветрить'].map((x,i)=>`<button class="row" role="checkbox" data-sl="${i}" aria-checked="${!!get(s,'t.'+i)}"><i><svg viewBox="0 0 24 24"><path d="M4 13l5 5L20 6"/></svg></i><span>${x}</span></button>`).join('')}</div>
  <h3>Что запустило</h3>${chips('d'+n+':slip.tr',Object.entries(TR).map(([k,v])=>[k,v[0]]),s.tr)}${inp('area','d'+n+':slip.next','В следующий раз я',s.next,'Уйду с балкона, как только достанут')}
  ${many?`<div class="note"><p>Это уже не первый раз. Значит, одному тяжело, и это частая история. Позови консультанта: ${link('https://www.quit-the-shit.net','Quit the Shit')} бесплатно и анонимно, на немецком.</p></div>`:''}
  <button class="btn wide" data-act="slip-save">Записать и продолжить</button>`;$('#slip').showModal()}

/* ---------- События ---------- */
const scope=b=>{const i=b.indexOf(':'),s=b.slice(0,i),p=b.slice(i+1);return s==='w'?[W,p,null]:s==='v'?[V,p,null]:s==='p'?[S.p,p,'p']:[day(+s.slice(1)),p,+s.slice(1)]};
document.addEventListener('input',e=>{
  const el=e.target,b=el.dataset&&el.dataset.b;if(!b)return;const[o,p,id]=scope(b);if(!o)return;
  const v=el.type==='range'?+el.value:el.value;
  if(el.type==='range'){el.classList.remove('un');el.style.setProperty('--v',v*10+'%');const n=el.parentElement.querySelector('b');if(n)n.textContent=v}
  put(o,p,v);if(id!==null)save(id);
  if(b==='w:want'){$('#wn').textContent=wantText(W);$('#wq').textContent=whyText(W)}});
/* касание незаполненной шкалы ровно по середине тоже считается ответом */
document.addEventListener('pointerup',e=>{if(e.target.matches&&e.target.matches('input.un'))e.target.dispatchEvent(new Event('input',{bubbles:true}))});
document.addEventListener('change',e=>{if(e.target.dataset&&e.target.dataset.b==='w:start')vWiz()});
document.addEventListener('click',e=>{
  const el=e.target.closest('button');if(!el||el.disabled)return;const x=el.dataset;
  if(x.tab){if(x.tab==='day'&&V.tab==='day'&&on())V.day=today();V.tab=x.tab;W=null;document.querySelectorAll('dialog[open]').forEach(d=>d.close());draw();scrollTo(0,0);return}
  if(x.day){V.day=+x.day;draw();scrollTo({top:0});return}
  if(x.chk!=null){const d=day(V.day),k='t.'+x.chk,v=!get(d,k);put(d,k,v);save(V.day);el.setAttribute('aria-checked',v);return}
  if(x.sl!=null){const d=day(V.day),k='slip.t.'+x.sl,v=!get(d,k);put(d,k,v);save(V.day);el.setAttribute('aria-checked',v);return}
  if(x.c){
    if(x.c==='w:trk'){if(x.v in W.tr)delete W.tr[x.v];else W.tr[x.v]=TR[x.v][2];vWiz();return}
    const[o,p,id]=scope(x.c);if(!o)return;
    if('m'in x){let a=[...(get(o,p)||[])];a=a.includes(x.v)?a.filter(i=>i!==x.v):[...a,x.v];if(x.c==='w:safe')a=x.v==='none'?a.filter(i=>i==='none'):a.filter(i=>i!=='none');put(o,p,a)}
    else put(o,p,get(o,p)===x.v&&x.c!=='w:start'?'':x.v);
    if(id!==null)save(id);
    if(x.c.startsWith('w:')){const y=scrollY;vWiz();scrollTo(0,y);return}
    if(x.c==='v:tr'){const y=scrollY;vSos();scrollTo(0,y);return}
    const cur=get(o,p);el.parentElement.querySelectorAll('.chip').forEach(c=>c.setAttribute('aria-pressed',Array.isArray(cur)?cur.includes(c.dataset.v):cur===c.dataset.v));return}
  if(x.copy!=null)return copy(x.copy);
  if(x.got){put(S.p,'got.'+x.got,Date.now());save('p');vProg();toast(get(S.p,'rw.'+x.got)?'Твоё: '+get(S.p,'rw.'+x.got):'Забрано. Потрать на себя с удовольствием');return}
  switch(x.act){
    case'wiz':acc.me?openWiz():openAuth('new');break;
    case'login':openAuth('in');break;
    case'who':if(!acc.me){openAuth('in');break}V.tab='file';W=null;draw();$('#mine').scrollIntoView();break;
    case'swap':openAuth(mode==='new'?'in':'new',$('#nick').value.trim());break;
    case'eye':{const i=$('#pass'),sh=i.type==='password';i.type=sh?'text':'password';el.setAttribute('aria-pressed',sh);el.textContent=sh?'Скрыть':'Показать';break}
    case'logout':(async()=>{el.disabled=true;await flush();try{await acc.logout()}catch(e){}forget('Готово. Записи ждут на сервере')})();break;
    case'ask-drop':$('#drop').showModal();break;
    case'drop':(async()=>{el.disabled=true;try{await acc.remove();$('#drop').close();forget('Ник и записи удалены')}catch(e){toast(WHAT[e.code]||WHAT.net)}el.disabled=false})();break;
    case'browse':V.browse=true;V.day=0;draw();scrollTo(0,0);break;
    case'back':if(W.step){W.step--;vWiz()}else{W=null;draw()}scrollTo(0,0);break;
    case'next':if(W.step<4){W.step++;vWiz();scrollTo(0,0)}else endWiz();break;
    case'ok':{const d=day(V.day);d.st=d.st==='ok'?'':'ok';save(V.day);el.setAttribute('aria-pressed',d.st==='ok');el.nextElementSibling.setAttribute('aria-pressed','false');$('#done').textContent=doneText(V.day);strip();const k=clean();if(d.st==='ok')toast([3,7,14,20].includes(k)?`${k} ${pl(k,['чистый','чистых','чистых'])} ${pl(k,DAYS)}. Награда ждёт в «Прогрессе»`:'День записан');break}
    case'slip':slip();break;
    case'slip-save':{const d=day(V.day);d.st='slip';d.slip=d.slip||{};save(V.day);$('#slip').close();draw();toast('Записано. Завтра продолжаем');break}
    case'breath':run('breath',false);break;
    case'pmr':run('pmr',false);break;
    case'sos':run('breath',true);break;
    case'run-close':stop(false);break;
    case'run-done':stop(true);break;
    case'wave-save':saveWave();break;
    case'again':V.a=+V.b;$('#after').close();run('breath',true);break;
    case'sum-ru':copy(summary(false));break;
    case'sum-de':copy(summary(true));break;
    case'ask-wipe':$('#sure').showModal();break;
    case'wipe':{const t=Date.now();Object.keys(S.d).forEach(k=>{X.del['d'+k]=1;delete X.q['d'+k]});S={p:{reset:t,at:t},d:{}};local();X.q.profile=1;flush();V={tab:'day',day:null,browse:false,a:7,tr:''};$('#sure').close();draw();scrollTo(0,0);toast('Стёрто');break}
    case'close':el.closest('dialog').close();if(!$('#v-day').hidden)draw();break}});
$('#auth-form').addEventListener('submit',e=>{e.preventDefault();enter()});
$('#run').addEventListener('cancel',e=>{e.preventDefault();stop(false)});
let last=ymd(now());
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(xt);flush();return}if(Date.now()-X.seen>20000)pull();if(ymd(now())!==last){last=ymd(now());if(on()&&!W){V.day=today();draw()}}});
const ro=new ResizeObserver(()=>{cort();chart()});ro.observe($('#main'));

/* ---------- Запуск ---------- */
draw();pull();
