import { useCallback, useState } from 'react';
import {
  ActionNotice, BackButton, Body, bookingTime, Button, Card, Choice, CoffeeImage, DateTimeInput, Field, Heading, ImageField, imageRequest,
  Label, LoadState, query, Row, rows, Scene, Sheet, useAction, useResource,
} from '@moon-coffee/mobile-common';

function periodQuery({ from, to }) {
  const end = to ? new Date(to + 'T00:00:00Z') : null;
  if (end) end.setUTCDate(end.getUTCDate() + 1);
  return { from: from && from + 'T00:00:00', until: end && end.toISOString().slice(0, 10) + 'T00:00:00' };
}

export default function Reviews({ api, profile }) {
  const [formPeriod, setFormPeriod] = useState({ from: '', to: '' });
  const [period, setPeriod] = useState(formPeriod);
  const [group, setGroup] = useState(null);
  const [form, setForm] = useState(null);
  const [remove, setRemove] = useState(null);
  const [search, setSearch] = useState('');
  const [matches, setMatches] = useState([]);
  const canManage = profile.permissions?.includes('FEEDBACK_MANAGE');
  const canDelete = canManage || profile.permissions?.includes('FEEDBACK_DELETE');
  const load = useCallback((signal) => api('/feedbacks/groups' + (group ? '/' + group.type : '') +
    query({ ...periodQuery(period), itemId: group?.itemId }), { signal }), [api, period, group]);
  const view = useResource(load);
  const action = useAction(view.refresh);
  const edit = (entry) => {
    setSearch('');
    setMatches([]);
    setForm({ id: entry?.id, orderDetailId: entry?.orderDetailId, content: entry?.content ?? '', rating: entry?.rating ?? 0, image: null });
  };
  const validDates = [formPeriod.from, formPeriod.to].every((value) => !value ||
    (/^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value + 'T00:00:00Z'))));
  return <Scene>
    <Row><Heading>Đánh giá của khách</Heading>
      {canManage && <Button onPress={() => edit(null)}>Thêm đánh giá</Button>}</Row>
    {group ? <Row><BackButton label="Sản phẩm" onPress={() => setGroup(null)} /><Label>{group.name}</Label></Row> : <Card>
      <DateTimeInput label="Từ ngày" mode="date" value={formPeriod.from} allowEmpty onChange={(from) => setFormPeriod({ ...formPeriod, from })} />
      <DateTimeInput label="Đến ngày" mode="date" value={formPeriod.to} allowEmpty onChange={(to) => setFormPeriod({ ...formPeriod, to })} />
      <Button secondary disabled={!validDates || (formPeriod.from && formPeriod.to && formPeriod.to < formPeriod.from)}
        onPress={() => setPeriod(formPeriod)}>Lọc ngày</Button>
    </Card>}
    <ActionNotice action={action} /><LoadState resource={view} />
    {rows(view.data).map((entry) => group ? <Card key={entry.id}>
      <Heading>{entry.customerName ?? 'Khách hàng'}</Heading>
      <Label>{'★'.repeat(Math.min(5, entry.rating ?? 0))} · {bookingTime(entry.createdAt)}</Label>
      <Body>{[entry.email, entry.phone].filter(Boolean).join(' · ')}</Body>
      <Body>{entry.content}</Body>
      {entry.imageUrl && <CoffeeImage uri={entry.imageUrl} style={{ width: '100%', height: 145, borderRadius: 12 }} />}
      <Row>{canManage && <Button secondary onPress={() => edit(entry)}>Sửa</Button>}
        {canDelete && <Button secondary onPress={() => setRemove(entry)}>Xóa</Button>}</Row>
    </Card> : <Card key={entry.type + '-' + entry.itemId} label={entry.name} onPress={() => setGroup(entry)}>
      <Heading>{entry.name}</Heading><Label>★ {entry.averageRating ?? 0} · {entry.reviewCount} đánh giá</Label>
    </Card>)}
    {form && <Sheet title={form.id ? 'Sửa đánh giá' : 'Đánh giá mới'} onClose={() => setForm(null)}>
      {!form.id && <>
        <Field text="Tên sản phẩm" value={search} onChangeText={setSearch} />
        <Button secondary disabled={action.pending || !search.trim()} onPress={() => action.run(() =>
          api('/feedbacks/reviewable-products' + query({ q: search.trim(), page: 0 })), '', (result) => setMatches(rows(result)))}>Tìm sản phẩm</Button>
        {matches.map((entry) => <Choice key={entry.orderItemId} selected={form.orderItemId === entry.orderItemId} onPress={() => setForm({
          ...form, orderItemId: entry.orderItemId, orderDetailId: entry.orderDetailId,
        })}>{entry.name} · {entry.customerName} · #{entry.orderDetailId}</Choice>)}
      </>}
      <Row>{[1, 2, 3, 4, 5].map((rating) => <Choice key={rating} selected={rating <= form.rating}
        onPress={() => setForm({ ...form, rating })}>{rating <= form.rating ? '★' : '☆'} {rating}</Choice>)}</Row>
      <Field text="Nội dung đánh giá" value={form.content} onChangeText={(content) => setForm({ ...form, content })} multiline />
      <ImageField image={form.image} onChange={(image) => setForm({ ...form, image })} />
      <ActionNotice action={action} />
      <Button disabled={action.pending || !form.rating || !form.content.trim() || (!form.id && !form.orderItemId)}
        onPress={() => action.run(() => imageRequest(api, '/feedbacks' + (form.id ? '/' + form.id : ''), {
          method: form.id ? 'PUT' : 'POST', image: form.image, data: {
            orderDetailId: form.orderDetailId, orderItemId: form.orderItemId, rating: form.rating, content: form.content.trim(),
          },
        }), 'Đã lưu đánh giá.', () => setForm(null))}>Lưu đánh giá</Button>
    </Sheet>}
    {remove && <Sheet title="Xóa đánh giá" onClose={() => setRemove(null)}>
      <Body>{remove.content}</Body><ActionNotice action={action} />
      <Button disabled={action.pending} onPress={() => action.run(() => api('/feedbacks/' + remove.id, { method: 'DELETE' }),
        'Đã xóa đánh giá.', () => setRemove(null))}>Xác nhận xóa</Button>
    </Sheet>}
  </Scene>;
}
