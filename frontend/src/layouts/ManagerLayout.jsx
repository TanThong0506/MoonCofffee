import PermissionDenied from '../components/PermissionDenied';
import { STORE_NAME } from '../config/storeBrand';
import BrandMark from '../components/BrandMark';
import LoadingState from '../components/LoadingState';
import WorkspaceTools from './WorkspaceTools';
import React, { useState, useEffect, useMemo } from 'react';
import { Navigate, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Users, Coffee, Newspaper,
  Map, Ticket, MessageSquare, Activity, Calendar,
  X, Crown, Briefcase, LayoutGrid, ShieldCheck, Wifi
} from 'lucide-react';
import { userApi } from '../api/userApi';
import { readSessionToken } from '../modules/auth/authSession';

const MENU_GROUPS = [
  {
    groupLabel: 'Tổng quan',
    items: [
      {
        key: 'dashboard',
        path: '/manager/dashboard',
        label: 'Tổng quan',
        shortLabel: 'Tổng quan',
        icon: LayoutDashboard,
        matchPaths: ['/dashboard', '/top-products-report']
      }
    ]
  },
  {
    groupLabel: 'Vận hành quán',
    items: [
      {
        key: 'table-activity',
        permissions: ['TABLE_ACTIVITY_VIEW'],
        path: '/manager/table-activity',
        label: 'Hoạt động bàn & Đặt chỗ',
        shortLabel: 'Bàn & Đặt',
        icon: Activity,
        matchPaths: ['/table-activity']
      },
      {
        key: 'schedules',
        permissions: ['SCHEDULE_VIEW'],
        path: '/manager/schedules',
        label: 'Lịch làm & Lương',
        shortLabel: 'Lịch làm',
        icon: Calendar,
        matchPaths: ['/schedules']
      },
      {
        key: 'products',
        permissions: ['PRODUCT_VIEW', 'PRODUCT_MANAGE'],
        path: '/manager/products',
        label: 'Quản lý Thực đơn',
        shortLabel: 'Thực đơn',
        icon: Coffee,
        matchPaths: ['/products']
      },
      {
        key: 'areas-tables',
        permissions: ['AREA_VIEW'],
        path: '/manager/areas-tables',
        label: 'Quản lý Sơ đồ',
        shortLabel: 'Sơ đồ',
        icon: Map,
        matchPaths: ['/areas-tables']
      },
      {
        key: 'network-settings',
        path: '/manager/network-settings',
        label: 'Wi-Fi tại quán',
        icon: Wifi,
        matchPaths: ['/network-settings'],
      },
      {
        key: 'employees',
        permissions: ['USER_VIEW'],
        path: '/manager/employees',
        label: 'Nhân viên & Khách hàng',
        shortLabel: 'Tài khoản',
        icon: Users,
        matchPaths: ['/employees', '/ranks']
      }
    ]
  },
  {
    groupLabel: 'Ưu đãi & Nội dung',
    items: [
      {
        key: 'vouchers',
        permissions: ['VOUCHER_VIEW', 'COMBO_VIEW'],
        path: '/manager/vouchers',
        label: 'Khuyến mãi & Combo',
        shortLabel: 'Khuyến mãi',
        icon: Ticket,
        matchPaths: ['/vouchers']
      },
      {
        key: 'feedbacks',
        permissions: ['FEEDBACK_MANAGE'],
        path: '/manager/feedbacks',
        label: 'Quản lý Đánh giá',
        shortLabel: 'Đánh giá',
        icon: MessageSquare,
        matchPaths: ['/feedbacks']
      },
      {
        key: 'news',
        path: '/manager/news',
        label: 'Quản lý Tin tức',
        shortLabel: 'Tin tức',
        icon: Newspaper,
        matchPaths: ['/news']
      }
    ]
  }
];

const safeGetStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem('user_info') || '{}');
  } catch {
    return {};
  }
};

const getTokenAuthorities = () => {
  try {
    const token =
      localStorage.getItem('access_token') ||
      localStorage.getItem('token') ||
      localStorage.getItem('accessToken');
    if (!token || token.split('.').length !== 3) return [];
    const payload = JSON.parse(atob(token.split('.')[1]));
    if (!Array.isArray(payload?.authorities)) return [];
    return payload.authorities
      .map((a) => String(a).toUpperCase().trim())
      .filter((a) => a && !a.startsWith('ROLE_'));
  } catch {
    return [];
  }
};

