import { useCallback, useState } from 'react';
import Constants from 'expo-constants';
import { Share, StyleSheet, Text, View } from 'react-native';
import {
  ActionNotice, appendImage, BackButton, Body, Button, Card, Choice, CoffeeImage, Field, Heading,
  ImageField, imageRequest, Label, LoadState, money, NewsDesk, QrCode, query, Row, rows, Scene, Sheet, useAction, useResource,
} from '@moon-coffee/mobile-common';
import ManagerSchedule from './ManagerSchedule';
import Promotions from './Promotions';
import Reviews from './Reviews';
import { AuditLogs, StoreNetwork } from './OwnerTools';

const roleNames = { ADMIN: 'Quản trị viên', OWNER: 'Chủ quán', MANAGER: 'Quản lý', WAITER: 'Phục vụ', CASHIER: 'Thu ngân', BARISTA: 'Pha chế', CUSTOMER: 'Khách hàng' };
const descriptors = {
  areas: {
    title: 'Khu vực', path: '/admin/areas', permissions: 'AREA', image: 'area',
    fields: [['name', 'Tên khu vực'], ['areaCode', 'Mã khu vực'], ['description', 'Mô tả', 'long']],
  },
  tables: {
    title: 'Bàn', path: '/admin/tables', permissions: 'TABLE',
    key: 'tableName', fields: [['tableName', 'Tên bàn'], ['capacity', 'Số ghế', 'number']],
  },
  products: {
    title: 'Sản phẩm', path: '/admin/products', permissions: 'PRODUCT', image: 'json', trash: true,
    fields: [['name', 'Tên sản phẩm'], ['description', 'Mô tả', 'long'], ['price', 'Giá bán (VND)', 'number'], ['stockQuantity', 'Tồn kho', 'number']],
  },
  categories: {
    title: 'Danh mục', path: '/admin/categories', permissions: 'CATEGORY', image: 'json',
    fields: [['name', 'Tên danh mục'], ['description', 'Mô tả', 'long']],
  },
  toppings: {
    title: 'Topping', path: '/admin/toppings', permissions: 'TOPPING', image: 'json', trash: true,
    fields: [['name', 'Tên topping'], ['price', 'Giá bán (VND)', 'number']],
  },
  ranks: {
    title: 'Mốc thành viên', path: '/admin/ranks', key: 'rankName',
    fields: [['rankName', 'Tên hạng'], ['minPoints', 'Điểm tối thiểu', 'number'], ['discountPercent', 'Giảm giá (%)', 'number']],
  },
  users: {
    title: 'Tài khoản', path: '/staff/users', permissions: 'USER', key: 'fullName',
    fields: [['fullName', 'Họ và tên'], ['email', 'Email'], ['phone', 'Số điện thoại'], ['password', 'Mật khẩu', 'password'],
      ['hourlyWage', 'Lương theo giờ (VND)', 'number']],
  },
};
const idOf = (entry) => entry.id ?? entry.userId;
const groupGlyphs = { catalog: '☕', people: '♙', guest: '✦', settings: '⌘' };
const toolGlyphs = { areas: '⌖', products: '☕', categories: '▤', toppings: '✦', ranks: '★', users: '♙', schedules: '▦',
  promotions: '◇', reviews: '☆', news: '▧', wifi: '⌁', audit: '≋' };

