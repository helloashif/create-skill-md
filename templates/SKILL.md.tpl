---
name: {{name}}
description: {{descriptionYaml}}
version: {{version}}
---

# {{title}}

<!-- Keep this file under ~500 lines. Detailed context belongs in references/. -->

TODO: One or two sentences describing what this skill does and the primary value it provides.

## When to use this

The frontmatter `description` determines when this skill triggers. Claude may under-trigger skills, so make sure the description is explicit.

Use this skill when:
- TODO: Concrete user scenario 1
- TODO: Concrete user scenario 2

Do not use this skill for:
- TODO: Unrelated or adjacent task often confused with this skill

## Workflow

Follow these steps systematically:

1. **GATHER & ANALYZE**: Inspect user requirements, inputs, and relevant workspace files.
2. **EXECUTE**: Apply transformations or generate deliverables according to specified rules.
3. **VERIFY**: Check edge cases, syntax, and formatting before delivering the final response.
{{#if hasScripts}}

## Tool Usage & Scripts

- When complex processing or deterministic math is required, prefer executing helper scripts in `scripts/` (e.g. `scripts/example.py`).
- Scripts should be executed via command-line execution tools.
{{/if}}

## Output Format

Always structure outputs as follows:

```
TODO: Define the exact output format or schema
```

## Examples

### Example 1 — Standard Case
- **Input**: TODO: Sample input
- **Output**: TODO: Expected output

### Example 2 — Edge Case / Error Handling
- **Input**: TODO: Malformed input or boundary condition
- **Output**: TODO: Graceful fallback or error response
{{#if hasReferences}}

## Reference Material

- See `references/background.md` for in-depth domain knowledge, APIs, or advanced configuration options.
{{/if}}
