package danang_coffee_api.service.staff.StaffAttendance;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.stream.Collectors;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import danang_coffee_api.dto.response.staff.TableMapResponse;
import danang_coffee_api.entity.Booking;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.OrderDetailItemTopping;
import danang_coffee_api.entity.OrderTable;
import danang_coffee_api.entity.OrderTableItem;
import danang_coffee_api.entity.OrderTableItemTopping;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.BookingStatus;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.AreaRepository;
import danang_coffee_api.repository.CoffeeTableRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailItemToppingRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.OrderTableItemRepository;
import danang_coffee_api.repository.OrderTableItemToppingRepository;
import danang_coffee_api.repository.OrderTableRepository;
import danang_coffee_api.service.OrderSocketNotifications;
import danang_coffee_api.service.TableCallService;
import danang_coffee_api.service.customer.BookingSupport;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@Service
@RequiredArgsConstructor
public class WaiterTableService {

    private final CoffeeTableRepository tableRepository;
    private final AreaRepository areaRepository;
    private final OrderTableRepository orderTableRepository;
    private final OrderTableItemRepository orderTableItemRepository;
    private final OrderTableItemToppingRepository orderTableItemToppingRepository;
    private final OrderDetailRepository orderDetailRepository;
    private final OrderDetailItemRepository orderDetailItemRepository;
    private final OrderDetailItemToppingRepository orderDetailItemToppingRepository;
    private final BookingRepository bookingRepository;
    private final OrderSocketNotifications orderSocket;
    private final TableCallService tableCalls;
    private final BookingSupport bookingSupport;
    @PersistenceContext private EntityManager entityManager;
    private final WaiterBookingService bookingService;
    private final WaiterSupport support;
    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");

