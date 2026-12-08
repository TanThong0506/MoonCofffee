import { useLayoutEffect, useRef, useState } from 'react';
import { Animated, ImageBackground, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { Body, CoffeeImage, colors, Field, Label, LoadState, money } from '@moon-coffee/mobile-common';
import { BackLink, photos, Reveal, serif, Title, useCustomerTransition } from './CustomerPresentation';
import { CatalogPhoto, usePhotoFlight } from './CatalogPhoto';

const comboKey = 'combos';
const normalize = (value) => String(value ?? '').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd');
const categoryKey = (entry) => String(entry.id);
const categoryImage = (entry) => entry?.imageUrl || entry?.categoryImageUrl || entry?.imageURL
  || entry?.image || entry?.photoUrl || entry?.coverImageUrl || entry?.thumbnailUrl || entry?.imagePath || null;
const productImage = (item) => item?.imageUrl || item?.image || item?.sizes?.find((size) => size?.imageUrl)?.imageUrl
  || item?.productSizes?.find((size) => size?.imageUrl)?.imageUrl
  || item?.variants?.find((size) => size?.imageUrl)?.imageUrl || null;
const catalogRows = (value) => {
  let current = value;
  for (let depth = 0; depth < 4 && current && !Array.isArray(current); depth += 1) {
    current = current.value ?? current.data ?? current.content ?? current.items;
  }
  return Array.isArray(current) ? current : [];
};
const itemKey = (item) => (item.isCombo ? 'combo-' : 'product-') + item.id;

export default function CustomerOrderMenu({ menu, categories, onSelect, scrollToTop, getScrollY }) {
  const [category, setCategory] = useState(null);
  const [search, setSearch] = useState('');
  const transition = useCustomerTransition();
  const fly = usePhotoFlight();
  const listOffset = useRef(0);
  const nextOffset = useRef(null);
  const products = catalogRows(menu.data ?? menu);
  const groups = new Map(catalogRows(categories?.data ?? categories).map((entry) => [categoryKey(entry), { ...entry, imageUrl: categoryImage(entry), fallbackImageUrl: null }]));
  const combos = products.filter((item) => item.isCombo);
  const productImages = new Map(products.filter((item) => !item.isCombo).map((item) => [item.id, productImage(item)]));
  const comboImages = [...new Set([
    ...combos.map((combo) => combo.imageUrl),
    ...(combos.find((combo) => combo.comboItems?.length)?.comboItems ?? [])
      .map((item) => item.imageUrl || productImages.get(item.productId)),
  ].filter(Boolean))].slice(0, 2);

  for (const item of products) {
    for (const entry of item.categories ?? []) {
      const key = categoryKey(entry);
      const current = groups.get(key);
      const imageUrl = categoryImage(current) || categoryImage(entry) || productImage(item);
      const fallbackImageUrl = current?.fallbackImageUrl || productImage(item);
      groups.set(key, { ...entry, ...current, imageUrl, fallbackImageUrl });
    }
  }

  const entries = [...groups.values()];
  const columns = 2;
  const categoryRows = Array.from({ length: Math.ceil(entries.length / columns) }, (_, index) =>
    entries.slice(index * columns, (index + 1) * columns));
  const active = category === comboKey ? { name: 'Combo ưu đãi', imageUrl: comboImages[0] } : groups.get(category);
  const text = normalize(search.trim());
  const showGroups = !active && !text;
  const visible = products.filter((item) => (!active || (category === comboKey ? item.isCombo :
    item.categories?.some((entry) => categoryKey(entry) === category))) && normalize(item.name).includes(text));
  const otherGroups = active ? entries.filter((entry) => categoryKey(entry) !== category) : [];
  const relatedRows = Array.from({ length: Math.ceil(otherGroups.length / 2) }, (_, index) => otherGroups.slice(index * 2, index * 2 + 2));

  useLayoutEffect(() => {
    if (nextOffset.current == null || !scrollToTop) return;
    const offset = nextOffset.current;
    nextOffset.current = null;
    const frame = requestAnimationFrame(() => scrollToTop(offset));
    return () => cancelAnimationFrame(frame);
  }, [category, scrollToTop]);

  const choose = (next) => {
    if (next === category) return;
    Keyboard.dismiss();
    const swap = () => {
      if (!category && next) listOffset.current = getScrollY?.() ?? 0;
      nextOffset.current = next ? 0 : listOffset.current;
      setCategory(next);
      setSearch('');
    };
    const slide = () => transition.change(swap, next ? 1 : -1, true);
    if (!fly) { slide(); return; }
    const key = next ?? category;
    const tile = 'order-category-' + key;
    const detail = 'order-cover-' + key;
    const source = next ? (active ? 'order-suggestion-' + key : tile) : detail;
    const uri = key === comboKey ? comboImages[0] : groups.get(key)?.imageUrl;
    const shape = key === comboKey ? 'round' : next ? 'tile' : 'tile-back';
    void fly(source, next ? detail : tile, uri, swap, shape, slide);
  };

  return <View style={s.group}>
    {!active && <Field text="Tìm món hoặc combo" hideLabel placeholder="Tìm món hoặc combo…" value={search}
      onChangeText={setSearch} returnKeyType="search" />}
    <LoadState resource={menu} empty="Thực đơn chưa có món." />
    <Animated.View style={[s.group, transition.style]}>
      {showGroups ? <>
        <Title small style={s.sectionTitle}>Danh mục thực đơn</Title>
        {combos.length > 0 && <Reveal>
          <ComboTile images={comboImages} count={combos.length} onPress={() => choose(comboKey)} />
        </Reveal>}
        {entries.length > 0 && <View style={s.group}>
          {categoryRows.map((groupRow, rowIndex) => (
            <View key={groupRow[0].id} style={s.categoryRow}>
              {groupRow.map((group, column) => {
                const key = categoryKey(group);
                const wide = (rowIndex + column) % 2 === 0;
                return <Reveal key={key} index={rowIndex * columns + column} style={wide ? s.tileWide : s.tileNarrow}>
                  <CategoryTile entry={group} onPress={() => choose(key)} />
                </Reveal>;
              })}
            </View>
          ))}
        </View>}
        {!entries.length && !combos.length && !menu.pending && !menu.error &&
          <Body>Thực đơn chưa có danh mục.</Body>}
      </> : <>
        {active ? <View style={s.categoryCover}>
          <View style={s.categoryCopy}>
            <BackLink label="Quay lại danh mục" onPress={() => choose(null)} />
            <Title small style={s.categoryTitle}>{active.name}</Title>
            {!!active.description?.trim() && <Text style={s.categoryDescription}>{active.description.trim()}</Text>}
          </View>
          <CatalogPhoto photoKey={'order-cover-' + category} uri={active.imageUrl} style={s.coverPhoto} />
        </View> : <Title small style={s.sectionTitle}>Kết quả tìm món</Title>}

        {visible.length > 0 && <View key={category ?? 'search'} style={s.productGrid}>
          {visible.map((item, index) => {
            const key = itemKey(item);
            return <Reveal key={key} index={index} style={s.productCell}>
              <ProductLine item={item} onPress={() => onSelect(item)} />
            </Reveal>;
          })}
        </View>}
        {!visible.length && !menu.pending && !menu.error && <View style={s.empty}>
          <Body>{text ? 'Không tìm thấy món phù hợp.' : 'Danh mục này chưa có món.'}</Body>
        </View>}
        {otherGroups.length > 0 && <View style={s.related}>
          <Title small style={s.sectionTitle}>Có lẽ bạn sẽ thích</Title>
          <View style={s.relatedGrid}>
            {relatedRows.map((row, rowIndex) => <View key={categoryKey(row[0])} style={s.categoryRow}>
              {row.map((entry, column) => <Reveal key={categoryKey(entry)} index={rowIndex * 2 + column}
                style={(rowIndex + column) % 2 === 0 ? s.tileWide : s.tileNarrow}>
                <CategoryTile entry={entry} onPress={() => choose(categoryKey(entry))} />
              </Reveal>)}
            </View>)}
          </View>
        </View>}
      </>}
    </Animated.View>
  </View>;
}

function CategoryTile({ entry, onPress }) {
  const description = entry.description?.trim();
  return <Pressable accessibilityRole="button" accessibilityLabel={entry.name} onPress={onPress}
    style={({ pressed }) => [s.tile, pressed && s.pressed]}>
    <CategoryPhoto uri={entry.imageUrl} fallback={entry.fallbackImageUrl ? { uri: entry.fallbackImageUrl } : photos.menu} />
    <View pointerEvents="none" style={s.tileShade} />
    <View style={s.tileCopy}>
      <Text numberOfLines={2} style={s.tileTitle}>{entry.name}</Text>
      {!!description && <Text numberOfLines={2} style={s.tileDescription}>{description}</Text>}
    </View>
  </Pressable>;
}

function CategoryPhoto({ uri, fallback }) {
  const [failedUri, setFailedUri] = useState(null);
  const source = uri && uri !== failedUri ? { uri } : fallback;
  return <ImageBackground source={source} resizeMode="cover" style={s.tilePhoto}
    imageStyle={s.tileImage} onError={() => setFailedUri(uri)} />;
}

function ProductLine({ item, onPress }) {
  const unavailable = item.isAvailable === false || item.availableQuantity === 0;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: unavailable }} disabled={unavailable}
    onPress={onPress} style={({ pressed }) => [s.product, pressed && s.pressed]}>
    <CoffeeImage uri={item.imageUrl} fallback={photos.menu} style={[s.productImage, unavailable && s.muted]} />
    <View style={s.productName}>
      <Text numberOfLines={2} style={s.productTitle}>{item.name}</Text>
      {unavailable && <Label>{item.isCombo ? 'Không khả dụng' : 'Hết nguyên liệu'}</Label>}
      <Text style={s.price}>{money(item.price)}</Text>
    </View>
  </Pressable>;
}

