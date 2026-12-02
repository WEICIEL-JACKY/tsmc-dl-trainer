function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(text: string): Uint8Array {
  const pad = text.length % 4 === 0 ? '' : '='.repeat(4 - (text.length % 4));
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function blobBytes(bytes: Uint8Array): BlobPart {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function deflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([blobBytes(bytes)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([blobBytes(bytes)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function encodePayload(value: unknown): Promise<string> {
  const json = JSON.stringify(value);
  const plain = new TextEncoder().encode(json);
  try {
    const packed = await deflateRaw(plain);
    return `1${bytesToBase64Url(packed)}`;
  } catch {
    return `0${bytesToBase64Url(plain)}`;
  }
}

export async function decodePayload<T = unknown>(token: string): Promise<T> {
  const trimmed = token.trim();
  if (!trimmed) throw new Error('空的內容');
  const flag = trimmed[0];
  const body = trimmed.slice(1);
  if (flag !== '0' && flag !== '1') throw new Error('無法讀取這組內容');
  const bytes = base64UrlToBytes(body);
  const raw = flag === '1' ? await inflateRaw(bytes) : bytes;
  const json = new TextDecoder().decode(raw);
  return JSON.parse(json) as T;
}
