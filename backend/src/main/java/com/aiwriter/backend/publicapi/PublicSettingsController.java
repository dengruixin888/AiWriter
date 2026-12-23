package com.aiwriter.backend.publicapi;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/settings")
public class PublicSettingsController {
    @org.springframework.beans.factory.annotation.Autowired(required=false)
    private com.aiwriter.backend.billing.service.PaymentProviderService paymentProviders;
    @Value("${aiwriter.auth.require-email-verification:false}")
    private boolean emailVerification;
    @Value("${aiwriter.billing.enabled:false}")
    private boolean billingEnabled;

    @GetMapping("/public")
    public Map<String, Object> publicSettings() {
        boolean billingEnabled = paymentProviders == null ? this.billingEnabled : paymentProviders.enabled();
        return Map.ofEntries(
                Map.entry("registration_enabled", true),
                Map.entry("email_verify_enabled", emailVerification),
                Map.entry("force_email_on_third_party_signup", false),
                Map.entry("registration_email_suffix_whitelist", List.of()),
                Map.entry("promo_code_enabled", false),
                Map.entry("password_reset_enabled", true),
                Map.entry("invitation_code_enabled", false),
                Map.entry("login_agreement_enabled", false),
                Map.entry("login_agreement_documents", List.of()),
                Map.entry("turnstile_enabled", false),
                Map.entry("passkey_enabled", false),
                Map.entry("turnstile_site_key", ""),
                Map.entry("site_name", "AiWriter"),
                Map.entry("site_logo", "/logo.svg"),
                Map.entry("site_subtitle", "AI 长篇网文写作管理台"),
                Map.entry("api_base_url", "/api/v1"),
                Map.entry("contact_info", ""),
                Map.entry("doc_url", ""),
                Map.entry("home_content", ""),
                Map.entry("compact_home_enabled", true),
                Map.entry("hide_ccs_import_button", true),
                Map.entry("payment_enabled", billingEnabled),
                Map.entry("risk_control_enabled", false),
                Map.entry("table_default_page_size", 20),
                Map.entry("table_page_size_options", List.of(20, 50, 100)),
                Map.entry("custom_menu_items", List.of()),
                Map.entry("custom_endpoints", List.of()),
                Map.entry("linuxdo_oauth_enabled", false),
                Map.entry("dingtalk_oauth_enabled", false),
                Map.entry("wechat_oauth_enabled", false),
                Map.entry("oidc_oauth_enabled", false),
                Map.entry("oidc_oauth_provider_name", "OIDC"),
                Map.entry("github_oauth_enabled", false),
                Map.entry("google_oauth_enabled", false),
                Map.entry("backend_mode_enabled", false),
                Map.entry("version", "2.2.0"),
                Map.entry("balance_low_notify_enabled", false),
                Map.entry("account_quota_notify_enabled", false),
                Map.entry("balance_low_notify_threshold", 0),
                Map.entry("channel_monitor_enabled", false),
                Map.entry("channel_monitor_default_interval_seconds", 60),
                Map.entry("available_channels_enabled", false),
                Map.entry("subscription_enabled", billingEnabled),
                Map.entry("payment_balance_disabled", false),
                Map.entry("model_plaza_enabled", false),
                Map.entry("model_plaza_require_auth", true),
                Map.entry("plugin_management_enabled", false),
                Map.entry("service_quota_enabled", true),
                Map.entry("affiliate_enabled", false)
        );
    }
}