const managementStyles = StyleSheet.create({
  landing: { gap: 15 },
  landingHero: { gap: 7, padding: 17, borderRadius: 21, borderWidth: 1, overflow: 'hidden' },
  ownerHero: { backgroundColor: '#3b281e', borderColor: '#65472f' },
  managerHero: { backgroundColor: '#fffaf2', borderColor: '#e5d4bd' },
  heroEyebrow: { color: '#d5b27e', fontSize: 9, lineHeight: 13, letterSpacing: 1.3, fontWeight: '900' },
  managerHeroEyebrow: { color: '#977044' },
  heroTitle: { color: '#fff7e9', fontSize: 23, lineHeight: 29, fontWeight: '800' },
  managerHeroTitle: { color: '#3b281e' },
  heroBody: { color: '#ead9c4', fontSize: 13, lineHeight: 19 },
  managerHeroBody: { color: '#745b47' },
  heroFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 7, paddingTop: 11,
    borderTopWidth: 1, borderTopColor: '#ffffff24' },
  managerHeroFooter: { borderTopColor: '#eadbc6' },
  heroFooterText: { color: '#f1dfc4', fontSize: 11, lineHeight: 16, fontWeight: '700' },
  managerHeroFooterText: { color: '#775d43' },
  group: { gap: 8, padding: 12, borderRadius: 17, borderWidth: 1, borderColor: '#e8d8c2', backgroundColor: '#fffdf9' },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  groupGlyph: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#f2e5d1' },
  groupGlyphText: { color: '#80562f', fontSize: 19, lineHeight: 22, fontWeight: '800' },
  groupCopy: { flex: 1, minWidth: 0, gap: 1 },
  groupTitle: { color: '#3b281e', fontSize: 15, lineHeight: 20, fontWeight: '800' },
  groupCaption: { color: '#8a725a', fontSize: 11, lineHeight: 15 },
  groupCount: { minWidth: 25, height: 25, borderRadius: 13, overflow: 'hidden', textAlign: 'center', backgroundColor: '#f2e5d1', color: '#80562f', fontSize: 11, lineHeight: 25, fontWeight: '900' },
  groupGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toolTile: { flexBasis: '47%', flexGrow: 1, minWidth: 120, minHeight: 82, justifyContent: 'space-between', gap: 8,
    padding: 12, borderRadius: 14, backgroundColor: '#fbf5eb', borderColor: '#eee0ca' },
  toolTileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  toolGlyph: { color: '#8b6037', fontSize: 16, lineHeight: 20, fontWeight: '800' },
  toolArrow: { color: '#aa8357', fontSize: 17, lineHeight: 20 },
  toolName: { color: '#433021', fontSize: 13, lineHeight: 18, fontWeight: '800' },
  entityHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  entityTitle: { color: '#39271b', fontSize: 23, lineHeight: 29, fontWeight: '800' },
  entityCount: { color: '#87684a', fontSize: 12, lineHeight: 17, fontWeight: '700' },
  entitySearch: { padding: 9, borderRadius: 15, backgroundColor: '#fffdf9', borderColor: '#eadbc6' },
  entityCard: { gap: 10, padding: 13, borderRadius: 17, borderColor: '#e8d8c2', backgroundColor: '#fffdf9' },
  entityHeader: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  entityImage: { width: 54, height: 54, borderRadius: 15, backgroundColor: '#f0e2cc' },
  entityCopy: { flex: 1, minWidth: 0, gap: 3 },
  entityName: { color: '#39271b', fontSize: 15, lineHeight: 20, fontWeight: '800' },
  entityDescription: { color: '#806c56', fontSize: 12, lineHeight: 17 },
  entityFacts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  entityFact: { overflow: 'hidden', borderRadius: 9, paddingHorizontal: 8, paddingVertical: 5, backgroundColor: '#f4eadb', color: '#6f5033', fontSize: 11, lineHeight: 15, fontWeight: '700' },
  entityActions: { paddingTop: 9, borderTopWidth: 1, borderTopColor: '#efe3d1' },
});

function EntityFact({ children }) {
  return <Text style={managementStyles.entityFact}>{children}</Text>;
}

