import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { CoffeeImage, colors, LoadState, request, rows, useResource } from '@moon-coffee/mobile-common';
import { CatalogPhoto } from './CatalogPhoto';
import { photos, Reveal, serif, Title, useCustomerReducedMotion } from './CustomerPresentation';

const getBest = (signal) => request('/public/products/best-sellers?limit=5', { signal });
const getLatest = (signal) => request('/public/products/latest', { signal });
const getAreas = (signal) => request('/public/areas', { signal });

export default function CustomerHome({ popular, onProduct, showcasePositions }) {
  const best = useResource(getBest);
  const latest = useResource(getLatest);
  const areas = useResource(getAreas);
  return <>
    <HomeCover />
    <Showcase id="best" title="Món bán chạy" products={rows(best.data)} onProduct={onProduct} positions={showcasePositions} />
    <Showcase id="new" title="Món mới" products={rows(latest.data)} onProduct={onProduct} positions={showcasePositions} />
    <Showcase id="popular" title="Được yêu thích" products={rows(popular.data)} onProduct={onProduct} positions={showcasePositions} />
    <StoreAreas resource={areas} />
  </>;
}

function HomeCover() {
  const { height, width } = useWindowDimensions();
  const coverHeight = Math.max(310, Math.min(445, Math.round(height * 0.48)));
  const titleSize = Math.max(28, Math.min(43, Math.round(width * 0.106)));
  return <View style={[s.cover, { height: coverHeight }]}>
    <Image source={photos.house} style={s.coverImage} resizeMode="cover" />
    <View style={s.coverShade} />
    <Reveal style={s.coverCopy}>
      <Title style={[s.coverTitle, { fontSize: titleSize, lineHeight: titleSize + 7 }]}>MOON COFFEE</Title>
      <Text style={s.coverSubtitle}>Cà phê thủ công và những góc ngồi thư thả tại Đà Nẵng.</Text>
    </Reveal>
  </View>;
}

function Showcase({ id, title, products, onProduct, positions }) {
  const { width } = useWindowDimensions();
  const stageWidth = Math.min(width - 30, 500);
  const tableWidth = Math.round(stageWidth - 14);
  const diameter = Math.round(tableWidth * 0.43);
  const photoTop = Math.round(diameter * 0.16);
  const tableLip = Math.round(tableWidth * 0.035);
  const [index, setIndex] = useState(() => positions[id] ?? 0);
  const count = products.length;
  const selected = count ? index % count : 0;
  const active = products[selected];
  const select = (next) => {
    positions[id] = next;
    setIndex(next);
  };
  const swipe = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, { dx, dy }) => count > 1 && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.3,
    onPanResponderRelease: (_, { dx }) => {
      if (Math.abs(dx) < 26) return;
      setIndex((current) => {
        const next = (current + (dx < 0 ? 1 : -1) + count) % count;
        positions[id] = next;
        return next;
      });
    },
  }), [count, id, positions]);
  if (!active) return null;
  return <View style={s.showcase}>
    <Title small style={s.sectionTitle}>{title}</Title>
    <View {...swipe.panHandlers} style={[s.tableStage, { height: photoTop + diameter + tableLip + 22 }]}>
      <ShowcaseTable width={tableWidth} lip={tableLip} />
      {products.map((item, i) => {
        const difference = (i - selected + count) % count;
        const slot = difference > count / 2 ? difference - count : difference;
        const photoKey = 'home-table-' + id + '-' + (item.isCombo ? 'combo-' : 'product-') + item.id;
        return <ShowcasePhoto key={photoKey} photoKey={photoKey} item={item} slot={slot}
          diameter={diameter} tableWidth={tableWidth} photoTop={photoTop}
          onPress={() => i === selected ? onProduct(item, photoKey) : select(i)} />;
      })}
    </View>
    <Pressable accessibilityRole="button" onPress={() => onProduct(active, 'home-table-' + id + '-' +
      (active.isCombo ? 'combo-' : 'product-') + active.id)} style={({ pressed }) => [s.activeName, pressed && s.pressed]}>
      <Text style={s.productName}>{active.name}</Text>
    </Pressable>
  </View>;
}

