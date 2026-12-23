import { randomScrambleForEvent } from 'cubing/scramble';

import {
    saveTimerSolve,
    updateTimerSolvePenalty
} from './sessionManager.js';

const SETTINGS_KEY = 'cubetrack-timer-settings-v1';
const DEFAULTS = {
    inspectionSeconds: 15,
    inspectionStartMode: 'tap',
    solveStartMode: 'hold',
    holdMilliseconds: 100,
    startKey: 'Space',
    plusTwoKey: '+',
    dnfKey: 'd',
    timerSounds: true,
    inspectionSounds: true,
    hideInstructions: false,
    scrambleFontSize: 18,
    scrambleAlignment: 'center',
    scrambleShowEvent: true,
    scrambleAutoGenerate: true
};
let isInitialised = false;

function loadSettings() {
    try {
        return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
    } catch {
        return { ...DEFAULTS };
    }
}

function saveSettings(settings) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function setupTimer() {
    if (isInitialised) return;
    isInitialised = true;

    const $ = id => document.getElementById(id);
    const display = $('timer-display');
    const startButton = $('timer-start-button');
    const plusTwoButton = $('timer-plus-two');
    const dnfButton = $('timer-dnf');
    const instruction = $('timer-instruction');
    const settingsPopup = $('timer-settings-popup');
        // SCRAMBLE GENERATION
    const scrambleDisplay = $('scramble-display');
    const newScrambleButton = $('new-scramble-button');
    const activeEventSelect = $('timer-active-event');
    const scrambleEventLabel = $('scramble-event-label');

    // SCRAMBLE SETTINGS
    const scrambleSettingsPopup = $('scramble-settings-popup');
    const scrambleSettingsButton = $('scramble-settings-button');
    const closeScrambleSettings = $('close-scramble-settings');
    const closeScrambleSettingsFooter = $('close-scramble-settings-footer');
    const scrambleFontSizeControl = $('scramble-setting-font-size');
    const scrambleAlignmentControl = $('scramble-setting-alignment');
    const scrambleShowEventControl = $('scramble-setting-show-event');
    const scrambleAutoGenerateControl = $('scramble-setting-auto-generate');

    function applyScrambleSettings() {
        if (scrambleDisplay) {
            scrambleDisplay.style.fontSize = `${settings.scrambleFontSize || 18}px`;
            scrambleDisplay.style.textAlign = settings.scrambleAlignment || 'center';
        }
        if (scrambleEventLabel) {
            scrambleEventLabel.hidden = settings.scrambleShowEvent === false;
        }
    }

    function syncScrambleSettingsControls() {
        if (scrambleFontSizeControl) scrambleFontSizeControl.value = String(settings.scrambleFontSize || 18);
        if (scrambleAlignmentControl) scrambleAlignmentControl.value = settings.scrambleAlignment || 'center';
        if (scrambleShowEventControl) scrambleShowEventControl.checked = settings.scrambleShowEvent !== false;
        if (scrambleAutoGenerateControl) scrambleAutoGenerateControl.checked = settings.scrambleAutoGenerate !== false;
        applyScrambleSettings();
    }

    function saveScrambleSettings() {
        settings.scrambleFontSize = Number(scrambleFontSizeControl?.value || 18);
        settings.scrambleAlignment = scrambleAlignmentControl?.value || 'center';
        settings.scrambleShowEvent = scrambleShowEventControl?.checked ?? true;
        settings.scrambleAutoGenerate = scrambleAutoGenerateControl?.checked ?? true;
        saveSettings(settings);
        applyScrambleSettings();
    }

    function closeScrambleSettingsPopup() {
        if (scrambleSettingsPopup) scrambleSettingsPopup.hidden = true;
    }

    scrambleSettingsButton?.addEventListener('click', () => {
        syncScrambleSettingsControls();
        if (scrambleSettingsPopup) scrambleSettingsPopup.hidden = false;
    });
    closeScrambleSettings?.addEventListener('click', closeScrambleSettingsPopup);
    closeScrambleSettingsFooter?.addEventListener('click', closeScrambleSettingsPopup);
    scrambleSettingsPopup?.addEventListener('click', event => {
        if (event.target === scrambleSettingsPopup) closeScrambleSettingsPopup();
    });
    [scrambleFontSizeControl, scrambleAlignmentControl, scrambleShowEventControl, scrambleAutoGenerateControl]
        .filter(Boolean)
        .forEach(control => control.addEventListener('change', saveScrambleSettings));


    let currentScrambleEvent = null;
    let scrambleRequestId = 0;

    const eventLabels = {
        '222': '2×2',
        '333': '3×3',
        '444': '4×4',
        '555': '5×5',
        '666': '6×6',
        '777': '7×7',
        '333bf': '3×3 BLD',
        '333fm': '3×3 FMC',
        '333oh': '3×3 OH',
        '333ft': '3×3 FT',
        'clock': 'Clock',
        'minx': 'Megaminx',
        'pyram': 'Pyraminx',
        'skewb': 'Skewb',
        'sq1': 'Square-1',
        '444bf': '4×4 BLD',
        '555bf': '5×5 BLD'
    };

    function fallbackScramble(eventCode) {
        // The cubing library normally generates random-state scrambles in a
        // module worker. Some static hosts block that worker; these legal random
        // move sequences keep the timer usable when the worker cannot start.
        const pick = items => items[Math.floor(Math.random() * items.length)];
        const suffix = () => pick(['', "'", '2']);
        const cubeMoves = (faces, count, wideFaces = []) => {
            const allFaces = [...faces, ...wideFaces];
            const result = [];
            let previous = '';
            while (result.length < count) {
                const face = pick(allFaces);
                if (face === previous) continue;
                result.push(face + suffix());
                previous = face;
            }
            return result.join(' ');
        };
        if (['222','333','333bf','333oh','333fm'].includes(eventCode)) {
            return cubeMoves(['U','D','L','R','F','B'], eventCode === '222' ? 11 : 20);
        }
        if (['444','555','666','777','444bf','555bf'].includes(eventCode)) {
            const size = Number(eventCode[0]);
            const wide = ['Rw','Lw','Uw','Dw','Fw','Bw'];
            if (size >= 6) wide.push('3Rw','3Lw','3Uw','3Dw','3Fw','3Bw');
            return cubeMoves(['U','D','L','R','F','B'], size === 4 ? 40 : size === 5 ? 60 : size === 6 ? 80 : 100, wide);
        }
        if (eventCode === 'pyram') {
            const moves = [];
            let previous = '';
            while (moves.length < 11) { const m = pick(['U','L','R','B']); if (m !== previous) { moves.push(m + (Math.random() > 0.5 ? "'" : '')); previous = m; } }
            return moves.concat(['u','l','r','b'].filter(() => Math.random() > 0.5).map(m => m + (Math.random() > 0.5 ? "'" : ''))).join(' ');
        }
        if (eventCode === 'skewb') return cubeMoves(['R','L','U','B'], 11, []);
        if (eventCode === 'clock') {
            const dials = ['UR','DR','DL','UL','U','R','D','L','ALL'];
            return dials.map(d => `${d}${pick(['+','-'])}${1 + Math.floor(Math.random()*6)}`).join(' ') + ` y2 ${['U','R','D','L'].map(d => `${d}${pick(['+','-'])}${1 + Math.floor(Math.random()*6)}`).join(' ')}`;
        }
        if (eventCode === 'minx') {
            return Array.from({length:11}, () => Array.from({length:10}, (_,i) => `${i%2===0?'R':'D'}${pick(['++','--'])} U`).join(' ')).join('\n');
        }
        if (eventCode === 'sq1') {
            return Array.from({length:12}, () => `(${Math.floor(Math.random()*12)-5},${Math.floor(Math.random()*12)-5}) /`).join(' ');
        }
        return cubeMoves(['U','D','L','R','F','B'], 20);
    }

    async function generateScramble(eventCode = currentScrambleEvent) {
        if (!scrambleDisplay || !eventCode) {
            if (scrambleDisplay) {
                scrambleDisplay.textContent = 'Select an event to generate a scramble.';
            }
            return;
        }

        const requestId = ++scrambleRequestId;

        currentScrambleEvent = eventCode;

        if (scrambleEventLabel) {
            scrambleEventLabel.textContent = eventLabels[eventCode] || eventCode;
        }

        scrambleDisplay.textContent = 'Generating scramble...';

        if (newScrambleButton) {
            newScrambleButton.disabled = true;
        }

        try {
            let scrambleText;
            try {
                const scramble = await randomScrambleForEvent(eventCode);
                scrambleText = scramble.toString();
            } catch (workerError) {
                console.warn('Official scramble worker unavailable; using random-move fallback:', workerError);
                scrambleText = fallbackScramble(eventCode);
            }

            // Ignore an older request if the event has changed.
            if (requestId !== scrambleRequestId) return;
            scrambleDisplay.textContent = scrambleText;

        } catch (error) {
            console.error('Scramble generation error:', error);
            if (requestId === scrambleRequestId) {
                scrambleDisplay.textContent = 'Unable to generate scramble. Try again.';
            }
        } finally {
            if (requestId === scrambleRequestId && newScrambleButton) {
                newScrambleButton.disabled = false;
            }
        }
    }

    newScrambleButton?.addEventListener('click', () => {
        generateScramble();
    });

    activeEventSelect?.addEventListener('change', () => {
        if (activeEventSelect.value) generateScramble(activeEventSelect.value);
    });

    // Receive the active event from the session manager.
window.addEventListener('cubetrack-event-change', event => {
    const eventCode = event.detail?.event;

    if (typeof eventCode === 'string' && eventCode.length > 0) {
        currentScrambleEvent = eventCode;
        if (scrambleEventLabel) {
            scrambleEventLabel.textContent = eventLabels[eventCode] || eventCode;
        }
        if (settings.scrambleAutoGenerate !== false) {
            generateScramble(eventCode);
        } else if (scrambleDisplay) {
            scrambleDisplay.textContent = 'Generate a scramble when you are ready.';
        }
    } else {
        console.warn(
            'CubeTrack received an invalid event for scramble generation:',
            event.detail
        );
    }
});

    if (!display || !startButton || !plusTwoButton || !dnfButton) {
        throw new Error('Timer markup is incomplete.');
    }

    let settings = loadSettings();
    let timerState = 'idle';
    let holdStartedAt = null;
    let spaceDown = false;
    let inspectionStartedAt = null;
    let solveStartedAt = null;
    let elapsedTime = 0;
    let penalty = 'none';
    let animationFrame = null;
    let savedSolve = null;
    let savePromise = null;
    let audioContext = null;
    let pbBannerTimer = null;

    const settingsControls = {
    inspection: $('timer-setting-inspection'),
    inspectionStartMode: $('timer-setting-inspection-start-mode'),
    solveStartMode: $('timer-setting-solve-start-mode'),
    holdDuration: $('timer-setting-hold-duration'),
    startKey: $('timer-shortcut-start'),
    plusTwoKey: $('timer-shortcut-plus-two'),
    dnfKey: $('timer-shortcut-dnf'),
    timerSounds: $('timer-setting-sounds'),
    inspectionSounds: $('timer-setting-inspection-sounds'),
    hideInstructions: $('timer-setting-hide-instructions')
};

function syncSettingsControls() {
    if (settingsControls.inspection) {
        settingsControls.inspection.value =
            String(settings.inspectionSeconds);
    }

    if (settingsControls.inspectionStartMode) {
        settingsControls.inspectionStartMode.value =
            settings.inspectionStartMode;
    }

    if (settingsControls.solveStartMode) {
        settingsControls.solveStartMode.value =
            settings.solveStartMode;
    }

    if (settingsControls.holdDuration) {
        settingsControls.holdDuration.value =
            String(settings.holdMilliseconds);
    }

    if (settingsControls.startKey) {
        settingsControls.startKey.value =
            settings.startKey === 'Space'
                ? 'SPACE'
                : settings.startKey.toUpperCase();
    }

    if (settingsControls.plusTwoKey) {
        settingsControls.plusTwoKey.value = settings.plusTwoKey;
    }

    if (settingsControls.dnfKey) {
        settingsControls.dnfKey.value =
            settings.dnfKey.toUpperCase();
    }

    if (settingsControls.timerSounds) {
        settingsControls.timerSounds.checked = settings.timerSounds;
    }

    if (settingsControls.inspectionSounds) {
        settingsControls.inspectionSounds.checked =
            settings.inspectionSounds;
    }

    if (settingsControls.hideInstructions) {
        settingsControls.hideInstructions.checked =
            settings.hideInstructions;
    }

    if (instruction) {
        instruction.hidden = settings.hideInstructions;
    }
}

function updateSettingsFromControls() {
    settings = {
        ...settings,

        inspectionSeconds: Number(
            settingsControls.inspection?.value ??
            settings.inspectionSeconds
        ),

        inspectionStartMode:
            settingsControls.inspectionStartMode?.value ??
            settings.inspectionStartMode,

        solveStartMode:
            settingsControls.solveStartMode?.value ??
            settings.solveStartMode,

        holdMilliseconds: Number(
            settingsControls.holdDuration?.value ??
            settings.holdMilliseconds
        ),

        startKey:
            settingsControls.startKey?.value.trim().toLowerCase() === 'space'
                ? 'Space'
                : (
                    settingsControls.startKey?.value.trim() || 'SPACE'
                ).toLowerCase(),

        plusTwoKey:
            settingsControls.plusTwoKey?.value.trim() || '+',

        dnfKey:
            (settingsControls.dnfKey?.value.trim() || 'd').toLowerCase(),

        timerSounds:
            settingsControls.timerSounds?.checked ?? settings.timerSounds,

        inspectionSounds:
            settingsControls.inspectionSounds?.checked ??
            settings.inspectionSounds,

        hideInstructions:
            settingsControls.hideInstructions?.checked ??
            settings.hideInstructions
    };

    if (settings.startKey !== 'Space') {
        settings.startKey = settings.startKey.slice(0, 1);
    }

    settings.plusTwoKey = settings.plusTwoKey.slice(0, 1);
    settings.dnfKey = settings.dnfKey.slice(0, 1);

    saveSettings(settings);
    syncSettingsControls();
}

    function playTone(frequency = 700, duration = 75, volume = 0.035) {
        try {
            audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
            if (audioContext.state === 'suspended') audioContext.resume();
            const oscillator = audioContext.createOscillator();
            const gain = audioContext.createGain();
            oscillator.frequency.value = frequency;
            gain.gain.value = volume;
            oscillator.connect(gain);
            gain.connect(audioContext.destination);
            oscillator.start();
            gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + duration / 1000);
            oscillator.stop(audioContext.currentTime + duration / 1000);
        } catch (error) {
            console.warn('Timer sound unavailable:', error);
        }
    }

    function formatTime(milliseconds, precision = 3) {
    if (!Number.isFinite(milliseconds)) return 'DNF';

    const seconds = milliseconds / 1000;

    if (seconds < 60) {
        return seconds.toFixed(precision);
    }

    const minutes = Math.floor(seconds / 60);
    const remainder = (seconds % 60)
        .toFixed(precision)
        .padStart(precision + 3, '0');

    return `${minutes}:${remainder}`;
}

    function clearTimerClasses() {
        document.body.classList.remove('timer-running', 'timer-inspecting', 'timer-ready', 'inspection-warning-8', 'inspection-warning-12');
    }

    function cancelAnimation() {
        if (animationFrame !== null) cancelAnimationFrame(animationFrame);
        animationFrame = null;
    }

    function renderDisplay() {
    if (penalty === 'DNF') {
        display.textContent = 'DNF';
        return;
    }

    const finalTime =
        elapsedTime + (penalty === '+2' ? 2000 : 0);

    if (timerState === 'running') {
        display.textContent = formatTime(finalTime, 1);
        return;
    }

    if (timerState === 'stopped') {
        display.textContent = formatTime(finalTime, 3);
        return;
    }

    display.textContent = formatTime(finalTime, 1);
}

    function updateButtonStates() {
    const stopped = timerState === 'stopped';

    plusTwoButton.disabled = !stopped;
    dnfButton.disabled = !stopped;

    if (timerState === 'running') {
        startButton.textContent = 'Stop';
    } else if (holdStartedAt !== null) {
        startButton.textContent = 'Release to start';
    } else {
        startButton.textContent = 'Start';
    }
}

    function showPersonalBestBanner(personalBests, solve) {
        if (!personalBests?.length) return;
        const banner = $('timer-pb-banner');
        if (!banner) return;
        const time = solve.penalty === 'DNF' ? 'DNF' : formatTime(Number(solve.time_ms) + (solve.penalty === '+2' ? 2000 : 0));
        banner.innerHTML = '';
        const heading = document.createElement('strong');
        heading.textContent = `🏆 NEW PERSONAL BEST${personalBests.length > 1 ? 'S' : ''}!`;
        const detail = document.createElement('span');
        detail.textContent = `${personalBests.join(' · ')} · ${time}`;
        banner.append(heading, detail);
        banner.hidden = false;
        banner.classList.remove('pb-banner-show');
        requestAnimationFrame(() => banner.classList.add('pb-banner-show'));
        clearTimeout(pbBannerTimer);
        pbBannerTimer = setTimeout(() => {
            banner.classList.remove('pb-banner-show');
            setTimeout(() => { banner.hidden = true; }, 250);
        }, 5000);
    }

    function beginInspection() {
        cancelAnimation();
        timerState = 'inspecting';
        inspectionStartedAt = performance.now();
        elapsedTime = 0;
        penalty = 'none';
        savedSolve = null;
        savePromise = null;
        clearTimerClasses();
        document.body.classList.add('timer-inspecting');
        display.textContent = '0';
        updateButtonStates();
        updateInspection();
    }

    function startSolve() {
        cancelAnimation();
        if (inspectionStartedAt !== null && settings.inspectionSeconds > 0) {
            const inspectionElapsed = performance.now() - inspectionStartedAt;
            if (inspectionElapsed > (settings.inspectionSeconds + 2) * 1000) penalty = 'DNF';
            else if (inspectionElapsed > settings.inspectionSeconds * 1000) penalty = '+2';
        } else {
            penalty = 'none';
        }
        timerState = 'running';
        solveStartedAt = performance.now();
        elapsedTime = 0;
        clearTimerClasses();
        document.body.classList.add('timer-running');
        display.textContent = '0.0';
        updateButtonStates();
        if (settings.timerSounds) playTone(850, 55);
        updateRunningTimer();
    }

    function updateInspection() {
        if (timerState !== 'inspecting') return;
        const elapsed = performance.now() - inspectionStartedAt;
        const duration = settings.inspectionSeconds * 1000;
display.textContent = Math.floor(elapsed / 1000).toString();
        if (elapsed >= 8000 && !document.body.classList.contains('inspection-warning-8')) {
            document.body.classList.add('inspection-warning-8');
            if (settings.inspectionSounds) playTone(650, 65);
        }
        if (elapsed >= 12000 && !document.body.classList.contains('inspection-warning-12')) {
            document.body.classList.add('inspection-warning-12');
            if (settings.inspectionSounds) playTone(520, 90);
        }
        
        animationFrame = requestAnimationFrame(updateInspection);
    }

    function updateRunningTimer() {
        if (timerState !== 'running') return;
        elapsedTime = performance.now() - solveStartedAt;
        renderDisplay();
        animationFrame = requestAnimationFrame(updateRunningTimer);
    }

    function stopSolve() {
        if (timerState !== 'running') return;
        elapsedTime = performance.now() - solveStartedAt;
        timerState = 'stopped';
        cancelAnimation();
        clearTimerClasses();
        updateButtonStates();
        renderDisplay();
        if (settings.timerSounds) playTone(520, 90);
        const solveData = { timeMs: elapsedTime, penalty, solvedAt: new Date().toISOString() };
savePromise = saveTimerSolve(solveData).then(solve => {
    savedSolve = solve;
    showPersonalBestBanner(solve.personalBests, solve);
    window.dispatchEvent(new CustomEvent('cubetrack-solve-saved'));

    // Prepare the next scramble after the solve has saved.
    generateScramble();

    return solve;
})
        
        .catch(error => {
            console.error('Could not save solve:', error);
            alert(`Couldn't save your solve: ${error.message}`);
            return null;
        });
    }

 function startFromInput() {
    if (timerState === 'running') {
        stopSolve();
        return;
    }

    if (timerState === 'inspecting') {
        if (settings.solveStartMode === 'tap') {
            startSolve();
        }
        return;
    }

    if (timerState === 'stopped') {
        timerState = 'idle';
        inspectionStartedAt = null;
    }

    if (timerState !== 'idle') return;

    if (settings.inspectionSeconds > 0) {
        if (settings.inspectionStartMode === 'tap') {
            beginInspection();
        }
    } else if (settings.solveStartMode === 'tap') {
        startSolve();
    }
}


