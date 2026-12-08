package danang_coffee_api.entity;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import lombok.*;
import java.util.List;

@Entity
@Table(name = "areas")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Area {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    // Cột 'name' trong MySQL (varchar 100, NOT NULL)
    @Column(name = "name", nullable = false, length = 100)
    private String name;

    // Cột 'area_name' trong MySQL (varchar 255, NOT NULL)
    @Column(name = "area_name", nullable = false, length = 255)
    private String areaName;

    // Cột 'area_code' trong MySQL (varchar 255, NOT NULL)
    @Column(name = "area_code", nullable = false, length = 255)
    private String areaCode;

    @Column(name = "description", length = 500)
    private String description;

    @Column(name = "image_url", length = 255)
    private String imageUrl;

    @OneToMany(mappedBy = "area", cascade = CascadeType.ALL, orphanRemoval = true)
    @JsonIgnoreProperties("area") // Chặn CoffeeTable serialize ngược lại Area
    private List<CoffeeTable> tables;

    @PrePersist
    @PreUpdate
    public void syncAreaNames() {
        // Tự động đồng bộ name và area_name để tránh dính lỗi Field NOT NULL trong MySQL
        if (this.name != null && (this.areaName == null || this.areaName.trim().isEmpty())) {
            this.areaName = this.name;
        } else if (this.areaName != null && (this.name == null || this.name.trim().isEmpty())) {
            this.name = this.areaName;
        }
        
        if (this.areaCode == null || this.areaCode.trim().isEmpty()) {
            this.areaCode = "AREA_" + System.currentTimeMillis() % 10000;
        }
    }
}