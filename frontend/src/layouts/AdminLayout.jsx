import { STORE_NAME } from '../config/storeBrand';
import BrandMark from '../components/BrandMark';
import LoadingState from '../components/LoadingState';
import WorkspaceTools from './WorkspaceTools';
import React, { useState, useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Users, Coffee, Newspaper, Map,
  Ticket, MessageSquare, Activity, Calendar, ShieldCheck, History, Wifi, X
} from 'lucide-react';
import { userApi } from '../api/userApi';
import { readSessionToken } from '../modules/auth/authSession';

const AdminLayout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState(JSON.parse(localStorage.getItem('user_info') || '{}'));
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => { setNavOpen(false); }, [location.pathname]);

  useEffect(() => {
    if (!navOpen) return;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setNavOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [navOpen]);

  useEffect(() => {
    const fetchLatestProfile = async () => {
      const token = readSessionToken();
      if (!token) return;
      try {
        const res = await userApi.getProfile();
        if (token !== readSessionToken()) return;
        const userData = res?.user || res || {};
        const updatedUser = { ...user, ...userData };

        setUser(updatedUser);
        localStorage.setItem('user_info', JSON.stringify(updatedUser));
      } catch (error) {
        console.error("Không thể đồng bộ profile:", error);
      }
    };

    fetchLatestProfile();

    const handleProfileUpdate = () => {
      const latestUser = JSON.parse(localStorage.getItem('user_info') || '{}');
      setUser(latestUser);
    };

    window.addEventListener('profileUpdated', handleProfileUpdate);
    window.addEventListener('authChange', handleProfileUpdate);

    return () => {
      window.removeEventListener('profileUpdated', handleProfileUpdate);
      window.removeEventListener('authChange', handleProfileUpdate);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const rawRole = (
    typeof user?.role === 'string'
      ? user.role
      : (user?.role?.roleName || user?.roleName || '')
  ).toUpperCase().replace(/^ROLE_/, '');

  const isAdminOrOwner = rawRole === 'ADMIN' || rawRole === 'OWNER';



  const isDashboardActive = location.pathname.includes('/dashboard') ||
                            location.pathname.includes('/revenue-report') ||
                            location.pathname.includes('/top-products-report');

  return (
    <div className="admin-layout min-h-dvh bg-[#0B0F19] text-slate-100 flex font-sans selection:bg-amber-500/30">
      <button type="button" aria-label="Đóng menu điều hướng" aria-hidden={!navOpen} tabIndex={navOpen ? 0 : -1}
        data-open={navOpen} onClick={() => setNavOpen(false)}
        className="workspace-drawer-backdrop fixed inset-0 z-40 bg-black/70 lg:hidden" />

      {/* SIDEBAR */}
      <aside id="admin-navigation" data-open={navOpen}
        className="workspace-drawer fixed inset-y-0 left-0 z-50 flex w-[min(18rem,calc(100vw-3rem))] shrink-0 flex-col justify-between overflow-y-auto border-r border-slate-800 bg-slate-950 p-4 lg:sticky lg:top-0 lg:h-dvh lg:w-64">
        <div>
          <button type="button" aria-label="Đóng menu" onClick={() => setNavOpen(false)}
            className="absolute right-3 top-3 grid size-11 place-items-center rounded-xl text-slate-300 hover:bg-slate-800 lg:hidden"><X size={20} /></button>
          <div className="flex items-center gap-3 text-amber-500 font-bold text-2xl mb-8 px-2 cursor-pointer" onClick={() => navigate('/admin/dashboard')}>
            <BrandMark className="size-10 shrink-0" />
            <span className="text-lg">{STORE_NAME}</span>
          </div>

          <nav className="space-y-2">
            <a
              href="/admin/dashboard"
              onClick={(e) => { e.preventDefault(); navigate('/admin/dashboard'); }}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition ${isDashboardActive ? 'bg-amber-500 text-slate-950 font-bold shadow-lg shadow-amber-500/20' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}
            >
              <LayoutDashboard size={20} /> Tổng quan
            </a>

            <a
              href="/admin/users"
              onClick={(e) => { e.preventDefault(); navigate('/admin/users'); }}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition font-medium ${location.pathname.includes('/users') ? 'bg-amber-500 text-slate-950 font-bold shadow-lg shadow-amber-500/20' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}
            >
              <Users size={20} /> Quản lý Nhân sự
            </a>

            <a
              href="/admin/permissions"
              onClick={(e) => { e.preventDefault(); navigate('/admin/permissions'); }}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition font-medium ${location.pathname.includes('/permissions') ? 'bg-amber-500 text-slate-950 font-bold shadow-lg shadow-amber-500/20' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}
            >
              <ShieldCheck size={20} /> Phân quyền
            </a>

            <a
              href="/admin/schedules"
              onClick={(e) => { e.preventDefault(); navigate('/admin/schedules'); }}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition font-medium ${location.pathname.includes('/schedules') ? 'bg-amber-500 text-slate-950 font-bold shadow-lg shadow-amber-500/20' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}
            >
              <Calendar size={20} /> Quản lý Lịch làm
            </a>

            <a
              href="/admin/products"
              onClick={(e) => { e.preventDefault(); navigate('/admin/products'); }}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition font-medium ${location.pathname.includes('/products') ? 'bg-amber-500 text-slate-950 font-bold shadow-lg shadow-amber-500/20' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}
            >
              <Coffee size={20} /> Quản lý Thực đơn
            </a>

            <a
              href="/admin/vouchers"
              onClick={(e) => { e.preventDefault(); navigate('/admin/vouchers'); }}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition font-medium ${location.pathname.includes('/vouchers') ? 'bg-amber-500 text-slate-950 font-bold shadow-lg shadow-amber-500/20' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}
            >
              <Ticket size={20} /> Quản lý Khuyến mãi
            </a>

            <a
              href="/admin/feedbacks"
              onClick={(e) => { e.preventDefault(); navigate('/admin/feedbacks'); }}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition font-medium ${location.pathname.includes('/feedbacks') ? 'bg-amber-500 text-slate-950 font-bold shadow-lg shadow-amber-500/20' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}
            >
              <MessageSquare size={20} /> Quản lý Đánh giá
            </a>

            <a
              href="/admin/news"
              onClick={(e) => { e.preventDefault(); navigate('/admin/news'); }}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition font-medium ${location.pathname.includes('/news') ? 'bg-amber-500 text-slate-950 font-bold shadow-lg shadow-amber-500/20' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}
            >
              <Newspaper size={20} /> Quản lý Tin tức
            </a>

            <a
              href="/admin/areas-tables"
              aria-current={location.pathname === '/admin/areas-tables' ? 'page' : undefined}
              onClick={(e) => { e.preventDefault(); navigate('/admin/areas-tables'); }}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition font-medium ${location.pathname.includes('/areas-tables') ? 'bg-amber-500 text-slate-950 font-bold shadow-lg shadow-amber-500/20' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}
            >
              <Map size={20} aria-hidden="true" /> Quản lý sơ đồ
            </a>
            <a href="/admin/network-settings"
              onClick={(event) => { event.preventDefault(); navigate('/admin/network-settings'); }}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition font-medium ${location.pathname.includes('/network-settings') ? 'bg-amber-500 text-slate-950 font-bold shadow-lg shadow-amber-500/20' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}>
              <Wifi size={20} /> Wi-Fi tại quán
            </a>

            <a
              href="/admin/table-activity"
              onClick={(e) => { e.preventDefault(); navigate('/admin/table-activity'); }}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition font-medium ${location.pathname.includes('/table-activity') ? 'bg-amber-500 text-slate-950 font-bold shadow-lg shadow-amber-500/20' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}
            >
              <Activity size={20} /> Hoạt động bàn
            </a>

            {isAdminOrOwner && (
              <a
                href="/admin/audit-logs"
                onClick={(e) => { e.preventDefault(); navigate('/admin/audit-logs'); }}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl transition font-medium ${location.pathname.includes('/audit-logs') ? 'bg-amber-500 text-slate-950 font-bold shadow-lg shadow-amber-500/20' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'}`}
              >
                <History size={20} /> Nhật ký hệ thống
              </a>
            )}
          </nav>
        </div>

      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="relative flex min-w-0 flex-1 flex-col">

        <main className="min-w-0 flex-1 p-3.5 sm:px-6 lg:px-8 lg:pb-8">
          <WorkspaceTools user={user} portal="admin" drawerOpen={navOpen} onOpenDrawer={() => setNavOpen(true)}
            currentUserId={user?.id}
            subscribeCashVoucherAudit={isAdminOrOwner}
            auditLogPath={isAdminOrOwner ? '/admin/audit-logs' : undefined}
            label={location.pathname.startsWith('/admin/table-activity') ? 'Nhật ký hoạt động' : undefined}
            tableActivityPath={isAdminOrOwner && !location.pathname.startsWith('/admin/table-activity') ? '/admin/table-activity' : undefined} />
          <React.Suspense fallback={<LoadingState message="Đang mở trang…" variant="workspace" tone="dark" />}>
            <Outlet />
          </React.Suspense>
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
