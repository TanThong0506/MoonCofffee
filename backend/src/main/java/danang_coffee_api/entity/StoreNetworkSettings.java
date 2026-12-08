package danang_coffee_api.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "store_network_settings")
@Getter
@Setter
@NoArgsConstructor
public class StoreNetworkSettings {
    @Id
    private Integer id;

    @Column(name = "network_rules", length = 2048, nullable = false)
    private String networkRules;
}
