package com.chatdashboard.dto;

import com.chatdashboard.entity.Role;
import com.chatdashboard.entity.User;
import java.time.Duration;
import java.time.Instant;

public class UserDto {
    private Long id;
    private String name;
    private String email;
    private Role role;
    private String avatarUrl;
    private boolean online;
    private Instant lastActiveAt;
    private Instant currentSessionStartedAt;
    private long totalOnlineSeconds;
    private long activeSessionSeconds;
    private Instant createdAt;

    public UserDto() {}

    public static UserDto from(User u) {
        UserDto dto = new UserDto();
        dto.id = u.getId();
        dto.name = u.getName();
        dto.email = u.getEmail();
        dto.role = u.getRole();
        dto.avatarUrl = u.getAvatarUrl();
        dto.online = u.isOnline();
        dto.lastActiveAt = u.getLastActiveAt();
        dto.currentSessionStartedAt = u.getCurrentSessionStartedAt();
        dto.totalOnlineSeconds = u.getTotalOnlineSeconds();
        if (u.isOnline() && u.getCurrentSessionStartedAt() != null) {
            dto.activeSessionSeconds = Math.max(0L, Duration.between(u.getCurrentSessionStartedAt(), Instant.now()).getSeconds());
        } else {
            dto.activeSessionSeconds = 0L;
        }
        dto.createdAt = u.getCreatedAt();
        return dto;
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public String getEmail() { return email; }
    public Role getRole() { return role; }
    public String getAvatarUrl() { return avatarUrl; }
    public boolean isOnline() { return online; }
    public Instant getLastActiveAt() { return lastActiveAt; }
    public Instant getCurrentSessionStartedAt() { return currentSessionStartedAt; }
    public long getTotalOnlineSeconds() { return totalOnlineSeconds; }
    public long getActiveSessionSeconds() { return activeSessionSeconds; }
    public Instant getCreatedAt() { return createdAt; }
}