function ComboTile({ images, count, onPress }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.combo, pressed && s.pressed]}>
    <View style={s.comboCopy}>
      <Title small style={s.comboTitle}>Combo ưu đãi</Title>
      <Text style={s.comboSubtitle}>{count} combo</Text>
    </View>
    <View style={s.comboImages}>
      <View pointerEvents="none" style={s.comboPlate} />
      <CatalogPhoto photoKey={'order-category-' + comboKey} uri={images[0]} style={s.comboImage} />
      {!!images[1] && <CoffeeImage uri={images[1]} fallback={photos.menu} style={[s.comboImage, s.secondaryImage]} />}
    </View>
  </Pressable>;
}

const s = StyleSheet.create({
  group: { gap: 12 },
  sectionTitle: { fontSize: 25, lineHeight: 31 },
  categoryRow: { flexDirection: 'row', gap: 9 },
  tileWide: { flex: 1.16, minWidth: 0 },
  tileNarrow: { flex: 0.84, minWidth: 0 },
  tile: { minHeight: 158, flex: 1, borderRadius: 19, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: '#473022' },
  tilePhoto: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  tileImage: { resizeMode: 'cover' },
  tileShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(41, 24, 15, 0.16)' },
  tileCopy: { gap: 3, paddingHorizontal: 10, paddingVertical: 9, backgroundColor: 'rgba(44, 29, 21, 0.92)' },
  tileTitle: { color: '#fff5e7', fontFamily: serif, fontSize: 19, lineHeight: 23 },
  tileDescription: { color: '#f6e6d1', fontSize: 12, lineHeight: 17 },
  categoryCover: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14,
    borderRadius: 22, backgroundColor: '#efe1cb', borderWidth: 1, borderColor: '#dfc9ad' },
  categoryCopy: { flex: 1, minWidth: 0, gap: 6 },
  categoryTitle: { fontSize: 27, lineHeight: 32 },
  categoryDescription: { fontSize: 13, lineHeight: 19, color: colors.muted },
  coverPhoto: { width: '30%', maxWidth: 114, aspectRatio: 1, backgroundColor: colors.tint, borderWidth: 1, borderColor: '#c39767' },
  productGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  productCell: { flexBasis: '48%', flexGrow: 1, minWidth: 0 },
  product: { flex: 1, minHeight: 142, gap: 8, alignItems: 'flex-start', padding: 11, borderRadius: 16,
    backgroundColor: '#fffaf3', borderWidth: 1, borderColor: '#ead7bd' },
  productImage: { width: 56, height: 56, borderRadius: 28 },
  productName: { flex: 1, width: '100%', minWidth: 0, gap: 3 },
  productTitle: { color: colors.ink, fontFamily: serif, fontSize: 16, lineHeight: 20 },
  price: { color: colors.accent, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  empty: { padding: 14, backgroundColor: '#f3e8d7', borderRadius: 14 },
  muted: { opacity: 0.5 },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  combo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6,
    minHeight: 123, paddingHorizontal: 15, paddingVertical: 8, borderRadius: 19, overflow: 'hidden', backgroundColor: '#442e22' },
  comboCopy: { flex: 1, minWidth: 0, gap: 4 },
  comboTitle: { color: '#fff1dc', fontSize: 24, lineHeight: 30 },
  comboSubtitle: { fontSize: 13, color: '#f0d5ad' },
  comboImages: { justifyContent: 'center', alignItems: 'flex-start', width: 108, height: 91 },
  comboPlate: { position: 'absolute', bottom: 3, width: 112, height: 34, borderRadius: 100, backgroundColor: '#a67850' },
  comboImage: { width: 70, height: 70, borderRadius: 36, borderColor: '#dfbd8c', borderWidth: 2, zIndex: 2 },
  secondaryImage: { position: 'absolute', right: 0, bottom: 9, width: 57, height: 57, zIndex: 1, borderRadius: 29 },
  related: { gap: 8, marginTop: 8 },
  relatedGrid: { gap: 9 },
});

