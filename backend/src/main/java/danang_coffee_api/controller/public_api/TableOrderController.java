package danang_coffee_api.controller.public_api;

import danang_coffee_api.dto.request.customer.CartItemRequest;
import danang_coffee_api.dto.request.customer.PlaceOrderRequest;
import danang_coffee_api.dto.response.customer.CustomerOrderResponse;
import danang_coffee_api.enums.PaymentMethod;
import danang_coffee_api.service.public_api.TableOrderService;
import danang_coffee_api.service.public_api.OrderPaymentService;
import danang_coffee_api.service.public_api.TakeawayAccess;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/public/orders")
@RequiredArgsConstructor
@CrossOrigin(origins = "${app.cors.allowed-origins:*}")
@Tag(
    name = "Public - Khách hàng gọi món (Table Order API)",
    description = "Các API dành cho khách quét mã QR gọi món tại bàn, mang về, đặt Combo sale, chọn topping, áp mã Voucher (kể cả khách chưa đăng ký), gọi nhân viên, hủy món và thanh toán Cash/PayPal"
)
public class TableOrderController {

    private final TableOrderService tableOrderService;
    private final OrderPaymentService paymentService;

    // =========================================================================
    // 0. LẤY THÔNG TIN BÀN & KHU VỰC THEO TABLE_ID (KHI QUÉT QR)
    // =========================================================================
    @GetMapping("/table/{tableId}/info")
    @Operation(summary = "0. Lấy thông tin tên bàn & khu vực", description = "Dựa vào `tableId` trên URL mã QR để lấy tên bàn, tên khu vực...")
    @ApiResponses(value = {
        @ApiResponse(responseCode = "200", description = "Lấy thông tin bàn thành công", content = @Content(mediaType = "application/json")),
        @ApiResponse(responseCode = "400", description = "Không tìm thấy bàn", content = @Content(mediaType = "application/json"))
    })
    public ResponseEntity<?> getTableInfo(
            @Parameter(description = "ID bàn lấy từ mã QR", example = "1")
            @PathVariable Integer tableId) {

        Object tableInfo = tableOrderService.getTableInfo(tableId);
        return ResponseEntity.ok(Map.of(
            "status", "SUCCESS",
            "data", tableInfo != null ? tableInfo : Map.of()
        ));
    }

    // =========================================================================
    // 0A. LẤY DANH SÁCH COMBO SALE ĐANG MỞ BÁN CHO MENU
    // =========================================================================
    @GetMapping("/combos")
    @Operation(summary = "0A. Lấy danh sách Combo sale đang mở bán", description = "Trả về toàn bộ Combo đang mở bán và hiển thị trên menu kèm cờ cho phép áp dụng Voucher hay không.")
    public ResponseEntity<?> getActiveCombos() {
        return ResponseEntity.ok(Map.of(
            "status", "SUCCESS",
            "data", tableOrderService.getActiveCombosForMenu()
        ));
    }

    // =========================================================================
    // 0B. LẤY DANH SÁCH TOPPING CỦA 1 SẢN PHẨM
    // =========================================================================
    @GetMapping("/products/{productId}/toppings")
    @Operation(summary = "0B. Lấy danh sách topping hợp lệ của sản phẩm", description = "Trả về toàn bộ topping đang hiển thị và còn hàng được gắn cho sản phẩm.")
    public ResponseEntity<?> getToppingsByProduct(
            @Parameter(description = "ID sản phẩm cần lấy danh sách topping", example = "12")
            @PathVariable Integer productId) {
        return ResponseEntity.ok(Map.of(
            "status", "SUCCESS",
            "data", tableOrderService.getAvailableToppingsByProduct(productId)
        ));
    }

    // =========================================================================
    // 1. KHÁCH ĐẶT MÓN TẠI BÀN (DÙNG TABLE_ID - CÓ HỖ TRỢ TOPPING & COMBO)
    // =========================================================================
    @PostMapping("/table")
    @Operation(summary = "1. Đặt món tại bàn (kèm topping & Combo)", description = "Khách hàng quét QR hoặc nhân viên chọn món lẻ / Combo sale và gửi đơn tại bàn.")
    @ApiResponses(value = {
        @ApiResponse(responseCode = "200", description = "Đặt món tại bàn thành công", content = @Content(mediaType = "application/json")),
        @ApiResponse(responseCode = "400", description = "Topping/combo không hợp lệ hoặc bàn đang ngưng phục vụ", content = @Content(mediaType = "application/json")),
        @ApiResponse(responseCode = "403", description = "Thiết bị chưa ở trong mạng của quán")
    })
    public ResponseEntity<?> placeOrderAtTable(
            @RequestBody PlaceOrderRequest request,
            HttpServletRequest servletRequest,
            Principal principal) {

        String resolvedEmail = principal == null ? null : principal.getName();

        CustomerOrderResponse response = tableOrderService.placeOrderAtTable(resolvedEmail, request, servletRequest);
        return ResponseEntity.ok(Map.of(
            "status", "SUCCESS",
            "message", "Đặt món tại bàn thành công!",
            "data", response != null ? response : Map.of()
        ));
    }

