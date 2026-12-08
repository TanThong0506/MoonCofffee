import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Image, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { bookingTime, itemStatuses, money, rows, useAction, useResource } from './data.js';
import { isPaid, isPositiveWhole, orderId, paypalUrl } from './orders.js';
import { ActionNotice, BackButton, Body, Button, Card, Choice, colors, CustomerDockSlot, Field, Heading, Label, LoadState, Notice, Row, Scene, Sheet, Tabs } from './ui.jsx';

const isUnavailable = (item) => item.isAvailable === false || item.availableQuantity === 0;
const matchingText = (value) => String(value ?? '').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd');

export function CoffeeImage({ uri, fallback, style }) {
  const [broken, setBroken] = useState(null);
  if ((!uri || broken === uri) && !fallback) return <View style={[styles.placeholder, style]} />;
  return <Image source={uri && broken !== uri ? { uri } : fallback} resizeMode="cover"
    style={style} onError={() => setBroken(uri)} />;
}

export function useMenu(api) {
  const load = useCallback((signal) => api('/public/products?includeCombos=true', { signal }), [api]);
  const loadCategories = useCallback((signal) => api('/public/products/categories', { signal }), [api]);
  const products = useResource(load);
  const categories = useResource(loadCategories);
  return { ...products, categories };
}

function optionsFor(item) {
  return item.isCombo ? [{ sizeName: 'Combo', price: item.price }]
    : item.sizes?.length ? item.sizes : [{ sizeName: 'Tiêu chuẩn', price: item.price }];
}

function viewBounds(view) {
  return new Promise((resolve) => {
    if (!view) { resolve(null); return; }
    const timeout = setTimeout(() => resolve(null), 100);
    view.measureInWindow((x, y, width, height) => {
      clearTimeout(timeout);
      resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
    });
  });
}

function CartItemFlight({ source, target, uri, fallback, onComplete }) {
  const layer = useRef(null);
  const finish = useRef(onComplete);
  finish.current = onComplete;
  const progress = useRef(new Animated.Value(0)).current;
  const [path, setPath] = useState(null);
  useEffect(() => {
    let active = true;
    let animation;
    const frame = requestAnimationFrame(async () => {
      const [origin, cart] = await Promise.all([viewBounds(layer.current), viewBounds(target.current)]);
      if (!active) return;
      if (!origin || !cart) { finish.current(); return; }
      const startX = source.x + source.width / 2;
      const startY = source.y;
      setPath({ x: startX - origin.x - 33, y: startY - origin.y - 33,
        dx: cart.x + cart.width / 2 - startX, dy: cart.y + cart.height / 2 - startY });
      animation = Animated.timing(progress, { toValue: 1, duration: 520, easing: Easing.inOut(Easing.cubic), useNativeDriver: Platform.OS !== 'web' });
      animation.start(({ finished }) => { if (active && finished) finish.current(); });
    });
    return () => { active = false; cancelAnimationFrame(frame); animation?.stop(); };
  }, [progress, source, target]);
  return <View ref={layer} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill}>
    {path && <Animated.View testID="cart-item-flight" accessible={false} style={[styles.flyingItem, {
      left: path.x, top: path.y,
      opacity: progress.interpolate({ inputRange: [0, 0.84, 1], outputRange: [1, 1, 0] }),
      transform: [
        { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, path.dx] }) },
        { translateY: progress.interpolate({ inputRange: [0, 0.42, 1], outputRange: [0, path.dy * 0.42 - 52, path.dy] }) },
        { scale: progress.interpolate({ inputRange: [0, 0.25, 1], outputRange: [1, 1.13, 0.27] }) },
      ],
    }]}>
      <CoffeeImage uri={uri} fallback={fallback} style={styles.flyingItemImage} />
    </Animated.View>}
  </View>;
}

