import Chart from 'chart.js/auto';
import { adjustedTime } from '../services/statisticsService.js';

const WCA_CODES = new Set(['222','333','444','555','666','777','333oh','333bf','444bf','555bf','333mbf','333fm','clock','minx','pyram','skewb','sq1']);
const KNOWN_EVENTS = [
 ['222','2×2','▦'],['333','3×3','▦'],['444','4×4','▦'],['555','5×5','▦'],['666','6×6','▦'],['777','7×7','▦'],
 ['333oh','One-Handed','✋'],['clock','Clock','◷'],['minx','Megaminx','⬡'],['pyram','Pyraminx','△'],['skewb','Skewb','◇'],['sq1','Square-1','▤'],
 ['333bf','3BLD','◉'],['444bf','4BLD','◉'],['555bf','5BLD','◉'],['333fm','FMC','⌗'],['333mbf','MBLD','∞'],['fto','FTO','⬡']
];
const $ = id => document.getElementById(id);
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const timeText = ms => {
    if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
    const seconds = ms / 1000;
    if (seconds >= 60) return `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5,'0')}`;
    return `${seconds.toFixed(2)}s`;
};
const dateOf = solve => solve.solved_at || solve.created_at || null;
const dateLabel = value => value ? new Date(value).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}) : 'Date unavailable';
const sortChronological = solves => [...solves].sort((a,b) => new Date(dateOf(a) || 0) - new Date(dateOf(b) || 0));
const profileRecordsKey = userId => `cubetrack:${userId}:profile:records`;

let recordsSolves = [];
let userKey = 'default';
let eventStats = [];
let recordHistory = [];
let chartInstance = null;
let eventFilter = 'all';
let scopeFilter = 'all';
let searchTerm = '';
let sortKey = 'event';
let sortDirection = 1;
let selectedShowcase = [];
let historyExpanded = false;
let eventsBound = false;

function averageWindow(window, count) {
    const values = window.map(adjustedTime).sort((a,b) => a-b);
    const trim = count === 100 ? 5 : 1;
    const trimmed = values.slice(trim, values.length - trim);
    if (trimmed.some(value => !Number.isFinite(value))) return null;
    return trimmed.reduce((sum,value) => sum + value,0) / trimmed.length;
}

function bestAverage(solves, count) {
    if (solves.length < count) return null;
    let best = null;
    for (let i=0;i<=solves.length-count;i++) {
        const average = averageWindow(solves.slice(i,i+count),count);
        if (average !== null && (best === null || average < best.value)) {
            best = {value:average, date:dateOf(solves[i+count-1]), solveIndex:i+count-1};
        }
    }
    return best;
}

function buildRecordHistory(solves, code, type) {
    const history = [];
    let best = Infinity;
    if (type === 'single') {
        solves.forEach((solve,index) => {
            const value = adjustedTime(solve);
            if (Number.isFinite(value) && value < best) {
                best = value;
                history.push({value,date:dateOf(solve),index});
            }
        });
    } else {
        const count = Number(type.replace('ao',''));
        for (let i=0;i<=solves.length-count;i++) {
            const value = averageWindow(solves.slice(i,i+count),count);
            if (value !== null && value < best) {
                best = value;
                history.push({value,date:dateOf(solves[i+count-1]),index:i+count-1});
            }
        }
    }
    return history;
}

function buildEvents() {
    const groups = new Map();
    for (const [code,name,icon] of KNOWN_EVENTS) groups.set(code,{code,name,icon,solves:[]});
    recordsSolves.forEach(solve => {
        const code = solve.events?.code;
        if (!code) return;
        if (!groups.has(code)) groups.set(code,{code,name:solve.events?.name || code,icon:'▦',solves:[]});
        groups.get(code).solves.push(solve);
    });
    eventStats = [...groups.values()].map(event => {
        const solves = sortChronological(event.solves);
        const valid = solves.map(adjustedTime).filter(Number.isFinite);
        const single = valid.length ? Math.min(...valid) : null;
        const singleSolve = solves.find(s => adjustedTime(s) === single);
        const averages = {};
        for (const type of ['ao5','ao12','ao100']) averages[type] = bestAverage(solves,Number(type.slice(2)));
        const history = {};
        for (const type of ['single','ao5','ao12','ao100']) history[type] = buildRecordHistory(solves,event.code,type);
        return {...event,solves,solveCount:solves.length,single,singleDate:dateOf(singleSolve || {}),...averages,history};
    });
    eventStats.sort((a,b) => {
        const aKnown = KNOWN_EVENTS.findIndex(e=>e[0]===a.code), bKnown = KNOWN_EVENTS.findIndex(e=>e[0]===b.code);
        if (aKnown !== -1 || bKnown !== -1) return (aKnown === -1 ? 999 : aKnown) - (bKnown === -1 ? 999 : bKnown);
        return a.name.localeCompare(b.name);
    });
}

