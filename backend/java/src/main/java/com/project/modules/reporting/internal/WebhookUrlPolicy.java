package com.project.modules.reporting.internal;

import com.project.modules.platformsettings.config.AppProperties;
import com.project.modules.platformsettings.domain.exception.BadRequestException;
import org.springframework.stereotype.Component;

import java.net.Inet4Address;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.util.Locale;

@Component
public class WebhookUrlPolicy {
    private final AppProperties properties;

    public WebhookUrlPolicy(AppProperties properties) {
        this.properties = properties;
    }

    public URI validate(String value) {
        try {
            URI uri = URI.create(value).normalize();
            String host = uri.getHost();
            if (!"https".equalsIgnoreCase(uri.getScheme())
                    || host == null
                    || uri.getUserInfo() != null
                    || uri.getFragment() != null
                    || uri.getQuery() != null
                    || uri.getPort() != -1 && uri.getPort() != 443
                    || host.indexOf('.') < 1
                    || host.endsWith(".")
                    || host.toLowerCase(Locale.ROOT).endsWith(".localhost")
                    || host.toLowerCase(Locale.ROOT).endsWith(".local")
                    || host.toLowerCase(Locale.ROOT).endsWith(".internal")
                    || isIpLiteral(host)) {
                throw new BadRequestException("Webhook URL must be an HTTPS URL on a public DNS hostname");
            }
            boolean allowlisted = properties.getWebhookAllowedHosts().stream()
                    .filter(allowed -> allowed != null && !allowed.isBlank())
                    .anyMatch(allowed -> host.equalsIgnoreCase(allowed.trim()));
            if (!allowlisted) {
                throw new BadRequestException("Webhook hostname is not on the configured destination allowlist");
            }
            for (InetAddress address : InetAddress.getAllByName(host)) {
                if (!isPublicAddress(address)) {
                    throw new BadRequestException("Webhook URL must resolve only to public IP addresses");
                }
            }
            return uri;
        } catch (BadRequestException ex) {
            throw ex;
        } catch (IllegalArgumentException | UnknownHostException ex) {
            throw new BadRequestException("Webhook URL is invalid or its hostname cannot be resolved");
        }
    }

    private boolean isIpLiteral(String host) {
        if (host.indexOf(':') >= 0) return true;
        return host.matches("[0-9.]+");
    }

    private boolean isPublicAddress(InetAddress address) {
        if (address.isAnyLocalAddress() || address.isLoopbackAddress()
                || address.isLinkLocalAddress() || address.isSiteLocalAddress()
                || address.isMulticastAddress()) {
            return false;
        }
        byte[] bytes = address.getAddress();
        if (address instanceof Inet4Address) {
            int a = bytes[0] & 0xff;
            int b = bytes[1] & 0xff;
            int c = bytes[2] & 0xff;
            return a != 0 && a != 10 && a != 127 && a < 224
                    && !(a == 100 && b >= 64 && b <= 127)
                    && !(a == 169 && b == 254)
                    && !(a == 172 && b >= 16 && b <= 31)
                    && !(a == 192 && (b == 0 || b == 88 && c == 99 || b == 168))
                    && !(a == 192 && b == 31 && c == 196)
                    && !(a == 192 && b == 52 && c == 193)
                    && !(a == 192 && b == 175 && c == 48)
                    && !(a == 198 && (b == 18 || b == 19 || b == 51 && c == 100))
                    && !(a == 203 && b == 0 && c == 113);
        }
        if (address instanceof Inet6Address) {
            int secondHextet = (bytes[2] & 0xff) << 8 | (bytes[3] & 0xff);
            boolean specialUse = bytes[0] == 0x20 && bytes[1] == 0x01
                    && ((secondHextet & 0xfffe) == 0 || secondHextet == 0x0002
                    || secondHextet == 0x0010 || secondHextet == 0x0db8);
            return (bytes[0] & 0xe0) == 0x20
                    && !(bytes[0] == 0x20 && bytes[1] == 0x02)
                    && !(bytes[0] == 0x3f && bytes[1] == (byte) 0xff)
                    && !specialUse;
        }
        return false;
    }
}