export function ProductOptions({ item, onAdd, onClose, customer = false, fallback, alreadyInCart = 0, cartTarget }) {
  const configuredSizes = optionsFor(item);
  const availableSizes = configuredSizes.filter((entry) => entry.isAvailable !== false);
  const sizes = availableSizes.length ? availableSizes : configuredSizes;
  const [size, setSize] = useState(sizes[0].sizeName);
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');
  const [toppings, setToppings] = useState([]);
  const [flightSource, setFlightSource] = useState(null);
  const sourceRef = useRef(null);
  const adding = useRef(false);
  const selected = sizes.find((entry) => entry.sizeName === size) ?? sizes[0];
  const validQuantity = isPositiveWhole(quantity) && Number(quantity) <= 99;
  const invalidToppings = toppings.some((row) => !isPositiveWhole(row.quantity) || Number(row.quantity) > 20);
  const remaining = item.availableQuantity == null ? null : Math.max(0, Number(item.availableQuantity) - alreadyInCart);
  const tooMany = remaining !== null && Number(quantity) > remaining;
  const quantityError = !validQuantity ? 'Nhập số lượng món từ 1 đến 99.'
    : tooMany ? (remaining > 0 ? 'Chỉ có thể thêm ' + remaining + ' món.' : 'Giỏ đã có đủ số lượng món hiện có.') : null;
  const total = (Number(selected.price ?? item.price ?? 0) +
    toppings.reduce((sum, topping) => sum + topping.price * topping.quantity, 0)) * (validQuantity ? Number(quantity) : 0);
  const toggleTopping = (entry) => setToppings((current) => current.some((row) => row.toppingId === entry.id)
    ? current.filter((row) => row.toppingId !== entry.id)
    : [...current, { toppingId: entry.id, name: entry.name, quantity: 1, price: Number(entry.price) || 0 }]);
  const add = async () => {
    if (adding.current) return;
    adding.current = true;
    const entry = {
      productId: item.isCombo ? null : item.id, comboId: item.isCombo ? item.id : null,
      quantity: Number(quantity), sizeName: selected.sizeName, name: item.name,
      note: note.trim(), toppings: toppings.map((row) => ({ ...row, quantity: Number(row.quantity) })),
      total,
    };
    const reduce = !cartTarget || await AccessibilityInfo.isReduceMotionEnabled().catch(() => true);
    const source = reduce ? null : await viewBounds(sourceRef.current);
    onAdd(entry);
    if (source) setFlightSource(source);
    else onClose();
  };
  const addButton = <Button disabled={!validQuantity || tooMany || !availableSizes.length || isUnavailable(item) || invalidToppings}
    onPress={add}>Thêm vào đơn · {money(total)}</Button>;
  return <Sheet title={item.name} onClose={onClose} centered={Platform.OS !== 'web'}
    footer={customer && <View ref={sourceRef} collapsable={false}>{addButton}</View>}
    overlay={flightSource && <CartItemFlight source={flightSource} target={cartTarget}
      uri={item.imageUrl} fallback={fallback} onComplete={onClose} />}>
    <View style={styles.orderSheetContent}>
    {customer ? <Scene variant="product"><View style={styles.optionIntro}>
      <CoffeeImage uri={item.imageUrl} fallback={fallback} style={styles.optionPhoto} />
      <View style={styles.productCopy}>
        <Heading>{money(item.price)}</Heading>
      </View>
    </View></Scene> : null}
    {item.comboItems?.length > 0 && <Card>{item.comboItems.map((entry, index) =>
      <Body key={entry.id ?? index}>{entry.quantity} × {entry.productName}</Body>)}</Card>}
    {sizes.length > 1 && <><Label>Kích cỡ</Label>
      <Tabs tabs={sizes.map((entry) => ({ id: entry.sizeName, label: entry.sizeName + ' · ' + money(entry.price) }))}
        active={size} onSelect={setSize} /></>}
    {!item.isCombo && item.toppings?.length > 0 && <>
      <Label>Topping</Label>
      {item.toppings.map((entry) => {
        const picked = toppings.find((row) => row.toppingId === entry.id);
        return <View key={entry.id} style={styles.toppingRow}>
          <Choice selected={Boolean(picked)} disabled={isUnavailable(entry)} onPress={() => toggleTopping(entry)}>
            {entry.name} · {isUnavailable(entry) ? 'Hết' : '+' + money(entry.price)}
          </Choice>
          {picked && <Field text="Số phần" keyboardType="number-pad" maxLength={2}
            error={customer && (!isPositiveWhole(picked.quantity) || Number(picked.quantity) > 20) ? 'Nhập từ 1 đến 20 phần.' : null}
            value={String(picked.quantity)} onChangeText={(text) => setToppings((current) =>
              current.map((row) => row.toppingId === entry.id && /^\d{0,2}$/.test(text) ? { ...row, quantity: text } : row))} />}
        </View>;
      })}
    </>}
    <Field text="Số lượng" keyboardType="number-pad" maxLength={2} value={quantity} error={customer ? quantityError : null}
      onChangeText={(text) => { if (/^\d*$/.test(text)) setQuantity(text); }} />
    <Field text="Ghi chú pha chế" value={note} onChangeText={setNote} maxLength={255} placeholder="Ví dụ ít đá" />
    {!availableSizes.length && <Notice>Món này hiện chưa có kích cỡ đang bán.</Notice>}
    {!customer && !validQuantity && <Notice>Nhập số lượng món từ 1 đến 99.</Notice>}
    {!customer && invalidToppings && <Notice>Nhập từ 1 đến 20 phần cho mỗi loại topping đã chọn.</Notice>}
    {!customer && tooMany && <Notice>Chỉ còn {item.availableQuantity} món khả dụng.</Notice>}
    {!customer && addButton}
    </View>
  </Sheet>;
}

