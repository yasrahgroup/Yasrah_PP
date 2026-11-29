package com.project.modules.companymanagement.application.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.authorization.api.CompanyRoleLookupPort;
import com.project.modules.companymanagement.infrastructure.repository.CompanyRoleRepository;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

@Component
public class CompanyRoleLookupAdapter implements CompanyRoleLookupPort {

    private static final TypeReference<List<String>> LIST_TYPE = new TypeReference<>() {};

    private final CompanyRoleRepository companyRoleRepository;
    private final ObjectMapper objectMapper;

    public CompanyRoleLookupAdapter(CompanyRoleRepository companyRoleRepository, ObjectMapper objectMapper) {
        this.companyRoleRepository = companyRoleRepository;
        this.objectMapper = objectMapper;
    }

    @Override
    public List<String> findRolePermissions(UUID companyRoleId, UUID tenantId) {
        return companyRoleRepository.findByIdAndTenantId(companyRoleId, tenantId)
                .map(role -> {
                    try {
                        return objectMapper.readValue(role.getPermissionsJson(), LIST_TYPE);
                    } catch (Exception e) {
                        return List.<String>of();
                    }
                })
                .orElse(List.of());
    }
}
