import { createClient } from "npm:@supabase/supabase-js@2.58.0";

const ALLOWED_ORIGIN = "https://koromaalhajiabu.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Method not allowed." }, 405);
  if (req.headers.get("origin") !== ALLOWED_ORIGIN) return respond({ error: "Origin not allowed." }, 403);

  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return respond({ error: "Sign in as the Platform Super Admin." }, 401);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const publishableKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !publishableKey || !serviceRoleKey) {
      throw new Error("Required Supabase Edge Function environment variables are missing.");
    }

    const userClient = createClient(url, publishableKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const token = authorization.slice("Bearer ".length);
    const { data: caller, error: callerError } = await userClient.auth.getUser(token);
    if (callerError || !caller.user) return respond({ error: "A valid signed-in account is required." }, 401);

    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const action = String(body.action || "");
    const reason = String(body.reason || "").trim();
    if (!email || !["suspend", "restore"].includes(action) || reason.length < 10 || reason.length > 500) {
      return respond({ error: "Provide a registered email, a valid action and a reason between 10 and 500 characters." }, 400);
    }

    // This RPC verifies Platform Super Admin authority and a verified TOTP/AAL2
    // session, then changes the database gate and writes the immutable audit row.
    const status = action === "suspend" ? "suspended" : "active";
    const { data: change, error: changeError } = await userClient.rpc("platform_set_user_access", {
      p_email: email,
      p_status: status,
      p_reason: reason,
    });
    if (changeError) return respond({ error: changeError.message }, 403);

    // The database access gate takes effect immediately for app tables and RLS.
    // Auth ban also prevents new sign-ins and refreshes; an already-issued JWT
    // is still bounded by the database gate until its expiry.
    const adminClient = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: authError } = await adminClient.auth.admin.updateUserById(
      String(change.user_id),
      { ban_duration: action === "suspend" ? "876000h" : "none" },
    );

    if (authError) {
      return respond({
        success: true,
        email: change.email,
        status,
        database_access_updated: true,
        authentication_ban_updated: false,
        warning: action === "suspend"
          ? "Database access is suspended, but Supabase Auth did not apply the sign-in ban. Existing and new sign-in attempts remain blocked at the application database layer."
          : "Database access is restored, but Supabase Auth did not clear the account ban. The account may remain unable to sign in until the Auth ban is cleared.",
      }, 200);
    }

    return respond({
      success: true,
      email: change.email,
      status,
      database_access_updated: true,
      authentication_ban_updated: true,
      message: action === "suspend"
        ? "Account suspended. Database access is denied and Supabase Auth sign-in/refresh is banned."
        : "Account restored. Database access is active and the Supabase Auth ban is cleared.",
    });
  } catch (error) {
    return respond({ error: error instanceof Error ? error.message : "Account access could not be changed." }, 500);
  }
});
