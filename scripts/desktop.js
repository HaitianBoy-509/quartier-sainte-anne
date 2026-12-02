import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const gameUrl = 'http://127.0.0.1:5173/';
const profile = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'QuartierSainteAnne', 'profile');
const logFile = path.join(root, 'scripts', 'launch.log');

function log(message) {
  fs.appendFileSync(logFile, `${new Date().toISOString()} ${message}\n`);
}

function isUp() {
  return new Promise((resolve) => {
    const request = http.get(gameUrl, (response) => {
      response.resume();
      resolve(response.statusCode >= 200 && response.statusCode < 500);
    });
    request.on('error', () => resolve(false));
    request.setTimeout(800, () => {
      request.destroy();
      resolve(false);
    });
  });
}

function findBrowser() {
  const roots = [
    process.env['PROGRAMFILES(X86)'],
    process.env.PROGRAMFILES,
    process.env.LOCALAPPDATA,
  ].filter(Boolean);
  const relative = [
    ['Google', 'Chrome', 'Application', 'chrome.exe'],
    ['Microsoft', 'Edge', 'Application', 'msedge.exe'],
  ];
  for (const base of roots) {
    for (const parts of relative) {
      const candidate = path.join(base, ...parts);
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function tell(message) {
  const popup = path.join(os.tmpdir(), 'quartier-sainte-anne-msg.vbs');
  const text = message.replaceAll('"', "'");
  fs.writeFileSync(popup, `MsgBox "${text}", 48, "Quartier Sainte-Anne"\r\n`, 'utf8');
  spawn('wscript', ['//nologo', popup], { stdio: 'ignore', detached: true }).unref();
}

const browser = findBrowser();
if (!browser) {
  tell("Microsoft Edge ou Chrome est nécessaire pour ouvrir le jeu.");
  process.exit(1);
}

log(`browser ${browser}`);
let server = null;
if (!(await isUp())) {
  const viteBin = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
  const output = fs.openSync(logFile, 'a');
  server = spawn(process.execPath, [viteBin, '--host', '127.0.0.1', '--port', '5173', '--strictPort'], {
    cwd: root,
    windowsHide: true,
    stdio: ['ignore', output, output],
  });
  const started = Date.now();
  let ready = false;
  while (Date.now() - started < 40000) {
    if (await isUp()) {
      ready = true;
      break;
    }
    if (server.exitCode !== null) break;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  if (!ready) {
    log('server did not become ready');
    if (server.exitCode === null) server.kill();
    tell("Le jeu n'a pas pu démarrer. Réessaie dans un instant.");
    process.exit(1);
  }
  log('server ready');
}

fs.mkdirSync(profile, { recursive: true });
const args = [
  `--user-data-dir=${profile}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-translate',
  `--app=${gameUrl}`,
  '--start-fullscreen',
];

log(`open ${browser} ${args.join(' ')}`);
const opened = spawn(browser, args, { stdio: 'ignore', detached: true });
opened.on('error', (error) => log(`browser error ${error.message}`));
opened.unref();

if (!server) process.exit(0);

function browserOpen() {
  const command = "if (Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*QuartierSainteAnne*' }) { 'yes' } else { 'no' }";
  return new Promise((resolve) => {
    const check = spawn('powershell', ['-NoProfile', '-Command', command], { windowsHide: true });
    let output = '';
    check.stdout.on('data', (chunk) => {
      output += chunk;
    });
    check.on('exit', () => resolve(output.includes('yes')));
    check.on('error', () => resolve(false));
  });
}

let seen = false;
for (;;) {
  const open = await browserOpen();
  if (open) seen = true;
  else if (seen) break;
  await new Promise((resolve) => setTimeout(resolve, 1000));
}
server.kill();
