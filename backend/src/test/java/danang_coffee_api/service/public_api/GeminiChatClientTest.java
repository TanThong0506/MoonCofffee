package danang_coffee_api.service.public_api;

import com.fasterxml.jackson.databind.ObjectMapper;
import danang_coffee_api.service.public_api.GeminiChatClient.Intent;
import danang_coffee_api.service.public_api.GeminiChatClient.Lookup;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.boot.context.config.ConfigDataEnvironmentPostProcessor;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.env.MapPropertySource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.http.client.MockClientHttpResponse;
import org.springframework.web.client.RestClient;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.net.http.HttpTimeoutException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

class GeminiChatClientTest {
    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void springReadsTheLocalKeyFileAsProperties(@TempDir Path directory) throws Exception {
        Path keyFile = Files.writeString(directory.resolve(".env.gemini"), "GEMINI_API_KEY=test-key\n");
        Path config = directory.resolve("app.properties");
        Files.writeString(config, "spring.config.import=optional:" + keyFile.toUri() + "[.properties]\n");
        var environment = new StandardEnvironment();
        environment.getPropertySources().remove(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME);
        environment.getPropertySources().addFirst(new MapPropertySource("test-config", Map.of("spring.config.location", config.toUri().toString())));

        ConfigDataEnvironmentPostProcessor.applyTo(environment);

        assertThat(environment.getProperty("GEMINI_API_KEY")).isEqualTo("test-key");
    }

    @ParameterizedTest
    @EnumSource(value = HttpStatus.class, names = {"SERVICE_UNAVAILABLE", "TOO_MANY_REQUESTS"})
    void switchesToFlashLiteOnServiceOverloadOrRateLimitAndTemporarilySkipsHydrogen(HttpStatus status) throws Exception {
        byte[] payload = response("""
                {"lookups":[{"intent":"CONVERSATION","answer":"Mình nghe đây!"}]}
                """);
        List<String> models = new ArrayList<>();
        var builder = RestClient.builder().requestInterceptor((request, body, execution) -> {
            String path = request.getURI().getPath();
            models.add(path);
            var thinking = mapper.readTree(body).path("generationConfig").path("thinkingConfig").path("thinkingLevel").asText();
            if (path.contains("gemini-4-hydrogen")) {
                assertThat(thinking).isEqualTo("MEDIUM");
                var unavailable = new MockClientHttpResponse(new byte[0], status);
                unavailable.getHeaders().set("Retry-After", "120");
                return unavailable;
            }
            assertThat(thinking).isEqualTo("LOW");
            return jsonResponse(payload);
        });

        var client = new GeminiChatClient(builder, mapper, "test-key");
        assertThat(client.interpret("Chào bạn", null, List.of())).containsExactly(new Lookup(Intent.CONVERSATION, "Mình nghe đây!"));
        assertThat(client.interpret("Bạn ơi", null, List.of())).hasSize(1);
        assertThat(models).containsExactly("/v1beta/models/gemini-4-hydrogen:generateContent",
                "/v1beta/models/gemini-3.5-flash-lite:generateContent", "/v1beta/models/gemini-3.5-flash-lite:generateContent");
    }

    @Test
    void switchesModelOnReadTimeout() throws Exception {
        byte[] payload = response("""
                {"lookups":[{"intent":"CONVERSATION","answer":"Mình chào bạn!"}]}
                """);
        List<String> models = new ArrayList<>();
        var builder = RestClient.builder().requestInterceptor((request, body, execution) -> {
            String path = request.getURI().getPath();
            models.add(path);
            if (path.contains("gemini-4-hydrogen")) throw new HttpTimeoutException("Mock read timeout");
            return jsonResponse(payload);
        });

        var client = new GeminiChatClient(builder, mapper, "test-key");
        assertThat(client.interpret("Chào bạn", null, List.of())).containsExactly(new Lookup(Intent.CONVERSATION, "Mình chào bạn!"));
        assertThat(models).containsExactly("/v1beta/models/gemini-4-hydrogen:generateContent", "/v1beta/models/gemini-3.5-flash-lite:generateContent");
    }

