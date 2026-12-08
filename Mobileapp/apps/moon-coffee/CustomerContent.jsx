import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ActionNotice, Body, bookingTime, Button, Choice, CoffeeImage, colors, Field, ImageField, imageRequest, RichNewsContent,
  isPaid, itemId, itemStatuses, Label, LoadState, money, Notice, query, Row, rows, Scene, Sheet, Tabs, useAction, useResource,
} from '@moon-coffee/mobile-common';
import { BackLink, Hero, photos, RecordRow, Reveal, serif, Title, useCustomerTransition } from './CustomerPresentation';
import NewsPhoto, { newsPhotos } from './NewsPhoto';

const dateOf = (entry) => {
  const date = /^(\d{4})-(\d{2})-(\d{2})/.exec(entry.publishedAt ?? entry.createdAt ?? '');
  return date ? date.slice(1).reverse().join('/') : '';
};
const newsEntities = { amp: '&', nbsp: ' ', quot: '"', apos: "'", lt: '<', gt: '>' };

function newsText(value) {
  return String(value ?? '').replace(/&(#x[0-9a-f]+|#\d+|amp|nbsp|quot|apos|lt|gt);/gi, (original, entity) => {
    const name = entity.toLowerCase();
    if (name[0] !== '#') return newsEntities[name];
    const code = name.startsWith('#x') ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code > 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : original;
  }).trim();
}

function newsParagraphs(content) {
  return String(content ?? '').replace(/\r\n?/g, '\n')
    .replace(/<br\b[^>]*>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '• ')
    .replace(/<\/(?:p|div|li|h[1-6]|blockquote)\s*>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .split(/\n\s*\n/g).map(newsText).filter(Boolean);
}
const methodNames = { CASH: 'Tiền mặt', PAYPAL: 'PayPal', BANK_TRANSFER: 'Chuyển khoản', CARD: 'Thẻ' };
const reviewTabs = [{ id: 'ALL', label: 'Tất cả' }, { id: 'UNREVIEWED', label: 'Chưa đánh giá' }, { id: 'REVIEWED', label: 'Đã đánh giá' }];
const receiptTime = (order) => bookingTime(order.paymentTime ?? order.paidAt ?? order.startTime ?? order.orderTime);
const placeOf = (order) => order.orderType === 'TAKEAWAY' ? 'Mang về'
  : [order.areaName, order.tableLabel].filter(Boolean).join(' · ') || order.tableName || (order.orderType === 'BOOKING' ? 'Đặt bàn' : 'Tại bàn');

function NewsRow({ entry, onPress }) {
  const date = dateOf(entry);
  const summary = newsText(entry.summary);
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [styles.newsItem, pressed && styles.pressed]}>
    <NewsPhoto uri={newsPhotos(entry)[0]} frameStyle={styles.newsThumb} />
    <View style={styles.newsCopy}>
      {!!date && <Text style={styles.newsDate}>{date}</Text>}
      <Text style={styles.newsTitle} numberOfLines={3}>{newsText(entry.title)}</Text>
      {!!summary && <Text style={styles.summary} numberOfLines={2}>{summary}</Text>}
    </View>
  </Pressable>;
}

function NewsArticle({ post }) {
  const [cover, ...photos] = newsPhotos(post);
  const paragraphs = newsParagraphs(post.content);
  const summary = newsText(post.summary);
  const byline = [dateOf(post), post.authorName].filter(Boolean).join(' · ');
  return <Reveal style={styles.newsArticle}>
    <View style={styles.articleHeading}>
      {!!byline && <Text style={styles.newsDate}>{byline}</Text>}
      <Title style={styles.articleTitle}>{newsText(post.title)}</Title>
      {!!summary && summary !== paragraphs[0] && <Text style={styles.lede}>{summary}</Text>}
    </View>
    {cover && <NewsPhoto uri={cover} frameStyle={styles.articleCover} />}
    <RichNewsContent content={post.content} style={styles.article} />
    {!!photos.length && <View style={styles.articlePhotos}>
      {photos.map((url, index) => <NewsPhoto key={url + index} uri={url} frameStyle={styles.articlePhoto} />)}
    </View>}
  </Reveal>;
}

