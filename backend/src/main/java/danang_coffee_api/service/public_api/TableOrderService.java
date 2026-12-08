package danang_coffee_api.service.public_api;

import danang_coffee_api.dto.request.customer.CartItemRequest;
import danang_coffee_api.dto.request.customer.PlaceOrderRequest;
import danang_coffee_api.dto.response.auth.UserProfileResponse;
import danang_coffee_api.dto.response.customer.TableVoucherOptionsResponse;
import danang_coffee_api.dto.response.customer.CustomerComboResponse;
import danang_coffee_api.dto.response.customer.CustomerOrderResponse;
import danang_coffee_api.enums.PaymentMethod;
import jakarta.servlet.http.HttpServletRequest;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class TableOrderService {

    private final PublicOrderSupport orderSupport;
    private final OrderPaymentService paymentService;
    private final DineInOrderService dineInOrderService;
    private final TakeawayOrderService takeawayOrderService;

    public record AvailableToppingItem(
            Integer id,
            String name,
            BigDecimal price,
            String imageUrl,
            Boolean isAvailable
    ) {}

    public Map<String, Object> getTableInfo(Integer tableId) {
        return dineInOrderService.getTableInfo(tableId);
    }

    public List<CustomerComboResponse> getActiveCombosForMenu() {
        return orderSupport.getActiveCombosForMenu();
    }

    public List<AvailableToppingItem> getAvailableToppingsByProduct(Integer productId) {
        return orderSupport.getAvailableToppingsByProduct(productId);
    }

    public CustomerOrderResponse placeOrderAtTable(String email, PlaceOrderRequest request, HttpServletRequest servletRequest) {
        return dineInOrderService.placeOrderAtTable(email, request, servletRequest);
    }

    public CustomerOrderResponse placeOrderAtTable(String email, PlaceOrderRequest request) {
        return dineInOrderService.placeOrderAtTable(email, request);
    }

    public void requireStoreNetwork(HttpServletRequest request) {
        dineInOrderService.requireStoreNetwork(request);
    }

    public TakeawayOrderService.Submission placeTakeawayOrder(String email, PlaceOrderRequest request, HttpServletRequest servletRequest) {
        return takeawayOrderService.placeTakeawayOrder(email, request, servletRequest);
    }

    public CustomerOrderResponse requestTakeawayCash(Integer orderId, String accessToken) {
        return paymentService.requestTakeawayCash(orderId, accessToken);
    }

    public CustomerOrderResponse appendTakeawayItems(Integer orderId, String token, PlaceOrderRequest request,
                                                     HttpServletRequest servletRequest) {
        return takeawayOrderService.appendCustomerItems(orderId, token, request, servletRequest);
    }

    public CustomerOrderResponse editTakeawayItem(Integer orderId, Integer itemId, String token, Integer quantity,
                                                  String note, HttpServletRequest servletRequest) {
        return takeawayOrderService.editCustomerItem(orderId, itemId, token, quantity, note, servletRequest);
    }

    public CustomerOrderResponse addToppingsToOrderItem(
            Integer orderItemId,
            List<CartItemRequest.CartItemToppingRequest> toppingRequests) {
        return dineInOrderService.addToppingsToOrderItem(orderItemId, toppingRequests);
    }

    public void cancelItemByCustomer(Integer orderItemId) {
        dineInOrderService.cancelItemByCustomer(orderItemId);
    }

    public Map<String, Object> requestPayment(Integer tableId, PaymentMethod paymentMethod, String email) throws Exception {
        return paymentService.requestPayment(tableId, paymentMethod, email);
    }

    public Map<String, Object> requestPayment(Integer tableId, PaymentMethod paymentMethod, String email, String returnUrl) throws Exception {
        return paymentService.requestPayment(tableId, paymentMethod, email, returnUrl);
    }

    public Map<String, Object> requestPayment(Integer tableId, PaymentMethod paymentMethod, String email, String returnUrl,
                                             Integer orderId, String source) throws Exception {
        return paymentService.requestPayment(tableId, paymentMethod, email, returnUrl, orderId, source);
    }

    public CustomerOrderResponse cancelPaymentRequest(Integer tableId, Integer orderId) {
        return paymentService.cancelPaymentRequest(tableId, orderId);
    }

    public void requestPrintReceipt(Integer tableId, Integer orderId, Boolean printAll) {
        dineInOrderService.requestPrintReceipt(tableId, orderId, printAll);
    }

    public void requestPrintReceipt(Integer tableId, Integer orderId) {
        dineInOrderService.requestPrintReceipt(tableId, orderId);
    }

    public List<CustomerOrderResponse> getSessionBillsOfTable(Integer tableId) {
        return dineInOrderService.getSessionBillsOfTable(tableId);
    }

    public CustomerOrderResponse getCurrentTableOrder(Integer tableId) {
        return dineInOrderService.getCurrentTableOrder(tableId);
    }

    public CustomerOrderResponse applyVoucherToTableOrder(Integer tableId, String voucherCode, String email) {
        return dineInOrderService.applyVoucherToTableOrder(tableId, voucherCode, email);
    }

    public List<UserProfileResponse> searchCustomers(String keyword) {
        return orderSupport.searchCustomers(keyword);
    }

    public TableVoucherOptionsResponse getValidVouchersForOrder(Integer tableId, String actorEmail) {
        return dineInOrderService.getValidVouchersForOrder(tableId, actorEmail);
    }

    public void callStaff(Integer tableId, String message) {
        dineInOrderService.callStaff(tableId, message);
    }

    public CustomerOrderResponse getOrderById(Integer orderId) {
        return orderSupport.getOrderById(orderId);
    }
}
