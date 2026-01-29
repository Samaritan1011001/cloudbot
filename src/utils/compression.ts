/**
 * Data Compression Utility
 * Provides compression for session data to optimize KV storage
 */

/**
 * Compress string data using CompressionStream
 * Note: CompressionStream is available in Cloudflare Workers
 */
export async function compress(data: string): Promise<string> {
  const encoder = new TextEncoder();
  const inputBytes = encoder.encode(data);
  
  // Create compression stream
  const compressionStream = new CompressionStream('gzip');
  const writer = compressionStream.writable.getWriter();
  const reader = compressionStream.readable.getReader();
  
  // Write data to compression stream
  writer.write(inputBytes);
  writer.close();
  
  // Read compressed data
  const chunks: Uint8Array[] = [];
  let totalLength = 0;
  
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    totalLength += value.length;
  }
  
  // Combine chunks
  const compressed = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    compressed.set(chunk, offset);
    offset += chunk.length;
  }
  
  // Convert to base64 for storage
  return btoa(String.fromCharCode(...compressed));
}

/**
 * Decompress string data using DecompressionStream
 */
export async function decompress(compressedBase64: string): Promise<string> {
  // Decode base64
  const compressedString = atob(compressedBase64);
  const compressed = new Uint8Array(compressedString.length);
  for (let i = 0; i < compressedString.length; i++) {
    compressed[i] = compressedString.charCodeAt(i);
  }
  
  // Create decompression stream
  const decompressionStream = new DecompressionStream('gzip');
  const writer = decompressionStream.writable.getWriter();
  const reader = decompressionStream.readable.getReader();
  
  // Write compressed data
  writer.write(compressed);
  writer.close();
  
  // Read decompressed data
  const chunks: Uint8Array[] = [];
  let totalLength = 0;
  
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    totalLength += value.length;
  }
  
  // Combine chunks
  const decompressed = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    decompressed.set(chunk, offset);
    offset += chunk.length;
  }
  
  // Decode UTF-8
  const decoder = new TextDecoder();
  return decoder.decode(decompressed);
}

/**
 * Check if compression would be beneficial (data size threshold)
 * Only compress if data is larger than 1KB
 */
export function shouldCompress(data: string): boolean {
  return data.length > 1024;
}

/**
 * Estimate compression ratio (for logging/metrics)
 */
export async function estimateCompressionRatio(data: string): Promise<number> {
  const originalSize = new TextEncoder().encode(data).length;
  const compressed = await compress(data);
  const compressedSize = compressed.length;
  return compressedSize / originalSize;
}
