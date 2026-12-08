package danang_coffee_api.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import danang_coffee_api.entity.User;
import danang_coffee_api.exception.AuthOperationException;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.public_api.AuthService;
import danang_coffee_api.service.public_api.EmailService;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class PasswordResetTemporaryStateTest {
    private static final String EMAIL = "moon@example.test";
    private final UserRepository users = mock(UserRepository.class);
    private final EmailService email = mock(EmailService.class);
    private final TemporaryStateStore store = new TemporaryStateStore(null, "memory");
    private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder(4);
    private final AuthService auth = new AuthService();
    private final User user = User.builder().id(7L).email(EMAIL).build();

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(auth, "userRepository", users);
        ReflectionTestUtils.setField(auth, "emailService", email);
        ReflectionTestUtils.setField(auth, "temporaryState", store);
        ReflectionTestUtils.setField(auth, "mapper", new ObjectMapper());
        ReflectionTestUtils.setField(auth, "passwordEncoder", passwords);
        when(users.findByEmail(EMAIL)).thenReturn(Optional.of(user));
    }

    @Test
    void usesHashedCredentialsAndConsumesEachCredentialOnlyOnce() throws Exception {
        String code = sendOtp();
        var state = new ObjectMapper().readTree(store.get("reset:7"));
        assertThat(passwords.matches(code, state.get("otpHash").asText())).isTrue();
        assertThat(state.get("otpHash").asText()).isNotEqualTo(code);

        String token = auth.verifyResetOtp(EMAIL, code);
        assertThat(store.get("reset:7")).doesNotContain(token);
        assertThatThrownBy(() -> auth.verifyResetOtp(EMAIL, code)).isInstanceOf(AuthOperationException.class);
        auth.completePasswordReset(EMAIL, token, "password-test-123");

        verify(users).save(user);
        assertThat(passwords.matches("password-test-123", user.getPassword())).isTrue();
        assertThat(store.get("reset:7")).isNull();
        assertThatThrownBy(() -> auth.completePasswordReset(EMAIL, token, "password-test-456"))
                .isInstanceOf(AuthOperationException.class);
    }

    @Test
    void blocksTheCorrectCodeAfterFiveWrongAttempts() {
        String code = sendOtp();
        String wrongCode = code.equals("111111") ? "000000" : "111111";
        for (int attempt = 0; attempt < 5; attempt++) {
            assertThatThrownBy(() -> auth.verifyResetOtp(EMAIL, wrongCode)).isInstanceOf(AuthOperationException.class);
        }
        assertThatThrownBy(() -> auth.verifyResetOtp(EMAIL, code))
                .isInstanceOf(AuthOperationException.class).hasMessageContaining("quá nhiều lần");
    }

    private String sendOtp() {
        auth.generateAndSendOtp(EMAIL);
        var code = ArgumentCaptor.forClass(String.class);
        verify(email).sendOtpEmail(eq(EMAIL), code.capture(), eq(10L));
        return code.getValue();
    }
}
