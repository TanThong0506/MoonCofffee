package danang_coffee_api.service.staff.BaristaQueueService;

import danang_coffee_api.dto.response.staff.BaristaComboSubItemResponse;
import danang_coffee_api.dto.response.staff.BaristaMenuItemResponse;
import danang_coffee_api.entity.User;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class BartenderMenuService {

    private final SimpMessagingTemplate messagingTemplate;
    private final EntityManager entityManager;
    private final BartenderService.BartenderSupport support;

    @Transactional(readOnly = true)
    public List<BaristaMenuItemResponse> getAllProductsForBarista(Long baristaId) {
        support.checkBaristaAttendance(baristaId);

        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager.createNativeQuery(
                "SELECT p.id, " +
                "       COALESCE(NULLIF(p.name, ''), p.product_name) AS display_name, " +
                "       p.image_url, " +
                "       p.is_available, " +
                "       p.is_visible, " +
                "       GROUP_CONCAT(DISTINCT c.name ORDER BY c.name SEPARATOR ', ') AS category_names, " +
                "       GROUP_CONCAT(DISTINCT ps.size_name ORDER BY ps.id SEPARATOR ', ') AS size_names " +
                "FROM products p " +
                "LEFT JOIN product_categories pc ON pc.product_id = p.id " +
                "LEFT JOIN categories c ON c.id = pc.category_id " +
                "LEFT JOIN product_sizes ps ON ps.product_id = p.id " +
                "WHERE p.deleted_at IS NULL " +
                "GROUP BY p.id, display_name, p.image_url, p.is_available, p.is_visible " +
                "ORDER BY display_name ASC"
        ).getResultList();

        List<BaristaMenuItemResponse> result = new ArrayList<>();
        for (Object[] r : rows) {
            result.add(BaristaMenuItemResponse.builder()
                    .id(((Number) r[0]).intValue())
                    .itemType("PRODUCT")
                    .name(r[1] != null ? String.valueOf(r[1]) : "Sản phẩm")
                    .imageUrl(r[2] != null ? String.valueOf(r[2]) : null)
                    .isAvailable(toBoolean(r[3]))
                    .isVisible(toBoolean(r[4]))
                    .categoryName(r[5] != null ? String.valueOf(r[5]) : null)
                    .sizes(r[6] != null ? String.valueOf(r[6]) : "Tiêu chuẩn")
                    .build());
        }
        return result;
    }

    @Transactional
    public BaristaMenuItemResponse toggleProductAvailability(Integer productId, Boolean isAvailable, Long baristaId) {
        User barista = support.checkBaristaAttendance(baristaId);

        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager.createNativeQuery(
                "SELECT id, COALESCE(NULLIF(name, ''), product_name) AS display_name, image_url, is_available, is_visible " +
                "FROM products WHERE id = :productId AND deleted_at IS NULL"
        ).setParameter("productId", productId).getResultList();

        if (rows.isEmpty()) {
            throw new RuntimeException("Không tìm thấy món ID: " + productId);
        }

        Object[] row = rows.get(0);
        String name = row[1] != null ? String.valueOf(row[1]) : "Sản phẩm";
        String imageUrl = row[2] != null ? String.valueOf(row[2]) : null;
        boolean currentAvailable = toBoolean(row[3]);
        boolean isVisible = toBoolean(row[4]);

        boolean nextAvailable = (isAvailable != null) ? isAvailable : !currentAvailable;

        entityManager.createNativeQuery(
                "UPDATE products SET is_available = :nextAvailable WHERE id = :productId"
        )
        .setParameter("nextAvailable", nextAvailable)
        .setParameter("productId", productId)
        .executeUpdate();

        broadcastMenuAvailabilityChanged("PRODUCT", productId, name, nextAvailable, barista);

        return BaristaMenuItemResponse.builder()
                .id(productId)
                .itemType("PRODUCT")
                .name(name)
                .imageUrl(imageUrl)
                .isAvailable(nextAvailable)
                .isVisible(isVisible)
                .build();
    }

    @Transactional(readOnly = true)
    public List<BaristaMenuItemResponse> getAllToppingsForBarista(Long baristaId) {
        support.checkBaristaAttendance(baristaId);

        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager.createNativeQuery(
                "SELECT id, name, image_url, is_available, is_visible " +
                "FROM toppings " +
                "WHERE deleted_at IS NULL " +
                "ORDER BY name ASC"
        ).getResultList();

        List<BaristaMenuItemResponse> result = new ArrayList<>();
        for (Object[] r : rows) {
            result.add(BaristaMenuItemResponse.builder()
                    .id(((Number) r[0]).intValue())
                    .itemType("TOPPING")
                    .name(r[1] != null ? String.valueOf(r[1]) : "Topping")
                    .imageUrl(r[2] != null ? String.valueOf(r[2]) : null)
                    .isAvailable(toBoolean(r[3]))
                    .isVisible(toBoolean(r[4]))
                    .build());
        }
        return result;
    }

    @Transactional
    public BaristaMenuItemResponse toggleToppingAvailability(Integer toppingId, Boolean isAvailable, Long baristaId) {
        User barista = support.checkBaristaAttendance(baristaId);

        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager.createNativeQuery(
                "SELECT id, name, image_url, is_available, is_visible " +
                "FROM toppings WHERE id = :toppingId AND deleted_at IS NULL"
        ).setParameter("toppingId", toppingId).getResultList();

        if (rows.isEmpty()) {
            throw new RuntimeException("Không tìm thấy topping ID: " + toppingId);
        }

        Object[] row = rows.get(0);
        String name = row[1] != null ? String.valueOf(row[1]) : "Topping";
        String imageUrl = row[2] != null ? String.valueOf(row[2]) : null;
        boolean currentAvailable = toBoolean(row[3]);
        boolean isVisible = toBoolean(row[4]);

        boolean nextAvailable = (isAvailable != null) ? isAvailable : !currentAvailable;

        entityManager.createNativeQuery(
                "UPDATE toppings SET is_available = :nextAvailable WHERE id = :toppingId"
        )
        .setParameter("nextAvailable", nextAvailable)
        .setParameter("toppingId", toppingId)
        .executeUpdate();

        broadcastMenuAvailabilityChanged("TOPPING", toppingId, name, nextAvailable, barista);

        return BaristaMenuItemResponse.builder()
                .id(toppingId)
                .itemType("TOPPING")
                .name(name)
                .imageUrl(imageUrl)
                .isAvailable(nextAvailable)
                .isVisible(isVisible)
                .build();
    }

    @Transactional(readOnly = true)
    public List<BaristaMenuItemResponse> getAllCombosForBarista(Long baristaId) {
        support.checkBaristaAttendance(baristaId);

        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager.createNativeQuery(
                "SELECT c.id, c.name, c.description, c.image_url, c.is_available, c.is_visible " +
                "FROM combos c " +
                "WHERE c.deleted_at IS NULL " +
                "ORDER BY c.name ASC"
        ).getResultList();

        Set<Integer> comboIds = rows.stream()
                .map(r -> ((Number) r[0]).intValue())
                .collect(Collectors.toSet());
        Map<Integer, List<BaristaComboSubItemResponse>> subItemsMap = support.loadComboSubItemsTemplate(comboIds);

        List<BaristaMenuItemResponse> result = new ArrayList<>();
        for (Object[] r : rows) {
            Integer comboId = ((Number) r[0]).intValue();
            List<BaristaComboSubItemResponse> subItems = subItemsMap.getOrDefault(comboId, Collections.emptyList());

            String componentSummary = subItems.isEmpty()
                    ? "Combo trọn gói"
                    : subItems.stream()
                            .map(s -> s.getProductName()
                                    + (s.getSizeName() != null && !"Tiêu chuẩn".equalsIgnoreCase(s.getSizeName()) ? " (" + s.getSizeName() + ")" : "")
                                    + " x" + s.getUnitQuantity())
                            .collect(Collectors.joining(", "));

            result.add(BaristaMenuItemResponse.builder()
                    .id(comboId)
                    .itemType("COMBO")
                    .name(r[1] != null ? String.valueOf(r[1]) : "Combo")
                    .categoryName(r[2] != null && !String.valueOf(r[2]).isBlank() ? String.valueOf(r[2]) : "Combo")
                    .sizes(componentSummary)
                    .comboItems(subItems)
                    .imageUrl(r[3] != null ? String.valueOf(r[3]) : null)
                    .isAvailable(toBoolean(r[4]))
                    .isVisible(toBoolean(r[5]))
                    .build());
        }
        return result;
    }

    @Transactional
    public BaristaMenuItemResponse toggleComboAvailability(Integer comboId, Boolean isAvailable, Long baristaId) {
        User barista = support.checkBaristaAttendance(baristaId);

        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager.createNativeQuery(
                "SELECT id, name, image_url, is_available, is_visible " +
                "FROM combos WHERE id = :comboId AND deleted_at IS NULL"
        ).setParameter("comboId", comboId).getResultList();

        if (rows.isEmpty()) {
            throw new RuntimeException("Không tìm thấy combo ID: " + comboId);
        }

        Object[] row = rows.get(0);
        String name = row[1] != null ? String.valueOf(row[1]) : "Combo";
        String imageUrl = row[2] != null ? String.valueOf(row[2]) : null;
        boolean currentAvailable = toBoolean(row[3]);
        boolean isVisible = toBoolean(row[4]);

        boolean nextAvailable = (isAvailable != null) ? isAvailable : !currentAvailable;

        entityManager.createNativeQuery(
                "UPDATE combos SET is_available = :nextAvailable, updated_at = NOW() WHERE id = :comboId"
        )
        .setParameter("nextAvailable", nextAvailable)
        .setParameter("comboId", comboId)
        .executeUpdate();

        broadcastMenuAvailabilityChanged("COMBO", comboId, name, nextAvailable, barista);

        return BaristaMenuItemResponse.builder()
                .id(comboId)
                .itemType("COMBO")
                .name(name)
                .imageUrl(imageUrl)
                .comboItems(support.loadComboSubItemsTemplate(Set.of(comboId)).getOrDefault(comboId, Collections.emptyList()))
                .isAvailable(nextAvailable)
                .isVisible(isVisible)
                .build();
    }

    private boolean toBoolean(Object val) {
        if (val == null) return false;
        if (val instanceof Boolean b) return b;
        if (val instanceof Number n) return n.intValue() != 0;
        if (val instanceof byte[] bytes) return bytes.length > 0 && bytes[0] != 0;
        return "true".equalsIgnoreCase(String.valueOf(val)) || "1".equalsIgnoreCase(String.valueOf(val));
    }

    private void broadcastMenuAvailabilityChanged(String itemType, Integer id, String name, boolean isAvailable, User barista) {
        String label = switch (itemType) {
            case "TOPPING" -> "Topping";
            case "COMBO" -> "Combo";
            default -> "Món";
        };
        String statusText = isAvailable ? "đã mở bán lại" : "tạm hết hàng";
        String msg = "📢 Pha chế " + barista.getFullName() + " thông báo: " + label + " [" + name + "] " + statusText + "!";

        Map<String, Object> payload = Map.of(
                "type", "MENU_AVAILABILITY_CHANGED",
                "itemType", itemType,
                "id", id,
                "name", name,
                "isAvailable", isAvailable,
                "message", msg
        );

        try {
            messagingTemplate.convertAndSend("/topic/menu-updates", payload);
            messagingTemplate.convertAndSend("/topic/waiters", payload);
            messagingTemplate.convertAndSend("/topic/cashiers", payload);
            messagingTemplate.convertAndSend("/topic/bartender", payload);
        } catch (Exception e) {
            System.err.println("Lỗi gửi WebSocket menu availability: " + e.getMessage());
        }
    }
}
