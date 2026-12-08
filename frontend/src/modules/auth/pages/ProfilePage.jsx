import { vnd as sharedVnd } from '../../../utils/money';
import { formatPoints, getMembershipRank, rankLabel } from '../../../utils/membership';
import { roleLabel } from '../../../utils/roleLabels';
import LoadingState from '../../../components/LoadingState';
import ActionNotice from '../../../components/ActionNotice';
import CustomerVoucherList from '../../customer/components/CustomerVoucherList';
import MediaImage from '../../../components/MediaImage';
import { DEFAULT_AVATAR as LOCAL_AVATAR } from '../../../components/imageDelivery';
import React, { useState, useEffect, useMemo } from 'react';
import { useActionDialog } from '../../../components/ActionDialog';
import { userApi } from '../../../api/userApi';
import { clearSession, readSessionRole } from '../authSession';
import { loginPathForLocation } from '../portalAccess';
import {
  User, Mail, Phone, Lock, Camera, Save,
  Eye, EyeOff, Loader2, CheckCircle2, AlertCircle, X, KeyRound, Edit, XCircle,
  Briefcase, Star, Crown, Award, Sparkles, ShieldCheck, LogOut
} from 'lucide-react';
import { useNavigate, useLocation, useOutletContext } from 'react-router-dom';

const extractRoleName = (roleInput) => {
  if (!roleInput) return '';
  if (typeof roleInput === 'object') {
    return roleInput.roleName || roleInput.name || roleInput.role || '';
  }
  return String(roleInput);
};

const extractPermList = (source) => {
  if (!Array.isArray(source)) return [];
  return source
    .map((p) => (typeof p === 'string' ? p : p?.permissionCode || p?.code || p?.authority || p?.name || ''))
    .filter(Boolean)
    .map((p) => String(p).toUpperCase().replace(/^ROLE_/, '').trim());
};

