package danang_coffee_api.dto.request.admin;

import danang_coffee_api.enums.TableStatus;
import lombok.Data;

@Data
public class CoffeeTableRequest {
    private String tableName;
    private Integer capacity;
    private Integer areaId;
    private TableStatus status;
}