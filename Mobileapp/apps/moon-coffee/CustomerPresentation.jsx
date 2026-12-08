import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { CoffeeImage, colors, CustomerDock } from '@moon-coffee/mobile-common';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import DiningTable from './DiningTable';

export const logo = require('./assets/icon.png');
export const photos = {
  menu: require('./assets/coffee.webp'),
  booking: require('./assets/booking.webp'),
  dine: require('./assets/dine-in.webp'),
  takeaway: require('./assets/takeaway.webp'),
  house: require('./assets/coffee-and-chill.webp'),
};
export const serif = Platform.select({ ios: 'Georgia', default: 'serif' });
export const paper = '#fbf6ed';

const MotionContext = createContext(false);
export const useCustomerReducedMotion = () => useContext(MotionContext);

export function CustomerMotion({ children }) {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (active) setReduced(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { active = false; subscription.remove(); };
  }, []);
  return <MotionContext.Provider value={reduced}>{children}</MotionContext.Provider>;
}

const timing = (value, toValue, duration, delay = 0) => Animated.timing(value, {
  toValue, duration, delay, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web',
});

export function useCustomerTransition() {
  const reduced = useCustomerReducedMotion();
  const progress = useRef(new Animated.Value(1)).current;
  const axis = useRef(new Animated.Value(0)).current;
  const zoom = useRef(new Animated.Value(0)).current;
  const animation = useRef(null);
  const frame = useRef(null);
  const switching = useRef(false);
  useEffect(() => () => {
    animation.current?.stop();
    if (frame.current !== null) cancelAnimationFrame(frame.current);
  }, []);
  const change = (apply, direction = 1, magnify = false) => {
    if (switching.current) return;
    if (reduced) { apply(); return; }
    switching.current = true;
    animation.current?.stop();
    axis.setValue(-direction * 13);
    zoom.setValue(magnify ? direction * 0.036 : 0);
    animation.current = timing(progress, 0, 115);
    animation.current.start(({ finished }) => {
      if (!finished) return;
      axis.setValue(direction * 18);
      zoom.setValue(magnify ? -direction * 0.043 : 0);
      apply();
      frame.current = requestAnimationFrame(() => {
        frame.current = null;
        switching.current = false;
        animation.current = timing(progress, 1, 330);
        animation.current.start();
      });
    });
  };
  return {
    change,
    style: { opacity: progress, transform: [
      { translateX: Animated.multiply(Animated.subtract(1, progress), axis) },
      { scale: Animated.add(1, Animated.multiply(Animated.subtract(1, progress), zoom)) },
    ] },
  };
}

export function Reveal({ children, style, index = 0, focus = false }) {
  const reduced = useCustomerReducedMotion();
  const progress = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) { progress.setValue(1); return; }
    const animation = timing(progress, 1, focus ? 440 : 310, Math.min(index, 4) * 34);
    animation.start();
    return () => animation.stop();
  }, [focus, index, progress, reduced]);
  return <Animated.View style={[style, {
    opacity: progress,
    transform: [
      { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [focus ? 8 : 16, 0] }) },
      { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [focus ? 0.93 : 1, 1] }) },
    ],
  }]}>{children}</Animated.View>;
}

export function Title({ children, small = false, style }) {
  return <Text accessibilityRole="header" style={[s.title, small && s.titleSmall, style]}>{children}</Text>;
}

export function BackLink({ onPress, label, children, disabled = false, light = false }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled}
    style={({ pressed }) => [s.back, light && s.onDarkBack, pressed && s.pressed]}>
    <View style={[s.chevron, light && s.onDarkChevron]} />
    {!!children && <Text style={s.linkText}>{children}</Text>}
  </Pressable>;
}

export function Hero({ title, subtitle, image, compact = false, centered = false, style }) {
  return <View style={[s.hero, compact && s.heroCompact, centered && s.heroCentered, style]}>
    <Image source={image} resizeMode="cover" style={s.image} accessibilityIgnoresInvertColors />
    <View pointerEvents="none" style={s.shade} />
    <View style={[s.heroCopy, centered && s.centeredCopy]}>
      <Title style={[s.lightTitle, centered && s.centeredText]}>{title}</Title>
      {!!subtitle && <Text style={[s.heroSubtitle, centered && s.centeredText]}>{subtitle}</Text>}
    </View>
  </View>;
}

export function PhotoTile({ image, imageNode, fallback = photos.menu, title, description, onPress, style }) {
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [s.tile, style, pressed && s.pressed]}>
    {imageNode ?? <CoffeeImage uri={image} fallback={fallback} style={s.image} />}
    <View pointerEvents="none" style={s.shade} />
    <View style={s.tileCopy}>
      <Text style={s.tileTitle}>{title}</Text>
      {!!description && <Text numberOfLines={2} style={s.tileDescription}>{description}</Text>}
    </View>
  </Pressable>;
}

