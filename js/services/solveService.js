
import { supabase } from '../supabase.js';

// ------------------------------------------
// LOAD ALL USER SOLVES
// ------------------------------------------

export async function loadAllSolves() {
    const allSolves = [];

    const pageSize = 1000;
    let start = 0;
    let finished = false;

    while (!finished) {
        const { data, error } = await supabase
            .from('solves')
            .select(`
                time_ms,
                penalty,
                solved_at,
                created_at,
                event_id,
                events (
                    code,
                    name
                )
            `)
            .order('solved_at', {
                ascending: true,
                nullsFirst: false
            })
            .order('created_at', {
                ascending: true
            })
            .range(start, start + pageSize - 1);

        if (error) {
            throw error;
        }

        allSolves.push(...(data || []));

        if (!data || data.length < pageSize) {
            finished = true;
        } else {
            start += pageSize;
        }
    }

    console.log('Total solves loaded:', allSolves.length);

    return allSolves;
}
