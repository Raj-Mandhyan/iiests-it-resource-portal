import crypto from 'crypto';

/**
 * Isolated in-memory fake Redis client with TTL expiration, atomic INCR,
 * SCRIPT LOAD / EVALSHA support for rate-limit-redis, and outage toggling.
 */
export class FakeRedisClient {
  public isOpen = true;
  public isReady = true;
  public failAllCommands = false;
  private store = new Map<string, { value: string; expiresAt: number | null }>();
  private scripts = new Map<string, string>();
  private nowOffsetMs = 0;

  private now(): number {
    return Date.now() + this.nowOffsetMs;
  }

  public advanceTimeMs(ms: number): void {
    this.nowOffsetMs += ms;
  }

  private assertAvailable(): void {
    if (this.failAllCommands || !this.isReady) {
      throw new Error('ECONNREFUSED: Simulated Redis outage');
    }
  }

  private getValidEntry(key: string): { value: string; expiresAt: number | null } | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt !== null && entry.expiresAt <= this.now()) {
      this.store.delete(key);
      return null;
    }
    return entry;
  }

  async connect(): Promise<void> {
    if (this.failAllCommands) throw new Error('Simulated connect failure');
    this.isOpen = true;
    this.isReady = true;
  }

  async quit(): Promise<void> {
    this.isOpen = false;
    this.isReady = false;
  }

  destroy(): void {
    this.isOpen = false;
    this.isReady = false;
  }

  async ping(): Promise<string> {
    this.assertAvailable();
    return 'PONG';
  }

  async get(key: string): Promise<string | null> {
    this.assertAvailable();
    const entry = this.getValidEntry(key);
    return entry ? entry.value : null;
  }

  async mGet(keys: string[]): Promise<(string | null)[]> {
    this.assertAvailable();
    return keys.map((k) => {
      const entry = this.getValidEntry(k);
      return entry ? entry.value : null;
    });
  }

  async set(key: string, value: string, opts?: { EX?: number; PX?: number }): Promise<string> {
    this.assertAvailable();
    let expiresAt: number | null = null;
    if (opts?.EX) expiresAt = this.now() + opts.EX * 1000;
    if (opts?.PX) expiresAt = this.now() + opts.PX;
    this.store.set(key, { value, expiresAt });
    return 'OK';
  }

  async incr(key: string): Promise<number> {
    this.assertAvailable();
    const entry = this.getValidEntry(key);
    const next = entry ? parseInt(entry.value, 10) + 1 : 1;
    this.store.set(key, { value: String(next), expiresAt: entry ? entry.expiresAt : null });
    return next;
  }

  async del(keys: string | string[]): Promise<number> {
    this.assertAvailable();
    const list = Array.isArray(keys) ? keys : [keys];
    let count = 0;
    for (const k of list) {
      if (this.store.delete(k)) count++;
    }
    return count;
  }

  async sendCommand(args: string[]): Promise<any> {
    this.assertAvailable();
    const cmd = args[0].toUpperCase();

    if (cmd === 'SCRIPT' && args[1]?.toUpperCase() === 'LOAD') {
      const script = args[2] || '';
      const sha = crypto.createHash('sha1').update(script).digest('hex');
      this.scripts.set(sha, script);
      return sha;
    }

    if (cmd === 'EVALSHA') {
      const sha = args[1];
      const script = this.scripts.get(sha);
      if (!script) {
        throw new Error('NOSCRIPT No matching script');
      }
      const key = args[3];
      if (script.includes('INCR')) {
        const windowMs = parseInt(args[5] || '60000', 10);
        const existing = this.getValidEntry(key);
        const totalHits = existing ? parseInt(existing.value, 10) + 1 : 1;
        const expiresAt = existing?.expiresAt ?? this.now() + windowMs;
        this.store.set(key, { value: String(totalHits), expiresAt });
        const ttlMs = Math.max(1, expiresAt - this.now());
        return [totalHits, ttlMs];
      } else {
        const existing = this.getValidEntry(key);
        if (!existing) return [0, -2];
        const ttlMs = existing.expiresAt ? Math.max(1, existing.expiresAt - this.now()) : -1;
        return [parseInt(existing.value, 10), ttlMs];
      }
    }

    if (cmd === 'DECR') {
      const key = args[1];
      const entry = this.getValidEntry(key);
      const next = entry ? Math.max(0, parseInt(entry.value, 10) - 1) : 0;
      this.store.set(key, { value: String(next), expiresAt: entry ? entry.expiresAt : null });
      return next;
    }

    if (cmd === 'DEL') {
      return this.del(args.slice(1));
    }

    if (cmd === 'PING') {
      return 'PONG';
    }

    throw new Error(`Unsupported fake command: ${cmd}`);
  }
}
