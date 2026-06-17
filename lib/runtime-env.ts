import { getCloudflareContext } from '@opennextjs/cloudflare';

export async function getRuntimeEnv(name: string): Promise<string | undefined> {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const value = (env as Record<string, unknown>)[name];

    if (typeof value === 'string' && value.trim()) {
      return value;
    }
  } catch {
    // next dev does not always have a Cloudflare context.
  }

  const value = process.env[name];
  return value?.trim() || undefined;
}
