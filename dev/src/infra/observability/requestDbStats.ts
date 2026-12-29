import { AsyncLocalStorage } from 'async_hooks';

export interface RequestDbStats {
  queries: number;
  seconds: number;
}

export const requestDbStats = new AsyncLocalStorage<RequestDbStats>();
