import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Image, Keyboard, Pressable, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import {
  Body, Button, Card, CoffeeImage, colors, CustomerAppearance, Field, Label, Loading, Login, LoadState, money, Notice,
  portals, Profile, request, rows, Sheet, useAndroidBack, useResource, useSession,
} from '@moon-coffee/mobile-common';
import CustomerBooking from './CustomerBooking';
import { CustomerNews, OrderHistory } from './CustomerContent';
import { DineIn, TakeawayOrdering } from './CustomerOrdering';
import { BackLink, CustomerFrame, CustomerMotion, logo, PhotoTile, photos, Reveal, serif, Title, useCustomerTransition } from './CustomerPresentation';
import { CatalogPhoto, CatalogPhotoStage, useCatalogPhoto } from './CatalogPhoto';
import ProductReviews from './ProductReviews';
import CustomerHome from './CustomerHome';

const getCatalog = (signal) => request('/public/products?includeCombos=true', { signal });
const getCategories = (signal) => request('/public/products/categories', { signal });
const getPopular = (signal) => request('/public/products/top-rated?limit=5', { signal });
const itemKey = (item) => (item.isCombo ? 'combo-' : 'product-') + item.id;
const normalize = (text) => String(text ?? '').toLocaleLowerCase('vi-VN').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const isUnavailable = (item) => item.isAvailable === false || item.availableQuantity === 0;
const primaryTabs = [
  { id: 'home', label: 'Trang chủ' }, { id: 'catalog', label: 'Thực đơn' }, { id: 'news', label: 'Tin tức' },
  { id: 'dine', label: 'Gọi món' }, { id: 'booking', label: 'Đặt bàn' },
];

function Detail({ product, onBack, related, onProduct }) {
  const load = useCallback((signal) => product.isCombo ? Promise.resolve(product) :
    request('/public/products/' + encodeURIComponent(product.slug || product.id), { signal }), [product]);
  const resource = useResource(load);
  const detail = resource.data ?? product;
  return <>
    <View style={s.detail}>
      <View style={s.detailToolbar}><BackLink onPress={onBack} label="Quay lại thực đơn" light /></View>
      <CatalogPhoto photoKey={'detail-' + itemKey(product)} uri={detail.imageUrl} style={s.detailPhoto} />
      <Reveal style={s.detailCopy}>
        <Title style={s.detailTitle}>{detail.name}</Title>
        <Text style={s.detailPrice}>{money(detail.price)}</Text>
        {isUnavailable(detail) && <Text style={s.detailDescription}>{detail.isCombo ? 'Không khả dụng' : 'Hết nguyên liệu'}</Text>}
        {!!detail.description && <Text style={[s.description, s.detailDescription]}>{detail.description}</Text>}
      </Reveal>
    </View>
    {(resource.error || resource.pending && !resource.data && !product.isCombo) && <LoadState resource={resource} />}
    <DetailLines title="Món trong combo" values={detail.comboItems} caption={(item) => item.quantity + ' × ' + item.productName} />
    <DetailLines title="Kích cỡ" values={detail.sizes} caption={(item) => item.sizeName} price={(item) => money(item.price)} />
    <DetailLines title="Topping" values={detail.toppings} caption={(item) => item.name}
      price={(item) => item.isAvailable === false ? 'Hết nguyên liệu' : '+' + money(item.price)} />
    {!product.isCombo && resource.data && <ProductReviews product={detail} />}
    <ProductRail title={product.isCombo ? 'Combo khác' : 'Món cùng danh mục'} items={related} tag="related" onProduct={onProduct} />
  </>;
}

function DetailLines({ title, values, caption, price }) {
  if (!values?.length) return null;
  return <Reveal index={3} style={s.group}>
    <Title small>{title}</Title>
    <Card>{values.map((item, index) => <View key={item.id ?? index} style={s.line}>
      <Body>{caption(item)}</Body>{price && <Label>{price(item)}</Label>}
    </View>)}</Card>
  </Reveal>;
}

function ProductRow({ item, onPress }) {
  const key = 'row-' + itemKey(item);
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.productRow, pressed && s.pressed]}>
    <CatalogPhoto photoKey={key} uri={item.imageUrl} style={s.thumbnail} />
    <View style={s.productCopy}>
      <Text style={s.productName}>{item.name}</Text>
      {isUnavailable(item) && <Label>{item.isCombo ? 'Không khả dụng' : 'Hết nguyên liệu'}</Label>}
    </View>
    <View style={s.leader} />
    <Text style={s.price}>{money(item.price)}</Text>
  </Pressable>;
}

