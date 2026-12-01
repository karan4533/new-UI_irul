/**
 * Test helper: an in-memory stand-in for the FastAPI ops collections used by the File Room
 * service (/api/v1/ops/fileroom-*). Only those paths are faked; every other call goes to the real
 * apiClient, and the live gate stays off unless a test turns `fileRoomLive.on` on.
 *
 * Import this module BEFORE any module that reaches apiClient or tokenStore (services included),
 * and use dynamic imports for those services so the mocks are in place when they link.
 * Requires node --experimental-test-module-mocks (see the "test" script in package.json).
 */
import { mock } from 'node:test';
import * as realTokenStore from '../../api/tokenStore.js';
import { apiClient as realApiClient } from '../../api/apiClient.js';

export const fileRoomLive = {
  on: false,
  store: new Map(),
  reset() {
    this.store.clear();
  },
  /** Run fn with the live gate on and an empty File Room store, then restore the gate. */
  async run(fn) {
    const wasOn = this.on;
    this.on = true;
    this.reset();
    try {
      return await fn();
    } finally {
      this.on = wasOn;
    }
  },
};

const OPS_FILEROOM = /\/api\/v1\/ops\/(fileroom-[^/?]+)(?:\/items\/([^?]+))?$/;

const rowsOf = (collection) => {
  if (!fileRoomLive.store.has(collection)) fileRoomLive.store.set(collection, new Map());
  return fileRoomLive.store.get(collection);
};

function fakeRoute(method, path, body) {
  const match = OPS_FILEROOM.exec(path);
  if (!match) return null;
  const [, collection, rawId] = match;
  const rows = rowsOf(collection);

  if (!rawId) {
    if (method !== 'get') return null;
    return Promise.resolve({ success: true, data: [...rows.values()] });
  }

  const id = decodeURIComponent(rawId);
  if (method === 'put') {
    const row = { ...body, id };
    rows.set(id, row);
    return Promise.resolve({ success: true, data: row });
  }
  if (method === 'delete') {
    rows.delete(id);
    return Promise.resolve({ success: true, data: { deleted: true, id } });
  }
  return null;
}

const liveApiClient = new Proxy(realApiClient, {
  get(target, prop) {
    if (prop === 'get' || prop === 'put' || prop === 'post' || prop === 'delete') {
      return (path, ...rest) => {
        const handled = fakeRoute(prop, path, rest[0]);
        if (handled) return handled;
        return target[prop](path, ...rest);
      };
    }
    const value = Reflect.get(target, prop, target);
    return typeof value === 'function' ? value.bind(target) : value;
  },
});

mock.module(new URL('../../api/apiClient.js', import.meta.url), {
  namedExports: { apiClient: liveApiClient },
});
mock.module(new URL('../../api/tokenStore.js', import.meta.url), {
  namedExports: { ...realTokenStore, isLiveApiEnabled: () => fileRoomLive.on },
});
