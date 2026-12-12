package com.aiwriter.backend.control;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/devices")
public class DeviceController {
    private final JdbcTemplate jdbc;
    public DeviceController(JdbcTemplate jdbc) { this.jdbc = jdbc; }
    public record RegisterDeviceRequest(String deviceId, String deviceName) { }
    @PostMapping
    public Map<String, Object> register(@RequestAttribute UUID userId, @RequestBody RegisterDeviceRequest request) {
        Integer maxDevices = jdbc.query("select p.max_devices from user_subscription s join subscription_plan p on p.id = s.plan_id where s.user_id = ?", (rs, row) -> rs.getInt(1), userId).stream().findFirst().orElse(2);
        Integer activeDevices = jdbc.queryForObject("select count(*) from device_session where user_id = ? and revoked_at is null and device_id <> ?", Integer.class, userId, request.deviceId());
        if (activeDevices != null && activeDevices >= maxDevices) throw new com.aiwriter.backend.common.ApiException("DEVICE_LIMIT_REACHED", "Device limit reached for this plan", org.springframework.http.HttpStatus.FORBIDDEN);
        jdbc.update("insert into device_session(user_id, device_id, device_name) values (?, ?, ?) on conflict(user_id, device_id) do update set device_name = excluded.device_name, last_seen_at = now(), revoked_at = null", userId, request.deviceId(), request.deviceName());
        return Map.of("deviceId", request.deviceId(), "registered", true);
    }
    @GetMapping
    public List<Map<String, Object>> list(@RequestAttribute UUID userId) { return jdbc.queryForList("select id, device_id, device_name, last_seen_at, revoked_at from device_session where user_id = ? order by last_seen_at desc", userId); }
    @DeleteMapping("/{deviceId}")
    public void revoke(@RequestAttribute UUID userId, @PathVariable String deviceId) { jdbc.update("update device_session set revoked_at = now() where user_id = ? and device_id = ?", userId, deviceId); }
}
