import { app, prisma } from '../src/server.js';
import type { Server } from 'http';

let server: Server | null = null;
let baseUrl = '';

export async function startTestServer() {
  if (!server) {
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server!.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        baseUrl = `http://localhost:${port}`;
        resolve();
      });
    });
  }
  return { baseUrl, prisma };
}

export async function stopTestServer() {
  if (server) {
    if (typeof (server as any).closeAllConnections === 'function') {
      (server as any).closeAllConnections();
    }
    await new Promise<void>((resolve) => server!.close(() => resolve()));
    server = null;
  }
  await prisma.$disconnect();
}

export async function apiRequest(path: string, options: RequestInit = {}) {
  const url = `${baseUrl}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Connection': 'close',
      ...(options.headers || {})
    }
  });
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status, ok: res.ok, body };
}
