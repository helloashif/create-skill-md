import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { render, toTitle, validateName, yamlString } from '../src/scaffold.mjs';

const run = promisify(execFile);
const __dirname = fileURLToPath(new URL('.', import.meta.url));
const cli = path.join(__dirname, '..', 'bin', 'cli.mjs');

// 1. Unit Tests
assert.equal(validateName('pdf-report'), null);
assert.match(validateName('PDF Report'), /lowercase/);
assert.match(validateName('bad--name'), /lowercase/);
assert.match(validateName(''), /required/);
assert.equal(toTitle('pdf-report-builder'), 'Pdf Report Builder');
assert.equal(render('hi {{name}} {{nope}}', { name: 'x' }), 'hi x {{nope}}');
assert.equal(render('a\n{{#if on}}KEEP\n{{/if}}{{#if off}}DROP\n{{/if}}b', { on: true, off: false }), 'a\nKEEP\nb');

// yamlString: plain when unambiguous, double-quoted when not.
assert.equal(yamlString('Plain safe description.'), 'Plain safe description.');
assert.equal(yamlString('Parses: totals'), '"Parses: totals"');
assert.equal(yamlString('He said "hi"'), 'He said "hi"'); // quotes are only special at the start
assert.equal(yamlString('"quoted from the start"'), '"\\"quoted from the start\\""');
assert.equal(yamlString('# leading hash'), '"# leading hash"');

const dir = await mkdtemp(path.join(tmpdir(), 'create-skill-'));

// 2. Standard Generation Test
const RISKY_DESC = 'Parses invoices: extracts totals, dates. Use when user says "parse invoice".';
await run(process.execPath, [cli, 'demo-skill', '-y', '-w', 'evals', '-o', dir, '-d', RISKY_DESC]);

const skill = await readFile(path.join(dir, 'demo-skill', 'SKILL.md'), 'utf8');
assert.match(skill, /^---\nname: demo-skill\n/);
assert.match(skill, /version: 0\.1\.0/);
assert.ok(!skill.includes('{{'), 'no unrendered placeholders');

// A description containing ": " and quotes must stay parseable YAML.
assert.match(
  skill,
  /^description: "Parses invoices: extracts totals, dates\. Use when user says \\"parse invoice\\"\."$/m,
  'risky description is quoted and escaped'
);

// Sections must not point at folders that were not scaffolded.
assert.ok(!skill.includes('scripts/example.py'), 'no scripts pointer without scripts/');
assert.ok(!skill.includes('references/background.md'), 'no references pointer without references/');
const demoReadme = await readFile(path.join(dir, 'demo-skill', 'README.md'), 'utf8');
assert.ok(demoReadme.includes('`evals/`'), 'README lists the folder that exists');
assert.ok(!demoReadme.includes('`assets/`'), 'README omits folders that do not exist');

const evals = JSON.parse(await readFile(path.join(dir, 'demo-skill', 'evals', 'evals.json'), 'utf8'));
assert.equal(evals.skill_name, 'demo-skill');

// 3. Dry-run Test (Directory shouldn't be created on disk)
const dryRunDir = path.join(dir, 'dry-run-target');
const { stdout: dryRunOutput } = await run(process.execPath, [cli, 'preview-skill', '--dry-run', '-o', dryRunDir]);
assert.match(dryRunOutput, /\[dry-run\] Would create/);
assert.equal(existsSync(path.join(dryRunDir, 'preview-skill')), false, 'dry run does not create folder');

// 4. All Flags Test
await run(process.execPath, [cli, 'all-skill', '--all', '-y', '-o', dir]);
assert.ok(existsSync(path.join(dir, 'all-skill', 'scripts', 'example.py')));
assert.ok(existsSync(path.join(dir, 'all-skill', 'references', 'background.md')));
assert.ok(existsSync(path.join(dir, 'all-skill', 'assets', '.gitkeep')));
assert.ok(existsSync(path.join(dir, 'all-skill', 'evals', 'evals.json')));

const allSkill = await readFile(path.join(dir, 'all-skill', 'SKILL.md'), 'utf8');
assert.ok(allSkill.includes('scripts/example.py'), 'scripts section present with --all');
assert.ok(allSkill.includes('references/background.md'), 'references section present with --all');

// 5. Force Overwrite Test
await assert.rejects(
  run(process.execPath, [cli, 'demo-skill', '-y', '-o', dir]),
  /already exists/,
  'refuses to overwrite without --force'
);

const { stdout: forceOutput } = await run(process.execPath, [cli, 'demo-skill', '-y', '--force', '-o', dir]);
assert.match(forceOutput, /Created/);

// 6. Help and Version Tests
const { stdout: helpOut } = await run(process.execPath, [cli, '--help']);
assert.match(helpOut, /Usage/);
assert.match(helpOut, /--dry-run/);

const { stdout: versionOut } = await run(process.execPath, [cli, '--version']);
assert.match(versionOut, /^\d+\.\d+\.\d+/);

// 7. Error Handling Tests
await assert.rejects(
  run(process.execPath, [cli, 'Bad Name', '-y', '-o', dir]),
  /lowercase/
);

await assert.rejects(
  run(process.execPath, [cli, 'x-skill', '-y', '-w', 'nope', '-o', dir]),
  /Unknown extra/
);

console.log('ok — all smoke tests passed');