    @Test
    void doesNotRetryInvalidAuthenticationWithAnotherModel() {
        List<String> models = new ArrayList<>();
        var builder = RestClient.builder().requestInterceptor((request, body, execution) -> {
            models.add(request.getURI().getPath());
            return new MockClientHttpResponse(new byte[0], HttpStatus.BAD_REQUEST);
        });

        var client = new GeminiChatClient(builder, mapper, "test-key");
        assertThat(client.interpret("Xin chào", null, List.of())).isEmpty();
        assertThat(models).containsExactly("/v1beta/models/gemini-4-hydrogen:generateContent");
    }

    @Test
    void sendsRedactedQuestionsAndOnlyHonorsAllowedLookupArguments() throws Exception {
        byte[] payload = response("""
                {"lookups":[{"intent":"PRODUCT","query":"Cà phê muối"},{"intent":"MY_BOOKING","query":"17"}]}
                """);
        var builder = RestClient.builder().requestInterceptor((request, body, execution) -> {
            assertThat(request.getURI().getPath()).endsWith(":generateContent");
            var requestBody = mapper.readTree(body);
            assertThat(requestBody.path("generationConfig").path("responseMimeType").asText()).isEqualTo("application/json");
            var text = requestBody.path("contents").path(0).path("parts").path(0).path("text").asText();
            assertThat(text).contains("Cà phê muối", "size lớn", "[đã ẩn]")
                    .doesNotContain("name@example.test", "0901234567", "eyJabc.payload.signature");
            return jsonResponse(payload);
        });

        var client = new GeminiChatClient(builder, mapper, "test-key");
        assertThat(client.interpret("size lớn bao nhiêu? 0901234567 eyJabc.payload.signature", "Cà phê muối name@example.test", List.of()))
                .containsExactly(new Lookup(Intent.PRODUCT, "Cà phê muối"), new Lookup(Intent.MY_BOOKING, ""));
    }

    @Test
    void rejectsUnknownActionWithoutReturningPartialLookups() throws Exception {
        byte[] payload = response("""
                {"lookups":[{"intent":"MY_ORDERS","query":""},{"intent":"RUN_SQL","query":"anything"}]}
                """);
        var builder = RestClient.builder().requestInterceptor((request, body, execution) -> jsonResponse(payload));

        assertThat(new GeminiChatClient(builder, mapper, "test-key").interpret("Hóa đơn của mình", null, List.of())).isEmpty();
    }

    @Test
    void acceptsShortConversationalRepliesAlongsideScopedLookups() throws Exception {
        byte[] payload = response("""
                {"lookups":[{"intent":"CONVERSATION","answer":"Chào buổi tối bạn!"},{"intent":"PRODUCT","query":"Bạc xỉu"}]}
                """);
        var builder = RestClient.builder().requestInterceptor((request, body, execution) -> jsonResponse(payload));

        assertThat(new GeminiChatClient(builder, mapper, "test-key").interpret("Tối rồi mình uống bạc xỉu được không?", null, List.of()))
                .containsExactly(new Lookup(Intent.CONVERSATION, "Chào buổi tối bạn!"), new Lookup(Intent.PRODUCT, "Bạc xỉu"));
    }

