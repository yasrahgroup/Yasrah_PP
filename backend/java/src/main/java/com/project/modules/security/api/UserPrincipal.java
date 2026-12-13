package com.project.modules.security.api;

import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.*;

public class UserPrincipal implements UserDetails {

    public static final String PERM_PREFIX = "PERM_";

    private final UUID id;
    private final UUID tenantId;
    private final String username;
    private final String fullName;
    private final String passwordHash;
    private final UserRole role;
    private final boolean active;
    private final String department;
    private final String branch;
    private final Set<String> permissions;
    private final boolean permissionsDegraded;

    public UserPrincipal(UserEntity user) {
        this(user, Set.of(), false);
    }

    public UserPrincipal(UserEntity user, Set<String> permissions) {
        this(user, permissions, false);
    }

    public UserPrincipal(UserEntity user, Set<String> permissions, boolean permissionsDegraded) {
        this.id = user.getId();
        this.tenantId = user.getTenantId();
        this.username = user.getUsername();
        this.fullName = user.getFullName();
        this.passwordHash = user.getPasswordHash();
        this.role = user.getRole();
        this.active = user.isActive();
        this.department = user.getDepartment();
        this.branch = user.getBranch();
        this.permissionsDegraded = permissionsDegraded;
        this.permissions = (!permissionsDegraded && permissions != null) ? Set.copyOf(permissions) : Set.of();
    }

    public UUID getId() { return id; }
    public UUID getTenantId() { return tenantId; }
    public String getFullName() { return fullName; }
    public UserRole getRole() { return role; }
    public String getDepartment() { return department; }
    public String getBranch() { return branch; }
    public Set<String> getPermissions() { return permissions; }
    public boolean isPermissionsDegraded() { return permissionsDegraded; }
    public boolean isPlatformSuperAdmin() { return role == UserRole.PLATFORM_SUPER_ADMIN; }
    public boolean isPlatformRole() { return role.isPlatformRole(); }

    public boolean hasPermissionCode(String code) {
        if (permissionsDegraded || code == null || code.isBlank()) {
            return false;
        }
        String normalized = code.trim().toUpperCase();
        return permissions.contains(code)
                || permissions.contains(normalized)
                || permissions.contains(normalized.replace('.', '_'))
                || permissions.contains(normalized.replace('_', '.'));
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        List<GrantedAuthority> list = new ArrayList<>(1 + permissions.size());
        list.add(new SimpleGrantedAuthority("ROLE_" + role.name()));
        for (String p : permissions) {
            list.add(new SimpleGrantedAuthority(PERM_PREFIX + p));
        }
        return list;
    }

    @Override
    public String getPassword() { return passwordHash; }

    @Override
    public String getUsername() { return username; }

    @Override
    public boolean isAccountNonExpired() { return true; }

    @Override
    public boolean isAccountNonLocked() { return active; }

    @Override
    public boolean isCredentialsNonExpired() { return true; }

    @Override
    public boolean isEnabled() { return active; }
}
