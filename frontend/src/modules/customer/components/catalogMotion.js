const imageName = 'coffee-catalog-photo';
const compactCatalogQuery = '(max-width: 48rem), (hover: none) and (pointer: coarse)';
const anchors = new Map();
let activeTransition;
let queuedTransition;

function finishTransition() {
  activeTransition = null;
  const next = queuedTransition;
  queuedTransition = null;
  if (next?.source?.isConnected) transitionCatalogImage(next);
}

export function rememberMenuAnchor(key, anchor) {
  if (anchors.size >= 20) anchors.delete(anchors.keys().next().value);
  anchors.set(key, anchor);
}

export function getMenuAnchor(key) {
  return anchors.get(key);
}

export function getCatalogImage(key) {
  return key ? document.querySelector(`[data-catalog-image="${CSS.escape(key)}"]`) : null;
}

export function getDetailImageKey(id, isCombo = false) {
  return `catalog-detail-${isCombo ? 'combo' : 'product'}-${id}`;
}

export function getCategoryImageKey(id) {
  return `menu-category-${id}`;
}

export function getCategoryDetailImageKey(id) {
  return `${getCategoryImageKey(id)}-detail`;
}

export function isCatalogClick(event) {
  return !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

export const isCompactCatalog = () => window.matchMedia(compactCatalogQuery).matches;

export function subscribeToCompactCatalog(listener) {
  const media = window.matchMedia(compactCatalogQuery);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

// The browser pauses painting while it captures the updated document.
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function waitForImage(key, source) {
  if (!key) return null;
  for (let attempt = 0; attempt < 18; attempt += 1) {
    const image = getCatalogImage(key);
    if (image && image !== source) return image;
    await wait(12);
  }
  return null;
}

function waitForMountedImage(key, previous) {
  if (!key) return null;
  const findImage = () => {
    const image = getCatalogImage(key);
    return image === previous ? null : image;
  };
  const image = findImage();
  if (image) return image;

  return new Promise((resolve) => {
    const finish = (target) => {
      observer.disconnect();
      clearTimeout(timeout);
      resolve(target);
    };
    const observer = new MutationObserver(() => {
      const target = findImage();
      if (target) finish(target);
    });
    const timeout = setTimeout(() => finish(null), 180);
    observer.observe(document.getElementById('root') ?? document.body, { childList: true, subtree: true });
  });
}

function photoFrame(image) {
  const { left, top, width, height } = image.getBoundingClientRect();
  return {
    left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`,
    borderRadius: getComputedStyle(image).borderRadius,
  };
}

async function animateCategoryPhoto(source, getTarget, direction, root) {
  const start = photoFrame(source);
  const photo = document.createElement('img');
  photo.src = source.currentSrc || source.src;
  photo.alt = '';
  photo.setAttribute('aria-hidden', 'true');
  Object.assign(photo.style, start, {
    position: 'fixed', zIndex: '1000', pointerEvents: 'none', objectFit: 'cover',
    objectPosition: getComputedStyle(source).objectPosition,
  });
  document.body.appendChild(photo);
  let target;
  let previousOpacity;
  try {
    target = await getTarget();
    if (!target || !photo.animate) return;
    previousOpacity = target.style.opacity;
    target.style.opacity = '0';
    await photo.animate([start, photoFrame(target)], {
      duration: direction.endsWith('-back') ? 520 : 620,
      easing: 'cubic-bezier(.32,.08,.22,1)',
      fill: 'both',
    }).finished;
  } finally {
    if (target && previousOpacity !== undefined) target.style.opacity = previousOpacity;
    photo.remove();
    delete root.dataset.catalogTransition;
    finishTransition();
  }
}

async function animateCompactPhoto(source, getTarget, direction, root) {
  const isBack = direction.endsWith('back');
  const isCategory = direction.startsWith('category-');
  const duration = isCategory ? (isBack ? 450 : 530) : (isBack ? 360 : 410);
  const easing = isCategory ? 'cubic-bezier(.32,.08,.22,1)' : 'cubic-bezier(.28,.16,.22,1)';
  const start = source.getBoundingClientRect();
  const sourceStyle = getComputedStyle(source);
  const startMask = `inset(0 round ${sourceStyle.borderRadius})`;
  const photo = new Image();
  photo.alt = '';
  photo.decoding = 'async';
  photo.setAttribute('aria-hidden', 'true');
  if (source.crossOrigin !== null) photo.crossOrigin = source.crossOrigin;
  photo.src = source.currentSrc || source.src;
  photo.className = 'coffee-catalog-flight';
  Object.assign(photo.style, {
    left: `${start.left}px`, top: `${start.top}px`, width: `${start.width}px`, height: `${start.height}px`,
    objectPosition: sourceStyle.objectPosition, clipPath: startMask,
  });
  document.body.appendChild(photo);

  let target;
  let opacity;
  try {
    target = await getTarget(waitForMountedImage);
    if (!target) return;
    const end = target.getBoundingClientRect();
    if (!start.width || !start.height || !end.width || !end.height || end.bottom < 0 || end.top > window.innerHeight) return;

    // Crop the moving photo so it keeps its proportions when a wide tile becomes round.
    const scale = Math.max(end.width / start.width, end.height / start.height);
    const cropX = (start.width - end.width / scale) / 2;
    const cropY = (start.height - end.height / scale) / 2;
    const radius = getComputedStyle(target).borderTopLeftRadius;
    const radiusInPixels = radius.endsWith('%')
      ? Math.min(end.width, end.height) * parseFloat(radius) / 100
      : parseFloat(radius);
    const endMask = `inset(${cropY}px ${cropX}px round ${radiusInPixels / scale}px)`;
    const x = end.left - start.left - cropX * scale;
    const y = end.top - start.top - cropY * scale;
    opacity = target.style.opacity;
    target.style.opacity = '0';
    const travel = photo.animate([
      { transform: 'translate3d(0, 0, 0) scale(1)', clipPath: startMask },
      {
        transform: `translate3d(${x}px, ${y}px, 0) scale(${scale})`,
        clipPath: endMask,
      },
    ], { duration, easing, fill: 'forwards' });
    await travel.finished;
    if (!target.complete && target.decode) {
      await Promise.race([target.decode().catch(() => {}), wait(65)]);
    }
    target.style.opacity = opacity;
    if (target.isConnected && target.naturalWidth) {
      await photo.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 100, easing: 'ease-out', fill: 'forwards',
      }).finished;
    }
  } finally {
    if (target && opacity !== undefined) target.style.opacity = opacity;
    photo.remove();
    delete root.dataset.catalogCompact;
    delete root.dataset.catalogTransition;
    finishTransition();
  }
}

export function transitionCatalogImage(options) {
  const {
    source, targetKey, navigate, scrollY = 0, railScroll, direction, revealTarget = false, compact = false,
    scrollContainer,
  } = options;
  const isBack = direction.endsWith('back');
  const categoryPhoto = direction.includes('category-') || direction.startsWith('order-combo-');
  const root = document.documentElement;
  if (activeTransition) {
    if (source?.isConnected) queuedTransition = options;
    return;
  }
  const scrollToPosition = () => {
    (scrollContainer ?? window).scrollTo({ top: scrollY, behavior: 'instant' });
  };
  const navigateAndScroll = () => {
    navigate();
    if (scrollY != null) requestAnimationFrame(scrollToPosition);
  };
  const getTarget = async (findTarget = waitForImage) => {
    const previousImage = getCatalogImage(targetKey);
    navigate();
    const target = await findTarget(targetKey, previousImage);
    if (scrollY != null) scrollToPosition();
    if (target && railScroll != null) {
      const rail = target.closest('[data-catalog-rail]');
      if (rail) rail.scrollLeft = railScroll;
    }
    if (target && revealTarget) {
      const link = target.closest('a') ?? target;
      if (scrollContainer) {
        const { top, bottom } = link.getBoundingClientRect();
        const pane = scrollContainer.getBoundingClientRect();
        if (bottom <= pane.top || top >= pane.bottom) {
          scrollContainer.scrollBy({ top: top - pane.top, behavior: 'instant' });
        }
      } else {
        link.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      }
    }
    return target;
  };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!source || reducedMotion) {
    if (revealTarget || railScroll != null) void getTarget();
    else navigateAndScroll();
    return;
  }
  if (compact && isCompactCatalog()) {
    if (!(source instanceof HTMLImageElement) || !source.naturalWidth || !source.animate) {
      void getTarget(waitForMountedImage);
      return;
    }
    root.dataset.catalogTransition = direction;
    root.dataset.catalogCompact = 'true';
    activeTransition = animateCompactPhoto(source, getTarget, direction, root).catch(() => {});
    return;
  }
  if (!document.startViewTransition) {
    if (categoryPhoto && source instanceof HTMLImageElement && source.animate) {
      root.dataset.catalogTransition = direction;
      activeTransition = animateCategoryPhoto(source, getTarget, direction, root).catch(() => {});
      return;
    }
    if (!source.animate) {
      navigateAndScroll();
      return;
    }
    const animation = source.animate([{ scale: 1 }, { scale: isBack ? .7 : 1.16 }],
      { duration: 175, easing: 'ease-in-out', fill: 'forwards' });
    activeTransition = animation;
    animation.finished.then(() => {
      animation.cancel();
      navigateAndScroll();
    }, navigateAndScroll).finally(finishTransition);
    return;
  }

  source.style.viewTransitionName = imageName;
  root.dataset.catalogTransition = direction;
  if (categoryPhoto) {
    root.dataset.catalogCategoryPhoto = 'true';
    root.style.setProperty('--category-photo-from', getComputedStyle(source).borderRadius);
  }
  let target;
  const transition = document.startViewTransition(async () => {
    target = await getTarget();
    if (target) {
      target.style.viewTransitionName = imageName;
      if (categoryPhoto) root.style.setProperty('--category-photo-to', getComputedStyle(target).borderRadius);
      if (target instanceof HTMLImageElement && !target.complete && target.decode) {
        await Promise.race([target.decode().catch(() => {}), wait(90)]);
      }
      if (!(target instanceof HTMLImageElement) || target.naturalWidth) {
        root.dataset.catalogShared = 'true';
      }
    }
  });
  activeTransition = transition;
  void transition.ready.catch(() => {});
  transition.finished.catch(() => {}).finally(() => {
    source.style.removeProperty('view-transition-name');
    target?.style.removeProperty('view-transition-name');
    delete root.dataset.catalogTransition;
    delete root.dataset.catalogShared;
    if (categoryPhoto) {
      delete root.dataset.catalogCategoryPhoto;
      root.style.removeProperty('--category-photo-from');
      root.style.removeProperty('--category-photo-to');
    }
    finishTransition();
  });
}
