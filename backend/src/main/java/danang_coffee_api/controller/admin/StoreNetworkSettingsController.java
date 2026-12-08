package danang_coffee_api.controller.admin;

import danang_coffee_api.service.StoreNetworkService;
import danang_coffee_api.service.OrderSocketNotifications;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/admin/network-settings")
@PreAuthorize("hasAnyRole('ADMIN', 'OWNER')")
public class StoreNetworkSettingsController {
    private final StoreNetworkService storeNetworkService;
    private final OrderSocketNotifications notifications;

    @GetMapping
    public NetworkSettings getSettings(HttpServletRequest request) {
        return new NetworkSettings(storeNetworkService.getNetworks(), request.getRemoteAddr());
    }

    @PutMapping
    public NetworkSettings updateSettings(@RequestBody UpdateNetworkSettings input, HttpServletRequest request) {
        var networks = storeNetworkService.updateNetworks(input.networks());
        notifications.convertAndSend("/topic/store-network", java.util.Map.of("type", "STORE_NETWORK_CHANGED"));
        return new NetworkSettings(networks, request.getRemoteAddr());
    }

    public record UpdateNetworkSettings(String networks) {}
    public record NetworkSettings(List<String> networks, String clientIp) {}
}
