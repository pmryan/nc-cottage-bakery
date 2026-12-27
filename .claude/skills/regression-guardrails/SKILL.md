---
name: regression-guardrails
description: Use on request ("guardrail past bugs", "what checks would have caught our regressions"), or quarterly on a brownfield repo. Mines past bug-fix commits and incidents, adds the cheapest CI check (type, lint rule, test) that would have blocked each, proves every check fails on the original bug, and reports percent of past breakages now guarded.
---
<!--
Where: .claude/skills/regression-guardrails/SKILL.md. Claude Code, GitHub Copilot, and Grok discover skills here.
Source: Boris Cherny (@bcherny), X save #41, "A fun prompt to try on large brownfield codebases",
        https://x.com/bcherny/status/2136982002243101156 (Dec 26, 2026), quoting his reply
        https://x.com/bcherny/status/2136639215517786301:
        "Look at every past bug and regression, and implement the ci checks that would have prevented them. Prefer
        simple checks like using types and lint rules where possible. Make sure your fixes are robust and won't
        quickly regress as the codebase evolves. Hill climb until you find the guardrails that would have prevented
        90% of past breakages." He adds that on the Claude Code codebase it reached about 30-40% overnight, not 90%.
Adapted (mine): the ledger TSV, the revert-the-fix proof, the batch size, and the draft-PR-only rule. trace-the-miss
        covers the agent's own mistakes; this skill covers the codebase's past bugs.
-->

Goal: for each past breakage, the cheapest durable check that would have failed CI before it shipped.

## 1. Collect past breakages (read-only)
- Bug-fix commits: `git log --since=<EXAMPLE: 12 months> -i -E --grep='fix|bug|regress|revert|hotfix' --oneline`
- Reverts, incident or postmortem docs, and closed bug tickets if the human points you to them.
- One row per breakage in `.agents/guardrails.tsv`:
  `id  fix_commit  what_broke  root_cause  check_type  check_ref  proven  status`
  (check_type: type, lint, test, schema, config, none; status: guarded, candidate, unguardable).

## 2. Pick the cheapest check, in this order
1. Types (stricter signature, branded id, exhaustive switch)
2. Lint rule (existing rule turned on, or a small custom rule whose message names the fix)
3. Unit or contract test that targets the behavior, not the implementation
4. Mark `unguardable` with a one-line reason (timing, third-party outage, product decision)
Prefer one check that covers a class of past bugs over one check per bug.

## 3. Prove each check
- Check out the parent of the fix commit (or revert just the fix on a scratch branch), run the new check, and confirm it
  FAILS. Then confirm it passes on current main. Record `proven=yes` only after both.
- No false alarms: the full existing suite and lint still pass on main.

## 4. Hill climb, in batches
- Work in batches of about 5 checks per draft PR, highest-frequency root causes first. Report after each batch:
  guarded / total breakages as a percent, plus the unguardable list.
- Stop at the human's target (Boris's bar is 90%; 30-40% on a first pass is normal) or when the remaining rows are
  unguardable or need a design change.

## Rules
- Draft PRs only; a human reviews and merges. Never edit CI or lint config on the default branch directly.
- Don't weaken or delete existing checks to make new ones pass.
- If a check needs a shared CI or org-level setting you can't change, list it as a pending ask instead.

## This repository
- Existing checks on `main`: `npx tsc --noEmit`, `npm run lint`, and `npm run verify:ui` (Playwright). There is no unit-test script and no GitHub Actions workflow yet; treat a new type, lint, or test check as the CI guardrail, and list adding a workflow as a pending ask if one is required.
- `npm run dev` and `npm run build` apply a bakery overlay first (`scripts/apply-site-config.mjs`). Prove checks against the template defaults unless the breakage is overlay-specific.
