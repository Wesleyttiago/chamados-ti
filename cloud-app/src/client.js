import { createClient } from "@supabase/supabase-js";
import { createCloudServices } from "../../src/cloud/services.js";
const url=import.meta.env.VITE_SUPABASE_URL;
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const configured=Boolean(url&&key&&key.startsWith("sb_publishable_")&&!key.includes("REPLACE_ME"));
export const client=configured?createClient(url,key,{auth:{flowType:"pkce",persistSession:true,storage:window.sessionStorage,autoRefreshToken:true,detectSessionInUrl:true}}):null;
export const api=client?createCloudServices(client):null;
export async function loadIdentityProviders(signal) {
  const response = await fetch(new URL("/auth/v1/settings", url), {
    headers: { apikey: key },
    cache: "no-store",
    signal,
  });
  if (!response.ok) throw new Error("Não foi possível consultar os provedores.");
  const { external } = await response.json();
  return { google: external?.google === true, azure: external?.azure === true };
}
export const redirectTo=window.location.origin+window.location.pathname;
export async function unwrap(request){const {data,error}=await request;if(error)throw error;return data;}
