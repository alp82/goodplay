import "./light.css";

/** The light at the end of a page answers the hand: the seam goes where the pointer is, and the rings around our two links catch both lights when it comes near. */
export function light(footer: HTMLElement): void {
  const links = [...footer.querySelectorAll<HTMLElement>(".ours a")];
  const put = (element: HTMLElement, name: string, value: string) => element.style.setProperty(name, value);

  footer.addEventListener("pointermove", ({ clientX, clientY, pointerType }) => {
    if (pointerType === "touch") return;
    const { left, width } = footer.getBoundingClientRect();
    const places = links.map((link) => ({ link, place: link.getBoundingClientRect() }));
    put(footer, "--seam", `${(((clientX - left) / width) * 100).toFixed(1)}%`);
    footer.dataset.near = "";
    for (const { link, place } of places) {
      put(link, "--x", `${(clientX - place.left).toFixed(1)}px`);
      // From the middle of the sign, which stands in the middle of its link.
      put(link, "--y", `${(clientY - place.top - place.height / 2).toFixed(1)}px`);
    }
  });
  footer.addEventListener("pointerleave", () => {
    footer.style.removeProperty("--seam");
    delete footer.dataset.near;
  });
}