function pressSpace() {
    if (spaceDown) return;

    spaceDown = true;

    // Stop a running solve immediately.
    if (timerState === 'running') {
        stopSolve();
        return;
    }

    // Reset after a completed solve.
    if (timerState === 'stopped') {
        timerState = 'idle';
        inspectionStartedAt = null;
    }

    // Starting from idle.
    if (timerState === 'idle') {

        // Inspection is enabled.
        if (settings.inspectionSeconds > 0) {

            if (settings.inspectionStartMode === 'tap') {
                beginInspection();
                return;
            }

            // Hold required to begin inspection.
            timerState = 'arming-inspection';

        } else {

            if (settings.solveStartMode === 'tap') {
                startSolve();
                return;
            }

            timerState = 'arming-solve';
        }

        holdStartedAt = performance.now();

        document.body.classList.add('timer-ready');
        updateButtonStates();

        return;
    }

    // Starting a solve from inspection.
    if (timerState === 'inspecting') {

        if (settings.solveStartMode === 'tap') {
            startSolve();
            return;
        }

        // IMPORTANT:
        // Keep timerState as inspecting.
        // This allows the inspection clock to continue running.
        holdStartedAt = performance.now();

        document.body.classList.add('timer-ready');
        updateButtonStates();

        return;
    }
}


