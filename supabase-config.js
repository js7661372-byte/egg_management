const SUPABASE_URL = "https://tgkugxwlwcniiqnuncbu.supabase.co";

// Yahan apni existing Publishable Key rakho
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_RsMbCRwtFbkEfAH2SXEwIg_2VbA0or6";

const BUSINESS_ID = "e7941e6e-211f-4bfd-9672-05b72e6076a8";

// Supabase connection
window.supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
);

// Global reference
const supabaseClient = window.supabaseClient;
