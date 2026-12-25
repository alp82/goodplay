/**
 * A picture, unpacked beside the page. `asIs`: its points are numbers and no colors, so nothing may adjust them.
 *
 * An `ImageDecoder` does it wherever there is one, and there is only over https or on the own computer. What `createImageBitmap` is given,
 * Firefox unpacks on the thread of the page, also when a worker asks. And WebKit brings it to the graphics card and back, for which each worker
 * first needs its own side of it: the letters take it most of a second that way.
 */
export async function unpacked(bytes: ArrayBuffer | Uint8Array<ArrayBuffer>, type: string, asIs = false): Promise<VideoFrame | ImageBitmap> {
  if (!("ImageDecoder" in self) || !(await ImageDecoder.isTypeSupported(type))) return await createImageBitmap(new Blob([bytes], { type }), asIs ? { colorSpaceConversion: "none", premultiplyAlpha: "none" } : {});
  const decoder = new ImageDecoder({ data: bytes, type, colorSpaceConversion: asIs ? "none" : "default" });
  const { image } = await decoder.decode();
  decoder.close();
  return image;
}