export function CustomerNews({ api, scrollToTop, getScrollY }) {
  const [id, setId] = useState(null);
  const listOffset = useRef(0);
  const nextOffset = useRef(null);
  const transition = useCustomerTransition();
  const list = useResource(useCallback((signal) => api('/public/news?page=0&size=10', { signal }), [api]));
  const detail = useResource(useCallback((signal) => id ? api('/public/news/' + id, { signal }) : Promise.resolve(null), [api, id]));
  const entries = rows(list.data);
  const preview = entries.find((entry) => entry.id === id);
  const post = detail.data?.id === id ? detail.data : preview;
  useLayoutEffect(() => {
    if (nextOffset.current == null) return;
    const offset = nextOffset.current;
    nextOffset.current = null;
    const frame = requestAnimationFrame(() => scrollToTop(offset));
    return () => cancelAnimationFrame(frame);
  }, [id, scrollToTop]);
  const open = (next) => transition.change(() => {
    if (!id && next) listOffset.current = getScrollY();
    nextOffset.current = next ? 0 : listOffset.current;
    setId(next);
  }, next ? 1 : -1);
  const otherEntries = id ? entries.filter((entry) => entry.id !== id).slice(0, 5) : [];
  return <Animated.View style={[styles.newsPage, transition.style]}>
    {id ? <>
      <BackLink label="Quay lại bảng tin" onPress={() => open(null)} />
      {post && <NewsArticle key={id} post={post} />}
      {(detail.error || detail.pending && !post?.content) && <LoadState resource={{ ...detail, data: null }} />}
      {!!otherEntries.length && <View style={styles.newsAfter}>
        <Title small>Tin khác</Title>
        <View style={styles.newsList}>
          {otherEntries.map((entry) => <NewsRow key={entry.id} entry={entry} onPress={() => open(entry.id)} />)}
        </View>
      </View>}
    </> : <>
      <Title style={styles.newsPageTitle}>Bảng tin</Title>
      <LoadState resource={list} empty="Chưa có tin mới." />
      {!!entries.length && <Reveal style={styles.newsList}>
        {entries.map((entry) => <NewsRow key={entry.id} entry={entry} onPress={() => open(entry.id)} />)}
      </Reveal>}
    </>}
  </Animated.View>;
}

