package danang_coffee_api;

import com.fasterxml.jackson.databind.ObjectMapper;
import danang_coffee_api.controller.public_api.AuthController;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.User;
import danang_coffee_api.exception.GlobalExceptionHandler;
import danang_coffee_api.repository.RoleRepository;
import danang_coffee_api.repository.RolePermissionRepository;
import danang_coffee_api.entity.Permission;
import danang_coffee_api.entity.RolePermission;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.TemporaryStateStore;
import danang_coffee_api.service.public_api.AuthService;
import danang_coffee_api.service.public_api.AuthenticationService;
import danang_coffee_api.service.public_api.EmailService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.Duration;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.lessThanOrEqualTo;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AuthApiValidationTest {
    private static final String EMAIL = "customer@example.test";

    @Mock private UserRepository users;
    @Mock private RoleRepository roles;
    @Mock private RolePermissionRepository rolePermissions;
    @Mock private PasswordEncoder encoder;
    @Mock private EmailService emailService;
    @Mock private AuthenticationManager authenticationManager;
    @InjectMocks private AuthService authService;
    @InjectMocks private AuthenticationService loginService;
    private MockMvc mvc;
    private final TemporaryStateStore temporaryState = new TemporaryStateStore(null, "memory");
    private final ObjectMapper mapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        org.springframework.test.util.ReflectionTestUtils.setField(authService, "temporaryState", temporaryState);
        org.springframework.test.util.ReflectionTestUtils.setField(authService, "mapper", mapper);
        mvc = MockMvcBuilders.standaloneSetup(new AuthController(loginService, authService))
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void registrationShowsAllInvalidFieldsBeforeCheckingTheDatabase() throws Exception {
        submit("/register", """
                {"fullName":" ","phone":"abc","email":"bad-email","password":"123"}
                """).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors.fullName").isString())
                .andExpect(jsonPath("$.fieldErrors.phone").isString())
                .andExpect(jsonPath("$.fieldErrors.email").isString())
                .andExpect(jsonPath("$.fieldErrors.password").isString());
        verifyNoInteractions(users, encoder);
    }

    @Test
    void validRegistrationUsesExistingServiceAndCreatesCustomer() throws Exception {
        Role role = new Role(6, "CUSTOMER");
        var bookingPermission = Permission.builder().id(20L).permissionCode("CUSTOMER_BOOKING").build();
        when(rolePermissions.findByIdRoleIdAndIsEnabledTrue(role.getId())).thenReturn(
                java.util.List.of(RolePermission.builder().permission(bookingPermission).build()));
        when(roles.findByRoleName("CUSTOMER")).thenReturn(Optional.of(role));
        when(encoder.encode("testPassword")).thenReturn("encoded");

        submit("/register", """
                {"fullName":"Khách kiểm thử","phone":"0901 234 567","email":"customer@example.test","password":"testPassword"}
                """).andExpect(status().isCreated());
        verify(users).save(argThat(user -> EMAIL.equals(user.getEmail())
                && "encoded".equals(user.getPassword()) && user.getRole() == role
                && user.hasExtraPermission("CUSTOMER_BOOKING")));
    }

    @Test
    void duplicateEmailIsMappedToRegistrationEmail() throws Exception {
        when(users.existsByEmail(EMAIL)).thenReturn(true);
        submit("/register", """
                {"fullName":"Khách kiểm thử","phone":"0901234567","email":"customer@example.test","password":"testPassword"}
                """).andExpect(status().isConflict())
                .andExpect(jsonPath("$.fieldErrors.email").value("Email này đã được đăng ký."));
    }

    @Test
    void emptyLoginGetsValidationErrorsAndWrongPasswordGetsUnauthorized() throws Exception {
        submit("/cutomerlogin", "{}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.email").isString())
                .andExpect(jsonPath("$.fieldErrors.password").isString());
        verifyNoInteractions(users, authenticationManager);

        when(users.findByEmail(EMAIL)).thenReturn(Optional.of(new User()));
        when(authenticationManager.authenticate(any())).thenThrow(new BadCredentialsException("Bad credentials"));
        submit("/cutomerlogin", """
                {"email":"customer@example.test","password":"incorrect"}
                """).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.fieldErrors.password").value("Mật khẩu không chính xác."));
    }

    @Test
    void lockedAccountHasItsOwnMessage() throws Exception {
        User user = new User();
        user.setIsActive(false);
        when(users.findByEmail(EMAIL)).thenReturn(Optional.of(user));
        submit("/cutomerlogin", """
                {"email":"customer@example.test","password":"testPassword"}
                """).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("Tài khoản của bạn đã bị khóa."));
        verifyNoInteractions(authenticationManager);
    }

    @Test
    void reportsOtpFormatAndExpiredCodeOnTheOtpField() throws Exception {
        submit("/reset-password", """
                {"email":"customer@example.test","otpCode":"12ab","newPassword":"123"}
                """).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.otpCode").value("Mã OTP phải gồm đúng 6 chữ số."))
                .andExpect(jsonPath("$.fieldErrors.newPassword").isString());
        verifyNoInteractions(users);
        when(users.findByEmail(EMAIL)).thenReturn(Optional.of(resetUser()));

        submit("/reset-password", """
                {"email":"customer@example.test","otpCode":"012345","newPassword":"testPassword"}
                """).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.otpCode").value("Mã OTP không đúng hoặc đã hết hạn."));
        verify(users).findByEmail(EMAIL);
    }

    @Test
    void verifiedOtpIssuesOneResetTokenAndDoesNotChangePasswordUntilCompletion() throws Exception {
        User user = resetUser();
        when(users.findByEmail(EMAIL)).thenReturn(Optional.of(user));
        when(encoder.matches(any(), eq("test-otp-hash"))).thenAnswer(call -> "012345".equals(call.getArgument(0)));
        storeOtp(0);

        submit("/reset-password/verify-otp", """
                {"email":"customer@example.test","otpCode":"654321"}
                """).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.otpCode").isString());
        assertEquals(1, mapper.readTree(temporaryState.get("reset:7")).get("failures").asInt());

        String verified = submit("/reset-password/verify-otp", """
                {"email":"customer@example.test","otpCode":"012345"}
                """).andExpect(status().isOk())
                .andExpect(jsonPath("$.resetToken").isString())
                .andReturn().getResponse().getContentAsString();
        String token = com.jayway.jsonpath.JsonPath.read(verified, "$.resetToken");
        assertTrue(token.matches("[a-f0-9]{64}"));
        assertTrue(mapper.readTree(temporaryState.get("reset:7")).get("otpHash").isNull());
        assertFalse(temporaryState.get("reset:7").contains(token));
        assertEquals("original", user.getPassword());
        verify(users, never()).save(any());

        submit("/reset-password/verify-otp", """
                {"email":"customer@example.test","otpCode":"012345"}
                """).andExpect(status().isBadRequest());
        submit("/reset-password/complete", """
                {"email":"customer@example.test","newPassword":"newPassword"}
                """).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.resetToken").isString());

        when(encoder.encode("newPassword")).thenReturn("updatedHash");
        String request = """
                {"email":"customer@example.test","resetToken":"%s","newPassword":"newPassword"}
                """.formatted(token);
        submit("/reset-password/complete", request).andExpect(status().isOk());
        assertEquals("updatedHash", user.getPassword());
        assertNull(temporaryState.get("reset:7"));
        verify(users).save(user);
        submit("/reset-password/complete", request).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.resetToken").isString());
    }

    @Test
    void otpAttemptLimitAlsoAppliesWhenUsingTheLegacyResetEndpoint() throws Exception {
        when(users.findByEmail(EMAIL)).thenReturn(Optional.of(resetUser()));
        storeOtp(4);
        submit("/reset-password/verify-otp", """
                {"email":"customer@example.test","otpCode":"654321"}
                """).andExpect(status().isBadRequest());

        submit("/reset-password", """
                {"email":"customer@example.test","otpCode":"012345","newPassword":"newPassword"}
                """).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.otpCode").value("Bạn đã nhập sai quá nhiều lần. Vui lòng yêu cầu mã OTP mới."));
        verify(users, never()).save(any());
    }

    private User resetUser() {
        return User.builder().id(7L).email(EMAIL).password("original").build();
    }

    private void storeOtp(int failures) {
        temporaryState.put("reset:7", """
                {"otpHash":"test-otp-hash","tokenHash":null,"failures":%d}
                """.formatted(failures), Duration.ofMinutes(4));
    }

    @Test
    void validEmailCanRequestOtpAndMailFailureHasFriendlyMessage() throws Exception {
        when(users.findByEmail(EMAIL)).thenReturn(Optional.of(resetUser()));
        when(encoder.encode(any())).thenReturn("test-otp-hash");
        org.mockito.Mockito.doThrow(new IllegalStateException("Mail failure"))
                .when(emailService).sendOtpEmail(eq(EMAIL), any(), eq(10L));

        submit("/forgot-password", """
                {"email":"customer@example.test"}
                """).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.message").value("Chưa gửi được mã OTP. Vui lòng thử lại sau."));
        verify(encoder).encode(argThat(code -> code.toString().matches("[0-9]{6}")));
        assertNull(temporaryState.get("reset:7"));
    }

    @Test
    void reportsRemainingOtpTimeWithoutChangingTheLegacyResponse() throws Exception {
        when(users.findByEmail(EMAIL)).thenReturn(Optional.of(resetUser()));
        when(encoder.encode(any())).thenReturn("test-otp-hash");
        String request = """
                {"email":"customer@example.test"}
                """;

        submit("/forgot-password?includeExpiry=true", request).andExpect(status().isOk())
                .andExpect(jsonPath("$.message").isString())
                .andExpect(jsonPath("$.expiresInMs", allOf(greaterThan(300_000), lessThanOrEqualTo(600_000))));
        submit("/forgot-password", request).andExpect(status().isOk())
                .andExpect(content().string("Mã OTP đã được gửi đến email của bạn!"));
    }

    private org.springframework.test.web.servlet.ResultActions submit(String path, String body) throws Exception {
        return mvc.perform(post("/api/v1/auth" + path).contentType(MediaType.APPLICATION_JSON).content(body));
    }
}