function ProductList({ menu, onSelect, fallback, customer }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState(null);
  const categoryTransition = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    categoryTransition.stopAnimation();
    categoryTransition.setValue(0);
    const animation = Animated.timing(categoryTransition, {
      toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [category, categoryTransition]);
  const products = rows(menu.data);
  const categories = new Map();
  for (const entry of rows(menu.categories?.data)) {
    if (entry?.id != null) categories.set(String(entry.id), { ...entry });
  }
  const combo = products.find((item) => item.isCombo);
  if (combo) categories.set('combos', { name: customer ? 'Combo ưu đãi' : 'Combo', imageUrl: combo.imageUrl });
  for (const item of products) for (const entry of item.categories ?? []) {
    const key = String(entry.id);
    const existing = categories.get(key);
    const categoryImage = existing?.imageUrl || existing?.categoryImageUrl || existing?.image
      || entry.imageUrl || entry.categoryImageUrl || entry.image || item.imageUrl;
    categories.set(key, { ...entry, ...existing, imageUrl: categoryImage });
  }
  const categoryEntries = [...categories];
  const current = categories.get(category);
  const otherCategories = category ? categoryEntries.filter(([id]) => id !== category) : [];
  const CategoryGrid = customer ? Scene : View;
  const visible = products.filter((item) => (category === 'combos' ? item.isCombo
    : !category || item.categories?.some((entry) => String(entry.id) === category)) &&
    matchingText(item.name).includes(matchingText(search.trim())));
  const productRows = Array.from({ length: Math.ceil(visible.length / 2) }, (_, index) => visible.slice(index * 2, index * 2 + 2));
  return <>
    <View style={styles.orderPageContent}>
    <Field text="Tìm món hoặc combo" placeholder="Ví dụ cà phê dừa" value={search} onChangeText={setSearch} />
    <LoadState resource={menu} empty="Thực đơn chưa có món." />
    <Animated.View style={{ opacity: categoryTransition,
      transform: [{ translateY: categoryTransition.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
    {!category && !search.trim() && categories.size > 0 ? (
      customer ? (
      <CategoryGrid key="categories"><View style={styles.categories}>{[...categories].map(([id, entry]) => {
        return <Pressable key={id} accessibilityRole="button" onPress={() => setCategory(id)}
          style={({ pressed }) => [styles.category, customer && styles.customerCategory, pressed && styles.dim]}>
          <CoffeeImage uri={entry.imageUrl} fallback={fallback} style={customer ? styles.customerCategoryImage : styles.categoryImage} />
          {customer ? <View style={styles.categoryOverlay}>
            <Text style={styles.customerCategoryName}>{entry.name}</Text>
            {!!entry.description && <Text numberOfLines={2} style={styles.categoryDescription}>{entry.description}</Text>}
          </View> : <Text style={styles.categoryName}>{entry.name}</Text>}
        </Pressable>;
      })}</View></CategoryGrid>
      ) : <View style={styles.staffCategoryMasonry}>{[0, 1].map((column) => <View key={column} style={styles.staffCategoryColumn}>
        {categoryEntries.filter((_, index) => index % 2 === column).map(([id, entry], index) => <StaffCategoryTile
          key={id} id={id} entry={entry} fallback={fallback} index={index + column}
          onPress={() => setCategory(id)} />)}
      </View>)}</View>
    ) : <>
      {!!category && <Row><BackButton label="Danh mục" onPress={() => { setCategory(null); setSearch(''); }} />
        {!customer && <Heading>{current?.name}</Heading>}</Row>}
      {customer ? <Scene key={category ?? 'search'}>
        {current && <View style={styles.activeCategory}>
          <View style={styles.productCopy}>
            <Text style={styles.categoryHeading}>{current.name}</Text>
            {!!current.description && <Body>{current.description}</Body>}
          </View>
          <CoffeeImage uri={current.imageUrl} fallback={fallback} style={styles.activeCategoryImage} />
        </View>}
        {visible.map((item) => {
        const unavailable = isUnavailable(item);
        return <Pressable key={(item.isCombo ? 'c-' : 'p-') + item.id} accessibilityRole="button"
          accessibilityState={{ disabled: unavailable }} disabled={unavailable} onPress={() => onSelect(item)}
          style={({ pressed }) => [styles.customerProduct, pressed && styles.customerProductPressed, unavailable && styles.dim]}>
          <CoffeeImage uri={item.imageUrl} fallback={fallback} style={styles.thumbnail} />
          <Text style={styles.customerProductName}>{item.name}</Text>
          <View style={styles.priceLeader} />
          <Text style={styles.customerPrice}>{unavailable ? (item.isCombo ? 'Không khả dụng' : 'Hết nguyên liệu') : money(item.price)}</Text>
        </Pressable>;
      })}</Scene> : <>
        <View style={styles.staffProductGrid}>{productRows.flatMap((row) => row.map((item) => <StaffProductTile
          key={(item.isCombo ? 'c-' : 'p-') + item.id} item={item} fallback={fallback} onPress={() => onSelect(item)} />))}</View>
        {!!otherCategories.length && <View style={styles.staffRelatedSection}>
          <Text style={styles.staffRelatedTitle}>Có thể bạn thích</Text>
          <View style={styles.staffCategoryMasonry}>{[0, 1].map((column) => <View key={column} style={styles.staffCategoryColumn}>
            {otherCategories.filter((_, index) => index % 2 === column).map(([id, entry], index) => <StaffCategoryTile
              key={id} entry={entry} fallback={fallback} index={index + column}
              onPress={() => { setSearch(''); setCategory(id); }} />)}
          </View>)}</View>
        </View>}
      </>}
      {!visible.length && menu.data && <Body>Chưa tìm thấy món phù hợp.</Body>}
    </>}
    </Animated.View>
    </View>
  </>;
}

function StaffCategoryTile({ entry, fallback, index, onPress }) {
  const entrance = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    entrance.setValue(0);
    const animation = Animated.spring(entrance, { toValue: 1, delay: index * 45, speed: 17, bounciness: 3,
      useNativeDriver: Platform.OS !== 'web' });
    animation.start();
    return () => animation.stop();
  }, [entrance, index]);
  return <Animated.View style={{ opacity: entrance,
    transform: [{ translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [13, 0] }) }] }}>
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [styles.staffCategoryTile, index % 2 ? styles.staffCategoryTall : styles.staffCategoryShort, pressed && styles.dim]}>
      <CoffeeImage uri={entry.imageUrl || entry.categoryImageUrl || entry.image} fallback={fallback} style={styles.staffCategoryPhoto} />
      <View style={styles.staffCategoryShade} />
      <View style={styles.staffCategoryCopy}>
        <Text numberOfLines={2} style={styles.staffCategoryTitle}>{entry.name}</Text>
        {!!entry.description && <Text numberOfLines={2} style={styles.staffCategoryDescription}>{entry.description}</Text>}
      </View>
    </Pressable>
  </Animated.View>;
}