function releaseSpace() {
    if (!spaceDown) return;

    spaceDown = false;

    if (holdStartedAt === null) return;

    const held = performance.now() - holdStartedAt;

    const previousState = timerState;

    holdStartedAt = null;

    document.body.classList.remove('timer-ready');

    // Holding to begin inspection.
    if (previousState === 'arming-inspection') {

        if (held >= settings.holdMilliseconds) {
            beginInspection();
        } else {
            timerState = 'idle';
            updateButtonStates();
        }

        return;
    }

    // Holding to start solving with inspection disabled.
    if (previousState === 'arming-solve') {

        if (held >= settings.holdMilliseconds) {
            startSolve();
        } else {
            timerState = 'idle';
            updateButtonStates();
        }

        return;
    }

    // Holding to start solving during inspection.
    if (previousState === 'inspecting') {

        if (held >= settings.holdMilliseconds) {
            startSolve();
        } else {
            // Inspection has continued running throughout the hold.
            updateButtonStates();
        }

        return;
    }

    updateButtonStates();
}

    function persistPenaltyChange() {
        const selectedPenalty = penalty;
        if (!savePromise && !savedSolve) return;
        (async () => {
            const solve = savedSolve || await savePromise;
            if (solve) {
                await updateTimerSolvePenalty(solve.id, selectedPenalty);
                window.dispatchEvent(new CustomEvent('cubetrack-solve-saved'));
            }
        })().catch(error => {
            console.error('Could not update solve penalty:', error);
            alert(`Couldn't update the penalty: ${error.message}`);
        });
    }

    function applyPlusTwo() {
        if (timerState !== 'stopped') return;
        penalty = penalty === '+2' ? 'none' : '+2';
        renderDisplay();
        persistPenaltyChange();
    }
    function applyDNF() {
        if (timerState !== 'stopped') return;
        penalty = penalty === 'DNF' ? 'none' : 'DNF';
        renderDisplay();
        persistPenaltyChange();
    }

    // Mouse and touchscreen hold support.
