package danang_coffee_api.service;

import danang_coffee_api.entity.Combo;
import danang_coffee_api.entity.ComboItem;
import danang_coffee_api.entity.Product;
import danang_coffee_api.repository.ProductRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;
import java.util.stream.Collectors;
import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class ProductStockService {
    private final ProductRepository products;
    private final EntityManager entityManager;
    private final AuditLogService auditLog;

    public record Line(Integer productId, Integer comboId, Integer quantity) {
        public static Line ofRequest(Integer productId, Integer comboId, Boolean isCombo, Integer quantity) {
            return new Line(productId, comboId != null || !Boolean.TRUE.equals(isCombo) ? comboId : productId, quantity);
        }

        public static Line of(Product product, Combo combo, Integer quantity) {
            return new Line(product == null ? null : product.getId(), combo == null ? null : combo.getId(), quantity);
        }
    }

    // Order writers lock the stock rows until their order lines commit. READ_COMMITTED makes
    // the reservation query see the preceding writer's committed lines after waiting for a lock.
    public void requireAvailable(List<Line> lines, Integer replacedBill) {
        Map<Integer, Long> demand = demand(lines, true);
        Map<Integer, Product> locked = lockProducts(demand.keySet());
        Map<Integer, Long> reserved = reserved(demand.keySet(), replacedBill);
        demand.forEach((id, quantity) -> {
            Product product = locked.get(id);
            long available = Math.max(0, stock(product) - reserved.getOrDefault(id, 0L));
            if (quantity > available) {
                throw new IllegalStateException("Món “" + product.getName() + "” chỉ còn " + available
                        + " phần có thể đặt. Vui lòng giảm số lượng hoặc chọn món khác.");
            }
        });
    }

    public void consume(List<Line> lines, Integer orderId) {
        Map<Integer, Long> demand = demand(lines, false);
        Map<Integer, Product> locked = lockProducts(demand.keySet());
        demand.forEach((id, quantity) -> {
            Product product = locked.get(id);
            int before = stock(product);
            if (quantity > before) {
                throw new IllegalStateException("Món “" + product.getName()
                        + "” không đủ tồn kho để hoàn thành. Vui lòng cập nhật tồn kho trước.");
            }
            int after = Math.toIntExact(before - quantity);
            product.setStockQuantity(after);
            auditLog.logProductStock("CONSUME_PRODUCT_STOCK", product,
                    "đã trừ tồn kho “" + product.getName() + "” khi hoàn thành món của đơn #" + orderId,
                    before, after);
        });
    }

    public void requireIncrease(Product product, Combo combo, int previous, int next) {
        if (next > previous) requireAvailable(List.of(Line.of(product, combo, next - previous)), null);
    }

    public Product lockProduct(Integer id) {
        Product product = entityManager.find(Product.class, id);
        if (product == null) throw new IllegalArgumentException("Không tìm thấy sản phẩm #" + id + ".");
        entityManager.refresh(product, LockModeType.PESSIMISTIC_WRITE);
        return product;
    }

    public void setStock(Product product, int quantity) {
        if (quantity < 0) throw new IllegalArgumentException("Số lượng tồn kho không được là số âm.");
        long held = reserved(List.of(product.getId()), null).getOrDefault(product.getId(), 0L);
        if (quantity < held) {
            throw new IllegalStateException("Món “" + product.getName() + "” đang giữ " + held
                    + " phần cho các đơn chưa pha xong. Tồn kho phải từ " + held + " phần trở lên.");
        }
        product.setStockQuantity(quantity);
    }

    public Map<Integer, Integer> availableProducts(Collection<Product> catalog) {
        var held = reserved(catalog.stream().map(Product::getId).toList(), null);
        return catalog.stream().collect(Collectors.toMap(Product::getId,
                item -> Math.toIntExact(Math.max(0, stock(item) - held.getOrDefault(item.getId(), 0L))), (first, second) -> first));
    }

    public int availableCombos(Combo combo, Map<Integer, Integer> available) {
        if (!isComboOrderable(combo, LocalDateTime.now())) return 0;
        Map<Integer, Long> units = new LinkedHashMap<>();
        addComponents(units, combo, 1);
        return units.entrySet().stream()
                .mapToInt(entry -> Math.toIntExact(available.getOrDefault(entry.getKey(), 0) / entry.getValue()))
                .min().orElse(0);
    }

    public Map<Integer, Integer> availableComboProducts(Collection<Combo> combos) {
        return availableProducts(combos.stream().flatMap(combo -> combo.getItems().stream())
                .map(ComboItem::getProduct).filter(Objects::nonNull).distinct().toList());
    }

    public boolean isComboDisplayed(Combo combo, LocalDateTime now) {
        return combo.getDeletedAt() == null && Boolean.TRUE.equals(combo.getIsVisible())
                && (combo.getStartDate() == null || !now.isBefore(combo.getStartDate()))
                && (combo.getEndDate() == null || !now.isAfter(combo.getEndDate()));
    }

    private boolean isComboOrderable(Combo combo, LocalDateTime now) {
        return isComboDisplayed(combo, now) && Boolean.TRUE.equals(combo.getIsAvailable())
                && combo.getItems() != null && !combo.getItems().isEmpty()
                && combo.getItems().stream().allMatch(this::isComponentOrderable);
    }

    private boolean isComponentOrderable(ComboItem component) {
        Product product = component.getProduct();
        if (product == null || product.getDeletedAt() != null || Boolean.FALSE.equals(product.getIsAvailable())
                || Boolean.FALSE.equals(product.getIsVisible()) || component.getQuantity() == null || component.getQuantity() < 1) {
            return false;
        }
        String sizeName = component.getSizeName();
        return sizeName == null || sizeName.isBlank() || (product.getSizes() != null && product.getSizes().stream()
                .anyMatch(size -> sizeName.trim().equalsIgnoreCase(size.getSizeName()) && !Boolean.FALSE.equals(size.getIsAvailable())));
    }

    private Map<Integer, Long> demand(List<Line> lines, boolean ordering) {
        Map<Integer, Combo> combos = new LinkedHashMap<>();
        for (Integer id : lines.stream().map(Line::comboId).filter(Objects::nonNull).distinct().sorted().toList()) {
            Combo combo = entityManager.find(Combo.class, id);
            if (combo == null) throw new IllegalArgumentException("Không tìm thấy combo #" + id + ".");
            entityManager.refresh(combo, LockModeType.PESSIMISTIC_WRITE);
            if (ordering && !isComboOrderable(combo, LocalDateTime.now())) {
                throw new IllegalStateException("Combo “" + combo.getName() + "” hiện không khả dụng.");
            }
            combos.put(id, combo);
        }
        Map<Integer, Long> result = new TreeMap<>();
        for (Line line : lines) {
            int quantity = line.quantity() == null ? 1 : line.quantity();
            if (quantity < 1) throw new IllegalArgumentException("Số lượng món phải là số nguyên dương.");
            if (line.comboId() != null) {
                addComponents(result, combos.get(line.comboId()), quantity);
            } else if (line.productId() != null) {
                result.merge(line.productId(), (long) quantity, Math::addExact);
            } else {
                throw new IllegalArgumentException("Vui lòng chọn sản phẩm hoặc combo.");
            }
        }
        return result;
    }

    private void addComponents(Map<Integer, Long> units, Combo combo, int count) {
        if (combo.getItems() == null || combo.getItems().isEmpty()) {
            throw new IllegalStateException("Combo “" + combo.getName() + "” chưa có món.");
        }
        for (ComboItem component : combo.getItems()) {
            int quantity = component.getQuantity() == null ? 0 : component.getQuantity();
            if (quantity < 1) throw new IllegalStateException("Số lượng thành phần của combo không hợp lệ.");
            units.merge(component.getProduct().getId(), (long) count * quantity, Math::addExact);
        }
    }

    private Map<Integer, Product> lockProducts(Collection<Integer> ids) {
        Map<Integer, Product> result = new LinkedHashMap<>();
        for (Integer id : ids) result.put(id, lockProduct(id));
        return result;
    }

    private Map<Integer, Long> reserved(Collection<Integer> ids, Integer replacedBill) {
        if (ids.isEmpty()) return Map.of();
        return products.findReservedStock(ids, replacedBill == null ? -1 : replacedBill).stream()
                .collect(Collectors.toMap(ProductRepository.ReservedStock::getProductId, ProductRepository.ReservedStock::getUnits));
    }

    private int stock(Product product) {
        return product.getStockQuantity() == null ? 0 : Math.max(0, product.getStockQuantity());
    }
}
