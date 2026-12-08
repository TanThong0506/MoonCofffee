package danang_coffee_api.service.public_api;

import danang_coffee_api.dto.response.public_api.PublicProductResponseDTO;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.util.UriUtils;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static danang_coffee_api.service.public_api.PublicChatService.normalize;
import static danang_coffee_api.service.public_api.PublicChatService.plain;

@Service
@RequiredArgsConstructor
public class PublicChatKnowledge {
    private static final Set<String> COMMON_WORDS = Set.of("toi", "minh", "muon", "mon", "quan", "mua", "goi",
            "nao", "do", "nhat", "den", "cho", "ban", "voi", "co", "nay", "the", "khong", "nen", "mot");
    private static final int MAX_SOURCES = 22;
    private static final Pattern MENU_QUESTION = Pattern.compile("\\b(?:mon|uong|thuc don|ly|size|ngan|nghin|so sanh|huong vi)\\b");
    private static final Pattern TOPPING_QUESTION = Pattern.compile("\\b(?:topping|them gi|them duoc|tran chau|thach|phu them)\\b");
    private final ProductService products;
    private final PublicAreaService areas;
    private final NewsService news;
    private final PublicOrderSupport orderSupport;

    public List<Source> select(String message, String history) {
        var currentTerms = terms(message);
        var previousTerms = terms(history);
        String question = normalize(message);
        boolean menuQuestion = MENU_QUESTION.matcher(question).find();
        return sources(question, normalize(history)).stream().sorted(Comparator.comparingInt((Source source) ->
                        4 * relevance(source, currentTerms) + relevance(source, previousTerms)
                                + (menuQuestion && source.path().startsWith("/product/") ? 2 : 0)).reversed())
                .limit(MAX_SOURCES).toList();
    }

    private List<Source> sources(String question, String history) {
        // Read published data again so a newly hidden item cannot be used in the next answer.
        List<Source> sources = new ArrayList<>();
        areas.getAllAreas().forEach(area -> {
            String name = plain(area.getName(), 80);
            String seats = area.getTables() == null ? "" : area.getTables().stream()
                    .filter(table -> table.getCapacity() != null).map(table -> table.getCapacity().toString())
                    .distinct().collect(Collectors.joining(", "));
            sources.add(new Source(name, "Khu vực " + name + ". " + plain(area.getDescription(), 400)
                    + (seats.isBlank() ? "" : " Các cỡ bàn: " + seats + " chỗ mỗi bàn."), "/"));
        });
        news.getLatestNews(0, 5).getContent().forEach(article -> {
            String title = plain(article.getTitle(), 120);
            String summary = article.getSummary() == null || article.getSummary().isBlank() ? article.getContent() : article.getSummary();
            sources.add(new Source(title, "Tin công khai: " + title + ". " + plain(summary, 520), "/news/" + article.getId()));
        });
        var catalog = products.getAllVisibleProducts(true);
        var categoryCounts = catalog.stream().filter(product -> product.getCategories() != null)
                .flatMap(product -> product.getCategories().stream())
                .collect(Collectors.groupingBy(category -> category.getId(), Collectors.counting()));
        products.getMenuCategories().forEach(category -> {
            String name = plain(category.name(), 80);
            long visible = categoryCounts.getOrDefault(category.id(), 0L);
            String availability = visible == 0 ? "Chưa có món hiển thị trong danh mục này."
                    : "Có " + visible + " món đang hiển thị, gồm cả món có thể hết nguyên liệu.";
            sources.add(new Source(name, "Danh mục: " + name + ". " + availability, "/menu?category=" + category.id()));
        });
        var withToppings = TOPPING_QUESTION.matcher(question).find() ? toppingProducts(catalog, question, history) : Set.<Integer>of();
        catalog.stream().map(product -> catalogSource(product, product.getId() != null && withToppings.contains(product.getId())))
                .forEach(sources::add);
        return sources;
    }

