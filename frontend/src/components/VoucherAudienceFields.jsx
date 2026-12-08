import { Check } from 'lucide-react';
import { rankLabel } from '../utils/membership';
import { isGuestOnlyVoucher, voucherRanks } from '../utils/voucherAudience';

export function VoucherAudienceBadge({ voucher }) {
  const ranks = voucherRanks(voucher);
  let labels = ranks.map(rankLabel);
  if (!ranks.length) {
    if (voucher.targetAll === false) labels = ['Chưa chọn hạng'];
    else if (isGuestOnlyVoucher(voucher)) labels = ['Khách vãng lai'];
    else if (voucher.voucherScope === 'FIRST_REGISTER') labels = ['Tất cả hạng · Đơn đầu tiên'];
    else if (voucher.allowGuest === false) labels = ['Khách có tài khoản'];
    else labels = ['Tất cả khách'];
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {labels.map((label, index) => (
        <span key={ranks[index] ?? label} className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-bold text-amber-400">
          {label}
        </span>
      ))}
    </div>
  );
}

export function VoucherAudienceFields({ form, ranks, updateAudience, error }) {
  const configuredRanks = new Set(ranks.map(({ rankName }) => rankName));
  const options = [...new Set([...configuredRanks, ...form.targetRanks])];
  const firstOrder = form.voucherScope === 'FIRST_REGISTER';
  const optionsWithAll = [{ key: 'ALL', label: firstOrder ? 'Tất cả hạng' : 'Tất cả khách' },
    ...options.map((rank) => ({
      key: rank,
      label: configuredRanks.has(rank) ? rankLabel(rank) : `${rankLabel(rank)} (đã xóa)`,
    }))];

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-bold text-slate-300">Đối tượng áp dụng</legend>
      <div className="flex flex-wrap gap-2">
        {optionsWithAll.map(({ key, label }) => {
          const isAll = key === 'ALL';
          const selected = isAll ? form.targetAll === true : form.targetRanks.includes(key);
          return (
            <button
              key={key}
              type="button"
              aria-pressed={selected}
              onClick={() => updateAudience(isAll, isAll ? [] : selected
                ? form.targetRanks.filter((rank) => rank !== key)
                : [...form.targetRanks, key])}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-500 ${selected
                ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-500/60'}`}
            >
              {selected && <Check size={14} aria-hidden="true" />}
              {label}
            </button>
          );
        })}
      </div>
      {error ? <p role="alert" className="text-xs text-rose-400">{error}</p> : (
        <p className="text-xs text-slate-400">
          {form.targetAll === null ? 'Voucher đang dùng đối tượng cũ. Chọn bên trên để đổi phạm vi áp dụng.'
            : firstOrder ? 'Áp dụng cho đơn đầu tiên sau khi đăng ký.'
            : form.targetAll ? 'Bao gồm khách vãng lai.' : 'Có thể chọn nhiều hạng thành viên.'}
        </p>
      )}
    </fieldset>
  );
}
