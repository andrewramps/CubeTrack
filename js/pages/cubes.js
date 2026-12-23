import {
    loadCubes,
    loadCubeEvents,
    addCube,
    updateCube,
    deleteCube,
    uploadCubeImage,
    deleteCubeImage
} from '../services/cubeService.js';

// ==========================================
// STATE
// ==========================================

let currentUserId = null;
let cubes = [];
let events = [];
let isInitialised = false;


const WCA_EVENT_CODES = [
    '222',
    '333',
    '444',
    '555',
    '666',
    '777',
    '333bf',
    '333fm',
    '333oh',
    '444bf',
    '555bf',
    '333mbf',
    'clock',
    'minx',
    'pyram',
    'skewb',
    'sq1'
];


const $ = id => document.getElementById(id);

// ==========================================
// HELPERS
// ==========================================

function escapeHTML(value = '') {
    return String(value).replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    })[character]);
}

function formatPrice(value) {
    if (value === null || value === '' || value === undefined) {
        return 'Price not recorded';
    }

    return new Intl.NumberFormat('en-GB', {
        style: 'currency',
        currency: 'GBP'
    }).format(Number(value));
}


function formatEvent(code) {
    const labels = {
        '222': '2×2',
        '333': '3×3',
        '444': '4×4',
        '555': '5×5',
        '666': '6×6',
        '777': '7×7',
        '333bf': '3×3 Blindfolded',
        '333fm': '3×3 Fewest Moves',
        '333oh': '3×3 One-Handed',
        '444bf': '4×4 Blindfolded',
        '555bf': '5×5 Blindfolded',
        '333mbf': '3×3 Multi-Blind',
        'clock': 'Clock',
        'minx': 'Megaminx',
        'pyram': 'Pyraminx',
        'skewb': 'Skewb',
        'sq1': 'Square-1'
    };

    return labels[code] || code || 'Unassigned';
}

function getCubeEventCode(cube) {
    return cube.events?.code || (cube.custom_event_name ? '__custom__' : '');
}

function getCubeEventName(cube) {
    if (cube.custom_event_name) {
        return cube.custom_event_name;
    }

    if (cube.events?.code) {
        return formatEvent(cube.events.code);
    }

    return cube.events?.name || 'Unassigned';
}

// ==========================================
// LOAD COLLECTION
// ==========================================

async function refreshCubes() {
    try {
        cubes = await loadCubes(currentUserId);

        renderCubes();
        updateCubeOverview();

        window.dispatchEvent(
            new CustomEvent('cubetrack-cubes-updated', {
                detail: { count: cubes.length }
            })
        );

    } catch (error) {
        console.error('Unable to load cubes:', error);

        $('cube-grid').innerHTML = `
            <div class="cube-empty-state">
                <h3>Unable to load your collection</h3>
                <p>${escapeHTML(error.message)}</p>
            </div>
        `;
    }
}

// ==========================================
// LOAD EVENT OPTIONS
// ==========================================


async function loadEvents() {
    events = await loadCubeEvents();

    const formSelect = $('cube-event');
    const filterSelect = $('cube-event-filter');

    const wcaEvents = WCA_EVENT_CODES
        .map(code => events.find(event => event.code === code))
        .filter(Boolean);

    const otherEvents = events.filter(
        event => !WCA_EVENT_CODES.includes(event.code)
    );

    formSelect.innerHTML = `
        <option value="">Choose an event</option>

        <optgroup label="WCA Events">
            ${wcaEvents.map(event => `
                <option value="${escapeHTML(event.id)}">
                    ${escapeHTML(formatEvent(event.code))}
                </option>
            `).join('')}
        </optgroup>

        ${otherEvents.length ? `
            <optgroup label="Other Events">
                ${otherEvents.map(event => `
                    <option value="${escapeHTML(event.id)}">
                        ${escapeHTML(event.name)}
                    </option>
                `).join('')}
            </optgroup>
        ` : ''}

        <optgroup label="Custom">
            <option value="__custom__">Other — enter your own event</option>
        </optgroup>
    `;

    filterSelect.innerHTML = `
        <option value="all">All events</option>

        <optgroup label="WCA Events">
            ${wcaEvents.map(event => `
                <option value="${escapeHTML(event.code)}">
                    ${escapeHTML(formatEvent(event.code))}
                </option>
            `).join('')}
        </optgroup>

        ${otherEvents.length ? `
            <optgroup label="Other Events">
                ${otherEvents.map(event => `
                    <option value="${escapeHTML(event.code)}">
                        ${escapeHTML(event.name)}
                    </option>
                `).join('')}
            </optgroup>
        ` : ''}

        <optgroup label="Custom">
            <option value="__custom__">Custom events</option>
        </optgroup>
    `;
}


