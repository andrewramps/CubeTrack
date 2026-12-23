import { supabase } from '../supabase.js';

// CubeTrack session manager: Supabase-backed sessions, event selection and history.

const $ = id => document.getElementById(id);

let currentUserId = null;
let sessions = [];
let events = [];
let allSolves = [];
let activeSessionId = null;
let activeEventCode = null;
let selectedCubePbEventCode = null;
let onChangeCallback = () => {};
let isSavingEvents = false;
let selectedSolveId = null;
let solveDetailsInitialised = false;
let previousPenaltyChange = null;

const EVENT_GROUPS = [
    { name: 'WCA events', test: e => ['222','333','444','555','666','777','333oh','333bf','444bf','555bf','333mbf','333fm','clock','minx','pyram','skewb','sq1'].includes(e.code) },
    { name: 'Shape modifications', test: e => ['mirror','windmill','axis','fisher','ghost','mastermorphix','pyramorphix','barrel','crazy','bandaged','void','picture','supercube'].includes(e.code) },
    { name: 'Other twisty puzzles', test: e => ['gear','gearball','ivy','redi','helicopter','curvycop','square2','rex','dino','skewbdiamond','floppy','domino','tower','1x1'].includes(e.code) },
    { name: 'Larger puzzles', test: e => ['kilominx','gigaminx','teraminx','petaminx','examinx','masterkilominx','gigaminx5'].includes(e.code) },
    { name: 'Other challenges', test: e => ['3x3reverse','3x3feet','3x3team','onecolor','fewestmoves','relay'].includes(e.code) }
];

const getActiveSession = () => sessions.find(s => s.id === activeSessionId) || null;

const getActiveEvents = () => {
    const session = getActiveSession();
    return session ? events.filter(e => session.eventIds.includes(e.id)) : [];
};

const getActiveEvent = () => events.find(e => e.code === activeEventCode) || null;

function notifyChange() {
    const session = getActiveSession();
    const event = getActiveEvent();

    if (!session || !event) return;

    renderCubePbEventSelector();
    renderCubePbStats();

    onChangeCallback({
        session: {
            id: session.id,
            name: session.name,
            events: getActiveEvents().map(e => e.code)
        },
        event: event.code,
        eventId: event.id
    });
}

function openPopup() {
    const popup = $('session-popup');
    const trigger = $('timer-session-button');

    if (!popup || !trigger) return;

    popup.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
}

function closePopup() {
    const popup = $('session-popup');
    const trigger = $('timer-session-button');

    if (!popup || !trigger) return;

    popup.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
}

function openSolveDetails(solveId) {
    const solve = allSolves.find(s => s.id === solveId);

    if (!solve) return;

    selectedSolveId = solveId;

    const event = events.find(e => e.id === solve.event_id);
    const session = sessions.find(s => s.id === solve.session_id);

    const adjusted = adjustedTime(solve);

    setText(
        'solve-details-time',
        solve.penalty === 'DNF' ? 'DNF' : formatTime(adjusted)
    );

    setText(
        'solve-details-penalty',
        solve.penalty === '+2' ? '+2' :
        solve.penalty === 'DNF' ? 'DNF' : 'None'
    );

    setText('solve-details-event', event?.name || 'Unknown');
    setText('solve-details-session', session?.name || 'Unknown');

    const date = solve.solved_at || solve.created_at;

    setText(
        'solve-details-date',
        date ? new Date(date).toLocaleString() : 'Unknown'
    );

    setText(
        'solve-details-subtitle',
        `Solve #${solve._historyIndex || '—'}`
    );
const undoButton = $('undo-solve-penalty');

if (undoButton) {
    undoButton.disabled =
        !previousPenaltyChange ||
        previousPenaltyChange.solveId !== solveId;
}
    const popup = $('solve-details-popup');

    if (popup) {
        popup.hidden = false;
    }
}

function closeSolveDetails() {
    const popup = $('solve-details-popup');

    if (popup) {
        popup.hidden = true;
    }

    selectedSolveId = null;
}

async function changeSelectedSolvePenalty(penalty) {
    if (!selectedSolveId) return;

    const solve = allSolves.find(s => s.id === selectedSolveId);

    if (!solve) return;

    if (!['none', '+2', 'DNF'].includes(penalty)) return;

    if (solve.penalty === penalty) return;

    const oldPenalty = solve.penalty || 'none';

    try {
        const { data, error } = await supabase
            .from('solves')
            .update({ penalty })
            .eq('id', selectedSolveId)
            .eq('user_id', currentUserId)
            .select('id,penalty')
            .single();

        if (error) throw error;
    
        previousPenaltyChange = {
            solveId: selectedSolveId,
            penalty: oldPenalty
        };

        solve.penalty = data.penalty;

        renderSolveData();
        renderCubePbStats();

        openSolveDetails(selectedSolveId);

    } catch (error) {
        console.error('Could not update solve penalty:', error);
        alert(`Couldn't update the penalty: ${error.message}`);
    }
}


