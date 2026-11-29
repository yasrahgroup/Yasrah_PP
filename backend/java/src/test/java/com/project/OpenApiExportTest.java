package com.project;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class OpenApiExportTest {

    @Autowired private MockMvc mockMvc;

    @Test
    void exportsValidOpenApiSpec() throws Exception {
        MvcResult result = mockMvc.perform(get("/openapi.json"))
                .andExpect(status().isOk())
                .andReturn();
        String json = result.getResponse().getContentAsString();
        assertThat(json).contains("\"/api/v1/auth/login\"");
        assertThat(json).contains("\"/api/v1/sync/push\"");
        assertThat(json).contains("\"/api/v1/notifications\"");

        Path target = Path.of("..", "..", "documentation", "api", "openapi.json").normalize();
        Files.createDirectories(target.getParent());
        Files.writeString(target, json);

        Path contractsTarget = Path.of("..", "..", "contracts", "openapi", "openapi.json").normalize();
        Files.createDirectories(contractsTarget.getParent());
        Files.writeString(contractsTarget, json);
    }
}
