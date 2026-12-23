
import { supabase } from './js/supabase.js';
import { setupAuth, showLogin } from './js/auth.js';
import { loadAllSolves } from './js/services/solveService.js';
import { loadCubes } from './js/services/cubeService.js';

import {
    setupNavigation,
    setActiveNavigation
} from './js/pages/navigation.js';

import { updateOverview, updateSolvingStreak } from './js/pages/dashboard.js';
import { setupSessionManager } from './js/pages/sessionManager.js';
import { setupTimer } from './js/pages/timer.js';
import { setupAchievements } from './js/pages/achievements.js';
import { setupProfile } from './js/pages/profile.js';
import { setupRecords } from './js/pages/records.js';

// ------------------------------------------
// ELEMENTS
// ------------------------------------------

const getElement = id => {
    const element = document.getElementById(id);

    if (!element) {
        throw new Error(`Missing HTML element: #${id}`);
    }

    return element;
};

const authScreen = getElement('auth-screen');
const dashboard = getElement('dashboard');
const userEmail = getElement('user-email');
const dashboardMessage = getElement('dashboard-message');
const totalSolvesElement = getElement('total-solves');

const dashboardPage = getElement('dashboard-page');
const timerPage = getElement('timer-page');
const pageTitle = getElement('page-title');

const focusModeButton = getElement('focus-mode-button');
const fullscreenButton = getElement('fullscreen-button');

const settingsButton = getElement('settings-button');
const timerSettingsPopup = getElement('timer-settings-popup');
const closeTimerSettingsButton = getElement('close-timer-settings');
const closeTimerSettingsFooter = getElement('close-timer-settings-footer');

const achievementsPageContainer = getElement('achievements-page-container');


// ------------------------------------------
// STATE
// ------------------------------------------

let allSolves = [];
let currentUserId = null;
let cubesPageLoaded = false;
let cubesPageLoading = null;
let achievementsPageLoaded = false;
let profilePageLoaded = false;
let profilePageLoading = null;
let recordsPageLoaded = false;
let recordsPageLoading = null;
let performancePageLoaded = false;
let performancePageLoading = null;
let settingsPageLoaded = false;
let settingsPageLoading = null;

// ------------------------------------------
// DASHBOARD
// ------------------------------------------

async function loadSolves() {
    dashboardMessage.textContent = 'Loading your solve history...';

    try {
allSolves = await loadAllSolves();

updateDashboard();

setupAchievements(allSolves, currentUserId);

        dashboardMessage.textContent =
            `${allSolves.length.toLocaleString()} solves loaded from Supabase.`;

    } catch (error) {
        console.error('Solve loading error:', error);

        dashboardMessage.textContent =
            'Unable to load solves: ' + error.message;
    }
}

async function loadDashboardCubeCount() {
    const cubeCountElement = document.getElementById('total-cubes');
    if (!cubeCountElement || !currentUserId) return;

    try {
        const cubes = await loadCubes(currentUserId);
        cubeCountElement.textContent = cubes.length.toLocaleString();
    } catch (error) {
        console.error('Dashboard cube count could not be loaded:', error);
        cubeCountElement.textContent = '—';
    }
}

function updateDashboard() {
    totalSolvesElement.textContent =
        allSolves.length.toLocaleString();

    updateOverview(allSolves);
    updateSolvingStreak(allSolves);
}

async function loadProfilePage() {
    if (profilePageLoaded) {
        await setupProfile(allSolves, currentUserId);
        return;
    }
    if (profilePageLoading) return profilePageLoading;
    profilePageLoading = (async () => {
        const container = getElement('profile-page-container');
        const response = await fetch(`${import.meta.env.BASE_URL}pages/profile.html`);
        if (!response.ok) throw new Error('Unable to load profile.html');
        container.innerHTML = await response.text();
        await import('./css/pages/profile.css');
        profilePageLoaded = true;
        await setupProfile(allSolves, currentUserId);
    })();
    try { await profilePageLoading; }
    finally { profilePageLoading = null; }
}

async function loadRecordsPage() {
    if (recordsPageLoading) return recordsPageLoading;
    recordsPageLoading = (async () => {
        const container = getElement('records-page-container');
        if (!recordsPageLoaded) {
            const response = await fetch(`${import.meta.env.BASE_URL}pages/records.html`);
            if (!response.ok) throw new Error('Unable to load records.html');
            container.innerHTML = await response.text();
            await import('./css/pages/records.css');
            recordsPageLoaded = true;
        }
        await setupRecords(allSolves, currentUserId);
        container.hidden = false;
    })();
    try { await recordsPageLoading; }
    finally { recordsPageLoading = null; }
}

