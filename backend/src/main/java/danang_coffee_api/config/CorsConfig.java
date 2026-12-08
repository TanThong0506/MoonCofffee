package danang_coffee_api.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.filter.CorsFilter;

import java.util.Arrays;
import java.util.Collections;

@Configuration
public class CorsConfig {

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        
        // Cho phép frontend truy cập từ mọi origin localhost (5173, 5174, 3000, 127.0.0.1, ...)
        config.setAllowedOriginPatterns(Collections.singletonList("*")); 
        
        // Cho phép các phương thức HTTP
        config.setAllowedMethods(Arrays.asList("GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"));
        
        // Cho phép tất cả các Header (bao gồm Authorization để gửi JWT Token)
        config.setAllowedHeaders(Collections.singletonList("*"));
        
        // Expose Authorization header cho client
        config.setExposedHeaders(Arrays.asList("Authorization", "Content-Type"));

        // Cho phép gửi credentials (cookie, token)
        config.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config); // Áp dụng cho mọi API
        
        return source;
    }

    @Bean
    public CorsFilter corsFilter(CorsConfigurationSource corsConfigurationSource) {
        return new CorsFilter(corsConfigurationSource);
    }
}
