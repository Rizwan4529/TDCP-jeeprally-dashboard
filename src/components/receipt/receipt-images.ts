import type {
  ReceiptImage,
  RegistrationReceipt,
} from "@/utils/registration-receipt";

/** Longest side of an embedded image, in pixels: sharp in print, small PDF. */
const MAX_IMAGE_SIDE = 1000;

/**
 * Loads one uploaded image and re-encodes it as a JPEG data URL. The PDF
 * renderer only reads JPEG and PNG, so other formats (e.g. WebP) are converted.
 * Resolves to null when the file cannot be fetched or decoded.
 */
async function toJpegDataUrl(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const bitmap = await createImageBitmap(await response.blob());
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    // White behind transparent PNGs, which JPEG cannot keep.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL("image/jpeg", 0.85);
  } catch {
    return null;
  }
}

/**
 * Returns a copy of the receipt with every photo and document image embedded,
 * so a missing or broken file shows a placeholder instead of failing the PDF.
 */
export async function embedReceiptImages(
  receipt: RegistrationReceipt,
): Promise<RegistrationReceipt> {
  const cache = new Map<string, Promise<string | null>>();
  const embed = async (image: ReceiptImage): Promise<ReceiptImage> => {
    if (!image.src) return image;
    if (!cache.has(image.src)) cache.set(image.src, toJpegDataUrl(image.src));
    const data = await cache.get(image.src)!;
    return data ? { ...image, src: data } : { ...image, src: null, unavailable: true };
  };

  const people = await Promise.all(
    receipt.team.people.map(async (person) => ({
      ...person,
      photo: await embed(person.photo),
      documents: await Promise.all(person.documents.map(embed)),
    })),
  );
  return { ...receipt, team: { ...receipt.team, people } };
}
