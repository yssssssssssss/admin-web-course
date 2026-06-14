import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const requireEnv = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
};

const createSupabaseClient = (supabaseUrl: string, supabaseKey: string): SupabaseClient =>
  createClient(supabaseUrl, supabaseKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });

let publicClient: SupabaseClient | null = null;
let serviceClient: SupabaseClient | null = null;

export const getSupabasePublicClient = () => {
  if (!publicClient) {
    publicClient = createSupabaseClient(
      requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
      requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    );
  }
  return publicClient;
};

export const getSupabaseServiceClient = () => {
  if (typeof window !== "undefined") {
    throw new Error("getSupabaseServiceClient must only be used on the server");
  }
  if (!serviceClient) {
    serviceClient = createSupabaseClient(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"));
  }
  return serviceClient;
};

