import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { money, query, useAction, useResource } from './data.js';
import { shopDate } from './orders.js';
import { ImageField, imageRequest } from './media.jsx';
import { CoffeeImage } from './ordering.jsx';
import { ActionNotice, Body, Button, Card, Choice, colors, Field, Heading, Label, LoadState, Row, Scene, Sheet } from './ui.jsx';

const roleLabels = {
  ADMIN: 'Quản trị viên', OWNER: 'Chủ quán', MANAGER: 'Quản lý',
  WAITER: 'Nhân viên phục vụ', CASHIER: 'Nhân viên thu ngân', BARISTA: 'Nhân viên pha chế',
  CUSTOMER: 'Khách hàng',
};

export default function Profile({ session, icon, customer = false, onOpenHistory, onSignOut, showSalary = false, onOpenSalary }) {
  const { profile } = session.session;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile.fullName ?? '');
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [image, setImage] = useState(null);
  const [changePassword, setChangePassword] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showSignOut, setShowSignOut] = useState(false);
  const action = useAction(session.refreshProfile);
  const signOut = useAction();
  const roleName = profile.roleName ?? profile.role?.roleName ?? 'CUSTOMER';
  const roleLabel = roleLabels[roleName] ?? roleName;

  useEffect(() => {
    if (editing) return;
    setName(profile.fullName ?? '');
    setPhone(profile.phone ?? '');
  }, [editing, profile.fullName, profile.phone]);

  const submit = () => action.run(async () => {
    if (changePassword && (!oldPassword || !newPassword || newPassword !== confirmPassword)) {
      throw new Error('Nhập đủ thông tin và xác nhận đúng mật khẩu mới.');
    }
    const data = { fullName: name.trim(), phone: phone.trim() };
    if (changePassword) Object.assign(data, { currentPassword: oldPassword, newPassword });
    return imageRequest(session.api, '/users/profile', { method: 'PUT', data, image, field: 'avatarFile' });
  }, 'Đã lưu hồ sơ.', () => {
    setEditing(false);
    setImage(null);
    setChangePassword(false);
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
  });

  return <Scene>
    <View style={styles.hero}>
      <View style={styles.heroGlow} />
      <View style={styles.heroTopline}>
        <Text style={styles.eyebrow}>MOON COFFEE · TÀI KHOẢN</Text>
        <View style={styles.memberMark}><Text style={styles.memberMarkText}>C</Text></View>
      </View>
      <View style={styles.identity}>
        <View style={styles.avatarRing}>
          <CoffeeImage uri={image?.uri ?? profile.avatar} fallback={icon} style={styles.avatar} />
        </View>
        <View style={styles.identityText}>
          <Text accessibilityRole="header" numberOfLines={2} style={styles.identityName}>{profile.fullName || 'Tài khoản Moon Coffee'}</Text>
          <View style={styles.rolePill}><Text style={styles.roleText}>{roleLabel}</Text></View>
        </View>
      </View>
      <View style={styles.heroFooter}>
        <Text numberOfLines={1} style={styles.heroEmail}>{profile.email || 'Chưa có email'}</Text>
        <Text style={styles.heroCaption}>Hồ sơ cá nhân</Text>
      </View>
    </View>

    {customer ? <View style={styles.loyaltyCard}>
      <View style={styles.loyaltyHeading}>
        <View style={styles.loyaltyIcon}><Text style={styles.loyaltyIconText}>✦</Text></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.cardEyebrow}>THÀNH VIÊN MOON</Text>
          <Text style={styles.rankName}>{profile.membershipRank || 'Thành viên'}</Text>
        </View>
        <Text style={styles.rankSpark}>☾</Text>
      </View>
      <View style={styles.pointsDivider} />
      <View style={styles.pointsRow}>
        <View><Text style={styles.pointsValue}>{Number(profile.loyaltyPoints ?? 0).toLocaleString('vi-VN')}</Text><Text style={styles.pointsCaption}>điểm tích lũy</Text></View>
        <Text style={styles.pointsHint}>Điểm được cộng sau khi thanh toán</Text>
      </View>
    </View> : showSalary && <StaffSalaryPreview api={session.api} profile={profile} onOpen={onOpenSalary} />}

    <Card style={styles.infoCard}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionGlyph}><Text style={styles.sectionGlyphText}>⌁</Text></View>
        <View style={{ flex: 1, gap: 2 }}><Heading>Thông tin cá nhân</Heading><Label>Thông tin đăng nhập và liên hệ</Label></View>
        {!editing && <Pressable accessibilityRole="button" onPress={() => { setName(profile.fullName ?? ''); setPhone(profile.phone ?? ''); setEditing(true); }}
          style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}>
          <Text style={styles.editButtonText}>Sửa</Text>
        </Pressable>}
      </View>

      {editing ? <View style={styles.form}>
        <ImageField image={image} onChange={setImage} disabled={action.pending} frame />
        <Field text="Họ và tên" value={name} onChangeText={setName} />
        <Field text="Số điện thoại" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <Choice selected={changePassword} onPress={() => setChangePassword(!changePassword)}>Đổi mật khẩu</Choice>
        {changePassword && <>
          <Field text="Mật khẩu hiện tại" value={oldPassword} onChangeText={setOldPassword} secureTextEntry />
          <Field text="Mật khẩu mới" value={newPassword} onChangeText={setNewPassword} secureTextEntry />
          <Field text="Nhập lại mật khẩu mới" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry />
        </>}
        <Row>
          <Button secondary disabled={action.pending} style={styles.flexButton} onPress={() => { setImage(null); setChangePassword(false); setEditing(false); }}>Hủy</Button>
          <Button disabled={action.pending || !name.trim()} style={styles.flexButton} onPress={submit}>Lưu thay đổi</Button>
        </Row>
      </View> : <View style={styles.details}>
        <InfoRow icon="✉" label="Email" value={profile.email || 'Chưa cập nhật'} />
        <View style={styles.rowDivider} />
        <InfoRow icon="⌕" label="Số điện thoại" value={profile.phone || 'Chưa cập nhật'} />
      </View>}
    </Card>

    {customer && onOpenHistory && <Pressable accessibilityRole="button" onPress={onOpenHistory}
      style={({ pressed }) => [styles.linkCard, pressed && styles.pressed]}>
      <View style={styles.linkIcon}><Text style={styles.linkIconText}>▤</Text></View>
      <View style={{ flex: 1, gap: 3 }}><Text style={styles.linkTitle}>Hóa đơn của tôi</Text><Text style={styles.linkSubtitle}>Xem lại đơn hàng và chi tiết thanh toán</Text></View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>}

    {!editing && <Pressable accessibilityRole="button" disabled={action.pending} onPress={() => setShowSignOut(true)}
      style={({ pressed }) => [styles.signOut, (pressed || action.pending) && styles.pressed]}>
      <Text style={styles.signOutGlyph}>↗</Text><Text style={styles.signOutText}>Đăng xuất</Text>
    </Pressable>}

    <ActionNotice action={action} />
    {showSignOut && <Sheet title="Đăng xuất" onClose={() => { if (!signOut.pending) setShowSignOut(false); }}>
      <Body>Bạn muốn đăng xuất khỏi tài khoản Moon Coffee trên thiết bị này?</Body>
      <ActionNotice action={signOut} />
      <View style={styles.confirmActions}>
        <View style={styles.confirmAction}><Button secondary disabled={signOut.pending} onPress={() => setShowSignOut(false)}>Ở lại</Button></View>
        <View style={styles.confirmAction}><Button disabled={signOut.pending} onPress={() => signOut.run(session.signOut, '', onSignOut)}>
          {signOut.pending ? 'Đang đăng xuất…' : 'Đăng xuất'}
        </Button></View>
      </View>
    </Sheet>}
  </Scene>;
}

