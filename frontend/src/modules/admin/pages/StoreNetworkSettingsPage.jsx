import LoadingState from '../../../components/LoadingState';
import ActionNotice from '../../../components/ActionNotice';
import { useEffect, useState } from 'react';
import { ChevronDown, Monitor, Save, Server, Wifi } from 'lucide-react';
import axiosClient from '../../../api/axiosClient';
import { getLocalNetworks, isLoopbackHost } from '../../../api/localNetworks';
import { resolveApiBaseUrl } from '../../../api/serverUrls';

const settingsPath = '/admin/network-settings';
const errorMessage = (error, fallback) => error.response?.data?.message || error.response?.data?.error || fallback;
const panelClass = 'min-w-0 rounded-2xl border border-slate-800 bg-slate-900';
const secondaryButtonClass = 'inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 px-4 text-sm font-semibold transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50';

export default function StoreNetworkSettingsPage() {
  const [networks, setNetworks] = useState('');
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [saveNotice, setSaveNotice] = useState(null);
  const [localNetwork, setLocalNetwork] = useState(null);
  const savedNetworks = settings?.networks.join('\n') ?? '';
  const changed = networks !== savedNetworks;

  useEffect(() => {
    const controller = new AbortController();
    axiosClient.get(settingsPath, { signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setSettings(result);
      setNetworks(result.networks.join('\n'));
    }).catch((err) => {
      if (!controller.signal.aborted) setError(errorMessage(err, 'Không thể tải cấu hình Wi-Fi.'));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (!import.meta.env.DEV || !isLoopbackHost(window.location.hostname)) return;
    const controller = new AbortController();
    getLocalNetworks(controller.signal).then((entries) => {
      if (!controller.signal.aborted) setLocalNetwork(entries.find((entry) => entry.range) ?? null);
    }).catch(() => {});
    return () => controller.abort();
  }, []);

  const save = async (event) => {
    event.preventDefault();
    if (!settings || !changed || saving) return;
    setSaving(true);
    setSaveNotice(null);
    try {
      const result = await axiosClient.put(settingsPath, { networks });
      setSettings(result);
      setNetworks(result.networks.join('\n'));
      setSaveNotice({ type: 'success', message: 'Đã lưu. Cấu hình có hiệu lực ngay.' });
    } catch (err) {
      setSaveNotice({ type: 'error', message: errorMessage(err, 'Không thể lưu cấu hình Wi-Fi.') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="network-settings-title" className="mx-auto w-full max-w-6xl space-y-4 text-slate-100">
      <header className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-slate-800 text-amber-500">
          <Wifi size={22} aria-hidden="true" />
        </span>
        <div>
          <h1 id="network-settings-title" className="text-xl font-bold sm:text-2xl">Wi-Fi tại quán</h1>
          <p className="mt-0.5 text-sm text-slate-400">Áp dụng cho gọi món tại bàn, mang về và chấm công.</p>
        </div>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <form onSubmit={save} aria-busy={loading || saving} className={panelClass}>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-slate-800 px-4 py-3.5 sm:px-5">
            <h2 className="text-base font-bold">Mạng được phép</h2>
            {settings && <span className="text-xs text-slate-400">{settings.networks.length} mục đã lưu</span>}
          </div>
          <div className="space-y-3 p-4 sm:p-5">
            {loading ? <LoadingState tone="workspace" variant="inline" message="Đang tải cấu hình…" /> : (
              error ? <ActionNotice type="error" message={error} transient={false}>
                <button type="button" className="mt-2 font-semibold underline underline-offset-4"
                  onClick={() => { setError(''); setLoading(true); setAttempt((value) => value + 1); }}>Thử tải lại</button>
              </ActionNotice> : <>
                <label htmlFor="network-rules" className="block text-sm font-semibold">Địa chỉ IP hoặc dải CIDR</label>
                <textarea id="network-rules" rows={5} maxLength={2048} value={networks} disabled={saving}
                  autoCapitalize="off" autoCorrect="off" spellCheck={false}
                  aria-describedby="network-settings-help" placeholder="192.168.1.0/24"
                  onChange={(event) => setNetworks(event.target.value)}
                  className="block min-h-32 w-full resize-y rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-3 font-mono text-base leading-7 text-slate-100 sm:text-sm" />
                <p id="network-settings-help" className="text-sm text-slate-400">Nhập mỗi IP hoặc dải mạng trên một dòng. Để trống nếu chỉ cho phép kết nối trực tiếp từ máy chủ qua localhost.</p>
                {localNetwork && <button type="button" className={secondaryButtonClass}
                  disabled={saving || networks.split(/[,\s]+/).includes(localNetwork.range)}
                  onClick={() => setNetworks((current) => [current.trim(), localNetwork.range].filter(Boolean).join('\n'))}>
                  Thêm mạng {localNetwork.name} · {localNetwork.range}
                </button>}
              </>
            )}
          </div>
          {settings && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 px-4 py-3.5 sm:px-5">
            <span className="text-xs text-slate-400" role="status">{changed ? 'Có thay đổi chưa lưu' : 'Cấu hình có hiệu lực ngay khi lưu'}</span>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              <button type="button" disabled={!changed || saving} onClick={() => setNetworks(savedNetworks)}
                className={`${secondaryButtonClass} flex-1 sm:flex-none`}>Hoàn tác</button>
              <button type="submit" disabled={!changed || saving}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none">
                <Save size={16} aria-hidden="true" /> {saving ? 'Đang lưu…' : 'Lưu cấu hình'}
              </button>
            </div>
          </div>}
        </form>

        <aside aria-labelledby="network-connection-title" className={panelClass}>
          <h2 id="network-connection-title" className="border-b border-slate-800 px-4 py-3.5 text-base font-bold sm:px-5">Kết nối hiện tại</h2>
          <dl className="divide-y divide-slate-800 px-4 sm:px-5">
            <div className="flex items-start gap-3 py-3.5">
              <Monitor size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-amber-500" />
              <div className="min-w-0">
                <dt className="text-sm font-medium">IP thiết bị đang mở trang</dt>
                <dd className="mt-1 break-all font-mono text-sm text-slate-400">{settings?.clientIp || '—'}</dd>
              </div>
            </div>
            <div className="flex items-start gap-3 py-3.5">
              <Server size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-amber-500" />
              <div className="min-w-0">
                <dt className="text-sm font-medium">Địa chỉ API</dt>
                <dd className="mt-1 break-all font-mono text-sm text-slate-400">{resolveApiBaseUrl()}</dd>
              </div>
            </div>
          </dl>
          <details className="group border-t border-slate-800">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-semibold text-amber-500 hover:bg-slate-950 sm:px-5 [&::-webkit-details-marker]:hidden">
              Cách chọn dải Wi-Fi <ChevronDown size={16} aria-hidden="true" className="shrink-0 motion-safe:transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-2 px-4 pb-4 text-sm leading-relaxed text-slate-400 sm:px-5">
              <p>Khi chạy nội bộ, dùng dải IP của thiết bị trên Wi-Fi quán. Ví dụ, mạng <code>192.168.1.x</code> có subnet mask <code>255.255.255.0</code> thì nhập <code>192.168.1.0/24</code>.</p>
              <p>Khi máy chủ đặt ngoài quán, nhập địa chỉ IP mà máy chủ nhận được từ khách kết nối Wi-Fi quán.</p>
            </div>
          </details>
        </aside>
      </div>
      {saveNotice && <ActionNotice {...saveNotice} noticeKey={saveNotice} floating />}
    </section>
  );
}
