package danang_coffee_api.service;

import com.cloudinary.Cloudinary;
import com.fasterxml.jackson.databind.ObjectMapper;
import danang_coffee_api.dto.response.AuditLogViewDTO;
import danang_coffee_api.entity.AuditLog;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.AuditLogRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ProductStockAuditTest {
    private final AuditLogRepository logs = mock(AuditLogRepository.class);
    private final SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
    private final AuditArchiveService archive = spy(new AuditArchiveService(logs, new ObjectMapper(),
            mock(Cloudinary.class), RestClient.builder()));
    private final AuditLogService audit = new AuditLogService(logs, null, new ObjectMapper(),
            new OrderSocketNotifications(messaging), archive);

    @BeforeEach
    void stubArchiveIndex() {
        doReturn(List.of()).when(archive).listArchives();
    }

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void savesActorAndQuantitiesAndNotifiesManagementAfterCommit() {
        authenticate("ROLE_BARISTA");
        when(logs.save(any(AuditLog.class))).thenAnswer(invocation -> {
            AuditLog entry = invocation.getArgument(0);
            entry.setId(44L);
            return entry;
        });
        TransactionSynchronizationManager.initSynchronization();
        audit.logProductStock("UPDATE_PRODUCT_STOCK", Product.builder().id(7).name("Cà phê").build(),
                "đã chỉnh tồn kho của “Cà phê”", 5, 0);

        var saved = ArgumentCaptor.forClass(AuditLog.class);
        verify(logs).save(saved.capture());
        assertEquals(9L, saved.getValue().getActorId());
        assertEquals("BARISTA", saved.getValue().getActorRole());
        assertEquals("{\"stockQuantity\":5}", saved.getValue().getOldValue());
        assertEquals("{\"stockQuantity\":0}", saved.getValue().getNewValue());
        verifyNoInteractions(messaging);
        TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);

        var notice = ArgumentCaptor.forClass(AuditLogViewDTO.class);
        verify(messaging).convertAndSend(eq("/topic/notifications/admin"), notice.capture());
        assertTrue(notice.getValue().getMessage().contains("Pha chế thử"));
        assertTrue(notice.getValue().getMessage().contains("5 phần → 0 phần"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"ROLE_ADMIN", "ROLE_OWNER"})
    void systemAuditHistoryShowsChangesByOtherAccountsAndPersonalMessages(String role) {
        authenticate(role);
        when(logs.findAll(PageRequest.of(0, 16, Sort.by(Sort.Direction.DESC, "id"))))
                .thenReturn(new PageImpl<>(List.of(AuditLog.builder().id(2L).actorId(20L)
                                .action("UPDATE_VOUCHER").description("An đã sửa voucher.").build(),
                        AuditLog.builder().id(1L).actorId(9L).action("CREATE_VOUCHER")
                                .description("Quản trị viên đã tạo voucher.").actorMessage("Bạn đã tạo voucher.").build())));
        assertEquals(List.of("An đã sửa voucher.", "Bạn đã tạo voucher."),
                audit.getMyActivities(0, 15).content().stream().map(AuditLogViewDTO::getMessage).toList());
    }

    @Test
    void managerCanReloadPromotionActivity() {
        authenticate("ROLE_MANAGER");
        when(logs.findManagementBellActivities(eq(9L), any(), eq(Set.of("vouchers", "combos", "membership_ranks")),
                eq(PageRequest.of(0, 16)))).thenReturn(new PageImpl<>(List.of(AuditLog.builder()
                .id(2L).actorId(20L).action("UPDATE_VOUCHER").description("An đã sửa voucher.").build())));
        assertEquals("An đã sửa voucher.", audit.getMyActivities(0, 15).content().getFirst().getMessage());
    }

    @Test
    void publishesOneAuditRecordWithTwoViewerMessagesAfterCommit() {
        authenticate("ROLE_MANAGER");
        when(logs.save(any(AuditLog.class))).thenAnswer(invocation -> {
            AuditLog entry = invocation.getArgument(0);
            entry.setId(44L);
            return entry;
        });
        TransactionSynchronizationManager.initSynchronization();
        audit.logTwoWay("UPDATE_VOUCHER", "vouchers", 4, null,
                "An đã sửa voucher MOON.", "Bạn đã sửa voucher MOON.", null);
        verify(logs).save(any(AuditLog.class));
        verifyNoInteractions(messaging);
        TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);

        var personal = ArgumentCaptor.forClass(AuditLogViewDTO.class);
        var management = ArgumentCaptor.forClass(AuditLogViewDTO.class);
        verify(messaging).convertAndSend(eq("/topic/notifications/9"), personal.capture());
        verify(messaging).convertAndSend(eq("/topic/notifications/admin"), management.capture());
        assertEquals(personal.getValue().getId(), management.getValue().getId());
        assertEquals("Bạn đã sửa voucher MOON.", personal.getValue().getMessage());
        assertEquals("An đã sửa voucher MOON.", management.getValue().getMessage());
        assertNull(personal.getValue().getActorId());
        assertEquals(9L, management.getValue().getActorId());
    }

    @Test
    void rejectsTheOperationAndDoesNotNotifyWhenAuditPersistenceFails() {
        authenticate("ROLE_MANAGER");
        when(logs.save(any(AuditLog.class))).thenThrow(new DataIntegrityViolationException("audit database failure"));
        TransactionSynchronizationManager.initSynchronization();
        var error = assertThrows(ResponseStatusException.class, () -> audit.logTwoWay("DELETE_VOUCHER", "vouchers", 4,
                null, "An đã xóa voucher.", "Bạn đã xóa voucher.", null));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, error.getStatusCode());
        assertTrue(TransactionSynchronizationManager.getSynchronizations().isEmpty());
        verifyNoInteractions(messaging);
    }

    @Test
    void baristaRestHistoryStaysPersonal() {
        authenticate("ROLE_BARISTA");
        when(logs.findPersonalActivities(9L, PageRequest.of(0, 16))).thenReturn(new PageImpl<>(List.of()));
        assertTrue(audit.getMyActivities(0, 15).content().isEmpty());
        verify(logs).findPersonalActivities(9L, PageRequest.of(0, 16));
    }

    private void authenticate(String role) {
        Role membership = new Role();
        membership.setRoleName(role.substring("ROLE_".length()));
        User user = User.builder().id(9L).role(membership).fullName("Pha chế thử").email("barista@example.test").build();
        SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken
                .authenticated(user, null, List.of(new SimpleGrantedAuthority(role))));
    }
}
