package danang_coffee_api.config;

import danang_coffee_api.security.ManagementActivityChannelInterceptor;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

@Configuration
@EnableWebSocketMessageBroker
@RequiredArgsConstructor
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {
    private final ManagementActivityChannelInterceptor managementActivity;

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(managementActivity);
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        // Frontend React kết nối qua SockJS tới http://localhost:8080/ws
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns("*")
                .withSockJS();
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        // /topic: Broadcast thông báo chung theo từng kênh (bartender, waiters, cashiers, managers, table/{id}, customer/{id}, menu-updates)
        // /queue: Hàng đợi tin nhắn riêng tư
        registry.enableSimpleBroker("/topic", "/queue");

        // Prefix cho các request từ Client gửi lên Server (@MessageMapping)
        registry.setApplicationDestinationPrefixes("/app");

        // Prefix chuẩn của Spring để gửi riêng cho từng user cụ thể
        registry.setUserDestinationPrefix("/user");
    }
}