    @Transactional(readOnly = true)
    public Map<String, List<TableMapResponse>> getTableMapWithOrders(Long waiterId) {
        support.checkWaiterAttendance(waiterId);

        Map<String, List<TableMapResponse>> byArea = new LinkedHashMap<>();
        areaRepository.findAll().forEach(area -> {
            String name = area.getAreaName() == null ? area.getName() : area.getAreaName();
            byArea.putIfAbsent(name, new ArrayList<>());
        });
        for (CoffeeTable table : tableRepository.findByDeletedAtIsNull()) {
            var row = buildTableMapResponse(table);
            byArea.computeIfAbsent(row.getZone(), zone -> new ArrayList<>()).add(row);
        }
        return byArea;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getTableDetail(Integer tableId, Long waiterId) {
        support.checkWaiterAttendance(waiterId);

        CoffeeTable table = tableRepository.findById(tableId).filter(CoffeeTable::isActive)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy bàn ID: " + tableId));

        TableMapResponse tableData = buildTableMapResponse(table);

        List<TableMapResponse.OrderItemResponse> allItems = tableData.getItems() != null
                ? tableData.getItems()
                : new ArrayList<>();

        long inCartCount = allItems.stream().filter(i -> OrderItemStatus.IN_CART.name().equals(i.getStatus())).count();
        long pendingCount = allItems.stream().filter(i -> OrderItemStatus.PENDING.name().equals(i.getStatus())
                || OrderItemStatus.AWAITING_CONFIRMATION.name().equals(i.getStatus())).count();
        long preparingCount = allItems.stream().filter(i -> OrderItemStatus.PREPARING.name().equals(i.getStatus())).count();
        long completedCount = allItems.stream().filter(i -> OrderItemStatus.COMPLETED.name().equals(i.getStatus())).count();
        long servedCount = allItems.stream().filter(i -> OrderItemStatus.SERVED.name().equals(i.getStatus())).count();
        long cancelledCount = allItems.stream().filter(i -> OrderItemStatus.CANCELLED.name().equals(i.getStatus())).count();

        Map<String, Object> response = new HashMap<>();
        response.put("tableId", tableData.getId());
        response.put("tableName", tableData.getTableName());
        response.put("areaName", tableData.getAreaName());
        response.put("tableStatus", tableData.getStatus());
        response.put("sessionStartTime", tableData.getSessionStartTime());
        response.put("waiterId", tableData.getWaiterId());
        response.put("waiterName", tableData.getWaiterName());
        response.put("bookingInfo", tableData.getBookingInfo());

        response.put("customerId", tableData.getCustomerId());
        response.put("customerName", tableData.getCustomerName());
        response.put("customerPhone", tableData.getCustomerPhone());
        response.put("customerEmail", tableData.getCustomerEmail());
        response.put("voucherCode", tableData.getVoucherCode());

        response.put("bills", tableData.getBills());
        response.put("totalBillsCount", tableData.getTotalBillsCount());
        response.put("unpaidBillsCount", tableData.getUnpaidBillsCount());
        response.put("unservedItemsCount", tableData.getUnservedItemsCount());
        response.put("canRelease", tableData.getCanRelease());
        response.put("releaseBlockReason", tableData.getReleaseBlockReason());

        response.put("sessionTotalAmount", tableData.getSessionTotalAmount());
        response.put("paidAmount", tableData.getPaidAmount());
        response.put("unpaidAmount", tableData.getUnpaidAmount());

        response.put("orderId", tableData.getActiveOrderId());
        response.put("paymentStatus", tableData.getPaymentStatus());
        response.put("totalAmount", tableData.getTotalAmount());
        response.put("items", allItems);
        response.put("summary", Map.of(
                "totalItems", allItems.size(),
                "inCart", inCartCount,
                "pending", pendingCount,
                "preparing", preparingCount,
                "completed", completedCount,
                "served", servedCount,
                "cancelled", cancelledCount
        ));

        return response;
    }

    @Transactional
    public String releaseTable(Integer tableId, Long waiterId) {
        support.checkWaiterAttendance(waiterId);

        CoffeeTable table = tableRepository.findById(tableId).filter(CoffeeTable::isActive)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy bàn ID: " + tableId));

        entityManager.refresh(table, LockModeType.PESSIMISTIC_WRITE);
        TableMapResponse snapshot = buildTableMapResponse(table);

        if (Boolean.FALSE.equals(snapshot.getCanRelease())) {
            throw new RuntimeException(
                    snapshot.getReleaseBlockReason() != null
                            ? snapshot.getReleaseBlockReason()
                            : "Không thể giải phóng bàn! Bàn vẫn còn hóa đơn chưa thanh toán hoặc món chưa phục vụ xong."
            );
        }

        Optional<OrderTable> activeTableOrderOpt = orderTableRepository.findFirstByTableIdOrderByIdDesc(tableId);
        if (activeTableOrderOpt.isPresent()) {
            OrderTable order = activeTableOrderOpt.get();
            List<OrderTableItem> allItems = orderTableItemRepository.findByOrderTable_Id(order.getId());
            if (!allItems.isEmpty()) {
                orderTableItemRepository.deleteAllInBatch(allItems);
            }
            orderTableRepository.delete(order);
        }
        tableCalls.clearTableRequest(tableId);
        bookingSupport.notifyCustomerTableChange(table.getActiveBookingId());

        // Nếu bàn này đang trong khung 15 phút trước giờ khách đặt bàn tiếp theo -> khóa thẳng sang RESERVED
        LocalDateTime now = LocalDateTime.now();
        List<Booking> nextBookings = bookingRepository.findActiveBookingsForTable(
                tableId, now.minusMinutes(30), now.plusMinutes(15)
        );
        if (!nextBookings.isEmpty()) {
            table.setStatus(TableStatus.RESERVED);
            table.setSessionStartTime(null);
            tableRepository.save(table);

            Booking nextB = nextBookings.get(0);
            nextB.setIsLocked(true);
            bookingRepository.save(nextB);

            bookingService.broadcastTableReserved(table, nextB);
            return "Đã dọn bàn thành công! Bàn tự động chuyển sang ĐÃ ĐẶT cho khách "
                    + nextB.getCustomerName() + " hẹn lúc " + nextB.getBookingTime().format(HH_MM) + ".";
        }

        table.setStatus(TableStatus.EMPTY);
        table.setSessionStartTime(null);
        tableRepository.save(table);

        try {
            orderSocket.convertAndSend("/topic/waiters", Map.of(
                    "type", "TABLE_RELEASED",
                    "tableId", table.getId(),
                    "tableName", table.getTableName(),
                    "message", "🧹 Bàn " + table.getTableName() + " đã được dọn dẹp và sẵn sàng đón khách mới!"
            ));

            orderSocket.convertAndSend("/topic/cashiers", Map.of(
                    "type", "TABLE_RELEASED",
                    "tableId", table.getId(),
                    "tableName", table.getTableName(),
                    "message", "🧹 Bàn " + table.getTableName() + " đã trống."
            ));

            orderSocket.convertAndSend("/topic/table/" + table.getId(), Map.of(
                    "type", "TABLE_RELEASED",
                    "message", "👋 Cảm ơn quý khách. Hẹn gặp lại!"
            ));
        } catch (Exception e) {
            log.warn("Lỗi gửi WebSocket release table: {}", e.getMessage());
        }

        return "Đã dọn dẹp và giải phóng bàn thành công!";
    }

    @Transactional
    public String transferTable(Integer fromTableId, Integer toTableId, Long waiterId) {
        User waiter = support.checkWaiterAttendance(waiterId);

        if (fromTableId == null || toTableId == null || Objects.equals(fromTableId, toTableId)) {
            throw new RuntimeException("Vui lòng chọn bàn trống khác với bàn hiện tại!");
        }

        // Khóa theo thứ tự ID để hai thao tác đổi bàn cùng lúc dùng chung thứ tự khóa.
        boolean sourceFirst = fromTableId < toTableId;
        CoffeeTable first = entityManager.find(CoffeeTable.class, sourceFirst ? fromTableId : toTableId, LockModeType.PESSIMISTIC_WRITE);
        CoffeeTable second = entityManager.find(CoffeeTable.class, sourceFirst ? toTableId : fromTableId, LockModeType.PESSIMISTIC_WRITE);
        CoffeeTable fromTable = Optional.ofNullable(sourceFirst ? first : second).filter(CoffeeTable::isActive)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy bàn nguồn ID: " + fromTableId));
        CoffeeTable toTable = Optional.ofNullable(sourceFirst ? second : first).filter(CoffeeTable::isActive)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy bàn đích ID: " + toTableId));

        if (fromTable.getStatus() == TableStatus.EMPTY || fromTable.getStatus() == TableStatus.RESERVED) {
            throw new RuntimeException("Bàn " + fromTable.getTableName() + " hiện chưa có khách ngồi để chuyển!");
        }
        if (fromTable.getStatus() == TableStatus.PAYMENT_REQUESTED) {
            throw new RuntimeException("Bàn " + fromTable.getTableName() + " đang chờ thu ngân thanh toán, không thể đổi bàn lúc này!");
        }
        if (toTable.getStatus() != TableStatus.EMPTY) {
            throw new RuntimeException("Bàn " + toTable.getTableName() + " hiện không trống, vui lòng chọn bàn trống khác!");
        }
        LocalDateTime now = LocalDateTime.now();
        var availability = bookingSupport.getTableOrderAvailability(toTableId, now);
        if (!Boolean.TRUE.equals(availability.getIsAvailable())) {
            throw new IllegalStateException(availability.getMessage());
        }

        // 1. Lấy danh sách hóa đơn trong phiên trước khi reset fromTable
        List<OrderDetail> sessionDetails = support.fetchSessionOrderDetails(fromTable);

        // 2. Chuyển đơn đang gọi tại bàn (order_table) sang bàn mới
        orderTableRepository.findFirstByTableIdOrderByIdDesc(fromTableId).ifPresent(orderTable -> {
            orderTable.setTable(toTable);
            if (orderTable.getServer() == null) {
                orderTable.setServer(waiter);
            }
            orderTableRepository.save(orderTable);
        });

        // 3. Chuyển các hóa đơn trong phiên (order_detail) sang bàn mới
        for (OrderDetail od : sessionDetails) {
            od.setTable(toTable);
            if (od.getWaiter() == null) {
                od.setWaiter(waiter);
            }
            orderDetailRepository.save(od);
        }

        // Chỉ chuyển lịch đã nhận bàn thuộc phiên khách đang ngồi.
        List<Booking> linkedBookings = bookingRepository
                .findByTableIdAndStatusInAndBookingTimeBetweenOrderByBookingTimeAsc(
                        fromTableId,
                        List.of(BookingStatus.COMPLETED),
                        now.minusHours(4),
                        now.plusHours(2)
                );
        for (Booking b : linkedBookings) {
            if (b.getOrderDetail() == null || sessionDetails.stream().noneMatch(order ->
                    Objects.equals(order.getId(), b.getOrderDetail().getId()))) continue;
            b.setTable(toTable);
            bookingRepository.save(b);
        }

        // 5. Cập nhật trạng thái & giữ nguyên mốc sessionStartTime sang bàn mới
        LocalDateTime preservedStart = fromTable.getSessionStartTime() != null
                ? fromTable.getSessionStartTime() : now.minusSeconds(1);

        toTable.setStatus(TableStatus.OCCUPIED);
        toTable.setSessionStartTime(preservedStart);
        toTable.setActiveBookingId(fromTable.getActiveBookingId());
        tableRepository.save(toTable);
        bookingSupport.notifyCustomerTableChange(toTable.getActiveBookingId());
        tableCalls.clearTableRequest(fromTableId);

        // Kiểm tra bàn cũ có lịch đặt sắp tới trong 15 phút không
        List<Booking> nextFromBookings = bookingRepository.findActiveBookingsForTable(
                fromTableId, now.minusMinutes(30), now.plusMinutes(30)
        );
        if (!nextFromBookings.isEmpty()) {
            fromTable.setStatus(TableStatus.RESERVED);
            fromTable.setSessionStartTime(null);
            tableRepository.save(fromTable);

            Booking nextB = nextFromBookings.get(0);
            nextB.setIsLocked(true);
            bookingRepository.save(nextB);
        } else {
            fromTable.setStatus(TableStatus.EMPTY);
            fromTable.setSessionStartTime(null);
            tableRepository.save(fromTable);
        }

        // 6. Bắn WebSocket đồng bộ cho Phục vụ, Thu ngân, Pha chế & QR tại 2 bàn
        Map<String, Object> transferPayload = Map.of(
                "type", "TABLE_TRANSFERRED",
                "fromTableId", fromTable.getId(),
                "fromTableName", fromTable.getTableName(),
                "toTableId", toTable.getId(),
                "toTableName", toTable.getTableName(),
                "message", "🔀 Khách đã chuyển từ " + fromTable.getTableName() + " sang " + toTable.getTableName() + "."
        );

        try {
            orderSocket.convertAndSend("/topic/waiters", transferPayload);
            orderSocket.convertAndSend("/topic/cashiers", transferPayload);
            orderSocket.convertAndSend("/topic/bartender", transferPayload);
            orderSocket.convertAndSend("/topic/table/" + fromTable.getId(), transferPayload);
            orderSocket.convertAndSend("/topic/table/" + toTable.getId(), transferPayload);
        } catch (Exception e) {
            log.warn("Lỗi gửi WebSocket đổi bàn: {}", e.getMessage());
        }

        return "Đã chuyển toàn bộ đơn hàng từ " + fromTable.getTableName() + " sang " + toTable.getTableName() + " thành công!";
    }

    private TableMapResponse buildTableMapResponse(CoffeeTable table) {
        String areaName = (table.getArea() != null)
                ? (table.getArea().getAreaName() != null ? table.getArea().getAreaName() : table.getArea().getName())
                : "Khu vực chung";
        TableStatus tableStatus = table.getStatus() != null ? table.getStatus() : TableStatus.EMPTY;
        String statusName = tableStatus.name();

        TableMapResponse tableRes = TableMapResponse.builder()
                .id(table.getId())
                .name(table.getTableName())
                .tableName(table.getTableName())
                .zone(areaName)
                .areaName(areaName)
                .status(statusName)
                .sessionStartTime(table.getSessionStartTime())
                .build();

        LocalDateTime now = LocalDateTime.now();
        List<Booking> activeBookings = bookingRepository.findActiveBookingsForTable(
                table.getId(), now.minusMinutes(30), now.plusMinutes(60)
        );
        if (!activeBookings.isEmpty()) {
            tableRes.setBookingInfo(bookingService.buildBookingSummary(activeBookings.get(0)));
        }

        if (tableStatus == TableStatus.EMPTY || tableStatus == TableStatus.RESERVED) {
            tableRes.setActiveOrderId(null);
            tableRes.setTotalAmount(BigDecimal.ZERO);
            tableRes.setSessionTotalAmount(BigDecimal.ZERO);
            tableRes.setPaidAmount(BigDecimal.ZERO);
            tableRes.setUnpaidAmount(BigDecimal.ZERO);
            tableRes.setPaymentStatus(tableRes.getBookingInfo() != null ? tableRes.getBookingInfo().getPaymentStatus() : null);
            tableRes.setTotalBillsCount(0);
            tableRes.setUnpaidBillsCount(0);
            tableRes.setUnservedItemsCount(0);
            tableRes.setCanRelease(tableStatus == TableStatus.EMPTY);
            tableRes.setReleaseBlockReason(tableStatus == TableStatus.RESERVED ? "Bàn đang giữ chỗ cho khách đặt trước." : null);
            tableRes.setBills(new ArrayList<>());
            tableRes.setItems(tableRes.getBookingInfo() != null && tableRes.getBookingInfo().getPreOrderItems() != null
                    ? tableRes.getBookingInfo().getPreOrderItems()
                    : new ArrayList<>());

            if (tableRes.getBookingInfo() != null) {
                tableRes.setCustomerId(tableRes.getBookingInfo().getCustomerId());
                tableRes.setCustomerName(tableRes.getBookingInfo().getCustomerName());
                tableRes.setCustomerPhone(tableRes.getBookingInfo().getCustomerPhone());
            }
            return tableRes;
        }

        List<TableMapResponse.TableBillResponse> sessionBills = new ArrayList<>();
        List<TableMapResponse.OrderItemResponse> flattenedItems = new ArrayList<>();

        int unpaidBillsCount = 0;
        int paidBillsCount = 0;
        int unservedItemsCount = 0;
        BigDecimal paidAmount = BigDecimal.ZERO;
        BigDecimal unpaidAmount = BigDecimal.ZERO;
        Integer primaryActiveOrderId = null;

        User sessionCustomer = null;
        User sessionWaiter = null;
        String activeVoucherCode = null;

        // 1. Lấy đơn đang gọi tại bàn (bảng order_table - luôn là UNPAID)
        Optional<OrderTable> activeTableOrderOpt = orderTableRepository.findFirstByTableIdOrderByIdDesc(table.getId());
        if (activeTableOrderOpt.isPresent()) {
            OrderTable order = activeTableOrderOpt.get();
            if (order.getCustomer() != null) {
                sessionCustomer = order.getCustomer();
            }
            if (order.getServer() != null) {
                sessionWaiter = order.getServer();
            }
            if (order.getVoucher() != null) {
                activeVoucherCode = order.getVoucher().getCode();
            }

            List<OrderTableItem> tableItems = orderTableItemRepository.findByOrderTable_Id(order.getId());
            List<Integer> tItemIds = tableItems.stream().map(OrderTableItem::getId).collect(Collectors.toList());
            Map<Integer, List<OrderTableItemTopping>> tToppingMap = tItemIds.isEmpty()
                    ? Collections.emptyMap()
                    : orderTableItemToppingRepository.findByOrderTableItem_IdIn(tItemIds)
                            .stream()
                            .collect(Collectors.groupingBy(t -> t.getOrderTableItem().getId()));

            Map<String, BigDecimal> totals = support.calculateTotals(order, tableItems);
            BigDecimal original = totals.get("original");
            BigDecimal finalAmt = totals.get("final");
            BigDecimal discount = original.subtract(finalAmt).max(BigDecimal.ZERO);

            List<TableMapResponse.OrderItemResponse> billItemDtos = new ArrayList<>();
            int billUnservedCount = 0;
            boolean hasValidBillItems = false;

            for (OrderTableItem item : tableItems) {
                OrderItemStatus st = item.getStatus() != null ? item.getStatus() : OrderItemStatus.PENDING;
                boolean isCombo = item.getCombo() != null;
                String prodName = support.resolveItemDisplayName(item.getProduct(), item.getCombo());

                if (st != OrderItemStatus.CANCELLED && st != OrderItemStatus.IN_CART) {
                    hasValidBillItems = true;
                }
                if (support.isUnservedStatus(st)) {
                    billUnservedCount++;
                    unservedItemsCount++;
                }

                List<TableMapResponse.ToppingItemResponse> topDtos = tToppingMap
                        .getOrDefault(item.getId(), Collections.emptyList())
                        .stream()
                        .map(t -> TableMapResponse.ToppingItemResponse.builder()
                                .toppingId(t.getTopping() != null ? t.getTopping().getId() : null)
                                .toppingName(t.getToppingName())
                                .price(t.getPrice())
                                .quantity(t.getQuantity())
                                .build())
                        .collect(Collectors.toList());

                TableMapResponse.OrderItemResponse dto = TableMapResponse.OrderItemResponse.builder()
                        .itemId(item.getId())
                        .orderId(order.getId())
                        .source("ORDER_TABLE")
                        .billPaymentStatus(PaymentStatus.UNPAID.name())
                        .productId(item.getProduct() != null ? item.getProduct().getId() : null)
                        .comboId(isCombo ? item.getCombo().getId() : null)
                        .isCombo(isCombo)
                        .productName(prodName)
                        .quantity(item.getQuantity() != null ? item.getQuantity() : 1)
                        .price(item.getCurrentPrice() != null ? item.getCurrentPrice() : BigDecimal.ZERO)
                        .sizeName(support.resolveItemSizeName(item.getSizeName(), item.getCombo()))
                        .note(support.stripComboDoneTag(item.getNote()))
                        .status(st.name())
                        .toppings(topDtos)
                        .build();

                billItemDtos.add(dto);
                flattenedItems.add(dto);
            }

            if (hasValidBillItems) {
                unpaidBillsCount++;
                unpaidAmount = unpaidAmount.add(finalAmt);
                primaryActiveOrderId = order.getId();
            }

            if (!billItemDtos.isEmpty()) {
                sessionBills.add(TableMapResponse.TableBillResponse.builder()
                        .orderId(order.getId())
                        .source("ORDER_TABLE")
                        .orderType(order.getOrderType() != null ? order.getOrderType().name() : OrderType.DINE_IN.name())
                        .waiterId(order.getServer() != null ? order.getServer().getId() : null)
                        .waiterName(support.resolveStaffName(order.getServer()))
                        .paymentStatus(PaymentStatus.UNPAID.name())
                        .paymentMethod(null)
                        .originalTotalAmount(original)
                        .discountAmount(discount)
                        .totalAmount(finalAmt)
                        .startTime(order.getStartTime())
                        .paymentTime(null)
                        .unservedCount(billUnservedCount)
                        .items(billItemDtos)
                        .build());
            }
        }

        // 2. Lấy toàn bộ hóa đơn trong phiên (bảng order_detail)
        List<OrderDetail> detailBills = support.fetchSessionOrderDetails(table);
        for (OrderDetail order : detailBills) {
            if (sessionCustomer == null && order.getCustomer() != null) {
                sessionCustomer = order.getCustomer();
            }
            if (sessionWaiter == null && order.getWaiter() != null) {
                sessionWaiter = order.getWaiter();
            }
            if (activeVoucherCode == null && order.getVoucher() != null) {
                activeVoucherCode = order.getVoucher().getCode();
            }

            PaymentStatus pStatus = order.getPaymentStatus() != null ? order.getPaymentStatus() : PaymentStatus.UNPAID;
            boolean isPaid = PaymentStatus.isFullyPaid(pStatus);

            BigDecimal original = order.getTotalAmount() != null ? order.getTotalAmount() : BigDecimal.ZERO;
            BigDecimal finalAmt = order.getFinalAmount() != null ? order.getFinalAmount() : original;
            BigDecimal discount = original.subtract(finalAmt).max(BigDecimal.ZERO);

            List<OrderDetailItem> dItems = order.getItems() != null
                    ? order.getItems()
                    : orderDetailItemRepository.findByOrderDetail_Id(order.getId());

            List<Integer> dItemIds = dItems.stream().map(OrderDetailItem::getId).collect(Collectors.toList());
            Map<Integer, List<OrderDetailItemTopping>> dToppingMap = dItemIds.isEmpty()
                    ? Collections.emptyMap()
                    : orderDetailItemToppingRepository.findByOrderDetailItem_IdIn(dItemIds)
                            .stream()
                            .collect(Collectors.groupingBy(t -> t.getOrderDetailItem().getId()));

            List<TableMapResponse.OrderItemResponse> billItemDtos = new ArrayList<>();
            int billUnservedCount = 0;
            boolean hasValidBillItems = false;

            for (OrderDetailItem item : dItems) {
                OrderItemStatus st = item.getStatus() != null ? item.getStatus() : OrderItemStatus.PENDING;
                boolean isCombo = item.getCombo() != null;
                String prodName = support.resolveItemDisplayName(item.getProduct(), item.getCombo());

                if (st != OrderItemStatus.CANCELLED && st != OrderItemStatus.IN_CART) {
                    hasValidBillItems = true;
                }
                if (support.isUnservedStatus(st)) {
                    billUnservedCount++;
                    unservedItemsCount++;
                }

                List<TableMapResponse.ToppingItemResponse> topDtos = dToppingMap
                        .getOrDefault(item.getId(), Collections.emptyList())
                        .stream()
                        .map(t -> TableMapResponse.ToppingItemResponse.builder()
                                .toppingId(t.getTopping() != null ? t.getTopping().getId() : null)
                                .toppingName(t.getToppingName())
                                .price(t.getPrice())
                                .quantity(t.getQuantity())
                                .build())
                        .collect(Collectors.toList());

                TableMapResponse.OrderItemResponse dto = TableMapResponse.OrderItemResponse.builder()
                        .itemId(item.getId())
                        .orderId(order.getId())
                        .source("ORDER_DETAIL")
                        .billPaymentStatus(pStatus.name())
                        .productId(item.getProduct() != null ? item.getProduct().getId() : null)
                        .comboId(isCombo ? item.getCombo().getId() : null)
                        .isCombo(isCombo)
                        .productName(prodName)
                        .quantity(item.getQuantity() != null ? item.getQuantity() : 1)
                        .price(item.getPrice() != null ? item.getPrice() : BigDecimal.ZERO)
                        .sizeName(support.resolveItemSizeName(item.getSizeName(), item.getCombo()))
                        .note(support.stripComboDoneTag(item.getNote()))
                        .status(st.name())
                        .toppings(topDtos)
                        .build();

                billItemDtos.add(dto);
                flattenedItems.add(dto);
            }

            if (isPaid) {
                paidBillsCount++;
                paidAmount = paidAmount.add(finalAmt);
            } else if (hasValidBillItems) {
                unpaidBillsCount++;
                unpaidAmount = unpaidAmount.add(finalAmt);
                if (primaryActiveOrderId == null) {
                    primaryActiveOrderId = order.getId();
                }
            }

            sessionBills.add(TableMapResponse.TableBillResponse.builder()
                    .orderId(order.getId())
                    .source("ORDER_DETAIL")
                    .orderType(order.getOrderType() != null ? order.getOrderType().name() : OrderType.DINE_IN.name())
                    .waiterId(order.getWaiter() != null ? order.getWaiter().getId() : null)
                    .waiterName(support.resolveStaffName(order.getWaiter()))
                    .paymentStatus(pStatus.name())
                    .paymentMethod(order.getPaymentMethod() != null ? order.getPaymentMethod().name() : null)
                    .cashRequested(order.hasCashPaymentRequest())
                    .paypalPending(pStatus == PaymentStatus.UNPAID && order.getPaypalOrderId() != null)
                    .paypalOrderId(pStatus == PaymentStatus.UNPAID ? order.getPaypalOrderId() : null)
                    .originalTotalAmount(original)
                    .discountAmount(discount)
                    .totalAmount(finalAmt)
                    .startTime(order.getStartTime())
                    .paymentTime(order.getPaymentTime())
                    .unservedCount(billUnservedCount)
                    .items(billItemDtos)
                    .build());
        }

        if (primaryActiveOrderId == null && !sessionBills.isEmpty()) {
            primaryActiveOrderId = sessionBills.get(0).getOrderId();
        }

        BigDecimal sessionTotalAmount = paidAmount.add(unpaidAmount);

        String aggregatedPaymentStatus = null;
        if (!sessionBills.isEmpty()) {
            if (unpaidBillsCount > 0 && paidAmount.compareTo(BigDecimal.ZERO) > 0) {
                aggregatedPaymentStatus = PaymentStatus.PARTIALLY_PAID.name();
            } else if (unpaidBillsCount > 0) {
                aggregatedPaymentStatus = PaymentStatus.UNPAID.name();
            } else {
                aggregatedPaymentStatus = PaymentStatus.PAID.name();
            }
        }

        boolean canRelease = true;
        String releaseBlockReason = null;

        if (unpaidBillsCount > 0 && unservedItemsCount > 0) {
            canRelease = false;
            releaseBlockReason = "Không thể dọn bàn! Còn " + unpaidBillsCount
                    + " hóa đơn chưa thanh toán và " + unservedItemsCount + " món chưa phục vụ xong.";
        } else if (unpaidBillsCount > 0) {
            canRelease = false;
            releaseBlockReason = "Không thể dọn bàn! Bàn vẫn còn " + unpaidBillsCount + " hóa đơn chưa thanh toán.";
        } else if (unservedItemsCount > 0) {
            canRelease = false;
            releaseBlockReason = "Không thể dọn bàn! Hóa đơn đã thanh toán nhưng vẫn còn "
                    + unservedItemsCount + " món chưa giao cho khách.";
        }

        if (sessionWaiter != null) {
            tableRes.setWaiterId(sessionWaiter.getId());
            tableRes.setWaiterName(support.resolveStaffName(sessionWaiter));
        }

        if (sessionCustomer != null) {
            tableRes.setCustomerId(sessionCustomer.getId());
            tableRes.setCustomerName(sessionCustomer.getFullName() != null && !sessionCustomer.getFullName().isBlank()
                    ? sessionCustomer.getFullName()
                    : sessionCustomer.getEmail());
            tableRes.setCustomerPhone(sessionCustomer.getPhone());
            tableRes.setCustomerEmail(sessionCustomer.getEmail());
        }
        tableRes.setVoucherCode(activeVoucherCode);

        tableRes.setActiveOrderId(primaryActiveOrderId);
        tableRes.setTotalAmount(unpaidAmount.compareTo(BigDecimal.ZERO) > 0 ? unpaidAmount : sessionTotalAmount);
        tableRes.setSessionTotalAmount(sessionTotalAmount);
        tableRes.setPaidAmount(paidAmount);
        tableRes.setUnpaidAmount(unpaidAmount);
        tableRes.setPaymentStatus(aggregatedPaymentStatus);

        tableRes.setTotalBillsCount(paidBillsCount);
        tableRes.setUnpaidBillsCount(unpaidBillsCount);
        tableRes.setUnservedItemsCount(unservedItemsCount);
        tableRes.setCanRelease(canRelease);
        tableRes.setReleaseBlockReason(releaseBlockReason);

        tableRes.setBills(sessionBills);
        tableRes.setItems(flattenedItems);

        return tableRes;
    }
}
