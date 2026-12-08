import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Animated, AppState, BackHandler, Easing, Image, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl,
  ScrollView, StatusBar, StyleSheet, Text, TextInput, useWindowDimensions, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { request } from './settings.js';

export const colors = {
  background: '#f8f2e8', surface: '#fffbf4', ink: '#312219', muted: '#745b47',
  border: '#e4d4bf', accent: '#6c4328', tint: '#f0e2cc', danger: '#8e352b',
  good: '#36584b', gold: '#efce91',
};

const CustomerAppearanceContext = createContext(false);
const WorkspaceAppearanceContext = createContext(false);
const CustomerDockContent = createContext(null);
const SetCustomerDock = createContext(null);

export function CustomerAppearance({ children }) {
  const [dock, setDock] = useState(null);
  return <CustomerAppearanceContext.Provider value>
    <SetCustomerDock.Provider value={setDock}>
      <CustomerDockContent.Provider value={dock}>{children}</CustomerDockContent.Provider>
    </SetCustomerDock.Provider>
  </CustomerAppearanceContext.Provider>;
}

export function WorkspaceAppearance({ children }) {
  const [feedback, setFeedback] = useState(null);
  const timer = useRef(null);
  const entrance = useRef(new Animated.Value(0)).current;
  const notify = useCallback((type, message) => {
    if (!message) return;
    clearTimeout(timer.current);
    setFeedback({ type, message, id: Date.now() });
    timer.current = setTimeout(() => setFeedback(null), 3500);
  }, []);
  const dismiss = useCallback(() => {
    clearTimeout(timer.current);
    setFeedback(null);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!feedback) return;
    entrance.setValue(0);
    const animation = Animated.spring(entrance, { toValue: 1, speed: 20, bounciness: 3, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [entrance, feedback]);
  return <WorkspaceAppearanceContext.Provider value={{ notify }}>
    <View style={s.workspaceRoot}>
      {children}
      {feedback && <Animated.View pointerEvents="box-none" style={[s.workspaceFeedbackSlot, {
        opacity: entrance,
        transform: [{ translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [-9, 0] }) }],
      }]}>
        <View accessibilityRole="alert" accessibilityLiveRegion="polite"
          style={[s.workspaceFeedback, feedback.type === 'success' ? s.workspaceFeedbackSuccess : s.workspaceFeedbackError]}>
          <View style={[s.feedbackMark, feedback.type === 'success' ? s.feedbackMarkSuccess : s.feedbackMarkError]}>
            <Text style={s.feedbackMarkText}>{feedback.type === 'success' ? '✓' : '!'}</Text>
          </View>
          <Text style={s.workspaceFeedbackText}>{feedback.message}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Đóng thông báo" onPress={dismiss} style={s.feedbackClose}>
            <Text style={s.feedbackCloseText}>×</Text>
          </Pressable>
        </View>
      </Animated.View>}
    </View>
  </WorkspaceAppearanceContext.Provider>;
}

export function useWorkspaceNotification() {
  return useContext(WorkspaceAppearanceContext);
}

export function CustomerDock() {
  return useContext(CustomerDockContent);
}

export function CustomerDockSlot({ children }) {
  const setDock = useContext(SetCustomerDock);
  useLayoutEffect(() => {
    setDock?.(() => children);
    return () => setDock?.(null);
  }, [children, setDock]);
  return setDock ? null : children;
}

export function useAndroidBack(callback) {
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', callback);
    return () => subscription.remove();
  }, [callback]);
}

export function Scene({ children, variant = 'page' }) {
  const customer = useContext(CustomerAppearanceContext);
  const progress = useRef(new Animated.Value(customer ? 0 : 1)).current;
  useEffect(() => {
    let mounted = true;
    let animation;
    void AccessibilityInfo.isReduceMotionEnabled().then((reducedMotion) => {
      if (!mounted) return;
      if (reducedMotion) { progress.setValue(1); return; }
      progress.setValue(0);
      animation = Animated.timing(progress, {
        toValue: 1, duration: customer ? 360 : 260, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web',
      });
      animation.start();
    }).catch(() => { if (mounted) progress.setValue(1); });
    return () => { mounted = false; animation?.stop(); };
  }, [customer, progress]);
  const product = variant === 'product';
  return <Animated.View style={{
    gap: 14, opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
    transform: [
      { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [product ? 0 : 10, 0] }) },
      { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [product ? 0.94 : 1, 1] }) },
    ],
  }}>{children}</Animated.View>;
}

export function Button({ children, onPress, secondary = false, disabled = false, style, textStyle }) {
  const customer = useContext(CustomerAppearanceContext);
  const workspace = useContext(WorkspaceAppearanceContext);
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
    style={({ pressed }) => [s.button, secondary && s.secondary, workspace && !secondary && s.workspaceButton,
      workspace && secondary && s.workspaceSecondary, customer && s.customerButton,
      customer && secondary && s.customerSecondary, style, disabled && s.dim, pressed && !disabled && s.pressedControl]}>
    <Text style={[s.buttonText, secondary && s.secondaryText, workspace && !secondary && s.workspaceButtonText, textStyle]}>{children}</Text>
  </Pressable>;
}

export function BackButton({ onPress, label = 'Quay lại', disabled = false }) {
  const workspace = useContext(WorkspaceAppearanceContext);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
    onPress={onPress} style={({ pressed }) => [s.backButton, workspace && s.workspaceBackButton,
      disabled && s.dim, pressed && !disabled && s.pressedControl]}>
    <Text style={[s.backButtonText, workspace && s.workspaceBackButtonText]}>{'<'}</Text>
  </Pressable>;
}

