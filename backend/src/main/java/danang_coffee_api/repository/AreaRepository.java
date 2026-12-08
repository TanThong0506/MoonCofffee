package danang_coffee_api.repository;

import danang_coffee_api.entity.Area;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional; // 🟢 FIX LỖI MISSING OPTIONAL

@Repository
public interface AreaRepository extends JpaRepository<Area, Integer> {
    
    Optional<Area> findByAreaCode(String areaCode);
}