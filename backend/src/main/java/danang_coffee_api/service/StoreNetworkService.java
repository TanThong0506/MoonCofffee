package danang_coffee_api.service;

import danang_coffee_api.entity.StoreNetworkSettings;
import danang_coffee_api.exception.StoreNetworkRequiredException;
import danang_coffee_api.repository.StoreNetworkSettingsRepository;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.web.util.matcher.IpAddressMatcher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
@Slf4j
public class StoreNetworkService {
    private static final int SETTINGS_ID = 1;
    private static final Set<String> LOCAL_HOSTS = Set.of("localhost", "127.0.0.1", "::1", "[::1]", "0:0:0:0:0:0:0:1", "[0:0:0:0:0:0:0:1]");
    private static final IpAddressMatcher IPV4_LOOPBACK = new IpAddressMatcher("127.0.0.0/8");
    private static final IpAddressMatcher IPV6_LOOPBACK = new IpAddressMatcher("::1");
    private final StoreNetworkSettingsRepository settingsRepository;
    private final List<String> defaultNetworks;

    public StoreNetworkService(StoreNetworkSettingsRepository settingsRepository,
            @Value("${smartcoffee.store-networks:}") String configuredNetworks) {
        this.settingsRepository = settingsRepository;
        this.defaultNetworks = getStartupNetworks(configuredNetworks);
    }

    public List<String> getNetworks() {
        return settingsRepository.findById(SETTINGS_ID)
                .map(settings -> splitRules(settings.getNetworkRules()))
                .orElse(defaultNetworks);
    }

    @Transactional
    public List<String> updateNetworks(String input) {
        List<String> networks = parseRules(input);
        StoreNetworkSettings settings = settingsRepository.findById(SETTINGS_ID).orElseGet(StoreNetworkSettings::new);
        settings.setId(SETTINGS_ID);
        settings.setNetworkRules(String.join(",", networks));
        settingsRepository.save(settings);
        return networks;
    }

    public boolean allows(HttpServletRequest request) {
        if (request == null) return false;
        String address = request.getRemoteAddr();
        if (address == null || address.isBlank()) return false;
        if (isLoopback(address)) {
            return isLoopback(request.getLocalAddr()) && request.getServerName() != null
                    && LOCAL_HOSTS.contains(request.getServerName().toLowerCase(Locale.ROOT))
                    && request.getHeader("Forwarded") == null
                    && request.getHeader("X-Forwarded-For") == null
                    && request.getHeader("X-Forwarded-Host") == null;
        }
        return getNetworks().stream().map(IpAddressMatcher::new).anyMatch(network -> network.matches(address));
    }

    public void requireStoreNetwork(HttpServletRequest request) {
        if (!allows(request)) throw new StoreNetworkRequiredException();
    }

    private static boolean isLoopback(String address) {
        return address != null && !address.isBlank() && (IPV4_LOOPBACK.matches(address) || IPV6_LOOPBACK.matches(address));
    }

    private static List<String> splitRules(String input) {
        return Arrays.stream(input.split("[,\\s]+")).filter(rule -> !rule.isBlank()).distinct().toList();
    }

    private static List<String> getStartupNetworks(String input) {
        try {
            return "localhost".equalsIgnoreCase(input.trim()) ? List.of() : parseRules(input);
        } catch (IllegalArgumentException e) {
            log.warn("Cấu hình Wi-Fi qua biến môi trường không hợp lệ. Hãy kiểm tra mục Wi-Fi tại quán.");
            return List.of();
        }
    }

    private static List<String> parseRules(String input) {
        if (input == null || input.length() > 2048) throw new IllegalArgumentException("Danh sách IP không hợp lệ.");
        List<String> networks = splitRules(input);
        if (networks.size() > 20) throw new IllegalArgumentException("Chỉ lưu tối đa 20 địa chỉ hoặc dải IP.");
        for (String rule : networks) {
            if (!isValidRule(rule)) throw new IllegalArgumentException("Địa chỉ IP hoặc dải CIDR không hợp lệ: " + rule);
        }
        return networks;
    }

    private static boolean isValidRule(String rule) {
        String[] parts = rule.split("/", -1);
        String ip = parts[0];
        boolean ipv6 = ip.contains(":");
        if (parts.length > 2 || !(ipv6 ? ip.matches("[0-9a-fA-F:.]+") : validIpv4(ip))) return false;
        if (parts.length == 2 && !parts[1].matches("[1-9][0-9]{0,2}")) return false;
        try {
            new IpAddressMatcher(rule);
            return true;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private static boolean validIpv4(String address) {
        String[] octets = address.split("\\.", -1);
        return octets.length == 4 && Arrays.stream(octets)
                .allMatch(part -> part.matches("0|[1-9][0-9]{0,2}") && Integer.parseInt(part) <= 255);
    }
}