function getAllRecords() {
    const list = [];
    for (const event of eventStats) {
        if (event.single !== null) list.push({id:`${event.code}:single`,code:event.code,event:event.name,eventShort:event.name,type:'single',label:'Single',value:event.single,date:event.singleDate});
        for (const type of ['ao5','ao12','ao100']) if (event[type]) list.push({id:`${event.code}:${type}`,code:event.code,event:event.name,eventShort:event.name,type,label:type.toUpperCase(),value:event[type].value,date:event[type].date});
    }
    return list;
}

function getShowcaseCompatibleRecords() { return getAllRecords().filter(record => ['single','ao5','ao12'].includes(record.type)); }
function getScopeEvents() { return eventStats.filter(event => scopeFilter === 'all' || (scopeFilter === 'wca' ? WCA_CODES.has(event.code) : !WCA_CODES.has(event.code))); }

function renderSummary() {
    const records = getAllRecords();
    const cutoff = Date.now() - 30*86400000;
    const recent = recordHistory.filter(item => item.date && new Date(item.date).getTime() >= cutoff);
    $('records-total-bests').textContent = records.length.toLocaleString();
    $('records-recent-count').textContent = recent.length.toLocaleString();
    $('records-events-count').textContent = eventStats.filter(event=>event.solveCount>0).length.toLocaleString();
}

function renderFeatured() {
    const latest = [...recordHistory].sort((a,b)=>new Date(b.date||0)-new Date(a.date||0)).slice(0,3);
    const target = $('records-featured');
    if (!latest.length) { target.innerHTML = '<article class="records-feature-card"><span class="records-feature-empty">Your first personal best will appear here.</span></article>'; return; }
    target.innerHTML = latest.map(item=>`<article class="records-feature-card"><div class="records-feature-top"><h3>${escapeHTML(item.event)} ${escapeHTML(item.label)}</h3><span class="records-pb-pill">♛ PERSONAL BEST</span></div><strong class="records-feature-time">${timeText(item.value)}</strong><div class="records-feature-meta"><span>▦ ${dateLabel(item.date)}</span><span>${item.solveCount.toLocaleString()} solves in event</span></div></article>`).join('');
}

function renderTable() {
    const term = searchTerm.trim().toLowerCase();
    let events = getScopeEvents().filter(event => event.name.toLowerCase().includes(term) || event.code.toLowerCase().includes(term));
    events.sort((a,b) => {
        if (sortKey === 'event') return a.name.localeCompare(b.name)*sortDirection;
        const av = sortKey === 'single' ? a.single : a[sortKey]?.value;
        const bv = sortKey === 'single' ? b.single : b[sortKey]?.value;
        if (av === null || av === undefined) return 1;
        if (bv === null || bv === undefined) return -1;
        return (av-bv)*sortDirection;
    });
    $('records-table-count').textContent = `${events.length} events`;
    $('records-table-empty').hidden = events.length > 0;
    $('records-table-body').innerHTML = events.map(event=>`<tr data-record-event="${escapeHTML(event.code)}"><td><span class="records-event-name"><span class="records-event-glyph">${escapeHTML(event.icon)}</span>${escapeHTML(event.name)}</span></td><td>${event.single===null?'<span class="records-na">—</span>':timeText(event.single)}</td><td>${event.ao5?timeText(event.ao5.value):'<span class="records-na">—</span>'}</td><td>${event.ao12?timeText(event.ao12.value):'<span class="records-na">—</span>'}</td><td>${event.ao100?timeText(event.ao100.value):'<span class="records-na">—</span>'}</td></tr>`).join('');
    $('records-table-body').querySelectorAll('[data-record-event]').forEach(row=>row.addEventListener('click',()=>{ $('records-chart-event').value=row.dataset.recordEvent; renderChart(); $('records-table-body').querySelectorAll('tr').forEach(item=>item.classList.toggle('selected-event',item===row)); }));
}