function ShowcaseTable({ width, lip }) {
  const depth = width * 0.26;
  const face = { width, height: width, top: (depth - width) / 2, transform: [{ scaleY: depth / width }] };
  return <View pointerEvents="none" style={[s.displayTable, { width, marginLeft: -width / 2, height: depth + lip }]}>
    <View style={[s.tableCircle, s.tableShadow, face, { top: face.top + lip + 6 }]} />
    <View style={[s.tableCircle, s.tableEdge, face, { top: face.top + lip }]} />
    <View style={[s.tableCircle, s.tableSurface, face]}>
      <View style={[s.tableRing, s.outerRing]} />
      <View style={[s.tableRing, s.innerRing]} />
    </View>
  </View>;
}

function ShowcasePhoto({ photoKey, item, slot, tableWidth, diameter, photoTop, onPress }) {
  const reduced = useCustomerReducedMotion();
  const active = slot === 0;
  const distance = Math.abs(slot);
  const visible = distance <= 2;
  const offset = Math.sign(slot) * tableWidth * (distance === 1 ? 0.316 : 0.205);
  const scale = active ? 1 : distance === 1 ? 0.64 : 0.48;
  const y = active ? 0 : diameter * (distance === 1 ? -0.08 : -0.19);
  const opacity = active ? 1 : distance === 1 ? 0.86 : visible ? 0.43 : 0;
  const xValue = useRef(new Animated.Value(offset)).current;
  const yValue = useRef(new Animated.Value(y)).current;
  const scaleValue = useRef(new Animated.Value(scale)).current;
  const opacityValue = useRef(new Animated.Value(opacity)).current;
  useEffect(() => {
    const values = [[xValue, offset], [yValue, y], [scaleValue, scale], [opacityValue, opacity]];
    if (reduced) {
      values.forEach(([value, destination]) => value.setValue(destination));
      return;
    }
    const animation = Animated.parallel(values.map(([value, toValue]) => Animated.timing(value, {
      toValue, duration: 330, easing: Easing.bezier(0.25, 0.65, 0.26, 1), useNativeDriver: Platform.OS !== 'web',
    })));
    animation.start();
    return () => animation.stop();
  }, [offset, opacity, opacityValue, reduced, scale, scaleValue, xValue, y, yValue]);

  return <Animated.View pointerEvents={visible ? 'auto' : 'none'} accessibilityElementsHidden={!visible}
    importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'} style={[s.artwork, {
    top: photoTop, width: diameter, marginLeft: -diameter / 2,
    zIndex: 6 - Math.min(5, distance),
    opacity: opacityValue,
    transform: [{ translateX: xValue }, { translateY: yValue }, { scale: scaleValue }],
  }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={(active ? 'Xem chi tiết ' : 'Đưa vào giữa bàn ') + item.name}
      onPress={onPress} style={({ pressed }) => pressed && s.pressed}>
      <CatalogPhoto photoKey={photoKey} uri={item.imageUrl} style={[s.drinkPhoto, { width: diameter, height: diameter }]} />
    </Pressable>
  </Animated.View>;
}

