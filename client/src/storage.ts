export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface SecretStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export class BrowserKeyValueStore implements KeyValueStore {
  async get(key: string): Promise<string | null> {
    return globalThis.localStorage?.getItem(key) ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    globalThis.localStorage?.setItem(key, value);
  }

  async remove(key: string): Promise<void> {
    globalThis.localStorage?.removeItem(key);
  }
}

/** Development fallback only. Tauri production builds inject Credential Manager storage. */
export class BrowserSecretStore implements SecretStore {
  constructor(private readonly prefix = "aiwriter.secret.") {}

  async get(key: string): Promise<string | null> {
    const name = this.prefix + key;
    const value = globalThis.sessionStorage.getItem(name) ?? globalThis.localStorage.getItem(name);
    if (value != null) await this.set(key, value);
    return value;
  }

  async set(key: string, value: string): Promise<void> {
    globalThis.sessionStorage.setItem(this.prefix + key, value);
    globalThis.localStorage.removeItem(this.prefix + key);
  }

  async remove(key: string): Promise<void> {
    globalThis.sessionStorage.removeItem(this.prefix + key);
    globalThis.localStorage.removeItem(this.prefix + key);
  }
}

type TauriBridge = { invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> };

export function createSecretStore(): SecretStore {
  const bridge = (globalThis as unknown as { __TAURI_INTERNALS__?: TauriBridge }).__TAURI_INTERNALS__;
  return bridge ? new TauriSecretStore(bridge) : new BrowserSecretStore();
}

export class TauriSecretStore implements SecretStore {
  constructor(private readonly bridge: TauriBridge) {}

  get(key: string): Promise<string | null> {
    return this.bridge.invoke<string | null>("local_secret_get", { key });
  }

  set(key: string, value: string): Promise<void> {
    return this.bridge.invoke<void>("local_secret_set", { key, value });
  }

  remove(key: string): Promise<void> {
    return this.bridge.invoke<void>("local_secret_delete", { key });
  }
}