function StaffProductTile({ item, fallback, onPress }) {
  const unavailable = isUnavailable(item);
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: unavailable }} disabled={unavailable}
    onPress={onPress} style={({ pressed }) => [styles.staffProductTile, unavailable && styles.dim, pressed && styles.dim]}>
    <CoffeeImage uri={item.imageUrl} fallback={fallback} style={styles.staffProductPhoto} />
    <View style={styles.staffProductCopy}>
      {item.isCombo && <Text style={styles.staffComboTag}>COMBO</Text>}
      <Text numberOfLines={2} style={styles.staffProductName}>{item.name}</Text>
      <Text style={styles.staffProductPrice}>{unavailable ? (item.isCombo ? 'Không khả dụng' : 'Hết nguyên liệu') : money(item.price)}</Text>
    </View>
  </Pressable>;
}

export function OrderComposer({
  menu, draft, onChange, fallback, customer = false, cartAction, cartError, cartPending = false,
  renderMenu, cartStatus, onViewOrders, dockAccessory, menuVisible = true, onCartDockChange,
}) {
  const [selected, setSelected] = useState(null);
  const [showDraft, setShowDraft] = useState(false);
  const [cartTab, setCartTab] = useState('draft');
  const cartTarget = useRef(null);
  const cartScale = useRef(new Animated.Value(1)).current;
  const units = draft.reduce((sum, line) => sum + line.quantity, 0);
  const lastUnits = useRef(units);
  useEffect(() => {
    if (selected) return;
    const added = units > lastUnits.current;
    lastUnits.current = units;
    if (!customer || !added) return;
    let active = true;
    let pulse;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!active || reduce) return;
      cartScale.setValue(1.14);
      pulse = Animated.spring(cartScale, { toValue: 1, speed: 19, bounciness: 6, useNativeDriver: Platform.OS !== 'web' });
      pulse.start();
    }).catch(() => {});
    return () => { active = false; pulse?.stop(); cartScale.setValue(1); };
  }, [cartScale, customer, selected, units]);
  const total = draft.reduce((value, line) => value + line.total, 0);
  const lines = () => draft.map((item, index) => <Card key={index}>
    <Row><Heading>{item.quantity} × {item.name}</Heading><Label>{money(item.total)}</Label></Row>
    {!!(item.sizeName || item.note) && <Body>{item.sizeName}{item.note ? ' · ' + item.note : ''}</Body>}
    {item.toppings.length > 0 && <Label>{item.toppings.map((row) => row.quantity + ' × ' + row.name).join(' · ')}</Label>}
    <Button secondary disabled={cartPending} onPress={() => onChange(draft.filter((_, lineIndex) => lineIndex !== index))}>Bỏ món</Button>
  </Card>);
  const toggleCart = useCallback(() => {
    if (!showDraft) setCartTab(units || !cartStatus ? 'draft' : 'sent');
    setShowDraft((open) => !open);
  }, [cartStatus, showDraft, units]);
  const canSeeSent = Boolean(cartStatus);
  const cartButton = useMemo(() => <Pressable ref={cartTarget} accessibilityRole="button" accessibilityState={{ expanded: showDraft }}
    accessibilityLabel={units ? 'Giỏ món, ' + units + ' món, ' + money(total)
      : canSeeSent ? 'Xem món đã gửi quán' : 'Giỏ món trống'} onPress={toggleCart}
    style={({ pressed }) => [dockAccessory || onCartDockChange ? styles.cartIconButton : [styles.cart, customer && styles.customerCart], pressed && styles.dim]}>
    {dockAccessory || onCartDockChange ? <>
      <View accessible={false} style={styles.basket}>
        <View style={styles.basketHandle} />
        <View style={styles.basketBody}>
          <View style={styles.basketSlot} /><View style={styles.basketSlot} />
        </View>
      </View>
      {units > 0 && <Text style={styles.cartBadge}>{units > 99 ? '99+' : units}</Text>}
    </> : <>
      <View style={styles.cartCopy}>
        <Text style={styles.cartLabel}>{units > 0 || !canSeeSent ? 'Giỏ món' : 'Món đã gửi quán'}</Text>
        {units > 0 && <Text style={styles.cartCount}>{units} món</Text>}
      </View>
      <Text style={styles.cartLabel}>{units > 0 ? money(total) : canSeeSent ? 'Xem đơn' : '0 món'} ›</Text>
    </>}
  </Pressable>, [canSeeSent, customer, dockAccessory, onCartDockChange, showDraft, toggleCart, total, units]);
  const cartCount = selected && customer ? draft.filter((line) => selected.isCombo ? line.comboId === selected.id : line.productId === selected.id)
    .reduce((sum, line) => sum + line.quantity, 0) : 0;
  useEffect(() => { if (!units) setShowDraft(false); }, [units]);
  const showCart = units > 0 || (customer && (canSeeSent || Boolean(dockAccessory))) || Boolean(onCartDockChange && menuVisible);
  useEffect(() => {
    if (onCartDockChange) onCartDockChange(showCart ? cartButton : null);
  }, [cartButton, onCartDockChange, showCart]);
  useEffect(() => () => onCartDockChange?.(null), [onCartDockChange]);
  return <>
    {showCart && (customer ? <CustomerDockSlot>
      <View style={[styles.cartDock, dockAccessory && styles.cartDockIcons]}>
        {dockAccessory}
        <Animated.View style={[!dockAccessory && styles.cartControl, { transform: [{ scale: cartScale }] }]}>{cartButton}</Animated.View>
      </View>
    </CustomerDockSlot> : onCartDockChange ? null : cartButton)}
    {showDraft && showCart && (customer || onCartDockChange ? <Sheet title={units ? `Giỏ món · ${units} món` : 'Giỏ món'} onClose={toggleCart} centered={Platform.OS !== 'web'}
      toolbar={customer && cartStatus && <Tabs stretch tabs={[{ id: 'draft', label: 'Trong giỏ' }, { id: 'sent', label: 'Đã gửi quán' }]}
        active={cartTab} onSelect={setCartTab} />}
      footer={(!customer || cartTab === 'draft') && units > 0 ? <>
        <Row><Heading>Tạm tính</Heading><Label>{money(total)}</Label></Row>{cartAction}
      </> : undefined}>
      <View style={styles.orderSheetContent}>
      {cartTab === 'sent' && cartStatus ? <Scene>
        {cartStatus}
        {onViewOrders && <Button secondary onPress={() => { setShowDraft(false); onViewOrders(); }}>
          Xem đơn và thanh toán
        </Button>}
      </Scene> : <>
        {units ? lines() : <Body>Giỏ chưa có món. Chọn món trong thực đơn để gọi thêm.</Body>}
        <Notice>{cartError}</Notice>
      </>}
      </View>
    </Sheet> : <Scene>{lines()}</Scene>)}
    {!customer && !onCartDockChange && cartAction}
    {menuVisible && (renderMenu ? renderMenu({ menu, onSelect: setSelected })
      : <ProductList menu={menu} fallback={fallback} onSelect={setSelected} customer={customer} />)}
    {menuVisible && selected && <ProductOptions item={selected} customer={customer} fallback={fallback} alreadyInCart={cartCount}
      cartTarget={customer ? cartTarget : undefined} onClose={() => setSelected(null)}
      onAdd={(entry) => onChange([...draft, entry])} />}
  </>;
}