function ManagementLanding({ groups, tools, profile, onSelect }) {
  const owner = profile.roleName === 'OWNER';
  const roleLabel = roleNames[profile.roleName] ?? 'Quản trị';
  return <View style={managementStyles.landing}>
      <View style={[managementStyles.landingHero, owner ? managementStyles.ownerHero : managementStyles.managerHero]}>
        <Text style={[managementStyles.heroEyebrow, !owner && managementStyles.managerHeroEyebrow]}>
          MOON COFFEE · {owner ? 'ĐIỀU HÀNH CỬA HÀNG' : profile.roleName === 'ADMIN' ? 'QUẢN TRỊ HỆ THỐNG' : 'NGHIỆP VỤ QUẢN LÝ'}
        </Text>
        <Text style={[managementStyles.heroTitle, !owner && managementStyles.managerHeroTitle]}>
          {owner ? 'Thiết lập & theo dõi quán' : profile.roleName === 'ADMIN' ? 'Quản trị hệ thống' : 'Công cụ quản lý'}
        </Text>
        <Text style={[managementStyles.heroBody, !owner && managementStyles.managerHeroBody]}>
          {owner ? 'Các khu vực vận hành, nhân sự và nội dung cửa hàng được gom theo nhóm để thao tác nhanh trên điện thoại.'
            : 'Danh sách bên dưới chỉ gồm các nghiệp vụ tài khoản của bạn được phép sử dụng.'}
        </Text>
        <View style={[managementStyles.heroFooter, !owner && managementStyles.managerHeroFooter]}>
          <Text style={[managementStyles.heroFooterText, !owner && managementStyles.managerHeroFooterText]}>{roleLabel}</Text>
          <Text style={[managementStyles.heroFooterText, !owner && managementStyles.managerHeroFooterText]}>{tools.length} mục khả dụng</Text>
        </View>
      </View>
      {groups.map((group) => <View key={group.id} style={managementStyles.group}>
        <View style={managementStyles.groupHeader}>
          <View style={managementStyles.groupGlyph}><Text style={managementStyles.groupGlyphText}>{groupGlyphs[group.id] ?? '•'}</Text></View>
          <View style={managementStyles.groupCopy}>
            <Text style={managementStyles.groupTitle}>{group.title}</Text>
            <Text style={managementStyles.groupCaption}>{group.caption}</Text>
          </View>
          <Text style={managementStyles.groupCount}>{group.tiles.length}</Text>
        </View>
        <View style={managementStyles.groupGrid}>{group.tiles.map((tile) => <Card key={tile.id} onPress={() => onSelect(tile.id)}
          label={tile.label} style={managementStyles.toolTile}>
          <View style={managementStyles.toolTileTop}>
            <Text style={managementStyles.toolGlyph}>{toolGlyphs[tile.id] ?? '•'}</Text>
            <Text style={managementStyles.toolArrow}>↗</Text>
          </View>
          <Text style={managementStyles.toolName}>{tile.label}</Text>
        </Card>)}</View>
      </View>)}
    </View>;
}

function ProductFields({ draft, setDraft, api, profile }) {
  const canCategories = profile.permissions?.includes('CATEGORY_VIEW');
  const canToppings = profile.permissions?.includes('TOPPING_VIEW');
  const load = useCallback(async (signal) => {
    const [categories, toppings] = await Promise.all([
      api(canCategories ? '/admin/categories' : '/public/products/categories', { signal }),
      canToppings ? api('/admin/toppings', { signal }) : Promise.resolve([]),
    ]);
    return { categories: rows(categories), toppings: rows(toppings) };
  }, [api, canCategories, canToppings]);
  const menus = useResource(load);
  const toggle = (key, id) => setDraft((value) => ({ ...value, [key]: value[key].includes(id)
    ? value[key].filter((entry) => entry !== id) : [...value[key], id] }));
  const setSize = (index, values) => setDraft((draft) => ({
    ...draft, sizes: draft.sizes.map((size, position) => position === index ? { ...size, ...values } : size),
  }));
  return <>
    <LoadState resource={menus} />
    <Label>Danh mục món</Label>
    <Row>{menus.data?.categories.map((entry) => <Choice key={entry.id} selected={draft.categoryIds.includes(entry.id)} onPress={() => toggle('categoryIds', entry.id)}>{entry.name}</Choice>)}</Row>
    {canToppings && <><Label>Topping dùng kèm</Label>
      <Row>{menus.data?.toppings.map((entry) => <Choice key={entry.id} selected={draft.toppingIds.includes(entry.id)} onPress={() => toggle('toppingIds', entry.id)}>{entry.name}</Choice>)}</Row></>}
    <Label>Kích cỡ</Label>
    {draft.sizes.map((size, index) => <Card key={index}>
      <Field text="Tên kích cỡ" value={size.sizeName} onChangeText={(sizeName) => setSize(index, { sizeName })} />
      <Field text="Giá (VND)" keyboardType="number-pad" value={String(size.price ?? '')}
        onChangeText={(price) => { if (/^\d{0,12}$/.test(price)) setSize(index, { price }); }} />
      <ImageField image={size.image} onChange={(image) => setSize(index, { image })} />
      <Button secondary onPress={() => setDraft((value) => ({ ...value, sizes: value.sizes.filter((_, position) => position !== index) }))}>Bỏ kích cỡ</Button>
    </Card>)}
    <Button secondary onPress={() => setDraft((value) => ({ ...value, sizes: [...value.sizes, { sizeName: '', price: '' }] }))}>Thêm kích cỡ</Button>
  </>;
}

