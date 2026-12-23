// ------------------------------------------
// CUBETRACK NAVIGATION
// ------------------------------------------

const navigationItems = [
    { id: 'dashboard', label: 'Dashboard', icon: '⌂' },
    { id: 'timer', label: 'Timer', icon: '⏱' },
    { id: 'performance', label: 'Performance', icon: '▥' },
    { id: 'records', label: 'Records', icon: '★' },
    { id: 'cubes', label: 'My Cubes', icon: '▣' },
    { id: 'profile', label: 'Cubing Profile', icon: '♙' },
    { id: 'achievements', label: 'Achievements', icon: '♜' }
];

// ------------------------------------------
// INITIALISE NAVIGATION
// ------------------------------------------

export function setupNavigation(onNavigate) {
    const navigation = document.getElementById('sidebar-navigation');

    if (!navigation) {
        throw new Error('Missing HTML element: #sidebar-navigation');
    }

    navigation.innerHTML = '';

    navigationItems.forEach((item, index) => {
        // Separate core cubing tools from personal/account pages.
        if (index === 5) {
            const divider = document.createElement('div');
            divider.className = 'navigation-divider';
            divider.setAttribute('aria-hidden', 'true');
            navigation.appendChild(divider);
        }

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'navigation-item';
        button.dataset.page = item.id;
        button.innerHTML = `
            <span class="navigation-icon" aria-hidden="true">${item.icon}</span>
            <span class="navigation-label">${item.label}</span>
        `;
        button.addEventListener('click', () => onNavigate(item.id));
        navigation.appendChild(button);
    });
}

// ------------------------------------------
// UPDATE ACTIVE NAVIGATION
// ------------------------------------------

export function setActiveNavigation(pageId) {
    document.querySelectorAll('.navigation-item').forEach(item => {
        item.classList.toggle('active', item.dataset.page === pageId);
    });
}
