package danang_coffee_api.service.public_api;

import danang_coffee_api.dto.response.NewsResponse;
import danang_coffee_api.dto.response.customer.AvailableVoucherResponse;
import danang_coffee_api.dto.response.public_api.AreaDTO;
import danang_coffee_api.dto.response.public_api.CoffeeTableDTO;
import danang_coffee_api.dto.response.public_api.PublicProductResponseDTO;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.NewsRepository.PublishedHeadline;
import danang_coffee_api.service.customer.BookingService;
import danang_coffee_api.service.customer.CustomerOrderService;
import danang_coffee_api.service.public_api.GeminiChatClient.Intent;
import danang_coffee_api.service.public_api.GeminiChatClient.Lookup;
import danang_coffee_api.service.public_api.PublicChatKnowledge.Source;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;
import org.springframework.web.util.UriUtils;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Service
@RequiredArgsConstructor
public class PublicChatService {
    private static final ZoneId SHOP_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter BOOKING_TIME = DateTimeFormatter.ofPattern("HH:mm 'ngày' dd/MM/yyyy");
    private static final Map<String, String> BOOKING_STATUS = Map.of(
            "PENDING", "chờ quán duyệt", "APPROVED", "đã được duyệt", "REJECTED", "đã bị từ chối",
            "CANCEL_REQUESTED", "đang chờ duyệt hủy", "CANCELLED", "đã hủy", "COMPLETED", "đã nhận bàn");
    private static final Pattern DIACRITICS = Pattern.compile("\\p{M}+");
    private static final Pattern SEPARATORS = Pattern.compile("[^a-z0-9]+");
    private static final Pattern SHORT_GREETING = Pattern.compile("(?:(?:x[io]{1,2}n|xni|ixn) )?chao+|h+e+l+o+|h+i+|h+e+y+");
    private static final Pattern SALES_RANKING_QUESTION = Pattern.compile(
            "\\b(?:ban|mua|goi|order)(?: duoc)? nhie+uf?\\s*nha+(?:st|ts?)\\b");
    private static final Pattern MENU_BUDGET = Pattern.compile(
            "\\b(duoi|toi da|khong qua) (\\d{1,3}(?: \\d{3}){1,2}|\\d{1,9})\\s*(nghin|ngan|dong|k|d)?\\b");
    private static final Pattern CATEGORY_DISCOVERY = Pattern.compile("\\b(?:co|con|ban|tim|thay|xem|liet ke|danh muc)\\b");
    private static final Pattern AREA_DIRECTORY_QUESTION = Pattern.compile(
            "^(?:(?:cho (?:minh|em|toi) hoi|minh muon biet|hien|hien tai|hien nay|hien gio|bay gio"
                    + "|o|tai|moon coffee|quan|ben quan|quan minh|co|tong cong) )*"
                    + "(?:(?:bao nhieu|may|so luong) (?:khu vuc|khong gian)|(?:khu vuc|khong gian) nao"
                    + "|(?:danh sach|liet ke|tat ca) (?:cac )?(?:khu vuc|khong gian)"
                    + "|(?:xem )?(?:(?:nhung|cac) )?(?:khu vuc|khong gian))"
                    + "(?: nao| ngoi| cua quan| trong quan| quan| vay| the| bro| ban| nhi| nha| nhe| a)*$");
    private static final Pattern COMBO_LIST_QUESTION = Pattern.compile(
            "^(?:(?:quan|minh|cho minh|muon|xem|liet ke|co|nhung|cac|may|bao nhieu|tat ca|toan bo|danh sach|hien tai|hien nay) )*"
                    + "combo(?: nao| gi| dang co| dang ban| con ban| cua quan| vay| bro| nhi| nha| nhe| a)*$");
    private static final Pattern NEWS_TITLE_QUESTION = Pattern.compile(
            "\\b(?:(?:tim|doc|xem|mo) (?:giup minh )?)?(?:tin cu|bai viet|bai tin|bai bao|tin tuc|tin)"
                    + " (?:co tieu de|co ten|ten la|tieu de|noi ve|ve) (.+)$"
                    + "|\\b(?:tim|doc|xem|mo) (?:giup minh )?(?:tin cu|bai viet|bai tin|bai bao) (.+)$");
    private static final Pattern NEW_MENU_ITEMS = Pattern.compile(
            "\\b(?:mon|do uong|thuc uong|san pham)(?: nao| gi)? (?:moi|vua ra|vua them)\\b"
                    + "|\\b(?:mon|do uong) (?:ra mat|len menu)\\b"
                    + "|\\b(?:thuc don|menu) (?:co gi moi|moi)\\b"
                    + "|\\b(?:moi ra|moi them|vua ra mat|vua them) (?:mon|do uong|thuc uong|san pham)\\b");

    private final BookingService bookings;
    private final CustomerOrderService orders;
    private final NewsService news;
    private final ProductService products;
    private final PublicAreaService areas;
    private final PublicOrderSupport orderSupport;
    private final GeminiChatClient gemini;
    private final PublicChatKnowledge knowledge;