export function OrderSummary({ order, children, initiallyOpen = false }) {
  const [open, setOpen] = useState(initiallyOpen);
  const items = order.items ?? order.orderItems ?? [];
  return <Card>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={styles.summary}>
      <Row><Heading>{isPaid(order) ? 'Hóa đơn' : 'Đơn'} #{orderId(order)}</Heading>
        <Label>{money(order.finalAmount ?? order.totalAmount ?? order.amount)}</Label></Row>
      <Body>{isPaid(order) ? 'Đã thanh toán' : 'Chưa thanh toán'}
        {order.paymentMethod ? ' · ' + (order.paymentMethod === 'CASH' ? 'Tiền mặt' : order.paymentMethod === 'PAYPAL' ? 'PayPal' : order.paymentMethod) : ''}
        {order.tableName ? ' · ' + order.tableName : ''}</Body>
      {!!order.areaName && <Label>{order.areaName}</Label>}
      {(order.paidAt || order.orderTime) && <Label>{bookingTime(order.paidAt || order.orderTime)}</Label>}
      <Label>{open ? 'Thu gọn' : 'Xem chi tiết'}</Label>
    </Pressable>
    {open && <Scene>
      {items.map((item, index) => <View key={item.itemId ?? item.id ?? index} style={styles.line}>
        <Label>{item.quantity} × {item.productName ?? item.name}</Label>
        <Body>{[item.sizeName, itemStatuses[item.status], item.note].filter(Boolean).join(' · ')}</Body>
        {item.toppings?.length > 0 && <Body>{item.toppings.map((row) => row.quantity + ' × ' + (row.toppingName ?? row.name)).join(' · ')}</Body>}
      </View>)}
      {order.voucherCode && <Label>Voucher {order.voucherCode}{order.discountAmount ? ' · −' + money(order.discountAmount) : ''}</Label>}
      {children}
    </Scene>}
  </Card>;
}

