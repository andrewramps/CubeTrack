
// ==========================================
// CUBETRACK STATISTICS SERVICE
// Shared speedcubing calculations
// ==========================================

// ------------------------------------------
// ADJUSTED SOLVE TIME
// ------------------------------------------

export function adjustedTime(solve) {
    if (solve.penalty === 'DNF') {
        return Infinity;
    }

    return solve.time_ms +
        (solve.penalty === '+2' ? 2000 : 0);
}

// ------------------------------------------
// TIME FORMATTING
// ------------------------------------------

export function formatTime(ms) {
    if (!Number.isFinite(ms)) {
        return 'DNF';
    }

    return (ms / 1000).toFixed(2);
}

export function formatTotalTime(ms) {
    const totalSeconds = Math.floor(ms / 1000);

    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) {
        return `${hours}h ${minutes}m`;
    }

    if (minutes > 0) {
        return `${minutes}m ${seconds}s`;
    }

    return `${seconds}s`;
}

// ------------------------------------------
// DATE FORMATTING
// ------------------------------------------

export function formatDate(date) {
    if (!date) {
        return 'Unknown';
    }

    return new Date(date).toLocaleDateString('en-GB');
}

// ------------------------------------------
// CALCULATE WCA-STYLE AVERAGES
// ------------------------------------------

export function calculateAverage(solves, count) {
    if (solves.length < count) {
        return '—';
    }

    const values = solves
        .slice(-count)
        .map(adjustedTime)
        .sort((a, b) => a - b);

    // Remove fastest and slowest
    const trimmed = values.slice(1, -1);

    // A DNF remaining after trimming makes
    // the average a DNF.
    if (trimmed.some(value => !Number.isFinite(value))) {
        return 'DNF';
    }

    const average = trimmed.reduce(
        (sum, value) => sum + value, 0
    ) / trimmed.length;

    return formatTime(average);
}

// ------------------------------------------
// MEAN
// ------------------------------------------

export function calculateMean(solves) {
    const validTimes = solves
        .map(adjustedTime)
        .filter(Number.isFinite);

    if (validTimes.length === 0) {
        return null;
    }

    return validTimes.reduce(
        (sum, time) => sum + time, 0
    ) / validTimes.length;
}

// ------------------------------------------
// PERSONAL BEST
// ------------------------------------------

export function calculatePersonalBest(solves) {
    const validTimes = solves
        .map(adjustedTime)
        .filter(Number.isFinite);

    return validTimes.length
        ? Math.min(...validTimes)
        : null;
}