async function loadPerformancePage() {
    if (performancePageLoading) return performancePageLoading;
    performancePageLoading = (async () => {
        const container = getElement('performance-page-container');
        if (!performancePageLoaded) {
            const response = await fetch(`${import.meta.env.BASE_URL}pages/performance.html`);
            if (!response.ok) throw new Error('Unable to load performance.html');
            container.innerHTML = await response.text();
            await import('./css/pages/performance.css');
            performancePageLoaded = true;
        }
        const module = await import('./js/pages/performance.js');
        module.setupPerformance(allSolves);
        container.hidden = false;
    })();
    try { await performancePageLoading; }
    finally { performancePageLoading = null; }
}

async function loadSettingsPage() {
    if (settingsPageLoading) return settingsPageLoading;
    settingsPageLoading = (async () => {
        const container = getElement('settings-page-container');
        if (!settingsPageLoaded) {
            const response = await fetch(`${import.meta.env.BASE_URL}pages/settings.html`);
            if (!response.ok) throw new Error('Unable to load settings.html');
            container.innerHTML = await response.text();
            await import('./css/pages/settings.css');
            const module = await import('./js/pages/settings.js');
            await module.setupSettings({ user: { id: currentUserId, email: userEmail.textContent }, solves: allSolves });
            settingsPageLoaded = true;
        }
        container.hidden = false;
    })();
    try { await settingsPageLoading; }
    finally { settingsPageLoading = null; }
}

async function loadAchievementsPage() {
    if (achievementsPageLoaded) return;

    const response = await fetch(`${import.meta.env.BASE_URL}pages/achievements.html`);

    if (!response.ok) {
        throw new Error('Unable to load achievements.html');
    }

    achievementsPageContainer.innerHTML = await response.text();
    achievementsPageLoaded = true;
}

// ------------------------------------------
// FOCUS MODE
// ------------------------------------------

function setFocusMode(active) {
    document.body.classList.toggle('focus-mode', active);

    focusModeButton.setAttribute('aria-pressed', String(active));

    focusModeButton.title =
        active ? 'Exit Focus Mode' : 'Focus Mode';

    focusModeButton.setAttribute(
        'aria-label',
        active ? 'Exit Focus Mode' : 'Focus Mode'
    );
}

focusModeButton.addEventListener('click', () => {
    setFocusMode(
        !document.body.classList.contains('focus-mode')
    );
});

// ------------------------------------------
// FULLSCREEN
// ------------------------------------------

function updateFullscreenButton(active) {
    fullscreenButton.title =
        active ? 'Exit Fullscreen' : 'Fullscreen';

    fullscreenButton.setAttribute(
        'aria-label',
        active ? 'Exit Fullscreen' : 'Fullscreen'
    );

    fullscreenButton.setAttribute(
        'aria-pressed',
        String(active)
    );
}

fullscreenButton.addEventListener('click', async () => {
    try {
        if (!document.fullscreenElement) {
            await document.documentElement.requestFullscreen();
        } else {
            await document.exitFullscreen();
        }
    } catch (error) {
        console.error('Fullscreen error:', error);
    }
});

document.addEventListener('fullscreenchange', () => {
    updateFullscreenButton(Boolean(document.fullscreenElement));
});

// ------------------------------------------
// TIMER SETTINGS POPUP
// ------------------------------------------

function openTimerSettings() {
    timerSettingsPopup.hidden = false;
}

function closeTimerSettings() {
    timerSettingsPopup.hidden = true;
}

settingsButton.addEventListener('click', openTimerSettings);

closeTimerSettingsButton.addEventListener(
    'click',
    closeTimerSettings
);

closeTimerSettingsFooter.addEventListener(
    'click',
    closeTimerSettings
);

timerSettingsPopup.addEventListener('click', event => {
    if (event.target === timerSettingsPopup) {
        closeTimerSettings();
    }
});



// ------------------------------------------
// LOAD CUBES PAGE WHEN NEEDED
// ------------------------------------------

