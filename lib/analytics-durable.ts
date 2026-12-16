import { get, put } from '@vercel/blob';
import { Client } from 'pg';
import { getSecret } from './secrets';
import type { AnalyticsEvent } from './analytics';

const MAX_LINES = 5000;
const MAX_LINE = 1800;

function blobPath(tenant: string): string {
  return `analytics/${tenant.replace(/[^a-z0-9-]/gi, '').slice(0, 40) || 'bakery'}.jsonl`;
}

function parseLines(text: string, tenant: string): AnalyticsEvent[] {
  const lines = text.split(/\n/);
  const start = Math.max(0, lines.length - MAX_LINES);
  const events: AnalyticsEvent[] = [];
  for (let i = start; i < lines.length && events.length < MAX_LINES; i++) {
    if (!lines[i]) continue;
    try {
      const parsed = JSON.parse(lines[i]) as AnalyticsEvent;
      if (parsed?.v === 1 && parsed.tenant === tenant && typeof parsed.type === 'string') events.push(parsed);
    } catch {
      // skip a damaged line
    }
  }
  return events;
}

export function blobConfigured(): boolean {
  return Boolean(getSecret('BLOB_READ_WRITE_TOKEN'));
}

export function postgresConfigured(): boolean {
  const url = process.env.POSTGRES_URL;
  return Boolean(url && url.startsWith('postgres'));
}

export async function readBlobEvents(tenant: string): Promise<AnalyticsEvent[] | null> {
  const token = getSecret('BLOB_READ_WRITE_TOKEN');
  if (!token) return null;
  try {
    const result = await get(blobPath(tenant), { access: 'private', token, useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) return [];
    const text = await new Response(result.stream).text();
    return parseLines(text, tenant);
  } catch {
    return [];
  }
}

export async function appendBlobEvent(tenant: string, line: string): Promise<boolean> {
  const token = getSecret('BLOB_READ_WRITE_TOKEN');
  if (!token || line.length > MAX_LINE) return false;
  try {
    const current = await readBlobEvents(tenant);
    const text = `${(current || []).map((event) => JSON.stringify(event)).join('\n')}${current && current.length ? '\n' : ''}${line}\n`;
    await put(blobPath(tenant), text, {
      access: 'private',
      token,
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/x-ndjson',
    });
    return true;
  } catch {
    return false;
  }
}

async function withPg<T>(run: (client: Client) => Promise<T>): Promise<T | null> {
  if (!postgresConfigured()) return null;
  const client = new Client({ connectionString: process.env.POSTGRES_URL, connectionTimeoutMillis: 4000 });
  try {
    await client.connect();
    await client.query(
      `CREATE TABLE IF NOT EXISTS bakery_analytics (
         tenant text NOT NULL,
         recorded_at timestamptz NOT NULL DEFAULT now(),
         line text NOT NULL
       )`,
    );
    return await run(client);
  } catch {
    return null;
  } finally {
    await client.end().catch(() => undefined);
  }
}

export async function readPostgresEvents(tenant: string): Promise<AnalyticsEvent[] | null> {
  if (!postgresConfigured()) return null;
  const rows = await withPg(async (client) => {
    const result = await client.query<{ line: string }>(
      `SELECT line FROM bakery_analytics WHERE tenant = $1 ORDER BY recorded_at DESC LIMIT $2`,
      [tenant, MAX_LINES],
    );
    return result.rows;
  });
  if (!rows) return null;
  const events: AnalyticsEvent[] = [];
  for (let i = rows.length - 1; i >= 0 && events.length < MAX_LINES; i--) {
    try {
      const parsed = JSON.parse(rows[i].line) as AnalyticsEvent;
      if (parsed?.v === 1 && parsed.tenant === tenant) events.push(parsed);
    } catch {
      // skip
    }
  }
  return events;
}

export async function appendPostgresEvent(tenant: string, line: string): Promise<boolean> {
  if (!postgresConfigured() || line.length > MAX_LINE) return false;
  const wrote = await withPg(async (client) => {
    await client.query(`INSERT INTO bakery_analytics (tenant, line) VALUES ($1, $2)`, [tenant, line]);
    return true;
  });
  return wrote === true;
}
