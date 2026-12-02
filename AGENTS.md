# Repository Instructions

## Graphify (Hosted MCP + Local Graph)

This repository is indexed in hosted Graphify as `IshakQuresheeAkib/concord-server` and also maintains a local on-disk code graph at `graphify-out/`.

### Hosted Graphify MCP (`IshakQuresheeAkib/concord-server`)
- Before the first grep, glob, or file read in a task, call `query_graph` with `repository_id` set to `"IshakQuresheeAkib/concord-server"` and your task/question, and check `recall` for prior repository decisions and gotchas.
- Before changing a function, middleware, or route, call `graphify_impact` (and `graphify_callers` when needed) with `repository_id: "IshakQuresheeAkib/concord-server"` and list affected callers.
- Use `graphify_tests_for` to check linked tests before running or scoping verification.
- Cite the Graphify result (symbol name, file path, and line/commit) in your answer.
- Use targeted text search only for exact literals (error messages, env keys, config strings) — preferably inside graph-identified files.
- If the hosted Graphify MCP is unavailable or fails, state that clearly and fall back to the local graph or source reads without claiming hosted graph evidence.
- Hosted Graphify reflects the last indexed commit on `main`. For uncommitted or session-local changes, use the local Graphify CLI or read the modified files directly from disk.

### Local Graphify CLI (`graphify-out/`)
- When `graphify-out/graph.json` exists and you need to query local uncommitted code or work offline, run `graphify query "<question>"` (or `graphify path "<A>" "<B>"`, `graphify explain "<concept>"`).
- Read `graphify-out/GRAPH_REPORT.md` only for broad architecture review or when `query`/`path`/`explain` do not surface enough context.
- After modifying code files in a session, run `graphify update .` to refresh `graphify-out/` (AST-only, no API cost).

## Agent skills

### Issue tracker

GitHub Issues in `IshakQuresheeAkib/concord-server` via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical five-role labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` and `docs/adr/` at the repo root). See `docs/agents/domain.md`.
