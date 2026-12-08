package danang_coffee_api.dto.response.admin;

import java.time.LocalDateTime;
import java.util.List;

public record ReviewableProductSearchResponse(List<ProductMatch> items, boolean hasMore) {
    public record ProductMatch(Integer orderItemId, Integer orderDetailId, String name, String sizeName,
                               String customerName, LocalDateTime orderTime) {}
}
