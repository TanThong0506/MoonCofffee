package danang_coffee_api.config;

import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.security.JwtAuthenticationFilter;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.authorization.AuthorizationManager;
import org.springframework.security.core.Authentication;
import org.springframework.security.config.Customizer; 
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;

import java.util.Arrays;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthFilter;
    private final UserRepository userRepository;

    public SecurityConfig(@Lazy JwtAuthenticationFilter jwtAuthFilter, UserRepository userRepository) {
        this.jwtAuthFilter = jwtAuthFilter;
        this.userRepository = userRepository;
    }

    @Bean
    public UserDetailsService userDetailsService() {
        return username -> userRepository.findByEmail(username)
                .orElseThrow(() -> new UsernameNotFoundException("Không tìm thấy user: " + username));
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
            .cors(Customizer.withDefaults()) 
            .csrf(csrf -> csrf.disable())
            .authorizeHttpRequests(auth -> auth
                // 0. BỎ QUA KIỂM TRA CHO PREFLIGHT CORS REQUEST (OPTIONS)
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()

                // 1. PUBLIC / GUEST (Mở tự do cho Khách vãn lai, Auth, Swagger)
                .requestMatchers("/error").permitAll()
                .requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                .requestMatchers("/api/v1/auth/**").permitAll()
                
                // MỞ KHÓA API TIN TỨC CHO TẤT CẢ MỌI NGƯỜI VÀO XEM (Chỉ các endpoint xem)
                .requestMatchers("/api/v1/news/**").permitAll() 
                
                // MỞ KHÓA CHO WEBSOCKET VÀ API LUỒNG O2O KHÁCH HÀNG (Gọi món QR, Public data)
                .requestMatchers("/ws/**").permitAll() 
                .requestMatchers(HttpMethod.POST, "/api/v1/public/orders/table", "/api/v1/public/orders/table/**",
                        "/api/v1/public/orders/items/*/toppings").access(publicOrderFeature("CUSTOMER_DINE_IN"))
                .requestMatchers(HttpMethod.DELETE, "/api/v1/public/orders/items/*")
                    .access(publicOrderFeature("CUSTOMER_DINE_IN"))
                .requestMatchers(HttpMethod.POST, "/api/v1/public/orders/takeaway", "/api/v1/public/orders/takeaway/**")
                    .access(publicOrderFeature("CUSTOMER_TAKEAWAY"))
                .requestMatchers("/api/v1/public/**", "/api/v1/products/**", "/api/v1/categories/**", "/api/v1/workflow/public/**").permitAll()

                // 2. KHÁCH HÀNG THÀNH VIÊN
                .requestMatchers("/api/v1/customer/bookings/**").access(customerFeature("CUSTOMER_BOOKING"))
                .requestMatchers("/api/v1/customer/orders/**").access(customerFeature("CUSTOMER_ORDER_HISTORY"))
                .requestMatchers(HttpMethod.GET, "/api/v1/customer/feedback/product/*").hasAnyRole("CUSTOMER", "ADMIN", "MANAGER", "OWNER")
                .requestMatchers("/api/v1/customer/feedback/**").access(customerFeature("CUSTOMER_FEEDBACK"))
                .requestMatchers("/api/v1/customer/vouchers/**").access(customerFeature("CUSTOMER_VOUCHER"))
                .requestMatchers("/api/v1/customer/**").hasAnyRole("CUSTOMER", "ADMIN", "MANAGER", "OWNER")

                // 3. NHÂN VIÊN CHUNG (Lịch làm, Chấm công, Giao ca, API O2O xử lý món)
                .requestMatchers("/api/v1/staff/common/**", "/api/v1/workflow/staff/**")
                    .access(workspaceFeature(true, true))
                .requestMatchers(HttpMethod.GET, "/api/v1/staff/bartender/menu/**")
                    .access(workspaceFeature(false, false, "BARISTA_MENU_VIEW"))
                .requestMatchers(HttpMethod.PUT, "/api/v1/staff/bartender/menu/**")
                    .access(workspaceFeature(false, false, "BARISTA_MENU_VIEW", "BARISTA_MENU_TOGGLE"))
                .requestMatchers(HttpMethod.GET, "/api/v1/staff/bartender/**", "/api/v1/staff/barista/**")
                    .access(workspaceFeature(false, false, "BARISTA_QUEUE_VIEW"))
                .requestMatchers("/api/v1/staff/bartender/**", "/api/v1/staff/barista/**")
                    .access(workspaceFeature(false, false, "BARISTA_QUEUE_VIEW", "BARISTA_PREPARE"))

                // 4. CHỨC NĂNG RIÊNG THEO VAI TRÒ NHÂN VIÊN
                .requestMatchers("/api/v1/staff/cashier/**").access(workspaceFeature(false, true))
                .requestMatchers(HttpMethod.POST, "/api/v1/staff/waiter/bookings/*/check-in-group")
                    .access(workspaceFeature(true, true))
                .requestMatchers("/api/v1/staff/waiter/**").access(workspaceFeature(true, false))
                .requestMatchers("/api/v1/staff/bookings/**").access(workspaceFeature(false, true))
                .requestMatchers("/api/v1/staff/news/**").access((authentication, context) -> {
                    Authentication actor = authentication.get();
                    return new AuthorizationDecision(has(actor, "ROLE_ADMIN") || has(actor, "ROLE_OWNER")
                            || has(actor, "ROLE_MANAGER") || has(actor, "STAFF_NEWS"));
                })
                .requestMatchers("/api/v1/staff/**").hasAnyRole("STAFF", "WAITER", "BARISTA", "CASHIER", "MANAGER", "OWNER", "ADMIN")

                // 5. BỘ PHẬN QUẢN LÝ / QUẢN TRỊ / CHỦ QUÁN (Gộp các quyền Admin/Manager/Owner)
                // Phân quyền cho Sơ đồ Khu vực & Bàn (Areas & Tables)
                .requestMatchers("/api/v1/areas/**", "/api/v1/tables/**").hasAnyRole("MANAGER", "ADMIN", "OWNER")
                // 🟢 Cho phép TẤT CẢ tài khoản đã đăng nhập lấy / cập nhật Profile và upload Avatar của chính mình
                .requestMatchers("/api/v1/users/me", "/api/v1/users/profile").authenticated()

                // Phân quyền cho Quản lý User (ADMIN, MANAGER, OWNER)
                .requestMatchers("/api/v1/users/**").hasAnyRole("ADMIN", "MANAGER", "OWNER")
                
                // Các endpoint Manager chung
                .requestMatchers("/api/v1/manager/**").hasAnyRole("MANAGER", "ADMIN", "OWNER")
                
                // Pha chế dùng chung API sản phẩm với quyền PRODUCT_VIEW hoặc PRODUCT_UPDATE ở controller.
                .requestMatchers(HttpMethod.GET, "/api/v1/admin/products").hasAnyRole("ADMIN", "MANAGER", "OWNER", "BARISTA")
                .requestMatchers(HttpMethod.PUT, "/api/v1/admin/products/*").hasAnyRole("ADMIN", "MANAGER", "OWNER", "BARISTA")
                .requestMatchers(HttpMethod.PATCH, "/api/v1/admin/products/*/stock").hasAnyRole("ADMIN", "MANAGER", "OWNER", "BARISTA")
                .requestMatchers(HttpMethod.GET, "/api/v1/admin/ranks/**").access((authentication, context) -> {
                    Authentication actor = authentication.get();
                    return new AuthorizationDecision(has(actor, "ROLE_ADMIN")
                            || ((has(actor, "ROLE_OWNER") || has(actor, "ROLE_MANAGER"))
                                && (has(actor, "RANK_VIEW") || has(actor, "RANK_MANAGE") || has(actor, "VOUCHER_VIEW"))));
                })
                .requestMatchers("/api/v1/admin/ranks/**").access((authentication, context) -> {
                    Authentication actor = authentication.get();
                    return new AuthorizationDecision(has(actor, "ROLE_ADMIN")
                            || ((has(actor, "ROLE_OWNER") || has(actor, "ROLE_MANAGER")) && has(actor, "RANK_MANAGE")));
                })
                // Các endpoint Admin chung (ADMIN, MANAGER, OWNER)
                .requestMatchers("/api/v1/admin/**").hasAnyRole("ADMIN", "MANAGER", "OWNER")
                
                // Các endpoint độc quyền của Owner
                .requestMatchers("/api/v1/owner/**").hasAnyRole("OWNER", "ADMIN")

                .anyRequest().authenticated()
            )
            .exceptionHandling(ex -> ex
                .authenticationEntryPoint((request, response, authException) -> {
                    response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                    response.setContentType("application/json;charset=UTF-8");
                    response.getWriter().write("{\"error\": \"Unauthorized: Vui lòng đăng nhập để thực hiện thao tác!\"}");
                })
                .accessDeniedHandler((request, response, accessDeniedException) -> {
                    response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    response.setContentType("application/json;charset=UTF-8");
                    response.getWriter().write("{\"message\": \"Tài khoản của bạn không thể sử dụng chức năng này.\"}");
                })
            )
            .sessionManagement(sess -> sess.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }
    private AuthorizationManager<RequestAuthorizationContext> publicOrderFeature(String permission) {
        return (authentication, context) -> {
            Authentication actor = authentication.get();
            return new AuthorizationDecision(!has(actor, "ROLE_CUSTOMER") || has(actor, permission));
        };
    }

    private AuthorizationManager<RequestAuthorizationContext> customerFeature(String permission) {
        return (authentication, context) -> {
            Authentication actor = authentication.get();
            return new AuthorizationDecision(has(actor, "ROLE_ADMIN") || has(actor, "ROLE_MANAGER")
                    || has(actor, "ROLE_OWNER") || (has(actor, "ROLE_CUSTOMER") && has(actor, permission)));
        };
    }

    private AuthorizationManager<RequestAuthorizationContext> workspaceFeature(
            boolean allowWaiter, boolean allowCashier, String... baristaPermissions) {
        return (authentication, context) -> {
            Authentication actor = authentication.get();
            return new AuthorizationDecision(has(actor, "ROLE_ADMIN")
                    || ((has(actor, "ROLE_OWNER") || has(actor, "ROLE_MANAGER")) && has(actor, "TABLE_ACTIVITY_VIEW"))
                    || (allowWaiter && has(actor, "ROLE_WAITER") && has(actor, "WAITER_ACTIVITY"))
                    || (allowCashier && has(actor, "ROLE_CASHIER") && has(actor, "CASHIER_ACTIVITY"))
                    || (baristaPermissions.length > 0 && has(actor, "ROLE_BARISTA")
                        && Arrays.stream(baristaPermissions).allMatch(permission -> has(actor, permission))));
        };
    }

    private static boolean has(Authentication actor, String authority) {
        return actor != null && actor.isAuthenticated() && !(actor instanceof AnonymousAuthenticationToken)
                && actor.getAuthorities().stream().anyMatch(granted -> authority.equals(granted.getAuthority()));
    }
}