export function Choice({ children, selected, disabled = false, onPress }) {
  const workspace = useContext(WorkspaceAppearanceContext);
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: Boolean(selected), disabled }} disabled={disabled}
    style={({ pressed }) => [s.choice, workspace && s.workspaceChoice, selected && s.selectedChoice, workspace && selected && s.workspaceSelectedChoice,
      disabled && s.dim, pressed && !disabled && s.pressedControl]} onPress={onPress}>
    <Text style={[s.choiceLabel, selected && s.selectedChoiceLabel]}>{children}</Text>
  </Pressable>;
}

export function Screen({ app, icon, children, actions, bottomNavigation, workspaceRole, refreshing = false, onRefresh }) {
  const workspace = useContext(WorkspaceAppearanceContext);
  const staffWorkspace = workspace && app === 'MoonStaff';
  return <SafeAreaProvider><SafeAreaView style={s.safe}>
    <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
    <View style={[s.header, workspace && s.workspaceHeader, staffWorkspace && s.staffHeader]}>
      <Image source={icon} style={[s.logo, workspace && s.workspaceLogo]} accessibilityIgnoresInvertColors />
      <View style={[s.headerIdentity, workspace && s.workspaceHeaderIdentity]}>
        <Text numberOfLines={1} style={[s.brand, workspace && s.workspaceBrand]}>
          {workspace && app === 'MoonStaff' && workspaceRole ? workspaceRole : workspace ? 'MOON COFFEE' : app}
        </Text>
        {workspace && app !== 'MoonStaff' && <Text numberOfLines={1} style={s.workspacePortal}>{workspaceRole ?? 'QUẢN LÝ'}</Text>}
      </View>
      {!!actions && <View style={s.actions}>{actions}</View>}
    </View>
    <ScrollView style={[s.scroll, workspace && s.workspaceScroll]} contentContainerStyle={[s.content, workspace && s.workspaceContent, onRefresh && s.refreshable]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={!bottomNavigation}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} /> : undefined}>
      {children}
    </ScrollView>
    {bottomNavigation}
  </SafeAreaView></SafeAreaProvider>;
}

export function Intro({ title, subtitle }) {
  const customer = useContext(CustomerAppearanceContext);
  const workspace = useContext(WorkspaceAppearanceContext);
  return <View style={[s.intro, workspace && s.workspaceIntro]}><Text accessibilityRole="header" style={[s.heading, workspace && s.workspaceHeading, customer && s.customerTitle]}>{title}</Text>
    {!!subtitle && <Text style={s.body}>{subtitle}</Text>}</View>;
}

export function Label({ children }) {
  return <Text style={s.meta}>{children}</Text>;
}

export function Heading({ children }) {
  const workspace = useContext(WorkspaceAppearanceContext);
  return <Text accessibilityRole="header" style={[s.section, workspace && s.workspaceSection]}>{children}</Text>;
}

export function Body({ children }) {
  return <Text style={s.body}>{children}</Text>;
}

export function Notice({ children, kind = 'error' }) {
  if (!children) return null;
  const workspace = useContext(WorkspaceAppearanceContext);
  return <Text accessibilityRole="alert" style={[s.notice, workspace && s.workspaceNotice, kind === 'success' && s.success]}>{children}</Text>;
}

export function ActionNotice({ action }) {
  const workspace = useContext(WorkspaceAppearanceContext);
  useEffect(() => {
    if (!workspace?.notify) return;
    const message = action.error || action.success;
    if (message) workspace.notify(action.error ? 'error' : 'success', message);
  }, [action.error, action.success, workspace?.notify]);
  if (workspace) return null;
  return <><Notice>{action.error}</Notice><Notice kind="success">{action.success}</Notice></>;
}

export function Sheet({ title, onClose, children, footer, toolbar, overlay, centered }) {
  const customer = useContext(CustomerAppearanceContext);
  const workspace = useContext(WorkspaceAppearanceContext);
  const { width } = useWindowDimensions();
  const centerOnScreen = centered === true || Platform.OS !== 'web' || width <= 760;
  return <Modal animationType={centerOnScreen ? 'fade' : 'slide'} transparent onRequestClose={onClose}>
    {overlay ?? <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.modalFrame}>
      <SafeAreaView style={[s.sheetBackdrop, centerOnScreen && s.sheetBackdropCentered]} edges={['top', 'bottom']}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Đóng" />
      <View accessibilityViewIsModal style={[s.sheet, centerOnScreen && s.sheetCentered, workspace && s.workspaceSheet, customer && s.customerSheet]}>
        {title != null && <View style={[s.sheetHeader, customer && s.customerSheetHeader]}>
          <Text accessibilityRole="header" style={[s.section, s.sheetTitle, customer && s.customerSheetTitle]}>{title}</Text>
          <Button secondary onPress={onClose}>Đóng</Button>
        </View>}
        {!!toolbar && <View style={s.sheetToolbar}>{toolbar}</View>}
        <ScrollView style={customer && s.customerSheetScroll} keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={!customer} automaticallyAdjustKeyboardInsets={Platform.OS !== 'web'}
          contentContainerStyle={title == null ? undefined : [s.sheetBody, customer && s.customerSheetBody]}>{children}</ScrollView>
        {!!footer && <View style={s.sheetFooter}>{footer}</View>}
      </View>
      </SafeAreaView>
    </KeyboardAvoidingView>}
  </Modal>;
}

