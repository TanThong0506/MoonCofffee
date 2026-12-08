import ActionNotice from '../../../components/ActionNotice';
import { vnd as sharedVnd } from '../../../utils/money';
import LoadingState from '../../../components/LoadingState';
import MediaImage from '../../../components/MediaImage';
import { DEFAULT_AVATAR as LOCAL_AVATAR } from '../../../components/imageDelivery';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLocation, useOutletContext } from 'react-router-dom';
import { adminUserApi } from '../../../api/admin/adminUserApi';
import RankConfigurationDialog from '../../admin/components/RankConfigurationDialog';
import AccountRoleSelect from '../../admin/components/AccountRoleSelect';
import { roleLabel } from '../../../utils/roleLabels';
import { formatPoints, rankLabel } from '../../../utils/membership';
import {
  Plus,
  Edit,
  Trash2,
  Search,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
  Mail,
  Phone,
  DollarSign,
  Shield,
  Coffee,
  UserCircle,
  Award,
  KeyRound,
  Lock,
  Unlock,
} from 'lucide-react';

// Ánh xạ mặc định roleName -> roleId (tự động cập nhật thêm nếu API trả về roleId)
const DEFAULT_ROLE_ID_MAP = {
  ADMIN: 1,
  MANAGER: 2,
  BARISTA: 3,
  CASHIER: 4,
  WAITER: 5,
  CUSTOMER: 6,
  OWNER: 7,
};


// Fallback đọc thông tin từ localStorage / JWT nếu component được render ngoài ManagerLayout
const getFallbackAuthInfo = () => {
  try {
    const rawUser =
      localStorage.getItem('user_info') ||
      localStorage.getItem('user') ||
      localStorage.getItem('currentUser');
    const parsedUser = rawUser ? JSON.parse(rawUser) : {};

    let role =
      parsedUser?.roleName ||
      parsedUser?.role?.roleName ||
      parsedUser?.role ||
      localStorage.getItem('role') ||
      '';

    let tokenAuthorities = [];
    const token =
      localStorage.getItem('token') ||
      localStorage.getItem('access_token') ||
      localStorage.getItem('accessToken');

    if (token && token.split('.').length === 3) {
      const payload = JSON.parse(atob(token.split('.')[1]));
      if (!role) {
        role =
          payload?.roleName ||
          payload?.role ||
          (Array.isArray(payload?.roles) ? payload.roles[0] : '') ||
          (Array.isArray(payload?.authorities)
            ? payload.authorities.find((a) => String(a).startsWith('ROLE_')) || ''
            : '');
      }
      if (Array.isArray(payload?.authorities)) {
        tokenAuthorities = payload.authorities.map((a) => String(a));
      }
    }

    const normalizedRole = String(role).toUpperCase().replace(/^ROLE_/, '').trim();
    const userPerms = Array.isArray(parsedUser?.permissions)
      ? parsedUser.permissions
          .map((p) => (typeof p === 'string' ? p : p?.code || p?.permissionCode || p?.name))
          .filter(Boolean)
      : [];

    const mergedPermissions = Array.from(
      new Set([
        ...userPerms.map((p) => String(p).toUpperCase().trim()),
        ...tokenAuthorities
          .filter((a) => !a.startsWith('ROLE_'))
          .map((a) => String(a).toUpperCase().trim()),
      ])
    );

    return {
      user: parsedUser,
      id: parsedUser?.id || null,
      roleName: normalizedRole,
      permissions: mergedPermissions,
    };
  } catch {
    return { user: {}, id: null, roleName: '', permissions: [] };
  }
};

