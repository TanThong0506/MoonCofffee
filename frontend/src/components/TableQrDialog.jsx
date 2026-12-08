import { useEffect, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import { getCustomerTableUrl, getLocalNetworks, isLoopbackHost } from '../api/localNetworks';

export default function TableQrDialog({ table, onClose }) {
  const dialog = useRef(null);
  const [result, setResult] = useState(null);
  const [copyStatus, setCopyStatus] = useState('');
  const [localNetworks, setLocalNetworks] = useState(null);
  const [selectedAddress, setSelectedAddress] = useState('');
  const name = table.tableName || 'Bàn ' + table.id;
  const siteOrigin = import.meta.env.VITE_CUSTOMER_URL?.trim() || window.location.origin;
  const useLan = import.meta.env.DEV && URL.canParse(siteOrigin) && isLoopbackHost(new URL(siteOrigin).hostname);
  const address = useLan ? selectedAddress || localNetworks?.[0]?.address : undefined;
  const resolvingLan = useLan && localNetworks === null;
  const current = result?.address === address && !resolvingLan ? result : null;

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  useEffect(() => {
    if (!useLan) return;
    const controller = new AbortController();
    getLocalNetworks(controller.signal).then((networks) => {
      if (!controller.signal.aborted) setLocalNetworks(networks);
    }).catch(() => {
      if (!controller.signal.aborted) setLocalNetworks([]);
    });
    return () => controller.abort();
  }, [useLan]);

  useEffect(() => {
    if (resolvingLan) return;
    let active = true;
    async function generate() {
      try {
        const url = getCustomerTableUrl(table.id, siteOrigin, address);
        const { default: qr } = await import('qrcode');
        const dataUrl = await qr.toDataURL(url, { width: 640, margin: 4, errorCorrectionLevel: 'M' });
        if (active) setResult({ address, url, dataUrl });
      } catch (error) {
        if (active) setResult({ address, error: error.message || 'Chưa tạo được mã QR.' });
      }
    }
    void generate();
    return () => { active = false; };
  }, [table.id, siteOrigin, address, resolvingLan]);

  useEffect(() => {
    if (!copyStatus) return;
    const timer = window.setTimeout(() => setCopyStatus(''), 3500);
    return () => window.clearTimeout(timer);
  }, [copyStatus]);

  return (
    <dialog ref={dialog} aria-labelledby="table-qr-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="m-auto w-[min(92vw,24rem)] rounded-2xl border border-slate-700 bg-slate-900 p-0 text-slate-100 shadow-2xl backdrop:bg-black/55">
      <div className="p-5">
        <header className="flex items-center justify-between gap-3">
          <h2 id="table-qr-title" className="text-lg font-bold">QR gọi món · {name}</h2>
          <button type="button" onClick={onClose} aria-label="Đóng mã QR" className="rounded-lg p-2 hover:bg-slate-800"><X size={18} /></button>
        </header>
        {useLan && localNetworks?.length > 1 && <label className="mt-3 block space-y-1 text-sm text-slate-300">
          <span>Mạng điện thoại đang dùng</span>
          <select value={address} onChange={(event) => { setSelectedAddress(event.target.value); setCopyStatus(''); }}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-sm text-slate-100">
            {localNetworks.map((network) => <option key={network.address} value={network.address}>{network.name} · {network.address}</option>)}
          </select>
        </label>}
        {current?.error ? <p role="alert" className="mt-4 text-rose-300">{current.error}</p> : current ? (
          <div className="mt-3 space-y-4">
            <img alt={'Mã QR gọi món cho ' + name} src={current.dataUrl} className="mx-auto w-full max-w-64 rounded-xl" />
            <label className="block space-y-1 text-sm text-slate-300">
              <span>Đường dẫn gọi món</span>
              <input readOnly value={current.url} onFocus={(event) => event.currentTarget.select()}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-sm text-slate-100" />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <a href={current.dataUrl} download={`coffee-ban-${table.id}.png`}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-3 py-2 text-sm font-bold text-slate-950">
                <Download size={16} /> Tải mã QR
              </a>
              <button type="button" className="rounded-lg border border-slate-700 px-3 py-2 text-sm" onClick={async () => {
                try {
                  await navigator.clipboard.writeText(current.url);
                  setCopyStatus('Đã sao chép.');
                } catch {
                  setCopyStatus('Có thể sao chép trực tiếp từ ô đường dẫn.');
                }
              }}>Sao chép đường dẫn</button>
            </div>
            {copyStatus && <p role="status" className="text-sm text-slate-300">{copyStatus}</p>}
          </div>
        ) : <p role="status" className="mt-4 text-sm text-slate-300">Đang tạo mã QR…</p>}
      </div>
    </dialog>
  );
}
