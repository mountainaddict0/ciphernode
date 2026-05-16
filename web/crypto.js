const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function randomUid() {
  const digits = crypto.getRandomValues(new Uint8Array(12));
  const segments = [];
  for (let index = 0; index < digits.length; index += 1) {
    digits[index] = digits[index] % 10;
  }
  for (let index = 0; index < 3; index += 1) {
    const offset = index * 4;
    segments.push(Array.from(digits.slice(offset, offset + 4)).join(""));
  }
  return segments.join("-");
}

export async function stripMetadataAndReadBytes(file) {
  if (file.type.startsWith("image/")) {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) {
      throw new Error("Canvas context unavailable for image sanitization.");
    }
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const sanitizedBlob = await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error("Failed to sanitize image payload."));
          return;
        }
        resolve(blob);
      }, "image/png", 1.0);
    });
    return new Uint8Array(await sanitizedBlob.arrayBuffer());
  }

  return new Uint8Array(await file.arrayBuffer());
}

export async function encryptFileForUpload(file) {
  const payloadBytes = await stripMetadataAndReadBytes(file);
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    payloadBytes
  );
  const rawKey = new Uint8Array(await crypto.subtle.exportKey("raw", key));

  return {
    encryptedBlob: new Blob([iv, new Uint8Array(ciphertext)], { type: "application/octet-stream" }),
    decryptionKey: rawKey,
    iv,
    originalName: file.name.replace(/[\r\n]/g, "_")
  };
}

export async function decryptFileInMemory(encryptedBlob, rawKey) {
  const blobBytes = new Uint8Array(await encryptedBlob.arrayBuffer());
  const iv = blobBytes.slice(0, 12);
  const ciphertext = blobBytes.slice(12);
  const key = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["decrypt"]);
  const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  return new Uint8Array(plaintext);
}

export function encodeUtf8(text) {
  return textEncoder.encode(text);
}

export function decodeUtf8(bytes) {
  return textDecoder.decode(bytes);
}