export function RecordRow({ title, subtitle, amount, status, onPress, expanded }) {
  return <Pressable accessibilityRole="button" accessibilityState={expanded === undefined ? undefined : { expanded }}
    onPress={onPress} style={({ pressed }) => [s.record, pressed && s.pressed]}>
    <View style={s.recordCopy}>
      <Text style={s.recordTitle}>{title}</Text>
      {!!subtitle && <Text style={s.recordMeta}>{subtitle}</Text>}
    </View>
    <View style={s.recordValues}>
      {!!amount && <Text style={s.recordAmount}>{amount}</Text>}
      {!!status && <Text style={s.recordMeta}>{status}</Text>}
    </View>
    <View style={[s.chevron, expanded ? s.chevronUp : expanded === false ? s.chevronDown : s.chevronRight]} />
  </Pressable>;
}

export function CustomerFrame({ children, tabs, current, onSelect, onAccount, profile, onBrand }) {
  const reduced = useCustomerReducedMotion();
  const { width } = useWindowDimensions();
  const compactHeader = width < 430;
  const highlight = useRef(new Animated.Value(0)).current;
  const [navWidth, setNavWidth] = useState(0);
  const selectedIndex = tabs.findIndex(({ id }) => id === current);
  const tabWidth = navWidth > 0 && tabs.length ? (navWidth - 24 - (tabs.length - 1) * 5) / tabs.length : 0;
  useEffect(() => {
    if (selectedIndex < 0) return;
    const position = selectedIndex * (tabWidth + 5);
    if (reduced) { highlight.setValue(position); return; }
    const animation = timing(highlight, position, 285);
    animation.start();
    return () => animation.stop();
  }, [highlight, reduced, selectedIndex, tabWidth]);
  return <SafeAreaProvider><SafeAreaView style={s.safe}>
    <View style={s.topBar}>
      <Pressable accessibilityRole="button" accessibilityLabel="MOON COFFEE, trang chủ" onPress={onBrand}
        style={({ pressed }) => [s.brand, pressed && s.pressed]}>
        <Image source={logo} style={s.logo} />
        {width >= 360 && <Text numberOfLines={1} style={s.wordmark}>MOON COFFEE</Text>}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={profile ? 'Tài khoản' : 'Đăng nhập'} onPress={onAccount}
        style={({ pressed }) => [s.account, compactHeader && profile && s.compactAccount, current === 'account' && s.tabActive, pressed && s.pressed]}>
        {profile && <CoffeeImage uri={profile.avatar} fallback={logo} style={s.avatar} />}
        {(!profile || !compactHeader) && <Text style={s.linkText}>{profile ? 'Tài khoản' : 'Đăng nhập'}</Text>}
      </Pressable>
    </View>
    {children}
    <CustomerDock />
    <View accessibilityRole="tablist" style={s.tabs} onLayout={({ nativeEvent }) => setNavWidth(nativeEvent.layout.width)}>
      {selectedIndex >= 0 && tabWidth > 0 && <Animated.View pointerEvents="none" style={[s.tabHighlight, {
        width: tabWidth, transform: [{ translateX: highlight }],
      }]} />}
      {tabs.map(({ id, label }) => (
      <Pressable key={id} accessibilityRole="tab" aria-selected={id === current} onPress={() => onSelect(id)}
        style={({ pressed }) => [s.tab, id === current && !tabWidth && s.tabActive, pressed && s.pressed]}>
        <TabIcon id={id} active={id === current} />
        <Text numberOfLines={1} style={[s.navText, id === current && s.activeText]}>{label}</Text>
      </Pressable>
    ))}</View>
  </SafeAreaView></SafeAreaProvider>;
}

