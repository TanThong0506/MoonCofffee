import { useCallback, useState } from 'react';
import {
  ActionNotice, appendImage, Body, bookingSlot, Button, Card, Choice, DateTimeInput, Field, Heading, ImageField, isPositiveWhole,
  Label, LoadState, money, Row, rows, Scene, Sheet, shopDate, Tabs, useAction, useResource,
} from '@moon-coffee/mobile-common';

const scopeTabs = [{ id: 'ALL_BILL', label: 'Cả hóa đơn' }, { id: 'FIRST_REGISTER', label: 'Khách mới' },
  { id: 'SPECIFIC_PRODUCT', label: 'Sản phẩm chỉ định' }];
const dateField = (value) => String(value ?? '').slice(0, 16).replace('T', ' ');
const dateValue = (value) => !value.trim() ? null : bookingSlot(value.slice(0, 10), value.slice(11, 16));
const toggle = (array, value) => array.includes(value) ? array.filter((entry) => entry !== value) : [...array, value];
const number = (value) => value === '' || value == null ? null : Number(value);
const numberFields = {
  voucher: [['discountValue', 'Mức giảm'], ['minOrderAmount', 'Đơn tối thiểu'], ['maxDiscountAmount', 'Giảm tối đa'], ['usageLimit', 'Lượt áp dụng']],
  combo: [['comboPrice', 'Giá combo (VND)']],
};

