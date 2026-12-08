package danang_coffee_api.service;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.ScanOptions;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class TemporaryStateStore {
    private static final String PREFIX = "moon-coffee:temporary:";
    private static final DefaultRedisScript<Long> REPLACE = new DefaultRedisScript<>("""
            local old = redis.call('GET', KEYS[1])
            if (ARGV[1] == '' and old) or (ARGV[1] ~= '' and old ~= ARGV[1]) then return 0 end
            if ARGV[2] == '' then
                redis.call('DEL', KEYS[1])
            elseif ARGV[3] == '0' then
                if not old then return 0 end
                redis.call('SET', KEYS[1], ARGV[2], 'KEEPTTL')
            else
                redis.call('SET', KEYS[1], ARGV[2], 'PX', ARGV[3])
            end
            return 1
            """, Long.class);

    private final StringRedisTemplate redis;
    private final ConcurrentHashMap<String, Entry> memory = new ConcurrentHashMap<>();
    private final AtomicInteger sequence = new AtomicInteger();

    public TemporaryStateStore(StringRedisTemplate redis, @Value("${app.temporary-state.provider:memory}") String provider) {
        this.redis = switch (provider) {
            case "memory" -> null;
            case "redis" -> Objects.requireNonNull(redis);
            default -> throw new IllegalArgumentException("TEMPORARY_STATE_PROVIDER phải là memory hoặc redis.");
        };
    }

    public String get(String key) {
        if (redis != null) {
            try {
                return redis.opsForValue().get(PREFIX + key);
            } catch (DataAccessException error) {
                throw unavailable(error);
            }
        }
        Entry entry = memory.computeIfPresent(key, (ignored, current) -> current.expired() ? null : current);
        return entry == null ? null : entry.value();
    }

    public void put(String key, String value, Duration ttl) {
        if (redis != null) {
            try {
                redis.opsForValue().set(PREFIX + key, value, ttl);
            } catch (DataAccessException error) {
                throw unavailable(error);
            }
        } else {
            memory.put(key, new Entry(value, System.nanoTime() + ttl.toNanos()));
        }
    }

    // Null replacement removes the key. A null TTL preserves the current expiration.
    public boolean replace(String key, String expected, String replacement, Duration ttl) {
        if (redis != null) {
            try {
                return Long.valueOf(1).equals(redis.execute(REPLACE, List.of(PREFIX + key),
                        Objects.toString(expected, ""), Objects.toString(replacement, ""),
                        ttl == null ? "0" : Long.toString(ttl.toMillis())));
            } catch (DataAccessException error) {
                throw unavailable(error);
            }
        }
        AtomicBoolean changed = new AtomicBoolean();
        memory.compute(key, (ignored, entry) -> {
            Entry current = entry == null || entry.expired() ? null : entry;
            if (!Objects.equals(expected, current == null ? null : current.value())) return current;
            if (replacement != null && ttl == null && current == null) return null;
            changed.set(true);
            if (replacement == null) return null;
            long expiration = ttl == null ? current.expiration() : System.nanoTime() + ttl.toNanos();
            return new Entry(replacement, expiration);
        });
        return changed.get();
    }

    List<String> values(String prefix) {
        var values = new ArrayList<String>();
        if (redis != null) {
            try (var cursor = redis.scan(ScanOptions.scanOptions().match(PREFIX + prefix + "*").count(100).build())) {
                while (cursor.hasNext()) {
                    String value = redis.opsForValue().get(cursor.next());
                    if (value != null) values.add(value);
                }
            } catch (DataAccessException error) {
                throw unavailable(error);
            }
        } else {
            memory.forEach((key, entry) -> {
                if (key.startsWith(prefix) && !entry.expired()) values.add(entry.value());
            });
        }
        return values;
    }

    int nextCallId() {
        if (redis == null) return sequence.incrementAndGet();
        try {
            return Math.toIntExact(Objects.requireNonNull(redis.opsForValue().increment(PREFIX + "call-sequence")));
        } catch (DataAccessException error) {
            throw unavailable(error);
        }
    }

    @Scheduled(fixedDelay = 60_000)
    void removeExpired() {
        memory.entrySet().removeIf(entry -> entry.getValue().expired());
    }

    private ResponseStatusException unavailable(DataAccessException error) {
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Kho dữ liệu tạm thời đang gián đoạn. Vui lòng thử lại sau.", error);
    }

    private record Entry(String value, long expiration) {
        boolean expired() {
            return System.nanoTime() - expiration >= 0;
        }
    }
}