    public Reply answer(String message, String previousQuestion, User customer) {
        String normalized = normalize(message).replaceAll("\\bcompo\\b", "combo");
        Reply socialReply = simpleConversation(normalized);
        if (socialReply != null) return socialReply;
        if (isAreaDirectoryQuestion(normalized)) return rememberPublic(areaDirectory(areas.getAllAreas()));
        if (COMBO_LIST_QUESTION.matcher(normalized).matches()) return rememberPublic(comboAnswer("", normalized));
        var newsTitle = NEWS_TITLE_QUESTION.matcher(normalized);
        if (newsTitle.find()) {
            String title = newsTitle.group(1) != null ? newsTitle.group(1) : newsTitle.group(2);
            return explainPublicResult(message, previousQuestion, newsAnswer(title));
        }
        if (!mentions(" " + normalized + " ", "combo")
                && mentions(" " + normalized + " ", "re nhat", "gia thap nhat", "gia mem nhat", "dat nhat", "mac nhat", "gia cao nhat")) {
            Reply priceReply = menuPriceAnswer(normalized);
            if (priceReply != null) return explainPublicResult(message, previousQuestion, priceReply);
        }
        Reply categoryReply = categoryQuestion(normalized, previousQuestion);
        if (categoryReply != null) return explainPublicResult(message, previousQuestion, categoryReply);
        List<Source> sources = gemini.canInterpret() ? knowledge.select(message, previousQuestion) : List.of();
        var lookups = gemini.interpret(message, previousQuestion, sources.stream().map(Source::text).toList());
        if (lookups.stream().allMatch(lookup -> lookup.intent() == Intent.UNSUPPORTED)) {
            if (!mentions(" " + normalized + " ", "combo")) {
                Reply priceReply = menuPriceAnswer(normalized);
                if (priceReply != null) return explainPublicResult(message, previousQuestion, priceReply);
            }
            return fallback(normalized, customer, lookups.isEmpty());
        }
        var replies = lookups.stream().map(lookup -> runLookup(lookup, normalized, customer, sources)).distinct().toList();
        var response = new Reply(replies.stream().map(Reply::text).collect(Collectors.joining("\n\n")),
                replies.stream().flatMap(result -> result.links().stream()).distinct().toList(),
                replies.stream().anyMatch(Reply::needsLogin), replies.stream().anyMatch(Reply::aiGenerated),
                replies.stream().map(Reply::publicMemo).filter(memo -> !memo.isBlank()).collect(Collectors.joining("\n")));
        return lookups.stream().allMatch(lookup -> isPublicDataLookup(lookup.intent()))
                ? explainPublicResult(message, previousQuestion, response) : response;
    }

    private boolean isPublicDataLookup(Intent intent) {
        return switch (intent) {
            case PRODUCT, MENU, CATEGORY_PRODUCTS, MENU_PRICE, NEW_PRODUCTS, BEST_SELLERS, TOP_RATED, COMBOS, AREAS -> true;
            default -> false;
        };
    }

    private Reply explainPublicResult(String message, String previousQuestion, Reply verified) {
        var facts = new ArrayList<String>();
        facts.add("Kết quả tra cứu hiện tại từ backend: " + verified.text());
        verified.links().stream().map(Link::label).filter(label -> !label.isBlank())
                .limit(12).forEach(label -> facts.add("Mục hiển thị trên website: " + label));
        String text = gemini.explainPublicLookup(message, previousQuestion, facts)
                .map(this::formatPublicAnswer).filter(answer -> !answer.isBlank()).orElse(verified.text());
        return new Reply(text, verified.links(), verified.needsLogin(), verified.aiGenerated(), rememberPublic(verified).publicMemo());
    }

    private Reply runLookup(Lookup lookup, String question, User customer, List<Source> sources) {
        return switch (lookup.intent()) {
            case CONVERSATION -> conversation(lookup.query());
            case PUBLIC_ANSWER -> groundedAnswer(lookup, sources);
            case PRODUCT -> rememberPublic(productDetails(lookup.query()));
            case MENU -> rememberPublic(menu());
            case CATEGORY_PRODUCTS -> {
                var category = findCategory(normalize(lookup.query()), products.getMenuCategories());
                yield category.isPresent()
                        ? rememberPublic(categoryProducts(category.get(), products.getAllVisibleProducts(), false))
                        : reply("Mình chưa thấy danh mục đó trên thực đơn. Bạn cho mình tên loại món đang tìm nhé.");
            }
            case MENU_PRICE -> {
                Reply priceReply = menuPriceAnswer(normalize(lookup.query()));
                yield priceReply == null ? unsupported() : rememberPublic(priceReply);
            }
            case NEW_PRODUCTS -> rememberPublic(latestProducts());
            case BEST_SELLERS -> rememberPublic(bestSellers());
            case TOP_RATED -> rememberPublic(topRated());
            case COMBOS -> rememberPublic(comboAnswer(lookup.query(), question));
            case NEWS -> rememberPublic(newsAnswer(lookup.query()));
            case AREAS -> rememberPublic(listAreas(lookup.query(), question));
            case DINE_IN -> dineIn(customer);
            case TAKEAWAY -> takeaway(customer);
            case BOOKING -> bookingGuide(customer);
            case MY_BOOKING -> bookingStatus(customer);
            case MY_TABLE -> checkedInTable(customer);
            case MY_ORDERS -> orderHistory(customer);
            case VOUCHERS -> vouchers(lookup.query(), question, customer, false);
            case MY_VOUCHERS -> vouchers("", question, customer, true);
            case RESTRICTED -> reply("Bạn không có quyền xem thông tin đó qua chat. Trợ lý chỉ tra cứu dữ liệu công khai và dữ liệu của chính tài khoản đang đăng nhập.");
            case UNSUPPORTED -> unsupported();
        };
    }

    private Reply groundedAnswer(Lookup lookup, List<Source> sources) {
        String text = formatPublicAnswer(lookup.query());
        var links = lookup.sources().stream().map(number -> sources.get(number - 1))
                .map(source -> new Link(source.title(), source.path())).distinct().toList();
        return new Reply(text, links, false, false, text);
    }

    private String formatPublicAnswer(String answer) {
        return answer.lines().map(line -> plain(line, GeminiChatClient.PUBLIC_ANSWER_LIMIT))
                .collect(Collectors.joining("\n")).strip();
    }

    private Reply rememberPublic(Reply reply) {
        String labels = reply.links().stream().map(Link::label).collect(Collectors.joining("; "));
        String memo = labels.isBlank() ? reply.text() : reply.text() + " " + labels;
        return new Reply(reply.text(), reply.links(), reply.needsLogin(), reply.aiGenerated(), plain(memo, 600));
    }

