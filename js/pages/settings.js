import { supabase } from '../supabase.js';

const THEME_KEY = 'cubetrack-theme-v1';
const $ = id => document.getElementById(id);
let initialized = false;

function downloadFile(name, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

function applyTheme(theme) {
    const safeTheme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = safeTheme;
    localStorage.setItem(THEME_KEY, safeTheme);
    document.querySelectorAll('[data-theme-choice]').forEach(button => {
        button.classList.toggle('selected', button.dataset.themeChoice === safeTheme);
    });
}

export async function setupSettings({ user, solves, onSignOut }) {
    if (initialized) {
        $('settings-email').textContent = user?.email || 'Unavailable';
        $('settings-user-id').textContent = user?.id || 'Unavailable';
        return;
    }
    initialized = true;

    $('settings-email').textContent = user?.email || 'Unavailable';
    $('settings-user-id').textContent = user?.id || 'Unavailable';

    const storedTheme = localStorage.getItem(THEME_KEY) || 'dark';
    applyTheme(storedTheme);

    document.querySelectorAll('.settings-nav-item').forEach(button => {
        button.addEventListener('click', () => {
            const target = button.dataset.section;
            document.querySelectorAll('.settings-nav-item').forEach(item =>
                item.classList.toggle('active', item === button)
            );
            document.querySelectorAll('.settings-panel').forEach(panel => {
                panel.hidden = panel.dataset.panel !== target;
                panel.classList.toggle('active', !panel.hidden);
            });
        });
    });

    document.querySelectorAll('[data-theme-choice]').forEach(button => {
        button.addEventListener('click', () => applyTheme(button.dataset.themeChoice));
    });

    $('open-timer-settings')?.addEventListener('click', () => {
        const popup = $('timer-settings-popup');
        if (popup) popup.hidden = false;
    });

    $('export-solves')?.addEventListener('click', () => {
        const headers = ['event','time_ms','penalty','solved_at','created_at'];
        const escape = value => {
            const text = value == null ? '' : String(value);
            return /[",\\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
        };
        const rows = (solves || []).map(solve => [
            solve.events?.code || solve.event_code || '',
            solve.time_ms,
            solve.penalty || 'none',
            solve.solved_at || '',
            solve.created_at || ''
        ]);
        const csv = [headers, ...rows].map(row => row.map(escape).join(',')).join('\\r\\n');
        downloadFile('cubetrack-solves.csv', csv, 'text/csv;charset=utf-8');
    });

    $('export-backup')?.addEventListener('click', () => {
        const backup = {
            format: 'cubetrack-solve-backup',
            version: 1,
            exported_at: new Date().toISOString(),
            user_id: user?.id || null,
            solve_count: (solves || []).length,
            solves: solves || []
        };
        downloadFile('cubetrack-backup.json', JSON.stringify(backup, null, 2), 'application/json');
    });

    $('settings-signout')?.addEventListener('click', async () => {
        if (!confirm('Sign out of CubeTrack?')) return;
        const { error } = await supabase.auth.signOut();
        if (error) {
            alert(`Unable to sign out: ${error.message}`);
            return;
        }
        onSignOut?.();
    });
}
