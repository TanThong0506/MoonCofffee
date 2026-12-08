package danang_coffee_api.service;

import com.cloudinary.Cloudinary;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import danang_coffee_api.dto.response.AuditHistoryPage;
import danang_coffee_api.entity.AuditLog;
import danang_coffee_api.repository.AuditLogRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.net.URI;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.function.Predicate;
import java.util.regex.Pattern;

@Slf4j
@Service
public class AuditArchiveService {
    private static final int BATCH_SIZE = 100;
    private static final int MAX_BATCH_BYTES = 5 * 1024 * 1024;
    private static final String PREFIX = "smartcoffee/audit/";
    private static final Pattern FILE_NAME = Pattern.compile("audit-([0-9]{1,19})-[0-9]{1,19}-[a-f0-9]{64}\\.json");
    private static final Map<String, Object> ASSET_OPTIONS = Map.of("resource_type", "raw", "type", "authenticated");

    private final AuditLogRepository repository;
    private final ObjectMapper mapper;
    private final Cloudinary cloudinary;
    private final RestClient downloadClient;
    private final Map<String, List<AuditLog>> decodedFiles = Collections.synchronizedMap(
            new LinkedHashMap<>(16, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, List<AuditLog>> entry) {
                    return size() > 12;
                }
            });
    private final Object archiveIndexLock = new Object();
    private List<String> archiveIndex = List.of();
    private Instant indexExpiresAt = Instant.EPOCH;

    public AuditArchiveService(AuditLogRepository repository, ObjectMapper mapper,
                               Cloudinary cloudinary, RestClient.Builder downloadClient) {
        this.repository = repository;
        this.mapper = mapper;
        this.cloudinary = cloudinary;
        this.downloadClient = downloadClient.build();
    }

    public synchronized long archiveOlderThan(LocalDateTime cutoff) {
        return archiveOlderThan(cutoff, Integer.MAX_VALUE);
    }

    public synchronized long archiveOlderThan(LocalDateTime cutoff, int batchLimit) {
        long archived = 0;
        for (int batchNumber = 0; batchNumber < batchLimit; batchNumber++) {
            var records = repository.findByCreatedAtBeforeOrderByIdAsc(cutoff, PageRequest.of(0, BATCH_SIZE));
            if (records.isEmpty()) return archived;
            ArchiveBatch batch = createBatch(records);
            upload(batch);
            rememberArchive(batch.publicId().substring(PREFIX.length()));
            archived += repository.deleteArchivedLogs(batch.ids());
        }
        return archived;
    }

    private ArchiveBatch createBatch(List<AuditLog> records) {
        var document = mapper.createObjectNode();
        document.put("schemaVersion", 1);
        document.put("archivedAt", Instant.now().toString());
        var entries = document.putArray("records");
        var ids = new ArrayList<Long>(records.size());
        try {
            int batchBytes = 256;
            for (AuditLog record : records) {
                ObjectNode entry = toArchiveEntry(record);
                batchBytes += mapper.writeValueAsBytes(entry).length + 1;
                if (batchBytes > MAX_BATCH_BYTES && !ids.isEmpty()) break;
                entries.add(entry);
                ids.add(record.getId());
            }
            String hash = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(mapper.writeValueAsBytes(entries)));
            String name = "audit-" + ids.getFirst() + "-" + ids.getLast() + "-" + hash + ".json";
            return new ArchiveBatch(PREFIX + name, ids, mapper.writeValueAsBytes(document));
        } catch (JsonProcessingException | NoSuchAlgorithmException error) {
            throw new IllegalStateException("Không thể tạo tệp nhật ký JSON.", error);
        }
    }

    private void upload(ArchiveBatch batch) {
        var options = new HashMap<>(ASSET_OPTIONS);
        options.put("public_id", batch.publicId());
        options.put("overwrite", true);
        try {
            Map<?, ?> result = cloudinary.uploader().upload(batch.content(), options);
            if (!batch.publicId().equals(result.get("public_id"))
                    || !"raw".equals(result.get("resource_type"))
                    || !"authenticated".equals(result.get("type"))
                    || !(result.get("bytes") instanceof Number size) || size.longValue() != batch.content().length) {
                throw new IOException("Cloudinary chưa xác nhận đầy đủ tệp nhật ký.");
            }
        } catch (IOException | RuntimeException error) {
            throw cloudUnavailable("Không thể lưu nhật ký JSON lên Cloudinary.", error);
        }
    }

    private ObjectNode toArchiveEntry(AuditLog record) {
        ObjectNode entry = mapper.valueToTree(record);
        parseSnapshot(entry, "oldValue", record.getOldValue());
        parseSnapshot(entry, "newValue", record.getNewValue());
        return entry;
    }

    private void parseSnapshot(ObjectNode entry, String field, String value) {
        if (value == null || value.isBlank()) return;
        try {
            entry.set(field, mapper.reader()
                    .with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS, DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS)
                    .readTree(value));
        } catch (JsonProcessingException ignored) {
            // Các nhật ký cũ có thể lưu văn bản thuần.
        }
    }

    public List<String> listArchives() {
        synchronized (archiveIndexLock) {
            if (Instant.now().isBefore(indexExpiresAt)) return archiveIndex;
            archiveIndex = queryArchiveNames();
            indexExpiresAt = Instant.now().plus(Duration.ofMinutes(2));
            return archiveIndex;
        }
    }

    private void rememberArchive(String name) {
        synchronized (archiveIndexLock) {
            if (archiveIndex.contains(name)) return;
            var names = new ArrayList<>(archiveIndex);
            names.add(name);
            names.sort(Comparator.comparingLong(AuditArchiveService::lastId).reversed());
            archiveIndex = List.copyOf(names);
        }
    }

    private List<String> queryArchiveNames() {
        var names = new ArrayList<String>();
        var options = new HashMap<>(ASSET_OPTIONS);
        options.put("prefix", PREFIX);
        options.put("max_results", 500);
        options.put("fields", "public_id");
        try {
            String cursor;
            do {
                var response = cloudinary.api().resources(options);
                if (!(response.get("resources") instanceof List<?> resources)) {
                    throw new IOException("Danh sách tệp Cloudinary không hợp lệ.");
                }
                for (Object resource : resources) {
                    if (resource instanceof Map<?, ?> asset && asset.get("public_id") instanceof String id && id.startsWith(PREFIX)) {
                        String name = id.substring(PREFIX.length());
                        if (FILE_NAME.matcher(name).matches()) names.add(name);
                    }
                }
                cursor = response.get("next_cursor") instanceof String next && !next.isBlank() ? next : null;
                options.put("next_cursor", cursor);
            } while (cursor != null);
            return names.stream().distinct().sorted(Comparator.comparingLong(AuditArchiveService::lastId).reversed()).toList();
        } catch (Exception error) {
            throw cloudUnavailable("Không thể đọc kho nhật ký JSON trên Cloudinary.", error);
        }
    }

    public byte[] download(String name) {
        if (!FILE_NAME.matcher(name).matches()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy tệp nhật ký JSON.");
        }
        try {
            String url = cloudinary.url().secure(true).resourceType("raw").type("authenticated")
                    .signed(true).generate(PREFIX + name);
            byte[] content = downloadClient.get().uri(URI.create(url)).retrieve().body(byte[].class);
            if (content == null || content.length == 0) throw new IOException("Tệp nhật ký JSON rỗng.");
            return content;
        } catch (HttpClientErrorException.NotFound error) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy tệp nhật ký JSON.", error);
        } catch (IOException | RuntimeException error) {
            throw cloudUnavailable("Không thể tải tệp nhật ký JSON từ Cloudinary.", error);
        }
    }

    public AuditHistoryPage<AuditLog> readHistory(List<AuditLog> pending, Predicate<AuditLog> includes,
                                                  int page, int size) {
        int offset = Math.multiplyExact(page, size);
        int limit = Math.addExact(offset, size + 1);
        var matching = new TreeMap<Long, AuditLog>(Comparator.reverseOrder());
        pending.forEach(record -> rememberRecord(matching, record, limit));
        for (String archive : listArchives()) {
            if (matching.size() == limit && lastId(archive) <= matching.lastKey()) break;
            for (AuditLog record : readRecords(archive)) {
                if (includes.test(record)) rememberRecord(matching, record, limit);
            }
        }
        List<AuditLog> content = matching.values().stream().skip(offset).limit(size).toList();
        return new AuditHistoryPage<>(content, page, size, matching.size() == limit);
    }

    private void rememberRecord(TreeMap<Long, AuditLog> matching, AuditLog record, int limit) {
        matching.putIfAbsent(record.getId(), record);
        if (matching.size() > limit) matching.pollLastEntry();
    }

    private List<AuditLog> readRecords(String name) {
        List<AuditLog> cached = decodedFiles.get(name);
        if (cached != null) return cached;
        try {
            JsonNode document = mapper.reader().with(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS)
                    .readTree(new java.io.ByteArrayInputStream(download(name)));
            if (document.path("schemaVersion").asInt() != 1 || !document.path("records").isArray()) {
                throw new IOException("Định dạng tệp nhật ký không hợp lệ.");
            }
            var records = new ArrayList<AuditLog>();
            for (JsonNode item : document.path("records")) {
                ObjectNode record = (ObjectNode) item;
                restoreSnapshot(record, "oldValue");
                restoreSnapshot(record, "newValue");
                records.add(mapper.treeToValue(record, AuditLog.class));
            }
            List<AuditLog> result = List.copyOf(records);
            decodedFiles.put(name, result);
            return result;
        } catch (IOException | ClassCastException error) {
            throw cloudUnavailable("Không thể đọc nội dung tệp nhật ký trên Cloudinary.", error);
        }
    }

    private void restoreSnapshot(ObjectNode record, String field) {
        JsonNode value = record.get(field);
        if (value != null && !value.isTextual() && !value.isNull()) record.put(field, value.toString());
    }

    private static long lastId(String name) {
        int start = name.indexOf('-', 6) + 1;
        return Long.parseLong(name.substring(start, name.indexOf('-', start)));
    }

    private ResponseStatusException cloudUnavailable(String message, Exception error) {
        log.warn("{} ({})", message, error.getClass().getSimpleName());
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, message);
    }

    private record ArchiveBatch(String publicId, List<Long> ids, byte[] content) {}
}