function ProductRail({ title, items, tag, onProduct, dark = false }) {
  if (!items.length) return null;
  return <View style={s.railSection}>
    <Title small>{title}</Title>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rail} decelerationRate="fast">
      {items.map((item) => {
        const key = tag + '-' + itemKey(item);
        return <Pressable key={key} accessibilityRole="button" onPress={() => onProduct(item, key)}
          style={({ pressed }) => [s.railCard, dark && s.railDark, pressed && s.pressed]}>
          <CatalogPhoto photoKey={key} uri={item.imageUrl} style={s.railPhoto} />
          <View style={s.railCopy}>
            <Text numberOfLines={2} style={[s.productName, dark && s.railDarkText]}>{item.name}</Text>
            <Text style={[s.price, dark && s.railGold]}>{money(item.price)}</Text>
          </View>
        </Pressable>;
      })}
    </ScrollView>
  </View>;
}

function CategoryGrid({ title, entries, onSelect }) {
  const { width } = useWindowDimensions();
  if (!entries.length) return null;
  return <View style={s.group}>
    <Title small>{title}</Title>
    <View style={s.grid}>
      {entries.map(([id, entry], index) => (
        <Reveal key={id} index={index} style={width < 350 ? s.full : index % 4 === 0 || index % 4 === 3 ? s.wide : s.narrow}>
          <PhotoTile image={entry.imageUrl} title={entry.name} description={entry.description} onPress={() => onSelect(id)} />
        </Reveal>
      ))}
    </View>
  </View>;
}

function Catalog({ catalog, categoryList, popular, category, selectCategory, selected, selectProduct, search, setSearch, onBack }) {
  const items = rows(catalog.data);
  const combos = items.filter((item) => item.isCombo);
  const categories = new Map(rows(categoryList.data).map((entry) => [String(entry.id), entry]));
  for (const item of items) for (const entry of item.categories ?? []) {
    if (!categories.has(String(entry.id))) categories.set(String(entry.id), { ...entry, imageUrl: entry.imageUrl ?? item.imageUrl });
  }
  if (combos.length) categories.set('combos', { name: 'Tất cả combo', imageUrl: combos[0].imageUrl, description: combos.length + ' combo' });
  const entries = [...categories].sort(([a], [b]) => Number(b === 'combos') - Number(a === 'combos'));
  const current = categories.get(category);
  const looking = !!search.trim();
  const visible = items.filter((item) => (category === 'all' || (category === 'combos'
    ? item.isCombo : item.categories?.some((entry) => String(entry.id) === category))) &&
    normalize(item.name).includes(normalize(search.trim())));

  if (selected) {
    const related = items.filter((item) => itemKey(item) !== itemKey(selected) && (selected.isCombo ? item.isCombo :
      item.categories?.some((entry) => selected.categories?.some((parent) => entry.id === parent.id))));
    const ownCategories = selected.isCombo ? ['combos'] : (selected.categories ?? []).map((entry) => String(entry.id));
    return <>
      <Detail key={itemKey(selected)} product={selected} related={related} onProduct={selectProduct} onBack={() => selectProduct(null)} />
      <CategoryGrid title="Có lẽ bạn sẽ thích" entries={entries.filter(([id]) => !ownCategories.includes(id))}
        onSelect={selectCategory} />
    </>;
  }
  return <>
    {category === 'all' ? <>
      <BackLink onPress={onBack} label="Quay về trang chủ" />
      <View style={s.cover}>
        <View style={s.coverCopy}><Title>Thực đơn</Title>
          <Field text="Tìm món hoặc combo" hideLabel placeholder="Tìm món..." value={search} onChangeText={setSearch} returnKeyType="search" />
        </View>
        <Image source={photos.menu} style={s.coverPhoto} accessibilityIgnoresInvertColors />
      </View>
      {!looking && <>
        <ProductRail title="Combo ưu đãi" items={combos} tag="combo" onProduct={selectProduct} dark />
        <ProductRail title="Được yêu thích" items={rows(popular.data)} tag="popular" onProduct={selectProduct} />
      </>}
    </> : <View style={s.group}>
      <BackLink label="Tất cả danh mục" onPress={() => selectCategory('all')} />
      <Reveal key={category} focus style={s.categoryHero}>
        <View style={s.categoryCopy}>
          <Title>{current?.name ?? 'Danh mục'}</Title>
          {!!current?.description && category !== 'combos' && <Text style={s.description}>{current.description}</Text>}
        </View>
        <CoffeeImage uri={current?.imageUrl} fallback={photos.menu} style={s.categoryPortrait} />
      </Reveal>
    </View>}
    <LoadState resource={catalog} empty="Thực đơn chưa có món." />
    {category === 'all' && !looking ? <>
      <CategoryGrid title="Danh mục thực đơn" entries={entries} onSelect={selectCategory} />
      {categoryList.error && categories.size === 0 && <LoadState resource={categoryList} />}
    </> : <View key={category} style={s.group}>
      {looking && <Title small>Kết quả tìm kiếm</Title>}
      {visible.map((item, index) => <Reveal key={itemKey(item)} index={index}>
        <ProductRow item={item} onPress={() => selectProduct(item, 'row-' + itemKey(item))} />
      </Reveal>)}
      {!visible.length && !catalog.pending && !catalog.error && <Body>{looking ? 'Không tìm thấy món phù hợp.' : 'Danh mục này chưa có món.'}</Body>}
    </View>}
    {category !== 'all' && <CategoryGrid title="Có lẽ bạn sẽ thích" entries={entries.filter(([id]) => id !== category)}
      onSelect={selectCategory} />}
  </>;
}