async function loadCubesPage() {
    // Avoid loading the page more than once.
    if (cubesPageLoaded) return;

    // Avoid starting multiple simultaneous loads.
    if (cubesPageLoading) {
        return cubesPageLoading;
    }

    cubesPageLoading = (async () => {
        const mainContent = document.querySelector('.main-content');

        if (!mainContent) {
            throw new Error('Could not find .main-content in index.html');
        }

        // Load the HTML fragment.
if (!document.getElementById('cubes-page')) {
    const response = await fetch(`${import.meta.env.BASE_URL}pages/cubes.html`);

    if (!response.ok) {
        throw new Error(
            `Could not load pages/cubes.html (${response.status})`
        );
    }

    const html = await response.text();

    mainContent.insertAdjacentHTML('beforeend', html);
}

        // Load the page stylesheet and JavaScript only when needed.
        await import('./css/pages/cubes.css');

        const cubesModule = await import('./js/pages/cubes.js');

        // Initialise the page after its HTML exists.
        await cubesModule.setupCubes(currentUserId);

        cubesPageLoaded = true;
    })();

    try {
        await cubesPageLoading;
    } finally {
        cubesPageLoading = null;
    }
}

// ------------------------------------------
// NAVIGATION
// ------------------------------------------

async function handleNavigation(pageId) {
    setFocusMode(false);
    closeTimerSettings();

    const sessionPopup = document.getElementById('session-popup');
    const sessionButton = document.getElementById('timer-session-button');

    if (sessionPopup) {
        sessionPopup.hidden = true;
    }

    if (sessionButton) {
        sessionButton.setAttribute('aria-expanded', 'false');
    }

    setActiveNavigation(pageId);

    // Hide the existing pages.
    dashboardPage.hidden = pageId !== 'dashboard';
timerPage.hidden = pageId !== 'timer';

const achievementsPage = document.getElementById('achievements-page');
if (achievementsPage) achievementsPage.hidden = pageId !== 'achievements';
if (achievementsPageContainer) achievementsPageContainer.hidden = pageId !== 'achievements';

// Show the profile only when its navigation item is selected.
const profilePageContainer = document.getElementById('profile-page-container');

if (profilePageContainer) {
    profilePageContainer.hidden = pageId !== 'profile';
}

// Show Records only when its navigation item is selected.
const recordsPageContainer = document.getElementById('records-page-container');
if (recordsPageContainer) {
    recordsPageContainer.hidden = pageId !== 'records';
}
const performancePageContainer = document.getElementById('performance-page-container');
if (performancePageContainer) performancePageContainer.hidden = pageId !== 'performance';
const settingsPageContainer = document.getElementById('settings-page-container');
if (settingsPageContainer) settingsPageContainer.hidden = pageId !== 'settings';
    // Update the page heading.
    const pageTitles = {
        dashboard: 'Dashboard',
        timer: 'Timer',
        cubes: 'My Cubes',
        achievements: 'Achievements',
        profile: 'Cubing Profile',
        records: 'Records',
        performance: 'Performance',
        settings: 'Settings'
    };

    pageTitle.textContent = pageTitles[pageId] || 'CubeTrack';

    // Re-render achievements when the page is opened. The HTML fragment may be
    // inserted after the first solve load, so initialise only once its elements exist.
    if (pageId === 'achievements') {
        try {
            await loadAchievementsPage();
            if (allSolves.length) setupAchievements(allSolves, currentUserId);
            const achievementsContainer = document.getElementById('achievements-page-container');
            if (achievementsContainer) achievementsContainer.hidden = false;
            const achievementsMarkup = document.getElementById('achievements-page');
            if (achievementsMarkup) achievementsMarkup.hidden = false;
        } catch (error) {
            console.error('Achievements loading error:', error);
            dashboardMessage.textContent = 'Unable to load Achievements: ' + error.message;
        }
    }

    // Load Performance on demand, using the solve history already fetched from Supabase.
    if (pageId === 'performance') {
        try { await loadPerformancePage(); }
        catch (error) {
            console.error('Performance loading error:', error);
            dashboardMessage.textContent = 'Unable to load Performance: ' + error.message;
        }
    }

    dashboardMessage.textContent =
        pageId === 'dashboard'
            ? `${allSolves.length.toLocaleString()} solves loaded.`
            : '';

    if (pageId === 'settings') {
        try { await loadSettingsPage(); }
        catch (error) {
            console.error('Settings loading error:', error);
            dashboardMessage.textContent = 'Unable to load Settings: ' + error.message;
        }
    }

    if (pageId === 'profile') {
    try {
        await loadProfilePage();

        const profileContainer = document.getElementById('profile-page-container');

        if (profileContainer) {
            profileContainer.hidden = false;
        }

    } catch (error) {
        console.error('Profile loading error:', error);
        dashboardMessage.textContent =
            'Unable to load profile: ' + error.message;
    }
}

    if (pageId === 'records') {
        try {
            await loadRecordsPage();
        } catch (error) {
            console.error('Records loading error:', error);
            dashboardMessage.textContent = 'Unable to load Records: ' + error.message;
        }
    }

    // Load My Cubes only when selected.
    if (pageId === 'cubes') {
        try {
            await loadCubesPage();

            const cubesPage = document.getElementById('cubes-page');

            if (cubesPage) {
                cubesPage.hidden = false;
            }

        } catch (error) {
            console.error('My Cubes loading error:', error);

            const mainContent = document.querySelector('.main-content');

            let errorMessage = document.getElementById('cubes-load-error');

            if (!errorMessage) {
                errorMessage = document.createElement('div');
                errorMessage.id = 'cubes-load-error';
                errorMessage.className = 'cube-empty-state';
                mainContent.appendChild(errorMessage);
            }

            errorMessage.innerHTML = `
                <h3>Unable to load My Cubes</h3>
                <p>${String(error.message).replace(/[&<>"']/g, character => ({
                    '&': '&amp;',
                    '<': '&lt;',
                    '>': '&gt;',
                    '"': '&quot;',
                    "'": '&#039;'
                })[character])}</p>
            `;
        }
    }

    // Hide the Cubes page when navigating elsewhere.
    const cubesPage = document.getElementById('cubes-page');

    if (cubesPage && pageId !== 'cubes') {
        cubesPage.hidden = true;
    }

    const cubesError = document.getElementById('cubes-load-error');

    if (cubesError && pageId !== 'cubes') {
        cubesError.remove();
    }
}

