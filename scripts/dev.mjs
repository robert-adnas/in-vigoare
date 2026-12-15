// Local server: builds the stories, serves site/, and rebuilds whenever a story changes.
// Run with `npm run dev`. It listens on every network interface, so a phone on the same Wi-Fi can open it too.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { watch } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { build } from './build.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, 'site');
const STORIES = path.join(ROOT, 'content', 'stories');
const FIRST_PORT = Number(process.env.PORT) || 5173;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

async function rebuild() {
  try {
    await build();
  } catch (error) {
    // Keep serving the last good build; the message says which story to fix.
    console.error(`\n${error.message}\n`);
  }
}

const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  let relative;
  try {
    relative = decodeURIComponent(pathname);
  } catch {
    relative = '';
  }
  const file = path.join(SITE, relative.endsWith('/') ? `${relative}index.html` : relative);

  // Nothing outside site/ is ever served.
  if (file !== SITE && !file.startsWith(SITE + path.sep)) {
    response.writeHead(403).end('Forbidden');
    return;
  }

  try {
    const content = await readFile(file);
    response.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    response.end(content);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
  }
});

function listen(port) {
  server.once('error', error => {
    if (error.code === 'EADDRINUSE' && port < FIRST_PORT + 20) listen(port + 1);
    else throw error;
  });
  server.listen(port, () => {
    console.log(`\n  on this computer   http://localhost:${port}`);
    for (const addresses of Object.values(networkInterfaces())) {
      for (const address of addresses ?? []) {
        if (address.family === 'IPv4' && !address.internal) console.log(`  on the same Wi-Fi  http://${address.address}:${port}`);
      }
    }
    console.log('\n  Watching content/stories. Stop with Ctrl+C.\n');
  });
}

await rebuild();
listen(FIRST_PORT);

let pending;
watch(STORIES, () => {
  clearTimeout(pending);
  pending = setTimeout(rebuild, 120); // editors save in several steps; build once they are done
});
