
import {
    adjustedTime,
    formatTime,
    formatTotalTime,
    calculateAverage,
    calculateMean,
    calculatePersonalBest
} from '../services/statisticsService.js';

import {
    updatePieChart,
    updateSolveChart
} from '../charts/dashboardCharts.js';

// ------------------------------------------
// DASHBOARD ELEMENTS
// ------------------------------------------

const totalTimeElement = document.getElementById('total-time');
const personalBestElement = document.getElementById('personal-best');
const ao5Element = document.getElementById('current-ao5');
const ao12Element = document.getElementById('current-ao12');
const meanElement = document.getElementById('mean-time');

const pieCanvas = document.getElementById('event-pie-chart');
const solveCanvas = document.getElementById('solve-chart');

const eventFilter = document.getElementById('event-filter');

// ------------------------------------------
// OVERVIEW
// ------------------------------------------

export function updateOverview(allSolves) {
    const validTimes = allSolves
        .map(adjustedTime)
        .filter(Number.isFinite);

    const totalTime = validTimes.reduce(
        (sum, time) => sum + time, 0
    );

    totalTimeElement.textContent =
        formatTotalTime(totalTime);

    updatePieChart(allSolves, pieCanvas);
}

// ------------------------------------------
// EVENT STATISTICS
// ------------------------------------------

export function updateEventStatistics(solves) {
    const personalBest = calculatePersonalBest(solves);
    const mean = calculateMean(solves);

    personalBestElement.textContent =
        personalBest === null ? '—' : formatTime(personalBest);

    ao5Element.textContent = calculateAverage(solves, 5);
    ao12Element.textContent = calculateAverage(solves, 12);

    meanElement.textContent =
        mean === null ? '—' : formatTime(mean);

    const selectedOption =
        eventFilter.options[eventFilter.selectedIndex];

    document.getElementById('event-heading').textContent =
        `${selectedOption.textContent} performance`;

    document.getElementById('graph-description').textContent =
        'Solve progression';

    updateSolveChart(solves, solveCanvas, adjustedTime);
}


// ------------------------------------------
// DAILY SOLVING STREAK
// Uses local calendar dates so the streak follows the user's device timezone.
// A streak remains active through today or yesterday; it expires after a full missed day.
// ------------------------------------------
function localDateKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function dateOrdinal(key) {
    const [year, month, day] = key.split('-').map(Number);
    return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

export function updateSolvingStreak(solves) {
    const days = [...new Set(solves.map(solve => {
        const raw = solve.solved_at || solve.created_at;
        if (!raw) return null;
        const date = new Date(raw);
        return Number.isNaN(date.getTime()) ? null : localDateKey(date);
    }).filter(Boolean))].sort();

    let longest = 0;
    let run = 0;
    let previous = null;
    for (const day of days) {
        const ordinal = dateOrdinal(day);
        run = previous !== null && ordinal === previous + 1 ? run + 1 : 1;
        longest = Math.max(longest, run);
        previous = ordinal;
    }

    const today = localDateKey(new Date());
    const todayOrdinal = dateOrdinal(today);
    const lastOrdinal = days.length ? dateOrdinal(days[days.length - 1]) : null;
    let current = 0;
    if (lastOrdinal !== null && todayOrdinal - lastOrdinal <= 1) {
        let expected = lastOrdinal;
        for (let i = days.length - 1; i >= 0; i--) {
            const ordinal = dateOrdinal(days[i]);
            if (ordinal === expected) { current++; expected--; }
            else if (ordinal < expected) break;
        }
    }

    const currentElement = document.getElementById('dashboard-current-streak');
    const longestElement = document.getElementById('dashboard-longest-streak');
    const messageElement = document.getElementById('dashboard-streak-message');
    const weekElement = document.getElementById('dashboard-streak-week');
    if (!currentElement || !longestElement || !messageElement || !weekElement) return;

    currentElement.textContent = `${current.toLocaleString()} ${current === 1 ? 'day' : 'days'}`;
    longestElement.textContent = `${longest.toLocaleString()} ${longest === 1 ? 'day' : 'days'}`;
    const solvedToday = days.includes(today);
    messageElement.textContent = solvedToday
        ? 'You have solved today. Keep the streak alive!'
        : current > 0
            ? 'Your streak is active. Record a solve today to extend it.'
            : 'Record a solve today to start a new streak.';

    const labels = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    const todayDate = new Date();
    const start = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate() - 6);
    weekElement.innerHTML = Array.from({ length: 7 }, (_, index) => {
        const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
        const key = localDateKey(date);
        const done = days.includes(key);
        const todayClass = key === today ? ' is-today' : '';
        return `<div class="streak-day${done ? ' is-complete' : ''}${todayClass}" title="${key}"><span>${labels[date.getDay()]}</span><i>${done ? '✓' : '·'}</i></div>`;
    }).join('');
}
