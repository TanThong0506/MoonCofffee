package danang_coffee_api.controller.public_api;

import danang_coffee_api.entity.User;
import danang_coffee_api.service.public_api.PublicChatService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/public/chat")
@RequiredArgsConstructor
public class PublicChatController {
    private final PublicChatService chat;

    @PostMapping
    public ResponseEntity<PublicChatService.Reply> ask(@Valid @RequestBody Question request,
                                                       @AuthenticationPrincipal User customer) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(chat.answer(request.message(), request.previousQuestion(), customer));
    }

    public record Question(@NotBlank(message = "Vui lòng nhập câu hỏi.")
                           @Size(max = 500, message = "Câu hỏi tối đa 500 ký tự.") String message,
                           @Size(max = 1800, message = "Ngữ cảnh trò chuyện tối đa 1.800 ký tự.") String previousQuestion) {}
}