function EntityBoard({ kind, api, profile, icon, initialArea, onArea }) {
  const descriptor = descriptors[kind];
  const { title, path, permissions, fields, image, key = 'name', trash } = descriptor;
  const [recycle, setRecycle] = useState(false);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [stock, setStock] = useState(null);
  const [qr, setQr] = useState(null);
  const can = (verb) => !permissions || profile.permissions?.includes(permissions + '_' + verb) ||
    (kind === 'products' && profile.permissions?.includes('PRODUCT_MANAGE'));
  const load = useCallback((signal) => api(kind === 'tables' ? '/admin/areas/' + initialArea.id + '/tables'
    : recycle ? path + '/trash' : path, { signal }), [api, kind, initialArea?.id, path, recycle]);
  const source = useResource(load);
  const action = useAction(source.refresh);
  const canChangeUserRole = kind === 'users' && (profile.roleName === 'ADMIN' || profile.permissions?.includes('USER_ROLE_CHANGE'));
  const userRoleOptions = profile.roleName === 'ADMIN'
    ? ['ADMIN', 'OWNER', 'MANAGER', 'BARISTA', 'CASHIER', 'WAITER', 'CUSTOMER']
    : profile.roleName === 'OWNER' ? ['MANAGER', 'BARISTA', 'CASHIER', 'WAITER', 'CUSTOMER'] : ['BARISTA', 'CASHIER', 'WAITER'];
  const edit = (entry) => {
    const values = Object.fromEntries(fields.map(([name]) => [name, String(entry?.[name] ?? '')]));
    setDraft({
      ...values, id: entry && idOf(entry), image: null, imageUrl: entry?.imageUrl ?? '',
      isAvailable: entry?.isAvailable ?? true, isVisible: entry?.isVisible ?? true, status: entry?.status ?? 'EMPTY',
      roleName: entry?.roleName ?? 'WAITER', categoryIds: entry?.categoryIds ?? entry?.categories?.map((row) => row.id) ?? [],
      originalRoleName: entry?.roleName ?? '',
      toppingIds: entry?.toppingIds ?? entry?.toppings?.map((row) => row.id) ?? [],
      sizes: entry?.sizes ?? [],
    });
  };
  const save = () => action.run(() => {
    const body = Object.fromEntries(fields.filter(([name]) => name !== 'password' || draft.password)
      .map(([name, , type]) => [name, type === 'number' ? Number(draft[name] || 0) : draft[name].trim()]));
    const target = path + (draft.id ? '/' + draft.id : '');
    const method = draft.id ? 'PUT' : 'POST';
    if (kind === 'tables') {
      Object.assign(body, { areaId: initialArea.id, status: draft.status });
      return api(target, { method, body });
    }
    if (kind === 'users') {
      if (!draft.id) body.roleName = draft.roleName;
      return (async () => {
        if (draft.id && canChangeUserRole && draft.roleName !== draft.originalRoleName) {
          await api(path + '/' + draft.id + '/role' + query({ roleName: draft.roleName }), { method: 'PATCH' });
        }
        return api(target, { method, body });
      })();
    }
    if (image === 'area') {
      const form = new FormData();
      for (const [name, value] of Object.entries(body)) form.append(name, value);
      if (draft.image) appendImage(form, 'image', draft.image);
      if (draft.removeImage) form.append('removeImage', 'true');
      return api(target, { method, body: form });
    }
    if (image === 'json') {
      const extraImages = [];
      if (kind === 'products') {
        if (draft.id) delete body.stockQuantity;
        Object.assign(body, { categoryIds: draft.categoryIds, toppingIds: draft.toppingIds, isAvailable: draft.isAvailable });
        body.sizes = draft.sizes.map(({ image: asset, ...size }) => {
          const value = { ...size, price: Number(size.price) };
          if (asset) {
            value.imageUploadIndex = extraImages.length;
            extraImages.push({ name: 'sizeImageFiles', asset });
          }
          return value;
        });
      }
      if (kind === 'toppings') Object.assign(body, { isAvailable: draft.isAvailable, isVisible: draft.isVisible, imageUrl: draft.imageUrl });
      return imageRequest(api, target, { method, data: body, image: draft.image, multipart: true, extraImages });
    }
    return api(target, { method, body });
  }, 'Đã lưu thay đổi.', () => setDraft(null));
  const entries = rows(source.data).filter((entry) => String(entry[key] ?? entry.name)
    .toLowerCase().includes(search.trim().toLowerCase()));
  return <Scene>
    <View style={managementStyles.entityHeading}><View style={{ flex: 1, gap: 2 }}>
      <Text accessibilityRole="header" style={managementStyles.entityTitle}>{title}</Text>
      <Text style={managementStyles.entityCount}>{entries.length} mục{recycle ? ' trong thùng rác' : ' trong hệ thống'}</Text>
    </View>{!recycle && can('CREATE') && <Button onPress={() => edit(null)}>＋ Thêm mới</Button>}
      {trash && <Button secondary onPress={() => setRecycle(!recycle)}>{recycle ? 'Đang dùng' : 'Thùng rác'}</Button>}</View>
    <Card style={managementStyles.entitySearch}><Field text={'Tìm ' + title.toLowerCase()} value={search} onChangeText={setSearch} /></Card>
    <LoadState resource={source} /><ActionNotice action={action} />
    {entries.map((entry) => {
      const id = idOf(entry);
      const protectedRole = kind === 'users' && ['ADMIN', 'OWNER', 'MANAGER'].includes(entry.roleName);
      return <Card key={id} style={managementStyles.entityCard}>
        <View style={managementStyles.entityHeader}>
          {entry.imageUrl && <CoffeeImage uri={entry.imageUrl} fallback={icon} style={managementStyles.entityImage} />}
          <View style={managementStyles.entityCopy}>
            <Text numberOfLines={2} style={managementStyles.entityName}>{entry[key] ?? entry.name}</Text>
            {!!entry.description && <Text numberOfLines={2} style={managementStyles.entityDescription}>{entry.description}</Text>}
            {!!entry.roleName && <Text numberOfLines={1} style={managementStyles.entityDescription}>
              {roleNames[entry.roleName] ?? entry.roleName}{entry.email ? ' · ' + entry.email : ''}
            </Text>}
          </View>
        </View>
        <View style={managementStyles.entityFacts}>
          {entry.price != null && <EntityFact>{money(entry.price)}</EntityFact>}
          {entry.stockQuantity != null && <EntityFact>Tồn kho · {entry.stockQuantity}</EntityFact>}
          {entry.minPoints != null && <EntityFact>{entry.minPoints} điểm · Giảm {entry.discountPercent ?? 0}%</EntityFact>}
          {entry.capacity != null && <EntityFact>{entry.capacity} ghế · {entry.status === 'EMPTY' ? 'Bàn trống' : entry.status}</EntityFact>}
          {entry.isAvailable != null && <EntityFact>{entry.isAvailable ? 'Đang bán' : 'Tạm ngưng'}</EntityFact>}
          {entry.isVisible != null && <EntityFact>{entry.isVisible ? 'Đang hiển thị' : 'Đang ẩn'}</EntityFact>}
          {entry.isActive != null && <EntityFact>{entry.isActive ? 'Hoạt động' : 'Đã khóa'}</EntityFact>}
        </View>
        <View style={managementStyles.entityActions}><Row>
          {onArea && can('VIEW') && profile.permissions?.includes('TABLE_VIEW') && <Button secondary onPress={() => onArea(entry)}>Danh sách bàn</Button>}
          {kind === 'tables' && <Button secondary onPress={() => action.run(async () => {
            const origin = Constants.expoConfig?.extra?.customerOrigin;
            if (!origin) throw new Error('Cần cấu hình MOON_CUSTOMER_URL để tạo đường dẫn gọi món.');
            const url = new URL('/order/table/' + id, origin);
            if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('Địa chỉ web khách hàng không hợp lệ.');
            return { name: entry.tableName, url: url.href };
          }, '', setQr)}>QR bàn</Button>}
          {!recycle && !protectedRole && can('UPDATE') && <Button secondary onPress={() => edit(entry)}>Sửa</Button>}
          {!recycle && kind === 'products' && can('UPDATE') && <Button secondary onPress={() => setStock({
            id, title: entry.name, before: entry.stockQuantity, value: String(entry.stockQuantity ?? 0),
          })}>Tồn kho</Button>}
          {!recycle && !protectedRole && kind === 'users' && can('LOCK') && <Button secondary disabled={action.pending}
            onPress={() => action.run(() => api(path + '/' + id + '/status?isActive=' + (entry.isActive === false), { method: 'PATCH' }),
              'Đã cập nhật trạng thái.')}>{entry.isActive === false ? 'Mở khóa' : 'Khóa'}</Button>}
          {recycle && can('DELETE') && <Button secondary disabled={action.pending} onPress={() => action.run(() =>
            api(path + '/' + id + '/restore', { method: 'PATCH' }), 'Đã khôi phục.')}>Khôi phục</Button>}
          {!protectedRole && can('DELETE') && <Button secondary onPress={() => setConfirm({ id, name: entry[key] ?? entry.name })}>{recycle ? 'Xóa vĩnh viễn' : 'Xóa'}</Button>}
        </Row></View>
      </Card>;
    })}
    {draft && <Sheet title={(draft.id ? 'Sửa ' : 'Thêm ') + title.toLowerCase()} onClose={() => setDraft(null)}>
      {fields.filter(([name]) => !(name === 'stockQuantity' && draft.id)).map(([name, label, type]) => <Field key={name} text={label}
        value={draft[name]} onChangeText={(value) => { if (type !== 'number' || /^\d{0,12}$/.test(value)) setDraft({ ...draft, [name]: value }); }}
        keyboardType={type === 'number' ? 'number-pad' : 'default'} multiline={type === 'long'} secureTextEntry={type === 'password'} />)}
      {image && <ImageField image={draft.image} onChange={(asset) => setDraft({ ...draft, image: asset })} />}
      {kind === 'areas' && draft.imageUrl && <Choice selected={draft.removeImage} onPress={() => setDraft({ ...draft, removeImage: !draft.removeImage })}>Gỡ ảnh khu vực</Choice>}
      {kind === 'products' && <ProductFields draft={draft} setDraft={setDraft} api={api} profile={profile} />}
      {['products', 'toppings'].includes(kind) && <Choice selected={draft.isAvailable} onPress={() => setDraft({ ...draft, isAvailable: !draft.isAvailable })}>Đang bán</Choice>}
      {kind === 'users' && !draft.id && <Row>{['WAITER', 'CASHIER', 'BARISTA', 'CUSTOMER'].map((role) =>
        <Choice key={role} selected={draft.roleName === role} onPress={() => setDraft({ ...draft, roleName: role })}>{roleNames[role]}</Choice>)}</Row>}
      {kind === 'users' && draft.id && canChangeUserRole && <>
        <Label>Vai trò</Label>
        <Row>{userRoleOptions.map((role) => <Choice key={role} selected={draft.roleName === role}
          onPress={() => setDraft({ ...draft, roleName: role })}>{roleNames[role] ?? role}</Choice>)}</Row>
      </>}
      <ActionNotice action={action} />
      <Button disabled={action.pending || !draft[key]?.trim() || (kind === 'products' && (!draft.categoryIds.length || draft.sizes.some((size) => !size.sizeName.trim() || size.price === '')))}
        onPress={save}>Lưu thông tin</Button>
    </Sheet>}
    {stock && <Sheet title={stock.title} onClose={() => setStock(null)}>
      <Field text="Tồn kho mới" value={stock.value} keyboardType="number-pad" onChangeText={(value) => {
        if (/^\d{0,9}$/.test(value)) setStock({ ...stock, value });
      }} />
      <ActionNotice action={action} />
      <Button disabled={action.pending || !stock.value} onPress={() => action.run(() => api(path + '/' + stock.id + '/stock', {
        method: 'PATCH', body: { stockQuantity: Number(stock.value), expectedStockQuantity: stock.before },
      }), 'Đã cập nhật tồn kho.', () => setStock(null))}>Lưu tồn kho</Button>
    </Sheet>}
    {confirm && <Sheet title="Xác nhận xóa" onClose={() => setConfirm(null)}>
      <Body>{confirm.name}</Body><ActionNotice action={action} />
      <Button disabled={action.pending} onPress={() => action.run(() => api(path + '/' + confirm.id + (recycle ? '/permanent' : ''),
        { method: 'DELETE' }), 'Đã xóa.', () => setConfirm(null))}>Xác nhận xóa</Button>
    </Sheet>}
    {qr && <Sheet title={'QR gọi món · ' + qr.name} onClose={() => setQr(null)}>
      <QrCode value={qr.url} label={'Mã QR gọi món ' + qr.name} />
      <Body>{qr.url}</Body>
      <Button secondary onPress={() => action.run(() => Share.share({ title: qr.name, message: qr.url }))}>Chia sẻ đường dẫn</Button>
      <ActionNotice action={action} />
    </Sheet>}
  </Scene>;
}

