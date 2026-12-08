package danang_coffee_api.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Slf4j
@Component
@RequiredArgsConstructor
public class OrderSocketNotifications {
    private final SimpMessagingTemplate messagingTemplate;

    public void publishTableActivity(String type, Integer orderId, Integer tableId, String message) {
        convertAndSend(ManagementActivityNotifications.DESTINATION,
                ManagementActivityNotifications.Activity.create(type, orderId, tableId, message));
    }

    public void convertAndSend(String destination, Object message) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            send(destination, message);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                send(destination, message);
            }
        });
    }

    private void send(String destination, Object message) {
        try {
            messagingTemplate.convertAndSend(destination, message);
        } catch (RuntimeException ex) {
            log.warn("Không gửi được thông báo đơn hàng tới {}", destination, ex);
        }
    }
}
