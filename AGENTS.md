# AGENTS.md

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/):

```text
<type>(<optional scope>): <summary>

<optional body: why, not what>

<optional footer: BREAKING CHANGE, issue links>
```

**Types:** `feat` (user-facing feature, minor bump), `fix` (bug fix, patch bump), `docs`, `style` (formatting only), `refactor`, `perf`, `test`, `chore` (build, deps, tooling).

**Rules**

- Summary in imperative mood (`add login form`, not `added`/`adds`), 50–72 chars, no trailing period.
- Blank line between summary and body; the body explains _why_.
- Breaking change: `!` after type/scope (`feat(api)!: drop v1 endpoint`) and/or a `BREAKING CHANGE:` footer.
- One logical change per commit.

**Examples**

```text
feat(auth): add password reset via email
fix(cart): prevent checkout when cart is empty
refactor(billing): extract tax calculation into helper
```
