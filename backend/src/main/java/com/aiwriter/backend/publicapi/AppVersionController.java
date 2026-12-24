package com.aiwriter.backend.publicapi;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/app")
public class AppVersionController {

    @Value("${aiwriter.app.latest-version:2.2.0}")
    private String latestVersion;

    @Value("${aiwriter.app.min-supported-version:2.0.0}")
    private String minSupportedVersion;

    @Value("${aiwriter.app.download-url:https://aiwriter.aixoai.com/download/AiWriter_latest_setup.exe}")
    private String downloadUrl;

    @Value("${aiwriter.app.portable-url:https://aiwriter.aixoai.com/download/AiWriter_latest.exe}")
    private String portableUrl;

    @Value("${aiwriter.app.release-date:2026-11-04}")
    private String releaseDate;

    @Value("${aiwriter.app.changelog:海外云端多端同步与账号登录服务|支持爱发电创作会员直充与时长顺延|长篇小说本地离线写作与网络缓存优化|支持客户端自动检测版本与一键升级}")
    private String changelog;

    @Value("${aiwriter.app.force-update:false}")
    private boolean forceUpdate;

    @GetMapping("/version")
    public Map<String, Object> getLatestVersion() {
        List<String> notes = List.of(changelog.split("\\|"));
        return Map.of(
                "latestVersion", latestVersion,
                "minSupportedVersion", minSupportedVersion,
                "releaseDate", releaseDate,
                "title", "AiWriter v" + latestVersion + " 正式版",
                "changelog", notes,
                "downloadUrl", downloadUrl,
                "portableUrl", portableUrl,
                "forceUpdate", forceUpdate
        );
    }
}
