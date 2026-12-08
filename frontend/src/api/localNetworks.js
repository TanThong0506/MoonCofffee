export function isLoopbackHost(hostname) {
  return hostname === 'localhost' || hostname === '[::1]' || /^127\./.test(hostname);
}

export async function getLocalNetworks(signal) {
  const response = await fetch('/__mooncoffee/lan-networks', { signal, cache: 'no-store' });
  if (!response.ok) return [];
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

export function getCustomerTableUrl(id, siteOrigin, lanAddress) {
  const tableId = Number(id);
  if (!Number.isSafeInteger(tableId) || tableId < 1) throw new Error('Mã bàn không hợp lệ.');
  const url = new URL(`/order/table/${tableId}`, siteOrigin);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Địa chỉ website khách hàng không hợp lệ.');
  }
  if (isLoopbackHost(url.hostname) && lanAddress) url.hostname = lanAddress;
  if (isLoopbackHost(url.hostname)) throw new Error('Hãy mở trang quản trị bằng IP Wi-Fi của máy hoặc cấu hình địa chỉ website khách để tạo mã QR dùng trên điện thoại.');
  return url.href;
}
