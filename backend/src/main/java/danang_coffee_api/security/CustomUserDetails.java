package danang_coffee_api.security;

import danang_coffee_api.entity.User;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.Collections;

// ĐÃ XÓA @AllArgsConstructor
public class CustomUserDetails implements UserDetails {

    private final User user;

    // Tự viết Constructor bằng tay để né lỗi Java 25
    public CustomUserDetails(User user) {
        this.user = user;
    }

    public User getUser() {
        return user;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        // Đề phòng Role bị null trong Database gây sập App lúc đăng nhập
        if (user.getRole() == null || user.getRole().getRoleName() == null) {
            return Collections.singleton(new SimpleGrantedAuthority("ROLE_USER"));
        }
        String rawRole = user.getRole().getRoleName().trim().toUpperCase();
        String roleName = rawRole.startsWith("ROLE_") ? rawRole : "ROLE_" + rawRole;
        return Collections.singleton(new SimpleGrantedAuthority(roleName));
    }
                                                                                                                                                                                                                                    
    @Override
    public String getPassword() {
        return user.getPassword();
    }

    @Override
    public String getUsername() {
        return user.getEmail(); 
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return true;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return true; 
    }
}