function renderChart() {
    const code = $('records-chart-event').value;
    const type = $('records-chart-type').value;
    const event = eventStats.find(item=>item.code===code);
    const history = event?.history[type] || [];
    const canvas = $('records-progression-chart');
    $('records-chart-empty').hidden = history.length > 1;
    $('records-chart-description').textContent = event ? `${event.name} ${type==='single'?'single':type.toUpperCase()} personal best progression (lower is better).` : 'Personal best progression.';
    if (chartInstance) { chartInstance.destroy(); chartInstance=null; }
    if (history.length < 2) return;
    const labels = history.map(item=>item.date ? new Date(item.date).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}) : 'Unknown date');
    chartInstance = new Chart(canvas,{type:'line',data:{labels,datasets:[{label:'Personal best',data:history.map(item=>Number((item.value/1000).toFixed(3))),borderColor:'#ad7cff',backgroundColor:'rgba(146,120,255,.18)',fill:true,tension:.32,pointRadius:3,pointHoverRadius:5,pointBackgroundColor:'#d8b9ff',borderWidth:2}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:context=>`${context.parsed.y.toFixed(2)}s`}}},scales:{x:{grid:{color:'rgba(120,130,160,.12)'},ticks:{color:'#969bb2',maxRotation:35,minRotation:25,autoSkip:true,maxTicksLimit:7}},y:{reverse:false,grid:{color:'rgba(120,130,160,.14)'},ticks:{color:'#969bb2',callback:value=>`${value}s`}}}}});
}

function renderRecent() {
    const recent = [...recordHistory].sort((a,b)=>new Date(b.date||0)-new Date(a.date||0));
    $('records-recent-list').innerHTML = recent.length ? recent.slice(0,5).map(item=>`<article class="records-recent-item"><div><div class="records-recent-title">${escapeHTML(item.event)} ${escapeHTML(item.label)}</div><div class="records-recent-date">${dateLabel(item.date)}</div></div><div><div class="records-recent-value">${timeText(item.value)}</div><div class="records-recent-improvement">${item.improvement===null?'New best':`↓ ${timeText(item.improvement)} faster`}</div></div></article>`).join('') : '<p class="records-recent-empty">No personal bests yet. Keep solving!</p>';
}

function openHistoryModal() {
    const recent = [...recordHistory].sort((a,b)=>new Date(b.date||0)-new Date(a.date||0));
    $('records-history-count').textContent = `${recent.length} personal-best milestones`;
    $('records-history-body').innerHTML = recent.length ? recent.map(item=>`<tr><td>${escapeHTML(item.event)}</td><td>${escapeHTML(item.label)}</td><td>${dateLabel(item.date)}</td><td>${timeText(item.value)}</td><td>${item.improvement===null?'—':`↓ ${timeText(item.improvement)}`}</td></tr>`).join('') : '<tr><td colspan="5" class="records-history-empty">No personal-best history yet.</td></tr>';
    $('records-history-modal').hidden = false;
}
function closeHistoryModal(){ $('records-history-modal').hidden = true; }

function renderShowcase() {
    const available = getShowcaseCompatibleRecords();
    selectedShowcase = selectedShowcase.filter(id=>available.some(record=>record.id===id)).slice(0,3);
    const chosen = selectedShowcase.map(id=>available.find(record=>record.id===id)).filter(Boolean);
    $('records-showcase-count').textContent = `${chosen.length} of 3 selected`;
    $('records-showcase-list').innerHTML = chosen.length ? chosen.map((record,index)=>`<div class="records-showcase-item"><span class="records-showcase-rank">${index+1}</span><div class="records-showcase-copy"><strong>${escapeHTML(record.event)} ${record.label}</strong><small>Personal best</small></div><strong class="records-showcase-value">${timeText(record.value)}</strong><div class="records-showcase-order"><button type="button" data-showcase-move="${index}" data-direction="-1" ${index===0?'disabled':''} aria-label="Move up">↑</button><button type="button" data-showcase-move="${index}" data-direction="1" ${index===chosen.length-1?'disabled':''} aria-label="Move down">↓</button></div></div>`).join('') : '<p class="records-showcase-empty">Choose up to three records to feature on your profile.</p>';
    $('records-showcase-list').querySelectorAll('[data-showcase-move]').forEach(button=>button.addEventListener('click',()=>{const index=Number(button.dataset.showcaseMove),next=index+Number(button.dataset.direction);if(next<0||next>=selectedShowcase.length)return;[selectedShowcase[index],selectedShowcase[next]]=[selectedShowcase[next],selectedShowcase[index]];localStorage.setItem(profileRecordsKey(userKey),JSON.stringify(selectedShowcase));renderShowcase();}));
}