export function Card({ children, onPress, label, style }) {
  const workspace = useContext(WorkspaceAppearanceContext);
  if (!onPress) return <View style={[s.card, workspace && s.workspaceCard, style]}>{children}</View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [s.card, workspace && s.workspaceCard, style, pressed && s.pressedCard]}>{children}</Pressable>;
}

export function TileGrid({ tiles, onSelect, columns = 2 }) {
  const workspace = useContext(WorkspaceAppearanceContext);
  const glyphs = { tables: '◉', bookings: '▣', takeaway: '↗', barista: '◌', schedule: '▦', attendance: '✓',
    salary: '₫', invoices: '▤', vouchers: '◇', 'weekly-report': '▥', manage: '✦', account: '◎',
    areas: '⌖', products: '☕', categories: '▤', toppings: '✦', ranks: '★', users: '♙',
    schedules: '▦', promotions: '◇', reviews: '☆', news: '▧', wifi: '⌁', audit: '≋' };
  return <View style={s.tileGrid}>
    {tiles.map((tile) => <Card key={tile.id} onPress={() => onSelect(tile.id)}
      label={[tile.label, tile.caption].filter(Boolean).join(', ')} style={[s.actionTile, workspace && s.workspaceActionTile,
        columns === 3 && s.actionTileThird]}>
      {workspace ? <>
        <View style={s.tileTopline}>
          <View style={s.tileGlyphWrap}><Text style={s.tileGlyph}>{glyphs[tile.id] ?? '•'}</Text></View>
          <Text style={s.tileArrow}>↗</Text>
        </View>
        <View style={s.tileCopy}>
          {!!tile.caption && <Text style={s.tileCaption}>{tile.caption}</Text>}
          <Text style={[s.tileTitle, s.workspaceTileTitle]}>{tile.label}</Text>
        </View>
      </> : <>
        {!!tile.caption && <Label>{tile.caption}</Label>}
        <Text style={s.tileTitle}>{tile.label}</Text>
      </>}
    </Card>)}
  </View>;
}

const pillColors = {
  neutral: { fill: '#f0e4d3', text: '#694929' },
  good: { fill: '#e4eee0', text: '#2e573b' },
  warning: { fill: '#f8e5c4', text: '#774517' },
  danger: { fill: '#f7e1da', text: '#873929' },
  info: { fill: '#e4e9f0', text: '#364e6c' },
};

export function StatusPill({ children, tone = 'neutral' }) {
  const { fill, text } = pillColors[tone];
  return <Text style={[s.statusPill, { backgroundColor: fill, color: text }]}>{children}</Text>;
}

export function Row({ children }) {
  return <View style={s.row}>{children}</View>;
}

export function Tabs({ tabs, active, onSelect, bottom = false, stretch = false }) {
  const customer = useContext(CustomerAppearanceContext);
  const workspace = useContext(WorkspaceAppearanceContext);
  const glyphs = { home: '⌂', activity: '◉', tables: '◉', bookings: '▣', takeaway: '↗', team: '▦', mine: '◷', swap: '⇄', barista: '◌', schedule: '▦',
    attendance: '✓', salary: '₫', invoices: '▤', vouchers: '◇', 'weekly-report': '▥', manage: '✦', account: '◎' };
  return <View accessibilityRole="tablist" style={bottom ? [s.bottomTabs, workspace && s.workspaceBottomTabs] : [s.tabs, workspace && s.workspaceTabs, customer && s.customerTabs, stretch && s.stretchTabs]}>{tabs.map(({ id, label }) => (
    <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: id === active }}
      onPress={() => onSelect(id)} style={[s.tab, bottom && s.bottomTab, workspace && s.workspaceTab, customer && s.customerTab, stretch && s.stretchTab,
        id === active && s.activeTab, workspace && id === active && s.workspaceActiveTab]}>
      {workspace ? <View style={[s.workspaceTabContent, bottom && s.workspaceBottomTabContent]}>
        <Text style={[s.workspaceTabGlyph, id === active && s.workspaceActiveTabText]}>{glyphs[id] ?? '•'}</Text>
        <Text style={[s.tabText, (bottom || stretch) && s.bottomTabText, s.workspaceTabText, id === active && s.activeTabText,
          workspace && id === active && s.workspaceActiveTabText]} numberOfLines={2}>{label}</Text>
      </View> : <Text style={[s.tabText, (bottom || stretch) && s.bottomTabText, id === active && s.activeTabText]}>{label}</Text>}
    </Pressable>
  ))}</View>;
}

export function Field({ text, error, hideLabel = false, rightAccessory, ...props }) {
  const customer = useContext(CustomerAppearanceContext);
  const workspace = useContext(WorkspaceAppearanceContext);
  const [focused, setFocused] = useState(false);
  return <View style={s.inputGroup}>
    {!hideLabel && <Text style={s.inputLabel}>{text}</Text>}
    <View style={rightAccessory && s.inputWithAccessory}>
      <TextInput {...props} accessibilityLabel={text} placeholderTextColor={colors.muted}
        onFocus={(event) => { if (customer || workspace) setFocused(true); props.onFocus?.(event); }}
        onBlur={(event) => { if (customer || workspace) setFocused(false); props.onBlur?.(event); }}
        style={[s.input, workspace && s.workspaceInput, customer && s.customerInput, (customer || workspace) && focused && s.focusedInput, error && s.fieldInvalid,
          rightAccessory && s.inputAccessoryPadding]} />
      {rightAccessory && <View style={s.inputAccessory}>{rightAccessory}</View>}
    </View>
    {!!error && <Text accessibilityRole="alert" style={s.fieldError}>{error}</Text>}
  </View>;
}

