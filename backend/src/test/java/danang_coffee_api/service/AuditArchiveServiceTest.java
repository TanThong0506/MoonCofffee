package danang_coffee_api.service;

import com.cloudinary.Api;
import com.cloudinary.Cloudinary;
import com.cloudinary.Uploader;
import com.cloudinary.api.ApiResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import danang_coffee_api.entity.AuditLog;
import danang_coffee_api.repository.AuditLogRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class AuditArchiveServiceTest {
    private static final String PREFIX = "smartcoffee/audit/";
    private static final String ARCHIVE_NAME = "audit-21-21-" + "a".repeat(64) + ".json";
    private final AuditLogRepository repository = mock(AuditLogRepository.class);
    private final Uploader uploader = mock(Uploader.class);
    private final Api api = mock(Api.class);
    private final Cloudinary cloudinary = spy(new Cloudinary(Map.of(
            "cloud_name", "smartcoffee-test", "api_key", "test", "api_secret", "test")));
    private final ObjectMapper mapper = new ObjectMapper().findAndRegisterModules();
    private final LocalDateTime cutoff = LocalDateTime.of(2026, 11, 1, 0, 0);
    private final RestClient.Builder client = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(client).build();
    private final AuditArchiveService archive = new AuditArchiveService(repository, mapper, cloudinary, client);

    @Test
    void uploadsAuthenticatedJsonBeforeDeletingTheExactArchivedRows() throws Exception {
        stubOldLog();
        stubSuccessfulUpload();
        when(repository.deleteArchivedLogs(List.of(21L))).thenReturn(1);

        assertThat(archive.archiveOlderThan(cutoff)).isEqualTo(1);

        var ordered = inOrder(uploader, repository);
        var content = ArgumentCaptor.forClass(byte[].class);
        ordered.verify(uploader).upload(content.capture(), anyMap());
        ordered.verify(repository).deleteArchivedLogs(List.of(21L));
        var document = mapper.readTree(content.getValue());
        assertThat(document.path("schemaVersion").asInt()).isEqualTo(1);
        var record = document.path("records").get(0);
        assertThat(record.path("id").asLong()).isEqualTo(21L);
        assertThat(record.path("oldValue").asText()).isEqualTo("Đồng");
        assertThat(record.path("newValue").path("rank").asText()).isEqualTo("GOLD");
        assertThat(record.path("newValue").path("sequence").longValue()).isEqualTo(9007199254740993L);
        assertThat(content.getValue()).asString(StandardCharsets.UTF_8).contains("123.4567890123456789");
    }

    @Test
    void preservesRowsWhenCloudinaryFailsOrReturnsAnUnconfirmedAsset() throws Exception {
        doReturn(uploader).when(cloudinary).uploader();
        when(repository.findByCreatedAtBeforeOrderByIdAsc(cutoff, PageRequest.of(0, 100)))
                .thenReturn(List.of(oldLog()));
        when(uploader.upload(any(byte[].class), anyMap()))
                .thenThrow(new IOException("offline"))
                .thenReturn(Map.of("resource_type", "raw", "type", "upload"));

        for (int i = 0; i < 2; i++) {
            assertThatThrownBy(() -> archive.archiveOlderThan(cutoff))
                    .isInstanceOfSatisfying(ResponseStatusException.class,
                            error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE));
        }

        verify(repository, never()).deleteArchivedLogs(any());
    }

    @Test
    void retryUsesTheSameCloudAssetIfDatabaseDeletionFails() throws Exception {
        stubSuccessfulUpload();
        var records = List.of(oldLog());
        when(repository.findByCreatedAtBeforeOrderByIdAsc(cutoff, PageRequest.of(0, 100)))
                .thenReturn(records)
                .thenReturn(records)
                .thenReturn(List.of());
        when(repository.deleteArchivedLogs(List.of(21L)))
                .thenThrow(new IllegalStateException("DB timeout")).thenReturn(1);

        assertThatThrownBy(() -> archive.archiveOlderThan(cutoff)).isInstanceOf(IllegalStateException.class);
        assertThat(archive.archiveOlderThan(cutoff)).isEqualTo(1);

        ArgumentCaptor<Map<String, Object>> options = ArgumentCaptor.captor();
        verify(uploader, times(2)).upload(any(byte[].class), options.capture());
        var uploads = options.getAllValues();
        assertThat(uploads.get(1).get("public_id")).isEqualTo(uploads.get(0).get("public_id"));
    }

    @Test
    void listsOnlyAuditAssetsAcrossCloudinaryPages() throws Exception {
        doReturn(api).when(cloudinary).api();
        String newer = "audit-100-105-" + "b".repeat(64) + ".json";
        ApiResponse first = mock(ApiResponse.class);
        when(first.get("resources")).thenReturn(List.of(Map.of("public_id", PREFIX + ARCHIVE_NAME),
                Map.of("public_id", "avatars/avatar.json"), Map.of("public_id", PREFIX + "unrelated.json")));
        when(first.get("next_cursor")).thenReturn("next");
        ApiResponse second = mock(ApiResponse.class);
        when(second.get("resources")).thenReturn(List.of(Map.of("public_id", PREFIX + newer)));
        when(api.resources(anyMap())).thenAnswer(call -> {
            Map<?, ?> options = call.getArgument(0);
            assertThat(options.get("type")).isEqualTo("authenticated");
            assertThat(options.get("resource_type")).isEqualTo("raw");
            assertThat(options.get("prefix")).isEqualTo(PREFIX);
            return "next".equals(options.get("next_cursor")) ? second : first;
        });

        assertThat(archive.listArchives()).containsExactly(newer, ARCHIVE_NAME);
    }

    @Test
    void proxiesTheSignedRawAssetAndRejectsOtherPaths() {
        server.expect(request -> {
            assertThat(request.getURI().getScheme()).isEqualTo("https");
            assertThat(request.getURI().getPath()).contains("/raw/authenticated/s--").endsWith(PREFIX + ARCHIVE_NAME);
        }).andRespond(withSuccess("{\"records\":[]}", MediaType.APPLICATION_JSON));

        assertThat(new String(archive.download(ARCHIVE_NAME), StandardCharsets.UTF_8)).isEqualTo("{\"records\":[]}");
        assertThatThrownBy(() -> archive.download("../" + ARCHIVE_NAME)).isInstanceOf(ResponseStatusException.class);
        server.verify();
    }

    @Test
    void mergesHistoryWithPendingLogsAndKeepsArchivedRecordsScopedToTheViewer() throws Exception {
        doReturn(api).when(cloudinary).api();
        String name = "audit-19-21-" + "a".repeat(64) + ".json";
        ApiResponse response = mock(ApiResponse.class);
        when(response.get("resources")).thenReturn(List.of(Map.of("public_id", PREFIX + name)));
        when(api.resources(anyMap())).thenReturn(response);
        server.expect(request -> assertThat(request.getURI().getPath()).endsWith(PREFIX + name))
                .andRespond(withSuccess("""
                    {"schemaVersion":1,"records":[
                      {"id":19,"actorId":9,"action":"UPDATE","newValue":{"stockQuantity":0}},
                      {"id":20,"actorId":10,"action":"UPDATE"},
                      {"id":21,"actorId":9,"action":"CREATE"}
                    ]}
                    """, MediaType.APPLICATION_JSON));
        var pending = List.of(AuditLog.builder().id(21L).actorId(9L).build());

        var first = archive.readHistory(pending, record -> Long.valueOf(9).equals(record.getActorId()), 0, 1);
        var second = archive.readHistory(pending, record -> Long.valueOf(9).equals(record.getActorId()), 1, 1);

        assertThat(first.content()).extracting(AuditLog::getId).containsExactly(21L);
        assertThat(first.hasMore()).isTrue();
        assertThat(second.content()).extracting(AuditLog::getId).containsExactly(19L);
        assertThat(second.content().getFirst().getNewValue()).isEqualTo("{\"stockQuantity\":0}");
        assertThat(second.hasMore()).isFalse();
        server.verify();
    }

    private void stubOldLog() {
        when(repository.findByCreatedAtBeforeOrderByIdAsc(cutoff, PageRequest.of(0, 100)))
                .thenReturn(List.of(oldLog()))
                .thenReturn(List.of());
    }

    private AuditLog oldLog() {
        return AuditLog.builder().id(21L).action("UPDATE").targetTable("users")
                .createdAt(cutoff.minusDays(1)).oldValue("Đồng")
                .newValue("{\"rank\":\"GOLD\",\"sequence\":9007199254740993,\"value\":123.4567890123456789}")
                .build();
    }

    private void stubSuccessfulUpload() throws IOException {
        doReturn(uploader).when(cloudinary).uploader();
        when(uploader.upload(any(byte[].class), anyMap())).thenAnswer(call -> {
            Map<?, ?> options = call.getArgument(1);
            byte[] content = call.getArgument(0);
            assertThat(options.get("public_id").toString()).matches(PREFIX + "audit-21-21-[a-f0-9]{64}\\.json");
            assertThat(options.get("resource_type")).isEqualTo("raw");
            assertThat(options.get("type")).isEqualTo("authenticated");
            return Map.of("public_id", options.get("public_id"), "resource_type", "raw", "type", "authenticated",
                    "bytes", content.length);
        });
    }
}
