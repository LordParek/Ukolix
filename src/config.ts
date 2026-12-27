// Obě hodnoty jsou veřejné, data chrání pravidla v databázi. Zkušební verze běží bez nich.
const DEMO = !!(import.meta.env.VITE_DEMO || import.meta.env.VITE_LOCAL);
export const SUPABASE_URL: string = DEMO ? '' : 'https://iqffewaohetyunftlvcx.supabase.co';
export const SUPABASE_KEY: string = DEMO ? '' : 'sb_publishable_ws9MoEthCq5evRlE7Q3SEw_v-1PgqLK';
export const CLOUD = !!SUPABASE_URL && !!SUPABASE_KEY;
