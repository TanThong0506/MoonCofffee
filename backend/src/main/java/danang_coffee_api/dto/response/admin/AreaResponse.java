package danang_coffee_api.dto.response.admin;

import lombok.Data;

@Data
public class AreaResponse {
    private Integer id;
    private String name;
    private String description;
    // Thêm trường này
    private String imageUrl;
}
