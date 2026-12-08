const rankLabels = { BRONZE: 'Đồng', SILVER: 'Bạc', GOLD: 'Vàng', DIAMOND: 'Kim cương', PLATINUM: 'Bạch kim' };
const pointsFormat = new Intl.NumberFormat('vi-VN');

export function rankLabel(rank) {
  return rankLabels[String(rank ?? '').trim().toUpperCase()] ?? (rank || 'Chưa xếp hạng');
}

export function formatPoints(points) {
  return pointsFormat.format(Number(points) || 0) + ' điểm';
}

export function getMembershipRank(profile, fallback = null) {
  const rank = profile?.membershipRank;
  return [typeof rank === 'string' ? rank : rank?.rankName, profile?.rankName, profile?.rank]
    .find((value) => typeof value === 'string' && value.trim())
    ?.trim() ?? fallback;
}
