// Vyplní se po založení účtu na Supabase. Obě hodnoty jsou veřejné, data chrání pravidla v databázi.
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? '';
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? '';
export const CLOUD = !!SUPABASE_URL && !!SUPABASE_KEY;
