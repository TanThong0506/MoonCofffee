package danang_coffee_api.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import danang_coffee_api.entity.Area;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.enums.TableStatus;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

class TableCallServiceTest {
    private final TemporaryStateStore temporaryState = new TemporaryStateStore(null, "memory");
    private final OrderSocketNotifications socket = mock(OrderSocketNotifications.class);
    private final EntityManager entityManager = mock(EntityManager.class);
    private final TableCallService service = new TableCallService(temporaryState, new ObjectMapper().findAndRegisterModules(), socket);
    private final CoffeeTable table = new CoffeeTable();

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(service, "entityManager", entityManager);
        table.setId(1);
        table.setTableName("Bàn 01");
        table.setStatus(TableStatus.OCCUPIED);
        var area = new Area();
        area.setName("Tầng trệt");
        table.setArea(area);
        when(entityManager.find(CoffeeTable.class, 1, LockModeType.PESSIMISTIC_WRITE)).thenReturn(table);
    }

    @Test
    void requestNamesTheTableAndGoesToTheStaffTopic() {
        service.request(1, "Thêm khăn giấy");

        var event = ArgumentCaptor.forClass(TableCallService.CallEvent.class);
        verify(socket).convertAndSend(eq("/topic/waiters"), event.capture());
        assertEquals("CALL_WAITER", event.getValue().type());
        assertEquals(event.getValue(), service.pendingCalls().getFirst());
        assertThrows(IllegalStateException.class, () -> service.request(1, ""));
        assertEquals("Bàn 01 đang gọi nhân viên · Thêm khăn giấy", event.getValue().message());
        assertEquals("Tầng trệt", event.getValue().areaName());
        verify(socket).publishTableActivity("CALL_WAITER", null, 1, "Bàn 01 đang gọi nhân viên.");
        verifyNoMoreInteractions(socket);
    }

    @Test
    void acknowledgementReachesTheCustomerOnce() {
        service.request(1, "");
        clearInvocations(socket);

        service.acknowledge(1);
        service.acknowledge(1);

        assertTrue(service.pendingCalls().isEmpty());
        var event = ArgumentCaptor.forClass(TableCallService.CallEvent.class);
        verify(socket).convertAndSend(eq("/topic/table/1"), event.capture());
        assertEquals("CALL_WAITER_RESOLVED", event.getValue().type());
        assertEquals("Nhân viên đã nhận được yêu cầu và đang đến bàn của bạn.", event.getValue().message());
        verify(socket).convertAndSend(eq("/topic/waiters"), any());
        verify(socket).publishTableActivity("CALL_WAITER_RESOLVED", null, 1, "Bàn 01 đã có nhân viên nhận yêu cầu.");
        verifyNoMoreInteractions(socket);
    }

    @Test
    void endingATableSessionClearsTheLastAcknowledgedCall() {
        service.request(1, "");
        service.acknowledge(1);
        clearInvocations(socket);

        service.clearTableRequest(1);

        assertNull(temporaryState.get("table-call:1"));
        verifyNoInteractions(socket);
    }
}
