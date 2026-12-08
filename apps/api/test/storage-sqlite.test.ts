import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SqliteStorage, sqliteOpener } from '../src/storage/sqlite.ts';
import { Store } from '../src/store.ts';
import { runStorageContract } from './storage-contract.ts';

runStorageContract('SQLite storage', async () => new SqliteStorage());

test('ARC-025: SqliteStorage wraps an existing Store without changing it', async () => {
  const store = new Store();
  const s = new SqliteStorage(store);
  await s.putConfig('acme', 'k', 1);
  assert.equal(store.getConfig('acme', 'k'), 1, 'the same rows, seen through the old class');
  assert.equal(s.auditAppendOnly, false);
  await s.close();
});

test('DEC-38: sqliteOpener opens a file per reference and says plainly when a reference is not set up', async () => {
  const open = sqliteOpener((ref) => (ref === 'vault:db/x' ? ':memory:' : undefined));
  const s = await open('vault:db/x', {} as never);
  assert.ok(s instanceof SqliteStorage);
  await s.close();
  await assert.rejects(open('vault:db/missing', {} as never), /vault:db\/missing is not set up/);
});