// ------------------------------------------
// ACTIVE EVENT CONNECTION
// ------------------------------------------

function handleActiveEventChange({ session, event, eventId }) {
    console.log('Active session:', session);
    console.log('Active event:', event);
    console.log('Active event ID:', eventId);

    window.dispatchEvent(
        new CustomEvent('cubetrack-event-change', {
            detail: {
                session,
                event,
                eventId
            }
        })
    );
}

// ------------------------------------------
// SHOW APPLICATION
// ------------------------------------------

async function showDashboard(user) {
    authScreen.hidden = true;
    dashboard.hidden = false;

    userEmail.textContent = user.email;
    currentUserId = user.id;

    setupNavigation(handleNavigation);
    await loadDashboardCubeCount();
    await loadAchievementsPage();

    try {
        await setupSessionManager(
            user.id,
            handleActiveEventChange
        );

        handleNavigation('dashboard');

        await loadSolves();

    } catch (error) {
        console.error('Application setup error:', error);

        dashboardMessage.textContent =
            'Unable to load CubeTrack: ' + error.message;
    }
}

// ------------------------------------------
// INITIALISE TIMER
// ------------------------------------------

setupTimer();

// Refresh achievement progress after a timer solve has been saved.
window.addEventListener('cubetrack-solve-saved', async () => {
    try {
        allSolves = await loadAllSolves();
        updateDashboard();
        setupAchievements(allSolves, currentUserId);
        if (profilePageLoaded) await setupProfile(allSolves, currentUserId);
    } catch (error) {
        console.error('Could not refresh achievements after solve:', error);
    }
});

// ------------------------------------------
// AUTHENTICATION
// ------------------------------------------

setupAuth(showDashboard);

async function initialise() {
    try {
        const { data, error } =
            await supabase.auth.getSession();

        if (error) throw error;

        if (data.session) {
            await showDashboard(data.session.user);
        } else {
            showLogin();
        }

    } catch (error) {
        console.error('Initialisation error:', error);

        showLogin();

        dashboardMessage.textContent =
            'Unable to initialise CubeTrack: ' + error.message;
    }
}

await initialise();

// ------------------------------------------
// AUTH STATE CHANGES
// ------------------------------------------

supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT' || !session) {
        setFocusMode(false);
        closeTimerSettings();
        showLogin();
    }
});

// ------------------------------------------
// GLOBAL ESCAPE KEY
// ------------------------------------------

document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
        closeTimerSettings();
        setFocusMode(false);
    }
});

// Keep the dashboard collection total in sync when cubes are added, edited or deleted.
window.addEventListener('cubetrack-cubes-updated', event => {
    const count = event.detail?.count;
    const cubeCountElement = document.getElementById('total-cubes');
    if (cubeCountElement && Number.isFinite(Number(count))) {
        cubeCountElement.textContent = Number(count).toLocaleString();
    }
});