async function undoSolvePenalty() {
    if (!previousPenaltyChange) return;

    const { solveId, penalty } = previousPenaltyChange;

    const solve = allSolves.find(s => s.id === solveId);

    if (!solve) return;

    try {
        const { data, error } = await supabase
            .from('solves')
            .update({ penalty })
            .eq('id', solveId)
            .eq('user_id', currentUserId)
            .select('id,penalty')
            .single();

        if (error) throw error;

        solve.penalty = data.penalty;

        previousPenaltyChange = null;

        renderSolveData();
        renderCubePbStats();

        if (selectedSolveId === solveId) {
            openSolveDetails(solveId);
        }

    } catch (error) {
        console.error('Could not undo penalty change:', error);
        alert(`Couldn't undo the penalty change: ${error.message}`);
    }
}


async function deleteSelectedSolve() {
    if (!selectedSolveId) return;

    const solve = allSolves.find(s => s.id === selectedSolveId);

    if (!solve) return;

    if (!confirm('Permanently delete this solve? This cannot be undone.')) {
        return;
    }

    try {
        const { error } = await supabase
            .from('solves')
            .delete()
            .eq('id', selectedSolveId)
            .eq('user_id', currentUserId);

        if (error) throw error;

        const deletedId = selectedSolveId;

        allSolves = allSolves.filter(s => s.id !== deletedId);

        if (previousPenaltyChange?.solveId === deletedId) {
            previousPenaltyChange = null;
        }

        closeSolveDetails();

        renderSolveData();
        renderCubePbStats();

    } catch (error) {
        console.error('Could not delete solve:', error);
        alert(`Couldn't delete the solve: ${error.message}`);
    }
}

function setupSolveDetails() {
    if (solveDetailsInitialised) return;

    const history = $('timer-solve-history');
    const popup = $('solve-details-popup');

    if (!history || !popup) return;

    // Keep the popup outside the Timer sidebar.
    document.body.appendChild(popup);

    history.addEventListener('click', event => {
        const row = event.target.closest('tr[data-solve-id]');

        if (!row) return;

        openSolveDetails(row.dataset.solveId);
    });

    history.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;

        const row = event.target.closest('tr[data-solve-id]');

        if (!row) return;

        event.preventDefault();
        openSolveDetails(row.dataset.solveId);
    });

    $('close-solve-details')?.addEventListener(
        'click',
        closeSolveDetails
    );

$('solve-penalty-none')?.addEventListener(
    'click',
    () => changeSelectedSolvePenalty('none')
);

$('solve-penalty-plus-two')?.addEventListener(
    'click',
    () => changeSelectedSolvePenalty('+2')
);

$('solve-penalty-dnf')?.addEventListener(
    'click',
    () => changeSelectedSolvePenalty('DNF')
);

$('undo-solve-penalty')?.addEventListener(
    'click',
    undoSolvePenalty
);

$('delete-solve-button')?.addEventListener(
    'click',
    deleteSelectedSolve
);

    popup.addEventListener('click', event => {
        if (event.target === popup) {
            closeSolveDetails();
        }
    });

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !popup.hidden) {
            closeSolveDetails();
        }
    });

    solveDetailsInitialised = true;
}

function formatTime(ms) {
    if (!Number.isFinite(ms)) return 'DNF';

    const seconds = ms / 1000;

    return seconds >= 60
        ? `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, '0')}`
        : seconds.toFixed(2);
}

function adjustedTime(solve) {
    if (solve.penalty === 'DNF') return Infinity;

    return Number(solve.time_ms) + (solve.penalty === '+2' ? 2000 : 0);
}

function averageOf(solves, count) {
    if (solves.length < count) return null;

    const window = solves.slice(-count).map(adjustedTime).sort((a, b) => a - b);

    if (window.some(v => !Number.isFinite(v))) {
        if ((count === 5 || count === 12) && window.filter(Number.isFinite).length >= count - 1) {
            window.pop();
            window.shift();

            return window.some(v => !Number.isFinite(v))
                ? null
                : window.reduce((a, b) => a + b, 0) / window.length;
        }

        return null;
    }

    if (count === 5 || count === 12) {
        window.pop();
        window.shift();

        return window.reduce((a, b) => a + b, 0) / window.length;
    }

    return window.reduce((a, b) => a + b, 0) / window.length;
}

function bestAverage(solves, count) {
    if (solves.length < count) return null;

    let best = null;

    for (let i = count; i <= solves.length; i++) {
        const value = averageOf(solves.slice(0, i), count);

        if (value !== null && (best === null || value < best)) {
            best = value;
        }
    }

    return best;
}


function maximumNextSolveForRecord(solves, count) {
    if (solves.length < count - 1) return null;

    const existingBest = bestAverage(solves, count);

    if (existingBest === null) return null;

    // The next average uses the most recent count - 1 solves.
    const previousSolves = solves.slice(-(count - 1));

    // Test a candidate next solve using the existing WCA-style
    // trimmed average calculation.
    function candidateAverage(timeMs) {
        const candidate = {
            time_ms: timeMs,
            penalty: 'none'
        };

        return averageOf(
            [...previousSolves, candidate],
            count
        );
    }

    // If an arbitrarily slow solve can still beat the record
    // because it gets discarded as the worst solve, there is
    // no finite maximum target.
    if (candidateAverage(1_000_000_000_000) < existingBest) {
        return null;
    }

    // Find the slowest qualifying solve in 10ms increments.
    // This matches the two-decimal display precision.
    let low = 0;
    let high = 10_000_000;

    if (candidateAverage(low) >= existingBest) {
        return null;
    }

    while (low < high) {
        const mid = Math.ceil((low + high) / 2);

        if (candidateAverage(mid * 10) < existingBest) {
            low = mid;
        } else {
            high = mid - 1;
        }
    }

    return low * 10;
}


