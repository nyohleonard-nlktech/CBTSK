const largeEnoughToShrink = 1_000_000;
const longestSide = 2200;

/**
 * Makes a large phone photo smaller before upload, which saves mobile data and stays under the size limit.
 * The text on a document stays readable. Anything that is not a photo, or cannot be read, is returned as it is.
 */
export async function shrinkImage(file: File): Promise<File> {
  if (!["image/jpeg", "image/png"].includes(file.type) || file.size < largeEnoughToShrink) return file;
  try {
    const image = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, longestSide / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    const smaller = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
    if (!smaller || smaller.size >= file.size) return file;
    return new File([smaller], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" });
  } catch {
    return file;
  }
}
