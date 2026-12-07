(() => {
  const header = document.querySelector('.home-header, .site-header');
  let libraryOpen = false;
  const updateHeader = () => header.classList.toggle('floating', libraryOpen || window.scrollY > 16);
  updateHeader();
  window.addEventListener('scroll', updateHeader, { passive: true });
  const app = document.getElementById('app-content');
  let currentTitle, currentSearch;
  const measurement = document.createElement('canvas').getContext('2d');
  function alignLawHeading() {
    if (!currentTitle || !currentSearch || !measurement) return;
    if (!matchMedia('(min-width: 993px)').matches) {
      currentTitle.style.removeProperty('--law-title-size');
      currentSearch.style.removeProperty('--law-search-top');
      return;
    }
    const styles = getComputedStyle(currentTitle);
    const maxSize = Math.min(72, currentTitle.clientWidth * .085);
    measurement.font = styles.fontWeight + ' ' + maxSize + 'px ' + styles.fontFamily;
    const textWidth = measurement.measureText(currentTitle.textContent.trim()).width;
    const size = Math.min(maxSize, (currentTitle.clientWidth - 6) * maxSize / Math.max(textWidth, 1));
    currentTitle.style.setProperty('--law-title-size', Math.max(30, Math.floor(size)) + 'px');
    const bounds = currentTitle.getBoundingClientRect();
    currentSearch.style.setProperty('--law-search-top', Math.round(bounds.bottom + window.scrollY - 2) + 'px');
  }

  const layoutObserver = new ResizeObserver(alignLawHeading);
  window.addEventListener('resize', alignLawHeading, { passive: true });

  function syncPage() {
    document.body.classList.toggle('library-page', !app.querySelector('.home-hero'));
    const section = location.pathname.split('/')[1];
    header.querySelector('.mobile-current-section').textContent =
      section === 'legislacion' ? 'Legislación' : section === 'formacion' ? 'Formación Jurídica' : section === 'noticias' ? 'Noticias' : '';
    const newsLink = header.querySelector('.header-news');
    if (section === 'noticias') newsLink?.setAttribute('aria-current', 'page');
    else newsLink?.removeAttribute('aria-current');
    for (const trigger of header.querySelectorAll('.nav-trigger')) {
      if (trigger.getAttribute('aria-controls') === section + '-menu') trigger.setAttribute('aria-current', 'true');
      else trigger.removeAttribute('aria-current');
    }
    const title = app.querySelector('.intro-titulo');
    currentSearch = app.querySelector('.contenedor-buscador-flotante');
    if (title !== currentTitle) {
      layoutObserver.disconnect();
      currentTitle = title;
      if (title) layoutObserver.observe(title);
    }
    alignLawHeading();
    libraryOpen = Boolean(document.querySelector('.legislation-explorer-overlay:not([hidden]), .formacion-area-modal.active, #formacion-topic-modal.active'));
    updateHeader();
    header.classList.toggle('library-open', libraryOpen);
  }
  new MutationObserver(records => {
    if (records.some(({ target }) => target === app || target.id === 'norma-introduccion')) syncPage();
  }).observe(app, { childList: true, subtree: true });
  document.addEventListener('lne:overlay', syncPage);
  syncPage();

  const groups = Array.from(document.querySelectorAll('[data-nav-group]'), element => ({
    element,
    button: element.querySelector('.nav-trigger'),
    panel: element.querySelector('.nav-panel')
  }));
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  const compact = matchMedia('(max-width: 930px)');
  const menu = header.querySelector('#mobile-header-menu');
  const mobileControls = Array.from(document.querySelectorAll('.mobile-header-actions button'), button => ({
    button,
    panel: document.getElementById(button.getAttribute('aria-controls'))
  }));
  let mobileActive = null;
  let active = null;
  let openedByPress = false;
  let closeTimer;

  function close(restoreFocus = false) {
    clearTimeout(closeTimer);
    if (!active) return;
    const group = active;
    active = null;
    openedByPress = false;
    group.button.setAttribute('aria-expanded', 'false');
    group.panel.hidden = true;
    if (restoreFocus) group.button.focus();
  }

  function open(group, byPress = false) {
    clearTimeout(closeTimer);
    if (!compact.matches) closeMobile();
    if (active === group) {
      openedByPress ||= byPress;
      return;
    }
    close();
    active = group;
    openedByPress = byPress;
    group.button.setAttribute('aria-expanded', 'true');
    group.panel.hidden = false;
  }

  function setMobile(control, expanded) {
    control.button.setAttribute('aria-expanded', String(expanded));
    if (control.panel === menu || control.panel.id === 'home-search') control.panel.toggleAttribute('data-mobile-open', expanded);
    else control.panel.hidden = !expanded;
  }

  function closeMobile(restoreFocus = false) {
    if (!mobileActive) return;
    const control = mobileActive;
    mobileActive = null;
    setMobile(control, false);
    if (restoreFocus) control.button.focus();
  }

  for (const control of mobileControls) {
    control.button.addEventListener('click', () => {
      const alreadyOpen = mobileActive === control;
      close();
      closeMobile();
      if (alreadyOpen) return;
      mobileActive = control;
      setMobile(control, true);
      control.panel.querySelector('input')?.focus();
    });
  }

  for (const breakpoint of [compact, matchMedia('(max-width: 1160px)')]) {
    breakpoint.addEventListener('change', () => {
      close();
      closeMobile();
    });
  }

  document.addEventListener('lne:navigate', () => { close(); closeMobile(); });
  menu.addEventListener('click', event => {
    if (compact.matches && event.target.closest('a')) {
      close();
      closeMobile(true);
    }
  });

  for (const group of groups) {
    group.element.addEventListener('pointerenter', event => {
      if (hover.matches && event.pointerType !== 'touch' && !compact.matches) open(group);
    });
    group.element.addEventListener('pointerleave', event => {
      if (active !== group || event.pointerType === 'touch' || compact.matches) return;
      closeTimer = setTimeout(() => {
        const focused = document.activeElement;
        const keyboardFocus = group.element.contains(focused) && focused.matches(':focus-visible');
        if (active === group && !keyboardFocus) close();
      }, 140);
    });
    group.button.addEventListener('click', () => {
      if (active === group && openedByPress) close();
      else open(group, true);
    });
    group.button.addEventListener('keydown', event => {
      if (event.key !== 'ArrowDown') return;
      event.preventDefault();
      open(group, true);
      group.panel.querySelector('a')?.focus();
    });
    group.element.addEventListener('focusout', event => {
      if (active === group && event.relatedTarget && !group.element.contains(event.relatedTarget)) close();
    });
  }

  document.addEventListener('pointerdown', event => {
    if (active && !active.element.contains(event.target)) close();
    if (mobileActive && !mobileActive.button.contains(event.target) && !mobileActive.panel.contains(event.target)) closeMobile();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && (active || mobileActive) && !event.defaultPrevented) {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      closeMobile(true);
    }
  });
})();