function InfoRow({ icon, label, value }) {
  return <View style={styles.infoRow}>
    <View style={styles.infoIcon}><Text style={styles.infoIconText}>{icon}</Text></View>
    <View style={{ flex: 1, gap: 2 }}><Text style={styles.infoLabel}>{label}</Text><Text style={styles.infoValue}>{value}</Text></View>
  </View>;
}

function StaffSalaryPreview({ api, profile, onOpen }) {
  const today = shopDate();
  const [year, month] = today.slice(0, 7).split('-');
  const load = useCallback((signal) => api('/staff/attendance/summary/' + profile.id + query({ year, month: Number(month) }), { signal }),
    [api, profile.id, year, month]);
  const report = useResource(load);
  return <Pressable accessibilityRole="button" disabled={!onOpen} onPress={onOpen}
    style={({ pressed }) => [styles.salaryCard, pressed && styles.pressed]}>
    <View style={styles.salaryTop}>
      <View style={styles.salaryIcon}><Text style={styles.salaryIconText}>₫</Text></View>
      <View style={{ flex: 1, gap: 2 }}><Text style={styles.cardEyebrow}>MỨC LƯƠNG HIỆN TẠI</Text><Text style={styles.salaryValue}>{report.data ? `${money(report.data.hourlyWage)} / giờ` : 'Lương theo giờ'}</Text></View>
      {!!onOpen && <Text style={styles.chevron}>›</Text>}
    </View>
    {!report.data && <LoadState resource={report} empty="Chưa tải được mức lương hiện tại." />}
    {!!onOpen && <Text style={styles.salaryLink}>Chạm để xem kết quả lương theo tháng</Text>}
  </Pressable>;
}