    // =========================================================================
    // 2. ĐẶT MÓN MANG VỀ (TAKEAWAY - CÓ HỖ TRỢ TOPPING & COMBO)
    // =========================================================================
    @GetMapping("/store-access")
    @Operation(summary = "Kiểm tra thiết bị ở trong mạng của quán để gọi món tại bàn hoặc mang về")
    public ResponseEntity<Map<String, Boolean>> checkStoreAccess(HttpServletRequest request) {
        tableOrderService.requireStoreNetwork(request);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("allowed", true));
    }

    @PostMapping("/takeaway/{orderId}/request-cash")
    public CustomerOrderResponse requestTakeawayCash(@PathVariable Integer orderId,
            @RequestHeader(value = TakeawayAccess.HEADER, required = false) String accessToken) {
        return tableOrderService.requestTakeawayCash(orderId, accessToken);
    }

    @PostMapping("/takeaway/{orderId}/items")
    public CustomerOrderResponse appendTakeawayItems(@PathVariable Integer orderId,
            @RequestHeader(value = TakeawayAccess.HEADER, required = false) String token,
            @RequestBody PlaceOrderRequest request, HttpServletRequest servletRequest) {
        return tableOrderService.appendTakeawayItems(orderId, token, request, servletRequest);
    }

    @PatchMapping("/takeaway/{orderId}/items/{itemId}")
    public CustomerOrderResponse updateTakeawayItem(@PathVariable Integer orderId, @PathVariable Integer itemId,
            @RequestHeader(value = TakeawayAccess.HEADER, required = false) String token,
            @RequestBody TakeawayItemUpdate update, HttpServletRequest servletRequest) {
        if (update.quantity() == null) throw new IllegalArgumentException("Vui lòng nhập số lượng món.");
        return tableOrderService.editTakeawayItem(orderId, itemId, token, update.quantity(), update.note(), servletRequest);
    }

    @DeleteMapping("/takeaway/{orderId}/items/{itemId}")
    public CustomerOrderResponse removeTakeawayItem(@PathVariable Integer orderId, @PathVariable Integer itemId,
            @RequestHeader(value = TakeawayAccess.HEADER, required = false) String token, HttpServletRequest servletRequest) {
        return tableOrderService.editTakeawayItem(orderId, itemId, token, null, null, servletRequest);
    }

    public record TakeawayItemUpdate(Integer quantity, String note) {}

    @PostMapping("/takeaway")
    @Operation(summary = "Đặt món mang về tại quán để nhân viên xác nhận")
    @ApiResponses(value = {
        @ApiResponse(responseCode = "200", description = "Đặt món mang về thành công", content = @Content(mediaType = "application/json")),
        @ApiResponse(responseCode = "400", description = "Sản phẩm/topping/combo không tồn tại hoặc dữ liệu không hợp lệ", content = @Content(mediaType = "application/json")),
        @ApiResponse(responseCode = "403", description = "Thiết bị chưa ở trong mạng của quán")
    })
    public ResponseEntity<?> placeTakeawayOrder(
            @RequestBody PlaceOrderRequest request,
            Principal principal, HttpServletRequest servletRequest) {
        var submission = tableOrderService.placeTakeawayOrder(principal == null ? null : principal.getName(), request, servletRequest);
        return ResponseEntity.ok(Map.of(
            "status", "SUCCESS",
            "message", "Đơn mang về đang chờ nhân viên xác nhận.",
            "accessToken", submission.accessToken(),
            "data", submission.order()
        ));
    }

    // =========================================================================
    // 2B. THÊM TOPPING VÀO SẢN PHẨM ĐÃ GỌI TRONG ĐƠN (KHI ĐANG PENDING)
    // =========================================================================
    @PostMapping("/items/{itemId}/toppings")
    @Operation(
        summary = "2B. Thêm topping vào sản phẩm đã gọi (chỉ khi đang PENDING)",
        description = "Thêm một hoặc nhiều topping vào ly đã đặt trước đó nếu Pha chế chưa nhận làm."
    )
    public ResponseEntity<?> addToppingsToOrderItem(
            @Parameter(description = "ID chi tiết món (`items[].id` trong CustomerOrderResponse)", example = "405")
            @PathVariable Integer itemId,
            @RequestBody List<CartItemRequest.CartItemToppingRequest> toppings,
            HttpServletRequest request) {

        tableOrderService.requireStoreNetwork(request);
        CustomerOrderResponse response = tableOrderService.addToppingsToOrderItem(itemId, toppings);
        return ResponseEntity.ok(Map.of(
            "status", "SUCCESS",
            "message", "Đã thêm topping vào món thành công!",
            "data", response != null ? response : Map.of()
        ));
    }

    // =========================================================================
    // 3. KHÁCH HỦY MÓN / XÓA MÓN KHI ĐANG PENDING
    // =========================================================================
    @DeleteMapping("/items/{itemId}")
    @Operation(summary = "3. Khách hủy món lẻ / Combo (chỉ khi đang PENDING)", description = "Khách hàng bấm xóa món ra khỏi đơn khi món chưa được Pha chế nhận làm...")
    @ApiResponses(value = {
        @ApiResponse(responseCode = "200", description = "Hủy món thành công"),
        @ApiResponse(responseCode = "400", description = "Món đã chuyển sang PREPARING..."),
        @ApiResponse(responseCode = "404", description = "Không tìm thấy chi tiết món")
    })
    public ResponseEntity<?> cancelItemByCustomer(
            @Parameter(description = "ID chi tiết món (`items[].id` trong CustomerOrderResponse)", example = "405")
            @PathVariable Integer itemId, HttpServletRequest request) {

        tableOrderService.requireStoreNetwork(request);
        tableOrderService.cancelItemByCustomer(itemId);
        return ResponseEntity.ok(Map.of(
            "status", "SUCCESS",
            "message", "Đã hủy món khỏi đơn hàng thành công!"
        ));
    }

    // =========================================================================
    // 4. KHÁCH GỌI NHÂN VIÊN (CHỐNG SPAM 30 GIÂY / LẦN)
    // =========================================================================
    @PostMapping("/table/{tableId}/call-staff")
    @Operation(summary = "4. Gọi phục vụ (Chống spam 30 giây)", description = "Khách bấm chuông gọi phục vụ tại bàn...")
    @ApiResponses(value = {
        @ApiResponse(responseCode = "200", description = "Gửi thông báo thành công"),
        @ApiResponse(responseCode = "400", description = "Bấm gọi liên tục trong vòng 30 giây")
    })
    public ResponseEntity<?> callStaff(
            @Parameter(description = "ID bàn của khách", example = "1")
            @PathVariable Integer tableId,
            @Parameter(description = "Lời nhắn kèm theo (tùy chọn)", example = "Xin thêm khăn giấy và đá")
            @RequestParam(required = false) String message) {

        tableOrderService.callStaff(tableId, message);
        return ResponseEntity.ok(Map.of(
            "status", "SUCCESS",
            "message", "Đã gửi thông báo tới nhân viên Phục vụ!"
        ));
    }

    // =========================================================================
    // 5. KHÁCH YÊU CẦU THANH TOÁN (CASH HOẶC PAYPAL QR + LINK)
    // =========================================================================
    @PostMapping("/table/{tableId}/request-payment")
    @Operation(
        summary = "5. Yêu cầu thanh toán (CASH hoặc PAYPAL)",
        description = """
            Chốt đơn tại bàn sang hóa đơn lưu trữ (`order_detail`):
            - Nếu chọn `CASH`: Gửi thông báo WebSocket tới Thu ngân & Phục vụ để thu tiền mặt.
            - Nếu chọn `PAYPAL`: Trả về ảnh QR Code Base64 (`data.qrCodeBase64`) và đường dẫn thanh toán (`data.approveUrl`).
            """
    )
    @ApiResponses(value = {
        @ApiResponse(
            responseCode = "200",
            description = "Xử lý yêu cầu thanh toán thành công",
            content = @Content(
                mediaType = "application/json",
                examples = {
                    @ExampleObject(
                        name = "Trường hợp chọn PAYPAL",
                        value = """
                            {
                              "status": "SUCCESS",
                              "paymentMethod": "PAYPAL",
                              "orderId": 102,
                              "customerName": "Nguyễn Văn A",
                              "data": {
                                "orderId": 102,
                                "paypalOrderId": "5O190127TN364715T",
                                "vndAmount": 75000,
                                "usdAmount": 3.00,
                                "approveUrl": "https://www.sandbox.paypal.com/checkoutnow?token=5O190127TN364715T",
                                "qrCodeBase64": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA..."
                              }
                            }
                            """
                    ),
                    @ExampleObject(
                        name = "Trường hợp chọn CASH",
                        value = """
                            {
                              "status": "SUCCESS",
                              "paymentMethod": "CASH",
                              "orderId": 102,
                              "customerName": "Khách vãng lai (KVL-104D)",
                              "message": "Đã gửi yêu cầu thanh toán tiền mặt. Vui lòng đợi nhân viên."
                            }
                            """
                    )
                }
            )
        ),
        @ApiResponse(responseCode = "400", description = "Bàn chưa có đơn hàng hoặc lỗi kết nối PayPal")
    })
   public ResponseEntity<?> requestPayment(
            @Parameter(description = "ID bàn của khách", example = "1")
            @PathVariable Integer tableId,
            @Parameter(description = "Hình thức thanh toán khách chọn (CASH hoặc PAYPAL)", example = "PAYPAL")
            @RequestParam(required = false, defaultValue = "CASH") PaymentMethod paymentMethod,
            @Parameter(description = "Email khách hàng (tùy chọn)", example = "khachhang@gmail.com")
            @RequestParam(required = false) String email,
            @RequestParam(required = false) String returnUrl,
            @RequestParam(required = false) Integer orderId,
            @RequestParam(required = false) String source,
            Principal principal) throws Exception {

        String resolvedEmail = (principal != null && principal.getName() != null)
                ? principal.getName()
                : email;

        Map<String, Object> result = tableOrderService.requestPayment(tableId, paymentMethod, resolvedEmail, returnUrl, orderId, source);
        return ResponseEntity.ok(result);
    }

    // =========================================================================
    // 5B. HỦY YÊU CẦU THANH TOÁN / MỞ KHÓA GIỎ HÀNG SỬA MÓN
    // =========================================================================
    @PostMapping("/table/{tableId}/cancel-payment")
    @Operation(summary = "5B. Hủy yêu cầu thanh toán để quay lại sửa giỏ hàng")
    public ResponseEntity<?> cancelPaymentRequest(
            @PathVariable Integer tableId,
            @RequestParam(required = false) Integer orderId) {
        try {
            return ResponseEntity.ok(tableOrderService.cancelPaymentRequest(tableId, orderId));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of(
                    "status", "ERROR",
                    "message", e.getMessage()
            ));
        }
    }

    // =========================================================================
    // 5C. YÊU CẦU NHÂN VIÊN IN HÓA ĐƠN
    // =========================================================================
    @PostMapping("/table/{tableId}/print-receipt")
    @Operation(summary = "5C. Yêu cầu nhân viên in hóa đơn (in 1 bill hoặc gộp phiên)")
    public ResponseEntity<?> requestPrintReceipt(
            @PathVariable Integer tableId,
            @RequestParam(required = false) Integer orderId,
            @RequestParam(required = false, defaultValue = "false") Boolean printAll
    ) {
        tableOrderService.requestPrintReceipt(tableId, orderId, printAll);
        return ResponseEntity.ok(Map.of("message", "Đã gửi yêu cầu in hóa đơn tới nhân viên!"));
    }

    // =========================================================================
    // 5D. LẤY DANH SÁCH CÁC BILL CỦA BÀN TRONG PHIÊN NGỒI HIỆN TẠI
    // =========================================================================
    @GetMapping("/table/{tableId}/session-bills")
    @Operation(summary = "5D. Lấy danh sách các hóa đơn của bàn trong phiên ngồi hiện tại")
    public ResponseEntity<?> getSessionBillsOfTable(@PathVariable Integer tableId) {
        return ResponseEntity.ok(tableOrderService.getSessionBillsOfTable(tableId));
    }

    // =========================================================================
    // 6. LẤY HÓA ĐƠN & TRẠNG THÁI MÓN HIỆN TẠI CỦA BÀN
    // =========================================================================
    @GetMapping("/table/{tableId}/current")
    @Operation(summary = "6. Xem hóa đơn & trạng thái toàn bộ món hiện tại của bàn")
    @ApiResponses(value = {
        @ApiResponse(responseCode = "200", description = "Lấy thông tin hóa đơn hiện tại thành công")
    })
    public ResponseEntity<?> getCurrentTableOrder(
            @Parameter(description = "ID bàn cần xem hóa đơn", example = "1")
            @PathVariable Integer tableId) {

        CustomerOrderResponse response = tableOrderService.getCurrentTableOrder(tableId);
        return ResponseEntity.ok(Map.of(
            "status", "SUCCESS",
            "data", response != null ? response : Map.of()
        ));
    }
    // =========================================================================
    // 6B. LẤY CHI TIẾT & TRẠNG THÁI 1 ĐƠN HÀNG THEO ORDER_ID (DÙNG CHO MANG VỀ)
    // =========================================================================
    @GetMapping("/{orderId}")
    @Operation(summary = "6B. Xem chi tiết & trạng thái thanh toán của 1 đơn hàng theo orderId")
    @ApiResponses(value = {
        @ApiResponse(responseCode = "200", description = "Lấy thông tin đơn hàng thành công"),
        @ApiResponse(responseCode = "404", description = "Không tìm thấy đơn hàng")
    })
    public ResponseEntity<?> getOrderById(
            @Parameter(description = "ID đơn hàng cần kiểm tra", example = "102")
            @PathVariable Integer orderId,
            @RequestHeader(value = TakeawayAccess.HEADER, required = false) String accessToken) {

        paymentService.requireTakeawayOrderAccess(orderId, accessToken);
        CustomerOrderResponse response = tableOrderService.getOrderById(orderId);
        if (response == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of(
                "status", "ERROR",
                "message", "Không tìm thấy đơn hàng #" + orderId
            ));
        }
        return ResponseEntity.ok(Map.of(
            "status", "SUCCESS",
            "data", response
        ));
    }
    // =========================================================================
    // 7. KHÁCH TỰ ÁP MÃ VOUCHER VÀO HÓA ĐƠN CỦA BÀN (HỖ TRỢ KHÁCH CHƯA ĐK)
    // =========================================================================
    @PostMapping("/table/{tableId}/voucher")
    @Operation(summary = "7. Áp mã Voucher vào hóa đơn tại bàn", description = "Hỗ trợ cả khách chưa đăng ký (nếu voucher bật allowGuest) và tự động loại trừ các Combo không cho phép áp mã.")
    @ApiResponses(value = {
        @ApiResponse(responseCode = "200", description = "Áp mã giảm giá thành công"),
        @ApiResponse(responseCode = "400", description = "Mã không tồn tại, hết hạn hoặc không áp dụng cho khách vãng lai/Combo")
    })
    public ResponseEntity<?> applyVoucher(
            @Parameter(description = "ID bàn cần áp mã", example = "1")
            @PathVariable Integer tableId,
            @Parameter(description = "Mã Voucher khách nhập", example = "CHAOBAN10K")
            @RequestParam String voucherCode,
            Principal principal) {
        CustomerOrderResponse response = tableOrderService.applyVoucherToTableOrder(
                tableId, voucherCode, principal == null ? null : principal.getName());
        return ResponseEntity.ok(Map.of(
            "status", "SUCCESS",
            "message", "Áp dụng mã giảm giá thành công!",
            "data", response != null ? response : Map.of()
        ));
    }

    // =========================================================================
    // 8. TÌM KIẾM KHÁCH HÀNG THEO SĐT / EMAIL (DÙNG CHO NHÂN VIÊN GÁN KHÁCH)
    // =========================================================================
    @GetMapping("/customers/search")
    @Operation(summary = "8. Tìm kiếm khách hàng theo SĐT hoặc Email")
    public ResponseEntity<?> searchCustomers(@RequestParam String keyword) {
        return ResponseEntity.ok(Map.of(
            "status", "SUCCESS",
            "data", tableOrderService.searchCustomers(keyword)
        ));
    }

    // =========================================================================
    // 9. LẤY DANH SÁCH VOUCHER HỢP LỆ CHO HÓA ĐƠN HIỆN TẠI CỦA BÀN
    // =========================================================================
    @GetMapping("/table/{tableId}/available-vouchers")
    @Operation(summary = "9. Gợi ý các mã Voucher hợp lệ cho đơn tại bàn (bao gồm mã cho khách vãng lai)")
    public ResponseEntity<?> getAvailableVouchers(
            @PathVariable Integer tableId,
            Principal principal) {
        var options = tableOrderService.getValidVouchersForOrder(tableId, principal == null ? null : principal.getName());
        return ResponseEntity.ok(Map.of(
            "status", "SUCCESS",
            "data", options.vouchers(),
            "message", options.message()
        ));
    }

    
}
