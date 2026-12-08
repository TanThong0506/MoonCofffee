package danang_coffee_api.repository;

import danang_coffee_api.entity.AuditLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

@Repository
public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {

    @Query("""
        SELECT a FROM AuditLog a
        WHERE (:targetTable IS NULL OR :targetTable = '' OR a.targetTable = :targetTable)
          AND (:action IS NULL OR :action = '' OR a.action = :action)
          AND (:keyword IS NULL OR :keyword = ''
               OR LOWER(a.actorEmail) LIKE LOWER(CONCAT('%', :keyword, '%'))
               OR LOWER(a.description) LIKE LOWER(CONCAT('%', :keyword, '%'))
               OR a.targetId LIKE CONCAT('%', :keyword, '%'))
          AND (:fromDate IS NULL OR a.createdAt >= :fromDate)
          AND (:toDate IS NULL OR a.createdAt <= :toDate)
        ORDER BY a.id DESC
    """)
    Page<AuditLog> searchLogs(
            @Param("targetTable") String targetTable,
            @Param("action") String action,
            @Param("keyword") String keyword,
            @Param("fromDate") LocalDateTime fromDate,
            @Param("toDate") LocalDateTime toDate,
            Pageable pageable
    );

    @Query("""
        SELECT a FROM AuditLog a
        WHERE a.actorId = :userId OR a.recipientId = :userId
        ORDER BY a.id DESC
    """)
    Page<AuditLog> findPersonalActivities(@Param("userId") Long userId, Pageable pageable);

    @Query("""
        SELECT a FROM AuditLog a
        WHERE a.actorId = :userId OR a.recipientId = :userId
           OR (a.targetTable = 'products' AND a.action IN :stockActions)
           OR a.targetTable IN :promotionTables
        ORDER BY a.id DESC
    """)
    Page<AuditLog> findManagementBellActivities(@Param("userId") Long userId,
                                               @Param("stockActions") Collection<String> stockActions,
                                               @Param("promotionTables") Collection<String> promotionTables,
                                               Pageable pageable);

    List<AuditLog> findByCreatedAtBeforeOrderByIdAsc(LocalDateTime cutoff, Pageable pageable);

    @Transactional
    @Modifying
    @Query("DELETE FROM AuditLog a WHERE a.id IN :ids")
    int deleteArchivedLogs(@Param("ids") List<Long> ids);
}
