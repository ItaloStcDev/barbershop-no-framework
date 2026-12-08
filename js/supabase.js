import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SUPABASE_URL = 'https://jrkaouejtpzinqdqbbdt.supabase.co'
const SUPABASE_ANON_KEY = 'sb_publishable_PlmJ0RlbtjUGQmv32216Eg_uXPZtLxV'

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)