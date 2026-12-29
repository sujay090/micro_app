import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat, type ImageRef } from "expo-image-manipulator";
import { agentMemberApi } from "./api/client";
import type { FileField } from "./memberRegistration";

export type SelectedFile = {
  uri: string;
  name: string;
  mimeType?: string | null;
  size?: number;
};

export type UploadProgress = "preparing" | number;

export class MemberUploadError extends Error {
  constructor(readonly field: FileField, message: string) {
    super(message);
  }
}

async function prepareFile(field: FileField, file: SelectedFile, temporary: File[]) {
  const size = file.size ?? new File(file.uri).size;
  if (!file.mimeType || !Number.isSafeInteger(size) || size < 1) {
    throw new MemberUploadError(field, "Could not read the file details. Select it again.");
  }
  const original = { uri: file.uri, name: file.name, contentType: file.mimeType, size };
  if (size <= 500 * 1024 || !file.mimeType.startsWith("image/")) return original;

  const photo = field === "photograph";
  const edge = photo ? 1440 : 2200;
  let context: ReturnType<typeof ImageManipulator.manipulate> | undefined;
  let image: ImageRef | undefined;
  try {
    context = ImageManipulator.manipulate(file.uri, { maxWidth: edge, maxHeight: edge });
    image = await context.renderAsync();
    const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: photo ? 0.82 : 0.89 });
    if (result.uri === file.uri) return original;
    const copy = new File(result.uri);
    temporary.push(copy);
    const bytes = copy.size;
    if (!Number.isSafeInteger(bytes) || bytes <= 0 || bytes >= size) return original;
    return {
      uri: result.uri,
      name: file.name.replace(/\.[^.]+$/, "") + ".jpg",
      contentType: "image/jpeg",
      size: bytes,
    };
  } catch {
    return original;
  } finally {
    image?.release();
    context?.release();
  }
}

export async function uploadMemberFiles(
  files: Partial<Record<FileField, SelectedFile>>,
  report: (progress: UploadProgress) => void,
) {
  const keys: Partial<Record<FileField, string>> = {};
  const temporary: File[] = [];
  const items: { field: FileField; file: Awaited<ReturnType<typeof prepareFile>> }[] = [];
  try {
    // Limit peak bitmap memory before starting up to four parallel transfers.
    for (const field of Object.keys(files) as FileField[]) {
      const selected = files[field];
      if (!selected) continue;
      if (!items.length) report("preparing");
      items.push({ field, file: await prepareFile(field, selected, temporary) });
    }
    if (!items.length) return keys;
    const total = items.reduce((sum, item) => sum + item.file.size, 0);
    const sent = items.map(() => 0);
    report(0);
    const tickets = await Promise.all(items.map(async ({ field, file }) => {
      try {
        return await agentMemberApi.requestUpload(file, field === "photograph" ? "image" : "document");
      } catch (error) {
        throw new MemberUploadError(field, error instanceof Error ? error.message : "Could not prepare this upload.");
      }
    }));

    // Wait for all transfers before cleaning up the temporary images or enabling retry.
    const results = await Promise.allSettled(items.map(async ({ field, file }, index) => {
      const update = (fraction: number) => {
        sent[index] = Math.max(sent[index], fraction * file.size);
        const loaded = sent.reduce((sum, bytes) => sum + bytes, 0);
        report(Math.min(99, Math.floor(100 * loaded / total)));
      };
      keys[field] = await agentMemberApi.uploadFile(file, tickets[index], update);
      update(1);
    }));
    for (const [index, result] of results.entries()) {
      if (result.status !== "rejected") continue;
      const message = result.reason instanceof Error
        ? result.reason.message : "File upload failed. Please try again.";
      throw new MemberUploadError(items[index].field, message);
    }
    report(100);
    return keys;
  } finally {
    for (const file of temporary) {
      try { file.delete(); } catch { /* The OS may have evicted the cache file. */ }
    }
  }
}
