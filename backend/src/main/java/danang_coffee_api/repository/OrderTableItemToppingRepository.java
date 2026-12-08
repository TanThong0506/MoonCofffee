package danang_coffee_api.repository;

import danang_coffee_api.entity.OrderTableItemTopping;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface OrderTableItemToppingRepository extends JpaRepository<OrderTableItemTopping, Integer> {
    List<OrderTableItemTopping> findByOrderTableItem_Id(Integer orderTableItemId);
    List<OrderTableItemTopping> findByOrderTableItem_IdIn(List<Integer> orderTableItemIds);
}