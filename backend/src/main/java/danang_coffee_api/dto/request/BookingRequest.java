package danang_coffee_api.dto.request;

import com.fasterxml.jackson.annotation.JsonFormat;
import lombok.Data;
import java.time.LocalDateTime;

@Data
public class BookingRequest {
    private Integer tableId;
    private Integer preOrderId; // Gửi ID Hóa đơn nếu khách chọn món trước
    
    // 🟢 Hỗ trợ đọc cả dạng ISO (2026-11-02T14:30:00) lẫn dạng chuẩn (2026-11-02 14:30:00)
    @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss")
    private LocalDateTime bookingTime; 
    
    private Integer durationMinutes; // Thời gian dự kiến ngồi (mặc định 60 phút)
    private String note;
    private boolean isPaidAdvance; // Khách có thanh toán trước không
}