startButton.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.button !== 0) {
        return;
    }

    event.preventDefault();

    startButton.setPointerCapture(event.pointerId);

    pressSpace();
});

startButton.addEventListener('pointerup', () => {
    releaseSpace();
});

startButton.addEventListener('pointercancel', () => {
    releaseSpace();
});

// Keyboard activation of the on-screen button.
startButton.addEventListener('click', event => {
    if (event.detail === 0) {
        startFromInput();
    }
});
    plusTwoButton.addEventListener('click', applyPlusTwo);
    dnfButton.addEventListener('click', applyDNF);


document.addEventListener('keydown', event => {
    const active = document.activeElement;

    if (
        active &&
        (
            ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) ||
            active.isContentEditable
        )
    ) return;

    if (event.repeat) return;

    const key = typeof event.key === 'string'
        ? event.key.toLowerCase()
        : '';

    const isStart = settings.startKey === 'Space'
        ? event.code === 'Space'
        : key === settings.startKey;

    if (isStart) {
        event.preventDefault();
        pressSpace();
        return;
    }

    if (
        event.key === settings.plusTwoKey ||
        (settings.plusTwoKey === '+' && event.key === '=')
    ) {
        applyPlusTwo();
        return;
    }

    if (key && key === settings.dnfKey) {
        applyDNF();
    }
});

