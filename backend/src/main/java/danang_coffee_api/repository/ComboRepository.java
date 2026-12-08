package danang_coffee_api.repository;

import danang_coffee_api.entity.Combo;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ComboRepository extends JpaRepository<Combo, Integer> {

    @Query("SELECT DISTINCT c FROM Combo c LEFT JOIN FETCH c.items i LEFT JOIN FETCH i.product WHERE c.deletedAt IS NULL ORDER BY c.id DESC")
    List<Combo> findAllActiveWithItems();

    @Query("SELECT c FROM Combo c LEFT JOIN FETCH c.items i LEFT JOIN FETCH i.product WHERE c.id = :id AND c.deletedAt IS NULL")
    Optional<Combo> findByIdActiveWithItems(Integer id);

    boolean existsByNameIgnoreCaseAndDeletedAtIsNull(String name);
}