const ManagerLayout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState(safeGetStoredUser);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const fetchLatestProfile = async () => {
      const token = readSessionToken();
      if (!token) {
        setLoadingProfile(false);
        return;
      }
      try {
        const res = await userApi.getProfile();
        if (cancelled || token !== readSessionToken()) return;
        const userData = res?.user || res?.data || res || {};
        const rawPerms =
          userData?.permissions ??
          res?.permissions ??
          userData?.role?.permissions ??
          getTokenAuthorities();

        const normalizedPerms = Array.from(
          new Set([
            ...(Array.isArray(rawPerms)
              ? rawPerms.map((p) =>
                  typeof p === 'string'
                    ? p.toUpperCase().trim()
                    : String(p?.code || p?.permissionCode || p?.name || '').toUpperCase().trim()
                )
              : []),
          ])
        ).filter(Boolean);

        const updatedUser = { ...safeGetStoredUser(), ...userData, permissions: normalizedPerms };
        setUser(updatedUser);
        localStorage.setItem('user_info', JSON.stringify(updatedUser));
      } catch (error) {
        console.error('Không thể đồng bộ profile:', error);
      } finally {
        if (!cancelled) setLoadingProfile(false);
      }
    };

    fetchLatestProfile();

    const handleProfileUpdate = () => {
      setUser(safeGetStoredUser());
    };

    window.addEventListener('profileUpdated', handleProfileUpdate);
    window.addEventListener('authChange', handleProfileUpdate);
    window.addEventListener('focus', fetchLatestProfile);

    return () => {
      cancelled = true;
      window.removeEventListener('profileUpdated', handleProfileUpdate);
      window.removeEventListener('authChange', handleProfileUpdate);
      window.removeEventListener('focus', fetchLatestProfile);
    };
  }, [location.pathname]);

  useEffect(() => {
    setIsDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!isDrawerOpen) return;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setIsDrawerOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isDrawerOpen]);

  const rawRole = (
    typeof user?.role === 'string'
      ? user.role
      : (user?.role?.roleName || user?.roleName || '')
  ).toUpperCase().replace(/^ROLE_/, '');

  const isOwner = rawRole === 'OWNER';
  const isAdmin = rawRole === 'ADMIN' || rawRole === 'SUPER_ADMIN';
  const isManager = rawRole === 'MANAGER';

  // Chuẩn hóa danh sách quyền để truyền xuống các page con qua Outlet context
  const permissionList = useMemo(() => {
    const raw = user?.permissions ?? user?.role?.permissions ?? getTokenAuthorities();
    const fromUser = Array.isArray(raw)
      ? raw
          .map((p) =>
            typeof p === 'string'
              ? p.toUpperCase().trim()
              : String(p?.code || p?.permissionCode || p?.name || '').toUpperCase().trim()
          )
          .filter(Boolean)
      : [];
    return Array.from(new Set(fromUser));
  }, [user]);

  const permissionSet = useMemo(() => new Set(permissionList), [permissionList]);

  const hasPermission = useMemo(() => {
    return (required) => {
      if (isAdmin) return true;
      if (!required) return true;
      const targets = Array.isArray(required) ? required : [required];
      return targets.some((t) => permissionSet.has(String(t).toUpperCase().trim()));
    };
  }, [permissionSet, isAdmin]);

  const visibleGroups = useMemo(() => MENU_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.key === 'network-settings'
      ? isOwner || isAdmin : hasPermission(item.permissions)),
  })).filter((group) => group.items.length > 0), [isOwner, isAdmin, hasPermission]);
  const visibleMenus = useMemo(
    () => visibleGroups.flatMap((g) => g.items),
    [visibleGroups]
  );



  const page = MENU_GROUPS.flatMap((group) => group.items).find((item) =>
    item.matchPaths.some((path) => location.pathname.startsWith(`/manager${path}`)));
  const routePermissions = location.pathname.startsWith('/manager/top-products-report')
    ? ['REVENUE_VIEW'] : location.pathname.startsWith('/manager/revenue-report')
      ? ['REVENUE_VIEW', 'INVOICE_VIEW', 'CASH_VOUCHER_VIEW'] : page?.permissions;
  const routeAllowed = hasPermission(routePermissions);
  const openWeeklySales = isManager && /^\/manager\/(revenue-report|top-products-report)\/?$/.test(location.pathname);
  const salesSearch = new URLSearchParams(location.search);
  if (openWeeklySales && location.pathname.startsWith('/manager/top-products-report')) salesSearch.set('tab', 'products');

  const roleLabel = isOwner ? 'Chủ quán' : isAdmin ? 'Quản trị viên' : 'Quản lý';
  const defaultHomePath = '/manager/dashboard';
  const mobileDockItems = visibleMenus.slice(0, 3);

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 flex font-sans selection:bg-amber-500/30">
      {/* BACKDROP MỜ KHI MỞ DRAWER TRÊN ĐIỆN THOẠI / TABLET */}
      <button type="button" aria-label="Đóng menu điều hướng" aria-hidden={!isDrawerOpen}
        tabIndex={isDrawerOpen ? 0 : -1} data-open={isDrawerOpen} onClick={() => setIsDrawerOpen(false)}
        className="workspace-drawer-backdrop fixed inset-0 bg-black/70 z-40 lg:hidden" />

      {/* SIDEBAR */}
      <aside
        id="manager-navigation" data-open={isDrawerOpen}
        className="workspace-drawer fixed inset-y-0 left-0 z-50 flex w-[min(18rem,calc(100vw-3rem))] shrink-0 flex-col justify-between border-r border-slate-800/80 bg-slate-950/95 shadow-2xl shadow-black/80 lg:sticky lg:top-0 lg:h-dvh lg:w-[232px] xl:w-[256px] lg:bg-slate-950/75 lg:shadow-none"
      >
        {/* TOP BRAND & ROLE BADGE */}
        <div className="p-5 pb-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigate(defaultHomePath)}
              className="group flex min-w-0 cursor-pointer items-center gap-2.5 text-left"
            >
              <BrandMark className="size-10 shrink-0 group-hover:scale-105 transition" />
              <span className="min-w-0">
                <span className="block text-lg font-extrabold tracking-tight text-white leading-tight truncate">
                  {STORE_NAME}
                </span>
                <span
                  className={`inline-flex items-center gap-1 mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                    isOwner
                      ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                      : isAdmin
                        ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                        : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                  }`}
                >
                  {isOwner ? <Crown size={10} /> : isAdmin ? <ShieldCheck size={10} /> : <Briefcase size={10} />}
                  {roleLabel}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsDrawerOpen(false)}
              className="lg:hidden p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 transition cursor-pointer"
              aria-label="Đóng thanh điều hướng"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* NAVIGATION LIST */}
        <div className="flex-1 space-y-4 overflow-y-auto px-3 py-2 [scrollbar-width:none]">
          {visibleGroups.map((group) => (
            <div key={group.groupLabel}>
              <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                {group.groupLabel}
              </p>
              <nav aria-label={group.groupLabel} className="space-y-0.5">
                {group.items.map((item) => {
                  const IconComponent = item.icon;
                  const isActive = item.matchPaths.some((p) => location.pathname.includes(p));
                  return (
                    <a
                      key={item.key}
                      href={item.path}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                        e.preventDefault();
                        setIsDrawerOpen(false);
                        navigate(item.path);
                      }}
                      className={`group flex min-h-11 items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 font-bold shadow-md shadow-amber-500/20'
                          : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <IconComponent
                          size={19}
                          className={`shrink-0 transition-transform ${
                            isActive ? 'text-slate-950' : 'text-slate-400 group-hover:text-amber-400'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {isActive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-950 shrink-0" />
                      )}
                    </a>
                  );
                })}
              </nav>
            </div>
          ))}
        </div>

      </aside>

      {/* MAIN CONTENT SHELL */}
      <div className="flex-1 min-w-0 flex flex-col relative">
        <main className="min-w-0 flex-1 px-3 pt-2 pb-[calc(5rem+env(safe-area-inset-bottom))] sm:px-5 lg:px-5 lg:pb-6 xl:px-7">
          <WorkspaceTools user={user} portal="manager" drawerOpen={isDrawerOpen} onOpenDrawer={() => setIsDrawerOpen(true)}
            currentUserId={user?.id ?? user?.userId ?? user?.staffId}
            subscribeAdminTopic={isOwner || isManager || isAdmin}
            subscribeCashVoucherAudit={hasPermission('CASH_VOUCHER_VIEW')}
            label={location.pathname.startsWith('/manager/table-activity') ? 'Nhật ký hoạt động' : undefined}
            tableActivityPath={hasPermission('TABLE_ACTIVITY_VIEW') && !location.pathname.startsWith('/manager/table-activity') ? '/manager/table-activity' : undefined}
            auditLogPath={isOwner || isAdmin ? '/manager/audit-logs' : undefined} />
          <React.Suspense fallback={<LoadingState message="Đang mở trang…" variant="workspace" tone="dark" />}>
            {loadingProfile && routePermissions ? <LoadingState message="Đang kiểm tra quyền…" tone="workspace" />
              : openWeeklySales ? <Navigate to={{ pathname: '/manager/dashboard', search: salesSearch.toString() }} replace />
              : !routeAllowed ? <PermissionDenied />
              : <Outlet
              context={{
                user,
                isOwner,
                isAdmin,
                isManager,
                rawRole,
                permissions: permissionList,
                loadingProfile,
                hasPermission,
                defaultHomePath,
              }}
            />}
          </React.Suspense>
        </main>

        <nav aria-label="Điều hướng nhanh" className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-slate-950/95 border-t border-slate-800/90 px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] flex items-center justify-around">
          {mobileDockItems.map((item) => {
            const IconComponent = item.icon;
            const isActive = item.matchPaths.some((p) => location.pathname.includes(p));
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.path)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-w-0 min-h-11 flex-1 flex-col items-center justify-center py-1.5 px-1 rounded-xl transition cursor-pointer ${
                  isActive
                    ? 'text-amber-400 bg-amber-500/10 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <IconComponent size={19} />
                <span className="text-[10px] mt-1 truncate max-w-[72px]">
                  {item.shortLabel ?? item.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setIsDrawerOpen(true)}
            aria-controls="manager-navigation"
            aria-expanded={isDrawerOpen}
            className={`flex min-w-0 min-h-11 flex-1 flex-col items-center justify-center py-1.5 px-1 rounded-xl transition cursor-pointer ${
              isDrawerOpen
                ? 'text-amber-400 bg-amber-500/10 font-bold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <LayoutGrid size={19} />
            <span className="text-[10px] mt-1">Tất cả</span>
          </button>
        </nav>
      </div>
    </div>
  );
};

export default ManagerLayout;
