// Keep esbuild's data URLs in JS. Only decoded image handles cross into Wasm.
export function decodeImages(...urls: string[]) {
  return Promise.all(
    urls.map(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image;
    }),
  );
}
