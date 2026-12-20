import { randomUUID } from 'node:crypto';
import { GetCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import type { DynamoDBDocumentClient, TransactWriteCommandInput } from '@aws-sdk/lib-dynamodb';
import { HttpError } from './http-error.js';

type Item = { revision: string; expiry: number; value: unknown };
type Change = { key: string; previous?: Item; next?: Item | null };
export interface FamilyStore {
  read(key: string): Promise<Item | undefined>;
  commit(changes: Change[]): Promise<boolean>;
}

export function memoryFamilyStore(clock = Date.now): FamilyStore {
  const items = new Map<string, Item>();
  let sweepAt = -Infinity;
  return {
    async read(key) {
      const now = clock();
      if (now >= sweepAt) {
        for (const [id, item] of items) if (item.expiry <= now) items.delete(id);
        sweepAt = now + 60_000;
      }
      return structuredClone(items.get(key));
    },
    async commit(changes) {
      if (changes.some(change => items.get(change.key)?.revision !== change.previous?.revision)) return false;
      if (items.size + changes.filter(c => c.next && !c.previous).length > 10_000) {
        throw new HttpError(503, 'LOCAL_STATE_FULL', 'Restart the local server to clear demo state.');
      }
      for (const { key, next } of changes) {
        if (next) items.set(key, structuredClone(next));
        else if (next === null) items.delete(key);
      }
      return true;
    },
  };
}

export function dynamoFamilyStore(client: DynamoDBDocumentClient, table: string): FamilyStore {
  const pk = (key: string) => 'FAMILY#' + key;
  return {
    async read(key) {
      const { Item } = await client.send(new GetCommand({
        TableName: table, Key: { pk: pk(key) }, ConsistentRead: true,
      }));
      return Item as Item | undefined;
    },
    async commit(changes) {
      if (!changes.length) return true;
      const TransactItems: NonNullable<TransactWriteCommandInput['TransactItems']> = changes.map(change => {
        const condition = change.previous ? {
          ConditionExpression: '#rev = :rev', ExpressionAttributeNames: { '#rev': 'revision' },
          ExpressionAttributeValues: { ':rev': change.previous.revision },
        } : { ConditionExpression: 'attribute_not_exists(pk)' };
        const key = { pk: pk(change.key) };
        const base = { TableName: table, ...condition };
        if (change.next === null) return { Delete: { ...base, Key: key } };
        if (!change.next) return { ConditionCheck: { ...base, Key: key } };
        const { expiry, ...rest } = change.next;
        return { Put: { ...base, Item: { ...key, ...rest, expiry, expiresAtEpoch: Math.ceil(expiry / 1000) } } };
      });
      try {
        await client.send(new TransactWriteCommand({ TransactItems }));
        return true;
      } catch (error) {
        if (error instanceof Error) {
          if (error.name === 'TransactionConflictException') return false;
          const reasons = (error as { CancellationReasons?: { Code?: string }[] }).CancellationReasons;
          if (error.name === 'TransactionCanceledException' && reasons?.some(r =>
            r.Code === 'ConditionalCheckFailed' || r.Code === 'TransactionConflict') &&
            reasons.every(r => ['None', 'ConditionalCheckFailed', 'TransactionConflict'].includes(r.Code ?? 'None'))) return false;
        }
        throw error;
      }
    },
  };
}

export type FamilyTransaction = {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown, expiry: number): void;
  delete(key: string): void;
};

export async function transact<T>(store: FamilyStore, clock: () => number, run: (tx: FamilyTransaction, now: number) => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const now = clock();
    const reads = new Map<string, Promise<Item | undefined>>();
    const writes = new Map<string, Item | null>();
    const read = (key: string) => {
      const pending = reads.get(key) ?? store.read(key);
      reads.set(key, pending);
      return pending;
    };
    const tx: FamilyTransaction = {
      async get<V>(key: string) {
        const item = writes.has(key) ? writes.get(key) : await read(key);
        return item && item.expiry > now ? structuredClone(item.value) as V : undefined;
      },
      put(key, value, expiry) {
        void read(key);
        writes.set(key, { revision: randomUUID(), expiry, value: structuredClone(value) });
      },
      delete(key) { void read(key); writes.set(key, null); },
    };
    let result: T;
    try {
      result = await run(tx, now);
    } catch (error) {
      await Promise.allSettled(reads.values());
      throw error;
    }
    const changes = await Promise.all([...reads].map(async ([key, pending]) =>
      ({ key, previous: await pending, next: writes.get(key) })));
    if (await store.commit(changes)) return result;
    await new Promise(resolve => setTimeout(resolve, (attempt + 1) * 8));
  }
  throw new HttpError(409, 'STATE_CHANGED', 'State changed. Try again.');
}
