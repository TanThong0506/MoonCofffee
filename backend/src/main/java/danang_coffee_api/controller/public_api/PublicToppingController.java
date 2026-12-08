package danang_coffee_api.controller.public_api;

import danang_coffee_api.dto.response.public_api.PublicProductResponseDTO.ToppingDTO;
import danang_coffee_api.repository.ToppingRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/public/toppings")
@RequiredArgsConstructor
public class PublicToppingController {
    private final ToppingRepository toppingRepository;

    @GetMapping
    public List<ToppingDTO> getAvailableToppings() {
        return toppingRepository.findByDeletedAtIsNullAndIsAvailableTrueAndIsVisibleTrueOrderByNameAsc().stream()
                .map(topping -> ToppingDTO.builder()
                        .id(topping.getId())
                        .name(topping.getName())
                        .price(topping.getPrice())
                        .imageUrl(topping.getImageUrl())
                        .isAvailable(topping.getIsAvailable())
                        .build())
                .toList();
    }
}
