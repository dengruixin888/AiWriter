package com.aiwriter.backend.billing.gateway;

import com.aiwriter.backend.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;

/** Bounded channel transport. Redirects never forward merchant credentials. */
@Component
public class GatewayHttpClient {
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8))
            .followRedirects(HttpClient.Redirect.NEVER).build();

    public record Response(int status, String body, Map<String, List<String>> headers) {}

    public Response send(String method, String url, Map<String, String> headers, String body) {
        try {
            URI uri = URI.create(url);
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getUserInfo() != null)
                throw ApiException.badRequest("INVALID_GATEWAY_URL", "支付渠道地址必须使用 HTTPS");
            var builder = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(20));
            headers.forEach(builder::header);
            builder.method(method, body == null ? HttpRequest.BodyPublishers.noBody() :
                    HttpRequest.BodyPublishers.ofString(body, StandardCharsets.UTF_8));
            var response = client.send(builder.build(), HttpResponse.BodyHandlers.ofInputStream());
            try (InputStream stream = response.body()) {
                byte[] bytes = stream.readNBytes(2 * 1024 * 1024 + 1);
                if (bytes.length > 2 * 1024 * 1024) throw new IllegalStateException("Gateway response too large");
                return new Response(response.statusCode(), new String(bytes, StandardCharsets.UTF_8), response.headers().map());
            }
        } catch (ApiException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ApiException("GATEWAY_UNAVAILABLE", "支付渠道请求中断，请查单确认", HttpStatus.BAD_GATEWAY);
        } catch (Exception e) {
            // Provider bodies and request URLs can contain credentials.
            throw new ApiException("GATEWAY_UNAVAILABLE", "支付渠道暂不可用，请查单确认", HttpStatus.BAD_GATEWAY);
        }
    }
}