function OtpField({ error, onChange, editable, onSubmitEditing, secondsLeft }) {
  const size = 6;
  const inputs = useRef([]);
  const [digits, setDigits] = useState(() => Array(size).fill(''));
  const currentDigits = useRef(digits);
  const [focused, setFocused] = useState(-1);

  const write = (index, text) => {
    const numbers = text.replace(/[^0-9]/g, '').slice(0, size);
    if (text && !numbers) return;
    const start = numbers.length === size ? 0 : index;
    const next = [...currentDigits.current];
    if (!numbers) next[index] = '';
    else Array.from(numbers.slice(0, size - start)).forEach((digit, offset) => { next[start + offset] = digit; });
    currentDigits.current = next;
    setDigits(next);
    onChange(next.join(''));
    if (numbers) inputs.current[Math.min(start + numbers.length, size - 1)]?.focus();
  };

  return <View style={s.inputGroup}>
    <Text style={s.inputLabel}>Mã OTP</Text>
    <View style={s.otpRow}>
      {digits.map((digit, index) => <TextInput key={index}
        ref={(input) => { inputs.current[index] = input; }}
        accessibilityLabel={`Chữ số OTP ${index + 1} trên ${size}`} value={digit} keyboardType="number-pad"
        editable={editable} selectTextOnFocus autoCorrect={false} spellCheck={false}
        autoComplete={index === 0 ? (Platform.OS === 'android' ? 'sms-otp' : 'one-time-code') : 'off'}
        onFocus={() => setFocused(index)} onBlur={() => setFocused((active) => active === index ? -1 : active)}
        onChangeText={(text) => write(index, text)} onSubmitEditing={onSubmitEditing}
        onKeyPress={({ nativeEvent }) => {
          if (nativeEvent.key === 'Backspace' && !currentDigits.current[index] && index > 0) {
            write(index - 1, '');
            inputs.current[index - 1]?.focus();
          }
        }}
        style={[s.input, s.otpDigit, error && s.fieldInvalid, focused === index && s.focusedInput]} />)}
    </View>
    {secondsLeft != null && <Label>{secondsLeft === 0 ? 'Mã OTP đã hết hạn. Vui lòng yêu cầu mã mới.' :
      `Mã có hiệu lực trong ${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`}</Label>}
    {!!error && <Text accessibilityRole="alert" style={s.fieldError}>{error}</Text>}
  </View>;
}

export function Loading() {
  return <ActivityIndicator style={s.loading} accessibilityLabel="Đang tải" color={colors.accent} />;
}

export function LoadState({ resource, empty = 'Chưa có dữ liệu.' }) {
  if (resource.error) return <View style={s.block}>
    <Notice>{resource.error}</Notice>
    <Button secondary onPress={resource.refresh}>Thử lại</Button>
  </View>;
  if (resource.pending && resource.data === null) return <Loading />;
  if (resource.data === null || Array.isArray(resource.data) && !resource.data.length) return <Body>{empty}</Body>;
  return null;
}

function PasswordVisibilityButton({ visible, disabled, onPress }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
    accessibilityState={{ disabled }} disabled={disabled} hitSlop={9} onPress={onPress}
    style={({ pressed }) => [s.passwordEyeButton, pressed && s.pressed]}>
    <View style={s.passwordEyeShape}><View style={s.passwordEyePupil} />
      {visible && <View style={s.passwordEyeSlash} />}
    </View>
  </Pressable>;
}

