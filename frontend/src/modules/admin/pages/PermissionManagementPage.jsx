import ActionNotice from '../../../components/ActionNotice';
import { roleLabel } from '../../../utils/roleLabels';
import LoadingState from '../../../components/LoadingState';
import MediaImage from '../../../components/MediaImage';
import { DEFAULT_AVATAR as LOCAL_AVATAR } from '../../../components/imageDelivery';
import React, { useState, useEffect, useMemo } from 'react';
import adminPermissionApi from '../../../api/admin/adminPermissionApi';
import { adminUserApi } from '../../../api/admin/adminUserApi';
import {
  Users, Search, Loader2, Save, ShieldCheck,
  Lock, RotateCcw, Layers, CheckSquare, Square,
  CheckCircle2, AlertCircle
} from 'lucide-react';

// Gom 94 quyền thành 15 cụm chức năng cho gọn giao diện
const PERMISSION_GROUPS = [
  { key: 'AREA_TABLE', title: '1. Khu Vực & Sơ Đồ Bàn', prefixes: ['AREA_', 'TABLE_'] },
  { key: 'USER', title: '2. Tài Khoản & Phân Hạng', prefixes: ['USER_'] },
  { key: 'HRM', title: '3. Ca Làm, Lịch Làm, Chấm Công & Lương', prefixes: ['SHIFT_', 'SCHEDULE_', 'ATTENDANCE_', 'SALARY_'] },
  { key: 'PRODUCT_TOPPING', title: '4. Sản Phẩm & Topping', prefixes: ['PRODUCT_', 'TOPPING_'] },
  { key: 'CATEGORY', title: '5. Danh Mục Sản Phẩm', prefixes: ['CATEGORY_'] },
  { key: 'PROMOTION', title: '6. Khuyến Mãi (Voucher & Combo)', prefixes: ['VOUCHER_', 'COMBO_'] },
  { key: 'NEWS_ADMIN', title: '7. Tin Tức (Quản Trị & Duyệt Bài)', prefixes: ['NEWS_'] },
  { key: 'NEWS_STAFF', title: '8. Tin Tức (Khu Vực Nhân Viên)', prefixes: ['STAFF_NEWS_'] },
  { key: 'FEEDBACK', title: '9. Đánh Giá & Phản Hồi Khách Hàng', prefixes: ['FEEDBACK_'] },
  { key: 'FINANCE', title: '10. Doanh Thu, Hóa Đơn & Phiếu Thu/Chi', prefixes: ['REVENUE_', 'INVOICE_', 'CASH_VOUCHER_'] },
  { key: 'BOOKING', title: '11. Quản Lý Đặt Bàn Trước', prefixes: ['BOOKING_'] },
  { key: 'WAITER_OPS', title: '12. Nghiệp Vụ Phục Vụ (Waiter)', prefixes: ['WAITER_'] },
  { key: 'CASHIER_OPS', title: '13. Nghiệp Vụ Thu Ngân (Cashier)', prefixes: ['CASHIER_'] },
  { key: 'BARISTA_OPS', title: '14. Nghiệp Vụ Pha Chế (Barista)', prefixes: ['BARISTA_'] },
  { key: 'CUSTOMER_OPS', title: '15. Cổng Khách Hàng Thành Viên', prefixes: ['CUSTOMER_'] },
];


const roleColors = {
  OWNER: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
  ADMIN: 'bg-red-500/10 text-red-500 border-red-500/20',
  MANAGER: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
  WAITER: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
  BARISTA: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
  CASHIER: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
  CUSTOMER: 'bg-slate-700/50 text-slate-300 border-slate-600',
  USER: 'bg-slate-700/50 text-slate-300 border-slate-600'
};

