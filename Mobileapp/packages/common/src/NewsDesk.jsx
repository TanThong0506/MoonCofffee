import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { rows, useAction, useResource } from './data.js';
import { appendImage, ImageField, imageRequest } from './media.jsx';
import { RichNewsContent, RichNewsEditor } from './RichNews.jsx';
import { CoffeeImage } from './ordering.jsx';
import { ActionNotice, BackButton, Body, Button, Choice, Field, Heading, Label, LoadState, Scene, Sheet, Card, StatusPill, colors } from './ui.jsx';

const labels = { APPROVE: 'Duyệt', REQUEST_CHANGES: 'Yêu cầu sửa', CANCEL_REQUEST: 'Hủy yêu cầu',
  PUBLISH: 'Đăng bài', UNPUBLISH: 'Gỡ bài' };
const plain = (value) => String(value ?? '').replace(/<\/?(?:div|p|br)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '').trim();

function dateLabel(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('vi-VN', { day: '2-digit', month: 'long', year: 'numeric' });
}

function statusTone(entry) {
  if (entry.reviewStatus === 'PENDING') return 'warning';
  if (entry.reviewStatus === 'CHANGES_REQUESTED') return 'danger';
  return entry.isPublished ? 'good' : 'neutral';
}

function reviewLabel(entry) {
  if (entry.reviewStatus === 'PENDING') {
    if (entry.pendingAction === 'REVISION') return 'Chờ duyệt bản sửa';
    if (entry.pendingAction === 'UNPUBLISH') return 'Chờ duyệt gỡ bài';
    return 'Chờ duyệt đăng';
  }
  if (entry.reviewStatus === 'CHANGES_REQUESTED') return 'Cần chỉnh sửa';
  return entry.isPublished ? 'Đang công khai' : 'Bản nháp';
}

