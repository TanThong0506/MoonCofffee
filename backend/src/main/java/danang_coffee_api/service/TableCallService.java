package danang_coffee_api.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.enums.TableStatus;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Slf4j
@Service
@RequiredArgsConstructor
public class TableCallService {
    private static final String CALL_PREFIX = "table-call:";
    private static final Duration CALL_TTL = Duration.ofMinutes(30);
    private static final long COOLDOWN_SECONDS = 30;

    private final TemporaryStateStore temporaryState;
    private final ObjectMapper mapper;
    private final OrderSocketNotifications socket;

    @PersistenceContext
    private EntityManager entityManager;

    @Transactional
    public void request(Integer tableId, String note) {
        CoffeeTable table = lockTable(tableId);
        if (table.getStatus() == TableStatus.OUT_OF_SERVICE) {
            throw new IllegalStateException("Bàn này đang ngừng phục vụ.");
        }
        String key = CALL_PREFIX + tableId;
        String previous = temporaryState.get(key);
        LocalDateTime now = LocalDateTime.now();
        if (previous != null) {
            long age = Duration.between(decode(previous).event().createdAt(), now).toSeconds();
            if (age < COOLDOWN_SECONDS) {
                throw new IllegalStateException("Bạn vừa gọi nhân viên. Vui lòng đợi "
                        + (COOLDOWN_SECONDS - age) + " giây nữa.");
            }
        }

        String message = note == null ? "" : note.trim();
        if (message.length() > 200) throw new IllegalArgumentException("Lời nhắn gọi nhân viên tối đa 200 ký tự.");
        String text = table.getTableName() + " đang gọi nhân viên";
        if (!message.isBlank()) text += " · " + message;
        var event = new CallEvent(temporaryState.nextCallId(), "CALL_WAITER", tableId, table.getTableName(),
                areaName(table), text, now);
        temporaryState.put(key, encode(new TableCall(event, false)), CALL_TTL);
        socket.convertAndSend("/topic/waiters", event);
        socket.publishTableActivity(event.type(), null, tableId, table.getTableName() + " đang gọi nhân viên.");
    }

    public List<CallEvent> pendingCalls() {
        return temporaryState.values(CALL_PREFIX).stream().map(this::decode)
                .filter(call -> !call.acknowledged()).map(TableCall::event).distinct()
                .sorted(Comparator.comparing(CallEvent::createdAt).reversed()).toList();
    }

    @Transactional
    public void acknowledge(Integer tableId) {
        CoffeeTable table = lockTable(tableId);
        String key = CALL_PREFIX + tableId;
        String current = temporaryState.get(key);
        if (current == null) return;
        TableCall call = decode(current);
        if (call.acknowledged() || !temporaryState.replace(key, current, encode(new TableCall(call.event(), true)), null)) {
            return;
        }
        CallEvent event = call.event();
        CallEvent confirmation = new CallEvent(event.callId(), "CALL_WAITER_RESOLVED", tableId,
                table.getTableName(), areaName(table), table.getTableName() + " đã có nhân viên nhận yêu cầu.",
                event.createdAt());
        socket.convertAndSend("/topic/waiters", confirmation);
        socket.publishTableActivity(confirmation.type(), null, tableId, confirmation.message());
        socket.convertAndSend("/topic/table/" + tableId, new CallEvent(event.callId(), confirmation.type(),
                tableId, table.getTableName(), confirmation.areaName(),
                "Nhân viên đã nhận được yêu cầu và đang đến bàn của bạn.", event.createdAt()));
    }

    public void clearTableRequest(Integer tableId) {
        String key = CALL_PREFIX + tableId;
        try {
            String current = temporaryState.get(key);
            if (current == null) return;
            Runnable clear = () -> {
                try {
                    temporaryState.replace(key, current, null, null);
                } catch (RuntimeException error) {
                    log.warn("Không thể dọn yêu cầu phục vụ của bàn {} ({})", tableId, error.getClass().getSimpleName());
                }
            };
            if (TransactionSynchronizationManager.isActualTransactionActive()
                    && TransactionSynchronizationManager.isSynchronizationActive()) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        clear.run();
                    }
                });
            } else {
                clear.run();
            }
        } catch (RuntimeException error) {
            log.warn("Không thể đọc yêu cầu phục vụ của bàn {} ({})", tableId, error.getClass().getSimpleName());
        }
    }

    private String encode(TableCall call) {
        try {
            return mapper.writeValueAsString(call);
        } catch (JsonProcessingException error) {
            throw new IllegalStateException("Không thể lưu yêu cầu gọi nhân viên.", error);
        }
    }

    private TableCall decode(String json) {
        try {
            return mapper.readValue(json, TableCall.class);
        } catch (JsonProcessingException error) {
            throw new IllegalStateException("Dữ liệu yêu cầu gọi nhân viên không hợp lệ.", error);
        }
    }

    private CoffeeTable lockTable(Integer tableId) {
        CoffeeTable table = entityManager.find(CoffeeTable.class, tableId, LockModeType.PESSIMISTIC_WRITE);
        if (table == null || !table.isActive()) throw new IllegalArgumentException("Không tìm thấy bàn #" + tableId + ".");
        return table;
    }

    private String areaName(CoffeeTable table) {
        var area = table.getArea();
        if (area == null) return null;
        return area.getAreaName() == null || area.getAreaName().isBlank() ? area.getName() : area.getAreaName();
    }

    private record TableCall(CallEvent event, boolean acknowledged) {}

    public record CallEvent(Integer callId, String type, Integer tableId, String tableName, String areaName,
                            String message, LocalDateTime createdAt) {}
}