const PermissionManagementPage = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [usersList, setUsersList] = useState([]);
  const [rolesList, setRolesList] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [featureRoles, setFeatureRoles] = useState({});
  const [canManageBaristaStock, setCanManageBaristaStock] = useState(false);

  const [userPermissionsMap, setUserPermissionsMap] = useState({});
  const [userMandatoryMap, setUserMandatoryMap] = useState({});
  const [rolePermissionsMap, setRolePermissionsMap] = useState({});
  const [roleMandatoryMap, setRoleMandatoryMap] = useState({});

  const [mode, setMode] = useState('USER'); // 'USER' | 'ROLE'
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [selectedRoleId, setSelectedRoleId] = useState(null);
  const [syncRoleToUsers, setSyncRoleToUsers] = useState(true);

  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [permSearch, setPermSearch] = useState('');
  const [permFilterType, setPermFilterType] = useState('ALL'); // 'ALL' | 'CHECKED' | 'MANDATORY'

  const [alert, setAlert] = useState({ isOpen: false, type: 'success', title: '', message: '' });

  const showAlert = (type, title, message) => {
    setAlert({ isOpen: true, type, title, message });
  };

  const getDefaultAvatar = (name) =>
    LOCAL_AVATAR;

  const fetchMatrixData = async () => {
    setLoading(true);
    try {
      const [matrixRes, allUsersRes] = await Promise.all([
        adminPermissionApi.getMatrix(),
        adminUserApi.getAllUsers().catch(() => [])
      ]);

      const matrixData = matrixRes?.data?.permissions ? matrixRes.data : matrixRes;
      const rawAllUsers = allUsersRes?.data?.data || allUsersRes?.data || allUsersRes || [];

      // Map avatar từ danh sách user đầy đủ (nếu có)
      const avatarById = {};
      if (Array.isArray(rawAllUsers)) {
        rawAllUsers.forEach(u => {
          if (u?.id && u?.avatar) avatarById[u.id] = u.avatar;
        });
      }

      const permList = Array.isArray(matrixData?.permissions) ? matrixData.permissions : [];
      const rList = Array.isArray(matrixData?.roles) ? matrixData.roles : [];
      const mUsers = (Array.isArray(matrixData?.users) ? matrixData.users : []).map(u => ({
        ...u,
        avatar: u.avatar || avatarById[u.id] || null
      }));

      setPermissions(permList);
      setFeatureRoles(matrixData?.featureRoles ?? {});
      setCanManageBaristaStock(matrixData?.canManageBaristaStock === true);
      setRolesList(rList);
      setUsersList(mUsers);

      const uPermMap = {};
      const uMandMap = {};
      mUsers.forEach(u => {
        uPermMap[u.id] = [...(u.permissionIds || [])];
        uMandMap[u.id] = [...(u.mandatoryPermissionIds || [])];
      });
      setUserPermissionsMap(uPermMap);
      setUserMandatoryMap(uMandMap);

      const rPermMap = {};
      const rMandMap = {};
      rList.forEach(r => {
        rPermMap[r.id] = [...(r.defaultPermissionIds || [])];
        rMandMap[r.id] = [...(r.mandatoryPermissionIds || [])];
      });
      setRolePermissionsMap(rPermMap);
      setRoleMandatoryMap(rMandMap);

      if (!selectedUserId && mUsers.length > 0) {
        const firstStaff = mUsers.find(u => u.roleName !== 'CUSTOMER' && u.roleName !== 'USER') || mUsers[0];
        setSelectedUserId(firstStaff.id);
      }
      if (!selectedRoleId && rList.length > 0) {
        const defaultRole = rList.find(r => r.roleName === 'MANAGER') || rList[0];
        setSelectedRoleId(defaultRole.id);
      }
    } catch (error) {
      showAlert('error', 'Lỗi', 'Không thể tải dữ liệu phân quyền từ hệ thống!');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMatrixData();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedUser = useMemo(
    () => usersList.find(u => u.id === selectedUserId) || null,
    [usersList, selectedUserId]
  );

  const selectedRole = useMemo(
    () => rolesList.find(r => r.id === selectedRoleId) || null,
    [rolesList, selectedRoleId]
  );

  const activeAssignedIds = useMemo(() => {
    if (mode === 'USER') {
      return selectedUserId ? (userPermissionsMap[selectedUserId] || []) : [];
    }
    return selectedRoleId ? (rolePermissionsMap[selectedRoleId] || []) : [];
  }, [mode, selectedUserId, selectedRoleId, userPermissionsMap, rolePermissionsMap]);

  const activeMandatorySet = useMemo(() => {
    if (mode === 'USER') {
      if (!selectedUser) return new Set();
      if (selectedUser.roleName === 'ADMIN') return new Set(permissions.map(p => p.id));
      return new Set(userMandatoryMap[selectedUser.id] || []);
    } else {
      if (!selectedRole) return new Set();
      if (selectedRole.roleName === 'ADMIN') return new Set(permissions.map(p => p.id));
      return new Set(roleMandatoryMap[selectedRole.id] || []);
    }
  }, [mode, selectedUser, selectedRole, userMandatoryMap, roleMandatoryMap, permissions]);

  const groupedPermissions = useMemo(() => {
    const keyword = permSearch.trim().toLowerCase();

    const targetRole = mode === 'USER' ? selectedUser?.roleName : selectedRole?.roleName;
    const filteredPerms = permissions.filter(p => {
      const applicableRoles = featureRoles[p.permissionCode];
      if (targetRole !== 'ADMIN' && applicableRoles && !applicableRoles.includes(targetRole)) return false;
      if (p.permissionCode === 'BARISTA_STOCK_UPDATE'
        && (!canManageBaristaStock || mode !== 'USER' || selectedUser?.roleName !== 'BARISTA')) return false;
      const matchKeyword =
        !keyword ||
        (p.permissionCode || '').toLowerCase().includes(keyword) ||
        (p.description || '').toLowerCase().includes(keyword) ||
        (p.permissionCode === 'BARISTA_STOCK_UPDATE' && 'chỉnh số lượng tồn kho món'.includes(keyword));

      if (!matchKeyword) return false;
      if (permFilterType === 'CHECKED') return activeAssignedIds.includes(p.id);
      if (permFilterType === 'MANDATORY') return activeMandatorySet.has(p.id);
      return true;
    });

    const assignedIds = new Set();
    const groups = [];

    PERMISSION_GROUPS.forEach(group => {
      const items = filteredPerms.filter(p =>
        group.prefixes.some(prefix => (p.permissionCode || '').startsWith(prefix))
      );
      items.forEach(item => assignedIds.add(item.id));
      if (items.length > 0) groups.push({ ...group, items });
    });

    const remaining = filteredPerms.filter(p => !assignedIds.has(p.id));
    if (remaining.length > 0) {
      groups.push({ key: 'OTHER', title: '16. Quyền Hệ Thống Khác', items: remaining });
    }

    return groups;
  }, [permissions, permSearch, permFilterType, activeAssignedIds, activeMandatorySet, canManageBaristaStock, mode, selectedUser?.roleName, selectedRole?.roleName, featureRoles]);

  const filteredUsersList = useMemo(() => {
    return usersList.filter(u => {
      const matchRole =
        roleFilter === 'ALL'
          ? u.roleName !== 'CUSTOMER' && u.roleName !== 'USER'
          : u.roleName === roleFilter;

      const q = userSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        (u.fullName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q);

      return matchRole && matchSearch;
    });
  }, [usersList, roleFilter, userSearch]);

  const handleTogglePermission = (permId) => {
    if (activeMandatorySet.has(permId)) return;

    if (mode === 'USER' && selectedUserId) {
      setUserPermissionsMap(prev => {
        const current = prev[selectedUserId] || [];
        const next = current.includes(permId)
          ? current.filter(id => id !== permId)
          : [...current, permId];
        return { ...prev, [selectedUserId]: next };
      });
    } else if (mode === 'ROLE' && selectedRoleId) {
      setRolePermissionsMap(prev => {
        const current = prev[selectedRoleId] || [];
        const next = current.includes(permId)
          ? current.filter(id => id !== permId)
          : [...current, permId];
        return { ...prev, [selectedRoleId]: next };
      });
    }
  };

  const handleToggleGroup = (groupItems) => {
    const editableIds = groupItems.map(p => p.id).filter(id => !activeMandatorySet.has(id));
    if (editableIds.length === 0) return;

    const allChecked = editableIds.every(id => activeAssignedIds.includes(id));

    if (mode === 'USER' && selectedUserId) {
      setUserPermissionsMap(prev => {
        const current = new Set(prev[selectedUserId] || []);
        editableIds.forEach(id => (allChecked ? current.delete(id) : current.add(id)));
        return { ...prev, [selectedUserId]: Array.from(current) };
      });
    } else if (mode === 'ROLE' && selectedRoleId) {
      setRolePermissionsMap(prev => {
        const current = new Set(prev[selectedRoleId] || []);
        editableIds.forEach(id => (allChecked ? current.delete(id) : current.add(id)));
        return { ...prev, [selectedRoleId]: Array.from(current) };
      });
    }
  };

  const handleSaveUser = async () => {
    if (!selectedUserId) return;
    setSaving(true);
    try {
      const payloadIds = userPermissionsMap[selectedUserId] || [];
      const res = await adminPermissionApi.updateUserPermissions(selectedUserId, payloadIds);
      const savedIds = res?.permissionIds || payloadIds;
      setUserPermissionsMap(prev => ({ ...prev, [selectedUserId]: savedIds }));
      showAlert('success', 'Thành công', 'Đã lưu phân quyền cho tài khoản!');
    } catch (err) {
      showAlert('error', 'Thất bại', err.response?.data?.error || 'Không thể cập nhật quyền!');
    } finally {
      setSaving(false);
    }
  };

  const handleResetUser = async () => {
    if (!selectedUserId) return;
    setSaving(true);
    try {
      const res = await adminPermissionApi.resetUserPermissions(selectedUserId);
      const defaultIds = res?.permissionIds || [];
      setUserPermissionsMap(prev => ({ ...prev, [selectedUserId]: defaultIds }));
      showAlert('success', 'Đã khôi phục', 'Quyền của tài khoản đã trở về đúng mặc định theo chức vụ!');
    } catch (err) {
      showAlert('error', 'Thất bại', err.response?.data?.error || 'Không thể khôi phục quyền mặc định!');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRole = async () => {
    if (!selectedRoleId) return;
    setSaving(true);
    try {
      const payloadIds = rolePermissionsMap[selectedRoleId] || [];
      const res = await adminPermissionApi.updateRolePermissions(
        selectedRoleId,
        payloadIds,
        syncRoleToUsers
      );
      const savedIds = res?.permissionIds || payloadIds;
      setRolePermissionsMap(prev => ({ ...prev, [selectedRoleId]: savedIds }));
      if (syncRoleToUsers) await fetchMatrixData();

      showAlert(
        'success',
        'Thành công',
        syncRoleToUsers
          ? 'Đã lưu quyền vai trò và đồng bộ xuống toàn bộ nhân sự liên quan!'
          : 'Đã lưu cấu hình quyền mặc định cho vai trò!'
      );
    } catch (err) {
      showAlert('error', 'Thất bại', err.response?.data?.error || 'Không thể cập nhật quyền vai trò!');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col h-full gap-5">
      {/* HEADER TRANG */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-3">
            <ShieldCheck className="text-amber-500" /> Phân Quyền Hệ Thống
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Quản lý bộ quyền mặc định theo từng vai trò (7 chức vụ) hoặc tinh chỉnh quyền riêng cho từng nhân sự.
          </p>
        </div>

        {/* Chuyển chế độ Cá nhân / Vai trò */}
        <div className="flex flex-wrap items-center gap-2 bg-slate-950/70 p-1.5 rounded-2xl border border-slate-800 w-fit">
          <button
            type="button"
            onClick={() => setMode('USER')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold uppercase tracking-wide transition cursor-pointer flex items-center gap-2 ${
              mode === 'USER'
                ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Users size={15} /> Theo Cá Nhân
          </button>
          <button
            type="button"
            onClick={() => setMode('ROLE')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold uppercase tracking-wide transition cursor-pointer flex items-center gap-2 ${
              mode === 'ROLE'
                ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Layers size={15} /> Mặc Định Theo Vai Trò
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingState tone="dark" variant="rows" message="Đang tải dữ liệu ma trận phân quyền…" className="p-4 sm:p-5" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1 min-h-0">
          {/* CỘT TRÁI: DANH SÁCH TÀI KHOẢN HOẶC VAI TRÒ */}
          <div className="lg:col-span-4 xl:col-span-3 bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3 max-h-[76vh] overflow-hidden shadow-xl">
            {mode === 'USER' ? (
              <>
                <div className="text-xs font-extrabold uppercase text-slate-400 tracking-wider">
                  1. Chọn Tài Khoản ({filteredUsersList.length})
                </div>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={15} />
                  <input
                    type="text"
                    placeholder="Tìm tên hoặc email..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2 pl-9 pr-3 text-xs text-slate-100 focus:border-amber-500 outline-none"
                  />
                </div>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2 px-3 text-xs font-bold text-slate-300 focus:border-amber-500 outline-none cursor-pointer"
                >
                  <option value="ALL">Tất cả Nhân sự & Quản lý</option>
                  <option value="MANAGER">{roleLabel('MANAGER')}</option>
                  <option value="WAITER">{roleLabel('WAITER')}</option>
                  <option value="CASHIER">{roleLabel('CASHIER')}</option>
                  <option value="BARISTA">{roleLabel('BARISTA')}</option>
                  <option value="ADMIN">{roleLabel('ADMIN')}</option>
                  <option value="OWNER">{roleLabel('OWNER')}</option>
                  <option value="CUSTOMER">{roleLabel('CUSTOMER')}</option>
                </select>

                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                  {filteredUsersList.map(u => {
                    const isSelected = u.id === selectedUserId;
                    const count = (userPermissionsMap[u.id] || []).length;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setSelectedUserId(u.id)}
                        className={`w-full text-left p-3 rounded-xl border transition flex items-center gap-3 cursor-pointer ${
                          isSelected
                            ? 'bg-amber-500/15 border-amber-500/60 shadow-md'
                            : 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700'
                        }`}
                      >
                        <MediaImage fallback={LOCAL_AVATAR} deliveryWidth={192}
                          src={u.avatar || getDefaultAvatar(u.fullName)}
                          alt=""
                          className="w-9 h-9 rounded-full object-cover border border-slate-700 flex-shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className={`text-xs font-bold truncate ${isSelected ? 'text-amber-400' : 'text-slate-200'}`}>
                            {u.fullName || u.email}
                          </p>
                          <div className="flex items-center justify-between gap-2 mt-1">
                            <span className={`px-1.5 py-0.5 text-[9px] font-extrabold rounded border ${roleColors[u.roleName] || roleColors.CUSTOMER}`}>
                              {roleLabel(u.roleName)}
                            </span>
                            <span className="text-[10px] text-slate-400 font-semibold">{count} quyền</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <div className="text-xs font-extrabold uppercase text-slate-400 tracking-wider">
                  1. Chọn Vai Trò ({rolesList.length})
                </div>
                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                  {rolesList.map(r => {
                    const isSelected = r.id === selectedRoleId;
                    const count = (rolePermissionsMap[r.id] || []).length;
                    const mandCount = (roleMandatoryMap[r.id] || []).length;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedRoleId(r.id)}
                        className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer ${
                          isSelected
                            ? 'bg-amber-500/15 border-amber-500/60 shadow-md'
                            : 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`px-2 py-0.5 text-[10px] font-extrabold rounded border ${roleColors[r.roleName] || roleColors.CUSTOMER}`}>
                            {roleLabel(r.roleName)}
                          </span>
                          <span className="text-[11px] font-bold text-emerald-400">{count} quyền</span>
                        </div>
                        {mandCount > 0 && (
                          <p className="text-[10px] text-amber-400/80 mt-1 flex items-center gap-1">
                            <Lock size={10} /> {mandCount} quyền cốt lõi khóa cứng
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* CỘT PHẢI: 15 CỤM CHỨC NĂNG */}
          <div className="lg:col-span-8 xl:col-span-9 bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col gap-4 max-h-[76vh] overflow-hidden shadow-xl">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3.5 border-b border-slate-800">
              <div>
                {mode === 'USER' && selectedUser ? (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-base font-extrabold text-slate-100">{selectedUser.fullName}</span>
                    <span className={`px-2 py-0.5 text-[10px] font-extrabold rounded border ${roleColors[selectedUser.roleName] || roleColors.CUSTOMER}`}>
                      {roleLabel(selectedUser.roleName)}
                    </span>
                    <span className="text-xs text-slate-400">
                      • Đang bật <b className="text-emerald-400">{activeAssignedIds.length}</b>/{permissions.length} quyền
                    </span>
                  </div>
                ) : mode === 'ROLE' && selectedRole ? (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-base font-extrabold text-slate-100">
                      {roleLabel(selectedRole.roleName)}
                    </span>
                    <span className="text-xs text-slate-400">
                      • Mặc định <b className="text-emerald-400">{activeAssignedIds.length}</b>/{permissions.length} quyền
                    </span>
                  </div>
                ) : (
                  <span className="text-sm text-slate-400">Chọn đối tượng bên trái để phân quyền</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {mode === 'USER' && selectedUser && (
                  <>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleResetUser}
                      className="px-3.5 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition"
                    >
                      <RotateCcw size={14} /> Khôi Phục Mặc Định
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSaveUser}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold uppercase flex items-center gap-1.5 shadow-lg shadow-amber-500/20 cursor-pointer disabled:opacity-50 transition"
                    >
                      {saving ? <Loader2 className="animate-spin" size={14} /> : <Save size={14} />}
                      Lưu Phân Quyền
                    </button>
                  </>
                )}

                {mode === 'ROLE' && selectedRole && (
                  <>
                    <label className="flex items-center gap-2 text-xs text-slate-300 bg-slate-950 px-3 py-2 rounded-xl border border-slate-800 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={syncRoleToUsers}
                        onChange={(e) => setSyncRoleToUsers(e.target.checked)}
                        className="accent-amber-500 w-3.5 h-3.5 cursor-pointer"
                      />
                      <span>Đồng bộ cho toàn bộ {roleLabel(selectedRole.roleName)}</span>
                    </label>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSaveRole}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold uppercase flex items-center gap-1.5 shadow-lg shadow-amber-500/20 cursor-pointer disabled:opacity-50 transition"
                    >
                      {saving ? <Loader2 className="animate-spin" size={14} /> : <Save size={14} />}
                      Lưu Quyền Vai Trò
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Tìm kiếm & Lọc trạng thái quyền */}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={15} />
                <input
                  type="text"
                  placeholder="Tìm theo mã quyền (VD: VOUCHER_CREATE) hoặc mô tả tiếng Việt..."
                  value={permSearch}
                  onChange={(e) => setPermSearch(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2 pl-9 pr-3 text-xs text-slate-100 focus:border-amber-500 outline-none"
                />
              </div>
              <div className="flex gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
                {[
                  { id: 'ALL', label: 'Tất cả' },
                  { id: 'CHECKED', label: 'Đang bật' },
                  { id: 'MANDATORY', label: 'Bắt buộc' }
                ].map(f => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPermFilterType(f.id)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      permFilterType === f.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Danh sách 15 cụm */}
            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              {groupedPermissions.length === 0 ? (
                <div className="text-center py-12 text-xs text-slate-500">
                  Không tìm thấy quyền nào khớp với bộ lọc hiện tại.
                </div>
              ) : (
                groupedPermissions.map(group => {
                  const editableItems = group.items.filter(p => !activeMandatorySet.has(p.id));
                  const isAllEditableChecked =
                    editableItems.length > 0 &&
                    editableItems.every(p => activeAssignedIds.includes(p.id));

                  return (
                    <div key={group.key} className="bg-slate-950/60 border border-slate-800 rounded-2xl overflow-hidden">
                      <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2">
                        <h4 className="text-xs font-extrabold text-amber-400">
                          {group.title} <span className="text-slate-500 font-normal">({group.items.length})</span>
                        </h4>

                        {editableItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleToggleGroup(group.items)}
                            className="text-[11px] font-bold text-slate-300 hover:text-amber-400 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 transition cursor-pointer"
                          >
                            {isAllEditableChecked ? <CheckSquare size={13} className="text-amber-500" /> : <Square size={13} />}
                            <span>{isAllEditableChecked ? 'Bỏ chọn nhóm' : 'Chọn cả nhóm'}</span>
                          </button>
                        )}
                      </div>

                      <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {group.items.map(perm => {
                          const isMandatory = activeMandatorySet.has(perm.id);
                          const isChecked = isMandatory || activeAssignedIds.includes(perm.id);

                          return (
                            <label
                              key={perm.id}
                              className={`flex items-start gap-3 p-2.5 rounded-xl border transition select-none ${
                                isMandatory
                                  ? 'bg-amber-500/5 border-amber-500/25 cursor-not-allowed opacity-90'
                                  : isChecked
                                  ? 'bg-emerald-500/5 border-emerald-500/30 hover:border-emerald-500/50 cursor-pointer'
                                  : 'bg-slate-900/70 border-slate-800/80 hover:border-slate-700 cursor-pointer'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                disabled={isMandatory}
                                onChange={() => handleTogglePermission(perm.id)}
                                className="mt-0.5 w-4 h-4 accent-amber-500 rounded cursor-pointer disabled:cursor-not-allowed flex-shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[11px] font-extrabold text-slate-200 font-mono">
                                    {perm.permissionCode === 'BARISTA_STOCK_UPDATE' ? 'Chỉnh số lượng tồn kho món' : perm.permissionCode}
                                  </span>
                                  {isMandatory && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 bg-amber-500/15 text-amber-400 border border-amber-500/30 rounded text-[9px] font-bold">
                                      <Lock size={9} /> Bắt buộc
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                                  {perm.description}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ALERT MODAL */}
      {alert.isOpen && <ActionNotice {...alert} noticeKey={alert} floating />}
    </div>
  );
};

export default PermissionManagementPage;