function ReviewForm({ api, profile, order, review, canCreate, onDone }) {
  const items = (order.items ?? order.orderItems ?? []).filter((entry) =>
    itemId(entry) && (entry.productId || entry.comboId) && ['SERVED', 'COMPLETED'].includes(entry.status));
  const [item, setItem] = useState(review?.orderItemId ?? (items.length === 1 ? itemId(items[0]) : null));
  const [rating, setRating] = useState(review?.rating ?? 0);
  const [content, setContent] = useState(review?.content ?? '');
  const [image, setImage] = useState(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const action = useAction();
  return <Scene>
    {!review && items.map((entry) => <Choice key={itemId(entry)} selected={itemId(entry) === item} onPress={() => setItem(itemId(entry))}>
      {entry.productName ?? entry.name}
    </Choice>)}
    {submitted && !review && !item && <Notice>Chọn món bạn muốn đánh giá.</Notice>}
    <Row>{[1, 2, 3, 4, 5].map((value) => <Pressable key={value} accessibilityRole="button" accessibilityLabel={value + ' sao'}
      accessibilityState={{ selected: value === rating }} onPress={() => setRating(value)}
      style={({ pressed }) => [styles.starButton, pressed && styles.pressed]}>
      <Text style={styles.star}>{value <= rating ? '★' : '☆'}</Text>
    </Pressable>)}</Row>
    {submitted && !rating && <Notice>Chọn số sao từ 1 đến 5.</Notice>}
    <Field text="Cảm nhận của bạn" value={content} onChangeText={setContent} multiline maxLength={1500}
      error={submitted && !content.trim() ? 'Nhập nội dung đánh giá.' : null} />
    {review?.imageUrl && !removeImage && !image && <>
      <CoffeeImage uri={review.imageUrl} style={{ width: '100%', height: 132, borderRadius: 12 }} />
      <Button secondary onPress={() => setRemoveImage(true)}>Bỏ ảnh đánh giá</Button>
    </>}
    <ImageField image={image} onChange={setImage} disabled={action.pending} />
    <Button disabled={action.pending} onPress={() => {
      setSubmitted(true);
      if (!rating || !content.trim() || !review && (!canCreate || !item)) return;
      void action.run(() => imageRequest(api, '/customer/feedback' + (review ? '/' + review.id : ''), {
        method: review ? 'PUT' : 'POST', image,
        data: { orderDetailId: order.orderId ?? order.id, customerId: profile.id, orderItemId: item, rating, content: content.trim(), removeImage },
      }), '', onDone);
    }}>{action.pending ? 'Đang lưu…' : review ? 'Lưu đánh giá' : 'Gửi đánh giá'}</Button>
    {review && <Button secondary disabled={action.pending} onPress={() => {
      if (!confirm) setConfirm(true);
      else void action.run(() => api('/customer/feedback/' + review.id, { method: 'DELETE' }), '', onDone);
    }}>{confirm ? 'Xác nhận xóa' : 'Xóa đánh giá'}</Button>}
    <ActionNotice action={action} />
  </Scene>;
}

function OrderDetails({ id, api, profile, onBack, onReviewChange }) {
  const [showReview, setShowReview] = useState(false);
  const load = useCallback(async (signal) => {
    const order = await api('/customer/orders/' + id, { signal });
    return order;
  }, [api, id]);
  const detail = useResource(load);
  const feedback = useResource(useCallback((signal) => showReview ? Promise.all([
    api('/customer/feedback/order/' + id, { signal }).catch((error) => {
      if (error.status === 404 || (error.status === 400 && error.message === 'Đơn hàng #' + id + ' chưa có đánh giá!')) return null;
      throw error;
    }),
    api('/customer/feedback/check-eligibility' + query({ orderDetailId: id, customerId: profile.id }), { signal })
      .catch((error) => ({ eligible: false, reason: error.message })),
  ]).then(([review, eligibility]) => ({ review, eligibility })) : Promise.resolve(null), [api, id, profile.id, showReview]));
  return <Reveal style={styles.group}>
    <BackLink label="Quay lại hóa đơn của tôi" onPress={onBack} />
    <LoadState resource={detail} />
    {detail.data && <>
      <Receipt id={id} order={detail.data} />
      {profile.permissions?.includes('CUSTOMER_FEEDBACK') && <Button secondary onPress={() => setShowReview(true)}>Đánh giá sản phẩm</Button>}
    </>}
    {showReview && <Sheet title="Đánh giá sản phẩm" onClose={() => setShowReview(false)}>
      <LoadState resource={feedback} />
      {!!feedback.data?.review?.id || feedback.data?.eligibility?.eligible
        ? <ReviewForm api={api} profile={profile} order={{ ...detail.data, orderId: id }}
          review={feedback.data.review?.id ? feedback.data.review : null} canCreate={feedback.data.eligibility?.eligible}
          onDone={() => { setShowReview(false); onReviewChange(); }} />
        : feedback.data && <Body>{feedback.data.eligibility?.reason ?? 'Hóa đơn này chưa đủ điều kiện đánh giá.'}</Body>}
    </Sheet>}
  </Reveal>;
}

function Receipt({ id, order }) {
  const paid = isPaid(order);
  return <View style={styles.receipt}>
    <View style={styles.receiptHeader}>
      <Title small>Hóa đơn #{id}</Title>
      <Label>{[placeOf(order), receiptTime(order)].filter(Boolean).join(' · ')}</Label>
      <Body>{[paid ? 'Đã thanh toán' : 'Chưa thanh toán', methodNames[order.paymentMethod]].filter(Boolean).join(' · ')}</Body>
    </View>
    <View style={styles.receiptBody}>
      {(order.items ?? order.orderItems ?? []).filter((item) => !['CANCELLED', 'IN_CART'].includes(item.status)).map((item, index) =>
        <View key={itemId(item) ?? index} style={styles.receiptRow}>
          <View style={styles.receiptCopy}>
            <Text style={styles.receiptName}>{item.quantity} × {item.productName ?? item.name}</Text>
            <Label>{[item.sizeName, itemStatuses[item.status], item.note].filter(Boolean).join(' · ')}</Label>
            {item.toppings?.map((topping) => <Body key={topping.id ?? topping.toppingId}>
              + {topping.quantity} × {topping.toppingName ?? topping.name}
            </Body>)}
            {item.comboItems?.map((part, partIndex) => <Body key={partIndex}>
              {part.quantity} × {part.productName}
            </Body>)}
          </View>
          {item.totalPrice != null && <Label>{money(item.totalPrice)}</Label>}
        </View>)}
      <View style={styles.totals}>
        {order.originalTotalAmount != null && <View style={styles.receiptRow}><Body>Tạm tính</Body><Label>{money(order.originalTotalAmount)}</Label></View>}
        <View style={styles.receiptRow}><Body>Voucher</Body><Label>{order.voucherCode || 'Chưa áp dụng'}</Label></View>
        {Number(order.discountAmount) > 0 && <View style={styles.receiptRow}><Body>Giảm giá</Body><Label>−{money(order.discountAmount)}</Label></View>}
        <View style={styles.receiptRow}><Text style={styles.receiptName}>{paid ? 'Đã thanh toán' : 'Tổng cộng'}</Text>
          <Text style={styles.receiptName}>{money(order.finalAmount ?? order.totalAmount ?? order.amount)}</Text>
        </View>
      </View>
    </View>
  </View>;
}

export function OrderHistory({ api, profile, onBack, scrollToTop }) {
  const [pageCount, setPageCount] = useState(1);
  const [filter, setFilter] = useState('ALL');
  const [selected, setSelected] = useState(null);
  const transition = useCustomerTransition();
  const load = useCallback(async (signal) => {
    const buckets = await Promise.all(Array.from({ length: pageCount }, (_, page) =>
      api('/customer/orders' + query({ page, review: filter }), { signal })));
    const unique = new Map(buckets.flatMap(rows).map((order) => [order.orderId ?? order.id, order]));
    const last = buckets.at(-1);
    return { filter, orders: [...unique.values()], hasMore: last?.hasMore ?? (last?.totalPages != null ? pageCount < last.totalPages : rows(last).length >= 20) };
  }, [api, filter, pageCount]);
  const history = useResource(load);
  const data = history.data?.filter === filter ? history.data : null;
  const open = (id) => transition.change(() => { setSelected(id); scrollToTop(); }, id ? 1 : -1);
  return <Animated.View style={[styles.group, transition.style]}>
    {selected ? <OrderDetails key={selected} id={selected} api={api} profile={profile} onBack={() => open(null)} onReviewChange={history.refresh} /> : <>
    <BackLink label="Quay về trang chủ" onPress={onBack} />
    <Hero title="Hóa đơn của tôi" image={photos.house} compact />
    <Tabs tabs={reviewTabs} active={filter} onSelect={(next) => { setFilter(next); setPageCount(1); }} />
    <LoadState resource={{ ...history, data, pending: history.pending || !data }} />
    {data?.orders.length === 0 && <Body>Chưa có hóa đơn trong mục này.</Body>}
    {data?.orders.map((order, index) => <Reveal key={order.orderId ?? order.id} index={index}>
      <RecordRow title={`Hóa đơn #${order.orderId ?? order.id}`}
        subtitle={[receiptTime(order), placeOf(order)].filter(Boolean).join(' · ')}
        amount={money(order.finalAmount ?? order.totalAmount ?? order.amount)}
        status={isPaid(order) ? methodNames[order.paymentMethod] ?? 'Đã thanh toán' : 'Chưa thanh toán'}
        onPress={() => open(order.orderId ?? order.id)} />
    </Reveal>)}
    {data?.hasMore && <Button secondary disabled={history.pending} onPress={() => setPageCount(pageCount + 1)}>Xem thêm hóa đơn</Button>}
    </>}
  </Animated.View>;
}

const styles = StyleSheet.create({
  group: { gap: 13 },
  newsPage: { width: '100%', maxWidth: 500, alignSelf: 'center', gap: 16, paddingTop: 5 },
  newsPageTitle: { marginBottom: 3 },
  newsList: { gap: 10 },
  newsItem: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderWidth: 1,
    borderColor: colors.border, borderRadius: 16, backgroundColor: colors.surface },
  newsThumb: { width: 96, height: 96, aspectRatio: undefined, flexShrink: 0, borderRadius: 12 },
  newsCopy: { flex: 1, minWidth: 0, gap: 4 },
  newsDate: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: colors.accent },
  newsTitle: { fontFamily: serif, color: colors.ink, fontSize: 20, lineHeight: 25 },
  summary: { fontSize: 13, lineHeight: 19, color: colors.muted },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  newsArticle: { gap: 15 },
  articleHeading: { gap: 8, padding: 16, borderRadius: 18, backgroundColor: colors.tint },
  articleTitle: { fontSize: 30, lineHeight: 36 },
  lede: { color: colors.muted, fontSize: 17, lineHeight: 26 },
  articleBlock: { gap: 16 },
  article: { color: colors.ink, fontSize: 16, lineHeight: 26 },
  articleCover: { aspectRatio: 4 / 3, borderRadius: 18 },
  articlePhotos: { gap: 12, marginTop: 4 },
  articlePhoto: { width: '100%', aspectRatio: 4 / 3, borderRadius: 16 },
  newsAfter: { gap: 9, marginTop: 10 },
  starButton: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  star: { color: '#a16b33', fontSize: 30 },
  receipt: { backgroundColor: colors.surface, borderRadius: 22, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  receiptHeader: { padding: 18, gap: 4, backgroundColor: colors.tint },
  receiptBody: { padding: 16, gap: 13 },
  receiptRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 9 },
  receiptCopy: { flex: 1, gap: 4 },
  receiptName: { color: colors.ink, fontWeight: '800', fontSize: 15 },
  totals: { borderTopWidth: 1, borderColor: colors.border, paddingTop: 13, gap: 6 },
});
