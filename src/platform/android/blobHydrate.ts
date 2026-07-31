const blobByMediaId = new Map<string, { url: string; source: string }>();
const inflight = new Map<string, Promise<string>>();

function isAppAssetsMediaUrl(url: string): boolean {
  return (
    url.includes("appassets.androidplatform.net/cms-media/") ||
    url.startsWith("appassets://")
  );
}

export function revokeAndroidMediaBlob(mediaId: string) {
  const entry = blobByMediaId.get(mediaId);
  if (entry) {
    URL.revokeObjectURL(entry.url);
    blobByMediaId.delete(mediaId);
  }
}

export function clearAndroidMediaBlobs() {
  for (const { url } of blobByMediaId.values()) URL.revokeObjectURL(url);
  blobByMediaId.clear();
  inflight.clear();
}

export async function hydrateAndroidMediaUrl(
  mediaId: string,
  sourceUrl: string,
): Promise<string> {
  if (!sourceUrl) return sourceUrl;
  if (sourceUrl.startsWith("blob:")) return sourceUrl;
  if (!isAppAssetsMediaUrl(sourceUrl)) return sourceUrl;

  const cached = blobByMediaId.get(mediaId);
  if (cached && cached.source === sourceUrl) return cached.url;

  const existing = inflight.get(mediaId);
  if (existing) return existing;

  const task = (async () => {
    const response = await fetch(sourceUrl, { cache: "force-cache" });
    if (!response.ok) {
      throw new Error(`Hydrate blob thất bại: HTTP ${response.status}`);
    }
    const blob = await response.blob();
    if (blob.size <= 0) {
      throw new Error("Hydrate blob rỗng");
    }

    revokeAndroidMediaBlob(mediaId);
    const objectUrl = URL.createObjectURL(blob);
    blobByMediaId.set(mediaId, { url: objectUrl, source: sourceUrl });
    console.log(
      `[AndroidBlob] Hydrated ${mediaId} → blob (${blob.size} bytes, type=${blob.type || "?"})`,
    );
    return objectUrl;
  })().finally(() => {
    inflight.delete(mediaId);
  });

  inflight.set(mediaId, task);
  return task;
}
