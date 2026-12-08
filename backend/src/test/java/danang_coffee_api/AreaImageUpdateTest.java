package danang_coffee_api;

import danang_coffee_api.controller.admin.AreaController;
import danang_coffee_api.entity.Area;
import danang_coffee_api.repository.AreaRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.admin.AdminTableService;
import danang_coffee_api.service.admin.AreaService;
import danang_coffee_api.service.public_api.CloudinaryService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.io.IOException;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AreaImageUpdateTest {
    private final AreaRepository areas = mock(AreaRepository.class);
    private final CloudinaryService images = mock(CloudinaryService.class);
    private final AreaService service = new AreaService(areas, images,
            mock(UserRepository.class), mock(AuditLogService.class));
    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(
            new AreaController(service, mock(AdminTableService.class))).build();

    @BeforeEach
    void setUp() {
        Area area = new Area();
        area.setId(1);
        area.setName("Test area");
        area.setAreaCode("A1");
        area.setImageUrl("https://example.test/old.jpg");
        when(areas.findById(1)).thenReturn(Optional.of(area));
        when(areas.save(area)).thenReturn(area);
    }

    @Test
    void multipartUpdateClearsPhotoOnlyWhenRequested() throws Exception {
        mvc.perform(multipart(HttpMethod.PUT, "/api/v1/admin/areas/1").param("name", "Renamed"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.imageUrl").value("https://example.test/old.jpg"));
        mvc.perform(multipart(HttpMethod.PUT, "/api/v1/admin/areas/1").param("removeImage", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.imageUrl").isEmpty());
    }

    @Test
    void replacementTakesPrecedenceAndFailedUploadIsReported() throws Exception {
        MockMultipartFile image = new MockMultipartFile("image", "area.png", "image/png", new byte[] {1});
        when(images.uploadImage(any(), eq("areas"))).thenReturn("https://example.test/new.png")
                .thenThrow(new IOException("Upload failed"));
        mvc.perform(multipart(HttpMethod.PUT, "/api/v1/admin/areas/1").file(image).param("removeImage", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.imageUrl").value("https://example.test/new.png"));
        mvc.perform(multipart(HttpMethod.PUT, "/api/v1/admin/areas/1").file(image))
                .andExpect(status().isInternalServerError());
        verify(areas).save(any(Area.class));
    }
}
