function play(element, frames, timing) {
  if (!element?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  return element.animate(frames, timing);
}

export function authCardPoint(element) {
  const rect = element?.getBoundingClientRect();
  return rect?.width && rect.height ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
}

const mix = (from, to, progress) => from + (to - from) * progress;
const restingPose = { x: 0, y: 0, scale: 1, angle: 0, opacity: 1 };

function renderedPose(element) {
  const { transform, opacity } = getComputedStyle(element);
  if (transform === 'none') return { ...restingPose, opacity: Number(opacity) };
  const matrix = new DOMMatrixReadOnly(transform);
  return {
    x: matrix.e,
    y: matrix.f,
    scale: Math.hypot(matrix.a, matrix.b),
    angle: Math.atan2(matrix.b, matrix.a) * 180 / Math.PI,
    opacity: Number(opacity),
  };
}

export function flyAuthCard(element, point, { returning = false } = {}) {
  if (!element || !point || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const currentPose = returning ? renderedPose(element) : restingPose;
  if (returning) {
    element.getAnimations?.().forEach((animation) => animation.cancel());
  }
  const center = authCardPoint(element);
  if (!center) return null;
  const x = point.x - center.x;
  const y = point.y - center.y;
  const anchor = { x, y, scale: .1, angle: x >= 0 ? 9 : -9, opacity: .14 };
  const [from, to] = returning ? [currentPose, anchor] : [anchor, restingPose];
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const lift = Math.min(76, distance * .17);

  const frames = Array.from({ length: 13 }, (_, index) => {
    const progress = index / 12;
    const arc = 4 * progress * (1 - progress);
    const moveX = mix(from.x, to.x, progress);
    const moveY = mix(from.y, to.y, progress) - lift * arc;
    const angle = mix(from.angle, to.angle, progress) - 4 * arc;
    const scale = mix(from.scale, to.scale, progress);
    const fade = returning ? progress ** 3 : 1 - (1 - progress) ** 3;
    return {
      transform: `translate(${moveX}px, ${moveY}px) rotate(${angle}deg) scale(${scale})`,
      opacity: mix(from.opacity, to.opacity, fade),
    };
  });
  return play(element, frames, {
    duration: returning ? 440 : 520,
    fill: returning ? 'forwards' : 'backwards',
    easing: returning ? 'cubic-bezier(.42,0,.54,1)' : 'cubic-bezier(.22,.66,.28,1)',
  });
}

export function turnAuthCard(element, direction, arriving) {
  const edge = `perspective(850px) rotateY(${direction * (arriving ? 90 : -90)}deg)`;
  const front = { transform: 'perspective(850px) rotateY(0deg)', opacity: 1 };
  const side = { transform: edge, opacity: 0.5 };
  return play(element, arriving ? [side, front] : [front, side], {
    duration: arriving ? 160 : 115, fill: arriving ? 'backwards' : 'forwards',
    easing: arriving ? 'ease-out' : 'ease-in',
  });
}
