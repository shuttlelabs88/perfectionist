# perfectionist

A hyper-critical, superhuman **first-look audit** skill for [Claude Code](https://claude.com/claude-code).

It acts as a ruthless, judgemental perfectionist on whatever project you're working on:

1. **Scopes** the target (no guessing) and detects the project type.
2. **Fans out parallel deep-dives** across the dimensions that fit — UX/conversion, accessibility, performance, correctness, security, maintainability…
3. **Verifies every claim against the real source** before saying it (the core rule — no repeating an unchecked number).
4. Delivers the **top 5 highest-impact, evidence-backed improvements**, ranked.
5. **Offers to start fixing** — read-only until you pick what to tackle.

## Install

Copy the skill into your personal Claude Code skills folder:

```bash
mkdir -p ~/.claude/skills/perfectionist
curl -o ~/.claude/skills/perfectionist/SKILL.md \
  https://raw.githubusercontent.com/shuttlelabs88/perfectionist/main/SKILL.md
```

Or clone and copy:

```bash
git clone https://github.com/shuttlelabs88/perfectionist.git
mkdir -p ~/.claude/skills/perfectionist
cp perfectionist/SKILL.md ~/.claude/skills/perfectionist/SKILL.md
```

## Use

In Claude Code, just say any of:

```
/perfectionist
perfectionist
audit my project
be brutal / tear this apart / what could be better
```

Optional argument = a path/URL to focus on and/or a number of findings:

```
/perfectionist landing 3
```

## How it works

The full instructions live in [`SKILL.md`](./SKILL.md). The non-negotiables: **never fabricate
data**, **verify don't assume**, and stay **read-only until you choose what to fix**.

## License

MIT — use it, fork it, sharpen it.
