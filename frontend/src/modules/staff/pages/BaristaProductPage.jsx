import { useCallback, useEffect, useRef, useState } from 'react';
import { userApi } from '../../../api/userApi';
import LoadingState from '../../../components/LoadingState';
import ActivityNotificationBell from '../../../components/ActivityNotificationBell';
import StaffActivityHeader from '../../../components/StaffActivityHeader';
import ManagerProductPage from '../../manager/pages/ManagerProductPage';

export default function BaristaProductPage() {
  const [profile, setProfile] = useState(null);
  const [loadError, setLoadError] = useState('');
  const latestRequest = useRef(0);

  const refreshProfile = useCallback(async () => {
    const request = ++latestRequest.current;
    try {
      const response = await userApi.getProfile();
      if (request !== latestRequest.current) return;
      setProfile(response?.result ?? response?.data?.data ?? response?.data ?? response);
      setLoadError('');
    } catch (error) {
      if (request !== latestRequest.current) return;
      setLoadError(error.response?.data?.error || error.response?.data?.message || 'Không tải được quyền truy cập. Vui lòng thử lại.');
    }
  }, []);
  useEffect(() => {
    void refreshProfile();
    window.addEventListener('focus', refreshProfile);
    return () => {
      latestRequest.current += 1;
      window.removeEventListener('focus', refreshProfile);
    };
  }, [refreshProfile]);

  const refreshOnPermissionChange = useCallback((entry) => {
    if (['UPDATE_BARISTA_STOCK_PERMISSION', 'UPDATE_USER_PERMISSIONS'].includes(entry.action)) void refreshProfile();
  }, [refreshProfile]);
  const staffId = profile?.id ?? profile?.userId;

  return (
    <main className="min-h-screen">
      <StaffActivityHeader title="Sản phẩm & tồn kho" rightAction={staffId ? (
        <ActivityNotificationBell key={staffId} currentUserId={staffId} variant="light" label="Nhật ký hoạt động"
          onAudit={refreshOnPermissionChange} onConnected={refreshProfile} />
      ) : null} />
      <div className="mx-auto max-w-7xl p-4 sm:p-6">
        {loadError ? (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {loadError}
          </div>
        ) : profile ? (
          <>
            {profile.permissions?.includes('BARISTA_STOCK_UPDATE') && (
              <p className="mb-3 text-sm text-slate-600">
                Nhập số lượng tồn mới ở dòng món rồi bấm Lưu. Nhập 0 khi món hết nguyên liệu. Xem các lần chỉnh ở chuông nhật ký.
              </p>
            )}
            <ManagerProductPage productEditorOnly accessContext={{ user: profile, permissions: profile.permissions ?? [] }} />
          </>
        ) : <LoadingState tone="workspace" message="Đang tải quyền xem sản phẩm…" />}
      </div>
    </main>
  );
}
