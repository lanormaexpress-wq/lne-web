(() => {
  let stop = () => {};
  function mount() {
    stop();
    stop = () => {};
    const stage = document.querySelector('.orbital-stage');
    if (!stage) return;
    const controller = new AbortController();
    const { signal } = controller;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const satelliteLayer = stage.querySelector('.orbital-satellites');
    const moteLayer = stage.querySelector('.orbital-motes');
    const shortcuts = [
      ['columns', 'Legislación', '/legislacion'],
      ['study', 'Formación Jurídica', '/formacion', 'Formación'],
      ['news', 'Noticias', '/noticias'],
      ['gavel', 'Penal', '/legislacion/codigo-penal'],
      ['doc', 'Administrativo', '/legislacion/ley-27444'],
      ['receipt', 'Tributario', '/legislacion/codigo-tributario'],
      ['book', 'Civil', '/legislacion/codigo-civil'],
      ['shield', 'Constitución', '/legislacion/constitucion']
    ];

    function place(slot, angle, size, orbit, phase, verticalRadius = 37.6) {
      slot.style.left = (50 + Math.cos(angle) * 35.4 * orbit) + '%';
      slot.style.top = (50 + Math.sin(angle) * verticalRadius * orbit) + '%';
      slot.style.setProperty('--orb-size', size * 100 + '%');
      slot.style.setProperty('--pulse-delay', -phase * .72 + 's');
      slot.style.setProperty('--glint-period', 8 + phase % 6 + 's');
    }

    function addGlass(slot) {
      const reaction = document.createElement('div');
      reaction.className = 'bubble-reaction';
      const glass = document.createElement('div');
      glass.className = 'orb-glass';
      reaction.append(glass);
      slot.append(reaction);
      return glass;
    }

    for (const [index, [icon, label, href, shortLabel = label]] of shortcuts.entries()) {
      const angle = -Math.PI * .75 + index * 2 * Math.PI / shortcuts.length;
      const slot = document.createElement('a');
      slot.className = 'orbital-node';
      slot.href = href;
      slot.setAttribute('aria-label', label);
      if (href === '/legislacion') {
        slot.dataset.openLegislationExplorer = '';
        slot.setAttribute('aria-haspopup', 'dialog');
      }
      place(slot, angle, .132, 1, index * .75, 35.4 * 680 / 600);
      const glass = addGlass(slot);
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      const drawing = document.createElementNS(svg.namespaceURI, 'use');
      drawing.setAttribute('href', '#inicio-' + icon);
      svg.append(drawing);
      glass.append(svg);
      const tooltip = document.createElement('span');
      tooltip.className = 'orb-tooltip';
      tooltip.setAttribute('aria-hidden', 'true');
      tooltip.dataset.label = label;
      tooltip.dataset.shortLabel = shortLabel;
      glass.parentElement.append(tooltip);
      satelliteLayer.append(slot);
    }

    for (let i = 0; i < 16; i++) {
      const slot = document.createElement('div');
      slot.className = 'orbital-mote';
      const angle = (i * 2.39996) % (2 * Math.PI);
      place(slot, angle, .012 + (i % 5) * .006, .59 + (i % 7) * .103, i);
      const direction = angle + (i % 2 ? .48 : -.48);
      slot.style.setProperty('--mote-x', Math.cos(direction).toFixed(3));
      slot.style.setProperty('--mote-y', Math.sin(direction).toFixed(3));
      slot.style.setProperty('--mote-period', `${4.7 + (i % 5) * .65}s`);
      addGlass(slot);
      moteLayer.append(slot);
    }

    const satellites = Array.from(satelliteLayer.children);
    const motes = Array.from(moteLayer.children, element => ({
      element, reaction: element.firstElementChild, nearby: false, motion: null
    }));
    let illuminated = null;
    let pointerFrame = 0;
    let orbitFrame = 0;
    let orbitRate = 1;
    let orbitTarget = 1;

    function updateOrbitSpeed() {
      const held = illuminated || satelliteLayer.querySelector('.orbital-node:is(:focus-visible, :active)');
      const target = held && !reduce.matches ? 0 : 1;
      if (target === orbitTarget) return;
      orbitTarget = target;
      cancelAnimationFrame(orbitFrame);
      const animations = [satelliteLayer, ...satellites].flatMap(element =>
        element.getAnimations().filter(animation => ['orbit-clockwise', 'orbit-upright'].includes(animation.animationName))
      );
      const start = performance.now();
      const initialRate = orbitRate;
      const duration = target === 0 ? 620 : 790;
      function easeOrbit(now) {
        const progress = Math.min(1, (now - start) / duration);
        const eased = target === 0 ? 1 - (1 - progress) ** 3 : progress ** 2;
        orbitRate = initialRate + (target - initialRate) * eased;
        for (const animation of animations) animation.updatePlaybackRate(orbitRate);
        if (progress < 1) orbitFrame = requestAnimationFrame(easeOrbit);
      }
      orbitFrame = requestAnimationFrame(easeOrbit);
    }

    function illuminate(link) {
      if (link === illuminated) return;
      illuminated?.classList.remove('is-lit');
      illuminated = link;
      illuminated?.classList.add('is-lit');
      updateOrbitSpeed();
    }

    function findNearbySatellite(x, y) {
      let closest = null;
      let closestEdge = 18;
      for (const link of satellites) {
        const { left, top, width, height } = link.getBoundingClientRect();
        const edge = Math.hypot(x - left - width / 2, y - top - height / 2) - width / 2;
        if (edge < closestEdge) {
          closest = link;
          closestEdge = edge;
        }
      }
      return closest;
    }

    function drift(bubble, dx, dy, radialX, radialY, reach) {
      if (bubble.motion?.playState === 'running') return;
      const cursorDistance = Math.hypot(dx, dy) || 1;
      const orbitDistance = Math.hypot(radialX, radialY) || 1;
      const directionX = radialX / orbitDistance + .65 * dx / cursorDistance;
      const directionY = radialY / orbitDistance + .65 * dy / cursorDistance;
      const distance = reach / Math.hypot(directionX, directionY);
      const translate = (amount, arc = 0) => {
        const x = distance * (directionX * amount - directionY * arc);
        const y = distance * (directionY * amount + directionX * arc);
        return `translate(${x}px, ${y}px)`;
      };
      bubble.motion = bubble.reaction.animate([
        { transform: translate(0), offset: 0, easing: 'cubic-bezier(.16,.7,.3,1)' },
        { transform: translate(1, .11), offset: .38, easing: 'cubic-bezier(.4,0,.25,1)' },
        { transform: translate(0), offset: 1 }
      ], { duration: 1900 });
    }

    function reactToPointer(x, y, isTouch = false) {
      if (!isTouch) illuminate(findNearbySatellite(x, y));
      if (reduce.matches) return;
      const stageRect = stage.getBoundingClientRect();
      const centerX = stageRect.left + stageRect.width / 2;
      const centerY = stageRect.top + stageRect.height / 2;
      const locations = motes.map(bubble => {
        const rect = bubble.element.getBoundingClientRect();
        const radius = rect.width / 2;
        const bubbleX = rect.left + radius;
        const bubbleY = rect.top + rect.height / 2;
        const dx = bubbleX - x;
        const dy = bubbleY - y;
        return { bubble, dx, dy, radialX: bubbleX - centerX, radialY: bubbleY - centerY, radius, distance: Math.hypot(dx, dy) };
      });
      for (const { bubble, dx, dy, radialX, radialY, radius, distance } of locations) {
        const margin = isTouch ? 14 : 27;
        if (distance < radius + margin && (isTouch || !bubble.nearby)) {
          drift(bubble, dx, dy, radialX, radialY, Math.min(79, stageRect.width * .18));
          bubble.nearby = !isTouch;
        } else if (distance > radius + margin + 10) bubble.nearby = false;
      }
    }

    stage.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return;
      const { clientX, clientY } = event;
      cancelAnimationFrame(pointerFrame);
      pointerFrame = requestAnimationFrame(() => reactToPointer(clientX, clientY));
    }, { passive: true });
    stage.addEventListener('pointerleave', () => {
      cancelAnimationFrame(pointerFrame);
      illuminate(null);
      for (const bubble of motes) bubble.nearby = false;
    });
    stage.addEventListener('pointerdown', event => {
      if (event.pointerType === 'touch') reactToPointer(event.clientX, event.clientY, true);
    }, { passive: true });
    const refreshOrbit = () => requestAnimationFrame(updateOrbitSpeed);
    for (const type of ['focusin', 'focusout', 'pointerdown']) {
      stage.addEventListener(type, refreshOrbit, { passive: true });
    }
    window.addEventListener('pointerup', refreshOrbit, { passive: true, signal });
    window.addEventListener('pointercancel', refreshOrbit, { passive: true, signal });
    reduce.addEventListener('change', () => {
      if (reduce.matches) for (const bubble of motes) bubble.motion?.cancel();
      updateOrbitSpeed();
    }, { signal });

    let orbitalObserver;
    stop = () => {
      controller.abort();
      orbitalObserver?.disconnect();
      cancelAnimationFrame(pointerFrame);
      cancelAnimationFrame(orbitFrame);
    };
    if ('IntersectionObserver' in window) {
      orbitalObserver = new IntersectionObserver(([entry]) => {
        stage.classList.toggle('orbital-offscreen', !entry.isIntersecting);
        if (!entry.isIntersecting) illuminate(null);
      });
      orbitalObserver.observe(stage);
    }

  }
  window.LNEPublicOrbit = { mount, unmount: () => stop() };
})();