// ==========================================
// COLLECTION STATISTICS
// ==========================================

function updateCubeOverview() {
    $('cube-count').textContent = cubes.length;

    const brands = new Set(
        cubes.map(cube => cube.brand?.trim().toLowerCase()).filter(Boolean)
    );

    const eventCodes = new Set(
        cubes.map(getCubeEventCode).filter(Boolean)
    );

    $('cube-brand-count').textContent = brands.size;
    $('cube-event-count').textContent = eventCodes.size;

    const dashboardCount = $('total-cubes');

    if (dashboardCount) {
        dashboardCount.textContent = cubes.length.toLocaleString();
    }
        const totalValue = cubes.reduce((total, cube) => {
        const price = Number(cube.purchase_price);
        return total + (Number.isFinite(price) ? price : 0);
    }, 0);

    $('cube-total-value').textContent = formatPrice(totalValue);
}

// ==========================================
// FILTER AND SORT
// ==========================================

function getVisibleCubes() {
    const search = $('cube-search').value.trim().toLowerCase();
    const eventFilter = $('cube-event-filter').value;
    const sort = $('cube-sort').value;

    let visible = [...cubes];

    if (search) {
        visible = visible.filter(cube => [
            cube.name,
            cube.brand,
            cube.model,
            cube.notes,
            cube.coating,
            cube.magnetisation,
            cube.custom_event_name
        ].some(value => String(value || '').toLowerCase().includes(search)));
    }

    if (eventFilter !== 'all') {
    visible = visible.filter(
        cube => getCubeEventCode(cube) === eventFilter
    );
}

    if (sort === 'name') {
        visible.sort((a, b) => a.name.localeCompare(b.name));
    }

    if (sort === 'brand') {
        visible.sort((a, b) => (a.brand || '').localeCompare(b.brand || ''));
    }

   if (sort === 'event') {
    visible.sort((a, b) =>
        getCubeEventName(a).localeCompare(
            getCubeEventName(b)
        )
    );
}

    if (sort === 'newest') {
        visible.sort(
            (a, b) => new Date(b.created_at) - new Date(a.created_at)
        );
    }

    return visible;
}

// ==========================================
// RENDER COLLECTION
// ==========================================

function renderCubes() {
    const grid = $('cube-grid');
    const visible = getVisibleCubes();

    $('cubes-results-count').textContent =
        `${visible.length} ${visible.length === 1 ? 'cube' : 'cubes'}`;

    if (!visible.length) {
        grid.innerHTML = `
            <div class="cube-empty-state">
                <h3>${cubes.length ? 'No matching cubes' : 'Your collection is empty'}</h3>
                <p>
                    ${cubes.length
                        ? 'Try changing your search or filters.'
                        : 'Add your first cube to start building your collection.'}
                </p>
            </div>
        `;
        return;
    }

    grid.innerHTML = visible.map(cube => `
        <article class="cube-card" data-id="${escapeHTML(cube.id)}">

            <div class="cube-card-image">
                ${cube.image_url
                    ? `<img src="${escapeHTML(cube.image_url)}"
                            alt="${escapeHTML(cube.name)}"
                            loading="lazy">`
                    : `<div class="cube-image-placeholder">▣</div>`
                }

                ${cube.is_primary
                    ? '<span class="cube-primary-label">Primary</span>'
                    : ''
                }
            </div>

            <div class="cube-card-content">

                <div class="cube-card-heading">
                    <div>
                        <p class="cube-card-brand">${escapeHTML(cube.brand || '')}</p>
                        <h3>${escapeHTML(cube.name)}</h3>
                    </div>

                    <button
                        class="cube-favourite-button ${cube.is_favourite ? 'active' : ''}"
                        type="button"
                        data-action="favourite"
                        data-id="${escapeHTML(cube.id)}"
                        aria-label="${cube.is_favourite ? 'Remove favourite' : 'Add favourite'}">
                        ${cube.is_favourite ? '★' : '☆'}
                    </button>
                </div>

                <p class="cube-card-model">
                    ${escapeHTML(cube.model || '')}
                </p>

                <div class="cube-card-details">
                   <span>${escapeHTML(getCubeEventName(cube))}</span>
                    ${cube.coating
                        ? `<span>${escapeHTML(cube.coating)}</span>`
                        : ''
                    }
                    ${cube.magnetisation
                        ? `<span>${escapeHTML(cube.magnetisation)}</span>`
                        : ''
                    }
                </div>

                <div class="cube-card-footer">
                    <strong>${escapeHTML(formatPrice(cube.purchase_price))}</strong>

                    <div class="cube-card-actions">
                        <button
    type="button"
    class="cube-primary-button ${cube.is_primary ? 'active' : ''}"
    data-action="primary"
    data-id="${escapeHTML(cube.id)}"
    title="${cube.is_primary ? 'Primary cube' : 'Set as primary'}">
    ★
</button>

                        <button type="button" data-action="edit" data-id="${escapeHTML(cube.id)}">
                            Edit
                        </button>

                        <button type="button" data-action="delete" data-id="${escapeHTML(cube.id)}">
                            Delete
                        </button>
                    </div>
                </div>

            </div>
        </article>
    `).join('');
}

