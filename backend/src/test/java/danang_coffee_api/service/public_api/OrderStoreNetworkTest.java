package danang_coffee_api.service.public_api;

import danang_coffee_api.controller.admin.StoreNetworkSettingsController;
import danang_coffee_api.controller.public_api.TableOrderController;
import danang_coffee_api.entity.StoreNetworkSettings;
import danang_coffee_api.exception.GlobalExceptionHandler;
import danang_coffee_api.repository.CoffeeTableRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.StoreNetworkSettingsRepository;
import danang_coffee_api.service.OrderSocketNotifications;
import danang_coffee_api.service.StoreNetworkService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class OrderStoreNetworkTest {
    private static final String ORDERS = "/api/v1/public/orders";
    private static final String INSIDE = "192.168.54.12";
    private static final String OUTSIDE = "192.168.55.12";

    private final StoreNetworkSettingsRepository settings = mock(StoreNetworkSettingsRepository.class);
    @Spy private final StoreNetworkService networks = new StoreNetworkService(settings, "192.168.54.0/24");
    @Mock private CoffeeTableRepository tables;
    @Mock private OrderDetailRepository orders;
    @InjectMocks private DineInOrderService dineIn;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        var takeaway = new TakeawayOrderService(null, null, null, orders, null, null, null, null, new TakeawayAccess(networks), null, null);
        var service = new TableOrderService(null, null, dineIn, takeaway);
        mvc = MockMvcBuilders.standaloneSetup(new TableOrderController(service, null),
                        new StoreNetworkSettingsController(networks, mock(OrderSocketNotifications.class)))
                .setControllerAdvice(new GlobalExceptionHandler()).build();
    }

    @Test
    void sharedNetworkCheckReportsTheCurrentClientAndCannotBeCached() throws Exception {
        mvc.perform(get(ORDERS + "/store-access").with(from(INSIDE)))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.allowed").value(true));

        mvc.perform(get(ORDERS + "/store-access").with(from(OUTSIDE)))
                .andExpect(status().isForbidden())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.code").value("STORE_NETWORK_REQUIRED"));
    }

    @Test
    void savingNetworkSettingsImmediatelyUpdatesTheOrderingGate() throws Exception {
        var saved = new AtomicReference<StoreNetworkSettings>();
        when(settings.findById(1)).thenAnswer(call -> Optional.ofNullable(saved.get()));
        when(settings.save(any(StoreNetworkSettings.class))).thenAnswer(call -> {
            StoreNetworkSettings entry = call.getArgument(0);
            saved.set(entry);
            return entry;
        });

        mvc.perform(get(ORDERS + "/store-access").with(from(OUTSIDE))).andExpect(status().isForbidden());
        mvc.perform(put("/api/v1/admin/network-settings").with(from(INSIDE))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"networks\":\"192.168.55.0/24\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.networks[0]").value("192.168.55.0/24"));
        mvc.perform(get(ORDERS + "/store-access").with(from(OUTSIDE))).andExpect(status().isOk());
        mvc.perform(get(ORDERS + "/store-access").with(from(INSIDE))).andExpect(status().isForbidden());
    }

    @Test
    void bothOrderSubmissionsRecheckTheNetworkBeforeWritingAnOrder() throws Exception {
        for (String path : new String[] { "/table", "/takeaway" }) {
            mvc.perform(post(ORDERS + path).with(from(OUTSIDE))
                            .contentType(MediaType.APPLICATION_JSON).content("{\"items\":[]}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("STORE_NETWORK_REQUIRED"));
        }
        verifyNoInteractions(tables, orders);
    }

    @Test
    void changesToTableOrderItemsAlsoRequireTheStoreNetwork() throws Exception {
        mvc.perform(post(ORDERS + "/items/7/toppings").with(from(OUTSIDE))
                        .contentType(MediaType.APPLICATION_JSON).content("[]"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("STORE_NETWORK_REQUIRED"));
        mvc.perform(delete(ORDERS + "/items/7").with(from(OUTSIDE)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("STORE_NETWORK_REQUIRED"));
    }

    private static RequestPostProcessor from(String address) {
        return request -> {
            request.setRemoteAddr(address);
            return request;
        };
    }
}
