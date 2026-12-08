package danang_coffee_api.dto.request.admin;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;

public record NewsWorkflowRequest(
        @NotNull Action action,
        @Size(max = 1000) String note,
        LocalDateTime expectedUpdatedAt
) {
    public enum Action { PUBLISH, UNPUBLISH, APPROVE, REQUEST_CHANGES, CANCEL_REQUEST }
}
