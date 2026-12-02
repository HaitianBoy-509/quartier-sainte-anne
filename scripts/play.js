import { spawn } from 'node:child_process';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const url = 'http://localhost:5173/';

function isUp() {
  return new Promise((resolve) => {
    const request = http.get(url, (response) => {
      response.resume();
      resolve(response.statusCode >= 200 && response.statusCode < 500);
    });
    request.on('error', () => resolve(false));
    request.setTimeout(1200, () => {
      request.destroy();
      resolve(false);
    });
  });
}

function openBrowser() {
  const child = spawn('cmd', ['/c', 'start', '', url], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
}

if (await isUp()) {
  console.log(`Le jeu tourne déjà. Ouverture de ${url}`);
  openBrowser();
  process.exit(0);
}

const viteBin = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
const server = spawn(process.execPath, [viteBin], { stdio: ['inherit', 'pipe', 'pipe'] });
let opened = false;

function watch(chunk) {
  const text = chunk.toString();
  process.stdout.write(text);
  if (!opened && text.includes('Local:')) {
    opened = true;
    setTimeout(openBrowser, 300);
  }
}

server.stdout.on('data', watch);
server.stderr.on('data', (chunk) => process.stderr.write(chunk));
server.on('exit', (code) => process.exit(code ?? 0));
