import { parseV1, serializeV1 } from "./columns-v1";
import type { SubscriptionParams } from "./params";

export const maxSubscriptionUrlBytes = 16 * 1024;
export const maxPayloadBytes = 64 * 1024;
const versionPrefix = "1.";

export class SubscriptionTooLargeError extends Error {
  constructor() {
    super("Subscription payload exceeds the size limit");
  }
}

function toBase64Url(bytes: Uint8Array) {
  let binary = "";
  // 分块传参，避免浏览器对函数参数数量的限制。
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromBase64Url(value: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error("Invalid Base64URL");
  }
  const base64 = value.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(base64);
  if (btoa(binary).replace(/=+$/, "") !== base64) {
    throw new Error("Non-canonical Base64URL");
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** 将列式配置压缩并编码为订阅链接的 p 参数。 */
export async function encodeSubscription(params: SubscriptionParams) {
  const bytes = new TextEncoder().encode(serializeV1(params));
  if (bytes.length > maxPayloadBytes) {
    throw new SubscriptionTooLargeError();
  }

  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  return versionPrefix + toBase64Url(compressed);
}

async function inflateText(bytes: Uint8Array<ArrayBuffer>) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const reader = stream.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  let size = 0;
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        return text + decoder.decode();
      }
      size += value.byteLength;
      if (size > maxPayloadBytes) {
        await reader.cancel();
        throw new SubscriptionTooLargeError();
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

/** 解码独立的 p 参数，拒绝未知版本和超出上限的数据。 */
export async function decodeSubscription(payload: string): Promise<SubscriptionParams> {
  if (payload.length > maxSubscriptionUrlBytes) {
    throw new Error("Encoded subscription exceeds the URL limit");
  }
  if (!payload.startsWith(versionPrefix)) {
    throw new Error("Unsupported subscription version");
  }

  const bytes = fromBase64Url(payload.slice(versionPrefix.length));
  return parseV1(await inflateText(bytes));
}
