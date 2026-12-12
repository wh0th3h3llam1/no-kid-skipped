// Owner: agent C. node:sqlite (built into Node 22). One JSON row per entity; insertion order kept by rowid.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';

mkdirSync('data', { recursive: true });
const db = new DatabaseSync(process.env.NKS_DB || 'data/nks.db');
db.exec(`PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS kv (kind TEXT NOT NULL, hid TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (kind, hid, id));`);

export type Kind = 'household' | 'child' | 'program' | 'check' | 'verdict' | 'application' | 'approval' | 'elf' | 'lead'
  | 'wish' | 'order' | 'docshare' | 'masked' | 'summary' | 'demo' | 'document' | 'lesson' | 'job';

const qGet = db.prepare('SELECT data FROM kv WHERE kind = ? AND hid = ? AND id = ?');
const qList = db.prepare('SELECT data FROM kv WHERE kind = ? AND hid = ? ORDER BY rowid');
const qListAllHids = db.prepare('SELECT data FROM kv WHERE kind = ? ORDER BY rowid');
const qPut = db.prepare('INSERT INTO kv (kind, hid, id, data) VALUES (?, ?, ?, ?) ON CONFLICT(kind, hid, id) DO UPDATE SET data = excluded.data');
const qDel = db.prepare('DELETE FROM kv WHERE kind = ? AND hid = ? AND id = ?');
const qClear = db.prepare('DELETE FROM kv WHERE hid = ?');
const qAll = db.prepare('SELECT kind, id, data FROM kv WHERE hid = ? ORDER BY rowid');

export const repo = {
  get<T>(kind: Kind, hid: string, id: string): T | null {
    const r = qGet.get(kind, hid, id) as { data: string } | undefined; return r ? (JSON.parse(r.data) as T) : null;
  },
  list<T>(kind: Kind, hid: string): T[] { return (qList.all(kind, hid) as { data: string }[]).map((r) => JSON.parse(r.data) as T); },
  listAnyHousehold<T>(kind: Kind): T[] { return (qListAllHids.all(kind) as { data: string }[]).map((r) => JSON.parse(r.data) as T); },
  put<T>(kind: Kind, hid: string, id: string, v: T): T { qPut.run(kind, hid, id, JSON.stringify(v)); return v; },
  del(kind: Kind, hid: string, id: string) { qDel.run(kind, hid, id); },
  clear(hid: string) { qClear.run(hid); },
  dump(hid: string) { return (qAll.all(hid) as { kind: string; id: string; data: string }[]).map((r) => ({ kind: r.kind, id: r.id, data: JSON.parse(r.data) })); },
};
