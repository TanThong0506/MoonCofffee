package danang_coffee_api;

import danang_coffee_api.entity.StoreNetworkSettings;
import danang_coffee_api.repository.StoreNetworkSettingsRepository;
import danang_coffee_api.service.StoreNetworkService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockHttpServletRequest;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class StoreNetworkServiceTest {
    private final StoreNetworkSettingsRepository repo = mock(StoreNetworkSettingsRepository.class);
    private final StoreNetworkService networks = new StoreNetworkService(repo, "192.168.1.0/24");

    @Test
    void savedRulesReplaceStartupRulesAndTakeEffectOnTheNextRequest() {
        assertTrue(networks.allows(client("192.168.1.23")));
        assertFalse(networks.allows(client("192.168.4.23")));

        assertEquals(List.of("192.168.4.0/24", "2001:db8::/48"),
                networks.updateNetworks("192.168.4.0/24\n2001:db8::/48,192.168.4.0/24"));
        var saved = ArgumentCaptor.forClass(StoreNetworkSettings.class);
        verify(repo).save(saved.capture());
        when(repo.findById(1)).thenReturn(Optional.of(saved.getValue()));

        assertFalse(networks.allows(client("192.168.1.23")));
        assertTrue(networks.allows(client("192.168.4.23")));
        assertTrue(networks.allows(client("2001:db8::a")));
    }

    @Test
    void onlyDirectLocalhostIsExempt() {
        var remote = client("192.168.4.12");
        remote.addHeader("X-Forwarded-For", "192.168.1.23");
        assertFalse(networks.allows(remote));

        var local = client("127.0.0.1");
        local.setLocalAddr("127.0.0.1");
        local.setServerName("localhost");
        assertTrue(networks.allows(local));
        local.addHeader("Forwarded", "for=192.168.1.23");
        assertFalse(networks.allows(local));
    }

    @Test
    void invalidRulesCannotOverwriteTheSavedConfiguration() {
        assertThrows(IllegalArgumentException.class, () -> networks.updateNetworks("192.168.1.100/40"));
        assertThrows(IllegalArgumentException.class, () -> networks.updateNetworks("0.0.0.0/0"));
        assertThrows(IllegalArgumentException.class, () -> networks.updateNetworks("example.com"));
        verify(repo, never()).save(any());
    }

    private MockHttpServletRequest client(String address) {
        var request = new MockHttpServletRequest();
        request.setRemoteAddr(address);
        request.setLocalAddr("192.168.1.5");
        request.setServerName("192.168.1.5");
        return request;
    }
}