function TabIcon({ id, active }) {
  const ink = active ? '#4e311e' : colors.muted;
  if (id === 'home') return <View style={s.icon}>
    <View style={[s.roof, { borderColor: ink }]} />
    <View style={[s.house, { borderColor: ink }]} />
  </View>;
  if (id === 'dine') return <View style={s.icon}><DiningTable size={23} selected={active} /></View>;
  if (id === 'catalog') return <View style={s.icon}>
    <View style={[s.menuIcon, { borderColor: ink }]}>
      <View style={[s.menuPage, { borderColor: ink }]} />
    </View>
  </View>;
  return <View style={s.icon}>
    <View style={[s.iconBox, { borderColor: ink }]}>
      <View style={[s.iconRule, { backgroundColor: ink }]} />
      {id === 'news' && <View style={[s.iconRule, { backgroundColor: ink }]} />}
    </View>
  </View>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: paper },
  topBar: { backgroundColor: paper, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
    paddingHorizontal: 16, minHeight: 59, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, minHeight: 44 },
  logo: { width: 37, height: 37, borderRadius: 18.5 },
  wordmark: { flexShrink: 1, fontFamily: serif, fontSize: 16, color: colors.ink, fontWeight: '700', letterSpacing: 0.5 },
  account: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 12,
    borderRadius: 22, borderWidth: 1, borderColor: colors.border },
  compactAccount: { minWidth: 44, paddingHorizontal: 7, justifyContent: 'center' },
  avatar: { width: 24, height: 24, borderRadius: 12 },
  linkText: { color: colors.ink, fontSize: 13, fontWeight: '700', flexShrink: 1 },
  tabs: { flexDirection: 'row', gap: 5, paddingVertical: 7, paddingHorizontal: 12, backgroundColor: paper,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  tab: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', minHeight: 54, borderRadius: 18, gap: 2 },
  tabActive: { backgroundColor: '#efdfc6' },
  tabHighlight: { position: 'absolute', top: 7, bottom: 7, left: 12, borderRadius: 18, backgroundColor: '#efdfc6' },
  icon: { width: 24, height: 23, justifyContent: 'center', alignItems: 'center' },
  iconBox: { width: 17, height: 16, borderWidth: 1.5, borderRadius: 3, paddingTop: 3, gap: 3, alignItems: 'center' },
  iconRule: { width: 9, height: 1.5 },
  menuIcon: { width: 19, height: 15, borderWidth: 1.5, borderRadius: 3, alignItems: 'center' },
  menuPage: { height: '100%', borderLeftWidth: 1.5 },
  roof: { width: 13, height: 13, position: 'absolute', top: 3, transform: [{ rotate: '45deg' }], borderTopWidth: 1.5, borderLeftWidth: 1.5 },
  house: { width: 14, height: 10, position: 'absolute', bottom: 3, borderBottomWidth: 1.5, borderLeftWidth: 1.5, borderRightWidth: 1.5 },
  navText: { textAlign: 'center', color: colors.muted, fontSize: 10.5, fontWeight: '600' },
  activeText: { color: '#4e311e', fontWeight: '800' },
  title: { fontFamily: serif, fontSize: 39, lineHeight: 47, letterSpacing: -0.9, color: colors.ink },
  titleSmall: { fontSize: 28, lineHeight: 35, letterSpacing: -0.45 },
  lightTitle: { color: '#fff7e9' },
  hero: { borderRadius: 25, overflow: 'hidden', minHeight: 239, backgroundColor: '#493021', justifyContent: 'flex-end' },
  heroCompact: { minHeight: 175 },
  heroCentered: { justifyContent: 'center' },
  centeredCopy: { alignItems: 'center', paddingTop: 21 },
  centeredText: { textAlign: 'center' },
  image: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(39, 22, 13, 0.53)' },
  heroCopy: { gap: 6, padding: 21, paddingTop: 29 },
  heroSubtitle: { fontSize: 14, lineHeight: 20, color: '#f6e8d5' },
  tile: { minHeight: 150, borderRadius: 18, overflow: 'hidden', backgroundColor: '#493021', justifyContent: 'flex-end' },
  tileCopy: { padding: 13, paddingTop: 35, gap: 3 },
  tileTitle: { fontFamily: serif, color: '#fff7e9', fontSize: 22, lineHeight: 28 },
  tileDescription: { color: '#f5e6d3', fontSize: 12, lineHeight: 17 },
  back: { alignSelf: 'flex-start', minHeight: 44, minWidth: 44, paddingHorizontal: 14, justifyContent: 'center',
    alignItems: 'center', flexDirection: 'row', gap: 9, borderRadius: 22, borderWidth: 1, borderColor: colors.border },
  chevron: { width: 8, height: 8, borderBottomWidth: 1.5, borderLeftWidth: 1.5, borderColor: colors.accent,
    transform: [{ rotate: '45deg' }] },
  chevronRight: { transform: [{ rotate: '225deg' }] },
  onDarkBack: { borderColor: '#8d7057', backgroundColor: '#4f3829' },
  onDarkChevron: { borderColor: '#f5dfba' },
  chevronDown: { transform: [{ rotate: '-45deg' }] },
  chevronUp: { transform: [{ rotate: '135deg' }] },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  record: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 70, borderRadius: 16,
    borderWidth: 1, borderColor: colors.border, padding: 12, backgroundColor: colors.surface },
  recordCopy: { flex: 1, gap: 4 },
  recordTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  recordMeta: { color: colors.muted, fontSize: 12, lineHeight: 16 },
  recordValues: { flexShrink: 1, maxWidth: '42%', alignItems: 'flex-end', gap: 4 },
  recordAmount: { color: colors.accent, fontSize: 14, fontWeight: '800' },
});
