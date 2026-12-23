
import { supabase } from '../supabase.js';

const FILE_PATH = `${import.meta.env.BASE_URL}data/cstimer_20261220_124924.txt`;

const SESSION_CONFIG = {
    session1: { name: '2x2', event_code: '222' },
    session2: { name: '3x3 October', event_code: '333' },
    session3: { name: '4x4', event_code: '444' },
    session8: { name: '3x3 December', event_code: '333' },
    session9: { name: '5x5', event_code: '555' },
    session10: { name: '3x3 November', event_code: '333' }
};

function convertPenalty(code) {
    if (code === 0) return 'none';
    if (code === 2000) return '+2';
    if (code === -1) return 'DNF';

    throw new Error(`Unknown csTimer penalty code: ${code}`);
}

async function createFileHash(content) {
    const bytes = new TextEncoder().encode(content);
    const hash = await crypto.subtle.digest('SHA-256', bytes);

    return Array.from(new Uint8Array(hash))
        .map(byte => byte.toString(16).padStart(2, '0'))
        .join('');
}

export async function importCSTimer() {
    const response = await fetch(FILE_PATH);

    if (!response.ok) {
        throw new Error(
            `Could not find csTimer file. HTTP ${response.status}`
        );
    }

const content = await response.text();

console.log('File response status:', response.status);
console.log('File size:', content.length, 'characters');
console.log('First 50 characters:', content.slice(0, 50));

if (!content.trim()) {
    throw new Error('The csTimer file is empty.');
}

let original;

try {
    original = JSON.parse(content);
} catch (error) {
    throw new Error(
        'The csTimer file is not valid JSON. Check the file contents.'
    );
}

    const sessions = [];

    for (const [key, config] of Object.entries(SESSION_CONFIG)) {
        const rawSolves = original[key];

        if (!Array.isArray(rawSolves)) {
            throw new Error(`Missing or invalid session: ${key}`);
        }

        const solves = rawSolves.map((solve, index) => {
            if (!Array.isArray(solve[0]) || solve[0].length < 2) {
                throw new Error(`Invalid solve in ${key}, index ${index}`);
            }

            return {
                index,
                time_ms: Number(solve[0][1]),
                penalty: convertPenalty(Number(solve[0][0])),
                scramble: solve[1] ?? '',
                comment: solve[2] ?? '',
                timestamp: solve[3] ?? null
            };
        });

        sessions.push({
            key,
            name: config.name,
            event_code: config.event_code,
            solves
        });
    }

    const totalSolves = sessions.reduce(
        (total, session) => total + session.solves.length,
        0
    );

    if (totalSolves !== 3383) {
        throw new Error(
            `Expected 3383 solves but found ${totalSolves}. Import cancelled.`
        );
    }

    const fileHash = await createFileHash(content);

    console.log('Sessions prepared:', sessions.length);
    console.log('Solves prepared:', totalSolves);
console.log('Session breakdown:');

sessions.forEach(session => {
    console.log(
        session.name,
        session.event_code,
        session.solves.length
    );
});

    const { data, error } = await supabase.rpc(
        'import_cstimer_data',
        {
            p_sessions: sessions,
            p_file_hash: fileHash,
            p_filename: 'cstimer_20261220_124924.txt'
        }
    );

    if (error) {
        throw error;
    }

    return data;
}
