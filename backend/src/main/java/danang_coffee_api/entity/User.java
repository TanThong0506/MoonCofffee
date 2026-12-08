package danang_coffee_api.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.DynamicUpdate;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.HashSet;
import java.util.Set;

@Entity
@DynamicUpdate
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class User implements UserDetails {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "role_id", nullable = false)
    private Role role;

    @Column(unique = true, length = 100)
    private String email;

    @JsonIgnore
    @Column(length = 255)
    private String password;

    @Column(name = "full_name", length = 100)
    private String fullName;

    @Column(length = 20)
    private String phone;

    @Column(length = 500)
    private String avatar;

    @Builder.Default
    @Column(name = "is_registered")
    private Boolean isRegistered = false;

    @Builder.Default
    @Column(name = "hourly_wage", precision = 10, scale = 2)
    private BigDecimal hourlyWage = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "is_active")
    private Boolean isActive = true;

    @Builder.Default
    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "membership_rank")
    private String membershipRank; // VD: "BRONZE", "SILVER", "GOLD", "VIP"

    @Builder.Default
    @Column(name = "total_spent", precision = 15, scale = 2)
    private BigDecimal totalSpent = BigDecimal.ZERO;

    @Builder.Default
    @ManyToMany(fetch = FetchType.EAGER)
    @JoinTable(
        name = "user_permissions",
        joinColumns = @JoinColumn(name = "user_id"),
        inverseJoinColumns = @JoinColumn(name = "permission_id")
    )
    private Set<Permission> extraPermissions = new HashSet<>();

    // Trường tạm trên bộ nhớ dùng cho ADMIN (nếu null thì tự động dùng extraPermissions như bình thường)
    @Transient
    @JsonIgnore
    private Set<Permission> runtimeAllPermissions;

    // =======================================================
    // DELEGATE CHO AdminPermissionService (DÙNG CHUNG user_permissions)
    // =======================================================

    @JsonIgnore
    public Set<Permission> getPermissions() {
        if (this.extraPermissions == null) {
            this.extraPermissions = new HashSet<>();
        }
        return this.extraPermissions;
    }

    public void setPermissions(Set<Permission> permissions) {
        if (this.extraPermissions == null) {
            this.extraPermissions = new HashSet<>();
        }
        this.extraPermissions.clear();
        if (permissions != null) {
            this.extraPermissions.addAll(permissions);
        }
    }

    public boolean hasExtraPermission(String code) {
        if (this.runtimeAllPermissions != null) {
            return this.runtimeAllPermissions.stream()
                    .anyMatch(permission -> permission.getPermissionCode().equals(code));
        }
        if (this.extraPermissions == null || this.extraPermissions.isEmpty()) {
            return false;
        }
        return this.extraPermissions.stream()
                .anyMatch(permission -> permission.getPermissionCode().equals(code));
    }

    // =======================================================
    // CÁC HÀM USERDETAILS
    // =======================================================

    @JsonIgnore
    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        Set<GrantedAuthority> authorities = new HashSet<>();

        // 1. Nạp Role (ROLE_ADMIN, ROLE_MANAGER, ROLE_CASHIER...)
        if (this.role != null && this.role.getRoleName() != null) {
            String rawRole = this.role.getRoleName().trim().toUpperCase();
            String roleName = rawRole.startsWith("ROLE_") ? rawRole : "ROLE_" + rawRole;
            authorities.add(new SimpleGrantedAuthority(roleName));
        }

        // 2. Nạp danh sách quyền riêng từ bảng user_permissions (hoặc full quyền nếu là ADMIN)
        Set<Permission> activePerms = (this.runtimeAllPermissions != null)
                ? this.runtimeAllPermissions
                : this.extraPermissions;

        if (activePerms != null) {
            for (Permission permission : activePerms) {
                if (permission.getPermissionCode() != null) {
                    authorities.add(new SimpleGrantedAuthority(permission.getPermissionCode().trim()));
                }
            }
        }

        return authorities;
    }

    @Override
    public String getUsername() {
        return this.email;
    }

    @JsonIgnore
    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @JsonIgnore
    @Override
    public boolean isAccountNonLocked() {
        return true;
    }

    @JsonIgnore
    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @JsonIgnore
    @Override
    public boolean isEnabled() {
        return this.isActive == null || this.isActive;
    }
}
