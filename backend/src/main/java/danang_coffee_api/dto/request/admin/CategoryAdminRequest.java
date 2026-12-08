package danang_coffee_api.dto.request.admin;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class CategoryAdminRequest {

    @NotBlank(message = "Tên danh mục không được để trống!")
    private String name;

    private String description;

    private String imageUrl;
}