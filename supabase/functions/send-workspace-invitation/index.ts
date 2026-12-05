import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const APP_URL = "https://koromaalhajiabu.github.io/salone-onestop-landdesk/";
const ALLOWED_ORIGIN = "https://koromaalhajiabu.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Method not allowed." }, 405);
  if (req.headers.get("origin") !== ALLOWED_ORIGIN) return response({ error: "Origin not allowed." }, 403);
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return response({ error: "Sign in as a Platform Super Admin." }, 401);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) throw new Error("Required Supabase function environment variables are missing.");

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const token = authorization.slice("Bearer ".length);
    const { data: userData, error: userError } = await userClient.auth.getUser(token);
    if (userError || !userData.user?.email) return response({ error: "A valid signed-in account is required." }, 401);

    const payload = await req.json();
    const organizationId = String(payload.organization_id || "");
    const email = String(payload.email || "").trim().toLowerCase();
    const role = String(payload.role || "");
    if (!organizationId || !email || !role) return response({ error: "Workspace, email and role are required." }, 400);

    const { data: invitation, error: invitationError } = await userClient.rpc("platform_create_workspace_invitation", {
      p_organization_id: organizationId, p_email: email, p_role: role,
    });
    if (invitationError) return response({ error: invitationError.message }, 403);

    const invitationUrl = new URL(APP_URL);
    invitationUrl.searchParams.set("invite", invitation.token);
    invitationUrl.searchParams.set("set_password", "1");
    const adminClient = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error: emailError } = await adminClient.auth.admin.inviteUserByEmail(email, {
      redirectTo: invitationUrl.toString(),
      data: { workspace_name: invitation.workspace, workspace_role: role },
    });

    return response({
      success: true, email: invitation.email, role: invitation.role,
      workspace: invitation.workspace, expires_at: invitation.expires_at,
      invitation_url: invitationUrl.toString(), email_sent: !emailError,
      email_delivery_note: emailError
        ? "Supabase Auth did not send an invitation email. Share this secure link privately with the verified account holder."
        : "Supabase Auth invitation email submitted.",
    });
  } catch (error) {
    return response({ error: error instanceof Error ? error.message : "Invitation could not be created." }, 500);
  }
});
