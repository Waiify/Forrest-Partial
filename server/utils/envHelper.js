'use strict';

const fs = require('fs');

// EMAIL CREDENTIALS (admin Settings page)
// Originals (EMAIL_USER / EMAIL_PASS) are never touched; edits go to CUSTOM_EMAIL_USER / CUSTOM_EMAIL_PASS.

function quoteEnv(value) {
  const v = String(value);
  if (/[\r\n]/.test(v)) throw new Error('Value cannot contain line breaks');
  for (const q of ['"', "'", '`']) if (!v.includes(q)) return q + v + q;
  throw new Error('Value cannot contain all three quote types');
}

function readEnvLines(envPath) {
  try { return fs.readFileSync(envPath, 'utf8').split(/\r?\n/); } catch { return []; }
}

function setEnvVar(envPath, key, value) {
  const lines = readEnvLines(envPath).filter((l) => !l.startsWith(key + '='));
  lines.push(`${key}=${quoteEnv(value)}`);
  fs.writeFileSync(envPath, lines.join('\n').replace(/\n*$/, '\n'));
  process.env[key] = String(value);
}

function removeEnvVar(envPath, key) {
  const lines = readEnvLines(envPath).filter((l) => !l.startsWith(key + '='));
  fs.writeFileSync(envPath, lines.join('\n').replace(/\n*$/, '\n'));
  delete process.env[key];
}

module.exports = { quoteEnv, readEnvLines, setEnvVar, removeEnvVar };
