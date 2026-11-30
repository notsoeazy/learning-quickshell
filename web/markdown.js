/* Shared Markdown rendering and document routing, used by the reader and tests. */
(() => {
  const slug = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replaceAll(' ', '-');

  function routeURL(base, document, hash = '') {
    const url = new URL(base);
    url.searchParams.set('page', document);
    url.hash = hash;
    return url;
  }

  function documentLink(href, name, base, documents) {
    const resolved = new URL(href, new URL(name, base));
    if (resolved.origin !== base.origin || !resolved.pathname.startsWith(base.pathname)) return null;
    const document = decodeURIComponent(resolved.pathname.slice(base.pathname.length));
    return documents.has(document) ? routeURL(base, document, resolved.hash) : null;
  }

  function render(source, name, base, documents) {
    const md = window.markdownit('commonmark', { html: true });
    md.enable(['table', 'strikethrough']);
    const tokens = md.parse(source, {});
    const seen = new Map();
    const outline = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (token.type === 'heading_open') {
        const text = tokens[i + 1].children.filter(t => ['text', 'code_inline'].includes(t.type)).map(t => t.content).join('');
        const stem = slug(text);
        let count = seen.get(stem) || 0;
        let id = count ? `${stem}-${count}` : stem;
        while (seen.has(`id:${id}`)) id = `${stem}-${++count}`;
        seen.set(stem, count + 1);
        seen.set(`id:${id}`, true);
        token.attrSet('id', id);
        if (text.startsWith('Chapter ') && token.tag === 'h2') token.tag = tokens[i + 2].tag = 'h1';
        if (['h2', 'h3'].includes(token.tag)) outline.push({ id, text });
      }
      if (token.type === 'inline' && token.children?.length) {
        const first = token.children[0];
        if (tokens[i - 1]?.type === 'paragraph_open' && first.type === 'text' && /^\[[ xX]\] /.test(first.content)) {
          const checkbox = new token.constructor('html_inline', '', 0);
          checkbox.content = `<input type="checkbox" disabled aria-label="Checklist item"${first.content[1].toLowerCase() === 'x' ? ' checked' : ''}> `;
          first.content = first.content.slice(4);
          token.children.unshift(checkbox);
        }
      }
    }
    const fragment = document.createElement('div');
    fragment.innerHTML = window.DOMPurify.sanitize(md.renderer.render(tokens, md.options, {}), {
      USE_PROFILES: { html: true }, FORBID_TAGS: ['style', 'form', 'iframe'],
    });
    for (const a of fragment.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href');
      const routed = documentLink(href, name, base, documents);
      // Raw HTML links receive the same routing and URL validation as Markdown links.
      if (routed) a.href = routed.href;
      else a.href = new URL(href, new URL(name, base)).href;
    }
    for (const image of fragment.querySelectorAll('img[src]')) {
      image.src = new URL(image.getAttribute('src'), new URL(name, base)).href;
    }
    for (const code of fragment.querySelectorAll('pre > code')) {
      const language = [...code.classList].find(c => c.startsWith('language-'))?.slice(9);
      if (language && window.hljs.getLanguage(language)) {
        code.innerHTML = window.hljs.highlight(code.textContent, { language }).value;
        code.classList.add('hljs');
      }
    }
    return { html: fragment.innerHTML, outline };
  }

  function catalogFromPlan(source) {
    const md = window.markdownit('commonmark').enable('table');
    const container = document.createElement('div');
    container.innerHTML = window.DOMPurify.sanitize(md.render(source));
    const groups = [];
    const seen = new Set();
    let group;
    for (const element of container.querySelectorAll('h2, a[href]')) {
      if (element.tagName === 'H2' && /^Part [IVX]+:/.test(element.textContent)) {
        group = { title: element.textContent.replace(/^Part [IVX]+: /, ''), chapters: [] };
        groups.push(group);
      } else if (element.tagName === 'A' && group) {
        const href = element.getAttribute('href').split('#')[0];
        const match = /^chapters\/Chapter-(\d+)-[^/]+\.md$/.exec(href);
        if (match && !seen.has(href)) {
          group.chapters.push({ number: Number(match[1]), name: href, title: element.textContent });
          seen.add(href);
        }
      }
    }
    if (!seen.size) throw new Error('No chapter links were found in LESSON-PLAN.md.');
    return groups;
  }
  window.CourseMarkdown = { render, catalogFromPlan, routeURL, documentLink };
})();