function setText(id, value) {
    const element = $(id);

    if (element) element.textContent = value;
}

function renderEventSelector() {
    const select = $('timer-active-event');
    const label = $('scramble-event-label');

    if (!select) return;

    const available = getActiveEvents();

    select.innerHTML = '';

    available.forEach(event => {
        const option = document.createElement('option');

        option.value = event.code;
        option.textContent = event.name;

        select.appendChild(option);
    });

    select.disabled = available.length === 0;

    if (!available.some(e => e.code === activeEventCode)) {
        activeEventCode = available[0]?.code || null;
    }

    if (activeEventCode) {
        select.value = activeEventCode;
    }

    if (label) {
        label.textContent = getActiveEvent()?.name || 'Select event';
    }
}


function getSavedSessionOrder() {
    try {
        return JSON.parse(
            localStorage.getItem(`cubetrack-session-order-${currentUserId}`)
        ) || [];
    } catch {
        return [];
    }
}

function saveSessionOrder(order) {
    localStorage.setItem(
        `cubetrack-session-order-${currentUserId}`,
        JSON.stringify(order)
    );
}

function renderSessionList() {
    const list = $('session-list');

    if (!list) return;

    list.innerHTML = '';

    const savedOrder = getSavedSessionOrder();

    const orderedSessions = [...sessions].sort((a, b) => {
        const indexA = savedOrder.indexOf(a.id);
        const indexB = savedOrder.indexOf(b.id);

        if (indexA === -1 && indexB === -1) return 0;
        if (indexA === -1) return 1;
        if (indexB === -1) return -1;

        return indexA - indexB;
    });

    let draggedId = null;

    orderedSessions.forEach(session => {
        const button = document.createElement('button');

        button.type = 'button';
        button.className = 'session-list-item';
        button.draggable = true;
        button.dataset.sessionId = session.id;
        button.title = 'Drag to reorder session';

        button.classList.toggle(
            'active',
            session.id === activeSessionId
        );

        button.textContent = session.name;

        button.addEventListener('click', () => {
            if (button.dataset.justDragged === 'true') {
                button.dataset.justDragged = 'false';
                return;
            }

            activeSessionId = session.id;

            const available = getActiveEvents();

            if (!available.some(e => e.code === activeEventCode)) {
                activeEventCode = available[0]?.code || null;
            }

            render();
            renderSolveData();
            notifyChange();
        });

        button.addEventListener('dragstart', event => {
            draggedId = session.id;

            button.classList.add('dragging');

            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', session.id);
        });

        button.addEventListener('dragover', event => {
            event.preventDefault();

            if (draggedId && draggedId !== session.id) {
                button.classList.add('drag-over');
            }
        });

        button.addEventListener('dragleave', () => {
            button.classList.remove('drag-over');
        });

        button.addEventListener('drop', event => {
            event.preventDefault();

            button.classList.remove('drag-over');

            const sourceId = draggedId;
            const targetId = session.id;

            if (!sourceId || sourceId === targetId) return;

            const reordered = [...orderedSessions];

            const fromIndex = reordered.findIndex(s => s.id === sourceId);
            const toIndex = reordered.findIndex(s => s.id === targetId);

            if (fromIndex === -1 || toIndex === -1) return;

            const [movedSession] = reordered.splice(fromIndex, 1);
            reordered.splice(toIndex, 0, movedSession);

            saveSessionOrder(reordered.map(s => s.id));

            renderSessionList();
        });

        button.addEventListener('dragend', () => {
            button.classList.remove('dragging');

            list.querySelectorAll('.session-list-item').forEach(item => {
                item.classList.remove('drag-over');
            });

            button.dataset.justDragged = 'true';

            draggedId = null;
        });

        list.appendChild(button);
    });
}


