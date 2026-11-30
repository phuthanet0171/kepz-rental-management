import { createBrowserClient } from "@supabase/ssr";
import { createDemoClient } from "../demo/client";
import { isDemo } from "../demo/mode";
import { supabaseKey, supabaseUrl } from "./env";

const realClient = () => createBrowserClient(supabaseUrl, supabaseKey);

export function createClient(): ReturnType<typeof realClient> {
  if (isDemo) return createDemoClient() as unknown as ReturnType<typeof realClient>;
  return realClient();
}