    @Test
    void includesPublicFactsAndRejectsAnAnswerCitingUnavailableSources() throws Exception {
        byte[] payload = response("""
                {"lookups":[{"intent":"PUBLIC_ANSWER","answer":"Bạn có thể chọn trà.","sources":[1]},
                            {"intent":"PUBLIC_ANSWER","answer":"Một thông tin không có nguồn.","sources":[2]}]}
                """);
        String fact = "Trà: 35.000 VND";
        var builder = RestClient.builder().requestInterceptor((request, body, execution) -> {
            var text = mapper.readTree(body).path("contents").path(0).path("parts").path(0).path("text").asText();
            assertThat(text).contains("[1] " + fact, "mình không uống cà phê");
            return jsonResponse(payload);
        });

        assertThat(new GeminiChatClient(builder, mapper, "test-key")
                .interpret("Có gì hợp với mình?", "mình không uống cà phê", List.of(fact)))
                .containsExactly(new Lookup(Intent.PUBLIC_ANSWER, "Bạn có thể chọn trà.", List.of(1)));
    }

    @Test
    void rejectsAPublicReplyThatOnlyRepeatsTheCustomersQuestion() throws Exception {
        byte[] payload = response("""
                {"lookups":[{"intent":"PUBLIC_ANSWER","answer":"Mình thích vị dừa, có món nào hợp mình?","sources":[1]}]}
                """);
        var builder = RestClient.builder().requestInterceptor((request, body, execution) -> jsonResponse(payload));

        assertThat(new GeminiChatClient(builder, mapper, "test-key")
                .interpret("Mình thích vị dừa có món nào hợp mình", null, List.of("Nước dừa: 38.000 VND"))).isEmpty();
    }

    @Test
    void requestsAGroundedRewriteWhenTheRouterDidNotSupplyARealAnswer() throws Exception {
        byte[] route = response("""
                {"lookups":[{"intent":"PUBLIC_ANSWER","query":"Mình thích vị dừa","sources":[1]}]}
                """);
        byte[] rewrite = response("""
                {"answer":"Mình gợi ý nước dừa 38.000 đ vì có vị dừa tươi.","sources":[1]}
                """);
        AtomicInteger calls = new AtomicInteger();
        var builder = RestClient.builder().requestInterceptor((request, body, execution) ->
                jsonResponse(calls.getAndIncrement() == 0 ? route : rewrite));

        assertThat(new GeminiChatClient(builder, mapper, "test-key")
                .interpret("Mình thích vị dừa", null, List.of("Nước dừa: 38.000 VND")))
                .containsExactly(new Lookup(Intent.PUBLIC_ANSWER, "Mình gợi ý nước dừa 38.000 đ vì có vị dừa tươi.", List.of(1)));
        assertThat(calls.get()).isEqualTo(2);
    }

    @Test
    void explainsVerifiedFactsUsingTheLatestQuestionAndConversationContext() throws Exception {
        byte[] payload = response("""
                {"answer":"Bạn chưa thấy trà vì danh mục Trà đang trống. Mình sẽ cập nhật sớm nhất nha!","sources":[1]}
                """);
        var builder = RestClient.builder().requestInterceptor((request, body, execution) -> {
            var text = mapper.readTree(body).path("contents").path(0).path("parts").path(0).path("text").asText();
            assertThat(text).startsWith("Tin nhắn hiện tại: Sao mình không thấy?")
                    .contains("Khách: Quán có trà không?", "[1] Danh mục Trà chưa có món hiển thị.");
            return jsonResponse(payload);
        });

        assertThat(new GeminiChatClient(builder, mapper, "test-key").explainPublicLookup(
                "Sao mình không thấy?", "Khách: Quán có trà không?", List.of("Danh mục Trà chưa có món hiển thị.")))
                .contains("Bạn chưa thấy trà vì danh mục Trà đang trống.");
    }

    private byte[] response(String text) throws Exception {
        var parts = List.of(Map.of("thought", true, "text", "not part of the response"), Map.of("text", text));
        return mapper.writeValueAsString(Map.of("candidates", List.of(Map.of("content", Map.of("parts", parts)))))
                .getBytes(StandardCharsets.UTF_8);
    }

    private MockClientHttpResponse jsonResponse(byte[] payload) {
        var response = new MockClientHttpResponse(payload, HttpStatus.OK);
        response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
        return response;
    }
}
