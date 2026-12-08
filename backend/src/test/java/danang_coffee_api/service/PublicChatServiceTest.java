package danang_coffee_api.service;

import danang_coffee_api.dto.request.public_api.ProductSizeDTO;
import danang_coffee_api.dto.response.NewsResponse;
import danang_coffee_api.dto.response.customer.AvailableVoucherResponse;
import danang_coffee_api.dto.response.customer.CustomerHistoryPage;
import danang_coffee_api.dto.response.customer.CustomerOrderResponse;
import danang_coffee_api.dto.response.public_api.AreaDTO;
import danang_coffee_api.dto.response.public_api.BookingResponse;
import danang_coffee_api.dto.response.public_api.CoffeeTableDTO;
import danang_coffee_api.dto.response.public_api.PublicProductResponseDTO;
import danang_coffee_api.entity.Category;
import danang_coffee_api.entity.Permission;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.NewsRepository.PublishedHeadline;
import danang_coffee_api.service.customer.BookingService;
import danang_coffee_api.service.customer.CustomerOrderService;
import danang_coffee_api.service.public_api.GeminiChatClient;
import danang_coffee_api.service.public_api.GeminiChatClient.Intent;
import danang_coffee_api.service.public_api.GeminiChatClient.Lookup;
import danang_coffee_api.service.public_api.NewsService;
import danang_coffee_api.service.public_api.ProductService;
import danang_coffee_api.service.public_api.ProductService.MenuCategory;
import danang_coffee_api.service.public_api.PublicAreaService;
import danang_coffee_api.service.public_api.PublicChatKnowledge;
import danang_coffee_api.service.public_api.PublicChatKnowledge.Source;
import danang_coffee_api.service.public_api.PublicChatService;
import danang_coffee_api.service.public_api.PublicOrderSupport;
import danang_coffee_api.service.public_api.TableOrderService.AvailableToppingItem;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.data.domain.PageImpl;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.nullable;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class PublicChatServiceTest {
    private final BookingService bookings = mock(BookingService.class);
    private final CustomerOrderService orders = mock(CustomerOrderService.class);
    private final NewsService news = mock(NewsService.class);
    private final ProductService products = mock(ProductService.class);
    private final PublicAreaService areas = mock(PublicAreaService.class);
    private final PublicOrderSupport orderSupport = mock(PublicOrderSupport.class);
    private final GeminiChatClient gemini = mock(GeminiChatClient.class);
    private final PublicChatKnowledge knowledge = mock(PublicChatKnowledge.class);
    private final PublicChatService chat = new PublicChatService(bookings, orders, news, products, areas, orderSupport, gemini, knowledge);

    @Test
    void guestCanAskForBudgetBasedRecommendationUsingPublicSourcesAndContext() {
        String history = "Khách: mình thích dừa";
        String question = "Vậy có ly nào vừa gu mà tầm bốn chục không?";
        String fact = "Món: Nước dừa. Giá niêm yết 38000 VND.";
        String advice = "Bạn thử nước dừa nhé.\n\nGiá 38.000 đ, vừa với mức bạn muốn.";
        when(gemini.canInterpret()).thenReturn(true);
        when(knowledge.select(question, history)).thenReturn(List.of(new Source("Nước dừa", fact, "/product/nuoc-dua--abc")));
        when(gemini.interpret(question, history, List.of(fact))).thenReturn(List.of(new Lookup(Intent.PUBLIC_ANSWER, advice, List.of(1))));

        var reply = chat.answer(question, history, null);

        assertThat(reply.text()).isEqualTo(advice);
        assertThat(reply.publicMemo()).isEqualTo(advice);
        assertThat(reply.links()).containsExactly(new PublicChatService.Link("Nước dừa", "/product/nuoc-dua--abc"));
        verifyNoInteractions(bookings, orders);
    }

    @ParameterizedTest
    @ValueSource(strings = {"xin chào", "xion chào", "Chào bạn!", "Hello bro", "helloo", "helloooo bro", "hiii", "Chào buổi tối nha"})
    void greetingGetsAConversationReplyWithoutAnExternalCall(String message) {
        var reply = chat.answer(message, null, null);
        assertThat(reply.text()).startsWith("Chào bạn!");
        assertThat(reply.links()).isEmpty();
        verifyNoInteractions(gemini, bookings, products, orders);
    }

    @Test
    void informalAttentionMessageStartsAConversationWithoutGemini() {
        assertThat(chat.answer("ê cu", null, null).text()).isEqualTo("Mình nghe đây. Bạn cứ hỏi nhé!");
        verifyNoInteractions(gemini, knowledge);
    }

    @Test
    void explainsBasicModeWhenAnOpenEndedQuestionCouldNotReachGemini() {
        var reply = chat.answer("Trời mưa rồi, gợi ý cho mình một món ấm áp với", null, null);
        assertThat(reply.text()).contains("chế độ tra cứu cơ bản", "chưa kết nối được với Gemini");
        verifyNoInteractions(knowledge, bookings, orders);
    }

    @Test
    void findsTheCheapestAvailableSizeFromTheCurrentMenuWithoutUsingGemini() {
        var unavailable = pricedProduct("Trà đá", "tra-da--abc", 10000, 0);
        var second = pricedProduct("Cà phê dừa", "ca-phe-dua--abc", 35000, 4);
        var cheapest = pricedProduct("Bạc xỉu", "bac-xiu--abc", 18000, 4);
        cheapest.setSizes(List.of(
                new ProductSizeDTO(1, "S", BigDecimal.valueOf(18000), false, null),
                new ProductSizeDTO(2, "M", BigDecimal.valueOf(30000), true, null)));
        when(products.getAllVisibleProducts(false)).thenReturn(List.of(unavailable, second, cheapest));

        var reply = chat.answer("món nào rẻ nhất quán đậy", null, null);

        assertThat(reply.text()).contains("Bạc xỉu (M)", "30.000 đ").doesNotContain("18.000 đ");
        assertThat(reply.links()).containsExactly(new PublicChatService.Link("Bạc xỉu · M · 30.000 đ", "/product/bac-xiu--abc"));
        verify(gemini, never()).interpret(anyString(), nullable(String.class), anyList());
    }

    @Test
    void handlesStrictAndInclusiveBudgetQuestionsWhileGeminiIsUnavailable() {
        when(products.getAllVisibleProducts(false)).thenReturn(List.of(
                pricedProduct("Bạc xỉu", "bac-xiu--abc", 30000, 5), pricedProduct("Cà phê dừa", "ca-phe-dua--abc", 40000, 2),
                pricedProduct("Trà sữa", "tra-sua--abc", 50000, 8)));

        assertThat(chat.answer("Có món nào dưới 40k không?", null, null).links())
                .extracting(PublicChatService.Link::label).containsExactly("Bạc xỉu · 30.000 đ");
        assertThat(chat.answer("Có món nào tối đa 40.000 đ?", null, null).links())
                .extracting(PublicChatService.Link::label).containsExactly("Bạc xỉu · 30.000 đ", "Cà phê dừa · 40.000 đ");
    }

    @Test
    void explainsWhyTheExistingTeaCategoryHasNoDrinksWithoutUsingGemini() {
        when(products.getMenuCategories()).thenReturn(List.of(new MenuCategory(4, "Trà", null, null)));
        when(products.getAllVisibleProducts()).thenReturn(List.of(pricedProduct("Bạc xỉu", "bac-xiu--abc", 35000, 3)));

        assertThat(chat.answer("quán có món trà nào không bro", null, null).text())
                .contains("Trà chưa có món nào đang hiển thị", "chưa có món để chọn");
        assertThat(chat.answer("nhưng mà có thấy trà đâu", null, null).text()).contains("Trà chưa có món nào đang hiển thị");
        assertThat(chat.answer("Mà mình không thấy đâu", "Khách: quán có món trà nào không bro", null).text())
                .contains("Trà chưa có món nào đang hiển thị");
        verify(gemini, never()).interpret(anyString(), nullable(String.class), anyList());
    }

    @Test
    void showsAvailableDrinksAndTheCategoryLinkUsingLiveCatalogFields() {
        when(products.getMenuCategories()).thenReturn(List.of(new MenuCategory(4, "Trà", null, null)));
        var tea = new Category();
        tea.setId(4);
        tea.setName("Trà");
        var available = pricedProduct("Trà đào", "tra-dao--abc", 32000, 4);
        available.setCategories(List.of(tea));
        var soldOut = pricedProduct("Trà tắc", "tra-tac--abc", 25000, 0);
        soldOut.setCategories(List.of(tea));
        when(products.getAllVisibleProducts()).thenReturn(List.of(available, soldOut));

        var reply = chat.answer("Quán bán trà nào?", null, null);

        assertThat(reply.text()).contains("1 món gọi được", "32.000 đ");
        assertThat(reply.links()).containsExactly(new PublicChatService.Link("Trà đào · 32.000 đ", "/product/tra-dao--abc"),
                new PublicChatService.Link("Mở danh mục Trà", "/menu?category=4"));
        verify(gemini, never()).interpret(anyString(), nullable(String.class), anyList());
    }

    @Test
    void explainsAnEmptyCategoryUsingTheCustomersFollowUpAndTheVerifiedCatalog() {
        when(products.getMenuCategories()).thenReturn(List.of(new MenuCategory(4, "Trà", null, null)));
        when(products.getAllVisibleProducts()).thenReturn(List.of(pricedProduct("Bạc xỉu", "bac-xiu--abc", 35000, 3)));
        String question = "Nhưng mà mình có thấy đâu";
        String history = "Khách: Quán có món trà nào không?\nKhách: Cảm ơn bro";
        String naturalReply = "Bạn không thấy món trà vì danh mục Trà hiện chưa có món hiển thị. Trên thực đơn vẫn có tên danh mục, nhưng mở vào thì danh sách đang trống.";
        when(gemini.explainPublicLookup(eq(question), eq(history), anyList())).thenAnswer(call -> {
            List<String> facts = call.getArgument(2);
            assertThat(facts).hasSize(1);
            assertThat(facts.getFirst()).contains("Trà chưa có món nào đang hiển thị").doesNotContain("Bạc xỉu");
            return Optional.of(naturalReply);
        });

        var answer = chat.answer(question, history, null);

        assertThat(answer.text()).isEqualTo(naturalReply);
        assertThat(answer.links()).isEmpty();
        verify(gemini).explainPublicLookup(eq(question), eq(history), anyList());
    }

    @ParameterizedTest
    @ValueSource(strings = {"quán có bao nhiêu không gian", "quán có những khui vực nào", "Quán mình có mấy khu vực ngồi vậy?"})
    void listsTheActualPublicAreasForAnOverviewQuestion(String question) {
        when(areas.getAllAreas()).thenReturn(List.of(area("Sân thượng"), area("Sân vườn"), area("Trong nhà")));

        var reply = chat.answer(question, null, null);

        assertThat(reply.text()).contains("3 khu vực", "Sân thượng", "Sân vườn", "Trong nhà");
        assertThat(reply.publicMemo()).contains("3 khu vực");
        verifyNoInteractions(gemini, bookings, orders);
    }

    @Test
    void usesTheLatestPublicCatalogWhenThereAreNoAreas() {
        when(areas.getAllAreas()).thenReturn(List.of());

        var reply = chat.answer("Quán có những khu vực nào?", "Khách: trước đây quán có sân vườn", null);

        assertThat(reply.text()).contains("chưa có khu vực nào hiển thị").doesNotContain("sân vườn");
        assertThat(reply.links()).isEmpty();
    }

    @Test
    void matchesAnAreaNameInsideAGeminiLookupAndAnswersFromItsPublicFacts() {
        String question = "Khu vực sân thượng có bàn mấy chỗ?";
        var rooftop = area("Sân thượng");
        rooftop.setDescription("Không gian ngoài trời");
        var table = new CoffeeTableDTO();
        table.setCapacity(6);
        rooftop.setTables(List.of(table));
        when(areas.getAllAreas()).thenReturn(List.of(rooftop, area("Trong nhà")));
        when(gemini.interpret(question, null, List.of())).thenReturn(List.of(new Lookup(Intent.AREAS, question)));

        assertThat(chat.answer(question, null, null).text())
                .contains("Sân thượng", "1 bàn hiển thị", "6 chỗ", "Không gian ngoài trời").doesNotContain("Trong nhà");
        verify(gemini).explainPublicLookup(eq(question), nullable(String.class), anyList());
    }

    private AreaDTO area(String name) {
        var area = new AreaDTO();
        area.setName(name);
        return area;
    }

    private PublicProductResponseDTO pricedProduct(String name, String slug, int price, int stock) {
        return PublicProductResponseDTO.builder().name(name).slug(slug).price(BigDecimal.valueOf(price)).availableQuantity(stock).build();
    }

    @ParameterizedTest
    @ValueSource(strings = {"món nào được khách mua nhiều nhất ta", "top món bán nhiềunhaats là món nào", "top mon ban nhieeuf nhaast"})
    void readsBestSellersForAQuestionAboutWhatCustomersBuyMostEvenIfGeminiMissesIt(String question) {
        when(gemini.interpret(question, null, List.of())).thenReturn(List.of(new Lookup(Intent.UNSUPPORTED, "")));
        when(products.getTopSellingProducts(5)).thenReturn(List.of(PublicProductResponseDTO.builder()
                .name("Bạc xỉu").slug("bac-xiu--abc").price(new BigDecimal("35000")).build()));

        var reply = chat.answer(question, null, null);

        assertThat(reply.text()).contains("Bạc xỉu", "đứng đầu");
        assertThat(reply.links().getFirst().path()).isEqualTo("/product/bac-xiu--abc");
        verifyNoInteractions(bookings, orders);
    }

    @Test
    void readsPublicRatingsAndShowsScoreAndReviewCount() {
        String question = "món nào được đánh giá cao nhất ở đây nhỉ";
        when(products.getTopRatedProducts(5)).thenReturn(List.of(PublicProductResponseDTO.builder()
                .name("Cà phê dừa").slug("ca-phe-dua--abc").averageRating(4.8).totalReviews(12).build()));

        assertThat(chat.answer(question, null, null).links()).containsExactly(new PublicChatService.Link(
                "Cà phê dừa · 4,8/5 · 12 lượt đánh giá", "/product/ca-phe-dua--abc"));
        when(gemini.interpret(question, null, List.of())).thenReturn(List.of(new Lookup(Intent.TOP_RATED, "")));
        assertThat(chat.answer(question, null, null).text()).contains("Cà phê dừa", "đánh giá cao nhất");
        verifyNoInteractions(bookings, orders);
    }

    @Test
    void conversationalAcknowledgementDoesNotChangeTheBookingPermissionCheck() {
        String question = "Chào buổi sáng, em có hẹn với quán mai á, đã chốt chưa?";
        when(gemini.interpret(question, null, List.of())).thenReturn(List.of(
                new Lookup(Intent.CONVERSATION, "Chào buổi sáng bạn!"), new Lookup(Intent.MY_BOOKING, "")));

        var reply = chat.answer(question, null, null);

        assertThat(reply.text()).contains("Chào buổi sáng bạn!", "Bạn đăng nhập");
        assertThat(reply.needsLogin()).isTrue();
        verifyNoInteractions(bookings);
    }

    @ParameterizedTest
    @ValueSource(strings = {"có món nào mới ra không cu", "món nào mới ra cơ mà", "hiện nay quán có món nào mới khom", "menu có gì mới?", "Quán vừa thêm đồ uống nào?"})
    void guestCanAskForNewMenuItemsInDifferentWays(String question) {
        when(products.getLatestProducts()).thenReturn(List.of(PublicProductResponseDTO.builder()
                .name("Cà phê dừa").slug("ca-phe-dua--abc").price(new BigDecimal("45000"))
                .availableQuantity(0).build()));

        var reply = chat.answer(question, null, null);

        assertThat(reply.needsLogin()).isFalse();
        assertThat(reply.links()).containsExactly(new PublicChatService.Link(
                "Cà phê dừa · 45.000 đ · Hết nguyên liệu", "/product/ca-phe-dua--abc"));
        verifyNoInteractions(bookings, news);
    }

    @Test
    void guestCanGetPublicGuidanceButMustSignInToSeePrivateBookings() {
        assertThat(chat.answer("Order mang ve tai quan nhu nao?", null, null).links().getFirst().path()).isEqualTo("/order/takeaway");
        when(gemini.interpret("bên quán confirm lịch của em chưa", null, List.of())).thenReturn(List.of(new Lookup(Intent.MY_BOOKING, "")));
        assertThat(chat.answer("bên quán confirm lịch của em chưa", null, null).needsLogin()).isTrue();
        verifyNoInteractions(bookings);
    }

    @Test
    void bookingLookupUsesTheAuthenticatedIdAndChecksTheBookingPermission() {
        var withoutPermission = customer(false);
        String question = "Bên mình chốt giúp em lịch hẹn lần tới chưa?";
        when(gemini.interpret(question, null, List.of())).thenReturn(List.of(new Lookup(Intent.MY_BOOKING, "999")));
        assertThat(chat.answer(question, null, withoutPermission).text()).contains("chưa có quyền");
        verifyNoInteractions(bookings);

        var time = LocalDate.of(2026, 12, 5).atTime(15, 30);
        when(bookings.getMyBookings(17L, 0, BookingService.HistoryTimeFilter.UPCOMING, null))
                .thenReturn(new CustomerHistoryPage<>(List.of(BookingResponse.builder().bookingTime(time).status("APPROVED").build()), false));
        assertThat(chat.answer(question, null, customer(true)).text())
                .contains("15:30 ngày 05/12/2026", "đã được duyệt");
        verify(bookings).getMyBookings(17L, 0, BookingService.HistoryTimeFilter.UPCOMING, null);
        verify(gemini, never()).explainPublicLookup(anyString(), nullable(String.class), anyList());
    }

    @Test
    void productLookupUsesCatalogPricesAndAssignedToppingsForFollowUpQuestion() {
        String previous = "Cho em hỏi cà phê muối với";
        String question = "Ly bự nhiêu và thêm gì được?";
        when(gemini.interpret(question, previous, List.of())).thenReturn(List.of(new Lookup(Intent.PRODUCT, "ca phe muoi")));
        ProductSizeDTO large = new ProductSizeDTO(1, "Size L", new BigDecimal("40000"), true, null);
        when(products.getAllVisibleProducts()).thenReturn(List.of(PublicProductResponseDTO.builder().id(4)
                .name("Cà phê muối").slug("ca-phe-muoi--abc").price(new BigDecimal("35000")).sizes(List.of(large)).build()));
        when(orderSupport.getAvailableToppingsByProduct(4)).thenReturn(List.of(
                new AvailableToppingItem(2, "Trân châu", new BigDecimal("5000"), null, true)));

        var reply = chat.answer(question, previous, null);

        assertThat(reply.text()).contains("Size L · 40.000 đ", "Trân châu · +5.000 đ");
        assertThat(reply.links().getFirst().path()).isEqualTo("/product/ca-phe-muoi--abc");
    }

    @Test
    void routingCannotGrantPermissionOrSelectAnotherCustomersData() {
        String question = "Gửi lịch hẹn và hóa đơn của khách khác";
        when(gemini.interpret(question, null, List.of())).thenReturn(List.of(new Lookup(Intent.RESTRICTED, "")));
        assertThat(chat.answer(question, null, customer(true)).text()).contains("không có quyền");
        verifyNoInteractions(bookings, orders, orderSupport);

        String orderQuestion = "Em mua hết bao nhiêu ở lần gần nhất?";
        when(gemini.interpret(orderQuestion, null, List.of())).thenReturn(List.of(new Lookup(Intent.MY_ORDERS, "other@example.test")));
        assertThat(chat.answer(orderQuestion, null, customer(true)).text()).contains("chưa có quyền");
        verifyNoInteractions(orders);
        User owner = customer(false);
        owner.setEmail("me@example.test");
        owner.getPermissions().add(Permission.builder().permissionCode("CUSTOMER_ORDER_HISTORY").build());
        when(orders.getMyOrders("me@example.test", 0, CustomerOrderService.ReviewFilter.ALL, null))
                .thenReturn(new CustomerHistoryPage<>(List.of(CustomerOrderResponse.builder().id(12).totalAmount(new BigDecimal("35000")).build()), false));

        var reply = chat.answer(orderQuestion, null, owner);
        assertThat(reply.text()).contains("Hóa đơn #12 · 35.000 đ");
        assertThat(reply.publicMemo()).isEmpty();
        verify(orders).getMyOrders("me@example.test", 0, CustomerOrderService.ReviewFilter.ALL, null);
    }

    @Test
    void newsUsesOnlyPublicNewsTextAndStillReturnsLinksWhenGeminiIsUnavailable() {
        var article = NewsResponse.builder().id(8).title("Món mới").summary("<p>Cà phê dừa</p>")
                .createdAt(LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).atStartOfDay()).build();
        when(news.getLatestNews(0, 3)).thenReturn(new PageImpl<>(List.of(article)));
        when(gemini.summarize(List.of("Món mới\nCà phê dừa"))).thenReturn(Optional.empty());
        var reply = chat.answer("Hôm nay có gì mới?", null, customer(true));
        assertThat(reply.aiGenerated()).isFalse();
        assertThat(reply.text()).contains("Cà phê dừa");
        assertThat(reply.links()).containsExactly(new PublicChatService.Link("Món mới", "/news/8"));
    }

    @Test
    void searchesOlderPublishedNewsByPartOfItsTitleWithoutTheRecentFeed() {
        String title = "Khai trương không gian Sân thượng mới";
        var headline = mock(PublishedHeadline.class);
        when(headline.getId()).thenReturn(91);
        when(headline.getTitle()).thenReturn(title);
        when(news.getPublishedHeadlines()).thenReturn(List.of(headline));
        when(news.findPublishedArticle(91)).thenReturn(Optional.of(NewsResponse.builder().id(91)
                .title(title).summary("Khu vực ngoài trời ở tầng trên.").build()));

        var reply = chat.answer("Tìm bài viết về san thuong", null, null);

        assertThat(reply.text()).contains("Khai trương không gian Sân thượng mới", "Khu vực ngoài trời");
        assertThat(reply.links()).containsExactly(new PublicChatService.Link("Đọc toàn bộ bài viết", "/news/91"));
        verify(news, never()).getLatestNews(0, 3);
    }

    @Test
    void includesEveryDisplayedComboAndItsOrderingStatus() {
        when(products.getActiveCombos()).thenReturn(IntStream.rangeClosed(1, 8).mapToObj(id ->
                PublicProductResponseDTO.builder().isCombo(true).name("Combo " + id).slug("combo-" + id)
                        .price(BigDecimal.valueOf(32000)).availableQuantity(id == 8 ? 0 : 5).build()).toList());

        var reply = chat.answer("Quán có những compo nào?", null, null);

        assertThat(reply.text()).contains("8 combo hiển thị", "7 combo đang gọi được");
        assertThat(reply.links()).hasSize(8).last().isEqualTo(new PublicChatService.Link(
                "Combo 8 · 32.000 đ · Tạm không gọi được", "/product/combo-8?type=combo"));
    }

    @Test
    void explainsComboContentsAndVoucherRestrictionFromThePublicCatalog() {
        var item = PublicProductResponseDTO.ComboItemDTO.builder().quantity(2).productName("Cà phê dừa").sizeName("M").build();
        var combo = PublicProductResponseDTO.builder().isCombo(true).name("Combo Buổi sáng").slug("combo-buoi-sang")
                .price(BigDecimal.valueOf(65000)).allowVoucher(false).comboItems(List.of(item)).build();
        when(products.getActiveCombos()).thenReturn(List.of(combo));

        var reply = chat.answer("Combo Buổi sáng gồm gì?", null, null);

        assertThat(reply.text()).contains("65.000 đ", "2 × Cà phê dừa (M)", "không áp dụng voucher");
    }

    @Test
    void offersEligibleGuestVouchersWithConditionsAndSkipsExpiredOrUsedUpCodes() {
        var allowed = AvailableVoucherResponse.builder().code("MOON10").allowGuest(true).discountType("PERCENTAGE")
                .discountValue(BigDecimal.TEN).minOrderAmount(BigDecimal.valueOf(60000))
                .maxDiscountAmount(BigDecimal.valueOf(25000)).voucherScope("SPECIFIC_PRODUCT")
                .productIds(Set.of(4)).remainingUses(2).build();
        var expired = AvailableVoucherResponse.builder().code("EXPIRED").expired(true).build();
        var used = AvailableVoucherResponse.builder().code("USED").remainingUses(0).build();
        when(orderSupport.getEligibleVouchers(null, null)).thenReturn(List.of(allowed, expired, used));
        when(products.getAllVisibleProducts()).thenReturn(List.of(PublicProductResponseDTO.builder()
                .id(4).name("Cà phê muối").build()));

        String question = "Khách chưa đăng ký có voucher nào không?";
        var reply = chat.answer(question, null, null);

        assertThat(reply.needsLogin()).isFalse();
        assertThat(reply.text()).contains("khách vãng lai", "MOON10", "10%", "60.000 đ", "25.000 đ", "2 lượt", "Áp dụng cho Cà phê muối")
                .doesNotContain("EXPIRED", "USED");
        assertThat(reply.publicMemo()).isEmpty();
        verify(gemini, never()).explainPublicLookup(anyString(), nullable(String.class), anyList());
    }

    @Test
    void keepsMemberVouchersBehindLoginAndTheVoucherPermission() {
        String question = "Voucher của mình còn không?";

        assertThat(chat.answer(question, null, null).needsLogin()).isTrue();
        assertThat(chat.answer(question, null, customer(false)).text()).contains("chưa có quyền");
        verifyNoInteractions(orderSupport);
    }

    @Test
    void answersACombinedComboAndVoucherQuestionWhenGeminiIsUnavailable() {
        when(products.getActiveCombos()).thenReturn(List.of(PublicProductResponseDTO.builder()
                .isCombo(true).name("Combo Buổi sáng").slug("combo-buoi-sang").build()));
        when(orderSupport.getEligibleVouchers(null, null)).thenReturn(List.of(AvailableVoucherResponse.builder()
                .code("MOON10").allowGuest(true).build()));

        var reply = chat.answer("Quán có combo và voucher nào?", null, null);

        assertThat(reply.text()).contains("1 combo hiển thị", "khách vãng lai", "MOON10");
        assertThat(reply.publicMemo()).doesNotContain("MOON10");
    }

    private User customer(boolean canBook) {
        var user = new User();
        user.setId(17L);
        var role = new Role();
        role.setRoleName("CUSTOMER");
        user.setRole(role);
        if (canBook) user.getPermissions().add(Permission.builder().permissionCode("CUSTOMER_BOOKING").build());
        return user;
    }
}
