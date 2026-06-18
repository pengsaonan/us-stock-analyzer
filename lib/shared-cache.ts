import { getCloudflareContext } from '@opennextjs/cloudflare';

interface SharedCacheEntry<T> {
  value: T;
  expiresAt: number;
}

interface AppKVNamespace {
  get<T>(key: string, type: 'json'): Promise<T | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

type AppCacheEnv = CloudflareEnv & {
  APP_CACHE?: AppKVNamespace;
};

async function getAppCache(): Promise<AppKVNamespace> {
  const { env } = await getCloudflareContext({ async: true });
  const cache = (env as AppCacheEnv).APP_CACHE;

  if (!cache) {
    throw new Error('缺少 Cloudflare KV 绑定 APP_CACHE，无法跨设备共享缓存');
  }

  return cache;
}

export async function readSharedCache<T>(key: string): Promise<T | null> {
  const cache = await getAppCache();
  const entry = await cache.get<SharedCacheEntry<T>>(key, 'json');

  if (!entry) {
    return null;
  }

  if (Date.now() >= entry.expiresAt) {
    await cache.delete(key);
    return null;
  }

  return entry.value;
}

export async function writeSharedCache<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
  const cache = await getAppCache();
  await cache.put(
    key,
    JSON.stringify({
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    }),
    { expirationTtl: ttlSeconds }
  );
}

export async function readSharedJson<T>(key: string): Promise<T | null> {
  const cache = await getAppCache();
  return cache.get<T>(key, 'json');
}

export async function writeSharedJson<T>(key: string, value: T): Promise<void> {
  const cache = await getAppCache();
  await cache.put(key, JSON.stringify(value));
}

export async function deleteSharedKey(key: string): Promise<void> {
  const cache = await getAppCache();
  await cache.delete(key);
}
