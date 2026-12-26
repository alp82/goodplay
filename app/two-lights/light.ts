import "./light.css";

/** The light at the end of a page answers the hand: the seam goes where the pointer is, and the rings around our two links catch both lights when it comes near. */
export function light(footer: HTMLElement): void {
  const signs = [...footer.querySelectorAll<HTMLElement>(".ours img")];
  const put = (element: HTMLElement, name: string, value: string) => element.style.setProperty(name, value);

  footer.addEventListener("pointermove", ({ clientX, clientY, pointerType }) => {
    if (pointerType === "touch") return;
    const { left, width } = footer.getBoundingClientRect();
    const places = signs.map((sign) => sign.getBoundingClientRect());
    put(footer, "--seam", `${(((clientX - left) / width) * 100).toFixed(1)}%`);
    footer.dataset.near = "";
    for (const [i, place] of places.entries()) {
      const link = signs[i]!.parentElement!;
      put(link, "--x", `${(clientX - place.left).toFixed(1)}px`);
      put(link, "--y", `${(clientY - place.top).toFixed(1)}px`);
    }
  });
  footer.addEventListener("pointerleave", () => {
    footer.style.removeProperty("--seam");
    delete footer.dataset.near;
  });
}