function actionLabel(operation, entry) {
  if (operation === 'PUBLISH' && !entry.canPublishOnSave) return 'Gửi duyệt đăng';
  if (operation === 'UNPUBLISH' && !entry.canPublishOnSave && !entry.ownedByViewer) return 'Gửi duyệt gỡ';
  return labels[operation] ?? operation;
}
export default function NewsDesk({ api, management = false }) {
  const path = management ? '/admin/news' : '/staff/news';
  const load = useCallback(async (signal) => {
    const [articles, capabilities] = await Promise.all([api(path, { signal }), api(path + '/capabilities', { signal })]);
    return { articles: rows(articles), capabilities };
  }, [api, path]);
  const list = useResource(load);
  const [form, setForm] = useState(null);
  const [selected, setSelected] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [filter, setFilter] = useState('ALL');
  const action = useAction(list.refresh);
  const articles = (list.data?.articles ?? []).filter((entry) => {
    if (filter === 'MINE') return entry.ownedByViewer;
    if (filter === 'PENDING') return entry.reviewStatus === 'PENDING' || entry.reviewStatus === 'CHANGES_REQUESTED';
    return true;
  });
  const edit = (entry) => {
    const current = entry?.revision ?? entry;
    setSelected(null);
    setForm({
      id: entry?.id, title: current?.title ?? '', summary: current?.summary ?? '', content: current?.content ?? '',
      canPublish: entry?.canPublishOnSave ?? list.data?.capabilities?.canPublishDirectly,
      published: entry?.isPublished ?? false,
      pictures: Array.from({ length: 3 }, (_, index) => ({ url: current?.imageUrls?.[index], image: null })),
    });
  };
  const save = () => action.run(() => {
    const method = form.id ? 'PUT' : 'POST';
    const target = path + (form.id ? '/' + form.id : '');
    const photographs = form.pictures.filter((slot) => slot.image || slot.url);
    const imageUrls = photographs.filter((slot) => !slot.image).map((slot) => slot.url);
    const imageFilePositions = photographs.flatMap((slot, index) => slot.image ? [index] : []);
    const extraImages = photographs.filter((slot) => slot.image).map((slot) => ({ name: 'imageFiles', asset: slot.image }));
    const data = { title: form.title.trim(), summary: form.summary.trim(), content: form.content.trim(),
      replaceImages: true, imageUrls, imageFilePositions, ...(form.canPublish && { isPublished: form.published }) };
    if (management) return imageRequest(api, target, { method, data, multipart: true, extraImages });
    const body = new FormData();
    for (const field of ['title', 'summary', 'content', 'replaceImages', 'isPublished']) {
      if (data[field] != null) body.append(field, String(data[field]));
    }
    imageUrls.forEach((url) => body.append('imageUrls', url));
    imageFilePositions.forEach((position) => body.append('imageFilePositions', String(position)));
    extraImages.forEach(({ name, asset }) => appendImage(body, name, asset));
    return api(target, { method, body });
  }, 'Đã lưu bài viết.', () => setForm(null));
  return <Scene>
    {form ? <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <BackButton label="Bảng tin" onPress={() => setForm(null)} />
        <View style={{ flex: 1 }} />
        <Button disabled={action.pending || !form.title.trim() || !form.content.trim()} onPress={save}>
          {action.pending ? 'Đang lưu…' : form.canPublish ? 'Lưu bài' : 'Gửi duyệt'}
        </Button>
      </View>
      <View style={{ gap: 4 }}>
        <Text style={{ color: colors.ink, fontSize: 25, lineHeight: 31, fontWeight: '800' }}>{form.id ? 'Chỉnh sửa bài viết' : 'Bài viết mới'}</Text>
        <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>
          {form.canPublish ? 'Soạn nội dung và xem lại trước khi đăng.' : 'Bài viết sẽ được gửi để quản lý duyệt trước khi đăng.'}
        </Text>
      </View>
      <Card style={{ gap: 12 }}>
        <Field text="Tiêu đề bài viết" value={form.title} onChangeText={(title) => setForm({ ...form, title })} maxLength={180} />
        <Field text="Tóm tắt" value={form.summary} onChangeText={(summary) => setForm({ ...form, summary })} multiline maxLength={500} />
      </Card>
      <View style={{ gap: 6 }}>
        <Text style={{ color: colors.ink, fontSize: 17, fontWeight: '800' }}>Nội dung bài viết</Text>
        <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>Chọn đoạn rồi dùng thanh công cụ để định dạng như một trình soạn thảo mini.</Text>
        <RichNewsEditor value={form.content} onChange={(content) => setForm((previous) => ({ ...previous, content }))} disabled={action.pending} />
      </View>
      <View style={{ gap: 8 }}>
        <Text style={{ color: colors.ink, fontSize: 17, fontWeight: '800' }}>Ảnh minh họa</Text>
        <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>Chạm vào khung ảnh để chọn ảnh từ thiết bị.</Text>
        {form.pictures.map((slot, index) => <Card key={index} style={{ gap: 8 }}>
          <Label>ẢNH {index + 1}</Label>
          <ImageField frame previewUri={slot.url} image={slot.image} onChange={(image) => setForm((next) => ({ ...next,
            pictures: next.pictures.map((entry, position) => position === index ? { ...entry, image } : entry),
          }))} />
          {(slot.url || slot.image) && <Button secondary onPress={() => setForm((next) => ({ ...next,
            pictures: next.pictures.map((entry, position) => position === index ? { image: null } : entry),
          }))}>Gỡ ảnh</Button>}
        </Card>)}
      </View>
      {form.canPublish && <Choice selected={form.published} onPress={() => setForm({ ...form, published: !form.published })}>Công khai sau khi lưu</Choice>}
      <ActionNotice action={action} />
      <Button disabled={action.pending || !form.title.trim() || !form.content.trim()} onPress={save}>
        {action.pending ? 'Đang lưu bài viết…' : form.canPublish ? 'Lưu bài viết' : 'Gửi bài chờ duyệt'}
      </Button>
    </View> : selected ? (() => {
      const article = selected.revision ?? selected;
      const pictures = article.imageUrls ?? [];
      const moreArticles = (list.data?.articles ?? []).filter((entry) => entry.id !== selected.id).slice(0, 5);
      return <View style={{ gap: 16 }}>
        <BackButton label="Bảng tin" onPress={() => setSelected(null)} />
        <View style={{ gap: 8, paddingTop: 4 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <StatusPill tone={statusTone(selected)}>{reviewLabel(selected)}</StatusPill>
            <Label>{dateLabel(selected.createdAt)}</Label>
          </View>
          <Text style={{ color: colors.ink, fontSize: 29, lineHeight: 36, fontWeight: '800' }}>{article.title}</Text>
          <Label>{selected.authorName || 'Moon Coffee'}</Label>
          {article.summary && <Text style={{ color: colors.muted, fontSize: 16, lineHeight: 24 }}>{plain(article.summary)}</Text>}
          {!!selected.reviewNote && <Body>Phản hồi duyệt: {selected.reviewNote}</Body>}
        </View>
        {pictures[0] ? <CoffeeImage uri={pictures[0]} style={{ width: '100%', aspectRatio: 1.35, borderRadius: 18 }} /> : null}
        <RichNewsContent content={article.content} />
        {!!pictures.slice(1).length && <View style={{ gap: 12, marginTop: 4 }}>
          {pictures.slice(1).map((uri, index) => <CoffeeImage key={`${uri}-${index + 1}`} uri={uri}
            style={{ width: '100%', aspectRatio: 1.35, borderRadius: 16 }} />)}
        </View>}
        {!!moreArticles.length && <View style={{ gap: 10, marginTop: 8 }}>
          <Heading>Bài viết khác</Heading>
          {moreArticles.map((entry) => <Pressable key={entry.id} accessibilityRole="button"
            onPress={() => setSelected(entry)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12,
              padding: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 15, backgroundColor: colors.surface }}>
            {entry.imageUrls?.[0] ? <CoffeeImage uri={entry.imageUrls[0]} style={{ width: 78, height: 72, borderRadius: 11 }} /> :
              <View style={{ width: 78, height: 72, borderRadius: 11, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: colors.accent, fontWeight: '800', fontSize: 11 }}>MOON</Text>
              </View>}
            <View style={{ flex: 1, gap: 4 }}>
              <Label>{dateLabel(entry.createdAt)}</Label>
              <Text numberOfLines={2} style={{ color: colors.ink, fontWeight: '800', fontSize: 15, lineHeight: 20 }}>{entry.title}</Text>
              <Text numberOfLines={2} style={{ color: colors.muted, fontSize: 12 }}>{plain(entry.summary)}</Text>
            </View>
            <Text style={{ color: colors.accent, fontSize: 22 }}>›</Text>
          </Pressable>)}
        </View>}
      </View>;
    })() : <>
      <View style={{ gap: 3, paddingTop: 2, paddingBottom: 4 }}>
        <Text style={{ color: colors.ink, fontSize: 27, lineHeight: 33, fontWeight: '800' }}>Bảng tin</Text>
        <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>Thông báo và cập nhật từ Moon Coffee</Text>
      </View>
      <LoadState resource={list} /><ActionNotice action={action} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', gap: 7, paddingVertical: 2 }}>
        {[
          ['ALL', `Tất cả · ${list.data?.articles?.length ?? 0}`],
          ['MINE', `Bài của tôi · ${(list.data?.articles ?? []).filter((entry) => entry.ownedByViewer).length}`],
          ['PENDING', `Chờ duyệt · ${(list.data?.articles ?? []).filter((entry) => entry.reviewStatus === 'PENDING' || entry.reviewStatus === 'CHANGES_REQUESTED').length}`],
        ].map(([value, label]) => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: filter === value }}
          onPress={() => setFilter(value)} style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 13,
            backgroundColor: filter === value ? colors.ink : colors.tint, borderWidth: 1, borderColor: filter === value ? colors.ink : colors.border }}>
          <Text style={{ color: filter === value ? colors.surface : colors.ink, fontWeight: '800', fontSize: 12 }}>{label}</Text>
        </Pressable>)}
        {filter === 'MINE' && list.data?.capabilities?.canCreate !== false && <Pressable accessibilityRole="button" accessibilityLabel="Viết bài mới"
          onPress={() => edit(null)} style={{ width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
          <Text style={{ color: colors.surface, fontSize: 25, lineHeight: 28, fontWeight: '500' }}>+</Text>
        </Pressable>}
      </ScrollView>
      {articles.length === 0 && !list.pending ? <Card style={{ alignItems: 'center', gap: 7, paddingVertical: 28 }}>
        <Text style={{ color: colors.accent, fontSize: 30 }}>✦</Text>
        <Heading>{filter === 'MINE' ? 'Bạn chưa có bài viết' : filter === 'PENDING' ? 'Không có bài chờ duyệt' : 'Chưa có tin mới'}</Heading>
        <Body>{filter === 'MINE' ? 'Bài viết bạn tạo sẽ được quản lý duyệt trước khi đăng.' : 'Tin mới từ quán sẽ xuất hiện tại đây.'}</Body>
      </Card> : articles.map((entry) => <Card key={entry.id} style={{ overflow: 'hidden', padding: 0, gap: 0 }}>
        <Pressable accessibilityRole="button" onPress={() => setSelected(entry)}>
          {entry.imageUrls?.[0] ? <CoffeeImage uri={entry.imageUrls[0]} style={{ width: '100%', aspectRatio: 1.7 }} /> :
            <View style={{ width: '100%', aspectRatio: 1.7, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: colors.accent, fontSize: 18, fontWeight: '900', letterSpacing: 3 }}>MOON COFFEE</Text>
            </View>}
          <View style={{ gap: 7, padding: 14 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7 }}>
              <StatusPill tone={statusTone(entry)}>{reviewLabel(entry)}</StatusPill>
              <Label>{dateLabel(entry.createdAt)}{entry.ownedByViewer ? ' · Bài của bạn' : ''}</Label>
            </View>
            <Text style={{ color: colors.ink, fontSize: 19, lineHeight: 25, fontWeight: '800' }}>{(entry.revision ?? entry).title}</Text>
            {!!(entry.revision?.summary ?? entry.summary) && <Text numberOfLines={3} style={{ color: colors.muted, fontSize: 14, lineHeight: 21 }}>
              {plain(entry.revision?.summary ?? entry.summary)}
            </Text>}
            <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '700' }}>{entry.authorName || 'Moon Coffee'} · Chạm để đọc</Text>
          </View>
        </Pressable>
        {!!(entry.reviewNote || entry.revision?.reviewNote) && <View style={{ marginHorizontal: 13, marginBottom: 10, padding: 10, borderRadius: 12, backgroundColor: '#fbf0e7' }}>
          <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>Phản hồi duyệt: {entry.revision?.reviewNote ?? entry.reviewNote}</Text>
        </View>}
        {(entry.canEdit || entry.canDelete || entry.availableActions?.length > 0) && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingHorizontal: 13, paddingBottom: 13 }}>
          {entry.canEdit && <Button secondary onPress={() => edit(entry)}>Sửa</Button>}
          {entry.canDelete && <Button secondary onPress={() => setConfirm({ entry, operation: 'DELETE', note: '' })}>Xóa</Button>}
          {entry.availableActions?.map((operation) => <Button key={operation} secondary={operation !== 'APPROVE'}
            onPress={() => setConfirm({ entry, operation, note: '' })}>{actionLabel(operation, entry)}</Button>)}
        </View>}
      </Card>)}
    </>}
    {confirm && <Sheet centered title={labels[confirm.operation] ?? 'Xóa bài viết'} onClose={() => setConfirm(null)}>
      <Body>{confirm.entry.title}</Body>
      {confirm.operation === 'REQUEST_CHANGES' && <Field text="Nội dung cần sửa" value={confirm.note}
        onChangeText={(note) => setConfirm({ ...confirm, note })} maxLength={1000} multiline />}
      <ActionNotice action={action} />
      <Button disabled={action.pending || (confirm.operation === 'REQUEST_CHANGES' && !confirm.note.trim())} onPress={() => action.run(() =>
        confirm.operation === 'DELETE' ? api(path + '/' + confirm.entry.id, { method: 'DELETE' }) :
          api(path + '/' + confirm.entry.id + '/workflow', { method: 'PATCH', body: {
            action: confirm.operation, note: confirm.note.trim() || undefined, expectedUpdatedAt: confirm.entry.updatedAt,
          } }), 'Đã cập nhật bài viết.', () => setConfirm(null))}>Xác nhận</Button>
    </Sheet>}
  </Scene>;
}