const ProfilePage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const ask = useActionDialog();
  const outletContext = useOutletContext() || {};

  const [isEditing, setIsEditing] = useState(false);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [avatar, setAvatar] = useState('');

  const [role, setRole] = useState('');
  const [userPermissions, setUserPermissions] = useState([]);
  const [hourlyWage, setHourlyWage] = useState(0);
  const [rankName, setRankName] = useState(null);
  const [loyaltyPoints, setLoyaltyPoints] = useState(0);

  const [selectedAvatarFile, setSelectedAvatarFile] = useState(null);
  const [originalData, setOriginalData] = useState({ fullName: '', phone: '', email: '', avatar: '' });

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [modal, setModal] = useState({ isOpen: false, type: 'success', title: '', message: '' });

  const isPathAdmin = location.pathname.startsWith('/admin');
  const isPathManager = location.pathname.startsWith('/manager');
  const isPathStaff = location.pathname.startsWith('/staff');

  const rawRoleName = extractRoleName(role) || extractRoleName(outletContext.rawRole);
  const cleanRole = String(rawRoleName || '').toUpperCase().replace(/^ROLE_/, '').trim();

  const isFullAccess = useMemo(() => {
    return (
      Boolean(outletContext.isAdmin) ||
      Boolean(outletContext.isOwner) ||
      Boolean(outletContext.isManager) ||
      ['ADMIN', 'SUPER_ADMIN', 'OWNER', 'MANAGER'].includes(cleanRole)
    );
  }, [outletContext.isAdmin, outletContext.isOwner, outletContext.isManager, cleanRole]);

  const grantedPermCount = useMemo(() => {
    const merged = new Set([
      ...extractPermList(outletContext.permissions),
      ...extractPermList(outletContext.userPermissions),
      ...userPermissions,
    ]);
    return merged.size;
  }, [outletContext.permissions, outletContext.userPermissions, userPermissions]);

  const isAdminView = isPathAdmin || isPathManager || (isPathStaff && isFullAccess);
  const isStaffView = isPathStaff && !isAdminView;
  const isCustomerView = !isAdminView && !isStaffView;
  const showsMembership = isCustomerView && (!cleanRole || ['CUSTOMER', 'USER'].includes(cleanRole));

  const getRoleDisplayName = (value) => roleLabel(extractRoleName(value) || extractRoleName(outletContext.rawRole));

  const getRankBadgeStyle = (rank) => {
    const r = String(rank ?? '').toUpperCase();
    if (r === 'DIAMOND' || r === 'KIM CƯƠNG') {
      return {
        bg: 'bg-cyan-50 border-cyan-200 text-cyan-700',
        icon: <Sparkles className="text-cyan-600" size={16} />,
        label: 'THÀNH VIÊN KIM CƯƠNG',
      };
    }
    if (r === 'GOLD' || r === 'VÀNG') {
      return {
        bg: 'bg-amber-100/80 border-amber-300 text-amber-900',
        icon: <Crown className="text-amber-600" size={16} />,
        label: 'THÀNH VIÊN VÀNG',
      };
    }
    if (r === 'SILVER' || r === 'BẠC') {
      return {
        bg: 'bg-slate-100 border-slate-300 text-slate-700',
        icon: <Award className="text-slate-500" size={16} />,
        label: 'THÀNH VIÊN BẠC',
      };
    }
    return {
      bg: 'bg-[#f4efe6] border-[#dfd5c3] text-[#7c5c37]',
      icon: <Award className="text-[#9c7649]" size={16} />,
      label: rank ? 'THÀNH VIÊN ' + rankLabel(rank).toUpperCase() : 'CHƯA XẾP HẠNG',
    };
  };

  const showModal = (type, title, message) => setModal({ isOpen: true, type, title, message });
  const closeModal = () => setModal({ ...modal, isOpen: false });

  useEffect(() => {
    let active = true;
    userApi.getProfile().then((response) => {
      if (!active) return;
      const userData = response?.user || response?.data || response || {};

      const storedUser = JSON.parse(
        localStorage.getItem('user_info') || localStorage.getItem('user') || '{}'
      );

      setFullName(userData.fullName || storedUser.fullName || '');
      setPhone(userData.phone || storedUser.phone || '');
      setEmail(userData.email || storedUser.email || '');
      setAvatar(userData.avatar || storedUser.avatar || '');

      const resolvedRole =
        userData.role ||
        userData.roleName ||
        storedUser.role ||
        storedUser.roleName ||
        outletContext.rawRole ||
        (isPathAdmin ? 'ADMIN' : isPathManager ? 'MANAGER' : isPathStaff ? 'STAFF' : 'CUSTOMER');

      setRole(resolvedRole);
      setHourlyWage(userData.hourlyWage ?? storedUser.hourlyWage ?? 0);

      const perms = Array.from(
        new Set([
          ...extractPermList(userData.permissions),
          ...extractPermList(userData.permissionCodes),
          ...extractPermList(userData.role?.permissions),
          ...extractPermList(storedUser.permissions),
          ...extractPermList(storedUser.permissionCodes),
        ])
      );
      setUserPermissions(perms);

      setRankName(getMembershipRank(userData));
      setLoyaltyPoints(userData.loyaltyPoints ?? 0);

      setOriginalData({
        fullName: userData.fullName || storedUser.fullName || '',
        phone: userData.phone || storedUser.phone || '',
        email: userData.email || storedUser.email || '',
        avatar: userData.avatar || storedUser.avatar || '',
      });
    }).catch(() => {
      if (active) showModal('error', 'Lỗi dữ liệu', 'Không thể tải thông tin cá nhân!');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAvatarLocalSelect = (e) => {
    if (!isEditing) return;
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      return showModal('error', 'Kích thước lớn', 'Vui lòng chọn ảnh dưới 5MB!');
    }

    const localPreviewUrl = URL.createObjectURL(file);
    setSelectedAvatarFile(file);
    setAvatar(localPreviewUrl);
  };

  const handleCancelEdit = () => {
    setFullName(originalData.fullName);
    setPhone(originalData.phone);
    setEmail(originalData.email);
    setAvatar(originalData.avatar);
    setSelectedAvatarFile(null);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setIsEditing(false);
  };

  const isSensitiveChanged =
    email !== originalData.email || phone !== originalData.phone || newPassword.trim() !== '';

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    if (newPassword && newPassword !== confirmPassword) {
      return showModal('error', 'Lỗi nhập liệu', 'Mật khẩu mới không khớp!');
    }
    if (isSensitiveChanged && !currentPassword.trim()) {
      return showModal('error', 'Xác thực bảo mật', 'Vui lòng nhập "Mật khẩu hiện tại" để xác nhận!');
    }

    setSaving(true);
    try {
      const payload = {
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim(),
      };
      if (currentPassword.trim()) payload.currentPassword = currentPassword.trim();
      if (newPassword.trim()) payload.newPassword = newPassword.trim();

      const updateRes = await userApi.updateProfile(payload, selectedAvatarFile);
      const updatedUser = updateRes?.user || updateRes?.data || updateRes;
      const newAvatar = updatedUser?.avatar ?? originalData.avatar;

      const userInfo = JSON.parse(
        localStorage.getItem('user_info') || localStorage.getItem('user') || '{}'
      );
      userInfo.fullName = fullName.trim();
      userInfo.email = email.trim();
      userInfo.phone = phone.trim();
      userInfo.avatar = newAvatar;
      localStorage.setItem('user_info', JSON.stringify(userInfo));
      if (localStorage.getItem('user')) {
        localStorage.setItem('user', JSON.stringify(userInfo));
      }

      window.dispatchEvent(new Event('profileUpdated'));
      setAvatar(newAvatar);
      if (updatedUser?.membershipRank !== undefined) setRankName(getMembershipRank(updatedUser));
      setLoyaltyPoints((current) => updatedUser?.loyaltyPoints ?? current);
      setOriginalData({
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        avatar: newAvatar,
      });
      setSelectedAvatarFile(null);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setIsEditing(false);

      showModal('success', 'Thành công!', 'Thông tin cá nhân đã được cập nhật.');
    } catch (err) {
      const errorMsg =
        err.response?.data?.message || err.message || 'Cập nhật thất bại hoặc Mật khẩu hiện tại sai!';
      showModal('error', 'Cập nhật thất bại', errorMsg);
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    if (!await ask({ title: 'Đăng xuất', message: 'Bạn muốn đăng xuất khỏi tài khoản này?', confirmLabel: 'Đăng xuất', danger: true })) return;
    const loginPath = loginPathForLocation(location.pathname, readSessionRole());
    clearSession();
    if (isPathAdmin || isPathManager || isPathStaff) navigate(loginPath, { replace: true });
    else navigate('/', { replace: true, state: { customerLoggedOut: true } });
  };

  const logoutButton = (
    <button type="button" onClick={handleLogout} disabled={saving}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition disabled:opacity-50 ${
        isAdminView ? 'border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
          : isStaffView ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
          : 'coffee-customer-pill'
      }`}>
      <LogOut size={16} aria-hidden="true" /> Đăng xuất
    </button>
  );

  if (loading) {
    if (isCustomerView) {
      return <div className="coffee-customer-frame coffee-customer-page">
        <header className="coffee-customer-page-header">
          <h1 className="coffee-customer-title">Hồ sơ cá nhân</h1>
        </header>
        <LoadingState message="Đang tải hồ sơ…" variant="page" />
        <div className="mt-4 flex justify-end">{logoutButton}</div>
      </div>;
    }
    return (
      <div className={`flex flex-col items-center gap-3 ${isAdminView ? '' : 'min-h-dvh'}`}>
        <LoadingState message="Đang tải hồ sơ…" variant="page" tone={isAdminView ? 'dark' : isStaffView ? 'staff' : 'coffee'} />
        {logoutButton}
      </div>
    );
  }

  const theme = {
    wrapper: isAdminView
      ? 'w-full text-slate-100 font-sans'
      : isStaffView
      ? 'min-h-screen py-6 sm:py-8 px-4 sm:px-6 bg-slate-50 text-slate-800 font-sans'
      : 'coffee-customer-frame coffee-customer-page',

    cardBg: isAdminView
      ? 'bg-slate-900/90 border border-slate-800/80 rounded-3xl p-6 sm:p-8 backdrop-blur-md relative shadow-2xl'
      : isStaffView
      ? 'bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 relative shadow-sm max-w-4xl mx-auto'
      : 'coffee-customer-surface relative p-4 sm:p-8',

    primaryBtn: isAdminView
      ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold shadow-lg shadow-amber-500/20'
      : isStaffView
      ? 'bg-emerald-600 hover:bg-emerald-700 text-white font-bold'
      : 'bg-[#3D291D] hover:bg-[#2A1B12] text-[#FDFBF7] font-bold shadow-lg shadow-[#3D291D]/20',

    cancelBtn: isAdminView
      ? 'bg-slate-800 hover:bg-slate-700 text-slate-300'
      : isStaffView
      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
      : 'bg-[#F2ECE1] hover:bg-[#E5DBCB] text-[#5A4333]',

    inputBg: isAdminView
      ? 'bg-slate-950 border-slate-800 text-slate-100 focus:border-amber-500'
      : isStaffView
      ? 'bg-slate-50 border-slate-200 text-slate-800 focus:border-emerald-500'
      : 'bg-[#FCFAF7] border-[#E5DBCB] text-[#2C1E16] focus:border-[#9C7649] focus:bg-white',

    readOnlyBg: isAdminView
      ? 'bg-slate-950/70 border-slate-800 text-slate-200 font-semibold'
      : isStaffView
      ? 'bg-slate-100/70 border-slate-200 text-slate-700 font-semibold'
      : 'bg-[#F9F6F0] border-[#EADFCF] text-[#4A3728] font-semibold',

    accentText: isAdminView
      ? 'text-amber-500'
      : isStaffView
      ? 'text-emerald-600'
      : 'text-[#9C7649]',

    avatarBorder: isAdminView
      ? 'border-amber-500 bg-slate-950'
      : isStaffView
      ? 'border-emerald-500 bg-emerald-50'
      : 'border-[#9C7649] bg-[#F5EFE6]',

    iconColor: isAdminView
      ? 'text-amber-500'
      : isStaffView
      ? 'text-emerald-600'
      : 'text-[#8C6239]',
  };

  const rankBadge = getRankBadgeStyle(rankName);

  const accessSummaryText = isFullAccess
    ? 'Toàn quyền (Full Access)'
    : isAdminView
    ? `Phân quyền chức năng (${grantedPermCount} quyền)${
        hourlyWage > 0
          ? ` · ${sharedVnd.format(hourlyWage)}/giờ`
          : ''
      }`
    : `${
        hourlyWage
          ? sharedVnd.format(hourlyWage)
          : '25.000 ₫'
      } / giờ`;

  return (
    <div className={theme.wrapper}>
      {isCustomerView && (
        <header className="coffee-customer-page-header">
          <h1 className="coffee-customer-title">Hồ sơ cá nhân</h1>
        </header>
      )}
      {isStaffView && (
          <h1
            className={`mb-6 text-center text-xl font-extrabold tracking-tight sm:mb-8 sm:text-2xl ${
              isStaffView ? 'text-slate-800' : 'text-[#2C1E16]'
            }`}
          >
            Hồ Sơ Cá Nhân
          </h1>
      )}

      <div className={`${theme.cardBg}${isCustomerView ? ' coffee-profile-card' : ''}`}>
        {!isEditing && (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className={`coffee-profile-edit hidden sm:flex absolute top-6 right-6 items-center gap-2 border px-4 py-2 rounded-xl font-bold transition cursor-pointer text-xs uppercase tracking-wider ${
              isAdminView
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-400 hover:bg-amber-500/20'
                : isStaffView
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                : 'bg-[#F7F2EB] border-[#E5DBCB] text-[#5A3E2B] hover:bg-[#EBDDC9]'
            }`}
          >
            <Edit size={16} /> Cập nhật thông tin
          </button>
        )}

        <div className={`${isCustomerView ? 'coffee-profile-summary ' : ''}flex flex-col items-center mb-8`}>
          <div className="relative group">
            <div
              className={`w-28 h-28 sm:w-32 sm:h-32 rounded-full overflow-hidden border-4 flex items-center justify-center shadow-lg transition-all ${
                isEditing
                  ? theme.avatarBorder
                  : isAdminView
                  ? 'border-amber-500/40 bg-slate-950'
                  : isStaffView
                  ? 'border-slate-200 bg-slate-100'
                  : 'border-[#D9CBB5] bg-[#F7F3EC]'
              }`}
            >
              {avatar ? (
                <MediaImage fallback={LOCAL_AVATAR} deliveryWidth={192}
                  src={avatar}
                  alt="Avatar"
                  className={`w-full h-full object-cover ${!isEditing && 'opacity-95'}`}
                />
              ) : (
                <User
                  size={44}
                  className={
                    isAdminView
                      ? 'text-amber-500/60'
                      : isStaffView
                      ? 'text-slate-400'
                      : 'text-[#8C6239]'
                  }
                />
              )}
            </div>
            {isEditing && (
              <label className="absolute inset-0 bg-black/60 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer">
                <Camera className="text-white" size={28} />
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarLocalSelect}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {isEditing ? (
            <p className={`text-[11px] sm:text-xs mt-3 font-semibold text-center ${theme.accentText}`}>
              {selectedAvatarFile ? 'Đã chọn ảnh mới (Bấm "Lưu")' : 'Chạm để đổi ảnh đại diện'}
            </p>
          ) : (
            <div className="mt-3 text-center">
              <h2
                className={`text-xl font-extrabold ${
                  isAdminView ? 'text-slate-100' : 'text-[#2C1E16]'
                }`}
              >
                {fullName || 'Người dùng'}
              </h2>

              {!showsMembership && (
                <div
                  className={`mt-2 inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full border text-xs font-extrabold tracking-wider uppercase ${
                    isAdminView
                      ? 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                      : isStaffView
                        ? 'border-emerald-500/30 bg-emerald-50 text-emerald-700'
                        : 'border-[#e5d7c6] bg-[#f3e9db] text-[#6d574a]'
                  }`}
                >
                  <ShieldCheck size={15} />
                  <span>{getRoleDisplayName(role)}</span>
                </div>
              )}

              {showsMembership && (
                <div
                  className={`mt-2 inline-flex items-center gap-2 px-4 py-1.5 rounded-full border text-xs font-extrabold tracking-wider ${rankBadge.bg}`}
                >
                  {rankBadge.icon}
                  <span>{rankBadge.label}</span>
                </div>
              )}
            </div>
          )}
        </div>

        <form className={isCustomerView ? 'coffee-profile-form' : undefined} onSubmit={handleUpdateProfile} autoComplete="off">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5 sm:gap-y-6">
            {!showsMembership && (
              <>
                <div>
                  <label
                    className={`block text-[11px] sm:text-xs font-bold uppercase mb-1.5 sm:mb-2 ml-1 ${
                      isAdminView ? 'text-slate-400' : isStaffView ? 'text-slate-500' : 'text-[var(--coffee-muted)]'
                    }`}
                  >
                    Vai trò hệ thống
                  </label>
                  <div className="relative">
                    <Briefcase
                      className={`absolute left-4 top-1/2 -translate-y-1/2 ${theme.iconColor}`}
                      size={18}
                    />
                    <div className={`w-full border rounded-xl py-3.5 pl-11 pr-4 font-bold ${theme.readOnlyBg}`}>
                      {getRoleDisplayName(role)}
                    </div>
                  </div>
                </div>

                <div>
                  <label
                    className={`block text-[11px] sm:text-xs font-bold uppercase mb-1.5 sm:mb-2 ml-1 ${
                      isAdminView ? 'text-slate-400' : isStaffView ? 'text-slate-500' : 'text-[var(--coffee-muted)]'
                    }`}
                  >
                    {isAdminView || isFullAccess ? 'Quyền hạn truy cập' : 'Mức lương cơ bản'}
                  </label>
                  <div className="relative">
                    <ShieldCheck
                      className={`absolute left-4 top-1/2 -translate-y-1/2 ${theme.iconColor}`}
                      size={18}
                    />
                    <div
                      className={`w-full border rounded-xl py-3.5 pl-11 pr-4 font-bold ${theme.readOnlyBg} ${theme.accentText}`}
                    >
                      {accessSummaryText}
                    </div>
                  </div>
                </div>
              </>
            )}

            {showsMembership && (
              <>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold text-[#7A6250] uppercase mb-1.5 sm:mb-2 ml-1">
                    Hạng thành viên
                  </label>
                  <div className="relative">
                    <Crown
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-[#8C6239]"
                      size={18}
                    />
                    <div
                      className={`w-full border rounded-xl py-3.5 pl-11 pr-4 font-extrabold uppercase text-[#8C6239] ${theme.readOnlyBg}`}
                    >
                      {rankLabel(rankName)}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-bold text-[#7A6250] uppercase mb-1.5 sm:mb-2 ml-1">
                    Điểm tích lũy
                  </label>
                  <div className="relative">
                    <Star
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-[#8C6239]"
                      size={18}
                    />
                    <div
                      className={`w-full border rounded-xl py-3.5 pl-11 pr-4 font-extrabold text-[#2C1E16] ${theme.readOnlyBg}`}
                    >
                      {formatPoints(loyaltyPoints)}
                    </div>
                  </div>
                  <p className="mt-1.5 ml-1 text-xs text-[#7A6250]">50.000 ₫ thanh toán được 1 điểm.</p>
                </div>
              </>
            )}

            <div>
              <label
                className={`block text-[11px] sm:text-xs font-bold uppercase mb-1.5 sm:mb-2 ml-1 ${
                  isAdminView ? 'text-slate-400' : isCustomerView ? 'text-[#7A6250]' : 'text-slate-500'
                }`}
              >
                Họ và tên
              </label>
              {isEditing ? (
                <div className="relative">
                  <User
                    className={`absolute left-4 top-1/2 -translate-y-1/2 ${theme.iconColor}`}
                    size={18}
                  />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className={`w-full border focus:ring-1 rounded-xl py-3.5 pl-11 pr-4 transition font-medium ${theme.inputBg}`}
                  />
                </div>
              ) : (
                <div className={`py-3.5 px-4 border rounded-xl font-medium ${theme.readOnlyBg}`}>
                  {fullName || 'Chưa cập nhật'}
                </div>
              )}
            </div>

            <div>
              <label
                className={`block text-[11px] sm:text-xs font-bold uppercase mb-1.5 sm:mb-2 ml-1 ${
                  isAdminView ? 'text-slate-400' : isCustomerView ? 'text-[#7A6250]' : 'text-slate-500'
                }`}
              >
                Số điện thoại
              </label>
              {isEditing ? (
                <div className="relative">
                  <Phone
                    className={`absolute left-4 top-1/2 -translate-y-1/2 ${theme.iconColor}`}
                    size={18}
                  />
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={`w-full border focus:ring-1 rounded-xl py-3.5 pl-11 pr-4 transition font-medium ${theme.inputBg}`}
                  />
                </div>
              ) : (
                <div className={`py-3.5 px-4 border rounded-xl font-medium ${theme.readOnlyBg}`}>
                  {phone || 'Chưa cập nhật'}
                </div>
              )}
            </div>

            <div className="md:col-span-2">
              <label
                className={`block text-[11px] sm:text-xs font-bold uppercase mb-1.5 sm:mb-2 ml-1 ${
                  isAdminView ? 'text-slate-400' : isCustomerView ? 'text-[#7A6250]' : 'text-slate-500'
                }`}
              >
                Email tài khoản
              </label>
              {isEditing ? (
                <div className="relative">
                  <Mail
                    className={`absolute left-4 top-1/2 -translate-y-1/2 ${theme.iconColor}`}
                    size={18}
                  />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={`w-full border focus:ring-1 rounded-xl py-3.5 pl-11 pr-4 transition font-medium ${theme.inputBg}`}
                  />
                </div>
              ) : (
                <div className={`py-3.5 px-4 border rounded-xl font-medium break-all ${theme.readOnlyBg}`}>
                  {email}
                </div>
              )}
            </div>
          </div>

          {!isEditing && (
            <div className="mt-8 sm:hidden">
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold active:scale-[0.98] transition-transform cursor-pointer ${theme.primaryBtn}`}
              >
                <Edit size={18} /> Cập nhật thông tin
              </button>
            </div>
          )}

          {isEditing && (
            <div
              className={`mt-8 pt-8 border-t ${
                isAdminView ? 'border-slate-800' : isStaffView ? 'border-slate-200' : 'border-[#EADFCF]'
              } animate-fadeIn space-y-5 sm:space-y-6`}
            >
              <div className="flex flex-row justify-between items-center gap-4">
                <h3
                  className={`text-xs sm:text-sm font-bold uppercase flex items-center gap-2 ${theme.accentText}`}
                >
                  <Lock size={16} /> Đổi mật khẩu
                </h3>
                <button
                  type="button"
                  onClick={() => navigate('/forgot-password')}
                  className="text-[11px] sm:text-xs text-slate-400 hover:text-amber-500 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <KeyRound size={14} /> Quên mật khẩu?
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
                <div>
                  <label
                    className={`block text-[11px] sm:text-xs font-bold mb-1.5 sm:mb-2 ml-1 ${
                      isAdminView ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    Mật khẩu mới
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPass ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className={`w-full border rounded-xl py-3.5 pl-4 pr-11 transition ${theme.inputBg}`}
                      placeholder="Bỏ trống nếu không đổi..."
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPass(!showNewPass)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1 cursor-pointer"
                    >
                      {showNewPass ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    className={`block text-[11px] sm:text-xs font-bold mb-1.5 sm:mb-2 ml-1 ${
                      isAdminView ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    Nhập lại mật khẩu mới
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPass ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className={`w-full border rounded-xl py-3.5 pl-4 pr-11 transition ${
                        confirmPassword && confirmPassword !== newPassword
                          ? 'border-rose-500'
                          : theme.inputBg
                      }`}
                      placeholder="Xác nhận mật khẩu..."
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPass(!showConfirmPass)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1 cursor-pointer"
                    >
                      {showConfirmPass ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
              </div>

              {isSensitiveChanged && (
                <div
                  className={`p-4 sm:p-5 rounded-2xl border animate-fadeIn mt-2 ${
                    isAdminView
                      ? 'bg-amber-500/10 border-amber-500/30'
                      : isStaffView
                      ? 'bg-amber-50 border-amber-200'
                      : 'bg-[#F9F5EE] border-[#EADFCF]'
                  }`}
                >
                  <label className="block text-[11px] sm:text-xs font-bold text-amber-500 uppercase mb-2 flex items-center gap-1.5">
                    <Lock size={14} /> Nhập mật khẩu hiện tại để xác nhận{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showCurrentPass ? 'text' : 'password'}
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className={`w-full border rounded-xl py-3.5 pl-4 pr-11 transition ${theme.inputBg}`}
                      placeholder="Mật khẩu hiện tại..."
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPass(!showCurrentPass)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1 cursor-pointer"
                    >
                      {showCurrentPass ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-3 sm:gap-4 pt-6">
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  disabled={saving}
                  className={`w-full sm:w-auto px-6 py-3.5 sm:py-3 rounded-xl font-bold transition flex items-center justify-center gap-2 active:scale-[0.98] cursor-pointer ${theme.cancelBtn}`}
                >
                  <XCircle size={18} /> Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`w-full sm:w-auto font-bold px-8 py-3.5 sm:py-3 rounded-xl transition shadow-lg flex items-center justify-center gap-2 active:scale-[0.98] cursor-pointer ${theme.primaryBtn}`}
                >
                  {saving ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}{' '}
                  Lưu Thông Tin
                </button>
              </div>
            </div>
          )}
        </form>
        <div className={`col-span-full flex flex-wrap items-center justify-end gap-2 border-t pt-5 ${isCustomerView ? 'mt-6 lg:mt-0' : 'mt-6'} ${isAdminView ? 'border-slate-800' : 'border-[#eadfcf]'}`}>
          {showsMembership && <CustomerVoucherList />}
          {logoutButton}
        </div>
      </div>

      {modal.isOpen && <ActionNotice {...modal} noticeKey={modal} floating onClose={closeModal} />}
    </div>
  );
};

export default ProfilePage;
