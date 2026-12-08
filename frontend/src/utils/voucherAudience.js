export function voucherRanks(voucher) {
  if (Array.isArray(voucher.targetRanks)) return [...voucher.targetRanks].sort();
  const rank = String(voucher.targetRank ?? '').trim().toUpperCase();
  return rank && rank !== 'ALL' && rank !== 'GUEST' ? [rank] : [];
}

export function isGuestOnlyVoucher(voucher) {
  return String(voucher.targetRank ?? '').trim().toUpperCase() === 'GUEST' && !voucherRanks(voucher).length;
}

export function hasLegacyVoucherAudience(voucher) {
  return isGuestOnlyVoucher(voucher) || (
    !voucherRanks(voucher).length && voucher.allowGuest === false && voucher.voucherScope !== 'FIRST_REGISTER'
  );
}

export function voucherAudienceMatches(voucher, filter) {
  if (filter === 'ALL_RANKS') return true;
  if (isGuestOnlyVoucher(voucher)) return false;

  const ranks = voucherRanks(voucher);
  if (filter === 'ALL') return !ranks.length && voucher.allowGuest !== false && voucher.voucherScope !== 'FIRST_REGISTER';
  return !ranks.length || ranks.includes(filter);
}
