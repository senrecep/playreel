#!/usr/bin/env node
// Looks for keys, passwords and mail addresses in what goes into a repository. Run it in the folder of the project, before each commit.
// node secrets.mjs [--staged] [--allow you@example.com,...]
// Without --staged it reads every file that git would take, with it only what the next commit holds. As a hook that stops the commit:
//   (it takes the place of a pre-commit hook that is there already)
//   cp "<this skill>/scripts/secrets.mjs" tests/ && printf '#!/bin/sh\nexec node tests/secrets.mjs --staged\n' > .git/hooks/pre-commit && chmod +x .git/hooks/pre-commit
// It prints the place and the kind and never the value. Ends with 1 when it found something. A key that was pushed once counts as known to everybody: make a new one, a new commit does not help.
// Not read: pictures, models and other binary files, and what older commits hold.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const KINDS = {
  'a private key': /-----BEGIN [A-Z ]*PRIVATE KEY/,
  'a key of a service': /\b(?:AKIA[A-Z\d]{16}|gh[pousr]_\w{36}|github_pat_\w{20}|glpat-[\w-]{20}|npm_\w{36}|sk-[\w-]{20}|[rs]k_live_\w{16}|AIza[\w-]{35}|xox[abprs]-[\w-]{10}|hf_\w{30}|re_[A-Za-z\d]{8}_[A-Za-z\d]{16})/,
  'a signed token': /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}/,
  'a password or a key in quotes': /(?:api[_-]?(?:key|token|secret)|access[_-]?(?:token|key)|client[_-]?secret|secret|password|passwd|account[_-]?id)["']?\s*[:=]\s*["'][\w+/=.-]{16,}["']/i,
  // Three figures, so that SAVE_KEY = 'my-game-save-v2' is none. The names of the line above are not told twice.
  'a key in quotes': /(?<!API_|ACCESS_)(?:KEY|TOKEN)["']?\s{0,9}[:=]\s{0,9}["'](?=(?:[^\s"'\d]{0,60}\d){3})[\w+/=.-]{16,}["']/,
  // With a figure in it, so that KEY=process.env.NAME is none.
  'a password or a key without quotes': /\b[A-Z\d_]{0,40}(?:KEY|TOKEN|SECRET|PASSWORD)\s{0,9}[:=]\s{0,9}(?=\S{0,200}\d)[\w+/=-]{16,}\s*$/,
  // Each part has a longest length, or one long line of a packed file takes minutes.
  'a password in an address': /\b[a-z][a-z\d+.-]{1,20}:\/\/[^\s/:@"'`${}]{0,100}:[^\s/@"'`${}]{4,200}@/i,
};
/** A mail address, and no package with its version, no git@host, no picture@2x and none of the names that exist for examples. */
const MAIL = /(?<![\w.+/-])(?!git@|noreply@)[\w.+-]+@(?!example\.|users\.noreply\.|\dx\.)(?:[a-z\d-]+\.)+[a-z]{2,}\b/gi;
const FILES = /(?:^|\/)(?:\.env(?!\.example$|\.sample$)(?:\.[\w-]+)?|id_(?:rsa|ed25519|ecdsa)|credentials\.json|\.dev\.vars(?!\.example$|\.sample$)(?:\.[\w-]+)?|.*\.(?:pem|p12|pfx|keystore))$/;

/** What is wrong with one text, as [line, kind]. */
export function secrets(text, allow = []) {
  return text.split('\n').flatMap((line, i) => [
    ...Object.entries(KINDS).filter(([, form]) => form.test(line)).map(([kind]) => [i + 1, kind]),
    ...((line.match(MAIL) ?? []).some((mail) => !allow.includes(mail.toLowerCase())) ? [[i + 1, 'a mail address']] : []),
  ]);
}

function main() {
  let o;
  try { ({ values: o } = parseArgs({ options: { staged: { type: 'boolean' }, allow: { type: 'string', default: '' } } })); } catch (e) { console.error(`${e.message}\nnode secrets.mjs [--staged] [--allow mail,mail]`); return 2; }
  const git = (...args) => { const r = spawnSync('git', args, { maxBuffer: 1 << 30 }); if (r.status !== 0) throw new Error(r.stderr?.toString() || 'git is missing'); return r.stdout; }; // it says itself when this is no repository
  const root = git('rev-parse', '--show-toplevel').toString().trim(), names = (...args) => git('-C', root, ...args, '-z').toString().split('\0').filter(Boolean);
  const files = o.staged ? names('diff', '--cached', '--name-only', '--diff-filter=ACMR', '--ignore-submodules=all') : names('ls-files', '-co', '--exclude-standard'), allow = o.allow.toLowerCase().split(','), wrong = [];
  for (const file of files) {
    if (FILES.test(file)) { wrong.push(`${file}: a file that holds keys. Put its name into .gitignore`); continue; }
    if (!o.staged && !(existsSync(join(root, file)) && statSync(join(root, file)).isFile())) continue; // taken away, or a repository of its own
    const bytes = o.staged ? git('-C', root, 'show', `:${file}`) : readFileSync(join(root, file));
    if (!bytes.subarray(0, 8000).includes(0)) wrong.push(...secrets(bytes.toString(), allow).map(([line, kind]) => `${file}:${line}: ${kind}`));
  }
  console.log(wrong.length ? wrong.join('\n') : `${files.length} files, no key and no mail address`);
  return wrong.length ? 1 : 0;
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) { try { process.exitCode = main(); } catch (e) { console.error(e.message); process.exitCode = 2; } }
