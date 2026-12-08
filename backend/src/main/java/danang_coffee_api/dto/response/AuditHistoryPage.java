package danang_coffee_api.dto.response;

import java.util.List;
import java.util.function.Function;

public record AuditHistoryPage<T>(List<T> content, int number, int size, boolean hasMore) {
    public boolean isLast() {
        return !hasMore;
    }

    public <R> AuditHistoryPage<R> map(Function<T, R> mapper) {
        return new AuditHistoryPage<>(content.stream().map(mapper).toList(), number, size, hasMore);
    }
}