    private Reply simpleConversation(String message) {
        String phrase = message.replaceFirst("(?: (?:ban|bro|ad|nha|nhe|a|em|chi|anh))+$", "");
        if (SHORT_GREETING.matcher(phrase).matches()) phrase = "xin chao";
        return switch (phrase) {
            case "xin chao", "chao", "hello", "hi", "hey", "alo", "chao buoi sang", "chao buoi toi" ->
                    reply("Chào bạn! Mình ở đây để giúp bạn chọn món hoặc lên lịch ghé Moon Coffee. Bạn muốn hỏi gì nè?");
            case "cam on", "cam on nhieu", "thanks", "thank you" ->
                    reply("Không có gì nha! Cần thêm gì bạn cứ nhắn mình.");
            case "tam biet", "bye", "hen gap lai" ->
                    reply("Hẹn gặp bạn tại Moon Coffee!");
            case "cho minh hoi", "cho minh hoi chut", "cho em hoi", "cho em hoi chut", "ban oi", "e", "e cu" ->
                    reply("Mình nghe đây. Bạn cứ hỏi nhé!");
            case "ban la ai", "ban lam duoc gi", "ban giup duoc gi" ->
                    reply("Mình là trợ lý của Moon Coffee. Bạn có thể hỏi về món, khu vực, cách đặt bàn hoặc tra lịch đặt và hóa đơn của mình sau khi đăng nhập.");
            default -> null;
        };
    }

    private Reply conversation(String message) {
        String text = plain(message, 240);
        return text.isBlank() ? reply("Mình nghe đây. Bạn muốn hỏi gì về quán?") : reply(text);
    }

    private Reply fallback(String normalized, User customer, boolean offline) {
        String question = " " + normalized + " ";
        boolean aboutBooking = mentions(question, "dat ban", "dat cho", "lich dat", "giu ban");
        boolean ownBooking = mentions(question, "cua minh", "cua toi", "cua em", "cua to", "cua tao", "da duyet", "duoc duyet", "lich dat sap toi");
        if (aboutBooking && ownBooking) return bookingStatus(customer);
        if (mentions(question, "ban chay") || (SALES_RANKING_QUESTION.matcher(question).find()
                && mentions(question, "mon", "do uong", "thuc uong", "san pham", "top"))) {
            return bestSellers();
        }
        if (mentions(question, "danh gia cao nhat", "danh gia tot nhat", "diem cao nhat", "sao cao nhat", "nhieu sao nhat", "duoc yeu thich nhat")) {
            return topRated();
        }
        if (NEW_MENU_ITEMS.matcher(question).find()) return latestProducts();
        if (mentions(question, "combo")) {
            var combo = rememberPublic(comboAnswer("", normalized));
            if (mentions(question, "va", "hoac", "voi ca") && mentions(question, "voucher", "ma giam gia")) {
                var voucher = vouchers("", normalized, customer, false);
                return new Reply(combo.text() + "\n\n" + voucher.text(), combo.links(), voucher.needsLogin(), false, combo.publicMemo());
            }
            return combo;
        }
        if (mentions(question, "voucher", "ma giam gia", "uu dai", "khuyen mai")) return vouchers("", normalized, customer, false);
        if (mentions(question, "mang ve", "mang di", "takeaway")) return takeaway(customer);
        if (aboutBooking) return bookingGuide(customer);
        if (mentions(question, "co gi moi", "tin moi", "tin tuc", "bang tin", "bai viet")) return latestNews();
        if (mentions(question, "ban da nhan", "ban cua minh")) return checkedInTable(customer);
        if (mentions(question, "khu vuc", "khong gian", "khui vuc")) return rememberPublic(listAreas(normalized, normalized));
        if (mentions(question, "tai ban", "tai quan", "quet qr", "goi mon o ban")) return dineIn(customer);
        if (mentions(question, "thuc don", "menu", "xem mon")) return menu();
        if (offline) {
            return reply("Mình đang dùng chế độ tra cứu cơ bản vì chưa kết nối được với Gemini. Bạn vẫn có thể hỏi về món mới, món bán chạy hoặc đặt bàn.");
        }
        return unsupported();
    }

    private Reply takeaway(User customer) {
        if (isCustomer(customer) && !hasCustomerPermission(customer, "CUSTOMER_TAKEAWAY")) {
            return reply("Tài khoản này hiện chưa có quyền gọi món mang về.");
        }
        return reply("Khi đến quán, bạn mở mục Mang về, chọn món và gửi đơn để nhân viên xác nhận. "
                        + "Bạn thanh toán trước bằng tiền mặt hoặc PayPal rồi đợi nhận món cạnh quầy thu ngân.",
                new Link("Gọi món mang về", "/order/takeaway"));
    }

    private Reply bookingGuide(User customer) {
        String instructions = "Bạn chọn ngày, giờ đến, khu vực và bàn. Bạn có thể đặt món trước. "
                + "Đặt bằng tiền mặt sẽ chờ quán duyệt. Khi đến quán, nhân viên sẽ xác nhận nhận bàn.";
        if (customer == null) return login("Bạn đăng nhập trước để đặt bàn. " + instructions);
        return hasCustomerPermission(customer, "CUSTOMER_BOOKING")
                ? reply(instructions, new Link("Đặt bàn", "/booking"))
                : reply(instructions + " Tài khoản này hiện chưa có quyền đặt bàn.");
    }

    private Reply menu() {
        var available = availableMenuPrices(products.getAllVisibleProducts());
        if (available.isEmpty()) return reply("Mình chưa thấy món nào đang gọi được trên thực đơn.", new Link("Xem thực đơn", "/menu"));
        var names = available.stream().map(PriceOption::product).filter(product -> product.getCategories() != null)
                .flatMap(product -> product.getCategories().stream()).map(category -> plain(category.getName(), 80))
                .filter(name -> !name.isBlank()).distinct().limit(8).toList();
        var links = new ArrayList<Link>(available.stream().limit(4).map(this::priceLink).toList());
        links.add(new Link("Xem toàn bộ thực đơn", "/menu"));
        String groups = names.isEmpty() ? "" : " Các nhóm có món đang bán gồm " + String.join(", ", names) + ".";
        return new Reply("Thực đơn hiện có " + available.size() + " món gọi được." + groups
                + " Mình gửi vài lựa chọn và giá để bạn xem ngay.", links, false, false);
    }