export function PayPalPanel({
  payment, onCheck, onClose, onCancel, onPaid, label, onPrint, cancelOnClose = false, checkoutOnDevice = false, autoCheck = true,
}) {
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState(false);
  const [showQr, setShowQr] = useState(!checkoutOnDevice);
  const [checkoutStarted, setCheckoutStarted] = useState(false);
  const action = useAction();
  const approve = paypalUrl(payment.approveUrl);
  const image = payment.qrCodeBase64 && (payment.qrCodeBase64.startsWith('data:image/')
    ? payment.qrCodeBase64 : 'data:image/png;base64,' + payment.qrCodeBase64);
  const check = () => action.run(onCheck, '', (result) => {
    if (isPaid(result) || result?.paid === true) onPaid?.(result);
    else if (result?.failed === true || result?.paymentStatus === 'FAILED') {
      setFailed(true);
      setNote('PayPal đã từ chối hoặc giao dịch đã hủy. Vui lòng mở lại thanh toán từ đơn.');
    } else setNote('PayPal chưa xác nhận thanh toán. Nếu vừa duyệt trong PayPal, bạn có thể kiểm tra lại.');
  });
  const latestCheck = useRef(check);
  latestCheck.current = check;
  const cancel = () => action.run(async () => {
    try {
      await onCancel();
    } catch (error) {
      const result = await onCheck().catch(() => null);
      if (isPaid(result) || result?.paid === true) return result;
      throw error;
    }
    return null;
  }, '', (result) => { if (result) onPaid?.(result); else onClose(); });
  const close = () => {
    if (action.pending) return;
    if (cancelOnClose && onCancel) void cancel();
    else onClose();
  };
  useEffect(() => {
    let left = false;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') left = true;
      if (state === 'active' && left) {
        left = false;
        void latestCheck.current();
      }
    });
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (!autoCheck || !checkoutStarted || failed) return undefined;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void latestCheck.current();
    }, 4000);
    return () => clearInterval(timer);
  }, [autoCheck, checkoutStarted, failed]);
  const openPayPal = approve && !failed && <Button disabled={action.pending}
    onPress={() => action.run(async () => { setCheckoutStarted(true); await Linking.openURL(approve); })}>Mở PayPal</Button>;
  const checkPayPal = <Button secondary disabled={action.pending || failed} onPress={check}>Kiểm tra thanh toán</Button>;
  return <Sheet title={label ?? 'Thanh toán PayPal'} onClose={close}
    footer={checkoutOnDevice && <>{openPayPal}{checkPayPal}</>}>
    <ActionNotice action={action} />
    {checkoutOnDevice && payment.vndAmount != null && <Heading>{money(payment.vndAmount)}</Heading>}
    <Body>{note || 'Sau khi thanh toán trong PayPal, quay lại đây để xem kết quả.'}</Body>
    {!checkoutOnDevice && openPayPal}
    {!approve && <Notice>Đường dẫn PayPal không hợp lệ. Vui lòng mở lại thanh toán từ đơn.</Notice>}
    {image && !failed && showQr && <Image source={{ uri: image }} style={styles.qr} accessibilityLabel="Mã QR PayPal" />}
    {checkoutOnDevice && image && !failed && <Button secondary onPress={() => setShowQr((visible) => !visible)}>
      {showQr ? 'Ẩn mã QR' : 'Quét mã bằng máy khác'}
    </Button>}
    {!checkoutOnDevice && checkPayPal}
    {onPrint && <Button secondary disabled={action.pending} onPress={() => action.run(onPrint)}>In đơn kèm QR</Button>}
    {onCancel && !failed && <Button secondary disabled={action.pending} onPress={cancel}>Hủy giao dịch PayPal</Button>}
  </Sheet>;
}