// ==========================================
// FORM
// ==========================================


function openCubeForm(cube = null) {
    $('cube-form').reset();

    $('cube-id').value = cube?.id || '';
    $('cube-form-title').textContent =
        cube ? 'Edit cube' : 'Add a cube';

    $('cube-name').value = cube?.name || '';
    $('cube-brand').value = cube?.brand || '';
    $('cube-model').value = cube?.model || '';

    $('cube-event').value = cube?.custom_event_name
        ? '__custom__'
        : (cube?.event_id || '');

    $('custom-event-name').value =
        cube?.custom_event_name || '';

    $('custom-event-field').hidden =
        !cube?.custom_event_name;

    $('cube-purchase-date').value =
        cube?.purchase_date || '';

    $('cube-price').value =
        cube?.purchase_price ?? '';

    $('cube-notes').value = cube?.notes || '';

    // Keep existing image visible when editing
    const preview = $('cube-image-preview');
    const previewImage = $('cube-preview-img');

    if (cube?.image_url) {
        previewImage.src = cube.image_url;
        preview.hidden = false;
    } else {
        previewImage.src = '';
        preview.hidden = true;
    }

    $('remove-cube-image').dataset.remove = 'false';

    $('cube-form-popup').hidden = false;
    $('cube-name').focus();
}


function closeCubeForm() {
    $('cube-form-popup').hidden = true;
}


async function handleCubeFormSubmit(event) {
    event.preventDefault();

    const cubeId = $('cube-id').value;
    const existingCube = cubes.find(cube => cube.id === cubeId);

    const selectedEvent = $('cube-event').value;
    const isCustomEvent = selectedEvent === '__custom__';
    const customEventName = $('custom-event-name').value.trim();

    if (isCustomEvent && !customEventName) {
        alert('Please enter a name for your custom event.');
        return;
    }

    const cubeData = {
        name: $('cube-name').value.trim(),
        brand: $('cube-brand').value.trim(),
        model: $('cube-model').value.trim() || null,
        event_id: isCustomEvent ? null : (selectedEvent || null),
        custom_event_name: isCustomEvent ? customEventName : null,
        purchase_date: $('cube-purchase-date').value || null,
        purchase_price: $('cube-price').value
            ? Number($('cube-price').value)
            : null,
        notes: $('cube-notes').value.trim() || null
    };

    if (!cubeData.name || !cubeData.brand) return;

    const saveButton = $('cube-form')
        .querySelector('[type="submit"]');

    const selectedImage = $('cube-image').files[0];
    const removeImage =
        $('remove-cube-image').dataset.remove === 'true';

    saveButton.disabled = true;
    saveButton.textContent = 'Saving...';

    let uploadedImagePath = null;

    try {
        let savedCube;

        if (cubeId) {
            savedCube = await updateCube(
                currentUserId,
                cubeId,
                cubeData
            );
        } else {
            savedCube = await addCube(
                currentUserId,
                cubeData
            );
        }

        // Upload a newly selected image
        if (selectedImage) {
            const uploaded = await uploadCubeImage(
                currentUserId,
                savedCube.id,
                selectedImage
            );

            uploadedImagePath = uploaded.image_path;

            savedCube = await updateCube(
                currentUserId,
                savedCube.id,
                uploaded
            );

            // Remove the old image after the new one is saved
            if (existingCube?.image_path) {
                await deleteCubeImage(existingCube.image_path);
            }
        }

        // Remove image only when explicitly requested
        else if (removeImage && existingCube?.image_path) {
            await deleteCubeImage(existingCube.image_path);

            savedCube = await updateCube(
                currentUserId,
                savedCube.id,
                {
                    image_url: null,
                    image_path: null
                }
            );
        }

        closeCubeForm();
        await refreshCubes();

    } catch (error) {
        console.error('Unable to save cube:', error);

        // Avoid leaving an uploaded file behind if saving its URL fails
        if (uploadedImagePath) {
            try {
                await deleteCubeImage(uploadedImagePath);
            } catch (cleanupError) {
                console.error('Image cleanup failed:', cleanupError);
            }
        }

        alert('Unable to save cube: ' + error.message);

    } finally {
        saveButton.disabled = false;
        saveButton.textContent = 'Save cube';
    }
}


