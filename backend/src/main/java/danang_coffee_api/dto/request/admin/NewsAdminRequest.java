package danang_coffee_api.dto.request.admin;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.List;

@Data
public class NewsAdminRequest {

    @NotBlank(message = "Tiêu đề bài viết không được để trống!")
    @Size(max = 255, message = "Tiêu đề tối đa 255 ký tự.")
    private String title;

    private String summary;

    @NotBlank(message = "Nội dung bài viết không được để trống!")
    private String content;

    // Danh sách các URL ảnh cũ muốn giữ lại khi update
    private List<String> imageUrls;
    private Boolean replaceImages;
    private List<Integer> imageFilePositions;

    private Boolean isPublished;
}