    private Set<Integer> toppingProducts(List<PublicProductResponseDTO> catalog, String question, String history) {
        return catalog.stream().filter(product -> !Boolean.TRUE.equals(product.getIsCombo()) && product.getId() != null)
                .sorted(Comparator.comparingInt((PublicProductResponseDTO product) ->
                        namedIn(product, question) ? 2 : namedIn(product, history) ? 1 : 0).reversed())
                .filter(product -> namedIn(product, question) || namedIn(product, history)).limit(4)
                .map(PublicProductResponseDTO::getId).collect(Collectors.toSet());
    }

    private boolean namedIn(PublicProductResponseDTO product, String message) {
        String name = normalize(product.getName());
        return !name.isEmpty() && (" " + message + " ").contains(" " + name + " ");
    }

    private Source catalogSource(PublicProductResponseDTO product, boolean includeToppings) {
        boolean combo = Boolean.TRUE.equals(product.getIsCombo());
        String name = plain(product.getName(), 120);
        StringBuilder facts = new StringBuilder(combo ? "Combo: " : "Món: ").append(name);
        if (product.getPrice() != null) facts.append(". Giá niêm yết ").append(product.getPrice().toPlainString()).append(" VND");
        if (product.getAvailableQuantity() != null && product.getAvailableQuantity() <= 0) facts.append(". Hết nguyên liệu");
        if (product.getCategories() != null && !product.getCategories().isEmpty()) {
            facts.append(". Danh mục: ").append(product.getCategories().stream()
                    .map(category -> plain(category.getName(), 60)).collect(Collectors.joining(", ")));
        }
        if (product.getSizes() != null && !product.getSizes().isEmpty()) {
            facts.append(". Các size: ").append(product.getSizes().stream().limit(8)
                    .map(size -> plain(size.getSizeName(), 45) + " " + size.getPrice() + " VND"
                            + (Boolean.FALSE.equals(size.getIsAvailable()) ? " (ngưng bán)" : ""))
                    .collect(Collectors.joining(", ")));
        }
        if (combo && product.getComboItems() != null && !product.getComboItems().isEmpty()) {
            facts.append(". Gồm: ").append(product.getComboItems().stream().limit(8)
                    .map(item -> item.getQuantity() + " × " + plain(item.getProductName(), 80)).collect(Collectors.joining(", ")));
        }
        if (combo && product.getAllowVoucher() != null) {
            facts.append(Boolean.TRUE.equals(product.getAllowVoucher())
                    ? ". Cho phép voucher nếu đáp ứng điều kiện của mã" : ". Combo không áp dụng voucher");
        }
        if (product.getTotalReviews() > 0) facts.append(". Điểm trung bình ").append(product.getAverageRating())
                .append("/5, ").append(product.getTotalReviews()).append(" lượt đánh giá");
        if (includeToppings) {
            var toppings = orderSupport.getAvailableToppingsByProduct(product.getId());
            if (toppings.isEmpty()) facts.append(". Món này chưa có topping đang bán");
            else facts.append(". Topping đang bán: ").append(toppings.stream().limit(10)
                    .map(topping -> plain(topping.name(), 60) + " +" + topping.price().toPlainString() + " VND")
                    .collect(Collectors.joining(", ")));
        }
        facts.append(". ").append(plain(product.getDescription(), 360));
        return new Source(name, facts.toString(), "/product/" + UriUtils.encodePathSegment(product.getSlug(), StandardCharsets.UTF_8)
                + (combo ? "?type=combo" : ""));
    }

    private Set<String> terms(String text) {
        return Arrays.stream(normalize(text).split(" ")).filter(word -> word.length() > 1 && !COMMON_WORDS.contains(word))
                .collect(Collectors.toSet());
    }

    private int relevance(Source source, Set<String> terms) {
        Set<String> title = terms(source.title());
        Set<String> body = terms(source.text());
        return terms.stream().mapToInt(term -> title.contains(term) ? 4 : body.contains(term) ? 1 : 0).sum();
    }

    public record Source(String title, String text, String path) {}
}
