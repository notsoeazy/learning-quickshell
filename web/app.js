(() => {
  const base = new URL('./', location.href);
  const { render, catalogFromPlan, routeURL } = window.CourseMarkdown;
  const article = document.querySelector('article');
  const sidebar = document.querySelector('#sidebar');
  const menu = document.querySelector('#menu-toggle');
  const notice = document.querySelector('#notice');
  const mobile = matchMedia('(max-width: 780px)');
  let catalog = [];
  let documents;
  let currentDocument;
  let request = 0;

  function setSidebar(open, restoreFocus = false) {
    if (!open && sidebar.contains(document.activeElement)) restoreFocus = true;
    sidebar.hidden = !open;
    document.body.classList.toggle('sidebar-open', open);
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Hide chapters' : 'Show chapters');
    if (restoreFocus) menu.focus();
  }
  setSidebar(!mobile.matches);
  menu.addEventListener('click', () => setSidebar(sidebar.hidden));
  mobile.addEventListener('change', () => setSidebar(!mobile.matches));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && mobile.matches && !sidebar.hidden) setSidebar(false, true);
  });
  document.addEventListener('click', event => {
    if (mobile.matches && !sidebar.hidden && !sidebar.contains(event.target) && !menu.contains(event.target)) setSidebar(false);
  });

  async function read(name) {
    const url = new URL(name, base);
    url.searchParams.set('_', Date.now());
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Could not load ${name} (HTTP ${response.status}).`);
    return response.text();
  }

  function chapterNavigation(groups) {
    const nav = document.querySelector('#chapter-nav');
    nav.replaceChildren();
    const overview = document.createElement('a');
    overview.className = 'overview';
    overview.href = routeURL(base, 'LESSON-PLAN.md');
    overview.dataset.document = 'LESSON-PLAN.md';
    overview.textContent = 'Course overview';
    const count = document.createElement('span');
    count.textContent = `${catalog.length} chapters`;
    overview.append(count);
    nav.append(overview);
    for (const group of groups) {
      const heading = document.createElement('h2');
      heading.textContent = group.title;
      const list = document.createElement('ol');
      for (const chapter of group.chapters) {
        const item = document.createElement('li');
        const a = document.createElement('a');
        a.href = routeURL(base, chapter.name);
        a.dataset.document = chapter.name;
        const number = document.createElement('span');
        number.className = 'chapter-number';
        number.textContent = String(chapter.number).padStart(2, '0');
        const label = document.createElement('span');
        label.textContent = chapter.title;
        a.append(number, label);
        item.append(a);
        list.append(item);
      }
      nav.append(heading, list);
    }
  }

  function showOutline(outline, name) {
    for (const container of document.querySelectorAll('.outline, .mobile-outline')) {
      container.hidden = !outline.length;
      const list = container.querySelector('ul');
      list.replaceChildren();
      for (const { id, text } of outline) {
        const item = document.createElement('li');
        const a = document.createElement('a');
        a.href = routeURL(base, name, id);
        a.textContent = text;
        item.append(a);
        list.append(item);
      }
    }
  }

  function scrollToLocation(focus) {
    let id = location.hash.slice(1);
    try { id = decodeURIComponent(id); } catch { /* An invalid URL escape has no matching heading. */ }
    const target = document.getElementById(id);
    if (target) {
      for (let parent = target.parentElement; parent; parent = parent.parentElement) {
        if (parent.tagName === 'DETAILS') parent.open = true;
      }
      target.scrollIntoView();
    } else window.scrollTo(0, 0);
    if (focus) document.querySelector('#content').focus({ preventScroll: true });
  }

  function copyButtons() {
    for (const code of article.querySelectorAll('pre > code')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'copy';
      button.textContent = 'Copy';
      button.setAttribute('aria-label', 'Copy code block');
      button.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(code.textContent);
          button.textContent = 'Copied';
          notice.textContent = 'Code copied to clipboard.';
          setTimeout(() => { button.textContent = 'Copy'; notice.textContent = ''; }, 1600);
        } catch {
          notice.textContent = 'Clipboard unavailable. Select the code and copy it manually.';
        }
      });
      code.parentElement.append(button);
    }
  }

  async function loadPage(focus = false) {
    const sequence = ++request;
    currentDocument = null;
    const name = new URL(location.href).searchParams.get('page') || 'LESSON-PLAN.md';
    article.setAttribute('aria-busy', 'true');
    notice.textContent = '';
    try {
      if (!documents.has(name)) throw new Error('This document is not in the course.');
      const source = await read(name);
      if (sequence !== request) return;
      const rendered = render(source, name, base, documents);
      article.innerHTML = rendered.html;
      currentDocument = name;
      showOutline(rendered.outline, name);
      copyButtons();
      const index = catalog.findIndex(c => c.name === name);
      const chapter = catalog[index];
      const label = chapter ? `Chapter ${String(chapter.number).padStart(2, '0')}` : name === 'README.md' ? 'README & study checklist' : name === 'QUICKSHELL-COURSE.md' ? 'Complete course' : 'Course overview';
      document.querySelector('#page-label').textContent = label;
      document.title = `${chapter?.title || label} · Quickshell Notes`;
      document.querySelectorAll('[data-document]').forEach(a => {
        if (a.dataset.document === name) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
      const pagination = document.querySelector('.pagination');
      pagination.replaceChildren();
      if (chapter) {
        for (const [next, text] of [[catalog[index - 1], 'Previous chapter'], [catalog[index + 1], 'Next chapter']]) {
          if (!next) continue;
          const a = document.createElement('a');
          a.href = routeURL(base, next.name);
          const small = document.createElement('small');
          small.textContent = text;
          a.append(small, next.title);
          pagination.append(a);
        }
      }
      article.setAttribute('aria-busy', 'false');
      scrollToLocation(focus);
    } catch (error) {
      if (sequence !== request) return;
      currentDocument = null;
      article.replaceChildren();
      const heading = document.createElement('h1');
      heading.textContent = 'Unable to open this page';
      const message = document.createElement('p');
      message.textContent = `${error.message} Reload to retry, or return to the course overview.`;
      const a = document.createElement('a');
      a.href = base;
      a.textContent = 'Course overview';
      article.append(heading, message, a);
      article.setAttribute('aria-busy', 'false');
      showOutline([], name);
      document.querySelector('.pagination').replaceChildren();
    }
  }

  document.addEventListener('click', event => {
    const a = event.target.closest('a[href]');
    if (!a || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || a.target || a.hasAttribute('download')) return;
    const url = new URL(a.href);
    if (url.origin !== base.origin || ![base.pathname, `${base.pathname}index.html`].includes(url.pathname)) return;
    event.preventDefault();
    history.pushState(null, '', url);
    if (mobile.matches) setSidebar(false);
    const name = url.searchParams.get('page') || 'LESSON-PLAN.md';
    if (name === currentDocument) scrollToLocation(true);
    else loadPage(true);
  });
  window.addEventListener('popstate', () => {
    const name = new URL(location.href).searchParams.get('page') || 'LESSON-PLAN.md';
    if (name === currentDocument) scrollToLocation(false);
    else loadPage(false);
  });

  async function start() {
    try {
      const groups = catalogFromPlan(await read('LESSON-PLAN.md'));
      catalog = groups.flatMap(g => g.chapters);
      documents = new Set(['README.md', 'LESSON-PLAN.md', 'QUICKSHELL-COURSE.md', ...catalog.map(c => c.name)]);
      chapterNavigation(groups);
      await loadPage();
    } catch (error) {
      article.textContent = `Unable to load the course. ${error.message} Use an HTTP server or GitHub Pages, then reload.`;
      article.setAttribute('aria-busy', 'false');
    }
  }
  start();
})();