function groupForEvent(event) {
    return EVENT_GROUPS.find(group => group.test(event))?.name || 'Other events';
}
function renderEventOptions() {
    const container = $('session-event-options');
    const session = getActiveSession();

    if (!container || !session) return;

    // Ensure the search field exists.
    let searchInput = $('session-event-search');

    if (!searchInput) {
        searchInput = document.createElement('input');
        searchInput.type = 'search';
        searchInput.id = 'session-event-search';
        searchInput.className = 'session-event-search';
        searchInput.placeholder = 'Search all events...';
        searchInput.autocomplete = 'off';

        container.parentNode.insertBefore(searchInput, container);
    }

    const search = searchInput.value.trim().toLowerCase();

    container.innerHTML = '';

    // Split the catalogue into WCA and non-WCA events.
    const wcaGroup = EVENT_GROUPS.find(group => group.name === 'WCA events');

    const wcaEvents = events.filter(event =>
        wcaGroup?.test(event)
    );

    const otherGroups = EVENT_GROUPS.filter(group =>
        group.name !== 'WCA events'
    );

    const otherEvents = events.filter(event =>
        !wcaGroup?.test(event)
    );

    function matchesSearch(event) {
        return (
            !search ||
            event.name.toLowerCase().includes(search) ||
            event.code.toLowerCase().includes(search)
        );
    }

    function createEventOption(event) {
        const label = document.createElement('label');
        label.className = 'event-option';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = event.id;
        checkbox.checked = session.eventIds.includes(event.id);

        checkbox.addEventListener('change', () => {
            saveSessionEvents(event.id, checkbox.checked);
        });

        const text = document.createElement('span');
        text.textContent = event.name;

        label.append(checkbox, text);

        return label;
    }

    function createEventColumn(title, eventsToShow, grouped = false) {
        const column = document.createElement('section');
        column.className = 'event-column';

        const heading = document.createElement('div');
        heading.className = 'event-column-heading';

        const titleElement = document.createElement('h5');
        titleElement.textContent = title;

        const count = document.createElement('span');
        count.textContent = `${eventsToShow.filter(matchesSearch).length} events`;

        heading.append(titleElement, count);

        const scrollArea = document.createElement('div');
        scrollArea.className = 'event-column-scroll';

        if (grouped) {
            otherGroups.forEach(group => {
                const groupEvents = eventsToShow.filter(event =>
                    group.test(event) && matchesSearch(event)
                );

                if (!groupEvents.length) return;

                const groupCard = document.createElement('div');
                groupCard.className = 'event-group-card';

                const groupHeading = document.createElement('h6');
                groupHeading.className = 'event-group-heading';
                groupHeading.textContent = group.name;

                const grid = document.createElement('div');
                grid.className = 'event-group-grid';

                groupEvents.forEach(event => {
                    grid.appendChild(createEventOption(event));
                });

                groupCard.append(groupHeading, grid);
                scrollArea.appendChild(groupCard);
            });

            // Include any events not covered by a named category.
            const categorisedIds = new Set(
                otherGroups.flatMap(group =>
                    eventsToShow.filter(group.test).map(event => event.id)
                )
            );

            const uncategorised = eventsToShow.filter(event =>
                !categorisedIds.has(event.id) && matchesSearch(event)
            );

            if (uncategorised.length) {
                const groupCard = document.createElement('div');
                groupCard.className = 'event-group-card';

                const groupHeading = document.createElement('h6');
                groupHeading.className = 'event-group-heading';
                groupHeading.textContent = 'Other events';

                const grid = document.createElement('div');
                grid.className = 'event-group-grid';

                uncategorised.forEach(event => {
                    grid.appendChild(createEventOption(event));
                });

                groupCard.append(groupHeading, grid);
                scrollArea.appendChild(groupCard);
            }
        } else {
            const grid = document.createElement('div');
            grid.className = 'event-group-grid';

            eventsToShow.filter(matchesSearch).forEach(event => {
                grid.appendChild(createEventOption(event));
            });

            scrollArea.appendChild(grid);
        }

        if (!scrollArea.children.length) {
            const empty = document.createElement('p');
            empty.className = 'event-empty-message';
            empty.textContent = 'No matching events.';
            scrollArea.appendChild(empty);
        }

        column.append(heading, scrollArea);

        return column;
    }

    const wcaColumn = createEventColumn(
        'WCA events',
        wcaEvents
    );

    const otherColumn = createEventColumn(
        'Other puzzles',
        otherEvents,
        true
    );

    container.append(wcaColumn, otherColumn);
}


async function saveSessionEvents(changedEventId, checked) {
    if (isSavingEvents) return;

    const session = getActiveSession();

    if (!session) return;

    let nextIds = [...session.eventIds];

    if (checked && !nextIds.includes(changedEventId)) {
        nextIds.push(changedEventId);
    }

    if (!checked) {
        nextIds = nextIds.filter(id => id !== changedEventId);
    }

    if (!nextIds.length) {
        alert('Each session must have at least one event.');
        renderEventOptions();
        return;
    }

    isSavingEvents = true;

    const container = $('session-event-options');

    if (container) {
        container.querySelectorAll('input').forEach(input => {
            input.disabled = true;
        });
    }

    try {
        const { error: deleteError } = await supabase
            .from('session_events')
            .delete()
            .eq('session_id', session.id);

        if (deleteError) throw deleteError;

        const rows = nextIds.map(event_id => ({
            session_id: session.id,
            event_id
        }));

        const { error: insertError } = await supabase
            .from('session_events')
            .insert(rows);

        if (insertError) throw insertError;

        const firstEvent = events.find(e => e.id === nextIds[0]);

        const { error: updateError } = await supabase
            .from('sessions')
            .update({ event_id: firstEvent.id })
            .eq('id', session.id)
            .eq('user_id', currentUserId);

        if (updateError) throw updateError;

        session.eventIds = nextIds;

        if (!nextIds.includes(events.find(e => e.code === activeEventCode)?.id)) {
            activeEventCode = firstEvent.code;
        }

        render();
        renderSolveData();
        notifyChange();

    } catch (error) {
        console.error('Could not save session events:', error);

        alert(`Couldn't save the event selection: ${error.message || error}`);

        await loadSessionEventLinks();
        render();

    } finally {
        isSavingEvents = false;
    }
}

