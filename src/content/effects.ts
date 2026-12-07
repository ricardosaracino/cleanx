type Mark =
  | 'hidden'
  | 'collapsed-ad'
  | 'primary'
  | 'width-native'
  | 'width-frame'
  | 'width-layout'
  | 'width-root'
  | 'width-sidebar'
  | 'content-width'
  | 'frame'
  | 'columns'
  | 'layout'
  | 'sidebar'
  | 'float-search'
  | 'float-trends'
  | 'nav-label'
  | 'nav-text-host'
  | 'nav-symbol'
  | 'nav-frame'
  | 'nav-stack'
  | 'nav-scroll'
  | 'nav-account'
  | 'nav-fixed'
  | 'compose'
  | 'compose-space'
  | 'dock-launcher'
  | 'profile-header'
  | 'profile-search'
  | 'profile-popup'
  | 'search'
  | 'post'
  | 'post-separator';
export type Targets = Map<Element, Map<string, string>>;

export function attribute(
  targets: Targets,
  element: Element,
  name: string,
  value: string,
): void {
  let attributes = targets.get(element);
  if (!attributes) {
    attributes = new Map();
    targets.set(element, attributes);
  }
  attributes.set(name, value);
}

export function mark(
  targets: Targets,
  element: Element | null | undefined,
  name: Mark = 'hidden',
): void {
  if (!element) {
    return;
  }
  attribute(targets, element, `data-cleanx-${name}`, '');
}

// Native attribute changes are reversible. Controllers separately manage their
// extension-owned UI; native nodes and event handlers stay in place.
export class Effects {
  private applied = new Map<
    Element,
    Map<string, { original: string | null; value: string }>
  >();

  apply(targets: Targets): void {
    for (const [element, previous] of this.applied) {
      for (const [name, { original, value }] of previous) {
        if (targets.get(element)?.has(name)) {
          continue;
        }
        if (element.getAttribute(name) === value) {
          if (original === null) {
            element.removeAttribute(name);
          } else {
            element.setAttribute(name, original);
          }
        }
        previous.delete(name);
      }
      if (!previous.size) {
        this.applied.delete(element);
      }
    }
    for (const [element, names] of targets) {
      let previous = this.applied.get(element);
      if (!previous) {
        previous = new Map();
        this.applied.set(element, previous);
      }
      for (const [name, value] of names) {
        if (!previous.has(name)) {
          previous.set(name, { original: element.getAttribute(name), value });
        }
        if (element.getAttribute(name) !== value) {
          element.setAttribute(name, value);
        }
        previous.get(name)!.value = value;
      }
    }
  }

  clear(): void {
    this.apply(new Map());
  }
}