document.addEventListener('keyup', event => {
    const key = typeof event.key === 'string'
        ? event.key.toLowerCase()
        : '';

    if (
        event.code === 'Space' ||
        (settings.startKey !== 'Space' && key === settings.startKey)
    ) {
        releaseSpace();
    }
});

    window.addEventListener('blur', () => { if (spaceDown) releaseSpace(); });

    Object.values(settingsControls).forEach(control => {
        control?.addEventListener('change', updateSettingsFromControls);
    });
    settingsControls.startKey?.addEventListener('change', () => {
        settingsControls.startKey.value = settingsControls.startKey.value.trim().toUpperCase();
        updateSettingsFromControls();
    });

    $('close-timer-settings')?.addEventListener('click', () => { if (settingsPopup) settingsPopup.hidden = true; });
    $('close-timer-settings-footer')?.addEventListener('click', () => { if (settingsPopup) settingsPopup.hidden = true; });
    settingsPopup?.addEventListener('click', event => { if (event.target === settingsPopup) settingsPopup.hidden = true; });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && settingsPopup && !settingsPopup.hidden) settingsPopup.hidden = true; if (event.key === 'Escape' && scrambleSettingsPopup && !scrambleSettingsPopup.hidden) scrambleSettingsPopup.hidden = true; });

    syncSettingsControls();
    syncScrambleSettingsControls();
    clearTimerClasses();
    timerState = 'idle';
    elapsedTime = 0;
    penalty = 'none';
    display.textContent = formatTime(0);
    updateButtonStates();
    console.log('CubeTrack timer ready.');
}
