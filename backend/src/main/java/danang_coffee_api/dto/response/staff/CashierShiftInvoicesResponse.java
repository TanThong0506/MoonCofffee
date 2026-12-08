package danang_coffee_api.dto.response.staff;

import java.time.LocalDateTime;
import java.util.List;

public record CashierShiftInvoicesResponse(
        Integer scheduleId, String shiftName, LocalDateTime openedAt, LocalDateTime asOf, List<InvoiceResponse> invoices
) {}
