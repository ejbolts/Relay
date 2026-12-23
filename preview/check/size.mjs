// What the built folder holds, against what a private artifact accepts.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.join(entry.parentPath, entry.name));
const total = files.reduce((all, file) => all + statSync(file).size, 0);
const largest = files.map((file) => [statSync(file).size, path.relative(dist, file)]).sort((a, b) => b[0] - a[0])[0];
const problems = [];
if (files.length > 256) problems.push(`${files.length} files; one publish takes 256`);
if (total > 64e6) problems.push(`${(total / 1e6).toFixed(1)} MB; one publish takes 64`);
if (largest[0] > 32e6) problems.push(`${largest[1]} is ${(largest[0] / 1e6).toFixed(1)} MB; a file may be 32`);
for (const file of files)
  if (/\.(html|css|js)$/.test(file)) {
    const text = readFileSync(file, 'utf8');
    for (const found of text.matchAll(/(?:src|href)="(\/[^"/][^"]*)"|url\((\/[^)/][^)]*)\)/g))
      problems.push(`${path.relative(dist, file)} asks for ${found[1] ?? found[2]}, which is not relative`);
  }
console.log(`${files.length} files, ${(total / 1e6).toFixed(1)} MB; the largest is ${largest[1]}, ${(largest[0] / 1e6).toFixed(1)} MB`);
for (const problem of problems) console.error(`Problem: ${problem}`);
process.exitCode = problems.length ? 1 : 0;
