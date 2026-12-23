package com.aiwriter.backend.billing.gateway;

import com.aiwriter.backend.common.ApiException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.util.Currency;
import java.util.HexFormat;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.stream.Collectors;

final class InternationalGatewaySupport {
    private InternationalGatewaySupport() {}

    static ObjectMapper strictMapper(ObjectMapper mapper) {
        return mapper.copy().enable(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY)
                .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
                .enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS);
    }

    static JsonNode notificationRoutingPayload(ObjectMapper mapper, String rawBody) {
        if (rawBody == null || rawBody.length() > 1024 * 1024
                || rawBody.getBytes(StandardCharsets.UTF_8).length > 1024 * 1024)
            throw invalid("支付通知超出范围");
        return parse(mapper, rawBody);
    }

    static String notificationOrderNumber(JsonNode node, String name) {
        JsonNode number = node.get(name);
        if (number == null || !number.isTextual() || number.textValue().isBlank() || number.textValue().length() > 64)
            throw invalid("支付通知缺少有效商户订单编号");
        return number.textValue();
    }

    static ApiException invalid(String message) {
        return ApiException.badRequest("INVALID_GATEWAY_DATA", message);
    }

    static ApiException upstream() {
        return new ApiException("GATEWAY_RESPONSE_INVALID", "支付渠道返回异常，请查单确认", HttpStatus.BAD_GATEWAY);
    }

    static ApiException unsupported() {
        return ApiException.badRequest("GATEWAY_OPERATION_UNSUPPORTED", "该支付渠道不支持此操作");
    }

    static ApiException orderNotFound() {
        return ApiException.conflict("GATEWAY_ORDER_NOT_FOUND", "支付渠道尚未找到对应订单");
    }

    static ApiException lookupLimit() {
        return ApiException.conflict("GATEWAY_LOOKUP_LIMIT", "支付渠道查单达到范围限制，请人工查单确认");
    }

    static String required(Map<String, String> values, String key) {
        String value = values == null ? null : values.get(key);
        if (value == null || value.isBlank()) throw invalid("支付渠道缺少配置项 " + key);
        return value.trim();
    }

    static String requiredText(JsonNode node, String key) {
        String value = text(node, key);
        if (value.isBlank()) throw invalid("支付数据缺少必要字段");
        return value;
    }

    static String text(JsonNode node, String key) {
        JsonNode value = node == null ? null : node.get(key);
        return value == null || value.isNull() || !value.isValueNode() ? "" : value.asText();
    }

    static String currency(String value) {
        try {
            String result = value.toUpperCase(java.util.Locale.ROOT);
            if (result.length() != 3 || Currency.getInstance(result).getDefaultFractionDigits() < 0) throw new IllegalArgumentException();
            return result;
        } catch (Exception e) {
            throw invalid("支付币种无效");
        }
    }

    static void sameCurrency(String actual, String expected) {
        if (!currency(actual).equals(currency(expected))) throw invalid("支付币种不匹配");
    }

    static long positiveMinor(JsonNode node, String field) {
        try {
            JsonNode value = node.get(field);
            if (value == null || !value.isIntegralNumber() || !value.canConvertToLong()) throw new IllegalArgumentException();
            long result = value.longValue();
            if (result <= 0) throw new IllegalArgumentException();
            return result;
        } catch (Exception e) {
            throw invalid("支付金额无效");
        }
    }

    static long decimalMinor(String amount, String currency) {
        try {
            int scale = Currency.getInstance(currency(currency)).getDefaultFractionDigits();
            long result = new BigDecimal(amount).movePointRight(scale).longValueExact();
            if (result <= 0) throw new IllegalArgumentException();
            return result;
        } catch (Exception e) {
            throw invalid("支付金额无效");
        }
    }

    static BigDecimal major(long minor, String currency) {
        if (minor <= 0) throw invalid("支付金额无效");
        return BigDecimal.valueOf(minor, Currency.getInstance(currency(currency)).getDefaultFractionDigits());
    }

    static String header(Map<String, String> headers, String key) {
        String result = null;
        for (var entry : headers.entrySet()) {
            if (key.equalsIgnoreCase(entry.getKey())) {
                if (result != null) throw invalid("支付回调头重复");
                result = entry.getValue();
            }
        }
        if (result == null || result.isBlank()) throw invalid("支付回调缺少签名");
        return result;
    }

    static String hmac(String secret, String message) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(message.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw invalid("支付签名配置无效");
        }
    }

    static boolean equalHex(String expected, String actual) {
        try {
            return MessageDigest.isEqual(HexFormat.of().parseHex(expected), HexFormat.of().parseHex(actual));
        } catch (Exception e) {
            return false;
        }
    }

    static void recent(long timestampMillis, Clock clock) {
        long now = clock.millis();
        if (timestampMillis <= 0 || timestampMillis < now - 300_000L || timestampMillis > now + 300_000L)
            throw invalid("支付回调时间戳已失效");
    }

    static String form(Map<String, String> parameters) {
        return new TreeMap<>(parameters).entrySet().stream()
                .map(entry -> encode(entry.getKey()) + "=" + encode(entry.getValue()))
                .collect(Collectors.joining("&"));
    }

    static String encode(String value) { return URLEncoder.encode(value, StandardCharsets.UTF_8); }

    static String safeId(String value) {
        if (value == null || !value.matches("[A-Za-z0-9_-]{1,200}")) throw invalid("支付渠道交易号无效");
        return value;
    }

    static String requestId(String operation, String value) {
        if (value == null || value.isBlank()) throw invalid("缺少支付请求编号");
        return UUID.nameUUIDFromBytes((operation + "\u0000" + value).getBytes(StandardCharsets.UTF_8)).toString();
    }

    static JsonNode parse(ObjectMapper mapper, String body) {
        try {
            JsonNode node = mapper.readTree(body);
            if (node == null || !node.isObject()) throw new IllegalArgumentException();
            return node;
        } catch (Exception e) {
            throw invalid("支付数据格式无效");
        }
    }

    static JsonNode response(ObjectMapper mapper, GatewayHttpClient.Response response) {
        if (response.status() < 200 || response.status() >= 300) throw upstream();
        try { return parse(mapper, response.body()); } catch (ApiException e) { throw upstream(); }
    }

    static String json(ObjectMapper mapper, Object value) {
        try { return mapper.writeValueAsString(value); } catch (Exception e) { throw invalid("支付请求格式无效"); }
    }
}
