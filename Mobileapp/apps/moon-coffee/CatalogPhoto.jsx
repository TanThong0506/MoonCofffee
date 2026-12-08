import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { CoffeeImage } from '@moon-coffee/mobile-common';
import { photos, useCustomerReducedMotion } from './CustomerPresentation';

const PhotoContext = createContext(null);
export const usePhotoFlight = () => useContext(PhotoContext)?.move;

function measure(view) {
  return new Promise((resolve) => {
    if (!view) { resolve(null); return; }
    const timeout = setTimeout(() => resolve(null), 100);
    view.measureInWindow((x, y, width, height) => {
      clearTimeout(timeout);
      resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
    });
  });
}

export function useCatalogPhoto() {
  const reduced = useCustomerReducedMotion();
  const photosByKey = useRef(new Map());
  const bounds = useRef(null);
  const locked = useRef(false);
  const mounted = useRef(true);
  const [flight, setFlight] = useState(null);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const register = useMemo(() => (key, view) => {
    if (view) photosByKey.current.set(key, view);
    else photosByKey.current.delete(key);
  }, []);
  const finish = () => {
    locked.current = false;
    setFlight(null);
  };
  const move = useCallback(async (from, to, image, swap, shape = 'round', onUnavailable = swap) => {
    if (locked.current) return;
    if (reduced || !from || !to) { swap(); return; }
    locked.current = true;
    const [start, viewport] = await Promise.all([measure(photosByKey.current.get(from)), measure(bounds.current)]);
    if (!mounted.current) return;
    if (!start || !viewport || start.y + start.height < viewport.y || start.y > viewport.y + viewport.height) {
      locked.current = false;
      onUnavailable();
      return;
    }
    setFlight({ to, image, start, viewport, shape, progress: new Animated.Value(0) });
    swap();
  }, [reduced]);
  return { move, flight, finish, register, bounds, photosByKey, busy: locked };
}

export function CatalogPhotoStage({ motion, children }) {
  const flight = motion.flight;
  const context = useMemo(() => ({
    register: motion.register, move: motion.move, enteringKey: flight?.to,
    enteringOpacity: flight?.progress.interpolate({ inputRange: [0, 0.76, 1], outputRange: [0, 0, 1] }),
  }), [motion.register, motion.move, flight]);
  return <PhotoContext.Provider value={context}>
    <View ref={motion.bounds} collapsable={false} style={styles.stage}>
      {children}
      {motion.flight && <FlyingPhoto flight={motion.flight} refs={motion.photosByKey} onFinish={motion.finish} />}
    </View>
  </PhotoContext.Provider>;
}

export function CatalogPhoto({ photoKey, uri, style, fallback = photos.menu }) {
  const context = useContext(PhotoContext);
  const ref = useRef(null);
  const register = context?.register;
  useLayoutEffect(() => {
    if (!photoKey) return;
    register?.(photoKey, ref.current);
    return () => register?.(photoKey, null);
  }, [photoKey, register]);
  return <Animated.View ref={ref} collapsable={false} style={[styles.photo, style,
    photoKey && context?.enteringKey === photoKey && { opacity: context.enteringOpacity }]}>
    <CoffeeImage uri={uri} fallback={fallback} style={styles.image} />
  </Animated.View>;
}

function FlyingPhoto({ flight, refs, onFinish }) {
  const [place, setPlace] = useState(null);
  const finish = useRef(onFinish);
  finish.current = onFinish;
  const { start, viewport, to, image, shape, progress } = flight;
  useEffect(() => {
    let active = true;
    let animation;
    let settle;
    let attempts = 0;
    const findTarget = async () => {
      const destination = await measure(refs.current.get(to));
      if (!active) return;
      const visible = destination && destination.y + destination.height > viewport.y && destination.y < viewport.y + viewport.height;
      if (!visible && attempts++ < 4) { settle = requestAnimationFrame(findTarget); return; }
      setPlace(visible ? destination : start);
      animation = Animated.timing(progress, {
        toValue: 1, duration: visible ? 390 : 150, easing: Easing.bezier(0.22, 0.75, 0.23, 1),
        useNativeDriver: Platform.OS !== 'web',
      });
      animation.start(({ finished }) => { if (active && finished) finish.current(); });
    };
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(findTarget); });
    return () => { active = false; cancelAnimationFrame(frame); if (settle != null) cancelAnimationFrame(settle); animation?.stop(); };
  }, [progress, refs, start, to, viewport]);
  const target = place ?? start;
  const radius = Math.max(start.width, start.height) / 2;
  const corners = shape === 'tile' ? [19, radius] : shape === 'tile-back' ? [radius, 19] : [radius, radius];
  return <Animated.View pointerEvents="none" accessible={false} style={[styles.flying, {
    width: start.width, height: start.height, left: start.x - viewport.x, top: start.y - viewport.y,
    borderRadius: progress.interpolate({ inputRange: [0, 1], outputRange: corners }),
    opacity: progress.interpolate({ inputRange: [0, 0.76, 1], outputRange: [1, 1, 0] }),
    transform: [
      { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, target.x - start.x + (target.width - start.width) / 2] }) },
      { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, target.y - start.y + (target.height - start.height) / 2] }) },
      { scaleX: progress.interpolate({ inputRange: [0, 1], outputRange: [1, target.width / start.width] }) },
      { scaleY: progress.interpolate({ inputRange: [0, 1], outputRange: [1, target.height / start.height] }) },
    ],
  }]}>
    <CoffeeImage uri={image} fallback={photos.menu} style={styles.image} />
  </Animated.View>;
}

const styles = StyleSheet.create({
  stage: { flex: 1, overflow: 'hidden' },
  photo: { overflow: 'hidden', borderRadius: 999 },
  image: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  flying: { position: 'absolute', zIndex: 5, elevation: 5, borderRadius: 999, overflow: 'hidden', backgroundColor: '#dbc4a5' },
});
