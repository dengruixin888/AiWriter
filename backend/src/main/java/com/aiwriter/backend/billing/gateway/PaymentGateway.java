package com.aiwriter.backend.billing.gateway;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Channel protocol boundary. All amounts use the currency's smallest unit. */
public interface PaymentGateway {
    String key();
    void validateConfig(Map<String, String> config);
    PaymentResult create(Account account, PaymentRequest request);
    PaymentResult query(Account account, String orderNo, String tradeNo);
    /** Unverified routing hint only. The selected order snapshot must still verify the complete notification. */
    default String notificationOrderNo(String rawBody) { return null; }
    Notification verify(Account account, String rawBody, Map<String, String> headers);
    RefundResult refund(Account account, RefundRequest request);
    RefundResult queryRefund(Account account, RefundRequest request);
    void cancel(Account account, String orderNo, String tradeNo);

    record Account(UUID id, String key, String name, String currency, List<String> methods, Map<String, String> config) {}
    record PaymentRequest(String orderNo, long amountMinor, String currency, String subject,
                          String method, String notifyUrl, String returnUrl, String clientIp,
                          boolean mobile, String openId) {}
    record PaymentResult(String orderNo, String tradeNo, String status, long amountMinor, String currency,
                         String payUrl, String qrCode, String clientSecret, String intentId, Map<String, Object> extra) {}
    record Notification(String eventId, String orderNo, String tradeNo, String status,
                        long amountMinor, String currency, Map<String, String> metadata) {}
    record RefundRequest(String orderNo, String tradeNo, String refundNo, long amountMinor,
                         String currency, String reason) {}
    record RefundResult(String refundNo, String status, long amountMinor, String currency, String tradeNo) {}
}
