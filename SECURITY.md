# Security Policy

LandDesk is a pilot/proposal-stage application (see the Pilot Boundary
section of [docs/SECURITY-AND-RELIABILITY-ASSURANCE.md](docs/SECURITY-AND-RELIABILITY-ASSURANCE.md)).
It has not been penetration tested by an independent third party and is not
authorized to hold real applicant, land-title, identity, or compensation
records. This policy exists so that a genuine vulnerability is reported and
fixed quickly during the pilot and evaluation period, before any such
authorization is considered.

## Reporting a vulnerability

Please report suspected security vulnerabilities **privately** — do not open
a public GitHub issue, pull request, or discussion describing the
vulnerability, since that discloses it to everyone before a fix ships.

Email: **koromaalhajiabu0@gmail.com**
Subject line: `LandDesk security report`

Please include, as applicable:
- A description of the vulnerability and its potential impact.
- Steps to reproduce it (a proof-of-concept is welcome, but please use only
  fictional/synthetic data — this project asks everyone, including
  reporters, not to upload real personal, identity, or land-title data).
- The affected URL, file, or database object.
- Whether you have already shared this report anywhere else.

You will receive an acknowledgement within **5 business days**. This is a
single-maintainer project, so please allow time for a fix; a rough timeline
will be shared once the report is triaged.

## Scope

In scope:
- The LandDesk frontend (`index.html`, `app.js`, `dashboard.js`,
  `project-operations.js`, `auth-bootstrap.js`, `config.js`, `sw.js`).
- The Supabase backend as defined by `supabase/migrations/**` and
  `supabase/functions/**` (row-level security policies, `SECURITY DEFINER`
  routines, Storage policies, grants).
- The GitHub Actions workflows under `.github/workflows/`.

Out of scope:
- Social engineering, physical security, and denial-of-service testing.
- The hosting providers themselves (GitHub Pages, Supabase) — report issues
  with their platforms directly to GitHub or Supabase.
- Findings that require a compromised/rooted end-user device or a browser
  with security features deliberately disabled.

## Known, already-tracked gaps

To avoid duplicate reports, the following are already known and tracked —
please don't re-report them, though you're welcome to report anything these
descriptions understate:

- Supabase leaked-password protection is not yet enabled (manual dashboard
  setting; tracked in `docs/SECURITY-AND-RELIABILITY-ASSURANCE.md`).
- No independent penetration test or OWASP ASVS assessment has been
  performed yet.
- A full database-plus-Storage restore has not yet been rehearsed (see
  `docs/BACKUP-AND-RECOVERY-RUNBOOK.md`).
- Branch protection / required status checks are not yet configured on
  `main` in GitHub repository settings.

See `docs/SECURITY-AND-PILOT-CHECKLIST.md` for the full pre-deployment
control checklist.

## Coordinated disclosure

Please allow a reasonable period to investigate and ship a fix before any
public disclosure. We're happy to credit reporters (by name or pseudonym, or
anonymously if preferred) once a fix is released, with your permission.
