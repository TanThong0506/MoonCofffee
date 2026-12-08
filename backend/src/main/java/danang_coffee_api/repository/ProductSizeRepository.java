package danang_coffee_api.repository;

import danang_coffee_api.entity.ProductSize;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface ProductSizeRepository extends JpaRepository<ProductSize, Integer> {
    Optional<ProductSize> findByProduct_IdAndSizeNameIgnoreCase(Integer productId, String sizeName);
}