function CustomerApp() {
  const session = useSession('MoonCoffee', portals.customer);
  const catalog = useResource(getCatalog);
  const categoryList = useResource(getCategories);
  const popular = useResource(getPopular);
  const [screen, setScreen] = useState('home');
  const [authOpen, setAuthOpen] = useState(false);
  const [accountNotice, setAccountNotice] = useState('');
  const [selected, setSelected] = useState(null);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const scroll = useRef(null);
  const offset = useRef(0);
  const menuOffset = useRef(0);
  const categoryOffset = useRef(0);
  const targetOffset = useRef(null);
  const menuPhoto = useRef(null);
  const showcasePositions = useRef({});
  const photo = useCatalogPhoto();
  const transition = useCustomerTransition();
  const profile = session.session?.profile;
  const token = session.session?.token;
  const allowed = (permission) => !profile || profile.permissions?.includes(permission);
  const hasHistory = profile && allowed('CUSTOMER_ORDER_HISTORY');
  const scrollTo = useCallback((y = 0) => scroll.current?.scrollTo({ y, animated: false }), []);
  const getScrollY = useCallback(() => offset.current, []);
  useEffect(() => {
    if (!accountNotice) return;
    const timer = setTimeout(() => setAccountNotice(''), 2700);
    return () => clearTimeout(timer);
  }, [accountNotice]);
  useEffect(() => {
    if (targetOffset.current === null) return;
    const y = targetOffset.current;
    targetOffset.current = null;
    const frame = requestAnimationFrame(() => scroll.current?.scrollTo({ y, animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [category, screen, selected]);
  const go = (next, direction = 1) => {
    if (next === screen || photo.busy.current) return;
    transition.change(() => {
      targetOffset.current = 0;
      setSelected(null);
      setScreen(next);
    }, direction);
  };
  const selectCategory = (next) => {
    if ((!selected && next === category) || photo.busy.current) return;
    transition.change(() => {
      if (category === 'all' && !selected) menuOffset.current = offset.current;
      targetOffset.current = next === 'all' ? menuOffset.current : 0;
      setSelected(null);
      setSearch('');
      setCategory(next);
    }, next === 'all' ? -1 : 1, true);
  };
  const selectProduct = (next, source) => {
    Keyboard.dismiss();
    const destination = next ? 'detail-' + itemKey(next) :
      (selected && menuPhoto.current?.item === itemKey(selected) ? menuPhoto.current.key : null);
    const origin = next ? source : selected && 'detail-' + itemKey(selected);
    const commit = () => {
      if (next && !selected) {
        categoryOffset.current = offset.current;
        menuPhoto.current = { key: source, item: itemKey(next), screen };
      }
      targetOffset.current = next ? 0 : categoryOffset.current;
      setSelected(next);
      if (next && screen === 'home') setScreen('catalog');
      if (!next && menuPhoto.current?.screen === 'home') setScreen('home');
    };
    if (next && selected && itemKey(next) === itemKey(selected)) return;
    if (origin && destination) void photo.move(origin, destination, (next ?? selected)?.imageUrl, commit);
    else if (!photo.busy.current) transition.change(commit, next ? 1 : -1, true);
  };
  const close = () => go('home', -1);
  const openAuth = () => setAuthOpen(true);
  const openMenu = () => {
    if (photo.busy.current) return;
    Keyboard.dismiss();
    if (screen === 'catalog' && !selected && category === 'all') {
      setSearch('');
      scrollTo();
      return;
    }
    transition.change(() => {
      targetOffset.current = 0;
      setSelected(null);
      setCategory('all');
      setSearch('');
      setScreen('catalog');
    });
  };
  useAndroidBack(() => {
    if (screen === 'home') return false;
    if (selected) { selectProduct(null); return true; }
    if (screen === 'catalog' && category !== 'all') { selectCategory('all'); return true; }
    if (screen === 'takeaway') go('dine', -1);
    else close();
    return true;
  });

  return <CustomerFrame tabs={primaryTabs} current={screen === 'takeaway' ? 'dine' : screen}
    onSelect={(tab) => tab === 'catalog' ? openMenu() : go(tab)} onBrand={close} profile={profile}
    onAccount={() => profile ? screen === 'account' ? close() : go('account') : openAuth()}>
    <StatusBar barStyle="dark-content" />
    <CatalogPhotoStage motion={photo}>
    <ScrollView ref={scroll} style={s.scroll} contentContainerStyle={[s.scrollInner, screen === 'home' && s.homeScrollInner]}
      keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false}
      onScroll={(event) => { offset.current = event.nativeEvent.contentOffset.y; }} scrollEventThrottle={16}
      refreshControl={screen === 'catalog' && !selected ? <RefreshControl tintColor={colors.accent}
        refreshing={catalog.pending && catalog.data !== null} onRefresh={() => {
          void catalog.refresh(); void categoryList.refresh(); void popular.refresh();
        }} /> : undefined}>
      <Animated.View style={[s.page, screen === 'home' && s.homePage, transition.style]}>
        {screen === 'home' && <CustomerHome popular={popular} onProduct={selectProduct} showcasePositions={showcasePositions.current} />}
        {screen === 'catalog' && <Catalog catalog={catalog} categoryList={categoryList} popular={popular} category={category} selectCategory={selectCategory}
          selected={selected} selectProduct={selectProduct} search={search} setSearch={setSearch} onBack={close} />}
        {screen === 'dine' && <DineIn api={session.api} token={token} fallback={photos.menu} categories={categoryList} scrollToTop={scrollTo} getScrollY={getScrollY}
          onMenu={openMenu} onTakeaway={allowed('CUSTOMER_TAKEAWAY') ? () => go('takeaway') : undefined} />}
        {screen === 'booking' && (allowed('CUSTOMER_BOOKING')
          ? <CustomerBooking api={session.api} profile={profile} token={token} fallback={photos.menu} categories={categoryList}
            requestLogin={openAuth} scrollToTop={scrollTo} />
          : <Notice>Tài khoản của bạn chưa được cấp quyền đặt bàn.</Notice>)}
        {screen === 'takeaway' && (allowed('CUSTOMER_TAKEAWAY')
          ? <TakeawayOrdering key={profile?.id ?? 'guest'} api={session.api} profile={profile} token={token} fallback={photos.menu}
            categories={categoryList} scrollToTop={scrollTo} getScrollY={getScrollY} onBack={() => go('dine', -1)} />
          : <Notice>Tài khoản của bạn chưa được cấp quyền gọi món mang về.</Notice>)}
        {screen === 'news' && <CustomerNews api={session.api} scrollToTop={scrollTo} getScrollY={getScrollY} />}
        {screen === 'history' && hasHistory && <OrderHistory api={session.api} profile={profile} onBack={close} scrollToTop={scrollTo} />}
        {screen === 'account' && (profile ? <>
          <Title>Tài khoản</Title>
          <Profile session={session} icon={logo} customer onOpenHistory={hasHistory ? () => go('history') : undefined}
            onSignOut={() => { close(); setAccountNotice('Bạn đã đăng xuất.'); }} />
        </> : <Button onPress={openAuth}>Đăng nhập</Button>)}
      </Animated.View>
    </ScrollView>
    {!!accountNotice && <View pointerEvents="none" accessibilityLiveRegion="polite" style={s.accountToast}>
      <Notice kind="success">{accountNotice}</Notice>
    </View>}
    </CatalogPhotoStage>
    {authOpen && !profile && <Sheet onClose={() => setAuthOpen(false)}>
      {session.restoring ? <Loading /> : <Login title="Đăng nhập" session={session} allowRegister mark={logo}
        onSignedIn={() => { setAuthOpen(false); setAccountNotice('Chào mừng bạn đã quay trở lại.'); }} />}
    </Sheet>}
  </CustomerFrame>;
}

export default function App() {
  return <CustomerMotion><CustomerAppearance><CustomerApp /></CustomerAppearance></CustomerMotion>;
}

const s = StyleSheet.create({
  scroll: { flex: 1 },
  accountToast: { position: 'absolute', top: 9, left: 16, right: 16, zIndex: 8, alignItems: 'center' },
  scrollInner: { alignItems: 'center', paddingHorizontal: 15, paddingTop: 12, paddingBottom: 28 },
  homeScrollInner: { paddingHorizontal: 0, paddingTop: 0 },
  page: { width: '100%', maxWidth: 680, gap: 18 },
  homePage: { gap: 22 },
  group: { gap: 11 },
  detail: { backgroundColor: '#3b281e', overflow: 'hidden', borderRadius: 28, padding: 19, gap: 17 },
  detailToolbar: { marginBottom: -11 },
  detailPhoto: { width: '81%', maxWidth: 294, aspectRatio: 1, alignSelf: 'center',
    borderWidth: 1, borderColor: '#dfbe86', marginTop: 5 },
  detailCopy: { alignItems: 'center', gap: 8 },
  detailTitle: { textAlign: 'center', color: '#fff7e9' },
  detailPrice: { color: '#f5d59d', fontSize: 22, fontWeight: '800' },
  description: { fontSize: 14, lineHeight: 21, color: colors.muted },
  detailDescription: { color: '#f1dfc9', textAlign: 'center' },
  line: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' },
  categoryHero: { minHeight: 136, borderRadius: 22, backgroundColor: '#efdfc6', padding: 15, flexDirection: 'row',
    alignItems: 'center', gap: 9 },
  categoryCopy: { flex: 1, gap: 5 },
  categoryPortrait: { width: '29%', maxWidth: 134, aspectRatio: 1, borderRadius: 999 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  full: { flexBasis: '100%' },
  wide: { flexBasis: '51%', flexGrow: 1 },
  narrow: { flexBasis: '43%', flexGrow: 1 },
  cover: { minHeight: 158, overflow: 'hidden', borderRadius: 24, flexDirection: 'row',
    backgroundColor: '#eee0ca', borderWidth: 1, borderColor: colors.border },
  coverCopy: { flex: 1.1, justifyContent: 'center', padding: 13, gap: 8 },
  coverPhoto: { flex: 1, minWidth: 0, alignSelf: 'stretch', height: undefined },
  railSection: { gap: 9 },
  rail: { gap: 9, paddingRight: 2 },
  railCard: { width: 168, minHeight: 150, borderRadius: 20, padding: 12, gap: 8,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  railDark: { backgroundColor: '#432e21', borderColor: '#78573d' },
  railPhoto: { width: 71, height: 71, alignSelf: 'flex-end', backgroundColor: colors.tint },
  railCopy: { flex: 1, justifyContent: 'flex-end', gap: 3 },
  railDarkText: { color: '#fff7e9' },
  railGold: { color: '#f5d49b' },
  productRow: { minHeight: 67, flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 5 },
  productCopy: { flexShrink: 1, gap: 2 },
  productName: { fontFamily: serif, fontSize: 17, color: colors.ink },
  thumbnail: { width: 55, height: 55, borderRadius: 28, backgroundColor: colors.tint },
  leader: { flex: 1, minWidth: 5, borderBottomWidth: 1, borderStyle: 'dotted', borderColor: '#b99a75' },
  price: { fontSize: 14, fontWeight: '800', color: colors.accent },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
});

