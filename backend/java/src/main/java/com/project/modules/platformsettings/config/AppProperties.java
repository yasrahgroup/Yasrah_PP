package com.project.modules.platformsettings.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.ArrayList;
import java.util.List;

@ConfigurationProperties(prefix = "app")
public class AppProperties {

    private String env = "development";
    private String secretKey;
    private int accessTokenMinutes = 60;
    private int refreshTokenDays = 7;
    private String plantTimezone = "Asia/Dubai";
    private String frontendOrigin = "http://localhost:5173";
    private List<String> allowedOrigins = new ArrayList<>();
    private String qrBaseUrl = "http://localhost:5173/scan";
    private int qrTokenTtlHours = 24;
    private String expoPushUrl = "https://exp.host/--/api/v2/push/send";
    private String expoAccessToken = "";
    private List<String> webhookAllowedHosts = new ArrayList<>();
    private String documentStoragePath = "./storage/documents";

    public String getEnv() {
        return env;
    }

    public void setEnv(String env) {
        this.env = env;
    }

    public String getSecretKey() {
        return secretKey;
    }

    public void setSecretKey(String secretKey) {
        this.secretKey = secretKey;
    }

    public int getAccessTokenMinutes() {
        return accessTokenMinutes;
    }

    public void setAccessTokenMinutes(int accessTokenMinutes) {
        this.accessTokenMinutes = accessTokenMinutes;
    }

    public int getRefreshTokenDays() {
        return refreshTokenDays;
    }

    public void setRefreshTokenDays(int refreshTokenDays) {
        this.refreshTokenDays = refreshTokenDays;
    }

    public String getPlantTimezone() {
        return plantTimezone;
    }

    public void setPlantTimezone(String plantTimezone) {
        this.plantTimezone = plantTimezone;
    }

    public String getFrontendOrigin() {
        return frontendOrigin;
    }

    public void setFrontendOrigin(String frontendOrigin) {
        this.frontendOrigin = frontendOrigin;
    }

    public List<String> getAllowedOrigins() {
        return allowedOrigins;
    }

    public void setAllowedOrigins(List<String> allowedOrigins) {
        this.allowedOrigins = allowedOrigins;
    }

    public String getQrBaseUrl() {
        return qrBaseUrl;
    }

    public void setQrBaseUrl(String qrBaseUrl) {
        this.qrBaseUrl = qrBaseUrl;
    }

    public int getQrTokenTtlHours() {
        return qrTokenTtlHours;
    }

    public void setQrTokenTtlHours(int qrTokenTtlHours) {
        this.qrTokenTtlHours = qrTokenTtlHours;
    }

    public String getExpoPushUrl() {
        return expoPushUrl;
    }

    public void setExpoPushUrl(String expoPushUrl) {
        this.expoPushUrl = expoPushUrl;
    }

    public String getExpoAccessToken() {
        return expoAccessToken;
    }

    public void setExpoAccessToken(String expoAccessToken) {
        this.expoAccessToken = expoAccessToken;
    }

    public List<String> getWebhookAllowedHosts() {
        return webhookAllowedHosts;
    }

    public void setWebhookAllowedHosts(List<String> webhookAllowedHosts) {
        this.webhookAllowedHosts = webhookAllowedHosts;
    }

    public String getDocumentStoragePath() {
        return documentStoragePath;
    }

    public void setDocumentStoragePath(String documentStoragePath) {
        this.documentStoragePath = documentStoragePath;
    }
}
