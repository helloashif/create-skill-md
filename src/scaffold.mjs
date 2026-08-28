import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATE_DIR = fileURLToPath(new URL('../templates/', import.meta.url));

/**
 * Replace {{token}} placeholders and resolve {{#if flag}}...{{/if}} blocks.
 * Unknown tokens are left alone on purpose.
 */
export function render(source, vars) {
  const withBlocks = source.replace(
    /\{\{#if (\w+)\}\}\n?([\s\S]*?)\{\{\/if\}\}\n?/g,
    (match, key, body) => (vars[key] ? body : '')
  );
  return withBlocks.replace(/\{\{(\w+)\}\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match
  );
}

/**
 * Emit a value that is safe to drop on the right-hand side of a YAML key.
 * Descriptions routinely contain ": " and quotes, which break a plain scalar.
 */
export function yamlString(value) {
  const raw = String(value);
  const needsQuotes = /^[-?:,[\]{}#&*!|>'"%@`]|: |\s#|^\s|\s$|\n/.test(raw) || raw === '';
  if (!needsQuotes) return raw;
  return `"${raw.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/**
 * A skill name is the folder name, the frontmatter `name`, and how the skill is
 * referenced everywhere else — so keep it to lowercase kebab-case.
 */
export function validateName(name) {
  if (!name) return 'Name is required.';
  if (name.length > 64) return 'Name must be 64 characters or fewer.';
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) {
    return 'Use lowercase letters, digits and single hyphens (e.g. "pdf-report-builder").';
  }
  return null;
}

export function toTitle(name) {
  return name
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export async function isEmptyDir(dir) {
  if (!existsSync(dir)) return true;
  const entries = await readdir(dir);
  return entries.length === 0;
}

async function template(name, vars) {
  const raw = await readFile(path.join(TEMPLATE_DIR, name), 'utf8');
  return render(raw, vars);
}

/**
 * Write the skill folder. Returns the list of created paths, relative to `target`.
 */
export async function scaffold({ target, name, description, includes, dryRun = false }) {
  const vars = {
    name,
    title: toTitle(name),
    description,
    descriptionYaml: yamlString(description),
    version: '0.1.0',
    year: new Date().getFullYear(),
    hasReferences: includes.has('references'),
    hasScripts: includes.has('scripts'),
    hasAssets: includes.has('assets'),
    hasEvals: includes.has('evals'),
  };

  const created = [];

  const write = async (relPath, contents) => {
    created.push(relPath);
    if (!dryRun) {
      const full = path.join(target, relPath);
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, contents, 'utf8');
    }
  };

  if (!dryRun) {
    await mkdir(target, { recursive: true });
  }

  await write('SKILL.md', await template('SKILL.md.tpl', vars));
  await write('README.md', await template('README.md.tpl', vars));
  await write('.gitignore', await template('gitignore.tpl', vars));

  if (vars.hasReferences) {
    await write('references/background.md', await template('reference.md.tpl', vars));
  }

  if (vars.hasScripts) {
    await write('scripts/example.py', await template('script.py.tpl', vars));
  }

  if (vars.hasAssets) {
    await write('assets/.gitkeep', '');
  }

  if (vars.hasEvals) {
    await write('evals/evals.json', await template('evals.json.tpl', vars));
  }

  return created;
}
