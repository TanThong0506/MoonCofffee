package danang_coffee_api.service;

import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private final SimpMessagingTemplate messagingTemplate;

    public void notifyRole(String role, String message) {
        messagingTemplate.convertAndSend("/topic/" + role.toLowerCase(), message);
    }

    // --- HÀM MỚI: Bắn thông báo cho TOÀN BỘ nhân viên có liên quan ---
    public void notifyAllStaff(String message) {
        String[] staffRoles = {"barista", "waiter", "cashier", "manager", "admin", "owner"};
        for (String role : staffRoles) {
            messagingTemplate.convertAndSend("/topic/" + role, message);
        }
    }

    public void notifyCustomer(Long customerId, String message) {
        messagingTemplate.convertAndSend("/topic/customer/" + customerId, message);
    }

    public void notifyTable(Integer tableId, String message) {
        messagingTemplate.convertAndSend("/topic/table/" + tableId, message);
    }
}