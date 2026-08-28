#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import path from 'node:path';

import { isEmptyDir, scaffold, toTitle, validateName } from '../src/scaffold.mjs';

const OPTIONAL_PARTS = ['references', 'scripts', 'assets', 'evals'];
const DEFAULT_PARTS = ['references', 'evals'];

const c = {
  bold: (s) => `\u001b[1m${s}\u001b[0m`,
  dim: (s) => `\u001b[2m${s}\u001b[0m`,
  green: (s) => `\u001b[32m${s}\u001b[0m`,
  red: (s) => `\u001b[31m${s}\u001b[0m`,
  cyan: (s) => `\u001b[36m${s}\u001b[0m`,
  yellow: (s) => `\u001b[33m${s}\u001b[0m`,
};

const HELP = `
${c.bold('create-skill-md')} — scaffold a Claude Agent Skill

${c.bold('Usage')}
  npx create-skill-md [name] [options]

${c.bold('Options')}
  -d, --description <text>  One-line trigger description for the frontmatter
  -w, --with <list>         Comma-separated extras: ${OPTIONAL_PARTS.join(', ')}
  -a, --all                 Include every optional folder
  -o, --out <dir>           Parent directory to create the skill in (default: .)
  -y, --yes                 Skip prompts and use defaults
  -f, --force               Write into a non-empty directory
      --dry-run             Preview files to be created without writing to disk
  -h, --help                Show this help
  -v, --version             Print the version

${c.bold('Examples')}
  npx create-skill-md invoice-parser
  npx create-skill-md invoice-parser -y -d "Extract line items from vendor invoices."
  npx create-skill-md research-notes --all --out ./skills
  npx create-skill-md my-skill --dry-run
`;

async function main() {
  let parsed;
  try {
    parsed = parseArgs({
      allowPositionals: true,
      options: {
        description: { type: 'string', short: 'd' },
        with: { type: 'string', short: 'w' },
        all: { type: 'boolean', short: 'a', default: false },
        out: { type: 'string', short: 'o', default: '.' },
        yes: { type: 'boolean', short: 'y', default: false },
        force: { type: 'boolean', short: 'f', default: false },
        'dry-run': { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
        version: { type: 'boolean', short: 'v', default: false },
      },
    });
  } catch (error) {
    fail(error.message);
  }

  const { values, positionals } = parsed;

  if (values.help) {
    stdout.write(`${HELP}\n`);
    return;
  }

  if (values.version) {
    const pkg = JSON.parse(
      await readFile(new URL('../package.json', import.meta.url), 'utf8')
    );
    stdout.write(`${pkg.version}\n`);
    return;
  }

  const interactive = !values.yes && stdin.isTTY && !values['dry-run'];
  const rl = interactive ? createInterface({ input: stdin, output: stdout }) : null;

  try {
    // --- name -------------------------------------------------------------
    let name = positionals[0];
    while (true) {
      if (!name && rl) {
        name = (await rl.question(`${c.bold('Skill name')} ${c.dim('(kebab-case)')}: `)).trim();
      }
      const problem = validateName(name);
      if (!problem) break;
      if (!rl) fail(problem);
      stdout.write(`${c.red('✗')} ${problem}\n`);
      name = '';
    }

    // --- description ------------------------------------------------------
    let description = values.description;
    if (!description && rl) {
      const answer = await rl.question(
        `${c.bold('Description')} ${c.dim('(what it does + when to trigger)')}: `
      );
      description = answer.trim();
    }
    if (!description) {
      description =
        `${toTitle(name)} workflow. Use this skill whenever the user asks about ` +
        `${name.split('-').join(' ')}, even if they do not name it directly.`;
    }
    description = description.replace(/\s+/g, ' ').trim();

    // --- optional parts ---------------------------------------------------
    let includes;
    if (values.all) {
      includes = new Set(OPTIONAL_PARTS);
    } else if (values.with !== undefined) {
      const requested = values.with
        .split(',')
        .map((part) => part.trim().toLowerCase())
        .filter(Boolean);
      const unknown = requested.filter((part) => !OPTIONAL_PARTS.includes(part));
      if (unknown.length) {
        fail(`Unknown extra: ${unknown.join(', ')}. Valid: ${OPTIONAL_PARTS.join(', ')}`);
      }
      includes = new Set(requested);
    } else if (rl) {
      includes = new Set();
      for (const part of OPTIONAL_PARTS) {
        const fallback = DEFAULT_PARTS.includes(part);
        const hint = fallback ? 'Y/n' : 'y/N';
        const answer = (await rl.question(`  include ${c.cyan(part + '/')} ${c.dim(`(${hint})`)} `))
          .trim()
          .toLowerCase();
        const yes = answer === '' ? fallback : answer.startsWith('y');
        if (yes) includes.add(part);
      }
    } else {
      includes = new Set(DEFAULT_PARTS);
    }

    // --- target dir -------------------------------------------------------
    const target = path.resolve(process.cwd(), values.out, name);
    if (!values['dry-run'] && !values.force && !(await isEmptyDir(target))) {
      fail(`${path.relative(process.cwd(), target) || target} already exists and is not empty. Use --force to write anyway.`);
    }

    const dryRun = values['dry-run'];
    const created = await scaffold({ target, name, description, includes, dryRun });

    const rel = path.relative(process.cwd(), target) || '.';
    if (dryRun) {
      stdout.write(`\n${c.yellow('ℹ')} [dry-run] Would create ${c.bold(rel)}\n\n`);
      for (const file of created.sort()) {
        stdout.write(`  ${c.dim(rel + '/')}${file}\n`);
      }
      stdout.write(`\n${c.dim('(No files were written to disk)')}\n\n`);
    } else {
      stdout.write(`\n${c.green('✔')} Created ${c.bold(rel)}\n\n`);
      for (const file of created.sort()) {
        stdout.write(`  ${c.dim(rel + '/')}${file}\n`);
      }
      stdout.write(
        `\n${c.bold('Next:')}\n` +
          `  1. Open ${c.cyan(`${rel}/SKILL.md`)} and replace the TODOs.\n` +
          `  2. Sharpen the ${c.cyan('description')} — it is the only thing that decides whether the skill triggers.\n` +
          `  3. Run your test prompts, then zip the folder to install it.\n\n`
      );
    }
  } finally {
    rl?.close();
  }
}

function fail(message) {
  process.stderr.write(`${c.red('✗')} ${message}\n`);
  process.exit(1);
}

main().catch((error) => fail(error?.message ?? String(error)));