async function loadSessionEventLinks() {
    const { data, error } = await supabase
        .from('session_events')
        .select('session_id,event_id');

    if (error) throw error;

    const bySession = new Map();

    (data || []).forEach(row => {
        if (!bySession.has(row.session_id)) {
            bySession.set(row.session_id, []);
        }

        bySession.get(row.session_id).push(row.event_id);
    });

    sessions.forEach(session => {
        session.eventIds = bySession.get(session.id) || [];

        if (!session.eventIds.length && session.event_id) {
            session.eventIds = [session.event_id];
        }
    });
}

function render() {
    const session = getActiveSession();

    if (!session) return;

    setText('timer-session-name', session.name);
    setText('current-session-heading', `Current Session (${session.name})`);

    renderSessionList();
    renderEventOptions();
    renderEventSelector();
}


function renderCubePbEventSelector() {
    const select = $('cube-pb-event');

    if (!select) return;

    // Only show events that have recorded solves.
    const availableEvents = events.filter(event =>
        allSolves.some(solve => solve.event_id === event.id)
    );

    // Preserve the selected Cube PB event.
    if (!availableEvents.some(
        event => event.code === selectedCubePbEventCode
    )) {
        selectedCubePbEventCode =
            availableEvents.find(e => e.code === activeEventCode)?.code ||
            availableEvents[0]?.code ||
            null;
    }

    select.innerHTML = '';

    availableEvents.forEach(event => {
        const option = document.createElement('option');

        option.value = event.code;
        option.textContent = event.name;

        select.appendChild(option);
    });

    select.value = selectedCubePbEventCode || '';
    select.disabled = availableEvents.length === 0;
}


function renderCubePbStats() {
    const event = events.find(
        e => e.code === selectedCubePbEventCode
    );

    if (!event) {
        setText('cube-pb-solves', '0');
        setText('cube-pb-single', '—');
        setText('cube-pb-ao5', '—');
        setText('cube-pb-ao12', '—');
        setText('cube-pb-mean', '—');
        return;
    }

    const solves = allSolves
        .filter(solve => solve.event_id === event.id)
        .sort((a, b) =>
            new Date(a.solved_at || a.created_at) -
            new Date(b.solved_at || b.created_at)
        );

    const validTimes = solves
        .map(adjustedTime)
        .filter(Number.isFinite);

    const mean = validTimes.length
        ? validTimes.reduce((a, b) => a + b, 0) / validTimes.length
        : null;

    const bestSingle = validTimes.length
        ? Math.min(...validTimes)
        : null;

    const ao5 = bestAverage(solves, 5);
    const ao12 = bestAverage(solves, 12);

    setText('cube-pb-solves', String(solves.length));
    setText(
        'cube-pb-single',
        bestSingle === null ? '—' : formatTime(bestSingle)
    );
    setText(
        'cube-pb-ao5',
        ao5 === null ? '—' : formatTime(ao5)
    );
    setText(
        'cube-pb-ao12',
        ao12 === null ? '—' : formatTime(ao12)
    );
    setText(
        'cube-pb-mean',
        mean === null ? '—' : formatTime(mean)
    );
}


