package com.aiwriter.backend.billing.gateway;

import com.aiwriter.backend.common.ApiException;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.Signature;
import java.security.cert.CertificateFactory;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.io.ByteArrayInputStream;
import java.util.Base64;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

/** Protocol primitives used by the Alipay and WeChat Pay adapters. */
final class CnGatewayCrypto {
    private CnGatewayCrypto() {}

    static String required(Map<String, String> config, String name) {
        String value = config.getOrDefault(name, "").trim();
        if (value.isEmpty()) throw ApiException.badRequest("PAYMENT_CONFIG_INVALID", "支付渠道缺少配置 " + name);
        return value;
    }

    static PrivateKey privateKey(String pem) {
        try {
            boolean pkcs1 = pem.contains("BEGIN RSA PRIVATE KEY");
            byte[] der = decodeKey(pem);
            if (pkcs1) {
                byte[] algorithm = {0x30, 0x0d, 0x06, 0x09, 0x2a, (byte) 0x86, 0x48, (byte) 0x86,
                        (byte) 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00};
                byte[] value = join(new byte[]{0x02, 0x01, 0x00}, algorithm, tlv((byte) 0x04, der));
                der = tlv((byte) 0x30, value);
            }
            return KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(der));
        } catch (Exception e) {
            throw ApiException.badRequest("PAYMENT_CONFIG_INVALID", "支付渠道 RSA 私钥格式无效");
        }
    }

    static PublicKey publicKey(String pem) {
        try {
            if (pem.contains("BEGIN CERTIFICATE")) {
                return CertificateFactory.getInstance("X.509")
                        .generateCertificate(new ByteArrayInputStream(pem.getBytes(StandardCharsets.US_ASCII))).getPublicKey();
            }
            return KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(decodeKey(pem)));
        } catch (Exception e) {
            throw ApiException.badRequest("PAYMENT_CONFIG_INVALID", "支付渠道 RSA 公钥格式无效");
        }
    }

    private static byte[] decodeKey(String pem) {
        return Base64.getDecoder().decode(pem.replaceAll("-----[^-]+-----", "").replaceAll("\\s", ""));
    }

    private static byte[] join(byte[]... values) {
        int length = 0;
        for (byte[] value : values) length += value.length;
        byte[] result = new byte[length];
        int offset = 0;
        for (byte[] value : values) { System.arraycopy(value, 0, result, offset, value.length); offset += value.length; }
        return result;
    }

    private static byte[] tlv(byte tag, byte[] value) {
        int size = value.length;
        byte[] length = size < 128 ? new byte[]{(byte) size} : size < 256 ?
                new byte[]{(byte) 0x81, (byte) size} : new byte[]{(byte) 0x82, (byte) (size >> 8), (byte) size};
        return join(new byte[]{tag}, length, value);
    }

    static String sign(String message, String privateKey) {
        try {
            Signature signer = Signature.getInstance("SHA256withRSA");
            signer.initSign(privateKey(privateKey));
            signer.update(message.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(signer.sign());
        } catch (ApiException e) { throw e; }
        catch (Exception e) { throw failure("GATEWAY_SIGNATURE_ERROR", "支付渠道请求签名失败"); }
    }

    static void verify(String message, String signature, String publicKey) {
        try {
            Signature verifier = Signature.getInstance("SHA256withRSA");
            verifier.initVerify(publicKey(publicKey));
            verifier.update(message.getBytes(StandardCharsets.UTF_8));
            if (!verifier.verify(Base64.getDecoder().decode(signature))) throw new IllegalArgumentException();
        } catch (Exception e) { throw new ApiException("INVALID_SIGNATURE", "支付渠道签名校验失败", HttpStatus.UNAUTHORIZED); }
    }

    static String canonical(Map<String, String> values, boolean notification) {
        return new TreeMap<>(values).entrySet().stream()
                .filter(entry -> !entry.getKey().equals("sign") && (!notification || !entry.getKey().equals("sign_type")))
                .filter(entry -> entry.getValue() != null && !entry.getValue().isEmpty())
                .map(entry -> entry.getKey() + "=" + entry.getValue()).collect(Collectors.joining("&"));
    }

    static String form(Map<String, String> values) {
        return new TreeMap<>(values).entrySet().stream().map(entry -> encode(entry.getKey()) + "=" + encode(entry.getValue()))
                .collect(Collectors.joining("&"));
    }

    static String encode(String value) { return URLEncoder.encode(value, StandardCharsets.UTF_8); }

    static long minor(String value) {
        try {
            long amount = new BigDecimal(value).movePointRight(2).longValueExact();
            if (amount <= 0) throw new ArithmeticException();
            return amount;
        } catch (Exception e) { throw failure("INVALID_GATEWAY_RESPONSE", "支付渠道金额无效"); }
    }

    static String major(long value) {
        if (value <= 0) throw ApiException.badRequest("INVALID_AMOUNT", "支付金额必须大于零");
        return BigDecimal.valueOf(value, 2).toPlainString();
    }

    static JsonNode json(ObjectMapper mapper, String value) {
        try (JsonParser parser = mapper.createParser(value)) {
            parser.enable(JsonParser.Feature.STRICT_DUPLICATE_DETECTION);
            return mapper.readTree(parser);
        }
        catch (Exception e) { throw failure("INVALID_GATEWAY_RESPONSE", "支付渠道响应格式无效"); }
    }

    static String json(ObjectMapper mapper, Object value) {
        try { return mapper.writeValueAsString(value); }
        catch (Exception e) { throw failure("GATEWAY_REQUEST_ERROR", "支付渠道请求格式无效"); }
    }

    static String rawObject(ObjectMapper mapper, String json, String name) {
        try (JsonParser parser = mapper.createParser(json)) {
            while (parser.nextToken() != null) {
                if (parser.currentToken() == JsonToken.FIELD_NAME && parser.currentName().equals(name)) {
                    if (parser.nextToken() != JsonToken.START_OBJECT) break;
                    int start = Math.toIntExact(parser.currentTokenLocation().getCharOffset());
                    parser.skipChildren();
                    int end = Math.toIntExact(parser.currentLocation().getCharOffset());
                    return json.substring(start, end);
                }
            }
        } catch (Exception ignored) {}
        throw failure("INVALID_GATEWAY_RESPONSE", "支付渠道响应缺少签名对象");
    }

    static String text(JsonNode node, String name) {
        JsonNode value = node == null ? null : node.get(name);
        if (value == null || !value.isTextual() || value.asText().isBlank())
            throw failure("INVALID_GATEWAY_RESPONSE", "支付渠道响应缺少必要字段");
        return value.asText();
    }

    static void currency(String currency) {
        if (!"CNY".equals(currency)) throw ApiException.badRequest("UNSUPPORTED_CURRENCY", "当前支付渠道仅支持 CNY");
    }

    static ApiException failure(String code, String message) { return new ApiException(code, message, HttpStatus.BAD_GATEWAY); }
}
