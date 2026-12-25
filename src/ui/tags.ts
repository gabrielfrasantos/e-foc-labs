// Puts each label of the stage on the point it names
export function placeTags(locate: (anchor: string) => { x: number; y: number }): void {
  for (const tag of document.querySelectorAll<HTMLElement>('.tag')) {
    const { x, y } = locate(tag.dataset['anchor']!);
    tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  }
}