// ==========================================
// CARD ACTIONS
// ==========================================

async function handleCardAction(event) {
    const button = event.target.closest('[data-action]');
    if (!button) return;

    const cube = cubes.find(item => item.id === button.dataset.id);
    if (!cube) return;

    const action = button.dataset.action;

    try {
        if (action === 'edit') {
            openCubeForm(cube);
            return;
        }

        if (action === 'delete') {
            const confirmed = confirm(
                `Are you sure you want to delete ${cube.name}?`
            );

            if (!confirmed) return;

            await deleteCube(currentUserId, cube.id);
        }

        if (action === 'favourite') {
            await updateCube(currentUserId, cube.id, {
                is_favourite: !cube.is_favourite
            });
        }

        if (action === 'primary') {
            await updateCube(currentUserId, cube.id, {
                is_primary: !cube.is_primary
            });
        }

        await refreshCubes();

    } catch (error) {
        console.error('Cube action failed:', error);
        alert('Unable to update cube: ' + error.message);
    }
}


function setupCubeImagePreview() {
    $('cube-image').addEventListener('change', () => {
        const file = $('cube-image').files[0];

        if (!file) return;

        const preview = $('cube-image-preview');
        const image = $('cube-preview-img');

        image.src = URL.createObjectURL(file);
        preview.hidden = false;

        $('remove-cube-image').dataset.remove = 'false';
    });

    $('remove-cube-image').addEventListener('click', () => {
        $('cube-image').value = '';

        $('cube-preview-img').src = '';
        $('cube-image-preview').hidden = true;

        $('remove-cube-image').dataset.remove = 'true';
    });
}

// ==========================================
// INITIALISE PAGE
// ==========================================

export async function setupCubes(userId) {
    if (!userId) {
        throw new Error('A signed-in user is required to load cubes.');
    }

    currentUserId = userId;

    if (!isInitialised) {
        setupCubeImagePreview();
        $('cube-event').addEventListener('change', () => {
    const isCustom = $('cube-event').value === '__custom__';

    $('custom-event-field').hidden = !isCustom;

    if (isCustom) {
        $('custom-event-name').focus();
    } else {
        $('custom-event-name').value = '';
    }
});

        $('add-cube-button').addEventListener('click', () => openCubeForm());

        $('close-cube-form').addEventListener('click', closeCubeForm);
        $('cancel-cube-form').addEventListener('click', closeCubeForm);

        $('cube-form').addEventListener('submit', handleCubeFormSubmit);
        $('cube-grid').addEventListener('click', handleCardAction);

        $('cube-search').addEventListener('input', renderCubes);
        $('cube-event-filter').addEventListener('change', renderCubes);
        $('cube-sort').addEventListener('change', renderCubes);

        $('cube-form-popup').addEventListener('click', event => {
            if (event.target === $('cube-form-popup')) {
                closeCubeForm();
            }
        });

        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                closeCubeForm();
            }
        });

        isInitialised = true;
    }

    await loadEvents();
    await refreshCubes();
}