    private Reply categoryQuestion(String normalized, String history) {
        String question = " " + normalized + " ";
        if (!CATEGORY_DISCOVERY.matcher(normalized).find() || MENU_BUDGET.matcher(normalized).find()
                || mentions(question, "dat ban", "lich dat", "hoa don", "diem", "topping", "size", "bao nhieu", "gia", "so sanh",
                "danh gia", "ban chay", "nhieu nhat", "it ngot", "khong duong", "mon moi", "moi ra", "co gi moi",
                "goi y", "thay the", "ngon", "mang ve", "tai ban", "tin tuc", "bai viet", "combo", "voucher", "ma giam gia", "khuyen mai")) return null;

        var categories = products.getMenuCategories();
        var category = findCategory(normalized, categories);
        boolean cannotFind = mentions(question, "khong thay", "chua thay", "co thay", "tim dau", "o dau");
        if (category.isEmpty() && cannotFind && history != null) {
            category = history.lines().filter(line -> line.startsWith("Khách: "))
                    .flatMap(line -> findCategory(normalize(line), categories).stream())
                    .reduce((earlier, latest) -> latest);
        }
        if (category.isEmpty()) return null;

        var catalog = products.getAllVisibleProducts();
        String categoryName = normalize(category.get().name());
        boolean namesSpecificProduct = catalog.stream().map(product -> normalize(product.getName()))
                .anyMatch(name -> name.length() > categoryName.length() && mentions(question, name));
        return namesSpecificProduct ? null : categoryProducts(category.get(), catalog, cannotFind);
    }

    private Optional<ProductService.MenuCategory> findCategory(String question, List<ProductService.MenuCategory> categories) {
        return categories.stream().filter(category -> {
            String name = normalize(category.name());
            return !name.isBlank() && mentions(" " + question + " ", name);
        }).max(Comparator.comparingInt(category -> normalize(category.name()).length()));
    }

    private Reply categoryProducts(ProductService.MenuCategory category, List<PublicProductResponseDTO> catalog, boolean cannotFind) {
        String name = plain(category.name(), 80);
        String categoryPath = "/menu?category=" + category.id();
        var listed = catalog.stream().filter(product -> product.getCategories() != null && product.getCategories().stream()
                .anyMatch(entry -> category.id().equals(entry.getId()))).toList();
        if (listed.isEmpty()) {
            return reply("Hiện danh mục " + name + " chưa có món nào đang hiển thị. Bạn vẫn thấy tên danh mục trên thực đơn, "
                    + "nhưng khi mở vào sẽ chưa có món để chọn.");
        }
        var available = availableMenuPrices(listed);
        if (available.isEmpty()) return reply("Danh mục " + name + " có " + listed.size() + " món hiển thị, nhưng hiện đều chưa gọi được.",
                new Link("Xem danh mục " + name, categoryPath));

        var links = new ArrayList<Link>(available.stream().limit(5).map(this::priceLink).toList());
        links.add(new Link("Mở danh mục " + name, categoryPath));
        String guidance = cannotFind ? " Bạn mở link danh mục bên dưới để tới đúng chỗ." : "";
        return new Reply("Danh mục " + name + " đang có " + available.size() + " món gọi được, giá từ "
                + money(available.getFirst().amount()) + "." + guidance, links, false, false);
    }

    private List<PriceOption> availableMenuPrices(List<PublicProductResponseDTO> products) {
        return products.stream().filter(product -> !Boolean.FALSE.equals(product.getIsAvailable())
                        && !Integer.valueOf(0).equals(product.getAvailableQuantity()))
                .flatMap(product -> priceOptions(product).min(Comparator.comparing(PriceOption::amount)).stream())
                .sorted(Comparator.comparing(PriceOption::amount)).toList();
    }

    private Reply menuPriceAnswer(String normalized) {
        String question = " " + normalized + " ";
        if (!mentions(question, "mon", "do uong", "thuc uong", "nuoc", "ly", "combo", "thuc don", "ca phe", "tra", "banh")
                || mentions(question, "dat ban", "hoa don", "lich dat")) return null;
        String priceTerms = question.replace(" danh gia ", " ");
        boolean highest = mentions(priceTerms, "dat nhat", "mac nhat", "gia cao nhat");
        boolean lowest = mentions(priceTerms, "re nhat", "gia thap nhat", "gia mem nhat");
        var budgetMatch = MENU_BUDGET.matcher(normalized);
        BigDecimal budget = null;
        boolean strictlyBelow = false;
        if (budgetMatch.find()) {
            BigDecimal amount = new BigDecimal(budgetMatch.group(2).replace(" ", ""));
            String unit = budgetMatch.group(3);
            if (unit != null || amount.compareTo(BigDecimal.valueOf(1000)) >= 0) {
                budget = "k".equals(unit) || "ngan".equals(unit) || "nghin".equals(unit) ? amount.movePointRight(3) : amount;
                strictlyBelow = budgetMatch.group(1).equals("duoi");
            }
        }
        if (!lowest && !highest && budget == null) return null;

        boolean combo = mentions(question, "combo");
        var catalog = products.getAllVisibleProducts(combo);
        var categories = catalog.stream().filter(product -> !combo && product.getCategories() != null)
                .flatMap(product -> product.getCategories().stream()).map(category -> normalize(category.getName()))
                .filter(name -> !name.isBlank() && mentions(question, name)).collect(Collectors.toSet());
        Comparator<PriceOption> byAmount = Comparator.comparing(PriceOption::amount);
        if (highest) byAmount = byAmount.reversed();
        var prices = new ArrayList<PriceOption>();
        for (var product : catalog) {
            if (combo != Boolean.TRUE.equals(product.getIsCombo()) || Boolean.FALSE.equals(product.getIsAvailable())
                    || Integer.valueOf(0).equals(product.getAvailableQuantity())) continue;
            if (!categories.isEmpty() && (product.getCategories() == null || product.getCategories().stream()
                    .noneMatch(category -> categories.contains(normalize(category.getName()))))) continue;
            var options = priceOptions(product);
            if (budget != null) {
                BigDecimal limit = budget;
                boolean exclusive = strictlyBelow;
                options = options.filter(option -> exclusive ? option.amount().compareTo(limit) < 0 : option.amount().compareTo(limit) <= 0);
            }
            options.min(byAmount).ifPresent(prices::add);
        }
        prices.sort(byAmount.thenComparing(option -> option.product().getName()));
        if (prices.isEmpty()) return reply("Mình chưa thấy món còn bán phù hợp trên thực đơn.", new Link("Xem thực đơn", "/menu"));

        var first = prices.getFirst();
        if (highest || lowest) {
            String label = plain(first.product().getName(), 120);
            if (first.size() != null && !first.size().isBlank()) label += " (" + first.size() + ")";
            var tied = prices.stream().filter(option -> option.amount().compareTo(first.amount()) == 0).limit(5).map(this::priceLink).toList();
            return new Reply(label + " có giá " + (highest ? "cao nhất" : "thấp nhất") + " trong những món đang bán, "
                    + money(first.amount()) + ".", tied, false, false);
        }
        return new Reply("Mình tìm được các món đang bán " + (strictlyBelow ? "dưới " : "tối đa ") + money(budget) + ".",
                prices.stream().limit(5).map(this::priceLink).toList(), false, false);
    }