function renderSolveData() {
    const session = getActiveSession();
    const event = getActiveEvent();

    if (!session || !event) return;

    const eventSolves = allSolves
        .filter(s => s.event_id === event.id)
        .sort((a, b) =>
            new Date(a.solved_at || a.created_at) -
            new Date(b.solved_at || b.created_at)
        );

    const sessionSolves = eventSolves.filter(
        s => s.session_id === session.id
    );



// ------------------------------------------
// SESSION BESTS
// ------------------------------------------

const sessionBestBody = $('session-bests-list');

if (sessionBestBody) {
    const sessionTimes = sessionSolves
        .map(adjustedTime)
        .filter(Number.isFinite);

    // Latest single and best single
    const latestSingle = sessionSolves.length
        ? adjustedTime(sessionSolves[sessionSolves.length - 1])
        : null;

    const bestSingle = sessionTimes.length
        ? Math.min(...sessionTimes)
        : null;

    // All average types
    const averageTypes = [
        { count: 5, name: 'Ao5', targetId: 'session-target-ao5' },
        { count: 12, name: 'Ao12', targetId: 'session-target-ao12' },
        { count: 50, name: 'Ao50' },
        { count: 100, name: 'Ao100' },
        { count: 200, name: 'Ao200' },
        { count: 500, name: 'Ao500' },
        { count: 1000, name: 'Ao1000' }
    ];

    const rows = [
        {
            name: 'Single',
            current: latestSingle,
            best: bestSingle,
            targetId: 'session-target-single'
        }
    ];

    averageTypes.forEach(({ count, name, targetId }) => {
        rows.push({
            name,
            current: averageOf(sessionSolves, count),
            best: bestAverage(sessionSolves, count),
            targetId
        });
    });

    // Session mean
    const mean = sessionTimes.length
        ? sessionTimes.reduce((a, b) => a + b, 0) / sessionTimes.length
        : null;

    rows.push({
        name: 'Mean',
        current: mean,
        best: null
    });

    // Render table
    sessionBestBody.innerHTML = '';

    rows.forEach(({ name, current, best, targetId }) => {
        const row = document.createElement('tr');

        const metricCell = document.createElement('td');
        metricCell.textContent = name;

        const currentCell = document.createElement('td');
        currentCell.textContent =
            current === null ? '—' : formatTime(current);

        const bestCell = document.createElement('td');
        bestCell.textContent =
            best === null ? '—' : formatTime(best);

        const targetCell = document.createElement('td');

        if (targetId) {
            const target = document.createElement('span');
            target.id = targetId;
            target.textContent = '—';
            targetCell.appendChild(target);
        } else {
            targetCell.textContent = '—';
        }

        row.append(
            metricCell,
            currentCell,
            bestCell,
            targetCell
        );

        sessionBestBody.appendChild(row);
    });
}

    const targetAo5 = maximumNextSolveForRecord(sessionSolves, 5);
    const targetAo12 = maximumNextSolveForRecord(sessionSolves, 12);

    setText(
        'session-target-ao5',
        targetAo5 === null ? '—' : formatTime(targetAo5)
    );

    setText(
        'session-target-ao12',
        targetAo12 === null ? '—' : formatTime(targetAo12)
    );

    const finite = eventSolves
        .map(adjustedTime)
        .filter(Number.isFinite);

    const bestSingle = finite.length ? Math.min(...finite) : null;

    const latestSingle = eventSolves.length
        ? adjustedTime(eventSolves[eventSolves.length - 1])
        : null;

    const metrics = [
        ['Single', latestSingle, bestSingle],
        ['Ao5', averageOf(eventSolves, 5), bestAverage(eventSolves, 5)],
        ['Ao12', averageOf(eventSolves, 12), bestAverage(eventSolves, 12)],
        ['Ao50', averageOf(eventSolves, 50), bestAverage(eventSolves, 50)],
        ['Ao100', averageOf(eventSolves, 100), bestAverage(eventSolves, 100)],
        ['Ao200', averageOf(eventSolves, 200), bestAverage(eventSolves, 200)],
        ['Ao500', averageOf(eventSolves, 500), bestAverage(eventSolves, 500)]
    ];

    const pbBody = $('personal-bests-list');

    if (pbBody) {
        pbBody.innerHTML = '';

        metrics.forEach(([name, current, best]) => {
            const row = document.createElement('tr');

            [
                name,
                current === null || current === undefined ? '—' : formatTime(current),
                best === null ? '—' : formatTime(best),
                '—'
            ].forEach(value => {
                const cell = document.createElement('td');

                cell.textContent = value;
                row.appendChild(cell);
            });

            pbBody.appendChild(row);
        });
    }

    const sessionTimes = sessionSolves
        .map(adjustedTime)
        .filter(Number.isFinite);

    setText('session-solve-count', String(sessionSolves.length));

    setText(
        'session-mean',
        sessionTimes.length
            ? formatTime(sessionTimes.reduce((a, b) => a + b, 0) / sessionTimes.length)
            : '—'
    );

    setText(
        'session-ao5',
        averageOf(sessionSolves, 5) === null
            ? '—'
            : formatTime(averageOf(sessionSolves, 5))
    );

    setText(
        'session-ao12',
        averageOf(sessionSolves, 12) === null
            ? '—'
            : formatTime(averageOf(sessionSolves, 12))
    );

    setText(
        'timer-current-ao5',
        averageOf(sessionSolves, 5) === null
            ? '—'
            : formatTime(averageOf(sessionSolves, 5))
    );

    setText(
        'timer-current-ao12',
        averageOf(sessionSolves, 12) === null
            ? '—'
            : formatTime(averageOf(sessionSolves, 12))
    );

    const history = $('timer-solve-history');

    if (history) {
        history.innerHTML = '';

        if (!sessionSolves.length) {
            const row = document.createElement('tr');
            const cell = document.createElement('td');

            cell.colSpan = 4;
            cell.className = 'empty-history';
            cell.textContent = 'No solves yet for this event';

            row.appendChild(cell);
            history.appendChild(row);

        } else {
            sessionSolves.forEach((solve, index) => {
                solve._historyIndex = index + 1;
            });

            [...sessionSolves].reverse().forEach(solve => {
                const index = solve._historyIndex;

                const preceding = sessionSolves.slice(0, index);

                const ao5 = averageOf(preceding, 5);
                const ao12 = averageOf(preceding, 12);


                const row = document.createElement('tr');
                row.dataset.solveId = solve.id;
                row.classList.add('solve-history-row');
                row.tabIndex = 0;
                row.setAttribute('role', 'button');

                // Solve number
                const numberCell = document.createElement('td');
                numberCell.textContent = String(index);
                row.appendChild(numberCell);

                // Solve time and penalty
                const timeCell = document.createElement('td');
                timeCell.className = 'solve-history-time-cell';

                if (solve.penalty === 'DNF') {
                    const dnf = document.createElement('span');
                    dnf.className = 'solve-penalty-badge dnf';
                    dnf.textContent = 'DNF';
                    timeCell.appendChild(dnf);
                } else {
                    const time = document.createElement('span');
                    time.textContent = formatTime(adjustedTime(solve));
                    timeCell.appendChild(time);

                    if (solve.penalty === '+2') {
                        const plusTwo = document.createElement('span');
                        plusTwo.className = 'solve-penalty-badge plus-two';
                        plusTwo.textContent = '+2';
                        timeCell.appendChild(plusTwo);
                    }
                }

                row.appendChild(timeCell);

                // Ao5
                const ao5Cell = document.createElement('td');
                ao5Cell.textContent =
                    ao5 === null ? '—' : formatTime(ao5);
                row.appendChild(ao5Cell);

                // Ao12
                const ao12Cell = document.createElement('td');
                ao12Cell.textContent =
                    ao12 === null ? '—' : formatTime(ao12);
                row.appendChild(ao12Cell);

                history.appendChild(row);
            });
        }
    }
}

