package danang_coffee_api.dto.response.admin;

import danang_coffee_api.enums.TableStatus;
import lombok.Data;

@Data
public class CoffeeTableResponse {
    private Integer id;
    private String tableName;
    private Integer capacity;
    private Integer areaId;
    private String areaName;
    private TableStatus status;
}