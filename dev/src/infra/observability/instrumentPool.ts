import type { Pool } from 'pg';
import { requestDbStats } from './requestDbStats';

const CHECKED_OUT = Symbol('checkedOut');
const PATCHED = Symbol('patched');

const elapsed = (start: bigint) =>
  Number(process.hrtime.bigint() - start) / 1e9;

/** Soma a query na requisição atual. O contexto é capturado na chamada. */
function track(run: () => any) {
  const stats = requestDbStats.getStore();
  if (!stats) return run();

  stats.queries += 1;
  const start = process.hrtime.bigint();
  return run().finally(() => {
    stats.seconds += elapsed(start);
  });
}

/** Queries feitas em um client reservado (transações). */
function watchClient(client: any) {
  client[CHECKED_OUT] = true;

  // o pg-pool redefine release a cada checkout
  const release = client.release.bind(client);
  client.release = (error?: unknown) => {
    client[CHECKED_OUT] = false;
    return release(error);
  };

  if (client[PATCHED]) return;
  client[PATCHED] = true;

  const query = client.query.bind(client);
  client.query = (...args: any[]) => {
    const isCallback = typeof args[args.length - 1] === 'function';
    const isStream = typeof args[0]?.submit === 'function';
    // fora de transação a query já é contada em pool.query
    if (!client[CHECKED_OUT] || isCallback || isStream) return query(...args);
    return track(() => query(...args));
  };
}

export function instrumentPool(
  pool: Pool,
  onAcquire: (seconds: number) => void,
) {
  const target = pool as any;
  if (target[PATCHED]) return pool;
  target[PATCHED] = true;

  const connect = target.connect.bind(pool);
  const query = target.query.bind(pool);

  target.connect = (callback?: (...args: any[]) => void) => {
    const start = process.hrtime.bigint();
    const observe = () => onAcquire(elapsed(start));

    if (callback) {
      return connect((...args: any[]) => {
        observe();
        callback(...args);
      });
    }
    return connect().then((client: any) => {
      observe();
      watchClient(client);
      return client;
    });
  };

  target.query = (...args: any[]) =>
    typeof args[args.length - 1] === 'function'
      ? query(...args)
      : track(() => query(...args));

  return pool;
}
