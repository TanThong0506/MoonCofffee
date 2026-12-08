package danang_coffee_api.service.public_api;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;
import java.util.List;

@Service
@RequiredArgsConstructor
public class CloudinaryService {
    private static final long MAX_IMAGE_BYTES = 5L * 1024 * 1024;

    private final Cloudinary cloudinary;

    // Hàm Upload ảnh mặc định
    public String uploadImage(MultipartFile file) throws IOException {
        return uploadImage(file, "avatars");
    }

    public String uploadImage(MultipartFile file, String folderName) throws IOException {
        if (file == null || file.isEmpty() || file.getSize() > MAX_IMAGE_BYTES) {
            throw new IllegalArgumentException("Vui lòng chọn ảnh có dung lượng tối đa 5 MB.");
        }
        String contentType = file.getContentType();
        if (contentType != null && !contentType.isBlank() && !contentType.startsWith("image/")
                && !"application/octet-stream".equals(contentType)) {
            throw new IllegalArgumentException("Tệp đã chọn phải là ảnh.");
        }

        Map<?, ?> uploadResult = cloudinary.uploader().upload(file.getBytes(),
                ObjectUtils.asMap(
                        "folder", folderName,
                        "resource_type", "image",
                        "allowed_formats", List.of("jpg", "jpeg", "png", "webp", "gif", "avif", "heic", "heif")
                ));
        if (!(uploadResult.get("secure_url") instanceof String url) || !url.startsWith("https://")) {
            throw new IOException("Cloudinary chưa trả về URL ảnh hợp lệ.");
        }
        return url;
    }

    // Tùy chọn: Hàm xóa ảnh trên Cloudinary
    public void deleteImage(String publicId) throws IOException {
        cloudinary.uploader().destroy(publicId, ObjectUtils.emptyMap());
    }
}
