package danang_coffee_api.service;

import danang_coffee_api.dto.request.admin.NewsAdminRequest;
import danang_coffee_api.service.public_api.CloudinaryService;
import java.io.IOException;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class NewsImageSlotsTest {
    private final CloudinaryService cloudinary = mock(CloudinaryService.class);
    private final NewsWorkflowService service = new NewsWorkflowService(null, null, null, cloudinary, null);
    private final MockMultipartFile replacement =
            new MockMultipartFile("imageFiles", "news.png", "image/png", new byte[] { 1 });

    @Test
    void replacingTheMiddleImageKeepsTheCoverAndLastImageInPlace() throws IOException {
        NewsAdminRequest request = new NewsAdminRequest();
        request.setImageUrls(List.of("cover", "last"));
        request.setImageFilePositions(List.of(1));
        when(cloudinary.uploadImage(replacement, "news")).thenReturn("new-middle");

        List<String> images = ReflectionTestUtils.invokeMethod(service, "imageUrls",
                request, List.of("cover", "middle", "last"), List.of(replacement));

        assertThat(images).containsExactly("cover", "new-middle", "last");
    }

    @Test
    void explicitlyClearingAllSlotsDoesNotRestorePreviousImages() {
        NewsAdminRequest request = new NewsAdminRequest();
        request.setReplaceImages(true);

        List<String> images = ReflectionTestUtils.invokeMethod(service, "imageUrls",
                request, List.of("cover", "middle"), List.of());

        assertThat(images).isEmpty();
        verifyNoInteractions(cloudinary);
    }

    @Test
    void rejectsInvalidSlotsBeforeUploading() {
        NewsAdminRequest request = new NewsAdminRequest();
        request.setImageFilePositions(List.of(2));

        assertThatThrownBy(() -> ReflectionTestUtils.invokeMethod(service, "imageUrls",
                request, List.of(), List.of(replacement)))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Vị trí ảnh");
        verifyNoInteractions(cloudinary);
    }
}
