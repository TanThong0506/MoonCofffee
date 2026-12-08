package danang_coffee_api.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Instant;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class ManagementActivityNotifications {
    public static final String DESTINATION = "/topic/management/activity";

    private final SimpMessagingTemplate messagingTemplate;

    public record Activity(UUID id, String type, Integer orderId, Integer tableId, String message, Instant createdAt) {
        static Activity create(String type, Integer orderId, Integer tableId, String message) {
            return new Activity(UUID.randomUUID(), type, orderId, tableId, message, Instant.now());
        }
    }

    public void publish(String type, Integer orderId, String message) {
        if (message == null || message.isBlank()) return;
        var activity = Activity.create(type, orderId, null, message);
        if (TransactionSynchronizationManager.isActualTransactionActive()
                && TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCommit() { send(activity); }
            });
        } else {
            send(activity);
        }
    }

    private void send(Activity activity) {
        try {
            messagingTemplate.convertAndSend(DESTINATION, activity);
        } catch (RuntimeException error) {
            log.warn("Không gửi được thông báo quản lý [{}]: {}", activity.type(), error.getMessage());
        }
    }
}
