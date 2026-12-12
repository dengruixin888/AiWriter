export type AgentResumeEnvelope = {
  version: 1;
  iv: string;
  ciphertext: string;
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const MAX_SNAPSHOT_CHARACTERS = 1_500_000;

export function createAgentRecoveryKey(): string {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return encodeBase64Url(bytes);
}

export async function encryptAgentResumeSnapshot(
  snapshot: unknown,
  recoveryKey: string,
  projectId: string,
  runId: string,
): Promise<string> {
  const cryptoKey = await importRecoveryKey(recoveryKey);
  const serialized = JSON.stringify(snapshot);
  if (serialized.length > MAX_SNAPSHOT_CHARACTERS) throw new Error("AGENT_RESUME_SNAPSHOT_TOO_LARGE");
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const additionalData = encoder.encode(`aiwriter-agent-resume:v1:${projectId}:${runId}`);
  const ciphertext = await globalThis.crypto.subtle.encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv), additionalData: toArrayBuffer(additionalData), tagLength: 128 },
    cryptoKey,
    toArrayBuffer(encoder.encode(serialized)),
  );
  const envelope: AgentResumeEnvelope = {
    version: 1,
    iv: encodeBase64Url(iv),
    ciphertext: encodeBase64Url(new Uint8Array(ciphertext)),
  };
  return JSON.stringify(envelope);
}

export async function decryptAgentResumeSnapshot<T = unknown>(
  encodedEnvelope: string,
  recoveryKey: string,
  projectId: string,
  runId: string,
): Promise<T> {
  const envelope = JSON.parse(encodedEnvelope) as Partial<AgentResumeEnvelope>;
  if (envelope.version !== 1 || typeof envelope.iv !== "string" || typeof envelope.ciphertext !== "string") {
    throw new Error("INVALID_AGENT_RESUME_ENVELOPE");
  }
  const iv = decodeBase64Url(envelope.iv);
  const ciphertext = decodeBase64Url(envelope.ciphertext);
  if (encodedEnvelope.length > 2_100_000 || iv.length !== 12 || ciphertext.length < 16 || ciphertext.length > 2_000_000) {
    throw new Error("INVALID_AGENT_RESUME_ENVELOPE");
  }
  const additionalData = encoder.encode(`aiwriter-agent-resume:v1:${projectId}:${runId}`);
  const plaintext = await globalThis.crypto.subtle.decrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv), additionalData: toArrayBuffer(additionalData), tagLength: 128 },
    await importRecoveryKey(recoveryKey),
    toArrayBuffer(ciphertext),
  );
  return JSON.parse(decoder.decode(plaintext)) as T;
}

async function importRecoveryKey(value: string): Promise<CryptoKey> {
  let bytes: Uint8Array;
  try { bytes = decodeBase64Url(value); } catch (_) { throw new Error("INVALID_AGENT_RECOVERY_KEY"); }
  if (bytes.length !== 32) throw new Error("INVALID_AGENT_RECOVERY_KEY");
  return globalThis.crypto.subtle.importKey("raw", toArrayBuffer(bytes), { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
