
import { supabase } from '../supabase.js';

const IMAGE_BUCKET = 'cube-images';

// ==========================================
// LOAD CUBES
// ==========================================

export async function loadCubes(userId) {
    const { data, error } = await supabase
        .from('cubes')
        .select(`
            *,
            events (
                id,
                code,
                name
            )
        `)
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

    if (error) throw error;

    return data || [];
}

// ==========================================
// LOAD EVENTS
// ==========================================

export async function loadCubeEvents() {
    const { data, error } = await supabase
        .from('events')
        .select('id, code, name')
        .order('name');

    if (error) throw error;

    return data || [];
}

// ==========================================
// UPLOAD CUBE IMAGE
// ==========================================

export async function uploadCubeImage(userId, cubeId, file) {
    if (!file) return null;

    const allowedTypes = [
        'image/jpeg',
        'image/png',
        'image/webp'
    ];

    if (!allowedTypes.includes(file.type)) {
        throw new Error('Please upload a JPG, PNG or WebP image.');
    }

    if (file.size > 5 * 1024 * 1024) {
        throw new Error('Image must be smaller than 5MB.');
    }

    const extension = file.type === 'image/jpeg'
        ? 'jpg'
        : file.type.split('/')[1];

    const filePath =
        `${userId}/${cubeId}/${crypto.randomUUID()}.${extension}`;

    const { error: uploadError } = await supabase.storage
        .from(IMAGE_BUCKET)
        .upload(filePath, file, {
            contentType: file.type,
            upsert: false
        });

    if (uploadError) throw uploadError;

    const { data } = supabase.storage
        .from(IMAGE_BUCKET)
        .getPublicUrl(filePath);

    return {
        image_url: data.publicUrl,
        image_path: filePath
    };
}

// ==========================================
// DELETE CUBE IMAGE
// ==========================================

export async function deleteCubeImage(imagePath) {
    if (!imagePath) return;

    const { error } = await supabase.storage
        .from(IMAGE_BUCKET)
        .remove([imagePath]);

    if (error) throw error;
}

// ==========================================
// ADD CUBE
// ==========================================

export async function addCube(userId, cube) {
    const { data, error } = await supabase
        .from('cubes')
        .insert({
            user_id: userId,
            ...cube
        })
        .select()
        .single();

    if (error) throw error;

    return data;
}

// ==========================================
// UPDATE CUBE
// ==========================================

export async function updateCube(userId, cubeId, updates) {
    const { data, error } = await supabase
        .from('cubes')
        .update({
            ...updates,
            updated_at: new Date().toISOString()
        })
        .eq('id', cubeId)
        .eq('user_id', userId)
        .select()
        .single();

    if (error) throw error;

    return data;
}

// ==========================================
// DELETE CUBE
// ==========================================

export async function deleteCube(userId, cubeId) {
    const { data: cube, error: fetchError } = await supabase
        .from('cubes')
        .select('image_path')
        .eq('id', cubeId)
        .eq('user_id', userId)
        .single();

    if (fetchError) throw fetchError;

    const { error } = await supabase
        .from('cubes')
        .delete()
        .eq('id', cubeId)
        .eq('user_id', userId);

    if (error) throw error;

    if (cube?.image_path) {
        await deleteCubeImage(cube.image_path);
    }

    return true;
}
