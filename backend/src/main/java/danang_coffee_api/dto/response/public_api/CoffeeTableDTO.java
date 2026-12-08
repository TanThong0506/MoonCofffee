package danang_coffee_api.dto.response.public_api;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CoffeeTableDTO {
    private Integer id;
    private String tableName;
    private Integer capacity;
    private String status;
    private Integer areaId;
    private String areaName;

    // Thông tin kiểm tra đặt bàn theo khung giờ khách chọn
    private Boolean canBook;
    private LocalDateTime availableFrom;
    private String unavailableReason;
}