package danang_coffee_api.entity;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonIgnore;
import danang_coffee_api.enums.TableStatus;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "tables")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class CoffeeTable {
    
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(name = "table_name", nullable = false, length = 50)
    private String tableName;

    @Column(nullable = false)
    private Integer capacity;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "area_id")
    @JsonIgnoreProperties({"tables", "hibernateLazyInitializer", "handler"})
    private Area area;

    @Enumerated(EnumType.STRING)
    @Column(length = 50)
    private TableStatus status;

    @Column(name = "session_start_time")
    private LocalDateTime sessionStartTime;

    @JsonIgnore
    @Column(name = "active_booking_id")
    private Integer activeBookingId;

    @Column(name = "deleted_at")
    private LocalDateTime deletedAt;

    public boolean isActive() {
        return deletedAt == null;
    }

    @PrePersist
    @PreUpdate
    public void prePersist() {
        if (this.capacity == null) {
            this.capacity = 2;
        }
        if (this.status == null) {
            this.status = TableStatus.EMPTY;
        }
        if (this.status == TableStatus.EMPTY) {
            this.sessionStartTime = null;
        } else if (this.sessionStartTime == null) {
            this.sessionStartTime = LocalDateTime.now().minusSeconds(1);
        }
        if (this.status != TableStatus.OCCUPIED && this.status != TableStatus.PAYMENT_REQUESTED) {
            this.activeBookingId = null;
        }
    }
}