const styles = StyleSheet.create({
  hero: { minHeight: 218, padding: 18, borderRadius: 24, overflow: 'hidden', backgroundColor: '#3b261b', gap: 18,
    borderWidth: 1, borderColor: '#65472f', boxShadow: '0px 12px 28px #3a241c25' },
  heroGlow: { position: 'absolute', width: 200, height: 200, borderRadius: 100, right: -85, top: 35, backgroundColor: '#c69b5c22' },
  heroTopline: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eyebrow: { color: '#d2ae79', fontSize: 10, lineHeight: 14, fontWeight: '800', letterSpacing: 1.5 },
  memberMark: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#c99d62', backgroundColor: '#d8b371' },
  memberMarkText: { color: '#3b261b', fontFamily: 'Georgia', fontSize: 16, fontWeight: '800' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatarRing: { width: 82, height: 82, borderRadius: 41, padding: 4, borderWidth: 1.5, borderColor: '#d6b277', backgroundColor: '#513725' },
  avatar: { width: '100%', height: '100%', borderRadius: 37 },
  identityText: { flex: 1, minWidth: 0, gap: 8 },
  identityName: { color: '#fff8ee', fontFamily: 'Georgia', fontSize: 25, lineHeight: 31, fontWeight: '700' },
  rolePill: { alignSelf: 'flex-start', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: '#ffffff18', borderWidth: 1, borderColor: '#ffffff28' },
  roleText: { color: '#f0d7ad', fontSize: 11, fontWeight: '700' },
  heroFooter: { paddingTop: 11, borderTopWidth: 1, borderTopColor: '#ffffff20', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  heroEmail: { flex: 1, color: '#e9d5bc', fontSize: 12 },
  heroCaption: { color: '#bba58c', fontSize: 11 },
  loyaltyCard: { borderRadius: 21, padding: 17, backgroundColor: '#f3e5ca', borderWidth: 1, borderColor: '#e1c18f', gap: 14 },
  loyaltyHeading: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  loyaltyIcon: { width: 43, height: 43, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#d6b06f' },
  loyaltyIconText: { color: '#fff9ed', fontSize: 22 },
  cardEyebrow: { color: '#8b6847', fontSize: 9, lineHeight: 13, fontWeight: '800', letterSpacing: 1.3 },
  rankName: { color: colors.ink, fontSize: 19, fontWeight: '800' },
  rankSpark: { color: '#a87839', fontSize: 23 },
  pointsDivider: { height: 1, backgroundColor: '#dfc9a8' },
  pointsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  pointsValue: { color: '#5b3823', fontSize: 25, fontWeight: '900', fontVariant: ['tabular-nums'] },
  pointsCaption: { color: '#82674d', fontSize: 11, fontWeight: '600' },
  pointsHint: { maxWidth: 135, color: '#82674d', fontSize: 11, lineHeight: 16, textAlign: 'right' },
  infoCard: { gap: 16, padding: 16 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionGlyph: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f2e5d1' },
  sectionGlyphText: { color: '#9b6a3d', fontSize: 23, fontWeight: '700' },
  editButton: { borderRadius: 12, borderWidth: 1, borderColor: '#e6d4bd', backgroundColor: '#fbf4e9', paddingHorizontal: 12, paddingVertical: 8 },
  editButtonText: { color: '#79512f', fontSize: 12, fontWeight: '800' },
  details: { gap: 13 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  infoIcon: { width: 35, height: 35, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f8f1e6' },
  infoIconText: { color: '#8e6038', fontSize: 18, fontWeight: '700' },
  infoLabel: { color: '#917960', fontSize: 10, fontWeight: '700', letterSpacing: .4 },
  infoValue: { color: colors.ink, fontSize: 14, lineHeight: 19, fontWeight: '600' },
  rowDivider: { height: 1, marginLeft: 46, backgroundColor: '#efe3d3' },
  form: { gap: 13 },
  flexButton: { flex: 1 },
  linkCard: { minHeight: 72, padding: 13, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 11,
    backgroundColor: '#fffaf2', borderWidth: 1, borderColor: colors.border },
  linkIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f2e4ce' },
  linkIconText: { color: '#8d5e36', fontSize: 20 },
  linkTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  linkSubtitle: { color: colors.muted, fontSize: 11, lineHeight: 15 },
  chevron: { color: '#9a7049', fontSize: 26, lineHeight: 30 },
  salaryCard: { borderRadius: 21, padding: 16, backgroundColor: '#f2e4ce', borderWidth: 1, borderColor: '#e2c89f', gap: 11 },
  salaryTop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  salaryIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#d6b06f' },
  salaryIconText: { color: '#fffaf0', fontSize: 21, fontWeight: '900' },
  salaryValue: { color: '#51331e', fontSize: 19, fontWeight: '900' },
  salaryLink: { color: '#8a623b', fontSize: 11, fontWeight: '700', paddingLeft: 53 },
  signOut: { minHeight: 48, borderRadius: 16, paddingHorizontal: 15, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8,
    backgroundColor: '#fff8f4', borderWidth: 1, borderColor: '#efd5cb' },
  signOutGlyph: { color: colors.danger, fontSize: 18, fontWeight: '800' },
  signOutText: { color: colors.danger, fontWeight: '800', fontSize: 13 },
  confirmActions: { flexDirection: 'row', gap: 8 },
  confirmAction: { flex: 1 },
  pressed: { opacity: .75, transform: [{ scale: .99 }] },
});