const styles = StyleSheet.create({
  flyingItem: { position: 'absolute', width: 66, height: 66, borderRadius: 33, borderWidth: 2,
    borderColor: colors.gold, backgroundColor: colors.tint, elevation: 5 },
  flyingItemImage: { width: '100%', height: '100%', borderRadius: 31 },
  placeholder: { backgroundColor: colors.tint },
  toppingRow: { gap: 6 },
  dim: { opacity: .55 },
  categories: { gap: 10, flexDirection: 'row', flexWrap: 'wrap' },
  staffCategoryMasonry: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  staffCategoryColumn: { flex: 1, gap: 9 },
  staffCategoryTile: { height: 148, borderRadius: 17, overflow: 'hidden', justifyContent: 'flex-end',
    backgroundColor: '#493021', borderWidth: 1, borderColor: '#d9bd96' },
  staffCategoryShort: { height: 148 },
  staffCategoryTall: { height: 184 },
  staffCategoryPhoto: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  staffCategoryShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(38, 23, 15, 0.35)' },
  staffCategoryCopy: { gap: 3, paddingHorizontal: 10, paddingVertical: 9, backgroundColor: 'rgba(47, 30, 21, 0.78)' },
  staffCategoryTitle: { color: '#fff8ee', fontFamily: Platform.select({ ios: 'Georgia', default: 'serif' }), fontSize: 17, lineHeight: 21, fontWeight: '700' },
  staffCategoryDescription: { color: '#f0ddc4', fontSize: 10, lineHeight: 14 },
  staffProductGrid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: 9 },
  orderPageContent: { width: '100%', maxWidth: 620, alignSelf: 'center', gap: 12 },
  orderSheetContent: { width: '100%', maxWidth: 500, alignSelf: 'center', gap: 12 },
  staffRelatedSection: { gap: 9, paddingTop: 18 },
  staffRelatedTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  staffProductTile: { flexBasis: '47%', flexGrow: 1, minWidth: 0, minHeight: 144,
    alignItems: 'center', justifyContent: 'center', gap: 7, padding: 10,
    borderRadius: 16, borderWidth: 1, borderColor: '#e4d4bf', backgroundColor: '#fffaf3' },
  staffProductPhoto: { width: 58, height: 58, borderRadius: 29, borderWidth: 1, borderColor: '#ead7bd' },
  staffProductCopy: { width: '100%', minWidth: 0, alignItems: 'center', gap: 3 },
  staffProductName: { color: colors.ink, fontSize: 13, lineHeight: 17, fontWeight: '750', textAlign: 'center' },
  staffProductPrice: { color: colors.accent, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  staffComboTag: { overflow: 'hidden', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2,
    backgroundColor: '#eee0f8', color: '#7445a2', fontSize: 9, fontWeight: '900' },
  category: { flexBasis: '46%', flexGrow: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.ink },
  categoryImage: { width: '100%', height: 100, opacity: .8 },
  categoryName: { color: colors.surface, fontSize: 16, fontWeight: '800', padding: 11 },
  customerCategory: { minHeight: 154, justifyContent: 'flex-end' },
  customerCategoryImage: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  categoryOverlay: { padding: 12, gap: 4, backgroundColor: 'rgba(49, 34, 25, 0.76)' },
  customerCategoryName: { color: colors.surface, fontFamily: Platform.select({ ios: 'Georgia', default: 'serif' }), fontSize: 20 },
  categoryDescription: { color: '#f2dfc7', fontSize: 12, lineHeight: 16 },
  activeCategory: { padding: 13, gap: 10, flexDirection: 'row', alignItems: 'center', borderRadius: 20, backgroundColor: colors.tint },
  activeCategoryImage: { width: 76, height: 76, borderRadius: 38 },
  categoryHeading: { color: colors.ink, fontFamily: Platform.select({ ios: 'Georgia', default: 'serif' }), fontSize: 26, lineHeight: 31 },
  customerProduct: { minHeight: 80, flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8,
    paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: colors.border },
  customerProductPressed: { backgroundColor: colors.tint },
  customerProductName: { flexShrink: 1, maxWidth: '49%', fontSize: 15, fontWeight: '700', color: colors.ink },
  priceLeader: { flex: 1, minWidth: 7, borderBottomWidth: 1, borderColor: colors.muted, borderStyle: 'dotted' },
  customerPrice: { fontSize: 13, fontWeight: '800', color: colors.accent, textAlign: 'right', maxWidth: '32%' },
  product: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  productCopy: { flex: 1, gap: 3 },
  thumbnail: { width: 62, height: 62, borderRadius: 31 },
  cart: { minHeight: 48, backgroundColor: colors.ink, padding: 12, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  customerCart: { borderRadius: 24, paddingHorizontal: 16, alignItems: 'center' },
  cartDock: { paddingTop: 7, paddingBottom: 5, paddingHorizontal: 14, width: '100%', maxWidth: 680,
    alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8 },
  cartControl: { flex: 1, minWidth: 0 },
  cartCopy: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7, flexShrink: 1 },
  cartCount: { backgroundColor: '#eed3ae', color: colors.ink, paddingVertical: 2, paddingHorizontal: 6, borderRadius: 7,
    overflow: 'hidden', fontSize: 12, fontWeight: '700' },
  cartDockIcons: { justifyContent: 'flex-end' },
  cartIconButton: { width: 53, height: 53, borderRadius: 27, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.ink, borderWidth: 1, borderColor: '#e1bd85' },
  basket: { alignItems: 'center', width: 24, height: 25, justifyContent: 'flex-end' },
  basketHandle: { width: 13, height: 9, marginBottom: -1, borderWidth: 1.6, borderBottomWidth: 0,
    borderColor: '#efd3aa', borderTopLeftRadius: 7, borderTopRightRadius: 7 },
  basketBody: { width: 23, height: 16, flexDirection: 'row', gap: 4, alignItems: 'center',
    justifyContent: 'center', borderWidth: 1.6, borderColor: '#efd3aa', borderRadius: 4 },
  basketSlot: { height: 6, width: 1.3, borderRadius: 1, backgroundColor: '#efd3aa' },
  cartBadge: { position: 'absolute', top: -3, right: -3, minWidth: 20, height: 20, lineHeight: 20,
    borderRadius: 10, overflow: 'hidden', paddingHorizontal: 4, textAlign: 'center',
    backgroundColor: '#efd3aa', color: colors.ink, fontSize: 11, fontWeight: '800' },
  cartLabel: { color: colors.surface, fontWeight: '800' },
  optionIntro: { flexDirection: 'row', gap: 14, alignItems: 'center', backgroundColor: colors.tint, padding: 13, borderRadius: 20 },
  optionPhoto: { width: 74, height: 74, borderRadius: 37 },
  summary: { gap: 6 },
  line: { paddingVertical: 7, borderTopColor: colors.border, borderTopWidth: 1, gap: 3 },
  qr: { width: 200, height: 200, alignSelf: 'center', resizeMode: 'contain' },
});
