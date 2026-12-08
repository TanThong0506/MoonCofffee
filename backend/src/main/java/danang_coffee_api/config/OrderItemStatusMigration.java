package danang_coffee_api.config;

import java.util.List;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import lombok.RequiredArgsConstructor;

@Component
@RequiredArgsConstructor
class OrderItemStatusMigration implements ApplicationRunner {
    private static final List<String> ITEM_TABLES = List.of("order_table_items", "order_detail_items");
    private static final String NEW_STATUS = "'AWAITING_CONFIRMATION'";
    private final JdbcTemplate jdbc;

    @Override
    public void run(ApplicationArguments args) {
        String database = jdbc.execute((ConnectionCallback<String>) connection ->
                connection.getMetaData().getDatabaseProductName());
        if (!"MySQL".equalsIgnoreCase(database) && !"MariaDB".equalsIgnoreCase(database)) {
            return;
        }

        for (String table : ITEM_TABLES) {
            jdbc.query("""
                    SELECT COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT
                    FROM INFORMATION_SCHEMA.COLUMNS
                    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = 'status' AND DATA_TYPE = 'enum'
                    """, (result, row) -> new StatusColumn(result.getString(1), "YES".equals(result.getString(2)),
                    result.getString(3)), table).stream().findFirst().ifPresent(column -> addStatus(table, column));
        }
    }

    private void addStatus(String table, StatusColumn column) {
        if (column.type().contains(NEW_STATUS)) {
            return;
        }
        // Keep the order of existing enum members so stored enum values retain their meaning.
        if (!column.type().matches("(?i)enum\\('[A-Z_]+'(?:,'[A-Z_]+')*\\)")) {
            throw new IllegalStateException("Unsupported order item status column on " + table);
        }
        String defaultValue = column.defaultValue();
        String defaultClause = "";
        if (defaultValue != null && !"NULL".equalsIgnoreCase(defaultValue)) {
            String literal = defaultValue.startsWith("'") ? defaultValue : "'" + defaultValue + "'";
            if (!literal.matches("'[A-Z_]+'")) {
                throw new IllegalStateException("Unsupported default order item status on " + table);
            }
            defaultClause = " DEFAULT " + literal;
        }
        String extendedType = column.type().substring(0, column.type().length() - 1) + "," + NEW_STATUS + ")";
        jdbc.execute("ALTER TABLE " + table + " MODIFY COLUMN status " + extendedType
                + (column.nullable() ? " NULL" : " NOT NULL") + defaultClause);
    }

    private record StatusColumn(String type, boolean nullable, String defaultValue) {}
}