    private Stream<PriceOption> priceOptions(PublicProductResponseDTO product) {
        if (product.getSizes() == null || product.getSizes().isEmpty()) {
            return product.getPrice() == null ? Stream.empty() : Stream.of(new PriceOption(product, null, product.getPrice()));
        }
        return product.getSizes().stream().filter(size -> !Boolean.FALSE.equals(size.getIsAvailable()) && size.getPrice() != null)
                .map(size -> new PriceOption(product, plain(size.getSizeName(), 50), size.getPrice()));
    }

    private Link priceLink(PriceOption option) {
        String label = plain(option.product().getName(), 120);
        if (option.size() != null && !option.size().isBlank()) label += " · " + option.size();
        return new Link(label + " · " + money(option.amount()), productLink(option.product()).path());
    }

    private record PriceOption(PublicProductResponseDTO product, String size, BigDecimal amount) {}

    private Reply unsupported() {
        return reply("Mình chưa hiểu ý bạn lắm. Bạn nói thêm một chút để mình giúp đúng việc nhé?");
    }

    private Reply latestProducts() {
        var latest = products.getLatestProducts();
        if (latest.isEmpty()) {
            return reply("Mình chưa tìm thấy món mới đang hiển thị. Bạn có thể mở thực đơn để xem lại nhé.",
                    new Link("Xem thực đơn", "/menu"));
        }
        List<Link> links = latest.stream().map(this::productLink).toList();
        return new Reply("Đây là các món được thêm gần đây nhất vào thực đơn của quán.", links, false, false);
    }

    private Reply bestSellers() {
        var top = products.getTopSellingProducts(5);
        if (top.isEmpty()) return reply("Mình chưa có đủ dữ liệu món đã thanh toán để xếp hạng bán chạy.");
        return new Reply(plain(top.getFirst().getName(), 120) + " đang đứng đầu danh sách món bán chạy của quán.",
                top.stream().map(this::productLink).toList(), false, false);
    }

    private Reply topRated() {
        var top = products.getTopRatedProducts(5);
        if (top.isEmpty()) return reply("Các món trên thực đơn hiện chưa có đánh giá để xếp hạng.");
        return new Reply(plain(top.getFirst().getName(), 120) + " đang có điểm đánh giá cao nhất trên thực đơn.",
                top.stream().map(product -> new Link(plain(product.getName(), 120) + " · "
                        + NumberFormat.getNumberInstance(Locale.forLanguageTag("vi-VN")).format(product.getAverageRating())
                        + "/5 · " + product.getTotalReviews() + " lượt đánh giá", productLink(product).path())).toList(), false, false);
    }

    private Link productLink(PublicProductResponseDTO product) {
        String label = plain(product.getName(), 120);
        if (product.getPrice() != null) {
            boolean hasMultipleSizes = product.getSizes() != null && product.getSizes().size() > 1;
            label += (hasMultipleSizes ? " · từ " : " · ") + money(product.getPrice());
        }
        if (!isOrderable(product)) {
            label += Boolean.TRUE.equals(product.getIsCombo()) ? " · Tạm không gọi được" : " · Hết nguyên liệu";
        }
        return new Link(label, "/product/" + UriUtils.encodePathSegment(product.getSlug(), StandardCharsets.UTF_8)
                + (Boolean.TRUE.equals(product.getIsCombo()) ? "?type=combo" : ""));
    }

    private Reply productDetails(String query) {
        String name = normalize(query);
        if (name.isBlank()) return reply("Bạn cho mình tên món muốn tra cứu nhé.", new Link("Xem thực đơn", "/menu"));
        var catalog = products.getAllVisibleProducts();
        var matches = catalog.stream().filter(product -> normalize(product.getName()).equals(name)).limit(5).toList();
        if (matches.isEmpty()) {
            matches = catalog.stream().filter(product -> normalize(product.getName()).contains(name)).limit(5).toList();
        }
        if (matches.isEmpty()) return reply("Mình chưa tìm thấy món phù hợp trên thực đơn đang hiển thị.", new Link("Xem thực đơn", "/menu"));
        if (matches.size() > 1) return new Reply("Mình tìm thấy vài món phù hợp. Bạn chọn món cần xem nhé.",
                matches.stream().map(this::productLink).toList(), false, false);

        var product = matches.getFirst();
        StringBuilder detail = new StringBuilder(productLink(product).label());
        var description = plain(product.getDescription(), 320);
        if (!description.isBlank()) detail.append("\n").append(description);
        if (product.getSizes() != null && !product.getSizes().isEmpty()) {
            detail.append("\nSize\n").append(product.getSizes().stream().limit(8)
                    .map(size -> plain(size.getSizeName(), 60) + " · " + money(size.getPrice())
                            + (Boolean.FALSE.equals(size.getIsAvailable()) ? " · Ngưng bán" : ""))
                    .collect(Collectors.joining("\n")));
        }
        var toppings = orderSupport.getAvailableToppingsByProduct(product.getId());
        if (toppings.isEmpty()) detail.append("\nMón này chưa có topping đang bán.");
        else detail.append("\nTopping\n").append(toppings.stream().limit(8)
                .map(topping -> plain(topping.name(), 70) + " · +" + money(topping.price())).collect(Collectors.joining("\n")));
        if (toppings.size() > 8) detail.append("\nMở chi tiết món để xem các lựa chọn còn lại.");
        if (product.getTotalReviews() > 0) {
            detail.append("\nĐánh giá ").append(product.getAverageRating()).append("/5 từ ").append(product.getTotalReviews()).append(" lượt.");
        }
        return reply(detail.toString(), new Link("Xem chi tiết món", productLink(product).path()));
    }

