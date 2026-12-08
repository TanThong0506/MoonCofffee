package danang_coffee_api.dto.response.customer;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Slice;

import java.util.List;

public record CustomerHistoryPage<T>(List<T> items, boolean hasMore) {
    private static final int PAGE_SIZE = 20;

    public static PageRequest request(int page) {
        if (page < 0 || page > Integer.MAX_VALUE / PAGE_SIZE) {
            throw new IllegalArgumentException("Số trang lịch sử không hợp lệ.");
        }
        return PageRequest.of(page, PAGE_SIZE);
    }

    public static <T> CustomerHistoryPage<T> from(Slice<T> slice) {
        return new CustomerHistoryPage<>(slice.getContent(), slice.hasNext());
    }
}
