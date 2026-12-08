package danang_coffee_api.dto.request.admin;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class CashVoucherRequest {

    @NotBlank(message = "Loại phiếu không được để trống (RECEIPT/PAYMENT)!")
    private String voucherType;

    @NotBlank(message = "Lý do thu chi không được để trống!")
    private String title;

    @NotNull(message = "Số tiền không được để trống!")
    @DecimalMin(value = "0.0", inclusive = false, message = "Số tiền phải lớn hơn 0!")
    private BigDecimal amount;

    private String note;

    private String receiptImageUrl;

}
