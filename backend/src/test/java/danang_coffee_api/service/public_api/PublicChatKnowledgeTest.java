package danang_coffee_api.service.public_api;

import danang_coffee_api.dto.response.public_api.PublicProductResponseDTO;
import danang_coffee_api.service.public_api.TableOrderService.AvailableToppingItem;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class PublicChatKnowledgeTest {
    private final ProductService products = mock(ProductService.class);
    private final PublicAreaService areas = mock(PublicAreaService.class);
    private final NewsService news = mock(NewsService.class);
    private final PublicOrderSupport orderSupport = mock(PublicOrderSupport.class);

    @Test
    void enrichesThePreviouslyNamedDrinkWithPublishedToppingsForAFollowUp() {
        when(news.getLatestNews(0, 5)).thenReturn(Page.empty());
        when(products.getAllVisibleProducts(true)).thenReturn(List.of(product(17, "Cà phê dừa"), product(23, "Bạc xỉu")));
        when(orderSupport.getAvailableToppingsByProduct(17)).thenReturn(List.of(
                new AvailableToppingItem(2, "Trân châu", BigDecimal.valueOf(5000), null, true)));
        var knowledge = new PublicChatKnowledge(products, areas, news, orderSupport);

        var sources = knowledge.select("Món đó thêm topping gì được?", "Khách: Mình thích cà phê dừa");

        assertThat(sources.getFirst().title()).isEqualTo("Cà phê dừa");
        assertThat(sources.getFirst().text()).contains("Topping đang bán: Trân châu +5000 VND");
        assertThat(sources.get(1).text()).doesNotContain("Trân châu");
    }

    @Test
    void doesNotLookUpToppingsForAnUnrelatedQuestion() {
        when(news.getLatestNews(0, 5)).thenReturn(Page.empty());
        when(products.getAllVisibleProducts(true)).thenReturn(List.of(product(17, "Cà phê dừa")));
        var knowledge = new PublicChatKnowledge(products, areas, news, orderSupport);

        assertThat(knowledge.select("Cà phê dừa có vị gì?", null)).hasSize(1);
        verifyNoInteractions(orderSupport);
    }

    private PublicProductResponseDTO product(int id, String name) {
        return PublicProductResponseDTO.builder().id(id).name(name).slug("mon--" + id).price(BigDecimal.valueOf(35000)).build();
    }
}