    private Reply comboAnswer(String query, String question) {
        var catalog = products.getActiveCombos();
        if (catalog.isEmpty()) return reply("Quán hiện chưa có combo đang hiển thị.");

        String name = normalize(query).replaceFirst("^combo ", "");
        var matches = catalog.stream().filter(combo -> {
            String label = normalize(combo.getName());
            return !label.isBlank() && !label.equals("combo") && (mentions(" " + question + " ", label)
                    || (!name.isBlank() && (label.equals(name) || label.equals("combo " + name))));
        }).toList();
        if (matches.size() == 1) return comboDetails(matches.getFirst());
        if (!matches.isEmpty()) return new Reply("Mình tìm thấy các combo sau theo tên bạn hỏi.",
                matches.stream().map(this::productLink).toList(), false, false);

        boolean cheapest = mentions(" " + question + " ", "re nhat", "gia thap nhat");
        boolean priciest = mentions(" " + question + " ", "dat nhat", "mac nhat", "gia cao nhat");
        if (cheapest || priciest) {
            var byPrice = Comparator.comparing(PublicProductResponseDTO::getPrice);
            return catalog.stream().filter(this::isOrderable).filter(combo -> combo.getPrice() != null)
                    .min(cheapest ? byPrice : byPrice.reversed()).map(this::comboDetails)
                    .orElseGet(() -> reply("Hiện chưa có combo nào gọi được để so sánh giá."));
        }
        if (catalog.size() == 1 && (name.isBlank() || name.equals("combo"))
                && mentions(" " + question + " ", "gom", "co gi", "chi tiet", "ap voucher", "dung voucher", "gia bao nhieu")) {
            return comboDetails(catalog.getFirst());
        }
        long orderable = catalog.stream().filter(this::isOrderable).count();
        String introduction = name.isBlank() || name.equals("combo") || COMBO_LIST_QUESTION.matcher(normalize(query)).matches()
                ? "" : "Mình chưa tìm thấy combo đó theo tên bạn hỏi. ";
        return new Reply(introduction + "Thực đơn hiện có " + catalog.size() + " combo hiển thị, trong đó "
                + orderable + " combo đang gọi được. Giá và tình trạng của từng combo ở bên dưới.",
                catalog.stream().map(this::productLink).toList(), false, false);
    }

    private boolean isOrderable(PublicProductResponseDTO product) {
        return !Boolean.FALSE.equals(product.getIsAvailable())
                && (product.getAvailableQuantity() == null || product.getAvailableQuantity() > 0);
    }

    private Reply comboDetails(PublicProductResponseDTO combo) {
        var link = productLink(combo);
        var details = new ArrayList<String>();
        details.add(link.label());
        String description = plain(combo.getDescription(), 320);
        if (!description.isBlank()) details.add(description);
        if (combo.getComboItems() != null && !combo.getComboItems().isEmpty()) {
            details.add("Gồm " + combo.getComboItems().stream().map(item -> item.getQuantity() + " × "
                    + plain(item.getProductName(), 100) + (item.getSizeName() == null || item.getSizeName().isBlank()
                    ? "" : " (" + plain(item.getSizeName(), 45) + ")")).collect(Collectors.joining(", ")) + ".");
        }
        if (combo.getAllowVoucher() != null) details.add(Boolean.TRUE.equals(combo.getAllowVoucher())
                ? "Combo cho phép dùng voucher nếu đáp ứng điều kiện của mã."
                : "Combo này không áp dụng voucher.");
        return reply(String.join("\n", details), new Link("Xem chi tiết combo", link.path()));
    }

    private boolean isAreaDirectoryQuestion(String question) {
        return AREA_DIRECTORY_QUESTION.matcher(question.replace("khui vuc", "khu vuc")).find();
    }

    private Reply listAreas(String query, String question) {
        String name = normalize(query);
        var catalog = areas.getAllAreas();
        if (catalog.isEmpty() || isAreaDirectoryQuestion(question) || isAreaDirectoryQuestion(name)) {
            return areaDirectory(catalog);
        }
        var namedAreas = catalog.stream().filter(area -> {
            String areaName = normalize(area.getName());
            return !areaName.isBlank() && (mentions(" " + question + " ", areaName)
                    || mentions(" " + name + " ", areaName));
        }).toList();
        if (!namedAreas.isEmpty()) {
            return reply(namedAreas.stream().map(this::areaDescription).collect(Collectors.joining("\n\n")),
                    new Link("Xem không gian quán", "/"));
        }
        if (name.isBlank() || name.equals("tat ca")) return areaDirectory(catalog);
        return reply("Mình chưa tìm thấy khu vực đó theo tên bạn hỏi. " + areaDirectory(catalog).text(),
                new Link("Xem không gian quán", "/"));
    }

    private Reply areaDirectory(List<AreaDTO> catalog) {
        if (catalog.isEmpty()) return reply("Quán hiện chưa có khu vực nào hiển thị trên website.");
        String names = catalog.stream().map(area -> plain(area.getName(), 80)).collect(Collectors.joining(", "));
        return reply("Moon Coffee hiện có " + catalog.size() + " khu vực công khai gồm " + names + ".",
                new Link("Xem không gian quán", "/"));
    }

    private String areaDescription(AreaDTO area) {
        String name = plain(area.getName(), 80);
        String description = plain(area.getDescription(), 220);
        if (area.getTables() != null) {
            name += " · " + area.getTables().size() + " bàn hiển thị";
            int maximum = area.getTables().stream().map(CoffeeTableDTO::getCapacity)
                    .filter(capacity -> capacity != null).max(Integer::compareTo).orElse(0);
            if (maximum > 0) name += " · Bàn lớn nhất " + maximum + " chỗ";
        }
        return description.isBlank() ? name : name + "\n" + description;
    }

