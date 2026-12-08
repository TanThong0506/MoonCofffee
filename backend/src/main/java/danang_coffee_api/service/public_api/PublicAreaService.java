package danang_coffee_api.service.public_api;

import danang_coffee_api.dto.response.public_api.AreaDTO;
import danang_coffee_api.dto.response.public_api.CoffeeTableDTO;
import danang_coffee_api.entity.Area;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.repository.AreaRepository;
import danang_coffee_api.repository.CoffeeTableRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PublicAreaService {

    private final AreaRepository areaRepository;
    private final CoffeeTableRepository coffeeTableRepository;

    // 1. Lấy toàn bộ danh sách khu vực kèm danh sách bàn cho Khách
    public List<AreaDTO> getAllAreas() {
        return areaRepository.findAll().stream()
                .map(this::mapToDTO)
                .collect(Collectors.toList());
    }

    // 3. Lấy danh sách bàn theo ID khu vực
    public List<CoffeeTableDTO> getTablesByAreaId(Integer areaId) {
        if (!areaRepository.existsById(areaId)) {
            throw new RuntimeException("Khu vực không tồn tại!");
        }
        
        return coffeeTableRepository.findByAreaIdAndDeletedAtIsNull(areaId).stream()
                .map(this::mapTableToDTO)
                .collect(Collectors.toList());
    }

    // Map Area Entity -> AreaDTO
    private AreaDTO mapToDTO(Area area) {
        AreaDTO dto = new AreaDTO();
        dto.setId(area.getId());
        dto.setName(area.getName());
        dto.setDescription(area.getDescription());
        dto.setImageUrl(area.getImageUrl());

        if (area.getTables() != null) {
            List<CoffeeTableDTO> tableDTOs = area.getTables().stream()
                    .filter(CoffeeTable::isActive)
                    .map(this::mapTableToDTO)
                    .collect(Collectors.toList());
            dto.setTables(tableDTOs);
        }

        return dto;
    }

    // Map CoffeeTable Entity -> CoffeeTableDTO
    private CoffeeTableDTO mapTableToDTO(CoffeeTable table) {
        CoffeeTableDTO dto = new CoffeeTableDTO();
        dto.setId(table.getId());
        dto.setTableName(table.getTableName());
        dto.setCapacity(table.getCapacity());
        dto.setStatus(table.getStatus() != null ? table.getStatus().name() : "AVAILABLE");
        dto.setAreaId(table.getArea() != null ? table.getArea().getId() : null);
        dto.setAreaName(table.getArea() != null ? table.getArea().getName() : null);
        return dto;
    }
}
