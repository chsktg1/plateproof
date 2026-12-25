import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
};
const host = '127.0.0.1';
const port = 4173;
createServer(async (req, res) => {
  const path = req.url === '/' ? '/index.html' : req.url;
  if (
    !['GET', 'HEAD'].includes(req.method) ||
    !['127.0.0.1:4173', 'localhost:4173'].includes(req.headers.host) ||
    !/^\/(?:index\.html|assets\/[\w.-]+\.(?:css|js|woff2))$/.test(path)
  ) {
    res.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(new URL('./dist' + path, import.meta.url));
    res
      .writeHead(200, {
        'Content-Type': types[extname(path)],
        'Content-Security-Policy':
          "default-src 'self'; connect-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
        'Cache-Control': 'no-store',
      })
      .end(body);
  } catch {
    res.writeHead(404).end('Build missing. Run npm run build.');
  }
}).listen(port, host, () => console.log('PlateProof: http://' + host + ':' + port));
