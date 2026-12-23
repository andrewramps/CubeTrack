import { loadCubes } from '../services/cubeService.js';

let achievements = [];
let currentStats = null;
let activeStatus = 'all';
let activeCategory = 'all';
let activeEvent = 'all';
let filtersBound = false;
let achievementUserId = 'default';
let toastTimer = null;
let cubeRefreshBound = false;
const storageKey = suffix => `cubetrack:${achievementUserId}:achievements:${suffix}`;
const SECRET_IDS = new Set(['secret-midnight-club','secret-perfectly-timed','secret-event-hopper','secret-comeback','secret-five-hour-session']);

const WCA_EVENTS = [
 ['222','2×2×2 Cube'],['333','3×3×3 Cube'],['444','4×4×4 Cube'],['555','5×5×5 Cube'],['666','6×6×6 Cube'],['777','7×7×7 Cube'],
 ['333bf','3×3×3 Blindfolded'],['333fm','3×3×3 Fewest Moves'],['333oh','3×3×3 One-Handed'],['clock','Clock'],['minx','Megaminx'],['pyram','Pyraminx'],['skewb','Skewb'],['sq1','Square-1'],['444bf','4×4×4 Blindfolded'],['555bf','5×5×5 Blindfolded'],['333mbf','3×3×3 Multi-Blind']
];
const $ = id => document.getElementById(id);
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));
function readIds(key){try{return new Set(JSON.parse(localStorage.getItem(storageKey(key))||'[]'));}catch{return new Set();}}
function writeIds(key,values){try{localStorage.setItem(storageKey(key),JSON.stringify([...values]));}catch(error){console.warn('Achievement storage unavailable:',error);}}
function localDay(value){const date=new Date(value);if(!Number.isFinite(date.getTime()))return null;return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
function dayOrdinal(day){const [y,m,d]=day.split('-').map(Number);return Math.floor(Date.UTC(y,m-1,d)/86400000);}
function getSolveDate(solve){return solve.solved_at || solve.created_at || null;}
function getStreakStats(solves){
 const days=[...new Set(solves.map(s=>localDay(getSolveDate(s))).filter(Boolean))].sort();
 const today=localDay(new Date());const todayOrdinal=dayOrdinal(today);const last=days.length?dayOrdinal(days.at(-1)):null;
 let current=0;if(last!==null && todayOrdinal-last<=1){let expected=last;for(let i=days.length-1;i>=0;i--){const ord=dayOrdinal(days[i]);if(ord===expected){current++;expected--;}else if(ord<expected)break;}}
 let longest=0,run=0,previous=null;for(const day of days){const ord=dayOrdinal(day);run=previous!==null&&ord===previous+1?run+1:1;longest=Math.max(longest,run);previous=ord;}
 const todayCount=solves.filter(s=>localDay(getSolveDate(s))===today).length;
 return {days,current,longest,todayCount,dayCount:days.length,lastDay:days.at(-1)||null};
}
function add(list,id,title,description,category,metric,target,xp=50,options={}){list.push({id,title,description,category,event:options.event||'all',metric,target,xp,rarity:options.rarity||rarityFor(xp),secret:Boolean(options.secret),progress:0,unlocked:false});}
function rarityFor(xp){return xp>=1000?'Mythic':xp>=500?'Legendary':xp>=200?'Epic':xp>=75?'Rare':'Common';}
function buildCatalogue(eventMap){
 const list=[];const events=WCA_EVENTS.map(([code,name])=>({code,name:eventMap.get(code)?.name||name}));
 eventMap.forEach((e,code)=>{if(!events.some(x=>x.code===code))events.push({code,name:e.name||code});});
 const eventCounts=[1,10,25,50,100,250,500,1000,2500,5000,10000,25000,50000,100000,250000,500000,1000000];
 events.forEach(e=>eventCounts.forEach((n,i)=>add(list,`${e.code}-solves-${n}`,`${e.name}: ${n.toLocaleString()} solves`,`Complete ${n.toLocaleString()} solves in ${e.name}.`,'events','eventSolveCount',n,[15,15,20,25,35,50,75,100,150,200,300,400,600,800,1200,1600,2500][i],{event:e.code,rarity:rarityFor([15,15,20,25,35,50,75,100,150,200,300,400,600,800,1200,1600,2500][i])})));
 const singles={222:[10,8,6,5,4,3,2,1],333:[60,45,30,25,22,20,18,16,15,14,13,12,11,10,9,8,7,6,5],444:[240,180,150,120,100,90,80,70,60,50,45,40,35,30],555:[360,300,240,210,180,150,120,100,90,80,70,60],666:[600,480,420,360,300,270,240,210,180,150],777:[900,720,600,540,480,420,360,300,240,210],'333oh':[120,90,75,60,50,45,40,35,30,25,20,15],clock:[90,60,45,30,25,20,15,12,10,8],minx:[600,480,360,300,240,210,180,150,120,100,90,80,70,60],pyram:[60,45,30,25,20,15,12,10,8,6,5],skewb:[90,60,45,35,30,25,20,15,12,10,8],sq1:[180,150,120,90,75,60,50,45,40,35,30,25,20],'333bf':[300,240,180,150,120,100,90,75,60,45,30],'444bf':[900,720,600,480,360,300,240,180,120],'555bf':[1800,1500,1200,900,720,600,480,360,300]};
 const eventNames=new Map(events.map(e=>[e.code,e.name]));
 Object.entries(singles).forEach(([code,targets])=>targets.forEach(sec=>add(list,`${code}-single-${sec}`,`${eventNames.get(code)||code} Sub-${sec}s`,`Set a ${eventNames.get(code)||code} single under ${sec} seconds.`,'speed','single',sec*1000,sec<=10?250:sec<=30?150:75,{event:code,rarity:sec<=10?'Legendary':'Rare'})));
 const avgTargets={222:[10,8,6,5,4,3],333:[30,25,22,20,18,16,15,14,13,12,11,10,9,8,7,6,5],444:[180,150,120,100,90,80,70,60,50],555:[300,240,210,180,150,120,100,90,80,70,60]};
 Object.entries(avgTargets).forEach(([code,targets])=>['ao5','ao12'].forEach(metric=>targets.forEach(sec=>add(list,`${code}-${metric}-${sec}`,`${eventNames.get(code)} ${metric.toUpperCase()} Sub-${sec}s`,`Achieve a ${metric.toUpperCase()} under ${sec} seconds in ${eventNames.get(code)}.`,'consistency',metric,sec*1000,sec<=10?300:125,{event:code,rarity:sec<=10?'Epic':'Rare'}))));
 [1,10,25,50,100,250,500,1000,2500,5000,10000,25000,50000,100000,250000,500000,1000000,2000000].forEach((n,i)=>add(list,`total-solves-${n}`,`${n.toLocaleString()} Total Solves`, `Record ${n.toLocaleString()} solves across every event.`,'overall','totalSolves',n,[10,15,20,25,30,40,50,75,100,150,200,300,450,650,900,1200,2000,3000][i]));
 [1,5,10,25,50,100,250,500,1000,2500,5000,10000].forEach((n,i)=>add(list,`practice-hours-${n}`,`${n.toLocaleString()} Hours Practised`,`Accumulate ${n.toLocaleString()} hours of recorded solving time.`,'practice','practiceHours',n,[20,30,40,75,100,200,350,600,1000,1800,3000,5000][i]));
 [3,7,14,30,60,100,180,365,500,750,1000,1500,2000,2500].forEach((n,i)=>add(list,`streak-${n}`,`${n.toLocaleString()} Day Streak`,`Solve at least once on ${n.toLocaleString()} consecutive calendar days.`,'practice','streakCurrent',n,[25,40,60,100,150,250,400,750,1000,1500,2000,3000,4000,5000][i]));
 [1,2,5,10,15,25,50,75,100,150,250,500].forEach((n,i)=>add(list,`cube-count-${n}`,n===1?'First Cube':`${n} Cubes Owned`,`Own ${n} cubes in your My Cubes collection.`,'collection','cubeCount',n,[15,20,40,100,150,250,500,750,1000,1500,2500,5000][i]));
 [25,50,100,250,500,750,1000,1500,2500,5000,7500,10000].forEach((n,i)=>add(list,`spend-${n}`,`£${n.toLocaleString('en-GB')} Collector`,`Record £${n.toLocaleString('en-GB')} or more in cube purchase prices.`,'spending','spendTotal',n,[20,30,50,100,200,300,500,750,1000,2000,3000,5000][i]));
 [1,3,5,10,15,17].forEach((n,i)=>add(list,`event-explorer-${n}`,`${n} Event${n===1?'':'s'} Explored`,`Record solves in ${n} different WCA events.`,'special','eventCount',n,[20,50,100,200,350,750][i]));
 [1,7,30,90,180,365,730,1000].forEach((n,i)=>add(list,`active-days-${n}`,`${n.toLocaleString()} Days of Cubing`,`Record solves on ${n.toLocaleString()} different calendar days.`,'practice','activeDays',n,[20,40,75,150,250,500,900,1500][i]));
 [50,100,250,500,1000].forEach((n,i)=>add(list,`daily-marathon-${n}`,`${n} Solve Day`,`Record at least ${n} solves on one calendar day.`,'challenges','maxSolvesInDay',n,[50,100,200,400,750][i]));
 [2,3,5,7,10].forEach((n,i)=>add(list,`variety-day-${n}`,`Event Sampler ${n}`,`Solve ${n} different events on a single day.`,'challenges','maxEventsInDay',n,[50,100,200,350,600][i]));
 const specials=[
  ['pb-comeback-30','The Comeback','Set a new personal best after at least 30 days without improving it.','pbComeback30',1,300],
  ['pb-comeback-90','The Long Road Back','Set a new personal best after at least 90 days without improving it.','pbComeback90',1,750],
  ['perfect-week','Perfect Week','Record at least one solve on all seven days of a calendar week.','perfectWeeks',1,150],
  ['perfect-month','Perfect Month','Record at least one solve every day in a calendar month.','perfectMonths',1,500],
  ['early-bird','Early Bird','Record a solve before 05:00 local time.','earlyBirdSolves',1,50],
  ['night-owl','Night Owl','Record a solve between 00:00 and 04:00 local time.','nightOwlSolves',1,50],
  ['midnight-club','Midnight Club','Record solves on 10 different nights between midnight and 04:00.','midnightDays',10,250],
  ['five-hour-session','The Endurance Test','Record at least five hours of solves in one calendar day.','maxPracticeHoursDay',5,500],
  ['one-year-cuber','A Year of Cubing','Maintain a 365-day solving streak.','streakLongest',365,750],
  ['two-year-cuber','Two Years, No Excuses','Maintain a 730-day solving streak.','streakLongest',730,1500],
  ['historian','The Historian','Record solves on 1,000 different calendar days.','activeDays',1000,1500],
  ['millionaire','The Million Club','Record one million solves across all events.','totalSolves',1000000,2000],
  ['secret-midnight-club','???','A secret achievement.','midnightDays',30,5000],
  ['secret-perfectly-timed','???','A secret achievement.','perfectWeeks',12,5000],
  ['secret-event-hopper','???','A secret achievement.','maxEventsInDay',10,5000],
  ['secret-comeback','???','A secret achievement.','pbComeback90',3,5000],
  ['secret-five-hour-session','???','A secret achievement.','maxPracticeHoursDay',8,5000]
 ];
 specials.forEach(([id,title,description,metric,target,xp])=>add(list,id,title,description,SECRET_IDS.has(id)?'hidden':'challenges',metric,target,xp,{secret:SECRET_IDS.has(id),rarity:xp>=1000?'Mythic':xp>=500?'Legendary':'Epic'}));
 return [...new Map(list.map(a=>[a.id,a])).values()];
}
function actualTime(s){const n=Number(s.time_ms);return Number.isFinite(n)&&n>=0?n:null;}
function adjustedTime(s){const n=actualTime(s);return n===null||s.penalty==='DNF'?null:n+(s.penalty==='+2'?2000:0);}
function calculateStats(solves,cubes=[]){
 const eventGroups=new Map();const dayCounts=new Map();const dayEvents=new Map();const dayTimes=new Map();const validChronological=[...solves].sort((a,b)=>new Date(getSolveDate(a)||0)-new Date(getSolveDate(b)||0));
 let practiceMilliseconds=0,earlyBirdSolves=0,nightOwlSolves=0;const midnightDays=new Set();
 for(const solve of solves){const code=solve.events?.code;if(code){if(!eventGroups.has(code))eventGroups.set(code,[]);eventGroups.get(code).push(solve);}const date=getSolveDate(solve);const day=localDay(date);if(day){dayCounts.set(day,(dayCounts.get(day)||0)+1);if(code){if(!dayEvents.has(day))dayEvents.set(day,new Set());dayEvents.get(day).add(code);}const time=new Date(date);const hour=time.getHours();if(hour<5)earlyBirdSolves++;if(hour>=0&&hour<4){nightOwlSolves++;midnightDays.add(day);}const ms=actualTime(solve)||0;dayTimes.set(day,(dayTimes.get(day)||0)+ms);practiceMilliseconds+=ms;}}
 const eventStats=new Map();eventGroups.forEach((group,code)=>{const times=group.map(adjustedTime).filter(Number.isFinite);const avg=size=>{if(group.length<size)return null;let best=null;for(let i=0;i<=group.length-size;i++){const window=group.slice(i,i+size).map(adjustedTime);if(window.some(x=>!Number.isFinite(x)))continue;window.sort((a,b)=>a-b);const trim=size>=100?Math.floor(size*.05):1;const kept=window.slice(trim,size-trim);const value=kept.reduce((s,x)=>s+x,0)/kept.length;if(best===null||value<best)best=value;}return best;};eventStats.set(code,{solveCount:group.length,single:times.length?Math.min(...times):null,ao5:avg(5),ao12:avg(12),ao100:avg(100),ao1000:avg(1000)});});
 const streak=getStreakStats(solves);const sortedDays=[...dayCounts.keys()].sort();let perfectWeeks=0;const weekMap=new Map();for(const day of sortedDays){const d=new Date(`${day}T12:00:00`);const monday=new Date(d);monday.setDate(d.getDate()-((d.getDay()+6)%7));const key=localDay(monday);if(!weekMap.has(key))weekMap.set(key,new Set());weekMap.get(key).add(d.getDay());}for(const set of weekMap.values())if(set.size===7)perfectWeeks++;
 let perfectMonths=0;const monthMap=new Map();for(const day of sortedDays){const key=day.slice(0,7);if(!monthMap.has(key))monthMap.set(key,new Set());monthMap.get(key).add(Number(day.slice(8,10)));}for(const [month,days] of monthMap){const [y,m]=month.split('-').map(Number);if(days.size===new Date(y,m,0).getDate())perfectMonths++;}
 let pbComeback30=0,pbComeback90=0;for(const [code,group] of eventGroups){let pb=Infinity,lastImprovement=null;for(const solve of group.sort((a,b)=>new Date(getSolveDate(a)||0)-new Date(getSolveDate(b)||0))){const t=adjustedTime(solve);if(!Number.isFinite(t))continue;const day=dayOrdinal(localDay(getSolveDate(solve)));if(t<pb){if(lastImprovement!==null){const gap=day-lastImprovement;if(gap>=30)pbComeback30++;if(gap>=90)pbComeback90++;}pb=t;lastImprovement=day;}}}
 const cubePrices=cubes.map(c=>Number(c.purchase_price)).filter(Number.isFinite);const spendTotal=cubePrices.reduce((s,n)=>s+n,0);const maxDay=[...dayCounts.values()].reduce((m,n)=>Math.max(m,n),0);const maxEventsInDay=[...dayEvents.values()].reduce((m,s)=>Math.max(m,s.size),0);const maxPracticeHoursDay=[...dayTimes.values()].reduce((m,n)=>Math.max(m,n),0)/3600000;
 return {totalSolves:solves.length,practiceMilliseconds,practiceHours:practiceMilliseconds/3600000,eventCount:eventGroups.size,eventStats,streakCurrent:streak.current,streakLongest:streak.longest,activeDays:streak.dayCount,cubeCount:cubes.length,spendTotal,earlyBirdSolves,nightOwlSolves,midnightDays:midnightDays.size,maxSolvesInDay:maxDay,maxEventsInDay,maxPracticeHoursDay,perfectWeeks,perfectMonths,pbComeback30,pbComeback90};
}
function updateProgress(stats){for(const a of achievements){let value=0;if(a.metric==='eventSolveCount')value=stats.eventStats.get(a.event)?.solveCount||0;else if(a.metric==='single'||a.metric.startsWith('ao'))value=stats.eventStats.get(a.event)?.[a.metric]??0;else value=stats[a.metric]??0;a.progress=value;if(a.metric==='single'||a.metric.startsWith('ao'))a.unlocked=Number.isFinite(value)&&value>0&&value<a.target;else a.unlocked=value>=a.target;}}
function calculateXP(stats){const practiceXP=stats.practiceMilliseconds/60000;const achievementXP=achievements.filter(a=>a.unlocked).reduce((s,a)=>s+a.xp,0);return {practiceXP,achievementXP,totalXP:practiceXP+achievementXP};}
function getLevel(totalXP){const level=Math.floor(totalXP/100)+1;const currentLevelXP=totalXP%100;const ranks=[{min:51,rank:'Legendary Cuber',icon:'👑'},{min:41,rank:'Elite Cuber',icon:'💎'},{min:31,rank:'Master Cuber',icon:'🏆'},{min:21,rank:'Expert Cuber',icon:'⭐'},{min:11,rank:'Advanced Cuber',icon:'🔥'},{min:6,rank:'Developing Cuber',icon:'⚡'}];const found=ranks.find(r=>level>=r.min);return {level,rank:found?.rank||'Beginner Cuber',icon:found?.icon||'🌱',currentLevelXP};}
function percentage(a){if(a.metric==='single'||a.metric.startsWith('ao'))return Number.isFinite(a.progress)&&a.progress>0?Math.min(100,a.target/a.progress*100):0;return Math.min(100,(a.progress/Math.max(1,a.target))*100);}
function showToast(item,total=1){const toast=$('achievement-unlock-toast');if(!toast)return;$('achievement-toast-title').textContent=total>1?`${item.title} + ${total-1} more`:item.title;$('achievement-toast-xp').textContent=`+${item.xp} XP earned`;toast.hidden=false;toast.classList.remove('is-visible');requestAnimationFrame(()=>toast.classList.add('is-visible'));clearTimeout(toastTimer);toastTimer=setTimeout(()=>{toast.classList.remove('is-visible');setTimeout(()=>toast.hidden=true,250);},6500);}
function setupQuickPanel(){const button=$('achievement-quick-button'),panel=$('achievement-quick-panel');if(!button||button.dataset.bound==='true')return;button.dataset.bound='true';const close=()=>{panel.hidden=true;button.setAttribute('aria-expanded','false');};button.addEventListener('click',()=>{const opening=panel.hidden;panel.hidden=!opening;button.setAttribute('aria-expanded',String(opening));if(opening){writeIds('unseen',new Set());$('achievement-notification-dot').hidden=true;}});$('achievement-quick-close')?.addEventListener('click',close);$('achievement-toast-close')?.addEventListener('click',()=>{const t=$('achievement-unlock-toast');t.hidden=true;t.classList.remove('is-visible');clearTimeout(toastTimer);});$('achievement-view-all')?.addEventListener('click',()=>{close();document.querySelector('[data-page="achievements"]')?.click();});document.addEventListener('click',e=>{if(!panel.hidden&&!panel.contains(e.target)&&!button.contains(e.target))close();});document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});}
function renderQuickPanel(){const pinnedBox=$('achievement-pinned-list'),nearBox=$('achievement-near-list');if(!pinnedBox||!nearBox)return;const pinnedIds=readIds('pinned');const pinned=achievements.filter(a=>pinnedIds.has(a.id));const near=achievements.filter(a=>!a.unlocked&&!a.secret&&a.progress>0).sort((a,b)=>percentage(b)-percentage(a)).slice(0,4);const row=(a)=>{const el=document.createElement('div');el.className='achievement-quick-item';el.innerHTML=`<div class="achievement-quick-item-details"><strong>${escapeHTML(a.title)}</strong><span>${Math.floor(percentage(a))}% complete · ${a.xp} XP</span></div><div class="achievement-quick-track"><span style="width:${percentage(a)}%"></span></div>`;return el;};pinnedBox.replaceChildren();if(!pinned.length)pinnedBox.innerHTML='<p class="achievement-quick-empty">Pin achievements from the collection to keep them here.</p>';else pinned.forEach(a=>pinnedBox.append(row(a)));nearBox.replaceChildren();if(!near.length)nearBox.innerHTML='<p class="achievement-quick-empty">Your next milestones will appear here as you make progress.</p>';else near.forEach(a=>nearBox.append(row(a)));$('achievement-notification-dot').hidden=readIds('unseen').size===0;}
function setText(id, value) { const element = $(id); if (element) element.textContent = value; }
function setWidth(id, value) { const element = $(id); if (element) element.style.width = `${value}%`; }
function renderSummary(stats, xp) {
 const level = getLevel(xp.totalXP);
 const unlocked = achievements.filter(a => a.unlocked).length;
 setText('achievement-level', `Level ${level.level}`);
 setText('achievement-rank', level.rank);
 setText('achievement-level-icon', level.icon);
 setText('achievement-current-xp', `${Math.floor(level.currentLevelXP)} XP`);
 setText('achievement-next-level-xp', `${Math.ceil(100-level.currentLevelXP)} XP to next level`);
 setText('achievement-total-xp', `${Math.floor(xp.totalXP).toLocaleString()} XP`);
 setWidth('achievement-xp-progress', level.currentLevelXP);
 setText('achievement-unlocked-count', unlocked.toLocaleString());
 setText('achievement-total-count', achievements.length.toLocaleString());
 setText('achievement-completion', `${achievements.length ? Math.round(unlocked/achievements.length*100) : 0}%`);
 setText('achievement-practice-xp', Math.floor(xp.practiceXP).toLocaleString());
 setText('achievement-library-count', `${achievements.length.toLocaleString()} challenges`);
 const feature = achievements.find(a => a.id === 'total-solves-1000000');
 if (feature) {
  setText('achievement-feature-title', feature.title);
  setText('achievement-feature-description', feature.description);
  setText('achievement-feature-progress-label', `${Math.floor(feature.progress).toLocaleString()} / ${feature.target.toLocaleString()}`);
  setText('achievement-feature-percent', `${Math.floor(percentage(feature))}%`);
  setWidth('achievement-feature-progress', percentage(feature));
 }
}
function cardMarkup(a){const hidden=a.secret&&!a.unlocked;const title=hidden?'???':a.title;const description=hidden?'A hidden achievement. Discover its secret requirement.':a.description;const pct=hidden?0:percentage(a);const pins=readIds('pinned');return `<article class="achievement-card ${a.unlocked?'is-unlocked':''} ${hidden?'is-secret':''}"><div class="achievement-card-top"><span class="achievement-card-symbol">${a.unlocked?'🏆':hidden?'◈':'🔒'}</span><span class="achievement-rarity rarity-${a.rarity.toLowerCase()}">${a.rarity}</span></div><h4>${escapeHTML(title)}</h4><p>${escapeHTML(description)}</p><div class="achievement-card-progress"><div><span>${hidden?'Hidden':a.unlocked?'Unlocked':`${Math.floor(pct)}% complete`}</span><span>${hidden?'':`${a.xp} XP`}</span></div><div class="achievement-progress-track"><span style="width:${a.unlocked?100:pct}%"></span></div></div>${!hidden?`<button class="achievement-pin-button" type="button" data-achievement-pin="${a.id}">${pins.has(a.id)?'★ Pinned':'☆ Pin achievement'}</button>`:''}</article>`;}
function renderCards(){const grid=$('achievement-grid'),recent=$('recent-achievements');if(!grid||!recent)return;let filtered=[...achievements];if(activeStatus==='unlocked')filtered=filtered.filter(a=>a.unlocked);else if(activeStatus==='locked')filtered=filtered.filter(a=>!a.unlocked);else if(activeStatus==='in-progress')filtered=filtered.filter(a=>!a.unlocked&&a.progress>0);if(activeCategory!=='all')filtered=filtered.filter(a=>a.category===activeCategory);if(activeEvent!=='all')filtered=filtered.filter(a=>a.event===activeEvent);const query=$('achievement-search')?.value.trim().toLowerCase()||'';if(query)filtered=filtered.filter(a=>`${a.title} ${a.description} ${a.category}`.toLowerCase().includes(query)|| (a.secret&&!a.unlocked&&'hidden secret'.includes(query)));const sort=$('achievement-sort')?.value;if(sort==='progress')filtered.sort((a,b)=>percentage(b)-percentage(a));else if(sort==='xp-high')filtered.sort((a,b)=>b.xp-a.xp);else if(sort==='xp-low')filtered.sort((a,b)=>a.xp-b.xp);else if(sort==='name')filtered.sort((a,b)=>a.title.localeCompare(b.title));else if(sort==='difficulty')filtered.sort((a,b)=>b.xp-a.xp);grid.innerHTML=filtered.map(cardMarkup).join('')||'<p class="achievement-empty-state">No achievements match those filters.</p>';grid.querySelectorAll('[data-achievement-pin]').forEach(button=>button.addEventListener('click',()=>{const ids=readIds('pinned'),id=button.dataset.achievementPin;ids.has(id)?ids.delete(id):ids.add(id);writeIds('pinned',ids);renderCards();renderQuickPanel();}));const recentUnlocked=achievements.filter(a=>a.unlocked&&!a.secret).slice(-3).reverse();recent.innerHTML=recentUnlocked.map(a=>`<article class="achievement-recent-card"><span>🏆</span><div><strong>${escapeHTML(a.title)}</strong><small>+${a.xp} XP · ${escapeHTML(a.rarity)}</small></div></article>`).join('')||'<p class="achievement-empty-state">Your first unlock is waiting.</p>';}
function setupFilters(){if(filtersBound)return;filtersBound=true;document.querySelectorAll('.achievement-filter').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.achievement-filter').forEach(x=>x.classList.remove('active'));b.classList.add('active');activeStatus=b.dataset.status;renderCards();}));document.querySelectorAll('.achievement-category').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.achievement-category').forEach(x=>x.classList.remove('active'));b.classList.add('active');activeCategory=b.dataset.category;renderCards();}));$('achievement-event')?.addEventListener('change',e=>{activeEvent=e.target.value;renderCards();});$('achievement-search')?.addEventListener('input',renderCards);$('achievement-sort')?.addEventListener('change',renderCards);document.querySelectorAll('[data-status-shortcut]').forEach(b=>b.addEventListener('click',()=>{const target=b.dataset.statusShortcut;document.querySelector(`.achievement-filter[data-status="${target}"]`)?.click();}));}
function populateEvents(events){const select=$('achievement-event');if(!select)return;select.innerHTML='<option value="all">All events</option>'+events.map(e=>`<option value="${escapeHTML(e.code)}">${escapeHTML(e.name)}</option>`).join('');}
function renderAll(){updateProgress(currentStats);const xp=calculateXP(currentStats);renderSummary(currentStats,xp);renderCards();renderQuickPanel();}
async function refreshCubeStats(){try{const cubes=await loadCubes(achievementUserId);currentStats=calculateStats(window.__cubeTrackSolves||[],cubes);renderAll();}catch(error){console.warn('Could not refresh collection achievements:',error);}}
export function setupAchievements(solves,userId='default'){
 achievementUserId=userId||'default';window.__cubeTrackSolves=solves;setupQuickPanel();const eventMap=new Map();solves.forEach(s=>{if(s.events?.code)eventMap.set(s.events.code,{code:s.events.code,name:s.events.name||s.events.code});});const events=WCA_EVENTS.map(([code,name])=>({code,name:eventMap.get(code)?.name||name}));eventMap.forEach((e,code)=>{if(!events.some(x=>x.code===code))events.push(e);});events.sort((a,b)=>a.code.localeCompare(b.code));populateEvents(events);currentStats=calculateStats(solves,[]);achievements=buildCatalogue(eventMap);updateProgress(currentStats);const previous=readIds('unlocked');const firstRun=localStorage.getItem(storageKey('unlocked'))===null;const nowUnlocked=new Set(achievements.filter(a=>a.unlocked).map(a=>a.id));const newly=firstRun?[]:achievements.filter(a=>a.unlocked&&!previous.has(a.id));writeIds('unlocked',nowUnlocked);if(newly.length){const unseen=readIds('unseen');newly.forEach(a=>unseen.add(a.id));writeIds('unseen',unseen);showToast(newly[0],newly.length);}const xp=calculateXP(currentStats);renderSummary(currentStats,xp);setupFilters();renderCards();renderQuickPanel();if(!cubeRefreshBound){window.addEventListener('cubetrack-cubes-updated',refreshCubeStats);cubeRefreshBound=true;}refreshCubeStats();console.log('Achievements initialised:',{solves:solves.length,unlocked:nowUnlocked.size,total:achievements.length});
}


// Read the user's pinned achievements for the Cubing Profile.
export function getPinnedAchievements(userId = achievementUserId) {
    const key = `cubetrack:${userId || 'default'}:achievements:pinned`;
    let ids = [];
    try { ids = JSON.parse(localStorage.getItem(key) || '[]'); } catch { ids = []; }
    const idSet = new Set(ids);
    return achievements.filter(item => idSet.has(item.id) && !item.secret)
        .slice(0, 3)
        .map(({ id, title, description, rarity, unlocked, xp }) => ({ id, title, description, rarity, unlocked, xp }));
}
