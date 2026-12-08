package danang_coffee_api.dto.response.customer;

import java.util.List;

public record TableVoucherOptionsResponse(List<AvailableVoucherResponse> vouchers, String message) {
}