async function addSession() {
    const name = prompt('Name your new session:');

    if (!name?.trim()) return;

    const defaultEvent = events.find(e => e.code === '333') || events[0];

    if (!defaultEvent) {
        return alert('No events are available in the event catalogue.');
    }

    const { data, error } = await supabase
        .from('sessions')
        .insert({
            user_id: currentUserId,
            name: name.trim(),
            event_id: defaultEvent.id
        })
        .select('id,user_id,event_id,name,external_session_key,created_at')
        .single();

    if (error) {
        return alert(`Couldn't create the session: ${error.message}`);
    }

    const { error: linkError } = await supabase
        .from('session_events')
        .insert({
            session_id: data.id,
            event_id: defaultEvent.id
        });

    if (linkError) {
        await supabase
            .from('sessions')
            .delete()
            .eq('id', data.id)
            .eq('user_id', currentUserId);

        return alert(`The session was created but its event could not be saved: ${linkError.message}`);
    }

    sessions.push({
        ...data,
        eventIds: [defaultEvent.id]
    });

    activeSessionId = data.id;
    activeEventCode = defaultEvent.code;

    render();
    renderSolveData();
    notifyChange();
    openPopup();
}

async function renameSession() {
    const session = getActiveSession();

    if (!session) return;

    const name = prompt('Rename session:', session.name);

    if (!name?.trim()) return;

    const { error } = await supabase
        .from('sessions')
        .update({ name: name.trim() })
        .eq('id', session.id)
        .eq('user_id', currentUserId);

    if (error) {
        return alert(`Couldn't rename the session: ${error.message}`);
    }

    session.name = name.trim();

    render();
    notifyChange();
}

async function deleteSession() {
    const session = getActiveSession();

    if (!session) return;

    if (sessions.length === 1) {
        return alert('You must keep at least one session.');
    }

    if (allSolves.some(s => s.session_id === session.id)) {
        return alert('This session contains saved solves. To protect your solve history, deletion is disabled for sessions containing solves.');
    }

    if (!confirm(`Delete the session "${session.name}"?`)) return;

    const { error } = await supabase
        .from('sessions')
        .delete()
        .eq('id', session.id)
        .eq('user_id', currentUserId);

    if (error) {
        return alert(`Couldn't delete the session: ${error.message}`);
    }

    sessions = sessions.filter(s => s.id !== session.id);

    activeSessionId = sessions[0].id;

    const firstEvent = getActiveEvents()[0];

    activeEventCode = firstEvent?.code || null;

    render();
    renderSolveData();
    notifyChange();
}

async function loadAllUserSolves() {
    const result = [];
    const pageSize = 1000;

    for (let start = 0; ; start += pageSize) {
        const { data, error } = await supabase
            .from('solves')
            .select('id,user_id,session_id,event_id,time_ms,penalty,solved_at,created_at')
            .eq('user_id', currentUserId)
            .order('solved_at', { ascending: true })
            .range(start, start + pageSize - 1);

        if (error) throw error;

        result.push(...(data || []));

        if (!data || data.length < pageSize) break;
    }

    return result;
}

async function initialise() {
    const { data: eventRows, error: eventError } = await supabase
        .from('events')
        .select('id,code,name')
        .order('name');

    if (eventError) throw eventError;

    events = eventRows || [];

    const { data: sessionRows, error: sessionError } = await supabase
        .from('sessions')
        .select('id,user_id,event_id,name,external_session_key,created_at')
        .eq('user_id', currentUserId)
        .order('created_at', { ascending: true });

    if (sessionError) throw sessionError;

    sessions = (sessionRows || []).map(s => ({
        ...s,
        eventIds: []
    }));

    await loadSessionEventLinks();

    if (!sessions.length) {
        await addSession();
    }

    if (!activeSessionId || !sessions.some(s => s.id === activeSessionId)) {
        activeSessionId = sessions[0]?.id || null;
    }

    const active = getActiveSession();

    const firstEvent = active
        ? events.find(e => active.eventIds.includes(e.id))
        : null;

    activeEventCode = firstEvent?.code ||
        events.find(e => e.code === '333')?.code ||
        events[0]?.code ||
        null;

    allSolves = await loadAllUserSolves();

    render();
    renderSolveData();
    notifyChange();
}