export function Login({ title, subtitle, session, onCancel, allowRegister = false, mark, brand, onSignedIn }) {
  const customer = useContext(CustomerAppearanceContext);
  const workspace = useContext(WorkspaceAppearanceContext);
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [confirmationVisible, setConfirmationVisible] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpDeadline, setOtpDeadline] = useState(null);
  const [clock, setClock] = useState(Date.now);
  const [resetToken, setResetToken] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const lock = useRef(false);
  const otpSeconds = mode === 'otp' && otpDeadline != null
    ? Math.max(0, Math.ceil((otpDeadline - Math.max(clock, Date.now())) / 1000)) : null;
  useEffect(() => {
    if (mode !== 'otp' || otpDeadline == null) return;
    const tick = () => {
      const now = Date.now();
      setClock(now);
      if (now >= otpDeadline) clearInterval(timer);
    };
    const timer = setInterval(tick, 250);
    const lifecycle = AppState.addEventListener('change', (state) => { if (state === 'active') tick(); });
    tick();
    return () => { clearInterval(timer); lifecycle.remove(); };
  }, [mode, otpDeadline]);
  const headings = { login: title, register: 'Đăng ký tài khoản', forgot: 'Quên mật khẩu',
    otp: 'Xác minh mã OTP', reset: 'Đặt lại mật khẩu' };
  const labels = { login: 'Đăng nhập', register: 'Đăng ký', forgot: 'Gửi mã OTP', otp: 'Xác minh', reset: 'Lưu mật khẩu mới' };
  const showPassword = ['login', 'register', 'reset'].includes(mode);
  const fields = error?.fields ?? {};
  const shownFields = new Set([
    ...(!['otp', 'reset'].includes(mode) ? ['email'] : []),
    ...(mode === 'register' ? ['fullName', 'phone'] : []),
    ...(showPassword ? ['password', 'newPassword'] : []),
    ...(['register', 'reset'].includes(mode) ? ['confirmation'] : []),
    ...(mode === 'otp' ? ['otpCode'] : []),
  ]);
  const otherFieldErrors = Object.entries(fields)
    .filter(([name]) => !shownFields.has(name) || (!customer && !workspace && name !== 'otpCode'))
    .map(([, message]) => message).filter(Boolean).join('\n');
  const hasInlineError = Object.keys(fields).some((name) => shownFields.has(name) && (customer || workspace || name === 'otpCode'));
  const fieldError = (name) => customer || workspace ? fields[name] : null;
  const edit = (setter, ...names) => (value) => {
    setter(value);
    if ((customer || workspace || names.includes('otpCode')) && names.some((name) => fields[name])) {
      const next = { ...fields };
      names.forEach((name) => delete next[name]);
      setError(Object.keys(next).length ? { fields: next } : null);
    }
  };
  const switchMode = (value, message = '') => {
    setMode(value);
    setError(null);
    setSuccess(message);
    setPassword('');
    setPasswordVisible(false);
    setConfirmation('');
    setConfirmationVisible(false);
    setOtp('');
    if (value === 'login') setResetToken('');
  };
  const submit = async () => {
    if (lock.current) return;
    if (mode === 'otp' && otpDeadline != null && Date.now() >= otpDeadline) return;
    if (customer || workspace) {
      const invalid = {};
      if (!['otp', 'reset'].includes(mode) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) invalid.email = 'Nhập email hợp lệ, ví dụ email@gmail.com.';
      if (showPassword && !password) invalid.password = 'Nhập mật khẩu.';
      if (mode === 'register' && !fullName.trim()) invalid.fullName = 'Nhập họ và tên.';
      if (['register', 'reset'].includes(mode) && (!confirmation || password !== confirmation)) invalid.confirmation = 'Nhập lại đúng mật khẩu.';
      if (mode === 'otp' && !/^\d{6}$/.test(otp)) invalid.otpCode = 'Mã OTP phải có 6 chữ số.';
      if (Object.keys(invalid).length) { setError({ fields: invalid }); return; }
    }
    if (!email.trim() || (showPassword && !password)) {
      setError({ message: 'Vui lòng nhập đủ thông tin.' });
      return;
    }
    if ((mode === 'register' || mode === 'reset') && password !== confirmation) {
      setError({ message: 'Mật khẩu nhập lại không khớp.' });
      return;
    }
    if (mode === 'otp' && !/^\d{6}$/.test(otp)) {
      setError({ fields: { otpCode: 'Mã OTP phải gồm đúng 6 chữ số.' } });
      return;
    }
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const address = email.trim();
      if (mode === 'login') {
        await session.signIn(address, password);
        onSignedIn?.();
      }
      if (mode === 'register') {
        await request('/auth/register', { method: 'POST', body: { email: address, fullName: fullName.trim(), phone: phone.trim(), password } });
        switchMode('login', 'Đăng ký thành công. Mời bạn đăng nhập.');
      }
      if (mode === 'forgot') {
        const delivery = await request('/auth/forgot-password?includeExpiry=true', { method: 'POST', body: { email: address } });
        setOtpDeadline(Number.isFinite(delivery?.expiresInMs) ? Date.now() + delivery.expiresInMs : null);
        switchMode('otp', 'Mã OTP đã được gửi đến email của bạn.');
      }
      if (mode === 'otp') {
        const result = await request('/auth/reset-password/verify-otp', { method: 'POST', body: { email: address, otpCode: otp } });
        if (!result?.resetToken) throw new Error('Chưa xác nhận được mã OTP.');
        setResetToken(result.resetToken);
        switchMode('reset');
      }
      if (mode === 'reset') {
        await request('/auth/reset-password/complete', { method: 'POST', body: { email: address, resetToken, newPassword: password } });
        switchMode('login', 'Đã đặt lại mật khẩu. Mời bạn đăng nhập.');
      }
    } catch (failure) {
      setError(failure);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const form = <>
      {mode === 'register' && <><Field text="Họ và tên" value={fullName} error={fieldError('fullName')} onChangeText={edit(setFullName, 'fullName')} editable={!busy} />
        <Field text="Số điện thoại" keyboardType="phone-pad" value={phone} error={fieldError('phone')} onChangeText={edit(setPhone, 'phone')} editable={!busy} /></>}
      {['otp', 'reset'].includes(mode) ? <Label>{email}</Label> : <Field text="Email" keyboardType="email-address"
        autoCapitalize="none" autoCorrect={false} placeholder="email@gmail.com" autoComplete="email"
        value={email} error={fieldError('email')} onChangeText={edit(setEmail, 'email')} editable={!busy} />}
      {mode === 'otp' && <OtpField error={fields.otpCode} onChange={edit(setOtp, 'otpCode')}
        editable={!busy && otpSeconds !== 0} onSubmitEditing={submit} secondsLeft={otpSeconds} />}
      {showPassword && <Field text="Mật khẩu" placeholder="Nhập mật khẩu" secureTextEntry={!passwordVisible}
        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        value={password} error={fieldError('password') || fieldError('newPassword')} onChangeText={edit(setPassword, 'password', 'newPassword', 'confirmation')}
        rightAccessory={<PasswordVisibilityButton visible={passwordVisible} disabled={busy} onPress={() => setPasswordVisible((visible) => !visible)} />}
        editable={!busy} onSubmitEditing={mode === 'login' ? submit : undefined} />}
      {['register', 'reset'].includes(mode) && <Field text="Nhập lại mật khẩu" placeholder="Nhập lại mật khẩu"
        secureTextEntry={!confirmationVisible} value={confirmation} error={fieldError('confirmation')} onChangeText={edit(setConfirmation, 'confirmation')}
        rightAccessory={<PasswordVisibilityButton visible={confirmationVisible} disabled={busy} onPress={() => setConfirmationVisible((visible) => !visible)} />}
        editable={!busy} onSubmitEditing={submit} />}
      <Notice>{otherFieldErrors}</Notice>
      {workspace ? <ActionNotice action={{ error: !hasInlineError ? error?.message : '' }} />
        : <Notice>{!hasInlineError && error?.message}</Notice>}
      <Notice kind="success">{success}</Notice>
      {mode === 'login' && <AuthLink align="right" disabled={busy} onPress={() => switchMode('forgot')}>Quên mật khẩu?</AuthLink>}
      <Button style={s.authSubmit} textStyle={s.authSubmitText} disabled={busy || otpSeconds === 0} onPress={submit}>{busy ? 'Đang xử lý…' : labels[mode]}</Button>
  </>;
  return <Scene key={mode}>
    <View>
      <View style={s.authHeader}>
        {(mark || brand) && <View style={s.authBrandRow}>
          {mark && <Image source={mark} style={s.authMark} />}
          {!!brand && <Text style={s.authBrand}>{brand}</Text>}
        </View>}
        <Text accessibilityRole="header" style={[s.customerTitle, s.authTitle]}>{headings[mode]}</Text>
        {mode === 'login' && !!subtitle && <Text style={s.authSubtitle}>{subtitle}</Text>}
      </View>
      <View style={s.authBody}>
        <Notice>{session.restoreError}</Notice>
        {form}
        {mode === 'otp' && <AuthLink disabled={busy} onPress={() => switchMode('forgot')}>Yêu cầu mã OTP mới</AuthLink>}
        {mode === 'login' && allowRegister && <View style={s.authAlternate}>
          <Text style={s.authHint}>Bạn chưa có tài khoản?</Text>
          <AuthLink disabled={busy} onPress={() => switchMode('register')}>Đăng ký ngay</AuthLink>
        </View>}
        {mode !== 'login' && <View style={s.authAlternate}>
          {mode === 'register' && <Text style={s.authHint}>Bạn đã có tài khoản?</Text>}
          <AuthLink disabled={busy} onPress={() => switchMode('login')}>{mode === 'register' ? 'Đăng nhập ngay' : 'Về đăng nhập'}</AuthLink>
        </View>}
        {onCancel && <AuthLink disabled={busy} onPress={onCancel}>Quay lại</AuthLink>}
      </View>
    </View>
  </Scene>;
}

