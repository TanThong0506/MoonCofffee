package danang_coffee_api.service.customer;

import danang_coffee_api.dto.request.customer.FeedbackRequestDTO;
import danang_coffee_api.dto.response.admin.ReviewableProductSearchResponse.ProductMatch;
import danang_coffee_api.entity.Feedback;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.repository.FeedbackRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.public_api.CloudinaryService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.SliceImpl;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

class CustomerFeedbackProductTest {
    private final FeedbackRepository feedbacks = mock(FeedbackRepository.class);
    private final OrderDetailRepository orders = mock(OrderDetailRepository.class);
    private final CloudinaryService images = mock(CloudinaryService.class);
    private final CustomerFeedbackService service = new CustomerFeedbackService(feedbacks, orders,
            mock(UserRepository.class), mock(EntityManager.class), mock(AuditLogService.class), images);

    private final User customer = User.builder().id(42L).email("customer@example.test").build();

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void productSearchReturnsTheInvoiceForEachMatchAndReportsMoreResults() {
        var page = PageRequest.of(1, 20);
        var match = new ProductMatch(82, 70, "Cà phê", null, "Khách thử nghiệm", null);
        when(feedbacks.searchReviewableProducts("%Cà phê!%!_%", List.of(OrderItemStatus.SERVED, OrderItemStatus.COMPLETED), page))
                .thenReturn(new SliceImpl<>(List.of(match), page, true));

        assertThat(service.searchReviewableProductsForManagement("   ", 0).items()).isEmpty();
        var result = service.searchReviewableProductsForManagement("  Cà phê%_  ", 1);
        assertThat(result.items()).containsExactly(match);
        assertThat(result.hasMore()).isTrue();
    }

    @Test
    void reviewTargetsOnlyTheSelectedInvoiceProductAndStoresItsImage() throws Exception {
        prepareInvoice(customer);
        authenticate(User.builder().id(7L).email("admin@example.test").build());
        var file = new MockMultipartFile("imageFile", "review.png", "image/png", new byte[]{1});
        when(images.uploadImage(file, "feedbacks")).thenReturn("https://example.test/review.png");
        when(feedbacks.save(any(Feedback.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var saved = service.createFeedbackForManagement(review(82), file);

        assertThat(saved.getProductId()).isEqualTo(12);
        assertThat(saved.getComboId()).isNull();
        assertThat(saved.getRating()).isEqualTo(4);
        assertThat(saved.getContent()).isEqualTo("Vị cân bằng");
        assertThat(saved.getImageUrl()).isEqualTo("https://example.test/review.png");
        assertThat(saved.getOrderedItems()).containsExactly("Cà phê x1");
    }

    @Test
    void selectingAnItemOutsideTheInvoiceDoesNotSaveOrUploadAReview() {
        prepareInvoice(customer);
        authenticate(customer);

        assertThatThrownBy(() -> service.createFeedback(review(99)))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("không thuộc hóa đơn");
        verify(feedbacks, never()).save(any(Feedback.class));
        verifyNoInteractions(images);
    }

    private void authenticate(User actor) {
        SecurityContextHolder.getContext().setAuthentication(
                UsernamePasswordAuthenticationToken.authenticated(actor, null, List.of()));
    }

    private void prepareInvoice(User owner) {
        when(orders.findById(70)).thenReturn(Optional.of(OrderDetail.builder()
                .id(70).customer(owner).paymentStatus(PaymentStatus.PAID).build()));
        when(feedbacks.findItemsByOrderDetailId(70)).thenReturn(List.of(
                item(81, 11, "Trà"), item(82, 12, "Cà phê")));
    }

    private static OrderDetailItem item(int id, int productId, String name) {
        return OrderDetailItem.builder().id(id).quantity(1).status(OrderItemStatus.SERVED)
                .product(Product.builder().id(productId).name(name).build()).build();
    }

    private static FeedbackRequestDTO review(int itemId) {
        var request = new FeedbackRequestDTO();
        request.setOrderDetailId(70);
        request.setOrderItemId(itemId);
        request.setRating(4);
        request.setContent("Vị cân bằng");
        return request;
    }
}
