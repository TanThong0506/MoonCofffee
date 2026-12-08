package danang_coffee_api.dto.response.public_api;

import lombok.Data;
import java.util.List;

@Data
public class AreaDTO {
    private Integer id;
    private String name;
    private String areaCode; // 🟢 FIX LỖI get/setAreaCode
    private String description;
    private String imageUrl;
    private List<CoffeeTableDTO> tables; // 🟢 FIX LỖI setTables(List<CoffeeTableDTO>)
}