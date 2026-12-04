import { readFileSync, existsSync } from "node:fs";

const failures = [];
const read = (path) => {
  if (!existsSync(path)) {
    failures.push(`Missing required file: ${path}`);
    return "";
  }
  return readFileSync(path, "utf8");
};

const browserFiles = ["app.js", "auth-bootstrap.js", "dashboard.js", "config.js", "sw.js"];
for (const path of browserFiles) {
  const source = read(path);
  const dangerousPatterns = [
    { pattern: /SUPABASE_SERVICE_ROLE_KEY/i, label: "service-role environment variable" },
    { pattern: /sb_secret_[a-z0-9_-]+/i, label: "Supabase secret key" },
    { pattern: /postgres(?:ql)?:\/\/[^\s"'<>]+/i, label: "database connection URI" },
    { pattern: /service_role\s*[:=]\s*["']eyJ/i, label: "service-role JWT literal" },
  ];
  for (const item of dangerousPatterns) {
    if (item.pattern.test(source)) failures.push(`${path} contains a possible ${item.label}.`);
  }
}

const shell = read("sw.js");
for (const asset of ["./auth-bootstrap.js", "./dashboard.js", "./config.js", "./app.js"]) {
  if (!shell.includes(asset)) failures.push(`PWA shell cache does not include ${asset}.`);
}

const html = read("index.html");
if (!html.includes('<script src="auth-bootstrap.js"></script>')) {
  failures.push("Independent authentication bootstrap is not loaded before the app module.");
}

const migration = read("supabase/migrations/20261204215015_harden_private_function_execute_grants.sql").toLowerCase();
if (!migration.includes("revoke execute on all functions in schema private from public")) {
  failures.push("Private function PUBLIC execution revocation is missing from the migration.");
}
for (const routine of [
  "private.has_org_role",
  "private.is_platform_super_admin",
  "private.submit_application_recommendation",
  "private.record_application_decision",
]) {
  if (!migration.includes(routine)) failures.push(`Explicit grant for ${routine} is not recorded.`);
}

const checks = read("supabase/checks/security-invariants.sql");
for (const assertion of [
  "All application tables have RLS enabled",
  "Private functions have no PUBLIC execution grant",
  "Application updates are limited to workflow fields",
  "Document updates preserve file identity and location",
  "Decision, recommendation and audit tables reject direct writes",
  "Supervisor decision function blocks self-approval",
]) {
  if (!checks.includes(assertion)) failures.push(`SQL assurance check is missing: ${assertion}`);
}


const mfaMigration = read("supabase/migrations/20261204221823_add_privileged_totp_mfa_enforcement.sql").toLowerCase();
const storageMfaMigration = read("supabase/migrations/20261204222050_extend_privileged_mfa_to_storage.sql").toLowerCase();
for (const assertion of ["auth.mfa_factors", "privileged_accounts_require_aal2_when_totp_enrolled", "privileged_accounts_require_aal2_before_write", "landdesk_mfa_status"]) {
  if (!mfaMigration.includes(assertion)) failures.push("Privileged MFA migration is missing: " + assertion);
}
if (!storageMfaMigration.includes("storage.objects") || !storageMfaMigration.includes("privileged_accounts_require_aal2_when_totp_enrolled")) {
  failures.push("Private Storage MFA enforcement migration is incomplete.");
}

const acceptanceMigration = read("supabase/migrations/20261204220259_create_pilot_acceptance_test_results.sql").toLowerCase();
for (const assertion of ["enable row level security", "grant select, insert", "private.is_platform_super_admin", "private.has_org_role", "result_status in ('passed','failed','blocked')"]) {
  if (!acceptanceMigration.includes(assertion)) failures.push("Pilot acceptance migration is missing: " + assertion);
}
const acceptancePlan = read("docs/ROLE-BASED-ACCEPTANCE-TEST-PLAN.md");
for (const assertion of ["Applicant record isolation", "Auditor is read-only", "Platform Super Admin", "fictional test accounts"]) {
  if (!acceptancePlan.includes(assertion)) failures.push("Acceptance test plan is missing: " + assertion);
}
if (!html.includes('id="pilot-acceptance-nav"') || !html.includes('id="view-pilot-acceptance"')) failures.push("Pilot acceptance navigation or view is missing.");
if (!html.includes('id="security-mfa-nav"') || !html.includes('id="view-security-mfa"') || !html.includes('id="mfa-login-panel"')) failures.push("MFA navigation, settings view or login challenge panel is missing.");
const app = read("app.js");
for (const assertion of ["pilot_acceptance_test_results", "function loadPilotAcceptanceCentre", "function submitPilotAcceptanceResult"]) {
  if (!app.includes(assertion)) failures.push("Pilot acceptance application support is missing: " + assertion);
}

for (const assertion of ["function showLoginMfaGate", "function loadMfaSettings", "function startMfaEnrollment", "function submitLoginMfa", "function submitMfaEnrollment"]) {
  if (!app.includes(assertion)) failures.push("MFA application support is missing: " + assertion);
}
for (const assertion of ["Every RLS table has the privileged AAL2 restrictive policy", "Private Storage access has the privileged AAL2 restrictive policy", "MFA status RPC is authenticated-only"]) {
  if (!checks.includes(assertion)) failures.push("MFA SQL assurance check is missing: " + assertion);
}

if (failures.length) {
  console.error("LandDesk security/release checks failed:");
  for (const failure of failures) console.error(" - " + failure);
  process.exitCode = 1;
} else {
  console.log("LandDesk security/release checks passed: browser secrets scan, PWA/auth bootstrap, private routine grants and SQL assurance coverage.");
}
