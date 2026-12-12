package com.project.modules.inventory;

import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.transaction.Transactional;

/**
 * Diagnostic command to check table structure. Only runs with PostgreSQL (production),
 * not H2 (tests) due to PostgreSQL-specific queries (pg_class, pg_namespace).
 */
@Component
@ConditionalOnProperty(name = "spring.datasource.driver-class-name", havingValue = "org.postgresql.Driver")
public class CheckTableCommand implements CommandLineRunner {
    
    @PersistenceContext
    private EntityManager entityManager;
    
    @Override
    @Transactional
    public void run(String... args) {
        try {
            var result = entityManager.createNativeQuery(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE '%stock_adjustment%'"
            ).getResultList();
            System.out.println("=== Tables found: " + result);
            
            // Also check all tables with tenant_id
            var allTables = entityManager.createNativeQuery(
                "SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY c.relname"
            ).getResultList();
            System.out.println("=== All tables count: " + allTables.size());
            for (Object t : allTables) {
                String name = t.toString();
                if (name.contains("stock") || name.contains("adjustment") || name.contains("remnant")) {
                    System.out.println("  Table: " + name);
                }
            }
        } catch (Exception e) {
            System.out.println("Error: " + e.getMessage());
            e.printStackTrace();
        }
    }
}