export default function Promotions({ api, profile, initialTab }) {
  const has = (permission) => profile.permissions?.includes(permission);
  const tabs = [...(has('VOUCHER_VIEW') ? [{ id: 'voucher', label: 'Voucher' }] : []), ...(has('COMBO_VIEW') ? [{ id: 'combo', label: 'Combo' }] : [])];
  const [mode, setMode] = useState(initialTab ?? tabs[0]?.id);
  const [draft, setDraft] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [search, setSearch] = useState('');
  const voucher = mode === 'voucher';
  const path = voucher ? '/admin/vouchers' : '/admin/combos';
  const allowed = (verb) => has((voucher ? 'VOUCHER_' : 'COMBO_') + verb);
  const source = useResource(useCallback((signal) => api(path, { signal }), [api, path]));
  const choices = useResource(useCallback(async (signal) => {
    if (!draft) return null;
    const [products, ranks] = await Promise.all([
      api(voucher ? '/admin/vouchers/products' : '/admin/products', { signal }),
      voucher ? api('/admin/ranks', { signal }) : Promise.resolve([]),
    ]);
    return { products: rows(products), ranks: rows(ranks) };
  }, [api, voucher, Boolean(draft)]));
  const action = useAction(source.refresh);
  const edit = (entry) => setDraft({
    ...entry, active: voucher ? entry?.isActive ?? true : entry?.isAvailable ?? true,
    starts: dateField(entry?.startDate), ends: dateField(entry?.endDate),
    discountType: entry?.discountType ?? 'PERCENTAGE', voucherScope: entry?.voucherScope ?? 'ALL_BILL',
    targetRanks: (entry?.targetRanks ?? (entry?.targetRank ? [entry.targetRank] : [])).filter((rank) => !['ALL', 'GUEST'].includes(rank)),
    productIds: entry?.productIds ?? [],
    items: (entry?.items ?? entry?.comboItems ?? []).map((item) => ({ productId: item.productId, quantity: String(item.quantity), sizeName: item.sizeName ?? '' })),
    image: null, allowVoucher: entry?.allowVoucher ?? true,
  });
  const patch = (values) => setDraft((current) => ({ ...current, ...values }));
  const save = () => action.run(() => {
    const startDate = dateValue(draft.starts);
    const endDate = dateValue(draft.ends);
    if ((draft.starts && !startDate) || (draft.ends && !endDate) || (startDate && endDate && endDate <= startDate)) {
      throw new Error('Nhập ngày giờ đúng định dạng và ngày hết hạn sau ngày bắt đầu.');
    }
    if (!draft.id && ((startDate && startDate.slice(0, 10) < shopDate()) || (endDate && endDate.slice(0, 10) < shopDate()))) {
      throw new Error('Ngày áp dụng ưu đãi phải từ hôm nay trở đi.');
    }
    const target = path + (draft.id ? '/' + draft.id : '');
    const method = draft.id ? 'PUT' : 'POST';
    if (voucher) return api(target, { method, body: {
      code: draft.code.trim(), description: draft.description?.trim() ?? '', discountType: draft.discountType,
      discountValue: number(draft.discountValue), maxDiscountAmount: number(draft.maxDiscountAmount),
      minOrderAmount: number(draft.minOrderAmount), usageLimit: number(draft.usageLimit),
      targetRank: draft.targetRanks.length ? draft.targetRanks[0] : 'ALL', targetRanks: draft.targetRanks,
      allowGuest: !draft.targetRanks.length && draft.voucherScope !== 'FIRST_REGISTER',
      voucherScope: draft.voucherScope, productIds: draft.voucherScope === 'SPECIFIC_PRODUCT' ? draft.productIds : [],
      startDate, endDate, isActive: draft.active,
    } });
    const body = {
      name: draft.name.trim(), description: draft.description?.trim() ?? '', comboPrice: number(draft.comboPrice),
      allowVoucher: draft.allowVoucher, isAvailable: draft.active, isVisible: draft.isVisible ?? true, startDate, endDate,
      items: draft.items.map((item) => ({ productId: item.productId, quantity: Number(item.quantity), sizeName: item.sizeName || null })),
    };
    if (!draft.image) return api(target, { method, body });
    const form = new FormData();
    form.append('data', JSON.stringify(body));
    appendImage(form, 'image', draft.image);
    return api(target, { method, body: form });
  }, 'Đã lưu ưu đãi.', () => setDraft(null));
  const ready = draft && (voucher ? draft.code?.trim() && Number(draft.discountValue) > 0 &&
    (draft.discountType !== 'PERCENTAGE' || Number(draft.discountValue) <= 100) &&
    (draft.voucherScope !== 'SPECIFIC_PRODUCT' || draft.productIds.length)
    : draft.name?.trim() && Number(draft.comboPrice) > 0 && draft.items.length && draft.items.every((item) => isPositiveWhole(item.quantity)));
  return <Scene>
    <Row><Heading>Khuyến mãi & combo</Heading>{allowed('CREATE') && <Button onPress={() => edit(null)}>Thêm ưu đãi</Button>}</Row>
    <Tabs tabs={tabs} active={mode} onSelect={setMode} /><LoadState resource={source} /><ActionNotice action={action} />
    {rows(source.data).map((entry) => <Card key={entry.id}>
      <Heading>{voucher ? entry.code : entry.name}</Heading>
      <Label>{voucher && entry.discountType === 'PERCENTAGE' ? entry.discountValue + '%' : money(entry.discountValue ?? entry.comboPrice)}
        {entry.expired ? ' · Đã hết hạn' : entry.remainingUses === 0 ? ' · Hết ưu đãi' : ''}</Label>
      {!!entry.description && <Body>{entry.description}</Body>}
      <Row>{allowed('UPDATE') && <Button secondary onPress={() => edit(entry)}>Sửa</Button>}
        {allowed('DELETE') && <Button secondary onPress={() => setConfirm(entry)}>Xóa</Button>}</Row>
    </Card>)}
    {draft && <Sheet title={voucher ? 'Voucher' : 'Combo'} onClose={() => { setDraft(null); setSearch(''); }}>
      <Field text={voucher ? 'Mã voucher' : 'Tên combo'} value={draft[voucher ? 'code' : 'name'] ?? ''}
        onChangeText={(value) => patch({ [voucher ? 'code' : 'name']: value })} />
      <Field text="Mô tả" value={draft.description ?? ''} onChangeText={(description) => patch({ description })} multiline />
      {voucher && <Tabs tabs={[{ id: 'PERCENTAGE', label: 'Giảm theo %' }, { id: 'FIXED_AMOUNT', label: 'Giảm theo VND' }]}
        active={draft.discountType} onSelect={(discountType) => patch({ discountType })} />}
      {numberFields[mode].map(([field, label]) => <Field key={field} text={label} keyboardType="number-pad"
        value={String(draft[field] ?? '')} onChangeText={(value) => { if (/^\d{0,12}$/.test(value)) patch({ [field]: value }); }} />)}
      <DateTimeInput label="Bắt đầu" mode="datetime" value={draft.starts} minDate={shopDate()} allowEmpty onChange={(starts) => patch({ starts })} />
      <DateTimeInput label="Hết hạn" mode="datetime" value={draft.ends} minDate={shopDate()} allowEmpty onChange={(ends) => patch({ ends })} />
      <Choice selected={draft.active} onPress={() => patch({ active: !draft.active })}>Đang áp dụng</Choice>
      <LoadState resource={choices} />
      {voucher ? <>
        <Tabs tabs={scopeTabs} active={draft.voucherScope} onSelect={(voucherScope) => patch({ voucherScope })} />
        <Label>Đối tượng áp dụng</Label>
        <Row><Choice selected={!draft.targetRanks.length} onPress={() => patch({ targetRanks: [] })}>Tất cả khách</Choice>
          {choices.data?.ranks.map((rank) => <Choice key={rank.id} selected={draft.targetRanks.includes(rank.rankName)}
            onPress={() => patch({ targetRanks: toggle(draft.targetRanks, rank.rankName) })}>{rank.rankName}</Choice>)}</Row>
      </> : <>
        <ImageField image={draft.image} onChange={(image) => patch({ image })} />
        <Choice selected={draft.allowVoucher} onPress={() => patch({ allowVoucher: !draft.allowVoucher })}>Cho phép voucher</Choice>
      </>}
      {(!voucher || draft.voucherScope === 'SPECIFIC_PRODUCT') && <>
        <Field text="Tìm sản phẩm" value={search} onChangeText={setSearch} />
        {choices.data?.products.filter((item) => String(item.name ?? item.productName).toLowerCase().includes(search.trim().toLowerCase()))
          .map((item) => {
            const id = item.id ?? item.productId;
            const picked = draft.items.find((entry) => entry.productId === id);
            const included = voucher ? draft.productIds.includes(id) : Boolean(picked);
            const updateItem = (values) => patch({ items: draft.items.map((entry) => entry.productId === id ? { ...entry, ...values } : entry) });
            return <Card key={id}>
              <Choice selected={included} onPress={() => voucher ? patch({ productIds: toggle(draft.productIds, id) })
                : patch({ items: included ? draft.items.filter((entry) => entry.productId !== id)
                  : [...draft.items, { productId: id, quantity: '1', sizeName: item.sizes?.[0]?.sizeName ?? '' }] })}>{item.name ?? item.productName}</Choice>
              {!voucher && picked && <>
                <Field text="Số lượng" value={picked.quantity} keyboardType="number-pad" onChangeText={(quantity) => {
                  if (/^\d{0,6}$/.test(quantity)) updateItem({ quantity });
                }} />
                <Row>{item.sizes?.map((size) => <Choice key={size.sizeName} selected={picked.sizeName === size.sizeName}
                  onPress={() => updateItem({ sizeName: size.sizeName })}>{size.sizeName}</Choice>)}</Row>
              </>}
            </Card>;
          })}
      </>}
      <ActionNotice action={action} /><Button disabled={action.pending || !ready} onPress={save}>Lưu ưu đãi</Button>
    </Sheet>}
    {confirm && <Sheet title="Xóa ưu đãi" onClose={() => setConfirm(null)}>
      <Body>{confirm.code ?? confirm.name}</Body><ActionNotice action={action} />
      <Button disabled={action.pending} onPress={() => action.run(() =>
        api(path + '/' + confirm.id, { method: 'DELETE' }), 'Đã xóa ưu đãi.', () => setConfirm(null))}>Xác nhận xóa</Button>
    </Sheet>}
  </Scene>;
}