    private Reply bookingStatus(User customer) {
        if (customer == null) return login("Bạn đăng nhập để mình kiểm tra lịch đặt của bạn nhé.");
        if (!hasCustomerPermission(customer, "CUSTOMER_BOOKING")) return reply("Tài khoản này hiện chưa có quyền xem lịch đặt bàn.");

        return bookings.getMyBookings(customer.getId(), 0, BookingService.HistoryTimeFilter.UPCOMING, null).items().stream()
                .filter(booking -> booking.getBookingTime() != null)
                .min(Comparator.comparing(booking -> booking.getBookingTime()))
                .map(booking -> reply("Lịch đặt sắp tới của bạn lúc " + BOOKING_TIME.format(booking.getBookingTime()) + " "
                        + BOOKING_STATUS.getOrDefault(booking.getStatus() == null ? "" : booking.getStatus(), "đang được cập nhật") + ".",
                        new Link("Xem lịch đặt", "/booking")))
                .orElseGet(() -> reply("Bạn chưa có lịch đặt sắp tới.", new Link("Mở trang đặt bàn", "/booking")));
    }

    private Reply dineIn(User customer) {
        String instructions = "Bạn quét QR trên bàn, chọn món và gửi đơn. Nhân viên phục vụ sẽ xác nhận trước khi quầy pha chế nhận món.";
        if (isCustomer(customer) && !hasCustomerPermission(customer, "CUSTOMER_DINE_IN")) {
            return reply("Tài khoản này hiện chưa có quyền gọi món tại bàn.", new Link("Xem thực đơn", "/menu"));
        }
        return reply(instructions, new Link("Xem thực đơn", "/menu"));
    }

    private Reply checkedInTable(User customer) {
        if (customer == null) return login("Bạn đăng nhập để xem bàn đã nhận của mình nhé.");
        if (!hasCustomerPermission(customer, "CUSTOMER_BOOKING") || !hasCustomerPermission(customer, "CUSTOMER_DINE_IN")) {
            return reply("Tài khoản này hiện chưa có quyền xem bàn đã nhận.");
        }
        var tables = bookings.getCheckedInTables(customer.getId());
        return tables.isEmpty() ? reply("Chưa có bàn nào được nhân viên xác nhận nhận khách cho tài khoản của bạn.")
                : reply("Bạn có " + tables.size() + " bàn đã được xác nhận nhận khách.", new Link("Xem bàn của tôi", "/order/checked-in"));
    }

    private Reply orderHistory(User customer) {
        if (customer == null) return login("Bạn đăng nhập để xem hóa đơn của mình nhé.");
        if (!hasCustomerPermission(customer, "CUSTOMER_ORDER_HISTORY")) {
            return reply("Tài khoản này hiện chưa có quyền xem lịch sử hóa đơn.");
        }
        var receipts = orders.getMyOrders(customer.getEmail(), 0, CustomerOrderService.ReviewFilter.ALL, null).items();
        if (receipts.isEmpty()) return reply("Bạn chưa có hóa đơn đã thanh toán trong lịch sử.");
        var lines = receipts.stream().limit(5).map(order -> "Hóa đơn #" + order.getId() + " · " + money(order.getTotalAmount())
                + (order.getPaymentTime() == null ? "" : " · " + BOOKING_TIME.format(order.getPaymentTime())))
                .collect(Collectors.joining("\n"));
        return reply("Hóa đơn đã thanh toán gần nhất của bạn\n" + lines, new Link("Mở lịch sử hóa đơn", "/orders"));
    }

    private Reply vouchers(String query, String question, User customer, boolean personal) {
        String phrase = " " + question + " ";
        boolean guestQuestion = mentions(phrase, "khach vang lai", "chua dang ky", "chua dang nhap", "khong co tai khoan");
        boolean ownVouchers = personal || mentions(phrase, "cua minh", "cua toi", "cua em", "cua to");
        boolean member = !guestQuestion && (ownVouchers || isCustomer(customer));
        if (member && customer == null) return login("Bạn đăng nhập để xem voucher dành cho tài khoản của mình nhé.");
        if (member && !hasCustomerPermission(customer, "CUSTOMER_VOUCHER")) {
            return reply("Tài khoản này hiện chưa có quyền xem voucher thành viên.");
        }
        var vouchers = orderSupport.getEligibleVouchers(member ? customer : null, null).stream()
                .filter(voucher -> !voucher.isExpired() && (voucher.getRemainingUses() == null || voucher.getRemainingUses() > 0))
                .toList();
        String audience = member ? "tài khoản của bạn" : "khách vãng lai";
        if (vouchers.isEmpty()) return reply("Hiện chưa có voucher còn hạn và còn lượt dành cho " + audience + ".");
        String code = normalize(query);
        if (!code.isBlank()) {
            var matching = vouchers.stream().filter(voucher -> normalize(voucher.getCode()).equals(code)).toList();
            if (matching.isEmpty()) return reply("Mình chưa thấy mã này trong các voucher còn hạn và còn lượt dành cho " + audience + ".");
            vouchers = matching;
        } else {
            var named = vouchers.stream().filter(voucher -> mentions(" " + question + " ", normalize(voucher.getCode()))).toList();
            if (!named.isEmpty()) vouchers = named;
        }
        boolean needsProductNames = vouchers.stream().anyMatch(voucher -> "SPECIFIC_PRODUCT".equals(voucher.getVoucherScope()));
        Map<Integer, String> productNames = needsProductNames ? products.getAllVisibleProducts().stream()
                .filter(product -> product.getId() != null).collect(Collectors.toMap(PublicProductResponseDTO::getId,
                        product -> plain(product.getName(), 100))) : Map.of();
        var lines = vouchers.stream().map(voucher -> voucherLine(voucher, productNames)).collect(Collectors.joining("\n"));
        return reply("Voucher dành cho " + audience + "\n" + lines
                + "\nQuán kiểm tra lại món, giá trị đơn và lượt còn lại khi bạn áp mã.");
    }

