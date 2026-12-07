package com.project;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModule;
import org.springframework.modulith.core.ApplicationModules;

import java.util.List;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static org.assertj.core.api.Assertions.assertThat;

/**
 * Enforces Spring Modulith module discovery and ArchUnit architectural boundaries.
 */
class ArchitectureTest {

    private static final JavaClasses MAIN_CLASSES = new ClassFileImporter()
            .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
            .importPackages("com.project.modules");

    private static final List<String> ALL_MODULES = List.of(
            "identity", "security", "authorization", "tenancy", "companymanagement",
            "platformadmin", "featuremanagement", "subscriptionmanagement", "auditmanagement",
            "platformsettings", "observability",
            "organization", "crm", "sales", "procurement", "inventory",
            "glassengineering", "production", "projects", "qualitymanagement",
            "finance", "reporting", "estimation", "glass3dstudio", "sitesurvey",
            "infrastructure"
    );

    @Test
    void modulithDiscoversAllPlatformAndBusinessModules() {
        ApplicationModules modules = ApplicationModules.of("com.project.modules");
        assertThat(modules.stream().map(ApplicationModule::getName).sorted().toList())
                .containsExactlyElementsOf(ALL_MODULES.stream().sorted().toList());
    }

    @Test
    void domainLayerMustNotDependOnWebLayer() {
        noClasses()
                .that().resideInAPackage("..domain..")
                .should().dependOnClassesThat().resideInAPackage("..web..")
                .check(MAIN_CLASSES);
    }

    @Test
    void internalPackagesMustNotBeAccessedFromOtherModules() {
        for (String module : ALL_MODULES) {
            noClasses()
                    .that().resideOutsideOfPackage("com.project.modules." + module + "..")
                    .should().dependOnClassesThat().resideInAPackage("com.project.modules." + module + ".internal..")
                    .allowEmptyShould(true)
                    .check(MAIN_CLASSES);
        }
    }

    @Test
    void modulesMustNotDependOnPlatformSettingsInternalOrWeb() {
        noClasses()
                .that().resideOutsideOfPackage("com.project.modules.platformsettings..")
                .should().dependOnClassesThat().resideInAPackage("com.project.modules.platformsettings.web..")
                .allowEmptyShould(true)
                .check(MAIN_CLASSES);
    }

    @Test
    void procurementModuleMustNotAccessOtherModuleRepositories() {
        noClasses()
                .that().resideInAPackage("com.project.modules.procurement..")
                .should().dependOnClassesThat()
                .resideInAnyPackage(
                        "com.project.modules.inventory.infrastructure..",
                        "com.project.modules.sales.infrastructure..",
                        "com.project.modules.production.infrastructure..",
                        "com.project.modules.qualitymanagement.infrastructure..",
                        "com.project.modules.crm.infrastructure..",
                        "com.project.modules.projects.infrastructure..",
                        "com.project.modules.organization.infrastructure..",
                        "com.project.modules.glassengineering.infrastructure..",
                        "com.project.modules.reporting.infrastructure.."
                )
                .check(MAIN_CLASSES);
    }
}