export default function Management({ api, profile, icon }) {
  const [section, setSection] = useState(null);
  const [area, setArea] = useState(null);
  const has = (permission) => profile.permissions?.includes(permission);
  const entities = Object.entries(descriptors).filter(([id, value]) => id !== 'tables'
    && (!value.permissions || has(value.permissions + '_VIEW') || (id === 'products' && has('PRODUCT_MANAGE'))))
    .map(([id, value]) => ({ id, label: value.title }));
  const tools = [...entities,
    ...(has('SCHEDULE_VIEW') ? [{ id: 'schedules', label: 'Lịch làm & lương' }] : []),
    ...(has('VOUCHER_VIEW') || has('COMBO_VIEW') ? [{ id: 'promotions', label: 'Khuyến mãi & combo' }] : []),
    ...(has('FEEDBACK_VIEW') || has('FEEDBACK_MANAGE') ? [{ id: 'reviews', label: 'Đánh giá' }] : []),
    ...(profile.roleName === 'OWNER' ? [{ id: 'wifi', label: 'Wi-Fi tại quán' }, { id: 'audit', label: 'Nhật ký hoạt động' }] : []),
    ...(has('NEWS_MANAGE') || has('NEWS_VIEW') || has('STAFF_NEWS') ? [{ id: 'news', label: 'Tin tức' }] : []),
  ];
  const groups = [
    { id: 'catalog', title: 'Thực đơn & không gian', caption: 'Khu vực, bàn, món và các lựa chọn đi kèm', ids: ['areas', 'products', 'categories', 'toppings', 'ranks'] },
    { id: 'people', title: 'Nhân sự & lịch làm', caption: 'Tài khoản, lịch ca và bảng lương', ids: ['users', 'schedules'] },
    { id: 'guest', title: 'Khách hàng & nội dung', caption: 'Ưu đãi, đánh giá và tin tức của quán', ids: ['promotions', 'reviews', 'news'] },
    { id: 'settings', title: 'Thiết lập & nhật ký', caption: 'Cấu hình mạng quán và theo dõi thao tác', ids: ['wifi', 'audit'] },
  ].map((group) => ({ ...group, tiles: group.ids.flatMap((id) => {
    const tile = tools.find((entry) => entry.id === id);
    return tile ? [tile] : [];
  }) })).filter((group) => group.tiles.length);
  return <Scene key={section ?? 'management'}>
    {section ? <>
      <BackButton label={area ? 'Khu vực' : 'Quản lý quán'} onPress={() => {
        if (area) setArea(null);
        else setSection(null);
      }} />
      {section === 'news' ? <NewsDesk api={api} management /> :
        section === 'schedules' ? <ManagerSchedule api={api} profile={profile} /> :
          section === 'promotions' ? <Promotions api={api} profile={profile} /> :
            section === 'reviews' ? <Reviews api={api} profile={profile} /> :
              section === 'wifi' ? <StoreNetwork api={api} /> : section === 'audit' ? <AuditLogs api={api} /> :
          <EntityBoard key={area?.id ?? section} kind={area ? 'tables' : section} initialArea={area} api={api} profile={profile}
            icon={icon} onArea={section === 'areas' && !area ? setArea : undefined} />}
    </> : <ManagementLanding groups={groups} tools={tools} profile={profile} onSelect={setSection} />}
  </Scene>;
}
