package danang_coffee_api.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import danang_coffee_api.entity.AuditLog;
import lombok.Builder;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@Builder
public class AuditLogViewDTO {
    private Long id;
    private String action;
    private String targetTable;
    private String targetId;
    private String message;       // Câu hiển thị đã tự đổi theo góc nhìn người đăng nhập
    private String perspective;   // "ACTOR" (mình làm) hoặc "RECIPIENT" (mình được nhận)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private Long actorId;
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private Long recipientId;
    private LocalDateTime createdAt;

    public static AuditLogViewDTO fromEntity(AuditLog log, Long currentUserId) {
        boolean isActor = currentUserId != null && currentUserId.equals(log.getActorId());
        boolean isRecipient = currentUserId != null && currentUserId.equals(log.getRecipientId());

        String resolvedMessage;
        String perspective;

        if (isActor && log.getActorMessage() != null) {
            resolvedMessage = log.getActorMessage();
            perspective = "ACTOR";
        } else if (isRecipient && log.getRecipientMessage() != null) {
            resolvedMessage = log.getRecipientMessage();
            perspective = "RECIPIENT";
        } else {
            resolvedMessage = log.getDescription();
            perspective = "SYSTEM";
        }

        return AuditLogViewDTO.builder()
                .id(log.getId())
                .action(log.getAction())
                .targetTable(log.getTargetTable())
                .targetId(log.getTargetId())
                .message(resolvedMessage)
                .perspective(perspective)
                .actorId(currentUserId == null ? log.getActorId() : null)
                .recipientId(currentUserId == null ? log.getRecipientId() : null)
                .createdAt(log.getCreatedAt())
                .build();
    }
}
