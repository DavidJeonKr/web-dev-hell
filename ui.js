(() => {
  'use strict';

  const find = selector => document.querySelector(selector);
  const cases = window.inputCases;
  const mobile = matchMedia('(max-width: 850px)');
  const index = find('#index');
  const play = find('#play');
  const events = find('#events');
  const inspector = find('dialog');
  const number = n => String(n).padStart(2, '0');
  let current;
  let cursor;
  let timer;
  let notification;
  let focusExample = false;

  function showOutput(container, text) {
    container.textContent = text;
    if (text.startsWith('Sent: ')) {
      const messages = text.slice(6).split(' · ');
      container.replaceChildren();
      const label = document.createElement('small');
      label.textContent = 'Sent:';
      container.append(label);
      for (const message of messages) {
        const bubble = document.createElement('span');
        bubble.textContent = message;
        container.append(bubble);
      }
    }
  }

  function stop() {
    clearTimeout(timer);
    timer = undefined;
  }

  function showStep(n) {
    cursor = n;
    const step = current.steps[n - 1];
    const done = n === current.steps.length;
    if (done) stop();
    showOutput(find('#broken'), step?.broken ?? '—');
    showOutput(find('#fixed'), step?.fixed ?? '—');
    find('#counter').textContent = `${n} / ${current.steps.length}`;
    find('#announcement').textContent = step
      ? `Step ${n}: ${step.event}. Broken: ${step.broken}. Fixed: ${step.fixed}.`
      : 'Reset. Press Play or Step to begin.';
    events.querySelectorAll('button').forEach((button, i) => {
      button.setAttribute('aria-current', i + 1 === n ? 'step' : 'false');
      button.classList.toggle('pending', i >= n);
    });
    find('#play span').textContent = timer ? 'Pause' : done ? 'Replay' : n ? 'Resume' : 'Play';
    find('#play path').setAttribute('d', timer ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M6 4v16l13-8z');
    find('#step').title = done ? 'Start at the first event' : 'Show the next event';
    find('#reset').disabled = n === 0;
  }

  function advance() {
    timer = setTimeout(advance, 1450);
    showStep(cursor % current.steps.length + 1);
  }

  function seek(n) {
    stop();
    showStep(n);
  }

  play.addEventListener('click', () => timer ? seek(cursor) : advance());
  find('#step').addEventListener('click', () => seek(cursor % current.steps.length + 1));
  find('#reset').addEventListener('click', () => {
    seek(0);
    play.focus({ preventScroll: true });
  });

  function sizeIndex() {
    index.open = !mobile.matches;
  }
  sizeIndex();
  mobile.addEventListener('change', sizeIndex);

  const links = cases.map((example, i) => {
    const link = document.createElement('a');
    link.href = `#${example.id}`;
    const key = document.createElement('span');
    key.textContent = number(i + 1);
    link.append(key, example.title);
    find('nav').append(link);
    link.addEventListener('click', event => {
      if (mobile.matches && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        index.open = false;
        focusExample = true;
        if (location.hash === link.hash) loadCase();
        else location.hash = link.hash;
      }
    });
    return link;
  });

  find('.skip').addEventListener('click', event => {
    event.preventDefault();
    find('#example').focus();
  });

  function showCode(before) {
    const version = before ? 'before' : 'fixed';
    find('#before').setAttribute('aria-pressed', String(before));
    find('#fix').setAttribute('aria-pressed', String(!before));
    find('pre').setAttribute('aria-label', `JavaScript: ${version}`);
    find('pre code').textContent = before ? current.before : current.code;
    find('#copy-code span').textContent = `Copy ${version} code`;
  }

  find('#before').addEventListener('click', () => showCode(true));
  find('#fix').addEventListener('click', () => showCode(false));

  function loadCase() {
    const active = Math.max(0, cases.findIndex(item => `#${item.id}` === location.hash));
    current = cases[active];
    const { title, language, description, cause, source, steps } = current;
    document.title = `${title} · Input Hell · Web Dev Hell`;
    find('#language').textContent = language;
    find('#position').textContent = `Example ${number(active + 1)} of ${number(cases.length)}`;
    find('#title').textContent = title;
    find('#description').textContent = description;
    find('#cause').textContent = cause;
    find('#source').href = source;
    showCode(false);
    find('#prev').href = links[(active + links.length - 1) % links.length].href;
    find('#next').href = links[(active + 1) % links.length].href;
    links.forEach((link, i) => link.setAttribute('aria-current', i === active ? 'page' : 'false'));
    events.replaceChildren();
    steps.forEach(({ event, input }, i) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      const key = document.createElement('span');
      key.textContent = number(i + 1);
      button.append(key, event);
      if (input?.keyCode) {
        const data = document.createElement('small');
        data.textContent = `isComposing=${input.isComposing} · keyCode=${input.keyCode}`;
        button.append(data);
      }
      button.addEventListener('click', () => seek(i + 1));
      item.append(button);
      events.append(item);
    });
    seek(steps.length);
    if (focusExample) {
      focusExample = false;
      const example = find('#example');
      example.focus({ preventScroll: true });
      example.scrollIntoView({ block: 'start' });
    }
  }

  window.addEventListener('hashchange', loadCase);
  loadCase();

  find('#inspect').addEventListener('click', () => {
    if (timer) seek(cursor);
    inspector.showModal();
  });
  find('#close').addEventListener('click', () => inspector.close());

  async function copy(text, success) {
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      const field = document.createElement('textarea');
      const focus = document.activeElement;
      field.className = 'sr';
      Object.assign(field.style, { position: 'fixed', top: '0', left: '0' });
      field.value = text;
      document.body.append(field);
      field.focus({ preventScroll: true });
      field.select();
      try {
        copied = document.execCommand?.('copy');
      } catch {
        copied = false;
      } finally {
        field.remove();
        focus.focus({ preventScroll: true });
      }
    }
    if (!copied) {
      window.prompt('Clipboard blocked. Copy the selected text:', text);
      return;
    }
    const toast = find('#toast');
    toast.textContent = success;
    clearTimeout(notification);
    notification = setTimeout(() => { toast.textContent = ''; }, 2200);
  }

  find('#share').addEventListener('click', () => {
    const localFile = location.protocol === 'file:';
    const url = new URL(localFile ? find('link[rel="canonical"]').href : location.href);
    url.search = '';
    url.hash = current.id;
    copy(url.href, localFile ? 'Canonical example link copied (GitHub Pages)' : 'Example link copied');
  });
  find('#copy-code').addEventListener('click', () => copy(find('pre code').textContent, 'Code copied'));
  find('#fixture').addEventListener('click', () => copy(JSON.stringify(current, null, 2), 'Fixture JSON copied'));
})();
