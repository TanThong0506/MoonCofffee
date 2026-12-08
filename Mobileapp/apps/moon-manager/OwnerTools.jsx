import { useCallback, useState } from 'react';
import { ActionNotice, Body, bookingTime, Button, Card, Field, Heading, Label, LoadState, query, rows, Scene, useAction, useResource } from '@moon-coffee/mobile-common';

export function StoreNetwork({ api }) {
  const path = '/admin/network-settings';
  const resource = useResource(useCallback((signal) => api(path, { signal }), [api]));
  const [networks, setNetworks] = useState(null);
  const action = useAction(resource.refresh);
  return <Scene>
    <Heading>Wi-Fi tại quán</Heading>
    <LoadState resource={resource} /><ActionNotice action={action} />
    {resource.data && <Card>
      <Label>IP máy chủ nhìn thấy · {resource.data.clientIp}</Label>
      <Field text="IP hoặc dải CIDR, mỗi dòng một mục" value={networks ?? resource.data.networks.join('\n')}
        onChangeText={setNetworks} autoCapitalize="none" multiline placeholder="192.168.1.0/24" />
      <Button disabled={networks == null || action.pending} onPress={() => action.run(() =>
        api(path, { method: 'PUT', body: { networks } }), 'Đã cập nhật mạng của quán.', () => setNetworks(null))}>Lưu Wi-Fi</Button>
    </Card>}
  </Scene>;
}

export function AuditLogs({ api }) {
  const [page, setPage] = useState(0);
  const [q, setQ] = useState('');
  const [keyword, setKeyword] = useState('');
  const load = useCallback((signal) => api('/admin/audit-logs' + query({ keyword, page, size: 20 }), { signal }), [api, page, keyword]);
  const view = useResource(load);
  return <Scene>
    <Heading>Nhật ký hoạt động</Heading>
    <Field text="Từ khóa" value={q} onChangeText={setQ} />
    <Button secondary onPress={() => { setPage(0); setKeyword(q.trim()); }}>Tìm hoạt động</Button>
    <LoadState resource={view} />
    {rows(view.data).map((entry) => <Card key={entry.id}>
      <Heading>{entry.userName ?? entry.actorName ?? 'MOON COFFEE'}</Heading>
      <Body>{entry.description ?? entry.message ?? entry.action}</Body>
      <Label>{bookingTime(entry.createdAt ?? entry.timestamp)}</Label>
    </Card>)}
    {page > 0 && <Button secondary disabled={view.pending} onPress={() => setPage(page - 1)}>Trang trước</Button>}
    {(view.data?.hasMore ?? (view.data?.totalPages != null ? page + 1 < view.data.totalPages : rows(view.data).length === 20)) &&
      <Button secondary disabled={view.pending} onPress={() => setPage(page + 1)}>Trang sau</Button>}
  </Scene>;
}
