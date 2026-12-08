import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { adminRankApi } from '../../../api/admin/adminRankApi';
import { getApiErrorMessage } from '../../../api/apiErrors';
import { useActionDialog } from '../../../components/ActionDialog';
import LoadingState from '../../../components/LoadingState';
import { formatPoints, rankLabel } from '../../../utils/membership';

const emptyRank = { id: null, rankName: '', minPoints: '0', discountPercent: '0' };
const inputClass = 'mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm';

export default function RankConfigurationDialog({ onClose, onChanged }) {
  const ask = useActionDialog();
  const [ranks, setRanks] = useState(null);
  const [form, setForm] = useState(emptyRank);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    adminRankApi.getAll().then((data) => {
      if (active) setRanks(data);
    }).catch((err) => {
      if (active) setError(getApiErrorMessage(err, 'Chưa tải được danh sách hạng.'));
    });
    return () => { active = false; };
  }, []);

  const refresh = async () => {
    setRanks(await adminRankApi.getAll());
    await onChanged();
  };

  const save = async (event) => {
    event.preventDefault();
    const minPoints = Number(form.minPoints);
    const discountPercent = Number(form.discountPercent);
    if (!form.rankName.trim() || form.minPoints === '' || !Number.isSafeInteger(minPoints) || minPoints < 0 || minPoints > 2147483647) {
      setError('Nhập tên hạng và mốc điểm nguyên hợp lệ.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = { rankName: form.rankName.trim(), minPoints, discountPercent };
      if (form.id) await adminRankApi.update(form.id, payload);
      else await adminRankApi.create(payload);
      setForm(emptyRank);
      await refresh();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Chưa lưu được hạng.'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (rank) => {
    const confirmed = await ask({
      title: 'Xóa hạng ' + rankLabel(rank.rankName),
      message: 'Hạng khách sẽ tự tính lại. Voucher dành riêng cho hạng này sẽ được tắt.',
      confirmLabel: 'Xóa hạng',
      danger: true,
    });
    if (!confirmed) return;
    setSaving(true);
    setError('');
    try {
      await adminRankApi.delete(rank.id);
      if (form.id === rank.id) setForm(emptyRank);
      await refresh();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Chưa xóa được hạng.'));
    } finally {
      setSaving(false);
    }
  };

  const edit = (rank) => {
    setError('');
    setForm({ ...rank, minPoints: String(rank.minPoints), discountPercent: String(rank.discountPercent ?? 0) });
  };

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/60 p-4">
      <section aria-modal="true" role="dialog" aria-labelledby="membership-config-title"
        className="w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-xl sm:p-6">
        <header className="flex justify-between gap-4">
          <div>
            <h2 id="membership-config-title" className="text-lg font-bold">Mốc điểm thành viên</h2>
            <p className="mt-1 text-sm text-slate-400">Mỗi 50.000 ₫ thanh toán được 1 điểm. Phần tiền dư cộng dồn sang lần sau.</p>
          </div>
          <button type="button" aria-label="Đóng" disabled={saving} onClick={onClose} className="self-start p-2"><X size={18} /></button>
        </header>
        <form onSubmit={save} className="my-5 grid gap-3 sm:grid-cols-3">
          <label className="text-xs font-semibold">Tên hạng
            <input required maxLength={50} className={inputClass} value={form.rankName}
              onChange={(event) => setForm({ ...form, rankName: event.target.value })} placeholder="VD: Bạch kim" />
          </label>
          <label className="text-xs font-semibold">Điểm tối thiểu
            <input required type="number" min="0" max="2147483647" step="1" className={inputClass}
              value={form.minPoints} onChange={(event) => setForm({ ...form, minPoints: event.target.value })} />
          </label>
          <label className="text-xs font-semibold">Ưu đãi (%)
            <input type="number" min="0" max="100" step="1" className={inputClass}
              value={form.discountPercent} onChange={(event) => setForm({ ...form, discountPercent: event.target.value })} />
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-3">
            <button type="submit" disabled={saving || ranks == null}
              className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 disabled:opacity-50">
              {form.id ? 'Lưu hạng' : 'Thêm hạng'}
            </button>
            {form.id && <button type="button" disabled={saving} onClick={() => setForm(emptyRank)} className="px-3 text-sm">Hủy sửa</button>}
          </div>
        </form>
        {error && <p role="alert" className="mb-4 rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-500">{error}</p>}
        {ranks == null && !error && <LoadingState message="Đang tải các hạng…" />}
        {ranks?.length === 0 && <p className="text-sm text-slate-400">Chưa có hạng nào.</p>}
        <ul className="divide-y divide-slate-700/60">
          {ranks?.map(rank => (
            <li key={rank.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <div>
                <strong>{rankLabel(rank.rankName)}</strong>
                <p className="text-slate-400">Từ {formatPoints(rank.minPoints)} · Ưu đãi {rank.discountPercent ?? 0}%</p>
              </div>
              <div className="flex gap-1.5">
                <button type="button" disabled={saving} onClick={() => edit(rank)} className="rounded-lg border border-slate-700 px-3 py-1.5">Sửa</button>
                <button type="button" disabled={saving} onClick={() => remove(rank)} className="rounded-lg px-3 py-1.5 text-rose-500">Xóa</button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