async function setupSessionManager(userId, onChange = () => {}) {
    // Move the session popup outside the Timer sidebar.
    // This prevents its position being constrained by parent layouts.
    const sessionPopup = document.getElementById('session-popup');

    if (sessionPopup && sessionPopup.parentElement !== document.body) {
        document.body.appendChild(sessionPopup);
    }

    // Backward-compatible argument handling for the previous callback-only call.
    if (typeof userId === 'function') {
        onChange = userId;

        console.error(
            'Session manager needs the authenticated user ID. Call setupSessionManager(user.id, callback).'
        );

        return;
    }

    currentUserId = userId;
    onChangeCallback = onChange;

    if (!currentUserId) {
        throw new Error('No authenticated user ID supplied to the session manager.');
    }

    const trigger = $('timer-session-button');
    const popup = $('session-popup');

    if (!trigger || !popup) {
        throw new Error('Session menu HTML is missing.');
    }

    trigger.addEventListener('click', event => {
        event.stopPropagation();

        popup.hidden ? openPopup() : closePopup();
    });

    $('close-session-popup')?.addEventListener('click', closePopup);

    document.addEventListener('click', event => {
        const selector = document.querySelector('.timer-session-selector');

        if (selector && !selector.contains(event.target) && !popup.contains(event.target)) {
            closePopup();
        }
    });

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') closePopup();
    });

    $('add-session-button')?.addEventListener('click', addSession);
    $('rename-session-button')?.addEventListener('click', renameSession);
    $('delete-session-button')?.addEventListener('click', deleteSession);

    $('session-event-search')?.addEventListener('input', renderEventOptions);

    $('timer-active-event')?.addEventListener('change', event => {
        activeEventCode = event.target.value;

        renderEventSelector();
        renderSolveData();
        notifyChange();
    });
try {
        await initialise();
        setupSolveDetails();

        console.log('Supabase session manager ready.');

    } catch (error) {
        console.error('Session manager initialisation failed:', error);

        alert(`Couldn't load your sessions: ${error.message || error}`);

        throw error;
    }
}

$('cube-pb-event')?.addEventListener('change', event => {
    selectedCubePbEventCode = event.target.value;
    renderCubePbStats();
});

// ------------------------------------------
// TIMER INTEGRATION
// ------------------------------------------

export function getActiveTimerContext() {
    const session = getActiveSession();
    const event = getActiveEvent();

    if (!currentUserId) {
        throw new Error('No authenticated user is available.');
    }

    if (!session) {
        throw new Error('No active session is selected.');
    }

    if (!event || !session.eventIds.includes(event.id)) {
        throw new Error('Select a valid event for this session.');
    }

    return {
        userId: currentUserId,
        sessionId: session.id,
        eventId: event.id
    };
}

export async function saveTimerSolve({
    timeMs,
    penalty = 'none',
    solvedAt = new Date().toISOString()
}) {
    const context = getActiveTimerContext();

    if (!Number.isFinite(timeMs) || timeMs < 0) {
        throw new Error('The solve time is invalid.');
    }

    const { data, error } = await supabase
        .from('solves')
        .insert({
            user_id: context.userId,
            session_id: context.sessionId,
            event_id: context.eventId,
            cube_id: null,
            time_ms: Math.round(timeMs),
            penalty,
            solved_at: solvedAt,
            source: 'timer'
        })
        .select('id,user_id,session_id,event_id,time_ms,penalty,solved_at,created_at')
        .single();

    if (error) throw error;

    const previousEventSolves = allSolves
        .filter(solve => solve.event_id === context.eventId)
        .sort((a, b) => new Date(a.solved_at || a.created_at) - new Date(b.solved_at || b.created_at));

    const previousSingle = previousEventSolves
        .map(adjustedTime)
        .filter(Number.isFinite)
        .reduce((best, value) => best === null || value < best ? value : best, null);
    const previousAo5 = bestAverage(previousEventSolves, 5);
    const previousAo12 = bestAverage(previousEventSolves, 12);

    allSolves.push(data);
    renderSolveData();

    const updatedEventSolves = [...previousEventSolves, data];
    const currentSingle = adjustedTime(data);
    const currentAo5 = averageOf(updatedEventSolves, 5);
    const currentAo12 = averageOf(updatedEventSolves, 12);
    const personalBests = [];

    if (Number.isFinite(currentSingle) && (previousSingle === null || currentSingle < previousSingle)) {
        personalBests.push('Single PB');
    }
    if (currentAo5 !== null && (previousAo5 === null || currentAo5 < previousAo5)) {
        personalBests.push('Ao5 PB');
    }
    if (currentAo12 !== null && (previousAo12 === null || currentAo12 < previousAo12)) {
        personalBests.push('Ao12 PB');
    }

    return { ...data, personalBests };
}


export async function updateTimerSolvePenalty(solveId, penalty) {
    const { userId } = getActiveTimerContext();

    const { data, error } = await supabase
        .from('solves')
        .update({ penalty })
        .eq('id', solveId)
        .eq('user_id', userId)
        .select('id,penalty')
        .single();

    if (error) throw error;

    const existingSolve = allSolves.find(s => s.id === solveId);

    if (existingSolve) {
        existingSolve.penalty = data.penalty;
    }

    renderSolveData();

    return data;
}


export { setupSessionManager };