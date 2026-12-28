/** Verkleinert ein Foto im Browser. Beim Neuzeichnen fallen Aufnahmeort und andere Kameradaten weg. */
export async function shrinkPhoto(file: File, max: number): Promise<Blob> {
  const image = await createImageBitmap(file), scale = Math.min(1, max / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height); image.close();
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("photo"))), "image/jpeg", 0.8));
}