function openShowcaseModal() {
    const available = getShowcaseCompatibleRecords().sort((a,b)=>a.event.localeCompare(b.event)||a.type.localeCompare(b.type));
    $('records-modal-options').innerHTML = available.length ? available.map(record=>`<label class="records-modal-option"><input type="checkbox" value="${escapeHTML(record.id)}" ${selectedShowcase.includes(record.id)?'checked':''}><span>${escapeHTML(record.event)} · ${record.label}</span><strong>${timeText(record.value)}</strong></label>`).join('') : '<p class="records-recent-empty">Record more solves to unlock showcase options.</p>';
    updateModalCount();
    $('records-modal').hidden=false;
}
function updateModalCount() {
    const checks=[...$('records-modal-options').querySelectorAll('input[type="checkbox"]')];
    const count=checks.filter(input=>input.checked).length;
    $('records-modal-count').textContent=`${count} of 3 selected`;
    $('records-save-showcase').disabled=count>3;
    checks.forEach(input=>input.disabled=!input.checked&&count>=3);
}
function closeModal(){ $('records-modal').hidden=true; }

function deriveHistory() {
    recordHistory=[];
    for (const event of eventStats) {
        for (const type of ['single','ao5','ao12','ao100']) {
            const history=event.history[type];
            history.forEach((item,index)=>recordHistory.push({event:event.name,code:event.code,type,label:type==='single'?'Single':type.toUpperCase(),value:item.value,date:item.date,solveCount:event.solveCount,improvement:index===0?null:history[index-1].value-item.value}));
        }
    }
}

function bindEvents() {
    $('records-scope').addEventListener('change',event=>{scopeFilter=event.target.value;document.querySelectorAll('[data-event-filter]').forEach(button=>button.classList.toggle('active',button.dataset.eventFilter===scopeFilter));renderTable();});
    document.querySelectorAll('[data-event-filter]').forEach(button=>button.addEventListener('click',()=>{eventFilter=button.dataset.eventFilter;scopeFilter=eventFilter;$('records-scope').value=scopeFilter;document.querySelectorAll('[data-event-filter]').forEach(item=>item.classList.toggle('active',item===button));renderTable();}));
    $('records-event-search').addEventListener('input',event=>{searchTerm=event.target.value;renderTable();});
    document.querySelectorAll('[data-sort]').forEach(button=>button.addEventListener('click',()=>{const next=button.dataset.sort;if(sortKey===next)sortDirection*=-1;else{sortKey=next;sortDirection=next==='event'?1:1;}renderTable();}));
    $('records-chart-event').addEventListener('change',renderChart);$('records-chart-type').addEventListener('change',renderChart);
    $('records-view-history').addEventListener('click',openHistoryModal);
    $('records-history-modal').querySelectorAll('[data-history-close]').forEach(button=>button.addEventListener('click',closeHistoryModal));
    $('records-edit-showcase').addEventListener('click',openShowcaseModal);
    $('records-modal').querySelectorAll('[data-records-close]').forEach(button=>button.addEventListener('click',closeModal));
    $('records-modal-options').addEventListener('change',event=>{if(event.target.matches('input[type="checkbox"]'))updateModalCount();});
    $('records-save-showcase').addEventListener('click',()=>{const selected=[...$('records-modal-options').querySelectorAll('input:checked')].map(input=>input.value);if(selected.length>3)return;selectedShowcase=selected;localStorage.setItem(profileRecordsKey(userKey),JSON.stringify(selectedShowcase));renderShowcase();closeModal();});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'){if(!$('records-modal').hidden)closeModal();if(!$('records-history-modal').hidden)closeHistoryModal();}});
}

export async function setupRecords(solves,userId) {
    recordsSolves=Array.isArray(solves)?solves:[];userKey=userId||'default';
    eventFilter='all';scopeFilter='all';searchTerm='';sortKey='event';sortDirection=1;historyExpanded=false;
    try { selectedShowcase=JSON.parse(localStorage.getItem(profileRecordsKey(userKey))||'[]'); if(!Array.isArray(selectedShowcase))selectedShowcase=[]; } catch { selectedShowcase=[]; }
    buildEvents();deriveHistory();
    const chartEvents=eventStats.filter(event=>event.solveCount>0);
    $('records-chart-event').innerHTML=chartEvents.map(event=>`<option value="${escapeHTML(event.code)}">${escapeHTML(event.name)}</option>`).join('');
    if (!chartEvents.length) $('records-chart-empty').hidden=false;
    if (!eventsBound) { bindEvents(); eventsBound = true; }
    renderSummary();renderFeatured();renderTable();renderRecent();renderShowcase();
    if (chartEvents.length) renderChart();
}
