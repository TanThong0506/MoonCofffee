export { getApiErrorMessage as extractErrorMessage } from '../../../../api/apiErrors';


export { resolveWsEndpoint } from '../../../../api/serverUrls';

export const extractArrayData = (res) => {
  if (!res) return [];
  let data = res;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      return [];
    }
  }
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.data)) return data.data.data;
  if (Array.isArray(data?.result)) return data.result;
  if (Array.isArray(data?.data?.result)) return data.data.result;
  return [];
};


export const formatOrderTime = (timeStr) => {
  if (!timeStr) return '';
  try {
    const d = new Date(timeStr);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
};

export const formatBookingDateTime = (timeStr) => {
  if (!timeStr) return '';
  try {
    const d = new Date(timeStr);
    if (isNaN(d.getTime())) return '';
    const time = d.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const date = d.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
    });
    return `${time} (${date})`;
  } catch {
    return '';
  }
};

export const resolveBookingStatusLabel = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'APPROVED') return 'Đã duyệt • Chờ khách tới';
  if (s === 'PENDING') return 'Chờ duyệt đặt bàn';
  if (s === 'COMPLETED') return 'Khách đã nhận bàn';
  return status || 'Đặt trước';
};

export const resolveItemStatusBadge = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'PENDING') {
    return {
      label: 'Chờ làm',
      cls: 'bg-amber-100 text-amber-800 border-amber-200',
    };
  }
  if (s === 'PREPARING') {
    return {
      label: 'Đang pha',
      cls: 'bg-blue-100 text-blue-800 border-blue-200',
    };
  }
  if (s === 'COMPLETED') {
    return {
      label: 'Xong • Chờ bưng',
      cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    };
  }
  if (s === 'SERVED') {
    return {
      label: 'Đã phục vụ',
      cls: 'bg-slate-100 text-slate-700 border-slate-200',
    };
  }
  return {
    label: s,
    cls: 'bg-slate-100 text-slate-600 border-slate-200',
  };
};

export const PRESET_REASONS = [
  'Hết nguyên liệu pha chế',
  'Máy pha/thiết bị bị lỗi',
  'Món không thể thực hiện được',
  'Khác',
];
