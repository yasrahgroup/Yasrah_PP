package com.project;

import com.project.modules.crm.domain.model.CustomerEntity;
import com.project.modules.crm.infrastructure.repository.CustomerRepository;
import com.project.modules.glassengineering.domain.model.ProductEntity;
import com.project.modules.glassengineering.infrastructure.repository.ProductRepository;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.organization.domain.model.StageEnum;
import com.project.modules.organization.domain.model.WorkCenterEntity;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.projects.domain.model.ProjectEntity;
import com.project.modules.projects.infrastructure.repository.ProjectRepository;

import com.project.modules.tenancy.api.TenantContext;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

@Component
public class TestDataHelper {

    private final UserRepository userRepository;
    private final CustomerRepository customerRepository;
    private final ProjectRepository projectRepository;
    private final ProductRepository productRepository;
    private final WorkCenterRepository workCenterRepository;
    private final PasswordEncoder passwordEncoder;

    public TestDataHelper(
            UserRepository userRepository,
            CustomerRepository customerRepository,
            ProjectRepository projectRepository,
            ProductRepository productRepository,
            WorkCenterRepository workCenterRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.userRepository = userRepository;
        this.customerRepository = customerRepository;
        this.projectRepository = projectRepository;
        this.productRepository = productRepository;
        this.workCenterRepository = workCenterRepository;
        this.passwordEncoder = passwordEncoder;
    }

    public UserEntity ensureUser(String username, String fullName, String rawPassword, UserRole role) {
        return userRepository.findByUsername(username).orElseGet(() -> {
            UserEntity u = new UserEntity();
            if (!role.isPlatformRole()) {
                u.setTenantId(TenantContext.DEFAULT_TENANT_ID);
            }
            u.setUsername(username);
            u.setFullName(fullName);
            u.setPasswordHash(passwordEncoder.encode(rawPassword));
            u.setRole(role);
            u.setActive(true);
            return userRepository.saveAndFlush(u);
        });
    }

    public CustomerEntity ensureCustomer(String code, String name) {
        return customerRepository.findByCode(code).orElseGet(() -> {
            CustomerEntity c = new CustomerEntity();
            c.setCode(code);
            c.setName(name);
            return customerRepository.saveAndFlush(c);
        });
    }

    public ProjectEntity ensureProject(CustomerEntity customer, String code, String name) {
        ProjectEntity p = new ProjectEntity();
        p.setCustomerId(customer.getId());
        p.setCode(code);
        p.setName(name);
        return projectRepository.saveAndFlush(p);
    }

    public ProductEntity ensureDguProduct() {
        return productRepository.findByCode("DGU").orElseGet(() -> {
            ProductEntity p = new ProductEntity();
            p.setCode("DGU");
            p.setName("Double Glazed Unit (DGU)");
            p.setProductType("INSULATED_GLASS");
            p.setLitesPerUnit(2);
            p.setRoutingStages(List.of(
                    Map.of("sequence", 1, "stage", "CUTTING", "work_center_code", "WC-CUT-01", "qty_type", "LITE"),
                    Map.of("sequence", 2, "stage", "GRINDING", "work_center_code", "WC-EDG-01", "qty_type", "LITE"),
                    Map.of("sequence", 3, "stage", "TEMPERING", "work_center_code", "WC-TMP-01", "qty_type", "LITE"),
                    Map.of("sequence", 4, "stage", "ASSEMBLY", "work_center_code", "WC-IGU-01", "qty_type", "UNIT"),
                    Map.of("sequence", 5, "stage", "QC", "work_center_code", "WC-QC-01", "qty_type", "UNIT"),
                    Map.of("sequence", 6, "stage", "PACKING", "work_center_code", "WC-PACK-01", "qty_type", "UNIT")
            ));
            return productRepository.saveAndFlush(p);
        });
    }

    public void ensureStandardWorkCenters() {
        createWcIfMissing("WC-CUT-01", "Glass Cutting", StageEnum.CUTTING);
        createWcIfMissing("WC-EDG-01", "Edge Grinding", StageEnum.GRINDING);
        createWcIfMissing("WC-TMP-01", "Tempering Furnace", StageEnum.TEMPERING);
        createWcIfMissing("WC-IGU-01", "IGU Assembly", StageEnum.ASSEMBLY);
        createWcIfMissing("WC-QC-01", "Quality Control", StageEnum.QC);
        createWcIfMissing("WC-PACK-01", "Packing & Dispatch", StageEnum.PACKING);
    }

    private void createWcIfMissing(String code, String name, StageEnum stage) {
        workCenterRepository.findByCode(code).orElseGet(() -> {
            WorkCenterEntity wc = new WorkCenterEntity();
            wc.setCode(code);
            wc.setName(name);
            wc.setStage(stage);
            wc.setActive(true);
            return workCenterRepository.saveAndFlush(wc);
        });
    }
}