    private String voucherLine(AvailableVoucherResponse voucher, Map<Integer, String> productNames) {
        var details = new ArrayList<String>();
        details.add(plain(voucher.getCode(), 40));
        BigDecimal discount = voucher.getDiscountValue();
        if (discount != null) {
            if ("PERCENTAGE".equals(voucher.getDiscountType())) details.add("Giảm " + discount.stripTrailingZeros().toPlainString() + "%");
            if ("FIXED_AMOUNT".equals(voucher.getDiscountType())) details.add("Giảm " + money(discount));
        }
        if (voucher.getMinOrderAmount() != null && voucher.getMinOrderAmount().signum() > 0) {
            details.add("Từ " + money(voucher.getMinOrderAmount()));
        }
        if (voucher.getMaxDiscountAmount() != null && voucher.getMaxDiscountAmount().signum() > 0) {
            details.add("Tối đa " + money(voucher.getMaxDiscountAmount()));
        }
        if ("SPECIFIC_PRODUCT".equals(voucher.getVoucherScope())) {
            var names = voucher.getProductIds() == null ? List.<String>of() : voucher.getProductIds().stream()
                    .map(productNames::get).filter(name -> name != null && !name.isBlank()).sorted().toList();
            details.add(names.isEmpty() ? "Áp dụng cho món được chỉ định" : "Áp dụng cho " + String.join(", ", names));
        }
        if ("FIRST_REGISTER".equals(voucher.getVoucherScope())) details.add("Dành cho đơn đầu tiên sau khi đăng ký");
        if (voucher.getRemainingUses() != null) details.add("Còn " + voucher.getRemainingUses() + " lượt");
        String description = plain(voucher.getDescription(), 180);
        if (!description.isBlank()) details.add(description);
        return String.join(" · ", details);
    }

    private Reply newsAnswer(String query) {
        String keyword = normalize(query).replaceFirst(" (?:voi|nha|nhe|bro|nhi)$", "");
        if (List.of("", "moi", "moi nhat", "gan day", "hom nay", "tin moi", "tin tuc", "bang tin").contains(keyword)) {
            return latestNews();
        }
        var words = Arrays.asList(keyword.split(" "));
        var matches = news.getPublishedHeadlines().stream()
                .filter(headline -> {
                    String title = " " + normalize(headline.getTitle()) + " ";
                    return words.stream().allMatch(word -> mentions(title, word));
                })
                .sorted(Comparator.comparingInt((PublishedHeadline headline) -> normalize(headline.getTitle()).equals(keyword) ? 0 : 1))
                .limit(8).toList();
        if (matches.isEmpty()) return reply("Mình chưa tìm được bài đã đăng có tiêu đề khớp. Bạn thử gửi một phần tên bài nhé.");
        var first = matches.getFirst();
        if (matches.size() > 1 && !normalize(first.getTitle()).equals(keyword)) {
            return new Reply("Mình tìm thấy các bài đã đăng sau theo tiêu đề bạn hỏi.", matches.stream()
                    .map(headline -> new Link(plain(headline.getTitle(), 120), "/news/" + headline.getId())).toList(), false, false);
        }
        return news.findPublishedArticle(first.getId()).map(article -> reply(publicExcerpt(article),
                new Link("Đọc toàn bộ bài viết", "/news/" + article.getId())))
                .orElseGet(() -> reply("Bài viết này hiện không còn hiển thị trên bảng tin."));
    }

    private Reply latestNews() {
        var published = news.getLatestNews(0, 3).getContent();
        LocalDate today = LocalDate.now(SHOP_ZONE);
        // The current news model stores creation time, with no independent publication timestamp.
        var todayNews = published.stream().filter(entry -> entry.getCreatedAt() != null
                && entry.getCreatedAt().toLocalDate().equals(today)).toList();
        var selected = todayNews.isEmpty() ? published : todayNews;
        if (selected.isEmpty()) return reply("Quán chưa có bài viết công khai.");
        List<Link> links = selected.stream().map(entry -> new Link(plain(entry.getTitle(), 120), "/news/" + entry.getId())).toList();
        if (todayNews.isEmpty()) return new Reply("Hôm nay chưa có bài mới theo ngày tạo trên bảng tin. Bạn có thể xem các bài gần nhất bên dưới.", links, false, false);

        var summary = gemini.summarize(todayNews.stream().map(PublicChatService::publicExcerpt).toList());
        return new Reply(summary.orElseGet(() -> todayNews.stream().map(PublicChatService::publicExcerpt)
                .collect(Collectors.joining("\n\n"))), links, false, summary.isPresent());
    }

    private static String publicExcerpt(NewsResponse entry) {
        String detail = entry.getSummary() != null && !entry.getSummary().isBlank() ? entry.getSummary() : entry.getContent();
        return plain(entry.getTitle(), 120) + "\n" + plain(detail, 550);
    }

    static String plain(String value, int maxLength) {
        if (value == null) return "";
        String text = HtmlUtils.htmlUnescape(value.replaceAll("<[^>]*>", " ")).replaceAll("\\s+", " ").strip();
        return text.substring(0, Math.min(maxLength, text.length()));
    }

    private static String money(BigDecimal amount) {
        return amount == null ? "chưa có giá" : NumberFormat.getIntegerInstance(Locale.forLanguageTag("vi-VN")).format(amount) + " đ";
    }

    static String normalize(String value) {
        if (value == null) return "";
        String decomposed = Normalizer.normalize(value.toLowerCase(Locale.ROOT).replace('đ', 'd'), Normalizer.Form.NFD);
        return SEPARATORS.matcher(DIACRITICS.matcher(decomposed).replaceAll("")).replaceAll(" ").strip();
    }

    private static boolean mentions(String question, String... phrases) {
        for (String phrase : phrases) if (question.contains(" " + phrase + " ")) return true;
        return false;
    }

    private static boolean hasCustomerPermission(User user, String permission) {
        return isCustomer(user) && user.getAuthorities().stream().anyMatch(authority -> permission.equals(authority.getAuthority()));
    }

    private static boolean isCustomer(User user) {
        return user != null && user.getAuthorities().stream().anyMatch(authority -> "ROLE_CUSTOMER".equals(authority.getAuthority()));
    }

    private static Reply reply(String text, Link... links) {
        return new Reply(text, List.of(links), false, false);
    }

    private static Reply login(String text) {
        return new Reply(text, List.of(), true, false);
    }

    public record Link(String label, String path) {}
    public record Reply(String text, List<Link> links, boolean needsLogin, boolean aiGenerated, String publicMemo) {
        public Reply(String text, List<Link> links, boolean needsLogin, boolean aiGenerated) {
            this(text, links, needsLogin, aiGenerated, "");
        }
    }
}
