import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const allowedHistoryEmailSuffix = '@users.noreply.github.com';
const allowedHistoryNames = new Set(['nozomiidev']);
const slash = '/';
const backslash = '\\\\';
const localUserPathPattern = new RegExp(
  [
    '[A-Za-z]:' + backslash + 'Users' + backslash,
    backslash + 'Users' + backslash,
    slash + 'Users' + slash,
    slash + 'home' + slash,
    'One' + 'Drive',
    'App' + 'Data\\\\',
    backslash + 'Desk' + 'top' + backslash,
    slash + 'Desk' + 'top' + slash
  ].join('|'),
  'g'
);
const privateUrlMarkerPattern = new RegExp(
  [
    ['private-user', 'images'].join('-'),
    'X-' + 'Amz-',
    'AWS' + 'AccessKeyId',
    'Signature' + '=',
    'Expires' + '=',
    'Policy' + '=',
    'Credential' + '='
  ].join('|'),
  'gi'
);

const files = execFileSync('git', ['-c', 'core.quotepath=false', 'ls-files', '-z'])
  .toString('utf8')
  .split('\0')
  .map((line) => line.trim())
  .filter(Boolean);

const findings = [];

for (const file of files) {
  const content = fs.readFileSync(file).toString('utf8');
  scanPattern(file, content, /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, 'email address');
  scanPattern(file, content, localUserPathPattern, 'local user path');
  scanPattern(file, content, privateUrlMarkerPattern, 'signed or private URL marker');
  scanPattern(file, content, /(?:ghp_[A-Za-z0-9_]+|github_pat_[A-Za-z0-9_]+|sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,}|xox[baprs]-[A-Za-z0-9-]+)/g, 'well-known token shape');
  scanPattern(file, content, /-----BEGIN [A-Z ]*PRIVATE KEY-----/g, 'private key block');
  scanPattern(
    file,
    content,
    /(?:api[_-]?key|secret|token|password|passwd|authorization|bearer|private[_-]?key|client[_-]?secret)\s*[:=]\s*["'`]?[A-Za-z0-9_\-./+=]{8,}/gi,
    'credential-like assignment'
  );
  scanIpAddresses(file, content);
}

scanGitAuthorMetadata();

if (findings.length) {
  console.error('\nPublic safety audit failed:');
  for (const finding of uniqueFindings()) {
    console.error(`- ${finding.file}:${finding.line} ${finding.kind}: ${finding.snippet}`);
  }
  process.exit(1);
}

console.log(`Public safety audit ok: ${files.length} tracked files scanned.`);

function scanPattern(file, content, pattern, kind) {
  for (const match of content.matchAll(pattern)) {
    record(file, content, match.index || 0, kind);
  }
}

function scanIpAddresses(file, content) {
  for (const match of content.matchAll(/\b(?:[0-9]{1,3}\.){3}[0-9]{1,3}\b/g)) {
    const value = match[0];
    const octets = value.split('.').map((part) => Number(part));
    if (octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) continue;
    if (value === '127.0.0.1' || value === '0.0.0.0') continue;
    record(file, content, match.index || 0, 'hardcoded non-localhost IP address');
  }
}

function scanGitAuthorMetadata() {
  const rows = execFileSync('git', ['log', '--all', '--format=%an%x09%ae%x09%cn%x09%ce'], { encoding: 'utf8' })
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (const row of rows) {
    const [authorName, authorEmail, committerName, committerEmail] = row.split('\t');
    for (const email of [authorEmail, committerEmail]) {
      if (email.endsWith(allowedHistoryEmailSuffix)) continue;
      findings.push({
        file: 'git-history',
        line: 0,
        kind: 'public author email',
        snippet: mask(email)
      });
    }
    for (const name of [authorName, committerName]) {
      if (allowedHistoryNames.has(name)) continue;
      findings.push({
        file: 'git-history',
        line: 0,
        kind: 'public author name',
        snippet: name
      });
    }
  }
}

function uniqueFindings() {
  const seen = new Set();
  return findings.filter((finding) => {
    const key = `${finding.file}\0${finding.line}\0${finding.kind}\0${finding.snippet}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function record(file, content, index, kind) {
  findings.push({
    file,
    line: lineNumber(content, index),
    kind,
    snippet: snippet(content, index)
  });
}

function lineNumber(content, index) {
  return content.slice(0, index).split(/\n/).length;
}

function snippet(content, index) {
  const start = Math.max(0, index - 48);
  const end = Math.min(content.length, index + 96);
  return mask(content.slice(start, end).replace(/\s+/g, ' ').trim());
}

function mask(value) {
  return String(value).replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]');
}
