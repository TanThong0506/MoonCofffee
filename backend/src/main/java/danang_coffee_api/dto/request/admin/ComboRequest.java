package danang_coffee_api.dto.request.admin;

import com.fasterxml.jackson.annotation.JsonFormat;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class ComboRequest {
    private String name;
    private String description;
    private String imageUrl;
    private BigDecimal comboPrice;
    private Boolean allowVoucher; // true = cho phép áp mã giảm giá, false = không cho áp mã
    private Boolean isAvailable;
    private Boolean isVisible;

    @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm[:ss]")
    private LocalDateTime startDate;

    @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm[:ss]")
    private LocalDateTime endDate;

    private List<ComboItemRequest> items;
}