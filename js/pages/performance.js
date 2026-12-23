import Chart from 'chart.js/auto';
import { adjustedTime } from '../services/statisticsService.js';

const $ = id => document.getElementById(id);
const WCA = new Set(['222','333','444','555','666','777','333oh','333bf','444bf','555bf','333mbf','333fm','clock','minx','pyram','skewb','sq1']);
let sourceSolves = [];
let filteredSolves = [];
let dateFilteredSolves = [];
let eventNames = new Map();
let weekOffset = 0;
let monthOffset = 0;
let charts = {};
let bound = false;
const PAGE_SIZE = 6;

function dateOf(s) { const value = s.solved_at || s.created_at; if (!value) return null; const d = new Date(value); return Number.isNaN(d.getTime()) ? null : d; }
function valid(s) { const value = adjustedTime(s); return Number.isFinite(value) ? value : null; }
function fmt(ms) { if (!Number.isFinite(ms)) return '—'; const sec = ms / 1000; return sec >= 60 ? `${Math.floor(sec/60)}:${(sec%60).toFixed(2).padStart(5,'0')}` : `${sec.toFixed(2)}s`; }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function eventCode(s) { return s.events?.code || 'unknown'; }
function eventName(s) { return s.events?.name || eventNames.get(eventCode(s)) || eventCode(s); }
function average(solves,n) {
  if (solves.length < n) return null;
  let best = null;
  for (let i=0;i<=solves.length-n;i++) {
    const vals=solves.slice(i,i+n).map(valid).sort((a,b)=>(a??Infinity)-(b??Infinity));
    const trim=n===100?5:1; const middle=vals.slice(trim,vals.length-trim);
    if (middle.some(v=>v===null)) continue;
    const mean=middle.reduce((a,b)=>a+b,0)/middle.length;
    if (best===null || mean<best) best=mean;
  }
  return best;
}
function stats(solves) {
  const times=solves.map(valid).filter(v=>v!==null);
  const mean=times.length?times.reduce((a,b)=>a+b,0)/times.length:null;
  const variance=mean===null?null:times.reduce((a,b)=>a+(b-mean)**2,0)/times.length;
  return {count:solves.length,valid:times.length,mean,deviation:variance===null?null:Math.sqrt(variance),best:times.length?Math.min(...times):null,ao5:average(solves,5),dnf:solves.filter(s=>s.penalty==='DNF').length,totalMs:times.reduce((a,b)=>a+b,0)};
}
function periodKey(date,type) { if(type==='month') return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}`; const d=new Date(date); const day=(d.getDay()+6)%7; d.setDate(d.getDate()-day); d.setHours(0,0,0,0); return d.toISOString().slice(0,10); }
function periodLabel(key,type) { const d=type==='month'?new Date(`${key}-01T12:00:00`):new Date(`${key}T12:00:00`); if(type==='month')return d.toLocaleDateString('en-GB',{month:'short',year:'numeric'}); const end=new Date(d);end.setDate(end.getDate()+6);return `${d.toLocaleDateString('en-GB',{day:'numeric',month:'short'})} – ${end.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}`; }
function periods(solves,type) {
  const map=new Map();
  solves.forEach(s=>{const d=dateOf(s);if(!d)return;const key=periodKey(d,type);if(!map.has(key))map.set(key,[]);map.get(key).push(s);});
  return [...map.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([key,list])=>({key,label:periodLabel(key,type),solves:list,stats:stats(list)}));
}
function bestAo5InPeriod(solves) { return average(solves,5); }
function destroy(name) { if(charts[name]){charts[name].destroy();delete charts[name];} }
function chartOptions(yTitle='Seconds') { return {responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:'#aeb3c9',usePointStyle:true,boxWidth:8}},tooltip:{backgroundColor:'#191d30',titleColor:'#fff',bodyColor:'#d9d8e8',borderColor:'#39345e',borderWidth:1}},scales:{x:{ticks:{color:'#9298b2',maxRotation:0},grid:{color:'rgba(140,145,180,.10)'}},y:{ticks:{color:'#9298b2'},grid:{color:'rgba(140,145,180,.10)'},title:{display:true,text:yTitle,color:'#9298b2'}}}}; }
function drawLine(solves) {
  destroy('progress'); const grouped=periods(solves,'month'); const metric=$('performance-metric').value; const values=grouped.map(p=>metricValue(p.solves,metric));
  $('performance-progression-empty').hidden=values.filter(v=>v!==null).length>0;
  if(!values.some(v=>v!==null))return;
  charts.progress=new Chart($('performance-progression-chart'),{type:'line',data:{labels:grouped.map(p=>p.label),datasets:[{label:metricLabel(metric),data:values.map(v=>v===null?null:v/1000),borderColor:'#a879ff',backgroundColor:'rgba(147,100,255,.16)',fill:true,tension:.28,pointRadius:2,spanGaps:false}]},options:chartOptions('Seconds')});
}
function metricValue(solves,metric) { if(metric==='mean')return stats(solves).mean; return average(solves,Number(metric.slice(2))); }
function metricLabel(m) { return m==='mean'?'Mean time':m.toUpperCase(); }
function drawDistribution(solves) {
  destroy('distribution');const vals=solves.map(valid).filter(v=>v!==null).map(v=>v/1000);const deviation=stats(solves).deviation;
  $('performance-deviation').textContent=`σ ${deviation===null?'—':(deviation/1000).toFixed(2)+'s'}`;
  $('performance-distribution-empty').hidden=vals.length>0;if(!vals.length)return;
  const min=Math.floor(Math.min(...vals));const max=Math.ceil(Math.max(...vals));const step=max-min>30?5:1;const labels=[];const counts=[];
  for(let start=min;start<=max;start+=step){labels.push(`${start}–${start+step}s`);counts.push(vals.filter(v=>v>=start&&v<start+step).length);}
  charts.distribution=new Chart($('performance-distribution-chart'),{type:'bar',data:{labels,datasets:[{label:'Solves',data:counts,backgroundColor:'rgba(160,105,255,.82)',borderRadius:4}]},options:{...chartOptions('Solves'),plugins:{...chartOptions().plugins,legend:{display:false}}}});
}
function drawPeriodChart(name,list) {
  destroy(name);const labels=list.map(p=>p.label);const mean=list.map(p=>p.stats.mean===null?null:p.stats.mean/1000);const counts=list.map(p=>p.stats.count);
  charts[name]=new Chart($(name==='week'?'performance-week-chart':'performance-month-chart'),{data:{labels,datasets:[{type:'line',label:'Mean time',data:mean,borderColor:'#b987ff',backgroundColor:'#b987ff',yAxisID:'y',tension:.25,pointRadius:2},{type:'bar',label:'Solves',data:counts,backgroundColor:'rgba(142,91,235,.55)',borderRadius:3,yAxisID:'y1'}]},options:{...chartOptions(),scales:{...chartOptions().scales,y:{...chartOptions().scales.y,title:{display:true,text:'Seconds',color:'#9298b2'}},y1:{position:'right',grid:{drawOnChartArea:false},ticks:{color:'#9298b2'},title:{display:true,text:'Solves',color:'#9298b2'}}}}});
}
function renderHistory(type) {
  const all=periods(filteredSolves,type);const offset=type==='week'?weekOffset:monthOffset;const end=Math.max(0,all.length-offset);const start=Math.max(0,end-PAGE_SIZE);const page=all.slice(start,end);const older=$(`performance-${type}-older`),newer=$(`performance-${type}-newer`);
  $(`performance-${type}-page-label`).textContent=page.length?`${page[0].label} – ${page[page.length-1].label}`:'No history';older.disabled=start===0;newer.disabled=offset===0;
  const tbody=$(`performance-${type}-table`);$(`performance-${type}-empty`).hidden=page.length>0;
  tbody.innerHTML=page.slice().reverse().map((p,i)=>{const previous=all[start+page.length-1-i-1];const delta=previous?.stats.mean!==null&&previous?.stats.mean!==undefined&&p.stats.mean!==null?p.stats.mean-previous.stats.mean:null;const deltaText=delta===null?'—':`${delta>0?'+':''}${(delta/1000).toFixed(2)}s`;const cls=delta===null?'':delta<0?'good':delta>0?'bad':'';return `<tr><td>${esc(p.label)}</td><td>${p.stats.count.toLocaleString()}</td><td>${fmt(p.stats.mean)}</td><td>${fmt(bestAo5InPeriod(p.solves))}</td><td class="${cls}">${deltaText}</td></tr>`;}).join('');
  drawPeriodChart(type,page);
}
function renderEventTable(eventSolves) {
  const map=new Map();eventSolves.forEach(s=>{const code=eventCode(s);if(!map.has(code))map.set(code,[]);map.get(code).push(s);});const rows=[...map.entries()].map(([code,list])=>({code,name:eventName(list[0]),...stats(list)})).sort((a,b)=>a.name.localeCompare(b.name));
  $('performance-event-empty').hidden=rows.length>0;$('performance-event-table').innerHTML=rows.map(r=>`<tr><td>${esc(r.name)}</td><td>${r.count.toLocaleString()}</td><td>${fmt(r.mean)}</td><td>${fmt(average(eventSolves.filter(s=>eventCode(s)===r.code),5))}</td><td>${fmt(r.best)}</td></tr>`).join('');
}
function dateRangeFilter(solves) {
  const range=$('performance-range').value;let from=null,to=null;const now=new Date();
  if(range==='custom'){from=$('performance-from').value?new Date(`${$('performance-from').value}T00:00:00`):null;to=$('performance-to').value?new Date(`${$('performance-to').value}T23:59:59`):null;}
  else if(range!=='all'){to=now;from=new Date(now);from.setDate(from.getDate()-Number(range));}
  return solves.filter(s=>{const d=dateOf(s);if(!d)return range==='all';return (!from||d>=from)&&(!to||d<=to);});
}
function render() {
  const code=$('performance-event').value;dateFilteredSolves=dateRangeFilter(sourceSolves);let selected=dateFilteredSolves.filter(s=>code==='all'||eventCode(s)===code);filteredSolves=selected;
  const s=stats(selected);$('performance-total-solves').textContent=s.count.toLocaleString();$('performance-mean').textContent=fmt(s.mean);$('performance-ao5').textContent=fmt(s.ao5);$('performance-practice-time').textContent=s.totalMs?`${Math.floor(s.totalMs/3600000)}h ${Math.floor((s.totalMs%3600000)/60000)}m`:'—';$('performance-consistency').textContent=s.deviation===null?'—':`${(s.deviation/1000).toFixed(2)}s`;$('performance-dnf').textContent=s.count?`${(s.dnf/s.count*100).toFixed(1)}%`:'—';$('performance-dnf-count').textContent=`${s.dnf} of ${s.count.toLocaleString()} solves`;$('performance-best-single').textContent=fmt(s.best);
  const dates=selected.map(dateOf).filter(Boolean);const days=dates.length?Math.max(1,Math.ceil((Math.max(...dates)-Math.min(...dates))/86400000)+1):0;$('performance-solves-day').textContent=days?(s.count/days).toFixed(1):'—';$('performance-solves-change').textContent='Within selected period';$('performance-mean-change').textContent=`${s.valid.toLocaleString()} valid solves`;
  drawLine(selected);drawDistribution(selected);renderHistory('week');renderHistory('month');renderEventTable(dateFilteredSolves);
  $('performance-status').hidden=selected.length>0;$('performance-status').textContent='No solves match the selected filters.';
}
function bind() {
  if(bound)return;bound=true;
  ['performance-event','performance-range','performance-metric','performance-from','performance-to'].forEach(id=>$(id).addEventListener('change',()=>{weekOffset=0;monthOffset=0;$('performance-from-wrap').hidden=$('performance-range').value!=='custom';$('performance-to-wrap').hidden=$('performance-range').value!=='custom';render();}));
  $('performance-week-older').addEventListener('click',()=>{weekOffset=Math.min(Math.max(0,periods(filteredSolves,'week').length-PAGE_SIZE),weekOffset+PAGE_SIZE);renderHistory('week');});
  $('performance-week-newer').addEventListener('click',()=>{weekOffset=Math.max(0,weekOffset-PAGE_SIZE);renderHistory('week');});
  $('performance-month-older').addEventListener('click',()=>{monthOffset=Math.min(Math.max(0,periods(filteredSolves,'month').length-PAGE_SIZE),monthOffset+PAGE_SIZE);renderHistory('month');});
  $('performance-month-newer').addEventListener('click',()=>{monthOffset=Math.max(0,monthOffset-PAGE_SIZE);renderHistory('month');});
}
export function setupPerformance(solves) {
  sourceSolves=Array.isArray(solves)?solves:[];eventNames=new Map();sourceSolves.forEach(s=>{if(s.events?.code)eventNames.set(s.events.code,s.events.name||s.events.code);});
  const events=[...new Map(sourceSolves.map(s=>[eventCode(s),eventName(s)])).entries()].filter(([code])=>code!=='unknown').sort((a,b)=>a[1].localeCompare(b[1]));
  $('performance-event').innerHTML='<option value="all">All Events</option>'+events.map(([code,name])=>`<option value="${esc(code)}">${esc(name)}</option>`).join('');
  $('performance-event').value=events.some(([code])=>code==='333')?'333':'all';
  bind();weekOffset=0;monthOffset=0;render();
}
