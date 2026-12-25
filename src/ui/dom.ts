export const element = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
export const input = (id: string) => element<HTMLInputElement>(id);

// Runs `create`, or says in the stage that the browser has no WebGL
export function createScene<T>(stage: HTMLElement, create: () => T): T | undefined {
  try {
    return create();
  } catch (error) {
    console.error(error);
    stage.classList.add('without-scene');
    stage.insertAdjacentHTML('beforeend', '<p class="failed">Your browser cannot show 3D graphics (WebGL). The charts and the test below still work.</p>');
    return undefined;
  }
}
