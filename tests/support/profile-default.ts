export type ProfileFixtureOptions = {
  hydrationDelay?: number;
  tabsDelay?: number;
  menuDelay?: number;
  routeDelay?: number;
  pointerMenu?: boolean;
  buttonItems?: boolean;
  hard?: 'all' | 'media' | 'photo';
  asyncHard?: boolean;
  hardDelay?: number;
  missingChoice?: boolean;
};

// The active tab becomes a menu button, as in the cached modern X profile.
// Both routes and rendered content change in the native handler, never tests.
export function profileDefaultFixture(
  layout: string,
  options: ProfileFixtureOptions = {},
): string {
  return `<!doctype html><html lang="en" ${layout === 'modern' ? 'data-app-version="fixture"' : ''}>
  <head><meta charset="utf-8"><title>Profile fixture</title><style>
    body { font:16px sans-serif; margin:24px; } a,button { padding:12px; margin:4px; }
    [role=menu] { padding:16px; background:#ddd; position:fixed; top:180px; left:24px; z-index:3; }
    [role=tablist] { display:flex; margin-block:30px; }
  </style></head><body>
  <nav aria-label="Fixture navigation"><a href="/home" id="home-link">Home</a><a href="/alice" id="alice-link">Alice</a><a href="/bob" id="bob-link">Bob</a><button id="unrelated-menu">Other menu</button></nav>
  <main role="main"><div ${layout === 'classic' ? 'data-testid="primaryColumn"' : ''} id="primary"></div></main>
  <script>
    const options = ${JSON.stringify(options)};
    document.documentElement.dataset.documentId = crypto.randomUUID();
    let hydrated = !options.hydrationDelay;
    let tabsReady = !options.tabsDelay;
    let generation = 0;
    let trigger = null;
    const root = () => '/' + (location.pathname.split('/')[1] || 'alice');
    const view = () => location.pathname.endsWith('/all') ? 'all' : location.pathname.endsWith('/media') ? (new URL(location.href).searchParams.get('filter') === 'photo' ? 'photos' : 'videos') : 'posts';
    const closeMenu = () => {
      generation++;
      document.querySelector('#native-menu')?.remove();
      trigger?.setAttribute('aria-expanded', 'false');
      trigger?.removeAttribute('aria-controls');
      trigger = null;
    };
    function render() {
      closeMenu();
      if (location.pathname === '/home') { document.querySelector('#primary').innerHTML = '<h1>Home</h1>'; return; }
      const media = location.pathname.endsWith('/media');
      const posts = !media && !location.pathname.endsWith('/with_replies');
      const first = posts ? '<button id="posts-tab" role="tab" aria-selected="true" aria-haspopup="menu" aria-expanded="false">' + (view() === 'all' ? 'All' : 'Posts') + '</button>' : '<a id="posts-tab" role="tab" aria-selected="false" href="' + root() + '">Posts</a>';
      const last = media ? '<button id="media-tab" role="tab" aria-selected="true" aria-haspopup="menu" aria-expanded="false">' + (view() === 'photos' ? 'Photos' : 'Videos') + '</button>' : '<a id="media-tab" role="tab" aria-selected="false" href="' + root() + '/media">Media</a>';
      document.querySelector('#primary').innerHTML = '<h1>Profile</h1><div data-testid="UserProfileHeader_Items"><div data-testid="UserDescription">Profile bio</div></div>' + (tabsReady ? '<div role="tablist">' + first + '<a id="replies-tab" role="tab" aria-selected="' + (!posts && !media) + '" href="' + root() + '/with_replies">Replies</a>' + last + '</div>' : '') + '<section id="content" data-view="' + view() + '">' + view() + ' content</section>';
    }
    function route(destination) {
      const url = new URL(destination, location.href);
      const kind = url.pathname.endsWith('/all') ? 'all' : url.searchParams.get('filter') === 'photo' ? 'photo' : url.pathname.endsWith('/media') ? 'media' : '';
      if (options.hard === kind) {
        document.documentElement.dataset.hardQueued = kind;
        if (options.asyncHard) setTimeout(() => location.assign(destination), options.hardDelay ?? 40);
        else location.assign(destination);
        return;
      }
      const change = () => { history.pushState({ fixture:true }, '', destination); render(); };
      if (options.routeDelay) setTimeout(change, options.routeDelay);
      else change();
    }
    function openMenu(button) {
      if (trigger === button) { closeMenu(); return; }
      closeMenu();
      trigger = button;
      button.setAttribute('aria-expanded', 'true');
      button.setAttribute('aria-controls', 'native-menu');
      const token = generation;
      const show = () => {
        if (token !== generation || !button.isConnected) return;
        const media = button.id === 'media-tab';
        const entries = media ? [['Photos', root() + '/media?filter=photo'], ['Videos', root() + '/media']] : [['All', root() + '/all'], ['Posts', root()]];
        const menu = document.createElement('div');
        menu.id = 'native-menu'; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-labelledby', button.id);
        menu.innerHTML = entries.filter((entry,index) => !options.missingChoice || index !== 0).map(([label,href]) => options.buttonItems ? '<button role="menuitemradio" aria-checked="false" data-route="' + href + '">' + label + '</button>' : '<a role="menuitem" href="' + href + '">' + label + '</a>').join('');
        document.body.append(menu);
      };
      if (options.menuDelay) setTimeout(show, options.menuDelay);
      else show();
    }
    document.addEventListener('pointerdown', event => {
      if (!hydrated) return;
      const button = event.target.closest('[role=tab][aria-haspopup=menu]');
      if (options.pointerMenu && button) { event.preventDefault(); openMenu(button); }
    });
    document.addEventListener('click', event => {
      if (!hydrated) return;
      const button = event.target.closest('[role=tab][aria-haspopup=menu]');
      if (button) { if (!options.pointerMenu || event.detail === 0) openMenu(button); return; }
      const target = event.target.closest('a[href], [data-route]');
      if (target) {
        event.preventDefault();
        route(target.getAttribute('href') || target.dataset.route);
      }
      if (event.target.closest('#unrelated-menu')) {
        closeMenu();
        const menu = document.createElement('div'); menu.id = 'native-menu'; menu.setAttribute('role', 'menu');
        menu.innerHTML = '<button role="menuitem">Photos</button>'; document.body.append(menu);
      }
    });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') closeMenu(); });
    addEventListener('popstate', render);
    if (options.hydrationDelay) setTimeout(() => { hydrated = true; }, options.hydrationDelay);
    if (options.tabsDelay) setTimeout(() => { tabsReady = true; render(); }, options.tabsDelay);
    render();
  </script></body></html>`;
}
