import type { Page } from '@playwright/test';

export async function settleModal(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
}

export async function sampleModalLayout(page: Page) {
  return page.evaluate(() => {
    const read = () => {
      const primary = document.querySelector(
        '[data-testid="primaryColumn"], main[class*="--x-main-column-width"]',
      )!;
      const sidebar = document.querySelector(
        '[data-testid="sidebarColumn"], main ~ aside',
      )!;
      const bounds = primary.getBoundingClientRect();
      const compose = document.querySelector('[aria-label="Post"]')!;
      const search = sidebar.querySelector('form')!;
      const trends = sidebar.querySelector('#trends')!;
      return {
        width: bounds.width,
        left: bounds.left,
        sidebar: getComputedStyle(sidebar).visibility,
        sidebarDisplay: getComputedStyle(sidebar).display,
        compose: getComputedStyle(compose).position,
        search: getComputedStyle(search).visibility,
        trends: getComputedStyle(trends).visibility,
        profile: document.documentElement.matches(
          '[data-cleanx-route~="profile"]',
        ),
        headerTop:
          document.querySelector('#profile-toolbar')?.getBoundingClientRect()
            .top ?? null,
      };
    };
    const baseline = read();
    const frames: (typeof baseline)[] = [];
    let frame = 0;
    const sample = () => {
      frames.push(read());
      frame = requestAnimationFrame(sample);
    };
    frame = requestAnimationFrame(sample);
    Object.assign(window, {
      finishModalSamples: () => {
        cancelAnimationFrame(frame);
        return frames;
      },
    });
    return baseline;
  });
}

type Layout = Awaited<ReturnType<typeof sampleModalLayout>>;

export async function finishModalSamples(page: Page): Promise<Layout[]> {
  return page.evaluate(() => {
    const state = window as typeof window & {
      finishModalSamples: () => Layout[];
    };
    return state.finishModalSamples();
  });
}

export async function openModal(
  page: Page,
  path: string,
  order: 'url-first' | 'dom-first',
): Promise<void> {
  await page.evaluate(
    async ({ path, order }) => {
      const primary = document.querySelector(
        '[data-testid="primaryColumn"], main[class*="--x-main-column-width"]',
      )!;
      const mount = () => {
        const modal = document.createElement('div');
        modal.id = 'test-modal';
        modal.setAttribute('role', 'dialog');
        if (document.documentElement.hasAttribute('data-app-version')) {
          modal.setAttribute('data-slot', 'xds-modal-surface');
        } else {
          modal.setAttribute('aria-labelledby', 'modal-header');
        }
        modal.style.cssText =
          'position:fixed;inset:80px auto auto 40%;width:400px;z-index:100;background:white;padding:12px';
        modal.innerHTML = `
          <h2 id="modal-header">Compose</h2>
          <textarea aria-label="Reply text"></textarea>
          <div class="[--x-main-column-width:280px]" id="modal-frame" style="width:280px;max-width:280px">
            <main style="width:180px;max-width:180px"><p>Modal content</p></main>
            <aside id="modal-aside" style="width:80px"><form role="search"><input aria-label="Modal search"></form></aside>
          </div>`;
        document.body.append(modal);
        primary.setAttribute('inert', '');
        primary.setAttribute('aria-hidden', 'true');
      };
      if (order === 'url-first') {
        history.pushState({}, '', path);
        await new Promise(requestAnimationFrame);
        mount();
      } else {
        mount();
        await new Promise(requestAnimationFrame);
        history.pushState({}, '', path);
      }
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    },
    { path, order },
  );
}

export async function closeModal(
  page: Page,
  path: string,
  order: 'url-first' | 'dom-first',
): Promise<void> {
  await page.evaluate(
    async ({ path, order }) => {
      const unmount = () => {
        document.querySelector('#test-modal')?.remove();
        const primary = document.querySelector(
          '[data-testid="primaryColumn"], main[class*="--x-main-column-width"]',
        )!;
        primary.removeAttribute('inert');
        primary.removeAttribute('aria-hidden');
      };
      if (order === 'url-first') {
        history.replaceState({}, '', path);
        await new Promise(requestAnimationFrame);
        unmount();
      } else {
        unmount();
        await new Promise(requestAnimationFrame);
        history.replaceState({}, '', path);
      }
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    },
    { path, order },
  );
}