function StoreAreas({ resource }) {
  const { width } = useWindowDimensions();
  const viewport = Math.min(width, 680) - 30;
  const reduced = useCustomerReducedMotion();
  const [areaId, setAreaId] = useState(null);
  const strip = useRef(null);
  const areas = rows(resource.data);
  const cardWidth = Math.min(540, viewport - (areas.length > 1 ? 24 : 0));
  const area = areas.find(({ id }) => id === areaId) ?? areas[0];
  const switchArea = (entry, index) => {
    setAreaId(entry.id);
    strip.current?.scrollTo({ x: index * (cardWidth + 10), animated: !reduced });
  };
  return <View style={s.areaSection}>
    <Title small style={s.sectionTitle}>Không gian quán</Title>
    <LoadState resource={resource} empty="Chưa có thông tin khu vực." />
    {area && <>
      <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false}
        contentContainerStyle={[s.areaList, { paddingRight: viewport - cardWidth }]}
        decelerationRate="fast" snapToInterval={cardWidth + 10}
        onMomentumScrollEnd={({ nativeEvent }) => {
          const index = Math.min(areas.length - 1, Math.max(0, Math.round(nativeEvent.contentOffset.x / (cardWidth + 10))));
          setAreaId(areas[index]?.id);
        }}>
        {areas.map((entry, index) => <Pressable key={entry.id} accessibilityRole="button" accessibilityState={{ selected: area.id === entry.id }}
          onPress={() => switchArea(entry, index)} style={({ pressed }) => [s.areaCard, { width: cardWidth },
            area.id !== entry.id && s.inactiveArea, pressed && s.pressed]}>
          <CoffeeImage uri={entry.imageUrl} fallback={photos.booking} style={s.areaPhoto} />
          <View style={s.photoShade} />
          <Text style={s.areaName}>{entry.name ?? entry.areaName}</Text>
        </Pressable>)}
      </ScrollView>
      {!!area.description && <Reveal key={area.id}>
        <Text style={s.areaDescription}>{area.description}</Text>
      </Reveal>}
    </>}
  </View>;
}

const s = StyleSheet.create({
  cover: { justifyContent: 'flex-end', backgroundColor: '#302119', overflow: 'hidden' },
  coverImage: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  coverShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(34, 22, 14, 0.46)' },
  coverCopy: { paddingHorizontal: 24, paddingBottom: 28, gap: 7 },
  coverTitle: { letterSpacing: -1.3, color: '#fff5e9' },
  coverSubtitle: { color: '#fff0dc', fontSize: 14, lineHeight: 22, maxWidth: 260 },
  sectionTitle: { fontSize: 28, lineHeight: 34 },
  showcase: { marginHorizontal: 15, gap: 5 },
  tableStage: { position: 'relative' },
  displayTable: { position: 'absolute', left: '50%', bottom: 17 },
  tableCircle: { position: 'absolute', left: 0, borderRadius: 999 },
  tableShadow: { backgroundColor: '#38271b22', boxShadow: '0px 20px 45px 4px #32231643' },
  tableEdge: { backgroundColor: '#a89474' },
  tableSurface: { backgroundColor: '#d8c7aa', borderWidth: 1, borderColor: '#e6d5b9' },
  tableRing: { position: 'absolute', borderRadius: 999, borderWidth: 1.5, borderColor: '#8c7656' },
  outerRing: { top: '5.5%', bottom: '5.5%', left: '5.5%', right: '5.5%' },
  innerRing: { top: '16%', bottom: '16%', left: '16%', right: '16%', borderColor: '#af9b7b' },
  artwork: { position: 'absolute', left: '50%', borderRadius: 999,
    shadowColor: '#2e2017', shadowRadius: 9, shadowOpacity: 0.26, shadowOffset: { width: 0, height: 6 } },
  drinkPhoto: { backgroundColor: colors.tint },
  activeName: { alignSelf: 'center', minHeight: 44, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  productName: { textAlign: 'center', fontFamily: serif, fontSize: 22, lineHeight: 28, color: colors.ink },
  photoShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(36, 25, 17, 0.48)' },
  areaSection: { gap: 9, marginHorizontal: 15 },
  areaList: { gap: 10 },
  areaCard: { aspectRatio: 4 / 3, justifyContent: 'flex-end', backgroundColor: '#38291f',
    borderRadius: 18, overflow: 'hidden' },
  inactiveArea: { opacity: 0.82 },
  areaPhoto: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  areaName: { padding: 13, fontSize: 22, lineHeight: 27, fontFamily: serif, color: '#fff6e8' },
  areaDescription: { color: colors.muted, paddingHorizontal: 2, fontSize: 14, lineHeight: 21 },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
});