function AuthLink({ children, disabled, onPress, align }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.authLink, align === 'right' && s.authLinkRight, (pressed || disabled) && s.dim]}>
    <Text style={s.authLinkText}>{children}</Text>
  </Pressable>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  header: { minHeight: 64, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomColor: colors.border, borderBottomWidth: 1 },
  logo: { width: 36, height: 36, borderRadius: 18 },
  brand: { flex: 1, color: colors.ink, fontSize: 17, fontWeight: '800' },
  actions: { flexShrink: 1 },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 15, paddingTop: 14, paddingBottom: 28, gap: 13 },
  refreshable: { flexGrow: 1 },
  heading: { color: colors.ink, fontSize: 34, fontWeight: '800', letterSpacing: -0.65 },
  intro: { gap: 6, marginVertical: 4 },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  meta: { color: colors.accent, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  section: { color: colors.ink, fontSize: 18, lineHeight: 23, fontWeight: '750' },
  card: { padding: 15, gap: 10, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 18 },
  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  actionTile: { flexBasis: '47%', flexGrow: 1, minHeight: 76, justifyContent: 'center', gap: 4, padding: 13 },
  actionTileThird: { flexBasis: '30%', paddingHorizontal: 9 },
  tileTitle: { color: colors.ink, fontSize: 15, lineHeight: 20, fontWeight: '700' },
  statusPill: { alignSelf: 'flex-start', borderRadius: 10, overflow: 'hidden', paddingHorizontal: 8,
    paddingVertical: 4, fontSize: 12, lineHeight: 16, fontWeight: '700' },
  pressedCard: { backgroundColor: colors.tint, transform: [{ scale: 0.992 }] },
  pressedControl: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  block: { gap: 10 },
  row: { gap: 9, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  button: { minHeight: 44, paddingHorizontal: 15, paddingVertical: 10, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  buttonText: { color: '#fffbf4', fontWeight: '700', fontSize: 14, textAlign: 'center' },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  backButtonText: { color: colors.ink, fontSize: 24, lineHeight: 28, fontWeight: '500', marginTop: -2 },
  workspaceBackButton: { borderColor: '#dfc8a9', backgroundColor: '#fffaf2' },
  workspaceBackButtonText: { color: '#56371f' },
  choice: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 13, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  choiceLabel: { fontSize: 14, lineHeight: 19, color: colors.ink, fontWeight: '600' },
  selectedChoice: { backgroundColor: colors.tint, borderColor: '#b68f62' },
  selectedChoiceLabel: { color: colors.accent, fontWeight: '800' },
  secondary: { backgroundColor: colors.tint, borderColor: colors.border, borderWidth: 1 },
  secondaryText: { color: colors.ink },
  dim: { opacity: 0.65 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 5, backgroundColor: colors.tint, borderRadius: 15, alignSelf: 'flex-start' },
  stretchTabs: { alignSelf: 'stretch' },
  stretchTab: { flex: 1, paddingHorizontal: 4, alignItems: 'center', borderRadius: 10 },
  bottomTabs: { flexDirection: 'row', gap: 4, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: colors.surface, borderTopColor: colors.border, borderTopWidth: 1 },
  tab: { minHeight: 42, padding: 10, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  bottomTab: { flex: 1, minHeight: 48, paddingHorizontal: 4, paddingVertical: 6 },
  bottomTabText: { fontSize: 13, textAlign: 'center' },
  activeTab: { backgroundColor: colors.ink },
  tabText: { color: colors.muted, fontWeight: '700', fontSize: 14 },
  activeTabText: { color: colors.surface },
  inputGroup: { gap: 5 },
  inputLabel: { color: colors.ink, fontWeight: '700', fontSize: 14 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, minHeight: 48, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: colors.background, color: colors.ink, fontSize: 16 },
  inputWithAccessory: { position: 'relative', justifyContent: 'center' },
  inputAccessoryPadding: { paddingRight: 52 },
  inputAccessory: { position: 'absolute', top: 0, right: 5, bottom: 0, width: 42, alignItems: 'center', justifyContent: 'center' },
  passwordEyeButton: { width: 38, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  passwordEyeShape: { width: 19, height: 12, alignItems: 'center', justifyContent: 'center', borderRadius: 10,
    borderWidth: 1.6, borderColor: '#806247' },
  passwordEyePupil: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#806247' },
  passwordEyeSlash: { position: 'absolute', width: 23, height: 1.7, borderRadius: 1, backgroundColor: '#806247', transform: [{ rotate: '-38deg' }] },
  otpRow: { flexDirection: 'row', gap: 7 },
  otpDigit: { flex: 1, minWidth: 0, height: 50, paddingHorizontal: 0, paddingVertical: 0,
    textAlign: 'center', fontSize: 21, fontWeight: '700' },
  notice: { color: colors.danger, backgroundColor: '#f7e6df', borderRadius: 12, padding: 12, fontSize: 14, lineHeight: 20 },
  success: { color: colors.good, backgroundColor: '#e8eee2' },
  loading: { padding: 18, alignSelf: 'flex-start' },
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(45, 31, 22, 0.48)' },
  modalFrame: { flex: 1 },
  sheetBackdropCentered: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
  sheet: { width: '100%', maxWidth: 640, maxHeight: '88%', alignSelf: 'center', borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: colors.surface, overflow: 'hidden' },
  sheetCentered: { width: '100%', maxWidth: 440, maxHeight: '88%', borderRadius: 24 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: 14, borderBottomWidth: 1, borderColor: colors.border },
  sheetTitle: { flexShrink: 1 },
  sheetBody: { padding: 16, gap: 12 },
  sheetFooter: { padding: 12, gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  sheetToolbar: { paddingHorizontal: 14, paddingTop: 10 },
  customerSheet: { maxHeight: '95%' },
  customerSheetScroll: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  customerSheetBody: { paddingHorizontal: 14, paddingVertical: 12 },
  customerTitle: { fontFamily: Platform.select({ ios: 'Georgia', default: 'serif' }), fontWeight: '400' },
  customerSheetTitle: { fontFamily: Platform.select({ ios: 'Georgia', default: 'serif' }), fontWeight: '400', fontSize: 22, lineHeight: 27 },
  customerSheetHeader: { backgroundColor: '#f8eddd', paddingHorizontal: 18 },
  authHeader: { paddingHorizontal: 22, paddingVertical: 18, backgroundColor: '#3d281c', gap: 8 },
  authBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 2 },
  authMark: { width: 43, height: 43, borderRadius: 22 },
  authBrand: { color: '#f1d6ad', fontSize: 14, fontWeight: '800' },
  authTitle: { color: '#fff6e7', fontSize: 34, lineHeight: 40 },
  authSubtitle: { color: '#efd8ba', fontSize: 14, lineHeight: 20 },
  authBody: { paddingHorizontal: 22, paddingTop: 17, paddingBottom: 12, gap: 11 },
  authSubmit: { minHeight: 49, borderRadius: 22, backgroundColor: '#d8ad68', borderWidth: 1, borderColor: '#e8c98f',
    elevation: 2, boxShadow: '0px 5px 13px #8a5b2526' },
  authSubmitText: { color: '#392417', fontWeight: '800', letterSpacing: 0.2 },
  authAlternate: { justifyContent: 'center', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 7 },
  authHint: { color: colors.muted, fontSize: 13 },
  authLink: { minHeight: 44, justifyContent: 'center', alignSelf: 'center' },
  authLinkRight: { alignSelf: 'flex-end', marginTop: -8, marginBottom: -3 },
  authLinkText: { color: colors.accent, fontWeight: '700', textDecorationLine: 'underline', fontSize: 13 },
  customerButton: { borderRadius: 22, backgroundColor: '#432d20' },
  customerSecondary: { backgroundColor: '#f7ebd9' },
  customerInput: { borderRadius: 16, backgroundColor: colors.surface },
  focusedInput: { borderColor: '#a87140', borderWidth: 1.5 },
  fieldInvalid: { borderColor: colors.danger },
  fieldError: { color: colors.danger, fontSize: 13, lineHeight: 18 },
  customerTabs: { borderRadius: 24, padding: 4 },
  customerTab: { borderRadius: 20, paddingHorizontal: 14 },
  headerIdentity: { flex: 1, gap: 1 },
  workspaceHeader: { minHeight: 58, marginHorizontal: 12, marginTop: 6, paddingHorizontal: 11, borderRadius: 16,
    backgroundColor: colors.surface, borderColor: '#eadbc6', borderWidth: 1, borderBottomWidth: 1,
    boxShadow: '0px 5px 16px #3d281c0d' },
  staffHeader: { minHeight: 48, marginHorizontal: 18, marginTop: 0, paddingHorizontal: 0, borderRadius: 0,
    backgroundColor: 'transparent', borderWidth: 0, boxShadow: 'none' },
  workspaceLogo: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: '#e8d0a8' },
  workspaceBrand: { flex: 0, flexShrink: 1, color: '#3b281e', fontSize: 14, lineHeight: 19, letterSpacing: 0.15 },
  workspaceHeaderIdentity: { minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 7 },
  workspacePortal: { flexShrink: 0, overflow: 'hidden', color: '#805a34', backgroundColor: '#f3e7d4',
    borderRadius: 7, paddingHorizontal: 6, paddingVertical: 3, fontSize: 8, lineHeight: 11, fontWeight: '800', letterSpacing: 0.45 },
  workspaceScroll: { marginTop: 2 },
  workspaceContent: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 26, gap: 12 },
  workspaceIntro: { marginTop: 1, marginBottom: 0, gap: 5 },
  workspaceHeading: { fontFamily: Platform.select({ ios: 'Georgia', default: 'serif' }), fontSize: 28, lineHeight: 34, fontWeight: '400', letterSpacing: -0.35 },
  workspaceSection: { color: '#4b3020', fontSize: 19, lineHeight: 25, fontWeight: '800' },
  workspaceCard: { padding: 15, gap: 11, borderRadius: 17, backgroundColor: '#fffdf9', borderColor: '#e9d9c4',
    boxShadow: '0px 3px 11px #3d281c0a' },
  workspaceTileTitle: { fontSize: 16, lineHeight: 21, color: '#3b281e' },
  workspaceActionTile: { minHeight: 108, justifyContent: 'space-between', borderRadius: 17, padding: 13,
    backgroundColor: '#fffdf9', borderColor: '#eadbc6' },
  tileTopline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tileGlyphWrap: { width: 37, height: 37, borderRadius: 13, backgroundColor: '#f2e5d1', alignItems: 'center', justifyContent: 'center' },
  tileGlyph: { color: '#8d5e31', fontSize: 20, fontWeight: '700' },
  tileArrow: { color: '#a47746', fontSize: 18, fontWeight: '600' },
  tileCopy: { gap: 3 },
  tileCaption: { color: '#92765a', fontSize: 11, lineHeight: 15, fontWeight: '600' },
  workspaceButton: { minHeight: 48, borderRadius: 14, backgroundColor: '#c99e60', borderColor: '#c99e60' },
  workspaceButtonText: { color: '#2f2018', fontWeight: '800' },
  workspaceSecondary: { minHeight: 46, borderRadius: 14, backgroundColor: '#f7eddf', borderColor: '#e8d4b8' },
  workspaceChoice: { borderRadius: 14, backgroundColor: '#fffdf9' },
  workspaceSelectedChoice: { backgroundColor: '#f1e0c5', borderColor: '#c99e60' },
  workspaceTabs: { padding: 4, gap: 5, borderRadius: 16, backgroundColor: '#efe2ce' },
  workspaceTab: { minHeight: 42, borderRadius: 12, paddingHorizontal: 12 },
  workspaceTabText: { color: '#705944', fontSize: 13 },
  workspaceTabContent: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  workspaceBottomTabContent: { flexDirection: 'column', gap: 1 },
  workspaceTabGlyph: { color: '#8c6a4b', fontSize: 17, lineHeight: 20, fontWeight: '700' },
  workspaceActiveTab: { backgroundColor: '#d7b477', borderWidth: 1, borderColor: '#c99e60',
    boxShadow: '0px 2px 5px #7953261a' },
  workspaceActiveTabText: { color: '#2f2018', fontWeight: '800' },
  workspaceBottomTabs: { paddingHorizontal: 9, paddingTop: 6, paddingBottom: 5, marginHorizontal: 10, marginBottom: 5,
    borderRadius: 20, borderWidth: 1, borderTopWidth: 1, borderColor: '#e9d9c4', backgroundColor: '#fffdf9',
    boxShadow: '0px 4px 14px #3d281c10' },
  workspaceInput: { minHeight: 48, borderRadius: 13, paddingHorizontal: 14, backgroundColor: '#fffdf9', borderColor: '#e7d7c2' },
  workspaceNotice: { borderRadius: 14 },
  workspaceSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: '#e9d9c4' },
  workspaceRoot: { flex: 1 },
  workspaceFeedbackSlot: { position: 'absolute', top: 76, left: 12, right: 12, zIndex: 1000, elevation: 12 },
  workspaceFeedback: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10,
    paddingLeft: 12, paddingRight: 7, borderRadius: 16, borderWidth: 1, boxShadow: '0px 9px 24px #34231926' },
  workspaceFeedbackError: { backgroundColor: '#fff5f1', borderColor: '#e6b6a9' },
  workspaceFeedbackSuccess: { backgroundColor: '#eff8f0', borderColor: '#b5d5b8' },
  feedbackMark: { width: 27, height: 27, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  feedbackMarkError: { backgroundColor: '#f5ddd6' },
  feedbackMarkSuccess: { backgroundColor: '#dceedd' },
  feedbackMarkText: { color: '#6b382c', fontSize: 16, lineHeight: 20, fontWeight: '900' },
  workspaceFeedbackText: { flex: 1, color: '#493225', fontSize: 13, lineHeight: 18, fontWeight: '600' },
  feedbackClose: { width: 34, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  feedbackCloseText: { color: '#795d46', fontSize: 23, lineHeight: 26, fontWeight: '400' },
});