const ManagerUserPage = () => {
  const location = useLocation();
  // Kế thừa trực tiếp context từ ManagerLayout (<Outlet context={{ user, isOwner, rawRole, hasPermission }} />)
  const outletContext = useOutletContext() || {};
  const fallbackAuth = useMemo(() => getFallbackAuthInfo(), []);

  const currentUserObj = outletContext.user || fallbackAuth.user || {};
  const currentUserId = currentUserObj?.id ?? fallbackAuth.id ?? null;

  const currentRole = useMemo(() => {
    if (outletContext.isOwner) return 'OWNER';
    const raw =
      outletContext.rawRole ||
      (typeof currentUserObj?.role === 'string'
        ? currentUserObj.role
        : currentUserObj?.role?.roleName || currentUserObj?.roleName) ||
      fallbackAuth.roleName ||
      '';
    return String(raw).toUpperCase().replace(/^ROLE_/, '').trim();
  }, [outletContext.isOwner, outletContext.rawRole, currentUserObj, fallbackAuth.roleName]);

  const isAdmin = currentRole === 'ADMIN';
  const isOwner = currentRole === 'OWNER';
  const isManager = currentRole === 'MANAGER';
  const isStaff = ['BARISTA', 'CASHIER', 'WAITER', 'STAFF'].includes(currentRole);

  const checkPermission = (code) => isAdmin || outletContext.hasPermission?.(code) === true;
  const canCreateUser = checkPermission('USER_CREATE');
  const canUpdateUser = checkPermission('USER_UPDATE');
  const canDeleteUser = checkPermission('USER_DELETE');
  const canLockUser = checkPermission('USER_LOCK');
  const canChangeRole = checkPermission('USER_ROLE_CHANGE');
  const canConfigureRanks = checkPermission('RANK_MANAGE');

  const [users, setUsers] = useState([]);
  const [roleIdMap, setRoleIdMap] = useState(DEFAULT_ROLE_ID_MAP);

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // TABS: 'MANAGEMENT', 'STAFF', 'CUSTOMER'
  const [activeTab, setActiveTab] = useState(() => {
    if (location.pathname.includes('/ranks') && !isStaff) return 'CUSTOMER';
    return isStaff ? 'CUSTOMER' : 'STAFF';
  });

  // STATE MODAL USER
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formMode, setFormMode] = useState('CREATE');
  const [originalRoleName, setOriginalRoleName] = useState('');
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState({
    id: null,
    email: '',
    password: '',
    fullName: '',
    phone: '',
    roleName: 'WAITER',
    isActive: true,
    hourlyWage: 0,
  });

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState(null);

  // STATE MODAL CẤU HÌNH MỐC RANK
  const [isRankModalOpen, setIsRankModalOpen] = useState(
    () => location.pathname.includes('/ranks') && canConfigureRanks
  );

  const [alert, setAlert] = useState({ isOpen: false, type: 'success', title: '', message: '' });

  const showAlert = useCallback((type, title, message) => {
    setAlert({ isOpen: true, type, title, message });
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const userRes = await adminUserApi.getAllUsers();

      const uList = userRes?.data?.data || userRes?.data || userRes || [];

      const safeUsers = Array.isArray(uList) ? uList : [];
      setUsers(safeUsers);

      // Cập nhật động roleId nếu dữ liệu trả về có sẵn roleId
      const dynamicMap = { ...DEFAULT_ROLE_ID_MAP };
      safeUsers.forEach((u) => {
        if (u?.roleName && u?.roleId) {
          dynamicMap[String(u.roleName).toUpperCase()] = u.roleId;
        }
      });
      setRoleIdMap(dynamicMap);
    } catch (error) {
      showAlert(
        'error',
        'Lỗi',
        error.response?.data?.message || 'Không thể tải danh sách người dùng!'
      );
    } finally {
      setLoading(false);
    }
  }, [showAlert]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Tự động mở modal cấu hình Rank nếu điều hướng từ route /ranks
  useEffect(() => {
    if (location.pathname.includes('/ranks') && !isStaff) {
      setActiveTab('CUSTOMER');
      if (canConfigureRanks) {
        setIsRankModalOpen(true);
      }
    }
  }, [location.pathname, isStaff, canConfigureRanks]);

  // ACTION NHANH: CHẶN / MỞ KHÓA TÀI KHOẢN
  const handleToggleUserStatus = async (user) => {
    if (!canLockUser) return;
    if (user.roleName === 'ADMIN' && !isAdmin) {
      return showAlert('error', 'Không đủ quyền', 'Bạn không thể khóa tài khoản Quản trị viên!');
    }
    const currentlyActive = user.isActive === 1 || user.isActive === true || user.isActive === '1';
    const nextStatus = !currentlyActive;

    try {
      await adminUserApi.updateUserStatus(user.id, nextStatus);
      showAlert(
        'success',
        nextStatus ? 'Đã mở khóa' : 'Đã chặn tài khoản',
        nextStatus
          ? `Tài khoản ${user.fullName || user.email} đã hoạt động trở lại.`
          : `Đã chặn tài khoản ${user.fullName || user.email}.`
      );
      fetchData();
    } catch (err) {
      showAlert(
        'error',
        'Thất bại',
        err.response?.data?.message || 'Không thể thay đổi trạng thái tài khoản!'
      );
    }
  };

  // ACTION NHANH: ĐỔI VAI TRÒ
  const handleQuickChangeRole = async (userId, newRoleName) => {
    try {
      await adminUserApi.updateUserRole(userId, newRoleName);
      showAlert('success', 'Đã đổi vai trò', `Vai trò mới là ${roleLabel(newRoleName)}.`);
      fetchData();
    } catch (err) {
      showAlert('error', 'Thất bại', err.response?.data?.message || 'Không thể đổi vai trò!');
    }
  };

  // Thống kê số lượng từng nhóm tài khoản
  const groupCounts = useMemo(() => {
    return {
      MANAGEMENT: users.filter((u) => ['ADMIN', 'OWNER', 'MANAGER'].includes(u.roleName)).length,
      STAFF: users.filter((u) => ['BARISTA', 'CASHIER', 'WAITER'].includes(u.roleName)).length,
      CUSTOMER: users.filter((u) => u.roleName === 'CUSTOMER' || u.roleName === 'USER').length,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    let filteredByTab = [];
    if (activeTab === 'MANAGEMENT') {
      filteredByTab = users.filter((u) => ['ADMIN', 'OWNER', 'MANAGER'].includes(u.roleName));
    } else if (activeTab === 'STAFF') {
      filteredByTab = users.filter((u) => ['BARISTA', 'CASHIER', 'WAITER'].includes(u.roleName));
    } else if (activeTab === 'CUSTOMER') {
      filteredByTab = users.filter((u) => u.roleName === 'CUSTOMER' || u.roleName === 'USER');
    }

    const kw = search.trim().toLowerCase();
    if (!kw) return filteredByTab;

    return filteredByTab.filter(
      (u) =>
        (u.fullName || '').toLowerCase().includes(kw) ||
        (u.email || '').toLowerCase().includes(kw) ||
        (u.phone || '').includes(kw)
    );
  }, [users, search, activeTab]);

  // Danh sách vai trò cho phép chọn trong Form theo cấp bậc người gọi
  const availableRolesForForm = useMemo(() => {
    if (activeTab === 'MANAGEMENT') {
      if (isAdmin) {
        return [
          { value: 'ADMIN', label: 'ADMIN (Quản trị hệ thống)' },
          { value: 'OWNER', label: 'OWNER (Chủ quán)' },
          { value: 'MANAGER', label: 'MANAGER (Quản lý cửa hàng)' },
        ];
      }
      if (isOwner) {
        return [{ value: 'MANAGER', label: 'MANAGER (Quản lý cửa hàng)' }];
      }
      return [];
    }

    if (activeTab === 'STAFF') {
      return [
        { value: 'BARISTA', label: 'BARISTA (Pha chế)' },
        { value: 'CASHIER', label: 'CASHIER (Thu ngân)' },
        { value: 'WAITER', label: 'WAITER (Phục vụ)' },
      ];
    }

    return [{ value: 'CUSTOMER', label: 'CUSTOMER (Khách hàng)' }];
  }, [activeTab, isAdmin, isOwner]);


  const handleOpenCreate = () => {
    setFormMode('CREATE');
    setOriginalRoleName('');

    let defaultRole = 'CUSTOMER';
    if (activeTab === 'MANAGEMENT') defaultRole = 'MANAGER';
    if (activeTab === 'STAFF') defaultRole = 'WAITER';

    setFormData({
      id: null,
      email: '',
      password: '',
      fullName: '',
      phone: '',
      roleName: defaultRole,
      isActive: true,
      hourlyWage: 25000,
    });
    setIsFormOpen(true);
  };

  const handleOpenEdit = (user) => {
    if (user.roleName === 'ADMIN' && !isAdmin) {
      return showAlert('error', 'Không đủ quyền', 'Bạn không thể chỉnh sửa tài khoản Quản trị viên!');
    }
    setFormMode('EDIT');
    setOriginalRoleName(user.roleName);
    setFormData({
      id: user.id,
      email: user.email,
      password: '',
      fullName: user.fullName || '',
      phone: user.phone || '',
      roleName: user.roleName,
      isActive: user.isActive === 1 || user.isActive === true || user.isActive === '1',
      hourlyWage: user.hourlyWage || 0,
    });
    setIsFormOpen(true);
  };

  const validateForm = () => {
    const { email, password, fullName, phone, hourlyWage, roleName } = formData;
    if (!fullName.trim()) {
      showAlert('error', 'Thiếu thông tin', 'Vui lòng nhập Họ Tên!');
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showAlert('error', 'Sai định dạng', 'Email không hợp lệ!');
      return false;
    }
    if (phone && !/^(03|05|07|08|09)+([0-9]{8})$/.test(phone)) {
      showAlert('error', 'Sai định dạng', 'SĐT không hợp lệ!');
      return false;
    }

    if (formMode === 'CREATE' && (!password || password.length < 6)) {
      showAlert('error', 'Mật khẩu yếu', 'Mật khẩu phải có ít nhất 6 ký tự!');
      return false;
    }

    if (['BARISTA', 'CASHIER', 'WAITER', 'MANAGER'].includes(roleName)) {
      if (hourlyWage === '' || Number.isNaN(Number(hourlyWage)) || Number(hourlyWage) < 0) {
        showAlert('error', 'Sai định dạng', 'Lương theo giờ không hợp lệ!');
        return false;
      }
    }
    return true;
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSaving(true);
    try {
      if (formMode === 'CREATE') {
        const createPayload = {
          email: formData.email.trim(),
          password: formData.password,
          fullName: formData.fullName.trim(),
          phone: formData.phone?.trim() || null,
          roleId: roleIdMap[formData.roleName] || DEFAULT_ROLE_ID_MAP.CUSTOMER,
          hourlyWage: ['BARISTA', 'CASHIER', 'WAITER', 'MANAGER', 'OWNER'].includes(
            formData.roleName
          )
            ? Number(formData.hourlyWage || 0)
            : null,
        };

        await adminUserApi.createUser(createPayload);
        showAlert('success', 'Thành công', 'Đã thêm người dùng mới!');
      } else {
        const updatePayload = {
          fullName: formData.fullName.trim(),
          phone: formData.phone?.trim() || null,
          hourlyWage: ['BARISTA', 'CASHIER', 'WAITER', 'MANAGER', 'OWNER'].includes(
            formData.roleName
          )
            ? Number(formData.hourlyWage || 0)
            : null,
        };

        if (canLockUser) {
          updatePayload.isActive = Boolean(formData.isActive);
        }

        await adminUserApi.updateUser(formData.id, updatePayload);

        if (canChangeRole && formData.roleName && formData.roleName !== originalRoleName) {
          await adminUserApi.updateUserRole(formData.id, formData.roleName);
        }

        showAlert('success', 'Thành công', 'Đã cập nhật thông tin!');
      }

      setIsFormOpen(false);
      fetchData();
    } catch (err) {
      showAlert('error', 'Thất bại', err.response?.data?.message || 'Có lỗi xảy ra!');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!userToDelete) return;
    setSaving(true);
    try {
      await adminUserApi.deleteUser(userToDelete.id);
      showAlert('success', 'Đã xóa', 'Xóa tài khoản thành công!');
      setIsDeleteOpen(false);
      fetchData();
    } catch (err) {
      showAlert(
        'error',
        'Thất bại',
        err.response?.data?.message || 'Không thể xóa người dùng này!'
      );
    } finally {
      setSaving(false);
    }
  };

  const formatCurrency = (amount) =>
    sharedVnd.format(amount || 0);

  const getDefaultAvatar = (name) =>
    LOCAL_AVATAR;

  const roleColors = {
    OWNER: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
    ADMIN: 'bg-red-500/10 text-red-500 border-red-500/20',
    MANAGER: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
    WAITER: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
    BARISTA: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
    CASHIER: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
    CUSTOMER: 'bg-slate-700/50 text-slate-300 border-slate-600',
    USER: 'bg-slate-700/50 text-slate-300 border-slate-600',
  };

  const showActionsColumn = !isStaff && (canLockUser || canUpdateUser || canDeleteUser);
  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-4 text-slate-100">
      <h1 className="sr-only">Nhân viên và khách hàng</h1>
      <div className="bg-slate-900/80 border border-slate-800/90 rounded-3xl p-4 flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
        <div className="flex flex-wrap gap-2 bg-slate-950/80 p-1.5 rounded-2xl border border-slate-800 w-fit">
          {(isAdmin || isOwner) && (
            <button
              type="button"
              onClick={() => setActiveTab('MANAGEMENT')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeTab === 'MANAGEMENT'
                  ? 'bg-amber-500 text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70'
              }`}
            >
              <Shield size={16} />
              <span>Ban quản lý</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                  activeTab === 'MANAGEMENT'
                    ? 'bg-slate-950/20 text-slate-950'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {groupCounts.MANAGEMENT}
              </span>
            </button>
          )}

          {!isStaff && (
            <button
              type="button"
              onClick={() => setActiveTab('STAFF')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeTab === 'STAFF'
                  ? 'bg-amber-500 text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70'
              }`}
            >
              <Coffee size={16} />
              <span>Nhân viên</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                  activeTab === 'STAFF'
                    ? 'bg-slate-950/20 text-slate-950'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {groupCounts.STAFF}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('CUSTOMER')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
              activeTab === 'CUSTOMER'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70'
            }`}
          >
            <UserCircle size={16} />
            <span>Khách hàng</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                activeTab === 'CUSTOMER'
                  ? 'bg-slate-950/20 text-slate-950'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {groupCounts.CUSTOMER}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          <div className="relative w-full sm:w-auto sm:min-w-64 sm:flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
            <input
              type="text"
              aria-label="Tìm tài khoản theo tên, email hoặc số điện thoại"
              placeholder="Tên, email hoặc số điện thoại"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-sm text-slate-100 focus:outline-none focus:border-amber-500 transition"
            />
          </div>
          {activeTab === 'CUSTOMER' && canConfigureRanks && (
            <button type="button" onClick={() => setIsRankModalOpen(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-2 text-sm font-semibold text-amber-500 transition hover:bg-amber-500/15">
              <Award size={16} aria-hidden="true" /> Mốc điểm thành viên
            </button>
          )}
          {canCreateUser && (
            <button type="button" onClick={handleOpenCreate}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 transition hover:bg-amber-400">
              <Plus size={17} aria-hidden="true" /> Thêm tài khoản
            </button>
          )}
        </div>
      </div>

      {/* BẢNG DANH SÁCH NGƯỜI DÙNG */}
      <div className="overflow-x-auto bg-slate-900/90 border border-slate-800 rounded-3xl shadow-xl">
        <table className="w-full text-left border-collapse min-w-[760px]">
          <thead className="bg-slate-950/90 border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400 font-bold">
            <tr>
              <th className="p-4 pl-6">Người Dùng</th>
              <th className="p-4">Liên Hệ</th>
              <th className="p-4">Vai Trò</th>
              {activeTab === 'STAFF' && <th className="p-4">Lương theo giờ</th>}
              {activeTab === 'CUSTOMER' && (
                <>
                  <th className="p-4">Hạng thành viên</th>
                  <th className="p-4">Điểm tích lũy</th>
                </>
              )}
              <th className="p-4 text-center">Trạng Thái</th>
              {showActionsColumn && <th className="p-4 text-right pr-6">Hành Động</th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="7" className="p-4 sm:p-5"><LoadingState tone="dark" message="Đang tải danh sách tài khoản…" /></td>
              </tr>
            ) : filteredUsers.length === 0 ? (
              <tr>
                <td colSpan="7" className="p-10 text-center text-slate-400 text-sm">
                  Không tìm thấy tài khoản nào trong nhóm này!
                </td>
              </tr>
            ) : (
              filteredUsers.map((user) => {
                const isUserActive =
                  user.isActive === 1 || user.isActive === true || user.isActive === '1';
                const isTargetAdmin = user.roleName === 'ADMIN';

                return (
                  <tr
                    key={user.id}
                    className="border-b border-slate-800/80 last:border-none hover:bg-slate-800/35 transition group"
                  >
                    <td className="p-4 pl-6">
                      <div className="flex items-center gap-3">
                        <MediaImage fallback={LOCAL_AVATAR} deliveryWidth={192}
                          src={user.avatar || getDefaultAvatar(user.fullName)}
                          alt="avatar"
                          className="w-10 h-10 rounded-full object-cover border border-slate-700 shadow shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-slate-100 truncate">
                            {user.fullName || 'Chưa cập nhật'}
                          </p>
                          <p className="text-[11px] text-slate-500">ID: #{user.id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-sm text-slate-300">
                      <div className="flex items-center gap-2">
                        <Mail size={14} className="text-slate-500 shrink-0" />
                        <span className="truncate">{user.email}</span>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <Phone size={14} className="text-slate-500 shrink-0" />
                        <span>{user.phone || '---'}</span>
                      </div>
                    </td>

                    {/* VAI TRÒ */}
                    <td className="p-4">
                      {activeTab === 'STAFF' && canChangeRole ? (
                        <AccountRoleSelect value={user.roleName}
                          label={'Vai trò của ' + user.fullName}
                          onChange={(role) => handleQuickChangeRole(user.id, role)}
                          className={`min-h-8 px-2.5 py-1 text-xs font-semibold ${roleColors[user.roleName] || roleColors.CUSTOMER}`}
                        />
                      ) : (
                        <span
                          className={`px-2.5 py-1 text-xs font-bold rounded-lg border ${
                            roleColors[user.roleName] || roleColors.CUSTOMER
                          }`}
                        >
                          {roleLabel(user.roleName)}
                        </span>
                      )}
                    </td>

                    {activeTab === 'STAFF' && (
                      <td className="p-4">
                        <div className="font-bold text-emerald-400 text-sm">
                          {formatCurrency(user.hourlyWage)}
                          <span className="text-slate-500 text-xs font-normal"> / giờ</span>
                        </div>
                      </td>
                    )}

                    {activeTab === 'CUSTOMER' && (
                      <>
                        <td className="p-4">
                          <span className="inline-flex rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-600">
                            {rankLabel(user.membershipRank)}
                          </span>
                        </td>
                        <td className="p-4">
                          <div className="font-bold text-amber-400 text-sm flex items-center gap-1">
                            {formatPoints(user.loyaltyPoints)}
                          </div>
                        </td>
                      </>
                    )}

                    <td className="p-4 text-center">
                      {isUserActive ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20 font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Hoạt động
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs text-rose-400 bg-rose-500/10 px-2.5 py-1 rounded-full border border-rose-500/20 font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span> Đã chặn
                        </span>
                      )}
                    </td>

                    {showActionsColumn && (
                      <td className="p-4 pr-6 text-right">
                        <div className="flex justify-end gap-2 opacity-75 group-hover:opacity-100 transition">
                          {canLockUser &&
                            user.id !== currentUserId &&
                            (!isTargetAdmin || isAdmin) && (
                              <button
                                onClick={() => handleToggleUserStatus(user)}
                                className={`p-2 bg-slate-800 rounded-lg transition cursor-pointer ${
                                  isUserActive
                                    ? 'hover:bg-amber-500/20 text-slate-400 hover:text-amber-400'
                                    : 'hover:bg-emerald-500/20 text-rose-400 hover:text-emerald-400'
                                }`}
                                title={isUserActive ? 'Chặn tài khoản' : 'Mở khóa tài khoản'}
                              >
                                {isUserActive ? <Lock size={16} /> : <Unlock size={16} />}
                              </button>
                            )}
                          {canUpdateUser && (!isTargetAdmin || isAdmin) && (
                            <button
                              onClick={() => handleOpenEdit(user)}
                              className="p-2 bg-slate-800 hover:bg-blue-500/20 text-slate-400 hover:text-blue-400 rounded-lg transition cursor-pointer"
                              title="Chỉnh sửa"
                            >
                              <Edit size={16} />
                            </button>
                          )}
                          {canDeleteUser &&
                            user.id !== currentUserId &&
                            (!isTargetAdmin || isAdmin) && (
                              <button
                                onClick={() => {
                                  setUserToDelete(user);
                                  setIsDeleteOpen(true);
                                }}
                                className="p-2 bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 rounded-lg transition cursor-pointer"
                                title="Xóa"
                              >
                                <Trash2 size={16} />
                              </button>
                            )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {isRankModalOpen && canConfigureRanks && (
        <RankConfigurationDialog onClose={() => setIsRankModalOpen(false)} onChanged={fetchData} />
      )}

      {/* MODAL THÊM / SỬA USER */}
      {isFormOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div role="dialog" aria-modal="true" aria-labelledby="account-form-title"
            className="relative max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-800 bg-slate-900 p-5 shadow-2xl sm:p-6">
            <button
              type="button"
              aria-label="Đóng biểu mẫu"
              onClick={() => setIsFormOpen(false)}
              className="absolute top-5 right-5 text-slate-500 hover:text-slate-300 transition cursor-pointer"
            >
              <X size={20} />
            </button>
            <h2 id="account-form-title" className="mb-5 flex items-center gap-2 pr-8 text-xl font-semibold text-slate-100">
              {formMode === 'CREATE' ? <Plus size={20} /> : <Edit size={20} />}
              {formMode === 'CREATE' ? 'Thêm tài khoản' : 'Cập nhật tài khoản'}
            </h2>

            <form onSubmit={handleSubmitForm} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
                <div className="col-span-full">
                  <label htmlFor="account-email" className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Email <span className="text-rose-500">*</span>
                  </label>
                  <input id="account-email" autoComplete="email"
                    type="email"
                    disabled={formMode === 'EDIT'}
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="min-h-11 w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-amber-500 disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                </div>

                {formMode === 'CREATE' && (
                  <div className="col-span-full">
                    <label htmlFor="account-password" className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Mật khẩu <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input id="account-password" autoComplete="new-password"
                        type="password"
                        placeholder="Nhập mật khẩu"
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        className="min-h-11 w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-amber-500 pl-10"
                      />
                      <KeyRound
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                        size={16}
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="account-name" className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Họ và tên <span className="text-rose-500">*</span>
                  </label>
                  <input id="account-name" autoComplete="name"
                    type="text"
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    className="min-h-11 w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-amber-500"
                  />
                </div>
                <div>
                  <label htmlFor="account-phone" className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Số điện thoại
                  </label>
                  <input id="account-phone" autoComplete="tel"
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="min-h-11 w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-amber-500"
                  />
                </div>

                <div className="col-span-full border-t border-slate-800 pt-4 mt-2">
                  <label htmlFor="account-role" className="mb-1.5 block text-sm font-semibold text-slate-700">Vai trò</label>
                  <AccountRoleSelect id="account-role" value={formData.roleName}
                    disabled={formMode === 'EDIT' && !canChangeRole}
                    roles={availableRolesForForm.map(({ value }) => value)}
                    onChange={(roleName) => setFormData({ ...formData, roleName })}
                    className="min-h-11 w-full border-slate-700 bg-slate-950 px-4 py-2.5 text-sm text-slate-100"
                  />
                </div>

                {(activeTab === 'STAFF' || formData.roleName === 'MANAGER') && (
                  <div className="col-span-full">
                    <label className="block text-xs font-bold text-emerald-400 uppercase mb-1 flex items-center gap-1">
                      <DollarSign size={14} /> Lương theo giờ (₫)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={formData.hourlyWage}
                      onChange={(e) => setFormData({ ...formData, hourlyWage: e.target.value })}
                      className="min-h-11 w-full bg-slate-950 border border-emerald-500/30 rounded-xl py-2.5 px-4 text-sm text-emerald-400 focus:border-emerald-500"
                    />
                  </div>
                )}

                {formMode === 'EDIT' && canLockUser && (
                  <div className="col-span-full">
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Trạng thái tài khoản
                    </label>
                    <select
                      value={formData.isActive.toString()}
                      onChange={(e) =>
                        setFormData({ ...formData, isActive: e.target.value === 'true' })
                      }
                      className="min-h-11 w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 px-4 text-sm text-slate-100 focus:border-amber-500 outline-none cursor-pointer"
                    >
                      <option value="true">Đang hoạt động</option>
                      <option value="false">Chặn tài khoản</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-5 py-2.5 rounded-xl font-bold text-slate-400 hover:text-slate-200 transition cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold px-6 py-2.5 rounded-xl transition flex items-center gap-2 cursor-pointer"
                >
                  {saving && <Loader2 className="animate-spin" size={16} />} Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL XÁC NHẬN XÓA USER */}
      {isDeleteOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-sm rounded-3xl p-6 shadow-2xl relative text-center">
            <div className="flex justify-center mb-4">
              <div className="p-3 bg-rose-500/10 text-rose-500 rounded-full">
                <Trash2 size={40} />
              </div>
            </div>
            <h3 className="text-lg font-bold text-slate-100 mb-2">Xác nhận xóa?</h3>
            <p className="text-sm text-slate-400 mb-6">
              Bạn có chắc muốn xóa <b>{userToDelete?.fullName}</b>?
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setIsDeleteOpen(false)}
                className="flex-1 py-2.5 rounded-xl font-bold bg-slate-800 text-slate-300 cursor-pointer"
              >
                Hủy
              </button>
              <button
                onClick={confirmDelete}
                disabled={saving}
                className="flex-1 py-2.5 rounded-xl font-bold bg-rose-500 text-white flex justify-center gap-2 cursor-pointer"
              >
                {saving && <Loader2 className="animate-spin" size={16} />} Xóa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ALERT MODAL */}
      {alert.isOpen && <ActionNotice {...alert} noticeKey={alert} floating />}
    </div>
  );
};

export default ManagerUserPage;
